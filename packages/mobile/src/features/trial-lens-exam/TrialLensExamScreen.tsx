import React, {useState} from 'react';
import {
  PixelRatio,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {InfoCard} from '../../components/feedback/InfoCard';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {Screen} from '../../components/layout/Screen';
import {useHphVisionApp} from '../../state/sessionStore';
import {colors, radii, spacing, typography} from '../../theme';
import {DistanceSetup, type Calibration} from './DistanceSetup';
import {LetterTarget} from './LetterTarget';
import {
  describeReading,
  letterHeightMm,
  recordLetter,
  startChart,
  type ChartRun,
} from './chartProtocol';
import {
  describeCorrection,
  emptyLens,
  eyeLabels,
  focusResponses,
  formatExamResult,
  lensFields,
  validateLens,
  type ExamResult,
  type Eye,
  type FocusResponse,
  type Lens,
  type Reading,
} from './examResult';

type Stage =
  | {kind: 'eye' | 'lens' | 'focus' | 'review'}
  | {kind: 'chart'; run: ChartRun; correction: Reading['correction']};

const TrialLensForm = ({
  onStart,
  onCancel,
}: {
  onStart: (lens: Lens) => void;
  onCancel: () => void;
}) => {
  const [lens, setLens] = useState(emptyLens);
  const error = validateLens(lens);

  return (
    <>
      <Text style={styles.note}>
        Place the trial correction in the frame and enter its values.
      </Text>
      <View style={styles.row}>
        {lensFields.map(({name, label}) => (
          <View key={name} style={styles.lensField}>
            <Text style={styles.note}>{label}</Text>
            <TextInput
              accessibilityLabel={label}
              keyboardType={name === 'axis' ? 'number-pad' : 'numeric'}
              onChangeText={value =>
                setLens(previous => ({...previous, [name]: value}))
              }
              value={lens[name]}
              maxLength={8}
              style={styles.input}
            />
          </View>
        ))}
      </View>
      {error ? <Text style={styles.note}>{error}</Text> : null}
      <PrimaryButton
        label="Start chart with trial lens"
        disabled={Boolean(error)}
        onPress={() => onStart(lens)}
      />
      <PrimaryButton label="Cancel" variant="secondary" onPress={onCancel} />
    </>
  );
};

const EyeObservations = ({readings}: {readings: Reading[]}) => (
  <>
    {readings.length === 0 ? (
      <Text style={styles.note}>Not tested.</Text>
    ) : null}
    {readings.map((reading, index) => (
      <View key={index} style={styles.reading}>
        <Text style={styles.condition}>
          {describeCorrection(reading.correction)}
        </Text>
        <Text style={styles.note}>{describeReading(reading.chart)}</Text>
        {reading.focus ? (
          <Text style={styles.note}>Red–green preference: {reading.focus}</Text>
        ) : null}
      </View>
    ))}
  </>
);

export const TrialLensExamScreen = () => {
  const {actions} = useHphVisionApp();
  const [setup, setSetup] = useState<Calibration>();
  const [eye, setEye] = useState<Eye>('right');
  const [stage, setStage] = useState<Stage>({kind: 'eye'});
  const [result, setResult] = useState<ExamResult>({right: [], left: []});
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);

  const readings = result[eye];
  const lastReading = readings[readings.length - 1];
  const occlusion = `Cover the ${
    eye === 'right' ? 'left' : 'right'
  } eye without pressing on it.`;
  const goToEye = () => setStage({kind: 'eye'});
  const endButton = (
    <PrimaryButton
      label="End exam"
      variant="secondary"
      onPress={actions.resetSession}
    />
  );

  if (!setup) {
    return (
      <Screen
        route="trialLensExam"
        title="Set up the letter chart"
        showBack={false}
        footer={endButton}>
        <DistanceSetup onConfirm={setSetup} />
      </Screen>
    );
  }

  const targetSize = (level: number) =>
    PixelRatio.roundToNearestPixel(
      letterHeightMm(level) * setup.unitsPerMillimeter,
    );

  const beginChart = (correction: Reading['correction']) =>
    setStage({kind: 'chart', run: startChart(setup.levels), correction});

  if (stage.kind === 'chart') {
    const {run, correction} = stage;
    const answer = (correct: boolean) => {
      const next = recordLetter(run, correct);
      if ('run' in next) {
        setStage({...stage, run: next.run});
        return;
      }

      setResult(previous => ({
        ...previous,
        [eye]: [...previous[eye], {correction, chart: next.outcome}],
      }));
      goToEye();
    };

    return (
      <Screen
        key={`chart-${eye}`}
        route="trialLensExam"
        title={`${eyeLabels[eye]} · Letter chart`}
        subtitle="Ask the patient to read the letter aloud."
        showBack={false}
        footer={
          <PrimaryButton
            label="Cancel chart"
            variant="secondary"
            onPress={goToEye}
          />
        }>
        <View style={styles.target}>
          <LetterTarget
            letter={run.shown[0]!}
            size={targetSize(run.levels[run.index]!)}
            crowded
          />
        </View>
        <View style={styles.row}>
          <PrimaryButton
            label="Correct"
            style={styles.half}
            onPress={() => answer(true)}
          />
          <PrimaryButton
            label="Incorrect / can’t read"
            variant="secondary"
            style={styles.half}
            onPress={() => answer(false)}
          />
        </View>
      </Screen>
    );
  }

  if (stage.kind === 'lens') {
    return (
      <Screen
        key="lens"
        route="trialLensExam"
        title={`${eyeLabels[eye]} · Trial lens`}
        subtitle={occlusion}
        showBack={false}>
        <TrialLensForm onStart={beginChart} onCancel={goToEye} />
      </Screen>
    );
  }

  if (stage.kind === 'focus' && lastReading?.chart.best) {
    const recordFocus = (focus: FocusResponse) => {
      setResult(previous => ({
        ...previous,
        [eye]: [...previous[eye].slice(0, -1), {...lastReading, focus}],
      }));
      goToEye();
    };
    const size = targetSize(lastReading.chart.best.level + 0.3);

    return (
      <Screen
        key="focus"
        route="trialLensExam"
        title={`${eyeLabels[eye]} · Red–green check`}
        showBack={false}>
        <Text style={styles.note}>
          Keep the correction from the last chart. Ask which set of black
          letters looks sharper.
        </Text>
        <View style={styles.focusTarget}>
          {['#ff0000', '#009400'].map(backgroundColor => (
            <View
              key={backgroundColor}
              style={[styles.focusHalf, {backgroundColor}]}>
              <LetterTarget letter="H" size={size} />
              <LetterTarget letter="O" size={size} />
            </View>
          ))}
        </View>
        <View style={styles.choices}>
          {focusResponses.map(response => (
            <PrimaryButton
              key={response}
              label={response}
              variant="secondary"
              style={styles.choice}
              onPress={() => recordFocus(response)}
            />
          ))}
        </View>
        <Text style={styles.note}>
          Experimental comparison. Screen colors vary across devices.
        </Text>
        <PrimaryButton label="Cancel" variant="secondary" onPress={goToEye} />
      </Screen>
    );
  }

  if (stage.kind === 'review') {
    const share = async () => {
      setSharing(true);
      setShareError(false);
      try {
        await Share.share({message: formatExamResult(result)});
      } catch {
        setShareError(true);
      } finally {
        setSharing(false);
      }
    };

    return (
      <Screen
        key="review"
        route="trialLensExam"
        title="Review results"
        showBack={false}>
        {(['right', 'left'] as const).map(side => (
          <View key={side} style={styles.eyeResult}>
            <Text style={styles.condition}>{eyeLabels[side]}</Text>
            <EyeObservations readings={result[side]} />
          </View>
        ))}
        {shareError ? (
          <InfoCard
            title="Sharing unavailable"
            body="Try opening the share sheet again."
            tone="warning"
          />
        ) : null}
        <PrimaryButton
          label="Share result"
          disabled={(!result.right.length && !result.left.length) || sharing}
          onPress={share}
        />
        <PrimaryButton
          label="Done"
          variant="secondary"
          disabled={sharing}
          onPress={actions.resetSession}
        />
      </Screen>
    );
  }

  const canCheckFocus =
    lastReading?.chart.best !== undefined &&
    lastReading.chart.best.level <= 0.3 &&
    lastReading.correction !== 'Without correction';

  const finishEye = () => {
    if (eye === 'right') {
      setEye('left');
    } else {
      setStage({kind: 'review'});
    }
  };

  return (
    <Screen
      key={eye}
      route="trialLensExam"
      title={eyeLabels[eye]}
      subtitle={occlusion}
      showBack={false}
      footer={endButton}>
      {lastReading ? (
        <>
          <EyeObservations readings={readings} />
          <PrimaryButton
            label="Check a trial lens"
            onPress={() => setStage({kind: 'lens'})}
          />
          {canCheckFocus ? (
            <PrimaryButton
              label="Red–green check"
              variant="secondary"
              onPress={() => setStage({kind: 'focus'})}
            />
          ) : null}
        </>
      ) : (
        <PrimaryButton
          label="Start letter chart"
          onPress={() => beginChart(setup.baseline)}
        />
      )}
      <PrimaryButton
        label={
          readings.length
            ? eye === 'right'
              ? 'Continue to left eye'
              : 'Review results'
            : `Skip ${eye} eye`
        }
        variant="secondary"
        onPress={finishEye}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  choice: {width: '48%', paddingHorizontal: spacing.sm},
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.sm,
    justifyContent: 'space-between',
  },
  condition: {
    color: colors.text,
    fontSize: typography.subheading,
    fontWeight: '800',
  },
  eyeResult: {marginBottom: spacing.md},
  focusHalf: {
    alignItems: 'center',
    flex: 1,
    gap: spacing.sm,
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  focusTarget: {
    borderRadius: radii.md,
    flexDirection: 'row',
    marginVertical: spacing.md,
    overflow: 'hidden',
  },
  half: {flex: 1, paddingHorizontal: spacing.sm},
  input: {
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    color: colors.text,
    fontSize: typography.body,
    padding: spacing.sm,
  },
  lensField: {flex: 1},
  note: {
    color: colors.textMuted,
    fontSize: typography.body,
    lineHeight: 22,
    marginVertical: spacing.sm,
  },
  reading: {
    borderColor: colors.border,
    borderBottomWidth: 1,
    marginBottom: spacing.sm,
    padding: spacing.sm,
  },
  row: {flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.md},
  target: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: radii.md,
    justifyContent: 'center',
    minHeight: 220,
  },
});
