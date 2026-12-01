export const VIEWING_DISTANCE_M = 2;
export const CALIBRATION_WIDTH_MM = 50;
export const TARGET_HEIGHT_MM = 15;

export const eyeLabels = {right: 'Right eye', left: 'Left eye'} as const;

export type Eye = keyof typeof eyeLabels;

export const comparisonResponses = [
  '1 clearer',
  '2 clearer',
  'Same',
  'Unsure',
] as const;

export type ComparisonResponse = (typeof comparisonResponses)[number];

export const lensFields = [
  {name: 'sphere', label: 'Sphere (D)'},
  {name: 'cylinder', label: 'Cylinder (D)'},
  {name: 'axis', label: 'Axis (°)'},
] as const;

export type LensField = (typeof lensFields)[number]['name'];

export type RecordedEye = {
  responses: ComparisonResponse[];
  lens: Record<LensField, string>;
};

export type ExamResult = Record<Eye, RecordedEye>;

export const emptyEye = (): RecordedEye => ({
  responses: [],
  lens: {sphere: '', cylinder: '', axis: ''},
});

const readNumber = (input: string): number | undefined => {
  const text = input.trim().replace(',', '.');
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ? Number(text) : undefined;
};

export const validateLens = ({sphere, cylinder, axis}: RecordedEye['lens']) => {
  const sphereValue = readNumber(sphere);
  const cylinderValue = readNumber(cylinder);
  const axisValue = readNumber(axis);

  if (
    (sphere.trim() && !Number.isFinite(sphereValue)) ||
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

export const formatExamResult = (result: ExamResult): string => {
  const lines = [
    'HPH Vision — Trial lens comparison',
    `Viewing distance: ${VIEWING_DISTANCE_M} m. Target height: ${TARGET_HEIGHT_MM} mm.`,
  ];

  for (const eye of ['right', 'left'] as const) {
    const {responses, lens} = result[eye];
    const values = lensFields
      .filter(({name}) => lens[name].trim())
      .map(({name, label}) => `${label} ${readNumber(lens[name])}`);

    lines.push(
      '',
      eyeLabels[eye],
      responses.length
        ? `Responses: ${responses.join(', ')}`
        : 'No comparisons recorded.',
      values.length
        ? `Clinician-recorded trial lens: ${values.join(', ')}`
        : 'No lens values recorded.',
    );
  }

  lines.push('', 'Trial observations for clinician review.');
  return lines.join('\n');
};
