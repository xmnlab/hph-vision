import React, {useState} from 'react';
import {
  PixelRatio,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {InfoCard} from '../../components/feedback/InfoCard';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {Screen} from '../../components/layout/Screen';
import {useHphVisionApp} from '../../state/sessionStore';
import {colors, radii, spacing, typography} from '../../theme';
import {
  CALIBRATION_WIDTH_MM,
  TARGET_HEIGHT_MM,
  VIEWING_DISTANCE_M,
  comparisonResponses,
  emptyEye,
  eyeLabels,
  formatExamResult,
  lensFields,
  validateLens,
  type ExamResult,
  type Eye,
  type LensField,
} from './examResult';

const rulerAdjustments = [
  {label: '−10', amount: -10},
  {label: '−1', amount: -1},
  {label: '+1', amount: 1},
  {label: '+10', amount: 10},
];

const minRulerWidth = 100;

const ComparisonTarget = ({size}: {size: number}) => {
  const stroke = size / 5;

  return (
    <View style={styles.targetStage}>
      <View
        accessibilityLabel="Comparison target"
        accessible
        style={{width: size, height: size}}>
        {[0, 2, 4].map(row => (
          <View
            key={row}
            style={[
              styles.targetBar,
              {top: row * stroke, width: size, height: stroke},
            ]}
          />
        ))}
        <View style={[styles.targetBar, {width: stroke, height: size}]} />
      </View>
    </View>
  );
};

export const TrialLensExamScreen = () => {
  const {actions} = useHphVisionApp();
  const {width} = useWindowDimensions();
  const maxRulerWidth = Math.max(0, Math.floor(width - 2 * spacing.lg));
  const [rulerWidth, setRulerWidth] = useState(() =>
    Math.min(maxRulerWidth, 310),
  );
  const [stage, setStage] = useState<'setup' | Eye | 'review'>('setup');
  const [result, setResult] = useState<ExamResult>(() => ({
    right: emptyEye(),
    left: emptyEye(),
  }));
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);

  const referenceWidth = Math.min(rulerWidth, maxRulerWidth);
  const [targetSize, setTargetSize] = useState(0);
  const startComparisons = () => {
    setTargetSize(
      PixelRatio.roundToNearestPixel(
        (referenceWidth * TARGET_HEIGHT_MM) / CALIBRATION_WIDTH_MM,
      ),
    );
    setStage('right');
  };

  if (stage === 'setup') {
    return (
      <Screen
        key={stage}
        route="trialLensExam"
        title="Set up the test"
        showBack={false}
        subtitle="Use a stable phone position, a trial frame, trial lenses, and an eye cover.">
        <InfoCard
          title={`Measure ${VIEWING_DISTANCE_M} m`}
          body="Measure from the patient’s eye position to the screen. Keep the phone at that distance for both eyes."
        />
        <Text style={styles.paragraph}>
          Hold a ruler along the bar and adjust it until the bar is 50 mm wide.
        </Text>
        <View style={styles.rulerStage}>
          <View
            accessible
            accessibilityLabel="Calibration bar"
            style={[styles.rulerBar, {width: referenceWidth}]}
          />
        </View>
        <View style={styles.row}>
          {rulerAdjustments.map(({label, amount}) => (
            <PrimaryButton
              key={label}
              label={label}
              variant="secondary"
              style={styles.adjust}
              disabled={
                maxRulerWidth < minRulerWidth ||
                (amount < 0
                  ? referenceWidth <= minRulerWidth
                  : referenceWidth >= maxRulerWidth)
              }
              onPress={() =>
                setRulerWidth(
                  Math.min(
                    maxRulerWidth,
                    Math.max(minRulerWidth, referenceWidth + amount),
                  ),
                )
              }
            />
          ))}
        </View>
        {maxRulerWidth < minRulerWidth ? (
          <InfoCard
            title="Screen too narrow"
            body="Open the app at full screen width to size the calibration bar."
            tone="warning"
          />
        ) : null}
        <PrimaryButton
          label="Confirm distance and bar, then start"
          disabled={maxRulerWidth < minRulerWidth}
          onPress={startComparisons}
        />
        <PrimaryButton
          label="End exam"
          variant="secondary"
          onPress={actions.resetSession}
        />
      </Screen>
    );
  }

  if (stage !== 'review') {
    const eye = stage;
    const {responses} = result[eye];

    return (
      <Screen
        key={stage}
        route="trialLensExam"
        title={eyeLabels[eye]}
        showBack={false}
        subtitle={`Cover the ${
          eye === 'right' ? 'left' : 'right'
        } eye without pressing on it. Switch between trial lenses 1 and 2 while the patient looks at the same target.`}>
        <ComparisonTarget size={targetSize} />
        <Text style={styles.paragraph}>Which lens looks clearer?</Text>
        <View style={styles.answers}>
          {comparisonResponses.map(response => (
            <PrimaryButton
              key={response}
              label={response}
              variant="secondary"
              style={styles.answer}
              onPress={() =>
                setResult(previous => ({
                  ...previous,
                  [eye]: {
                    ...previous[eye],
                    responses: [...previous[eye].responses, response],
                  },
                }))
              }
            />
          ))}
        </View>
        <Text style={styles.paragraph} accessibilityLiveRegion="polite">
          {responses.length === 0
            ? 'No comparisons recorded.'
            : `${responses.length} recorded · Last answer: ${
                responses[responses.length - 1]
              }`}
        </Text>
        <PrimaryButton
          label="Undo last answer"
          disabled={responses.length === 0}
          variant="secondary"
          onPress={() =>
            setResult(previous => ({
              ...previous,
              [eye]: {
                ...previous[eye],
                responses: previous[eye].responses.slice(0, -1),
              },
            }))
          }
        />
        <PrimaryButton
          label={
            eye === 'right'
              ? responses.length
                ? 'Continue to left eye'
                : 'Skip right eye'
              : responses.length
              ? 'Review results'
              : 'Skip left eye'
          }
          onPress={() => setStage(eye === 'right' ? 'left' : 'review')}
        />
        <PrimaryButton
          label="End exam"
          variant="secondary"
          onPress={actions.resetSession}
        />
      </Screen>
    );
  }

  const {right, left} = result;
  const hasComparisons =
    right.responses.length > 0 || left.responses.length > 0;
  const invalidLens = validateLens(right.lens) || validateLens(left.lens);
  const updateLens = (eye: Eye, field: LensField, input: string) => {
    setResult(previous => ({
      ...previous,
      [eye]: {...previous[eye], lens: {...previous[eye].lens, [field]: input}},
    }));
  };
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
      key={stage}
      route="trialLensExam"
      title="Review result"
      showBack={false}
      subtitle="Record the trial lens values you want to include, then share the observations.">
      {(['right', 'left'] as const).map(eye => {
        const {responses, lens} = result[eye];
        const error = validateLens(lens);

        return (
          <View key={eye} style={styles.resultCard}>
            <Text style={styles.eyeHeading}>{eyeLabels[eye]}</Text>
            <Text style={styles.paragraph}>
              {responses.length
                ? responses.join(' · ')
                : 'No comparisons recorded.'}
            </Text>
            {responses.length > 0 ? (
              <View style={styles.row}>
                {lensFields.map(({name, label}) => (
                  <View key={name} style={styles.lensField}>
                    <Text style={styles.fieldLabel}>{label}</Text>
                    <TextInput
                      accessibilityLabel={`${eyeLabels[eye]} ${label}`}
                      keyboardType={name === 'axis' ? 'number-pad' : 'numeric'}
                      onChangeText={text => updateLens(eye, name, text)}
                      value={lens[name]}
                      maxLength={8}
                      style={styles.input}
                    />
                  </View>
                ))}
              </View>
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        );
      })}
      {shareError ? (
        <InfoCard
          title="Sharing unavailable"
          body="Try opening the share sheet again."
          tone="warning"
        />
      ) : null}
      <PrimaryButton
        label="Share result"
        disabled={!hasComparisons || Boolean(invalidLens) || sharing}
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
};

const styles = StyleSheet.create({
  adjust: {flex: 1, paddingHorizontal: spacing.xs},
  answer: {width: '48%', paddingHorizontal: spacing.sm},
  answers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
    marginBottom: spacing.md,
  },
  error: {color: colors.danger, marginTop: spacing.sm},
  eyeHeading: {
    color: colors.text,
    fontSize: typography.heading,
    fontWeight: '800',
  },
  fieldLabel: {color: colors.text, fontSize: typography.caption},
  input: {
    borderColor: colors.border,
    borderRadius: radii.sm,
    borderWidth: 1,
    color: colors.text,
    fontSize: typography.body,
    marginTop: spacing.xs,
    padding: spacing.sm,
  },
  lensField: {flex: 1},
  paragraph: {
    color: colors.textMuted,
    fontSize: typography.body,
    lineHeight: 23,
    marginVertical: spacing.sm,
  },
  resultCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.md,
    padding: spacing.md,
  },
  row: {flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md},
  rulerBar: {backgroundColor: colors.text, height: 8},
  rulerStage: {alignItems: 'center', marginVertical: spacing.lg},
  targetBar: {position: 'absolute', top: 0, left: 0, backgroundColor: '#000'},
  targetStage: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 145,
  },
});
