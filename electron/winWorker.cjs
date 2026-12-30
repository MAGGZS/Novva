const { spawn } = require('node:child_process');

// Single persistent PowerShell 5.1 worker to eliminate spawning new powershell.exe processes every second.
// Handles: autoHide check, SMTC nowPlaying (+ timeline + cached album art), top processes, and audio ducking.

const WORKER_SCRIPT = `
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'

Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type @"
using System;
using System.Runtime.InteropServices;
public struct NOVVA_RECT { public int Left; public int Top; public int Right; public int Bottom; }
public static class NovvaWin32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out NOVVA_RECT rect);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
}
"@

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(2200) | Out-Null
  $netTask.Result
}

[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IInputStream,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
$smtcMgr = $null
$lastTrackKey = ''

function Emit($obj) {
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 6))
  [Console]::Out.Flush()
}

Emit @{ ready = $true }

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  $reqId = $null
  try {
    $req = $line | ConvertFrom-Json
    $reqId = $req.id
    $cmd = [string]$req.cmd

    if ($cmd -eq 'autohide') {
      $selfPid = [int]$req.selfPid
      $hideFs = [bool]$req.hideFullscreen
      $hideBr = [bool]$req.hideBrowser
      $hwnd = [NovvaWin32]::GetForegroundWindow()
      $shouldHide = $false
      if ($hwnd -ne [IntPtr]::Zero) {
        $fgPid = [uint32]0
        [NovvaWin32]::GetWindowThreadProcessId($hwnd, [ref]$fgPid) | Out-Null
        if ([int]$fgPid -ne $selfPid -and $fgPid -gt 4) {
          $procName = ''
          try { $procName = (Get-Process -Id $fgPid).ProcessName.ToLower() } catch {}
          if ($procName -and $procName -ne 'explorer' -and $procName -ne 'shellexperiencehost' -and $procName -ne 'searchhost') {
            if ($hideBr -and @('chrome','msedge','brave','firefox','opera','vivaldi','arc','zen') -contains $procName) {
              $shouldHide = $true
            }
            if (-not $shouldHide -and $hideFs) {
              $r = New-Object NOVVA_RECT
              if ([NovvaWin32]::GetWindowRect($hwnd, [ref]$r)) {
                $sw = [NovvaWin32]::GetSystemMetrics(0)
                $sh = [NovvaWin32]::GetSystemMetrics(1)
                if (($r.Right - $r.Left) -ge $sw -and ($r.Bottom - $r.Top) -ge $sh) {
                  $shouldHide = $true
                }
              }
            }
          }
        }
      }
      Emit @{ id = $reqId; ok = $true; hide = $shouldHide }
      continue
    }

    if ($cmd -eq 'processes') {
      $procs = @(Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 8 | ForEach-Object {
        @{ id = $_.Id; name = $_.ProcessName; memMB = [math]::Round($_.WorkingSet64 / 1MB, 1) }
      })
      Emit @{ id = $reqId; ok = $true; processes = $procs }
      continue
    }

    if ($cmd -eq 'nowplaying') {
      if ($null -eq $smtcMgr) {
        $smtcMgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
      }
      if ($null -eq $smtcMgr) {
        Emit @{ id = $reqId; ok = $true; data = $null }
        continue
      }
      $sessions = @($smtcMgr.GetSessions())
      $target = $null
      foreach ($s in $sessions) {
        $pb = $s.GetPlaybackInfo()
        if ($s.SourceAppUserModelId -match 'Spotify' -and [int]$pb.PlaybackStatus -eq 4) { $target = $s; break }
      }
      if (-not $target) {
        foreach ($s in $sessions) {
          $pb = $s.GetPlaybackInfo()
          if ([int]$pb.PlaybackStatus -eq 4) { $target = $s; break }
        }
      }
      if (-not $target) {
        foreach ($s in $sessions) {
          if ($s.SourceAppUserModelId -match 'Spotify') { $target = $s; break }
        }
      }
      if (-not $target) { $target = $smtcMgr.GetCurrentSession() }
      if (-not $target) {
        $lastTrackKey = ''
        Emit @{ id = $reqId; ok = $true; data = $null }
        continue
      }
      $info = Await ($target.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      if ($null -eq $info -or [string]::IsNullOrWhiteSpace($info.Title)) {
        $lastTrackKey = ''
        Emit @{ id = $reqId; ok = $true; data = $null }
        continue
      }
      $pb = $target.GetPlaybackInfo()
      $tl = $target.GetTimelineProperties()
      $posSec = 0
      $durSec = 0
      if ($null -ne $tl) {
        try {
          $durSec = [math]::Max(0, [int][math]::Floor($tl.EndTime.TotalSeconds))
          $posSec = [math]::Max(0, [int][math]::Floor($tl.Position.TotalSeconds))
        } catch {}
      }
      $appId = [string]$target.SourceAppUserModelId
      $trackKey = "$appId|$($info.Title)|$($info.Artist)|$($info.AlbumTitle)"
      $sameTrack = ($trackKey -eq $lastTrackKey)
      $b64 = $null
      $mime = 'image/png'
      if (-not $sameTrack -and $null -ne $info.Thumbnail) {
        $rtStream = Await ($info.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        if ($null -ne $rtStream) {
          $netStream = $asStream.Invoke($null, @($rtStream))
          if ($null -ne $netStream) {
            $ms = New-Object System.IO.MemoryStream
            $netStream.CopyTo($ms)
            $bytes = $ms.ToArray()
            $ms.Dispose()
            $netStream.Dispose()
            if ($bytes.Length -gt 0 -and $bytes.Length -lt 2097152) {
              if ($bytes.Length -ge 3 -and $bytes[0] -eq 255 -and $bytes[1] -eq 216 -and $bytes[2] -eq 255) { $mime = 'image/jpeg' }
              elseif ($bytes.Length -ge 4 -and $bytes[0] -eq 82 -and $bytes[1] -eq 73 -and $bytes[2] -eq 70 -and $bytes[3] -eq 70) { $mime = 'image/webp' }
              $b64 = [Convert]::ToBase64String($bytes)
            }
          }
        }
      }
      $lastTrackKey = $trackKey
      Emit @{
        id = $reqId
        ok = $true
        data = @{
          appId = $appId
          title = [string]$info.Title
          artist = [string]$info.Artist
          album = [string]$info.AlbumTitle
          isPlaying = ([int]$pb.PlaybackStatus -eq 4)
          positionSec = $posSec
          durationSec = $durSec
          sameTrack = $sameTrack
          mime = $mime
          thumbBase64 = $b64
        }
      }
      continue
    }

    Emit @{ id = $reqId; ok = $false; error = 'unknown cmd' }
  } catch {
    Emit @{ id = $reqId; ok = $false; error = "$_" }
  }
}
`;

let child = null;
let ready = false;
let startingPromise = null;
let buf = '';
let seq = 0;
const pending = new Map();

function rejectPending(reason) {
  for (const [, entry] of pending) {
    clearTimeout(entry.timer);
    entry.resolve({ ok: false, error: reason });
  }
  pending.clear();
}

function ensureWorker() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  if (child && ready && !child.killed) return Promise.resolve(true);
  if (startingPromise) return startingPromise;

  startingPromise = new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      startingPromise = null;
      resolve(val);
    };

    const bootTimer = setTimeout(() => done(false), 7000);
    try {
      const encoded = Buffer.from(WORKER_SCRIPT, 'utf16le').toString('base64');
      const proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
      );
      child = proc;
      buf = '';
      ready = false;

      proc.stdout.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        let idx;
        while ((idx = buf.indexOf('\n')) !== -1) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          try {
            const msg = JSON.parse(line);
            if (msg.ready) {
              clearTimeout(bootTimer);
              ready = true;
              done(true);
              continue;
            }
            if (msg.id && pending.has(msg.id)) {
              const entry = pending.get(msg.id);
              pending.delete(msg.id);
              clearTimeout(entry.timer);
              entry.resolve(msg);
            }
          } catch {
            // ignore non-json noise
          }
        }
      });

      proc.on('error', () => {
        clearTimeout(bootTimer);
        child = null;
        ready = false;
        rejectPending('worker error');
        done(false);
      });

      proc.on('close', () => {
        clearTimeout(bootTimer);
        child = null;
        ready = false;
        rejectPending('worker closed');
        done(false);
      });
    } catch {
      clearTimeout(bootTimer);
      done(false);
    }
  });

  return startingPromise;
}

async function sendCommand(payload, timeoutMs = 3500) {
  const ok = await ensureWorker();
  if (!ok || !child || !child.stdin || child.killed) {
    return { ok: false, error: 'worker unavailable' };
  }
  const id = `w-${++seq}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: 'timeout' });
    }, timeoutMs);
    pending.set(id, { resolve, timer });
    try {
      child.stdin.write(JSON.stringify({ ...payload, id }) + '\n', 'utf8');
    } catch {
      clearTimeout(timer);
      pending.delete(id);
      resolve({ ok: false, error: 'write failed' });
    }
  });
}

function dispose() {
  rejectPending('disposing');
  if (child && !child.killed) {
    try {
      child.kill();
    } catch {
      // ignore
    }
  }
  child = null;
  ready = false;
}

module.exports = {
  sendCommand,
  dispose,
};
