const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('novvaDesktop', {
  isDesktop: true,
  setInteractive: (interactive) => ipcRenderer.send('novva:set-interactive', Boolean(interactive)),
  focusWindow: () => ipcRenderer.send('novva:focus-window'),
  setOverlayMode: (mode) => ipcRenderer.send('novva:set-overlay-mode', mode),
  setBarPosition: (position) => ipcRenderer.send('novva:set-bar-position', position),
  setAutoHideFullscreen: (enabled) =>
    ipcRenderer.send('novva:set-autohide-fullscreen', Boolean(enabled)),
  setAutoHideBrowser: (enabled) =>
    ipcRenderer.send('novva:set-autohide-browser', Boolean(enabled)),
  setWindowHidden: (hidden) => ipcRenderer.send('novva:set-window-hidden', Boolean(hidden)),
  openAppWindow: (initialTab) => ipcRenderer.send('novva:open-app-window', initialTab),
  openOnboarding: () => ipcRenderer.send('novva:open-onboarding'),
  completeOnboarding: (openFullWindow) =>
    ipcRenderer.send('novva:complete-onboarding', Boolean(openFullWindow)),
  windowControl: (action) => ipcRenderer.send('novva:window-control', action),
  onStateSynced: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('novva:state-synced', listener);
    return () => ipcRenderer.removeListener('novva:state-synced', listener);
  },
  onNavigateTab: (callback) => {
    const listener = (_event, tab) => callback(tab);
    ipcRenderer.on('novva:navigate-tab', listener);
    return () => ipcRenderer.removeListener('novva:navigate-tab', listener);
  },

  getTelemetry: (opts) => ipcRenderer.invoke('novva:telemetry', opts),
  killProcess: (pid) => ipcRenderer.invoke('novva:kill-process', pid),
  scanTemp: () => ipcRenderer.invoke('novva:scan-temp'),
  cleanTemp: () => ipcRenderer.invoke('novva:clean-temp'),
  openTarget: (target) => ipcRenderer.invoke('novva:open-target', target),
  mediaControl: (action) => ipcRenderer.invoke('novva:media-control', action),
  getNowPlaying: () => ipcRenderer.invoke('novva:now-playing'),
  duckAudio: (ducking) => ipcRenderer.invoke('novva:duck-audio', Boolean(ducking)),
  captureActiveContext: () => ipcRenderer.invoke('novva:capture-context'),
  fetchCalendar: (url) => ipcRenderer.invoke('novva:fetch-calendar', url),
  fetchEmails: (cfg) => ipcRenderer.invoke('novva:fetch-emails', cfg),
  getPiperStatus: () => ipcRenderer.invoke('novva:piper-status'),
  speakWithPiper: (text, modelPath) => ipcRenderer.invoke('novva:piper-speak', { text, modelPath }),
  speakWithEdge: (text, voice, rate) => ipcRenderer.invoke('novva:tts-edge', { text, voice, rate }),
  waGetStatus: () => ipcRenderer.invoke('novva:wa-status'),
  waConnect: () => ipcRenderer.invoke('novva:wa-connect'),
  waDisconnect: (clearAuth) => ipcRenderer.invoke('novva:wa-disconnect', Boolean(clearAuth)),
  waGetContacts: () => ipcRenderer.invoke('novva:wa-contacts'),
  waSend: (phoneOrName, message) => ipcRenderer.invoke('novva:wa-send', { phoneOrName, message }),
  onWaStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('novva:wa-status', listener);
    return () => ipcRenderer.removeListener('novva:wa-status', listener);
  },
  lockScreen: () => ipcRenderer.invoke('novva:lock-screen'),
  setWindowsDnd: (enabled) => ipcRenderer.invoke('novva:set-dnd', Boolean(enabled)),
  toggleWidgetWindow: (show) => ipcRenderer.invoke('novva:toggle-widget', show),
  getWidgetStatus: () => ipcRenderer.invoke('novva:widget-status'),
  openFilePath: (filePath) => ipcRenderer.invoke('novva:file-open-path', filePath),
  onQuickContext: (callback) => {
    const listener = (_event, ctx) => callback(ctx);
    ipcRenderer.on('novva:quick-context', listener);
    return () => ipcRenderer.removeListener('novva:quick-context', listener);
  },

  getAudioSessions: () => ipcRenderer.invoke('novva:audio-sessions'),
  setAppVolume: (appName, volumePercent, muted) =>
    ipcRenderer.invoke('novva:set-app-volume', { appName, volumePercent, muted }),

  getPowerPlan: () => ipcRenderer.invoke('novva:power-plan-get'),
  setPowerPlan: (plan) => ipcRenderer.invoke('novva:power-plan-set', plan),
  getWindowsTweaks: () => ipcRenderer.invoke('novva:tweaks-get'),
  setWindowsTweak: (id, enabled) => ipcRenderer.invoke('novva:tweaks-set', { id, enabled }),

  sendHotkey: (combo) => ipcRenderer.invoke('novva:send-hotkey', combo),

  getCaptureSources: () => ipcRenderer.invoke('novva:capture-sources'),
  saveRecording: (buffer) => ipcRenderer.invoke('novva:save-recording', buffer),
  scanDesktop: () => ipcRenderer.invoke('novva:desktop-scan'),
  organizeDesktop: () => ipcRenderer.invoke('novva:desktop-organize'),
  undoOrganizeDesktop: () => ipcRenderer.invoke('novva:desktop-undo'),
  downloadMedia: (url, mode) => ipcRenderer.invoke('novva:download-media', { url, mode }),
  triggerWebhook: (cfg) => ipcRenderer.invoke('novva:trigger-webhook', cfg),
  runDeepOptimize: () => ipcRenderer.invoke('novva:deep-optimize'),
  toggleGameModePro: (active) => ipcRenderer.invoke('novva:game-mode-pro', Boolean(active)),
  detectCodingClis: () => ipcRenderer.invoke('novva:cli-detect'),
  runCodingCli: (payload) => ipcRenderer.invoke('novva:cli-run', payload),
  cancelCodingCli: () => ipcRenderer.invoke('novva:cli-cancel'),
  onCodingCliEvent: (callback) => {
    const listener = (_event, ev) => callback(ev);
    ipcRenderer.on('novva:cli-event', listener);
    return () => ipcRenderer.removeListener('novva:cli-event', listener);
  },
  pickFolder: () => ipcRenderer.invoke('novva:pick-folder'),
  pickFile: () => ipcRenderer.invoke('novva:pick-file'),
  getSttStatus: () => ipcRenderer.invoke('novva:stt-status'),
  transcribeAudio: (buffer, opts) =>
    ipcRenderer.invoke('novva:transcribe-audio', { buffer, opts }),
  llmPostJson: (url, headers, body) =>
    ipcRenderer.invoke('novva:llm-post-json', { url, headers, body }),
  getUpdateState: () => ipcRenderer.invoke('novva:update-state'),
  checkForUpdates: (source) => ipcRenderer.invoke('novva:update-check', source),
  pickLocalUpdate: () => ipcRenderer.invoke('novva:update-pick-local'),
  downloadUpdate: () => ipcRenderer.invoke('novva:update-download'),
  installUpdate: () => ipcRenderer.invoke('novva:update-install'),
  onUpdateStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('novva:update-status', listener);
    return () => ipcRenderer.removeListener('novva:update-status', listener);
  },

  getClipboard: () => ipcRenderer.invoke('novva:clipboard-get'),
  setClipboard: (text) => ipcRenderer.invoke('novva:clipboard-set', text),
  notify: (title, body) => ipcRenderer.invoke('novva:notify', { title, body }),
  readStore: () => ipcRenderer.invoke('novva:store-read'),
  writeStore: (payload) => ipcRenderer.invoke('novva:store-write', payload),
  onShortcut: (callback) => {
    const listener = (_event, action) => callback(action);
    ipcRenderer.on('novva:shortcut', listener);
    return () => ipcRenderer.removeListener('novva:shortcut', listener);
  },
});
