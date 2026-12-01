import React from 'react';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {Screen} from '../../components/layout/Screen';
import {useHphVisionApp} from '../../state/sessionStore';

export const SettingsScreen = () => {
  const {actions} = useHphVisionApp();

  return (
    <Screen
      route="settings"
      subtitle="Set up a reusable cardboard holder for your phone. A stand works for the exam too.">
      <PrimaryButton
        label="Cardboard template"
        onPress={() => actions.navigate('deviceCalibration')}
      />
    </Screen>
  );
};
