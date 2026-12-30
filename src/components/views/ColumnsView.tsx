import { useState } from 'react';
import {
  Check,
  CloudSun,
  Music,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { SectionLabel } from '@/components/ui/Primitives';
import type {
  CustomRoutine,
  NowPlayingSnapshot,
  QuotesSnapshot,
  TaskItem,
  TelemetrySnapshot,
  WeatherSnapshot,
  WhatsAppPinnedItem,
} from '@/types/novva';

interface ColumnsViewProps {
  accent: AccentTokens;
  clockText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes: QuotesSnapshot | null;
  nowPlaying?: NowPlayingSnapshot | null;
  tasks: TaskItem[];
  routines: CustomRoutine[];
  whatsappPins: WhatsAppPinnedItem[];
  privacyBlur: boolean;
  onAddTask: (title: string) => void;
  onToggleTask: (id: string) => void;
  onMediaAction: (action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown') => void;
  onRunMorning: () => void;
  onRunRoutine: (routine: CustomRoutine) => void;
  onSwitchClassic: () => void;
}

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function ColumnsView({
  accent,
  clockText,
  telemetry,
  weather,
  quotes,
  nowPlaying,
  tasks,
  routines,
  whatsappPins,
  privacyBlur,
  onAddTask,
  onToggleTask,
  onMediaAction,
  onRunMorning,
  onRunRoutine,
  onSwitchClassic,
}: ColumnsViewProps) {
  const [quickTask, setQuickTask] = useState('');

  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const monthLabel = today.toLocaleDateString('pt-BR', { month: 'long' });

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTask.trim()) return;
    onAddTask(quickTask.trim());
    setQuickTask('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* Slim Bento status strip */}
      <div className="bento-card flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-hairline px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span className="font-display text-sm font-extrabold ink-1">{clockText}</span>
          {weather && (
            <span className="inline-flex items-center gap-1 rounded-full border border-hairline surface-inset px-2 py-0.5 text-[11px] ink-2">
              <CloudSun className={cn('size-3', accent.text)} />
              {weather.tempC}°C
            </span>
          )}
          {telemetry && (
            <span className="hidden rounded-full border border-hairline surface-inset px-2 py-0.5 text-[10px] ink-3 sm:inline">
              CPU {telemetry.cpu}% · RAM {telemetry.ramUsedGB}G · Nota{' '}
              <strong className={accent.text}>{telemetry.score}</strong>
            </span>
          )}
          {quotes && (
            <span className="hidden rounded-full border border-hairline surface-inset px-2 py-0.5 text-[10px] ink-3 md:inline">
              USD R$ {quotes.usdBrl.toFixed(2)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onSwitchClassic}
          className="novva-press focus-ring rounded-lg border border-hairline surface-inset px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
        >
          Layout clássico
        </button>
      </div>

      {/* 4-column Bento Grid */}
      <div className="@container min-h-0 flex-1">
        <div className="grid h-full min-h-0 grid-cols-2 gap-2.5 overflow-y-auto pr-0.5 @[730px]:grid-cols-4 @[730px]:overflow-hidden">
          {/* Col 1: Mídia & Cotações */}
          <section className="bento-card flex min-h-0 flex-col justify-between gap-2.5 rounded-2xl border border-hairline p-3">
            <div>
              {nowPlaying ? (
                <div className="mb-2 flex items-center gap-2">
                  {nowPlaying.coverDataUrl ? (
                    <img
                      src={nowPlaying.coverDataUrl}
                      alt={nowPlaying.album || nowPlaying.title}
                      className="size-9 shrink-0 rounded-lg border border-white/15 object-cover shadow-sm"
                    />
                  ) : (
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-hairline surface-inset">
                      <Music
                        className={cn(
                          'size-3.5',
                          nowPlaying.source === 'spotify' ? 'text-[#1DB954]' : accent.text
                        )}
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-bold leading-tight ink-1">
                      {nowPlaying.title}
                    </div>
                    <div className="truncate text-[10px] ink-3">
                      {nowPlaying.artist || nowPlaying.appName}
                    </div>
                  </div>
                </div>
              ) : (
                <SectionLabel>Mídia</SectionLabel>
              )}
              <div className="mt-1.5 flex items-center justify-between rounded-xl border border-hairline surface-inset p-1">
                <button
                  type="button"
                  onClick={() => onMediaAction('prev')}
                  aria-label="Anterior"
                  className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg ink-2 hover:bg-white/5 hover-ink-1"
                >
                  <SkipBack className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMediaAction('playpause')}
                  aria-label={nowPlaying?.isPlaying ? 'Pausar' : 'Reproduzir'}
                  className={cn(
                    'novva-press focus-ring flex h-7 w-9 items-center justify-center rounded-lg shadow-xs',
                    accent.bgSolid
                  )}
                >
                  {nowPlaying?.isPlaying ? (
                    <Pause className="size-3.5 fill-current" />
                  ) : (
                    <Play className="size-3.5 translate-x-[0.5px] fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onMediaAction('next')}
                  aria-label="Próxima"
                  className="novva-press focus-ring flex size-7 items-center justify-center rounded-lg ink-2 hover:bg-white/5 hover-ink-1"
                >
                  <SkipForward className="size-3.5" />
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl border border-hairline surface-inset p-1">
                <button
                  type="button"
                  onClick={() => onMediaAction('mute')}
                  aria-label="Mudo"
                  className="novva-press focus-ring flex h-6 items-center justify-center rounded-md ink-3 hover:bg-white/5 hover-ink-1"
                >
                  <VolumeX className="size-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMediaAction('voldown')}
                  aria-label="Abaixar"
                  className="novva-press focus-ring flex h-6 items-center justify-center rounded-md ink-3 hover:bg-white/5 hover-ink-1"
                >
                  <Volume1 className="size-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onMediaAction('volup')}
                  aria-label="Aumentar"
                  className="novva-press focus-ring flex h-6 items-center justify-center rounded-md ink-3 hover:bg-white/5 hover-ink-1"
                >
                  <Volume2 className="size-3" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-hairline surface-inset p-2 font-mono text-[11px] tabular-nums">
              <SectionLabel className="mb-1.5">Mercado</SectionLabel>
              {quotes ? (
                <div className="space-y-1 ink-2">
                  <div className="flex justify-between">
                    <span className="ink-3">USD</span>
                    <span className="font-semibold ink-1">R$ {quotes.usdBrl.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="ink-3">EUR</span>
                    <span className="font-semibold ink-1">R$ {quotes.eurBrl.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="ink-3">BTC</span>
                    <span className={cn('font-semibold', accent.text)}>
                      R$ {Math.round(quotes.btcBrl / 1000)}k
                    </span>
                  </div>
                </div>
              ) : (
                <span className="font-sans text-[11px] ink-4">Carregando...</span>
              )}
            </div>
          </section>

          {/* Col 2: Tarefas */}
          <section className="bento-card flex min-h-0 flex-col rounded-2xl border border-hairline p-3">
            <div className="flex shrink-0 items-center justify-between gap-1.5">
              <SectionLabel>Tarefas</SectionLabel>
              <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
                {tasks.filter((t) => !t.done).length}
              </span>
            </div>
            <form
              onSubmit={handleTaskSubmit}
              className="focus-within-ring mt-2 flex shrink-0 items-center gap-1 rounded-xl border border-hairline surface-inset p-1"
            >
              <input
                type="text"
                value={quickTask}
                onChange={(e) => setQuickTask(e.target.value)}
                placeholder="Adicionar..."
                className="min-w-0 flex-1 bg-transparent px-1.5 text-[11px] ink-1 placeholder:opacity-50 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Nova tarefa"
                className={cn(
                  'novva-press flex size-6 shrink-0 items-center justify-center rounded-lg',
                  accent.bgSolid
                )}
              >
                <Plus className="size-3" />
              </button>
            </form>
            <div
              className={cn(
                'mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto',
                privacyBlur && 'blur-sm select-none'
              )}
            >
              {tasks.length === 0 ? (
                <div className="flex h-full min-h-[72px] items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] p-2 text-center text-[11px] ink-4">
                  Nenhuma tarefa.
                </div>
              ) : (
                tasks.slice(0, 6).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onToggleTask(t.id)}
                    className="novva-press flex w-full items-center gap-1.5 rounded-lg border border-transparent px-1.5 py-1 text-left text-[11px] hover:border-hairline hover:bg-white/[0.03]"
                  >
                    <span
                      className={cn(
                        'flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border',
                        t.done ? cn('border-transparent', accent.bgSolid) : 'border-hairline-strong'
                      )}
                    >
                      {t.done && <Check className="size-2" />}
                    </span>
                    <span className={cn('truncate', t.done ? 'ink-4 line-through' : 'ink-1')}>
                      {t.title}
                    </span>
                  </button>
                ))
              )}
            </div>
          </section>

          {/* Col 3: Mini Calendário Mensal */}
          <section className="bento-card flex min-h-0 flex-col rounded-2xl border border-hairline p-3">
            <SectionLabel className="capitalize">{monthLabel}</SectionLabel>
            <div className="mt-2 grid flex-1 content-start grid-cols-7 gap-y-1 rounded-xl border border-hairline surface-inset p-2 text-center font-mono text-[10px] tabular-nums">
              {WEEKDAYS.map((d, i) => (
                <span key={i} className="font-semibold ink-4">
                  {d}
                </span>
              ))}
              {Array.from({ length: firstDay }, (_, i) => (
                <span key={`e-${i}`} />
              ))}
              {Array.from({ length: totalDays }, (_, i) => {
                const day = i + 1;
                const isToday = day === today.getDate();
                const isPast = day < today.getDate();
                return (
                  <span
                    key={day}
                    className={cn(
                      'mx-auto flex size-5 items-center justify-center rounded-full',
                      isToday
                        ? cn('font-bold shadow-xs', accent.bgSolid)
                        : isPast
                          ? 'ink-4'
                          : 'ink-2'
                    )}
                  >
                    {day}
                  </span>
                );
              })}
            </div>
          </section>

          {/* Col 4: Rotinas & WhatsApp */}
          <section className="bento-card flex min-h-0 flex-col justify-between gap-2 rounded-2xl border border-hairline p-3">
            <div className="min-h-0">
              <SectionLabel>Rotinas</SectionLabel>
              <div className="mt-2 space-y-1.5">
                <button
                  type="button"
                  onClick={onRunMorning}
                  className={cn(
                    'novva-press focus-ring flex w-full items-center gap-1.5 rounded-xl px-2.5 py-2 text-left text-[11px] font-bold shadow-xs',
                    accent.bgSolid
                  )}
                >
                  <Sun className="size-3.5 shrink-0" />
                  Bom dia completo
                </button>
                {routines.slice(0, 3).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onRunRoutine(r)}
                    className="novva-press focus-ring flex w-full items-center gap-1.5 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-left text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
                  >
                    <Zap className={cn('size-3 shrink-0', accent.text)} />
                    <span className="truncate">{r.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {whatsappPins.length > 0 && (
              <div className="rounded-xl border border-hairline surface-inset p-2">
                <SectionLabel className="mb-1">WhatsApp</SectionLabel>
                <div className={cn('space-y-1', privacyBlur && 'blur-sm select-none')}>
                  {whatsappPins.slice(0, 2).map((p) => (
                    <div key={p.id} className="truncate text-[11px] ink-2">
                      <span className={cn('mr-1 font-mono text-[10px] font-semibold', accent.text)}>
                        {p.tag}
                      </span>
                      {p.contact}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
