import { useEffect, useRef, useState } from 'react';
import { Check, ExternalLink, Plus, Trash2, Wrench } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import { SectionLabel } from '@/components/ui/Primitives';
import { MemoryMap } from '@/components/MemoryMap';
import type { ChatMessage, MemoryFact, WhatsAppDraft } from '@/types/novva';

interface ChatViewProps {
  accent: AccentTokens;
  messages: ChatMessage[];
  streamingReply: string | null;
  memories: MemoryFact[];
  privacyBlur: boolean;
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

export function ChatView({
  accent,
  messages,
  streamingReply,
  memories,
  privacyBlur,
  onQuickPrompt,
  onConfirmWhatsApp,
  onDeleteMemory,
  onAddMemoryPrompt,
  onClearChat,
}: ChatViewProps) {
  const endRef = useRef<HTMLDivElement | null>(null);
  const [memView, setMemView] = useState<'list' | 'map'>('list');

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streamingReply]);

  return (
    <div className="grid h-full grid-cols-1 divide-y divide-hairline sm:grid-cols-12 sm:divide-x sm:divide-y-0">
      {/* Main conversation stream */}
      <div className="flex min-h-0 flex-col pb-3 sm:col-span-8 sm:pb-0 sm:pr-4">
        <div className="flex items-center justify-between pb-2">
          <SectionLabel>Conversa</SectionLabel>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="text-[11px] ink-3 hover-ink-1"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 && streamingReply === null ? (
            <div className="flex h-full flex-col justify-center">
              <p className="text-xs ink-2 text-pretty">
                Digite um comando acima ou escolha uma ação rápida:
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onQuickPrompt(s)}
                    className="novva-press rounded-lg border border-hairline surface-panel px-2.5 py-1.5 text-xs ink-2 hover:border-hairline-strong hover-ink-1"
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
                  'flex flex-col',
                  msg.role === 'user' ? 'items-end' : 'items-start'
                )}
              >
                <div
                  className={cn(
                    'max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed text-pretty',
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

                  <p className="whitespace-pre-wrap">{msg.content}</p>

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
      </div>

      {/* Slim local memory rail */}
      <div className="flex min-h-0 flex-col pt-3 sm:col-span-4 sm:pl-4 sm:pt-0">
        <div className="flex items-center justify-between gap-1.5 pb-2">
          <SectionLabel meta={memories.length}>Memória</SectionLabel>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMemView((v) => (v === 'list' ? 'map' : 'list'))}
              className={cn(
                'novva-press rounded-md border px-1.5 py-0.5 text-[10px] font-medium',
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
              className="novva-press flex size-6 items-center justify-center rounded-md border border-hairline surface-inset ink-3 hover-ink-1"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </div>

        {memView === 'map' ? (
          <div className="min-h-0 flex-1">
            <MemoryMap
              memories={memories}
              accent={accent}
              privacyBlur={privacyBlur}
              onDeleteMemory={onDeleteMemory}
            />
          </div>
        ) : (
          <div className="flex-1 divide-y divide-hairline overflow-y-auto pr-0.5">
            {memories.length === 0 ? (
              <p className="py-4 text-xs ink-3 text-pretty">
                Vazia. Digite "lembra que ..." para guardar uma preferência local.
              </p>
            ) : (
              memories.map((mem) => (
                <div
                  key={mem.id}
                  className="group flex items-start justify-between gap-2 py-2 text-xs ink-2"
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
      </div>
    </div>
  );
}
