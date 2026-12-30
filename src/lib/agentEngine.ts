import { desktopBridge } from '@/lib/desktopBridge';
import type {
  AssistantMood,
  ChatAttachment,
  ChatMessage,
  CodingCliId,
  CustomPhrase,
  CustomRoutine,
  CustomShortcutItem,
  MemoryFact,
  NovvaSettings,
  PowerPlanId,
  QuotesSnapshot,
  TabId,
  TaskItem,
  TelemetrySnapshot,
  VoiceMacro,
  WeatherSnapshot,
  WebhookIntegration,
  WhatsAppDraft,
} from '@/types/novva';

export interface AgentContext {
  settings: NovvaSettings;
  telemetry: TelemetrySnapshot | null;
  tasks: TaskItem[];
  memories: MemoryFact[];
  macros: VoiceMacro[];
  phrases: CustomPhrase[];
  routines: CustomRoutine[];
  customShortcuts?: CustomShortcutItem[];
  webhooks: WebhookIntegration[];
  history: ChatMessage[];
  weather: WeatherSnapshot | null;
  quotes: QuotesSnapshot | null;
  attachments?: ChatAttachment[];
  onStreamToken?: (accumulatedText: string) => void;
}

export interface AgentActionEffects {
  addTasks?: Array<{ title: string; time?: string }>;
  addReminders?: Array<{
    title: string;
    triggerAt: number;
    urgent: boolean;
    fullscreen: boolean;
  }>;
  addNotes?: string[];
  addMemories?: string[];
  startTimer?: { label: string; seconds: number };
  togglePrivacy?: boolean;
  openHud?: boolean;
  toggleGameMode?: boolean;
  openTab?: TabId;
  openSettings?: boolean;
  translatePayload?: { source: string; translated: string };
  runCli?: { cli: CodingCliId; prompt: string };
}

export interface AgentResult {
  reply: string;
  actionTag?: string;
  toolCalls?: string[];
  mood?: AssistantMood;
  xpGain?: number;
  playAudioDataUrl?: string;
  whatsappDraft?: WhatsAppDraft;
  effects?: AgentActionEffects;
}

const WEATHER_CODES: Record<number, string> = {
  0: 'Céu limpo',
  1: 'Poucas nuvens',
  2: 'Parcialmente nublado',
  3: 'Nublado',
  45: 'Neblina',
  48: 'Neblina densa',
  51: 'Garoa leve',
  61: 'Chuva fraca',
  63: 'Chuva moderada',
  65: 'Chuva forte',
  80: 'Pancadas de chuva',
  95: 'Tempestade',
};

export async function fetchQuotes(): Promise<QuotesSnapshot | null> {
  try {
    const res = await fetch('https://economia.awesomeapi.com.br/last/USD-BRL,EUR-BRL,BTC-BRL');
    if (!res.ok) return null;
    const data = (await res.json()) as {
      USDBRL?: { bid?: string };
      EURBRL?: { bid?: string };
      BTCBRL?: { bid?: string };
    };
    const usdBrl = Number(data.USDBRL?.bid || 0);
    const eurBrl = Number(data.EURBRL?.bid || 0);
    const btcBrl = Number(data.BTCBRL?.bid || 0);
    if (!usdBrl) return null;
    return { usdBrl, eurBrl, btcBrl, updatedAt: Date.now() };
  } catch {
    return null;
  }
}

export async function fetchTodoistTasks(token: string): Promise<TaskItem[]> {
  const clean = token.trim();
  if (!clean) return [];
  const res = await fetch('https://api.todoist.com/rest/v2/tasks', {
    headers: { Authorization: `Bearer ${clean}` },
  });
  if (!res.ok) throw new Error(`Todoist HTTP ${res.status}`);
  const items = (await res.json()) as Array<{
    id: string;
    content: string;
    due?: { string?: string } | null;
  }>;
  return items.slice(0, 20).map((it) => ({
    id: `td-${it.id}`,
    todoistId: it.id,
    title: it.content,
    time: it.due?.string || undefined,
    done: false,
    createdAt: Date.now(),
  }));
}

export async function createTodoistTask(token: string, content: string): Promise<boolean> {
  const clean = token.trim();
  if (!clean || !content.trim()) return false;
  const res = await fetch('https://api.todoist.com/rest/v2/tasks', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${clean}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ content: content.trim() }),
  });
  return res.ok;
}

export async function fetchWeatherForCity(city: string): Promise<WeatherSnapshot | null> {
  const cleanCity = city.trim() || 'São Paulo';
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=pt&format=json`
    );
    if (!geoRes.ok) return null;
    const geo = (await geoRes.json()) as {
      results?: Array<{ latitude: number; longitude: number; name: string }>;
    };
    const place = geo.results?.[0];
    if (!place) return null;

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`
    );
    if (!wxRes.ok) return null;
    const wx = (await wxRes.json()) as {
      current?: { temperature_2m: number; weather_code: number };
    };
    if (!wx.current) return null;

    return {
      tempC: Math.round(wx.current.temperature_2m),
      condition: WEATHER_CODES[wx.current.weather_code] || 'Tempo estável',
      city: place.name,
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export async function translateText(text: string, from = 'en', to = 'pt'): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return '';
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=${from}|${to}`
    );
    if (res.ok) {
      const data = (await res.json()) as { responseData?: { translatedText?: string } };
      if (data.responseData?.translatedText) return data.responseData.translatedText;
    }
  } catch {
    // offline fallback
  }
  return `[offline] Sem conexão com tradutor para: "${trimmed}"`;
}

export async function detectOllamaModels(baseUrl: string): Promise<string[]> {
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/tags`);
    if (!res.ok) return [];
    const data = (await res.json()) as { models?: Array<{ name: string }> };
    return (data.models || []).map((m) => m.name);
  } catch {
    return [];
  }
}

export async function testNvidiaConnection(
  baseUrl: string,
  model: string,
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, message: 'Informe sua chave nvapi-...' };
  const endpoint = `${(baseUrl || 'https://integrate.api.nvidia.com/v1').replace(/\/$/, '')}/chat/completions`;
  const res = await desktopBridge.llmPostJson(
    endpoint,
    {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    {
      model: model || 'meta/llama-3.3-70b-instruct',
      max_tokens: 16,
      temperature: 0.1,
      messages: [{ role: 'user', content: 'Responda apenas: OK' }],
    }
  );
  if (res.ok) return { ok: true, message: `NVIDIA conectada (${model}).` };
  return { ok: false, message: `Erro ${res.status || 'de rede'} na API NVIDIA.` };
}

function tryEvaluateMath(raw: string): string | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/quanto\s+[eé]\s*/g, '')
    .replace(/calcule\s*/g, '')
    .replace(/,/g, '.')
    .replace(/x/g, '*')
    .trim();

  if (!/^[0-9+\-*/().\s%]+$/.test(cleaned) || !/[0-9]/.test(cleaned)) return null;
  if (!/[+\-*/%]/.test(cleaned)) return null;

  try {
    const expr = cleaned.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
    const val = Function(`"use strict"; return (${expr});`)() as number;
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Number(val.toFixed(4)).toLocaleString('pt-BR');
    }
  } catch {
    return null;
  }
  return null;
}

// Unified Tool Schema (OpenAI / Ollama / Gemini compatible)
const TOOL_DEFINITIONS = [
  {
    name: 'open_app',
    description:
      'Abre um aplicativo ou URL no computador (ex: spotify, whatsapp, terminal, code, chrome, calc, explorer, discord, obs, settings, ou https://...).',
    parameters: {
      type: 'object',
      properties: { target: { type: 'string', description: 'Nome do aplicativo ou URL' } },
      required: ['target'],
    },
  },
  {
    name: 'media_control',
    description: 'Controla mídia ou volume geral do Windows.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['playpause', 'next', 'prev', 'mute', 'volup', 'voldown'],
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'set_app_volume',
    description:
      'Ajusta o volume isolado (0 a 100) ou silencia um aplicativo específico no Windows (ex: chrome, Spotify, Discord).',
    parameters: {
      type: 'object',
      properties: {
        appName: { type: 'string', description: 'Nome do processo/app (ex: chrome, Spotify)' },
        volumePercent: { type: 'number', description: 'Volume de 0 a 100' },
        muted: { type: 'boolean', description: 'true para silenciar, false para reativar' },
      },
      required: ['appName'],
    },
  },
  {
    name: 'set_power_plan',
    description: 'Altera o plano de energia do Windows (balanced, high-performance, power-saver).',
    parameters: {
      type: 'object',
      properties: {
        plan: { type: 'string', enum: ['balanced', 'high-performance', 'power-saver'] },
      },
      required: ['plan'],
    },
  },
  {
    name: 'create_task',
    description: 'Adiciona uma tarefa ou lembrete na agenda local do usuário.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Texto da tarefa' },
        time: { type: 'string', description: 'Horário opcional HH:MM' },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_note',
    description: 'Salva uma nota rápida local.',
    parameters: {
      type: 'object',
      properties: { text: { type: 'string', description: 'Conteúdo da nota' } },
      required: ['text'],
    },
  },
  {
    name: 'save_memory',
    description: 'Salva uma preferência ou fato pessoal do usuário na memória local.',
    parameters: {
      type: 'object',
      properties: { fact: { type: 'string', description: 'Fato para lembrar' } },
      required: ['fact'],
    },
  },
  {
    name: 'start_timer',
    description: 'Inicia um temporizador ou Pomodoro no topo da tela.',
    parameters: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Rótulo curto (ex: Foco)' },
        minutes: { type: 'number', description: 'Duração em minutos' },
      },
      required: ['minutes'],
    },
  },
  {
    name: 'prepare_whatsapp',
    description:
      'Prepara uma mensagem do WhatsApp para confirmação do usuário (nunca envia sem confirmação).',
    parameters: {
      type: 'object',
      properties: {
        recipient: { type: 'string', description: 'Nome do contato' },
        message: { type: 'string', description: 'Texto da mensagem' },
      },
      required: ['recipient', 'message'],
    },
  },
  {
    name: 'trigger_hotkey',
    description: 'Dispara um atalho de teclado no Windows (ex: Ctrl+Shift+M, Alt+F10, F9).',
    parameters: {
      type: 'object',
      properties: { combo: { type: 'string', description: 'Combinação de teclas' } },
      required: ['combo'],
    },
  },
  {
    name: 'get_pc_health',
    description: 'Retorna CPU, memória RAM, GPU, nota de saúde e processo mais pesado agora.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'toggle_privacy',
    description: 'Ativa ou desativa o borrão de privacidade na barra.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'open_focus_hud',
    description: 'Abre o Modo Foco em tela cheia.',
    parameters: { type: 'object', properties: {} },
  },
] as const;

interface ToolExecutionAccumulator {
  effects: AgentActionEffects;
  toolCalls: string[];
  whatsappDraft?: WhatsAppDraft;
}

async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  acc: ToolExecutionAccumulator
): Promise<string> {
  if (name === 'open_app') {
    const target = String(args.target || '');
    const res = await desktopBridge.openTarget(target);
    acc.toolCalls.push(`Abrir ${target}`);
    return res.message;
  }

  if (name === 'media_control') {
    const action = String(args.action || 'playpause') as
      | 'playpause'
      | 'next'
      | 'prev'
      | 'mute'
      | 'volup'
      | 'voldown';
    await desktopBridge.mediaControl(action);
    acc.toolCalls.push(`Mídia: ${action}`);
    return `Ação de mídia "${action}" executada.`;
  }

  if (name === 'set_app_volume') {
    const appName = String(args.appName || '');
    const vol = typeof args.volumePercent === 'number' ? args.volumePercent : undefined;
    const muted = typeof args.muted === 'boolean' ? args.muted : undefined;
    const res = await desktopBridge.setAppVolume(appName, vol, muted);
    acc.toolCalls.push(`Áudio: ${appName}`);
    return res.message;
  }

  if (name === 'set_power_plan') {
    const plan = String(args.plan || 'balanced') as PowerPlanId;
    const res = await desktopBridge.setPowerPlan(plan);
    acc.toolCalls.push(`Energia: ${plan}`);
    return res.message;
  }

  if (name === 'create_task') {
    const title = String(args.title || '').trim();
    const time = args.time ? String(args.time).trim() : undefined;
    if (title) {
      acc.effects.addTasks = [...(acc.effects.addTasks || []), { title, time }];
      acc.toolCalls.push('Nova tarefa');
      return `Tarefa "${title}" adicionada.`;
    }
    return 'Título vazio.';
  }

  if (name === 'create_note') {
    const text = String(args.text || '').trim();
    if (text) {
      acc.effects.addNotes = [...(acc.effects.addNotes || []), text];
      acc.toolCalls.push('Nota salva');
      return `Nota salva: "${text}".`;
    }
    return 'Nota vazia.';
  }

  if (name === 'save_memory') {
    const fact = String(args.fact || '').trim();
    if (fact) {
      acc.effects.addMemories = [...(acc.effects.addMemories || []), fact];
      acc.toolCalls.push('Memória salva');
      return `Fato salvo na memória local: "${fact}".`;
    }
    return 'Fato vazio.';
  }

  if (name === 'start_timer') {
    const minutes = Math.max(0.5, Math.min(180, Number(args.minutes) || 25));
    const label = String(args.label || `Timer ${minutes}m`);
    acc.effects.startTimer = { label, seconds: Math.round(minutes * 60) };
    acc.toolCalls.push(`Timer ${minutes}m`);
    return `Temporizador "${label}" iniciado (${minutes} min).`;
  }

  if (name === 'prepare_whatsapp') {
    const recipient = String(args.recipient || 'Contato');
    const message = String(args.message || '');
    acc.whatsappDraft = { id: `wa-${Date.now()}`, recipient, message };
    acc.toolCalls.push(`WhatsApp: ${recipient}`);
    return `Rascunho pronto para ${recipient}; aguardando confirmação do usuário.`;
  }

  if (name === 'trigger_hotkey') {
    const combo = String(args.combo || '');
    const res = await desktopBridge.sendHotkey(combo);
    acc.toolCalls.push(`Atalho ${combo}`);
    return res.message;
  }

  if (name === 'get_pc_health') {
    const tel = await desktopBridge.getTelemetry();
    acc.toolCalls.push('Telemetria PC');
    const top = tel.processes[0];
    return `Nota ${tel.score}/100, CPU ${tel.cpu}%, RAM ${tel.ramUsedGB}/${tel.ramTotalGB} GB (${tel.ramPercent}%).${
      tel.gpu?.tempC ? ` GPU ${tel.gpu.name} ${tel.gpu.usage ?? ''}% (${tel.gpu.tempC}°C).` : ''
    }${top ? ` Maior processo: ${top.name} (${top.memMB} MB).` : ''}`;
  }

  if (name === 'toggle_privacy') {
    acc.effects.togglePrivacy = true;
    acc.toolCalls.push('Privacidade');
    return 'Borrão de privacidade alternado.';
  }

  if (name === 'open_focus_hud') {
    acc.effects.openHud = true;
    acc.toolCalls.push('Modo Foco');
    return 'Modo foco aberto.';
  }

  return `Ferramenta "${name}" não reconhecida.`;
}

function buildSystemPrompt(ctx: AgentContext): string {
  const pending = ctx.tasks.filter((t) => !t.done).map((t) => t.title);
  const mems = ctx.memories.map((m) => `- ${m.text}`).join('\n');
  const tel = ctx.telemetry
    ? `CPU ${ctx.telemetry.cpu}%, RAM ${ctx.telemetry.ramUsedGB}/${ctx.telemetry.ramTotalGB} GB (${ctx.telemetry.ramPercent}%), nota ${ctx.telemetry.score}/100.`
    : 'Telemetria indisponível.';

  return [
    `Você é o Novva, assistente local no topo da tela para ${ctx.settings.userName || 'o usuário'}.`,
    'Responda em português do Brasil, curto, direto e natural. Sem rodeios, sem "Claro!", sem clichês de IA.',
    'Quando o pedido envolver ação no computador, agenda, áudio, timer, WhatsApp ou memória, use as ferramentas disponíveis em vez de apenas explicar.',
    `PC agora: ${tel}`,
    pending.length ? `Tarefas abertas: ${pending.slice(0, 6).join('; ')}.` : 'Sem tarefas abertas.',
    mems ? `Memória salva:\n${mems}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildRecentHistory(ctx: AgentContext): Array<{ role: 'user' | 'assistant'; content: string }> {
  return ctx.history
    .slice(-10)
    .filter((m) => m.content.trim().length > 0 || (m.attachments && m.attachments.length > 0))
    .map((m) => {
      const attachNote =
        m.attachments && m.attachments.length > 0
          ? `\n[Anexos: ${m.attachments.map((a) => a.name).join(', ')}]`
          : '';
      return { role: m.role, content: `${m.content}${attachNote}`.trim() };
    });
}

function buildTextWithAttachments(prompt: string, attachments?: ChatAttachment[]): string {
  if (!attachments || attachments.length === 0) return prompt;
  const blocks: string[] = [];
  for (const att of attachments) {
    if (att.kind === 'quote' && att.textContent) {
      blocks.push(`[Mensagem citada (${att.name})]:\n${att.textContent}`);
    } else if (att.kind === 'file') {
      if (att.textContent) {
        blocks.push(`[Arquivo anexado: ${att.name}]\n${att.textContent}`);
      } else {
        blocks.push(`[Arquivo anexado: ${att.name}${att.mimeType ? ` (${att.mimeType})` : ''}]`);
      }
    } else if (att.kind === 'image') {
      blocks.push(`[Imagem anexada: ${att.name}]`);
    }
  }
  const base = prompt.trim() || 'Analise o conteúdo anexado acima.';
  return blocks.length > 0 ? `${blocks.join('\n\n')}\n\n${base}` : base;
}

function extractImageAttachments(
  attachments?: ChatAttachment[]
): Array<{ mimeType: string; base64: string; dataUrl: string }> {
  if (!attachments || attachments.length === 0) return [];
  const list: Array<{ mimeType: string; base64: string; dataUrl: string }> = [];
  for (const att of attachments) {
    if (att.kind !== 'image' || !att.dataUrl) continue;
    const match = att.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      list.push({ mimeType: match[1], base64: match[2], dataUrl: att.dataUrl });
    }
  }
  return list;
}

function buildOpenAiUserContent(
  prompt: string,
  attachments?: ChatAttachment[]
): string | Array<Record<string, unknown>> {
  const fullText = buildTextWithAttachments(prompt, attachments);
  const images = extractImageAttachments(attachments);
  if (images.length === 0) return fullText;
  return [
    { type: 'text', text: fullText },
    ...images.map((img) => ({ type: 'image_url', image_url: { url: img.dataUrl } })),
  ];
}

async function runNvidiaNim(
  prompt: string,
  ctx: AgentContext,
  acc: ToolExecutionAccumulator
): Promise<string> {
  const { ai } = ctx.settings;
  const base = (ai.nvidiaBaseUrl || 'https://integrate.api.nvidia.com/v1').replace(/\/$/, '');
  const endpoint = `${base}/chat/completions`;
  const model = ai.nvidiaModel || 'meta/llama-3.3-70b-instruct';
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${ai.nvidiaApiKey.trim()}`,
  };

  const userContent = buildOpenAiUserContent(prompt, ctx.attachments);
  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: buildSystemPrompt(ctx) },
    ...buildRecentHistory(ctx),
    { role: 'user', content: userContent },
  ];

  const tools = TOOL_DEFINITIONS.map((t) => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  // Try with native tool calling first; if the chosen NIM model rejects tools or multimodal content, retry cleanly
  let res = await desktopBridge.llmPostJson(endpoint, headers, {
    model,
    temperature: 0.3,
    max_tokens: 1024,
    messages,
    tools,
    tool_choice: 'auto',
  });

  if (!res.ok && (res.status === 400 || res.status === 422)) {
    const fallbackMessages =
      typeof userContent === 'string'
        ? messages
        : [
            ...messages.slice(0, -1),
            { role: 'user', content: buildTextWithAttachments(prompt, ctx.attachments) },
          ];
    res = await desktopBridge.llmPostJson(endpoint, headers, {
      model,
      temperature: 0.3,
      max_tokens: 1024,
      messages: fallbackMessages,
    });
  }

  if (!res.ok) throw new Error(`NVIDIA respondeu ${res.status || 'erro de rede'}`);

  const data = JSON.parse(res.text) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id: string;
          function: { name: string; arguments: string };
        }>;
      };
    }>;
  };

  const firstMsg = data.choices?.[0]?.message;
  const calls = firstMsg?.tool_calls || [];

  const cleanText = (raw: string) =>
    raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  if (calls.length === 0) {
    const text = cleanText(firstMsg?.content || '') || 'Pronto.';
    ctx.onStreamToken?.(text);
    return text;
  }

  messages.push({
    role: 'assistant',
    content: firstMsg?.content || null,
    tool_calls: calls,
  });

  for (const call of calls) {
    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
    } catch {
      parsedArgs = {};
    }
    const output = await executeToolCall(call.function.name, parsedArgs, acc);
    messages.push({ role: 'tool', tool_call_id: call.id, content: output });
  }

  const follow = await desktopBridge.llmPostJson(endpoint, headers, {
    model,
    temperature: 0.3,
    max_tokens: 600,
    messages,
  });

  if (follow.ok) {
    const followData = JSON.parse(follow.text) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const finalText = cleanText(followData.choices?.[0]?.message?.content || '');
    if (finalText) {
      ctx.onStreamToken?.(finalText);
      return finalText;
    }
  }

  return acc.toolCalls.length ? `Executado: ${acc.toolCalls.join(', ')}.` : 'Concluído.';
}

async function runOpenAiCompatible(
  prompt: string,
  ctx: AgentContext,
  acc: ToolExecutionAccumulator
): Promise<string> {
  const { ai } = ctx.settings;
  const base = ai.openaiBaseUrl.replace(/\/$/, '') || 'https://api.openai.com/v1';
  const model = ai.openaiModel || 'gpt-4o-mini';
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${ai.openaiApiKey.trim()}`,
  };

  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: buildSystemPrompt(ctx) },
    ...buildRecentHistory(ctx),
    { role: 'user', content: buildOpenAiUserContent(prompt, ctx.attachments) },
  ];

  const tools = TOOL_DEFINITIONS.map((t) => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, temperature: 0.35, messages, tools, tool_choice: 'auto' }),
  });

  if (!res.ok) throw new Error(`API respondeu ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id: string;
          function: { name: string; arguments: string };
        }>;
      };
    }>;
  };

  const firstMsg = data.choices?.[0]?.message;
  const calls = firstMsg?.tool_calls || [];

  if (calls.length === 0) {
    const text = firstMsg?.content?.trim() || 'Feito.';
    ctx.onStreamToken?.(text);
    return text;
  }

  // Execute all tool calls requested by the model
  messages.push({
    role: 'assistant',
    content: firstMsg?.content || null,
    tool_calls: calls,
  });

  for (const call of calls) {
    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
    } catch {
      parsedArgs = {};
    }
    const output = await executeToolCall(call.function.name, parsedArgs, acc);
    messages.push({ role: 'tool', tool_call_id: call.id, content: output });
  }

  // Second turn: crisp final summary (streamed when supported)
  const follow = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ model, temperature: 0.3, messages, stream: true }),
  });

  if (follow.ok && follow.body) {
    return readSseStream(follow.body, ctx.onStreamToken);
  }

  return acc.toolCalls.length ? `Executado: ${acc.toolCalls.join(', ')}.` : 'Concluído.';
}

async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onToken?: (acc: string) => void
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) {
          full += delta;
          onToken?.(full);
        }
      } catch {
        // skip partial json
      }
    }
  }
  return full.trim() || 'Concluído.';
}

async function runOllama(
  prompt: string,
  ctx: AgentContext,
  acc: ToolExecutionAccumulator
): Promise<string> {
  const { ai } = ctx.settings;
  const endpoint = `${ai.ollamaUrl.replace(/\/$/, '')}/api/chat`;
  const model = ai.ollamaModel || 'llama3.2';

  const ollamaImages = extractImageAttachments(ctx.attachments).map((img) => img.base64);
  const ollamaUserMsg: Record<string, unknown> = {
    role: 'user',
    content: buildTextWithAttachments(prompt, ctx.attachments),
  };
  if (ollamaImages.length > 0) {
    ollamaUserMsg.images = ollamaImages;
  }

  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: buildSystemPrompt(ctx) },
    ...buildRecentHistory(ctx),
    ollamaUserMsg,
  ];

  const tools = TOOL_DEFINITIONS.map((t) => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));

  // First try native tool calling (non-streamed step so tool_calls come cleanly)
  let res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, stream: false, messages, tools }),
  });

  // Fallback for older Ollama models that don't support `tools`
  if (!res.ok) {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, stream: true, messages }),
    });
    if (!res.ok) throw new Error(`Ollama respondeu ${res.status}`);
    if (res.body) return readOllamaNdjsonStream(res.body, ctx.onStreamToken);
  }

  const data = (await res.json()) as {
    message?: {
      content?: string;
      tool_calls?: Array<{ function: { name: string; arguments: Record<string, unknown> } }>;
    };
  };

  const calls = data.message?.tool_calls || [];
  if (calls.length === 0) {
    const text = data.message?.content?.trim() || 'Pronto.';
    ctx.onStreamToken?.(text);
    return text;
  }

  messages.push({ role: 'assistant', content: data.message?.content || '', tool_calls: calls });
  for (const call of calls) {
    const output = await executeToolCall(call.function.name, call.function.arguments || {}, acc);
    messages.push({ role: 'tool', content: output });
  }

  const finalRes = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, stream: true, messages }),
  });

  if (finalRes.ok && finalRes.body) {
    return readOllamaNdjsonStream(finalRes.body, ctx.onStreamToken);
  }
  return `Executado: ${acc.toolCalls.join(', ')}.`;
}

async function readOllamaNdjsonStream(
  body: ReadableStream<Uint8Array>,
  onToken?: (acc: string) => void
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const json = JSON.parse(line) as { message?: { content?: string } };
        if (json.message?.content) {
          full += json.message.content;
          onToken?.(full);
        }
      } catch {
        // skip
      }
    }
  }
  return full.trim() || 'Concluído.';
}

async function runGemini(
  prompt: string,
  ctx: AgentContext,
  acc: ToolExecutionAccumulator
): Promise<string> {
  const { ai } = ctx.settings;
  const model = ai.geminiModel || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ai.geminiApiKey.trim())}`;

  const geminiImages = extractImageAttachments(ctx.attachments);
  const geminiUserParts: Array<Record<string, unknown>> = [
    { text: buildTextWithAttachments(prompt, ctx.attachments) },
    ...geminiImages.map((img) => ({
      inlineData: { mimeType: img.mimeType, data: img.base64 },
    })),
  ];

  const contents: Array<Record<string, unknown>> = [
    ...buildRecentHistory(ctx).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: geminiUserParts },
  ];

  const tools = [
    {
      functionDeclarations: TOOL_DEFINITIONS.map((t) => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      })),
    },
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemPrompt(ctx) }] },
      contents,
      tools,
    }),
  });

  if (!res.ok) throw new Error(`Gemini respondeu ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          functionCall?: { name: string; args?: Record<string, unknown> };
        }>;
      };
    }>;
  };

  const parts = data.candidates?.[0]?.content?.parts || [];
  const fnCalls = parts.filter((p) => p.functionCall);

  if (fnCalls.length === 0) {
    const text = parts
      .map((p) => p.text || '')
      .join('')
      .trim();
    ctx.onStreamToken?.(text);
    return text || 'Pronto.';
  }

  contents.push({ role: 'model', parts });
  const responseParts: Array<Record<string, unknown>> = [];

  for (const item of fnCalls) {
    const fc = item.functionCall!;
    const out = await executeToolCall(fc.name, fc.args || {}, acc);
    responseParts.push({
      functionResponse: { name: fc.name, response: { result: out } },
    });
  }

  contents.push({ role: 'user', parts: responseParts });

  const follow = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemPrompt(ctx) }] },
      contents,
      tools,
    }),
  });

  if (follow.ok) {
    const followData = (await follow.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const finalText = (followData.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || '')
      .join('')
      .trim();
    if (finalText) {
      ctx.onStreamToken?.(finalText);
      return finalText;
    }
  }

  return `Executado: ${acc.toolCalls.join(', ')}.`;
}

const PT_HOURS: Record<string, number> = {
  uma: 1,
  um: 1,
  duas: 2,
  dois: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
};

export function parseNaturalReminderTime(raw: string): { triggerAt: number; label: string } | null {
  const s = raw.toLowerCase().trim();
  const now = new Date();

  const buildAt = (h: number, m: number) => {
    const target = new Date(now);
    target.setHours(h, m, 0, 0);
    if (target.getTime() <= now.getTime() + 1000) {
      target.setDate(target.getDate() + 1);
    }
    const label = target.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return { triggerAt: target.getTime(), label };
  };

  // Relative: "daqui a 15 minutos", "em 2 horas", "+10m"
  const relMatch = s.match(/(?:daqui\s+a|em|\+)\s*(\d+)\s*(seg|segundo|segundos|s|min|minuto|minutos|m|hora|horas|h)\b/i);
  if (relMatch) {
    const val = Math.max(1, Number(relMatch[1]));
    const unit = relMatch[2].toLowerCase();
    const mult = unit.startsWith('h') ? 3600 : unit.startsWith('s') ? 1 : 60;
    const triggerAt = Date.now() + val * mult * 1000;
    const label = new Date(triggerAt).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return { triggerAt, label };
  }

  // "meio-dia" / "meio dia" / "meia-noite"
  if (/meio[\s-]dia\s+e\s+meia/.test(s)) return buildAt(12, 30);
  if (/meio[\s-]dia/.test(s)) return buildAt(12, 0);
  if (/meia[\s-]noite\s+e\s+meia/.test(s)) return buildAt(0, 30);
  if (/meia[\s-]noite/.test(s)) return buildAt(0, 0);

  // Spoken Portuguese: "três e meia", "oito e quinze", "sete da noite"
  const spoken = s.match(
    /\b(uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?:\s+horas?)?(?:\s+e\s+(meia|quinze|trinta|quarenta\s+e\s+cinco|\d{1,2}))?(?:\s+da\s+(manh[aã]|tarde|noite))?/i
  );
  if (spoken) {
    let h = PT_HOURS[spoken[1].toLowerCase()] ?? 0;
    const minRaw = (spoken[2] || '').toLowerCase();
    let m = 0;
    if (minRaw === 'meia' || minRaw === 'trinta') m = 30;
    else if (minRaw === 'quinze') m = 15;
    else if (minRaw.includes('quarenta')) m = 45;
    else if (/^\d{1,2}$/.test(minRaw)) m = Math.min(59, Number(minRaw));
    const period = (spoken[3] || '').toLowerCase();
    if ((period === 'tarde' || period === 'noite') && h < 12) h += 12;
    else if (!period && h <= 6 && now.getHours() >= 12) h += 12;
    return buildAt(h % 24, m);
  }

  // Digital: "14:30", "14h30", "19h", "8:05"
  const dig = s.match(/\b(\d{1,2})\s*(?::|h)\s*(\d{1,2})?\b/i);
  if (dig) {
    const h = Math.min(23, Number(dig[1]));
    const m = dig[2] ? Math.min(59, Number(dig[2])) : 0;
    return buildAt(h, m);
  }

  return null;
}

export async function runAgentCommand(rawInput: string, ctx: AgentContext): Promise<AgentResult> {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  // 0a. Instant Custom Phrases (0ms response, optional recorded voice clip)
  const matchedPhrase = (ctx.phrases || []).find(
    (p) => p.trigger.trim() && lower === p.trigger.trim().toLowerCase()
  );
  if (matchedPhrase) {
    return {
      reply: matchedPhrase.reply || 'Frase executada.',
      actionTag: 'Frase',
      mood: 'happy',
      playAudioDataUrl: matchedPhrase.audioDataUrl,
      xpGain: 3,
    };
  }

  // 0a2. Custom taught shortcuts ("Ensinar a abrir coisas")
  const taughtShortcuts = ctx.customShortcuts || [];
  if (taughtShortcuts.length > 0) {
    const cleanedOpen = lower.replace(/^(?:abre|abrir|inicia|iniciar|executa|executar)\s+(?:o\s+|a\s+)?/i, '').trim();
    const matchedShortcut = taughtShortcuts.find(
      (s) =>
        s.name.trim() &&
        (lower === s.name.trim().toLowerCase() || cleanedOpen === s.name.trim().toLowerCase())
    );
    if (matchedShortcut) {
      const res = await desktopBridge.openTarget(matchedShortcut.target);
      return {
        reply: res.ok
          ? `Abrindo ${matchedShortcut.name}.`
          : res.message,
        actionTag: 'Função',
        toolCalls: [`Abrir ${matchedShortcut.name}`],
        mood: res.ok ? 'done' : 'alert',
        xpGain: 4,
      };
    }
  }

  // 0. Custom voice-to-hotkey macros
  const matchedMacro = ctx.macros.find(
    (m) => m.phrase.trim() && lower === m.phrase.trim().toLowerCase()
  );
  if (matchedMacro) {
    const res = await desktopBridge.sendHotkey(matchedMacro.hotkey);
    return {
      reply: res.ok
        ? `Macro "${matchedMacro.label}" executada (${matchedMacro.hotkey}).`
        : res.message,
      actionTag: 'Macro',
      toolCalls: [`Atalho ${matchedMacro.hotkey}`],
      mood: res.ok ? 'done' : 'alert',
      xpGain: 5,
    };
  }

  // 0b. Custom Webhooks / Home Assistant / n8n / Make / Zapier
  const matchedWebhook = ctx.webhooks.find(
    (w) =>
      (w.triggerPhrase.trim() && lower.includes(w.triggerPhrase.trim().toLowerCase())) ||
      (w.name.trim() && lower === w.name.trim().toLowerCase())
  );
  if (matchedWebhook) {
    const res = await desktopBridge.triggerWebhook(matchedWebhook);
    return {
      reply: `${matchedWebhook.name}: ${res.message}`,
      actionTag: 'Automação',
      toolCalls: [matchedWebhook.name],
      mood: res.ok ? 'done' : 'alert',
      xpGain: 5,
    };
  }

  // 0c. Custom multi-step Functions / Routines (supports "Novva, é hora do trabalho", "vamos trabalhar", Spotify tracks, multi-apps, timers)
  const normalizeTrigger = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const assistantNorm = normalizeTrigger(ctx.settings.assistantName || 'novva');
  const normInput = normalizeTrigger(input)
    .replace(new RegExp(`^(?:(?:ei|hey|oi|ola|fala)\\s+)?(?:${assistantNorm}|novva|nova)\\s+`, 'i'), '')
    .replace(/^(?:e\s+|agora\s+e\s+|ativar\s+|iniciar\s+|executar\s+|rodar\s+)/i, '')
    .trim();

  const matchedRoutine = ctx.routines.find((r) => {
    const trig = normalizeTrigger(r.triggerPhrase || '');
    const rName = normalizeTrigger(r.name || '');
    if (trig && (normInput === trig || normInput.includes(trig) || normalizeTrigger(input).includes(trig))) {
      return true;
    }
    if (rName && (normInput === rName || normInput === `modo ${rName}`)) {
      return true;
    }
    return false;
  });

  if (matchedRoutine) {
    const doneSteps: string[] = [];
    const effects: AgentActionEffects = {};

    for (const step of matchedRoutine.steps) {
      const val = (step.value || '').trim();
      if (!val) continue;

      if (step.type === 'open') {
        await desktopBridge.openTarget(val);
        doneSteps.push(`Abrir ${val}`);
      } else if (step.type === 'spotify') {
        await desktopBridge.openTarget(`spotify-play:${val}`);
        doneSteps.push(`Spotify: ${val}`);
      } else if (step.type === 'timer') {
        const mins = Math.max(1, Number(val.replace(/[^\d.]/g, '')) || 25);
        effects.startTimer = { label: matchedRoutine.name, seconds: Math.round(mins * 60) };
        doneSteps.push(`Timer ${mins}m`);
      } else if (step.type === 'webhook') {
        await desktopBridge.triggerWebhook({ url: val, method: 'POST' });
        doneSteps.push('Webhook');
      } else if (step.type === 'command') {
        const cmdNorm = normalizeTrigger(val);
        if (cmdNorm.includes('modo game') || cmdNorm.includes('gamer')) {
          effects.toggleGameMode = true;
          doneSteps.push('Modo Game');
        } else if (cmdNorm.includes('modo foco') || cmdNorm.includes('hud')) {
          effects.openHud = true;
          doneSteps.push('Modo Foco');
        } else if (cmdNorm.includes('privacidade') || cmdNorm.includes('borrao')) {
          effects.togglePrivacy = true;
          doneSteps.push('Privacidade');
        } else if (/^(tocar|pausar|play|pause|proxima|anterior)/.test(cmdNorm)) {
          const action = cmdNorm.includes('proxima')
            ? 'next'
            : cmdNorm.includes('anterior')
              ? 'prev'
              : 'playpause';
          await desktopBridge.mediaControl(action);
          doneSteps.push(`Mídia (${action})`);
        } else {
          await desktopBridge.openTarget(val);
          doneSteps.push(val);
        }
      }
    }

    return {
      reply: `Função "${matchedRoutine.name}" executada (${doneSteps.join(' · ') || 'sem passos'}).`,
      actionTag: 'Função',
      toolCalls: doneSteps,
      mood: 'happy',
      xpGain: 10,
      effects: Object.keys(effects).length > 0 ? effects : undefined,
    };
  }

  // 0d. Read clipboard aloud
  if (/^(l[eê]\s+o\s+que\s+eu\s+copiei|ler\s+[aá]rea\s+de\s+transfer[eê]ncia|l[eê]\s+isso)$/i.test(lower)) {
    const clip = await desktopBridge.getClipboard();
    if (!clip.trim()) {
      return { reply: 'A área de transferência está vazia.', actionTag: 'Leitor', mood: 'surprised' };
    }
    return {
      reply: clip.trim().slice(0, 420),
      actionTag: 'Leitor',
      mood: 'speaking',
    };
  }

  // 0e. Live quotes (Dólar / Euro / Bitcoin)
  if (/^(cota[cç][oõ]es|d[oó]lar|bitcoin|euro|mercado)$/i.test(lower)) {
    const q = ctx.quotes || (await fetchQuotes());
    if (!q) return { reply: 'Sem conexão para buscar cotações.', actionTag: 'Mercado', mood: 'alert' };
    return {
      reply: `Dólar R$ ${q.usdBrl.toFixed(2)} · Euro R$ ${q.eurBrl.toFixed(2)} · Bitcoin R$ ${Math.round(q.btcBrl).toLocaleString('pt-BR')}.`,
      actionTag: 'Mercado',
      mood: 'cool',
    };
  }

  // 0e2. Email inbox check ("tenho e-mail novo?", "ler e-mails", "caixa de entrada")
  if (/(tenho\s+e-?mail|e-?mails?\s+novos?|meus\s+e-?mails?|caixa\s+de\s+entrada|ler\s+e-?mail)/i.test(lower)) {
    const imap = ctx.settings.imap;
    if (!imap?.user?.trim() || !imap?.password?.trim()) {
      return {
        reply: 'Configure seu e-mail IMAP (Gmail, Outlook, Yahoo ou iCloud) em Ajustes → Integrações.',
        actionTag: 'E-mail',
        mood: 'surprised',
        effects: { openSettings: true },
      };
    }
    const res = await desktopBridge.fetchEmails({ ...imap, limit: 5 });
    if (!res.ok) {
      return { reply: `Não consegui ler seus e-mails: ${res.message}`, actionTag: 'E-mail', mood: 'alert' };
    }
    if (res.emails.length === 0) {
      return { reply: 'Sua caixa de entrada está vazia.', actionTag: 'E-mail', mood: 'done' };
    }
    const summary = res.emails
      .slice(0, 4)
      .map((m) => `• ${m.unread ? '[Novo] ' : ''}${m.from}: ${m.subject}`)
      .join('\n');
    return {
      reply: `${res.unreadCount ?? 0} não lido(s). Últimos e-mails:\n${summary}`,
      actionTag: 'E-mail',
      mood: 'happy',
      effects: { openTab: 'workspace' },
    };
  }

  // 0e3. Calendar / Next meeting ("próxima reunião", "minha agenda", "meus compromissos")
  if (/(pr[oó]xima\s+reuni[aã]o|tenho\s+reuni[aã]o|compromissos?\s+de\s+hoje|calend[aá]rio)/i.test(lower)) {
    const icsUrl = ctx.settings.calendarIcsUrl?.trim();
    if (!icsUrl) {
      return {
        reply: 'Adicione o link .ics do seu Google Calendar ou Outlook em Ajustes → Integrações.',
        actionTag: 'Agenda',
        mood: 'surprised',
        effects: { openSettings: true },
      };
    }
    const res = await desktopBridge.fetchCalendar(icsUrl);
    if (!res.ok) {
      return { reply: `Erro ao consultar calendário: ${res.message}`, actionTag: 'Agenda', mood: 'alert' };
    }
    if (res.events.length === 0) {
      return { reply: 'Nenhum compromisso agendado para os próximos 7 dias.', actionTag: 'Agenda', mood: 'done' };
    }
    const lines = res.events.slice(0, 4).map((ev) => {
      const dt = new Date(ev.startAt).toLocaleString('pt-BR', {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      return `• ${dt} — ${ev.title}${ev.meetingUrl ? ' (link pronto)' : ''}`;
    });
    return {
      reply: `Próximos compromissos:\n${lines.join('\n')}`,
      actionTag: 'Agenda',
      mood: 'happy',
      effects: { openTab: 'workspace' },
    };
  }

  // 0f. Coding CLI bridge ("peça para o claude code fazer ...", "pede pro codex ...", "roda no gemini cli ...")
  const cliMatch = input.match(
    /^(?:(?:ei|oi|fala)?\s*(?:novva|nova)[,.\s]+)?(?:usa(?:r)?\s+o\s+|pe[cç]a\s+(?:pro|para\s+o)\s+|pede\s+(?:pro|para\s+o)\s+|manda\s+(?:pro|para\s+o)\s+|roda(?:r)?\s+no\s+|executa(?:r)?\s+no\s+)?(claude\s*code|claude|codex|gemini\s*cli)\s*(?:para|pra|fazer|:|-)?\s*(.*)$/i
  );
  if (cliMatch) {
    const rawCli = cliMatch[1].toLowerCase();
    const cli: CodingCliId = rawCli.includes('codex')
      ? 'codex'
      : rawCli.includes('gemini')
        ? 'gemini'
        : 'claude';
    const cliPrompt = (cliMatch[2] || '').trim();
    const cliLabel = cli === 'claude' ? 'Claude Code' : cli === 'codex' ? 'Codex' : 'Gemini CLI';
    return {
      reply: cliPrompt
        ? `Preparei a tarefa para o ${cliLabel}. Confirme a pasta, o arquivo e aprove no pop-up abaixo da ilha.`
        : `Informe o que deseja enviar para o ${cliLabel} no pop-up de aprovação.`,
      actionTag: 'CLI',
      mood: 'thinking',
      effects: {
        runCli: { cli, prompt: cliPrompt },
      },
    };
  }

  // 0g. Natural Reminders with optional urgency ("me lembra de X às 14h30", "lembrete urgente ...")
  const remMatch = input.match(
    /^(?:me\s+lembr(?:a|e)\s+(?:de\s+)?|lembrete\s*(urgente\s*)?(?:de\s+)?|alarme\s*(urgente\s*)?(?:para\s+|de\s+)?|avisa(?:r)?\s+(?:de\s+|para\s+)?)(.+)$/i
  );
  if (remMatch) {
    const urgent = Boolean(remMatch[1] || remMatch[2] || /\burgente\b|\bprioridade\b|\balarme\b/i.test(input));
    const body = (remMatch[3] || '').trim();
    const parsedTime = parseNaturalReminderTime(body);
    if (parsedTime) {
      const cleanTitle = body
        .replace(
          /\b(?:daqui\s+a|em|\+)\s*\d+\s*(?:seg|segundo|segundos|s|min|minuto|minutos|m|hora|horas|h)\b/gi,
          ''
        )
        .replace(/\b(?:[aà]s?|ao|para\s+as|pro)?\s*(?:meio[\s-]dia(?:\s+e\s+meia)?|meia[\s-]noite(?:\s+e\s+meia)?|\d{1,2}\s*(?::|h)\s*\d{0,2})\b/gi, '')
        .replace(/\b(?:urgente|alarme)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const title = cleanTitle || 'Lembrete';
      return {
        reply: `${urgent ? 'Alarme urgente' : 'Lembrete'} criado para ${parsedTime.label}: "${title}".`,
        actionTag: urgent ? 'Urgente' : 'Lembrete',
        mood: 'done',
        xpGain: 6,
        effects: {
          addReminders: [
            {
              title,
              triggerAt: parsedTime.triggerAt,
              urgent,
              fullscreen: urgent,
            },
          ],
        },
      };
    }
  }

  // 1. Morning routine / Briefing (with weather + quotes + tasks + PC health)
  if (/^(bom dia|resumo|briefing|como est[aá] meu dia)/i.test(lower)) {
    const wx = ctx.weather || (await fetchWeatherForCity(ctx.settings.city));
    const q = ctx.quotes || (await fetchQuotes());
    const pending = ctx.tasks.filter((t) => !t.done);
    const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const parts = [
      `Agora são ${nowStr}.`,
      wx ? `${wx.city}: ${wx.tempC}°C, ${wx.condition.toLowerCase()}.` : null,
      q ? `Dólar R$ ${q.usdBrl.toFixed(2)}.` : null,
      pending.length
        ? `${pending.length} ${pending.length === 1 ? 'tarefa aberta' : 'tarefas abertas'}: ${pending
            .slice(0, 3)
            .map((t) => t.title)
            .join(', ')}.`
        : 'Nenhuma tarefa aberta.',
      ctx.telemetry
        ? `PC em ${ctx.telemetry.score}/100 (CPU ${ctx.telemetry.cpu}%, RAM ${ctx.telemetry.ramPercent}%).`
        : null,
    ].filter(Boolean);

    return { reply: parts.join(' '), actionTag: 'Rotina', mood: 'happy', xpGain: 5 };
  }

  // 2. Per-app volume natural command ("volume do spotify em 40", "abaixa o som do chrome", "muta o discord")
  const appVolExact = lower.match(
    /^(?:volume\s+(?:do|da|de)\s+|coloca\s+(?:o\s+|a\s+)?)?([a-z0-9._-]+)\s+(?:em|para|no)\s+(\d{1,3})\s*%?$/i
  );
  if (appVolExact) {
    const appName = appVolExact[1];
    const pct = Number(appVolExact[2]);
    const res = await desktopBridge.setAppVolume(appName, pct);
    return { reply: res.message, actionTag: 'Áudio', toolCalls: [`${appName} ${pct}%`] };
  }

  const appVolStep = lower.match(
    /^(abaixa|diminui|aumenta|sobe|silencia|muta|desmuta)\s+(?:o\s+som\s+(?:do|da)\s+|o\s+volume\s+(?:do|da)\s+|o\s+|a\s+)?([a-z0-9._-]+)$/i
  );
  if (appVolStep && !['som', 'volume', 'áudio', 'audio', 'pc'].includes(appVolStep[2])) {
    const verb = appVolStep[1];
    const appName = appVolStep[2];
    if (verb === 'silencia' || verb === 'muta') {
      const res = await desktopBridge.setAppVolume(appName, undefined, true);
      return { reply: res.message, actionTag: 'Áudio', toolCalls: [`Mutar ${appName}`] };
    }
    if (verb === 'desmuta') {
      const res = await desktopBridge.setAppVolume(appName, undefined, false);
      return { reply: res.message, actionTag: 'Áudio', toolCalls: [`Reativar ${appName}`] };
    }
    const sessions = await desktopBridge.getAudioSessions();
    const match = sessions.find((s) => s.name.toLowerCase().includes(appName));
    const current = match ? match.volume : 50;
    const next = verb === 'abaixa' || verb === 'diminui' ? Math.max(0, current - 20) : Math.min(100, current + 20);
    const res = await desktopBridge.setAppVolume(appName, next);
    return { reply: res.message, actionTag: 'Áudio', toolCalls: [`${appName} ${next}%`] };
  }

  // 3. Game Mode
  if (/^(modo game|modo jogo|ativar modo game|sair do modo game)/i.test(lower)) {
    return {
      reply: 'Modo Game alternado.',
      actionTag: 'Game',
      effects: { toggleGameMode: true, openTab: 'system' },
    };
  }

  // 4. System health check & PC diagnostic
  if (
    /(como est[aá] o pc|sa[uú]de do pc|status do pc|uso de cpu|uso de ram|verific(?:a|ar)\s+(?:o\s+|meu\s+)?pc|pc\s+(?:est[aá]\s+)?travando)/i.test(
      lower
    )
  ) {
    const tel = ctx.telemetry || (await desktopBridge.getTelemetry());
    const heaviest = tel.processes[0];
    return {
      reply: `Nota ${tel.score}/100. CPU ${tel.cpu}%, memória ${tel.ramUsedGB}/${tel.ramTotalGB} GB (${tel.ramPercent}%).${
        tel.gpu?.tempC ? ` GPU ${tel.gpu.tempC}°C.` : ''
      }${heaviest ? ` Maior processo: ${heaviest.name} (${heaviest.memMB} MB).` : ''}`,
      actionTag: 'Sistema',
      effects: { openTab: 'system' },
    };
  }

  // 5. WhatsApp draft (always asks confirmation)
  const waMatch = input.match(
    /^(?:avisa|manda(?:\s+no\s+whatsapp)?|whatsapp)\s+(?:para\s+|pro\s+|pra\s+|a\s+|o\s+)?([^:,]+?)(?:\s+que\s+|:\s*)(.+)$/i
  );
  if (waMatch) {
    const recipient = waMatch[1].trim();
    const message = waMatch[2].trim();
    return {
      reply: `Mensagem pronta para ${recipient}. Confirme para abrir no WhatsApp.`,
      actionTag: 'WhatsApp',
      whatsappDraft: { id: `wa-${Date.now()}`, recipient, message },
    };
  }

  // 6. Open application or URL
  const openMatch = input.match(/^(?:abre|abrir|inicia|iniciar)\s+(?:o\s+|a\s+)?(.+)$/i);
  if (openMatch) {
    const target = openMatch[1].trim().replace(/\.$/, '');
    const res = await desktopBridge.openTarget(target);
    return { reply: res.message, actionTag: 'Atalho' };
  }

  // 7. Remember personal fact
  const memMatch = input.match(/^(?:lembra que|lembre que|memoriza|guarda que)\s+(.+)$/i);
  if (memMatch) {
    const fact = memMatch[1].trim();
    return {
      reply: `Salvo na memória local: "${fact}".`,
      actionTag: 'Memória',
      effects: { addMemories: [fact] },
    };
  }

  // 8. Create note
  const noteMatch = input.match(/^(?:anota|anote|nota)\s*:?\s+(.+)$/i);
  if (noteMatch) {
    const note = noteMatch[1].trim();
    return {
      reply: `Anotado: "${note}".`,
      actionTag: 'Nota',
      effects: { addNotes: [note] },
    };
  }

  // 9. Create task
  const taskMatch = input.match(/^(?:tarefa|lembrete|adiciona tarefa|me lembra de)\s*:?\s+(.+)$/i);
  if (taskMatch) {
    const task = taskMatch[1].trim();
    return {
      reply: `Tarefa adicionada: "${task}".`,
      actionTag: 'Tarefa',
      effects: { addTasks: [{ title: task }] },
    };
  }

  // 10. Timer / Pomodoro
  const timerMatch = lower.match(
    /^(?:timer|temporizador|pomodoro|conta)\s*(\d+)?\s*(min|minutos|seg|segundos|s|m)?/
  );
  if (timerMatch) {
    const isPomodoro = lower.startsWith('pomodoro');
    const amount = timerMatch[1] ? Number(timerMatch[1]) : isPomodoro ? 25 : 5;
    const isSec = timerMatch[2] && timerMatch[2].startsWith('s');
    const seconds = Math.max(10, Math.min(7200, isSec ? amount : amount * 60));
    const label = isPomodoro ? 'Foco' : `Timer ${amount}${isSec ? 's' : 'm'}`;
    return {
      reply: `${label} iniciado no topo da tela.`,
      actionTag: 'Timer',
      effects: { startTimer: { label, seconds } },
    };
  }

  // 11. Master media & volume controls
  if (/^(pausa|pausar|play|tocar|toca m[uú]sica|continua m[uú]sica)$/i.test(lower)) {
    await desktopBridge.mediaControl('playpause');
    return { reply: 'Reprodução alternada.', actionTag: 'Mídia' };
  }
  if (/^(pr[oó]xima|pula|pular m[uú]sica|avan[cç]a)$/i.test(lower)) {
    await desktopBridge.mediaControl('next');
    return { reply: 'Próxima faixa.', actionTag: 'Mídia' };
  }
  if (/^(anterior|volta m[uú]sica)$/i.test(lower)) {
    await desktopBridge.mediaControl('prev');
    return { reply: 'Faixa anterior.', actionTag: 'Mídia' };
  }
  if (/^(silencia|muta|mudo|mute)$/i.test(lower)) {
    await desktopBridge.mediaControl('mute');
    return { reply: 'Áudio geral alternado.', actionTag: 'Áudio' };
  }
  if (/^(aumenta o som|aumenta volume|sobe volume)$/i.test(lower)) {
    await desktopBridge.mediaControl('volup');
    return { reply: 'Volume aumentado.', actionTag: 'Áudio' };
  }
  if (/^(abaixa o som|diminui volume|baixa volume)$/i.test(lower)) {
    await desktopBridge.mediaControl('voldown');
    return { reply: 'Volume reduzido.', actionTag: 'Áudio' };
  }

  // 12. Translate
  const trMatch = input.match(/^(?:traduz|traduzir|traduzi)\s*:?\s+(.+)$/i);
  if (trMatch) {
    const source = trMatch[1].trim();
    const translated = await translateText(source, 'en', 'pt');
    return {
      reply: translated,
      actionTag: 'Tradutor',
      effects: { translatePayload: { source, translated } },
    };
  }

  // 13. Privacy blur & Focus HUD
  if (/^(borr[aã]o|privacidade|esconder tela|ocultar)/i.test(lower)) {
    return {
      reply: 'Modo privacidade alternado.',
      actionTag: 'Privacidade',
      effects: { togglePrivacy: true },
    };
  }
  if (/^(modo foco|foco total|hud|jarvis|tela cheia)/i.test(lower)) {
    return {
      reply: 'Abrindo modo foco.',
      actionTag: 'Foco',
      effects: { openHud: true },
    };
  }

  // 14. Quick math
  const mathVal = tryEvaluateMath(input);
  if (mathVal !== null) {
    return { reply: `Resultado: ${mathVal}`, actionTag: 'Cálculo' };
  }

  // 15. Autonomous LLM with Tool Calling + Multi-Turn + Streaming (+ Auto-Free Failover)
  const { ai } = ctx.settings;
  if (ai.provider !== 'local-rules') {
    const acc: ToolExecutionAccumulator = { effects: {}, toolCalls: [] };

    const runClaude = async (): Promise<string> => {
      const key = (ai.claudeApiKey || '').trim();
      if (!key) throw new Error('Sem chave Anthropic Claude');
      const res = await desktopBridge.llmPostJson(
        'https://api.anthropic.com/v1/messages',
        {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        {
          model: ai.claudeModel || 'claude-3-5-sonnet-latest',
          max_tokens: 768,
          system: buildSystemPrompt(ctx),
          messages: [
            ...buildRecentHistory(ctx).map((m) => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: m.content,
            })),
            { role: 'user', content: buildTextWithAttachments(input, ctx.attachments) },
          ],
        }
      );
      if (!res.ok) throw new Error(`Claude HTTP ${res.status}`);
      const parsed = JSON.parse(res.text) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = (parsed.content || [])
        .filter((b) => b.type === 'text' && b.text)
        .map((b) => b.text)
        .join('\n')
        .trim();
      ctx.onStreamToken?.(text || 'Pronto.');
      return text || 'Pronto.';
    };

    const runGroqDedicated = async (): Promise<string> => {
      const key = (ai.groqApiKey || (ai.openaiBaseUrl.includes('groq') ? ai.openaiApiKey : '')).trim();
      if (!key) throw new Error('Sem chave Groq');
      const groqCtx: AgentContext = {
        ...ctx,
        settings: {
          ...ctx.settings,
          ai: {
            ...ai,
            openaiBaseUrl: 'https://api.groq.com/openai/v1',
            openaiModel: ai.groqModel || 'llama-3.3-70b-versatile',
            openaiApiKey: key,
          },
        },
      };
      return runOpenAiCompatible(input, groqCtx, acc);
    };

    if (ai.provider === 'auto-free') {
      const attempts: Array<{ tag: string; run: () => Promise<string> }> = [];
      const hasGroq = Boolean(
        ai.groqApiKey?.trim() || (ai.openaiBaseUrl.includes('groq') && ai.openaiApiKey?.trim())
      );
      if (hasGroq) attempts.push({ tag: 'Groq (Auto)', run: runGroqDedicated });
      if (ai.geminiApiKey?.trim()) {
        attempts.push({ tag: 'Gemini (Auto)', run: () => runGemini(input, ctx, acc) });
      }
      if (ai.nvidiaApiKey?.trim()) {
        attempts.push({ tag: 'NVIDIA (Auto)', run: () => runNvidiaNim(input, ctx, acc) });
      }
      if (ai.openaiApiKey?.trim() && !ai.openaiBaseUrl.includes('groq')) {
        attempts.push({ tag: 'OpenAI (Auto)', run: () => runOpenAiCompatible(input, ctx, acc) });
      }

      if (attempts.length === 0) {
        return {
          reply:
            'Conecte pelo menos uma IA grátis (Groq, Gemini ou NVIDIA) na janela em Cérebro (IA) para usar o modo Automático grátis.',
          actionTag: 'Cérebro',
          effects: { openSettings: true },
        };
      }

      const errors: string[] = [];
      for (const attempt of attempts) {
        try {
          const reply = await attempt.run();
          return {
            reply,
            actionTag: attempt.tag,
            toolCalls: acc.toolCalls.length ? acc.toolCalls : undefined,
            whatsappDraft: acc.whatsappDraft,
            effects: Object.keys(acc.effects).length ? acc.effects : undefined,
          };
        } catch (err) {
          errors.push(`${attempt.tag}: ${err instanceof Error ? err.message : 'falha'}`);
        }
      }

      return {
        reply: `Nenhuma IA grátis respondeu agora (${errors.join(' · ')}). Verifique suas chaves em Cérebro (IA).`,
        actionTag: 'Erro de IA',
      };
    }

    try {
      let reply = '';
      let tag = 'IA';
      if (ai.provider === 'ollama') {
        tag = 'Ollama';
        reply = await runOllama(input, ctx, acc);
      } else if (ai.provider === 'nvidia' && ai.nvidiaApiKey.trim()) {
        tag = 'NVIDIA';
        reply = await runNvidiaNim(input, ctx, acc);
      } else if (ai.provider === 'openai' && (ai.openaiApiKey.trim() || (ai.openaiBaseUrl.includes('groq') && ai.groqApiKey?.trim()))) {
        if (ai.openaiBaseUrl.includes('groq') && ai.groqApiKey?.trim() && !ai.openaiApiKey.trim()) {
          tag = 'Groq';
          reply = await runGroqDedicated();
        } else {
          tag = ai.openaiBaseUrl.includes('groq')
            ? 'Groq'
            : ai.openaiBaseUrl.includes('openrouter')
              ? 'OpenRouter'
              : 'OpenAI';
          reply = await runOpenAiCompatible(input, ctx, acc);
        }
      } else if (ai.provider === 'gemini' && ai.geminiApiKey.trim()) {
        tag = 'Gemini';
        reply = await runGemini(input, ctx, acc);
      } else if (ai.provider === 'claude' && ai.claudeApiKey?.trim()) {
        tag = 'Claude';
        reply = await runClaude();
      } else {
        return {
          reply: 'Adicione uma chave de API em Cérebro (IA) ou selecione Ollama local.',
          actionTag: 'Cérebro',
          effects: { openSettings: true },
        };
      }

      return {
        reply,
        actionTag: tag,
        toolCalls: acc.toolCalls.length ? acc.toolCalls : undefined,
        whatsappDraft: acc.whatsappDraft,
        effects: Object.keys(acc.effects).length ? acc.effects : undefined,
      };
    } catch (err) {
      return {
        reply: `Falha ao conectar no provedor (${err instanceof Error ? err.message : 'erro de rede'}). Confira endpoint/chave em Cérebro (IA).`,
        actionTag: 'Erro de IA',
      };
    }
  }

  // 16. Crisp offline fallback
  if (ctx.attachments && ctx.attachments.length > 0) {
    return {
      reply: `Recebi ${ctx.attachments.length} ${ctx.attachments.length === 1 ? 'anexo' : 'anexos'} (${ctx.attachments.map((a) => a.name).join(', ')}). Conecte um provedor de IA em Cérebro (IA) para analisar arquivos e imagens.`,
      actionTag: 'Anexo',
    };
  }
  return {
    reply:
      'Comando não reconhecido no modo offline. Use "bom dia", "Spotify em 40%", "modo game", "pomodoro" ou conecte uma IA em Cérebro (IA).',
    actionTag: 'Local',
  };
}

export async function testAiBrain(
  settings: NovvaSettings,
  promptText = 'Oi! Me conta uma curiosidade rápida.'
): Promise<{ ok: boolean; provider: string; latencyMs: number; reply: string }> {
  const started = performance.now();
  const res = await runAgentCommand(promptText, {
    settings,
    telemetry: null,
    tasks: [],
    memories: [],
    macros: [],
    phrases: [],
    routines: [],
    customShortcuts: [],
    webhooks: [],
    history: [],
    weather: null,
    quotes: null,
  });
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  const failed = res.actionTag === 'Erro de IA' || res.actionTag === 'Cérebro' || res.actionTag === 'Local';
  return {
    ok: !failed,
    provider: res.actionTag || settings.ai.provider,
    latencyMs,
    reply: res.reply,
  };
}
