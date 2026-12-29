import { useState } from 'react';
import {
  Check,
  CloudSun,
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
    <div className="flex h-full flex-col gap-2.5">
      {/* Slim status header */}
      <div className="flex items-center justify-between border-b border-hairline pb-2 text-xs">
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span className="font-semibold ink-1">{clockText}</span>
          {weather && (
            <span className="inline-flex items-center gap-1 ink-2">
              <CloudSun className={cn('size-3.5', accent.text)} />
              {weather.tempC}°C
            </span>
          )}
          {telemetry && (
            <span className="hidden ink-3 sm:inline">
              CPU {telemetry.cpu}% · RAM {telemetry.ramUsedGB}G · Nota {telemetry.score}
            </span>
          )}
          {quotes && (
            <span className="hidden ink-3 md:inline">
              USD R$ {quotes.usdBrl.toFixed(2)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onSwitchClassic}
          className="novva-press rounded-md border border-hairline surface-inset px-2 py-0.5 text-[11px] ink-3 hover-ink-1"
        >
          Layout clássico
        </button>
      </div>

      {/* Kobi-inspired 4-column Bento — adapts automatically to expandedWidth via CSS container query */}
      <div className="@container min-h-0 flex-1">
        <div className="grid h-full grid-cols-2 gap-3 overflow-y-auto pr-0.5 @[730px]:grid-cols-4 @[730px]:gap-0 @[730px]:divide-x @[730px]:divide-hairline @[730px]:overflow-hidden">
          {/* Col 1: Mídia & Cotações */}
          <div className="flex flex-col justify-between gap-2 pb-2 @[730px]:pb-0 @[730px]:pr-3">
          <div>
            <SectionLabel>Mídia</SectionLabel>
            <div className="mt-2 flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMediaAction('prev')}
                aria-label="Anterior"
                className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-2 hover-ink-1"
              >
                <SkipBack className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('playpause')}
                aria-label="Play ou pausa"
                className={cn(
                  'novva-press flex size-7 items-center justify-center rounded-lg',
                  accent.bgSolid
                )}
              >
                <Play className="size-3.5 translate-x-[0.5px] fill-current" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('next')}
                aria-label="Próxima"
                className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-2 hover-ink-1"
              >
                <SkipForward className="size-3.5" />
              </button>
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMediaAction('mute')}
                aria-label="Mudo"
                className="novva-press flex size-6 items-center justify-center rounded border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <VolumeX className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('voldown')}
                aria-label="Abaixar"
                className="novva-press flex size-6 items-center justify-center rounded border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <Volume1 className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('volup')}
                aria-label="Aumentar"
                className="novva-press flex size-6 items-center justify-center rounded border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <Volume2 className="size-3" />
              </button>
            </div>
          </div>

          <div className="border-t border-hairline pt-2 font-mono text-[11px] tabular-nums">
            <SectionLabel className="mb-1">Mercado</SectionLabel>
            {quotes ? (
              <div className="space-y-0.5 ink-2">
                <div className="flex justify-between">
                  <span className="ink-3">USD</span>
                  <span>R$ {quotes.usdBrl.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="ink-3">EUR</span>
                  <span>R$ {quotes.eurBrl.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="ink-3">BTC</span>
                  <span>R$ {Math.round(quotes.btcBrl / 1000)}k</span>
                </div>
              </div>
            ) : (
              <span className="font-sans text-[11px] ink-4">Carregando...</span>
            )}
          </div>
        </div>

        {/* Col 2: Tarefas */}
        <div className="flex min-h-0 flex-col py-3 sm:px-3 sm:py-0">
          <SectionLabel meta={tasks.filter((t) => !t.done).length}>Tarefas</SectionLabel>
          <form onSubmit={handleTaskSubmit} className="mt-2 flex gap-1">
            <input
              type="text"
              value={quickTask}
              onChange={(e) => setQuickTask(e.target.value)}
              placeholder="Adicionar..."
              className="min-w-0 flex-1 rounded-md border border-hairline surface-inset px-2 py-1 text-[11px] ink-1 placeholder:opacity-50 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Nova tarefa"
              className={cn(
                'novva-press flex size-6 shrink-0 items-center justify-center rounded-md',
                accent.bgSolid
              )}
            >
              <Plus className="size-3" />
            </button>
          </form>
          <div
            className={cn(
              'mt-2 flex-1 divide-y divide-hairline overflow-y-auto',
              privacyBlur && 'blur-sm select-none'
            )}
          >
            {tasks.length === 0 ? (
              <p className="py-3 text-[11px] ink-4">Nenhuma tarefa.</p>
            ) : (
              tasks.slice(0, 6).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onToggleTask(t.id)}
                  className="flex w-full items-center gap-1.5 py-1.5 text-left text-[11px]"
                >
                  <span
                    className={cn(
                      'flex size-3 shrink-0 items-center justify-center rounded-[3px] border',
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
        </div>

        {/* Col 3: Mini Calendário Mensal */}
        <div className="flex flex-col py-3 sm:px-3 sm:py-0">
          <SectionLabel className="capitalize">{monthLabel}</SectionLabel>
          <div className="mt-2 grid grid-cols-7 gap-y-1 text-center font-mono text-[10px] tabular-nums">
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="ink-4">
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
                      ? cn('font-semibold', accent.bgSolid)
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
        </div>

        {/* Col 4: Rotinas & WhatsApp */}
        <div className="flex min-h-0 flex-col gap-2 pt-3 sm:pl-3 sm:pt-0">
          <SectionLabel>Rotinas</SectionLabel>
          <div className="space-y-1">
            <button
              type="button"
              onClick={onRunMorning}
              className={cn(
                'novva-press flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium',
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
                className="novva-press flex w-full items-center gap-1.5 rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-left text-[11px] ink-2 hover-ink-1"
              >
                <Zap className="size-3 shrink-0 ink-3" />
                <span className="truncate">{r.name}</span>
              </button>
            ))}
          </div>

          {whatsappPins.length > 0 && (
            <div className="mt-1 border-t border-hairline pt-2">
              <SectionLabel className="mb-1">WhatsApp</SectionLabel>
              <div className={cn('space-y-1', privacyBlur && 'blur-sm select-none')}>
                {whatsappPins.slice(0, 2).map((p) => (
                  <div key={p.id} className="truncate text-[11px] ink-2">
                    <span className={cn('mr-1 font-mono text-[10px]', accent.text)}>{p.tag}</span>
                    {p.contact}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
