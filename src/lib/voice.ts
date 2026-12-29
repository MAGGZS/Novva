import { desktopBridge, isDesktopRuntime } from '@/lib/desktopBridge';

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceSupported(): boolean {
  if (isDesktopRuntime()) {
    return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }
  return Boolean(getSpeechRecognitionCtor());
}

export async function listMicrophones(): Promise<Array<{ deviceId: string; label: string }>> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    // Request brief permission if labels are blank so real Windows mic names appear
    let devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((d) => d.kind === 'audioinput');
    if (inputs.length > 0 && inputs.every((d) => !d.label)) {
      try {
        const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
        tmp.getTracks().forEach((t) => t.stop());
        devices = await navigator.mediaDevices.enumerateDevices();
      } catch {
        // permission denied — still return device IDs
      }
    }
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Microfone ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

export function listPortugueseVoices(): Array<{ name: string; lang: string }> {
  if (!('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices();
  const pt = all.filter((v) => v.lang.toLowerCase().startsWith('pt'));
  return (pt.length ? pt : all.slice(0, 8)).map((v) => ({ name: v.name, lang: v.lang }));
}

function encodeWav16k(chunks: Float32Array[], inputRate: number): ArrayBuffer {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const pcm = new Int16Array(outLen);

  for (let i = 0; i < outLen; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(merged.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    const count = Math.max(1, end - start);
    for (let j = start; j < end; j += 1) sum += merged[j];
    const sample = Math.max(-1, Math.min(1, sum / count));
    pcm[i] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
  }

  const wav = new ArrayBuffer(44 + pcm.byteLength);
  const view = new DataView(wav);
  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(pos + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.byteLength, true);
  new Uint8Array(wav, 44).set(new Uint8Array(pcm.buffer));
  return wav;
}

export interface VoiceCaptureOptions {
  continuous?: boolean;
  deviceId?: string;
  sttApiKey?: string;
  sttBaseUrl?: string;
  onInterim?: (text: string) => void;
  onLevel?: (level: number) => void;
  onTranscribing?: () => void;
  onFinal: (text: string) => void;
  onError?: (code: string) => void;
  onEnd?: () => void;
}

function startDesktopNativeCapture(options: VoiceCaptureOptions): () => void {
  let stopped = false;
  let finishing = false;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let maxTimer: number | null = null;

  const chunks: Float32Array[] = [];
  let sampleRate = 48000;
  let startedAt = Date.now();
  let heardSpeech = false;
  let lastVoiceAt = Date.now();

  const cleanupAudio = () => {
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    try {
      processor?.disconnect();
    } catch {
      // ignore
    }
    try {
      source?.disconnect();
    } catch {
      // ignore
    }
    try {
      void ctx?.close();
    } catch {
      // ignore
    }
    stream?.getTracks().forEach((t) => t.stop());
    processor = null;
    source = null;
    ctx = null;
    stream = null;
    options.onLevel?.(0);
  };

  const finishAndTranscribe = async (cancelOnly = false) => {
    if (finishing) return;
    finishing = true;
    cleanupAudio();

    if (cancelOnly) {
      options.onEnd?.();
      return;
    }

    if (chunks.length === 0 || (!heardSpeech && Date.now() - startedAt < 700)) {
      options.onError?.('no-speech');
      options.onEnd?.();
      return;
    }

    options.onTranscribing?.();
    try {
      const wav = encodeWav16k(chunks, sampleRate);
      const res = await desktopBridge.transcribeAudio(wav, {
        lang: 'pt',
        apiKey: options.sttApiKey,
        baseUrl: options.sttBaseUrl,
      });
      if (res.ok && res.text.trim()) {
        options.onFinal(res.text.trim());
      } else if (res.ok && !res.text.trim()) {
        options.onError?.('no-speech');
      } else {
        options.onError?.(res.message || 'transcription-failed');
      }
    } catch {
      options.onError?.('transcription-failed');
    } finally {
      options.onEnd?.();
    }
  };

  const boot = async () => {
    try {
      const constraints: MediaStreamConstraints = {
        audio: options.deviceId
          ? {
              deviceId: { ideal: options.deviceId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
      };

      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        // Automatic fallback to default working microphone if selected device failed
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      if (stopped) {
        cleanupAudio();
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AudioCtx();
      sampleRate = ctx.sampleRate || 48000;
      source = ctx.createMediaStreamSource(stream);
      processor = ctx.createScriptProcessor(4096, 1, 1);

      startedAt = Date.now();
      lastVoiceAt = startedAt;

      processor.onaudioprocess = (ev) => {
        if (stopped || finishing) return;
        const input = ev.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(input));

        // Compute RMS volume level (0..1)
        let sumSq = 0;
        for (let i = 0; i < input.length; i += 1) sumSq += input[i] * input[i];
        const rms = Math.sqrt(sumSq / input.length);
        const normalized = Math.min(1, rms * 7.5);
        options.onLevel?.(normalized);

        const now = Date.now();
        if (rms > 0.013) {
          heardSpeech = true;
          lastVoiceAt = now;
        } else if (heardSpeech && now - lastVoiceAt > 1350 && now - startedAt > 750) {
          void finishAndTranscribe(false);
        }
      };

      source.connect(processor);
      // Keep ScriptProcessor alive without playing mic audio back to speakers
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      // Safety cap: stop automatically after 14s
      maxTimer = window.setTimeout(() => {
        void finishAndTranscribe(false);
      }, 14000);
    } catch (err) {
      cleanupAudio();
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        options.onError?.('not-allowed');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        options.onError?.('no-mic-device');
      } else {
        options.onError?.('mic-open-failed');
      }
      options.onEnd?.();
    }
  };

  void boot();

  // Calling stop() stops recording and immediately transcribes what was spoken!
  return () => {
    stopped = true;
    void finishAndTranscribe(false);
  };
}

export function startVoiceCapture(options: VoiceCaptureOptions): (() => void) | null {
  // In Electron Desktop, always use real getUserMedia + local faster-whisper WAV pipeline
  // (Chromium's webkitSpeechRecognition fails with network error in Electron builds)
  if (isDesktopRuntime()) {
    if (options.continuous) {
      // Continuous wake-word mode uses push-to-talk shortcut on desktop to keep CPU idle
      return null;
    }
    return startDesktopNativeCapture(options);
  }

  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError?.('unsupported');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = 'pt-BR';
  recognition.continuous = Boolean(options.continuous);
  recognition.interimResults = true;

  recognition.onresult = (event) => {
    let interim = '';
    let finalText = '';
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      const transcript = result[0]?.transcript || '';
      if (result.isFinal) {
        finalText += transcript;
      } else {
        interim += transcript;
      }
    }
    if (interim.trim()) options.onInterim?.(interim.trim());
    if (finalText.trim()) options.onFinal(finalText.trim());
  };

  recognition.onerror = (ev) => {
    options.onError?.(ev.error || 'unknown');
  };

  recognition.onend = () => {
    options.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    options.onError?.('start-failed');
    return null;
  }

  return () => {
    try {
      recognition.stop();
    } catch {
      // ignore
    }
  };
}

export function speakText(
  text: string,
  options?: { rate?: number; voiceName?: string; onEnd?: () => void } | (() => void)
): void {
  const opts = typeof options === 'function' ? { onEnd: options } : options || {};
  if (!('speechSynthesis' in window)) {
    opts.onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const clean = text.replace(/[*_`#]/g, '').trim();
  if (!clean) {
    opts.onEnd?.();
    return;
  }
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = 'pt-BR';
  utterance.rate = Math.max(0.75, Math.min(1.5, opts.rate ?? 1.05));
  utterance.pitch = 1;

  const voices = window.speechSynthesis.getVoices();
  const preferred =
    (opts.voiceName ? voices.find((v) => v.name === opts.voiceName) : null) ||
    voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith('pt-br') &&
        /natural|google|microsoft|antonio|francisca|daniel/i.test(v.name)
    ) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('pt'));

  if (preferred) utterance.voice = preferred;
  utterance.onend = () => opts.onEnd?.();
  utterance.onerror = () => opts.onEnd?.();
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
