import type {
  DiagramLabelTask,
  OpenQuestion,
  PracticeTestVariant,
} from '../types';

function shuffleItems<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  items.forEach((item) => {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  });
  return out;
}

/**
 * Generates a fresh randomized PracticeTestVariant from the pool of variants
 * belonging to the active learning unit (never mixing across different subjects/units).
 */
export function createRandomizedVariantFromPool(
  baseVariants: PracticeTestVariant[],
  seedNumber = 1,
  rng: () => number = Math.random
): PracticeTestVariant {
  const pool = baseVariants.slice(0, 2);
  const allSingle = dedupeById(pool.flatMap((v) => v.singleChoice));
  const allMulti = dedupeById(pool.flatMap((v) => v.multipleAnswer));
  const allOpen: OpenQuestion[] = dedupeById(pool.flatMap((v) => v.openQuestions));
  const allDiagrams: DiagramLabelTask[] = dedupeById(
    baseVariants.flatMap((v) => v.diagramTasks)
  );

  const singleLimit = Math.min(10, allSingle.length);
  const multiLimit = Math.min(10, allMulti.length);
  const openLimit = Math.min(4, allOpen.length);

  const mixSingle =
    seedNumber <= 1
      ? allSingle.filter((_, idx) => idx % 2 === 0).slice(0, singleLimit)
      : shuffleItems(allSingle, rng).slice(0, singleLimit);

  const mixMulti =
    seedNumber <= 1
      ? allMulti.filter((_, idx) => idx % 2 === 1).slice(0, multiLimit)
      : shuffleItems(allMulti, rng).slice(0, multiLimit);

  const mixOpen =
    seedNumber <= 1
      ? allOpen
          .filter((_, idx) => idx === 0 || idx === 1 || idx === 4 || idx === 5)
          .slice(0, openLimit)
      : shuffleItems(allOpen, rng).slice(0, openLimit);

  const diagrams =
    allDiagrams.length <= 2
      ? allDiagrams
      : seedNumber <= 1
      ? allDiagrams.slice(0, 3)
      : seedNumber % 2 === 0
      ? allDiagrams.slice(1, 3)
      : allDiagrams.slice(0, 3);

  return {
    id: seedNumber <= 1 ? 'variante-c' : `variante-mix-${seedNumber}`,
    title:
      seedNumber <= 1
        ? `Probetest C: Große Generalprobe (${diagrams.length} Grafiken)`
        : `Probetest Mix #${seedNumber}: Frische Prüfungs-Kombination`,
    subtitle:
      'Gemischte Prüfung aus Theorie, Fachbegriffen, Histologie & interaktiven Grafiken',
    estimatedMinutes: 22,
    singleChoice: mixSingle,
    multipleAnswer: mixMulti,
    openQuestions: mixOpen,
    diagramTasks: diagrams,
  };
}
