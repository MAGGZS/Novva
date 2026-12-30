import { useCallback, useEffect, useState } from 'react';
import { Gamepad2, RefreshCw, RotateCcw, ShieldCheck, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type {
  AudioSession,
  DeepOptimizeResult,
  GameModeProResult,
  PowerPlanId,
  ProcessInfo,
  TelemetrySnapshot,
  WindowsTweakId,
  WindowsTweaksState,
} from '@/types/novva';
import { Sparkline } from '@/components/Sparkline';
import {
  ConfirmDialog,
  PrecisionSlider,
  SectionLabel,
  SegmentedControl,
  ToggleSwitch,
} from '@/components/ui/Primitives';
import { desktopBridge } from '@/lib/desktopBridge';

interface SystemViewProps {
  accent: AccentTokens;
  telemetry: TelemetrySnapshot | null;
  cpuHistory: number[];
  ramHistory: number[];
  gameModeActive: boolean;
  onToggleGameMode: (active: boolean) => void;
  onRefresh: () => void;
  onStatusFeedback: (message: string) => void;
}

const TWEAKS: Array<{ id: WindowsTweakId; title: string; detail: string }> = [
  { id: 'game-mode', title: 'Modo Jogo do Windows', detail: 'Prioriza o app em foco' },
  { id: 'mouse-raw', title: 'Mouse sem aceleração', detail: 'Curva linear no ponteiro' },
  { id: 'no-start-ads', title: 'Menos anúncios no Iniciar', detail: 'Oculta sugestões promocionais' },
  { id: 'no-transparency', title: 'Reduzir transparência', detail: 'Menor carga gráfica' },
];

export function SystemView({
  accent,
  telemetry,
  cpuHistory,
  ramHistory,
  gameModeActive,
  onToggleGameMode,
  onRefresh,
  onStatusFeedback,
}: SystemViewProps) {
  const [rightPane, setRightPane] = useState<'audio' | 'game'>('audio');
  const [tempScan, setTempScan] = useState<{ mb: number; filesCount: number } | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [processToKill, setProcessToKill] = useState<ProcessInfo | null>(null);
  const [confirmCleanOpen, setConfirmCleanOpen] = useState(false);
  const [confirmDeepOpen, setConfirmDeepOpen] = useState(false);
  const [deepRunning, setDeepRunning] = useState(false);
  const [deepReport, setDeepReport] = useState<DeepOptimizeResult | null>(null);
  const [gameProReport, setGameProReport] = useState<GameModeProResult | null>(null);
  const [togglingGame, setTogglingGame] = useState(false);

  const [audioSessions, setAudioSessions] = useState<AudioSession[]>([]);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [powerPlan, setPowerPlan] = useState<PowerPlanId>('balanced');
  const [tweaks, setTweaks] = useState<WindowsTweaksState>({
    'game-mode': false,
    'mouse-raw': false,
    'no-start-ads': false,
    'no-transparency': false,
  });

  const loadAudio = useCallback(async () => {
    setLoadingAudio(true);
    const list = await desktopBridge.getAudioSessions();
    setAudioSessions(list);
    setLoadingAudio(false);
  }, []);

  useEffect(() => {
    void desktopBridge.scanTemp().then((res) => {
      if (res.ok) setTempScan({ mb: res.mb, filesCount: res.filesCount });
    });
    void desktopBridge.getPowerPlan().then((p) => setPowerPlan(p.active));
    void desktopBridge.getWindowsTweaks().then((tw) => setTweaks(tw));
    void loadAudio();
  }, [loadAudio]);

  const handleConfirmKill = async () => {
    if (!processToKill) return;
    const target = processToKill;
    setProcessToKill(null);
    const res = await desktopBridge.killProcess(target.pid);
    onStatusFeedback(res.message);
    onRefresh();
  };

  const handleConfirmClean = async () => {
    setConfirmCleanOpen(false);
    setCleaning(true);
    const res = await desktopBridge.cleanTemp();
    setCleaning(false);
    if (res.ok) {
      setTempScan({ mb: 0, filesCount: 0 });
      onStatusFeedback(`${res.mb} MB liberados (${res.filesRemoved} arquivos).`);
    } else {
      onStatusFeedback('Sem acesso à pasta temporária.');
    }
  };

  const handleConfirmDeepOptimize = async () => {
    setConfirmDeepOpen(false);
    setDeepRunning(true);
    const res = await desktopBridge.runDeepOptimize();
    setDeepRunning(false);
    setDeepReport(res);
    setTempScan({ mb: 0, filesCount: 0 });
    void desktopBridge.getWindowsTweaks().then(setTweaks);
    onRefresh();
    onStatusFeedback(res.message);
  };

  const handleProMaxToggle = async (nextActive: boolean) => {
    setTogglingGame(true);
    const res = await desktopBridge.toggleGameModePro(nextActive);
    setTogglingGame(false);
    setGameProReport(res);
    setPowerPlan(res.after.powerPlan);
    void desktopBridge.getWindowsTweaks().then(setTweaks);
    onToggleGameMode(nextActive);
    onRefresh();
  };

  const handleVolumeChange = async (session: AudioSession, volume: number) => {
    setAudioSessions((prev) =>
      prev.map((s) => (s.name === session.name ? { ...s, volume } : s))
    );
    await desktopBridge.setAppVolume(session.name, volume);
  };

  const handleMuteToggle = async (session: AudioSession) => {
    const nextMuted = !session.muted;
    setAudioSessions((prev) =>
      prev.map((s) => (s.name === session.name ? { ...s, muted: nextMuted } : s))
    );
    const res = await desktopBridge.setAppVolume(session.name, undefined, nextMuted);
    onStatusFeedback(res.message);
  };

  const handlePowerSelect = async (plan: PowerPlanId) => {
    setPowerPlan(plan);
    const res = await desktopBridge.setPowerPlan(plan);
    onStatusFeedback(res.message);
  };

  const handleTweakToggle = async (id: WindowsTweakId, next: boolean) => {
    setTweaks((prev) => ({ ...prev, [id]: next }));
    const res = await desktopBridge.setWindowsTweak(id, next);
    onStatusFeedback(res.message);
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-12 sm:overflow-hidden">
      {/* Left workbench: Live metrics + Processes + Temp cleanup Bento stack */}
      <div className="flex min-h-0 flex-col gap-2.5 sm:col-span-7">
        {/* Live Metrics + Sparklines Bento Card */}
        <section
          aria-label="Métricas em tempo real"
          className="bento-card grid shrink-0 grid-cols-3 gap-2 rounded-2xl border border-hairline p-2.5"
        >
          <div className="flex flex-col justify-between rounded-xl border border-hairline surface-inset p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">Saúde</span>
              <span className={cn('size-1.5 rounded-full', accent.dot)} />
            </div>
            <div className={cn('mt-1 font-mono text-2xl font-bold leading-none tabular-nums', accent.text)}>
              {telemetry?.score ?? '--'}
            </div>
            <div className="mt-1.5 truncate font-mono text-[10px] ink-3">
              {telemetry?.gpu?.tempC ? `GPU ${telemetry.gpu.tempC}°C` : telemetry?.hostname || 'Local'}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-hairline surface-inset p-2.5">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">CPU</span>
              <span className="font-mono text-xs font-bold ink-1 tabular-nums">
                {telemetry ? `${telemetry.cpu}%` : '--'}
              </span>
            </div>
            <div className="mt-1.5">
              <Sparkline values={cpuHistory} stroke={accent.stroke} height={34} />
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-hairline surface-inset p-2.5">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider ink-3">RAM</span>
              <span className="font-mono text-xs font-bold ink-1 tabular-nums">
                {telemetry ? `${telemetry.ramUsedGB}/${telemetry.ramTotalGB}G` : '--'}
              </span>
            </div>
            <div className="mt-1.5">
              <Sparkline values={ramHistory} stroke="#71717c" height={34} />
            </div>
          </div>
        </section>

        {/* Processes Bento Card */}
        <section
          aria-label="Processos por memória"
          className="bento-card flex min-h-0 flex-1 flex-col rounded-2xl border border-hairline p-3"
        >
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SectionLabel>Processos por memória</SectionLabel>
              <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
                {telemetry?.processes.length ?? 0}
              </span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Atualizar processos"
              className="novva-press focus-ring flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1"
            >
              <RefreshCw className="size-3" />
            </button>
          </div>

          <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
            {(telemetry?.processes || []).map((proc) => (
              <div
                key={proc.pid}
                className="group flex items-center justify-between gap-2 rounded-xl border border-transparent px-2 py-1.5 text-xs hover:border-hairline hover:bg-white/[0.03]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium ink-1">{proc.name}</span>
                  <span className="rounded border border-hairline surface-inset px-1 py-0.5 font-mono text-[9px] ink-4 tabular-nums">
                    {proc.pid}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-[11px] font-medium ink-2 tabular-nums">
                    {proc.memMB} MB
                  </span>
                  <button
                    type="button"
                    onClick={() => setProcessToKill(proc)}
                    aria-label={`Encerrar ${proc.name}`}
                    className="novva-press flex size-6 items-center justify-center rounded-lg border border-transparent ink-4 hover:border-rose-500/30 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Safe Temp Cleanup + Deep Optimize Bento Strip */}
        <section
          aria-label="Limpeza e otimização"
          className="bento-card shrink-0 space-y-1.5 rounded-2xl border border-hairline px-3 py-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-[11px] font-semibold ink-2">Temporários</span>
              <span className="rounded-md border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] ink-2 tabular-nums">
                {tempScan ? `${tempScan.mb} MB` : '...'}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={cleaning || !tempScan || tempScan.filesCount === 0}
                onClick={() => setConfirmCleanOpen(true)}
                className="novva-press focus-ring inline-flex items-center gap-1 rounded-xl border border-hairline surface-inset px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1 disabled:opacity-40"
              >
                <Trash2 className="size-3" />
                {cleaning ? '...' : 'Limpar'}
              </button>
              <button
                type="button"
                disabled={deepRunning}
                onClick={() => setConfirmDeepOpen(true)}
                className={cn(
                  'novva-press focus-ring inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold shadow-xs disabled:opacity-40',
                  accent.bgSolid
                )}
              >
                <ShieldCheck className="size-3" />
                {deepRunning ? 'Otimizando...' : 'Otimização profunda'}
              </button>
            </div>
          </div>
          {deepReport && (
            <div className="truncate rounded-lg border border-hairline surface-inset px-2 py-1 font-mono text-[10px] ink-3 tabular-nums">
              {deepReport.tempFreedMB} MB · RAM {deepReport.beforeRamPercent}% → {deepReport.afterRamPercent}% ·{' '}
              {deepReport.restorePointCreated ? 'Restauração OK' : 'Sem ponto admin'}
            </div>
          )}
        </section>
      </div>

      {/* Right workbench Bento Card: Per-App Audio OR Game/Tweaks */}
      <section
        aria-label="Áudio por app e modo game"
        className="bento-card flex min-h-0 flex-col gap-3 rounded-2xl border border-hairline p-3 sm:col-span-5"
      >
        <div className="flex shrink-0 items-center justify-between gap-2">
          <SegmentedControl
            layoutGroupId="system-right-tab"
            size="xs"
            value={rightPane}
            onChange={setRightPane}
            options={[
              { id: 'audio', label: 'Áudio por app' },
              { id: 'game', label: 'Game e Windows' },
            ]}
          />
          {rightPane === 'audio' ? (
            <button
              type="button"
              onClick={() => void loadAudio()}
              aria-label="Atualizar mixer"
              className="novva-press focus-ring flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1"
            >
              <RefreshCw className={cn('size-3', loadingAudio && 'animate-spin')} />
            </button>
          ) : (
            <button
              type="button"
              disabled={togglingGame}
              onClick={() => void handleProMaxToggle(!gameModeActive)}
              className={cn(
                'novva-press focus-ring inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40',
                gameModeActive
                  ? accent.bgSolid
                  : 'border border-hairline surface-inset ink-2 hover:border-hairline-strong hover-ink-1'
              )}
            >
              <Gamepad2 className="size-3" />
              {togglingGame ? '...' : gameModeActive ? 'Pro Max ON' : 'Pro Max'}
            </button>
          )}
        </div>

        {rightPane === 'audio' ? (
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {audioSessions.length === 0 ? (
              <div className="flex h-full min-h-[120px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-5 text-center">
                <Volume2 className="size-5 ink-4" />
                <p className="mt-1.5 text-xs font-medium ink-2">Nenhum áudio ativo</p>
                <p className="mt-0.5 text-[11px] ink-4 text-pretty">
                  Abra Spotify, Chrome ou Discord e clique em atualizar.
                </p>
              </div>
            ) : (
              audioSessions.map((session) => (
                <div
                  key={`${session.name}-${session.pid}`}
                  className="flex items-center gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() => void handleMuteToggle(session)}
                    aria-label={session.muted ? `Reativar ${session.name}` : `Silenciar ${session.name}`}
                    className={cn(
                      'novva-press flex size-6 shrink-0 items-center justify-center rounded-lg',
                      session.muted ? 'bg-rose-500/15 text-rose-400' : 'ink-3 hover:bg-white/5 hover-ink-1'
                    )}
                  >
                    {session.muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                  </button>
                  <span className="w-20 shrink-0 truncate text-xs font-medium ink-1">{session.name}</span>
                  <PrecisionSlider
                    value={session.volume}
                    disabled={session.muted}
                    accent={accent}
                    ariaLabel={`Volume de ${session.name}`}
                    onChange={(v) => void handleVolumeChange(session, v)}
                  />
                  <span className="w-8 shrink-0 text-right font-mono text-[11px] ink-3 tabular-nums">
                    {session.muted ? '0%' : `${session.volume}%`}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
            {gameProReport && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-3 py-2 text-[11px]">
                <div className="font-mono tabular-nums">
                  <div className="ink-3">
                    CPU {gameProReport.before.cpu}% →{' '}
                    <span className={accent.text}>{gameProReport.after.cpu}%</span>
                  </div>
                  <div className="ink-3">
                    RAM {gameProReport.before.ramPercent}% →{' '}
                    <span className={accent.text}>{gameProReport.after.ramPercent}%</span>
                  </div>
                </div>
                {gameProReport.canUndo && gameModeActive && (
                  <button
                    type="button"
                    disabled={togglingGame}
                    onClick={() => void handleProMaxToggle(false)}
                    className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-panel px-2 py-1 text-[10px] font-medium ink-2 hover-ink-1"
                  >
                    <RotateCcw className="size-3" />
                    Desfazer
                  </button>
                )}
              </div>
            )}

            <div className="rounded-xl border border-hairline surface-inset p-2.5">
              <SectionLabel className="mb-2">Plano de energia</SectionLabel>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { id: 'power-saver' as const, label: 'Economia' },
                  { id: 'balanced' as const, label: 'Equilibrado' },
                  { id: 'high-performance' as const, label: 'Máximo' },
                ].map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => void handlePowerSelect(plan.id)}
                    className={cn(
                      'novva-press focus-ring rounded-lg border py-1.5 text-[11px] font-semibold',
                      powerPlan === plan.id
                        ? cn('border-transparent', accent.bgSolid)
                        : 'border-hairline surface-panel ink-2 hover:border-hairline-strong hover-ink-1'
                    )}
                  >
                    {plan.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-hairline rounded-xl border border-hairline surface-inset px-2.5 py-1">
              {TWEAKS.map((tw) => (
                <ToggleSwitch
                  key={tw.id}
                  label={tw.title}
                  detail={tw.detail}
                  checked={tweaks[tw.id]}
                  accent={accent}
                  onCheckedChange={(v) => void handleTweakToggle(tw.id, v)}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(processToKill)}
        onOpenChange={(open) => !open && setProcessToKill(null)}
        title={`Encerrar ${processToKill?.name || ''}?`}
        description={`PID ${processToKill?.pid} (${processToKill?.memMB} MB) será fechado agora. Alterações não salvas nele serão perdidas.`}
        confirmLabel="Encerrar"
        destructive
        accent={accent}
        onConfirm={() => void handleConfirmKill()}
      />

      <ConfirmDialog
        open={confirmCleanOpen}
        onOpenChange={setConfirmCleanOpen}
        title="Limpar arquivos temporários?"
        description={`Remove ${tempScan?.filesCount ?? 0} arquivos antigos (${tempScan?.mb ?? 0} MB) de %TEMP%. Arquivos em uso são mantidos.`}
        confirmLabel="Limpar"
        accent={accent}
        onConfirm={() => void handleConfirmClean()}
      />

      <ConfirmDialog
        open={confirmDeepOpen}
        onOpenChange={setConfirmDeepOpen}
        title="Executar Otimização Profunda?"
        description="Cria um Ponto de Restauração do Windows (quando permitido), limpa %TEMP% e reduz anúncios e dicas em segundo plano no registro do usuário."
        confirmLabel="Otimizar agora"
        accent={accent}
        onConfirm={() => void handleConfirmDeepOptimize()}
      />
    </div>
  );
}
