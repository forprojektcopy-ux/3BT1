import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Headphones,
  Layers,
  Network,
  X,
} from 'lucide-react';
import { SUBJECT_MAP } from '../../constants/subjects';
import { GAME_ART_ASSETS } from '../../game/gameTypes';
import type { TestItem } from '../../types';
import { FlashcardsModule } from './FlashcardsModule';
import { MediaAndSlidesModule } from './MediaAndSlidesModule';
import { MindmapModule } from './MindmapModule';
import { PracticeTestModule } from './PracticeTestModule';
import { SummaryModule } from './SummaryModule';

export type StudioStepId =
  | 'media'
  | 'summary'
  | 'mindmap'
  | 'flashcards'
  | 'practice';

interface LearningUnitStudioProps {
  test: TestItem;
  initialStep?: StudioStepId;
  onClose: () => void;
  onLaunchGame?: (unitId: string) => void;
}

function buildStudioSteps(unit: NonNullable<TestItem['unit']>): {
  id: StudioStepId;
  number: string;
  label: string;
  mobileLabel: string;
  comfortNote: string;
  icon: React.ComponentType<{ className?: string }>;
}[] {
  const isConnective = unit.summaryKind === 'connective_tissue';
  return [
    {
      id: 'media',
      number: '01',
      label: 'Audio, Video & Folien',
      mobileLabel: 'Folien',
      comfortNote: `Zuerst anhören & alle ${unit.slides.length} PowerPoint-Folien 1:1 ansehen`,
      icon: Headphones,
    },
    {
      id: 'summary',
      number: '02',
      label: 'Lernzusammenfassung',
      mobileLabel: 'Wissen',
      comfortNote: isConnective
        ? 'Interzellularsubstanz, Fett-, Knorpel- & Bindegewebs-Atlas'
        : 'Visuelle Anatomie, B-K-B/K-S-M-S-K & alle 5 Knochentypen',
      icon: BookOpen,
    },
    {
      id: 'mindmap',
      number: '03',
      label: 'Mindmap',
      mobileLabel: 'Mindmap',
      comfortNote: 'Zusammenhänge vernetzen & in NotebookLM öffnen',
      icon: Network,
    },
    {
      id: 'flashcards',
      number: '04',
      label: 'Karteikarten',
      mobileLabel: 'Karten',
      comfortNote: 'Grün (Leicht) · Orange (Mittel) · Rot (Schwer)',
      icon: Layers,
    },
    {
      id: 'practice',
      number: '05',
      label: 'Probetests & Note',
      mobileLabel: 'Test',
      comfortNote: 'Mehrere Varianten + Maskottchen-Notenauswertung',
      icon: ClipboardCheck,
    },
  ];
}

export function LearningUnitStudio({
  test,
  initialStep = 'media',
  onClose,
  onLaunchGame,
}: LearningUnitStudioProps) {
  const [activeStep, setActiveStep] = useState<StudioStepId>(initialStep);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveStep(initialStep);
  }, [initialStep, test.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const unit = test.unit;
  if (!unit) return null;

  const STUDIO_STEPS = buildStudioSteps(unit);
  const subjectMeta = SUBJECT_MAP[test.subject];
  const currentIdx = STUDIO_STEPS.findIndex((s) => s.id === activeStep);
  const currentStep = STUDIO_STEPS[currentIdx] || STUDIO_STEPS[0];

  const goToStep = (stepId: StudioStepId) => {
    setActiveStep(stepId);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      ref={scrollContainerRef}
      className="fixed inset-0 z-50 bg-[#f4f7f6] overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={test.title}
    >
      {/* Compact Sticky Header (single row on mobile to stay well under 15% sticky height cap) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Zurück zur Übersicht"
              className="inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] sm:px-3.5 sm:py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0b2545] cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Zurück</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 font-semibold truncate">
                <span className="text-[#0d9488] shrink-0">
                  {subjectMeta?.label || test.subject}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{unit.unitCode}</span>
              </div>
              <h2 className="font-display text-sm sm:text-lg font-bold text-[#0b2545] truncate">
                {test.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {onLaunchGame && (
              <button
                type="button"
                onClick={() => onLaunchGame(test.id)}
                aria-label={`${test.title} als Bio-Flug Spiel starten`}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-[#0d9488]/40 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-[#0f766e] cursor-pointer shrink-0 whitespace-nowrap"
              >
                <img
                  src={GAME_ART_ASSETS.iconSquare}
                  alt=""
                  className="w-5 h-5 rounded-md object-cover shrink-0"
                />
                <span className="hidden sm:inline">Bio-Flug Spiel</span>
              </button>
            )}
            <span className="text-[11px] sm:text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
              {currentIdx + 1}/{STUDIO_STEPS.length}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Lernstudio schließen"
              className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop Comfort-Step Stepper Strip */}
        <div className="hidden md:block border-t border-slate-100 bg-slate-50/80">
          <div
            className="max-w-7xl mx-auto px-6 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar"
            role="tablist"
            aria-label="Comfort-Schritte der Lerneinheit"
          >
            {STUDIO_STEPS.map((st, idx) => {
              const Icon = st.icon;
              const isActive = st.id === activeStep;
              const isDone = idx < currentIdx;
              return (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => goToStep(st.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#0b2545] text-white border-[#0b2545] shadow-xs'
                      : isDone
                      ? 'bg-emerald-50 text-emerald-950 border-emerald-200 hover:bg-emerald-100/70'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#0d9488]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono opacity-80">{st.number}.</span>
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content Stage (extra bottom padding on mobile for thumb nav bar & mini-player) */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-36 md:py-8 space-y-5 sm:space-y-8">
        {/* Comfort-Schritt Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-mono font-bold text-[#0d9488] tabular-nums">
              Comfort-Schritt {currentStep.number} von 0{STUDIO_STEPS.length}
            </div>
            <p className="text-xs sm:text-sm font-semibold text-[#0b2545] mt-0.5 leading-snug">
              {currentStep.comfortNote}
            </p>
          </div>
          <div className="w-full sm:w-48 h-2 bg-slate-100 rounded-full overflow-hidden shrink-0">
            <div
              className="h-full bg-[#0d9488] transition-all duration-300"
              style={{
                width: `${Math.round(((currentIdx + 1) / STUDIO_STEPS.length) * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Active Step View */}
        {activeStep === 'media' && (
          <MediaAndSlidesModule
            audioUrl={unit.audioUrl}
            audioTitle={unit.audioTitle}
            audioDurationLabel={unit.audioDurationLabel}
            audioChapters={unit.audioChapters}
            slides={unit.slides}
            videoUrl={unit.videoUrl}
            videoTitle={unit.videoTitle}
            videoNote={unit.videoNote}
          />
        )}

        {activeStep === 'summary' && (
          <SummaryModule
            intro={unit.summaryIntro}
            sections={unit.summarySections}
            sourceNote={unit.sourceNote}
            summaryKind={unit.summaryKind}
            summaryTitle={unit.summaryTitle || test.title}
            summaryBadge={unit.summaryBadge}
            heroImageUrl={unit.heroImageUrl}
            heroImageAlt={unit.heroImageAlt}
            slideCount={unit.slides.length}
          />
        )}

        {activeStep === 'mindmap' && (
          <MindmapModule
            root={unit.mindmapRoot}
            externalUrl={unit.mindmapExternalUrl}
            externalLabel={unit.mindmapExternalLabel}
          />
        )}

        {activeStep === 'flashcards' && (
          <FlashcardsModule
            key={`fc-${test.id}`}
            decks={unit.flashcardDecks}
            unitId={test.id}
          />
        )}

        {activeStep === 'practice' && (
          <PracticeTestModule
            key={`pt-${test.id}`}
            variants={unit.practiceTests}
            unitId={test.id}
            unitTitle={test.title}
          />
        )}

        {/* Bottom Comfort-Step Footer Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() =>
              currentIdx > 0 && goToStep(STUDIO_STEPS[currentIdx - 1].id)
            }
            disabled={currentIdx === 0}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-[#0b2545] hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {currentIdx > 0
                ? STUDIO_STEPS[currentIdx - 1].mobileLabel
                : 'Start'}
            </span>
          </button>

          <span className="hidden sm:inline text-xs font-mono text-slate-500 tabular-nums">
            Lerneinheit Schritt {currentIdx + 1} / {STUDIO_STEPS.length}
          </span>

          {currentIdx < STUDIO_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => goToStep(STUDIO_STEPS[currentIdx + 1].id)}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 min-h-[44px] rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
            >
              <span className="truncate">
                Weiter: {STUDIO_STEPS[currentIdx + 1].mobileLabel}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center gap-2 px-3 sm:px-5 min-h-[44px] rounded-xl bg-[#0b2545] hover:bg-[#133868] text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <span className="truncate">Abschließen</span>
            </button>
          )}
        </div>
      </main>

      {/* Mobile Fixed Thumb-Zone Tab Bar */}
      <nav
        aria-label="Mobile Lernstudio-Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-16 pb-[env(safe-area-inset-bottom)]"
      >
        {STUDIO_STEPS.map((st) => {
          const Icon = st.icon;
          const isActive = st.id === activeStep;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => goToStep(st.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] px-1 transition-colors cursor-pointer ${
                isActive ? 'text-[#0d9488]' : 'text-slate-500 hover:text-[#0b2545]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-semibold tracking-tight leading-none truncate max-w-full">
                {st.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
