export const distancesCm = [90, 73, 60, 49, 40, 33, 27] as const;
export const directions = ['Right', 'Down', 'Left', 'Up'] as const;
export type Direction = (typeof directions)[number];

const symbolsPerPosition = 7;

// A 5-arcminute optotype, rescaled to maintain the same angle at each distance.
export const targetHeightMm = (distanceCm: number): number =>
  20 * distanceCm * Math.tan((5 * Math.PI) / (180 * 60 * 2));

export type Trial = {
  position: number;
  symbols: Direction[];
  correct: number;
  distances: number[];
  lastFailedCm?: number;
};

export type StudyResult =
  | {kind: 'measured'; nearCm: number; farCm: number}
  | {kind: 'inconclusive'};

const openPosition = (position: number, lastFailedCm?: number): Trial => ({
  position,
  symbols: Array.from(
    {length: symbolsPerPosition},
    () => directions[Math.floor(Math.random() * directions.length)]!,
  ),
  correct: 0,
  distances: [],
  lastFailedCm,
});

export const startEye = (): Trial => openPosition(0);

export const recordResponse = (
  trial: Trial,
  answer: Direction | 'Cannot tell',
  distanceCm: number,
): {trial: Trial} | {result: StudyResult} => {
  const symbols = trial.symbols.slice(1);
  const correct = trial.correct + Number(trial.symbols[0] === answer);
  const distances = [...trial.distances, distanceCm];
  if (symbols.length) {
    return {trial: {...trial, symbols, correct, distances}};
  }

  const mean =
    distances.reduce((sum, distance) => sum + distance, 0) / distances.length;
  if (correct >= 5) {
    return {
      result:
        trial.lastFailedCm && trial.lastFailedCm > mean
          ? {kind: 'measured', nearCm: mean, farCm: trial.lastFailedCm}
          : {kind: 'inconclusive'},
    };
  }

  const next = trial.position + 1;
  return next >= distancesCm.length
    ? {result: {kind: 'inconclusive'}}
    : {trial: openPosition(next, mean)};
};

export const opticalInterval = (
  nearCm: number,
  farCm: number,
): [number, number] => [
  Math.floor((-100 / nearCm) * 4) / 4,
  Math.ceil((-100 / farCm) * 4) / 4,
];

export const describeStudyResult = (result?: StudyResult): string => {
  if (result?.kind !== 'measured') {
    return result ? 'Inconclusive' : 'Skipped';
  }

  const [low, high] = opticalInterval(result.nearCm, result.farCm);
  return `Experimental far-point power: ${low.toFixed(2)} to ${high.toFixed(
    2,
  )} D (distance bracket: ${Math.round(result.nearCm)}–${Math.round(
    result.farCm,
  )} cm)`;
};
