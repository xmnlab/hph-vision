import React, {useState} from 'react';
import {
  PixelRatio,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {InfoCard} from '../../components/feedback/InfoCard';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {colors, spacing, typography} from '../../theme';
import {
  chartLevels,
  letterHeightMm,
  referenceWidthMm,
  viewingDistanceM,
} from './chartProtocol';
import {baselineOptions, type Baseline} from './examResult';

export type Calibration = {
  unitsPerMillimeter: number;
  levels: number[];
  baseline: Baseline;
};

const adjustments = [-10, -1, 1, 10] as const;
const minRulerWidth = 100;

export const DistanceSetup = ({
  onConfirm,
}: {
  onConfirm: (setup: Calibration) => void;
}) => {
  const {width} = useWindowDimensions();
  const maxRulerWidth = Math.max(0, Math.floor(width - 2 * spacing.lg));
  const [rulerWidth, setRulerWidth] = useState(() =>
    Math.min(maxRulerWidth, 310),
  );
  const [baseline, setBaseline] = useState<Baseline>('Without correction');
  const referenceWidth = Math.min(rulerWidth, maxRulerWidth);
  const unitsPerMillimeter = referenceWidth / referenceWidthMm;
  const levels = chartLevels.filter(level => {
    const size = letterHeightMm(level) * unitsPerMillimeter;
    return size * 2 <= maxRulerWidth && size * PixelRatio.get() >= 10;
  });
  const fits = maxRulerWidth >= minRulerWidth && levels.length > 0;

  return (
    <>
      <InfoCard
        title={`Measure ${viewingDistanceM} m`}
        body="Measure from the eye position to the display. Keep the phone still at eye height and avoid glare."
      />
      <Text style={styles.text}>
        Hold a ruler against the bar and adjust its length to {referenceWidthMm}{' '}
        mm.
      </Text>
      <View style={styles.rulerStage}>
        <View
          accessibilityLabel="Calibration bar"
          accessible
          style={[styles.bar, {width: referenceWidth}]}
        />
      </View>
      <View style={styles.row}>
        {adjustments.map(amount => (
          <PrimaryButton
            key={amount}
            label={amount > 0 ? `+${amount}` : String(amount)}
            variant="secondary"
            style={styles.adjustment}
            disabled={
              amount < 0
                ? referenceWidth <= minRulerWidth
                : referenceWidth >= maxRulerWidth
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
      <Text style={styles.text}>Correction worn for the first chart</Text>
      {baselineOptions.map(option => (
        <PrimaryButton
          key={option}
          label={option}
          variant={option === baseline ? 'primary' : 'secondary'}
          onPress={() => setBaseline(option)}
        />
      ))}
      {!fits ? (
        <InfoCard
          title="Display too small"
          body="Use the full screen or try a device with a larger display."
          tone="warning"
        />
      ) : null}
      <PrimaryButton
        label="Confirm distance and scale"
        disabled={!fits}
        onPress={() => onConfirm({unitsPerMillimeter, levels, baseline})}
      />
    </>
  );
};

const styles = StyleSheet.create({
  adjustment: {flex: 1, paddingHorizontal: spacing.xs},
  bar: {backgroundColor: colors.text, height: 8},
  row: {flexDirection: 'row', gap: spacing.sm},
  rulerStage: {alignItems: 'center', marginVertical: spacing.lg},
  text: {
    color: colors.textMuted,
    fontSize: typography.body,
    marginVertical: spacing.md,
  },
});
