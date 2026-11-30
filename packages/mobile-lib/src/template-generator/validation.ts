import type {PhoneGeometry} from '../device-profile';
import {
  combineValidationResults,
  invalid,
  valid,
  validateNumberRange,
  type ValidationIssue,
  validationIssue,
  type ValidationResult,
} from '../validation';
import {
  CALIBRATION_SQUARE_ID,
  CALIBRATION_SQUARE_SIZE_MM,
  PAGE_MARGIN_MM,
  PHONE_FIT_OUTLINE_ID,
  SLOT_CLEARANCE_MM,
} from './layout';
import {getPageDimensions} from './pages';
import type {
  AssemblyInstruction,
  LinePath,
  PageSize,
  RectPath,
  TemplateElement,
  TemplateOptions,
  TemplatePage,
} from './types';

const isSupportedPageSize = (size: string): size is PageSize =>
  size === 'A4' || size === 'LETTER';

const invalidPageSize = () =>
  validationIssue(
    'invalid_page_size',
    'Page size must be A4 or LETTER.',
    'pageSize',
  );

export const validateTemplateOptions = (
  options: TemplateOptions,
): ValidationResult<TemplateOptions> => {
  const combined = combineValidationResults(
    validateNumberRange(
      options.cardboardThicknessMm,
      'cardboardThicknessMm',
      0.5,
      8,
    ),
    validateNumberRange(
      options.eyeToScreenDistanceMm,
      'eyeToScreenDistanceMm',
      80,
      600,
    ),
  );

  const errors = combined.ok ? [] : [...combined.errors];
  if (!isSupportedPageSize(options.pageSize)) {
    errors.push(invalidPageSize());
  }

  return errors.length > 0
    ? invalid(errors, combined.warnings)
    : valid(options, combined.warnings);
};

export const validatePhoneGeometry = (
  phone: PhoneGeometry,
): ValidationResult<PhoneGeometry> => {
  const combined = combineValidationResults(
    validateNumberRange(phone.bodyWidthMm, 'bodyWidthMm', 40, 120),
    validateNumberRange(phone.bodyHeightMm, 'bodyHeightMm', 80, 230),
    validateNumberRange(phone.thicknessMm, 'thicknessMm', 3, 25),
  );

  const errors = combined.ok ? [] : [...combined.errors];
  if (!phone.modelName.trim()) {
    errors.push(
      validationIssue(
        'missing_model_name',
        'Model name is required.',
        'modelName',
      ),
    );
  }

  return errors.length > 0
    ? invalid(errors, combined.warnings)
    : valid(phone, combined.warnings);
};

export const validatePageFit = (
  phone: PhoneGeometry,
  options: TemplateOptions,
): ValidationResult<undefined> => {
  if (!isSupportedPageSize(options.pageSize)) {
    return invalid([invalidPageSize()]);
  }

  const {widthMm, heightMm} = getPageDimensions(options.pageSize);
  const marginMm = PAGE_MARGIN_MM;
  const clearanceMm = SLOT_CLEARANCE_MM;
  const errors: ValidationIssue[] = [];

  if (phone.bodyWidthMm + clearanceMm + 2 * marginMm > widthMm) {
    errors.push(
      validationIssue(
        'phone_too_large_for_page',
        `phone width (${phone.bodyWidthMm}mm) is too large for ${options.pageSize} page`,
        'bodyWidthMm',
      ),
    );
  }

  if (phone.bodyHeightMm + clearanceMm + 2 * marginMm > heightMm) {
    errors.push(
      validationIssue(
        'phone_too_large_for_page',
        `phone height (${phone.bodyHeightMm}mm) is too large for ${options.pageSize} page`,
        'bodyHeightMm',
      ),
    );
  }

  return errors.length > 0 ? invalid(errors) : valid(undefined);
};

const MIN_SLOT_CLEARANCE_MM = 1.0;

export const validateSlotTolerance = (
  clearanceMm: number,
): ValidationResult<number> => {
  if (!Number.isFinite(clearanceMm) || clearanceMm < MIN_SLOT_CLEARANCE_MM) {
    return invalid([
      validationIssue(
        'slot_tolerance_too_small',
        `Slot clearance (${clearanceMm}mm) is below the minimum safe tolerance of ${MIN_SLOT_CLEARANCE_MM}mm.`,
        'clearanceMm',
      ),
    ]);
  }
  return valid(clearanceMm);
};

const MIN_GLUE_TAB_WIDTH_MM = 5;
const MIN_GLUE_TAB_HEIGHT_MM = 20;

export const validateGlueTabSize = (
  widthMm: number,
  heightMm: number,
): ValidationResult<undefined> => {
  if (
    !Number.isFinite(widthMm) ||
    !Number.isFinite(heightMm) ||
    widthMm < MIN_GLUE_TAB_WIDTH_MM ||
    heightMm < MIN_GLUE_TAB_HEIGHT_MM
  ) {
    return invalid([
      validationIssue(
        'glue_tab_too_small',
        `Glue tab (${widthMm}×${heightMm}mm) is below the minimum size of ${MIN_GLUE_TAB_WIDTH_MM}×${MIN_GLUE_TAB_HEIGHT_MM}mm.`,
        'glueTab',
      ),
    ]);
  }
  return valid(undefined);
};

export const validateAssemblyInstructions = (
  instructions: AssemblyInstruction[],
  required: boolean,
): ValidationResult<undefined> => {
  if (required && instructions.length === 0) {
    return invalid([
      validationIssue(
        'required_assembly_instruction_missing',
        'Assembly instructions are required but none were generated.',
        'instructions',
      ),
    ]);
  }
  return valid(undefined);
};

export const validateTemplateFittings = (
  page: TemplatePage,
  phone: PhoneGeometry,
): ValidationResult<undefined> => {
  const fitOutline = page.elements.find(
    element => element.id === PHONE_FIT_OUTLINE_ID,
  );
  const slotValidation =
    fitOutline?.kind === 'rect'
      ? validateSlotTolerance(
          Math.min(
            fitOutline.widthMm - phone.bodyWidthMm,
            fitOutline.heightMm - phone.bodyHeightMm,
          ),
        )
      : invalid([
          validationIssue(
            'phone_fit_outline_missing',
            'Template must include the phone fit outline.',
            PHONE_FIT_OUTLINE_ID,
          ),
        ]);

  const glueTabs = page.elements.filter(
    (element): element is RectPath =>
      element.kind === 'rect' && element.role === 'glue',
  );
  const glueValidation =
    glueTabs.length > 0
      ? combineValidationResults(
          ...glueTabs.map(tab =>
            validateGlueTabSize(tab.widthMm, tab.heightMm),
          ),
        )
      : invalid([
          validationIssue('glue_tabs_missing', 'Template has no glue tabs.'),
        ]);

  return combineValidationResults(slotValidation, glueValidation);
};

export const validateCalibrationSquare = (
  page: TemplatePage,
): ValidationResult<RectPath> => {
  const square = page.elements.find(
    element => element.id === CALIBRATION_SQUARE_ID,
  );
  if (!square) {
    return invalid([
      validationIssue(
        'calibration_square_missing',
        'Template is missing the required calibration square.',
        CALIBRATION_SQUARE_ID,
      ),
    ]);
  }
  if (
    square.kind !== 'rect' ||
    square.role !== 'calibration' ||
    square.widthMm !== CALIBRATION_SQUARE_SIZE_MM ||
    square.heightMm !== CALIBRATION_SQUARE_SIZE_MM
  ) {
    return invalid([
      validationIssue(
        'invalid_calibration_square',
        'The calibration square must be 50 × 50 mm.',
        CALIBRATION_SQUARE_ID,
      ),
    ]);
  }
  return valid(square);
};

const getElementBounds = (element: TemplateElement) => {
  if (element.kind === 'rect' || element.kind === 'rounded-rect') {
    const {xMm, yMm} = element.origin;
    return {
      minX: xMm,
      maxX: xMm + element.widthMm,
      minY: yMm,
      maxY: yMm + element.heightMm,
    };
  }
  if (element.kind === 'text') {
    const {xMm, yMm} = element.origin;
    // Use the existing layout allowance until the PDF renderer can measure text.
    return {
      minX: xMm,
      maxX: xMm + 150,
      minY: yMm - element.sizeMm,
      maxY: yMm + element.sizeMm,
    };
  }
  const points =
    element.kind === 'line' ? [element.from, element.to] : element.points;
  return {
    minX: Math.min(...points.map(point => point.xMm)),
    maxX: Math.max(...points.map(point => point.xMm)),
    minY: Math.min(...points.map(point => point.yMm)),
    maxY: Math.max(...points.map(point => point.yMm)),
  };
};

export const validateMinimumMargins = (
  page: TemplatePage,
): ValidationResult<undefined> => {
  const errors: ValidationIssue[] = [];
  for (const element of page.elements) {
    const {minX, maxX, minY, maxY} = getElementBounds(element);
    if (
      ![minX, maxX, minY, maxY].every(Number.isFinite) ||
      minX > maxX ||
      minY > maxY ||
      minX < 0 ||
      minY < 0 ||
      maxX > page.widthMm ||
      maxY > page.heightMm
    ) {
      errors.push(
        validationIssue(
          'out_of_bounds',
          'Phone dimensions require a larger page size.',
          'pageSize',
        ),
      );
      break;
    }
    if (
      minX < PAGE_MARGIN_MM ||
      minY < PAGE_MARGIN_MM ||
      maxX > page.widthMm - PAGE_MARGIN_MM ||
      maxY > page.heightMm - PAGE_MARGIN_MM
    ) {
      errors.push(
        validationIssue(
          'margin_violation',
          `Element "${element.id}" crosses the printable margin.`,
          element.id,
        ),
      );
    }
  }
  return errors.length > 0 ? invalid(errors) : valid(undefined);
};

const getAxisInterval = (
  from: number,
  to: number,
  min: number,
  max: number,
): [number, number] | undefined => {
  const delta = to - from;
  if (delta === 0) {
    return from >= min && from <= max ? [0, 1] : undefined;
  }
  const start = (min - from) / delta;
  const end = (max - from) / delta;
  return [Math.min(start, end), Math.max(start, end)];
};

const intersectsRectangle = (line: LinePath, rect: RectPath): boolean => {
  const x = getAxisInterval(
    line.from.xMm,
    line.to.xMm,
    rect.origin.xMm,
    rect.origin.xMm + rect.widthMm,
  );
  const y = getAxisInterval(
    line.from.yMm,
    line.to.yMm,
    rect.origin.yMm,
    rect.origin.yMm + rect.heightMm,
  );

  // The segment touches the rectangle when it is in both axis ranges at once.
  return (
    x !== undefined &&
    y !== undefined &&
    Math.max(0, x[0], y[0]) <= Math.min(1, x[1], y[1])
  );
};

export const validateLineIntersections = (
  page: TemplatePage,
): ValidationResult<undefined> => {
  const protectedAreas = page.elements.filter(
    (element): element is RectPath =>
      element.kind === 'rect' &&
      (element.id === 'phone-holder-slot' || element.id === 'eye-window-cut'),
  );
  const foldAndCutLines = page.elements.filter(
    (element): element is LinePath =>
      element.kind === 'line' &&
      (element.role === 'cut' || element.role === 'fold'),
  );

  const errors = foldAndCutLines.flatMap(line =>
    protectedAreas
      .filter(area => intersectsRectangle(line, area))
      .map(area =>
        validationIssue(
          'line_intersection',
          `Line "${line.id}" intersects critical area "${area.id}".`,
          line.id,
        ),
      ),
  );
  return errors.length > 0 ? invalid(errors) : valid(undefined);
};
