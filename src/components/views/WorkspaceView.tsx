import { createElement, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  ExternalLink,
  Keyboard,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { SectionLabel, SegmentedControl } from '@/components/ui/Primitives';
import { desktopBridge, isDesktopRuntime } from '@/lib/desktopBridge';
import { parseNaturalReminderTime } from '@/lib/agentEngine';
import { playAudioDataUrl } from '@/lib/sounds';
import type {
  ActiveTimer,
  CustomPhrase,
  CustomRoutine,
  NoteItem,
  ReminderItem,
  TaskItem,
  VoiceMacro,
  WhatsAppPinnedItem,
  WhatsAppTagKind,
} from '@/types/novva';

interface WorkspaceViewProps {
  accent: AccentTokens;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  notes: NoteItem[];
  macros: VoiceMacro[];
  phrases: CustomPhrase[];
  routines: CustomRoutine[];
  whatsappPins: WhatsAppPinnedItem[];
  todoistConfigured: boolean;
  activeTimer: ActiveTimer | null;
  privacyBlur: boolean;
  onAddTask: (title: string, time?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddReminder: (item: Omit<ReminderItem, 'id' | 'done'>) => void;
  onDeleteReminder: (id: string) => void;
  onSyncTodoist: () => void;
  onAddNote: (text: string) => void;
  onDeleteNote: (id: string) => void;
  onAddMacro: (macro: Omit<VoiceMacro, 'id'>) => void;
  onDeleteMacro: (id: string) => void;
  onAddPhrase: (phrase: Omit<CustomPhrase, 'id'>) => void;
  onDeletePhrase: (id: string) => void;
  onAddRoutine: (routine: Omit<CustomRoutine, 'id'>) => void;
  onDeleteRoutine: (id: string) => void;
  onRunRoutine: (routine: CustomRoutine) => void;
  onAddWhatsAppPin: (item: Omit<WhatsAppPinnedItem, 'id'>) => void;
  onDeleteWhatsAppPin: (id: string) => void;
  onStartTimer: (label: string, seconds: number) => void;
  onToggleTimerRunning: () => void;
  onClearTimer: () => void;
  onStatusFeedback: (msg: string) => void;
}

const TAGS: WhatsAppTagKind[] = ['PAGAR', 'RECEBER', 'BOLETO', 'URGENTE'];

const TAG_STYLE: Record<WhatsAppTagKind, string> = {
  PAGAR: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  RECEBER: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  BOLETO: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  URGENTE: 'control-contrast border-transparent',
};

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function WorkspaceView({
  accent,
  tasks,
  reminders,
  notes,
  macros,
  phrases,
  routines,
  whatsappPins,
  todoistConfigured,
  activeTimer,
  privacyBlur,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddReminder,
  onDeleteReminder,
  onSyncTodoist,
  onAddNote,
  onDeleteNote,
  onAddMacro,
  onDeleteMacro,
  onAddPhrase,
  onDeletePhrase,
  onAddRoutine,
  onDeleteRoutine,
  onRunRoutine,
  onAddWhatsAppPin,
  onDeleteWhatsAppPin,
  onStartTimer,
  onToggleTimerRunning,
  onClearTimer,
  onStatusFeedback,
}: WorkspaceViewProps) {
  const isDesktop = isDesktopRuntime();
  const [leftPane, setLeftPane] = useState<'tasks' | 'reminders'>('tasks');
  const [rightPane, setRightPane] = useState<'notes' | 'routines' | 'whatsapp' | 'macros'>('notes');
  const [macroMode, setMacroMode] = useState<'hotkeys' | 'phrases'>('hotkeys');
  const [waView, setWaView] = useState<'tags' | 'web'>('tags');

  const [taskInput, setTaskInput] = useState('');
  const [taskTime, setTaskTime] = useState('');

  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('');
  const [remUrgent, setRemUrgent] = useState(false);

  const [noteInput, setNoteInput] = useState('');

  const [macroPhrase, setMacroPhrase] = useState('');
  const [macroHotkey, setMacroHotkey] = useState('');

  const [phraseTrigger, setPhraseTrigger] = useState('');
  const [phraseReply, setPhraseReply] = useState('');
  const [phraseAudio, setPhraseAudio] = useState<string | undefined>(undefined);
  const [recordingPhrase, setRecordingPhrase] = useState(false);
  const phraseRecRef = useRef<MediaRecorder | null>(null);
  const phraseChunksRef = useRef<Blob[]>([]);

  const [routineName, setRoutineName] = useState('');
  const [routineApp, setRoutineApp] = useState('');
  const [routineMins, setRoutineMins] = useState('');

  const [waContact, setWaContact] = useState('');
  const [waSummary, setWaSummary] = useState('');
  const [waTag, setWaTag] = useState<WhatsAppTagKind>('PAGAR');
  const [waDirectMsg, setWaDirectMsg] = useState('');

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskInput.trim()) return;
    onAddTask(taskInput.trim(), taskTime.trim() || undefined);
    setTaskInput('');
    setTaskTime('');
  };

  const handleReminderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    const parsed = parseNaturalReminderTime(remTime.trim() || '+5m');
    if (!parsed) {
      onStatusFeedback('Horário inválido. Ex: 14:30, meio-dia, +10m.');
      return;
    }
    onAddReminder({
      title: remTitle.trim(),
      triggerAt: parsed.triggerAt,
      urgent: remUrgent,
      fullscreen: remUrgent,
    });
    setRemTitle('');
    setRemTime('');
    setRemUrgent(false);
    onStatusFeedback(`${remUrgent ? 'Alarme urgente' : 'Lembrete'} para ${parsed.label}.`);
  };

  const handleTogglePhraseRec = async () => {
    if (recordingPhrase) {
      phraseRecRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      phraseChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) phraseChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecordingPhrase(false);
        const blob = new Blob(phraseChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setPhraseAudio(reader.result);
            onStatusFeedback('Voz gravada para esta frase.');
          }
        };
        reader.readAsDataURL(blob);
      };
      phraseRecRef.current = rec;
      rec.start();
      setRecordingPhrase(true);
    } catch {
      onStatusFeedback('Sem permissão de microfone para gravar áudio.');
    }
  };

  const handlePhraseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phraseTrigger.trim() || (!phraseReply.trim() && !phraseAudio)) return;
    onAddPhrase({
      trigger: phraseTrigger.trim().toLowerCase(),
      reply: phraseReply.trim() || 'Áudio gravado',
      audioDataUrl: phraseAudio,
    });
    setPhraseTrigger('');
    setPhraseReply('');
    setPhraseAudio(undefined);
    onStatusFeedback('Frase instantânea salva.');
  };

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    onAddNote(noteInput.trim());
    setNoteInput('');
  };

  const handleMacroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!macroPhrase.trim() || !macroHotkey.trim()) return;
    onAddMacro({
      label: macroPhrase.trim(),
      phrase: macroPhrase.trim().toLowerCase(),
      hotkey: macroHotkey.trim(),
    });
    setMacroPhrase('');
    setMacroHotkey('');
    onStatusFeedback('Macro salva.');
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!waContact.trim() || !waSummary.trim()) return;
    onAddWhatsAppPin({ contact: waContact.trim(), summary: waSummary.trim(), tag: waTag });
    setWaContact('');
    setWaSummary('');
  };

  const handleQuickWaSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waDirectMsg.trim()) return;
    await desktopBridge.openTarget(`https://wa.me/?text=${encodeURIComponent(waDirectMsg.trim())}`);
    setWaDirectMsg('');
    onStatusFeedback('WhatsApp aberto.');
  };

  const handleRoutineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!routineName.trim()) return;
    const steps: CustomRoutine['steps'] = [];
    if (routineApp.trim()) {
      steps.push({ id: `st-app-${Date.now()}`, type: 'open', value: routineApp.trim() });
    }
    if (routineMins.trim() && Number(routineMins) > 0) {
      steps.push({ id: `st-tm-${Date.now()}`, type: 'timer', value: routineMins.trim() });
    }
    onAddRoutine({
      name: routineName.trim(),
      triggerPhrase: routineName.trim().toLowerCase(),
      steps,
    });
    setRoutineName('');
    setRoutineApp('');
    setRoutineMins('');
    onStatusFeedback('Rotina criada.');
  };

  return (
    <div className="grid h-full grid-cols-1 divide-y divide-hairline sm:grid-cols-12 sm:divide-x sm:divide-y-0">
      {/* Left: Timer strip + Agenda */}
      <div className="flex min-h-0 flex-col pb-3 sm:col-span-6 sm:pb-0 sm:pr-5">
        {/* Compact inline timer */}
        <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2.5">
          <SectionLabel>Timer</SectionLabel>
          {activeTimer ? (
            <div className="flex items-center gap-1.5">
              <span className={cn('font-mono text-xs font-semibold tabular-nums', accent.text)}>
                {fmt(activeTimer.remainingSeconds)}
              </span>
              <button
                type="button"
                onClick={onToggleTimerRunning}
                aria-label={activeTimer.running ? 'Pausar timer' : 'Retomar timer'}
                className="novva-press flex size-6 items-center justify-center rounded-md border border-hairline surface-panel ink-1"
              >
                {activeTimer.running ? <Pause className="size-3" /> : <Play className="size-3" />}
              </button>
              <button
                type="button"
                onClick={onClearTimer}
                aria-label="Zerar timer"
                className="novva-press flex size-6 items-center justify-center rounded-md border border-hairline surface-inset ink-3 hover-ink-1"
              >
                <RotateCcw className="size-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              {[
                { label: '5m', sec: 300 },
                { label: '25m', sec: 1500 },
                { label: '50m', sec: 3000 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onStartTimer(`Foco ${p.label}`, p.sec)}
                  className="novva-press rounded-md border border-hairline surface-inset px-2 py-0.5 font-mono text-[11px] ink-2 hover:border-hairline-strong hover-ink-1 tabular-nums"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Left pane switcher: Tarefas vs Lembretes */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <SegmentedControl<'tasks' | 'reminders'>
            layoutGroupId="workspace-left-pane"
            size="xs"
            value={leftPane}
            onChange={setLeftPane}
            options={[
              { id: 'tasks', label: 'Tarefas' },
              { id: 'reminders', label: `Lembretes${reminders.filter((r) => !r.done).length ? ` (${reminders.filter((r) => !r.done).length})` : ''}` },
            ]}
          />
          {leftPane === 'tasks' && todoistConfigured && (
            <button
              type="button"
              onClick={onSyncTodoist}
              aria-label="Sincronizar Todoist"
              className="novva-press inline-flex items-center gap-1 rounded-md border border-hairline surface-panel px-2 py-0.5 text-[10px] ink-2 hover-ink-1"
            >
              <RefreshCw className="size-3" />
              Todoist
            </button>
          )}
        </div>

        {leftPane === 'reminders' ? (
          <>
            <form onSubmit={handleReminderSubmit} className="mt-2 flex gap-1.5">
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Ex: Tomar remédio..."
                className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
              />
              <input
                type="text"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                placeholder="14:30 / +5m"
                aria-label="Horário do lembrete"
                className="w-20 rounded-lg border border-hairline surface-inset px-2 py-1.5 text-center font-mono text-[11px] ink-2 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none tabular-nums"
              />
              <button
                type="button"
                onClick={() => setRemUrgent((v) => !v)}
                aria-label="Alarme de prioridade máxima"
                className={cn(
                  'novva-press flex size-8 shrink-0 items-center justify-center rounded-lg border',
                  remUrgent
                    ? 'border-rose-500/50 bg-rose-500/20 text-rose-400'
                    : 'border-hairline surface-inset ink-3 hover-ink-1'
                )}
              >
                <ShieldAlert className="size-3.5" />
              </button>
              <button
                type="submit"
                aria-label="Adicionar lembrete"
                className={cn(
                  'novva-press flex size-8 shrink-0 items-center justify-center rounded-lg',
                  accent.bgSolid
                )}
              >
                <Plus className="size-4" />
              </button>
            </form>

            <div className="mt-2 flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
              {reminders.filter((r) => !r.done).length === 0 ? (
                <p className="py-5 text-xs ink-3 text-pretty">
                  Sem lembretes ativos. Aceita "meio-dia", "três e meia", "14:30" ou "+10m". Clique no escudo para prioridade máxima.
                </p>
              ) : (
                reminders
                  .filter((r) => !r.done)
                  .map((r) => (
                    <div
                      key={r.id}
                      className="group flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {r.urgent ? (
                          <ShieldAlert className="size-3.5 shrink-0 text-rose-400" />
                        ) : (
                          <BellRing className={cn('size-3.5 shrink-0', accent.text)} />
                        )}
                        <span className={cn('truncate ink-1', privacyBlur && 'blur-sm select-none')}>
                          {r.title}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px] ink-3 tabular-nums">
                          {new Date(r.triggerAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteReminder(r.id)}
                          aria-label={`Remover lembrete ${r.title}`}
                          className="ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </>
        ) : (
        <>
        {/* Add task form */}
        <form onSubmit={handleTaskSubmit} className="mt-2 flex gap-1.5">
          <input
            type="text"
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
            placeholder="Nova tarefa..."
            className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
          />
          <input
            type="text"
            value={taskTime}
            onChange={(e) => setTaskTime(e.target.value)}
            placeholder="14:00"
            aria-label="Horário"
            className="w-14 rounded-lg border border-hairline surface-inset px-2 py-1.5 text-center font-mono text-xs ink-2 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none tabular-nums"
          />
          <button
            type="submit"
            aria-label="Adicionar tarefa"
            className={cn(
              'novva-press flex size-8 shrink-0 items-center justify-center rounded-lg',
              accent.bgSolid
            )}
          >
            <Plus className="size-4" />
          </button>
        </form>

        {/* Task list */}
        <ul className="mt-2 flex-1 divide-y divide-hairline overflow-y-auto pr-1">
          {tasks.length === 0 ? (
            <li className="py-6 text-xs ink-3">Nenhuma tarefa na lista.</li>
          ) : (
            tasks.map((task) => (
              <li
                key={task.id}
                className="group flex items-center justify-between gap-2 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={cn(
                      'flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
                      task.done
                        ? cn('border-transparent', accent.bgSolid)
                        : 'border-hairline-strong surface-inset'
                    )}
                  >
                    {task.done && <Check className="size-2.5" />}
                  </span>
                  <span
                    className={cn(
                      'truncate text-xs',
                      task.done ? 'ink-4 line-through' : 'ink-1',
                      privacyBlur && 'blur-sm select-none'
                    )}
                  >
                    {task.title}
                  </span>
                </button>
                <div className="flex items-center gap-2">
                  {task.time && (
                    <span className="font-mono text-[11px] ink-3 tabular-nums">{task.time}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Remover tarefa ${task.title}`}
                    className="ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>
        </>
        )}
      </div>

      {/* Right: Notes · WhatsApp · Macros */}
      <div className="flex min-h-0 flex-col pt-3 sm:col-span-6 sm:pl-5 sm:pt-0">
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <SegmentedControl
            layoutGroupId="workspace-right-tab"
            size="xs"
            value={rightPane}
            onChange={setRightPane}
            options={[
              { id: 'notes', label: 'Notas' },
              { id: 'routines', label: 'Rotinas' },
              { id: 'whatsapp', label: 'WhatsApp' },
              { id: 'macros', label: 'Macros' },
            ]}
          />
          {rightPane === 'whatsapp' && (
            <div className="flex items-center gap-1.5">
              {isDesktop && (
                <button
                  type="button"
                  onClick={() => setWaView((v) => (v === 'tags' ? 'web' : 'tags'))}
                  className="novva-press rounded-md border border-hairline surface-panel px-2 py-0.5 text-[11px] ink-2 hover-ink-1"
                >
                  {waView === 'web' ? 'Etiquetas' : 'Web'}
                </button>
              )}
              <button
                type="button"
                onClick={() => void desktopBridge.openTarget('https://web.whatsapp.com')}
                aria-label="Abrir WhatsApp Web"
                className="novva-press flex size-6 items-center justify-center rounded-md ink-3 hover-ink-1"
              >
                <ExternalLink className="size-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* NOTES */}
        {rightPane === 'notes' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <form onSubmit={handleNoteSubmit} className="flex gap-1.5">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Anotar..."
                className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Salvar nota"
                className="novva-press flex size-8 shrink-0 items-center justify-center rounded-lg border border-hairline surface-panel ink-2 hover-ink-1"
              >
                <Plus className="size-3.5" />
              </button>
            </form>
            <div className="mt-2 flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
              {notes.length === 0 ? (
                <p className="py-6 text-xs ink-3">Sem notas. Digite acima ou use "anota ...".</p>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className="group flex items-start justify-between gap-2 py-2 text-xs ink-2"
                  >
                    <span className={cn('text-pretty', privacyBlur && 'blur-sm select-none')}>
                      {note.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      aria-label="Excluir nota"
                      className="shrink-0 ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* CUSTOM ROUTINES */}
        {rightPane === 'routines' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <form onSubmit={handleRoutineSubmit} className="space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  placeholder="Nome (ex: Trabalhar)"
                  className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2.5 py-1 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Criar rotina"
                  className={cn(
                    'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg',
                    accent.bgSolid
                  )}
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={routineApp}
                  onChange={(e) => setRoutineApp(e.target.value)}
                  placeholder="Abrir app (ex: code, spotify)"
                  className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[11px] ink-2 placeholder:opacity-50 focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={routineMins}
                  onChange={(e) => setRoutineMins(e.target.value)}
                  placeholder="Min"
                  aria-label="Minutos do timer"
                  className="w-16 rounded-lg border border-hairline surface-inset px-2 py-1 font-mono text-[11px] ink-2 placeholder:opacity-50 focus:outline-none tabular-nums"
                />
              </div>
            </form>

            <div className="mt-2 flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
              {routines.length === 0 ? (
                <p className="py-6 text-xs ink-3">
                  Crie rotinas para abrir apps e iniciar timers com 1 clique ou por voz.
                </p>
              ) : (
                routines.map((r) => (
                  <div
                    key={r.id}
                    className="group flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onRunRoutine(r)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <Zap className={cn('size-3.5 shrink-0', accent.text)} />
                      <div className="min-w-0">
                        <div className="truncate font-medium ink-1">{r.name}</div>
                        <div className="truncate font-mono text-[10px] ink-3">
                          {r.steps.map((s) => `${s.type}:${s.value}`).join(' · ') || 'Ação rápida'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRoutine(r.id)}
                      aria-label={`Remover rotina ${r.name}`}
                      className="shrink-0 ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* WHATSAPP */}
        {rightPane === 'whatsapp' && (
          <div className="flex min-h-0 flex-1 flex-col">
            {isDesktop && waView === 'web' ? (
              <div
                className={cn(
                  'flex-1 overflow-hidden rounded-xl border border-hairline surface-inset',
                  privacyBlur && 'blur-md'
                )}
              >
                {createElement('webview', {
                  src: 'https://web.whatsapp.com',
                  partition: 'persist:novva-whatsapp',
                  className: 'h-full w-full',
                  useragent:
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
                })}
              </div>
            ) : (
              <>
                <form onSubmit={handlePinSubmit} className="space-y-1.5">
                  <div className="flex gap-1">
                    {TAGS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setWaTag(t)}
                        className={cn(
                          'novva-press rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                          waTag === t
                            ? TAG_STYLE[t]
                            : 'border-hairline surface-inset ink-3 hover-ink-1'
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={waContact}
                      onChange={(e) => setWaContact(e.target.value)}
                      placeholder="Contato"
                      className="w-28 rounded-lg border border-hairline surface-inset px-2 py-1 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={waSummary}
                      onChange={(e) => setWaSummary(e.target.value)}
                      placeholder="Valor ou resumo..."
                      className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Adicionar etiqueta"
                      className={cn(
                        'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg',
                        accent.bgSolid
                      )}
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </form>

                <div className="mt-2 flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
                  {whatsappPins.length === 0 ? (
                    <p className="py-5 text-xs ink-3">Nenhuma etiqueta salva.</p>
                  ) : (
                    whatsappPins.map((pin) => (
                    <div
                      key={pin.id}
                      className="group flex items-start justify-between gap-2 py-2"
                    >
                      <div className={cn('min-w-0', privacyBlur && 'blur-sm select-none')}>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'rounded border px-1 py-0.5 font-mono text-[10px] font-semibold',
                              TAG_STYLE[pin.tag]
                            )}
                          >
                            {pin.tag}
                          </span>
                          <span className="truncate text-xs font-medium ink-1">{pin.contact}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] ink-3">{pin.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteWhatsAppPin(pin.id)}
                        aria-label={`Remover ${pin.contact}`}
                        className="shrink-0 ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => void handleQuickWaSend(e)}
                  className="mt-2 flex gap-1.5 border-t border-hairline pt-2"
                >
                  <input
                    type="text"
                    value={waDirectMsg}
                    onChange={(e) => setWaDirectMsg(e.target.value)}
                    placeholder="Mensagem direta..."
                    className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2.5 py-1 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Abrir mensagem no WhatsApp"
                    className="novva-press flex size-7 shrink-0 items-center justify-center rounded-lg border border-hairline surface-panel ink-2 hover-ink-1"
                  >
                    <Send className="size-3" />
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {/* VOICE MACROS & INSTANT CUSTOM PHRASES */}
        {rightPane === 'macros' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-2 flex items-center justify-between gap-2">
              <SegmentedControl<'hotkeys' | 'phrases'>
                layoutGroupId="workspace-macro-sub"
                size="xs"
                value={macroMode}
                onChange={setMacroMode}
                options={[
                  { id: 'hotkeys', label: 'Atalhos' },
                  { id: 'phrases', label: 'Frases instantâneas' },
                ]}
              />
            </div>

            {macroMode === 'hotkeys' ? (
              <>
                <form onSubmit={handleMacroSubmit} className="flex gap-1.5">
                  <input
                    type="text"
                    value={macroPhrase}
                    onChange={(e) => setMacroPhrase(e.target.value)}
                    placeholder="Frase (ex: cena 2)"
                    className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={macroHotkey}
                    onChange={(e) => setMacroHotkey(e.target.value)}
                    placeholder="Ctrl+F9"
                    aria-label="Atalho de teclado"
                    className="w-20 rounded-lg border border-hairline surface-inset px-2 py-1.5 font-mono text-xs ink-2 placeholder:opacity-50 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Salvar macro"
                    className={cn(
                      'novva-press flex size-8 shrink-0 items-center justify-center rounded-lg',
                      accent.bgSolid
                    )}
                  >
                    <Plus className="size-3.5" />
                  </button>
                </form>

                <div className="mt-2 flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
                  {macros.length === 0 ? (
                    <p className="py-5 text-xs ink-3">
                      Nenhuma macro criada. Fale uma frase para disparar um atalho no PC.
                    </p>
                  ) : (
                    macros.map((m) => (
                      <div
                        key={m.id}
                        className="group flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await desktopBridge.sendHotkey(m.hotkey);
                            onStatusFeedback(res.message);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <Keyboard className="size-3.5 shrink-0 ink-3" />
                          <span className="truncate ink-1">{m.phrase}</span>
                        </button>
                        <span className="shrink-0 font-mono text-[11px] ink-3">{m.hotkey}</span>
                        <button
                          type="button"
                          onClick={() => onDeleteMacro(m.id)}
                          aria-label={`Remover macro ${m.phrase}`}
                          className="shrink-0 ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                <form onSubmit={handlePhraseSubmit} className="space-y-1.5">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={phraseTrigger}
                      onChange={(e) => setPhraseTrigger(e.target.value)}
                      placeholder="Palavra (ex: abacate)"
                      className="w-32 rounded-lg border border-hairline surface-inset px-2 py-1 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={phraseReply}
                      onChange={(e) => setPhraseReply(e.target.value)}
                      placeholder="Resposta imediata..."
                      className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleTogglePhraseRec()}
                      aria-label={recordingPhrase ? 'Parar gravação de voz' : 'Gravar resposta com sua voz'}
                      className={cn(
                        'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg border',
                        recordingPhrase
                          ? 'border-rose-500/50 bg-rose-500/20 text-rose-400'
                          : phraseAudio
                            ? cn(accent.border, accent.bgSoft, accent.text)
                            : 'border-hairline surface-inset ink-3 hover-ink-1'
                      )}
                    >
                      {recordingPhrase ? (
                        <Square className="size-3 fill-current" />
                      ) : (
                        <Mic className="size-3.5" />
                      )}
                    </button>
                    <button
                      type="submit"
                      aria-label="Salvar frase instantânea"
                      className={cn(
                        'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg',
                        accent.bgSolid
                      )}
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </form>

                <div className="mt-2 flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
                  {phrases.length === 0 ? (
                    <p className="py-5 text-xs ink-3 text-pretty">
                      Crie palavras-chave com resposta imediata (sem esperar IA) em texto ou com a sua própria voz gravada.
                    </p>
                  ) : (
                    phrases.map((p) => (
                      <div
                        key={p.id}
                        className="group flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <span className={cn('font-mono text-[11px] font-semibold', accent.text)}>
                            "{p.trigger}"
                          </span>
                          <span className="mx-1.5 ink-4">→</span>
                          <span className="truncate ink-1">{p.reply}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {p.audioDataUrl && (
                            <button
                              type="button"
                              onClick={() => playAudioDataUrl(p.audioDataUrl!)}
                              aria-label="Ouvir áudio gravado"
                              className="novva-press flex size-6 items-center justify-center rounded-md border border-hairline surface-panel ink-2 hover-ink-1"
                            >
                              <Volume2 className="size-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeletePhrase(p.id)}
                            aria-label={`Remover frase ${p.trigger}`}
                            className="shrink-0 ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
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
          </div>
        )}
      </div>
    </div>
  );
}
