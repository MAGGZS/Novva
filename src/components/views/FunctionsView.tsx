import { useState, type FormEvent } from 'react';
import {
  AppWindow,
  Bell,
  Calculator,
  Clipboard,
  CloudSun,
  Cpu,
  DollarSign,
  FolderOpen,
  Languages,
  Mic,
  Music,
  Play,
  Plus,
  Sparkles,
  StickyNote,
  Terminal,
  Timer,
  Trash2,
  Volume2,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { desktopBridge } from '@/lib/desktopBridge';
import type { CustomRoutine, CustomShortcutItem, RoutineStep } from '@/types/novva';

interface FunctionsViewProps {
  accent: AccentTokens;
  assistantName: string;
  shortcuts: CustomShortcutItem[];
  routines: CustomRoutine[];
  onAddShortcut: (name: string, target: string) => void;
  onDeleteShortcut: (id: string) => void;
  onAddRoutine: (routine: Omit<CustomRoutine, 'id'>) => void;
  onDeleteRoutine: (id: string) => void;
  onRunRoutine: (routine: CustomRoutine) => void;
  onRunCommand: (cmd: string) => void;
  onStatusFeedback: (msg: string) => void;
}

const QUICK_APP_CHIPS = [
  { label: 'VS Code', value: 'vscode' },
  { label: 'Chrome', value: 'chrome' },
  { label: 'Terminal', value: 'terminal' },
  { label: 'Spotify', value: 'spotify' },
  { label: 'Discord', value: 'discord' },
  { label: 'WhatsApp', value: 'whatsapp' },
  { label: 'Figma', value: 'figma' },
  { label: 'Notion', value: 'notion' },
];

const FUNCTION_TEMPLATES: Array<Omit<CustomRoutine, 'id'>> = [
  {
    name: 'Hora do Trabalho',
    triggerPhrase: 'hora do trabalho',
    steps: [
      { id: 't1', type: 'open', value: 'vscode' },
      { id: 't2', type: 'open', value: 'chrome' },
      { id: 't3', type: 'spotify', value: 'Lofi Beats' },
      { id: 't4', type: 'timer', value: '25' },
    ],
  },
  {
    name: 'Vamos Trabalhar',
    triggerPhrase: 'vamos trabalhar',
    steps: [
      { id: 'w1', type: 'open', value: 'vscode' },
      { id: 'w2', type: 'open', value: 'terminal' },
      { id: 'w3', type: 'spotify', value: 'Deep Focus' },
    ],
  },
  {
    name: 'Modo Game',
    triggerPhrase: 'modo game',
    steps: [
      { id: 'g1', type: 'open', value: 'discord' },
      { id: 'g2', type: 'open', value: 'steam' },
      { id: 'g3', type: 'command', value: 'modo game' },
    ],
  },
];

const STEP_TYPE_META: Record<
  RoutineStep['type'],
  { label: string; placeholder: string; icon: typeof AppWindow }
> = {
  open: {
    label: 'Abrir app / site',
    placeholder: 'Ex: vscode, chrome, discord, https://... ou caminho',
    icon: AppWindow,
  },
  spotify: {
    label: 'Música no Spotify',
    placeholder: 'Ex: Highway to Hell, Lofi Beats ou link open.spotify.com/...',
    icon: Music,
  },
  timer: {
    label: 'Timer (min)',
    placeholder: 'Ex: 25',
    icon: Timer,
  },
  command: {
    label: 'Ação do Novva',
    placeholder: 'Ex: modo game, modo foco, privacidade',
    icon: Zap,
  },
  webhook: {
    label: 'Webhook',
    placeholder: 'https://...',
    icon: Sparkles,
  },
};

const CAPABILITIES = [
  {
    title: 'YouTube e Sites',
    examples: ['"abre o YouTube"', '"abre o Google"'],
    sample: 'abre youtube',
    icon: Youtube,
  },
  {
    title: 'Verificar o PC',
    examples: ['"como está meu PC?"', '"verificar meu PC"'],
    sample: 'verificar meu pc',
    icon: Cpu,
  },
  {
    title: 'Volume por App',
    examples: ['"Spotify em 40%"', '"abaixa o Chrome"', '"muta o Discord"'],
    sample: 'Spotify em 50%',
    icon: Volume2,
  },
  {
    title: 'Música / Spotify',
    examples: ['"toca música"', '"pausa"', '"próxima música"'],
    sample: 'toca música',
    icon: Music,
    spotify: true,
  },
  {
    title: 'Timers e Foco',
    examples: ['"timer de 10 minutos"', '"pomodoro"', '"modo foco"'],
    sample: 'timer 10 min',
    icon: Timer,
  },
  {
    title: 'Lembretes e Tarefas',
    examples: ['"me lembra de pagar boleto às 15h"', '"tarefa revisar relatório"'],
    sample: 'tarefa revisar metas de hoje',
    icon: Bell,
  },
  {
    title: 'Clima',
    examples: ['"bom dia"', 'widget de clima no hover'],
    sample: 'bom dia',
    icon: CloudSun,
  },
  {
    title: 'Cotações',
    examples: ['"dólar"', '"bitcoin"', '"cotações"'],
    sample: 'cotações',
    icon: DollarSign,
  },
  {
    title: 'Calculadora',
    examples: ['"quanto é 15% de 250?"', '"12 x 7 + 3"'],
    sample: '15% * 250',
    icon: Calculator,
  },
  {
    title: 'Tradutor',
    examples: ['"traduz hello world"', 'atalho Alt+T'],
    sample: 'traduz good morning friend',
    icon: Languages,
  },
  {
    title: 'Copiados & Notas',
    examples: ['"lê o que eu copiei"', '"anota comprar café"'],
    sample: 'anota testar widgets do hover',
    icon: StickyNote,
  },
  {
    title: 'Agentes CLI & Memória',
    examples: ['"lembra que prefiro tema escuro"', '"claude code ..."'],
    sample: 'lembra que gosto de respostas curtas',
    icon: Terminal,
  },
];

export function FunctionsView({
  accent,
  assistantName,
  shortcuts,
  routines,
  onAddShortcut,
  onDeleteShortcut,
  onAddRoutine,
  onDeleteRoutine,
  onRunRoutine,
  onRunCommand,
  onStatusFeedback,
}: FunctionsViewProps) {
  // Voice Function / Mode Builder state
  const [fnName, setFnName] = useState('');
  const [fnTrigger, setFnTrigger] = useState('');
  const [stepType, setStepType] = useState<RoutineStep['type']>('open');
  const [stepValue, setStepValue] = useState('');
  const [draftSteps, setDraftSteps] = useState<RoutineStep[]>([]);

  // Single shortcut state
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');

  const addDraftStep = (typeOverride?: RoutineStep['type'], valOverride?: string) => {
    const t = typeOverride || stepType;
    const v = (valOverride ?? stepValue).trim();
    if (!v) return;
    setDraftSteps((prev) => [
      ...prev,
      { id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, type: t, value: v },
    ]);
    if (valOverride === undefined) setStepValue('');
  };

  const handleCreateFunction = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = fnName.trim();
    const cleanTrigger = (fnTrigger.trim() || cleanName).toLowerCase();
    const stepsToSave =
      stepValue.trim().length > 0
        ? [
            ...draftSteps,
            { id: `st-${Date.now()}`, type: stepType, value: stepValue.trim() },
          ]
        : draftSteps;

    if (!cleanName || stepsToSave.length === 0) return;

    onAddRoutine({
      name: cleanName,
      triggerPhrase: cleanTrigger,
      steps: stepsToSave,
    });
    setFnName('');
    setFnTrigger('');
    setStepValue('');
    setDraftSteps([]);
    onStatusFeedback(`Função "${cleanName}" criada. Diga "${assistantName}, ${cleanTrigger}".`);
  };

  const handlePickFolder = async () => {
    const picked = await desktopBridge.pickFolder();
    if (picked) setTarget(picked);
  };

  const handlePickFile = async () => {
    const picked = await desktopBridge.pickFile();
    if (picked) {
      setTarget(picked);
      if (!name.trim()) {
        const base = picked.split(/[\\/]/).pop()?.replace(/\.(exe|lnk|bat|cmd|msi)$/i, '') || '';
        if (base) setName(base);
      }
    }
  };

  const handleSubmitShortcut = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanTarget = target.trim();
    if (!cleanName || !cleanTarget) return;
    onAddShortcut(cleanName, cleanTarget);
    setName('');
    setTarget('');
    onStatusFeedback(`Atalho "${cleanName}" ensinado ao ${assistantName}.`);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto pr-1">
      {/* 1. VOICE FUNCTIONS / MULTI-APP & SPOTIFY MODES */}
      <section className="bento-card space-y-3 rounded-2xl border border-hairline p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider ink-3">
              Funções por voz e modos
            </div>
            <div className="mt-0.5 text-sm font-bold ink-1">
              Dispare vários apps e uma música no Spotify com uma frase
            </div>
            <p className="mt-0.5 text-xs ink-3">
              Ex: diga{' '}
              <span className="font-medium ink-2">
                &quot;{assistantName}, é hora do trabalho&quot;
              </span>{' '}
              ou <span className="font-medium ink-2">&quot;vamos trabalhar&quot;</span> para abrir
              seus programas e iniciar sua playlist ou música.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FUNCTION_TEMPLATES.map((tpl) => {
              const alreadyAdded = routines.some(
                (r) => r.triggerPhrase.toLowerCase() === tpl.triggerPhrase.toLowerCase()
              );
              return (
                <button
                  key={tpl.name}
                  type="button"
                  disabled={alreadyAdded}
                  onClick={() => {
                    onAddRoutine({
                      name: tpl.name,
                      triggerPhrase: tpl.triggerPhrase,
                      steps: tpl.steps.map((s, i) => ({ ...s, id: `st-${Date.now()}-${i}` })),
                    });
                    onStatusFeedback(`Função "${tpl.name}" adicionada.`);
                  }}
                  className="novva-press rounded-lg border border-hairline surface-inset px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1 disabled:opacity-40"
                >
                  + {tpl.name}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleCreateFunction} className="space-y-2.5 rounded-xl border border-hairline surface-inset p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-medium ink-3">Nome da função</span>
              <input
                type="text"
                value={fnName}
                onChange={(e) => setFnName(e.target.value)}
                placeholder="Ex: Hora do Trabalho"
                className="mt-1 w-full rounded-xl border border-hairline surface-panel px-3 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium ink-3">
                Frase para falar (&quot;{assistantName}, ...&quot;)
              </span>
              <input
                type="text"
                value={fnTrigger}
                onChange={(e) => setFnTrigger(e.target.value)}
                placeholder="Ex: hora do trabalho"
                className="mt-1 w-full rounded-xl border border-hairline surface-panel px-3 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
              />
            </label>
          </div>

          {/* Step Composer */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {(['open', 'spotify', 'timer', 'command'] as RoutineStep['type'][]).map((t) => {
                const MetaIcon = STEP_TYPE_META[t].icon;
                const active = stepType === t;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStepType(t)}
                    className={cn(
                      'novva-press inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium',
                      active
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-panel ink-3 hover-ink-1'
                    )}
                  >
                    <MetaIcon className="size-3" />
                    {STEP_TYPE_META[t].label}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={stepValue}
                onChange={(e) => setStepValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && stepValue.trim()) {
                    e.preventDefault();
                    addDraftStep();
                  }
                }}
                placeholder={STEP_TYPE_META[stepType].placeholder}
                className="min-w-0 flex-1 rounded-xl border border-hairline surface-panel px-3 py-1.5 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addDraftStep()}
                disabled={!stepValue.trim()}
                className="novva-press inline-flex shrink-0 items-center gap-1 rounded-xl border border-hairline surface-raised px-3 py-1.5 text-xs font-semibold ink-1 hover:border-hairline-strong disabled:opacity-40"
              >
                <Plus className="size-3.5" />
                Ação
              </button>
            </div>

            {stepType === 'open' && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <span className="text-[11px] ink-4">Apps rápidos:</span>
                {QUICK_APP_CHIPS.map((chip) => (
                  <button
                    key={chip.value}
                    type="button"
                    onClick={() => addDraftStep('open', chip.value)}
                    className="novva-press rounded-lg border border-hairline surface-panel px-2 py-0.5 text-[11px] ink-2 hover:border-hairline-strong hover-ink-1"
                  >
                    + {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Added Draft Steps */}
          {draftSteps.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {draftSteps.map((st, idx) => {
                const Icon = STEP_TYPE_META[st.type]?.icon || Zap;
                return (
                  <span
                    key={st.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong surface-panel px-2 py-1 text-[11px] ink-1"
                  >
                    <span className="font-mono text-[10px] ink-4">{idx + 1}.</span>
                    <Icon
                      className={cn(
                        'size-3',
                        st.type === 'spotify' ? 'text-[#1DB954]' : accent.text
                      )}
                    />
                    <span className="max-w-[160px] truncate font-medium">{st.value}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSteps((prev) => prev.filter((item) => item.id !== st.id))
                      }
                      aria-label={`Remover passo ${st.value}`}
                      className="ink-4 hover:text-rose-400"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] ink-4">
              {draftSteps.length === 0
                ? 'Adicione pelo menos 1 ação acima.'
                : `${draftSteps.length} ação(ões) na sequência.`}
            </span>
            <button
              type="submit"
              disabled={!fnName.trim() || (draftSteps.length === 0 && !stepValue.trim())}
              className={cn(
                'novva-press inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-40',
                accent.bgSolid
              )}
            >
              <Plus className="size-3.5" />
              Salvar função
            </button>
          </div>
        </form>

        {/* Saved Voice Functions */}
        {routines.length > 0 && (
          <div className="space-y-1.5">
            {routines.map((rt) => (
              <div
                key={rt.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-bold ink-1">{rt.name}</span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-hairline surface-panel px-1.5 py-0.5 font-mono text-[11px] ink-3">
                      <Mic className="size-2.5" />
                      &quot;{rt.triggerPhrase}&quot;
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {rt.steps.map((st) => {
                      const Icon = STEP_TYPE_META[st.type]?.icon || Zap;
                      return (
                        <span
                          key={st.id}
                          className="inline-flex items-center gap-1 rounded-md border border-hairline surface-panel px-1.5 py-0.5 text-[11px] ink-2"
                        >
                          <Icon
                            className={cn(
                              'size-2.5',
                              st.type === 'spotify' ? 'text-[#1DB954]' : 'ink-3'
                            )}
                          />
                          {st.type === 'timer' ? `${st.value}m` : st.value}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRunRoutine(rt)}
                    className={cn(
                      'novva-press inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold',
                      accent.border,
                      accent.bgSoft,
                      accent.text
                    )}
                  >
                    <Play className="size-3 fill-current" />
                    Executar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRoutine(rt.id)}
                    aria-label={`Remover função ${rt.name}`}
                    className="flex size-7 items-center justify-center rounded-lg ink-4 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. ENSINAR A ABRIR COISAS */}
      <section className="bento-card space-y-3 rounded-2xl border border-hairline p-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider ink-3">
            Atalhos diretos
          </div>
          <div className="mt-0.5 text-sm font-bold ink-1">
            Ensinar o {assistantName} a abrir um app, site ou pasta
          </div>
          <p className="text-xs ink-3">
            Ex: &quot;Painel da TV&quot; → site, programa (.exe) ou pasta. Depois diga{' '}
            <span className="font-medium ink-2">&quot;abre o painel da TV&quot;</span>.
          </p>
        </div>

        <form onSubmit={handleSubmitShortcut} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome (ex: CorelDraw, Projeto...)"
            className="rounded-xl border border-hairline surface-inset px-3 py-2 text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none sm:col-span-4"
          />
          <div className="flex gap-1.5 sm:col-span-6">
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="Caminho da pasta, .exe ou https://..."
              className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-3 py-2 font-mono text-xs ink-1 placeholder:opacity-45 focus:border-hairline-strong focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handlePickFile()}
              title="Escolher programa (.exe)"
              aria-label="Escolher programa (.exe)"
              className="novva-press inline-flex shrink-0 items-center gap-1 rounded-xl border border-hairline surface-panel px-2.5 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <AppWindow className="size-3.5" />
              .exe
            </button>
            <button
              type="button"
              onClick={() => void handlePickFolder()}
              title="Escolher pasta"
              aria-label="Escolher pasta"
              className="novva-press inline-flex shrink-0 items-center gap-1 rounded-xl border border-hairline surface-panel px-2.5 text-xs ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <FolderOpen className="size-3.5" />
            </button>
          </div>
          <button
            type="submit"
            disabled={!name.trim() || !target.trim()}
            className={cn(
              'novva-press inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-40 sm:col-span-2',
              accent.bgSolid
            )}
          >
            <Plus className="size-3.5" />
            Salvar
          </button>
        </form>

        {shortcuts.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {shortcuts.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-3 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-hairline surface-panel ink-2">
                    <Sparkles className="size-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold ink-1">&quot;{item.name}&quot;</div>
                    <div className="truncate font-mono text-[11px] ink-4">{item.target}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await desktopBridge.openTarget(item.target);
                      onStatusFeedback(res.message);
                    }}
                    className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-panel px-2 py-1 text-[11px] font-semibold ink-2 hover-ink-1"
                  >
                    <Play className="size-2.5" />
                    Testar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteShortcut(item.id)}
                    aria-label={`Remover ${item.name}`}
                    className="flex size-7 items-center justify-center rounded-lg ink-4 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. O QUE ELE SABE FAZER — restrained monochrome hardware cards */}
      <section className="space-y-2.5 pb-2">
        <div className="flex items-center justify-between">
          <div className="text-[11px] font-bold uppercase tracking-wider ink-3">
            Comandos nativos
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] ink-4">
            <Clipboard className="size-3" />
            Clique para testar
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <button
                key={cap.title}
                type="button"
                onClick={() => onRunCommand(cap.sample)}
                className="bento-card novva-press flex items-start gap-3 rounded-2xl border border-hairline p-3 text-left hover:border-hairline-strong hover:bg-white/[0.03]"
              >
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-xl border border-hairline',
                    cap.spotify ? 'bg-[#1DB954]/15 text-[#1DB954] border-[#1DB954]/25' : 'surface-inset ink-2'
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold ink-1">{cap.title}</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed ink-3">
                    {cap.examples.join(', ')}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
