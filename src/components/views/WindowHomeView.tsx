import {
  Bell,
  Brain,
  CheckSquare,
  Cpu,
  LayoutGrid,
  MessageSquare,
  Mic,
  Palette,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { NovvaMascot } from '@/components/NovvaMascot';
import type {
  AssistantMood,
  NovvaSettings,
  TelemetrySnapshot,
  WindowSectionId,
} from '@/types/novva';

interface WindowHomeViewProps {
  accent: AccentTokens;
  settings: NovvaSettings;
  mood: AssistantMood;
  xp: number;
  telemetry: TelemetrySnapshot | null;
  openTasksCount: number;
  activeRemindersCount: number;
  routinesCount: number;
  shortcutsCount: number;
  listening: boolean;
  onNavigate: (section: WindowSectionId) => void;
  onToggleVoice: () => void;
  onRunSamplePrompt: (prompt: string) => void;
}

const TRY_SAYING = [
  'Toca música no Spotify',
  'Timer de 10 minutos para foco',
  'Me lembra de ligar pro cliente às 15h',
  'Como está meu PC?',
  'Abre o YouTube',
  'Bom dia',
];

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function WindowHomeView({
  accent,
  settings,
  mood,
  xp,
  telemetry,
  openTasksCount,
  activeRemindersCount,
  routinesCount,
  shortcutsCount,
  listening,
  onNavigate,
  onToggleVoice,
  onRunSamplePrompt,
}: WindowHomeViewProps) {
  const assistantName = settings.assistantName?.trim() || 'Novva';
  const userName = settings.userName?.trim() || 'Você';
  const level = Math.floor(xp / 50) + 1;
  const levelPct = (xp % 50) * 2;
  const enabledHoverCount = (settings.bar.hoverWidgets || []).filter((w) => w.enabled).length;

  const aiSummary = (() => {
    const ai = settings.ai;
    if (ai.provider === 'auto-free') {
      const count = [ai.groqApiKey, ai.geminiApiKey, ai.nvidiaApiKey].filter((k) => k?.trim()).length;
      return count > 0 ? `Automático grátis · ${count} IA(s)` : 'Automático grátis · adicione chave';
    }
    if (ai.provider === 'ollama') return `Ollama · ${ai.ollamaModel || 'local'}`;
    if (ai.provider === 'nvidia') return ai.nvidiaApiKey.trim() ? 'NVIDIA NIM · pronto' : 'NVIDIA · falta chave';
    if (ai.provider === 'gemini') return ai.geminiApiKey.trim() ? 'Gemini · conectado' : 'Gemini · falta chave';
    if (ai.provider === 'openai') return ai.openaiApiKey.trim() ? `OpenAI · ${ai.openaiModel}` : 'OpenAI · falta chave';
    return 'Modo local offline';
  })();

  const hasAiKey =
    settings.ai.provider === 'ollama' ||
    Boolean(
      settings.ai.groqApiKey?.trim() ||
        settings.ai.geminiApiKey?.trim() ||
        settings.ai.nvidiaApiKey?.trim() ||
        settings.ai.openaiApiKey?.trim()
    );

  const neutralIconBg = 'surface-inset border border-hairline ink-2';
  const cards: Array<{
    id: WindowSectionId;
    title: string;
    subtitle: string;
    icon: typeof Brain;
    iconBg: string;
    ok?: boolean;
  }> = [
    {
      id: 'brain',
      title: 'Cérebro (IA)',
      subtitle: aiSummary,
      icon: Brain,
      iconBg: neutralIconBg,
      ok: hasAiKey,
    },
    {
      id: 'voice',
      title: 'Voz',
      subtitle: settings.wakeWordEnabled
        ? `"Ei, ${assistantName}" ativo · Whisper`
        : settings.voiceReply
          ? 'Resposta falada ativa'
          : 'Botão de falar · Whisper',
      icon: Mic,
      iconBg: neutralIconBg,
      ok: true,
    },
    {
      id: 'notch',
      title: 'Entalho & Widgets',
      subtitle: settings.bar.hoverPreviewEnabled
        ? `Hover · ${enabledHoverCount} widget(s)`
        : `Formato ${settings.bar.shape}`,
      icon: LayoutGrid,
      iconBg: neutralIconBg,
      ok: settings.bar.hoverPreviewEnabled,
    },
    {
      id: 'connections',
      title: 'Conexões',
      subtitle: settings.calendarIcsUrl?.trim() ? 'Agenda e integrações' : 'WhatsApp · Webhooks · Agenda',
      icon: Bell,
      iconBg: neutralIconBg,
      ok: Boolean(settings.calendarIcsUrl?.trim() || settings.todoistToken?.trim()),
    },
    {
      id: 'personalize',
      title: 'Visual',
      subtitle: `Cores, visor e acessórios do ${assistantName}`,
      icon: Palette,
      iconBg: neutralIconBg,
    },
    {
      id: 'tasks',
      title: 'Tarefas',
      subtitle: `${openTasksCount} aberta(s) · ${activeRemindersCount} lembrete(s)`,
      icon: CheckSquare,
      iconBg: neutralIconBg,
    },
    {
      id: 'system',
      title: 'Meu PC',
      subtitle: telemetry
        ? `CPU ${telemetry.cpu}% · RAM ${telemetry.ramUsedGB}G · Nota ${telemetry.score}`
        : 'Verificar saúde e áudio por app',
      icon: Cpu,
      iconBg: neutralIconBg,
      ok: Boolean(telemetry && telemetry.score >= 70),
    },
    {
      id: 'functions',
      title: 'Funções',
      subtitle:
        shortcutsCount + routinesCount > 0
          ? `${routinesCount} modo(s) · ${shortcutsCount} atalho(s)`
          : 'Modos por voz, apps e Spotify',
      icon: Wrench,
      iconBg: neutralIconBg,
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto pr-1">
      {/* Reference-style Greeting Hero Card */}
      <section
        aria-label="Boas-vindas"
        className="bento-card relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-2xl border border-hairline p-5"
      >
        <div className="relative flex min-w-0 items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('personalize')}
            title="Personalizar mascote"
            className="novva-press flex size-20 shrink-0 items-center justify-center rounded-2xl border border-hairline surface-inset shadow-inner hover:border-hairline-strong"
          >
            <NovvaMascot mood={mood} config={settings.mascot} size={62} />
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-2xl font-extrabold tracking-tight ink-1">
              {getGreeting()}, {userName}!
            </h2>
            <p className="mt-0.5 text-xs ink-3">
              Passe o mouse no topo para ver seus widgets, clique na barra para o painel ou fale{' '}
              <span className="font-medium ink-2">&quot;Ei, {assistantName}&quot;</span>.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleVoice}
                className={cn(
                  'novva-press focus-ring inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm',
                  accent.bgSolid
                )}
              >
                <Mic className="size-3.5" />
                {listening ? 'Ouvindo agora...' : `Falar com ${assistantName}`}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="novva-press focus-ring inline-flex items-center gap-1.5 rounded-xl border border-hairline surface-inset px-3.5 py-2 text-xs font-semibold ink-1 hover:border-hairline-strong"
              >
                <MessageSquare className="size-3.5 ink-3" />
                Conversar
              </button>
              <button
                type="button"
                onClick={() => onNavigate('notch')}
                className="novva-press focus-ring inline-flex items-center gap-1.5 rounded-xl border border-hairline surface-inset px-3 py-2 text-xs font-medium ink-2 hover:border-hairline-strong hover-ink-1"
              >
                <Sparkles className={cn('size-3.5', accent.text)} />
                Widgets do hover
              </button>
            </div>
          </div>
        </div>

        {/* XP / Level Badge like reference video */}
        <div className="relative w-36 shrink-0 rounded-xl border border-hairline surface-inset px-3 py-2.5">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-xs font-bold text-amber-300">Nível {level}</span>
            <span className="font-mono text-[10px] ink-3 tabular-nums">{xp} XP</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-track">
            <div
              className="h-full rounded-full bg-amber-400 transition-[width] duration-300"
              style={{ width: `${Math.max(6, levelPct)}%` }}
            />
          </div>
        </div>
      </section>

      {/* 4x2 Quick Settings Grid like reference video */}
      <section aria-label="Atalhos de configuração">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="bento-card novva-press focus-ring group relative flex flex-col items-start justify-between gap-3 rounded-2xl border border-hairline p-3.5 text-left hover:border-hairline-strong hover:bg-white/[0.03]"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <span
                    className={cn(
                      'flex size-9 items-center justify-center rounded-xl transition-transform group-hover:scale-105',
                      card.iconBg
                    )}
                  >
                    <Icon className="size-4.5" />
                  </span>
                  {card.ok !== undefined && (
                    <span
                      className={cn(
                        'size-2 rounded-full',
                        card.ok ? accent.dot : 'bg-white/15'
                      )}
                    />
                  )}
                </div>

                <div className="w-full min-w-0">
                  <div className="truncate font-display text-sm font-bold ink-1">
                    {card.title}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] ink-3">{card.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* "EXPERIMENTE DIZER" chips exactly like the reference */}
      <section aria-label="Experimente dizer" className="space-y-2 pb-2">
        <div className="text-[10px] font-semibold uppercase tracking-widest ink-4">
          Experimente dizer
        </div>
        <div className="flex flex-wrap gap-2">
          {TRY_SAYING.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onRunSamplePrompt(phrase)}
              className="novva-press focus-ring rounded-xl border border-hairline surface-inset px-3 py-1.5 text-xs font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              &quot;{phrase}&quot;
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
