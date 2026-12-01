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
    <Screen
      route="disclaimer"
      subtitle="Phone-only myopia research and distance vision">
      <InfoCard
        title="For clinician review"
        body="Try the front-camera myopia study, or use the fixed-distance letter chart to check visual acuity."
      />
      <PrimaryButton
        label="Start phone-only study"
        onPress={() => {
          actions.acceptConsent();
          actions.navigate('phoneStudyTriage');
        }}
      />
      <PrimaryButton
        label="Start exam"
        variant="secondary"
        onPress={startExam}
      />
      <PrimaryButton
        label="Device setup"
        variant="secondary"
        onPress={() => actions.navigate('settings')}
      />
    </Screen>
  );
};
