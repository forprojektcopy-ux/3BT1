import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Film,
  FolderUp,
  Gamepad2,
  Headphones,
  Image as ImageIcon,
  Keyboard,
  Layers,
  Link2,
  Music,
  Network,
  Pen,
  PenTool,
  Plus,
  ShieldCheck,
  StickyNote,
  Trash2,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { SUBJECTS, SUBJECT_MAP } from '../constants/subjects';
import { GAME_ART_ASSETS } from '../game/gameTypes';
import type { StudentNoteDoc, SubjectId, TestItem } from '../types';
import type { AdminMaterialItem } from '../utils/adminMaterialsStore';
import { filterNotesBySubject } from '../utils/mitschriftStore';
import { filterTestsBySubject } from '../utils/validation';
import { MascotAvatar } from './MascotAvatar';
import type { StudioStepId } from './studio/LearningUnitStudio';

interface TestsViewProps {
  tests: TestItem[];
  loading: boolean;
  isAdmin?: boolean;
  ownNotes?: StudentNoteDoc[];
  classNotes?: StudentNoteDoc[];
  notesLoading?: boolean;
  onCreateNote?: (subject: SubjectId) => void;
  onOpenNote?: (note: StudentNoteDoc, readOnly?: boolean) => void;
  onDeleteNote?: (noteId: string) => void;
  onOpenAdminUpload?: () => void;
  sharedMaterials?: AdminMaterialItem[];
  onSelectTest: (test: TestItem, initialStep?: StudioStepId) => void;
  onLaunchGame: (unitId?: string, openLeaderboard?: boolean) => void;
}

const DEFAULT_ANATOMY_HERO_IMAGE = '/src/assets/images/anatomy_bone_hero_1797007995497.jpg';

function hasMediaContent(unit: NonNullable<TestItem['unit']>): boolean {
  return unit.slides.length > 0 || Boolean(unit.audioUrl) || Boolean(unit.videoUrl);
}

function buildQuickTiles(unit: NonNullable<TestItem['unit']>): {
  step: StudioStepId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] {
  if (!hasMediaContent(unit) || unit.hideMedia) {
    const isOpenSections = unit.practiceTests.some(
      (v) => v.mode === 'open_sections'
    );
    const isThreeColumn = unit.hideFlashcards || unit.flashcardDecks.length === 0;
    const tiles: {
      step: StudioStepId;
      title: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
    }[] = [
      {
        step: 'summary',
        title: isThreeColumn ? 'Lernzettel' : 'Lernzettel & Labore',
        subtitle: unit.quickTileSummarySubtitle || '8 Kapitel · Interaktive Labore',
        icon: BookOpen,
      },
      {
        step: 'mindmap',
        title: isThreeColumn ? 'Mindmap' : 'Interaktive Mindmap',
        subtitle: 'Alle Themenäste vernetzt',
        icon: Network,
      },
    ];
    if (!unit.hideFlashcards && unit.flashcardDecks.length > 0) {
      tiles.push({
        step: 'flashcards',
        title: '3-Level Karten',
        subtitle: 'Grün · Orange · Rot',
        icon: Layers,
      });
    }
    tiles.push({
      step: 'practice',
      title: isThreeColumn ? 'Probetests' : 'Probetests & Note',
      subtitle: isOpenSections
        ? 'Rechnungen · Theorie · Beispiele'
        : 'Rechnungen, Theorie & Diagramme',
      icon: ClipboardCheck,
    });
    return tiles;
  }

  return [
    {
      step: 'media',
      title: `Audio & ${unit.slides.length} Folien`,
      subtitle: 'Podcast + PowerPoint 1:1',
      icon: Headphones,
    },
    {
      step: 'summary',
      title: 'Zusammenfassung',
      subtitle: unit.quickTileSummarySubtitle || 'Aufbau, B-K-B & 5 Typen',
      icon: BookOpen,
    },
    {
      step: 'flashcards',
      title: '3-Level Karten',
      subtitle: 'Grün · Orange · Rot',
      icon: Layers,
    },
    {
      step: 'practice',
      title: 'Probetests & Note',
      subtitle: 'Fragen, Bilder & Maskottchen',
      icon: ClipboardCheck,
    },
  ];
}

function formatNoteUpdated(ms?: number): string {
  if (!ms) return 'Gerade eben';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function TestsView({
  tests,
  loading,
  isAdmin = false,
  ownNotes = [],
  classNotes = [],
  notesLoading = false,
  onCreateNote,
  onOpenNote,
  onDeleteNote,
  onOpenAdminUpload,
  sharedMaterials = [],
  onSelectTest,
  onLaunchGame,
}: TestsViewProps) {
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>(
    SUBJECTS[0]?.id || 'anatomie'
  );
  const [heroImgFailedById, setHeroImgFailedById] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeSubjectMeta = SUBJECT_MAP[selectedSubject] || SUBJECTS[0];

  const filteredTests = useMemo(
    () => filterTestsBySubject(tests, selectedSubject),
    [tests, selectedSubject]
  );

  const subjectOwnNotes = useMemo(
    () => filterNotesBySubject(ownNotes, selectedSubject),
    [ownNotes, selectedSubject]
  );

  const subjectClassNotes = useMemo(
    () => (isAdmin ? filterNotesBySubject(classNotes, selectedSubject) : []),
    [isAdmin, classNotes, selectedSubject]
  );

  const playableUnits = useMemo(
    () => tests.filter((t) => Boolean(t.unit && t.unit.practiceTests.length > 0)),
    [tests]
  );

  return (
    <section aria-label="Tests und Lernmaterial" className="space-y-5 sm:space-y-6">
      <div className="bg-gradient-to-br from-[#0b2545] via-[#0d9488] to-[#16a34a] text-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-emerald-200 mb-1">
            Klasse 3BT1 · Prüfungsvorbereitung
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold mb-1.5 text-balance">
            Tests &amp; Interaktive Lernstudios
          </h2>
          <p className="text-xs sm:text-sm text-white/90 max-w-2xl leading-relaxed">
            Wähle ein Fach oder starte direkt eine Lerneinheit mit PowerPoint-Folien,
            Audio-Podcast, Mindmap, 3-Level-Karteikarten und Probetests.
          </p>
        </div>

        {isAdmin && onOpenAdminUpload && (
          <button
            type="button"
            onClick={onOpenAdminUpload}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-white hover:bg-emerald-50 text-[#0b2545] text-xs sm:text-sm font-bold shadow-sm cursor-pointer shrink-0 self-start sm:self-center transition-colors"
          >
            <Upload className="w-4 h-4 text-[#0d9488]" />
            <span>MP3 &amp; Material hochladen</span>
          </button>
        )}
      </div>

      {/* 3BT1 Bio-Flug Lernspiel Launcher Card (wide banner on desktop, square icon on mobile) */}
      <div
        id="biofly-game-launcher"
        className="bg-white rounded-3xl border border-[#d8e6df] shadow-sm overflow-hidden"
      >
        <button
          type="button"
          onClick={() => onLaunchGame('all')}
          aria-label="3BT1 Bio-Flug Lernspiel öffnen"
          className="relative block w-full bg-gradient-to-r from-[#00b5fb] to-[#00d2be] overflow-hidden group cursor-pointer text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0d9488]/40"
        >
          {/* Wide Banner Icon for Tablet/Desktop (4:1 full edge-to-edge) */}
          <img
            src={GAME_ART_ASSETS.iconBannerWide}
            alt="3BT1 Bio-Flug Lernspiel Banner"
            className="hidden sm:block w-full max-h-[280px] object-cover object-center group-hover:scale-[1.015] transition-transform duration-300"
          />
          {/* Square Icon for Mobile Portrait */}
          <img
            src={GAME_ART_ASSETS.iconSquare}
            alt="3BT1 Bio-Flug Lernspiel Icon"
            className="block sm:hidden w-full max-h-[300px] object-contain mx-auto group-hover:scale-[1.02] transition-transform duration-300"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0b2545]/75 via-[#0b2545]/25 to-transparent" />
          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-white">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b2545]/85 text-emerald-300 text-xs font-bold">
              <Gamepad2 className="w-3.5 h-3.5" />
              Interaktives Lernspiel
            </span>
            <span className="text-xs font-bold bg-[#0d9488] px-3 py-1 rounded-lg shadow">
              Jetzt spielen
            </span>
          </div>
        </button>

        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <img
              src={GAME_ART_ASSETS.iconSquare}
              alt="Bio-Flug App-Icon"
              className="hidden sm:block w-14 h-14 rounded-2xl object-cover border border-[#d8e6df] shadow-xs shrink-0"
            />
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0b2545] leading-tight">
                3BT1 Bio-Flug · Schirmflug-Quiz
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed max-w-2xl">
                Schwebe mit dem 3BT1-Maskottchen durch Vögel, Viren &amp; Gaswolken und
                löse an jedem Wissens-Strang eine Prüfungsfrage der gewählten Untereinheit.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:max-w-[56%] lg:justify-end">
            {playableUnits.map((u) => (
              <button
                key={`game-unit-${u.id}`}
                type="button"
                onClick={() => onLaunchGame(u.id)}
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-[#0d9488] text-xs font-bold text-[#0b2545] cursor-pointer transition-colors"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-[#0d9488]" />
                <span>
                  {u.id === 'anatomie-knochen-1'
                    ? 'Knochen spielen'
                    : u.id === 'anatomie-bindegewebe-2'
                    ? 'Bindegewebe spielen'
                    : u.id === 'anatomie-gefaesssystem-3'
                    ? 'Gefäßsystem spielen'
                    : u.id === 'anatomie-herz-4'
                    ? 'Herz spielen'
                    : u.id === 'physik-schwingungen-1'
                    ? 'Physik spielen'
                    : u.id === 'mathe-trigonometrie-1'
                    ? 'Trigonometrie spielen'
                    : u.title}
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => onLaunchGame('all', true)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <Trophy className="w-4 h-4 text-amber-600" />
              <span>Bestenliste</span>
            </button>
            <button
              type="button"
              onClick={() => onLaunchGame('all')}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <Gamepad2 className="w-4 h-4" />
              <span>Spiel öffnen</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile horizontal scroll rail, wraps cleanly on tablet/desktop — Alle Fächer entfernt */}
      <div
        id="test-filters"
        className="flex sm:flex-wrap gap-2 overflow-x-auto sm:overflow-visible no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1"
        role="group"
        aria-label="Fach auswählen"
      >
        {SUBJECTS.map((subj) => {
          const isSelected = selectedSubject === subj.id;
          const noteCount = ownNotes.filter((n) => n.subject === subj.id).length;
          return (
            <button
              key={subj.id}
              type="button"
              onClick={() => {
                setConfirmDeleteId(null);
                setSelectedSubject(subj.id);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isSelected
                  ? 'bg-[#0b2545] text-white border-transparent shadow-xs'
                  : 'bg-white text-slate-700 border-[#d8e6df] hover:text-[#0b2545]'
              }`}
            >
              <span>{subj.label}</span>
              {noteCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                    isSelected
                      ? 'bg-emerald-400/25 text-emerald-200'
                      : 'bg-emerald-50 text-[#0d9488]'
                  }`}
                >
                  {noteCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Fach-Workspace Header + Mitschrift schreiben (in jedem Fach verfügbar) */}
      <section
        id="mitschrift-workspace"
        aria-label={`Mitschrift schreiben in ${activeSubjectMeta?.label || selectedSubject}`}
        className="bg-white rounded-3xl border border-[#d8e6df] p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0b2545] to-[#0d9488] text-white flex items-center justify-center shrink-0 shadow-xs">
              <PenTool className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#0b2545]">
                  Mitschrift schreiben · {activeSubjectMeta?.label || selectedSubject}
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Tablet-Stift, Marker, Formen, Stellen-Radierer, Zoom sowie Bilder- &amp;
                PowerPoint-Import — direkt für {activeSubjectMeta?.label || selectedSubject}.
              </p>
            </div>
          </div>

          {onCreateNote && (
            <button
              type="button"
              id="create-mitschrift-btn"
              onClick={() => onCreateNote(selectedSubject)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 sm:px-5 rounded-xl bg-gradient-to-r from-[#0b2545] via-[#0d9488] to-[#0f766e] hover:opacity-95 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Neue Mitschrift</span>
            </button>
          )}
        </div>

        {notesLoading && subjectOwnNotes.length === 0 ? (
          <div className="py-5 text-center text-xs text-slate-500">
            Mitschriften werden geladen...
          </div>
        ) : subjectOwnNotes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#c9dcd4] bg-[#f8fbfa] px-4 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#0b2545]">
                Noch keine eigene Mitschrift in {activeSubjectMeta?.label || selectedSubject}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Starte eine leere, linierte, karierte oder gepunktete Seite — oder importiere
                eine PowerPoint-Präsentation direkt hinein.
              </p>
            </div>
            {onCreateNote && (
              <button
                type="button"
                onClick={() => onCreateNote(selectedSubject)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#0d9488] bg-white hover:bg-emerald-50 text-xs font-bold text-[#0b2545] cursor-pointer shrink-0"
              >
                <Pen className="w-3.5 h-3.5 text-[#0d9488]" />
                <span>Jetzt starten</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {subjectOwnNotes.map((note) => (
              <article
                key={note.id}
                className="rounded-2xl border border-[#d8e6df] bg-[#f8fbfa] p-4 flex flex-col justify-between gap-3 hover:border-[#0d9488] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 mb-1">
                    <span className="text-[#0d9488] font-bold">
                      {note.pageCount} {note.pageCount === 1 ? 'Seite' : 'Seiten'}
                    </span>
                    <span className="tabular-nums">
                      {formatNoteUpdated(note.updatedAtMs)}
                    </span>
                  </div>
                  <h4 className="font-display font-bold text-sm sm:text-base text-[#0b2545] line-clamp-2">
                    {note.title}
                  </h4>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#d8e6df]/70">
                  {onOpenNote && (
                    <button
                      type="button"
                      onClick={() => onOpenNote(note, false)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-[#0b2545] hover:bg-[#133868] text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Pen className="w-3.5 h-3.5" />
                      <span>Öffnen &amp; schreiben</span>
                    </button>
                  )}

                  {onDeleteNote && (
                    confirmDeleteId === note.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteNote(note.id);
                          }}
                          className="min-h-[40px] px-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Löschen
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] px-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-semibold cursor-pointer"
                        >
                          Nein
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(note.id)}
                        aria-label={`Mitschrift ${note.title} löschen`}
                        className="w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:border-red-200 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Admin: alle Schüler-Mitschriften in diesem Fach einsehen */}
        {isAdmin && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0d9488]" />
                <h4 className="font-display font-bold text-sm text-[#0b2545]">
                  Klassen-Mitschriften in {activeSubjectMeta?.label || selectedSubject} (
                  {subjectClassNotes.length})
                </h4>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Nur für Admins sichtbar
              </span>
            </div>

            {subjectClassNotes.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                In diesem Fach hat noch kein Schüler eine gespeicherte Cloud-Mitschrift erstellt.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {subjectClassNotes.map((cn) => (
                  <div
                    key={`admin-note-${cn.id}`}
                    className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#0f766e] truncate">
                        {cn.ownerName || 'Schüler'} · {cn.pageCount}{' '}
                        {cn.pageCount === 1 ? 'Seite' : 'Seiten'}
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-[#0b2545] truncate">
                        {cn.title}
                      </p>
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        {formatNoteUpdated(cn.updatedAtMs)}
                      </p>
                    </div>
                    {onOpenNote && (
                      <button
                        type="button"
                        onClick={() => onOpenNote(cn, true)}
                        className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl bg-white border border-emerald-300 hover:border-[#0d9488] text-xs font-bold text-[#0b2545] cursor-pointer shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#0d9488]" />
                        <span>Ansehen</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {loading ? (
        <div className="bg-white border border-[#d8e6df] rounded-2xl p-10 text-center text-slate-500 text-sm">
          Tests werden geladen...
        </div>
      ) : filteredTests.length === 0 ? (
        <div
          id="test-grid"
          className="bg-white border-2 border-dashed border-[#d8e6df] rounded-2xl p-8 sm:p-10 text-center"
        >
          <div className="w-20 h-24 mx-auto mb-3 flex items-center justify-center drop-shadow-[0_8px_14px_rgba(11,37,69,0.16)] animate-mascot-float">
            <MascotAvatar mood="neutral" className="w-full h-full" />
          </div>
          <h3 className="font-display text-lg font-bold text-[#0b2545] mb-1">
            Noch keine Tests vorhanden
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Sobald ein Test in diesem Fach ansteht, werden hier Zusammenfassungen,
            Aufgaben und Mindmaps veröffentlicht.
          </p>
        </div>
      ) : (
        <div
          id="test-grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {filteredTests.map((test) => {
            const meta = SUBJECT_MAP[test.subject];

            /* Visual Showcase Layout for full interactive Learning Units (like Anatomie) */
            if (test.unit) {
              const quickTiles = buildQuickTiles(test.unit);
              const unitHasMedia = hasMediaContent(test.unit);
              const defaultOpenStep: StudioStepId = unitHasMedia ? 'media' : 'summary';
              const labCount = test.unit.summarySections.filter((s) =>
                Boolean(s.visualWidget)
              ).length;
              const metaSummaryCounts = unitHasMedia
                ? `${test.unit.slides.length} Folien · 3 Karten-Level · ${test.unit.practiceTests.length} Probetests`
                : `${test.unit.summarySections.length} Kapitel · ${
                    labCount > 0 ? `${labCount} Labore` : '3 Karten-Level'
                  } · ${test.unit.practiceTests.length} Probetests`;
              const heroFailed = Boolean(heroImgFailedById[test.id]);
              const heroSrc = test.unit.heroImageUrl || DEFAULT_ANATOMY_HERO_IMAGE;
              const heroAlt =
                test.unit.heroImageAlt ||
                `Illustration zu ${test.title}`;

              return (
                <article
                  key={test.id}
                  className="md:col-span-2 lg:col-span-3 bg-white rounded-3xl border border-[#d8e6df] shadow-sm overflow-hidden transition-all"
                >
                  {/* Mobile: Clean Full-Image Card without quick-jump buttons */}
                  <button
                    type="button"
                    onClick={() => onSelectTest(test, defaultOpenStep)}
                    aria-label={`${test.title} öffnen`}
                    className="md:hidden relative block w-full aspect-[16/10] bg-[#f1f5f9] overflow-hidden group cursor-pointer text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0d9488]/40"
                  >
                    {!heroFailed ? (
                      <img
                        src={heroSrc}
                        alt={heroAlt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setHeroImgFailedById((prev) => ({
                            ...prev,
                            [test.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover object-center group-active:scale-[1.02] transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0b2545] to-[#0d9488] flex flex-col items-center justify-center p-6 text-white">
                        <BookOpen className="w-10 h-10 opacity-90 mb-2" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b2545]/92 via-[#0b2545]/35 to-transparent" />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-[#0b2545]/78 backdrop-blur-xs text-[11px] font-semibold text-emerald-300">
                        {test.unit.unitCode || meta?.label || test.subject}
                      </span>
                    </div>
                    <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3 text-white">
                      <div className="min-w-0">
                        <h3 className="font-display text-lg font-bold leading-snug text-balance">
                          {test.title}
                        </h3>
                        <p className="font-mono text-[11px] text-white/85 tabular-nums mt-0.5">
                          {metaSummaryCounts}
                        </p>
                      </div>
                      <span className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-xs border border-white/25 flex items-center justify-center shrink-0">
                        <ArrowRight className="w-4 h-4 text-white" />
                      </span>
                    </div>
                  </button>

                  {/* Tablet / Desktop: Full Visual Showcase + Quick-Jump Deck */}
                  <div className="hidden md:grid grid-cols-1 lg:grid-cols-12 items-stretch">
                    {/* Visual Illustration Stage */}
                    <button
                      type="button"
                      onClick={() => onSelectTest(test, defaultOpenStep)}
                      aria-label={`${test.title} öffnen`}
                      className="lg:col-span-5 relative min-h-[220px] sm:min-h-[280px] lg:min-h-full bg-[#f1f5f9] overflow-hidden group cursor-pointer text-left"
                    >
                      {!heroFailed ? (
                        <img
                          src={heroSrc}
                          alt={heroAlt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setHeroImgFailedById((prev) => ({
                              ...prev,
                              [test.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full min-h-[220px] bg-gradient-to-br from-[#0b2545] to-[#0d9488] flex flex-col items-center justify-center p-6 text-white">
                          <BookOpen className="w-12 h-12 opacity-90 mb-2" />
                          <span className="font-display font-bold text-base">
                            {test.title}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0b2545]/85 via-[#0b2545]/20 to-transparent" />
                      <div className="absolute bottom-4 left-4 right-4 text-white">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                          <span>{meta?.label || test.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{test.date}</span>
                        </div>
                        <div className="font-mono text-xs text-white/90 tabular-nums mt-0.5">
                          {metaSummaryCounts}
                        </div>
                      </div>
                    </button>

                    {/* Structured Interactive Module Deck */}
                    <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1.5">
                          <span className="text-[#0d9488]">
                            {meta?.label || test.subject}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{test.unit.unitCode}</span>
                        </div>

                        <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#0b2545] text-balance leading-tight">
                          {test.title}
                        </h3>

                        <p className="text-sm text-slate-600 leading-relaxed mt-2 max-w-2xl">
                          {unitHasMedia
                            ? 'Wähle direkt einen Lernbereich oder starte Schritt für Schritt mit Audio, PowerPoint-Folien und Probetest.'
                            : test.unit.hideFlashcards
                            ? 'Lerne mit der interaktiven Lernzusammenfassung und Mindmap — und trainiere anschließend im offenen Probetest mit Rechnungen, Theorie und Beispielen.'
                            : 'Wähle direkt einen Lernbereich oder starte Schritt für Schritt mit der interaktiven Lernzusammenfassung, Laboren und Probetests.'}
                        </p>

                        {/* Visual Interactive Quick-Jump Tiles */}
                        <div
                          className={`grid grid-cols-1 ${
                            quickTiles.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                          } gap-2.5 sm:gap-3 mt-5`}
                        >
                          {quickTiles.map((tile) => {
                            const Icon = tile.icon;
                            return (
                              <button
                                key={tile.step}
                                type="button"
                                onClick={() => onSelectTest(test, tile.step)}
                                className="flex items-center gap-3 p-3.5 min-h-[56px] rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/60 hover:border-[#0d9488] text-left transition-colors cursor-pointer group"
                              >
                                <span className="w-10 h-10 rounded-xl bg-white border border-slate-200 group-hover:border-[#0d9488] flex items-center justify-center text-[#0d9488] shrink-0">
                                  <Icon className="w-5 h-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block font-display text-sm font-bold text-[#0b2545] truncate">
                                    {tile.title}
                                  </span>
                                  <span className="block text-xs text-slate-500 truncate">
                                    {tile.subtitle}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectTest(test, 'mindmap')}
                            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#0b2545] cursor-pointer whitespace-nowrap"
                          >
                            <Network className="w-4 h-4 text-[#0d9488]" />
                            <span>Mindmap</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onLaunchGame(test.id)}
                            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 rounded-xl border border-[#0d9488]/35 bg-emerald-50/70 hover:bg-emerald-100 text-xs sm:text-sm font-bold text-[#0f766e] cursor-pointer whitespace-nowrap"
                          >
                            <img
                              src={GAME_ART_ASSETS.iconSquare}
                              alt=""
                              className="w-5 h-5 rounded-md object-cover shrink-0"
                            />
                            <span>Lernspiel</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectTest(test, defaultOpenStep)}
                          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-[#0b2545] hover:bg-[#133868] text-white text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <span>Lernstudio öffnen</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            }

            /* Interactive 1:1 PDF Worksheet Card (Tablet Stylus + Mobile Exercises) */
            if (test.worksheet) {
              const ws = test.worksheet;
              const wsCounts = `${ws.pages.length} Seiten 1:1 · Stift & Handy-Eingabe`;
              const wsHeroFailed = Boolean(heroImgFailedById[test.id]);
              const wsQuickTiles: {
                step: StudioStepId;
                title: string;
                subtitle: string;
                icon: React.ComponentType<{ className?: string }>;
              }[] = [
                {
                  step: 'summary',
                  title: '1:1 Blatt',
                  subtitle: 'Stift, Marker & Text',
                  icon: Pen,
                },
                {
                  step: 'practice',
                  title: 'Eintippen',
                  subtitle: 'Alle Aufgaben 1:1',
                  icon: Keyboard,
                },
                {
                  step: 'mindmap',
                  title: 'Zusatzblatt',
                  subtitle: 'Bar Chart 3 (Liniert)',
                  icon: FileText,
                },
              ];

              return (
                <article
                  key={test.id}
                  className="md:col-span-2 lg:col-span-3 bg-white rounded-3xl border border-[#d8e6df] shadow-sm overflow-hidden transition-all"
                >
                  {/* Mobile Showcase Button + Quick Mode Bar */}
                  <div className="md:hidden">
                    <button
                      type="button"
                      onClick={() => onSelectTest(test, 'summary')}
                      aria-label={`${test.title} öffnen`}
                      className="relative block w-full aspect-[16/10] bg-[#f1f5f9] overflow-hidden group cursor-pointer text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0d9488]/40"
                    >
                      {!wsHeroFailed ? (
                        <img
                          src={ws.heroImageUrl}
                          alt={ws.heroImageAlt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setHeroImgFailedById((prev) => ({
                              ...prev,
                              [test.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover object-top group-active:scale-[1.02] transition-transform duration-200"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#0b2545] to-[#0d9488] flex flex-col items-center justify-center p-6 text-white">
                          <FileText className="w-10 h-10 opacity-90 mb-2" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0b2545]/92 via-[#0b2545]/35 to-transparent" />
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-[#0b2545]/82 backdrop-blur-xs text-[11px] font-semibold text-emerald-300">
                          {ws.worksheetCode}
                        </span>
                      </div>
                      <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3 text-white">
                        <div className="min-w-0">
                          <h3 className="font-display text-lg font-bold leading-snug text-balance">
                            {test.title}
                          </h3>
                          <p className="font-mono text-[11px] text-white/85 tabular-nums mt-0.5">
                            {wsCounts}
                          </p>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-xs border border-white/25 flex items-center justify-center shrink-0">
                          <ArrowRight className="w-4 h-4 text-white" />
                        </span>
                      </div>
                    </button>
                    <div className="p-2.5 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectTest(test, 'summary')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 rounded-xl bg-[#0b2545] text-white text-xs font-bold cursor-pointer"
                      >
                        <Pen className="w-3.5 h-3.5" />
                        <span>1:1 Blatt (Stift)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTest(test, 'practice')}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 rounded-xl bg-white border border-slate-200 text-[#0b2545] text-xs font-bold cursor-pointer"
                      >
                        <Keyboard className="w-3.5 h-3.5 text-[#0d9488]" />
                        <span>Handy-Aufgaben</span>
                      </button>
                    </div>
                  </div>

                  {/* Tablet / Desktop Full Showcase */}
                  <div className="hidden md:grid grid-cols-1 lg:grid-cols-12 items-stretch">
                    <button
                      type="button"
                      onClick={() => onSelectTest(test, 'summary')}
                      aria-label={`${test.title} öffnen`}
                      className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#f1f5f9] overflow-hidden group cursor-pointer text-left"
                    >
                      {!wsHeroFailed ? (
                        <img
                          src={ws.heroImageUrl}
                          alt={ws.heroImageAlt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setHeroImgFailedById((prev) => ({
                              ...prev,
                              [test.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full min-h-[240px] bg-gradient-to-br from-[#0b2545] to-[#0d9488] flex flex-col items-center justify-center p-6 text-white">
                          <FileText className="w-12 h-12 opacity-90 mb-2" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0b2545]/88 via-[#0b2545]/20 to-transparent" />
                      <div className="absolute bottom-4 left-4 right-4 text-white">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                          <span>{meta?.label || test.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{test.date}</span>
                        </div>
                        <div className="font-mono text-xs text-white/90 tabular-nums mt-0.5">
                          {wsCounts}
                        </div>
                      </div>
                    </button>

                    <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-1.5">
                          <span className="text-[#0d9488]">
                            {meta?.label || test.subject}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ws.worksheetCode}</span>
                        </div>

                        <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#0b2545] text-balance leading-tight">
                          {test.title}
                        </h3>

                        <p className="text-sm text-slate-600 leading-relaxed mt-2 max-w-2xl">
                          {test.desc}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 mt-5">
                          {wsQuickTiles.map((tile) => {
                            const Icon = tile.icon;
                            return (
                              <button
                                key={tile.step}
                                type="button"
                                onClick={() => onSelectTest(test, tile.step)}
                                className="flex items-center gap-3 p-3.5 min-h-[56px] rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-emerald-50/60 hover:border-[#0d9488] text-left transition-colors cursor-pointer group"
                              >
                                <span className="w-10 h-10 rounded-xl bg-white border border-slate-200 group-hover:border-[#0d9488] flex items-center justify-center text-[#0d9488] shrink-0">
                                  <Icon className="w-5 h-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block font-display text-sm font-bold text-[#0b2545] truncate">
                                    {tile.title}
                                  </span>
                                  <span className="block text-xs text-slate-500 truncate">
                                    {tile.subtitle}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <a
                          href={ws.pdfUrl}
                          download="Bar_Charts_Describing_and_analysing_statistics.pdf"
                          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#0b2545] whitespace-nowrap"
                        >
                          <Download className="w-4 h-4 text-[#0d9488]" />
                          <span>Original-PDF herunterladen</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => onSelectTest(test, 'summary')}
                          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-[#0b2545] hover:bg-[#133868] text-white text-sm font-semibold cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <span>1:1 Arbeitsblatt öffnen</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            }

            /* Standard Firestore Test Card */
            return (
              <article
                key={test.id}
                onClick={() => onSelectTest(test)}
                className="bg-white rounded-2xl p-5 sm:p-6 border border-[#d8e6df] shadow-xs hover:shadow-md hover:border-[#0d9488] transition-all flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2 text-xs text-slate-500 font-semibold">
                    <span className="text-[#0d9488] uppercase tracking-wide">
                      {meta?.label || test.subject}
                    </span>
                    <span className="tabular-nums">{test.date}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#0b2545] mb-1.5">
                    {test.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed mb-4">
                    {test.desc}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTest(test);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#0d9488] hover:text-[#0b2545] cursor-pointer whitespace-nowrap"
                  >
                    <span>Lernmaterial öffnen</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Shared Admin MP3s & Study Materials (publicly accessible to all users) */}
      {sharedMaterials.length > 0 && (
        <section
          aria-label="Freigegebene MP3s und Materialien"
          className="bg-white rounded-3xl border border-[#d8e6df] p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0d9488] flex items-center justify-center shrink-0">
                <FolderUp className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-[#0b2545]">
                  Freigegebene MP3s &amp; Zusatzmaterialien
                </h3>
                <p className="text-xs text-slate-500">
                  Direkt hier anhören, ansehen oder herunterladen
                </p>
              </div>
            </div>
            {isAdmin && onOpenAdminUpload && (
              <button
                type="button"
                onClick={onOpenAdminUpload}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#d8e6df] bg-[#f7faf9] hover:border-[#0d9488] text-xs font-bold text-[#0b2545] cursor-pointer self-start sm:self-center"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#0d9488]" />
                <span>Verwalten</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sharedMaterials.map((item) => {
              const Icon =
                item.category === 'audio'
                  ? Music
                  : item.category === 'video'
                  ? Film
                  : item.category === 'image'
                  ? ImageIcon
                  : item.category === 'note'
                  ? StickyNote
                  : FileText;

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#d8e6df] bg-[#f8fbfa] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-xl bg-white border border-[#d8e6df] text-[#0d9488] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h4 className="font-display font-bold text-sm text-[#0b2545] truncate">
                          {item.title}
                        </h4>
                        {item.fileName && (
                          <p className="text-[11px] font-mono text-slate-500 truncate">
                            {item.fileName}
                          </p>
                        )}
                      </div>
                    </div>

                    {item.description && (
                      <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                        {item.description}
                      </p>
                    )}

                    {item.url && item.category === 'audio' && (
                      <audio
                        src={item.url}
                        controls
                        preload="metadata"
                        className="w-full h-10"
                      />
                    )}

                    {item.url && item.category === 'video' && (
                      <video
                        src={item.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full max-h-48 rounded-xl bg-slate-950 border border-slate-200"
                      />
                    )}

                    {item.url && item.category === 'image' && (
                      <img
                        src={item.url}
                        alt={item.title}
                        className="w-full max-h-48 object-contain rounded-xl bg-white border border-[#d8e6df]"
                      />
                    )}
                  </div>

                  {(item.url || item.externalUrl) && (
                    <div className="pt-2 border-t border-slate-200/70 flex items-center gap-2 flex-wrap">
                      {item.url && (
                        <a
                          href={item.url}
                          download={item.fileName || undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-white border border-slate-200 hover:border-[#0d9488] text-xs font-bold text-[#0b2545]"
                        >
                          <Download className="w-3.5 h-3.5 text-[#0d9488]" />
                          <span>Datei öffnen / laden</span>
                        </a>
                      )}
                      {item.externalUrl && (
                        <a
                          href={item.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-white border border-slate-200 hover:border-[#0d9488] text-xs font-bold text-[#0b2545]"
                        >
                          <Link2 className="w-3.5 h-3.5 text-[#0d9488]" />
                          <span>Link öffnen</span>
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}
