import type { ClipboardEvent, DragEvent, FormEvent, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  CornerDownRight,
  CornerUpLeft,
  ExternalLink,
  FileText,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { SectionLabel } from '@/components/ui/Primitives';
import { MemoryMap } from '@/components/MemoryMap';
import type { ChatAttachment, ChatMessage, MemoryFact, WhatsAppDraft } from '@/types/novva';

interface ChatViewProps {
  accent: AccentTokens;
  assistantName: string;
  messages: ChatMessage[];
  streamingReply: string | null;
  memories: MemoryFact[];
  privacyBlur: boolean;
  prompt: string;
  attachments: ChatAttachment[];
  listening: boolean;
  micLevel: number;
  inputRef: RefObject<HTMLInputElement | null>;
  onPromptChange: (value: string) => void;
  onAddAttachments: (items: ChatAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSubmitPrompt: (e: FormEvent) => void;
  onToggleVoice: () => void;
  onQuickPrompt: (prompt: string) => void;
  onConfirmWhatsApp: (messageId: string, draft: WhatsAppDraft) => void;
  onDeleteMemory: (id: string) => void;
  onAddMemoryPrompt: () => void;
  onClearChat: () => void;
}

const STARTERS = [
  'Bom dia',
  'Spotify em 40%',
  'Modo game',
  'Avisa Ana que chego às 8',
];

const TEXT_EXT_RE =
  /\.(txt|md|markdown|json|csv|tsv|js|mjs|cjs|ts|tsx|jsx|py|html|htm|css|scss|xml|yml|yaml|toml|ini|cfg|log|sql|sh|bat|ps1|env|c|cpp|h|hpp|rs|go|java|kt|php|rb)$/i;

const MAX_ATTACHMENTS = 4;
const MAX_TEXT_CHARS = 24_000;

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

async function compressImageIfNeeded(file: File): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  if (file.size <= 350_000) return rawUrl;
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawUrl;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return rawUrl;
  }
}

async function convertFilesToAttachments(files: File[], currentCount: number): Promise<ChatAttachment[]> {
  const remaining = Math.max(0, MAX_ATTACHMENTS - currentCount);
  if (remaining === 0) return [];
  const picked = files.slice(0, remaining);
  const results: ChatAttachment[] = [];

  for (const file of picked) {
    const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const isImage = file.type.startsWith('image/');
    if (isImage) {
      const dataUrl = await compressImageIfNeeded(file);
      results.push({
        id,
        kind: 'image',
        name: file.name || 'imagem.png',
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        dataUrl,
      });
      continue;
    }

    const isText =
      file.type.startsWith('text/') ||
      file.type === 'application/json' ||
      file.type === 'application/xml' ||
      TEXT_EXT_RE.test(file.name);

    let textContent: string | undefined;
    if (isText && file.size <= 2 * 1024 * 1024) {
      try {
        const raw = await file.text();
        textContent =
          raw.length > MAX_TEXT_CHARS
            ? `${raw.slice(0, MAX_TEXT_CHARS)}\n...[truncado]`
            : raw;
      } catch {
        textContent = undefined;
      }
    }

    results.push({
      id,
      kind: 'file',
      name: file.name || 'arquivo',
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      textContent,
    });
  }

  return results;
}

export function ChatView({
  accent,
  assistantName,
  messages,
  streamingReply,
  memories,
  privacyBlur,
  prompt,
  attachments,
  listening,
  micLevel,
  inputRef,
  onPromptChange,
  onAddAttachments,
  onRemoveAttachment,
  onSubmitPrompt,
  onToggleVoice,
  onQuickPrompt,
  onConfirmWhatsApp,
  onDeleteMemory,
  onAddMemoryPrompt,
  onClearChat,
}: ChatViewProps) {
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [memView, setMemView] = useState<'list' | 'map'>('list');
  const [draggingOver, setDraggingOver] = useState(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streamingReply]);

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const converted = await convertFilesToAttachments(files, attachments.length);
    if (converted.length > 0) {
      onAddAttachments(converted);
      inputRef.current?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const pastedFiles = items
      .filter((it) => it.kind === 'file')
      .map((it) => it.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void handleFilesSelected(pastedFiles);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      if (!draggingOver) setDraggingOver(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setDraggingOver(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDraggingOver(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handleAttachMessage = (msg: ChatMessage) => {
    if (attachments.length >= MAX_ATTACHMENTS) return;
    const senderLabel = msg.role === 'user' ? 'Você' : assistantName;
    const snippet = msg.content.trim().slice(0, 600);
    if (!snippet) return;
    onAddAttachments([
      {
        id: `quote-${msg.id}-${Date.now()}`,
        kind: 'quote',
        name: senderLabel,
        textContent: snippet,
      },
    ]);
    inputRef.current?.focus();
  };

  const canSend = prompt.trim().length > 0 || attachments.length > 0;

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-2.5 sm:grid-cols-12">
      {/* Main conversation Bento Card + bottom CLI composer */}
      <section
        aria-label="Conversa"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'bento-card relative flex min-h-0 flex-col rounded-2xl border border-hairline p-3 sm:col-span-8',
          draggingOver && 'ring-1 ring-inset ring-white/30'
        )}
      >
        {draggingOver && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border border-dashed border-hairline-strong bg-black/65 backdrop-blur-xs">
            <span className={cn('rounded-full border px-3 py-1 text-xs font-medium', accent.border, accent.bgSoft, accent.text)}>
              Solte arquivos ou imagens para anexar
            </span>
          </div>
        )}

        <div className="flex shrink-0 items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2">
            <span className={cn('size-1.5 rounded-full', accent.dot)} />
            <SectionLabel>Conversa</SectionLabel>
            {messages.length > 0 && (
              <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
                {messages.length}
              </span>
            )}
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="novva-press rounded-lg border border-hairline surface-inset px-2 py-0.5 text-[10px] font-medium ink-3 hover:border-hairline-strong hover-ink-1"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 && streamingReply === null ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-4 py-4 text-center">
              <p className="text-xs font-medium ink-2 text-pretty">
                Digite uma mensagem abaixo, anexe arquivos/imagens ou escolha um atalho:
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onQuickPrompt(s)}
                    className="novva-press focus-ring rounded-xl border border-hairline surface-inset px-2.5 py-1.5 text-xs font-medium ink-2 hover:border-hairline-strong hover-ink-1"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  'group flex flex-col',
                  msg.role === 'user' ? 'items-end' : 'items-start'
                )}
              >
                <div className="flex max-w-[92%] items-end gap-1.5">
                  {msg.role === 'user' && msg.content.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAttachMessage(msg)}
                      title="Anexar mensagem na resposta"
                      aria-label="Anexar mensagem na resposta"
                      className="novva-press mb-1 flex size-6 shrink-0 items-center justify-center rounded-md border border-hairline surface-inset ink-4 opacity-0 transition-opacity hover-ink-1 group-hover:opacity-100 focus:opacity-100"
                    >
                      <CornerUpLeft className="size-3" />
                    </button>
                  )}

                  <div
                    className={cn(
                      'min-w-0 rounded-xl px-3 py-2 text-xs leading-relaxed text-pretty',
                      msg.role === 'user'
                        ? 'control-contrast'
                        : 'border border-hairline surface-panel ink-1',
                      privacyBlur && 'blur-sm select-none'
                    )}
                  >
                    {msg.role === 'assistant' &&
                      (msg.actionTag || (msg.toolCalls && msg.toolCalls.length > 0)) && (
                        <div className="mb-1.5 flex flex-wrap items-center gap-1">
                          {msg.actionTag && (
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5 font-mono text-[10px] font-medium',
                                accent.bgSoft,
                                accent.text
                              )}
                            >
                              {msg.actionTag}
                            </span>
                          )}
                          {msg.toolCalls?.map((tc, i) => (
                            <span
                              key={`${tc}-${i}`}
                              className="inline-flex items-center gap-1 rounded border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] ink-3"
                            >
                              <Wrench className="size-2.5" />
                              {tc}
                            </span>
                          ))}
                        </div>
                      )}

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mb-1.5 flex flex-wrap gap-1.5">
                        {msg.attachments.map((att) =>
                          att.kind === 'image' && att.dataUrl ? (
                            <div
                              key={att.id}
                              className="overflow-hidden rounded-lg border border-black/20 bg-black/20"
                            >
                              <img
                                src={att.dataUrl}
                                alt={att.name}
                                className="max-h-32 max-w-[200px] object-cover"
                              />
                            </div>
                          ) : att.kind === 'quote' ? (
                            <div
                              key={att.id}
                              className="flex w-full items-start gap-1.5 rounded-lg border border-black/15 bg-black/15 px-2 py-1 text-[11px] opacity-90"
                            >
                              <CornerDownRight className="mt-0.5 size-3 shrink-0 opacity-75" />
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold">{att.name}: </span>
                                <span className="line-clamp-2 break-words opacity-85">
                                  {att.textContent}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded-md border border-black/15 bg-black/15 px-2 py-0.5 font-mono text-[10px]"
                            >
                              <FileText className="size-3 shrink-0" />
                              <span className="max-w-[140px] truncate">{att.name}</span>
                              {att.sizeBytes ? (
                                <span className="opacity-70">{formatBytes(att.sizeBytes)}</span>
                              ) : null}
                            </span>
                          )
                        )}
                      </div>
                    )}

                    {msg.content && <p className="whitespace-pre-wrap">{msg.content}</p>}

                    {msg.whatsappDraft && (
                      <div className="mt-2.5 border-t border-hairline pt-2">
                        <div className="text-[11px] ink-3">
                          Para <span className="font-medium ink-1">{msg.whatsappDraft.recipient}</span>
                        </div>
                        <div className="mt-0.5 text-xs ink-2">"{msg.whatsappDraft.message}"</div>
                        <div className="mt-2">
                          {msg.whatsappDraft.sent ? (
                            <span className={cn('inline-flex items-center gap-1 text-[11px]', accent.text)}>
                              <Check className="size-3" /> Aberto no WhatsApp
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onConfirmWhatsApp(msg.id, msg.whatsappDraft!)}
                              className={cn(
                                'novva-press inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium',
                                accent.bgSolid
                              )}
                            >
                              <ExternalLink className="size-3" />
                              Confirmar envio
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {msg.role === 'assistant' && msg.content.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAttachMessage(msg)}
                      title="Anexar mensagem na resposta"
                      aria-label="Anexar mensagem na resposta"
                      className="novva-press mb-1 flex size-6 shrink-0 items-center justify-center rounded-md border border-hairline surface-inset ink-4 opacity-0 transition-opacity hover-ink-1 group-hover:opacity-100 focus:opacity-100"
                    >
                      <CornerUpLeft className="size-3" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          {streamingReply !== null && (
            <div className="flex flex-col items-start">
              <div className="max-w-[90%] rounded-xl border border-hairline surface-panel px-3 py-2 text-xs leading-relaxed ink-1 text-pretty">
                <span className="whitespace-pre-wrap">{streamingReply || '...'}</span>
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Bottom CLI-style Message Composer */}
        <div className="mt-2.5 shrink-0 border-t border-hairline pt-2.5">
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-hairline surface-panel px-2 py-1 text-[11px] ink-2"
                >
                  {att.kind === 'image' && att.dataUrl ? (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      className="size-5 shrink-0 rounded object-cover"
                    />
                  ) : att.kind === 'quote' ? (
                    <CornerDownRight className={cn('size-3 shrink-0', accent.text)} />
                  ) : (
                    <FileText className={cn('size-3 shrink-0', accent.text)} />
                  )}
                  <span className="max-w-[160px] truncate font-medium ink-1">
                    {att.kind === 'quote'
                      ? `${att.name}: ${att.textContent?.slice(0, 36)}`
                      : att.name}
                  </span>
                  {att.sizeBytes ? (
                    <span className="font-mono text-[10px] ink-4">{formatBytes(att.sizeBytes)}</span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    aria-label={`Remover anexo ${att.name}`}
                    className="ml-0.5 shrink-0 rounded p-0.5 ink-4 hover-ink-1"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.txt,.md,.json,.csv,.js,.ts,.tsx,.jsx,.py,.html,.css,.xml,.yml,.yaml,.log,.sql,.sh,.bat,.pdf"
            className="hidden"
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />

          <form
            onSubmit={onSubmitPrompt}
            className="focus-within-ring flex items-center gap-1.5 rounded-xl border border-hairline surface-inset py-1.5 pl-2 pr-1.5"
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={attachments.length >= MAX_ATTACHMENTS}
              title={
                attachments.length >= MAX_ATTACHMENTS
                  ? `Limite de ${MAX_ATTACHMENTS} anexos atingido`
                  : 'Anexar arquivo ou imagem (ou cole com Ctrl+V)'
              }
              aria-label="Anexar arquivo ou imagem"
              className="novva-press flex size-7 shrink-0 items-center justify-center rounded-lg ink-3 hover:bg-white/5 hover-ink-1 disabled:opacity-40"
            >
              <Paperclip className="size-3.5" />
            </button>

            <span
              aria-hidden="true"
              className={cn('select-none font-mono text-xs font-bold', accent.text)}
            >
              ›
            </span>

            <input
              ref={inputRef}
              type="text"
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              onPaste={handlePaste}
              placeholder={`Mensagem para ${assistantName}... (Enter envia · Ctrl+V anexa imagem)`}
              className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-50 focus:outline-none"
            />

            {listening && (
              <span className="inline-flex h-3.5 items-end gap-0.5 px-0.5">
                {[0.6, 1, 0.7].map((mult, idx) => (
                  <span
                    key={idx}
                    className={cn('w-0.5 rounded-full transition-[height] duration-75', accent.dot)}
                    style={{ height: `${Math.max(3, Math.round(3 + micLevel * 11 * mult))}px` }}
                  />
                ))}
              </span>
            )}

            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={listening ? 'Parar escuta' : 'Falar comando'}
              className={cn(
                'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg',
                listening ? accent.bgSolid : 'ink-3 hover:bg-white/5 hover-ink-1'
              )}
            >
              {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
            </button>

            <button
              type="submit"
              disabled={!canSend}
              aria-label="Enviar mensagem"
              className={cn(
                'novva-press flex size-7 shrink-0 items-center justify-center rounded-lg transition-opacity',
                canSend ? 'control-contrast' : 'surface-panel ink-4 opacity-50'
              )}
            >
              <ArrowUp className="size-3.5" />
            </button>
          </form>
        </div>
      </section>

      {/* Local Memory Bento Card */}
      <aside
        aria-label="Memória local"
        className="bento-card flex min-h-0 flex-col rounded-2xl border border-hairline p-3 sm:col-span-4"
      >
        <div className="flex shrink-0 items-center justify-between gap-1.5 pb-2">
          <div className="flex items-center gap-1.5">
            <SectionLabel>Memória</SectionLabel>
            <span className="rounded-full border border-hairline surface-inset px-1.5 py-0.5 font-mono text-[10px] font-semibold ink-2 tabular-nums">
              {memories.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMemView((v) => (v === 'list' ? 'map' : 'list'))}
              className={cn(
                'novva-press focus-ring rounded-lg border px-2 py-0.5 text-[10px] font-medium',
                memView === 'map'
                  ? cn(accent.border, accent.bgSoft, accent.text)
                  : 'border-hairline surface-inset ink-3 hover-ink-1'
              )}
            >
              {memView === 'map' ? 'Lista' : 'Mapa'}
            </button>
            <button
              type="button"
              onClick={onAddMemoryPrompt}
              aria-label="Salvar nova memória"
              className="novva-press focus-ring flex size-6 items-center justify-center rounded-lg border border-hairline surface-inset ink-3 hover:border-hairline-strong hover-ink-1"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </div>

        {memView === 'map' ? (
          <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-hairline surface-inset">
            <MemoryMap
              memories={memories}
              accent={accent}
              privacyBlur={privacyBlur}
              onDeleteMemory={onDeleteMemory}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {memories.length === 0 ? (
              <div className="flex h-full min-h-[92px] flex-col items-center justify-center rounded-xl border border-dashed border-hairline bg-white/[0.015] px-3 py-4 text-center">
                <p className="text-xs font-medium ink-2">Sem memórias salvas</p>
                <p className="mt-1 text-[11px] ink-4 text-pretty">
                  Digite &quot;lembra que ...&quot; para guardar preferências locais.
                </p>
              </div>
            ) : (
              memories.map((mem) => (
                <div
                  key={mem.id}
                  className="group flex items-start justify-between gap-2 rounded-xl border border-hairline surface-inset px-2.5 py-2 text-xs ink-2 hover:border-hairline-strong"
                >
                  <span className={cn('text-pretty', privacyBlur && 'blur-sm select-none')}>
                    {mem.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(mem.id)}
                    aria-label={`Remover memória: ${mem.text}`}
                    className="shrink-0 ink-4 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
