import 'react-native';
import React from 'react';
import {
  NativeModules,
  PermissionsAndroid,
  Share,
  Text,
  TextInput,
} from 'react-native';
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
  delete NativeModules.StudyVoice;
  delete NativeModules.HphBuildInfo;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('shows the installed Android build once on the home screen', () => {
  NativeModules.HphBuildInfo = {
    version: '202612011425',
    commit: '08a87b6efda1',
  };
  const buildLabels = () =>
    app.root
      .findAllByType(Text)
      .filter(
        node => node.props.children === 'Version 202612011425 (08a87b6efda1)',
      );

  mount();
  expect(buildLabels()).toHaveLength(1);
  press('Device setup');
  expect(buildLabels()).toHaveLength(0);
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

it('locks each distance once within the ten percent start window', async () => {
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
  stableDistance(53);
  expect(button('Right')?.props.disabled).toBe(true);
  stableDistance(54);
  expect(app.root.findAllByType(IrisCamera)).toHaveLength(0);
  for (let symbol = 0; symbol < 7; symbol++) {
    press('Cannot tell');
  }
  expect(button('Right')?.props.disabled).toBe(true);
  expect(app.root.findAllByType(IrisCamera)).toHaveLength(1);
  stableDistance(54);
  expect(button('Right')?.props.disabled).toBe(true);
  stableDistance(49);
  expect(app.root.findAllByType(IrisCamera)).toHaveLength(0);
  for (let symbol = 0; symbol < 7; symbol++) {
    press('Right');
  }

  press('Start eye');
  stableDistance(67);
  expect(button('Right')?.props.disabled).toBe(true);
  stableDistance(66);
  expect(app.root.findAllByType(IrisCamera)).toHaveLength(0);
  for (let symbol = 0; symbol < 7; symbol++) {
    press('Right');
  }

  await act(async () => button('Share observations')?.props.onPress());
  expect(share.mock.calls[0]?.[0].message).toContain(
    'Right eye: Experimental far-point power: -2.25 to -1.75 D (distance bracket: 49–54 cm)',
  );
  expect(share.mock.calls[0]?.[0].message).toContain('Left eye: Inconclusive');
  expect(app.root.findAllByType(TextInput)).toHaveLength(0);
});

it('finishes positioning speech and accepts answers after the camera stops', async () => {
  jest.useFakeTimers();
  jest
    .spyOn(PermissionsAndroid, 'request')
    .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);

  let resolveSpeech: (result: {status: string}) => void;
  let resolveReply: (result: {status: string; answer: string}) => void;
  const speak = jest.fn<(text: string) => Promise<{status: string}>>(
    () =>
      new Promise(resolve => {
        resolveSpeech = resolve;
      }),
  );
  const listen = jest.fn<() => Promise<{status: string; answer: string}>>(
    () =>
      new Promise(resolve => {
        resolveReply = resolve;
      }),
  );
  const cancel = jest.fn();
  NativeModules.StudyVoice = {
    supportsInput: jest.fn<() => Promise<boolean>>().mockResolvedValue(true),
    speak,
    listen,
    cancel,
  };

  const elapse = async (ms: number) => {
    await act(async () => jest.advanceTimersByTime(ms));
  };
  const finishSpeaking = async () => {
    await act(async () => resolveSpeech({status: 'spoken'}));
  };
  const reply = async (answer: string) => {
    await act(async () => resolveReply({status: 'heard', answer}));
  };
  const distance = (value: number) => {
    const camera = app.root.findByType(IrisCamera);
    for (let i = 0; i < 3; i++) {
      act(() =>
        camera.props.onIrisReading({
          nativeEvent: {status: 'tracking', distanceCm: value, pixelsPerMm: 18},
        }),
      );
    }
  };

  mount();
  answerSafety('Start phone-only study');
  await act(async () => button('Enable camera and voice')?.props.onPress());
  expect(PermissionsAndroid.request).toHaveBeenCalledWith(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  );
  await elapse(500);
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Say start'));
  expect(listen).not.toHaveBeenCalled();
  await finishSpeaking();
  await elapse(399);
  expect(listen).not.toHaveBeenCalled();
  await elapse(1);
  expect(listen).toHaveBeenCalledTimes(1);
  await reply('Start.');

  distance(44);
  await elapse(600);
  expect(speak).toHaveBeenLastCalledWith(
    expect.stringContaining(
      '45 centimeters away. Move the phone farther. Aim for 60 centimeters',
    ),
  );
  const positioningCalls = speak.mock.calls.length;
  distance(72);
  await elapse(700);
  expect(speak).toHaveBeenCalledTimes(positioningCalls);
  expect(cancel).not.toHaveBeenCalled();
  expect(listen).toHaveBeenCalledTimes(1);

  await finishSpeaking();
  for (let i = 0; i < 5; i++) {
    distance(70);
    await elapse(1_000);
  }
  expect(speak).toHaveBeenCalledTimes(positioningCalls);
  distance(70);
  await elapse(300);
  expect(speak).toHaveBeenLastCalledWith(
    expect.stringContaining('70 centimeters away. Move the phone closer'),
  );
  distance(66);
  expect(app.root.findAllByType(IrisCamera)).toHaveLength(0);
  await elapse(600);
  expect(speak).toHaveBeenCalledTimes(positioningCalls + 1);
  expect(cancel).not.toHaveBeenCalled();

  await finishSpeaking();
  expect(listen).toHaveBeenCalledTimes(1);
  await elapse(500);
  expect(speak).toHaveBeenLastCalledWith(
    expect.stringContaining('Say right, down, left, up, or cannot tell'),
  );
  await finishSpeaking();
  await elapse(400);
  expect(listen).toHaveBeenCalledTimes(2);

  const questionCount = speak.mock.calls.length;
  await elapse(2_000);
  expect(speak).toHaveBeenCalledTimes(questionCount);
  expect(button('Right')?.props.disabled).toBe(false);
  await reply("I can't tell.");
  await elapse(500);
  expect(speak).toHaveBeenCalledTimes(questionCount + 1);
  expect(speak).toHaveBeenLastCalledWith('Which way does the E open?');
  expect(app.root.findAllByType(IrisCamera)).toHaveLength(0);
});
