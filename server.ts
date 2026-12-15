import 'dotenv/config';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';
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
import {
  type AdminMaterialItem,
  type AllowedMaterialExtension,
  type MaterialCategory,
  type MaterialVisibility,
  buildSafeStoredMaterialName,
  filterMaterialsForRole,
  isValidMaterialId,
  isValidMaterialSignature,
  normalizeMaterialVisibility,
  normalizeOptionalUnitId,
  sanitizeMaterialUrl,
  validateMaterialChunkInitRequest,
} from './server/adminMediaPolicy.ts';

const execFileAsync = promisify(execFile);

const ROOT_DIR = process.cwd();
const AUDIO_DIR = path.resolve(ROOT_DIR, 'public', 'assets', 'audio');
const MATERIALS_DIR = path.resolve(ROOT_DIR, 'public', 'assets', 'materials');
const MATERIALS_MANIFEST_PATH = path.resolve(MATERIALS_DIR, 'materials.manifest.json');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const UPLOAD_TMP_ROOT = path.resolve(os.tmpdir(), '3bt1-audio-uploads');
const MATERIAL_TMP_ROOT = path.resolve(os.tmpdir(), '3bt1-material-uploads');
const BOOTSTRAPPED_ADMIN_EMAIL = 'cyber.reli29@gmail.com';
const STALE_UPLOAD_MS = 30 * 60 * 1000;
const ASSISTANT_SYSTEM_INSTRUCTION =
  'Du bist ein freundlicher, klar strukturierter Lern- und Alltags-KI-Assistent (Google Gemini). Antworte standardmäßig auf Deutsch (oder in der Sprache der Frage) präzise, verständlich und hilfreich.';
const ALLOWED_ASSISTANT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

interface AssistantSessionEntry {
  steps: unknown[];
  updatedAtMs: number;
}

const assistantSessions = new Map<string, AssistantSessionEntry>();

function pruneAssistantSessions(): void {
  const now = Date.now();
  for (const [key, entry] of assistantSessions.entries()) {
    if (now - entry.updatedAtMs > STALE_UPLOAD_MS) {
      assistantSessions.delete(key);
    }
  }
  while (assistantSessions.size > 120) {
    const oldestKey = assistantSessions.keys().next().value;
    if (!oldestKey) break;
    assistantSessions.delete(oldestKey);
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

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

interface PendingMaterialUploadMeta {
  uploadId: string;
  materialId: string;
  ownerUid: string;
  ownerEmail: string;
  title: string;
  description: string;
  unitId: string | null;
  visibility: MaterialVisibility;
  fileName: string;
  ext: AllowedMaterialExtension;
  category: MaterialCategory;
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

async function readAllUnitAudioMeta(): Promise<Record<string, ServerAudioMeta>> {
  await fsp.mkdir(AUDIO_DIR, { recursive: true });
  const entries = await fsp.readdir(AUDIO_DIR, { withFileTypes: true }).catch(() => []);
  const result: Record<string, ServerAudioMeta> = {};
  await Promise.all(
    entries
      .filter((e) => e.isFile() && e.name.endsWith('.meta.json'))
      .map(async (entry) => {
        const unitId = entry.name.slice(0, -'.meta.json'.length);
        const meta = await readUnitAudioMeta(unitId);
        if (meta) {
          result[unitId] = meta;
        }
      })
  );
  return result;
}

async function cleanupMaterialTmpDirs(): Promise<void> {
  try {
    await fsp.mkdir(MATERIAL_TMP_ROOT, { recursive: true });
    const entries = await fsp.readdir(MATERIAL_TMP_ROOT, { withFileTypes: true });
    const now = Date.now();
    await Promise.all(
      entries
        .filter((e) => e.isDirectory())
        .map(async (entry) => {
          const dirPath = resolveContainedPath(MATERIAL_TMP_ROOT, entry.name);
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

async function readMaterialManifest(): Promise<AdminMaterialItem[]> {
  await fsp.mkdir(MATERIALS_DIR, { recursive: true });
  try {
    const raw = await fsp.readFile(MATERIALS_MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminMaterialItem[]) : [];
  } catch {
    return [];
  }
}

async function writeMaterialManifest(items: AdminMaterialItem[]): Promise<void> {
  await fsp.mkdir(MATERIALS_DIR, { recursive: true });
  await fsp.writeFile(
    MATERIALS_MANIFEST_PATH,
    JSON.stringify(items, null, 2),
    'utf8'
  );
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
  await fsp.mkdir(MATERIALS_DIR, { recursive: true });
  await fsp.mkdir(UPLOAD_TMP_ROOT, { recursive: true });
  await fsp.mkdir(MATERIAL_TMP_ROOT, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Serve uploaded material files safely (manifest JSON itself is never exposed directly)
  app.use('/assets/materials', (req: Request, res: Response, next) => {
    const base = path.posix.basename(req.path || '');
    if (base === 'materials.manifest.json') {
      res.status(404).end();
      return;
    }
    next();
  });
  app.use(
    '/assets/materials',
    express.static(MATERIALS_DIR, {
      acceptRanges: true,
      maxAge: 0,
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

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

  // Public read endpoints for unit audio
  app.get('/api/audio', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const items = await readAllUnitAudioMeta();
    res.json({ items });
  });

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

  // Public list of Admin materials marked 'public' so students can open/play/download shared resources
  app.get('/api/materials', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const all = await readMaterialManifest();
    res.json({ items: filterMaterialsForRole(all, false) });
  });

  // Admin full list (includes admin_only material drops & notes)
  app.get('/api/admin/materials', async (req: Request, res: Response) => {
    try {
      await verifyAdminRequest(req);
      res.setHeader('Cache-Control', 'no-store');
      const all = await readMaterialManifest();
      res.json({ items: filterMaterialsForRole(all, true) });
    } catch (error) {
      sendAuthOrServerError(res, error, 'Materialien konnten nicht geladen werden.');
    }
  });

  // Admin note / link drop
  app.post(
    '/api/admin/materials/note',
    express.json({ limit: '32kb' }),
    async (req: Request, res: Response) => {
      try {
        const admin = await verifyAdminRequest(req);
        const title =
          typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
        const description =
          typeof req.body?.description === 'string'
            ? req.body.description.trim().slice(0, 600)
            : '';
        const externalUrl = sanitizeMaterialUrl(req.body?.externalUrl);
        const unitId = normalizeOptionalUnitId(req.body?.unitId);
        const visibility = normalizeMaterialVisibility(req.body?.visibility);

        if (!title) {
          res.status(400).json({ error: 'Bitte gib einen Titel für das Material ein.' });
          return;
        }
        if (!description && !externalUrl) {
          res.status(400).json({
            error: 'Bitte füge einen Link oder eine Beschreibung/Notiz hinzu.',
          });
          return;
        }

        const item: AdminMaterialItem = {
          id: `mat_${crypto.randomBytes(8).toString('hex')}`,
          kind: 'note',
          category: 'note',
          title,
          description,
          unitId,
          visibility,
          fileName: null,
          storedFileName: null,
          url: null,
          externalUrl,
          mimeType: 'text/plain',
          fileSize: 0,
          createdAtIso: new Date().toISOString(),
          createdByEmail: admin.email,
        };

        const items = await readMaterialManifest();
        items.unshift(item);
        await writeMaterialManifest(items);
        res.status(201).json({ item });
      } catch (error) {
        sendAuthOrServerError(res, error, 'Notiz konnte nicht gespeichert werden.');
      }
    }
  );

  // Admin chunked material file upload (MP3, PDF, PPTX, DOCX, Images, Video)
  app.post(
    '/api/admin/materials/upload/init',
    express.json({ limit: '32kb' }),
    async (req: Request, res: Response) => {
      try {
        const admin = await verifyAdminRequest(req);
        const validation = validateMaterialChunkInitRequest({
          title: req.body?.title,
          description: req.body?.description,
          unitId: req.body?.unitId,
          visibility: req.body?.visibility,
          fileName: req.body?.fileName,
          mimeType: req.body?.mimeType,
          fileSize: req.body?.fileSize,
          totalChunks: req.body?.totalChunks,
        });

        if (!validation.ok) {
          res.status(400).json({ error: validation.error });
          return;
        }

        await cleanupMaterialTmpDirs();

        const uploadId = crypto.randomUUID();
        const materialId = `mat_${crypto.randomBytes(8).toString('hex')}`;
        const uploadDir = resolveContainedPath(MATERIAL_TMP_ROOT, uploadId);
        if (!uploadDir) {
          res.status(500).json({ error: 'Upload-Verzeichnis ungültig.' });
          return;
        }

        await fsp.mkdir(uploadDir, { recursive: true });
        const meta: PendingMaterialUploadMeta = {
          uploadId,
          materialId,
          ownerUid: admin.uid,
          ownerEmail: admin.email,
          title: validation.title,
          description: validation.description,
          unitId: validation.unitId,
          visibility: validation.visibility,
          fileName: validation.fileName,
          ext: validation.ext,
          category: validation.category,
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
        res.status(201).json({ uploadId, materialId });
      } catch (error) {
        sendAuthOrServerError(res, error, 'Material-Upload konnte nicht gestartet werden.');
      }
    }
  );

  app.post(
    '/api/admin/materials/upload/chunk',
    express.raw({
      type: ['application/octet-stream'],
      limit: MAX_CHUNK_BYTES,
    }),
    async (req: Request, res: Response) => {
      try {
        const admin = await verifyAdminRequest(req);
        const uploadId = req.query.uploadId;
        const chunkIndex = Number(req.query.index);

        if (!isValidUploadId(uploadId) || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
          res.status(400).json({ error: 'Ungültige Upload-Parameter.' });
          return;
        }

        const uploadDir = resolveContainedPath(MATERIAL_TMP_ROOT, uploadId);
        const metaFile = uploadDir ? resolveContainedPath(uploadDir, 'meta.json') : null;
        if (!uploadDir || !metaFile) {
          res.status(400).json({ error: 'Ungültige Upload-ID.' });
          return;
        }

        let meta: PendingMaterialUploadMeta;
        try {
          meta = JSON.parse(await fsp.readFile(metaFile, 'utf8')) as PendingMaterialUploadMeta;
        } catch {
          res.status(404).json({ error: 'Upload-Sitzung abgelaufen oder nicht gefunden.' });
          return;
        }

        if (meta.ownerUid !== admin.uid) {
          res.status(403).json({ error: 'Upload gehört zu einem anderen Benutzer.' });
          return;
        }

        if (chunkIndex >= meta.totalChunks) {
          res.status(400).json({ error: 'Chunk-Index ungültig.' });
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

  app.post(
    '/api/admin/materials/upload/complete',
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

        const uploadDir = resolveContainedPath(MATERIAL_TMP_ROOT, uploadId);
        const metaFile = uploadDir ? resolveContainedPath(uploadDir, 'meta.json') : null;
        if (!uploadDir || !metaFile) {
          res.status(400).json({ error: 'Ungültiges Upload-Verzeichnis.' });
          return;
        }
        uploadDirToClean = uploadDir;

        let meta: PendingMaterialUploadMeta;
        try {
          meta = JSON.parse(await fsp.readFile(metaFile, 'utf8')) as PendingMaterialUploadMeta;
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
              headerSample = chunkBuf.subarray(0, 64);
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

        if (!isValidMaterialSignature(meta.ext, headerSample)) {
          res.status(400).json({
            error:
              'Die Datei entspricht nicht dem erwarteten Dateiformat und wurde aus Sicherheitsgründen abgewiesen.',
          });
          return;
        }

        const storedFileName = buildSafeStoredMaterialName(meta.materialId, meta.ext);
        const finalPath = storedFileName
          ? resolveContainedPath(MATERIALS_DIR, storedFileName)
          : null;
        if (!storedFileName || !finalPath) {
          res.status(500).json({ error: 'Zielpfad konnte nicht aufgelöst werden.' });
          return;
        }

        try {
          await fsp.rename(assembledTmpPath, finalPath);
        } catch {
          await fsp.copyFile(assembledTmpPath, finalPath);
        }

        const item: AdminMaterialItem = {
          id: meta.materialId,
          kind: 'file',
          category: meta.category,
          title: meta.title,
          description: meta.description,
          unitId: meta.unitId,
          visibility: meta.visibility,
          fileName: meta.fileName,
          storedFileName,
          url: `/assets/materials/${storedFileName}`,
          externalUrl: null,
          mimeType: meta.mimeType,
          fileSize: totalWritten,
          createdAtIso: new Date().toISOString(),
          createdByEmail: meta.ownerEmail,
        };

        const items = await readMaterialManifest();
        items.unshift(item);
        await writeMaterialManifest(items);
        res.status(201).json({ item });
      } catch (error) {
        sendAuthOrServerError(res, error, 'Material-Upload konnte nicht finalisiert werden.');
      } finally {
        if (uploadDirToClean) {
          await fsp.rm(uploadDirToClean, { recursive: true, force: true }).catch(() => {});
        }
      }
    }
  );

  // Toggle visibility ('public' vs 'admin_only') or update title/description
  app.patch(
    '/api/admin/materials/:id',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      try {
        await verifyAdminRequest(req);
        const { id } = req.params;
        if (!isValidMaterialId(id)) {
          res.status(400).json({ error: 'Ungültige Material-ID.' });
          return;
        }
        const items = await readMaterialManifest();
        const idx = items.findIndex((i) => i.id === id);
        if (idx === -1) {
          res.status(404).json({ error: 'Material nicht gefunden.' });
          return;
        }

        const current = items[idx];
        const next: AdminMaterialItem = {
          ...current,
          visibility:
            req.body?.visibility !== undefined
              ? normalizeMaterialVisibility(req.body.visibility)
              : current.visibility,
          title:
            typeof req.body?.title === 'string' && req.body.title.trim()
              ? req.body.title.trim().slice(0, 120)
              : current.title,
          description:
            typeof req.body?.description === 'string'
              ? req.body.description.trim().slice(0, 600)
              : current.description,
        };
        items[idx] = next;
        await writeMaterialManifest(items);
        res.json({ item: next });
      } catch (error) {
        sendAuthOrServerError(res, error, 'Material konnte nicht aktualisiert werden.');
      }
    }
  );

  app.delete('/api/admin/materials/:id', async (req: Request, res: Response) => {
    try {
      await verifyAdminRequest(req);
      const { id } = req.params;
      if (!isValidMaterialId(id)) {
        res.status(400).json({ error: 'Ungültige Material-ID.' });
        return;
      }

      const items = await readMaterialManifest();
      const target = items.find((i) => i.id === id);
      if (!target) {
        res.status(404).json({ error: 'Material nicht gefunden.' });
        return;
      }

      if (target.storedFileName) {
        const filePath = resolveContainedPath(MATERIALS_DIR, target.storedFileName);
        if (filePath) {
          await fsp.unlink(filePath).catch(() => {});
        }
      }

      const remaining = items.filter((i) => i.id !== id);
      await writeMaterialManifest(remaining);
      res.json({ ok: true });
    } catch (error) {
      sendAuthOrServerError(res, error, 'Material konnte nicht gelöscht werden.');
    }
  });

  // Floating Google Gemini AI Assistant endpoint (stateless Interactions API with optional in-memory turn replay)
  app.post(
    '/api/assistant/chat',
    express.json({ limit: '4mb' }),
    async (req: Request, res: Response) => {
      try {
        const ai = getGeminiClient();
        if (!ai) {
          res.status(503).json({
            error:
              'KI-Assistent ist auf dem Server noch nicht verbunden (GEMINI_API_KEY fehlt). Du kannst rechts oben direkt „Gemini öffnen“ nutzen.',
          });
          return;
        }

        const requestedModel =
          typeof req.body?.model === 'string' ? req.body.model.trim() : '';
        const model = ALLOWED_ASSISTANT_MODELS.has(requestedModel)
          ? requestedModel
          : 'gemini-4-hydrogen';

        const rawMessages = Array.isArray(req.body?.messages)
          ? (req.body.messages as { role?: unknown; text?: unknown }[])
          : [];
        const cleanMessages = rawMessages
          .filter(
            (m) =>
              (m?.role === 'user' || m?.role === 'model') &&
              typeof m.text === 'string' &&
              m.text.trim().length > 0
          )
          .slice(-20)
          .map((m) => ({
            role: m.role as 'user' | 'model',
            text: String(m.text).trim().slice(0, 4000),
          }));

        if (cleanMessages.length === 0) {
          res.status(400).json({ error: 'Bitte gib eine Nachricht ein.' });
          return;
        }

        const lastMsg = cleanMessages[cleanMessages.length - 1];
        if (lastMsg.role !== 'user') {
          res.status(400).json({ error: 'Letzte Nachricht muss vom Benutzer stammen.' });
          return;
        }

        let attachedImage: { mime_type: string; data: string } | null = null;
        if (typeof req.body?.attachedImageDataUrl === 'string') {
          const imgMatch = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
            req.body.attachedImageDataUrl.trim()
          );
          if (imgMatch && imgMatch[2].length <= 3_500_000) {
            attachedImage = {
              mime_type: imgMatch[1],
              data: imgMatch[2],
            };
          }
        }

        const incomingSessionId =
          typeof req.body?.sessionId === 'string' &&
          /^[a-zA-Z0-9_-]{8,64}$/.test(req.body.sessionId.trim())
            ? req.body.sessionId.trim()
            : crypto.randomUUID();

        pruneAssistantSessions();
        const existingSession = assistantSessions.get(incomingSessionId);

        const currentUserContent: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; mime_type: string; data: string }
        > = [];
        if (attachedImage) {
          currentUserContent.push({
            type: 'image',
            mime_type: attachedImage.mime_type,
            data: attachedImage.data,
          });
        }
        currentUserContent.push({
          type: 'text',
          text: lastMsg.text,
        });

        let interactionInput: unknown;
        if (existingSession && existingSession.steps.length > 0) {
          interactionInput = [
            ...existingSession.steps,
            { type: 'user_input', content: currentUserContent },
          ];
        } else if (cleanMessages.length > 1) {
          const historyLines = cleanMessages
            .slice(0, -1)
            .map((m) => `${m.role === 'user' ? 'Nutzer' : 'Assistent'}: ${m.text}`)
            .join('\n');
          const promptWithHistory = `Bisheriger Gesprächsverlauf:\n${historyLines}\n\nAktuelle Frage:\n${lastMsg.text}`;
          interactionInput = attachedImage
            ? [
                {
                  type: 'image',
                  mime_type: attachedImage.mime_type,
                  data: attachedImage.data,
                },
                { type: 'text', text: promptWithHistory },
              ]
            : promptWithHistory;
        } else {
          interactionInput = attachedImage ? currentUserContent : lastMsg.text;
        }

        const runInteraction = async (targetModel: string) => {
          return ai.interactions.create({
            model: targetModel,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            input: interactionInput as any,
            system_instruction: ASSISTANT_SYSTEM_INSTRUCTION,
            ...(targetModel === 'gemini-4-hydrogen'
              ? { generation_config: { thinking_level: 'low' } }
              : {}),
            store: false,
          });
        };

        let usedModel = model;
        let interaction;
        try {
          if (model === 'gemini-4-hydrogen') {
            interaction = await Promise.race([
              runInteraction(model),
              new Promise<never>((_resolve, reject) => {
                setTimeout(() => reject(new Error('503_TIMEOUT_FALLBACK')), 6500);
              }),
            ]);
          } else {
            interaction = await runInteraction(model);
          }
        } catch (primaryErr) {
          const primaryMsg = primaryErr instanceof Error ? primaryErr.message : '';
          const status =
            typeof (primaryErr as { status?: unknown })?.status === 'number'
              ? (primaryErr as { status: number }).status
              : 0;
          if (
            model === 'gemini-4-hydrogen' &&
            (primaryMsg === '503_TIMEOUT_FALLBACK' ||
              status === 503 ||
              primaryMsg.includes('503') ||
              primaryMsg.includes('service_unavailable') ||
              primaryMsg.includes('high demand'))
          ) {
            usedModel = 'gemini-3.5-flash-lite';
            interaction = await runInteraction('gemini-3.5-flash-lite');
          } else {
            throw primaryErr;
          }
        }

        const replyText =
          interaction.output_text?.trim() ||
          'Keine Textantwort erhalten. Bitte formuliere deine Frage noch einmal.';

        const nextSteps = Array.isArray(interaction.steps)
          ? existingSession && existingSession.steps.length > 0
            ? [
                ...existingSession.steps,
                { type: 'user_input', content: currentUserContent },
                ...interaction.steps,
              ]
            : [
                { type: 'user_input', content: currentUserContent },
                ...interaction.steps,
              ]
          : [];

        if (nextSteps.length > 0) {
          assistantSessions.set(incomingSessionId, {
            steps: nextSteps.slice(-40),
            updatedAtMs: Date.now(),
          });
        }

        res.json({
          reply: replyText,
          sessionId: incomingSessionId,
          model: usedModel,
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : '';
        const status =
          typeof (error as { status?: unknown })?.status === 'number'
            ? (error as { status: number }).status
            : 0;
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || status === 429) {
          res.status(429).json({
            error:
              'Zu viele Anfragen in kurzer Zeit. Bitte warte einen Moment oder probiere Gemini Lite.',
          });
          return;
        }
        if (
          status === 503 ||
          msg.includes('503') ||
          msg.includes('service_unavailable') ||
          msg.includes('high demand')
        ) {
          res.status(503).json({
            error:
              'Der Google KI-Dienst ist gerade kurz überlastet. Bitte versuche es in wenigen Sekunden erneut.',
          });
          return;
        }
        if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
          res.status(503).json({
            error:
              'Der Server-API-Schlüssel ist ungültig oder nicht freigegeben. Du kannst rechts oben „Gemini öffnen“ verwenden.',
          });
          return;
        }
        console.error('Assistant chat error:', error);
        res.status(500).json({
          error: 'Antwort konnte gerade nicht abgerufen werden. Bitte erneut versuchen.',
        });
      }
    }
  );

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        ...(process.env.DISABLE_HMR === 'true' ? { hmr: false } : {}),
      },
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
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`3BT1 server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
