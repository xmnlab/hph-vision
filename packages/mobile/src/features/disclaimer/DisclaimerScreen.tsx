import React from 'react';
import {NativeModules, StyleSheet, Text} from 'react-native';
import {InfoCard} from '../../components/feedback/InfoCard';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {Screen} from '../../components/layout/Screen';
import {useHphVisionApp} from '../../state/sessionStore';
import {colors, typography} from '../../theme';

export const DisclaimerScreen = () => {
  const {actions} = useHphVisionApp();
  const build = NativeModules.HphBuildInfo as
    | {version: string; commit: string}
    | undefined;
  const versionLabel = build
    ? `Version ${build.version}${build.commit ? ` (${build.commit})` : ''}`
    : undefined;

  const startExam = () => {
    actions.acceptConsent();
    actions.navigate('triage');
  };

  return (
    <Screen
      route="disclaimer"
      subtitle="Phone-only myopia research and distance vision"
      footer={
        versionLabel ? (
          <Text selectable style={styles.version}>
            {versionLabel}
          </Text>
        ) : undefined
      }>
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

const styles = StyleSheet.create({
  version: {
    color: colors.textMuted,
    fontSize: typography.caption,
    textAlign: 'center',
  },
});
