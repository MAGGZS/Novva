import { useEffect } from 'react';
import { motion } from 'motion/react';
import { BellRing, Check, Clock, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { startReminderAlarm, stopReminderAlarm } from '@/lib/sounds';
import type { ReminderItem } from '@/types/novva';

interface ReminderAlertProps {
  reminder: ReminderItem;
  accent: AccentTokens;
  onDismiss: (id: string) => void;
  onSnooze: (id: string, minutes: number) => void;
}

export function ReminderAlert({
  reminder,
  accent,
  onDismiss,
  onSnooze,
}: ReminderAlertProps) {
  useEffect(() => {
    startReminderAlarm(reminder.urgent);
    return () => {
      stopReminderAlarm();
    };
  }, [reminder.id, reminder.urgent]);

  const timeStr = new Date(reminder.triggerAt).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (reminder.fullscreen) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
        role="alertdialog"
        aria-modal="true"
        aria-label={`Alarme: ${reminder.title}`}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060608]/95 p-6 text-center"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 6 }}
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          className="w-full max-w-md rounded-2xl border border-rose-500/40 surface-bezel p-6 shadow-2xl"
        >
          <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-400">
            <ShieldAlert className="size-6" />
          </div>
          <div className="mt-3 font-mono text-xs uppercase tracking-wider text-rose-400 tabular-nums">
            Prioridade máxima · {timeStr}
          </div>
          <h2 className="mt-2 text-2xl font-semibold ink-1">{reminder.title}</h2>
          <p className="mt-1.5 text-xs ink-3">
            O alarme continua tocando até você confirmar ou adiar.
          </p>

          <div className="mt-6 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onSnooze(reminder.id, 5)}
              className="novva-press inline-flex items-center gap-1.5 rounded-xl border border-hairline surface-panel px-4 py-2.5 text-xs font-medium ink-1 hover:border-hairline-strong"
            >
              <Clock className="size-3.5 ink-3" />
              +5 min
            </button>
            <button
              type="button"
              onClick={() => onDismiss(reminder.id)}
              className={cn(
                'novva-press inline-flex items-center gap-1.5 rounded-xl px-6 py-2.5 text-xs font-semibold',
                accent.bgSolid
              )}
            >
              <Check className="size-4" />
              Ok, entendi
            </button>
          </div>
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.97 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      role="alertdialog"
      aria-label={`Lembrete: ${reminder.title}`}
      className={cn(
        'pointer-events-auto flex w-[min(92vw,440px)] items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-2xl surface-bezel',
        reminder.urgent ? 'border-rose-500/45' : 'border-hairline-strong'
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-xl border',
            reminder.urgent
              ? 'border-rose-500/35 bg-rose-500/15 text-rose-400'
              : cn(accent.border, accent.bgSoft, accent.text)
          )}
        >
          <BellRing className="size-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tabular-nums">
            <span className={reminder.urgent ? 'text-rose-400' : accent.text}>
              {reminder.urgent ? 'Urgente' : 'Lembrete'}
            </span>
            <span className="ink-4">·</span>
            <span className="ink-3">{timeStr}</span>
          </div>
          <div className="truncate text-xs font-semibold ink-1">{reminder.title}</div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSnooze(reminder.id, 5)}
          className="novva-press rounded-lg border border-hairline surface-panel px-2.5 py-1.5 font-mono text-[11px] ink-2 hover:border-hairline-strong hover-ink-1 tabular-nums"
        >
          +5 min
        </button>
        <button
          type="button"
          onClick={() => onDismiss(reminder.id)}
          className={cn(
            'novva-press inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold',
            accent.bgSolid
          )}
        >
          <Check className="size-3.5" />
          Ok
        </button>
      </div>
    </motion.div>
  );
}
