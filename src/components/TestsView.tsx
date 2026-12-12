import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Gamepad2,
  Headphones,
  Layers,
  Network,
} from 'lucide-react';
import { SUBJECTS, SUBJECT_MAP } from '../constants/subjects';
import { GAME_ART_ASSETS } from '../game/gameTypes';
import type { SubjectId, TestItem } from '../types';
import { filterTestsBySubject } from '../utils/validation';
import { MascotAvatar } from './MascotAvatar';
import type { StudioStepId } from './studio/LearningUnitStudio';

interface TestsViewProps {
  tests: TestItem[];
  loading: boolean;
  onSelectTest: (test: TestItem, initialStep?: StudioStepId) => void;
  onLaunchGame: (unitId?: string) => void;
}

const DEFAULT_ANATOMY_HERO_IMAGE = '/src/assets/images/anatomy_bone_hero_1797007995497.jpg';

function buildQuickTiles(unit: NonNullable<TestItem['unit']>): {
  step: StudioStepId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] {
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

export function TestsView({
  tests,
  loading,
  onSelectTest,
  onLaunchGame,
}: TestsViewProps) {
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>('all');
  const [heroImgFailedById, setHeroImgFailedById] = useState<Record<string, boolean>>({});

  const filteredTests = useMemo(
    () => filterTestsBySubject(tests, selectedSubject),
    [tests, selectedSubject]
  );

  const playableUnits = useMemo(
    () => tests.filter((t) => Boolean(t.unit && t.unit.practiceTests.length > 0)),
    [tests]
  );

  return (
    <section aria-label="Tests und Lernmaterial" className="space-y-5 sm:space-y-6">
      <div className="bg-gradient-to-br from-[#0b2545] via-[#0d9488] to-[#16a34a] text-white p-5 sm:p-7 rounded-2xl sm:rounded-3xl shadow-md">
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    : u.title}
                </span>
              </button>
            ))}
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

      {/* Mobile horizontal scroll rail, wraps cleanly on tablet/desktop */}
      <div
        id="test-filters"
        className="flex sm:flex-wrap gap-2 overflow-x-auto sm:overflow-visible no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1"
        role="group"
        aria-label="Fächer filtern"
      >
        <button
          type="button"
          onClick={() => setSelectedSubject('all')}
          className={`px-3.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            selectedSubject === 'all'
              ? 'bg-[#0b2545] text-white border-transparent shadow-xs'
              : 'bg-white text-slate-700 border-[#d8e6df] hover:text-[#0b2545]'
          }`}
        >
          Alle Fächer
        </button>
        {SUBJECTS.map((subj) => (
          <button
            key={subj.id}
            type="button"
            onClick={() => setSelectedSubject(subj.id)}
            className={`px-3.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              selectedSubject === subj.id
                ? 'bg-[#0b2545] text-white border-transparent shadow-xs'
                : 'bg-white text-slate-700 border-[#d8e6df] hover:text-[#0b2545]'
            }`}
          >
            {subj.label}
          </button>
        ))}
      </div>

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
                    onClick={() => onSelectTest(test, 'media')}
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
                          {test.unit.slides.length} Folien · 3 Karten-Level ·{' '}
                          {test.unit.practiceTests.length} Probetests
                        </p>
                      </div>
                      <span className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-xs border border-white/25 flex items-center justify-center shrink-0">
                        <ArrowRight className="w-4 h-4 text-white" />
                      </span>
                    </div>
                  </button>

                  {/* Tablet / Desktop: Full Visual Showcase + Quick-Jump Deck */}
                  <div className="hidden md:grid grid-cols-1 lg:grid-cols-12 items-stretch">
                    {/* Visual Anatomical Illustration Stage */}
                    <button
                      type="button"
                      onClick={() => onSelectTest(test, 'media')}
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
                          {test.unit.slides.length} Folien · 3 Karten-Level ·{' '}
                          {test.unit.practiceTests.length} Probetests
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
                          Wähle direkt einen Lernbereich oder starte Schritt für Schritt
                          mit Audio, PowerPoint-Folien und Probetest.
                        </p>

                        {/* 4 Visual Interactive Quick-Jump Tiles */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-5">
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
                          onClick={() => onSelectTest(test, 'media')}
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
    </section>
  );
}
