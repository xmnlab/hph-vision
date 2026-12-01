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
    <Screen route="disclaimer" subtitle="Distance vision and trial lens checks">
      <InfoCard
        title="For clinician review"
        body="Read letters with each eye, then compare readings with a trial lens if available. The observations support clinician review."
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
