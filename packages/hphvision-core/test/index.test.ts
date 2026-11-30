import {describe, expect, it} from '@jest/globals';
import {VERSION} from '../src';

describe('core entry point', () => {
  it('exports the package version', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
