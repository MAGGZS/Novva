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
  let interimTimer: number | null = null;

  const chunks: Float32Array[] = [];
  let sampleRate = 48000;
  let startedAt = Date.now();
  let heardSpeech = false;
  let lastVoiceAt = Date.now();
  let interimInFlight = false;
  let lastInterimChunkCount = 0;
  let lastInterimText = '';

  const cleanupAudio = () => {
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (interimTimer !== null) {
      window.clearInterval(interimTimer);
      interimTimer = null;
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

  const runInterimPass = async () => {
    if (stopped || finishing || interimInFlight || !heardSpeech) return;
    if (chunks.length <= lastInterimChunkCount + 2) return;
    interimInFlight = true;
    const snapCount = chunks.length;
    const snapshot = chunks.slice();
    try {
      const wav = encodeWav16k(snapshot, sampleRate);
      const res = await desktopBridge.transcribeAudio(wav, {
        lang: 'pt',
        interim: true,
        apiKey: options.sttApiKey,
        baseUrl: options.sttBaseUrl,
      });
      if (!stopped && !finishing && res.ok && res.text.trim()) {
        const clean = res.text.trim();
        lastInterimChunkCount = snapCount;
        if (clean !== lastInterimText) {
          lastInterimText = clean;
          options.onInterim?.(clean);
        }
      }
    } catch {
      // ignore transient interim errors
    } finally {
      interimInFlight = false;
    }
  };

  const finishAndTranscribe = async (cancelOnly = false) => {
    if (finishing) return;
    finishing = true;
    cleanupAudio();

    if (cancelOnly) {
      options.onEnd?.();
      return;
    }

    if (chunks.length === 0 || (!heardSpeech && !lastInterimText && Date.now() - startedAt < 700)) {
      options.onError?.('no-speech');
      options.onEnd?.();
      return;
    }

    // If interim already transcribed the latest audio, execute immediately with zero extra wait!
    if (lastInterimText && chunks.length - lastInterimChunkCount <= 4) {
      options.onFinal(lastInterimText);
      options.onEnd?.();
      return;
    }

    options.onTranscribing?.();
    try {
      const wav = encodeWav16k(chunks, sampleRate);
      const res = await desktopBridge.transcribeAudio(wav, {
        lang: 'pt',
        interim: false,
        apiKey: options.sttApiKey,
        baseUrl: options.sttBaseUrl,
      });
      const finalText = (res.ok && res.text.trim()) || lastInterimText;
      if (finalText) {
        options.onFinal(finalText);
      } else if (res.ok) {
        options.onError?.('no-speech');
      } else {
        options.onError?.(res.message || 'transcription-failed');
      }
    } catch {
      if (lastInterimText) options.onFinal(lastInterimText);
      else options.onError?.('transcription-failed');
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

        let sumSq = 0;
        for (let i = 0; i < input.length; i += 1) sumSq += input[i] * input[i];
        const rms = Math.sqrt(sumSq / input.length);
        const normalized = Math.min(1, rms * 7.5);
        options.onLevel?.(normalized);

        const now = Date.now();
        if (rms > 0.013) {
          heardSpeech = true;
          lastVoiceAt = now;
        } else if (heardSpeech && now - lastVoiceAt > 1050 && now - startedAt > 650) {
          void finishAndTranscribe(false);
        }
      };

      source.connect(processor);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      // Stream live partial transcripts every 650ms while speaking
      interimTimer = window.setInterval(() => {
        void runInterimPass();
      }, 650);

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

  return () => {
    stopped = true;
    void finishAndTranscribe(false);
  };
}

function startDesktopContinuousWakeCapture(options: VoiceCaptureOptions): () => void {
  let stopped = false;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;

  let sampleRate = 48000;
  let speaking = false;
  let speechStartAt = 0;
  let lastVoiceAt = 0;
  let utteranceChunks: Float32Array[] = [];
  let preRoll: Float32Array[] = [];
  let busy = false;

  const cleanup = () => {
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
  };

  const flushUtterance = async (snap: Float32Array[]) => {
    if (stopped || busy || snap.length < 4) return;
    busy = true;
    try {
      const wav = encodeWav16k(snap, sampleRate);
      const res = await desktopBridge.transcribeAudio(wav, {
        lang: 'pt',
        interim: true,
        apiKey: options.sttApiKey,
        baseUrl: options.sttBaseUrl,
      });
      if (!stopped && res.ok && res.text.trim()) {
        options.onFinal(res.text.trim());
      }
    } catch {
      // ignore
    } finally {
      busy = false;
    }
  };

  const boot = async () => {
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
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
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      if (stopped) {
        cleanup();
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AudioCtx();
      sampleRate = ctx.sampleRate || 48000;
      source = ctx.createMediaStreamSource(stream);
      processor = ctx.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (ev) => {
        if (stopped) return;
        const frame = new Float32Array(ev.inputBuffer.getChannelData(0));
        let sumSq = 0;
        for (let i = 0; i < frame.length; i += 1) sumSq += frame[i] * frame[i];
        const rms = Math.sqrt(sumSq / frame.length);
        const now = Date.now();

        if (!speaking) {
          preRoll.push(frame);
          if (preRoll.length > 7) preRoll.shift();
          if (rms > 0.008 && !busy) {
            speaking = true;
            speechStartAt = now;
            lastVoiceAt = now;
            utteranceChunks = [...preRoll];
          }
          return;
        }

        utteranceChunks.push(frame);
        if (rms > 0.006) {
          lastVoiceAt = now;
        }

        const silenceMs = now - lastVoiceAt;
        const durMs = now - speechStartAt;
        if (silenceMs > 700 || durMs > 5200) {
          const snap = utteranceChunks;
          utteranceChunks = [];
          speaking = false;
          void flushUtterance(snap);
        }
      };

      source.connect(processor);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
    } catch {
      cleanup();
    }
  };

  void boot();

  return () => {
    stopped = true;
    cleanup();
  };
}

export function startVoiceCapture(options: VoiceCaptureOptions): (() => void) | null {
  if (isDesktopRuntime()) {
    if (options.continuous) {
      return startDesktopContinuousWakeCapture(options);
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

export const EDGE_NEURAL_VOICES: Array<{ id: string; label: string; style: string }> = [
  { id: 'pt-BR-FranciscaNeural', label: 'Francisca', style: 'Feminina · Natural' },
  { id: 'pt-BR-AntonioNeural', label: 'Antônio', style: 'Masculina · Natural' },
  { id: 'pt-BR-ThalitaNeural', label: 'Thalita', style: 'Feminina · Expressiva' },
  { id: 'pt-BR-DonatoNeural', label: 'Donato', style: 'Masculina · Calma' },
  { id: 'pt-BR-BrendaNeural', label: 'Brenda', style: 'Feminina · Jovem' },
  { id: 'pt-BR-FabioNeural', label: 'Fábio', style: 'Masculina · Direta' },
];

let activeTtsAudio: HTMLAudioElement | null = null;

export function speakText(
  text: string,
  options?:
    | {
        rate?: number;
        voiceName?: string;
        ttsEngine?: 'edge' | 'piper' | 'browser';
        edgeVoice?: string;
        piperEnabled?: boolean;
        piperModelPath?: string;
        duckAudio?: boolean;
        onError?: (msg: string) => void;
        onEnd?: () => void;
      }
    | (() => void)
): void {
  const opts = typeof options === 'function' ? { onEnd: options } : options || {};
  stopSpeaking();
  const clean = text.replace(/[*_`#]/g, '').trim();
  if (!clean) {
    opts.onEnd?.();
    return;
  }

  const finish = () => {
    if (opts.duckAudio) void desktopBridge.duckAudio(false);
    opts.onEnd?.();
  };

  if (opts.duckAudio) {
    void desktopBridge.duckAudio(true);
  }

  const fallbackSpeech = () => {
    if (!('speechSynthesis' in window)) {
      finish();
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
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  };

  const playAudioDataUrl = (dataUrl: string, onFail: () => void, playbackRate = 1) => {
    const audio = new Audio(dataUrl);
    activeTtsAudio = audio;
    audio.playbackRate = Math.max(0.8, Math.min(1.4, playbackRate));
    audio.onended = () => {
      if (activeTtsAudio === audio) activeTtsAudio = null;
      finish();
    };
    audio.onerror = () => {
      if (activeTtsAudio === audio) activeTtsAudio = null;
      onFail();
    };
    void audio.play().catch(() => {
      if (activeTtsAudio === audio) activeTtsAudio = null;
      onFail();
    });
  };

  const engine = opts.ttsEngine || (opts.piperEnabled ? 'piper' : 'edge');

  if (isDesktopRuntime()) {
    const tryEdgeFallback = () => {
      void desktopBridge
        .speakWithEdge(clean, opts.edgeVoice || 'pt-BR-FranciscaNeural', opts.rate ?? 1.05)
        .then((res) => {
          if (res.ok && res.dataUrl) {
            playAudioDataUrl(res.dataUrl, fallbackSpeech, 1);
          } else {
            fallbackSpeech();
          }
        })
        .catch(() => fallbackSpeech());
    };

    if (engine === 'edge') {
      tryEdgeFallback();
      return;
    }

    if (engine === 'piper' || opts.piperEnabled) {
      void desktopBridge
        .speakWithPiper(clean, opts.piperModelPath)
        .then((res) => {
          if (res.ok && res.dataUrl) {
            playAudioDataUrl(res.dataUrl, fallbackSpeech, opts.rate ?? 1.0);
          } else {
            fallbackSpeech();
          }
        })
        .catch(() => fallbackSpeech());
      return;
    }
  }

  fallbackSpeech();
}

export function stopSpeaking(): void {
  if (activeTtsAudio) {
    try {
      activeTtsAudio.pause();
      activeTtsAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeTtsAudio = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
