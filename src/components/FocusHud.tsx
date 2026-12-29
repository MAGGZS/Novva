import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUp, Mic, MicOff, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { NovvaMascot } from '@/components/NovvaMascot';
import type {
  ActiveTimer,
  AssistantMood,
  MascotConfig,
  QuotesSnapshot,
  TaskItem,
  TelemetrySnapshot,
  WeatherSnapshot,
} from '@/types/novva';

interface FocusHudProps {
  accent: AccentTokens;
  mood: AssistantMood;
  mascotConfig: MascotConfig;
  assistantName: string;
  clockText: string;
  dateText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes: QuotesSnapshot | null;
  tasks: TaskItem[];
  activeTimer: ActiveTimer | null;
  lastReply: string | null;
  listening: boolean;
  privacyBlur: boolean;
  onToggleVoice: () => void;
  onSubmitPrompt: (prompt: string) => void;
  onClose: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function WireframeOrb({ active, stroke }: { active: boolean; stroke: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const size = 220;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Precompute fibonacci sphere points (120 crisp minimal dots)
    const count = 120;
    const points: Array<[number, number, number]> = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i += 1) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = golden * i;
      points.push([Math.cos(theta) * r, y, Math.sin(theta) * r]);
    }

    let angle = 0;
    let raf = 0;

    const draw = () => {
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const pulse = active ? 1 + Math.sin(angle * 4) * 0.06 : 1;
      const radius = 84 * pulse;

      // Subtle outer precision ring
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const cosY = Math.cos(angle);
      const sinY = Math.sin(angle);
      const cosX = Math.cos(0.32);
      const sinX = Math.sin(0.32);

      for (const [px, py, pz] of points) {
        const x1 = px * cosY - pz * sinY;
        const z1 = px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const depth = (z2 + 1.4) / 2.4;
        const sx = cx + x1 * radius;
        const sy = cy + y2 * radius;
        const dotR = 0.8 + depth * (active ? 1.7 : 1.15);

        ctx.beginPath();
        ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
        ctx.fillStyle = active ? stroke : 'rgba(244, 244, 246, 0.72)';
        ctx.globalAlpha = Math.max(0.12, depth * (active ? 0.9 : 0.55));
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reduced) {
        angle += active ? 0.022 : 0.006;
        raf = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [active, stroke]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 220, height: 220 }}
      className="pointer-events-none"
      aria-hidden="true"
    />
  );
}

export function FocusHud({
  accent,
  mood,
  mascotConfig,
  assistantName,
  clockText,
  dateText,
  telemetry,
  weather,
  quotes,
  tasks,
  activeTimer,
  lastReply,
  listening,
  privacyBlur,
  onToggleVoice,
  onSubmitPrompt,
  onClose,
}: FocusHudProps) {
  const [input, setInput] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pendingTasks = tasks.filter((t) => !t.done).slice(0, 3);
  const isActiveVoice = mood === 'listening' || mood === 'speaking' || mood === 'thinking';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    onSubmitPrompt(text);
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex h-dvh flex-col justify-between surface-bezel p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-10"
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.99 }}
      transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
      role="dialog"
      aria-label="Modo foco"
    >
      {/* Top quiet header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs ink-3">
          <NovvaMascot mood={mood} config={mascotConfig} size={22} />
          <span className="font-medium ink-1">{assistantName || 'Novva'} · Modo Foco</span>
          {weather && (
            <span className="hidden font-mono tabular-nums sm:inline">
              {weather.city} · {weather.tempC}°C
            </span>
          )}
          {quotes && (
            <span className="hidden font-mono tabular-nums md:inline">
              USD R$ {quotes.usdBrl.toFixed(2)} · BTC R$ {Math.round(quotes.btcBrl / 1000)}k
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar modo foco"
          className="novva-press flex size-8 items-center justify-center rounded-lg border border-hairline surface-panel ink-2 hover:border-hairline-strong hover-ink-1"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Focal center: 3D wireframe reactive orb + hero time */}
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-7">
        <div className="relative flex size-56 items-center justify-center">
          <WireframeOrb active={isActiveVoice} stroke={accent.hex} />
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-mono text-4xl font-semibold tracking-tight ink-1 tabular-nums">
              {activeTimer ? formatTimer(activeTimer.remainingSeconds) : clockText}
            </span>
            <span className="mt-1 text-xs capitalize ink-3">
              {activeTimer ? activeTimer.label : dateText}
            </span>
          </div>
        </div>

        {lastReply && (
          <p className="max-w-lg text-center text-sm leading-relaxed ink-2 text-pretty">
            {lastReply}
          </p>
        )}

        {/* Hairline telemetry + open tasks */}
        <div className="grid w-full grid-cols-1 divide-y divide-hairline border-y border-hairline sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="flex items-center justify-between py-4 sm:pr-6">
            <div>
              <div className="text-[11px] uppercase ink-3">Saúde</div>
              <div className={cn('mt-1 font-mono text-xl font-semibold tabular-nums', accent.text)}>
                {telemetry?.score ?? '--'}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase ink-3">CPU</div>
              <div className="mt-1 font-mono text-xl font-semibold ink-1 tabular-nums">
                {telemetry ? `${telemetry.cpu}%` : '--'}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase ink-3">RAM</div>
              <div className="mt-1 font-mono text-xl font-semibold ink-1 tabular-nums">
                {telemetry ? `${telemetry.ramPercent}%` : '--'}
              </div>
            </div>
          </div>

          <div className="py-4 sm:pl-6">
            <div className="text-[11px] uppercase ink-3">Fila</div>
            {pendingTasks.length === 0 ? (
              <p className="mt-2 text-xs ink-3">Sem tarefas abertas.</p>
            ) : (
              <ul className={cn('mt-2 space-y-1.5', privacyBlur && 'blur-sm select-none')}>
                {pendingTasks.map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate ink-1">{task.title}</span>
                    {task.time && (
                      <span className="shrink-0 font-mono text-[11px] ink-3 tabular-nums">
                        {task.time}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Bottom inset command bar */}
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-lg items-center gap-2 rounded-xl border border-hairline-strong surface-inset px-2 py-1.5 focus-within:border-hairline-strong"
      >
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={listening ? 'Parar escuta' : 'Falar comando'}
          className={cn(
            'novva-press flex size-8 shrink-0 items-center justify-center rounded-lg border',
            listening
              ? cn('border-transparent', accent.bgSolid)
              : 'border-hairline surface-panel ink-2 hover-ink-1'
          )}
        >
          {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Comando ou pergunta..."
          className="w-full bg-transparent px-1 text-sm ink-1 placeholder:opacity-50 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Enviar"
          className={cn(
            'novva-press flex size-8 shrink-0 items-center justify-center rounded-lg',
            accent.bgSolid
          )}
        >
          <ArrowUp className="size-4" />
        </button>
      </form>
    </motion.div>
  );
}
