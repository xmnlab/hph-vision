import 'react-native';
import React from 'react';
import {Share, TextInput} from 'react-native';
import {afterEach, describe, expect, it, jest} from '@jest/globals';
import {getTriageQuestions} from '@hiperhealth/hphvision-lib';
import renderer, {act, type ReactTestRenderer} from 'react-test-renderer';
import App from '../App';
import {PrimaryButton} from '../src/components/forms/PrimaryButton';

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

const passTriage = () => {
  press('Start exam');
  expect(button('Continue to exam setup')?.props.disabled).toBe(true);
  for (const question of getTriageQuestions()) {
    const no = app.root.findAllByProps({
      accessibilityLabel: `${question.fallbackPrompt} No`,
    })[0];
    act(() => no?.props.onPress());
  }
  press('Continue to exam setup');
  press('Confirm distance and bar, then start');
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

describe('clinician-led trial lens comparison', () => {
  it('keeps the two eyes separate, shares recorded data, and clears it on Done', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({action: Share.sharedAction});

    mount();
    passTriage();
    press('2 clearer');
    press('Undo last answer');
    press('1 clearer');
    press('Continue to left eye');
    press('Same');
    press('Review results');

    enterLens('Right eye Sphere (D)', '-1,25');
    enterLens('Left eye Cylinder (D)', '-0.50');
    expect(button('Share result')?.props.disabled).toBe(true);
    enterLens('Left eye Axis (°)', '181');
    expect(button('Share result')?.props.disabled).toBe(true);
    enterLens('Left eye Axis (°)', '90');

    await act(async () => {
      button('Share result')?.props.onPress();
    });

    expect(share).toHaveBeenCalledWith({
      message: [
        'HPH Vision — Trial lens comparison',
        'Viewing distance: 2 m. Target height: 15 mm.',
        '',
        'Right eye',
        'Responses: 1 clearer',
        'Clinician-recorded trial lens: Sphere (D) -1.25',
        '',
        'Left eye',
        'Responses: Same',
        'Clinician-recorded trial lens: Cylinder (D) -0.5, Axis (°) 90',
        '',
        'Trial observations for clinician review.',
      ].join('\n'),
    });

    press('Done');
    passTriage();
    press('Skip right eye');
    press('Skip left eye');
    expect(button('Share result')?.props.disabled).toBe(true);
    expect(app.root.findAllByType(TextInput)).toHaveLength(0);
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
