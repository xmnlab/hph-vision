import {describe, expect, it} from '@jest/globals';
import {VERSION} from '@hiperhealth/hphvision-core';
import {CORE_VERSION} from '../src';

describe('mobile workspace', () => {
  it('re-exports the version from its core workspace dependency', () => {
    expect(CORE_VERSION).toBe(VERSION);
  });
});
