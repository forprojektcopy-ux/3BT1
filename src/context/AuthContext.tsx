import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { DEFAULT_AVATAR } from '../constants/assets';
import { auth, googleProvider } from '../firebase';
import {
  checkIsAdmin,
  ensureUserProfile,
  logActivity,
  markDashboardTourSeen as markDashboardTourSeenInDb,
  recordActiveDuration,
  recordLoginSession,
  syncPublicProgress,
} from '../services/firestoreService';
import type { PublicProfile, UserSanctionInfo } from '../types';
import {
  mergeProgressSnapshots,
  readLocalProgressSnapshot,
} from '../utils/progressSync';

const DEFAULT_SANCTION: UserSanctionInfo = {
  status: 'active',
  timeoutUntilMs: null,
  reason: '',
};

const EARLY_ACCESS_PROFILE: PublicProfile = {
  uid: 'early-access-guest',
  username: 'Early-Access',
  titleText: '',
  titleGlow: '',
  ...DEFAULT_AVATAR,
};

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  isEarlyAccess: boolean;
  isVerified: boolean;
  isAdmin: boolean;
  profile: PublicProfile | null;
  sanction: UserSanctionInfo;
  dashboardTourSeen: boolean;
  markDashboardTourSeen: () => void;
  enterEarlyAccess: (passcode: string) => boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, username: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  sendResetEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  reloadProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isEarlyAccess, setIsEarlyAccess] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [sanction, setSanction] = useState<UserSanctionInfo>(DEFAULT_SANCTION);
  const [dashboardTourSeen, setDashboardTourSeen] = useState(false);
  const activeStartRef = useRef<number | null>(null);
  const activeUidRef = useRef<string | null>(null);
  const profileRef = useRef<PublicProfile | null>(null);
  const registeringRef = useRef(false);
  const earlyAccessRef = useRef(false);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const flushActiveDuration = useCallback(async () => {
    const uid = activeUidRef.current;
    const start = activeStartRef.current;
    if (!uid || start === null) return;
    const elapsedSec = Math.round((Date.now() - start) / 1000);
    activeStartRef.current = document.visibilityState === 'visible' ? Date.now() : null;
    if (elapsedSec >= 5) {
      await recordActiveDuration(uid, elapsedSec);
    }
  }, []);

  const hydrateUserData = useCallback(async (firebaseUser: User, preferredName?: string) => {
    if (!firebaseUser.emailVerified) {
      setProfile(null);
      setIsAdmin(false);
      setSanction(DEFAULT_SANCTION);
      setDashboardTourSeen(false);
      return;
    }

    // Ensure Firestore security rules always receive a fresh token with email_verified: true
    await firebaseUser.getIdToken(true);

    const adminFlag = await checkIsAdmin(firebaseUser);
    const {
      profile: prof,
      sanction: nextSanction,
      isNewAccount,
      dashboardTourSeen: seenFromDb,
    } = await ensureUserProfile(firebaseUser, preferredName, adminFlag);

    const effectiveSanction = adminFlag ? DEFAULT_SANCTION : nextSanction;
    setProfile(prof);
    setIsAdmin(adminFlag);
    setSanction(effectiveSanction);
    setDashboardTourSeen(Boolean(seenFromDb));

    const sessionKey = `3bt1_session_logged_${firebaseUser.uid}`;
    if (!sessionStorage.getItem(sessionKey)) {
      sessionStorage.setItem(sessionKey, '1');
      void recordLoginSession(firebaseUser.uid);

      const usedGoogle = firebaseUser.providerData.some(
        (p) => p.providerId === 'google.com'
      );
      const statusSuffix =
        effectiveSanction.status === 'banned'
          ? ' (Account gebannt)'
          : effectiveSanction.status === 'timeout'
          ? ' (Im Timeout)'
          : '';

      void logActivity({
        actorUid: firebaseUser.uid,
        actorName: prof.username,
        actorEmail: firebaseUser.email || '',
        eventType: isNewAccount
          ? 'register'
          : usedGoogle
          ? 'google_login'
          : 'login',
        details: isNewAccount
          ? `Neu registriert (${usedGoogle ? 'Google' : 'E-Mail'})${statusSuffix}`
          : `${usedGoogle ? 'Mit Google' : 'Per E-Mail'} angemeldet${statusSuffix}`,
      });
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (registeringRef.current) {
        return;
      }
      setUser(firebaseUser);
      if (firebaseUser) {
        earlyAccessRef.current = false;
        setIsEarlyAccess(false);
        if (firebaseUser.emailVerified) {
          activeUidRef.current = firebaseUser.uid;
          activeStartRef.current =
            document.visibilityState === 'visible' ? Date.now() : null;
          try {
            await hydrateUserData(firebaseUser);
          } catch (err) {
            console.error('Fehler beim Laden des Profils:', err);
          }
        } else {
          activeUidRef.current = null;
          activeStartRef.current = null;
          setProfile(null);
          setIsAdmin(false);
          setSanction(DEFAULT_SANCTION);
          setDashboardTourSeen(false);
        }
      } else if (!earlyAccessRef.current) {
        activeUidRef.current = null;
        activeStartRef.current = null;
        setProfile(null);
        setIsAdmin(false);
        setSanction(DEFAULT_SANCTION);
        setDashboardTourSeen(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateUserData]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushActiveDuration();
      } else if (activeUidRef.current) {
        activeStartRef.current = Date.now();
      }
    };

    const handlePageHide = () => {
      void flushActiveDuration();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushActiveDuration]);

  useEffect(() => {
    const uid = user?.emailVerified && !isEarlyAccess ? user.uid : null;
    if (!uid) return;

    const handleProgressUpdated = () => {
      const current = profileRef.current;
      if (!current || current.uid !== uid) return;
      const local = readLocalProgressSnapshot();
      const merged = mergeProgressSnapshots(
        current.gameBestScore,
        current.completedItems,
        local
      );
      const prevScore = typeof current.gameBestScore === 'number' ? current.gameBestScore : 0;
      const prevItems = Array.isArray(current.completedItems) ? current.completedItems : [];
      const itemsChanged =
        merged.completedItems.length !== prevItems.length ||
        merged.completedItems.some((item, idx) => item !== prevItems[idx]);

      if (merged.gameBestScore === prevScore && !itemsChanged) {
        return;
      }

      setProfile((prev) =>
        prev && prev.uid === uid
          ? {
              ...prev,
              gameBestScore: merged.gameBestScore,
              completedItems: merged.completedItems,
            }
          : prev
      );

      void syncPublicProgress(uid, merged.gameBestScore, merged.completedItems).catch(
        (err) => {
          console.warn('Lernfortschritt konnte nicht synchronisiert werden:', err);
        }
      );
    };

    window.addEventListener('3bt1-progress-updated', handleProgressUpdated);
    return () => {
      window.removeEventListener('3bt1-progress-updated', handleProgressUpdated);
    };
  }, [user, isEarlyAccess]);

  const enterEarlyAccess = useCallback((passcode: string) => {
    if (passcode.trim() !== 'lolk') {
      return false;
    }
    earlyAccessRef.current = true;
    activeUidRef.current = null;
    activeStartRef.current = null;
    setIsEarlyAccess(true);
    setIsAdmin(false);
    setSanction(DEFAULT_SANCTION);
    setDashboardTourSeen(false);
    setProfile(EARLY_ACCESS_PROFILE);
    return true;
  }, []);

  const markDashboardTourSeen = useCallback(() => {
    setDashboardTourSeen(true);
    const uid = auth.currentUser?.emailVerified ? auth.currentUser.uid : null;
    if (uid) {
      void markDashboardTourSeenInDb(uid);
    }
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      earlyAccessRef.current = false;
      setIsEarlyAccess(false);
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (cred.user.emailVerified) {
        await hydrateUserData(cred.user);
      }
    },
    [hydrateUserData]
  );

  const registerWithEmail = useCallback(
    async (email: string, password: string, username: string) => {
      registeringRef.current = true;
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = username.trim();
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        await sendEmailVerification(cred.user);
        await signOut(auth);
      } finally {
        registeringRef.current = false;
        setUser(auth.currentUser);
      }
    },
    []
  );

  const loginWithGoogle = useCallback(async () => {
    earlyAccessRef.current = false;
    setIsEarlyAccess(false);
    const cred = await signInWithPopup(auth, googleProvider);
    await hydrateUserData(cred.user);
  }, [hydrateUserData]);

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshVerificationStatus = useCallback(async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const updatedUser = auth.currentUser;
    if (updatedUser.emailVerified) {
      await updatedUser.getIdToken(true);
      setUser(updatedUser);
      await hydrateUserData(updatedUser, updatedUser.displayName || undefined);
      return true;
    }
    setUser(updatedUser);
    return false;
  }, [hydrateUserData]);

  const sendResetEmail = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logout = useCallback(async () => {
    await flushActiveDuration();
    const currentUser = auth.currentUser;
    if (currentUser?.emailVerified) {
      await logActivity({
        actorUid: currentUser.uid,
        actorName: profileRef.current?.username || currentUser.displayName || 'Benutzer',
        actorEmail: currentUser.email || '',
        eventType: 'logout',
        details: 'Abgemeldet',
      });
    }
    if (activeUidRef.current) {
      sessionStorage.removeItem(`3bt1_session_logged_${activeUidRef.current}`);
    }
    activeUidRef.current = null;
    activeStartRef.current = null;
    earlyAccessRef.current = false;
    setIsEarlyAccess(false);
    if (currentUser) {
      await signOut(auth);
    }
    setProfile(null);
    setIsAdmin(false);
    setSanction(DEFAULT_SANCTION);
    setDashboardTourSeen(false);
  }, [flushActiveDuration]);

  const reloadProfile = useCallback(async () => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      await hydrateUserData(auth.currentUser);
    }
  }, [hydrateUserData]);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        isEarlyAccess,
        isVerified: Boolean(user?.emailVerified),
        isAdmin,
        profile,
        sanction,
        dashboardTourSeen,
        markDashboardTourSeen,
        enterEarlyAccess,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        resendVerificationEmail,
        refreshVerificationStatus,
        sendResetEmail,
        logout,
        reloadProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth muss innerhalb eines AuthProvider verwendet werden.');
  }
  return ctx;
}
