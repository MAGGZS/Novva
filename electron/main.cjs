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
const { createUpdater } = require('./updater.cjs');

let mainWindow = null;
let tray = null;
let updater = null;
let currentMode = 'bar'; // 'bar' | 'fullscreen'
let currentBarPosition = 'top-center'; // 'top-center' | 'top-left' | 'top-right'
let autoHideFullscreen = true;
let autoHideBrowser = true;
let hiddenByAutoHide = false;
let manualHidden = false;
let autoHidePollTimer = null;

const BAR_WIDTH = 1040;
const BAR_HEIGHT = 660;

function getStorePath() {
  return path.join(app.getPath('userData'), 'novva-state.json');
}

function positionWindow(mode = 'bar') {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const display = screen.getPrimaryDisplay();
  const { x: dx, y: dy, width: dw, height: dh } = display.bounds;

  currentMode = mode;
  if (mode === 'fullscreen') {
    mainWindow.setBounds({ x: dx, y: dy, width: dw, height: dh }, false);
  } else {
    const w = Math.min(BAR_WIDTH, dw);
    const h = Math.min(BAR_HEIGHT, dh);
    let x = Math.round(dx + (dw - w) / 2);
    if (currentBarPosition === 'top-left') x = dx + 8;
    else if (currentBarPosition === 'top-right') x = Math.max(dx, dx + dw - w - 8);
    mainWindow.setBounds({ x, y: dy, width: w, height: h }, false);
  }
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  const { x: dx, y: dy, width: dw } = display.bounds;
  const w = Math.min(BAR_WIDTH, dw);
  const x = Math.round(dx + (dw - w) / 2);

  mainWindow = new BrowserWindow({
    x,
    y: dy,
    width: w,
    height: BAR_HEIGHT,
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

  const devUrl = process.env.NOVVA_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  screen.on('display-metrics-changed', () => positionWindow(currentMode));

  mainWindow.on('blur', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (currentMode === 'fullscreen') return;
    mainWindow.webContents.send('novva:shortcut', 'window-blur');
  });

  startFullscreenWatcher();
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
  const svg = encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect x="2" y="4" width="12" height="8" rx="4" fill="#fafafa"/><circle cx="6" cy="8" r="1.4" fill="#09090b"/><circle cx="10" cy="8" r="1.4" fill="#09090b"/></svg>'
  );
  const icon = nativeImage.createFromDataURL(`data:image/svg+xml;charset=utf-8,${svg}`);
  tray = new Tray(icon);
  tray.setToolTip('Novva');

  const menu = Menu.buildFromTemplate([
    { label: 'Abrir barra (Alt+Space)', click: () => sendShortcut('toggle-bar') },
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
}

function registerIpc() {
  ipcMain.on('novva:set-interactive', (_event, interactive) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (interactive) {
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
    positionWindow(mode === 'fullscreen' ? 'fullscreen' : 'bar');
  });

  ipcMain.on('novva:set-bar-position', (_event, pos) => {
    if (pos === 'top-left' || pos === 'top-right' || pos === 'top-center') {
      currentBarPosition = pos;
      if (currentMode === 'bar') positionWindow('bar');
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

  ipcMain.handle('novva:telemetry', () => bridge.getTelemetry());
  ipcMain.handle('novva:kill-process', (_e, pid) => bridge.killProcess(pid));
  ipcMain.handle('novva:scan-temp', () => bridge.scanAndCleanTemp(true));
  ipcMain.handle('novva:clean-temp', () => bridge.scanAndCleanTemp(false));
  ipcMain.handle('novva:open-target', (_e, target) => bridge.openTarget(target));
  ipcMain.handle('novva:media-control', (_e, action) => bridge.mediaControl(action));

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
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('novva:cli-event', ev);
      }
    })
  );
  ipcMain.handle('novva:cli-cancel', () => bridge.cancelCodingCli());
  ipcMain.handle('novva:pick-folder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecionar pasta do projeto',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths?.[0]) return null;
    return res.filePaths[0];
  });
  ipcMain.handle('novva:stt-status', () => voiceBridge.getSttStatus());
  ipcMain.handle('novva:transcribe-audio', (_e, { buffer, opts }) =>
    voiceBridge.transcribeWavBuffer(buffer, opts || {})
  );

  // CORS-free LLM JSON relay in main process (strictly allowlisted HTTPS/localhost endpoints)
  ipcMain.handle('novva:llm-post-json', async (_e, { url, headers, body }) => {
    try {
      const parsed = new URL(String(url || ''));
      const allowedHost =
        parsed.hostname === 'integrate.api.nvidia.com' ||
        parsed.hostname === 'api.openai.com' ||
        parsed.hostname === 'api.groq.com' ||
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
  ipcMain.handle('novva:update-pick-local', () => updater?.pickLocalUpdate(mainWindow));
  ipcMain.handle('novva:update-download', () => updater?.downloadUpdate());
  ipcMain.handle('novva:update-install', () => updater?.installUpdate() || false);

  ipcMain.handle('novva:store-read', () => {
    try {
      const file = getStorePath();
      if (!fs.existsSync(file)) return null;
      return JSON.parse(fs.readFileSync(file, 'utf-8'));
    } catch {
      return null;
    }
  });

  ipcMain.handle('novva:store-write', (_e, payload) => {
    try {
      fs.writeFileSync(getStorePath(), JSON.stringify(payload, null, 2), 'utf-8');
      return true;
    } catch {
      return false;
    }
  });
}

app.whenReady().then(() => {
  // Explicitly grant microphone, media & notification permissions inside Electron
  const allowedPerms = new Set(['media', 'microphone', 'audioCapture', 'mediaKeySystem', 'notifications']);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowedPerms.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return allowedPerms.has(permission);
  });

  updater = createUpdater((status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('novva:update-status', status);
    }
  });
  registerIpc();
  createWindow();
  createTray();
  registerShortcuts();
  voiceBridge.warmUp();
});

app.on('will-quit', () => {
  if (autoHidePollTimer) clearInterval(autoHidePollTimer);
  voiceBridge.dispose();
  updater?.dispose?.();
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
