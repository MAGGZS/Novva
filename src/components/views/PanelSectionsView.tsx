import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  Check,
  ClipboardCopy,
  Clock,
  Code2,
  Droplets,
  ExternalLink,
  FileText,
  FolderOpen,
  Keyboard,
  Link2,
  Maximize2,
  MessageSquare,
  Mic2,
  Minus,
  Music,
  Palette,
  Pause,
  Pin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Timer,
  Trash2,
  Upload,
  Video,
  Volume1,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { parseNaturalReminderTime } from '@/lib/agentEngine';
import { fetchTrackLyrics, type LyricsResult } from '@/lib/lyrics';
import { desktopBridge } from '@/lib/desktopBridge';
import { PrecisionSlider } from '@/components/ui/Primitives';
import type {
  ActiveTimer,
  AudioSession,
  CalendarEventItem,
  ChatAttachment,
  ClipboardEntry,
  CustomPhrase,
  CustomRoutine,
  HabitItem,
  NoteItem,
  NowPlayingSnapshot,
  ReminderItem,
  RoutineStep,
  TrayFileItem,
  VoiceMacro,
  WhatsAppPinnedItem,
  WhatsAppTagKind,
} from '@/types/novva';

function fmt(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRelativeTime(triggerAt: number, nowMs: number): string {
  const diffMin = Math.round((triggerAt - nowMs) / 60_000);
  if (diffMin <= 0) return 'agora';
  if (diffMin < 60) return `em ${diffMin}m`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m > 0 ? `em ${h}h ${m}m` : `em ${h}h`;
}

/* ==================== 1. LEMBRETES + AGENDA ==================== */
export function RemindersSection({
  accent,
  reminders,
  calendarEvents = [],
  privacyBlur,
  onAddReminder,
  onToggleReminderDone,
  onSnoozeReminder,
  onDeleteReminder,
  onRefreshCalendar,
  onStatusFeedback,
}: {
  accent: AccentTokens;
  reminders: ReminderItem[];
  calendarEvents?: CalendarEventItem[];
  privacyBlur: boolean;
  onAddReminder: (item: Omit<ReminderItem, 'id' | 'done'>) => void;
  onToggleReminderDone?: (id: string) => void;
  onSnoozeReminder?: (id: string, mins: number) => void;
  onDeleteReminder: (id: string) => void;
  onRefreshCalendar?: () => void;
  onStatusFeedback: (msg: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState('+15m');
  const [urgent, setUrgent] = useState(false);
  const [filter, setFilter] = useState<'active' | 'urgent' | 'done'>('active');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const activeList = reminders.filter((r) => !r.done);
  const urgentList = activeList.filter((r) => r.urgent);
  const doneList = reminders.filter((r) => r.done);

  const visible = useMemo(() => {
    const base = filter === 'done' ? doneList : filter === 'urgent' ? urgentList : activeList;
    return [...base].sort((a, b) => a.triggerAt - b.triggerAt);
  }, [activeList, doneList, filter, urgentList]);

  const upcomingMeetings = useMemo(
    () => calendarEvents.filter((ev) => ev.endAt > nowMs).slice(0, 3),
    [calendarEvents, nowMs]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsed = parseNaturalReminderTime(when.trim() || '+15m');
    if (!parsed) {
      onStatusFeedback('Horário inválido. Use ex: 15:00, +10m ou meio-dia.');
      return;
    }
    onAddReminder({
      title: title.trim(),
      triggerAt: parsed.triggerAt,
      urgent,
      fullscreen: urgent,
    });
    setTitle('');
    setUrgent(false);
    onStatusFeedback(`${urgent ? 'Alarme urgente' : 'Lembrete'} para ${parsed.label}.`);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold leading-tight ink-1">Lembretes</h2>
          <p className="text-xs ink-3">Alertas com contagem regressiva, soneca e reuniões</p>
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { id: 'active' as const, label: `Ativos (${activeList.length})` },
              { id: 'urgent' as const, label: `Urgentes (${urgentList.length})` },
              { id: 'done' as const, label: `Concluídos (${doneList.length})` },
            ]
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                'novva-press rounded-lg border px-2.5 py-1 text-[11px] font-semibold',
                filter === f.id
                  ? cn(accent.border, accent.bgSoft, accent.text)
                  : 'border-hairline surface-inset ink-3 hover-ink-1'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rich Creation Bar + Quick Time Chips */}
      <form onSubmit={handleSubmit} className="bento-card shrink-0 space-y-2 rounded-2xl border border-hairline p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Ligar pro cliente, tomar remédio, pagar boleto..."
            className="focus-within-ring min-w-[160px] flex-1 rounded-xl border border-hairline surface-inset px-3 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
          />
          <div className="flex items-center gap-1 rounded-xl border border-hairline surface-inset px-2 py-1.5">
            <Clock className="size-3 ink-4" />
            <input
              type="text"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              placeholder="15:00 / +15m"
              className="w-20 bg-transparent font-mono text-xs ink-1 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setUrgent((v) => !v)}
            className={cn(
              'novva-press rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold',
              urgent
                ? 'border-rose-500/40 bg-rose-500/20 text-rose-300'
                : 'border-hairline surface-inset ink-3 hover-ink-1'
            )}
          >
            {urgent ? '● Urgente' : 'Urgente'}
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className={cn(
              'novva-press inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-40',
              accent.bgSolid
            )}
          >
            <Plus className="size-3.5" />
            Agendar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-[10px] ink-4">Atalhos:</span>
          {['+5m', '+15m', '+30m', '+1h', '18:00', 'meio-dia'].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setWhen(chip)}
              className={cn(
                'novva-press rounded-md border px-2 py-0.5 font-mono text-[10px]',
                when === chip
                  ? cn(accent.border, accent.bgSoft, accent.text)
                  : 'border-hairline surface-inset ink-3 hover-ink-1'
              )}
            >
              {chip}
            </button>
          ))}
        </div>
      </form>

      {/* Upcoming Calendar Meetings Strip (if ICS configured) */}
      {upcomingMeetings.length > 0 && (
        <div className="bento-card shrink-0 space-y-1.5 rounded-2xl border border-hairline p-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ink-3">
              <Calendar className={cn('size-3', accent.text)} />
              Próximas reuniões
            </span>
            {onRefreshCalendar && (
              <button
                type="button"
                onClick={onRefreshCalendar}
                className="ink-4 hover-ink-1"
                aria-label="Atualizar calendário"
              >
                <RefreshCw className="size-3" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {upcomingMeetings.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold ink-1">{ev.title}</div>
                  <div className="font-mono text-[10px] ink-3">
                    {new Date(ev.startAt).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                {ev.meetingUrl && (
                  <button
                    type="button"
                    onClick={() => void desktopBridge.openTarget(ev.meetingUrl!)}
                    className={cn(
                      'novva-press inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold',
                      accent.bgSolid
                    )}
                  >
                    <Video className="size-2.5" />
                    Entrar
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reminder Cards List */}
      <div className={cn('min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5', privacyBlur && 'blur-sm select-none')}>
        {visible.length === 0 ? (
          <div className="flex h-full min-h-[120px] flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-white/[0.015] text-center">
            <Bell className="size-6 ink-4" />
            <p className="mt-2 text-xs font-semibold ink-2">
              {filter === 'done' ? 'Nenhum lembrete concluído' : 'Nenhum lembrete nesta lista'}
            </p>
            <p className="mt-0.5 text-[11px] ink-4">
              Diga &quot;me lembra de pagar boleto às 15h&quot; ou escolha um atalho acima.
            </p>
          </div>
        ) : (
          visible.map((rem) => {
            const dt = new Date(rem.triggerAt).toLocaleString('pt-BR', {
              weekday: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={rem.id}
                className={cn(
                  'group flex items-center justify-between gap-2.5 rounded-xl border border-hairline surface-panel px-3 py-2.5 hover:border-hairline-strong',
                  rem.done && 'opacity-60'
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleReminderDone?.(rem.id)}
                    aria-label="Concluir lembrete"
                    className={cn(
                      'novva-press flex size-7 shrink-0 items-center justify-center rounded-xl border',
                      rem.done
                        ? cn('border-transparent', accent.bgSolid)
                        : rem.urgent
                          ? 'border-rose-500/35 bg-rose-500/15 text-rose-400'
                          : cn(accent.border, accent.bgSoft, accent.text)
                    )}
                  >
                    {rem.done ? <Check className="size-3.5" /> : <BellRing className="size-3.5" />}
                  </button>
                  <div className="min-w-0">
                    <div className={cn('truncate text-xs font-semibold ink-1', rem.done && 'line-through ink-3')}>
                      {rem.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] ink-3">
                      <span>{dt}</span>
                      {!rem.done && (
                        <span className={cn('rounded px-1 py-0.2 font-semibold', rem.urgent ? 'bg-rose-500/15 text-rose-300' : cn(accent.bgSoft, accent.text))}>
                          {formatRelativeTime(rem.triggerAt, nowMs)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {!rem.done && onSnoozeReminder && (
                    <button
                      type="button"
                      onClick={() => onSnoozeReminder(rem.id, 15)}
                      className="novva-press rounded-lg border border-hairline surface-inset px-2 py-1 font-mono text-[10px] font-semibold ink-2 hover:border-hairline-strong hover-ink-1"
                    >
                      +15m
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(rem.id)}
                    aria-label="Excluir lembrete"
                    className="rounded-lg p-1.5 ink-4 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ==================== 2. HÁBITOS ==================== */
const HABIT_TEMPLATES = [
  { label: 'Água', target: 8, unit: 'copos' },
  { label: 'Leitura', target: 20, unit: 'páginas' },
  { label: 'Treino', target: 1, unit: 'sessão' },
  { label: 'Meditação', target: 10, unit: 'min' },
  { label: 'Estudo', target: 3, unit: 'blocos' },
  { label: 'Alongar', target: 2, unit: 'vezes' },
];

export function HabitsSection({
  accent,
  habits,
  onIncrementHabit,
  onDecrementHabit,
  onResetHabits,
  onAddHabit,
  onDeleteHabit,
}: {
  accent: AccentTokens;
  habits: HabitItem[];
  onIncrementHabit: (id: string) => void;
  onDecrementHabit?: (id: string) => void;
  onResetHabits?: () => void;
  onAddHabit: (label: string, target: number, unit: string) => void;
  onDeleteHabit: (id: string) => void;
}) {
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('5');
  const [unit, setUnit] = useState('vezes');

  const doneCount = habits.filter((h) => h.current >= h.target).length;
  const overallPct =
    habits.length === 0
      ? 0
      : Math.round(
          (habits.reduce((acc, h) => acc + Math.min(1, h.current / Math.max(1, h.target)), 0) /
            habits.length) *
            100
        );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onAddHabit(label.trim(), Math.max(1, Number(target) || 1), unit.trim() || 'vezes');
    setLabel('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* Daily Summary Hero */}
      <div className="bento-card flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold leading-tight ink-1">Hábitos do dia</h2>
            <span className={cn('font-mono text-xs font-bold tabular-nums', accent.text)}>
              {overallPct}% · {doneCount}/{habits.length} metas
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-track">
            <div
              className={cn('h-full rounded-full transition-[width] duration-300', accent.dot)}
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>
        {onResetHabits && habits.some((h) => h.current > 0) && (
          <button
            type="button"
            onClick={onResetHabits}
            className="novva-press inline-flex shrink-0 items-center gap-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px] font-medium ink-3 hover:border-hairline-strong hover-ink-1"
          >
            <RotateCcw className="size-3" />
            Zerar dia
          </button>
        )}
      </div>

      {/* Create Form + 1-Click Templates */}
      <div className="shrink-0 space-y-1.5">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Novo hábito..."
            className="focus-within-ring min-w-[130px] flex-1 rounded-xl border border-hairline surface-inset px-3 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
          />
          <input
            type="number"
            min={1}
            max={99}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-label="Meta"
            className="w-14 rounded-xl border border-hairline surface-inset px-2 py-1.5 font-mono text-xs ink-1 focus:outline-none"
          />
          <input
            type="text"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="unid."
            className="w-20 rounded-xl border border-hairline surface-inset px-2 py-1.5 text-xs ink-1 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!label.trim()}
            className={cn(
              'novva-press inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-40',
              accent.bgSolid
            )}
          >
            <Plus className="size-3.5" />
            Criar
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[10px] ink-4">Sugestões:</span>
          {HABIT_TEMPLATES.filter((t) => !habits.some((h) => h.label.toLowerCase() === t.label.toLowerCase())).map(
            (tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => onAddHabit(tpl.label, tpl.target, tpl.unit)}
                className="novva-press rounded-full border border-hairline surface-inset px-2 py-0.5 text-[10px] font-medium ink-3 hover:border-hairline-strong hover-ink-1"
              >
                + {tpl.label}
              </button>
            )
          )}
        </div>
      </div>

      {/* Habit Cards Grid */}
      <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
        {habits.map((h) => {
          const pct = Math.min(100, Math.round((h.current / Math.max(1, h.target)) * 100));
          const completed = h.current >= h.target;
          const useSegments = h.target <= 10;

          return (
            <div
              key={h.id}
              className={cn(
                'bento-card group flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5',
                completed
                  ? cn(accent.border, accent.bgSoft)
                  : 'border-hairline hover:border-hairline-strong'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Droplets className={cn('size-4 shrink-0', completed ? accent.text : 'ink-3')} />
                  <span className="truncate font-display text-sm font-bold ink-1">{h.label}</span>
                  {completed && (
                    <span className={cn('rounded-full px-1.5 py-0.5 text-[9px] font-bold', accent.bgSolid)}>
                      Meta!
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onDeleteHabit(h.id)}
                    aria-label={`Remover ${h.label}`}
                    className="rounded-lg p-1 ink-4 opacity-0 transition-opacity hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="size-3" />
                  </button>
                  {onDecrementHabit && (
                    <button
                      type="button"
                      disabled={h.current <= 0}
                      onClick={() => onDecrementHabit(h.id)}
                      aria-label={`Diminuir ${h.label}`}
                      className="novva-press flex size-7 items-center justify-center rounded-full border border-hairline surface-inset ink-2 hover:border-hairline-strong disabled:opacity-30"
                    >
                      <Minus className="size-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onIncrementHabit(h.id)}
                    aria-label={`Registrar ${h.label}`}
                    className={cn(
                      'novva-press flex size-7 items-center justify-center rounded-full border',
                      completed
                        ? cn('border-transparent', accent.bgSolid)
                        : 'border-hairline surface-inset ink-1 hover:border-hairline-strong'
                    )}
                  >
                    {completed ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between font-mono tabular-nums">
                  <div>
                    <span className={cn('text-xl font-extrabold', completed ? accent.text : 'ink-1')}>
                      {h.current}
                    </span>
                    <span className="text-xs ink-4"> / {h.target}</span>
                    <span className="ml-1 font-sans text-[11px] ink-3">{h.unit}</span>
                  </div>
                  <span className="text-[10px] ink-4">{pct}%</span>
                </div>

                {useSegments ? (
                  <div className="mt-2 flex gap-1">
                    {Array.from({ length: h.target }).map((_, i) => (
                      <span
                        key={i}
                        className={cn(
                          'h-1.5 flex-1 rounded-full transition-colors',
                          i < h.current ? accent.dot : 'bg-track'
                        )}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-track">
                    <div
                      className={cn('h-full rounded-full transition-[width] duration-300', accent.dot)}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ==================== 3. TIMERS & POMODORO ==================== */
const TIMER_PRESETS = [
  { label: 'Foco 25m', detail: 'Pomodoro clássico', sec: 1500 },
  { label: 'Sprint 50m', detail: 'Trabalho profundo', sec: 3000 },
  { label: 'Pausa 5m', detail: 'Descanso rápido', sec: 300 },
  { label: 'Pausa 15m', detail: 'Recarregar energia', sec: 900 },
  { label: 'Rápido 10m', detail: 'Tarefa curta', sec: 600 },
  { label: 'Respirar 2m', detail: 'Descompressão', sec: 120 },
];

export function TimersSection({
  accent,
  activeTimer,
  onStartTimer,
  onAdjustTimer,
  onToggleTimerRunning,
  onClearTimer,
  onOpenFocusHud,
}: {
  accent: AccentTokens;
  activeTimer: ActiveTimer | null;
  onStartTimer: (label: string, seconds: number) => void;
  onAdjustTimer?: (deltaSeconds: number) => void;
  onToggleTimerRunning: () => void;
  onClearTimer: () => void;
  onOpenFocusHud?: () => void;
}) {
  const [mins, setMins] = useState('15');
  const [label, setLabel] = useState('');

  const pct = activeTimer
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((activeTimer.totalSeconds - activeTimer.remainingSeconds) /
              Math.max(1, activeTimer.totalSeconds)) *
              100
          )
        )
      )
    : 0;

  const radius = 62;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - pct / 100);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex shrink-0 items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold leading-tight ink-1">Timers & Foco</h2>
          <p className="text-xs ink-3">Contagem regressiva sincronizada com a barra no topo</p>
        </div>
        {onOpenFocusHud && (
          <button
            type="button"
            onClick={onOpenFocusHud}
            className="novva-press inline-flex items-center gap-1.5 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px] font-semibold ink-2 hover:border-hairline-strong hover-ink-1"
          >
            <Maximize2 className="size-3.5" />
            Modo Foco (Alt+J)
          </button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-12">
        {/* Left: Circular SVG Ring Dial */}
        <section className="bento-card flex flex-col items-center justify-center gap-3 rounded-2xl border border-hairline p-4 sm:col-span-6">
          <div className="relative flex size-40 items-center justify-center">
            <svg className="-rotate-90 size-40" viewBox="0 0 148 148" aria-hidden="true">
              <circle
                cx="74"
                cy="74"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="7"
              />
              <circle
                cx="74"
                cy="74"
                r={radius}
                fill="none"
                stroke={accent.stroke}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={activeTimer ? offset : circ}
                className="transition-[stroke-dashoffset] duration-300"
              />
            </svg>
            <div className="absolute flex flex-col items-center text-center">
              <span className="max-w-[100px] truncate text-[10px] font-semibold uppercase tracking-wider ink-3">
                {activeTimer ? activeTimer.label : 'Pronto'}
              </span>
              <span className={cn('mt-0.5 font-mono text-3xl font-extrabold tabular-nums', activeTimer ? accent.text : 'ink-1')}>
                {activeTimer ? fmt(activeTimer.remainingSeconds) : '25:00'}
              </span>
              {activeTimer && (
                <span className="font-mono text-[10px] ink-4 tabular-nums">{pct}%</span>
              )}
            </div>
          </div>

          {activeTimer ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleTimerRunning}
                  className={cn(
                    'novva-press inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold',
                    accent.bgSolid
                  )}
                >
                  {activeTimer.running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                  {activeTimer.running ? 'Pausar' : 'Continuar'}
                </button>
                <button
                  type="button"
                  onClick={onClearTimer}
                  className="novva-press inline-flex items-center gap-1 rounded-xl border border-hairline surface-inset px-3 py-1.5 text-xs font-semibold ink-2 hover-ink-1"
                >
                  <RotateCcw className="size-3.5" />
                  Zerar
                </button>
              </div>
              {onAdjustTimer && (
                <div className="flex items-center gap-1">
                  {[-60, 60, 300].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onAdjustTimer(d)}
                      className="novva-press rounded-lg border border-hairline surface-inset px-2 py-0.5 font-mono text-[10px] font-semibold ink-3 hover-ink-1"
                    >
                      {d > 0 ? `+${d / 60}m` : `${d / 60}m`}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onStartTimer('Foco 25m', 1500)}
              className={cn('novva-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold', accent.bgSolid)}
            >
              <Play className="size-3.5 fill-current" />
              Iniciar Pomodoro 25m
            </button>
          )}
        </section>

        {/* Right: Structured Presets + Custom Timer */}
        <section className="bento-card flex min-h-0 flex-col justify-between gap-3 rounded-2xl border border-hairline p-3.5 sm:col-span-6">
          <div className="grid grid-cols-2 gap-1.5">
            {TIMER_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onStartTimer(p.label, p.sec)}
                className="novva-press rounded-xl border border-hairline surface-inset p-2.5 text-left hover:border-hairline-strong hover:bg-white/[0.04]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold ink-1">{p.label}</span>
                  <Timer className={cn('size-3', accent.text)} />
                </div>
                <div className="mt-0.5 truncate text-[10px] ink-4">{p.detail}</div>
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const m = Math.max(1, Math.min(180, Number(mins) || 10));
              onStartTimer(label.trim() || `Timer ${m}m`, m * 60);
              setLabel('');
            }}
            className="flex items-center gap-1.5 border-t border-hairline pt-2.5"
          >
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nome (ex: Pizza)"
              className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={180}
              value={mins}
              onChange={(e) => setMins(e.target.value)}
              className="w-14 rounded-xl border border-hairline surface-inset px-2 py-1.5 font-mono text-xs ink-1 focus:outline-none"
            />
            <button
              type="submit"
              className={cn('novva-press rounded-xl px-3 py-1.5 text-xs font-bold', accent.bgSolid)}
            >
              Iniciar
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

/* ==================== 4. MÚSICA + LETRA SINCRONIZADA + MIXER WASAPI ==================== */
export function MusicSection({
  accent,
  nowPlaying,
  onMediaAction,
  onLaunchTarget,
  onStatusFeedback,
}: {
  accent: AccentTokens;
  nowPlaying: NowPlayingSnapshot | null;
  onMediaAction: (action: 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown') => void;
  onLaunchTarget: (target: string) => void;
  onStatusFeedback?: (msg: string) => void;
}) {
  const [rightTab, setRightTab] = useState<'mixer' | 'lyrics'>('mixer');
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const [sessions, setSessions] = useState<AudioSession[]>([]);
  const [loadingAudio, setLoadingAudio] = useState(false);

  const loadAudio = useCallback(async () => {
    setLoadingAudio(true);
    const list = await desktopBridge.getAudioSessions();
    setSessions(list);
    setLoadingAudio(false);
  }, []);

  useEffect(() => {
    void loadAudio();
  }, [loadAudio]);

  const trackKey = nowPlaying ? `${nowPlaying.title}|${nowPlaying.artist}` : '';

  useEffect(() => {
    if (rightTab !== 'lyrics' || !nowPlaying?.title) return;
    let cancelled = false;
    setLoadingLyrics(true);
    void fetchTrackLyrics(nowPlaying.title, nowPlaying.artist, nowPlaying.album).then((res) => {
      if (!cancelled) {
        setLyrics(res);
        setLoadingLyrics(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [rightTab, trackKey, nowPlaying?.title, nowPlaying?.artist, nowPlaying?.album]);

  const activeLyricIndex = useMemo(() => {
    if (!lyrics?.synced?.length || !nowPlaying) return -1;
    const pos = nowPlaying.positionSec || 0;
    let idx = -1;
    for (let i = 0; i < lyrics.synced.length; i += 1) {
      if (lyrics.synced[i].timeSec <= pos + 0.8) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, nowPlaying]);

  const pct =
    nowPlaying && nowPlaying.durationSec && nowPlaying.durationSec > 0
      ? Math.min(100, Math.round(((nowPlaying.positionSec || 0) / nowPlaying.durationSec) * 100))
      : 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold leading-tight ink-1">Música & Áudio</h2>
          <p className="text-xs ink-3">Spotify, letra sincronizada e volume por aplicativo</p>
        </div>
        <div className="flex items-center gap-1.5">
          {[
            { label: 'Spotify', target: 'spotify' },
            { label: 'YT Music', target: 'https://music.youtube.com' },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onLaunchTarget(p.target)}
              className="novva-press inline-flex items-center gap-1 rounded-xl border border-hairline surface-inset px-2.5 py-1 text-[11px] font-semibold ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <ExternalLink className="size-3 text-[#1DB954]" />
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-12">
        {/* Left: Rich Ambient Player */}
        <section className="bento-card relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-hairline p-4 sm:col-span-6">
          {nowPlaying?.coverDataUrl && (
            <img
              src={nowPlaying.coverDataUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full object-cover opacity-20 blur-3xl"
            />
          )}

          <div className="relative flex items-center gap-3.5">
            {nowPlaying?.coverDataUrl ? (
              <img
                src={nowPlaying.coverDataUrl}
                alt={nowPlaying.title}
                className="size-18 shrink-0 rounded-2xl border border-white/15 object-cover shadow-xl"
              />
            ) : (
              <div className="flex size-18 shrink-0 items-center justify-center rounded-2xl border border-hairline bg-[#1DB954]/15 text-[#1DB954]">
                <Music className="size-7" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <span className="inline-block rounded-full bg-[#1DB954]/15 px-2 py-0.5 text-[9px] font-bold text-[#1DB954]">
                {nowPlaying?.appName || 'Spotify'}
              </span>
              <div className="mt-1 truncate font-display text-base font-extrabold ink-1">
                {nowPlaying?.title || 'Nada tocando agora'}
              </div>
              <div className="truncate text-xs ink-3">
                {nowPlaying?.artist || 'Abra o Spotify ou dê play'}
              </div>
            </div>
          </div>

          {nowPlaying?.durationSec ? (
            <div className="relative space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-track">
                <div
                  className="h-full rounded-full bg-[#1DB954] transition-[width] duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex justify-between font-mono text-[10px] ink-4 tabular-nums">
                <span>{fmt(nowPlaying.positionSec || 0)}</span>
                <span>{fmt(nowPlaying.durationSec)}</span>
              </div>
            </div>
          ) : null}

          <div className="relative flex items-center justify-between gap-2 border-t border-hairline pt-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onMediaAction('prev')}
                aria-label="Anterior"
                className="novva-press flex size-8 items-center justify-center rounded-xl border border-hairline surface-inset ink-2 hover-ink-1"
              >
                <SkipBack className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('playpause')}
                aria-label="Play/Pause"
                className="novva-press flex h-8 w-11 items-center justify-center rounded-xl bg-[#1DB954] text-[#05140a] shadow-sm hover:bg-[#22cc5e]"
              >
                {nowPlaying?.isPlaying ? (
                  <Pause className="size-4 fill-current" />
                ) : (
                  <Play className="size-4 translate-x-[0.5px] fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('next')}
                aria-label="Próxima"
                className="novva-press flex size-8 items-center justify-center rounded-xl border border-hairline surface-inset ink-2 hover-ink-1"
              >
                <SkipForward className="size-4" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMediaAction('mute')}
                aria-label="Silenciar"
                className="novva-press flex size-8 items-center justify-center rounded-xl border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <VolumeX className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('voldown')}
                aria-label="Abaixar"
                className="novva-press flex size-8 items-center justify-center rounded-xl border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <Volume1 className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMediaAction('volup')}
                aria-label="Aumentar"
                className="novva-press flex size-8 items-center justify-center rounded-xl border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <Volume2 className="size-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Right: Per-App Audio Mixer OR Synced Lyrics */}
        <section className="bento-card flex min-h-0 flex-col gap-2.5 rounded-2xl border border-hairline p-3 sm:col-span-6">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-hairline surface-inset p-0.5">
              <button
                type="button"
                onClick={() => setRightTab('mixer')}
                className={cn(
                  'novva-press rounded-lg px-2.5 py-1 text-[11px] font-semibold',
                  rightTab === 'mixer' ? cn(accent.bgSoft, accent.text) : 'ink-3 hover-ink-1'
                )}
              >
                Mixer por App
              </button>
              <button
                type="button"
                onClick={() => setRightTab('lyrics')}
                className={cn(
                  'novva-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold',
                  rightTab === 'lyrics' ? cn(accent.bgSoft, accent.text) : 'ink-3 hover-ink-1'
                )}
              >
                <Mic2 className="size-3" />
                Letra
              </button>
            </div>
            {rightTab === 'mixer' && (
              <button
                type="button"
                onClick={() => void loadAudio()}
                aria-label="Atualizar sessões de áudio"
                className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <RefreshCw className={cn('size-3', loadingAudio && 'animate-spin')} />
              </button>
            )}
          </div>

          {rightTab === 'mixer' ? (
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {sessions.length === 0 ? (
                <div className="flex h-full min-h-[120px] flex-col items-center justify-center text-center">
                  <Volume2 className="size-5 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">Nenhum áudio ativo</p>
                  <p className="text-[10px] ink-4">Abra Spotify, Chrome ou Discord.</p>
                </div>
              ) : (
                sessions.map((s) => (
                  <div
                    key={`${s.name}-${s.pid}`}
                    className="flex items-center gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2"
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        const nextMuted = !s.muted;
                        setSessions((prev) =>
                          prev.map((x) => (x.name === s.name ? { ...x, muted: nextMuted } : x))
                        );
                        const res = await desktopBridge.setAppVolume(s.name, undefined, nextMuted);
                        onStatusFeedback?.(res.message);
                      }}
                      className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-lg',
                        s.muted ? 'bg-rose-500/15 text-rose-400' : 'ink-3 hover-ink-1'
                      )}
                    >
                      {s.muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                    </button>
                    <span className="w-20 shrink-0 truncate text-xs font-medium ink-1">{s.name}</span>
                    <PrecisionSlider
                      value={s.volume}
                      disabled={s.muted}
                      accent={accent}
                      ariaLabel={`Volume de ${s.name}`}
                      onChange={async (v) => {
                        setSessions((prev) =>
                          prev.map((x) => (x.name === s.name ? { ...x, volume: v } : x))
                        );
                        await desktopBridge.setAppVolume(s.name, v);
                      }}
                    />
                    <span className="w-8 shrink-0 text-right font-mono text-[10px] ink-3 tabular-nums">
                      {s.muted ? '0%' : `${s.volume}%`}
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-hairline surface-inset p-3 text-xs leading-relaxed">
              {!nowPlaying ? (
                <p className="ink-4">Toque uma música para buscar a letra sincronizada.</p>
              ) : loadingLyrics ? (
                <p className="ink-4">Buscando letra...</p>
              ) : lyrics?.synced && lyrics.synced.length > 0 ? (
                <div className="space-y-1.5">
                  {lyrics.synced.map((line, i) => (
                    <div
                      key={`${line.timeSec}-${i}`}
                      className={cn(
                        'transition-colors',
                        i === activeLyricIndex
                          ? cn('text-sm font-bold', accent.text)
                          : i < activeLyricIndex
                            ? 'ink-4'
                            : 'ink-2'
                      )}
                    >
                      {line.text}
                    </div>
                  ))}
                </div>
              ) : lyrics?.plain ? (
                <p className="whitespace-pre-wrap ink-2">{lyrics.plain}</p>
              ) : (
                <p className="ink-4">Letra não encontrada para esta faixa.</p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* ==================== 5. COPIADOS, NOTAS & BANDEJA DE ARQUIVOS ==================== */
export function ClipboardSection({
  accent,
  clipboardHistory,
  notes,
  fileTray = [],
  privacyBlur,
  onPinClipboard,
  onDeleteClipboard,
  onClearClipboard,
  onAddNote,
  onDeleteNote,
  onAddTrayFiles,
  onRemoveTrayFile,
  onSendToChat,
  onStatusFeedback,
}: {
  accent: AccentTokens;
  clipboardHistory: ClipboardEntry[];
  notes: NoteItem[];
  fileTray?: TrayFileItem[];
  privacyBlur: boolean;
  onPinClipboard: (id: string) => void;
  onDeleteClipboard: (id: string) => void;
  onClearClipboard: () => void;
  onAddNote: (text: string) => void;
  onDeleteNote: (id: string) => void;
  onAddTrayFiles?: (files: FileList | File[]) => void;
  onRemoveTrayFile?: (id: string) => void;
  onSendToChat?: (prompt: string, attachments?: ChatAttachment[]) => void;
  onStatusFeedback: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'clipboard' | 'notes' | 'tray'>('clipboard');
  const [kindFilter, setKindFilter] = useState<'all' | 'pinned' | 'url' | 'code' | 'color'>('all');
  const [query, setQuery] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clipboardHistory.filter((c) => {
      if (kindFilter === 'pinned' && !c.pinned) return false;
      if (kindFilter !== 'all' && kindFilter !== 'pinned' && c.kind !== kindFilter) return false;
      if (q && !c.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [clipboardHistory, kindFilter, query]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => !q || n.text.toLowerCase().includes(q));
  }, [notes, query]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold leading-tight ink-1">
            {tab === 'clipboard' ? 'Copiados' : tab === 'notes' ? 'Notas rápidas' : 'Bandeja de Arquivos'}
          </h2>
          <p className="text-xs ink-3">
            {tab === 'clipboard'
              ? 'Filtre links, código e cores — ou envie direto para a IA'
              : tab === 'notes'
                ? 'Anotações instantâneas com busca local'
                : 'Guarde arquivos temporários e envie anexados para a IA'}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { id: 'clipboard' as const, label: `Copiados (${clipboardHistory.length})` },
              { id: 'notes' as const, label: `Notas (${notes.length})` },
              { id: 'tray' as const, label: `Bandeja (${fileTray.length})` },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'novva-press rounded-lg border px-2.5 py-1 text-[11px] font-semibold',
                tab === t.id
                  ? cn(accent.border, accent.bgSoft, accent.text)
                  : 'border-hairline surface-inset ink-3 hover-ink-1'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'clipboard' && (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <div className="focus-within-ring flex min-w-[140px] flex-1 items-center gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-1.5">
              <Search className="size-3.5 ink-4" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Procurar nos copiados..."
                className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-45 focus:outline-none"
              />
            </div>

            {(
              [
                { id: 'all' as const, label: 'Tudo' },
                { id: 'pinned' as const, label: 'Fixados' },
                { id: 'url' as const, label: 'Links' },
                { id: 'code' as const, label: 'Código' },
                { id: 'color' as const, label: 'Cores' },
              ]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={cn(
                  'novva-press rounded-lg border px-2 py-1 text-[10px] font-semibold',
                  kindFilter === f.id
                    ? cn(accent.border, accent.bgSoft, accent.text)
                    : 'border-hairline surface-inset ink-3 hover-ink-1'
                )}
              >
                {f.label}
              </button>
            ))}

            {clipboardHistory.length > 0 && (
              <button
                type="button"
                onClick={onClearClipboard}
                className="novva-press rounded-lg border border-hairline surface-inset px-2 py-1 text-[10px] ink-3 hover:text-rose-300"
              >
                Limpar
              </button>
            )}
          </div>

          <div className={cn('min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5', privacyBlur && 'blur-sm select-none')}>
            {filtered.length === 0 ? (
              <div className="flex h-full min-h-[120px] flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-white/[0.015] text-center">
                <ClipboardCopy className="size-6 ink-4" />
                <p className="mt-2 text-xs font-medium ink-2">Nenhum item neste filtro</p>
              </div>
            ) : (
              filtered.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-start justify-between gap-2 rounded-xl border border-hairline surface-panel px-3 py-2 text-xs hover:border-hairline-strong"
                >
                  <button
                    type="button"
                    onClick={async () => {
                      await desktopBridge.setClipboard(item.text);
                      onStatusFeedback('Copiado para a área de transferência.');
                    }}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    {item.kind === 'color' ? (
                      <span
                        className="mt-0.5 size-5 shrink-0 rounded-md border border-white/25"
                        style={{ backgroundColor: item.text }}
                      />
                    ) : item.kind === 'url' ? (
                      <Link2 className="mt-0.5 size-3.5 shrink-0 text-sky-400" />
                    ) : item.kind === 'code' ? (
                      <Code2 className="mt-0.5 size-3.5 shrink-0 text-violet-400" />
                    ) : (
                      <Palette className="mt-0.5 size-3.5 shrink-0 opacity-0" />
                    )}
                    <p
                      className={cn(
                        'line-clamp-2 min-w-0 flex-1 break-words ink-1',
                        item.kind === 'code' && 'font-mono text-[11px]'
                      )}
                    >
                      {item.text}
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {item.kind === 'url' && (
                      <button
                        type="button"
                        onClick={() => void desktopBridge.openTarget(item.text)}
                        title="Abrir link"
                        className="rounded-lg p-1 ink-3 hover:bg-white/5 hover-ink-1"
                      >
                        <ExternalLink className="size-3.5" />
                      </button>
                    )}
                    {onSendToChat && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendToChat('Analise ou resuma o texto copiado abaixo:', [
                            {
                              id: `clip-att-${Date.now()}`,
                              kind: 'quote',
                              name: 'Copiado',
                              textContent: item.text.slice(0, 1200),
                            },
                          ])
                        }
                        title="Enviar para a IA"
                        className="rounded-lg p-1 ink-3 hover:bg-white/5 hover-ink-1"
                      >
                        <Sparkles className={cn('size-3.5', accent.text)} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onPinClipboard(item.id)}
                      aria-label="Fixar"
                      className={cn('rounded-lg p-1', item.pinned ? accent.text : 'ink-4 hover-ink-1')}
                    >
                      <Pin className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClipboard(item.id)}
                      aria-label="Remover"
                      className="rounded-lg p-1 ink-4 hover:text-rose-400"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {tab === 'notes' && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!noteDraft.trim()) return;
              onAddNote(noteDraft.trim());
              setNoteDraft('');
            }}
            className="flex shrink-0 gap-2"
          >
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Escreva uma nota rápida e aperte Enter..."
              className="focus-within-ring min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-3 py-2 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!noteDraft.trim()}
              className={cn('novva-press rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-40', accent.bgSolid)}
            >
              Salvar
            </button>
          </form>
          <div className={cn('min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5', privacyBlur && 'blur-sm select-none')}>
            {filteredNotes.length === 0 ? (
              <div className="flex h-full min-h-[120px] flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-white/[0.015] text-center">
                <FileText className="size-6 ink-4" />
                <p className="mt-2 text-xs font-medium ink-2">Sem notas ainda</p>
              </div>
            ) : (
              filteredNotes.map((n) => (
                <div
                  key={n.id}
                  className="group flex items-start justify-between gap-2 rounded-xl border border-hairline surface-panel px-3 py-2.5 text-xs"
                >
                  <span className="flex-1 ink-1 text-pretty">{n.text}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await desktopBridge.setClipboard(n.text);
                        onStatusFeedback('Nota copiada.');
                      }}
                      title="Copiar nota"
                      className="rounded-lg p-1 ink-4 hover-ink-1"
                    >
                      <ClipboardCopy className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(n.id)}
                      className="rounded-lg p-1 ink-4 hover:text-rose-400"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {tab === 'tray' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onAddTrayFiles?.(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="novva-press flex shrink-0 items-center justify-center gap-2 rounded-2xl border border-dashed border-hairline-strong bg-white/[0.02] py-3 text-xs font-semibold ink-2 hover:bg-white/[0.04] hover-ink-1"
          >
            <Upload className={cn('size-4', accent.text)} />
            Clique para guardar arquivos (ou arraste direto para a ilha no topo)
          </button>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {fileTray.length === 0 ? (
              <div className="flex h-full min-h-[100px] flex-col items-center justify-center text-center">
                <FolderOpen className="size-6 ink-4" />
                <p className="mt-1.5 text-xs ink-3">Bandeja vazia</p>
              </div>
            ) : (
              fileTray.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-panel px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {f.dataUrl ? (
                      <img src={f.dataUrl} alt={f.name} className="size-8 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <FileText className={cn('size-5 shrink-0', accent.text)} />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-semibold ink-1">{f.name}</div>
                      <div className="font-mono text-[10px] ink-4">
                        {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {onSendToChat && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendToChat(`Analise o arquivo "${f.name}".`, [
                            {
                              id: f.id,
                              kind: f.dataUrl ? 'image' : 'file',
                              name: f.name,
                              mimeType: f.mimeType,
                              sizeBytes: f.sizeBytes,
                              dataUrl: f.dataUrl,
                              textContent: f.textContent,
                            },
                          ])
                        }
                        className={cn('novva-press rounded-lg px-2 py-1 text-[10px] font-bold', accent.bgSolid)}
                      >
                        Enviar p/ IA
                      </button>
                    )}
                    {onRemoveTrayFile && (
                      <button
                        type="button"
                        onClick={() => onRemoveTrayFile(f.id)}
                        className="rounded-lg p-1 ink-4 hover:text-rose-400"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 6. ROTINAS, MACROS & FRASES ==================== */
const ROUTINE_TEMPLATES: Array<{ name: string; triggerPhrase: string; steps: Array<{ type: RoutineStep['type']; value: string }> }> = [
  {
    name: 'Modo Trabalho',
    triggerPhrase: 'modo trabalho',
    steps: [
      { type: 'open', value: 'code' },
      { type: 'timer', value: '25' },
    ],
  },
  {
    name: 'Modo Estudo',
    triggerPhrase: 'modo estudo',
    steps: [
      { type: 'open', value: 'spotify' },
      { type: 'timer', value: '50' },
    ],
  },
  {
    name: 'Pausa Café',
    triggerPhrase: 'pausa cafe',
    steps: [{ type: 'timer', value: '10' }],
  },
];

const WA_TAGS: WhatsAppTagKind[] = ['PAGAR', 'RECEBER', 'BOLETO', 'URGENTE'];

export function RoutinesSection({
  accent,
  routines,
  macros = [],
  phrases = [],
  whatsappPins = [],
  onAddRoutine,
  onDeleteRoutine,
  onRunRoutine,
  onAddMacro,
  onDeleteMacro,
  onAddPhrase,
  onDeletePhrase,
  onAddWhatsAppPin,
  onDeleteWhatsAppPin,
  onStatusFeedback,
}: {
  accent: AccentTokens;
  routines: CustomRoutine[];
  macros?: VoiceMacro[];
  phrases?: CustomPhrase[];
  whatsappPins?: WhatsAppPinnedItem[];
  onAddRoutine: (routine: Omit<CustomRoutine, 'id'>) => void;
  onDeleteRoutine: (id: string) => void;
  onRunRoutine: (routine: CustomRoutine) => void;
  onAddMacro?: (macro: Omit<VoiceMacro, 'id'>) => void;
  onDeleteMacro?: (id: string) => void;
  onAddPhrase?: (phrase: Omit<CustomPhrase, 'id'>) => void;
  onDeletePhrase?: (id: string) => void;
  onAddWhatsAppPin?: (item: Omit<WhatsAppPinnedItem, 'id'>) => void;
  onDeleteWhatsAppPin?: (id: string) => void;
  onStatusFeedback: (msg: string) => void;
}) {
  const [sub, setSub] = useState<'routines' | 'macros' | 'whatsapp'>('routines');

  // Multi-step routine builder
  const [name, setName] = useState('');
  const [stepType, setStepType] = useState<RoutineStep['type']>('open');
  const [stepVal, setStepVal] = useState('');
  const [draftSteps, setDraftSteps] = useState<RoutineStep[]>([]);

  // Macro form
  const [macroPhrase, setMacroPhrase] = useState('');
  const [macroHotkey, setMacroHotkey] = useState('');

  // Phrase & WA form
  const [phraseTrigger, setPhraseTrigger] = useState('');
  const [phraseReply, setPhraseReply] = useState('');
  const [waContact, setWaContact] = useState('');
  const [waSummary, setWaSummary] = useState('');
  const [waTag, setWaTag] = useState<WhatsAppTagKind>('PAGAR');

  const handleAddDraftStep = () => {
    if (!stepVal.trim()) return;
    setDraftSteps((prev) => [
      ...prev,
      { id: `st-${Date.now()}-${prev.length}`, type: stepType, value: stepVal.trim() },
    ]);
    setStepVal('');
  };

  const handleSaveRoutine = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const steps =
      draftSteps.length > 0
        ? draftSteps
        : stepVal.trim()
          ? [{ id: `st-${Date.now()}`, type: stepType, value: stepVal.trim() }]
          : [];
    onAddRoutine({
      name: name.trim(),
      triggerPhrase: name.trim().toLowerCase(),
      steps,
    });
    setName('');
    setStepVal('');
    setDraftSteps([]);
    onStatusFeedback('Rotina salva.');
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold leading-tight ink-1">
            {sub === 'routines' ? 'Rotinas' : sub === 'macros' ? 'Macros de Voz' : 'Frases & WhatsApp'}
          </h2>
          <p className="text-xs ink-3">
            {sub === 'routines'
              ? 'Dispare vários apps, timers e webhooks com um único comando'
              : sub === 'macros'
                ? 'Fale uma frase e o Novva envia atalhos de teclado (OBS, Discord, jogos)'
                : 'Respostas instantâneas 0ms e pendências marcadas do WhatsApp'}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { id: 'routines' as const, label: `Rotinas (${routines.length})` },
              { id: 'macros' as const, label: `Macros (${macros.length})` },
              { id: 'whatsapp' as const, label: `Frases & WA (${phrases.length + whatsappPins.length})` },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSub(t.id)}
              className={cn(
                'novva-press rounded-lg border px-2.5 py-1 text-[11px] font-semibold',
                sub === t.id
                  ? cn(accent.border, accent.bgSoft, accent.text)
                  : 'border-hairline surface-inset ink-3 hover-ink-1'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {sub === 'routines' && (
        <>
          <form onSubmit={handleSaveRoutine} className="bento-card shrink-0 space-y-2 rounded-2xl border border-hairline p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome / comando (ex: Modo Trabalho)"
                className="min-w-[140px] flex-1 rounded-xl border border-hairline surface-inset px-3 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
              />
              <select
                value={stepType}
                onChange={(e) => setStepType(e.target.value as RoutineStep['type'])}
                className="rounded-xl border border-hairline surface-inset px-2 py-1.5 text-xs ink-2 focus:outline-none"
              >
                <option value="open" className="bg-[#111219]">Abrir app/site</option>
                <option value="timer" className="bg-[#111219]">Timer (min)</option>
                <option value="webhook" className="bg-[#111219]">Webhook URL</option>
              </select>
              <input
                type="text"
                value={stepVal}
                onChange={(e) => setStepVal(e.target.value)}
                placeholder={stepType === 'timer' ? '25' : stepType === 'webhook' ? 'https://...' : 'code / spotify'}
                className="w-32 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddDraftStep}
                disabled={!stepVal.trim()}
                className="novva-press rounded-xl border border-hairline surface-panel px-2.5 py-1.5 text-[11px] font-semibold ink-2 hover-ink-1 disabled:opacity-35"
              >
                + Passo
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className={cn('novva-press rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-40', accent.bgSolid)}
              >
                Salvar
              </button>
            </div>

            {draftSteps.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {draftSteps.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1 rounded-full border border-hairline surface-inset px-2 py-0.5 text-[10px] ink-2"
                  >
                    {s.type === 'open' ? 'Abrir' : s.type === 'timer' ? 'Timer' : 'Webhook'}:{' '}
                    <strong>{s.value}</strong>
                    <button
                      type="button"
                      onClick={() => setDraftSteps((prev) => prev.filter((x) => x.id !== s.id))}
                      className="ink-4 hover:text-rose-400"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 text-[10px] ink-4">Templates prontos:</span>
              {ROUTINE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => {
                    onAddRoutine({
                      name: tpl.name,
                      triggerPhrase: tpl.triggerPhrase,
                      steps: tpl.steps.map((st, idx) => ({
                        id: `tpl-${Date.now()}-${idx}`,
                        ...st,
                      })),
                    });
                    onStatusFeedback(`Rotina "${tpl.name}" adicionada.`);
                  }}
                  className="novva-press rounded-full border border-hairline surface-inset px-2 py-0.5 text-[10px] font-medium ink-3 hover:border-hairline-strong hover-ink-1"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </form>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {routines.length === 0 ? (
              <div className="flex h-full min-h-[100px] flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-white/[0.015] text-center">
                <Zap className="size-6 ink-4" />
                <p className="mt-1.5 text-xs font-semibold ink-2">Nenhuma rotina criada</p>
                <p className="text-[11px] ink-4">Use um template pronto acima ou monte a sua.</p>
              </div>
            ) : (
              routines.map((rt) => (
                <div
                  key={rt.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-hairline surface-panel px-3.5 py-2.5 hover:border-hairline-strong"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold ink-1">{rt.name}</div>
                    <div className="mt-0.5 truncate text-[10px] ink-3">
                      {rt.steps
                        .map((s) => `${s.type === 'open' ? 'Abrir' : s.type === 'timer' ? 'Timer' : 'Webhook'} ${s.value}`)
                        .join(' → ') || 'Sem passos'}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRunRoutine(rt)}
                      className={cn('novva-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold', accent.bgSolid)}
                    >
                      <Play className="size-3 fill-current" />
                      Rodar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRoutine(rt.id)}
                      className="rounded-lg p-1.5 ink-4 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {sub === 'macros' && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!macroPhrase.trim() || !macroHotkey.trim()) return;
              onAddMacro?.({
                label: macroPhrase.trim(),
                phrase: macroPhrase.trim().toLowerCase(),
                hotkey: macroHotkey.trim(),
              });
              setMacroPhrase('');
              setMacroHotkey('');
              onStatusFeedback('Macro de voz criada.');
            }}
            className="flex shrink-0 flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={macroPhrase}
              onChange={(e) => setMacroPhrase(e.target.value)}
              placeholder="Frase falada (ex: mutar discord)"
              className="min-w-[150px] flex-1 rounded-xl border border-hairline surface-inset px-3 py-2 text-xs ink-1 placeholder:opacity-45 focus:outline-none"
            />
            <input
              type="text"
              value={macroHotkey}
              onChange={(e) => setMacroHotkey(e.target.value)}
              placeholder="Atalho (ex: Ctrl+Shift+M)"
              className="w-40 rounded-xl border border-hairline surface-inset px-3 py-2 font-mono text-xs ink-1 placeholder:opacity-45 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!macroPhrase.trim() || !macroHotkey.trim()}
              className={cn('novva-press rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-40', accent.bgSolid)}
            >
              Salvar macro
            </button>
          </form>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {macros.length === 0 ? (
              <div className="flex h-full min-h-[120px] flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-white/[0.015] text-center">
                <Keyboard className="size-6 ink-4" />
                <p className="mt-2 text-xs font-semibold ink-2">Nenhuma macro configurada</p>
                <p className="text-[11px] ink-4">Ex: &quot;gravar obs&quot; → F9 · &quot;mutar mic&quot; → Ctrl+Shift+M</p>
              </div>
            ) : (
              macros.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-panel px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold ink-1">&quot;{m.label}&quot;</div>
                    <div className="font-mono text-[10px] ink-3">{m.hotkey}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await desktopBridge.sendHotkey(m.hotkey);
                        onStatusFeedback(res.message);
                      }}
                      className="novva-press rounded-lg border border-hairline surface-inset px-2 py-1 text-[10px] font-semibold ink-2 hover-ink-1"
                    >
                      Testar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMacro?.(m.id)}
                      className="rounded-lg p-1 ink-4 hover:text-rose-400"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {sub === 'whatsapp' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Quick 0ms Phrases */}
          <section className="bento-card flex min-h-0 flex-col gap-2 rounded-2xl border border-hairline p-3">
            <div className="text-xs font-bold ink-1">Frases instantâneas (0ms)</div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!phraseTrigger.trim() || !phraseReply.trim()) return;
                onAddPhrase?.({
                  trigger: phraseTrigger.trim().toLowerCase(),
                  reply: phraseReply.trim(),
                });
                setPhraseTrigger('');
                setPhraseReply('');
                onStatusFeedback('Frase rápida salva.');
              }}
              className="space-y-1.5"
            >
              <input
                type="text"
                value={phraseTrigger}
                onChange={(e) => setPhraseTrigger(e.target.value)}
                placeholder="Quando eu disser..."
                className="w-full rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:outline-none"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={phraseReply}
                  onChange={(e) => setPhraseReply(e.target.value)}
                  placeholder="Responder..."
                  className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!phraseTrigger.trim() || !phraseReply.trim()}
                  className={cn('novva-press rounded-xl px-2.5 text-xs font-bold disabled:opacity-40', accent.bgSolid)}
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            </form>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {phrases.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold ink-1">&quot;{p.trigger}&quot;</div>
                    <div className="truncate ink-3">{p.reply}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeletePhrase?.(p.id)}
                    className="ink-4 hover:text-rose-400"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* WhatsApp Pinned Tags */}
          <section className="bento-card flex min-h-0 flex-col gap-2 rounded-2xl border border-hairline p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold ink-1">
                <MessageSquare className="size-3.5 text-[#25D366]" />
                WhatsApp marcados
              </span>
              <button
                type="button"
                onClick={() => void desktopBridge.openTarget('https://web.whatsapp.com')}
                className="text-[10px] font-semibold text-[#25D366] hover:underline"
              >
                Abrir WA
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!waContact.trim() || !waSummary.trim()) return;
                onAddWhatsAppPin?.({ contact: waContact.trim(), summary: waSummary.trim(), tag: waTag });
                setWaContact('');
                setWaSummary('');
              }}
              className="space-y-1.5"
            >
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={waContact}
                  onChange={(e) => setWaContact(e.target.value)}
                  placeholder="Contato"
                  className="w-24 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:outline-none"
                />
                <input
                  type="text"
                  value={waSummary}
                  onChange={(e) => setWaSummary(e.target.value)}
                  placeholder="Resumo..."
                  className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-1">
                <div className="flex gap-1">
                  {WA_TAGS.map((tg) => (
                    <button
                      key={tg}
                      type="button"
                      onClick={() => setWaTag(tg)}
                      className={cn(
                        'rounded-md border px-1.5 py-0.5 text-[9px] font-bold',
                        waTag === tg ? cn(accent.border, accent.bgSoft, accent.text) : 'border-hairline ink-4'
                      )}
                    >
                      {tg}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={!waContact.trim() || !waSummary.trim()}
                  className={cn('novva-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold disabled:opacity-40', accent.bgSolid)}
                >
                  <Send className="size-2.5" />
                  Fixar
                </button>
              </div>
            </form>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {whatsappPins.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold ink-1">{w.contact}</span>
                      <span className="rounded bg-white/10 px-1 py-0.2 font-mono text-[9px] ink-2">{w.tag}</span>
                    </div>
                    <div className="truncate ink-3">{w.summary}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteWhatsAppPin?.(w.id)}
                    className="ink-4 hover:text-rose-400"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
