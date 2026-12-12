import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../constants/subjects';
import { ADMIN_PORTRAIT_ID, DEFAULT_AVATAR } from '../constants/assets';
import type {
  ActivityEventType,
  ActivityLogItem,
  AdminUserEntry,
  AvatarConfig,
  ChatMessage,
  DonationItem,
  GlowStyleId,
  ModerationStatus,
  PublicProfile,
  SubjectId,
  TestItem,
  UserPrivate,
  UserSanctionInfo,
} from '../types';
import {
  readLocalProgressSnapshot,
  mergeProgressSnapshots,
} from '../utils/progressSync';
import {
  BLUEPRINT_LIMITS,
  deriveDefaultUsername,
  evaluateUserSanction,
  generateChronoChatId,
  sanitizeCompletedItems,
} from '../utils/validation';

function getMillis(ts: unknown): number {
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (
    user.emailVerified &&
    user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function hasManualCustomAvatarPreference(uid: string): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.localStorage?.getItem(`3bt1_admin_avatar_manual_custom_${uid}`))
    );
  } catch {
    return false;
  }
}

function areCompletedItemsEqual(a?: string[], b?: string[]): boolean {
  const left = Array.isArray(a) ? a : [];
  const right = Array.isArray(b) ? b : [];
  if (left.length !== right.length) return false;
  return left.every((item, idx) => item === right[idx]);
}

export async function ensureUserProfile(
  user: User,
  preferredUsername?: string,
  isAdmin = false
): Promise<{
  profile: PublicProfile;
  sanction: UserSanctionInfo;
  isNewAccount: boolean;
}> {
  const profileRef = doc(db, 'publicProfiles', user.uid);
  const privateRef = doc(db, 'userPrivate', user.uid);

  let existingProfile: PublicProfile | null = null;
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      existingProfile = snap.data() as PublicProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `publicProfiles/${user.uid}`);
  }

  let sanction: UserSanctionInfo = {
    status: 'active',
    timeoutUntilMs: null,
    reason: '',
  };

  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: (user.email || 'unknown@example.com').slice(
          0,
          BLUEPRINT_LIMITS.EMAIL_MAX
        ),
        lastLoginAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        loginCount: 0,
        totalSeconds: 0,
        moderationStatus: 'active',
        timeoutUntilMs: 0,
        moderationReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const privData = privSnap.data() as Partial<UserPrivate>;
      sanction = evaluateUserSanction(
        privData.moderationStatus,
        privData.timeoutUntilMs ?? null,
        privData.moderationReason
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userPrivate/${user.uid}`);
  }

  const localProgress = readLocalProgressSnapshot();

  if (existingProfile) {
    const updates: Record<string, unknown> = {};
    const shouldAssignAdminAvatar =
      isAdmin &&
      existingProfile.avatarPortraitId !== ADMIN_PORTRAIT_ID &&
      !hasManualCustomAvatarPreference(user.uid);

    if (shouldAssignAdminAvatar) {
      updates.avatarMode = 'portrait';
      updates.avatarPortraitId = ADMIN_PORTRAIT_ID;
      existingProfile = {
        ...existingProfile,
        avatarMode: 'portrait',
        avatarPortraitId: ADMIN_PORTRAIT_ID,
      };
    }

    const mergedProgress = mergeProgressSnapshots(
      existingProfile.gameBestScore,
      existingProfile.completedItems,
      localProgress
    );
    const currentScore =
      typeof existingProfile.gameBestScore === 'number'
        ? existingProfile.gameBestScore
        : 0;
    const scoreChanged = mergedProgress.gameBestScore !== currentScore;
    const itemsChanged = !areCompletedItemsEqual(
      mergedProgress.completedItems,
      existingProfile.completedItems
    );

    if (scoreChanged || itemsChanged || existingProfile.gameBestScore === undefined) {
      updates.gameBestScore = mergedProgress.gameBestScore;
      updates.completedItems = mergedProgress.completedItems;
      existingProfile = {
        ...existingProfile,
        gameBestScore: mergedProgress.gameBestScore,
        completedItems: mergedProgress.completedItems,
      };
    }

    if (Object.keys(updates).length > 0) {
      try {
        await updateDoc(profileRef, {
          ...updates,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        console.warn('Profil-Abgleich konnte nicht gespeichert werden:', error);
      }
    }

    return { profile: existingProfile, sanction, isNewAccount: false };
  }

  const username = (
    preferredUsername?.trim() || deriveDefaultUsername(user.displayName || user.email)
  ).slice(0, BLUEPRINT_LIMITS.USERNAME_MAX);

  const initialProgress = mergeProgressSnapshots(0, [], localProgress);
  const avatarBase: AvatarConfig = isAdmin
    ? {
        ...DEFAULT_AVATAR,
        avatarMode: 'portrait',
        avatarPortraitId: ADMIN_PORTRAIT_ID,
      }
    : DEFAULT_AVATAR;

  const newProfile: PublicProfile = {
    uid: user.uid,
    username,
    titleText: '',
    titleGlow: '',
    ...avatarBase,
    gameBestScore: initialProgress.gameBestScore,
    completedItems: initialProgress.completedItems,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(profileRef, newProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `publicProfiles/${user.uid}`);
  }

  return { profile: newProfile, sanction, isNewAccount: true };
}

export async function updateOwnProfile(
  uid: string,
  username: string,
  avatar: AvatarConfig,
  isAdmin = false
): Promise<void> {
  const cleanName = username.trim().slice(0, BLUEPRINT_LIMITS.USERNAME_MAX);
  const useAdminPortrait =
    isAdmin &&
    avatar.avatarMode === 'portrait' &&
    avatar.avatarPortraitId === ADMIN_PORTRAIT_ID;
  const path = `publicProfiles/${uid}`;
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      username: cleanName,
      avatarMode: useAdminPortrait ? 'portrait' : 'custom',
      avatarOutfit: avatar.avatarOutfit.slice(0, 32),
      avatarHair: avatar.avatarHair.slice(0, 32),
      avatarEyes: avatar.avatarEyes.slice(0, 32),
      avatarMouth: avatar.avatarMouth.slice(0, 32),
      avatarPortraitId: useAdminPortrait ? ADMIN_PORTRAIT_ID : 'portrait_smile',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPublicProgress(
  uid: string,
  gameBestScore: number,
  completedItems: string[]
): Promise<void> {
  const path = `publicProfiles/${uid}`;
  const safeScore = Math.max(
    0,
    Math.min(1_000_000, Math.floor(Number(gameBestScore) || 0))
  );
  const cleanItems = sanitizeCompletedItems(completedItems);
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      gameBestScore: safeScore,
      completedItems: cleanItems,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicProfileByUid(
  uid: string
): Promise<PublicProfile | null> {
  const path = `publicProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as PublicProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchClassTests(): Promise<TestItem[]> {
  const path = 'tests';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'class'),
      limit(100)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TestItem, 'id'>),
    }));
    items.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchDonations(
  uid: string,
  isAdmin: boolean
): Promise<DonationItem[]> {
  const path = 'donations';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('senderUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DonationItem, 'id'>),
    }));
    items.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDonation(
  senderUid: string,
  senderName: string,
  input: {
    subject: SubjectId;
    note: string;
    images: string[];
  }
): Promise<void> {
  const path = 'donations';
  try {
    await addDoc(collection(db, path), {
      subject: input.subject,
      note: (input.note.trim() || 'Keine Bemerkung').slice(
        0,
        BLUEPRINT_LIMITS.DONATION_NOTE_MAX
      ),
      senderUid,
      senderName: (senderName.trim() || 'Schüler').slice(
        0,
        BLUEPRINT_LIMITS.DONATION_SENDER_MAX
      ),
      status: 'open',
      images: input.images.slice(0, BLUEPRINT_LIMITS.DONATION_MAX_IMAGES),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDonation(donationId: string): Promise<void> {
  const path = `donations/${donationId}`;
  try {
    await deleteDoc(doc(db, 'donations', donationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordLoginSession(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'userPrivate', uid), {
      lastLoginAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
      loginCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Aktivitäts-Login konnte nicht gespeichert werden:', err);
  }
}

export async function recordActiveDuration(
  uid: string,
  deltaSeconds: number
): Promise<void> {
  const rounded = Math.min(Math.max(Math.round(deltaSeconds), 0), 43200);
  if (rounded <= 0) return;
  try {
    await updateDoc(doc(db, 'userPrivate', uid), {
      lastActiveAt: serverTimestamp(),
      totalSeconds: increment(rounded),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Nutzungsdauer konnte nicht gespeichert werden:', err);
  }
}

export async function logActivity(input: {
  actorUid: string;
  actorName: string;
  actorEmail: string;
  eventType: ActivityEventType;
  details: string;
  targetUid?: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'activityLogs'), {
      actorUid: input.actorUid.slice(0, BLUEPRINT_LIMITS.ID_MAX),
      actorName: (input.actorName.trim() || 'Benutzer').slice(0, 64),
      actorEmail: (input.actorEmail.trim() || '').slice(0, BLUEPRINT_LIMITS.EMAIL_MAX),
      eventType: input.eventType,
      details: (input.details.trim() || input.eventType).slice(
        0,
        BLUEPRINT_LIMITS.ACTIVITY_DETAILS_MAX
      ),
      targetUid: (input.targetUid || '').slice(0, BLUEPRINT_LIMITS.ID_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Aktivitätsprotokoll konnte nicht geschrieben werden:', err);
  }
}

export async function fetchActivityLogs(): Promise<ActivityLogItem[]> {
  const path = 'activityLogs';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data() as Omit<ActivityLogItem, 'id' | 'createdAtMs'>;
      return {
        id: d.id,
        ...data,
        createdAtMs: getMillis(data.createdAt),
      };
    });
    items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllUsersForAdmin(): Promise<AdminUserEntry[]> {
  try {
    const [profilesSnap, privateSnap, adminsSnap] = await Promise.all([
      getDocs(query(collection(db, 'publicProfiles'), limit(100))),
      getDocs(query(collection(db, 'userPrivate'), limit(100))),
      getDocs(query(collection(db, 'admins'), limit(100))),
    ]);

    const privateByUid = new Map<
      string,
      {
        email: string;
        lastLoginAtMs: number | null;
        lastActiveAtMs: number | null;
        loginCount: number;
        totalSeconds: number;
        moderationStatus: ModerationStatus;
        timeoutUntilMs: number | null;
        moderationReason: string;
      }
    >();
    privateSnap.docs.forEach((d) => {
      const data = d.data() as {
        uid?: string;
        email?: string;
        lastLoginAt?: unknown;
        lastActiveAt?: unknown;
        loginCount?: number;
        totalSeconds?: number;
        moderationStatus?: ModerationStatus;
        timeoutUntilMs?: number;
        moderationReason?: string;
      };
      if (data.uid) {
        const loginMs = getMillis(data.lastLoginAt);
        const activeMs = getMillis(data.lastActiveAt);
        const evaluated = evaluateUserSanction(
          data.moderationStatus,
          data.timeoutUntilMs ?? null,
          data.moderationReason
        );
        privateByUid.set(data.uid, {
          email: data.email || '',
          lastLoginAtMs: loginMs > 0 ? loginMs : null,
          lastActiveAtMs: activeMs > 0 ? activeMs : null,
          loginCount: typeof data.loginCount === 'number' ? data.loginCount : 0,
          totalSeconds: typeof data.totalSeconds === 'number' ? data.totalSeconds : 0,
          moderationStatus: evaluated.status,
          timeoutUntilMs: evaluated.timeoutUntilMs,
          moderationReason: evaluated.reason,
        });
      }
    });

    const adminUids = new Set<string>();
    adminsSnap.docs.forEach((d) => adminUids.add(d.id));

    const entries = profilesSnap.docs.map((d) => {
      const profile = d.data() as PublicProfile;
      const priv = privateByUid.get(profile.uid);
      const email = priv?.email || '';
      const isUserAdmin =
        adminUids.has(profile.uid) ||
        email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
      return {
        profile,
        email,
        isAdmin: isUserAdmin,
        lastLoginAtMs: priv?.lastLoginAtMs ?? null,
        lastActiveAtMs: priv?.lastActiveAtMs ?? null,
        loginCount: priv?.loginCount ?? 0,
        totalSeconds: priv?.totalSeconds ?? 0,
        moderationStatus: priv?.moderationStatus ?? 'active',
        timeoutUntilMs: priv?.timeoutUntilMs ?? null,
        moderationReason: priv?.moderationReason ?? '',
      };
    });

    entries.sort(
      (a, b) =>
        (b.lastActiveAtMs ?? b.lastLoginAtMs ?? 0) -
        (a.lastActiveAtMs ?? a.lastLoginAtMs ?? 0)
    );
    return entries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicProfiles');
  }
}

export async function adminUpdateUserProfile(
  targetUid: string,
  username: string,
  titleText: string,
  titleGlow: GlowStyleId
): Promise<void> {
  const cleanName = username.trim().slice(0, BLUEPRINT_LIMITS.USERNAME_MAX);
  const cleanTitle = titleText.trim().slice(0, BLUEPRINT_LIMITS.TITLE_TEXT_MAX);
  const finalGlow: GlowStyleId = cleanTitle ? titleGlow || 'glow-cyber' : '';

  const path = `publicProfiles/${targetUid}`;
  try {
    await updateDoc(doc(db, 'publicProfiles', targetUid), {
      username: cleanName,
      titleText: cleanTitle,
      titleGlow: finalGlow,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetRole(
  targetUid: string,
  grantAdmin: boolean,
  actingAdminUid: string
): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    if (grantAdmin) {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        grantedBy: actingAdminUid,
        createdAt: serverTimestamp(),
      });
    } else if (targetUid !== actingAdminUid) {
      await deleteDoc(doc(db, 'admins', targetUid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminModerateUser(
  targetUid: string,
  status: ModerationStatus,
  timeoutMinutes: number | null,
  reason: string
): Promise<void> {
  const timeoutUntilMs =
    status === 'timeout' && timeoutMinutes && timeoutMinutes > 0
      ? Date.now() + Math.round(timeoutMinutes * 60_000)
      : 0;
  const cleanReason = reason.trim().slice(0, BLUEPRINT_LIMITS.MODERATION_REASON_MAX);

  const path = `userPrivate/${targetUid}`;
  try {
    await updateDoc(doc(db, 'userPrivate', targetUid), {
      moderationStatus: status,
      timeoutUntilMs,
      moderationReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDonationStatus(
  donationId: string,
  status: 'open' | 'done'
): Promise<void> {
  const path = `donations/${donationId}`;
  try {
    await updateDoc(doc(db, 'donations', donationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function extractFallbackTimestampFromId(id: string): number {
  const match = /^msg_(\d+)_/.exec(id);
  return match ? Number(match[1]) || 0 : 0;
}

export function subscribeClassChat(
  onMessages: (messages: ChatMessage[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = 'chatMessages';
  const q = query(
    collection(db, path),
    where('roomId', '==', 'class'),
    orderBy(documentId(), 'desc'),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data() as Omit<ChatMessage, 'id' | 'createdAtMs'>;
        const tsMs = getMillis(data.createdAt);
        return {
          id: d.id,
          ...data,
          createdAtMs: tsMs > 0 ? tsMs : extractFallbackTimestampFromId(d.id),
        };
      });
      items.sort((a, b) => {
        const diff = (a.createdAtMs || 0) - (b.createdAtMs || 0);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });
      onMessages(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function sendClassChatMessage(input: {
  profile: PublicProfile;
  isAdmin: boolean;
  text: string;
}): Promise<void> {
  const messageId = generateChronoChatId();
  const path = `chatMessages/${messageId}`;
  const cleanText = input.text.trim().slice(0, BLUEPRINT_LIMITS.CHAT_TEXT_MAX);
  const cleanName = (input.profile.username.trim() || 'Schüler').slice(
    0,
    BLUEPRINT_LIMITS.USERNAME_MAX
  );
  const cleanTitle = (input.profile.titleText || '').slice(
    0,
    BLUEPRINT_LIMITS.TITLE_TEXT_MAX
  );

  const useAdminPortrait =
    Boolean(input.isAdmin) &&
    input.profile.avatarMode === 'portrait' &&
    input.profile.avatarPortraitId === ADMIN_PORTRAIT_ID;

  try {
    await setDoc(doc(db, 'chatMessages', messageId), {
      roomId: 'class',
      uid: input.profile.uid,
      authorName: cleanName,
      authorTitle: cleanTitle,
      authorTitleGlow: cleanTitle ? input.profile.titleGlow || '' : '',
      authorIsAdmin: Boolean(input.isAdmin),
      avatarMode: useAdminPortrait ? 'portrait' : 'custom',
      avatarOutfit: (input.profile.avatarOutfit || DEFAULT_AVATAR.avatarOutfit).slice(0, 32),
      avatarHair: (input.profile.avatarHair || DEFAULT_AVATAR.avatarHair).slice(0, 32),
      avatarEyes: (input.profile.avatarEyes || DEFAULT_AVATAR.avatarEyes).slice(0, 32),
      avatarMouth: (input.profile.avatarMouth || DEFAULT_AVATAR.avatarMouth).slice(0, 32),
      avatarPortraitId: useAdminPortrait ? ADMIN_PORTRAIT_ID : 'portrait_smile',
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteClassChatMessage(messageId: string): Promise<void> {
  const path = `chatMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'chatMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


