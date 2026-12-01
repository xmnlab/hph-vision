import 'react-native';
import React from 'react';
import {PermissionsAndroid, Share, TextInput} from 'react-native';
import {afterEach, describe, expect, it, jest} from '@jest/globals';
import {getTriageQuestions} from '@hiperhealth/hphvision-lib';
import renderer, {act, type ReactTestRenderer} from 'react-test-renderer';
import App from '../App';
import {PrimaryButton} from '../src/components/forms/PrimaryButton';
import {IrisCamera} from '../src/features/phone-myopia-study/IrisCamera';

jest.mock('../src/features/phone-myopia-study/IrisCamera', () => ({
  IrisCamera: () => null,
  isIrisCameraAvailable: true,
}));

let app: ReactTestRenderer;

const mount = () => {
  act(() => {
    app = renderer.create(<App />);
  });
};

const button = (label: string) =>
  app.root
    .findAllByType(PrimaryButton)
    .find(node => node.props.label === label);

const press = (label: string) => {
  const node = button(label);
  expect(node).toBeDefined();
  expect(node?.props.disabled).not.toBe(true);
  act(() => node?.props.onPress());
};

const answerSafety = (entry: string) => {
  press(entry);
  expect(button('Continue to exam setup')?.props.disabled).toBe(true);
  for (const question of getTriageQuestions()) {
    const no = app.root.findAllByProps({
      accessibilityLabel: `${question.fallbackPrompt} No`,
    })[0];
    act(() => no?.props.onPress());
  }
  press('Continue to exam setup');
};

const passTriage = () => {
  answerSafety('Start exam');
  press('Confirm distance and scale');
};

const enterLens = (label: string, text: string) => {
  const input = app.root
    .findAllByType(TextInput)
    .find(node => node.props.accessibilityLabel === label);
  expect(input).toBeDefined();
  act(() => input?.props.onChangeText(text));
};

afterEach(() => {
  act(() => app?.unmount());
  jest.restoreAllMocks();
});

const answerLevel = (correctCount: number) => {
  for (let i = 0; i < 5; i++) {
    press(i < correctCount ? 'Correct' : 'Incorrect / can’t read');
  }
};

describe('distance letter testing', () => {
  it('compares baseline and trial lenses per eye and shares only the current exam', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({action: Share.sharedAction});
    mount();
    passTriage();
    press('Start letter chart');
    const firstTarget = app.root.findAll(node =>
      String(node.props.accessibilityLabel).startsWith('Test letter '),
    )[0];
    const firstLabel = firstTarget?.props.accessibilityLabel;
    expect(firstLabel).toBeDefined();
    press('Correct');
    const secondTarget = app.root.findAll(node =>
      String(node.props.accessibilityLabel).startsWith('Test letter '),
    )[0];
    expect(secondTarget?.props.accessibilityLabel).not.toBe(firstLabel);
    for (let i = 0; i < 4; i++) {
      press('Correct');
    }
    answerLevel(1);
    expect(button('Red–green check')).toBeUndefined();

    press('Check a trial lens');
    enterLens('Sphere (D)', '-1,25');
    enterLens('Cylinder (D)', '-0.50');
    expect(button('Start chart with trial lens')?.props.disabled).toBe(true);
    enterLens('Axis (°)', '90');
    press('Start chart with trial lens');
    answerLevel(5);
    answerLevel(5);
    answerLevel(3);
    answerLevel(2);

    press('Red–green check');
    press('Same');
    press('Continue to left eye');
    press('Start letter chart');
    answerLevel(0);
    answerLevel(0);
    answerLevel(0);
    press('Review results');

    await act(async () => {
      button('Share result')?.props.onPress();
    });
    const message = share.mock.calls[0]?.[0].message;
    expect(message).toContain(
      'Right eye\nWithout correction: 0.6 logMAR letter size (5/5 correct).',
    );
    expect(message).toContain(
      'Trial lens — Sphere (D) -1.25, Cylinder (D) -0.5, Axis (°) 90: 0.2 logMAR letter size (3/5 correct).',
    );
    expect(message).toContain('Red–green preference: Same.');
    expect(message).toContain(
      'Left eye\nWithout correction: Could not read the largest tested size (1.0 logMAR).',
    );

    press('Done');
    passTriage();
    press('Skip right eye');
    press('Skip left eye');
    expect(button('Share result')?.props.disabled).toBe(true);
  });

  it('blocks the exam for a red flag and keeps cardboard in Device Setup', () => {
    mount();
    press('Device setup');
    expect(button('Cardboard template')).toBeDefined();
    press('Back');
    press('Start exam');

    const yes = app.root.findAllByProps({
      accessibilityLabel: 'Have you had sudden vision loss? Yes',
    })[0];
    act(() => yes?.props.onPress());

    expect(button('Continue to exam setup')).toBeUndefined();
    press('End exam');
    expect(button('Start exam')).toBeDefined();
  });
});

it('derives a far-point bracket from camera readings without lens inputs', async () => {
  jest.spyOn(Math, 'random').mockReturnValue(0);
  jest
    .spyOn(PermissionsAndroid, 'request')
    .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({action: Share.sharedAction});
  mount();
  answerSafety('Start phone-only study');
  await act(async () => button('Enable front camera')?.props.onPress());
  press('Start eye');

  const stableDistance = (distanceCm: number) => {
    const camera = app.root.findByType(IrisCamera);
    for (let frame = 0; frame < 3; frame++) {
      act(() =>
        camera.props.onIrisReading({
          nativeEvent: {status: 'tracking', distanceCm, pixelsPerMm: 18},
        }),
      );
    }
  };

  expect(button('Right')?.props.disabled).toBe(true);
  stableDistance(90);
  for (let symbol = 0; symbol < 7; symbol++) {
    press('Cannot tell');
  }
  expect(button('Right')?.props.disabled).toBe(true);
  stableDistance(73);
  for (let symbol = 0; symbol < 7; symbol++) {
    press('Right');
  }

  press('Start eye');
  stableDistance(90);
  for (let symbol = 0; symbol < 7; symbol++) {
    press('Right');
  }

  await act(async () => button('Share observations')?.props.onPress());
  expect(share.mock.calls[0]?.[0].message).toContain(
    'Right eye: Experimental far-point power: -1.50 to -1.00 D',
  );
  expect(share.mock.calls[0]?.[0].message).toContain('Left eye: Inconclusive');
  expect(app.root.findAllByType(TextInput)).toHaveLength(0);
});
