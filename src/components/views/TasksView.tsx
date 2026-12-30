import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type { TaskItem, TaskPriority } from '@/types/novva';

interface TasksViewProps {
  accent: AccentTokens;
  tasks: TaskItem[];
  todoistConfigured: boolean;
  privacyBlur: boolean;
  onAddTask: (title: string, time?: string, priority?: TaskPriority) => void;
  onToggleTask: (id: string) => void;
  onCyclePriority: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onSyncTodoist: () => void;
}

const PRIORITY_META: Record<
  TaskPriority,
  { marks: string; label: string; colorClass: string; order: number }
> = {
  high: { marks: '!!!', label: 'Urgente', colorClass: 'text-rose-400', order: 0 },
  medium: { marks: '!', label: 'Importante', colorClass: 'text-amber-400', order: 1 },
  normal: { marks: '', label: 'Normal', colorClass: 'ink-4', order: 2 },
};

function formatTaskSubline(task: TaskItem): string {
  const created = new Date(task.createdAt || Date.now());
  const dayStr = created.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
  });
  if (task.time) return `${dayStr} · ${task.time}`;
  const hm = created.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dayStr} · ${hm}`;
}

export function TasksView({
  accent,
  tasks,
  todoistConfigured,
  privacyBlur,
  onAddTask,
  onToggleTask,
  onCyclePriority,
  onDeleteTask,
  onSyncTodoist,
}: TasksViewProps) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [filter, setFilter] = useState<'pending' | 'urgent' | 'done'>('pending');

  const pendingCount = tasks.filter((t) => !t.done).length;
  const urgentCount = tasks.filter((t) => !t.done && (t.priority === 'high' || t.priority === 'medium')).length;
  const doneCount = tasks.filter((t) => t.done).length;

  const visibleTasks = useMemo(() => {
    const base =
      filter === 'done'
        ? tasks.filter((t) => t.done)
        : filter === 'urgent'
          ? tasks.filter((t) => !t.done && (t.priority === 'high' || t.priority === 'medium'))
          : tasks.filter((t) => !t.done);

    return [...base].sort((a, b) => {
      const pa = PRIORITY_META[a.priority || 'normal'].order;
      const pb = PRIORITY_META[b.priority || 'normal'].order;
      if (pa !== pb) return pa - pb;
      return b.createdAt - a.createdAt;
    });
  }, [filter, tasks]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onAddTask(clean, time.trim() || undefined, priority);
    setTitle('');
    setTime('');
    setPriority('normal');
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {/* Clean Header — inspired by Reference Video 2 (frame_012) */}
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-extrabold leading-tight tracking-tight ink-1">
            Tarefas
          </h2>
          <p className="text-xs ink-3">Toque no círculo para concluir</p>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'pending' as const, label: `Abertas (${pendingCount})` },
              { id: 'urgent' as const, label: `Prioridade (${urgentCount})` },
              { id: 'done' as const, label: `Concluídas (${doneCount})` },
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
                  : 'border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1'
              )}
            >
              {f.label}
            </button>
          ))}
          {todoistConfigured && (
            <button
              type="button"
              onClick={onSyncTodoist}
              title="Sincronizar com Todoist"
              className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <RefreshCw className="size-3" />
              Todoist
            </button>
          )}
        </div>
      </div>

      {/* Quick Add Bar — "Nova tarefa e Enter" + priority + optional time */}
      <form onSubmit={handleSubmit} className="flex shrink-0 flex-wrap items-center gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nova tarefa e Enter"
          className="focus-within-ring min-w-[180px] flex-1 rounded-xl border border-hairline surface-inset px-3.5 py-2 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
        />

        <div
          role="group"
          aria-label="Prioridade da tarefa"
          className="flex items-center rounded-xl border border-hairline surface-inset p-0.5"
        >
          {(
            [
              { id: 'normal' as const, label: 'Normal', cls: 'ink-2' },
              { id: 'medium' as const, label: '!', cls: 'text-amber-400 font-bold' },
              { id: 'high' as const, label: '!!!', cls: 'text-rose-400 font-bold' },
            ]
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPriority(p.id)}
              className={cn(
                'novva-press rounded-lg px-2 py-1 text-[11px]',
                priority === p.id ? 'surface-raised font-bold ink-1' : p.cls
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5">
          <Clock className="size-3 ink-4" />
          <input
            type="text"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            placeholder="18:00"
            className="w-14 bg-transparent font-mono text-xs ink-1 placeholder:opacity-40 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={!title.trim()}
          aria-label="Adicionar tarefa"
          className={cn(
            'novva-press focus-ring inline-flex h-8.5 items-center gap-1 rounded-xl px-3 text-xs font-bold disabled:opacity-40',
            accent.bgSolid
          )}
        >
          <Plus className="size-3.5" />
          Adicionar
        </button>
      </form>

      {/* Clean Horizontal Task Row Cards — exact look from Reference Video 2 */}
      <div
        className={cn(
          'min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5',
          privacyBlur && 'blur-sm select-none'
        )}
      >
        {visibleTasks.length === 0 ? (
          <div className="flex h-full min-h-[140px] flex-col items-center justify-center rounded-2xl border border-dashed border-hairline bg-white/[0.015] px-4 py-6 text-center">
            <CheckCircle2 className={cn('size-6 opacity-80', accent.text)} />
            <p className="mt-2 text-xs font-semibold ink-2">
              {filter === 'done'
                ? 'Nenhuma tarefa concluída ainda'
                : filter === 'urgent'
                  ? 'Nenhuma tarefa com prioridade marcada'
                  : 'Tudo em dia por aqui'}
            </p>
            <p className="mt-0.5 text-[11px] ink-4">
              Escreva acima e aperte Enter, ou fale &quot;tarefa ...&quot; no entalho.
            </p>
          </div>
        ) : (
          visibleTasks.map((task) => {
            const p = task.priority || 'normal';
            const meta = PRIORITY_META[p];
            return (
              <div
                key={task.id}
                className={cn(
                  'group flex items-center gap-3 rounded-xl border border-hairline surface-panel px-3.5 py-2.5 transition-colors hover:border-hairline-strong hover:bg-white/[0.03]',
                  task.done && 'opacity-65'
                )}
              >
                {/* Circle Check Button */}
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  aria-label={task.done ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                  className={cn(
                    'novva-press flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                    task.done
                      ? cn('border-transparent', accent.bgSolid)
                      : 'border-white/30 hover:border-white/70'
                  )}
                >
                  <Check className={cn('size-3', task.done ? 'opacity-100' : 'opacity-0 group-hover:opacity-35')} />
                </button>

                {/* Title + Priority Marks + Date/Time Subline */}
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    {meta.marks && (
                      <span className={cn('shrink-0 font-mono text-xs font-extrabold', meta.colorClass)}>
                        {meta.marks}
                      </span>
                    )}
                    <span
                      className={cn(
                        'truncate text-xs font-semibold ink-1',
                        task.done && 'line-through ink-3'
                      )}
                    >
                      {task.title}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] ink-3">
                    {formatTaskSubline(task)}
                  </div>
                </button>

                {/* Subtle Hover Actions */}
                <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => onCyclePriority(task.id)}
                    title="Mudar prioridade"
                    className="novva-press rounded-lg border border-hairline surface-inset px-2 py-1 font-mono text-[10px] font-bold ink-3 hover:border-hairline-strong hover-ink-1"
                  >
                    {meta.marks || '!'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Remover ${task.title}`}
                    className="novva-press flex size-7 items-center justify-center rounded-lg ink-4 hover:bg-rose-500/15 hover:text-rose-400"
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
