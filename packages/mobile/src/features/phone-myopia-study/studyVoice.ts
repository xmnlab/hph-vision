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
  speak: (text: string) => Promise<VoiceReply>;
  listen: () => Promise<VoiceReply>;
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

const positionInterval = 6_000;
const replyPause = 400;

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

  const update = useRef<() => void>();
  useEffect(() => {
    const voice = getStudyVoice();
    if (!active || mode === 'off' || !voice) {
      return;
    }

    let stopped = false;
    let busy = false;
    let revision = 0;
    let lastPosition = -Infinity;
    let timer: ReturnType<typeof setTimeout>;
    const currentPrompt = () =>
      !stopped && latest.current.active && latest.current.mode === mode
        ? latest.current.prompt
        : undefined;

    const schedule = (repeat = false) => {
      clearTimeout(timer);
      const instruction = currentPrompt();
      if (!instruction || busy) {
        return;
      }
      const delay = instruction.positioning
        ? Math.max(600, positionInterval - (Date.now() - lastPosition))
        : repeat
        ? 2_000
        : 500;
      timer = setTimeout(() => run(repeat), delay);
    };

    const run = async (repeat: boolean) => {
      const instruction = currentPrompt();
      if (!instruction) {
        return;
      }
      const startedAt = revision;
      const isCurrent = () =>
        revision === startedAt && currentPrompt()?.key === instruction.key;
      if (instruction.positioning) {
        lastPosition = Date.now();
      }

      busy = true;
      let reply: VoiceReply;
      try {
        // Snapshot one sentence. Tracking updates can only affect the next turn.
        reply = await voice.speak(
          repeat && instruction.repeatText
            ? instruction.repeatText
            : instruction.text,
        );
      } catch {
        reply = {status: 'outputUnavailable'};
      }
      const shouldListen =
        mode === 'conversation' && (!instruction.positioning || repeat);
      if (reply.status === 'spoken' && shouldListen && isCurrent()) {
        await new Promise(resolve => setTimeout(resolve, replyPause));
        if (isCurrent()) {
          try {
            reply = await voice.listen();
          } catch {
            reply = {status: 'inputUnavailable'};
          }
        }
      }

      busy = false;
      if (!currentPrompt()) {
        return;
      }
      if (
        reply.status === 'inputUnavailable' ||
        reply.status === 'outputUnavailable'
      ) {
        latest.current.onUnavailable(reply.status === 'inputUnavailable');
        return;
      }
      if (!isCurrent()) {
        schedule();
        return;
      }
      if (
        reply.status === 'heard' &&
        reply.answer &&
        latest.current.onReply(normalizeSpeech(reply.answer))
      ) {
        return;
      }

      if (
        reply.status === 'retry' ||
        reply.status === 'heard' ||
        instruction.positioning
      ) {
        schedule(true);
      }
    };

    update.current = () => {
      revision++;
      schedule();
    };
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
      update.current = undefined;
      voice.cancel();
    };
  }, [active, mode]);

  const key = prompt?.key;
  useEffect(() => {
    update.current?.();
  }, [key]);
};
