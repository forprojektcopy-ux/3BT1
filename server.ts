import 'dotenv/config';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_AUDIO_EXTENSIONS,
  MAX_AUDIO_SIZE_BYTES,
  MAX_CHUNK_BYTES,
  hasValidAudioSignature,
  isValidUnitId,
  isValidUploadId,
  resolveContainedPath,
  validateChunkInitRequest,
} from './server/audioUploadPolicy.ts';

const execFileAsync = promisify(execFile);

const ROOT_DIR = process.cwd();
const AUDIO_DIR = path.resolve(ROOT_DIR, 'public', 'assets', 'audio');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const UPLOAD_TMP_ROOT = path.resolve(os.tmpdir(), '3bt1-audio-uploads');
const BOOTSTRAPPED_ADMIN_EMAIL = 'gaylordgladiaor@gmail.com';
const STALE_UPLOAD_MS = 30 * 60 * 1000;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

interface ServerAudioMeta {
  unitId: string;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  durationSec: number | null;
  uploadedAtIso: string;
  uploadedByEmail: string;
}

interface PendingUploadMeta {
  uploadId: string;
  unitId: string;
  ownerUid: string;
  ownerEmail: string;
  fileName: string;
  ext: string;
  mimeType: string;
  fileSize: number;
  totalChunks: number;
  createdAtMs: number;
}

interface VerifiedAdmin {
  uid: string;
  email: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const cfgPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseAppletConfig>;
  if (!raw.projectId || !raw.firestoreDatabaseId) {
    throw new Error('Missing projectId or firestoreDatabaseId in firebase-applet-config.json');
  }
  return {
    projectId: raw.projectId,
    firestoreDatabaseId: raw.firestoreDatabaseId,
  };
}

const FIREBASE_CONFIG = loadFirebaseConfig();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: FIREBASE_CONFIG.projectId });

async function verifyAdminRequest(req: Request): Promise<VerifiedAdmin> {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    const err = new Error('Anmeldung erforderlich.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  const idToken = match[1];
  let decoded;
  try {
    decoded = await getAuth(adminApp).verifyIdToken(idToken);
  } catch {
    const err = new Error('Sitzungstoken ungültig oder abgelaufen.');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }

  if (decoded.email_verified !== true) {
    const err = new Error('E-Mail-Adresse ist noch nicht bestätigt.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  const email = (decoded.email || '').trim().toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return { uid: decoded.uid, email };
  }

  // Verify admin role directly against Firestore security rules using the caller's own verified ID token
  const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_CONFIG.projectId
  )}/databases/${encodeURIComponent(
    FIREBASE_CONFIG.firestoreDatabaseId
  )}/documents/admins/${encodeURIComponent(decoded.uid)}`;

  const res = await fetch(firestoreUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!res.ok) {
    const err = new Error('Nur Admins dürfen Audiodateien auf dem Server verwalten.');
    (err as Error & { statusCode?: number }).statusCode = 403;
    throw err;
  }

  return { uid: decoded.uid, email };
}

async function cleanupStaleUploads(): Promise<void> {
  try {
    await fsp.mkdir(UPLOAD_TMP_ROOT, { recursive: true });
    const entries = await fsp.readdir(UPLOAD_TMP_ROOT, { withFileTypes: true });
    const now = Date.now();
    await Promise.all(
      entries
        .filter((e) => e.isDirectory())
        .map(async (entry) => {
          const dirPath = resolveContainedPath(UPLOAD_TMP_ROOT, entry.name);
          if (!dirPath) return;
          try {
            const st = await fsp.stat(dirPath);
            if (now - st.mtimeMs > STALE_UPLOAD_MS) {
              await fsp.rm(dirPath, { recursive: true, force: true });
            }
          } catch {
            // ignore concurrent cleanup
          }
        })
    );
  } catch {
    // ignore cleanup failures
  }
}

async function probeAudioDurationSec(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: 10_000 }
    );
    const parsed = Number.parseFloat(stdout.trim());
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 10) / 10 : null;
  } catch {
    return null;
  }
}

async function removeUnitAudioFiles(unitId: string): Promise<void> {
  if (!isValidUnitId(unitId)) return;
  await fsp.mkdir(AUDIO_DIR, { recursive: true });
  const candidates = [
    `${unitId}.meta.json`,
    ...ALLOWED_AUDIO_EXTENSIONS.map((ext) => `${unitId}${ext}`),
  ];
  await Promise.all(
    candidates.map(async (name) => {
      const target = resolveContainedPath(AUDIO_DIR, name);
      if (!target) return;
      try {
        await fsp.unlink(target);
      } catch {
        // file didn't exist
      }
    })
  );
}

async function readUnitAudioMeta(unitId: string): Promise<ServerAudioMeta | null> {
  if (!isValidUnitId(unitId)) return null;
  const metaPath = resolveContainedPath(AUDIO_DIR, `${unitId}.meta.json`);
  if (!metaPath) return null;
  try {
    const raw = await fsp.readFile(metaPath, 'utf8');
    const parsed = JSON.parse(raw) as ServerAudioMeta;
    const expectedFileName = path.posix.basename(parsed.url || '');
    const audioFilePath = resolveContainedPath(AUDIO_DIR, expectedFileName);
    if (!audioFilePath) return null;
    await fsp.access(audioFilePath, fs.constants.R_OK);
    return parsed;
  } catch {
    return null;
  }
}

function sendAuthOrServerError(res: Response, error: unknown, fallbackMessage: string): void {
  const statusCode =
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number'
      ? (error as { statusCode: number }).statusCode
      : 500;
  const message =
    statusCode < 500 && error instanceof Error ? error.message : fallbackMessage;
  res.status(statusCode).json({ error: message });
}

async function startServer(): Promise<void> {
  await fsp.mkdir(AUDIO_DIR, { recursive: true });
  await fsp.mkdir(UPLOAD_TMP_ROOT, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Serve uploaded unit audio directly with HTTP Range support for all users
  app.use(
    '/assets/audio',
    express.static(AUDIO_DIR, {
      acceptRanges: true,
      maxAge: 0,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  // Public read endpoint so all students receive the active server-hosted audio for a unit
  app.get('/api/audio/:unitId', async (req: Request, res: Response) => {
    const { unitId } = req.params;
    if (!isValidUnitId(unitId)) {
      res.status(400).json({ error: 'Ungültige Lerneinheits-ID.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    const audio = await readUnitAudioMeta(unitId);
    res.json({ audio });
  });

  // Chunked upload initialization (Admin only)
  app.post(
    '/api/admin/audio/upload/init',
    express.json({ limit: '32kb' }),
    async (req: Request, res: Response) => {
      try {
        const admin = await verifyAdminRequest(req);
        const validation = validateChunkInitRequest({
          unitId: req.body?.unitId,
          fileName: req.body?.fileName,
          mimeType: req.body?.mimeType,
          fileSize: req.body?.fileSize,
          totalChunks: req.body?.totalChunks,
        });

        if (!validation.ok) {
          res.status(400).json({ error: validation.error });
          return;
        }

        await cleanupStaleUploads();

        const uploadId = crypto.randomUUID();
        const uploadDir = resolveContainedPath(UPLOAD_TMP_ROOT, uploadId);
        if (!uploadDir) {
          res.status(500).json({ error: 'Upload-Verzeichnis konnte nicht erstellt werden.' });
          return;
        }

        await fsp.mkdir(uploadDir, { recursive: true });
        const meta: PendingUploadMeta = {
          uploadId,
          unitId: validation.unitId,
          ownerUid: admin.uid,
          ownerEmail: admin.email,
          fileName: validation.fileName,
          ext: validation.ext,
          mimeType: validation.mimeType,
          fileSize: validation.fileSize,
          totalChunks: validation.totalChunks,
          createdAtMs: Date.now(),
        };

        const metaFile = resolveContainedPath(uploadDir, 'meta.json');
        if (!metaFile) {
          res.status(500).json({ error: 'Metadaten-Pfad ungültig.' });
          return;
        }
        await fsp.writeFile(metaFile, JSON.stringify(meta), 'utf8');
        res.status(201).json({ uploadId });
      } catch (error) {
        sendAuthOrServerError(res, error, 'Upload konnte nicht initialisiert werden.');
      }
    }
  );

  // Chunk binary upload (Admin only, <= 8 MB per chunk for Cloud Run compatibility)
  app.post(
    '/api/admin/audio/upload/chunk',
    express.raw({
      type: ['application/octet-stream', 'audio/*'],
      limit: MAX_CHUNK_BYTES,
    }),
    async (req: Request, res: Response) => {
      try {
        const admin = await verifyAdminRequest(req);
        const uploadId = req.query.uploadId;
        const indexRaw = req.query.index;
        const chunkIndex = Number(indexRaw);

        if (!isValidUploadId(uploadId) || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
          res.status(400).json({ error: 'Ungültige Upload-Parameter.' });
          return;
        }

        const uploadDir = resolveContainedPath(UPLOAD_TMP_ROOT, uploadId);
        const metaFile = uploadDir ? resolveContainedPath(uploadDir, 'meta.json') : null;
        if (!uploadDir || !metaFile) {
          res.status(400).json({ error: 'Ungültige Upload-ID.' });
          return;
        }

        let meta: PendingUploadMeta;
        try {
          meta = JSON.parse(await fsp.readFile(metaFile, 'utf8')) as PendingUploadMeta;
        } catch {
          res.status(404).json({ error: 'Upload-Sitzung abgelaufen oder nicht gefunden.' });
          return;
        }

        if (meta.ownerUid !== admin.uid) {
          res.status(403).json({ error: 'Upload gehört zu einem anderen Benutzer.' });
          return;
        }

        if (chunkIndex >= meta.totalChunks) {
          res.status(400).json({ error: 'Chunk-Index außerhalb des erwarteten Bereichs.' });
          return;
        }

        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: 'Leeres Upload-Segment empfangen.' });
          return;
        }

        const chunkPath = resolveContainedPath(uploadDir, `chunk_${chunkIndex}.bin`);
        if (!chunkPath) {
          res.status(400).json({ error: 'Ungültiger Chunk-Dateipfad.' });
          return;
        }

        await fsp.writeFile(chunkPath, req.body);
        res.json({ ok: true, chunkIndex, bytes: req.body.length });
      } catch (error) {
        sendAuthOrServerError(res, error, 'Upload-Segment fehlgeschlagen.');
      }
    }
  );

  // Finalize upload, verify audio magic bytes, compute duration, and publish to /assets/audio
  app.post(
    '/api/admin/audio/upload/complete',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      let uploadDirToClean: string | null = null;
      try {
        const admin = await verifyAdminRequest(req);
        const uploadId = req.body?.uploadId;
        if (!isValidUploadId(uploadId)) {
          res.status(400).json({ error: 'Ungültige Upload-ID.' });
          return;
        }

        const uploadDir = resolveContainedPath(UPLOAD_TMP_ROOT, uploadId);
        const metaFile = uploadDir ? resolveContainedPath(uploadDir, 'meta.json') : null;
        if (!uploadDir || !metaFile) {
          res.status(400).json({ error: 'Ungültiges Upload-Verzeichnis.' });
          return;
        }
        uploadDirToClean = uploadDir;

        let meta: PendingUploadMeta;
        try {
          meta = JSON.parse(await fsp.readFile(metaFile, 'utf8')) as PendingUploadMeta;
        } catch {
          res.status(404).json({ error: 'Upload-Sitzung nicht gefunden.' });
          return;
        }

        if (meta.ownerUid !== admin.uid) {
          res.status(403).json({ error: 'Upload gehört zu einem anderen Benutzer.' });
          return;
        }

        const assembledTmpPath = resolveContainedPath(uploadDir, `assembled${meta.ext}`);
        if (!assembledTmpPath) {
          res.status(400).json({ error: 'Ungültiger Zielpfad.' });
          return;
        }

        let totalWritten = 0;
        let headerSample = Buffer.alloc(0);
        const writeHandle = await fsp.open(assembledTmpPath, 'w');
        try {
          for (let i = 0; i < meta.totalChunks; i += 1) {
            const chunkPath = resolveContainedPath(uploadDir, `chunk_${i}.bin`);
            if (!chunkPath) {
              throw Object.assign(new Error('Ungültiger Chunk-Pfad.'), { statusCode: 400 });
            }
            const chunkBuf = await fsp.readFile(chunkPath).catch(() => null);
            if (!chunkBuf || chunkBuf.length === 0) {
              throw Object.assign(new Error(`Upload-Segment ${i + 1} fehlt.`), {
                statusCode: 400,
              });
            }
            if (i === 0) {
              headerSample = chunkBuf.subarray(0, 16);
            }
            totalWritten += chunkBuf.length;
            if (totalWritten > MAX_AUDIO_SIZE_BYTES) {
              throw Object.assign(new Error('Maximale Dateigröße von 150 MB überschritten.'), {
                statusCode: 400,
              });
            }
            await writeHandle.write(chunkBuf);
          }
        } finally {
          await writeHandle.close();
        }

        if (totalWritten !== meta.fileSize) {
          res.status(400).json({
            error: `Dateigröße stimmt nicht überein (${totalWritten} statt ${meta.fileSize} Bytes).`,
          });
          return;
        }

        if (!hasValidAudioSignature(headerSample)) {
          res.status(400).json({
            error:
              'Die Datei enthält keinen gültigen Audio-Header (MP3, M4A, WAV, OGG oder WEBM).',
          });
          return;
        }

        const finalAudioFileName = `${meta.unitId}${meta.ext}`;
        const finalAudioPath = resolveContainedPath(AUDIO_DIR, finalAudioFileName);
        const finalMetaPath = resolveContainedPath(AUDIO_DIR, `${meta.unitId}.meta.json`);
        if (!finalAudioPath || !finalMetaPath) {
          res.status(500).json({ error: 'Zielpfad konnte nicht aufgelöst werden.' });
          return;
        }

        await removeUnitAudioFiles(meta.unitId);
        try {
          await fsp.rename(assembledTmpPath, finalAudioPath);
        } catch {
          await fsp.copyFile(assembledTmpPath, finalAudioPath);
        }

        const durationSec = await probeAudioDurationSec(finalAudioPath);
        const serverMeta: ServerAudioMeta = {
          unitId: meta.unitId,
          url: `/assets/audio/${finalAudioFileName}`,
          fileName: meta.fileName,
          fileSize: totalWritten,
          mimeType: meta.mimeType,
          durationSec,
          uploadedAtIso: new Date().toISOString(),
          uploadedByEmail: meta.ownerEmail,
        };

        await fsp.writeFile(finalMetaPath, JSON.stringify(serverMeta, null, 2), 'utf8');
        res.json({ audio: serverMeta });
      } catch (error) {
        sendAuthOrServerError(res, error, 'Audio konnte nicht finalisiert werden.');
      } finally {
        if (uploadDirToClean) {
          await fsp.rm(uploadDirToClean, { recursive: true, force: true }).catch(() => {});
        }
      }
    }
  );

  // Remove server-hosted custom audio for a unit (Admin only)
  app.delete('/api/admin/audio/:unitId', async (req: Request, res: Response) => {
    try {
      await verifyAdminRequest(req);
      const { unitId } = req.params;
      if (!isValidUnitId(unitId)) {
        res.status(400).json({ error: 'Ungültige Lerneinheits-ID.' });
        return;
      }
      await removeUnitAudioFiles(unitId);
      res.json({ ok: true });
    } catch (error) {
      sendAuthOrServerError(res, error, 'Audiodatei konnte nicht gelöscht werden.');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`3BT1 server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
