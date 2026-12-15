import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  ImageOff,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  hadAttachment?: boolean;
}

type AssistantModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

interface AiAssistantWindowProps {
  open: boolean;
  onClose: () => void;
  onCaptureContextImage?: (() => string | null) | null;
}

function makeSessionId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `asst_${ts}_${rand}`;
}

export function AiAssistantWindow({
  open,
  onClose,
  onCaptureContextImage,
}: AiAssistantWindowProps) {
  const [model, setModel] = useState<AssistantModelId>('gemini-4-hydrogen');
  const [sessionId, setSessionId] = useState<string>(() => makeSessionId());
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachedPreview, setAttachedPreview] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleAttachCurrentPage = () => {
    if (!onCaptureContextImage) return;
    const dataUrl = onCaptureContextImage();
    if (!dataUrl) {
      setError('Aktuelle Seite konnte gerade nicht erfasst werden.');
      return;
    }
    setError(null);
    setAttachedPreview(dataUrl);
  };

  const handleClear = () => {
    setMessages([]);
    setAttachedPreview(null);
    setError(null);
    setSessionId(makeSessionId());
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || busy) return;

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      hadAttachment: Boolean(attachedPreview),
    };
    const nextHistory = [...messages, userMsg];
    const imageToSend = attachedPreview;

    setMessages(nextHistory);
    setInput('');
    setAttachedPreview(null);
    setError(null);
    setBusy(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          sessionId,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          attachedImageDataUrl: imageToSend,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        reply?: string;
        sessionId?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(
          payload.error || `Serverfehler (${res.status}). Bitte erneut versuchen.`
        );
      }

      if (payload.sessionId) {
        setSessionId(payload.sessionId);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: payload.reply || 'Keine Antwort erhalten.',
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Verbindung zum KI-Assistenten fehlgeschlagen.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Mobile backdrop for clean bottom-sheet feel */}
      <div
        className="sm:hidden fixed inset-0 z-[74] bg-slate-950/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <section
        role="dialog"
        aria-modal="false"
        aria-label="KI-Assistent Fenster"
        className="fixed z-[75] inset-x-2 bottom-2 max-h-[82dvh] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[410px] sm:max-w-[calc(100vw-2.5rem)] sm:h-[560px] sm:max-h-[calc(100dvh-2.5rem)] bg-white rounded-3xl border border-[#d8e6df] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0b2545] via-[#0d9488] to-[#0f766e] text-white px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-emerald-200" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm leading-tight truncate">
                Google KI-Assistent
              </h2>
              <p className="text-[10px] text-emerald-100/90 truncate">
                Eigenständiges Chat-Fenster
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <a
              href="https://gemini.google.com/app"
              target="_blank"
              rel="noopener noreferrer"
              title="Google Gemini im neuen Tab öffnen"
              className="inline-flex items-center gap-1 h-8 px-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold transition-colors"
            >
              <span>Gemini</span>
              <ExternalLink className="w-3 h-3" />
            </a>

            <button
              type="button"
              onClick={handleClear}
              title="Verlauf leeren"
              aria-label="Verlauf leeren"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Assistent schließen"
              className="w-9 h-9 sm:w-8 sm:h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Model switcher + optional page snapshot trigger */}
        <div className="px-3 py-2 bg-[#f4f7f6] border-b border-[#d8e6df] flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1" role="group" aria-label="KI-Modell">
            <button
              type="button"
              onClick={() => setModel('gemini-4-hydrogen')}
              className={`h-8 px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                model === 'gemini-4-hydrogen'
                  ? 'bg-[#0b2545] text-white border-[#0b2545]'
                  : 'bg-white text-slate-600 border-slate-200 hover:text-[#0b2545]'
              }`}
            >
              Gemini Flash
            </button>
            <button
              type="button"
              onClick={() => setModel('gemini-3.5-flash-lite')}
              className={`h-8 px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                model === 'gemini-3.5-flash-lite'
                  ? 'bg-[#0b2545] text-white border-[#0b2545]'
                  : 'bg-white text-slate-600 border-slate-200 hover:text-[#0b2545]'
              }`}
            >
              Gemini Lite
            </button>
          </div>

          {onCaptureContextImage && (
            <button
              type="button"
              onClick={handleAttachCurrentPage}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white border border-teal-200 hover:border-[#0d9488] text-[#0b2545] text-xs font-bold cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#0d9488]" />
              <span>Seite anhängen</span>
            </button>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-white">
          {messages.length === 0 ? (
            <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-3 py-6">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-[#0d9488] flex items-center justify-center mb-3">
                <Sparkles className="w-6 h-6" />
              </div>
              <h3 className="font-display font-bold text-sm text-[#0b2545] mb-1">
                Frag direkt drauf los
              </h3>
              <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                Dieses Fenster ist unabhängig von der Website. Du kannst hier
                jederzeit chatten oder oben rechts dein Gemini-Konto öffnen.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                    msg.role === 'user'
                      ? 'bg-[#0b2545] text-white rounded-br-sm'
                      : 'bg-[#f4f7f6] text-[#0b2545] border border-[#d8e6df] rounded-bl-sm'
                  }`}
                >
                  {msg.hadAttachment && (
                    <span className="inline-block mb-1 px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">
                      Mitschrift-Seite beigefügt
                    </span>
                  )}
                  <div>{msg.text}</div>
                </div>
              </div>
            ))
          )}

          {busy && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#f4f7f6] border border-[#d8e6df] text-xs font-semibold text-slate-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0d9488]" />
                <span>Denkt nach...</span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold"
            >
              {error}
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Attached screenshot preview if user clicked "Seite anhängen" */}
        {attachedPreview && (
          <div className="px-3 py-2 bg-emerald-50/70 border-t border-emerald-200 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={attachedPreview}
                alt="Angehängte Mitschrift-Seite"
                className="w-10 h-10 rounded-lg object-cover border border-emerald-300 bg-white shrink-0"
              />
              <span className="text-xs font-bold text-[#0b2545] truncate">
                Mitschrift-Seite wird mitgesendet
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedPreview(null)}
              aria-label="Anhang entfernen"
              className="w-8 h-8 rounded-lg bg-white border border-emerald-200 text-slate-600 hover:text-red-600 flex items-center justify-center cursor-pointer"
            >
              <ImageOff className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="p-2.5 bg-[#f8fbfa] border-t border-[#d8e6df] flex items-end gap-2 shrink-0"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Nachricht an KI-Assistent..."
            className="flex-1 min-h-[44px] max-h-28 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#0b2545] resize-none focus:outline-none focus:border-[#0d9488]"
          />
          <button
            type="submit"
            disabled={!input.trim() || busy}
            aria-label="Nachricht senden"
            className="w-11 h-11 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-default transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>
    </>
  );
}
