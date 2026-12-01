export const viewingDistanceM = 2;
export const referenceWidthMm = 50;
export const chartLevels = [1, 0.8, 0.6, 0.4, 0.2, 0] as const;
export const letters = [
  'C',
  'D',
  'H',
  'K',
  'N',
  'O',
  'R',
  'S',
  'V',
  'Z',
] as const;
export type Letter = (typeof letters)[number];

const lettersPerLevel = 5;
const passCount = 3;

export const letterHeightMm = (level: number) => {
  const angleRadians = (5 * 10 ** level * Math.PI) / (180 * 60);
  return 2 * viewingDistanceM * 1000 * Math.tan(angleRadians / 2);
};

type LevelResult = {level: number; correct: number};

export type ChartOutcome = {
  best?: LevelResult;
  levels: LevelResult[];
};

export type ChartRun = {
  levels: readonly number[];
  index: number;
  shown: Letter[];
  correct: number;
  completed: LevelResult[];
};

const chooseLetters = (): Letter[] => {
  const pool: Letter[] = [...letters];
  return Array.from({length: lettersPerLevel}, () => {
    const index = Math.floor(Math.random() * pool.length);
    return pool.splice(index, 1)[0]!;
  });
};

const openLevel = (
  levels: readonly number[],
  index: number,
  completed: LevelResult[] = [],
): ChartRun => ({
  levels,
  index,
  completed,
  shown: chooseLetters(),
  correct: 0,
});

export const startChart = (levels: readonly number[]): ChartRun =>
  openLevel(levels, Math.max(0, levels.indexOf(0.6)));

export const recordLetter = (
  run: ChartRun,
  correct: boolean,
): {run: ChartRun} | {outcome: ChartOutcome} => {
  const shown = run.shown.slice(1);
  const correctCount = run.correct + Number(correct);

  if (shown.length > 0) {
    return {run: {...run, shown, correct: correctCount}};
  }

  const result = {level: run.levels[run.index]!, correct: correctCount};
  const levels = [...run.completed, result];
  const passed = correctCount >= passCount;
  const best = levels
    .filter(level => level.correct >= passCount)
    .reduce<LevelResult | undefined>(
      (smallest, level) =>
        !smallest || level.level < smallest.level ? level : smallest,
      undefined,
    );

  const nextIndex = passed ? run.index + 1 : run.index - 1;
  const shouldContinue =
    nextIndex >= 0 &&
    nextIndex < run.levels.length &&
    (passed || !best) &&
    !levels.some(level => level.level === run.levels[nextIndex]);

  return shouldContinue
    ? {run: openLevel(run.levels, nextIndex, levels)}
    : {outcome: {best, levels}};
};

export const describeReading = ({best, levels}: ChartOutcome): string => {
  if (!best) {
    const largest = Math.max(...levels.map(level => level.level));
    return `Could not read the largest tested size (${largest.toFixed(
      1,
    )} logMAR)`;
  }

  return `${best.level.toFixed(1)} logMAR letter size (${
    best.correct
  }/${lettersPerLevel} correct)`;
};
