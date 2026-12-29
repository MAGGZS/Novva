import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  LayoutGrid,
  Mic,
  Minus,
  Sparkles,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { ACCENT_TOKENS, type AccentTokens } from '@/lib/accent';
import { listMicrophones } from '@/lib/voice';
import { playCallSound } from '@/lib/sounds';
import { desktopBridge } from '@/lib/desktopBridge';
import { NovvaMascot } from '@/components/NovvaMascot';
import { NovvaSplashLoader } from '@/components/NovvaLoader';
import { ToggleSwitch } from '@/components/ui/Primitives';
import type { AccentPreset, NovvaSettings } from '@/types/novva';

interface OnboardingWindowProps {
  accent: AccentTokens;
  settings: NovvaSettings;
  onUpdateSettings: (next: NovvaSettings) => void;
  onComplete: (openFullWindow: boolean) => void;
}

const ACCENT_CHOICES: AccentPreset[] = ['lime', 'emerald', 'sky', 'violet', 'amber', 'rose'];

export function OnboardingWindow({
  accent,
  settings,
  onUpdateSettings,
  onComplete,
}: OnboardingWindowProps) {
  const [booting, setBooting] = useState(true);
  const [step, setStep] = useState<0 | 1 | 2>(0);

  // Microphone permission & live level test
  const [micStatus, setMicStatus] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [micLevel, setMicLevel] = useState(0);
  const [mics, setMics] = useState<Array<{ deviceId: string; label: string }>>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number>(0);

  // Camera permission & live preview test
  const [camStatus, setCamStatus] = useState<'idle' | 'granted' | 'denied' | 'skipped'>('idle');
  const camStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const patch = (partial: Partial<NovvaSettings>) =>
    onUpdateSettings({ ...settings, ...partial });

  // Branded custom splash loader on entry (~950ms)
  useEffect(() => {
    const id = window.setTimeout(() => setBooting(false), 950);
    return () => window.clearTimeout(id);
  }, []);

  // Cleanup any live media tracks on unmount or step exit
  const stopMediaTests = () => {
    if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    try {
      void micCtxRef.current?.close();
    } catch {
      // ignore
    }
    micCtxRef.current = null;
    setMicLevel(0);

    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
  };

  useEffect(() => {
    return () => stopMediaTests();
  }, []);

  useEffect(() => {
    if (camStatus === 'granted' && videoRef.current && camStreamRef.current) {
      videoRef.current.srcObject = camStreamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [camStatus]);

  const handleRequestMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: settings.micDeviceId
          ? { deviceId: { ideal: settings.micDeviceId }, echoCancellation: true }
          : { echoCancellation: true, noiseSuppression: true },
      });
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = stream;
      setMicStatus('granted');
      playCallSound(settings.callSound || 'crystal');

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      micCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(1, rms * 6.5));
        micRafRef.current = requestAnimationFrame(tick);
      };
      tick();

      const list = await listMicrophones();
      setMics(list);
    } catch {
      setMicStatus('denied');
    }
  };

  const handleRequestCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
      });
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      camStreamRef.current = stream;
      setCamStatus('granted');
      patch({ cameraEnabled: true });
    } catch {
      setCamStatus('denied');
    }
  };

  const finishOnboarding = (openFullWindow: boolean) => {
    stopMediaTests();
    onUpdateSettings({
      ...settings,
      onboardingDone: true,
      cameraEnabled: camStatus === 'granted',
    });
    window.setTimeout(() => {
      onComplete(openFullWindow);
    }, 80);
  };

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#080911] ink-1">
      <AnimatePresence>
        {booting && (
          <NovvaSplashLoader
            accent={accent}
            mascot={settings.mascot}
            assistantName={settings.assistantName || 'Novva'}
            caption="Carregando permissões e motor local..."
          />
        )}
      </AnimatePresence>

      {/* Custom Frameless Draggable Titlebar */}
      <header className="novva-drag flex h-11 shrink-0 items-center justify-between border-b border-hairline bg-[#050508] px-4">
        <div className="flex items-center gap-2.5">
          <NovvaMascot mood="idle" config={settings.mascot} size={22} />
          <span className="font-display text-sm font-bold ink-1">
            {settings.assistantName || 'Novva'}
          </span>
          <span className="rounded-full border border-hairline surface-inset px-2 py-0.5 font-mono text-[10px] ink-3">
            Configuração
          </span>
        </div>

        <div className="novva-no-drag flex items-center gap-1">
          <button
            type="button"
            onClick={() => desktopBridge.windowControl('minimize')}
            aria-label="Minimizar"
            className="novva-press flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-white/6 hover-ink-1"
          >
            <Minus className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => desktopBridge.windowControl('close')}
            aria-label="Fechar"
            className="novva-press flex size-7 items-center justify-center rounded-lg ink-3 hover:bg-rose-500/20 hover:text-rose-400"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </header>

      {/* Step progress indicator */}
      <div className="flex items-center justify-center gap-2 pt-5">
        {['Identidade', 'Permissões', 'Começar'].map((label, idx) => {
          const active = step === idx;
          const done = step > idx;
          return (
            <div key={label} className="flex items-center gap-2">
              <div
                className={cn(
                  'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? cn(accent.border, accent.bgSoft, accent.text)
                    : done
                      ? 'border-hairline surface-raised ink-1'
                      : 'border-hairline surface-inset ink-3'
                )}
              >
                <span className="font-mono text-[10px]">{done ? '✓' : idx + 1}</span>
                <span>{label}</span>
              </div>
              {idx < 2 && <span className="h-px w-6 bg-track" />}
            </div>
          );
        })}
      </div>

      {/* Main Animated Stage */}
      <main className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-8 py-5">
        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.div
              key="step-0"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="grid w-full max-w-2xl grid-cols-1 items-center gap-8 sm:grid-cols-12"
            >
              {/* Hero Living Mascot */}
              <div className="flex flex-col items-center text-center sm:col-span-5">
                <div className="flex size-36 items-center justify-center rounded-3xl border border-hairline-strong bg-[#050508] shadow-2xl">
                  <NovvaMascot mood="happy" config={settings.mascot} size={86} />
                </div>
                <h1 className="mt-4 font-display text-2xl font-extrabold ink-1">
                  Olá, eu sou o {settings.assistantName || 'Novva'}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed ink-2 text-pretty">
                  Seu assistente no topo da tela e em janela completa. Antes de subir para a barra, vamos configurar seu perfil e permissões.
                </p>
              </div>

              {/* Quick Identity & Accent Controls */}
              <div className="space-y-4 rounded-2xl border border-hairline surface-panel p-5 sm:col-span-7">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-medium ink-3">Como posso te chamar?</span>
                    <input
                      type="text"
                      value={settings.userName}
                      onChange={(e) => patch({ userName: e.target.value })}
                      placeholder="Seu nome"
                      className="mt-1.5 w-full rounded-xl border border-hairline surface-inset px-3 py-2 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium ink-3">Nome do assistente</span>
                    <input
                      type="text"
                      value={settings.assistantName}
                      onChange={(e) => patch({ assistantName: e.target.value })}
                      placeholder="Novva"
                      className="mt-1.5 w-full rounded-xl border border-hairline surface-inset px-3 py-2 text-xs ink-1 focus:border-hairline-strong focus:outline-none"
                    />
                  </label>
                </div>

                <div>
                  <span className="text-[11px] font-medium ink-3">Cor de destaque</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {ACCENT_CHOICES.map((key) => {
                      const tok = ACCENT_TOKENS[key];
                      const active = settings.accent === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => patch({ accent: key })}
                          className={cn(
                            'novva-press inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium',
                            active
                              ? cn(tok.border, tok.bgSoft, 'ink-1')
                              : 'border-hairline surface-inset ink-3 hover-ink-1'
                          )}
                        >
                          <span className={cn('size-2.5 rounded-full', tok.swatch)} />
                          {tok.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-2xl space-y-4"
            >
              <div className="text-center">
                <h2 className="font-display text-2xl font-extrabold ink-1">
                  Permissões de Microfone e Câmera
                </h2>
                <p className="mt-1 text-xs ink-2">
                  Tudo roda localmente no seu computador. Ative agora para comandos de voz em tempo real e recursos visuais.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* MICROPHONE PERMISSION CARD */}
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-hairline surface-panel p-4">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={cn(
                            'flex size-9 items-center justify-center rounded-xl border',
                            micStatus === 'granted'
                              ? cn(accent.border, accent.bgSoft, accent.text)
                              : 'border-hairline surface-inset ink-2'
                          )}
                        >
                          <Mic className="size-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold ink-1">Microfone</div>
                          <div className="text-[11px] ink-3">Voz em tempo real + "Ei, Novva"</div>
                        </div>
                      </div>
                      {micStatus === 'granted' && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
                            accent.bgSoft,
                            accent.text
                          )}
                        >
                          <Check className="size-3" /> Ativo
                        </span>
                      )}
                    </div>

                    {/* Live Audio Waveform Meter */}
                    <div className="mt-4 flex h-12 items-center justify-center gap-1 rounded-xl border border-hairline surface-inset px-3">
                      {micStatus === 'granted' ? (
                        Array.from({ length: 14 }).map((_, i) => {
                          const wave = Math.sin((i / 13) * Math.PI);
                          const h = Math.max(5, Math.round(5 + micLevel * 32 * (0.45 + wave * 0.75)));
                          return (
                            <span
                              key={i}
                              className={cn('w-1 rounded-full transition-[height] duration-75', accent.dot)}
                              style={{ height: `${h}px` }}
                            />
                          );
                        })
                      ) : (
                        <span className="text-[11px] ink-3">
                          {micStatus === 'denied'
                            ? 'Bloqueado nas permissões do Windows.'
                            : 'Clique abaixo para liberar e testar.'}
                        </span>
                      )}
                    </div>

                    {mics.length > 1 && (
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {mics.slice(0, 3).map((m) => (
                          <button
                            key={m.deviceId}
                            type="button"
                            onClick={() => patch({ micDeviceId: m.deviceId })}
                            className={cn(
                              'max-w-full truncate rounded-md border px-2 py-0.5 text-[10px]',
                              settings.micDeviceId === m.deviceId
                                ? cn(accent.border, accent.bgSoft, accent.text)
                                : 'border-hairline surface-inset ink-3 hover-ink-1'
                            )}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRequestMic()}
                    className={cn(
                      'novva-press w-full rounded-xl py-2 text-xs font-semibold',
                      micStatus === 'granted'
                        ? 'border border-hairline surface-raised ink-1'
                        : accent.bgSolid
                    )}
                  >
                    {micStatus === 'granted' ? 'Testar novamente' : 'Permitir microfone'}
                  </button>
                </div>

                {/* CAMERA PERMISSION CARD */}
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-hairline surface-panel p-4">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={cn(
                            'flex size-9 items-center justify-center rounded-xl border',
                            camStatus === 'granted'
                              ? cn(accent.border, accent.bgSoft, accent.text)
                              : 'border-hairline surface-inset ink-2'
                          )}
                        >
                          <Camera className="size-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold ink-1">Câmera</div>
                          <div className="text-[11px] ink-3">Prévia e recursos visuais (opcional)</div>
                        </div>
                      </div>
                      {camStatus === 'granted' && (
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
                            accent.bgSoft,
                            accent.text
                          )}
                        >
                          <Check className="size-3" /> Ativa
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex h-24 items-center justify-center overflow-hidden rounded-xl border border-hairline surface-inset">
                      {camStatus === 'granted' ? (
                        <video
                          ref={videoRef}
                          muted
                          playsInline
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="px-3 text-center text-[11px] ink-3">
                          {camStatus === 'denied'
                            ? 'Câmera não encontrada ou sem permissão.'
                            : 'Nenhuma imagem sai do seu computador.'}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRequestCamera()}
                    className={cn(
                      'novva-press w-full rounded-xl py-2 text-xs font-semibold',
                      camStatus === 'granted'
                        ? 'border border-hairline surface-raised ink-1'
                        : 'border border-hairline-strong surface-raised ink-1 hover:opacity-90'
                    )}
                  >
                    {camStatus === 'granted' ? 'Câmera verificada' : 'Permitir câmera'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-hairline surface-panel px-4 py-1.5">
                <ToggleSwitch
                  label={`Ativar escuta contínua ("Ei, ${settings.assistantName || 'Novva'}")`}
                  detail="Chame pelo nome a qualquer momento sem clicar no microfone"
                  checked={settings.wakeWordEnabled}
                  accent={accent}
                  onCheckedChange={(v) => patch({ wakeWordEnabled: v })}
                />
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full max-w-lg flex-col items-center text-center"
            >
              <div className="flex size-28 items-center justify-center rounded-3xl border border-hairline-strong bg-[#050508] shadow-2xl">
                <NovvaMascot mood="cool" config={settings.mascot} size={72} />
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold ink-1">
                Tudo pronto, {settings.userName || 'você'}!
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed ink-2 text-pretty">
                O {settings.assistantName || 'Novva'} pode ficar recolhido na Ilha Dinâmica no topo da tela e também abrir como um aplicativo completo em janela sempre que você clicar em expandir.
              </p>

              <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => finishOnboarding(false)}
                  className={cn(
                    'novva-press inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-xs font-bold',
                    accent.bgSolid
                  )}
                >
                  <Sparkles className="size-4" />
                  Subir para a Ilha Dinâmica
                </button>
                <button
                  type="button"
                  onClick={() => finishOnboarding(true)}
                  className="novva-press inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-hairline-strong surface-panel px-5 py-3 text-xs font-semibold ink-1 hover:opacity-90"
                >
                  <LayoutGrid className="size-4" />
                  Abrir Ilha + Janela Completa
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Navigation */}
      <footer className="flex h-14 shrink-0 items-center justify-between border-t border-hairline bg-[#050508] px-6">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : s))}
            className="novva-press inline-flex items-center gap-1.5 rounded-xl border border-hairline surface-panel px-3.5 py-1.5 text-xs font-medium ink-2 hover-ink-1"
          >
            <ArrowLeft className="size-3.5" />
            Voltar
          </button>
        ) : (
          <button
            type="button"
            onClick={() => finishOnboarding(false)}
            className="text-xs ink-3 hover-ink-1"
          >
            Pular configuração
          </button>
        )}

        {step < 2 && (
          <button
            type="button"
            onClick={() => setStep((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : s))}
            className={cn(
              'novva-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold',
              accent.bgSolid
            )}
          >
            Continuar
            <ArrowRight className="size-3.5" />
          </button>
        )}
      </footer>
    </div>
  );
}
