const path = require('node:path');
const fs = require('node:fs');
const {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  screen,
  session,
  Tray,
  Menu,
  nativeImage,
} = require('electron');
const bridge = require('./systemBridge.cjs');
const voiceBridge = require('./voiceBridge.cjs');
const mailBridge = require('./mailBridge.cjs');
const ttsBridge = require('./ttsBridge.cjs');
const whatsappBridge = require('./whatsappBridge.cjs');
const { createUpdater } = require('./updater.cjs');

let mainWindow = null; // Top Dynamic Island overlay
let appWindow = null; // Full resizable desktop app window
let onboardingWindow = null; // Initial setup & permissions window
let widgetWindow = null; // Optional floating Desktop Widgets window
let tray = null;
let updater = null;

let currentMode = 'bar'; // 'bar' | 'fullscreen'
let currentBarPosition = 'top-center'; // 'top-center' | 'top-left' | 'top-right'
let lastInteractiveState = null;
let lastBarBoundsKey = '';
let autoHideFullscreen = true;
let autoHideBrowser = true;
let hiddenByAutoHide = false;
let manualHidden = false;
let autoHidePollTimer = null;

const BAR_WIDTH = 1040;
const BAR_HEIGHT = 680;

function getStorePath() {
  return path.join(app.getPath('userData'), 'novva-state.json');
}

function readStoredState() {
  try {
    const file = getStorePath();
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
}

function getIconPath(ext = 'png') {
  const candidates = [
    path.join(__dirname, '..', 'build', `icon.${ext}`),
    path.join(process.resourcesPath || '', 'app.asar', 'build', `icon.${ext}`),
    path.join(__dirname, '..', 'public', 'icon.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function loadAppUrl(win, viewName, extraQuery = {}) {
  const devUrl = process.env.NOVVA_DEV_URL;
  const query = { view: viewName, ...extraQuery };
  if (devUrl) {
    const params = new URLSearchParams(query).toString();
    win.loadURL(`${devUrl}?${params}`);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { query });
  }
}

function positionBarWindow(mode = 'bar') {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const display = screen.getPrimaryDisplay();
  const { x: dx, y: dy, width: dw, height: dh } = display.bounds;

  currentMode = mode;
  let nextBounds;
  if (mode === 'fullscreen') {
    nextBounds = { x: dx, y: dy, width: dw, height: dh };
  } else {
    const w = Math.min(BAR_WIDTH, dw);
    const h = Math.min(BAR_HEIGHT, dh);
    let x = Math.round(dx + (dw - w) / 2);
    if (currentBarPosition === 'top-left') x = dx + 8;
    else if (currentBarPosition === 'top-right') x = Math.max(dx, dx + dw - w - 8);
    nextBounds = { x, y: dy, width: w, height: h };
  }
  const key = `${nextBounds.x},${nextBounds.y},${nextBounds.width},${nextBounds.height}`;
  if (key === lastBarBoundsKey) return;
  lastBarBoundsKey = key;
  mainWindow.setBounds(nextBounds, false);
}

function createBarWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.showInactive();
    return mainWindow;
  }

  const display = screen.getPrimaryDisplay();
  const { x: dx, y: dy, width: dw } = display.bounds;
  const w = Math.min(BAR_WIDTH, dw);
  const x = Math.round(dx + (dw - w) / 2);

  mainWindow = new BrowserWindow({
    x,
    y: dy,
    width: w,
    height: BAR_HEIGHT,
    icon: getIconPath('png'),
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  mainWindow.setIgnoreMouseEvents(true, { forward: true });

  loadAppUrl(mainWindow, 'bar');

  mainWindow.on('blur', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (currentMode === 'fullscreen') return;
    mainWindow.webContents.send('novva:shortcut', 'window-blur');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  startFullscreenWatcher();
  return mainWindow;
}

function createOnboardingWindow() {
  if (onboardingWindow && !onboardingWindow.isDestroyed()) {
    onboardingWindow.show();
    onboardingWindow.focus();
    return onboardingWindow;
  }

  onboardingWindow = new BrowserWindow({
    width: 780,
    height: 580,
    minWidth: 680,
    minHeight: 520,
    center: true,
    icon: getIconPath('png'),
    frame: false,
    transparent: false,
    resizable: true,
    backgroundColor: '#080911',
    title: 'Novva · Configuração Inicial',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadAppUrl(onboardingWindow, 'onboarding');

  onboardingWindow.on('closed', () => {
    onboardingWindow = null;
    // If user closes onboarding without launching the bar, ensure the bar opens so app stays accessible
    if (!mainWindow && !appWindow) {
      createBarWindow();
    }
  });

  return onboardingWindow;
}

function createAppWindow(initialTab) {
  if (appWindow && !appWindow.isDestroyed()) {
    appWindow.show();
    appWindow.focus();
    if (initialTab) {
      appWindow.webContents.send('novva:navigate-tab', initialTab);
    }
    return appWindow;
  }

  appWindow = new BrowserWindow({
    width: 1120,
    height: 720,
    minWidth: 880,
    minHeight: 580,
    center: true,
    icon: getIconPath('png'),
    frame: false,
    transparent: false,
    resizable: true,
    backgroundColor: '#080911',
    title: 'Novva',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  });

  loadAppUrl(appWindow, 'window', initialTab ? { tab: initialTab } : {});

  appWindow.on('closed', () => {
    appWindow = null;
  });

  return appWindow;
}

function createWidgetWindow() {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.showInactive();
    return widgetWindow;
  }

  const display = screen.getPrimaryDisplay();
  const { x: dx, y: dy, width: dw } = display.workArea;
  const w = 264;
  const h = 340;

  widgetWindow = new BrowserWindow({
    x: dx + dw - w - 20,
    y: dy + 64,
    width: w,
    height: h,
    icon: getIconPath('png'),
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    alwaysOnTop: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  loadAppUrl(widgetWindow, 'widget');

  widgetWindow.on('closed', () => {
    widgetWindow = null;
  });

  return widgetWindow;
}

function toggleWidgetWindow(forceShow) {
  const currentlyOpen = Boolean(widgetWindow && !widgetWindow.isDestroyed());
  const next = typeof forceShow === 'boolean' ? forceShow : !currentlyOpen;
  if (next) {
    createWidgetWindow();
    return true;
  }
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.close();
  }
  return false;
}

function startFullscreenWatcher() {
  if (autoHidePollTimer) clearInterval(autoHidePollTimer);
  autoHidePollTimer = setInterval(async () => {
    if (!mainWindow || mainWindow.isDestroyed() || manualHidden) return;
    if (!autoHideFullscreen && !autoHideBrowser) {
      if (hiddenByAutoHide) {
        hiddenByAutoHide = false;
        mainWindow.showInactive();
      }
      return;
    }
    if (currentMode === 'fullscreen') return;

    const shouldHide = await bridge.shouldAutoHideWindow(process.pid, {
      hideFullscreen: autoHideFullscreen,
      hideBrowser: autoHideBrowser,
    });
    if (shouldHide && !hiddenByAutoHide) {
      hiddenByAutoHide = true;
      mainWindow.hide();
    } else if (!shouldHide && hiddenByAutoHide) {
      hiddenByAutoHide = false;
      mainWindow.showInactive();
    }
  }, 1200);
}

function createTray() {
  const iconFile = getIconPath('png');
  let icon;
  if (iconFile) {
    icon = nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 });
  } else {
    const svg = encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="#060608"/><circle cx="8" cy="8" r="5" fill="#f4f4f7"/><rect x="5.8" y="6.7" width="1.2" height="2.4" rx="0.6" fill="#09090b"/><rect x="9" y="6.7" width="1.2" height="2.4" rx="0.6" fill="#09090b"/></svg>'
    );
    icon = nativeImage.createFromDataURL(`data:image/svg+xml;charset=utf-8,${svg}`);
  }
  tray = new Tray(icon);
  tray.setToolTip('Novva');

  const menu = Menu.buildFromTemplate([
    { label: 'Abrir Ilha Dinâmica (Alt+Space)', click: () => sendShortcut('toggle-bar') },
    { label: 'Configurações e Central Completa', click: () => createAppWindow('home') },
    { label: 'Personalizar Widgets do Hover', click: () => createAppWindow('notch') },
    { label: 'Permissões e Boas-vindas', click: () => createOnboardingWindow() },
    { type: 'separator' },
    { label: 'Menu radial (Alt+Q)', click: () => sendShortcut('toggle-radial') },
    { label: 'Modo foco (Alt+J)', click: () => sendShortcut('toggle-hud') },
    { label: 'Borrão de privacidade (Alt+Shift+B)', click: () => sendShortcut('toggle-privacy') },
    { type: 'separator' },
    {
      label: 'Verificar atualizações',
      click: () => {
        sendShortcut('open-settings');
        void updater?.checkForUpdates();
      },
    },
    { type: 'separator' },
    { label: 'Sair do Novva', click: () => app.quit() },
  ]);

  tray.setContextMenu(menu);
  tray.on('click', () => sendShortcut('toggle-bar'));
}

function sendShortcut(action) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createBarWindow();
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  manualHidden = false;
  hiddenByAutoHide = false;
  mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send('novva:shortcut', action);
}

function registerShortcuts() {
  globalShortcut.register('Alt+Space', () => sendShortcut('toggle-bar'));
  globalShortcut.register('Alt+Shift+B', () => sendShortcut('toggle-privacy'));
  globalShortcut.register('Alt+Q', () => sendShortcut('toggle-radial'));
  globalShortcut.register('Alt+T', () => sendShortcut('open-translate'));
  globalShortcut.register('Alt+J', () => sendShortcut('toggle-hud'));
  globalShortcut.register('Alt+A', async () => {
    const ctx = await bridge.captureActiveContext();
    if (!mainWindow || mainWindow.isDestroyed()) createBarWindow();
    if (!mainWindow || mainWindow.isDestroyed()) return;
    manualHidden = false;
    hiddenByAutoHide = false;
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('novva:quick-context', ctx);
  });
}

function broadcastEvent(channel, payload, excludeWebContentsId) {
  for (const win of [mainWindow, appWindow, onboardingWindow, widgetWindow]) {
    if (win && !win.isDestroyed() && win.webContents.id !== excludeWebContentsId) {
      win.webContents.send(channel, payload);
    }
  }
}

function registerIpc() {
  ipcMain.on('novva:set-interactive', (_event, interactive) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const next = Boolean(interactive);
    if (next === lastInteractiveState) return;
    lastInteractiveState = next;
    if (next) {
      mainWindow.setIgnoreMouseEvents(false);
    } else {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    }
  });

  ipcMain.on('novva:focus-window', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.show();
    mainWindow.focus();
  });

  ipcMain.on('novva:set-overlay-mode', (_event, mode) => {
    positionBarWindow(mode === 'fullscreen' ? 'fullscreen' : 'bar');
  });

  ipcMain.on('novva:set-bar-position', (_event, pos) => {
    if (pos === 'top-left' || pos === 'top-right' || pos === 'top-center') {
      currentBarPosition = pos;
      if (currentMode === 'bar') positionBarWindow('bar');
    }
  });

  ipcMain.on('novva:set-autohide-fullscreen', (_event, enabled) => {
    autoHideFullscreen = Boolean(enabled);
  });

  ipcMain.on('novva:set-autohide-browser', (_event, enabled) => {
    autoHideBrowser = Boolean(enabled);
  });

  ipcMain.on('novva:set-window-hidden', (_event, hidden) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    manualHidden = Boolean(hidden);
    if (manualHidden) {
      mainWindow.hide();
    } else {
      mainWindow.showInactive();
    }
  });

  // Multi-window transitions (Onboarding <-> Bar <-> Full App Window)
  ipcMain.on('novva:open-app-window', (_event, initialTab) => {
    createAppWindow(typeof initialTab === 'string' ? initialTab : undefined);
  });

  ipcMain.on('novva:open-onboarding', () => {
    createOnboardingWindow();
  });

  ipcMain.on('novva:complete-onboarding', (_event, openFullWindow) => {
    createBarWindow();
    if (openFullWindow) {
      createAppWindow();
    }
    if (onboardingWindow && !onboardingWindow.isDestroyed()) {
      onboardingWindow.close();
    }
  });

  ipcMain.on('novva:window-control', (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    if (action === 'minimize') win.minimize();
    else if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    } else if (action === 'close') {
      win.close();
    } else if (action === 'to-island') {
      createBarWindow();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
      if (win !== mainWindow) win.close();
    }
  });

  ipcMain.handle('novva:telemetry', (_e, opts) => bridge.getTelemetry(opts || {}));
  ipcMain.handle('novva:kill-process', (_e, pid) => bridge.killProcess(pid));
  ipcMain.handle('novva:scan-temp', () => bridge.scanAndCleanTemp(true));
  ipcMain.handle('novva:clean-temp', () => bridge.scanAndCleanTemp(false));
  ipcMain.handle('novva:open-target', (_e, target) => bridge.openTarget(target));
  ipcMain.handle('novva:media-control', (_e, action) => bridge.mediaControl(action));
  ipcMain.handle('novva:now-playing', () => bridge.getNowPlaying());
  ipcMain.handle('novva:duck-audio', (_e, ducking) => bridge.duckMediaVolume(Boolean(ducking)));
  ipcMain.handle('novva:capture-context', () => bridge.captureActiveContext());
  ipcMain.handle('novva:fetch-calendar', (_e, url) => bridge.fetchCalendarIcs(url));
  ipcMain.handle('novva:fetch-emails', (_e, cfg) => mailBridge.fetchRecentEmails(cfg || {}));
  ipcMain.handle('novva:piper-status', () => ttsBridge.getPiperStatus());
  ipcMain.handle('novva:piper-speak', (_e, { text, modelPath }) =>
    ttsBridge.synthesizePiperWav(text, modelPath)
  );
  ipcMain.handle('novva:tts-edge', (_e, { text, voice, rate }) =>
    ttsBridge.synthesizeEdgeNeural(text, { voice, rate })
  );
  ipcMain.handle('novva:wa-status', () => whatsappBridge.getStatus());
  ipcMain.handle('novva:wa-connect', () => whatsappBridge.connect());
  ipcMain.handle('novva:wa-disconnect', (_e, clearAuth) =>
    whatsappBridge.disconnect(Boolean(clearAuth))
  );
  ipcMain.handle('novva:wa-contacts', () => whatsappBridge.getContacts());
  ipcMain.handle('novva:wa-send', (_e, { phoneOrName, message }) =>
    whatsappBridge.sendMessage(phoneOrName, message)
  );
  ipcMain.handle('novva:lock-screen', () => bridge.lockWorkstation());
  ipcMain.handle('novva:set-dnd', (_e, enabled) => bridge.setWindowsDnd(Boolean(enabled)));
  ipcMain.handle('novva:toggle-widget', (_e, show) => toggleWidgetWindow(show));
  ipcMain.handle('novva:widget-status', () => Boolean(widgetWindow && !widgetWindow.isDestroyed()));
  ipcMain.handle('novva:file-open-path', (_e, filePath) => bridge.openFilePath(filePath));

  ipcMain.handle('novva:audio-sessions', () => bridge.getAudioSessions());
  ipcMain.handle('novva:set-app-volume', (_e, { appName, volumePercent, muted }) =>
    bridge.setAppVolume(appName, volumePercent, muted)
  );

  ipcMain.handle('novva:power-plan-get', () => bridge.getPowerPlan());
  ipcMain.handle('novva:power-plan-set', (_e, plan) => bridge.setPowerPlan(plan));
  ipcMain.handle('novva:tweaks-get', () => bridge.getWindowsTweaks());
  ipcMain.handle('novva:tweaks-set', (_e, { id, enabled }) =>
    bridge.setWindowsTweak(id, enabled)
  );

  ipcMain.handle('novva:send-hotkey', (_e, combo) => bridge.sendHotkey(combo));

  ipcMain.handle('novva:capture-sources', () => bridge.getCaptureSources());
  ipcMain.handle('novva:save-recording', (_e, buffer) => bridge.saveRecording(buffer));
  ipcMain.handle('novva:desktop-scan', () => bridge.scanDesktop());
  ipcMain.handle('novva:desktop-organize', () => bridge.organizeDesktop());
  ipcMain.handle('novva:desktop-undo', () => bridge.undoOrganizeDesktop());
  ipcMain.handle('novva:download-media', (_e, { url, mode }) => bridge.downloadMedia(url, mode));
  ipcMain.handle('novva:trigger-webhook', (_e, cfg) => bridge.triggerWebhook(cfg));
  ipcMain.handle('novva:deep-optimize', () => bridge.runDeepOptimize());
  ipcMain.handle('novva:game-mode-pro', (_e, active) => bridge.toggleGameModePro(Boolean(active)));
  ipcMain.handle('novva:cli-detect', () => bridge.detectCodingClis());
  ipcMain.handle('novva:cli-run', (_e, payload) =>
    bridge.runCodingCli(payload, (ev) => {
      broadcastEvent('novva:cli-event', ev);
    })
  );
  ipcMain.handle('novva:cli-cancel', () => bridge.cancelCodingCli());
  ipcMain.handle('novva:pick-folder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) || appWindow || mainWindow;
    const res = await dialog.showOpenDialog(win || undefined, {
      title: 'Selecionar pasta do projeto',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths?.[0]) return null;
    return res.filePaths[0];
  });
  ipcMain.handle('novva:pick-file', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) || appWindow || mainWindow;
    const res = await dialog.showOpenDialog(win || undefined, {
      title: 'Escolher programa ou arquivo',
      properties: ['openFile'],
      filters: [
        { name: 'Programas e atalhos', extensions: ['exe', 'lnk', 'bat', 'cmd', 'msi'] },
        { name: 'Todos os arquivos', extensions: ['*'] },
      ],
    });
    if (res.canceled || !res.filePaths?.[0]) return null;
    return res.filePaths[0];
  });
  ipcMain.handle('novva:stt-status', () => voiceBridge.getSttStatus());
  ipcMain.handle('novva:transcribe-audio', (_e, { buffer, opts }) =>
    voiceBridge.transcribeWavBuffer(buffer, opts || {})
  );

  // CORS-free LLM JSON relay
  ipcMain.handle('novva:llm-post-json', async (_e, { url, headers, body }) => {
    try {
      const parsed = new URL(String(url || ''));
      const allowedHost =
        parsed.hostname === 'integrate.api.nvidia.com' ||
        parsed.hostname === 'api.openai.com' ||
        parsed.hostname === 'api.groq.com' ||
        parsed.hostname === 'api.anthropic.com' ||
        parsed.hostname === 'openrouter.ai' ||
        parsed.hostname === 'generativelanguage.googleapis.com' ||
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1';
      if (!allowedHost) {
        return { ok: false, status: 403, text: 'Host não permitido no relay local.' };
      }
      const res = await fetch(parsed.toString(), {
        method: 'POST',
        headers: headers || { 'Content-Type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      });
      const text = await res.text();
      return { ok: res.ok, status: res.status, text };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        text: err instanceof Error ? err.message : 'Erro de rede',
      };
    }
  });

  ipcMain.handle('novva:clipboard-get', () => bridge.getClipboardText());
  ipcMain.handle('novva:clipboard-set', (_e, text) => bridge.setClipboardText(text));
  ipcMain.handle('novva:notify', (_e, { title, body }) => bridge.showNotification(title, body));

  ipcMain.handle('novva:update-state', () => updater?.getState() || null);
  ipcMain.handle('novva:update-check', (_e, source) => updater?.checkForUpdates(source));
  ipcMain.handle('novva:update-pick-local', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) || appWindow || mainWindow;
    return updater?.pickLocalUpdate(win);
  });
  ipcMain.handle('novva:update-download', () => updater?.downloadUpdate());
  ipcMain.handle('novva:update-install', () => updater?.installUpdate() || false);

  ipcMain.handle('novva:store-read', () => readStoredState());

  let pendingWrite = null;
  ipcMain.handle('novva:store-write', (event, payload) => {
    try {
      broadcastEvent('novva:state-synced', payload, event.sender.id);
      const serialized = JSON.stringify(payload, null, 2);
      if (pendingWrite) clearTimeout(pendingWrite);
      pendingWrite = setTimeout(() => {
        pendingWrite = null;
        void fs.promises.writeFile(getStorePath(), serialized, 'utf-8').catch(() => {});
      }, 120);
      return true;
    } catch {
      return false;
    }
  });
}

app.whenReady().then(() => {
  // Explicitly grant microphone, camera, media & notification permissions inside Electron
  const allowedPerms = new Set([
    'media',
    'microphone',
    'camera',
    'audioCapture',
    'videoCapture',
    'mediaKeySystem',
    'notifications',
  ]);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowedPerms.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return allowedPerms.has(permission);
  });

  updater = createUpdater((status) => {
    broadcastEvent('novva:update-status', status);
  });

  whatsappBridge.setStatusListener((status) => {
    broadcastEvent('novva:wa-status', status);
  });
  whatsappBridge.autoReconnectIfSaved();

  registerIpc();
  createTray();
  registerShortcuts();
  screen.on('display-metrics-changed', () => positionBarWindow(currentMode));

  // Lazy-load Whisper STT only when wake-word is explicitly enabled (saves ~400 MB RAM on boot!)
  const saved = readStoredState();
  if (saved?.settings?.wakeWordEnabled) {
    voiceBridge.warmUp();
  }
  if (saved?.settings?.desktopWidgetsEnabled) {
    createWidgetWindow();
  }

  // Show normal Onboarding & Permissions window first if not completed yet!
  if (saved?.settings?.onboardingDone) {
    createBarWindow();
  } else {
    createOnboardingWindow();
  }
});

app.on('will-quit', () => {
  if (autoHidePollTimer) clearInterval(autoHidePollTimer);
  voiceBridge.dispose();
  whatsappBridge.dispose();
  bridge.dispose();
  updater?.dispose?.();
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  // Keep alive in tray when windows are closed unless user chooses Exit
});
