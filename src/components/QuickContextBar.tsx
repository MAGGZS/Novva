import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUp,
  Code2,
  Eye,
  FileText,
  Languages,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import type { AccentTokens } from '@/lib/accent';
import type { ChatAttachment, QuickContextPayload } from '@/types/novva';

interface QuickContextBarProps {
  accent: AccentTokens;
  context: QuickContextPayload;
  onRunAction: (prompt: string, attachments?: ChatAttachment[]) => void;
  onClose: () => void;
}

export function QuickContextBar({
  accent,
  context,
  onRunAction,
  onClose,
}: QuickContextBarProps) {
  const [customPrompt, setCustomPrompt] = useState('');
  const [includeScreen, setIncludeScreen] = useState(!context.selectedText && Boolean(context.screenshotDataUrl));

  const buildAttachments = (forceScreen = false): ChatAttachment[] => {
    const list: ChatAttachment[] = [];
    if (context.selectedText) {
      list.push({
        id: `ctx-text-${context.capturedAt}`,
        kind: 'quote',
        name: 'Texto selecionado',
        textContent: context.selectedText,
      });
    }
    if ((forceScreen || includeScreen) && context.screenshotDataUrl) {
      list.push({
        id: `ctx-scr-${context.capturedAt}`,
        kind: 'image',
        name: 'Captura de tela.png',
        mimeType: 'image/png',
        dataUrl: context.screenshotDataUrl,
      });
    }
    return list;
  };

  const trigger = (promptText: string, forceScreen = false) => {
    const atts = buildAttachments(forceScreen);
    onRunAction(promptText, atts.length ? atts : undefined);
    onClose();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = customPrompt.trim();
    if (!clean) return;
    trigger(clean);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.97 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="bento-card pointer-events-auto w-[min(94vw,500px)] rounded-2xl border border-hairline-strong p-3 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className={cn('size-3.5', accent.text)} />
          <span className="font-display text-xs font-bold ink-1">Contexto rápido (Alt+A)</span>
        </div>
        <div className="flex items-center gap-1.5">
          {context.screenshotDataUrl && (
            <button
              type="button"
              onClick={() => setIncludeScreen((v) => !v)}
              className={cn(
                'novva-press inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-medium',
                includeScreen
                  ? cn(accent.border, accent.bgSoft, accent.text)
                  : 'border-hairline surface-inset ink-3 hover-ink-1'
              )}
            >
              <Eye className="size-3" />
              {includeScreen ? 'Tela anexada' : 'Anexar tela'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar contexto rápido"
            className="flex size-6 items-center justify-center rounded-lg ink-3 hover:bg-white/5 hover-ink-1"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Captured preview */}
      <div className="mt-2 flex items-start gap-2.5 rounded-xl border border-hairline surface-inset p-2">
        {includeScreen && context.screenshotDataUrl && (
          <img
            src={context.screenshotDataUrl}
            alt="Captura da tela ativa"
            className="h-12 w-20 shrink-0 rounded-lg border border-white/10 object-cover"
          />
        )}
        <div className="min-w-0 flex-1 text-[11px] leading-relaxed ink-2">
          {context.selectedText ? (
            <p className="line-clamp-3 whitespace-pre-wrap">{context.selectedText}</p>
          ) : (
            <p className="ink-3">
              Nenhum texto selecionado — pronto para analisar a tela capturada ou responder sua pergunta.
            </p>
          )}
        </div>
      </div>

      {/* 1-click AI action pills */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {context.selectedText && (
          <>
            <button
              type="button"
              onClick={() => trigger('Resuma este texto de forma direta em tópicos curtos.')}
              className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-panel px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <FileText className="size-3" />
              Resumir
            </button>
            <button
              type="button"
              onClick={() => trigger('Traduza este texto naturalmente para português do Brasil (ou inglês se já estiver em português).')}
              className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-panel px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <Languages className="size-3" />
              Traduzir
            </button>
            <button
              type="button"
              onClick={() => trigger('Corrija a gramática e melhore a clareza mantendo o mesmo tom.')}
              className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-panel px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <Wand2 className="size-3" />
              Corrigir
            </button>
            <button
              type="button"
              onClick={() => trigger('Explique este código ou trecho técnico de forma clara e aponte possíveis melhorias.')}
              className="novva-press inline-flex items-center gap-1 rounded-lg border border-hairline surface-panel px-2.5 py-1 text-[11px] font-medium ink-2 hover:border-hairline-strong hover-ink-1"
            >
              <Code2 className="size-3" />
              Explicar código
            </button>
          </>
        )}
        {context.screenshotDataUrl && (
          <button
            type="button"
            onClick={() => trigger('Analise o que está na minha tela e me diga o que fazer ou o resumo principal.', true)}
            className={cn(
              'novva-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold',
              accent.bgSolid
            )}
          >
            <Eye className="size-3" />
            Analisar tela
          </button>
        )}
      </div>

      {/* Custom prompt */}
      <form
        onSubmit={handleSubmit}
        className="focus-within-ring mt-2.5 flex items-center gap-1.5 rounded-xl border border-hairline surface-inset py-1 pl-3 pr-1"
      >
        <input
          type="text"
          autoFocus
          value={customPrompt}
          onChange={(e) => setCustomPrompt(e.target.value)}
          placeholder="Pergunte algo sobre a seleção ou tela..."
          className="min-w-0 flex-1 bg-transparent text-xs ink-1 placeholder:opacity-50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!customPrompt.trim()}
          aria-label="Enviar"
          className="novva-press flex size-7 shrink-0 items-center justify-center rounded-lg control-contrast disabled:opacity-40"
        >
          <ArrowUp className="size-3.5" />
        </button>
      </form>
    </motion.div>
  );
}
