import type {PhoneGeometry} from '../device-profile';
import {
  validationIssue,
  combineValidationResults,
  invalid,
  valid,
  type ValidationResult,
} from '../validation';
import {
  CALIBRATION_SQUARE_ID,
  CALIBRATION_SQUARE_SIZE_MM,
  createTemplatePage,
} from './layout';
import type {
  AssemblyInstruction,
  TemplateDocument,
  TemplateOptions,
} from './types';
import {
  validatePhoneGeometry,
  validateTemplateOptions,
  validatePageFit,
  validateCalibrationSquare,
  validateTemplateFittings,
  validateAssemblyInstructions,
  validateMinimumMargins,
  validateLineIntersections,
} from './validation';

export const TEMPLATE_VERSION = 'template-v0.1';

const createInstructions = (
  includeAssemblyInstructions: boolean,
): AssemblyInstruction[] => {
  if (!includeAssemblyInstructions) {
    return [];
  }

  return [
    {
      id: 'print-scale',
      step: 1,
      textKey: 'template.instructions.printScale',
      fallbackText: 'Print at 100% scale. Do not fit to page.',
    },
    {
      id: 'measure-square',
      step: 2,
      textKey: 'template.instructions.measureSquare',
      fallbackText:
        'Measure the calibration square and confirm it is exactly 50 mm.',
    },
    {
      id: 'cut-lines',
      step: 3,
      textKey: 'template.instructions.cutLines',
      fallbackText: 'Cut only on solid cut lines and keep fold lines intact.',
    },
    {
      id: 'fold-tabs',
      step: 4,
      textKey: 'template.instructions.foldTabs',
      fallbackText: 'Fold tabs along fold lines and glue/tape where marked.',
    },
    {
      id: 'fit-phone',
      step: 5,
      textKey: 'template.instructions.fitPhone',
      fallbackText:
        'Insert the phone and confirm it fits snugly without tilting.',
    },
  ];
};

export const generateTemplateDocument = (
  phone: PhoneGeometry,
  options: TemplateOptions,
): ValidationResult<TemplateDocument> => {
  const optionValidation = validateTemplateOptions(options);
  const inputValidation = combineValidationResults(
    validatePhoneGeometry(phone),
    optionValidation,
    optionValidation.ok
      ? validatePageFit(phone, optionValidation.value)
      : valid(undefined),
  );
  if (!inputValidation.ok) {
    return invalid(inputValidation.errors, inputValidation.warnings);
  }

  const page = createTemplatePage(phone, options);
  const instructions = createInstructions(options.includeAssemblyInstructions);
  const calibrationSquare = validateCalibrationSquare(page);
  const lineErrors = [];
  if (!page.elements.some(element => element.role === 'cut')) {
    lineErrors.push(
      validationIssue('missing_cut_lines', 'Template has no cut lines.'),
    );
  }
  if (
    !page.elements.some(
      element => element.kind === 'line' && element.role === 'fold',
    )
  ) {
    lineErrors.push(
      validationIssue('missing_fold_lines', 'Template has no fold lines.'),
    );
  }
  const validation = combineValidationResults(
    inputValidation,
    validateMinimumMargins(page),
    calibrationSquare,
    validateTemplateFittings(page, phone),
    validateLineIntersections(page),
    validateAssemblyInstructions(
      instructions,
      options.includeAssemblyInstructions,
    ),
    lineErrors.length > 0 ? invalid(lineErrors) : valid(undefined),
  );
  if (!validation.ok) {
    return invalid(validation.errors, validation.warnings);
  }

  return valid(
    {
      pages: [page],
      calibrationMarks: [
        {
          id: CALIBRATION_SQUARE_ID,
          kind: 'square',
          expectedSizeMm: CALIBRATION_SQUARE_SIZE_MM,
          pageId: page.id,
          elementId: CALIBRATION_SQUARE_ID,
        },
      ],
      instructions,
      metadata: {
        templateVersion: TEMPLATE_VERSION,
        generatedForModel: phone.modelName,
        pageSize: options.pageSize,
        phoneBodyWidthMm: phone.bodyWidthMm,
        phoneBodyHeightMm: phone.bodyHeightMm,
        phoneThicknessMm: phone.thicknessMm,
        cardboardThicknessMm: options.cardboardThicknessMm,
        eyeToScreenDistanceMm: options.eyeToScreenDistanceMm,
      },
    },
    validation.warnings,
  );
};
