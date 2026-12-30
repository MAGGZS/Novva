import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Clipboard,
  Copy,
  Download,
  FilePlus2,
  Folder,
  FolderKanban,
  Gamepad2,
  Headphones,
  Image as ImageIcon,
  Languages,
  Link2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Video,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type {
  CaptureSource,
  CliRunStatus,
  CodingCliId,
  CodingCliStatus,
  DesktopOrganizePreview,
} from '@/types/novva';
import { ConfirmDialog, PrecisionSlider, SectionLabel } from '@/components/ui/Primitives';
import { MiniGames } from '@/components/MiniGames';
import { desktopBridge, isDesktopRuntime } from '@/lib/desktopBridge';
import { translateText } from '@/lib/agentEngine';
import { startVoiceCapture } from '@/lib/voice';

interface StudioViewProps {
  accent: AccentTokens;
  translateSeed: string;
  downloadSeed?: string;
  cliSeed?: { cli: CodingCliId; prompt: string; nonce: number } | null;
  recording: boolean;
  recordingSeconds: number;
  snakeBest: number;
  reflexBestMs: number | null;
  onSnakeBest: (score: number) => void;
  onReflexBest: (ms: number) => void;
  onStartRecording: (opts: {
    sourceId?: string;
    fps: 30 | 60;
    includeMic: boolean;
    hideBar: boolean;
  }) => void;
  onStopRecording: () => void;
  onCliStatusChange?: (status: CliRunStatus | null) => void;
  onAskAiFromMeeting?: (prompt: string) => void;
  onStatusFeedback: (msg: string) => void;
}

type StudioTool =
  | 'translate'
  | 'cli'
  | 'meeting'
  | 'record'
  | 'download'
  | 'image'
  | 'pdf'
  | 'desktop'
  | 'games';

const TOOL_RAIL: Array<{ id: StudioTool; label: string; icon: typeof Languages }> = [
  { id: 'translate', label: 'Tradutor', icon: Languages },
  { id: 'cli', label: 'Agentes CLI', icon: Terminal },
  { id: 'meeting', label: 'Reunião IA', icon: Headphones },
  { id: 'record', label: 'Gravar tela', icon: Video },
  { id: 'download', label: 'Baixar mídia', icon: Link2 },
  { id: 'image', label: 'Imagens', icon: ImageIcon },
  { id: 'pdf', label: 'Unir PDFs', icon: FilePlus2 },
  { id: 'desktop', label: 'Organizar PC', icon: FolderKanban },
  { id: 'games', label: 'Pausa', icon: Gamepad2 },
];

function fmtDur(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StudioView({
  accent,
  translateSeed,
  downloadSeed,
  cliSeed,
  recording,
  recordingSeconds,
  snakeBest,
  reflexBestMs,
  onSnakeBest,
  onReflexBest,
  onStartRecording,
  onStopRecording,
  onCliStatusChange,
  onAskAiFromMeeting,
  onStatusFeedback,
}: StudioViewProps) {
  const isDesktop = isDesktopRuntime();
  const [activeTool, setActiveTool] = useState<StudioTool>('translate');

  // Translator
  const [sourceText, setSourceText] = useState('');
  const [translated, setTranslated] = useState('');
  const [direction, setDirection] = useState<'en-pt' | 'pt-en'>('en-pt');
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    if (!translateSeed) return;
    setActiveTool('translate');
    setSourceText(translateSeed);
  }, [translateSeed]);

  // Recorder
  const [sources, setSources] = useState<CaptureSource[]>([]);
  const [selectedSource, setSelectedSource] = useState('');
  const [fps, setFps] = useState<30 | 60>(30);
  const [includeMic, setIncludeMic] = useState(true);
  const [hideBar, setHideBar] = useState(true);

  useEffect(() => {
    if (activeTool === 'record' && isDesktop) {
      void desktopBridge.getCaptureSources().then((list) => {
        setSources(list);
        if (list[0] && !selectedSource) setSelectedSource(list[0].id);
      });
    }
  }, [activeTool, isDesktop, selectedSource]);

  // Media downloader (YouTube / Instagram via yt-dlp)
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaMode, setMediaMode] = useState<'video' | 'audio'>('video');
  const [downloadingMedia, setDownloadingMedia] = useState(false);
  const [mediaResultMsg, setMediaResultMsg] = useState('');

  useEffect(() => {
    if (!downloadSeed) return;
    setActiveTool('download');
    setMediaUrl(downloadSeed);
  }, [downloadSeed]);

  // Coding CLI Bridge (Claude Code / Codex / Gemini CLI)
  const [cliList, setCliList] = useState<CodingCliStatus[]>([]);
  const [selectedCli, setSelectedCli] = useState<CodingCliId>('claude');
  const [cliCwd, setCliCwd] = useState('');
  const [cliPrompt, setCliPrompt] = useState('');
  const [cliRunning, setCliRunning] = useState(false);
  const [cliOutput, setCliOutput] = useState('');

  // Silent Meeting Copilot (live local transcription + AI suggestions, zero bots)
  const [meetingActive, setMeetingActive] = useState(false);
  const [meetingNotes, setMeetingNotes] = useState<Array<{ time: string; text: string }>>([]);
  const stopMeetingRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopMeetingRef.current?.();
      stopMeetingRef.current = null;
    };
  }, []);

  const toggleMeetingCapture = () => {
    if (meetingActive) {
      stopMeetingRef.current?.();
      stopMeetingRef.current = null;
      setMeetingActive(false);
      onStatusFeedback('Escuta de reunião pausada.');
      return;
    }
    setMeetingActive(true);
    onStatusFeedback('Copiloto de reunião escutando localmente (sem bot na call).');
    stopMeetingRef.current = startVoiceCapture({
      continuous: true,
      onFinal: (text) => {
        const clean = text.trim();
        if (!clean) return;
        const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        setMeetingNotes((prev) => [...prev.slice(-30), { time, text: clean }]);
      },
      onError: () => {
        // stay resilient in continuous mode
      },
    });
  };

  useEffect(() => {
    void desktopBridge.detectCodingClis().then((list) => {
      setCliList(list);
      const firstInstalled = list.find((c) => c.installed);
      if (firstInstalled) setSelectedCli(firstInstalled.id);
    });
    return desktopBridge.onCodingCliEvent((ev) => {
      if (ev.type === 'stdout' || ev.type === 'stderr') {
        setCliOutput((prev) => (prev + ev.text).slice(-12000));
      } else if (ev.type === 'error') {
        setCliRunning(false);
        onCliStatusChange?.(null);
        setCliOutput((prev) => `${prev}\n[erro] ${ev.text}`);
      } else if (ev.type === 'done') {
        setCliRunning(false);
        onCliStatusChange?.(null);
        onStatusFeedback(`${ev.cli.toUpperCase()} concluiu (código ${ev.code ?? 0}).`);
      }
    });
  }, [onCliStatusChange, onStatusFeedback]);

  const runCliCommand = useCallback(
    async (cli: CodingCliId, promptText: string) => {
      const clean = promptText.trim();
      if (!clean) return;
      setCliRunning(true);
      onCliStatusChange?.({ running: true, cli, prompt: clean, startedAt: Date.now() });
      setCliOutput(`$ ${cli} "${clean}"\n`);
      const res = await desktopBridge.runCodingCli({
        cli,
        prompt: clean,
        cwd: cliCwd || undefined,
      });
      if (!res.ok) {
        setCliRunning(false);
        onCliStatusChange?.(null);
        setCliOutput((prev) => `${prev}\n${res.message}`);
        onStatusFeedback(res.message);
      }
    },
    [cliCwd, onCliStatusChange, onStatusFeedback]
  );

  useEffect(() => {
    if (!cliSeed) return;
    setActiveTool('cli');
    setSelectedCli(cliSeed.cli);
    if (cliSeed.prompt) {
      setCliPrompt(cliSeed.prompt);
      void runCliCommand(cliSeed.cli, cliSeed.prompt);
    }
  }, [cliSeed, runCliCommand]);

  // Desktop organizer
  const [desktopPreview, setDesktopPreview] = useState<DesktopOrganizePreview | null>(null);
  const [confirmOrganize, setConfirmOrganize] = useState(false);

  const loadDesktopScan = useCallback(async () => {
    setDesktopPreview(await desktopBridge.scanDesktop());
  }, []);

  useEffect(() => {
    if (activeTool === 'desktop') {
      void loadDesktopScan();
    }
  }, [activeTool, loadDesktopScan]);

  // Image converter
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgFormat, setImgFormat] = useState<'image/webp' | 'image/jpeg' | 'image/png'>('image/webp');
  const [imgQuality, setImgQuality] = useState(82);
  const [imgMaxWidth, setImgMaxWidth] = useState(1920);
  const [imgResult, setImgResult] = useState<{
    url: string;
    beforeKB: number;
    afterKB: number;
    filename: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (imgResult?.url) URL.revokeObjectURL(imgResult.url);
    };
  }, [imgResult]);

  // PDF merger
  const [pdfFiles, setPdfFiles] = useState<File[]>([]);
  const [mergingPdf, setMergingPdf] = useState(false);

  const handleTranslate = async (override?: string) => {
    const query = (override ?? sourceText).trim();
    if (!query) return;
    setTranslating(true);
    const [from, to] = direction === 'en-pt' ? ['en', 'pt'] : ['pt', 'en'];
    setTranslated(await translateText(query, from, to));
    setTranslating(false);
  };

  const handlePasteTranslate = async () => {
    const clip = await desktopBridge.getClipboard();
    if (!clip.trim()) {
      onStatusFeedback('Área de transferência vazia.');
      return;
    }
    setSourceText(clip.trim());
    void handleTranslate(clip.trim());
  };

  const handleDownloadMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaUrl.trim()) return;
    setDownloadingMedia(true);
    setMediaResultMsg('Baixando...');
    const res = await desktopBridge.downloadMedia(mediaUrl.trim(), mediaMode);
    setDownloadingMedia(false);
    setMediaResultMsg(res.message);
    onStatusFeedback(res.message);
    if (res.ok) setMediaUrl('');
  };

  const handleProcessImage = async () => {
    if (!imgFile) return;
    const bitmap = await createImageBitmap(imgFile);
    const scale = imgMaxWidth > 0 && bitmap.width > imgMaxWidth ? imgMaxWidth / bitmap.width : 1;
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), imgFormat, imgQuality / 100)
    );
    if (!blob) return;

    if (imgResult?.url) URL.revokeObjectURL(imgResult.url);
    const ext = imgFormat === 'image/webp' ? 'webp' : imgFormat === 'image/jpeg' ? 'jpg' : 'png';
    const baseName = imgFile.name.replace(/\.[^.]+$/, '');
    const beforeKB = Math.max(1, Math.round(imgFile.size / 1024));
    const afterKB = Math.max(1, Math.round(blob.size / 1024));
    setImgResult({
      url: URL.createObjectURL(blob),
      beforeKB,
      afterKB,
      filename: `${baseName}-novva.${ext}`,
    });
    onStatusFeedback(`Convertida: ${beforeKB} KB → ${afterKB} KB.`);
  };

  const handleMergePdfs = async () => {
    if (pdfFiles.length < 2) return;
    setMergingPdf(true);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const merged = await PDFDocument.create();
      for (const file of pdfFiles) {
        const doc = await PDFDocument.load(await file.arrayBuffer());
        const pages = await merged.copyPages(doc, doc.getPageIndices());
        for (const page of pages) merged.addPage(page);
      }
      const outBytes = await merged.save();
      const copy = new Uint8Array(outBytes);
      const url = URL.createObjectURL(new Blob([copy], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `novva-unido-${Date.now()}.pdf`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onStatusFeedback(`${pdfFiles.length} PDFs unidos.`);
    } catch {
      onStatusFeedback('Falha ao ler um dos PDFs.');
    } finally {
      setMergingPdf(false);
    }
  };

  const movePdf = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pdfFiles.length) return;
    setPdfFiles((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-2.5 sm:grid-cols-[148px_1fr]">
      {/* Bento left tool rail */}
      <nav
        aria-label="Ferramentas do Estúdio"
        className="bento-card flex shrink-0 flex-row gap-1 overflow-x-auto rounded-2xl border border-hairline p-2 sm:flex-col sm:overflow-y-auto"
      >
        {TOOL_RAIL.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveTool(tool.id)}
              className={cn(
                'novva-press focus-ring flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium',
                active
                  ? cn('border shadow-xs', accent.border, accent.bgSoft, accent.text)
                  : 'border border-transparent ink-3 hover:bg-white/[0.04] hover-ink-1'
              )}
            >
              <Icon className={cn('size-3.5 shrink-0', active ? accent.text : 'ink-3')} />
              <span className="truncate">{tool.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Focused single-tool Bento stage */}
      <section
        aria-label="Área da ferramenta"
        className="bento-card flex min-h-0 flex-col rounded-2xl border border-hairline p-3.5"
      >
        {activeTool === 'translate' && (
          <div className="flex h-full flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between">
              <SectionLabel>Tradutor (Alt+T)</SectionLabel>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDirection((d) => (d === 'en-pt' ? 'pt-en' : 'en-pt'))}
                  className="novva-press inline-flex items-center gap-1 rounded-md border border-hairline surface-inset px-2 py-0.5 font-mono text-[11px] ink-2 hover-ink-1"
                >
                  {direction === 'en-pt' ? 'EN → PT' : 'PT → EN'}
                  <ArrowLeftRight className="size-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void handlePasteTranslate()}
                  aria-label="Colar e traduzir"
                  className="novva-press flex size-6 items-center justify-center rounded-md border border-hairline surface-inset ink-3 hover-ink-1"
                >
                  <Clipboard className="size-3.5" />
                </button>
              </div>
            </div>

            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              rows={3}
              placeholder="Cole ou escreva o texto..."
              className="w-full resize-none rounded-xl border border-hairline surface-inset p-3 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
            />

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => void handleTranslate()}
                disabled={translating || !sourceText.trim()}
                className={cn(
                  'novva-press rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40',
                  accent.bgSolid
                )}
              >
                {translating ? 'Traduzindo...' : 'Traduzir'}
              </button>
              {translated && (
                <button
                  type="button"
                  onClick={async () => {
                    await desktopBridge.setClipboard(translated);
                    onStatusFeedback('Copiado.');
                  }}
                  className="text-[11px] ink-3 hover-ink-1"
                >
                  Copiar
                </button>
              )}
            </div>

            <div className="min-h-16 flex-1 overflow-y-auto rounded-xl border border-hairline surface-inset p-3 text-xs ink-1 text-pretty">
              {translated || <span className="ink-4">Resultado da tradução aparecerá aqui.</span>}
            </div>
          </div>
        )}

        {activeTool === 'record' && (
          <div className="flex h-full flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <SectionLabel>Gravação local</SectionLabel>
              {recording && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-rose-400 tabular-nums">
                  <span className="size-1.5 rounded-full bg-rose-500" />
                  REC {fmtDur(recordingSeconds)}
                </span>
              )}
            </div>

            {isDesktop && sources.length > 0 ? (
              <div className="grid max-h-36 grid-cols-3 gap-2 overflow-y-auto pr-1">
                {sources.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setSelectedSource(src.id)}
                    className={cn(
                      'novva-press overflow-hidden rounded-lg border surface-inset p-1 text-left',
                      selectedSource === src.id ? accent.border : 'border-hairline'
                    )}
                  >
                    <img src={src.thumbnail} alt={src.name} className="h-14 w-full rounded object-cover" />
                    <div className="mt-1 truncate px-0.5 text-[10px] ink-2">{src.name}</div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs ink-3 text-pretty">
                Escolha a tela ou janela ao iniciar. O vídeo é salvo em Vídeos/Novva.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
              <div className="flex items-center gap-1.5">
                {([30, 60] as const).map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setFps(rate)}
                    className={cn(
                      'novva-press rounded-lg border px-2.5 py-1 font-mono text-xs tabular-nums',
                      fps === rate
                        ? 'border-hairline-strong surface-raised ink-1'
                        : 'border-hairline surface-inset ink-3'
                    )}
                  >
                    {rate} fps
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIncludeMic((v) => !v)}
                  className={cn(
                    'novva-press inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs',
                    includeMic
                      ? 'border-hairline-strong surface-raised ink-1'
                      : 'border-hairline surface-inset ink-3'
                  )}
                >
                  {includeMic ? <Mic className="size-3" /> : <MicOff className="size-3" />}
                  Mic
                </button>
                <button
                  type="button"
                  onClick={() => setHideBar((v) => !v)}
                  className={cn(
                    'novva-press rounded-lg border px-2.5 py-1 text-xs',
                    hideBar
                      ? 'border-hairline-strong surface-raised ink-1'
                      : 'border-hairline surface-inset ink-3'
                  )}
                >
                  Recolher
                </button>
              </div>

              {recording ? (
                <button
                  type="button"
                  onClick={onStopRecording}
                  className="novva-press inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-400"
                >
                  <Square className="size-3 fill-current" />
                  Parar ({fmtDur(recordingSeconds)})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onStartRecording({
                      sourceId: selectedSource || undefined,
                      fps,
                      includeMic,
                      hideBar,
                    })
                  }
                  className={cn(
                    'novva-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium',
                    accent.bgSolid
                  )}
                >
                  <Video className="size-3.5" />
                  Gravar
                </button>
              )}
            </div>
          </div>
        )}

        {activeTool === 'download' && (
          <form onSubmit={(e) => void handleDownloadMedia(e)} className="flex h-full flex-col justify-between gap-3">
            <div className="space-y-3">
              <SectionLabel>Baixar YouTube / Instagram</SectionLabel>
              <p className="text-xs ink-3 text-pretty">
                Cole um link de vídeo ou Reels. Salva direto em <code className="font-mono ink-2">Downloads/Novva</code> usando <code className="font-mono ink-2">yt-dlp</code>.
              </p>

              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="https://youtube.com/watch?v=... ou instagram.com/reel/..."
                  className="min-w-0 flex-1 rounded-xl border border-hairline surface-inset px-3 py-2 font-mono text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const clip = await desktopBridge.getClipboard();
                    if (clip.trim()) setMediaUrl(clip.trim());
                  }}
                  aria-label="Colar link"
                  className="novva-press flex size-9 shrink-0 items-center justify-center rounded-xl border border-hairline surface-panel ink-2 hover-ink-1"
                >
                  <Clipboard className="size-3.5" />
                </button>
              </div>

              <div className="flex gap-1.5">
                {[
                  { id: 'video' as const, label: 'Vídeo (MP4)' },
                  { id: 'audio' as const, label: 'Só áudio (MP3)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMediaMode(opt.id)}
                    className={cn(
                      'novva-press rounded-lg border px-3 py-1.5 text-xs font-medium',
                      mediaMode === opt.id
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {mediaResultMsg && (
                <p className="rounded-lg border border-hairline surface-panel px-3 py-2 text-xs ink-2 text-pretty">
                  {mediaResultMsg}
                </p>
              )}
            </div>

            <div className="flex justify-end border-t border-hairline pt-2.5">
              <button
                type="submit"
                disabled={downloadingMedia || !mediaUrl.trim()}
                className={cn(
                  'novva-press inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium disabled:opacity-40',
                  accent.bgSolid
                )}
              >
                <Download className="size-3.5" />
                {downloadingMedia ? 'Baixando...' : 'Baixar agora'}
              </button>
            </div>
          </form>
        )}

        {activeTool === 'image' && (
          <div className="flex h-full flex-col justify-between gap-3">
            <SectionLabel>Comprimir e converter</SectionLabel>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-hairline-strong surface-inset px-4 py-3 hover:border-hairline-strong">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium ink-1">
                  {imgFile ? imgFile.name : 'Selecionar imagem (PNG, JPG ou WebP)'}
                </div>
                <div className="mt-0.5 font-mono text-[11px] ink-3 tabular-nums">
                  {imgFile ? `${Math.max(1, Math.round(imgFile.size / 1024))} KB` : 'Processamento local'}
                </div>
              </div>
              <ImageIcon className="size-4 shrink-0 ink-3" />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  setImgFile(e.target.files?.[0] || null);
                  setImgResult(null);
                }}
              />
            </label>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] ink-3">Formato</div>
                <div className="mt-1.5 flex gap-1">
                  {(
                    [
                      ['image/webp', 'WebP'],
                      ['image/jpeg', 'JPG'],
                      ['image/png', 'PNG'],
                    ] as const
                  ).map(([fmt, label]) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setImgFormat(fmt)}
                      className={cn(
                        'novva-press flex-1 rounded-lg border py-1 text-xs font-medium',
                        imgFormat === fmt
                          ? 'border-hairline-strong surface-raised ink-1'
                          : 'border-hairline surface-inset ink-3'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] ink-3">Largura máxima</div>
                <div className="mt-1.5 flex gap-1">
                  {[
                    { label: 'Orig', val: 0 },
                    { label: '1920', val: 1920 },
                    { label: '1280', val: 1280 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setImgMaxWidth(opt.val)}
                      className={cn(
                        'novva-press flex-1 rounded-lg border py-1 font-mono text-[11px] tabular-nums',
                        imgMaxWidth === opt.val
                          ? 'border-hairline-strong surface-raised ink-1'
                          : 'border-hairline surface-inset ink-3'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] ink-3">Qualidade</span>
              <PrecisionSlider
                value={imgQuality}
                min={40}
                max={96}
                accent={accent}
                ariaLabel="Qualidade da imagem"
                onChange={setImgQuality}
              />
              <span className="w-9 text-right font-mono text-xs ink-2 tabular-nums">
                {imgQuality}%
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-hairline pt-2.5">
              {imgResult ? (
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="ink-3">
                    {imgResult.beforeKB} KB →{' '}
                    <strong className={accent.text}>{imgResult.afterKB} KB</strong>
                  </span>
                  <a
                    href={imgResult.url}
                    download={imgResult.filename}
                    className={cn('inline-flex items-center gap-1 font-medium', accent.text)}
                  >
                    <Download className="size-3.5" />
                    Baixar
                  </a>
                </div>
              ) : (
                <span className="text-[11px] ink-4">Nenhum arquivo gerado.</span>
              )}
              <button
                type="button"
                disabled={!imgFile}
                onClick={() => void handleProcessImage()}
                className={cn(
                  'novva-press rounded-lg px-3.5 py-1.5 text-xs font-medium disabled:opacity-40',
                  accent.bgSolid
                )}
              >
                Converter
              </button>
            </div>
          </div>
        )}

        {activeTool === 'pdf' && (
          <div className="flex h-full flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between">
              <SectionLabel meta={pdfFiles.length}>Unir PDFs</SectionLabel>
              <label className="novva-press inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-hairline surface-panel px-2.5 py-1 text-xs ink-1 hover:border-hairline-strong">
                <FilePlus2 className="size-3.5" />
                Adicionar
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const added = Array.from(e.target.files || []);
                    if (added.length) setPdfFiles((prev) => [...prev, ...added]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {pdfFiles.length === 0 ? (
                <div className="flex h-full min-h-[110px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-5 text-center">
                  <FilePlus2 className="size-5 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">Nenhum PDF selecionado</p>
                  <p className="mt-0.5 text-[11px] ink-4">
                    Adicione dois ou mais arquivos para gerar um PDF único localmente.
                  </p>
                </div>
              ) : (
                pdfFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs"
                  >
                    <span className="truncate ink-1">
                      <span className="mr-2 font-mono ink-4 tabular-nums">{idx + 1}.</span>
                      {file.name}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => movePdf(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Mover ${file.name} para cima`}
                        className="novva-press flex size-6 items-center justify-center rounded ink-3 hover-ink-1 disabled:opacity-30"
                      >
                        <ArrowUp className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePdf(idx, 1)}
                        disabled={idx === pdfFiles.length - 1}
                        aria-label={`Mover ${file.name} para baixo`}
                        className="novva-press flex size-6 items-center justify-center rounded ink-3 hover-ink-1 disabled:opacity-30"
                      >
                        <ArrowDown className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfFiles((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remover ${file.name}`}
                        className="novva-press flex size-6 items-center justify-center rounded ink-3 hover:text-rose-400"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end border-t border-hairline pt-2.5">
              <button
                type="button"
                disabled={pdfFiles.length < 2 || mergingPdf}
                onClick={() => void handleMergePdfs()}
                className={cn(
                  'novva-press inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium disabled:opacity-40',
                  accent.bgSolid
                )}
              >
                <Download className="size-3.5" />
                {mergingPdf ? 'Unindo...' : `Unir (${pdfFiles.length})`}
              </button>
            </div>
          </div>
        )}

        {activeTool === 'desktop' && (
          <div className="flex h-full flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between">
                <SectionLabel>Organizar Área de Trabalho</SectionLabel>
                <button
                  type="button"
                  onClick={() => void loadDesktopScan()}
                  className="text-[11px] ink-3 hover-ink-1"
                >
                  Reescanear
                </button>
              </div>
              <p className="mt-1 text-xs ink-3 text-pretty">
                Separa arquivos soltos em pastas (Imagens, Documentos, Vídeos, Compactados, Instaladores) sem tocar em atalhos. Sempre pede confirmação e pode ser desfeito.
              </p>

              <div className="mt-3 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {!desktopPreview || desktopPreview.totalFiles === 0 ? (
                  <div className="flex min-h-[96px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
                    <FolderKanban className="size-4 ink-4" />
                    <p className="mt-1.5 text-xs font-medium ink-2">Área de Trabalho limpa</p>
                    <p className="mt-0.5 text-[11px] ink-4">
                      Nenhum arquivo solto encontrado no momento.
                    </p>
                  </div>
                ) : (
                  Object.entries(desktopPreview.groups).map(([cat, files]) => (
                    <div
                      key={cat}
                      className="flex items-center justify-between rounded-lg border border-hairline surface-inset px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium ink-1">{cat}</span>
                      <span className="font-mono text-[11px] ink-3 tabular-nums">
                        {files.length} arquivo(s)
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-hairline pt-2.5">
              {desktopPreview?.hasUndo ? (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await desktopBridge.undoOrganizeDesktop();
                    onStatusFeedback(res.message);
                    void loadDesktopScan();
                  }}
                  className="novva-press inline-flex items-center gap-1.5 rounded-lg border border-hairline surface-panel px-3 py-1.5 text-xs ink-2 hover-ink-1"
                >
                  <RotateCcw className="size-3.5" />
                  Desfazer última
                </button>
              ) : (
                <span className="text-[11px] ink-4">Reversível em 1 clique</span>
              )}

              <button
                type="button"
                disabled={!desktopPreview || desktopPreview.totalFiles === 0}
                onClick={() => setConfirmOrganize(true)}
                className={cn(
                  'novva-press rounded-lg px-3.5 py-1.5 text-xs font-medium disabled:opacity-40',
                  accent.bgSolid
                )}
              >
                Organizar ({desktopPreview?.totalFiles ?? 0})
              </button>
            </div>
          </div>
        )}

        {activeTool === 'cli' && (
          <div className="flex h-full flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap gap-1">
                {(cliList.length
                  ? cliList
                  : ([
                      { id: 'claude', label: 'Claude Code', command: 'claude', installed: false },
                      { id: 'codex', label: 'Codex CLI', command: 'codex', installed: false },
                      { id: 'gemini', label: 'Gemini CLI', command: 'gemini', installed: false },
                    ] as CodingCliStatus[])
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCli(c.id)}
                    className={cn(
                      'novva-press inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium',
                      selectedCli === c.id
                        ? cn(accent.border, accent.bgSoft, accent.text)
                        : 'border-hairline surface-inset ink-3 hover-ink-1'
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        c.installed ? accent.dot : 'bg-white/20'
                      )}
                    />
                    {c.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={async () => {
                  const dir = await desktopBridge.pickFolder();
                  if (dir) setCliCwd(dir);
                }}
                className="novva-press inline-flex max-w-44 items-center gap-1 truncate rounded-lg border border-hairline surface-panel px-2 py-1 font-mono text-[10px] ink-2 hover-ink-1"
              >
                <Folder className="size-3 shrink-0 ink-3" />
                <span className="truncate">{cliCwd ? cliCwd.split(/[\\/]/).pop() : 'Pasta'}</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runCliCommand(selectedCli, cliPrompt);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={cliPrompt}
                onChange={(e) => setCliPrompt(e.target.value)}
                placeholder={`Pedir para ${selectedCli.toUpperCase()}...`}
                className="min-w-0 flex-1 rounded-lg border border-hairline surface-inset px-2.5 py-1.5 text-xs ink-1 placeholder:opacity-50 focus:border-hairline-strong focus:outline-none"
              />
              {cliRunning ? (
                <button
                  type="button"
                  onClick={() => {
                    void desktopBridge.cancelCodingCli();
                    setCliRunning(false);
                    onCliStatusChange?.(null);
                  }}
                  className="novva-press inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-300"
                >
                  <Square className="size-3 fill-current" />
                  Parar
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!cliPrompt.trim()}
                  className={cn(
                    'novva-press inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40',
                    accent.bgSolid
                  )}
                >
                  <Play className="size-3 fill-current" />
                  Rodar
                </button>
              )}
            </form>

            <div className="relative min-h-0 flex-1 overflow-y-auto rounded-xl border border-hairline surface-inset p-2.5 font-mono text-[11px] leading-relaxed ink-2">
              {cliOutput ? (
                <>
                  <pre className="whitespace-pre-wrap break-words">{cliOutput}</pre>
                  <button
                    type="button"
                    onClick={async () => {
                      await desktopBridge.setClipboard(cliOutput);
                      onStatusFeedback('Saída copiada.');
                    }}
                    aria-label="Copiar saída"
                    className="novva-press absolute right-2 top-2 flex size-6 items-center justify-center rounded-md border border-hairline surface-panel ink-3 hover-ink-1"
                  >
                    <Copy className="size-3" />
                  </button>
                </>
              ) : (
                <p className="font-sans text-xs ink-3 text-pretty">
                  Executa Claude Code, Codex ou Gemini CLI usando sua própria conta instalada no PC e mostra a saída ao vivo aqui. Também funciona por voz: "usa o claude code para ...".
                </p>
              )}
            </div>
          </div>
        )}

        {activeTool === 'meeting' && (
          <div className="flex h-full min-h-0 flex-col gap-2.5">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SectionLabel>Copiloto silencioso de reunião</SectionLabel>
                {meetingActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                    <span className="size-1.5 animate-pulse rounded-full bg-rose-400" />
                    Ouvindo
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {meetingNotes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMeetingNotes([])}
                    className="novva-press rounded-lg border border-hairline surface-inset px-2 py-1 text-[10px] ink-3 hover-ink-1"
                  >
                    Limpar
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleMeetingCapture}
                  className={cn(
                    'novva-press inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold',
                    meetingActive ? 'bg-rose-500 text-white hover:bg-rose-400' : accent.bgSolid
                  )}
                >
                  {meetingActive ? <Square className="size-3 fill-current" /> : <Headphones className="size-3.5" />}
                  {meetingActive ? 'Pausar escuta' : 'Iniciar escuta'}
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-xl border border-hairline surface-inset p-2.5 text-xs">
              {meetingNotes.length === 0 ? (
                <div className="flex h-full min-h-[110px] flex-col items-center justify-center text-center">
                  <Headphones className="size-5 ink-4" />
                  <p className="mt-1.5 text-xs font-medium ink-2">100% invisível — nenhum bot entra na call</p>
                  <p className="mt-0.5 max-w-xs text-[11px] ink-4 text-pretty">
                    Transcreve a reunião localmente com Whisper para gerar sugestões de resposta, resumo e lista de ações em 1 clique.
                  </p>
                </div>
              ) : (
                meetingNotes.map((n, idx) => (
                  <div key={`${n.time}-${idx}`} className="flex items-start gap-2">
                    <span className="shrink-0 font-mono text-[10px] ink-4 tabular-nums">{n.time}</span>
                    <p className="text-xs leading-relaxed ink-1 text-pretty">{n.text}</p>
                  </div>
                ))
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {[
                {
                  label: 'Sugerir resposta agora',
                  prompt: 'Com base neste trecho recente da reunião, sugira 2 respostas curtas, inteligentes e diretas que eu posso falar agora:',
                },
                {
                  label: 'Resumir pontos',
                  prompt: 'Resuma os principais pontos discutidos até agora nesta reunião em tópicos curtos:',
                },
                {
                  label: 'Gerar ata e ações',
                  prompt: 'Gere uma ata objetiva e a lista de próximos passos/tarefas desta reunião:',
                },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  disabled={meetingNotes.length === 0}
                  onClick={() => {
                    const transcript = meetingNotes.map((m) => `[${m.time}] ${m.text}`).join('\n');
                    onAskAiFromMeeting?.(`${btn.prompt}\n\n${transcript}`);
                  }}
                  className="novva-press inline-flex items-center gap-1 rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1 disabled:opacity-40"
                >
                  <Sparkles className={cn('size-3', accent.text)} />
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTool === 'games' && (
          <MiniGames
            accent={accent}
            snakeBest={snakeBest}
            reflexBestMs={reflexBestMs}
            onSnakeBest={onSnakeBest}
            onReflexBest={onReflexBest}
          />
        )}
      </section>

      <ConfirmDialog
        open={confirmOrganize}
        onOpenChange={setConfirmOrganize}
        title="Organizar Área de Trabalho?"
        description={`Mover ${desktopPreview?.totalFiles ?? 0} arquivo(s) soltos para subpastas organizadas? Atalhos (.lnk) não são movidos e você pode desfazer depois.`}
        confirmLabel="Organizar agora"
        accent={accent}
        onConfirm={async () => {
          setConfirmOrganize(false);
          const res = await desktopBridge.organizeDesktop();
          onStatusFeedback(res.message);
          void loadDesktopScan();
        }}
      />
    </div>
  );
}
