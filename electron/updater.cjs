const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { app, dialog } = require('electron');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function extractVersionFromName(filename) {
  const match = String(filename || '').match(/(\d+\.\d+\.\d+)/);
  return match ? match[1] : undefined;
}

function findNewestExeInDir(dirPath) {
  try {
    const entries = fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter((e) => e.isFile() && /\.exe$/i.test(e.name))
      .map((e) => {
        const full = path.join(dirPath, e.name);
        const stat = fs.statSync(full);
        return {
          name: e.name,
          full,
          mtimeMs: stat.mtimeMs,
          version: extractVersionFromName(e.name),
        };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    return entries[0] || null;
  } catch {
    return null;
  }
}

function createUpdater(sendStatus) {
  const currentVersion = app.getVersion();
  const isPackaged = app.isPackaged;

  let localServer = null;
  let localServerDir = null;
  let localInstallerPath = null;

  let state = {
    status: 'idle',
    currentVersion,
    isPackaged,
    percent: 0,
    latestVersion: undefined,
    message: undefined,
  };

  function emit(patch) {
    state = { ...state, ...patch };
    sendStatus(state);
  }

  function stopLocalServer() {
    if (localServer) {
      try {
        localServer.close();
      } catch {
        // ignore
      }
      localServer = null;
      localServerDir = null;
    }
  }

  function startLocalFeedServer(folderPath) {
    return new Promise((resolve, reject) => {
      if (localServer && localServerDir === folderPath) {
        const addr = localServer.address();
        if (addr && typeof addr === 'object') {
          resolve(`http://127.0.0.1:${addr.port}`);
          return;
        }
      }
      stopLocalServer();

      const server = http.createServer((req, res) => {
        const rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const safeName = path.basename(rawPath);
        const full = path.join(folderPath, safeName);
        if (!safeName || !full.startsWith(folderPath) || !fs.existsSync(full)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        try {
          const stat = fs.statSync(full);
          res.writeHead(200, {
            'Content-Length': stat.size,
            'Content-Type': safeName.endsWith('.yml')
              ? 'text/yaml; charset=utf-8'
              : 'application/octet-stream',
          });
          fs.createReadStream(full).pipe(res);
        } catch {
          res.writeHead(500);
          res.end('Read error');
        }
      });

      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        localServer = server;
        localServerDir = folderPath;
        const addr = server.address();
        resolve(`http://127.0.0.1:${addr.port}`);
      });
    });
  }

  if (autoUpdater) {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      emit({ status: 'checking', message: 'Verificando atualizações...' });
    });

    autoUpdater.on('update-available', (info) => {
      emit({
        status: 'available',
        latestVersion: info?.version || undefined,
        message: info?.version ? `Versão v${info.version} disponível.` : 'Nova versão disponível.',
      });
    });

    autoUpdater.on('update-not-available', () => {
      emit({
        status: 'up-to-date',
        latestVersion: currentVersion,
        message: `Você já está na versão mais recente (v${currentVersion}).`,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      const pct = Math.max(0, Math.min(100, Math.round(progress?.percent || 0)));
      emit({
        status: 'downloading',
        percent: pct,
        message: `Baixando atualização (${pct}%)...`,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      emit({
        status: 'downloaded',
        percent: 100,
        latestVersion: info?.version || state.latestVersion,
        message: 'Atualização pronta. Clique em Reiniciar e instalar.',
      });
    });

    autoUpdater.on('error', (err) => {
      const raw = err instanceof Error ? err.message : String(err || '');
      let friendly = 'Não foi possível verificar atualizações.';
      if (/404|No published versions|Cannot find latest\.yml/i.test(raw)) {
        friendly = 'Nenhuma release publicada na origem configurada.';
      } else if (/ENOTFOUND|ERR_INTERNET|network|fetch/i.test(raw)) {
        friendly = 'Sem conexão com a internet.';
      }
      emit({ status: 'error', message: friendly });
    });
  }

  function applyRemoteFeedConfig(updateSource) {
    const clean = String(updateSource || '').trim();
    if (!clean || !autoUpdater) return false;

    if (/^https?:\/\//i.test(clean)) {
      autoUpdater.setFeedURL({ provider: 'generic', url: clean });
      return true;
    }

    const parts = clean.replace(/^github\.com\//i, '').split('/').filter(Boolean);
    if (parts.length === 2) {
      autoUpdater.setFeedURL({ provider: 'github', owner: parts[0], repo: parts[1] });
      return true;
    }
    return false;
  }

  async function checkLocalPath(localPath) {
    const resolved = path.resolve(localPath);
    if (!fs.existsSync(resolved)) {
      emit({ status: 'error', message: `Caminho local não encontrado: ${resolved}` });
      return state;
    }

    const stat = fs.statSync(resolved);

    // Direct .exe installer file
    if (stat.isFile()) {
      if (!/\.exe$/i.test(resolved)) {
        emit({ status: 'error', message: 'Selecione um arquivo .exe ou pasta com release.' });
        return state;
      }
      localInstallerPath = resolved;
      const ver = extractVersionFromName(path.basename(resolved));
      emit({
        status: 'downloaded',
        percent: 100,
        latestVersion: ver,
        message: `Instalador local pronto: ${path.basename(resolved)}.`,
      });
      return state;
    }

    // Local directory (e.g., D:\Projetos\Novva\release)
    const latestYml = path.join(resolved, 'latest.yml');
    if (isPackaged && autoUpdater && fs.existsSync(latestYml)) {
      localInstallerPath = null;
      emit({ status: 'checking', message: 'Lendo atualização na pasta local...' });
      try {
        const localUrl = await startLocalFeedServer(resolved);
        autoUpdater.setFeedURL({ provider: 'generic', url: localUrl });
        await autoUpdater.checkForUpdates();
        return state;
      } catch {
        // fallback to direct .exe below
      }
    }

    const newestExe = findNewestExeInDir(resolved);
    if (!newestExe) {
      emit({ status: 'error', message: 'Nenhum arquivo .exe encontrado nessa pasta.' });
      return state;
    }

    localInstallerPath = newestExe.full;
    emit({
      status: 'downloaded',
      percent: 100,
      latestVersion: newestExe.version,
      message: `Local encontrado: ${newestExe.name}. Clique em Reiniciar e instalar.`,
    });
    return state;
  }

  async function checkForUpdates(updateSource) {
    localInstallerPath = null;
    const clean = String(updateSource || '').trim();

    // 1. Local path (Windows drive path like D:\..., UNC \\..., or existing relative path)
    if (clean && (/^[a-zA-Z]:[\\/]/.test(clean) || clean.startsWith('\\\\') || fs.existsSync(clean))) {
      return checkLocalPath(clean);
    }

    // 2. If empty and local project release/ folder exists right next to the app, detect it automatically
    if (!clean) {
      const defaultReleaseDir = path.join(app.getAppPath(), 'release');
      if (fs.existsSync(defaultReleaseDir) && findNewestExeInDir(defaultReleaseDir)) {
        return checkLocalPath(defaultReleaseDir);
      }
    }

    // 3. Unpackaged mode with GitHub owner/repo
    if (!isPackaged) {
      const parts = clean
        .replace(/^https?:\/\/github\.com\//i, '')
        .replace(/^github\.com\//i, '')
        .split('/')
        .filter(Boolean);

      if (parts.length === 2) {
        emit({ status: 'checking', message: 'Consultando GitHub Releases...' });
        try {
          const res = await fetch(
            `https://api.github.com/repos/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}/releases/latest`,
            { headers: { 'User-Agent': 'Novva-Updater' } }
          );
          if (!res.ok) {
            emit({
              status: 'error',
              message: `Repositório ${parts[0]}/${parts[1]} sem release publicada (HTTP ${res.status}).`,
            });
            return state;
          }
          const data = await res.json();
          const latest = String(data.tag_name || '').replace(/^v/i, '');
          if (latest && compareSemver(latest, currentVersion) > 0) {
            emit({
              status: 'available',
              latestVersion: latest,
              message: `Versão v${latest} disponível (ou escolha um .exe local).`,
            });
          } else {
            emit({
              status: 'up-to-date',
              latestVersion: currentVersion,
              message: `Versão v${currentVersion} já está atualizada.`,
            });
          }
          return state;
        } catch {
          emit({ status: 'error', message: 'Sem conexão para verificar atualizações.' });
          return state;
        }
      }

      emit({
        status: 'up-to-date',
        message: `v${currentVersion}. Informe usuario/repo, pasta local ou clique em "Arquivo local".`,
      });
      return state;
    }

    // 4. Packaged .exe remote check via electron-updater
    if (!autoUpdater) {
      emit({ status: 'error', message: 'Módulo de atualização indisponível.' });
      return state;
    }

    try {
      applyRemoteFeedConfig(clean);
      emit({ status: 'checking', message: 'Verificando atualizações...' });
      await autoUpdater.checkForUpdates();
    } catch (err) {
      emit({
        status: 'error',
        message: err instanceof Error ? err.message : 'Falha ao verificar atualizações.',
      });
    }
    return state;
  }

  async function pickLocalUpdate(parentWindow) {
    const defaultDir = path.join(app.getAppPath(), 'release');
    const result = await dialog.showOpenDialog(parentWindow || undefined, {
      title: 'Selecionar instalador do Novva (.exe)',
      defaultPath: fs.existsSync(defaultDir) ? defaultDir : app.getPath('downloads'),
      properties: ['openFile'],
      filters: [{ name: 'Instalador Novva (.exe)', extensions: ['exe'] }],
    });

    if (result.canceled || !result.filePaths || !result.filePaths[0]) {
      return state;
    }

    return checkLocalPath(result.filePaths[0]);
  }

  async function downloadUpdate() {
    if (localInstallerPath) {
      emit({
        status: 'downloaded',
        percent: 100,
        message: `Pronto para instalar: ${path.basename(localInstallerPath)}.`,
      });
      return state;
    }
    if (!isPackaged || !autoUpdater) {
      emit({
        status: 'error',
        message: 'Download automático funciona no .exe instalado (ou use Arquivo local).',
      });
      return state;
    }
    try {
      emit({ status: 'downloading', percent: 0, message: 'Iniciando download...' });
      await autoUpdater.downloadUpdate();
    } catch (err) {
      emit({
        status: 'error',
        message: err instanceof Error ? err.message : 'Falha ao baixar atualização.',
      });
    }
    return state;
  }

  function installUpdate() {
    if (localInstallerPath && fs.existsSync(localInstallerPath)) {
      const targetExe = localInstallerPath;
      localInstallerPath = null;
      stopLocalServer();
      try {
        const child = spawn(targetExe, [], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });
        child.unref();
        setTimeout(() => app.quit(), 350);
        return true;
      } catch (err) {
        emit({
          status: 'error',
          message: err instanceof Error ? err.message : 'Erro ao abrir instalador local.',
        });
        return false;
      }
    }

    if (!isPackaged || !autoUpdater) return false;
    autoUpdater.quitAndInstall(false, true);
    return true;
  }

  return {
    getState: () => state,
    checkForUpdates,
    pickLocalUpdate,
    downloadUpdate,
    installUpdate,
    dispose: stopLocalServer,
  };
}

module.exports = { createUpdater };
