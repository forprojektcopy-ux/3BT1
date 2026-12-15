import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../constants/subjects';
import { useAuth } from '../context/AuthContext';
import type { MascotMood } from '../types';
import {
  mapFirebaseAuthError,
  validateEmailInput,
  validatePasswordInput,
  validateUsernameInput,
} from '../utils/validation';
import { BrandLogo } from './BrandLogo';
import { MascotAvatar } from './MascotAvatar';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

export type AuthMode = 'login' | 'register' | 'reset' | 'admin';

interface LoginViewProps {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onStartTour: (mode: 'login' | 'register') => void;
  onSkipTour?: () => void;
  onRegisterSuccess?: () => void;
}

export function LoginView({
  mode,
  onModeChange,
  onStartTour,
  onSkipTour,
  onRegisterSuccess,
}: LoginViewProps) {
  const {
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    sendResetEmail,
    enterEarlyAccess,
  } = useAuth();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [adminEmail, setAdminEmail] = useState(BOOTSTRAPPED_ADMIN_EMAIL);
  const [editAdminEmail, setEditAdminEmail] = useState(false);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorMood, setErrorMood] = useState<MascotMood>('angry');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    onModeChange(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (nextMode === 'admin') {
      setPassword('');
    }
  };

  const openResetMode = (prefillEmail?: string) => {
    if (prefillEmail?.trim()) {
      setEmail(prefillEmail.trim());
    }
    switchMode('reset');
  };

  const handleOpenAdminLogin = () => {
    onSkipTour?.();
    switchMode('admin');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (mode === 'login' && !email.trim() && enterEarlyAccess(password)) {
      return;
    }

    const targetEmail = mode === 'admin' ? adminEmail : email;
    const emailErr = validateEmailInput(targetEmail);
    if (emailErr) {
      setErrorMood('worried');
      setErrorMsg(emailErr);
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await sendResetEmail(targetEmail);
        setSuccessMsg(
          'Passwort-Reset-Link wurde gesendet! Bitte prüfe dein E-Mail-Postfach.'
        );
      } catch (err) {
        setErrorMood('angry');
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register') {
      const nameErr = validateUsernameInput(username);
      if (nameErr) {
        setErrorMood('worried');
        setErrorMsg(nameErr);
        return;
      }
    }

    const pwErr = validatePasswordInput(password, mode === 'register');
    if (pwErr) {
      setErrorMood('worried');
      setErrorMsg(pwErr);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(targetEmail, password, username);
        setPassword('');
        onModeChange('login');
        setErrorMsg(null);
        setSuccessMsg(
          'Account erstellt! Bestätige kurz den Link in deinem E-Mail-Postfach und melde dich danach hier an.'
        );
        onRegisterSuccess?.();
      } else {
        await loginWithEmail(targetEmail, password);
      }
    } catch (err) {
      setErrorMood('angry');
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setErrorMood('worried');
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-16 relative">
      <div className="fixed top-4 left-4 z-40">
        <PWAInstallButton />
      </div>

      <button
        type="button"
        id="mascot-login-btn"
        onClick={() => onStartTour(mode === 'register' ? 'register' : 'login')}
        className="fixed top-4 right-4 z-40 inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full border border-emerald-300 bg-white/95 text-[#0b2545] text-sm font-bold shadow-sm hover:shadow-md transition-all cursor-pointer whitespace-nowrap"
      >
        <span className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
          <MascotAvatar mood="happy" className="w-7 h-7" />
        </span>
        <span>Tutorial starten</span>
      </button>

      <div
        id="login-card"
        className="w-full max-w-[430px] bg-white rounded-3xl p-7 sm:p-8 border border-[#d8e6df] shadow-lg animate-card-enter transition-all duration-300"
      >
        <div className="text-center mb-5">
          <div className="flex justify-center mb-1">
            <BrandLogo />
          </div>
          <p className="text-sm text-slate-500">
            Tests, Zusammenfassungen &amp; Mindmaps der Klasse 3BT1
          </p>
        </div>

        {mode === 'reset' ? (
          <div className="bg-[#f4f7f6] rounded-xl px-4 py-3 mb-5 text-center border border-[#d8e6df]">
            <h2 className="text-sm font-bold text-[#0b2545]">
              Passwort zurücksetzen
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Wir senden dir einen Link zum Zurücksetzen per E-Mail.
            </p>
          </div>
        ) : mode === 'admin' ? (
          <div className="bg-[#0b2545]/5 rounded-2xl px-4 py-3.5 mb-5 border border-[#0b2545]/15">
            <div className="flex items-center justify-center gap-2 text-sm font-bold text-[#0b2545]">
              <ShieldCheck className="w-4 h-4 text-[#0d9488]" />
              <span>Admin-Anmeldung</span>
            </div>
            <div className="text-xs text-slate-600 text-center mt-1 break-all">
              Konto: <strong className="text-[#0b2545]">{adminEmail}</strong>{' '}
              <button
                type="button"
                onClick={() => setEditAdminEmail((v) => !v)}
                className="text-[#0d9488] font-semibold hover:underline ml-1 cursor-pointer"
              >
                {editAdminEmail ? 'Fertig' : 'Ändern'}
              </button>
              {adminEmail.trim().toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && (
                <button
                  type="button"
                  onClick={() => setAdminEmail(BOOTSTRAPPED_ADMIN_EMAIL)}
                  className="text-slate-500 font-semibold hover:underline ml-2 cursor-pointer"
                >
                  Standard
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            id="login-role-tabs"
            role="tablist"
            aria-label="Anmeldeart"
            className="grid grid-cols-2 bg-[#f4f7f6] p-1 rounded-xl mb-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`py-2.5 px-2 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-[#0b2545] shadow-xs'
                  : 'text-slate-500 hover:text-[#0b2545]'
              }`}
            >
              Mit E-Mail anmelden
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`py-2.5 px-2 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-[#0b2545] shadow-xs'
                  : 'text-slate-500 hover:text-[#0b2545]'
              }`}
            >
              Registrieren
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-3 text-red-700 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-xl text-sm font-semibold mb-4"
          >
            <div className="w-11 h-12 shrink-0 flex items-center justify-center">
              <MascotAvatar mood={errorMood} className="w-11 h-11" />
            </div>
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-center gap-3 text-emerald-900 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-xl text-sm font-semibold mb-4"
          >
            <div className="w-11 h-12 shrink-0 flex items-center justify-center">
              <MascotAvatar mood="excited" className="w-11 h-11" />
            </div>
            <span>{successMsg}</span>
          </div>
        )}

        <form key={mode} onSubmit={handleSubmit} noValidate className="space-y-4 animate-tour-step">
          {mode === 'register' && (
            <div id="username-group">
              <label
                htmlFor="username-input"
                className="block text-sm font-semibold text-[#0b2545] mb-1.5"
              >
                Benutzername
              </label>
              <input
                id="username-input"
                type="text"
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="z.B. BioGenie99"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20"
              />
            </div>
          )}

          {mode === 'admin' ? (
            editAdminEmail && (
              <div id="admin-email-group">
                <label
                  htmlFor="admin-email-input"
                  className="block text-sm font-semibold text-[#0b2545] mb-1.5"
                >
                  Admin-E-Mail
                </label>
                <input
                  id="admin-email-input"
                  type="email"
                  autoComplete="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20"
                />
              </div>
            )
          ) : (
            <div id="email-group">
              <label
                htmlFor="email-input"
                className="block text-sm font-semibold text-[#0b2545] mb-1.5"
              >
                Schul- oder Privat-E-Mail
              </label>
              <input
                id="email-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vorname.nachname@schule.de"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20"
              />
            </div>
          )}

          {mode !== 'reset' && (
            <div id="password-group">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password-input"
                  className="block text-sm font-semibold text-[#0b2545]"
                >
                  {mode === 'admin' ? 'Admin-Passwort' : 'Passwort'}
                </label>
                {(mode === 'login' || mode === 'admin') && (
                  <button
                    type="button"
                    onClick={() => openResetMode(mode === 'admin' ? adminEmail : email)}
                    className="text-xs font-semibold text-[#0d9488] hover:underline cursor-pointer"
                  >
                    Passwort vergessen?
                  </button>
                )}
              </div>
              <input
                id="password-input"
                type="password"
                autoFocus={mode === 'admin'}
                autoComplete={
                  mode === 'register' ? 'new-password' : 'current-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register'
                    ? 'Mindestens 6 Zeichen'
                    : mode === 'admin'
                    ? 'Admin-Passwort eingeben'
                    : 'Passwort eingeben'
                }
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20"
              />
            </div>
          )}

          <button
            type="submit"
            id="login-submit-btn"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#0b2545] via-[#0d9488] to-[#16a34a] text-white font-semibold text-sm sm:text-base cursor-pointer hover:opacity-95 active:scale-[0.99] disabled:opacity-60 transition-all duration-200"
          >
            {submitting
              ? 'Bitte warten...'
              : mode === 'register'
              ? 'Account erstellen'
              : mode === 'reset'
              ? 'Reset-Link senden'
              : mode === 'admin'
              ? 'Als Admin anmelden'
              : 'Anmelden'}
          </button>

          {(mode === 'reset' || mode === 'admin') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full py-2 text-sm font-semibold text-slate-600 hover:text-[#0b2545] cursor-pointer"
            >
              Zurück zur normalen Anmeldung
            </button>
          )}
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-400">oder</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={submitting}
          className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0b2545] font-semibold text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>Mit Google anmelden</span>
        </button>

        {mode !== 'admin' && (
          <div className="mt-5 pt-4 border-t border-slate-100 text-center">
            <button
              type="button"
              id="admin-login-mode-btn"
              onClick={handleOpenAdminLogin}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0b2545] transition-colors cursor-pointer py-1 px-2 rounded-lg hover:bg-slate-100"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#0d9488]" />
              <span>Als Admin anmelden</span>
            </button>
          </div>
        )}
      </div>
      <OfflineIndicator />
    </div>
  );
}

