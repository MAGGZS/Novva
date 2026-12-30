const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { app, desktopCapturer, shell, clipboard, Notification } = require('electron');
const winWorker = require('./winWorker.cjs');

let prevCpuTimes = sampleCpuTimes();
let cachedProcesses = [];
let lastProcessFetch = 0;
let cachedGpu = null;
let lastGpuFetch = 0;
let cachedNowPlaying = null;
let lastMediaFetch = 0;
let mediaInFlight = null;
let duckRestoreState = null;
let cachedDisk = null;
let lastDiskFetch = 0;

function getDiskSpaceC() {
  const now = Date.now();
  if (cachedDisk && now - lastDiskFetch < 60_000) return cachedDisk;
  lastDiskFetch = now;
  try {
    if (typeof fs.statfsSync === 'function') {
      const targetRoot = process.platform === 'win32' ? 'C:\\' : '/';
      const st = fs.statfsSync(targetRoot);
      const total = Number(((st.blocks * st.bsize) / 1024 ** 3).toFixed(0));
      const free = Number(((st.bavail * st.bsize) / 1024 ** 3).toFixed(0));
      cachedDisk = { diskFreeGB: free, diskTotalGB: total };
      return cachedDisk;
    }
  } catch {
    // ignore
  }
  return cachedDisk || {};
}

function runPowerShell(script, timeout = 4500) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ ok: false, stdout: '', stderr: 'Apenas Windows' });
      return;
    }
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout, windowsHide: true, maxBuffer: 1024 * 1024 * 2 },
      (err, stdout, stderr) => {
        resolve({
          ok: !err,
          stdout: String(stdout || '').trim(),
          stderr: String(stderr || '').trim(),
        });
      }
    );
  });
}

function sampleCpuTimes() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.irq +
      cpu.times.idle;
  }
  return { idle, total };
}

function getCpuPercent() {
  const next = sampleCpuTimes();
  const idleDiff = next.idle - prevCpuTimes.idle;
  const totalDiff = next.total - prevCpuTimes.total;
  prevCpuTimes = next;
  if (totalDiff <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100)));
}

async function fetchTopProcesses() {
  const now = Date.now();
  if (now - lastProcessFetch < 4000 && cachedProcesses.length > 0) {
    return cachedProcesses;
  }
  lastProcessFetch = now;
  if (process.platform !== 'win32') return cachedProcesses;

  const res = await winWorker.sendCommand({ cmd: 'processes' }, 3000);
  if (res.ok && Array.isArray(res.processes)) {
    cachedProcesses = res.processes
      .filter((item) => item && item.name)
      .map((item) => ({
        pid: Number(item.id),
        name: String(item.name),
        memMB: Number(item.memMB) || 0,
      }));
  }
  return cachedProcesses;
}

async function fetchGpuInfo() {
  const now = Date.now();
  if (now - lastGpuFetch < 6000 && cachedGpu) {
    return cachedGpu;
  }
  lastGpuFetch = now;

  // Try nvidia-smi first for real utilization + temperature
  const nvidia = await new Promise((resolve) => {
    execFile(
      'nvidia-smi',
      ['--query-gpu=name,utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits'],
      { timeout: 2000, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
          return;
        }
        const firstLine = String(stdout).trim().split(/\r?\n/)[0] || '';
        const parts = firstLine.split(',').map((s) => s.trim());
        if (parts.length >= 3) {
          resolve({
            name: parts[0],
            usage: Number(parts[1]) || 0,
            tempC: Number(parts[2]) || null,
          });
        } else {
          resolve(null);
        }
      }
    );
  });

  if (nvidia) {
    cachedGpu = nvidia;
    return cachedGpu;
  }

  if (process.platform === 'win32') {
    const wmi = await runPowerShell(
      '(Get-CimInstance Win32_VideoController | Select-Object -First 1 -ExpandProperty Name)',
      2500
    );
    if (wmi.ok && wmi.stdout) {
      cachedGpu = { name: wmi.stdout, usage: null, tempC: null };
      return cachedGpu;
    }
  }

  cachedGpu = { name: 'GPU integrada', usage: null, tempC: null };
  return cachedGpu;
}

async function getTelemetry(opts = {}) {
  const cpu = getCpuPercent();
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = totalBytes - freeBytes;
  const ramPercent = Math.round((usedBytes / totalBytes) * 100);
  const ramUsedGB = Number((usedBytes / 1024 ** 3).toFixed(1));
  const ramTotalGB = Number((totalBytes / 1024 ** 3).toFixed(1));
  const score = Math.max(
    18,
    Math.min(100, Math.round(100 - cpu * 0.35 - Math.max(0, ramPercent - 45) * 0.65))
  );

  // Light mode skips process & GPU queries when the island is collapsed (zero PowerShell/spawn cost)
  let processes = cachedProcesses;
  let gpu = cachedGpu;
  if (!opts.light) {
    [processes, gpu] = await Promise.all([fetchTopProcesses(), fetchGpuInfo()]);
  } else if (opts.includeGpu) {
    gpu = await fetchGpuInfo();
  }

  const disk = getDiskSpaceC();

  return {
    cpu,
    ramPercent,
    ramUsedGB,
    ramTotalGB,
    diskFreeGB: disk.diskFreeGB,
    diskTotalGB: disk.diskTotalGB,
    score,
    uptimeSeconds: Math.floor(os.uptime()),
    hostname: os.hostname(),
    cpuModel: os.cpus()[0]?.model?.trim() || 'CPU',
    platform: process.platform,
    gpu: gpu || undefined,
    processes,
  };
}

function killProcess(pid) {
  return new Promise((resolve) => {
    const numericPid = Number(pid);
    if (!Number.isInteger(numericPid) || numericPid <= 4) {
      resolve({ ok: false, message: 'PID inválido ou processo protegido.' });
      return;
    }
    try {
      process.kill(numericPid);
      lastProcessFetch = 0;
      resolve({ ok: true, message: `Processo ${numericPid} encerrado.` });
    } catch (err) {
      resolve({
        ok: false,
        message: err instanceof Error ? err.message : 'Sem permissão para encerrar o processo.',
      });
    }
  });
}

function scanAndCleanTemp(dryRun = false) {
  const tempDir = os.tmpdir();
  let bytesFound = 0;
  let filesRemoved = 0;
  let filesCount = 0;

  try {
    const entries = fs.readdirSync(tempDir, { withFileTypes: true });
    const now = Date.now();
    const minAgeMs = 1000 * 60 * 30;

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(tempDir, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs < minAgeMs) continue;
        bytesFound += stat.size;
        filesCount += 1;
        if (!dryRun) {
          fs.unlinkSync(fullPath);
          filesRemoved += 1;
        }
      } catch {
        // Locked by OS
      }
    }
  } catch {
    return { ok: false, mb: 0, filesCount: 0, filesRemoved: 0 };
  }

  return {
    ok: true,
    mb: Number((bytesFound / (1024 * 1024)).toFixed(1)),
    filesCount,
    filesRemoved,
  };
}

const APP_MAP = {
  notepad: 'notepad.exe',
  bloco: 'notepad.exe',
  calc: 'calc.exe',
  calculadora: 'calc.exe',
  explorer: 'explorer.exe',
  arquivos: 'explorer.exe',
  terminal: 'wt.exe',
  wt: 'wt.exe',
  cmd: 'cmd.exe',
  powershell: 'powershell.exe',
  paint: 'mspaint.exe',
  code: 'code',
  vscode: 'code',
  'vs code': 'code',
  cursor: 'cursor',
  spotify: 'spotify:',
  whatsapp: 'whatsapp:',
  chrome: 'chrome.exe',
  brave: 'brave.exe',
  firefox: 'firefox.exe',
  opera: 'opera.exe',
  edge: 'msedge.exe',
  obs: 'obs64.exe',
  discord: 'discord:',
  slack: 'slack:',
  teams: 'msteams:',
  steam: 'steam://open/main',
  figma: 'https://www.figma.com',
  notion: 'https://www.notion.so',
  github: 'https://github.com',
  gmail: 'https://mail.google.com',
  youtube: 'https://www.youtube.com',
  chatgpt: 'https://chatgpt.com',
  settings: 'ms-settings:',
  configuracoes: 'ms-settings:',
};

function toSpotifyNativeUri(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'spotify:';
  if (/^spotify:/i.test(s)) return s;
  const webMatch = s.match(
    /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|playlist|album|artist|episode|show)\/([a-zA-Z0-9]+)/i
  );
  if (webMatch) {
    return `spotify:${webMatch[1].toLowerCase()}:${webMatch[2]}`;
  }
  return `spotify:search:${encodeURIComponent(s)}`;
}

async function openTarget(rawTarget) {
  const target = String(rawTarget || '').trim();
  if (!target) return { ok: false, message: 'Destino vazio.' };

  if (/^spotify-play:/i.test(target)) {
    const query = target.slice('spotify-play:'.length).trim();
    const uri = toSpotifyNativeUri(query);
    await shell.openExternal(uri);
    if (/^spotify:(track|playlist|album|episode):/i.test(uri)) {
      setTimeout(() => {
        void mediaControl('playpause');
      }, 1500);
    }
    return { ok: true, message: `Tocando no Spotify: ${query || 'Spotify'}` };
  }

  if (/^https?:\/\/open\.spotify\.com\//i.test(target)) {
    const uri = toSpotifyNativeUri(target);
    await shell.openExternal(uri);
    return { ok: true, message: `Abrindo no Spotify` };
  }

  if (/^(https?:|whatsapp:|spotify:|discord:|slack:|msteams:|steam:|ms-settings:)/i.test(target)) {
    await shell.openExternal(target);
    return { ok: true, message: `Abrindo ${target}` };
  }

  if (fs.existsSync(target)) {
    await shell.openPath(target);
    return { ok: true, message: `Abrindo ${target}` };
  }

  const key = target.toLowerCase();
  const mapped = APP_MAP[key];

  if (!mapped) {
    return { ok: false, message: `Aplicativo "${target}" não encontrado. Use um nome conhecido (ex: vscode, chrome, spotify, discord) ou o caminho completo.` };
  }

  if (/^[a-z0-9.+-]+:/i.test(mapped) && !/^[a-z]:\\/i.test(mapped)) {
    await shell.openExternal(mapped);
    return { ok: true, message: `Abrindo ${key}` };
  }

  try {
    const child = spawn(mapped, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      shell: mapped === 'code' || mapped === 'cursor',
    });
    child.unref();
    return { ok: true, message: `Abrindo ${key}` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : `Não foi possível abrir ${key}.`,
    };
  }
}

async function sendVirtualKey(vkHex) {
  const ps = `
Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class NovvaKey {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo);
}
"@
[NovvaKey]::keybd_event(${vkHex}, 0, 0, 0)
[NovvaKey]::keybd_event(${vkHex}, 0, 2, 0)
`;
  const res = await runPowerShell(ps, 3000);
  return { ok: res.ok };
}

async function mediaControl(action) {
  const keys = {
    playpause: '0xB3',
    next: '0xB0',
    prev: '0xB1',
    mute: '0xAD',
    volup: '0xAF',
    voldown: '0xAE',
  };
  const vk = keys[action];
  if (!vk) return { ok: false, message: 'Ação de mídia inválida.' };
  return sendVirtualKey(vk);
}

// Per-app volume via Windows Core Audio (WASAPI COM interop)
const WASAPI_CSHARP = `
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

[Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"), ComImport]
internal class MMDeviceEnumerator {}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDeviceEnumerator {
  int NotImpl1();
  [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppDevice);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDevice {
  [PreserveSig] int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
}

[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioSessionManager2 {
  int NotImpl1(); int NotImpl2();
  [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator SessionEnum);
}

[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioSessionEnumerator {
  [PreserveSig] int GetCount(out int SessionCount);
  [PreserveSig] int GetSession(int SessionCount, out IAudioSessionControl2 Session);
}

[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioSessionControl2 {
  int NotImpl0(); int NotImpl1(); int NotImpl2(); int NotImpl3();
  int NotImpl4(); int NotImpl5(); int NotImpl6(); int NotImpl7(); int NotImpl8();
  int NotImpl9(); int NotImpl10();
  [PreserveSig] int GetProcessId(out uint pRetVal);
}

[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface ISimpleAudioVolume {
  [PreserveSig] int SetMasterVolume(float fLevel, ref Guid EventContext);
  [PreserveSig] int GetMasterVolume(out float pfLevel);
  [PreserveSig] int SetMute(bool bMute, ref Guid EventContext);
  [PreserveSig] int GetMute(out bool pbMute);
}

public class NovvaAudioItem {
  public int pid;
  public string name;
  public int volume;
  public bool muted;
}

public static class NovvaAudio {
  private static IAudioSessionEnumerator GetEnumerator() {
    var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
    IMMDevice speakers;
    enumerator.GetDefaultAudioEndpoint(0, 1, out speakers);
    Guid iid = typeof(IAudioSessionManager2).GUID;
    object obj;
    speakers.Activate(ref iid, 0, IntPtr.Zero, out obj);
    var mgr = (IAudioSessionManager2)obj;
    IAudioSessionEnumerator sessionEnum;
    mgr.GetSessionEnumerator(out sessionEnum);
    return sessionEnum;
  }

  public static List<NovvaAudioItem> ListSessions() {
    var result = new List<NovvaAudioItem>();
    var seen = new Dictionary<string, NovvaAudioItem>(StringComparer.OrdinalIgnoreCase);
    var sessionEnum = GetEnumerator();
    int count;
    sessionEnum.GetCount(out count);
    for (int i = 0; i < count; i++) {
      IAudioSessionControl2 ctl;
      sessionEnum.GetSession(i, out ctl);
      if (ctl == null) continue;
      uint pid;
      ctl.GetProcessId(out pid);
      if (pid == 0) continue;
      string name = "";
      try { name = Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
      var volCtl = ctl as ISimpleAudioVolume;
      if (volCtl == null) continue;
      float level; bool muted;
      volCtl.GetMasterVolume(out level);
      volCtl.GetMute(out muted);
      if (!seen.ContainsKey(name)) {
        var item = new NovvaAudioItem { pid = (int)pid, name = name, volume = (int)Math.Round(level * 100), muted = muted };
        seen[name] = item;
        result.Add(item);
      }
    }
    return result;
  }

  public static bool SetAppVolume(string appQuery, int volumePercent, int muteState) {
    var sessionEnum = GetEnumerator();
    int count;
    sessionEnum.GetCount(out count);
    bool changed = false;
    Guid ctx = Guid.Empty;
    for (int i = 0; i < count; i++) {
      IAudioSessionControl2 ctl;
      sessionEnum.GetSession(i, out ctl);
      if (ctl == null) continue;
      uint pid;
      ctl.GetProcessId(out pid);
      if (pid == 0) continue;
      string name = "";
      try { name = Process.GetProcessById((int)pid).ProcessName; } catch { continue; }
      if (name.IndexOf(appQuery, StringComparison.OrdinalIgnoreCase) >= 0) {
        var volCtl = ctl as ISimpleAudioVolume;
        if (volCtl == null) continue;
        if (volumePercent >= 0) {
          float clamped = Math.Max(0f, Math.Min(1f, volumePercent / 100f));
          volCtl.SetMasterVolume(clamped, ref ctx);
        }
        if (muteState >= 0) {
          volCtl.SetMute(muteState == 1, ref ctx);
        }
        changed = true;
      }
    }
    return changed;
  }
}
`;

async function getAudioSessions() {
  if (process.platform !== 'win32') return [];
  const ps = `
Add-Type -TypeDefinition @"
${WASAPI_CSHARP}
"@
$list = [NovvaAudio]::ListSessions()
if ($list.Count -eq 0) { "[]" } else { $list | ConvertTo-Json -Compress }
`;
  const res = await runPowerShell(ps, 5000);
  if (!res.ok || !res.stdout) return [];
  try {
    const parsed = JSON.parse(res.stdout);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr.filter((x) => x && x.name);
  } catch {
    return [];
  }
}

async function setAppVolume(appName, volumePercent, muted) {
  const safeName = String(appName || '').replace(/[^a-zA-Z0-9._\-\s]/g, '').trim();
  if (!safeName) return { ok: false, message: 'Nome do aplicativo inválido.' };
  const volArg = typeof volumePercent === 'number' ? Math.max(0, Math.min(100, Math.round(volumePercent))) : -1;
  const muteArg = typeof muted === 'boolean' ? (muted ? 1 : 0) : -1;

  const ps = `
Add-Type -TypeDefinition @"
${WASAPI_CSHARP}
"@
$changed = [NovvaAudio]::SetAppVolume('${safeName.replace(/'/g, "''")}', ${volArg}, ${muteArg})
if ($changed) { "OK" } else { "NOT_FOUND" }
`;
  const res = await runPowerShell(ps, 5000);
  if (res.ok && res.stdout.includes('OK')) {
    return {
      ok: true,
      message:
        volArg >= 0
          ? `Volume de ${safeName} ajustado para ${volArg}%.`
          : `${safeName} ${muteArg === 1 ? 'silenciado' : 'reativado'}.`,
    };
  }
  return { ok: false, message: `Nenhuma sessão de áudio ativa encontrada para "${safeName}".` };
}

// Windows Power Plans (Game Mode)
const POWER_GUIDS = {
  balanced: '381b4222-f694-41f0-9685-ff5bb260df2e',
  'high-performance': '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
  'power-saver': 'a1841308-3541-4fab-bc81-f71556f20b4a',
};

async function getPowerPlan() {
  if (process.platform !== 'win32') return { active: 'balanced', raw: 'Equilibrado' };
  const res = await runPowerShell('powercfg /getactivescheme', 3000);
  const out = res.stdout.toLowerCase();
  if (out.includes(POWER_GUIDS['high-performance'])) {
    return { active: 'high-performance', raw: 'Alto desempenho' };
  }
  if (out.includes(POWER_GUIDS['power-saver'])) {
    return { active: 'power-saver', raw: 'Economia de energia' };
  }
  return { active: 'balanced', raw: 'Equilibrado' };
}

async function setPowerPlan(plan) {
  const guid = POWER_GUIDS[plan];
  if (!guid) return { ok: false, message: 'Plano de energia inválido.' };
  if (process.platform !== 'win32') {
    return { ok: true, message: `Plano ${plan} aplicado.` };
  }
  // Ensure plan exists (on Modern Standby systems high-performance might need duplicate)
  const res = await runPowerShell(`powercfg /setactive ${guid}`, 3500);
  if (res.ok) {
    const labels = {
      balanced: 'Equilibrado',
      'high-performance': 'Alto desempenho',
      'power-saver': 'Economia de energia',
    };
    return { ok: true, message: `Plano de energia: ${labels[plan]}.` };
  }
  return {
    ok: false,
    message: 'Este PC usa Modern Standby e não expõe o esquema clássico de Alto Desempenho.',
  };
}

// Safe, user-scoped reversible Windows tweaks (HKCU only — no admin needed)
const TWEAK_DEFS = {
  'game-mode': {
    path: 'HKCU:\\Software\\Microsoft\\GameBar',
    name: 'AutoGameModeEnabled',
    type: 'DWord',
    on: 1,
    off: 0,
  },
  'mouse-raw': {
    path: 'HKCU:\\Control Panel\\Mouse',
    name: 'MouseSpeed',
    type: 'String',
    on: '0',
    off: '1',
  },
  'no-start-ads': {
    path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager',
    name: 'SubscribedContent-338388Enabled',
    type: 'DWord',
    on: 0,
    off: 1,
  },
  'no-transparency': {
    path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
    name: 'EnableTransparency',
    type: 'DWord',
    on: 0,
    off: 1,
  },
};

async function getWindowsTweaks() {
  if (process.platform !== 'win32') {
    return {
      'game-mode': false,
      'mouse-raw': false,
      'no-start-ads': false,
      'no-transparency': false,
    };
  }
  const lines = Object.entries(TWEAK_DEFS).map(([id, def]) => {
    const expected = typeof def.on === 'string' ? `'${def.on}'` : String(def.on);
    return `'${id}' = ((Get-ItemProperty -Path '${def.path}' -Name '${def.name}' -ErrorAction SilentlyContinue).'${def.name}' -eq ${expected})`;
  });
  const ps = `@{ ${lines.join('; ')} } | ConvertTo-Json -Compress`;
  const res = await runPowerShell(ps, 3500);
  if (res.ok && res.stdout) {
    try {
      return JSON.parse(res.stdout);
    } catch {
      // fallback
    }
  }
  return {
    'game-mode': false,
    'mouse-raw': false,
    'no-start-ads': false,
    'no-transparency': false,
  };
}

async function setWindowsTweak(id, enabled) {
  const def = TWEAK_DEFS[id];
  if (!def) return { ok: false, message: 'Ajuste desconhecido.' };
  const val = enabled ? def.on : def.off;
  const valExpr = typeof val === 'string' ? `'${val}'` : String(val);
  const ps = `
if (-not (Test-Path '${def.path}')) { New-Item -Path '${def.path}' -Force | Out-Null }
Set-ItemProperty -Path '${def.path}' -Name '${def.name}' -Type ${def.type} -Value ${valExpr}
`;
  const res = await runPowerShell(ps, 3500);
  return {
    ok: res.ok,
    message: res.ok
      ? `Ajuste ${enabled ? 'aplicado' : 'revertido'}.`
      : 'Não foi possível alterar o registro.',
  };
}

// Convert readable hotkey ("Ctrl+Shift+M", "Alt+F9", "F10") to SendKeys notation
function toSendKeys(combo) {
  const parts = String(combo || '')
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  let prefix = '';
  let key = '';
  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'ctrl' || low === 'control') prefix += '^';
    else if (low === 'shift') prefix += '+';
    else if (low === 'alt') prefix += '%';
    else if (/^f\d{1,2}$/i.test(part)) key = `{${part.toUpperCase()}}`;
    else if (['enter', 'tab', 'esc', 'space', 'up', 'down', 'left', 'right', 'home', 'end'].includes(low)) {
      key = low === 'space' ? ' ' : `{${part.toUpperCase()}}`;
    } else {
      key = part.length === 1 ? part.toLowerCase() : `{${part.toUpperCase()}}`;
    }
  }
  return prefix + key;
}

async function sendHotkey(combo) {
  const sendKeysExpr = toSendKeys(combo);
  if (!sendKeysExpr) return { ok: false, message: 'Atalho vazio.' };
  const safe = sendKeysExpr.replace(/'/g, "''");
  const ps = `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${safe}')`;
  const res = await runPowerShell(ps, 3000);
  return {
    ok: res.ok,
    message: res.ok ? `Atalho ${combo} disparado.` : 'Falha ao enviar atalho.',
  };
}

// Check if another foreground app is fullscreen or a web browser via persistent worker (zero spawn overhead)
async function shouldAutoHideWindow(ownPid, opts = {}) {
  if (process.platform !== 'win32') return false;
  if (!opts.hideFullscreen && !opts.hideBrowser) return false;
  const res = await winWorker.sendCommand(
    {
      cmd: 'autohide',
      selfPid: Number(ownPid) || 0,
      hideFullscreen: Boolean(opts.hideFullscreen),
      hideBrowser: Boolean(opts.hideBrowser),
    },
    1800
  );
  return Boolean(res.ok && res.hide);
}

async function getCaptureSources() {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 220, height: 124 },
    });
    return sources.slice(0, 8).map((src) => ({
      id: src.id,
      name: src.name,
      thumbnail: src.thumbnail.toDataURL(),
    }));
  } catch {
    return [];
  }
}

function saveRecording(arrayBuffer) {
  try {
    const videosDir = path.join(app.getPath('videos'), 'Novva');
    fs.mkdirSync(videosDir, { recursive: true });
    const now = new Date();
    const stamp = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
      '-',
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
    ].join('');
    const filePath = path.join(videosDir, `novva-${stamp}.webm`);
    fs.writeFileSync(filePath, Buffer.from(arrayBuffer));
    return { ok: true, filePath, folder: videosDir };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erro ao salvar gravação.',
    };
  }
}

const DESKTOP_CATEGORIES = {
  Imagens: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.ico', '.avif'],
  Documentos: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.csv', '.rtf'],
  Videos: ['.mp4', '.mkv', '.mov', '.avi', '.webm'],
  Audios: ['.mp3', '.wav', '.flac', '.ogg', '.m4a'],
  Compactados: ['.zip', '.rar', '.7z', '.tar', '.gz'],
  Instaladores: ['.exe', '.msi', '.msix', '.appx'],
};

function getUndoManifestPath() {
  return path.join(app.getPath('userData'), 'novva-desktop-undo.json');
}

function classifyDesktopFile(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (!ext || ext === '.lnk' || ext === '.url' || ext === '.ini') return null;
  for (const [folder, exts] of Object.entries(DESKTOP_CATEGORIES)) {
    if (exts.includes(ext)) return folder;
  }
  return null;
}

function scanDesktop() {
  const desktopDir = app.getPath('desktop');
  const groups = {};
  let totalFiles = 0;
  try {
    const entries = fs.readdirSync(desktopDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const cat = classifyDesktopFile(entry.name);
      if (!cat) continue;
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(entry.name);
      totalFiles += 1;
    }
  } catch {
    // ignore
  }
  return {
    totalFiles,
    groups,
    hasUndo: fs.existsSync(getUndoManifestPath()),
  };
}

function organizeDesktop() {
  const desktopDir = app.getPath('desktop');
  const moved = [];
  try {
    const entries = fs.readdirSync(desktopDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const cat = classifyDesktopFile(entry.name);
      if (!cat) continue;
      const targetDir = path.join(desktopDir, cat);
      fs.mkdirSync(targetDir, { recursive: true });
      const from = path.join(desktopDir, entry.name);
      let to = path.join(targetDir, entry.name);
      if (fs.existsSync(to)) {
        const parsed = path.parse(entry.name);
        to = path.join(targetDir, `${parsed.name}-${Date.now()}${parsed.ext}`);
      }
      try {
        fs.renameSync(from, to);
        moved.push({ from, to });
      } catch {
        // skip locked files
      }
    }
    if (moved.length > 0) {
      fs.writeFileSync(getUndoManifestPath(), JSON.stringify(moved, null, 2), 'utf-8');
    }
    return {
      ok: true,
      movedCount: moved.length,
      message:
        moved.length > 0
          ? `${moved.length} arquivo(s) organizados em pastas na Área de Trabalho.`
          : 'Nenhum arquivo solto para organizar.',
    };
  } catch (err) {
    return {
      ok: false,
      movedCount: 0,
      message: err instanceof Error ? err.message : 'Erro ao organizar Área de Trabalho.',
    };
  }
}

function undoOrganizeDesktop() {
  const manifestPath = getUndoManifestPath();
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, restoredCount: 0, message: 'Nenhuma organização recente para desfazer.' };
  }
  try {
    const list = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    let restored = 0;
    for (const item of list) {
      if (item && item.to && item.from && fs.existsSync(item.to) && !fs.existsSync(item.from)) {
        try {
          fs.renameSync(item.to, item.from);
          restored += 1;
        } catch {
          // skip
        }
      }
    }
    fs.unlinkSync(manifestPath);
    return {
      ok: true,
      restoredCount: restored,
      message: `${restored} arquivo(s) devolvidos para a Área de Trabalho.`,
    };
  } catch (err) {
    return {
      ok: false,
      restoredCount: 0,
      message: err instanceof Error ? err.message : 'Falha ao desfazer organização.',
    };
  }
}

function downloadMedia(url, mode = 'video') {
  return new Promise((resolve) => {
    const cleanUrl = String(url || '').trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      resolve({ ok: false, message: 'Informe um link válido (YouTube ou Instagram).' });
      return;
    }
    const outDir = path.join(app.getPath('downloads'), 'Novva');
    fs.mkdirSync(outDir, { recursive: true });
    const outTemplate = path.join(outDir, '%(title).80s.%(ext)s');

    const args =
      mode === 'audio'
        ? ['-x', '--audio-format', 'mp3', '-o', outTemplate, cleanUrl]
        : ['-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best', '-o', outTemplate, cleanUrl];

    execFile('yt-dlp', args, { timeout: 120000, windowsHide: true }, (err, _stdout, stderr) => {
      if (err) {
        const msg = String(stderr || err.message || '');
        if (/ENOENT|not recognized|não é reconhecido/i.test(msg)) {
          resolve({
            ok: false,
            message: 'Instale o yt-dlp uma vez no terminal: winget install yt-dlp.yt-dlp',
          });
          return;
        }
        resolve({ ok: false, message: `Falha ao baixar: ${msg.slice(0, 120)}` });
        return;
      }
      resolve({
        ok: true,
        folder: outDir,
        message: `Salvo em Downloads/Novva (${mode === 'audio' ? 'MP3' : 'MP4'}).`,
      });
    });
  });
}

async function triggerWebhook({ url, method = 'POST', authHeader, payloadJson }) {
  try {
    const parsed = new URL(String(url || '').trim());
    if (!/^https?:$/i.test(parsed.protocol)) {
      return { ok: false, message: 'URL de webhook precisa começar com http:// ou https://.' };
    }
    const headers = { 'Content-Type': 'application/json' };
    if (authHeader && authHeader.trim()) {
      headers.Authorization = authHeader.trim();
    }
    const init = {
      method: method === 'GET' ? 'GET' : 'POST',
      headers,
    };
    if (init.method === 'POST' && payloadJson && payloadJson.trim()) {
      init.body = payloadJson.trim();
    }
    const res = await fetch(parsed.toString(), init);
    return {
      ok: res.ok,
      status: res.status,
      message: res.ok ? `Automação disparada (HTTP ${res.status}).` : `Webhook retornou HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erro ao disparar webhook.',
    };
  }
}

function getClipboardText() {
  try {
    return clipboard.readText() || '';
  } catch {
    return '';
  }
}

function setClipboardText(text) {
  try {
    clipboard.writeText(String(text || ''));
    return true;
  } catch {
    return false;
  }
}

function showNotification(title, body) {
  try {
    if (Notification.isSupported()) {
      new Notification({ title: String(title), body: String(body), silent: false }).show();
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

let activeGameModeBackup = null;
let activeCliChild = null;

async function runDeepOptimize() {
  const before = await getTelemetry();
  let restorePointCreated = false;
  let restorePointNote = 'Ponto de restauração indisponível sem permissão de administrador.';

  if (process.platform === 'win32') {
    const rp = await runPowerShell(
      `Checkpoint-Computer -Description 'Novva Otimizacao Profunda' -RestorePointType 'MODIFY_SETTINGS' -ErrorAction Stop`,
      15000
    );
    if (rp.ok) {
      restorePointCreated = true;
      restorePointNote = 'Ponto de restauração criado com sucesso.';
    } else if (/frequency|frequência|24/i.test(rp.stderr || '')) {
      restorePointCreated = true;
      restorePointNote = 'Já existe um ponto de restauração recente do Windows (< 24h).';
    }
  }

  const tempRes = scanAndCleanTemp(false);
  const tweaksApplied = [];

  if (process.platform === 'win32') {
    const adsRes = await setWindowsTweak('no-start-ads', true);
    if (adsRes.ok) tweaksApplied.push('Sugestões e anúncios do Iniciar desativados');

    // Disable Windows tips & consumer telemetry in HKCU (safe, user-level, reversible)
    const tipPs = `
$p = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager'
if (Test-Path $p) {
  Set-ItemProperty -Path $p -Name 'SubscribedContent-338389Enabled' -Type DWord -Value 0 -ErrorAction SilentlyContinue
  Set-ItemProperty -Path $p -Name 'SoftLandingEnabled' -Type DWord -Value 0 -ErrorAction SilentlyContinue
  Set-ItemProperty -Path $p -Name 'SystemPaneSuggestionsEnabled' -Type DWord -Value 0 -ErrorAction SilentlyContinue
}
`;
    const tipRes = await runPowerShell(tipPs, 4000);
    if (tipRes.ok) tweaksApplied.push('Dicas e sugestões em segundo plano reduzidas');
  }

  const after = await getTelemetry();
  return {
    ok: true,
    restorePointCreated,
    restorePointNote,
    tempFreedMB: tempRes.mb || 0,
    tweaksApplied,
    beforeRamPercent: before.ramPercent,
    afterRamPercent: after.ramPercent,
    message: `Otimização profunda concluída (${tempRes.mb || 0} MB limpos). ${restorePointNote}`,
  };
}

async function toggleGameModePro(active) {
  const beforeTel = await getTelemetry();
  const beforePlan = await getPowerPlan();
  const before = {
    cpu: beforeTel.cpu,
    ramPercent: beforeTel.ramPercent,
    ramUsedGB: beforeTel.ramUsedGB,
    powerPlan: beforePlan.active,
  };

  if (active) {
    const prevTweaks = await getWindowsTweaks();
    activeGameModeBackup = {
      powerPlan: beforePlan.active,
      gameMode: prevTweaks['game-mode'],
      transparency: prevTweaks['no-transparency'],
    };
    await setPowerPlan('high-performance');
    await setWindowsTweak('game-mode', true);
    await setWindowsTweak('no-transparency', true);
  } else {
    const restorePlan = activeGameModeBackup?.powerPlan || 'balanced';
    await setPowerPlan(restorePlan);
    await setWindowsTweak('game-mode', activeGameModeBackup ? activeGameModeBackup.gameMode : false);
    await setWindowsTweak(
      'no-transparency',
      activeGameModeBackup ? activeGameModeBackup.transparency : false
    );
    activeGameModeBackup = null;
  }

  await new Promise((r) => setTimeout(r, 700));
  const afterTel = await getTelemetry();
  const afterPlan = await getPowerPlan();
  const after = {
    cpu: afterTel.cpu,
    ramPercent: afterTel.ramPercent,
    ramUsedGB: afterTel.ramUsedGB,
    powerPlan: afterPlan.active,
  };

  return {
    ok: true,
    active: Boolean(active),
    before,
    after,
    canUndo: Boolean(active && activeGameModeBackup),
    message: active
      ? 'Pro Max ativado: Alto Desempenho, Modo Jogo e transparências reduzidas.'
      : 'Configuração anterior do Windows restaurada.',
  };
}

function whereCommand(cmd) {
  return new Promise((resolve) => {
    const finder = process.platform === 'win32' ? 'where.exe' : 'which';
    execFile(finder, [cmd], { timeout: 2500, windowsHide: true }, (err, stdout) => {
      if (err || !stdout) {
        resolve(null);
        return;
      }
      const first = String(stdout).trim().split(/\r?\n/)[0];
      resolve(first || null);
    });
  });
}

async function detectCodingClis() {
  const defs = [
    { id: 'claude', label: 'Claude Code', command: 'claude' },
    { id: 'codex', label: 'Codex CLI', command: 'codex' },
    { id: 'gemini', label: 'Gemini CLI', command: 'gemini' },
  ];
  const results = await Promise.all(
    defs.map(async (d) => {
      const found = await whereCommand(d.command);
      return {
        ...d,
        installed: Boolean(found),
        path: found || undefined,
      };
    })
  );
  return results;
}

function cancelCodingCli() {
  if (activeCliChild && !activeCliChild.killed) {
    try {
      activeCliChild.kill();
    } catch {
      // ignore
    }
    activeCliChild = null;
    return { ok: true, message: 'Execução interrompida.' };
  }
  return { ok: false, message: 'Nenhum agente CLI em execução.' };
}

function runCodingCli({ cli, prompt, cwd }, onEvent) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) {
    return { ok: false, message: 'Escreva um pedido para o agente de código.' };
  }
  if (!['claude', 'codex', 'gemini'].includes(cli)) {
    return { ok: false, message: 'CLI não suportada.' };
  }

  cancelCodingCli();

  let args = ['-p', cleanPrompt];
  if (cli === 'codex') {
    args = ['exec', cleanPrompt];
  }

  const workDir = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
  try {
    const child = spawn(cli, args, {
      cwd: workDir,
      shell: true,
      windowsHide: true,
      env: process.env,
    });
    activeCliChild = child;

    child.stdout.on('data', (chunk) => {
      onEvent?.({ type: 'stdout', cli, text: chunk.toString('utf-8') });
    });
    child.stderr.on('data', (chunk) => {
      onEvent?.({ type: 'stderr', cli, text: chunk.toString('utf-8') });
    });
    child.on('error', (err) => {
      activeCliChild = null;
      onEvent?.({ type: 'error', cli, text: err.message || 'Falha ao iniciar CLI.' });
    });
    child.on('close', (code) => {
      activeCliChild = null;
      onEvent?.({ type: 'done', cli, text: '', code });
    });

    return { ok: true, message: `${cli} iniciado em ${workDir}.` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erro ao executar CLI.',
    };
  }
}

function formatMediaAppName(appId) {
  const raw = String(appId || '');
  if (/spotify/i.test(raw)) return 'Spotify';
  if (/chrome/i.test(raw)) return 'Chrome';
  if (/msedge|edge/i.test(raw)) return 'Edge';
  if (/brave/i.test(raw)) return 'Brave';
  if (/firefox/i.test(raw)) return 'Firefox';
  if (/applemusic|itunes/i.test(raw)) return 'Apple Music';
  if (/deezer/i.test(raw)) return 'Deezer';
  if (/tidal/i.test(raw)) return 'TIDAL';
  if (/vlc/i.test(raw)) return 'VLC';
  const cleaned = raw.replace(/\.exe$/i, '').split('!').pop() || raw;
  return cleaned.slice(0, 24) || 'Mídia';
}

function getNowPlaying() {
  if (process.platform !== 'win32') return Promise.resolve(null);
  const now = Date.now();
  if (mediaInFlight) return mediaInFlight;
  if (now - lastMediaFetch < 1100 && cachedNowPlaying !== undefined) {
    return Promise.resolve(cachedNowPlaying);
  }

  mediaInFlight = winWorker
    .sendCommand({ cmd: 'nowplaying' }, 3500)
    .then((res) => {
      lastMediaFetch = Date.now();
      mediaInFlight = null;
      if (!res.ok) return cachedNowPlaying;
      const parsed = res.data;
      if (!parsed || !parsed.title) {
        cachedNowPlaying = null;
        return null;
      }
      const appId = String(parsed.appId || '');
      let coverDataUrl = null;
      if (parsed.sameTrack && cachedNowPlaying?.coverDataUrl) {
        coverDataUrl = cachedNowPlaying.coverDataUrl;
      } else if (parsed.thumbBase64) {
        coverDataUrl = `data:${parsed.mime || 'image/png'};base64,${parsed.thumbBase64}`;
      }
      cachedNowPlaying = {
        source: /spotify/i.test(appId) ? 'spotify' : 'other',
        appName: formatMediaAppName(appId),
        title: String(parsed.title).trim(),
        artist: String(parsed.artist || '').trim(),
        album: String(parsed.album || '').trim(),
        isPlaying: Boolean(parsed.isPlaying),
        positionSec: Number(parsed.positionSec) || 0,
        durationSec: Number(parsed.durationSec) || 0,
        coverDataUrl,
        updatedAt: Date.now(),
      };
      return cachedNowPlaying;
    })
    .catch(() => {
      mediaInFlight = null;
      return cachedNowPlaying;
    });

  return mediaInFlight;
}

// Audio Ducking: smoothly lower Spotify/media volume while Novva listens or speaks, then restore exact level
async function duckMediaVolume(ducking) {
  if (process.platform !== 'win32') return { ok: true };
  try {
    if (ducking) {
      if (duckRestoreState) return { ok: true };
      const sessions = await getAudioSessions();
      const target =
        sessions.find((s) => /spotify/i.test(s.name) && !s.muted && s.volume > 12) ||
        sessions.find((s) => !s.muted && s.volume > 18);
      if (!target) return { ok: false };
      duckRestoreState = { name: target.name, volume: target.volume };
      const lowered = Math.max(8, Math.round(target.volume * 0.25));
      await setAppVolume(target.name, lowered);
      return { ok: true, duckedApp: target.name };
    }

    if (duckRestoreState) {
      const prev = duckRestoreState;
      duckRestoreState = null;
      await setAppVolume(prev.name, prev.volume);
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// Capture selected text (safely preserving clipboard) + active screen snapshot for Alt+A Quick AI Context
async function captureActiveContext() {
  const prevClip = clipboard.readText() || '';
  let selectedText = '';
  if (process.platform === 'win32') {
    const marker = `__NOVVA_CTX_${Date.now()}__`;
    clipboard.writeText(marker);
    await sendHotkey('Ctrl+C');
    await new Promise((r) => setTimeout(r, 150));
    const copied = clipboard.readText() || '';
    if (copied && copied !== marker) {
      selectedText = copied.trim().slice(0, 6000);
    }
    clipboard.writeText(prevClip);
  }

  let screenshotDataUrl = null;
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1280, height: 720 },
    });
    if (sources[0]?.thumbnail) {
      screenshotDataUrl = sources[0].thumbnail.toDataURL();
    }
  } catch {
    screenshotDataUrl = null;
  }

  return {
    selectedText,
    screenshotDataUrl,
    capturedAt: Date.now(),
  };
}

// Parse .ics calendar feed (Google Calendar / Outlook iCal secret URL) into upcoming events + meeting links
function parseIcsDate(raw) {
  const clean = String(raw || '').trim();
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const h = Number(m[4] || 0);
  const mi = Number(m[5] || 0);
  const s = Number(m[6] || 0);
  if (m[7] === 'Z') return Date.UTC(y, mo, d, h, mi, s);
  return new Date(y, mo, d, h, mi, s).getTime();
}

async function fetchCalendarIcs(url) {
  const cleanUrl = String(url || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return { ok: false, events: [], message: 'Informe uma URL .ics válida (https://...).' };
  }
  try {
    const res = await fetch(cleanUrl, { headers: { 'User-Agent': 'Novva-Calendar/1.0' } });
    if (!res.ok) {
      return { ok: false, events: [], message: `Calendário respondeu HTTP ${res.status}.` };
    }
    const raw = (await res.text()).replace(/\r?\n[ \t]/g, '');
    const blocks = raw.split('BEGIN:VEVENT').slice(1);
    const now = Date.now();
    const horizon = now + 7 * 24 * 60 * 60 * 1000;
    const events = [];

    for (const block of blocks) {
      const endIdx = block.indexOf('END:VEVENT');
      const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
      const getField = (key) => {
        const re = new RegExp(`^${key}(?:;[^:]*)?:(.*)$`, 'im');
        const match = body.match(re);
        return match ? match[1].replace(/\\n/g, ' ').replace(/\\,/g, ',').trim() : '';
      };
      const startMs = parseIcsDate(getField('DTSTART'));
      if (!startMs) continue;
      const endMs = parseIcsDate(getField('DTEND')) || startMs + 30 * 60 * 1000;
      if (endMs < now - 10 * 60 * 1000 || startMs > horizon) continue;

      const title = getField('SUMMARY') || 'Compromisso';
      const location = getField('LOCATION');
      const desc = getField('DESCRIPTION');
      const combined = `${location} ${desc}`;
      const urlMatch = combined.match(
        /https?:\/\/(?:meet\.google\.com\/[^\s"'<>]+|[\w.-]*zoom\.us\/j\/[^\s"'<>]+|teams\.microsoft\.com\/l\/meetup-join\/[^\s"'<>]+)/i
      );

      events.push({
        id: `ev-${startMs}-${events.length}`,
        title,
        startAt: startMs,
        endAt: endMs,
        location: location || undefined,
        meetingUrl: urlMatch ? urlMatch[0] : undefined,
      });
    }

    events.sort((a, b) => a.startAt - b.startAt);
    return {
      ok: true,
      events: events.slice(0, 12),
      message: `${events.length} compromisso(s) nos próximos 7 dias.`,
    };
  } catch (err) {
    return {
      ok: false,
      events: [],
      message: err instanceof Error ? err.message : 'Falha ao carregar calendário.',
    };
  }
}

async function openFilePath(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, message: 'Arquivo não encontrado no disco.' };
  }
  const err = await shell.openPath(filePath);
  return { ok: !err, message: err || 'Arquivo aberto.' };
}

async function lockWorkstation() {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Bloqueio rápido disponível no Windows.' };
  }
  try {
    const child = spawn('rundll32.exe', ['user32.dll,LockWorkStation'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
    return { ok: true, message: 'Tela bloqueada.' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Falha ao bloquear tela.' };
  }
}

async function setWindowsDnd(enabled) {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Não Perturbe disponível no Windows.' };
  }
  const val = enabled ? 0 : 1; // 0 = mute toasts (DND ON), 1 = normal toasts
  const ps = `
$p = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings'
if (!(Test-Path $p)) { New-Item -Path $p -Force | Out-Null }
Set-ItemProperty -Path $p -Name 'NOC_GLOBAL_SETTING_TOASTS_ENABLED' -Type DWord -Value ${val}
`;
  const res = await runPowerShell(ps, 3000);
  return {
    ok: res.ok,
    message: enabled
      ? 'Não Perturbe do Windows ativado (notificações silenciadas).'
      : 'Notificações do Windows restauradas.',
  };
}

function dispose() {
  winWorker.dispose();
}

module.exports = {
  getTelemetry,
  killProcess,
  scanAndCleanTemp,
  openTarget,
  mediaControl,
  getNowPlaying,
  duckMediaVolume,
  captureActiveContext,
  fetchCalendarIcs,
  openFilePath,
  lockWorkstation,
  setWindowsDnd,
  dispose,
  getAudioSessions,
  setAppVolume,
  getPowerPlan,
  setPowerPlan,
  getWindowsTweaks,
  setWindowsTweak,
  sendHotkey,
  shouldAutoHideWindow,
  getCaptureSources,
  saveRecording,
  scanDesktop,
  organizeDesktop,
  undoOrganizeDesktop,
  downloadMedia,
  triggerWebhook,
  runDeepOptimize,
  toggleGameModePro,
  detectCodingClis,
  runCodingCli,
  cancelCodingCli,
  getClipboardText,
  setClipboardText,
  showNotification,
};
