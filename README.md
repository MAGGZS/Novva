# Novva

Assistente minimalista fixado no topo da tela para Windows, Mac e Linux.

## Como executar

### Modo desktop nativo (barra fixa no topo do Windows)
```bash
pnpm install
pnpm electron:dev
```

### Modo navegador (preview rápido)
```bash
pnpm dev
```

### Build de produção e instalador Windows (.exe)
```bash
pnpm build
pnpm electron:start
pnpm dist:win
```

## Recursos incluídos

- **Barra dinâmica no topo da tela**: 3 formatos (*Entalho* com orelhas curvas, *Ilha* flutuante e *Cápsula*), click-through transparente fora da barra, opção de abrir ao passar o mouse no topo e esconder automaticamente em jogos ou vídeos em tela cheia.
- **Agente com Tool Calling + streaming**:
  - **Camada local offline**: executa comandos instantâneos sem chave (`bom dia`, `como está o pc`, `Spotify em 40%`, `abaixa o chrome`, `modo game`, `pomodoro`, `anota ...`, `tarefa ...`, `lembra que ...`, `avisa Ana que ...`, `traduz ...`, mídia/volume e cálculos).
  - **Cérebro de IA conectável**: **Ollama local** (com detecção automática de modelos), **NVIDIA NIM** (`build.nvidia.com`, chaves `nvapi-...`, com relay sem CORS), **Groq / OpenRouter / OpenAI** e **Google Gemini**, com histórico de conversa, resposta em streaming e chamada autônoma de ferramentas do Windows.
- **Voz e Macros**: comando de voz em PT-BR, modo opcional de escuta contínua (`"Ei, Novva"`), leitura falada (TTS) e **macros de voz → atalho de teclado** para OBS, Discord e jogos.
- **PC, Áudio e Modo Game**:
  - Telemetria real (CPU, RAM, GPU, nota de saúde, gráficos ao vivo, encerramento de processos com confirmação e limpeza segura de `%TEMP%`).
  - **Mixer de volume por aplicativo** (Windows Core Audio / WASAPI).
  - **Modo Game**, troca de plano de energia do Windows e 4 ajustes reversíveis no registro do usuário (`HKCU`, sem exigir administrador).
- **WhatsApp na barra**: sessão local do WhatsApp Web embutida no Electron com **borrão instantâneo (`Alt+Shift+B`)** e etiquetas rápidas (`PAGAR`, `RECEBER`, `BOLETO`, `URGENTE`).
- **Ferramentas 100% locais**:
  - **Tradutor instantâneo (`Alt+T`)** com leitura da área de transferência.
  - **Gravador de tela** (30/60 fps, microfone, recolhe a barra automaticamente e salva em `Vídeos/Novva`).
  - **Compressor/conversor de imagem** (WebP, JPEG, PNG — zero upload).
  - **Unir PDFs** localmente com `pdf-lib`.
- **Menu radial (`Alt+Q`)** e **Modo Foco em tela cheia (`Alt+J`)**.

## Atalhos globais

- `Alt+Space`: expande ou recolhe a barra e foca o campo de comando
- `Alt+Q`: menu radial de ações rápidas
- `Alt+J`: modo foco em tela cheia
- `Alt+T`: tradutor com texto da área de transferência
- `Alt+Shift+B`: borrão de privacidade
