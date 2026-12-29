import {
  CloudSun,
  Code2,
  FolderOpen,
  Music,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Sun,
  Terminal,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { SectionLabel } from '@/components/ui/Primitives';
import type {
  ActiveTimer,
  HabitItem,
  QuotesSnapshot,
  TabId,
  TaskItem,
  TelemetrySnapshot,
  WeatherSnapshot,
} from '@/types/novva';

interface NowViewProps {
  accent: AccentTokens;
  clockText: string;
  dateText: string;
  telemetry: TelemetrySnapshot | null;
  weather: WeatherSnapshot | null;
  quotes?: QuotesSnapshot | null;
  tasks: TaskItem[];
  habits: HabitItem[];
  activeTimer: ActiveTimer | null;
  privacyBlur: boolean;
  onRunRoutine: () => void;
  onIncrementHabit: (id: string) => void;
  onToggleTask: (id: string) => void;
  onStartPomodoro: () => void;
  onMediaAction: (action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown') => void;
  onLaunchApp: (appId: string) => void;
  onNavigate: (tab: TabId) => void;
}

const QUICK_APPS = [
  { id: 'terminal', label: 'Terminal', icon: Terminal },
  { id: 'code', label: 'VS Code', icon: Code2 },
  { id: 'spotify', label: 'Spotify', icon: Music },
  { id: 'explorer', label: 'Arquivos', icon: FolderOpen },
];

export function NowView({
  accent,
  clockText,
  dateText,
  telemetry,
  weather,
  quotes,
  tasks,
  habits,
  activeTimer,
  privacyBlur,
  onRunRoutine,
  onIncrementHabit,
  onToggleTask,
  onStartPomodoro,
  onMediaAction,
  onLaunchApp,
  onNavigate,
}: NowViewProps) {
  const pendingTasks = tasks.filter((t) => !t.done).slice(0, 4);

  return (
    <div className="grid h-full grid-cols-1 divide-y divide-hairline overflow-y-auto sm:grid-cols-12 sm:divide-x sm:divide-y-0 sm:overflow-hidden">
      {/* Left zone: Hero clock + Routine + Media + Habits */}
      <div className="flex flex-col justify-between gap-4 pb-4 sm:col-span-5 sm:pb-0 sm:pr-5">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-4xl font-extrabold tracking-tight ink-1 tabular-nums">
              {clockText}
            </span>
            {weather && (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs ink-2 tabular-nums">
                <CloudSun className={cn('size-3.5', accent.text)} />
                {weather.tempC}°C
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs ink-3">
            <span className="capitalize">{dateText}</span>
            {weather && (
              <>
                <span className="ink-4">·</span>
                <span className="truncate">{weather.city}</span>
              </>
            )}
            {quotes && (
              <>
                <span className="ink-4">·</span>
                <span className="shrink-0 font-mono text-[11px] ink-3 tabular-nums">
                  US$ {quotes.usdBrl.toFixed(2)}
                </span>
              </>
            )}
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={onRunRoutine}
              className={cn(
                'novva-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold',
                accent.bgSolid
              )}
            >
              <Sun className="size-3.5" />
              Bom dia
            </button>
            <button
              type="button"
              onClick={onStartPomodoro}
              className="novva-press inline-flex items-center gap-1.5 rounded-xl border border-hairline surface-panel px-3.5 py-2 text-xs font-semibold ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <Timer className="size-3.5" />
              {activeTimer ? 'Foco ativo' : 'Foco 25m'}
            </button>
          </div>
        </div>

        {/* Media & Volume hairline strip */}
        <div className="border-t border-hairline pt-3">
          <SectionLabel>Mídia</SectionLabel>
          <div className="mt-2 flex items-center justify-between">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMediaAction('prev')}
                aria-label="Faixa anterior"
                className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-2 hover-ink-1"
              >
                <SkipBack className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('playpause')}
                aria-label="Reproduzir ou pausar"
                className="novva-press flex size-7 items-center justify-center rounded-lg control-contrast hover:opacity-90"
              >
                <Play className="size-3.5 translate-x-[0.5px] fill-current" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('next')}
                aria-label="Próxima faixa"
                className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-2 hover-ink-1"
              >
                <SkipForward className="size-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMediaAction('mute')}
                aria-label="Silenciar"
                className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <VolumeX className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('voldown')}
                aria-label="Diminuir volume"
                className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <Volume1 className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('volup')}
                aria-label="Aumentar volume"
                className="novva-press flex size-7 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <Volume2 className="size-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Habits inline */}
        <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-3">
          {habits.map((habit) => {
            const pct = Math.min(100, Math.round((habit.current / Math.max(1, habit.target)) * 100));
            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => onIncrementHabit(habit.id)}
                className="novva-press group text-left"
              >
                <div className="flex items-center justify-between text-[11px] ink-3 group-hover-ink-1">
                  <span>{habit.label}</span>
                  <Plus className="size-3 opacity-60 group-hover:opacity-100" />
                </div>
                <div className="mt-1 font-mono text-sm font-semibold ink-1 tabular-nums">
                  {habit.current}/{habit.target}
                  <span className="ml-1 font-sans text-[11px] font-normal ink-3">{habit.unit}</span>
                </div>
                <div className="mt-1.5 h-0.5 w-full overflow-hidden rounded-full bg-track">
                  <div className={cn('h-full', accent.dot)} style={{ width: `${pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right zone: Live telemetry strip + Tasks + Quick launch */}
      <div className="flex flex-col justify-between gap-4 pt-4 sm:col-span-7 sm:pl-5 sm:pt-0">
        {/* Flat telemetry strip */}
        <button
          type="button"
          onClick={() => onNavigate('system')}
          className="novva-press group flex w-full items-center justify-between gap-4 rounded-2xl border border-hairline surface-panel px-4 py-3 text-left hover:border-hairline-strong"
        >
          <div className="flex items-center gap-6 font-mono tabular-nums">
            <div>
              <div className="font-sans text-[10px] uppercase ink-3">Saúde</div>
              <div className={cn('mt-0.5 text-xl font-semibold', accent.text)}>
                {telemetry?.score ?? '--'}
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] uppercase ink-3">CPU</div>
              <div className="mt-0.5 text-xl font-semibold ink-1">
                {telemetry ? `${telemetry.cpu}%` : '--'}
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] uppercase ink-3">RAM</div>
              <div className="mt-0.5 text-xl font-semibold ink-1">
                {telemetry ? `${telemetry.ramUsedGB}G` : '--'}
              </div>
            </div>
          </div>
          <div className="hidden text-right sm:block">
            <div className="text-[11px] ink-3 group-hover-ink-1">Sistema</div>
            <div className="mt-0.5 max-w-36 truncate font-mono text-[11px] ink-4 tabular-nums">
              {telemetry?.processes[0]
                ? `${telemetry.processes[0].name} · ${telemetry.processes[0].memMB}M`
                : 'Monitorar'}
            </div>
          </div>
        </button>

        {/* Open tasks */}
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <SectionLabel>Próximas tarefas</SectionLabel>
            <button
              type="button"
              onClick={() => onNavigate('workspace')}
              className="text-[11px] ink-3 hover-ink-1"
            >
              Abrir agenda
            </button>
          </div>

          {pendingTasks.length === 0 ? (
            <div className="mt-3 flex items-center justify-between border-t border-hairline pt-3 text-xs ink-3">
              <span>Nenhuma tarefa aberta.</span>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className={cn('font-medium', accent.text)}
              >
                Criar tarefa
              </button>
            </div>
          ) : (
            <ul
              className={cn(
                'mt-2 divide-y divide-hairline border-t border-hairline',
                privacyBlur && 'blur-sm select-none'
              )}
            >
              {pendingTasks.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="novva-press flex w-full items-center justify-between gap-3 py-2 text-left text-xs ink-1 hover-ink-1"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="size-3.5 shrink-0 rounded-[4px] border border-hairline-strong" />
                      <span className="truncate">{task.title}</span>
                    </span>
                    {task.time && (
                      <span className="shrink-0 font-mono text-[11px] ink-3 tabular-nums">
                        {task.time}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Minimal quick app launchers */}
        <div className="border-t border-hairline pt-3">
          <div className="grid grid-cols-4 gap-1.5">
            {QUICK_APPS.map((app) => {
              const Icon = app.icon;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onLaunchApp(app.id)}
                  className="novva-press flex items-center justify-center gap-1.5 rounded-lg border border-hairline surface-inset px-2 py-1.5 text-[11px] ink-2 hover:border-hairline-strong hover-ink-1"
                >
                  <Icon className="size-3.5 shrink-0 ink-3" />
                  <span className="truncate">{app.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
