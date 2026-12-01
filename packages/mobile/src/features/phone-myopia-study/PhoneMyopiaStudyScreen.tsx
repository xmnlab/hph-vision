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
  opticalInterval,
  directions,
  distancesCm,
  recordResponse,
  startEye,
  targetHeightMm,
  type Direction,
  type StudyResult,
  type Trial,
} from './farPoint';
import {
  spokenDirection,
  getStudyVoice,
  useStudyVoice,
  type VoiceMode,
  type VoicePrompt,
} from './studyVoice';

type Eye = 'right' | 'left';
type Stage = 'intro' | 'ready' | 'reading' | 'summary';
type PositionMeasurement = {distanceCm: number; targetPixels: number};

const spokenResult = (result?: StudyResult): string => {
  if (result?.kind !== 'measured') {
    return result ? 'inconclusive' : 'skipped';
  }
  const [low, high] = opticalInterval(result.nearCm, result.farCm);
  return `experimental range, minus ${Math.abs(low)} to minus ${Math.abs(
    high,
  )} diopters`;
};

const minimumTargetPixels = 10;
const directionsPrompt = 'Say right, down, left, up, or cannot tell.';
const skipPrompt = 'Say skip eye to skip this eye.';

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
  const studyVoice = getStudyVoice();
  const [stage, setStage] = useState<Stage>('intro');
  const [eye, setEye] = useState<Eye>('right');
  const [trial, setTrial] = useState<Trial>(startEye);
  const [results, setResults] = useState<Partial<Record<Eye, StudyResult>>>({});
  const [permissionError, setPermissionError] = useState(false);
  const [shareError, setShareError] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('off');
  const [voiceNotice, setVoiceNotice] = useState<string>();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const [reading, setReading] = useState<CameraReading>();
  const [measurement, setMeasurement] = useState<PositionMeasurement>();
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
    if (stage !== 'reading' || measurement) {
      return;
    }

    const timer = setInterval(() => {
      if (lastFrame.current && Date.now() - lastFrame.current > 1000) {
        resetTracking();
      }
    }, 300);
    return () => clearInterval(timer);
  }, [stage, measurement]);

  const openCamera = async (withVoice = false) => {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      setPermissionError(granted !== PermissionsAndroid.RESULTS.GRANTED);
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        return;
      }
    } catch {
      setPermissionError(true);
      return;
    }

    if (withVoice && studyVoice) {
      let microphone = false;
      try {
        if (await studyVoice.supportsInput()) {
          microphone =
            (await PermissionsAndroid.request(
              PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            )) === PermissionsAndroid.RESULTS.GRANTED;
        }
      } catch {
        // Keep spoken guidance available when setting up voice input fails.
      }
      setVoiceMode(microphone ? 'conversation' : 'guidance');
      if (!microphone) {
        setVoiceNotice(
          'Voice answers are unavailable. Use the on-screen buttons.',
        );
      }
    }
    setStage('ready');
  };

  const goalCm = distancesCm[trial.position]!;
  const marginCm = goalCm / 10;
  const nearestStartCm = goalCm - marginCm;
  const previousDistanceCm = trial.lastFailedCm ?? Infinity;
  const farthestStartCm = Math.min(goalCm + marginCm, previousDistanceCm);

  const handleReading = ({nativeEvent}: {nativeEvent: CameraReading}) => {
    if (measurement || !active) {
      return;
    }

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
    const targetPixels = targetHeightMm(mean) * nativeEvent.pixelsPerMm;
    if (
      stable &&
      mean >= nearestStartCm &&
      mean <= farthestStartCm &&
      mean < previousDistanceCm &&
      Number.isFinite(targetPixels) &&
      targetPixels >= minimumTargetPixels
    ) {
      setMeasurement(locked => locked ?? {distanceCm: mean, targetPixels});
    }
  };

  const finishEye = (result?: StudyResult) => {
    if (result) {
      setResults(previous => ({...previous, [eye]: result}));
    }
    setMeasurement(undefined);
    resetTracking();
    if (eye === 'right') {
      setEye('left');
      setStage('ready');
    } else {
      setStage('summary');
    }
  };

  const startReading = () => {
    setTrial(startEye());
    setStage('reading');
  };

  const distanceCm = reading?.distanceCm;
  const pixelsPerMm = reading?.pixelsPerMm ?? 0;
  const possiblePixels = targetHeightMm(farthestStartCm) * pixelsPerMm;
  const tooSmall =
    !measurement &&
    reading !== undefined &&
    (!Number.isFinite(possiblePixels) || possiblePixels < minimumTargetPixels);
  const cameraError =
    !measurement &&
    (reading?.status === 'cameraUnavailable' ||
      reading?.status === 'cameraUncalibrated');
  const moveFarther =
    distanceCm !== undefined &&
    (distanceCm < nearestStartCm ||
      (distanceCm < farthestStartCm &&
        targetHeightMm(distanceCm) * pixelsPerMm < minimumTargetPixels));
  const visibleTarget = active ? measurement : undefined;
  const instruction = visibleTarget
    ? 'Keep the phone at about the same distance. Which way does the E open?'
    : distanceCm === undefined
    ? 'Face the camera and hold the phone still.'
    : moveFarther
    ? 'Move the phone farther away.'
    : 'Move the phone closer.';

  const recordAnswer = (answer: Direction | 'Cannot tell') => {
    if (!visibleTarget) {
      return false;
    }
    const next = recordResponse(trial, answer, visibleTarget.distanceCm);
    if ('trial' in next) {
      if (next.trial.position !== trial.position) {
        setMeasurement(undefined);
        resetTracking();
      }
      setTrial(next.trial);
    } else {
      finishEye(next.result);
    }
    return true;
  };

  const nextEye = eye === 'right' ? 'left' : 'right';
  const listening = voiceMode === 'conversation';
  let prompt: VoicePrompt | undefined;
  if (stage === 'ready') {
    prompt = {
      key: `ready:${eye}`,
      repeatText: `Say start when ready. ${skipPrompt}`,
      text: `${eye} eye. Test without glasses or contact lenses. Cover your ${nextEye} eye without pressing. Hold the phone at eye height and face the front camera. ${
        listening
          ? `Say start when ready. ${skipPrompt}`
          : 'Voice answers are unavailable. Tap Start eye when ready.'
      }`,
    };
  } else if (stage === 'summary') {
    prompt = {
      key: 'summary',
      repeatText: 'Say done to close the study.',
      text: `Study complete. Right eye, ${spokenResult(
        results.right,
      )}. Left eye, ${spokenResult(
        results.left,
      )}. For research comparison only. ${
        listening
          ? 'Say done to close the study.'
          : 'Tap Done to close the study.'
      }`,
    };
  } else if (stage === 'reading') {
    if (cameraError || tooSmall) {
      prompt = {
        key: `unavailable:${eye}`,
        text: `This phone could not measure this eye. ${
          listening ? 'Say continue.' : 'Tap Continue.'
        }`,
      };
    } else if (measurement) {
      prompt = {
        key: `symbol:${eye}:${trial.position}:${trial.symbols.length}`,
        text: listening
          ? trial.symbols.length === 7
            ? `Distance set. Keep the phone about where it is. Which way does the E open? ${directionsPrompt}`
            : 'Which way does the E open?'
          : 'Which way does the E open? Tap your answer.',
        repeatText: `Which way does the E open? ${directionsPrompt} ${skipPrompt}`,
      };
    } else {
      const movement = moveFarther ? 'farther' : 'closer';
      const adjustment =
        distanceCm === undefined
          ? 'Face the camera and hold the phone at eye height.'
          : `You are about ${
              Math.round(distanceCm / 5) * 5
            } centimeters away. Move the phone ${movement}.`;
      const positionText = `${adjustment} Aim for ${goalCm} centimeters from your open eye.`;
      prompt = {
        key: `position:${eye}:${trial.position}`,
        text: positionText,
        repeatText: listening ? `${positionText} ${skipPrompt}` : positionText,
        positioning: true,
      };
    }
  }

  useStudyVoice({
    active,
    mode: voiceMode,
    prompt,
    onReply: answer => {
      if (stage === 'summary' && answer === 'done') {
        actions.resetSession();
        return true;
      }
      if (stage === 'ready' && (answer === 'start' || answer === 'start eye')) {
        startReading();
        return true;
      }
      if ((stage === 'ready' || stage === 'reading') && answer === 'skip eye') {
        finishEye();
        return true;
      }
      if (
        stage === 'reading' &&
        (cameraError || tooSmall) &&
        answer === 'continue'
      ) {
        finishEye({kind: 'inconclusive'});
        return true;
      }
      const statedDirection = spokenDirection(answer);
      return stage === 'reading' && statedDirection !== undefined
        ? recordAnswer(statedDirection)
        : false;
    },
    onUnavailable: input => {
      setVoiceMode(input ? 'guidance' : 'off');
      setVoiceNotice(
        input
          ? 'Voice answers are unavailable. Use the on-screen buttons.'
          : 'Spoken guidance is unavailable. Check Android’s installed English text-to-speech voices, or use the on-screen instructions.',
      );
    },
  });

  const voiceFeedback = voiceNotice ? (
    <Text style={styles.note}>{voiceNotice}</Text>
  ) : null;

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
        {studyVoice ? (
          <>
            <Text style={styles.note}>
              For solo testing, turn on voice before taking off your glasses.
              The phone speaks in English and listens for your answer after each
              question. Voice replies require Android 12 or later and an
              installed English (US) speech model.
            </Text>
            <PrimaryButton
              label="Enable camera and voice"
              disabled={!isIrisCameraAvailable}
              onPress={() => openCamera(true)}
            />
          </>
        ) : null}
        <PrimaryButton
          label="Enable front camera"
          variant={studyVoice ? 'secondary' : 'primary'}
          disabled={!isIrisCameraAvailable}
          onPress={() => openCamera()}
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
        {voiceFeedback}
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
        {voiceFeedback}
        <Text style={styles.note}>
          {listening
            ? 'Say Start when the phone finishes speaking, or tap Start eye.'
            : 'An assistant can tap the direction the patient reports.'}
        </Text>
        <PrimaryButton label="Start eye" onPress={startReading} />
        <PrimaryButton
          label="Skip eye"
          variant="secondary"
          onPress={() => finishEye()}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.study}>
      {active && !measurement && (
        <IrisCamera
          key={`${eye}:${trial.position}`}
          eye={eye}
          onIrisReading={handleReading}
        />
      )}
      <Screen
        key={`${eye}-reading`}
        route="phoneMyopiaStudy"
        title={title}
        showBack={false}
        footer={endButton}>
        {voiceFeedback}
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
              {measurement
                ? `Starting distance ${Math.round(measurement.distanceCm)} cm`
                : `Target distance ${goalCm} cm (±10%)`}
              {!measurement && distanceCm !== undefined
                ? ` · Camera estimate ${Math.round(distanceCm)} cm`
                : ''}
            </Text>
            <View style={styles.target}>
              {visibleTarget ? (
                <TumblingE
                  direction={trial.symbols[0]!}
                  size={visibleTarget.targetPixels / PixelRatio.get()}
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
                  disabled={!visibleTarget}
                  onPress={() => recordAnswer(answer)}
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
