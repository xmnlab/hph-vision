import {useEffect, useRef} from 'react';
import {NativeModules} from 'react-native';
import {directions, type Direction} from './farPoint';

export type VoiceMode = 'off' | 'guidance' | 'conversation';
export type VoicePrompt = {
  key: string;
  text: string;
  repeatText?: string;
  positioning?: boolean;
};

type VoiceReply = {
  status:
    | 'spoken'
    | 'heard'
    | 'retry'
    | 'inputUnavailable'
    | 'outputUnavailable'
    | 'cancelled';
  answer?: string;
};

type NativeStudyVoice = {
  supportsInput: () => Promise<boolean>;
  prompt: (text: string, listen: boolean) => Promise<VoiceReply>;
  cancel: () => void;
};

export const getStudyVoice = () =>
  NativeModules.StudyVoice as NativeStudyVoice | undefined;

export const normalizeSpeech = (value: string) =>
  value
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const spokenDirection = (
  phrase: string,
): Direction | 'Cannot tell' | undefined => {
  if (
    /^(?:i )?(?:cannot|can not|cant) (?:see|tell)(?: it)?$/.test(phrase) ||
    phrase === 'unclear'
  ) {
    return 'Cannot tell';
  }

  const direction = phrase.replace(
    /^(?:(?:its|it opens) )?(?:(?:to )?the )?/,
    '',
  );
  return directions.find(choice => choice.toLowerCase() === direction);
};

const samePositionInterval = 8_000;
const movementInterval = 3_500;

export const useStudyVoice = ({
  active,
  mode,
  prompt,
  onReply,
  onUnavailable,
}: {
  active: boolean;
  mode: VoiceMode;
  prompt?: VoicePrompt;
  onReply: (answer: string) => boolean;
  onUnavailable: (input: boolean) => void;
}) => {
  const latest = useRef({active, mode, prompt, onReply, onUnavailable});
  latest.current = {active, mode, prompt, onReply, onUnavailable};

  const lastMovement = useRef<number>();
  const key = prompt?.key;
  useEffect(() => {
    const voice = getStudyVoice();
    if (!active || mode === 'off' || key === undefined || !voice) {
      lastMovement.current = undefined;
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const current = () => {
      const observed = latest.current;
      return !cancelled &&
        observed.active &&
        observed.mode === mode &&
        observed.prompt?.key === key
        ? observed.prompt
        : undefined;
    };

    const run = async (repeat = false) => {
      const instruction = current();
      if (!instruction) {
        return;
      }
      const listen = mode === 'conversation';
      if (instruction.positioning) {
        lastMovement.current = Date.now();
      }

      let reply: VoiceReply;
      try {
        reply = await voice.prompt(
          repeat && instruction.repeatText
            ? instruction.repeatText
            : instruction.text,
          listen,
        );
      } catch {
        reply = {status: 'outputUnavailable'};
      }
      if (!current()) {
        return;
      }

      if (
        reply.status === 'inputUnavailable' ||
        reply.status === 'outputUnavailable'
      ) {
        latest.current.onUnavailable(reply.status === 'inputUnavailable');
        return;
      }
      if (reply.status === 'heard' && reply.answer) {
        if (latest.current.onReply(normalizeSpeech(reply.answer))) {
          return;
        }
      }

      if (
        reply.status === 'retry' ||
        reply.status === 'heard' ||
        instruction.positioning
      ) {
        timer = setTimeout(
          () => run(true),
          instruction.positioning ? samePositionInterval : 1_500,
        );
      }
    };

    const positioning = current()?.positioning;
    const sinceMovement =
      lastMovement.current === undefined
        ? Infinity
        : Date.now() - lastMovement.current;
    timer = setTimeout(
      run,
      positioning ? Math.max(600, movementInterval - sinceMovement) : 450,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      voice.cancel();
    };
  }, [active, key, mode]);
};
