import { createElement, useRef, useState } from 'react';
import {
  BellRing,
  Calendar,
  Check,
  ClipboardCopy,
  ExternalLink,
  FileText,
  FolderOpen,
  Inbox,
  Keyboard,
  Mail,
  MessageSquare,
  Mic,
  Paperclip,
  Pause,
  Pin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Video,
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
  CalendarEventItem,
  ChatAttachment,
  ClipboardEntry,
  CustomPhrase,
  CustomRoutine,
  EmailSummaryItem,
  ImapConfig,
  NoteItem,
  ReminderItem,
  TaskItem,
  TrayFileItem,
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
  clipboardHistory: ClipboardEntry[];
  fileTray: TrayFileItem[];
  calendarEvents: CalendarEventItem[];
  calendarConfigured: boolean;
  imapConfig?: ImapConfig;
  todoistConfigured: boolean;
  activeTimer: ActiveTimer | null;
  privacyBlur: boolean;
  onAddTask: (title: string, time?: string) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddReminder: (item: Omit<ReminderItem, 'id' | 'done'>) => void;
  onDeleteReminder: (id: string) => void;
  onSyncTodoist: () => void;
  onRefreshCalendar: () => void;
  onAddNote: (text: string) => void;
  onDeleteNote: (id: string) => void;
  onPinClipboard: (id: string) => void;
  onDeleteClipboard: (id: string) => void;
  onClearClipboard: () => void;
  onAddTrayFiles: (files: FileList | File[]) => void;
  onRemoveTrayFile: (id: string) => void;
  onSendToChat: (prompt: string, attachments?: ChatAttachment[]) => void;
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
  clipboardHistory,
  fileTray,
  calendarEvents,
  calendarConfigured,
  imapConfig,
  todoistConfigured,
  activeTimer,
  privacyBlur,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddReminder,
  onDeleteReminder,
  onSyncTodoist,
  onRefreshCalendar,
  onAddNote,
  onDeleteNote,
  onPinClipboard,
  onDeleteClipboard,
  onClearClipboard,
  onAddTrayFiles,
  onRemoveTrayFile,
  onSendToChat,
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
  const [leftPane, setLeftPane] = useState<'tasks' | 'reminders' | 'meetings'>('tasks');
  const [rightPane, setRightPane] = useState<
    'notes' | 'clipboard' | 'tray' | 'email' | 'routines' | 'whatsapp' | 'macros'
  >('notes');
  const [clipSearch, setClipSearch] = useState('');
  const [emails, setEmails] = useState<EmailSummaryItem[]>([]);
  const [loadingEmails, setLoadingEmails] = useState(false);
  const [emailMsg, setEmailMsg] = useState('');
  const trayInputRef = useRef<HTMLInputElement | null>(null);
  const [macroMode, setMacroMode] = useState<'hotkeys' | 'phrases'>('hotkeys');
  const [waView, setWaView] = useState<'tags' | 'web'>('tags');

  const handleLoadEmails = async () => {
    if (!imapConfig?.user?.trim() || !imapConfig?.password?.trim()) {
      setEmailMsg('Configure IMAP (Gmail/Outlook/iCloud) em Ajustes → Integrações.');
      return;
    }
    setLoadingEmails(true);
    setEmailMsg('');
    const res = await desktopBridge.fetchEmails({ ...imapConfig, limit: 10 });
    setLoadingEmails(false);
    setEmails(res.emails || []);
    setEmailMsg(res.message);
  };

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
    <div className="grid h-full min-h-0 grid-cols-1 gap-2.5 sm:grid-cols-12">
      {/* Left: Timer Bento Strip + Agenda Bento Card */}
      <div className="flex min-h-0 flex-col gap-2.5 sm:col-span-6">
        {/* Compact inline timer Bento Card */}
        <section
          aria-label="Timer de foco"
          className="bento-card flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-hairline px-3 py-2.5"
        >
          <div className="flex items-center gap-2">
            <span className={cn('size-1.5 rounded-full', activeTimer?.running ? accent.dot : 'bg-white/25')} />
            <SectionLabel>Timer</SectionLabel>
          </div>
          {activeTimer ? (
            <div className="flex items-center gap-1.5">
              <span className={cn('rounded-lg border border-hairline surface-inset px-2 py-0.5 font-mono text-xs font-bold tabular-nums', accent.text)}>
                {fmt(activeTimer.remainingSeconds)}
              </span>
              <button
                type="button"
                onClick={onToggleTimerRunning}
                aria-label={activeTimer.running ? 'Pausar timer' : 'Retomar timer'}
                className="novva-press focus-ring flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-1 hover:border-hairline-strong"
              >
                {activeTimer.running ? <Pause className="size-3" /> : <Play className="size-3" />}
              </button>
              <button
                type="button"
                onClick={onClearTimer}
                aria-label="Zerar timer"
                className="novva-press focus-ring flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1"
              >
                <RotateCcw className="size-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 rounded-xl border border-hairline surface-inset p-0.5">
              {[
                { label: '5m', sec: 300 },
                { label: '25m', sec: 1500 },
                { label: '50m', sec: 3000 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onStartTimer(`Foco ${p.label}`, p.sec)}
                  className="novva-press focus-ring rounded-lg px-2 py-0.5 font-mono text-[11px] font-medium ink-2 hover:bg-white/5 hover-ink-1 tabular-nums"
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Left Bento Card: Tarefas vs Lembretes */}
        <section
          aria-label="Tarefas e lembretes"
          className="bento-card flex min-h-0 flex-1 flex-col rounded-2xl border border-hairline p-3"
        >
        <div className="flex shrink-0 items-center justify-between gap-2">
          <SegmentedControl<'tasks' | 'reminders' | 'meetings'>
            layoutGroupId="workspace-left-pane"
            size="xs"
            value={leftPane}
            onChange={setLeftPane}
            options={[
              { id: 'tasks', label: 'Tarefas' },
              { id: 'reminders', label: `Lembretes${reminders.filter((r) => !r.done).length ? ` (${reminders.filter((r) => !r.done).length})` : ''}` },
              { id: 'meetings', label: `Reuniões${calendarEvents.length ? ` (${calendarEvents.length})` : ''}` },
            ]}
          />
          {leftPane === 'tasks' && todoistConfigured && (
            <button
              type="button"
              onClick={onSyncTodoist}
              aria-label="Sincronizar Todoist"
              className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-inset px-2 py-1 text-[10px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <RefreshCw className="size-3" />
              Todoist
            </button>
          )}
          {leftPane === 'meetings' && calendarConfigured && (
            <button
              type="button"
              onClick={onRefreshCalendar}
              aria-label="Atualizar calendário"
              className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1"
            >
              <RefreshCw className="size-3" />
            </button>
          )}
        </div>

        {leftPane === 'meetings' ? (
          <div className="mt-2.5 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {!calendarConfigured ? (
              <div className="flex h-full min-h-[110px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                <Calendar className="size-4 ink-4" />
                <p className="mt-1.5 text-xs font-medium ink-2">Calendário não conectado</p>
                <p className="mt-0.5 text-[11px] ink-4 text-pretty">
                  Cole o link secreto .ics do Google Calendar ou Outlook em Ajustes → Integrações para ver reuniões e entrar no Meet/Zoom em 1 clique.
                </p>
              </div>
            ) : calendarEvents.length === 0 ? (
              <div className="flex h-full min-h-[110px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                <Calendar className="size-4 ink-4" />
                <p className="mt-1.5 text-xs font-medium ink-2">Sem reuniões nos próximos 7 dias</p>
              </div>
            ) : (
              calendarEvents.map((ev) => {
                const startStr = new Date(ev.startAt).toLocaleString('pt-BR', {
                  weekday: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const isSoon = ev.startAt - Date.now() <= 15 * 60_000 && ev.endAt > Date.now();
                return (
                  <div
                    key={ev.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs',
                      isSoon
                        ? cn(accent.border, accent.bgSoft)
                        : 'border-hairline surface-inset'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold ink-1">{ev.title}</div>
                      <div className="mt-0.5 font-mono text-[10px] capitalize ink-3 tabular-nums">
                        {startStr}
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
                        <Video className="size-3" />
                        Entrar
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : leftPane === 'reminders' ? (
          <>
            <form onSubmit={handleReminderSubmit} className="mt-2.5 flex shrink-0 gap-1.5">
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Ex: Tomar remédio..."
                className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
              />
              <input
                type="text"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                placeholder="14:30 / +5m"
                aria-label="Horário do lembrete"
                className="w-20 rounded-xl border border-hairline surface-inset px-2 py-1.5 text-center font-mono text-[11px] ink-2 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none tabular-nums"
              />
              <button
                type="button"
                onClick={() => setRemUrgent((v) => !v)}
                aria-label="Alarme de prioridade máxima"
                className={cn(
                  'novva-press flex size-8 shrink-0 items-center justify-center rounded-xl border',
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
                  'novva-press flex size-8 shrink-0 items-center justify-center rounded-xl',
                  accent.bgSolid
                )}
              >
                <Plus className="size-4" />
              </button>
            </form>

            <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
              {reminders.filter((r) => !r.done).length === 0 ? (
                <div className="flex h-full min-h-[84px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                  <BellRing className="size-4 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">Sem lembretes ativos</p>
                  <p className="mt-0.5 text-[11px] ink-4 text-pretty">
                    Aceita &quot;meio-dia&quot;, &quot;14:30&quot; ou &quot;+10m&quot;. Clique no escudo para urgente.
                  </p>
                </div>
              ) : (
                reminders
                  .filter((r) => !r.done)
                  .map((r) => (
                    <div
                      key={r.id}
                      className="group flex items-center justify-between gap-2 rounded-xl border border-transparent px-2 py-1.5 text-xs hover:border-hairline hover:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {r.urgent ? (
                          <ShieldAlert className="size-3.5 shrink-0 text-rose-400" />
                        ) : (
                          <BellRing className={cn('size-3.5 shrink-0', accent.text)} />
                        )}
                        <span className={cn('truncate font-medium ink-1', privacyBlur && 'blur-sm select-none')}>
                          {r.title}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-md border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] ink-3 tabular-nums">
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
        <form onSubmit={handleTaskSubmit} className="mt-2.5 flex shrink-0 gap-1.5">
          <input
            type="text"
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
            placeholder="Nova tarefa..."
            className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
          />
          <input
            type="text"
            value={taskTime}
            onChange={(e) => setTaskTime(e.target.value)}
            placeholder="14:00"
            aria-label="Horário"
            className="w-14 rounded-xl border border-hairline surface-inset px-2 py-1.5 text-center font-mono text-xs ink-2 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none tabular-nums"
          />
          <button
            type="submit"
            aria-label="Adicionar tarefa"
            className={cn(
              'novva-press flex size-8 shrink-0 items-center justify-center rounded-xl',
              accent.bgSolid
            )}
          >
            <Plus className="size-4" />
          </button>
        </form>

        {/* Task list */}
        <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
          {tasks.length === 0 ? (
            <li className="flex h-full min-h-[84px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
              <p className="text-xs font-medium ink-2">Nenhuma tarefa na lista</p>
              <p className="mt-0.5 text-[11px] ink-4">Adicione acima ou diga &quot;tarefa ...&quot;</p>
            </li>
          ) : (
            tasks.map((task) => (
              <li
                key={task.id}
                className="group flex items-center justify-between gap-2 rounded-xl border border-transparent px-2 py-1.5 hover:border-hairline hover:bg-white/[0.03]"
              >
                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                      task.done
                        ? cn('border-transparent', accent.bgSolid)
                        : 'border-hairline-strong surface-inset'
                    )}
                  >
                    {task.done && <Check className="size-2.5" />}
                  </span>
                  <span
                    className={cn(
                      'truncate text-xs font-medium',
                      task.done ? 'ink-4 line-through' : 'ink-1',
                      privacyBlur && 'blur-sm select-none'
                    )}
                  >
                    {task.title}
                  </span>
                </button>
                <div className="flex items-center gap-2">
                  {task.time && (
                    <span className="rounded-md border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] ink-3 tabular-nums">
                      {task.time}
                    </span>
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
        </section>
      </div>

      {/* Right Bento Card: Notes · Routines · WhatsApp · Macros */}
      <section
        aria-label="Notas, rotinas, WhatsApp e macros"
        className="bento-card flex min-h-0 flex-col rounded-2xl border border-hairline p-3 sm:col-span-6"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'notes', label: 'Notas' },
                { id: 'clipboard', label: `Clipboard${clipboardHistory.length ? ` (${clipboardHistory.length})` : ''}` },
                { id: 'tray', label: `Bandeja${fileTray.length ? ` (${fileTray.length})` : ''}` },
                { id: 'email', label: 'E-mail' },
                { id: 'routines', label: 'Rotinas' },
                { id: 'whatsapp', label: 'WhatsApp' },
                { id: 'macros', label: 'Macros' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRightPane(opt.id)}
                className={cn(
                  'novva-press focus-ring shrink-0 rounded-lg border px-2 py-1 text-[11px] font-medium',
                  rightPane === opt.id
                    ? cn(accent.border, accent.bgSoft, accent.text)
                    : 'border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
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

        {/* CLIPBOARD HISTORY (up to 50 items) */}
        {rightPane === 'clipboard' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="focus-within-ring flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-hairline surface-inset px-2.5 py-1.5">
                <Search className="size-3.5 shrink-0 ink-4" />
                <input
                  type="text"
                  value={clipSearch}
                  onChange={(e) => setClipSearch(e.target.value)}
                  placeholder="Filtrar histórico de cópias..."
                  className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-50 focus:outline-none"
                />
              </div>
              {clipboardHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearClipboard}
                  className="novva-press rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px] ink-3 hover:border-hairline-strong hover-ink-1"
                >
                  Limpar
                </button>
              )}
            </div>

            <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {clipboardHistory.filter(
                (c) => !clipSearch.trim() || c.text.toLowerCase().includes(clipSearch.trim().toLowerCase())
              ).length === 0 ? (
                <div className="flex h-full min-h-[100px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                  <ClipboardCopy className="size-4 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">Histórico vazio</p>
                  <p className="mt-0.5 text-[11px] ink-4">
                    Tudo que você copiar (Ctrl+C) fica salvo localmente aqui (até 50 itens).
                  </p>
                </div>
              ) : (
                clipboardHistory
                  .filter(
                    (c) => !clipSearch.trim() || c.text.toLowerCase().includes(clipSearch.trim().toLowerCase())
                  )
                  .map((item) => (
                    <div
                      key={item.id}
                      className="group flex items-start justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs hover:border-hairline-strong"
                    >
                      <div className={cn('flex min-w-0 flex-1 items-start gap-2', privacyBlur && 'blur-sm select-none')}>
                        {item.kind === 'color' && (
                          <span
                            className="mt-0.5 size-3.5 shrink-0 rounded border border-white/25"
                            style={{ backgroundColor: item.text.trim() }}
                          />
                        )}
                        <p className="line-clamp-2 break-words font-mono text-[11px] ink-2">
                          {item.text}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          title="Copiar novamente"
                          onClick={async () => {
                            await desktopBridge.setClipboard(item.text);
                            onStatusFeedback('Copiado para a área de transferência.');
                          }}
                          className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-panel ink-3 hover-ink-1"
                        >
                          <ClipboardCopy className="size-3" />
                        </button>
                        <button
                          type="button"
                          title="Enviar para IA"
                          onClick={() =>
                            onSendToChat('Analise este trecho copiado:', [
                              {
                                id: `clip-${item.id}`,
                                kind: 'quote',
                                name: 'Clipboard',
                                textContent: item.text,
                              },
                            ])
                          }
                          className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-panel ink-3 hover-ink-1"
                        >
                          <MessageSquare className="size-3" />
                        </button>
                        <button
                          type="button"
                          title={item.pinned ? 'Desafixar' : 'Fixar'}
                          onClick={() => onPinClipboard(item.id)}
                          className={cn(
                            'novva-press flex size-6 items-center justify-center rounded-lg border',
                            item.pinned
                              ? cn(accent.border, accent.bgSoft, accent.text)
                              : 'border-hairline surface-panel ink-4 hover-ink-1'
                          )}
                        >
                          <Pin className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteClipboard(item.id)}
                          aria-label="Remover do histórico"
                          className="flex size-6 items-center justify-center rounded-lg ink-4 hover:text-rose-400"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* FILE TRAY / AIRDROP SHELF */}
        {rightPane === 'tray' && (
          <div
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer?.files?.length) onAddTrayFiles(e.dataTransfer.files);
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="flex shrink-0 items-center justify-between gap-2">
              <span className="text-[11px] ink-3">Arraste arquivos aqui ou para o topo da ilha</span>
              <button
                type="button"
                onClick={() => trayInputRef.current?.click()}
                className={cn(
                  'novva-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold',
                  accent.bgSolid
                )}
              >
                <Paperclip className="size-3" />
                Adicionar
              </button>
              <input
                ref={trayInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onAddTrayFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {fileTray.length === 0 ? (
                <div className="flex h-full min-h-[100px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                  <Inbox className="size-5 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">Bandeja de arquivos vazia</p>
                  <p className="mt-0.5 text-[11px] ink-4">
                    Guarde arquivos temporários aqui para enviar rápido à IA ou abrir em 1 clique.
                  </p>
                </div>
              ) : (
                fileTray.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {f.dataUrl ? (
                        <img
                          src={f.dataUrl}
                          alt={f.name}
                          className="size-8 shrink-0 rounded-lg border border-white/10 object-cover"
                        />
                      ) : (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-hairline surface-panel ink-3">
                          <FileText className="size-3.5" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-medium ink-1">{f.name}</div>
                        <div className="font-mono text-[10px] ink-4 tabular-nums">
                          {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        title="Enviar para a IA"
                        onClick={() =>
                          onSendToChat(`Analise o arquivo "${f.name}":`, [
                            {
                              id: `tray-${f.id}`,
                              kind: f.dataUrl ? 'image' : 'file',
                              name: f.name,
                              mimeType: f.mimeType,
                              sizeBytes: f.sizeBytes,
                              dataUrl: f.dataUrl,
                              textContent: f.textContent,
                            },
                          ])
                        }
                        className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-panel ink-2 hover-ink-1"
                      >
                        <MessageSquare className="size-3" />
                      </button>
                      {f.path && (
                        <button
                          type="button"
                          title="Abrir no Windows"
                          onClick={async () => {
                            const res = await desktopBridge.openFilePath(f.path!);
                            if (!res.ok) onStatusFeedback(res.message);
                          }}
                          className="novva-press flex size-6 items-center justify-center rounded-lg border border-hairline surface-panel ink-2 hover-ink-1"
                        >
                          <FolderOpen className="size-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveTrayFile(f.id)}
                        aria-label={`Remover ${f.name}`}
                        className="flex size-6 items-center justify-center rounded-lg ink-4 hover:text-rose-400"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* IMAP EMAIL READER */}
        {rightPane === 'email' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <span className="truncate text-[11px] ink-3">
                {emailMsg || (imapConfig?.user ? imapConfig.user : 'Gmail · Outlook · Yahoo · iCloud')}
              </span>
              <button
                type="button"
                disabled={loadingEmails}
                onClick={() => void handleLoadEmails()}
                className={cn(
                  'novva-press inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-45',
                  accent.bgSolid
                )}
              >
                <RefreshCw className={cn('size-3', loadingEmails && 'animate-spin')} />
                {loadingEmails ? 'Lendo...' : 'Atualizar'}
              </button>
            </div>

            <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {emails.length === 0 ? (
                <div className="flex h-full min-h-[100px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                  <Mail className="size-5 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">Caixa de entrada local</p>
                  <p className="mt-0.5 text-[11px] ink-4 text-pretty">
                    Configure seu IMAP em Ajustes → Integrações e clique em Atualizar ou diga &quot;tenho e-mail novo?&quot;.
                  </p>
                </div>
              ) : (
                emails.map((mail) => (
                  <div
                    key={mail.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs"
                  >
                    <div className={cn('min-w-0 flex-1', privacyBlur && 'blur-sm select-none')}>
                      <div className="flex items-center gap-1.5">
                        {mail.unread && <span className={cn('size-1.5 shrink-0 rounded-full', accent.dot)} />}
                        <span className="truncate font-semibold ink-1">{mail.subject}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[10px] ink-3">{mail.from}</div>
                    </div>
                    <button
                      type="button"
                      title="Resumir com IA"
                      onClick={() =>
                        onSendToChat(`Me ajude a responder este e-mail de ${mail.from} com assunto "${mail.subject}".`)
                      }
                      className="novva-press flex size-6 shrink-0 items-center justify-center rounded-lg border border-hairline surface-panel ink-2 hover-ink-1"
                    >
                      <MessageSquare className="size-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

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
            <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {notes.length === 0 ? (
                <div className="flex h-full min-h-[100px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-5 text-center">
                  <p className="text-xs font-medium ink-2">Sem notas salvas</p>
                  <p className="mt-0.5 text-[11px] ink-4">Digite acima ou diga &quot;anota ...&quot;</p>
                </div>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className="group flex items-start justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs ink-2 hover:border-hairline-strong"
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

            <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {routines.length === 0 ? (
                <div className="flex h-full min-h-[100px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-5 text-center">
                  <Zap className="size-4 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">Nenhuma rotina criada</p>
                  <p className="mt-0.5 text-[11px] ink-4 text-pretty">
                    Abra apps e inicie timers com 1 clique ou comando de voz.
                  </p>
                </div>
              ) : (
                routines.map((r) => (
                  <div
                    key={r.id}
                    className="group flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs hover:border-hairline-strong"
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

                <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                  {whatsappPins.length === 0 ? (
                    <div className="flex h-full min-h-[84px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                      <p className="text-xs font-medium ink-2">Nenhuma etiqueta salva</p>
                      <p className="mt-0.5 text-[11px] ink-4">Organize contatos por PAGAR, BOLETO ou URGENTE.</p>
                    </div>
                  ) : (
                    whatsappPins.map((pin) => (
                    <div
                      key={pin.id}
                      className="group flex items-start justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 hover:border-hairline-strong"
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

                <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                  {macros.length === 0 ? (
                    <div className="flex h-full min-h-[84px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                      <Keyboard className="size-4 ink-4" />
                      <p className="mt-1.5 text-xs font-medium ink-2">Nenhuma macro criada</p>
                      <p className="mt-0.5 text-[11px] ink-4">Fale uma frase para disparar um atalho no PC.</p>
                    </div>
                  ) : (
                    macros.map((m) => (
                      <div
                        key={m.id}
                        className="group flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs hover:border-hairline-strong"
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

                <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                  {phrases.length === 0 ? (
                    <div className="flex h-full min-h-[84px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                      <Mic className="size-4 ink-4" />
                      <p className="mt-1.5 text-xs font-medium ink-2">Sem frases instantâneas</p>
                      <p className="mt-0.5 text-[11px] ink-4 text-pretty">
                        Crie palavras-chave com resposta imediata em texto ou voz gravada.
                      </p>
                    </div>
                  ) : (
                    phrases.map((p) => (
                      <div
                        key={p.id}
                        className="group flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs hover:border-hairline-strong"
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
      </section>
    </div>
  );
}
