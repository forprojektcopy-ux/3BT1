import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Headphones,
  Lock,
  Maximize2,
  Pause,
  Play,
  Presentation,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AudioChapter, SlideItem } from '../../types';
import {
  deleteUnitAudio,
  loadUnitAudio,
  saveUnitAudio,
  type StoredAdminAudio,
} from '../../utils/adminAudioStore';
import {
  extractYouTubeEmbedUrl,
  formatAudioFileSize,
  validateAudioFile,
} from '../../utils/mediaHelpers';

interface MediaAndSlidesModuleProps {
  unitId?: string;
  isAdmin?: boolean;
  audioUrl: string;
  audioTitle: string;
  audioDurationLabel: string;
  audioChapters: AudioChapter[];
  slides: SlideItem[];
  videoUrl?: string;
  videoTitle?: string;
  videoNote: string;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function MediaAndSlidesModule({
  unitId = 'default-unit',
  isAdmin = false,
  audioUrl: initialAudioUrl,
  audioTitle,
  audioDurationLabel,
  audioChapters,
  slides,
  videoUrl: initialVideoUrl,
  videoTitle,
  videoNote,
}: MediaAndSlidesModuleProps) {
  const [mediaMode, setMediaMode] = useState<'synced' | 'audio' | 'video'>('synced');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [manualSlideIdx, setManualSlideIdx] = useState<number | null>(null);
  const [zoomedSlideIdx, setZoomedSlideIdx] = useState<number | null>(null);
  const [miniPlayerDismissed, setMiniPlayerDismissed] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedObjectUrlRef = useRef<string | null>(null);
  const [uploadedAudio, setUploadedAudio] = useState<StoredAdminAudio | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const effectiveAudioUrl = uploadedAudio?.url || initialAudioUrl || '';
  const hasAudioSource = Boolean(effectiveAudioUrl);
  const resolvedDurationLabel =
    duration > 0
      ? formatTime(duration)
      : uploadedAudio?.durationSec
      ? formatTime(uploadedAudio.durationSec)
      : audioDurationLabel;
  const resolvedAudioTitle =
    uploadedAudio?.storageScope === 'server' &&
    audioTitle.includes('Audio folgt durch Admin-Upload')
      ? 'Lerneinheit 3 · Gefäßsystem (Audio online)'
      : audioTitle;
  const youtubeEmbedUrl = useMemo(
    () => extractYouTubeEmbedUrl(initialVideoUrl),
    [initialVideoUrl]
  );
  const hasVideoSource = Boolean(initialVideoUrl);

  const zoomedSlide =
    zoomedSlideIdx !== null ? slides[zoomedSlideIdx] ?? null : null;

  useEffect(() => {
    let active = true;
    void loadUnitAudio(unitId).then((loaded) => {
      if (!active) {
        if (loaded?.storageScope === 'local' && loaded?.url) {
          URL.revokeObjectURL(loaded.url);
        }
        return;
      }
      if (uploadedObjectUrlRef.current && uploadedObjectUrlRef.current !== loaded?.url) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
      }
      uploadedObjectUrlRef.current =
        loaded?.storageScope === 'local' ? loaded.url : null;
      setUploadedAudio(loaded);
    });
    return () => {
      active = false;
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
        uploadedObjectUrlRef.current = null;
      }
    };
  }, [unitId]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate, effectiveAudioUrl]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.muted = isMuted;
  }, [isMuted, effectiveAudioUrl]);

  useEffect(() => {
    pendingSeekRef.current = null;
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setAudioError(null);
    setManualSlideIdx(null);
    setZoomedSlideIdx(null);
    setMiniPlayerDismissed(false);
    setUploadStatus(null);
    setUploadError(null);
  }, [initialAudioUrl, unitId]);

  const handleAdminAudioFileSelect = async (file: File | undefined) => {
    if (!file || !isAdmin) return;
    setUploadError(null);
    setUploadStatus(null);
    const check = validateAudioFile(file);
    if (!check.ok) {
      setUploadError(check.error);
      return;
    }

    setUploadingAudio(true);
    setUploadProgress(0);
    try {
      const saved = await saveUnitAudio(unitId, file, (pct) => setUploadProgress(pct));
      if (uploadedObjectUrlRef.current && uploadedObjectUrlRef.current !== saved.url) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
      }
      uploadedObjectUrlRef.current = saved.storageScope === 'local' ? saved.url : null;
      setUploadedAudio(saved);
      setAudioError(null);
      setCurrentTime(0);
      setUploadStatus(
        saved.storageScope === 'server'
          ? `Audio „${saved.fileName}“ (${formatAudioFileSize(
              saved.fileSize
            )}) wurde auf den Server hochgeladen und ist sofort für alle Schüler verfügbar. Sag mir danach im Chat Bescheid, damit ich alle Folien und Kapitelmarker exakt synchronisiere.`
          : `Audio „${saved.fileName}“ (${formatAudioFileSize(
              saved.fileSize
            )}) wurde nur lokal im Browser gespeichert (kein Upload-Server aktiv).`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : 'Audiodatei konnte nicht hochgeladen werden.'
      );
    } finally {
      setUploadingAudio(false);
      setUploadProgress(null);
    }
  };

  const handleRemoveUploadedAudio = async () => {
    if (!isAdmin) return;
    audioRef.current?.pause();
    setUploadError(null);
    try {
      await deleteUnitAudio(unitId);
      if (uploadedObjectUrlRef.current) {
        URL.revokeObjectURL(uploadedObjectUrlRef.current);
        uploadedObjectUrlRef.current = null;
      }
      setUploadedAudio(null);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(false);
      setUploadStatus('Hochgeladene Audiodatei wurde entfernt.');
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : 'Audiodatei konnte nicht entfernt werden.'
      );
    }
  };

  useEffect(() => {
    if (zoomedSlideIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomedSlideIdx(null);
      } else if (e.key === 'ArrowRight') {
        setZoomedSlideIdx((prev) =>
          prev === null ? null : (prev + 1) % slides.length
        );
      } else if (e.key === 'ArrowLeft') {
        setZoomedSlideIdx((prev) =>
          prev === null ? null : (prev - 1 + slides.length) % slides.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomedSlideIdx, slides.length]);

  const findSlideIndexForTime = (timeSec: number) => {
    if (slides.length === 0) return 0;
    let best = 0;
    slides.forEach((s, idx) => {
      if ((s.audioStartSec ?? 0) <= timeSec + 0.2) {
        best = idx;
      }
    });
    return best;
  };

  const syncedSlideIdx = useMemo(() => {
    if (slides.length === 0) return 0;
    let best = 0;
    slides.forEach((s, idx) => {
      if ((s.audioStartSec ?? 0) <= currentTime + 0.2) {
        best = idx;
      }
    });
    return best;
  }, [slides, currentTime]);

  const activeSlideIdx = manualSlideIdx !== null ? manualSlideIdx : syncedSlideIdx;
  const activeSlide = slides[activeSlideIdx] || slides[0];

  const activeChapterIdx = useMemo(() => {
    const referenceTime =
      !hasAudioSource && manualSlideIdx !== null
        ? activeSlide?.audioStartSec ?? currentTime
        : currentTime;
    let best = 0;
    audioChapters.forEach((ch, idx) => {
      if (ch.timeSec <= referenceTime + 0.4) {
        best = idx;
      }
    });
    return best;
  }, [audioChapters, currentTime, hasAudioSource, manualSlideIdx, activeSlide]);

  const applyPendingSeek = (el: HTMLAudioElement) => {
    const target = pendingSeekRef.current;
    if (target === null) return;
    if (el.readyState < 1) return;
    const maxDur =
      Number.isFinite(el.duration) && el.duration > 0 ? el.duration : target;
    const clamped = Math.max(0, Math.min(target, maxDur));
    if (el.seekable && el.seekable.length > 0) {
      try {
        if (Math.abs(el.currentTime - clamped) > 0.75) {
          el.currentTime = clamped;
        }
        setCurrentTime(clamped);
        if (Math.abs(el.currentTime - clamped) <= 1.5) {
          pendingSeekRef.current = null;
        }
      } catch {
        // Retry automatically on loadeddata / canplay / seeked
      }
    }
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !hasAudioSource) return;
    setAudioError(null);
    setManualSlideIdx(null);
    setMiniPlayerDismissed(false);
    if (el.paused) {
      try {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              applyPendingSeek(el);
            })
            .catch(() => {
              setIsPlaying(false);
            });
        }
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
    }
  };

  const seekTo = (timeSec: number, autoPlay = true) => {
    const target = Math.max(0, timeSec);
    const matchingIdx = findSlideIndexForTime(target);
    const el = audioRef.current;
    if (!el || !hasAudioSource) {
      setCurrentTime(target);
      setManualSlideIdx(matchingIdx);
      return;
    }

    setAudioError(null);
    setManualSlideIdx(null);
    setMiniPlayerDismissed(false);
    pendingSeekRef.current = target;
    setCurrentTime(target);

    if (el.readyState >= 1 && el.seekable && el.seekable.length > 0) {
      const maxDur =
        Number.isFinite(el.duration) && el.duration > 0 ? el.duration : target;
      const clamped = Math.max(0, Math.min(target, maxDur));
      try {
        el.currentTime = clamped;
      } catch {
        // iOS/Mobile Safari: will jump cleanly via applyPendingSeek once play() loads metadata
      }
    }

    if (autoPlay) {
      try {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              applyPendingSeek(el);
            })
            .catch(() => {
              setIsPlaying(false);
            });
        }
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const playOrToggleSlide = (idx: number) => {
    const targetSlide = slides[idx];
    if (!targetSlide) return;
    const isCurrentlyPlayingThisSlide =
      isPlaying && manualSlideIdx === null && syncedSlideIdx === idx;
    if (isCurrentlyPlayingThisSlide) {
      audioRef.current?.pause();
      return;
    }
    setMediaMode('synced');
    if (hasAudioSource && typeof targetSlide.audioStartSec === 'number') {
      seekTo(targetSlide.audioStartSec, true);
    } else {
      setManualSlideIdx(idx);
    }
  };

  const scrollToStage = () => {
    setMediaMode('synced');
    stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="space-y-8">
      {isAdmin && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".mp3,.m4a,.wav,.ogg,.aac,audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            void handleAdminAudioFileSelect(file);
            e.target.value = '';
          }}
        />
      )}

      {/* Hidden shared HTML5 audio engine (rendered only when an audio source exists) */}
      {hasAudioSource && (
        <audio
          key={effectiveAudioUrl}
          ref={audioRef}
          src={effectiveAudioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
            applyPendingSeek(el);
          }}
          onLoadedData={(e) => applyPendingSeek(e.currentTarget)}
          onCanPlay={(e) => applyPendingSeek(e.currentTarget)}
          onSeeked={(e) => {
            const el = e.currentTarget;
            if (pendingSeekRef.current !== null) {
              const maxDur =
                Number.isFinite(el.duration) && el.duration > 0
                  ? el.duration
                  : pendingSeekRef.current;
              const clamped = Math.max(0, Math.min(pendingSeekRef.current, maxDur));
              if (Math.abs(el.currentTime - clamped) <= 1.5) {
                pendingSeekRef.current = null;
                setCurrentTime(el.currentTime);
              } else {
                applyPendingSeek(el);
              }
            } else {
              setCurrentTime(el.currentTime);
            }
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (pendingSeekRef.current !== null) {
              applyPendingSeek(el);
              return;
            }
            setCurrentTime(el.currentTime);
          }}
          onPlay={() => {
            setIsPlaying(true);
            setMiniPlayerDismissed(false);
            if (audioRef.current) applyPendingSeek(audioRef.current);
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            pendingSeekRef.current = null;
            setIsPlaying(false);
          }}
          onError={() => {
            setIsPlaying(false);
            setAudioError(
              'Audio konnte gerade nicht geladen werden – tippe erneut auf Abspielen.'
            );
          }}
        />
      )}

      {/* Mode Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold text-[#0d9488] tracking-wide">
            Direkt auf der Lernplattform konsumieren
          </p>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0b2545] mt-0.5">
            Audio-Podcast, Präsentations-Video &amp; {slides.length} PowerPoint-Folien
          </h3>
        </div>

        <div
          className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 w-full sm:w-auto"
          role="tablist"
          aria-label="Medienmodus wählen"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mediaMode === 'synced'}
            onClick={() => setMediaMode('synced')}
            className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 min-h-[44px] sm:min-h-[38px] rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mediaMode === 'synced'
                ? 'bg-white text-[#0b2545] shadow-xs'
                : 'text-slate-600 hover:text-[#0b2545]'
            }`}
          >
            <Presentation className="w-3.5 h-3.5 shrink-0" />
            <span>Folien-Video</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mediaMode === 'audio'}
            onClick={() => setMediaMode('audio')}
            className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 min-h-[44px] sm:min-h-[38px] rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mediaMode === 'audio'
                ? 'bg-white text-[#0b2545] shadow-xs'
                : 'text-slate-600 hover:text-[#0b2545]'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 shrink-0" />
            <span>Audio</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mediaMode === 'video'}
            onClick={() => setMediaMode('video')}
            className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 min-h-[44px] sm:min-h-[38px] rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mediaMode === 'video'
                ? 'bg-white text-[#0b2545] shadow-xs'
                : 'text-slate-600 hover:text-[#0b2545]'
            }`}
          >
            <Film className="w-3.5 h-3.5 shrink-0" />
            <span>Video</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Synced PowerPoint + Audio Presentation Stage */}
      {mediaMode === 'synced' && activeSlide && (
        <div ref={stageRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 bg-[#0b2545] rounded-2xl overflow-hidden border border-slate-200 flex flex-col">
            <div className="relative aspect-video bg-[#111827] flex items-center justify-center overflow-hidden">
              <img
                src={activeSlide.imageUrl}
                alt={activeSlide.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-[#efede8]"
              />

              {/* Top-right slide index & zoom */}
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-lg bg-[#0b2545]/85 text-white text-xs font-mono tabular-nums backdrop-blur-xs">
                  Folie {activeSlide.slideNumber} / {slides.length}
                </span>
                <button
                  type="button"
                  onClick={() => setZoomedSlideIdx(activeSlideIdx)}
                  aria-label="Folie vergrößern"
                  className="w-11 h-11 rounded-lg bg-[#0b2545]/85 text-white hover:bg-[#0b2545] flex items-center justify-center cursor-pointer touch-manipulation"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>

              {/* Prev / Next arrows on stage */}
              <button
                type="button"
                onClick={() =>
                  setManualSlideIdx(
                    (activeSlideIdx - 1 + slides.length) % slides.length
                  )
                }
                aria-label="Vorherige Folie"
                className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-[#0b2545] shadow-md flex items-center justify-center hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setManualSlideIdx((activeSlideIdx + 1) % slides.length)
                }
                aria-label="Nächste Folie"
                className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-[#0b2545] shadow-md flex items-center justify-center hover:bg-white cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Integrated Player Controls Bar */}
            <div className="p-3.5 sm:p-5 text-white space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs text-emerald-300 font-semibold truncate">
                    {manualSlideIdx !== null
                      ? 'Manuelle Folienansicht (Play synchronisiert wieder)'
                      : 'Synchronisierte Audio-Präsentation'}
                  </p>
                  <p className="text-sm font-bold truncate">{activeSlide.title}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {([0.85, 1, 1.25, 1.5] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setPlaybackRate(rate)}
                      className={`px-2.5 min-h-[34px] rounded-md text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                        playbackRate === rate
                          ? 'bg-[#0d9488] text-white'
                          : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? 'Ton einschalten' : 'Stummschalten'}
                    className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  >
                    {isMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  disabled={!hasAudioSource}
                  aria-label={isPlaying ? 'Pause' : 'Abspielen'}
                  className="w-11 h-11 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] disabled:opacity-45 disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 ml-0.5" />
                  )}
                </button>

                <div className="flex-1 min-w-0 flex items-center gap-2 sm:gap-3">
                  <span className="font-mono text-xs tabular-nums text-white/80 shrink-0 whitespace-nowrap">
                    {formatTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    step={0.2}
                    value={currentTime}
                    disabled={!hasAudioSource}
                    onChange={(e) => seekTo(Number(e.target.value), false)}
                    aria-label="Audio-Wiedergabeposition"
                    className="flex-1 min-w-0 h-8 accent-[#14b8a6] cursor-pointer disabled:opacity-45 touch-manipulation"
                  />
                  <span className="font-mono text-xs tabular-nums text-white/80 shrink-0 text-right whitespace-nowrap">
                    {resolvedDurationLabel}
                  </span>
                </div>
              </div>

              {isAdmin && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/15">
                  <span className="text-xs text-emerald-200">
                    {uploadingAudio
                      ? `Upload auf den Server läuft${uploadProgress !== null ? ` (${uploadProgress}%)` : ''}...`
                      : uploadedAudio?.storageScope === 'server'
                      ? `Für alle freigegeben: ${uploadedAudio.fileName}`
                      : hasAudioSource
                      ? 'Admin: Bestehendes Audio bei Bedarf ersetzen.'
                      : 'Admin: Lade deine MP3-Datei für alle Schüler auf den Server.'}
                  </span>
                  <button
                    type="button"
                    disabled={uploadingAudio}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#0d9488] hover:bg-[#0f766e] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingAudio
                        ? `Lädt (${uploadProgress ?? 0}%)`
                        : hasAudioSource
                        ? 'Audio ersetzen'
                        : 'Audio hochladen'}
                    </span>
                  </button>
                </div>
              )}

              {uploadError && (
                <p role="alert" className="text-xs text-rose-300 font-medium">
                  {uploadError}
                </p>
              )}
              {uploadStatus && (
                <p className="text-xs text-emerald-200 font-medium">
                  {uploadStatus}
                </p>
              )}

              {audioError && (
                <p className="text-xs text-rose-300 font-medium">{audioError}</p>
              )}
            </div>
          </div>

          {/* Right Column: Active Slide Takeaways + Audio Chapters */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  Prüfungsinhalt dieser Folie
                </p>
                <h4 className="font-display text-base font-bold text-[#0b2545] mt-0.5">
                  {activeSlide.title}
                </h4>
                <ul className="mt-3 space-y-2">
                  {activeSlide.takeaways.map((point, idx) => (
                    <li
                      key={idx}
                      className="text-sm text-slate-700 leading-relaxed flex items-start gap-2"
                    >
                      <span className="font-mono text-xs font-bold text-[#0d9488] mt-1">
                        0{idx + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-slate-500">
                    Themen direkt anspringen ({audioChapters.length})
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                    <Lock className="w-3 h-3" />
                    <span>Fest gespeichert</span>
                  </span>
                </div>
                <div className="space-y-1.5 lg:max-h-[290px] lg:overflow-y-auto lg:pr-1">
                  {audioChapters.map((ch, idx) => {
                    const active = idx === activeChapterIdx;
                    return (
                      <button
                        key={ch.label}
                        type="button"
                        onClick={() => seekTo(ch.timeSec, true)}
                        className={`w-full min-h-[44px] text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer touch-manipulation ${
                          active
                            ? 'bg-emerald-50 border-emerald-400 text-[#0b2545] shadow-xs'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <Play
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-[#0d9488] fill-[#0d9488]' : 'text-slate-400'
                              }`}
                            />
                            <span className="truncate">{ch.label}</span>
                          </span>
                          <span className="font-mono tabular-nums text-[#0d9488] shrink-0">
                            {formatTime(ch.timeSec)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Dedicated Audio Podcast Studio */}
      {mediaMode === 'audio' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={togglePlay}
                disabled={!hasAudioSource}
                aria-label={isPlaying ? 'Audio pausieren' : 'Audio abspielen'}
                className="w-14 h-14 rounded-2xl bg-[#0b2545] hover:bg-[#133868] disabled:opacity-45 disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 cursor-pointer shadow-sm transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6" />
                ) : (
                  <Play className="w-6 h-6 ml-0.5" />
                )}
              </button>
              <div>
                <p className="text-xs font-semibold text-[#0d9488]">
                  Kompakt-Audio · {resolvedDurationLabel}
                </p>
                <h4 className="font-display text-lg sm:text-xl font-bold text-[#0b2545]">
                  {resolvedAudioTitle}
                </h4>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {([0.85, 1, 1.25, 1.5] as const).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold tabular-nums border cursor-pointer ${
                    playbackRate === rate
                      ? 'bg-[#0b2545] text-white border-[#0b2545]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {rate}x
                </button>
              ))}
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium">
                <Lock className="w-3.5 h-3.5 text-[#0d9488]" />
                <span>Gespeichert</span>
              </span>
            </div>
          </div>

          {/* Strict RBAC Admin Audio Upload Bar (visible only for logged-in Admins) */}
          {isAdmin && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#0f766e]">
                    Admin-Werkzeug · Eigenes Audio für alle Schüler hochladen
                  </p>
                  <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                    Lade deine fertige MP3-/M4A-/WAV-Datei direkt hier auf den Server hoch. Sobald der Upload abgeschlossen ist, können alle Schüler sie hören – und ich kann Folien und Kapitelmarker exakt synchronisieren.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={uploadingAudio}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0b2545] hover:bg-[#133868] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>
                      {uploadingAudio
                        ? `Upload läuft${uploadProgress !== null ? ` (${uploadProgress}%)` : '...'}`
                        : uploadedAudio
                        ? 'Audio ersetzen'
                        : 'Audio hochladen'}
                    </span>
                  </button>
                  {uploadedAudio && (
                    <button
                      type="button"
                      disabled={uploadingAudio}
                      onClick={() => void handleRemoveUploadedAudio()}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Entfernen</span>
                    </button>
                  )}
                </div>
              </div>

              {uploadingAudio && uploadProgress !== null && (
                <div className="w-full h-2 rounded-full bg-emerald-200/70 overflow-hidden">
                  <div
                    className="h-full bg-[#0d9488] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}

              {uploadedAudio && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-950 bg-white border border-emerald-200 rounded-xl px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    {uploadedAudio.storageScope === 'server'
                      ? `Für alle freigegeben: ${uploadedAudio.fileName} (${formatAudioFileSize(
                          uploadedAudio.fileSize
                        )})`
                      : `Nur lokal aktiv: ${uploadedAudio.fileName} (${formatAudioFileSize(
                          uploadedAudio.fileSize
                        )})`}
                  </span>
                </div>
              )}

              {uploadStatus && (
                <p className="text-xs font-medium text-emerald-900">{uploadStatus}</p>
              )}
              {uploadError && (
                <p role="alert" className="text-xs font-semibold text-rose-700">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {!hasAudioSource && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                Für diese Einheit wurde noch keine Audiodatei hinterlegt — alle Kapitelmarker springen unten beim Antippen direkt zur passenden Folie.
              </span>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d9488] hover:bg-[#0f766e] font-semibold text-white cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Audio jetzt hochladen</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMediaMode('synced')}
                  className="px-3 py-2 rounded-lg bg-white border border-slate-200 hover:border-[#0d9488] font-semibold text-[#0b2545] cursor-pointer"
                >
                  Zur Folien-Bühne
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0d9488] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500">
              <span>{formatTime(currentTime)}</span>
              <span>{resolvedDurationLabel}</span>
            </div>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.2}
              value={currentTime}
              disabled={!hasAudioSource}
              onChange={(e) => seekTo(Number(e.target.value), false)}
              aria-label="Audio-Fortschritt"
              className="w-full h-8 accent-[#0d9488] cursor-pointer disabled:opacity-45 touch-manipulation"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {audioChapters.map((ch, idx) => {
              const active = idx === activeChapterIdx;
              return (
                <button
                  key={ch.label}
                  type="button"
                  onClick={() => seekTo(ch.timeSec, true)}
                  className={`text-left p-4 min-h-[44px] rounded-xl border transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? 'bg-emerald-50 border-emerald-400 shadow-xs'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-2 font-display font-bold text-sm text-[#0b2545] min-w-0">
                      <Play
                        className={`w-3.5 h-3.5 shrink-0 ${
                          active ? 'text-[#0d9488] fill-[#0d9488]' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{ch.label}</span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#0d9488] tabular-nums shrink-0">
                      {formatTime(ch.timeSec)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {ch.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mode 3: Dedicated Native Video Player (.mp4 / .webm) */}
      {mediaMode === 'video' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h4 className="font-display text-lg font-bold text-[#0b2545]">
                Direkter Video-Player
              </h4>
              <p className="text-sm text-slate-600 mt-0.5">{videoNote}</p>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium shrink-0 self-start sm:self-center">
              <Lock className="w-3.5 h-3.5 text-[#0d9488]" />
              <span>Schreibgeschützt</span>
            </span>
          </div>

          {hasVideoSource && initialVideoUrl ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5 text-[#0d9488] font-semibold">
                  <Film className="w-3.5 h-3.5 shrink-0" />
                  <span>{videoTitle || 'Original-Erklärvideo'}</span>
                </span>
                {youtubeEmbedUrl && (
                  <a
                    href={initialVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0b2545]"
                  >
                    <span>Auf YouTube öffnen</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              {youtubeEmbedUrl ? (
                <div className="w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-200">
                  <iframe
                    key={youtubeEmbedUrl}
                    src={youtubeEmbedUrl}
                    title={videoTitle || 'Unterrichts-Video'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              ) : (
                <video
                  key={initialVideoUrl}
                  src={initialVideoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full max-h-[520px] rounded-2xl bg-slate-950 border border-slate-200"
                />
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center space-y-3">
              <Film className="w-9 h-9 text-[#0d9488] mx-auto" />
              <p className="text-sm font-semibold text-[#0b2545]">
                Erklärvideo folgt in einem späteren Update
              </p>
              <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
                Die komplette Audio-Vorlesung ist bereits fest im Tab <strong>Folien-Video</strong> und <strong>Audio</strong> hinterlegt — dort kannst du alle {slides.length} Folien inklusive Kapitel-Sprüngen direkt abspielen.
              </p>
              <button
                type="button"
                onClick={() => setMediaMode('synced')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0d9488] text-white text-xs font-semibold hover:bg-[#0f766e] cursor-pointer"
              >
                <Presentation className="w-4 h-4" />
                <span>Synchronisiertes Folien-Video starten</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Full 12-Slide Original PowerPoint Deck Gallery */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              1:1 Originalmaterial aus deinem Unterricht
            </p>
            <h4 className="font-display text-lg font-bold text-[#0b2545]">
              Alle {slides.length} PowerPoint-Folien zum Durchblättern &amp; Vergrößern
            </h4>
          </div>
          <span className="text-xs text-slate-500">
            Klicke auf eine Folie zum Vergrößern oder Synchronisieren
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {slides.map((slide, idx) => {
            const isActive = idx === activeSlideIdx && mediaMode === 'synced';
            const isPlayingThisSlide =
              isPlaying && manualSlideIdx === null && syncedSlideIdx === idx;
            const hasSlideAudio =
              hasAudioSource && typeof slide.audioStartSec === 'number';
            return (
              <article
                key={slide.id}
                className={`bg-white rounded-2xl border overflow-hidden transition-all flex flex-col ${
                  isActive
                    ? 'border-[#0d9488] ring-2 ring-[#0d9488]/20'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setZoomedSlideIdx(idx)}
                  aria-label={`${slide.title} vergrößern`}
                  className="relative aspect-video bg-[#efede8] overflow-hidden group cursor-pointer text-left touch-manipulation"
                >
                  <img
                    src={slide.imageUrl}
                    alt={slide.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#0b2545]/85 text-white font-mono text-[11px] font-semibold tabular-nums">
                    {String(slide.slideNumber).padStart(2, '0')}
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0b2545]/80 text-white text-[11px] font-semibold backdrop-blur-xs">
                    <Maximize2 className="w-3 h-3" />
                    <span>Vergrößern</span>
                  </span>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h5 className="font-display font-bold text-sm text-[#0b2545]">
                      {slide.title}
                    </h5>
                    <ul className="mt-2 space-y-1">
                      {slide.takeaways.map((t, tIdx) => (
                        <li
                          key={tIdx}
                          className="text-xs text-slate-600 leading-relaxed"
                        >
                          • {t}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    {hasSlideAudio ? (
                      <button
                        type="button"
                        onClick={() => playOrToggleSlide(idx)}
                        aria-label={
                          isPlayingThisSlide
                            ? `${slide.title} pausieren`
                            : `${slide.title} ab ${formatTime(slide.audioStartSec ?? 0)} abspielen`
                        }
                        className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-bold tabular-nums cursor-pointer transition-colors touch-manipulation ${
                          isPlayingThisSlide
                            ? 'bg-[#0d9488] text-white shadow-xs'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-[#0f5c4d] border border-emerald-200'
                        }`}
                      >
                        {isPlayingThisSlide ? (
                          <Pause className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                        )}
                        <span>
                          {isPlayingThisSlide ? 'Pause' : 'Abspielen'} ·{' '}
                          {formatTime(slide.audioStartSec ?? 0)}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setManualSlideIdx(idx);
                          scrollToStage();
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-emerald-50 text-xs font-semibold text-[#0d9488] hover:bg-emerald-100 cursor-pointer touch-manipulation"
                      >
                        Auf Bühne zeigen
                      </button>
                    )}

                    <div className="flex items-center gap-1">
                      {hasSlideAudio && (
                        <button
                          type="button"
                          onClick={() => {
                            setManualSlideIdx(idx);
                            scrollToStage();
                          }}
                          className="min-h-[44px] px-2.5 text-xs font-semibold text-slate-600 hover:text-[#0b2545] cursor-pointer touch-manipulation"
                        >
                          Bühne
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setZoomedSlideIdx(idx)}
                        className="min-h-[44px] px-2.5 text-xs font-semibold text-[#0b2545] hover:text-[#0d9488] cursor-pointer touch-manipulation"
                      >
                        Öffnen
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Compact Sticky Mobile Audio Mini-Player (sits cleanly above the 64px studio bottom nav) */}
      {hasAudioSource &&
        (isPlaying || currentTime > 0) &&
        zoomedSlideIdx === null &&
        !miniPlayerDismissed &&
        activeSlide && (
          <div
            data-testid="mobile-audio-miniplayer"
            className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] inset-x-2.5 z-30 rounded-2xl bg-[#0b2545]/95 backdrop-blur-md text-white border border-emerald-300/35 shadow-xl px-3 py-2 flex items-center gap-2.5"
          >
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Audio pausieren' : 'Audio abspielen'}
              className="w-11 h-11 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 ml-0.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setZoomedSlideIdx(activeSlideIdx)}
              className="flex-1 min-w-0 text-left cursor-pointer touch-manipulation"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-300 tabular-nums">
                <span>
                  Folie {String(activeSlide.slideNumber).padStart(2, '0')}/{slides.length}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {formatTime(currentTime)} / {resolvedDurationLabel}
                </span>
              </div>
              <p className="text-xs font-bold truncate leading-snug">
                {activeSlide.title}
              </p>
            </button>

            <button
              type="button"
              onClick={scrollToStage}
              className="min-h-[38px] px-2.5 rounded-lg bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white shrink-0 cursor-pointer touch-manipulation"
            >
              Bühne
            </button>

            {!isPlaying && (
              <button
                type="button"
                onClick={() => setMiniPlayerDismissed(true)}
                aria-label="Mini-Player ausblenden"
                className="w-9 h-9 rounded-lg text-white/70 hover:text-white flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

      {/* Slide Zoom Lightbox with Prev/Next Durchblättern + Direct Audio Playback */}
      {zoomedSlide && zoomedSlideIdx !== null && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/88 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={zoomedSlide.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomedSlideIdx(null);
          }}
        >
          <div
            data-testid="slide-zoom-lightbox"
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartXRef.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
              const dx = endX - touchStartXRef.current;
              touchStartXRef.current = null;
              if (Math.abs(dx) > 50) {
                setZoomedSlideIdx((prev) => {
                  if (prev === null) return null;
                  return dx < 0
                    ? (prev + 1) % slides.length
                    : (prev - 1 + slides.length) % slides.length;
                });
              }
            }}
          >
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-[11px] font-mono font-bold text-[#0d9488] tabular-nums">
                  Folie {zoomedSlide.slideNumber} von {slides.length}
                </span>
                <h4 className="font-display font-bold text-sm sm:text-base text-[#0b2545] truncate">
                  {zoomedSlide.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setZoomedSlideIdx(null)}
                aria-label="Folie schließen"
                className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0 touch-manipulation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative bg-[#efede8] shrink-0">
              <img
                src={zoomedSlide.imageUrl}
                alt={zoomedSlide.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[52dvh] sm:max-h-[60vh] object-contain mx-auto"
              />
              <button
                type="button"
                onClick={() =>
                  setZoomedSlideIdx(
                    (zoomedSlideIdx - 1 + slides.length) % slides.length
                  )
                }
                aria-label="Vorherige Folie in Großansicht"
                className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/92 text-[#0b2545] shadow-md flex items-center justify-center hover:bg-white cursor-pointer touch-manipulation"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoomedSlideIdx((zoomedSlideIdx + 1) % slides.length)
                }
                aria-label="Nächste Folie in Großansicht"
                className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/92 text-[#0b2545] shadow-md flex items-center justify-center hover:bg-white cursor-pointer touch-manipulation"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Lightbox Audio Play + Prev/Next Controls */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              {hasAudioSource && typeof zoomedSlide.audioStartSec === 'number' ? (
                <button
                  type="button"
                  onClick={() => playOrToggleSlide(zoomedSlideIdx)}
                  className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors touch-manipulation flex-1 sm:flex-initial ${
                    isPlaying &&
                    manualSlideIdx === null &&
                    syncedSlideIdx === zoomedSlideIdx
                      ? 'bg-[#0b2545] text-white'
                      : 'bg-[#0d9488] hover:bg-[#0f766e] text-white shadow-xs'
                  }`}
                >
                  {isPlaying &&
                  manualSlideIdx === null &&
                  syncedSlideIdx === zoomedSlideIdx ? (
                    <>
                      <Pause className="w-4 h-4 shrink-0" />
                      <span>
                        Pause · {formatTime(currentTime)}
                      </span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      <span>
                        Ab Folie {zoomedSlide.slideNumber} abspielen (
                        {formatTime(zoomedSlide.audioStartSec)})
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <span className="text-xs font-semibold text-slate-500">
                  Tippe auf Pfeile oder wische zum Durchblättern
                </span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setZoomedSlideIdx(
                      (zoomedSlideIdx - 1 + slides.length) % slides.length
                    )
                  }
                  className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0b2545] cursor-pointer touch-manipulation"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Zurück</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setZoomedSlideIdx((zoomedSlideIdx + 1) % slides.length)
                  }
                  className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0b2545] cursor-pointer touch-manipulation"
                >
                  <span>Weiter</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 bg-white border-t border-slate-200 space-y-1.5 overflow-y-auto">
              {zoomedSlide.takeaways.map((t, i) => (
                <p key={i} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  • {t}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
