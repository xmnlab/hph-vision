import {
  describeReading,
  viewingDistanceM,
  type ChartOutcome,
} from './chartProtocol';

export const eyeLabels = {right: 'Right eye', left: 'Left eye'} as const;
export type Eye = keyof typeof eyeLabels;

export const baselineOptions = [
  'Without correction',
  'Usual distance correction',
] as const;
export type Baseline = (typeof baselineOptions)[number];

export const focusResponses = [
  'Red clearer',
  'Green clearer',
  'Same',
  'Unsure',
] as const;
export type FocusResponse = (typeof focusResponses)[number];

export const lensFields = [
  {name: 'sphere', label: 'Sphere (D)'},
  {name: 'cylinder', label: 'Cylinder (D)'},
  {name: 'axis', label: 'Axis (°)'},
] as const;

export type LensField = (typeof lensFields)[number]['name'];

export type Lens = Record<LensField, string>;

export const emptyLens = (): Lens => ({sphere: '', cylinder: '', axis: ''});

export type Reading = {
  correction: Baseline | Lens;
  chart: ChartOutcome;
  focus?: FocusResponse;
};

export type ExamResult = Record<Eye, Reading[]>;

const readNumber = (input: string): number | undefined => {
  const text = input.trim().replace(',', '.');
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ? Number(text) : undefined;
};

export const validateLens = ({sphere, cylinder, axis}: Lens) => {
  if (!sphere.trim()) {
    return 'Record the sphere, including zero for plano.';
  }

  const sphereValue = readNumber(sphere);
  const cylinderValue = readNumber(cylinder);
  const axisValue = readNumber(axis);

  if (
    !Number.isFinite(sphereValue) ||
    (cylinder.trim() && !Number.isFinite(cylinderValue))
  ) {
    return 'Enter a number for each recorded lens power.';
  }

  if (cylinderValue) {
    if (
      axisValue === undefined ||
      !Number.isInteger(axisValue) ||
      axisValue < 1 ||
      axisValue > 180
    ) {
      return 'Enter a whole-number axis from 1 to 180 for a nonzero cylinder.';
    }
  } else if (axis.trim()) {
    return 'Enter a nonzero cylinder before recording an axis.';
  }

  return undefined;
};

export const describeCorrection = (
  correction: Reading['correction'],
): string => {
  if (typeof correction === 'string') {
    return correction;
  }

  const fields = lensFields
    .filter(({name}) => correction[name].trim())
    .map(({name, label}) => `${label} ${readNumber(correction[name])}`);
  return `Trial lens — ${fields.join(', ')}`;
};

export const formatExamResult = (result: ExamResult): string => {
  const lines = [
    'HPH Vision — Distance letter testing',
    `Viewing distance: ${viewingDistanceM} m. Smallest size with at least 3 of 5 letters correct.`,
  ];

  for (const eye of ['right', 'left'] as const) {
    lines.push('', eyeLabels[eye]);
    if (result[eye].length === 0) {
      lines.push('Not tested.');
    }
    for (const reading of result[eye]) {
      lines.push(
        `${describeCorrection(reading.correction)}: ${describeReading(
          reading.chart,
        )}.`,
      );
      if (reading.focus) {
        lines.push(`Red–green preference: ${reading.focus}.`);
      }
    }
  }

  lines.push('', 'Prototype observations for clinician review.');
  return lines.join('\n');
};
