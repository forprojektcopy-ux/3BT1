import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Inbox,
  LogOut,
  MessageCircle,
  Send,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { CURATED_TESTS } from '../constants/tests';
import { useAuth } from '../context/AuthContext';
import {
  adminModerateUser,
  adminSetRole,
  adminUpdateUserProfile,
  createDonation,
  deleteDonation,
  fetchActivityLogs,
  fetchAllUsersForAdmin,
  fetchClassTests,
  fetchDonations,
  logActivity,
  updateDonationStatus,
  updateOwnProfile,
} from '../services/firestoreService';
import type {
  ActivityLogItem,
  AdminUserEntry,
  AvatarConfig,
  DonationItem,
  GlowStyleId,
  MainView,
  ModerationStatus,
  SubjectId,
  TestItem,
  TourStep,
} from '../types';
import { AvatarCanvas } from './AvatarCanvas';
import { BrandLogo } from './BrandLogo';
import { ChatView } from './ChatView';
import { DonateView } from './DonateView';
import { InboxView } from './InboxView';
import { MascotAvatar } from './MascotAvatar';
import { ProfileView } from './ProfileView';
import { TestDetailModal } from './TestDetailModal';
import { TestsView } from './TestsView';
import { TourOverlay } from './TourOverlay';
import { UsersAdminView } from './UsersAdminView';
import { BioFlyGameModal } from './game/BioFlyGameModal';
import type { StudioStepId } from './studio/LearningUnitStudio';
import { safeGetLocal, safeSetLocal } from '../utils/storage';
import { preloadLoadingBackdrops } from '../game/spriteLoader';

const DASH_TOUR_SEEN_PREFIX = '3bt1_tour_dash_seen_';

export function Dashboard() {
  const { user, isEarlyAccess, profile, isAdmin, logout, reloadProfile } = useAuth();

  const [activeView, setActiveView] = useState<MainView>('tests');
  const [tests, setTests] = useState<TestItem[]>([]);
  const [testsLoading, setTestsLoading] = useState(true);
  const [donations, setDonations] = useState<DonationItem[]>([]);
  const [donationsLoading, setDonationsLoading] = useState(true);
  const [adminUsers, setAdminUsers] = useState<AdminUserEntry[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const [selectedTest, setSelectedTest] = useState<TestItem | null>(null);
  const [selectedTestStep, setSelectedTestStep] = useState<StudioStepId>('media');
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [inboxSenderFilter, setInboxSenderFilter] = useState<{
    uid: string;
    name: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tourActive, setTourActive] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [gameInitialUnitId, setGameInitialUnitId] = useState<string>('all');

  const handleSelectTest = useCallback((test: TestItem, initialStep?: StudioStepId) => {
    setSelectedTestStep(initialStep || 'media');
    setSelectedTest(test);
  }, []);

  const handleLaunchGame = useCallback((unitId?: string) => {
    setGameInitialUnitId(unitId || 'all');
    setGameOpen(true);
  }, []);

  const loadTests = useCallback(async () => {
    if (!user) {
      setTests(CURATED_TESTS);
      setTestsLoading(false);
      return;
    }
    setTestsLoading(true);
    try {
      const remote = await fetchClassTests();
      const seen = new Set(CURATED_TESTS.map((t) => t.id));
      const merged = [
        ...CURATED_TESTS,
        ...remote.filter((t) => !seen.has(t.id)),
      ];
      setTests(merged);
    } catch {
      if (CURATED_TESTS.length > 0) {
        setTests(CURATED_TESTS);
      } else {
        setActionError('Tests konnten nicht geladen werden.');
      }
    } finally {
      setTestsLoading(false);
    }
  }, [user]);

  const loadDonations = useCallback(async () => {
    if (!user) {
      setDonations([]);
      setDonationsLoading(false);
      return;
    }
    setDonationsLoading(true);
    try {
      const items = await fetchDonations(user.uid, isAdmin);
      setDonations(items);
    } catch {
      setActionError('Spenden konnten nicht geladen werden.');
    } finally {
      setDonationsLoading(false);
    }
  }, [user, isAdmin]);

  const loadAdminUsers = useCallback(async () => {
    if (!isAdmin || !user) return;
    setUsersLoading(true);
    setLogsLoading(true);
    try {
      const [list, logs] = await Promise.all([
        fetchAllUsersForAdmin(),
        fetchActivityLogs(),
      ]);
      setAdminUsers(list);
      setActivityLogs(logs);
    } catch {
      setActionError('Klassen-Accounts & Aktivitäten konnten nicht geladen werden.');
    } finally {
      setUsersLoading(false);
      setLogsLoading(false);
    }
  }, [isAdmin, user]);

  useEffect(() => {
    preloadLoadingBackdrops();
    void loadTests();
    void loadDonations();
    if (isAdmin && user) {
      void loadAdminUsers();
    }
  }, [loadTests, loadDonations, loadAdminUsers, isAdmin, user]);

  useEffect(() => {
    if (!isAdmin || !user) return;
    if (activeView === 'inbox') {
      void loadDonations();
    } else if (activeView === 'users') {
      void loadAdminUsers();
      void loadDonations();
    }
  }, [activeView, isAdmin, user, loadDonations, loadAdminUsers]);

  // Auto-start dashboard tutorial immediately on first login on this device
  useEffect(() => {
    if ((!user && !isEarlyAccess) || !profile) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return;

    const tourKeyId = user?.uid || 'early-access';
    const seenKey = `${DASH_TOUR_SEEN_PREFIX}${tourKeyId}`;
    if (safeGetLocal(seenKey) === '1') return;

    const frame = window.requestAnimationFrame(() => {
      setTourActive(true);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [user, isEarlyAccess, profile]);

  useEffect(() => {
    if (!lightboxSrc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxSrc]);

  const ownDonations = useMemo(
    () => (user ? donations.filter((d) => d.senderUid === user.uid) : []),
    [donations, user]
  );

  const dashboardTourSteps: TourStep[] = useMemo(() => {
    const base: TourStep[] = [
      {
        target: null,
        mood: 'excited',
        view: 'tests',
        title: `Willkommen auf der Plattform, ${profile?.username || 'Schüler'}!`,
        text: 'Ich führe dich kurz durch alle Bereiche – du kannst hier alles direkt ausprobieren.',
      },
      {
        target: '#test-filters',
        mood: 'thinking',
        view: 'tests',
        prefer: 'bottom',
        title: 'Nach Fächern filtern',
        text: 'Filtere blitzschnell nach Anatomie, Biologie, Chemie, Mathe, Deutsch und allen weiteren 3BT1-Fächern.',
      },
      {
        target: '#test-grid',
        mood: 'happy',
        view: 'tests',
        prefer: 'top',
        title: 'Zusammenfassungen & Mindmaps',
        text: 'Öffne jeden Test für strukturierte Zusammenfassungen, Übungsaufgaben und Mindmaps.',
      },
      {
        target: '#nav-chat-btn',
        mood: 'excited',
        view: 'tests',
        prefer: 'bottom',
        title: 'Klassen-Chat in Echtzeit',
        text: 'Im Klassen-Chat schreiben alle angemeldeten Mitschülerinnen, Mitschüler und Admins live miteinander.',
      },
      {
        target: '#nav-donate-btn',
        mood: 'excited',
        view: 'tests',
        prefer: 'bottom',
        title: 'Mitschriften spenden',
        text: 'Lade bis zu 4 Fotos deiner Hefteinträge hoch – daraus entstehen neue Lernunterlagen für die Klasse.',
      },
      {
        target: '#nav-profile-btn',
        mood: 'happy',
        view: 'profile',
        prefer: 'bottom',
        title: 'Dein Avatar & Profil',
        text: 'Passe deinen Benutzernamen, dein Outfit, Haare, Augen und deinen Mund ganz nach deinem Geschmack an.',
      },
    ];

    if (isAdmin) {
      base.push(
        {
          target: '#nav-inbox-btn',
          mood: 'happy',
          view: 'tests',
          prefer: 'bottom',
          title: 'Admin: Eingegangene Einsendungen',
          text: 'Hier prüfst du alle hochgeladenen Fotos deiner Klasse und markierst erledigte Spenden.',
        },
        {
          target: '#nav-users-btn',
          mood: 'excited',
          view: 'tests',
          prefer: 'bottom',
          title: 'Admin: Accounts, Aktivität & Titel',
          text: 'Sieh alle Account-Aktivitäten live, prüfe Einsendungen pro Account, vergib Titel oder sprich Timeouts aus.',
        }
      );
    }

    base.push({
      target: '#mascot-nav-btn',
      mood: 'shy',
      view: 'tests',
      prefer: 'bottom',
      title: 'Ich bin immer hier oben!',
      text: 'Klick jederzeit oben auf „Tutorial“, wenn ich dir alles nochmal zeigen soll. Viel Erfolg!',
    });

    return base;
  }, [profile?.username, isAdmin]);

  if ((!user && !isEarlyAccess) || !profile) return null;

  const closeDashboardTour = () => {
    const tourKeyId = user?.uid || 'early-access';
    safeSetLocal(`${DASH_TOUR_SEEN_PREFIX}${tourKeyId}`, '1');
    setTourActive(false);
  };


  const handleSubmitDonation = async (payload: {
    subject: SubjectId;
    note: string;
    images: string[];
  }) => {
    if (!user) {
      throw new Error('Für das Einreichen von Mitschriften wird ein Account benötigt.');
    }
    setActionError(null);
    await createDonation(user.uid, profile.username, payload);
    void logActivity({
      actorUid: user.uid,
      actorName: profile.username,
      actorEmail: user.email || '',
      eventType: 'donation_created',
      details: `Mitschrift in ${payload.subject} eingereicht (${payload.images.length} Bild/er)`,
    });
    await loadDonations();
  };

  const handleDeleteDonation = async (donationId: string) => {
    if (!user) return;
    setActionError(null);
    try {
      await deleteDonation(donationId);
      setDonations((prev) => prev.filter((d) => d.id !== donationId));
    } catch {
      setActionError('Spende konnte nicht gelöscht werden.');
    }
  };

  const handleToggleDonationStatus = async (
    donationId: string,
    nextStatus: 'open' | 'done'
  ) => {
    if (!user || !isAdmin) return;
    setActionError(null);
    try {
      await updateDonationStatus(donationId, nextStatus);
      setDonations((prev) =>
        prev.map((d) => (d.id === donationId ? { ...d, status: nextStatus } : d))
      );
    } catch {
      setActionError('Status der Einsendung konnte nicht aktualisiert werden.');
    }
  };

  const handleSaveOwnProfile = async (
    newUsername: string,
    avatar: AvatarConfig
  ) => {
    if (!user) {
      throw new Error('Zum dauerhaften Speichern wird ein Account benötigt.');
    }
    setActionError(null);
    await updateOwnProfile(user.uid, newUsername, avatar, isAdmin);
    void logActivity({
      actorUid: user.uid,
      actorName: newUsername.trim() || profile.username,
      actorEmail: user.email || '',
      eventType: 'profile_updated',
      details: 'Profil & Avatar aktualisiert',
    });
    await reloadProfile();
    if (isAdmin) {
      await loadAdminUsers();
    }
  };

  const handleAdminSaveUser = async (
    targetUid: string,
    username: string,
    titleText: string,
    titleGlow: GlowStyleId,
    makeAdmin: boolean
  ) => {
    if (!isAdmin || !user) return;
    setActionError(null);
    await adminUpdateUserProfile(targetUid, username, titleText, titleGlow);
    await adminSetRole(targetUid, makeAdmin, user.uid);
    void logActivity({
      actorUid: user.uid,
      actorName: profile.username,
      actorEmail: user.email || '',
      eventType: titleText.trim() ? 'admin_title_change' : 'admin_role_change',
      details: `Profil/Rolle für ${username.trim() || targetUid} aktualisiert${
        titleText.trim() ? ` (Titel: „${titleText.trim()}“)` : ''
      }`,
      targetUid,
    });
    if (targetUid === user.uid) {
      await reloadProfile();
    }
    await loadAdminUsers();
  };

  const handleAdminModerateUser = async (
    targetUid: string,
    targetName: string,
    status: ModerationStatus,
    timeoutMinutes: number | null,
    reason: string
  ) => {
    if (!isAdmin || !user) return;
    setActionError(null);
    await adminModerateUser(targetUid, status, timeoutMinutes, reason);
    const eventType =
      status === 'banned'
        ? 'admin_ban'
        : status === 'timeout'
        ? 'admin_timeout'
        : 'admin_unban';
    const actionLabel =
      status === 'banned'
        ? `Benutzer ${targetName} dauerhaft gebannt`
        : status === 'timeout'
        ? `Timeout (${timeoutMinutes} Min.) für ${targetName} gesetzt`
        : `Sperre/Timeout für ${targetName} aufgehoben`;
    void logActivity({
      actorUid: user.uid,
      actorName: profile.username,
      actorEmail: user.email || '',
      eventType,
      details: reason.trim()
        ? `${actionLabel} – Grund: ${reason.trim()}`
        : actionLabel,
      targetUid,
    });
    await loadAdminUsers();
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#d8e6df]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandLogo compact className="shrink-0" />
            <div className="flex items-baseline gap-2">
              <span className="font-display font-extrabold text-[#0b2545] text-base sm:text-lg tracking-tight whitespace-nowrap">
                3BT1
              </span>
              <span className="hidden sm:inline text-sm font-semibold text-slate-500 whitespace-nowrap">
                Lernplattform
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              id="mascot-nav-btn"
              onClick={() => setTourActive(true)}
              aria-label="Tutorial starten"
              className="inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] sm:min-h-0 px-2 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-full border border-emerald-300 bg-emerald-50/80 text-[#0b2545] text-xs font-bold hover:bg-emerald-100/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="w-6 h-6 rounded-full bg-white border border-emerald-200 flex items-center justify-center overflow-hidden shrink-0">
                <MascotAvatar mood="happy" className="w-5 h-5" />
              </span>
              <span className="hidden sm:inline">Tutorial</span>
            </button>

            <button
              type="button"
              id="nav-profile-pill"
              onClick={() => setActiveView('profile')}
              className={`inline-flex items-center gap-2 min-h-[44px] sm:min-h-0 pl-1.5 pr-2.5 sm:pr-3 py-1 rounded-full border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeView === 'profile'
                  ? 'border-[#0b2545] bg-[#f4f7f6]'
                  : 'border-[#d8e6df] bg-white hover:border-[#0d9488]'
              }`}
            >
              <AvatarCanvas avatar={profile} className="w-7 h-7" />
              <span className="text-xs sm:text-sm font-bold text-[#0b2545] max-w-[90px] sm:max-w-[110px] truncate">
                {profile.username}
              </span>
              {profile.titleText && (
                <span
                  className={`hidden md:inline-flex player-title ${
                    profile.titleGlow || 'glow-cyber'
                  }`}
                >
                  {profile.titleText}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={logout}
              aria-label={isEarlyAccess ? 'Zur Anmeldung' : 'Abmelden'}
              title={isEarlyAccess ? 'Zur Anmeldung' : 'Abmelden'}
              className="inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] sm:min-h-0 px-2.5 sm:py-2 rounded-xl border border-slate-200 text-slate-600 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors cursor-pointer shrink-0 text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">
                {isEarlyAccess ? 'Anmelden' : 'Abmelden'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-22 md:py-7">
        <nav
          id="nav-tabs"
          aria-label="Bereiche der Lernplattform"
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 mb-5 sm:mb-6"
        >
          <button
            type="button"
            onClick={() => setActiveView('tests')}
            className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              activeView === 'tests'
                ? 'bg-[#0b2545] text-white border-[#0b2545] shadow-xs'
                : 'bg-white text-slate-600 border-[#d8e6df] hover:text-[#0b2545] hover:border-[#0d9488]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">Tests &amp; Material</span>
          </button>

          <button
            type="button"
            id="nav-chat-btn"
            onClick={() => setActiveView('chat')}
            className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              activeView === 'chat'
                ? 'bg-[#0b2545] text-white border-[#0b2545] shadow-xs'
                : 'bg-white text-slate-600 border-[#d8e6df] hover:text-[#0b2545] hover:border-[#0d9488]'
            }`}
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">Klassen-Chat</span>
          </button>

          <button
            type="button"
            id="nav-donate-btn"
            onClick={() => setActiveView('donate')}
            className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              activeView === 'donate'
                ? 'bg-[#0b2545] text-white border-[#0b2545] shadow-xs'
                : 'bg-white text-slate-600 border-[#d8e6df] hover:text-[#0b2545] hover:border-[#0d9488]'
            }`}
          >
            <Send className="w-4 h-4 shrink-0" />
            <span className="truncate">Spenden</span>
          </button>

          <button
            type="button"
            id="nav-profile-btn"
            onClick={() => setActiveView('profile')}
            className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              activeView === 'profile'
                ? 'bg-[#0b2545] text-white border-[#0b2545] shadow-xs'
                : 'bg-white text-slate-600 border-[#d8e6df] hover:text-[#0b2545] hover:border-[#0d9488]'
            }`}
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span className="truncate">Mein Profil</span>
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                id="nav-inbox-btn"
                onClick={() => {
                  setInboxSenderFilter(null);
                  setActiveView('inbox');
                }}
                className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  activeView === 'inbox'
                    ? 'bg-[#0d9488] text-white border-[#0d9488] shadow-xs'
                    : 'bg-emerald-50/80 text-[#0b2545] border-emerald-300 hover:bg-emerald-100/70'
                }`}
              >
                <Inbox className="w-4 h-4 shrink-0" />
                <span className="truncate">Eingang ({donations.length})</span>
              </button>

              <button
                type="button"
                id="nav-users-btn"
                onClick={() => setActiveView('users')}
                className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  activeView === 'users'
                    ? 'bg-[#0d9488] text-white border-[#0d9488] shadow-xs'
                    : 'bg-emerald-50/80 text-[#0b2545] border-emerald-300 hover:bg-emerald-100/70'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span className="truncate">Accounts &amp; Log</span>
              </button>
            </>
          )}
        </nav>

        {actionError && (
          <div
            role="alert"
            className="mb-5 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Fehlermeldung schließen"
              className="p-1 hover:bg-red-100 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeView === 'tests' && (
          <TestsView
            tests={tests}
            loading={testsLoading}
            onSelectTest={handleSelectTest}
            onLaunchGame={handleLaunchGame}
          />
        )}

        {activeView === 'chat' && (
          <ChatView
            userUid={user?.uid || null}
            profile={profile}
            isAdmin={isAdmin}
            isEarlyAccess={isEarlyAccess}
            onRequestLogin={logout}
          />
        )}

        {activeView === 'donate' && (
          <DonateView
            ownDonations={ownDonations}
            isEarlyAccess={isEarlyAccess}
            onRequestLogin={logout}
            onSubmitDonation={handleSubmitDonation}
            onDeleteOwnDonation={handleDeleteDonation}
            onOpenLightbox={setLightboxSrc}
          />
        )}

        {activeView === 'profile' && (
          <ProfileView
            profile={profile}
            email={user?.email || 'Early-Access (ohne Account)'}
            isAdmin={isAdmin}
            isEarlyAccess={isEarlyAccess}
            onRequestLogin={logout}
            onSaveProfile={handleSaveOwnProfile}
          />
        )}

        {activeView === 'inbox' && isAdmin && user && (
          <InboxView
            donations={donations}
            loading={donationsLoading}
            selectedSenderFilter={inboxSenderFilter}
            onClearSenderFilter={() => setInboxSenderFilter(null)}
            onRefresh={loadDonations}
            onToggleStatus={handleToggleDonationStatus}
            onDeleteDonation={handleDeleteDonation}
            onOpenLightbox={setLightboxSrc}
          />
        )}

        {activeView === 'users' && isAdmin && user && (
          <UsersAdminView
            users={adminUsers}
            loading={usersLoading}
            activityLogs={activityLogs}
            logsLoading={logsLoading}
            donations={donations}
            currentUid={user.uid}
            onRefresh={async () => {
              await Promise.all([loadAdminUsers(), loadDonations()]);
            }}
            onOpenInbox={() => {
              setInboxSenderFilter(null);
              setActiveView('inbox');
            }}
            onOpenUserDonations={(senderUid, senderName) => {
              setInboxSenderFilter({ uid: senderUid, name: senderName });
              setActiveView('inbox');
            }}
            onSaveUser={handleAdminSaveUser}
            onModerateUser={handleAdminModerateUser}
          />
        )}
      </main>

      <nav
        aria-label="Mobile Schnellnavigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-15 bg-white/95 backdrop-blur-md border-t border-[#d8e6df] shadow-[0_-4px_16px_rgba(11,37,69,0.06)]"
      >
        <div
          className={`grid h-full items-center ${
            isAdmin ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveView('tests')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
              activeView === 'tests' ? 'text-[#0b2545]' : 'text-slate-500'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span>Tests</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('chat')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
              activeView === 'chat' ? 'text-[#0d9488]' : 'text-slate-500'
            }`}
          >
            <MessageCircle className="w-5 h-5" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('donate')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
              activeView === 'donate' ? 'text-[#0b2545]' : 'text-slate-500'
            }`}
          >
            <Send className="w-5 h-5" />
            <span>Spenden</span>
          </button>

          {isAdmin ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setInboxSenderFilter(null);
                  setActiveView('inbox');
                }}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
                  activeView === 'inbox' ? 'text-[#0d9488]' : 'text-slate-600'
                }`}
              >
                <div className="relative">
                  <Inbox className="w-5 h-5" />
                  {donations.length > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-md bg-[#0d9488] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                      {donations.length}
                    </span>
                  )}
                </div>
                <span>Eingang</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('users')}
                className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
                  activeView === 'users' ? 'text-[#0d9488]' : 'text-slate-600'
                }`}
              >
                <Users className="w-5 h-5" />
                <span>Accounts</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setActiveView('profile')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
                activeView === 'profile' ? 'text-[#0b2545]' : 'text-slate-500'
              }`}
            >
              <UserCheck className="w-5 h-5" />
              <span>Profil</span>
            </button>
          )}
        </div>
      </nav>

      <TestDetailModal
        test={selectedTest}
        initialStep={selectedTestStep}
        isAdmin={isAdmin}
        onClose={() => setSelectedTest(null)}
        onLaunchGame={handleLaunchGame}
      />

      <BioFlyGameModal
        open={gameOpen}
        tests={tests}
        initialUnitId={gameInitialUnitId}
        onClose={() => setGameOpen(false)}
      />

      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Bildvorschau"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxSrc(null);
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            aria-label="Bildvorschau schließen"
            className="fixed top-4 right-4 w-10 h-10 rounded-full bg-white text-[#0b2545] flex items-center justify-center shadow-lg cursor-pointer hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Vergrößerte Mitschrift"
            className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl object-contain bg-white"
          />
        </div>
      )}

      <TourOverlay
        steps={dashboardTourSteps}
        active={tourActive}
        onClose={closeDashboardTour}
        onStepViewChange={(step) => {
          if (step.view) setActiveView(step.view);
        }}
      />
    </div>
  );
}
