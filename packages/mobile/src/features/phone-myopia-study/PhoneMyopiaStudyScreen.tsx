import React, {useEffect, useRef, useState} from 'react';
import {
  AppState,
  PermissionsAndroid,
  PixelRatio,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {InfoCard} from '../../components/feedback/InfoCard';
import {PrimaryButton} from '../../components/forms/PrimaryButton';
import {Screen} from '../../components/layout/Screen';
import {useHphVisionApp} from '../../state/sessionStore';
import {colors, radii, spacing, typography} from '../../theme';
import {
  IrisCamera,
  isIrisCameraAvailable,
  type CameraReading,
} from './IrisCamera';
import {
  describeStudyResult,
  directions,
  distancesCm,
  recordResponse,
  startEye,
  targetHeightMm,
  type Direction,
  type StudyResult,
  type Trial,
} from './farPoint';

type Eye = 'right' | 'left';
type Stage = 'intro' | 'ready' | 'reading' | 'summary';

const TumblingE = ({direction, size}: {direction: Direction; size: number}) => {
  const stroke = size / 5;
  return (
    <View
      accessible
      accessibilityLabel="Tumbling E"
      style={{
        width: size,
        height: size,
        transform: [{rotate: `${directions.indexOf(direction) * 90}deg`}],
      }}>
      {[0, 2, 4].map(row => (
        <View
          key={row}
          style={[
            styles.black,
            {top: row * stroke, width: size, height: stroke},
          ]}
        />
      ))}
      <View style={[styles.black, {width: stroke, height: size}]} />
    </View>
  );
};

export const PhoneMyopiaStudyScreen = () => {
  const {actions} = useHphVisionApp();
  const [stage, setStage] = useState<Stage>('intro');
  const [eye, setEye] = useState<Eye>('right');
  const [trial, setTrial] = useState<Trial>(startEye);
  const [results, setResults] = useState<Partial<Record<Eye, StudyResult>>>({});
  const [permissionError, setPermissionError] = useState(false);
  const [shareError, setShareError] = useState(false);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const [reading, setReading] = useState<CameraReading>();
  const recentDistances = useRef<number[]>([]);
  const lastFrame = useRef(0);

  const resetTracking = () => {
    recentDistances.current = [];
    lastFrame.current = 0;
    setReading(undefined);
  };

  useEffect(() => {
    const subscription = AppState.addEventListener('change', status => {
      setActive(status === 'active');
      resetTracking();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (stage !== 'reading') {
      return;
    }

    const timer = setInterval(() => {
      if (lastFrame.current && Date.now() - lastFrame.current > 1000) {
        resetTracking();
      }
    }, 300);
    return () => clearInterval(timer);
  }, [stage]);

  const openCamera = async () => {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      setPermissionError(granted !== PermissionsAndroid.RESULTS.GRANTED);
      if (granted === PermissionsAndroid.RESULTS.GRANTED) {
        setStage('ready');
      }
    } catch {
      setPermissionError(true);
    }
  };

  const handleReading = ({nativeEvent}: {nativeEvent: CameraReading}) => {
    lastFrame.current =
      nativeEvent.status === 'cameraUnavailable' ||
      nativeEvent.status === 'cameraUncalibrated'
        ? 0
        : Date.now();
    const {distanceCm} = nativeEvent;
    if (
      nativeEvent.status !== 'tracking' ||
      !distanceCm ||
      !Number.isFinite(distanceCm)
    ) {
      recentDistances.current = [];
      setReading({...nativeEvent, distanceCm: undefined});
      return;
    }

    const samples = [...recentDistances.current.slice(-2), distanceCm];
    recentDistances.current = samples;
    const mean =
      samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const stable =
      samples.length === 3 &&
      Math.max(...samples) - Math.min(...samples) <= mean * 0.06;
    setReading({...nativeEvent, distanceCm: stable ? mean : undefined});
  };

  const finishEye = (result?: StudyResult) => {
    if (result) {
      setResults(previous => ({...previous, [eye]: result}));
    }
    resetTracking();
    if (eye === 'right') {
      setEye('left');
      setStage('ready');
    } else {
      setStage('summary');
    }
  };

  const endButton = (
    <PrimaryButton
      label="End study"
      variant="secondary"
      onPress={actions.resetSession}
    />
  );

  if (stage === 'intro') {
    return (
      <Screen
        route="phoneMyopiaStudy"
        title="Phone-only myopia study"
        showBack={false}
        footer={endButton}>
        <InfoCard
          title="For prototype testing"
          body="The front camera estimates the distance to the open eye as the phone moves. The study looks for a change in letter recognition over that distance."
        />
        <Text style={styles.note}>
          This study estimates a limited range of near-sighted focus. Results
          need comparison with a clinical refraction. Camera frames are
          processed on the phone and discarded.
        </Text>
        {!isIrisCameraAvailable || permissionError ? (
          <InfoCard
            title="Camera unavailable"
            body={
              isIrisCameraAvailable
                ? 'Allow camera access in Android settings, then try again.'
                : 'This study needs the Android test build on a supported handset running Android 7 or later.'
            }
            tone="warning"
          />
        ) : null}
        <PrimaryButton
          label="Enable front camera"
          disabled={!isIrisCameraAvailable}
          onPress={openCamera}
        />
      </Screen>
    );
  }

  if (stage === 'summary') {
    const report = [
      'HPH Vision — Phone-only myopia study',
      `Right eye: ${describeStudyResult(results.right)}`,
      `Left eye: ${describeStudyResult(results.left)}`,
      'For comparison with clinical refraction. This is a research observation.',
    ].join('\n');
    return (
      <Screen route="phoneMyopiaStudy" title="Study results" showBack={false}>
        <Text selectable style={styles.note}>
          {report}
        </Text>
        {shareError ? (
          <InfoCard
            title="Sharing unavailable"
            body="Try opening the share sheet again."
            tone="warning"
          />
        ) : null}
        <PrimaryButton
          label="Share observations"
          disabled={!results.right && !results.left}
          onPress={async () => {
            setShareError(false);
            try {
              await Share.share({message: report});
            } catch {
              setShareError(true);
            }
          }}
        />
        <PrimaryButton
          label="Done"
          variant="secondary"
          onPress={actions.resetSession}
        />
      </Screen>
    );
  }

  const title = eye === 'right' ? 'Right eye' : 'Left eye';
  if (stage === 'ready') {
    return (
      <Screen
        key={eye}
        route="phoneMyopiaStudy"
        title={title}
        showBack={false}
        footer={endButton}>
        <Text style={styles.note}>
          Test without glasses or contact lenses. Cover the{' '}
          {eye === 'right' ? 'left' : 'right'} eye without pressing on it. Hold
          the screen and its front camera facing the open eye at eye height.
        </Text>
        <Text style={styles.note}>
          An assistant can tap the direction the patient reports.
        </Text>
        <PrimaryButton
          label="Start eye"
          onPress={() => {
            setTrial(startEye());
            setStage('reading');
          }}
        />
        <PrimaryButton
          label="Skip eye"
          variant="secondary"
          onPress={() => finishEye()}
        />
      </Screen>
    );
  }

  const goalCm = distancesCm[trial.position]!;
  const distanceCm = reading?.distanceCm;
  const inPosition =
    distanceCm !== undefined && Math.abs(distanceCm - goalCm) <= goalCm * 0.07;
  const targetPixels =
    targetHeightMm(inPosition ? distanceCm : goalCm) *
    (reading?.pixelsPerMm ?? 0);
  const tooSmall =
    reading !== undefined &&
    (!Number.isFinite(targetPixels) || targetPixels < 10);
  const cameraError =
    reading?.status === 'cameraUnavailable' ||
    reading?.status === 'cameraUncalibrated';
  const showTarget = active && inPosition && !tooSmall && !cameraError;
  const instruction = !distanceCm
    ? 'Face the camera and hold the phone still.'
    : !inPosition
    ? distanceCm < goalCm
      ? 'Move the phone farther away.'
      : 'Move the phone closer.'
    : 'Hold still. Which way does the E open?';

  return (
    <View style={styles.study}>
      {active && <IrisCamera eye={eye} onIrisReading={handleReading} />}
      <Screen
        key={`${eye}-reading`}
        route="phoneMyopiaStudy"
        title={title}
        showBack={false}
        footer={endButton}>
        {cameraError || tooSmall ? (
          <>
            <InfoCard
              title="Measurement unavailable"
              body={
                cameraError
                  ? 'This front camera could not provide a usable distance reading.'
                  : 'The phone cannot draw this target at the required size.'
              }
              tone="warning"
            />
            <PrimaryButton
              label="Continue"
              onPress={() => finishEye({kind: 'inconclusive'})}
            />
          </>
        ) : (
          <>
            <Text style={styles.note}>{instruction}</Text>
            <Text style={styles.note}>
              Target distance {goalCm} cm
              {distanceCm
                ? ` · Camera estimate ${Math.round(distanceCm)} cm`
                : ''}
            </Text>
            <View style={styles.target}>
              {showTarget ? (
                <TumblingE
                  direction={trial.symbols[0]!}
                  size={targetPixels / PixelRatio.get()}
                />
              ) : null}
            </View>
            <View style={styles.answers}>
              {[...directions, 'Cannot tell' as const].map(answer => (
                <PrimaryButton
                  key={answer}
                  label={answer}
                  style={styles.answer}
                  variant="secondary"
                  disabled={!showTarget}
                  onPress={() => {
                    if (
                      !showTarget ||
                      distanceCm === undefined ||
                      Date.now() - lastFrame.current > 1000
                    ) {
                      return;
                    }
                    const next = recordResponse(trial, answer, distanceCm);
                    if ('trial' in next) {
                      setTrial(next.trial);
                    } else {
                      finishEye(next.result);
                    }
                  }}
                />
              ))}
            </View>
            <PrimaryButton
              label="Skip eye"
              variant="secondary"
              onPress={() => finishEye()}
            />
          </>
        )}
      </Screen>
    </View>
  );
};

const styles = StyleSheet.create({
  study: {flex: 1},
  answer: {width: '48%', paddingHorizontal: spacing.sm},
  answers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
  },
  black: {position: 'absolute', top: 0, left: 0, backgroundColor: '#000'},
  note: {
    color: colors.textMuted,
    fontSize: typography.body,
    lineHeight: 22,
    marginVertical: spacing.sm,
  },
  target: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: radii.md,
    justifyContent: 'center',
    minHeight: 150,
    marginVertical: spacing.md,
  },
});
