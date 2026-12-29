import type { CallSoundId } from '@/types/novva';

export const CALL_SOUND_OPTIONS: Array<{ id: CallSoundId; label: string }> = [
  { id: 'none', label: 'Silencioso' },
  { id: 'crystal', label: 'Cristal' },
  { id: 'bell', label: 'Sino' },
  { id: 'pulse', label: 'Pulso' },
  { id: 'soft', label: 'Suave' },
];

let sharedCtx: AudioContext | null = null;
let alarmInterval: number | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new Ctor();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine'
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCallSound(sound: CallSoundId): void {
  if (sound === 'none') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (sound === 'crystal') {
    playTone(ctx, 880, 0, 0.18, 0.09, 'sine');
    playTone(ctx, 1318.5, 0.08, 0.28, 0.075, 'sine');
    return;
  }
  if (sound === 'bell') {
    playTone(ctx, 659.25, 0, 0.42, 0.1, 'triangle');
    playTone(ctx, 1318.5, 0.01, 0.3, 0.04, 'sine');
    return;
  }
  if (sound === 'pulse') {
    playTone(ctx, 520, 0, 0.09, 0.09, 'sine');
    playTone(ctx, 740, 0.1, 0.14, 0.08, 'sine');
    return;
  }
  // soft
  playTone(ctx, 440, 0, 0.22, 0.07, 'sine');
  playTone(ctx, 554.37, 0.09, 0.24, 0.06, 'sine');
}

export function startReminderAlarm(urgent: boolean): void {
  stopReminderAlarm();
  const ring = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (urgent) {
      playTone(ctx, 880, 0, 0.16, 0.16, 'triangle');
      playTone(ctx, 1046.5, 0.18, 0.16, 0.16, 'triangle');
      playTone(ctx, 880, 0.36, 0.22, 0.16, 'triangle');
    } else {
      playTone(ctx, 660, 0, 0.2, 0.1, 'sine');
      playTone(ctx, 880, 0.18, 0.28, 0.09, 'sine');
    }
  };
  ring();
  alarmInterval = window.setInterval(ring, urgent ? 1500 : 2800);
}

export function stopReminderAlarm(): void {
  if (alarmInterval !== null) {
    window.clearInterval(alarmInterval);
    alarmInterval = null;
  }
}

export function playAudioDataUrl(dataUrl: string): boolean {
  try {
    const audio = new Audio(dataUrl);
    void audio.play();
    return true;
  } catch {
    return false;
  }
}
