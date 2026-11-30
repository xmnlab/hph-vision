import {describe, expect, it} from '@jest/globals';

import {fixtureTemplateInput} from '../../fixtures';
import {
  createTemplatePage,
  line,
  path,
  point,
  rect,
  roundedRect,
  text,
  type PageSize,
  type TemplatePage,
  validateCalibrationSquare,
  validatePageFit,
  validateTemplateFittings,
  validatePhoneGeometry,
  validateSlotTolerance,
  validateGlueTabSize,
  validateAssemblyInstructions,
  validateTemplateOptions,
  validateMinimumMargins,
  validateLineIntersections,
} from '..';

describe('validateTemplateOptions', () => {
  it('returns error when pageSize is invalid', () => {
    const result = validateTemplateOptions({
      ...fixtureTemplateInput.options,
      pageSize: 'A3' as PageSize,
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('invalid_page_size');
  });

  it('returns error when eyeToScreenDistanceMm is too small', () => {
    const result = validateTemplateOptions({
      ...fixtureTemplateInput.options,
      eyeToScreenDistanceMm: 10,
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('out_of_range');
  });

  it('returns error when eyeToScreenDistanceMm is too large', () => {
    const result = validateTemplateOptions({
      ...fixtureTemplateInput.options,
      eyeToScreenDistanceMm: 700,
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('out_of_range');
  });

  it('returns error when cardboardThicknessMm is out of range', () => {
    const result = validateTemplateOptions({
      ...fixtureTemplateInput.options,
      cardboardThicknessMm: 0.1,
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('out_of_range');
  });

  it('passes with valid options', () => {
    const result = validateTemplateOptions(fixtureTemplateInput.options);
    expect(result.ok).toBe(true);
  });
});

describe('validatePhoneGeometry', () => {
  it('returns error when modelName is empty', () => {
    const result = validatePhoneGeometry({
      ...fixtureTemplateInput.phone,
      modelName: '   ',
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('missing_model_name');
  });

  it('passes with valid phone geometry', () => {
    const result = validatePhoneGeometry(fixtureTemplateInput.phone);
    expect(result.ok).toBe(true);
  });
});

describe('validatePageFit', () => {
  it('returns error when phone is too wide for A4', () => {
    const result = validatePageFit(
      {...fixtureTemplateInput.phone, bodyWidthMm: 190},
      fixtureTemplateInput.options,
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('phone_too_large_for_page');
    expect(result.errors[0].field).toBe('bodyWidthMm');
  });

  it('returns error when phone is too tall for A4', () => {
    const result = validatePageFit(
      {...fixtureTemplateInput.phone, bodyHeightMm: 280},
      fixtureTemplateInput.options,
    );
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('phone_too_large_for_page');
    expect(result.errors[0].field).toBe('bodyHeightMm');
  });

  it('passes when phone fits within A4', () => {
    const result = validatePageFit(
      fixtureTemplateInput.phone,
      fixtureTemplateInput.options,
    );
    expect(result.ok).toBe(true);
  });
});

describe('validateSlotTolerance', () => {
  it('returns error when clearance is below minimum', () => {
    const result = validateSlotTolerance(0.5);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('slot_tolerance_too_small');
  });

  it('passes when clearance meets minimum', () => {
    const result = validateSlotTolerance(2);
    expect(result.ok).toBe(true);
  });
});

describe('validateGlueTabSize', () => {
  it('returns error when glue tab is too small', () => {
    const result = validateGlueTabSize(3, 10);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('glue_tab_too_small');
  });

  it('passes with valid glue tab size', () => {
    const result = validateGlueTabSize(8, 52);
    expect(result.ok).toBe(true);
  });
});

describe('validateAssemblyInstructions', () => {
  it('returns error when instructions are required but empty', () => {
    const result = validateAssemblyInstructions([], true);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('required_assembly_instruction_missing');
  });

  it('passes when instructions not required and empty', () => {
    const result = validateAssemblyInstructions([], false);
    expect(result.ok).toBe(true);
  });

  it('passes when instructions are required and present', () => {
    const result = validateAssemblyInstructions(
      [{id: 'step-1', step: 1, textKey: 'key', fallbackText: 'text'}],
      true,
    );
    expect(result.ok).toBe(true);
  });
});

const a4: TemplatePage = {
  id: 'page-1',
  pageSize: 'A4',
  widthMm: 210,
  heightMm: 297,
  elements: [],
};

describe('validateMinimumMargins', () => {
  it.each([
    rect('rect', point(5, 20), 50, 50, 'cut'),
    roundedRect('rounded', point(5, 20), 50, 50, 4, 'guide'),
    line('line', point(20, 20), point(200, 290), 'fold'),
    path('path', [point(20, 20), point(205, 20)], 'guide'),
    text('label', point(10, 12), 'title', 'Title', 4),
  ])('rejects the printable margin violation in $id', element => {
    expect(validateMinimumMargins({...a4, elements: [element]})).toMatchObject({
      ok: false,
      errors: [{code: 'margin_violation', field: element.id}],
    });
  });

  it('distinguishes elements outside the physical page', () => {
    const outside = line('outside', point(20, 20), point(211, 20), 'cut');
    expect(validateMinimumMargins({...a4, elements: [outside]})).toMatchObject({
      ok: false,
      errors: [{code: 'out_of_bounds', field: 'pageSize'}],
    });
  });

  it('allows elements on the printable margin', () => {
    const inside = rect('rect', point(10, 10), 190, 277, 'cut');
    expect(validateMinimumMargins({...a4, elements: [inside]}).ok).toBe(true);
  });
});

describe('validateCalibrationSquare', () => {
  it('rejects a template without a calibration square', () => {
    expect(validateCalibrationSquare(a4)).toMatchObject({
      ok: false,
      errors: [{code: 'calibration_square_missing'}],
    });
  });

  it.each([
    [49, 50],
    [50, 49],
  ])('rejects a %i × %i mm square', (width, height) => {
    const square = rect(
      'scale-check-square-50mm',
      point(10, 10),
      width,
      height,
      'calibration',
    );
    expect(
      validateCalibrationSquare({...a4, elements: [square]}),
    ).toMatchObject({
      ok: false,
      errors: [{code: 'invalid_calibration_square'}],
    });
  });
});

describe('validateTemplateFittings', () => {
  it('checks the actual fit outline and glue-tab dimensions', () => {
    const {phone, options} = fixtureTemplateInput;
    const page = createTemplatePage(phone, options);
    const elements = page.elements.map(element => {
      if (element.kind !== 'rect') {
        return element;
      }
      if (element.id === 'phone-fit-outline') {
        return {...element, heightMm: phone.bodyHeightMm};
      }
      if (element.id === 'left-glue-tab') {
        return {...element, widthMm: 3};
      }
      return element;
    });

    expect(validateTemplateFittings({...page, elements}, phone)).toMatchObject({
      ok: false,
      errors: [
        {code: 'slot_tolerance_too_small'},
        {code: 'glue_tab_too_small'},
      ],
    });
  });
});

describe('validateLineIntersections', () => {
  it('returns error when a fold line passes through the phone slot', () => {
    const page = {
      id: 'page-1',
      pageSize: 'A4' as const,
      widthMm: 210,
      heightMm: 297,
      elements: [
        {
          kind: 'rect' as const,
          id: 'phone-holder-slot',
          role: 'slot' as const,
          origin: {xMm: 50, yMm: 50},
          widthMm: 80,
          heightMm: 120,
        },
        {
          kind: 'line' as const,
          id: 'bad-fold',
          role: 'fold' as const,
          from: {xMm: 20, yMm: 60},
          to: {xMm: 200, yMm: 60},
        },
      ],
    };
    const result = validateLineIntersections(page);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.errors[0].code).toBe('line_intersection');
  });

  it('passes when no fold/cut lines intersect critical areas', () => {
    const page = {
      id: 'page-1',
      pageSize: 'A4' as const,
      widthMm: 210,
      heightMm: 297,
      elements: [
        {
          kind: 'rect' as const,
          id: 'phone-holder-slot',
          role: 'slot' as const,
          origin: {xMm: 50, yMm: 50},
          widthMm: 80,
          heightMm: 120,
        },
        {
          kind: 'line' as const,
          id: 'safe-fold',
          role: 'fold' as const,
          from: {xMm: 10, yMm: 200},
          to: {xMm: 200, yMm: 200},
        },
      ],
    };
    const result = validateLineIntersections(page);
    expect(result.ok).toBe(true);
  });
});
