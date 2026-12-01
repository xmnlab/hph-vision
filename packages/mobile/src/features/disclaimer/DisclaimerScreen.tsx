import React from 'react';
import {InfoCard} from '../../components/feedback/InfoCard';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {Screen} from '../../components/layout/Screen';
import {useHphVisionApp} from '../../state/sessionStore';

export const DisclaimerScreen = () => {
  const {actions} = useHphVisionApp();

  const startExam = () => {
    actions.acceptConsent();
    actions.navigate('triage');
  };

  return (
    <Screen route="disclaimer" subtitle="Clinician-led trial lens comparison">
      <InfoCard
        title="For clinician review"
        body="Use this prototype with a trial lens set. The app records the patient’s answers and the values you enter. Use a complete eye exam to determine the final prescription."
      />
      <PrimaryButton label="Start exam" onPress={startExam} />
      <PrimaryButton
        label="Device setup"
        variant="secondary"
        onPress={() => actions.navigate('settings')}
      />
    </Screen>
  );
};
