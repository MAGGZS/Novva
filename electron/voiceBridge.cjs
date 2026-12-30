const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

let worker = null;
let workerReady = false;
let workerModel = null;
let workerError = null;
let startingPromise = null;
let buffer = '';
let reqSeq = 0;
let idleTimer = null;
const pending = new Map();

function bumpIdleTimer() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (worker && !worker.killed && pending.size === 0) {
      try {
        worker.kill();
      } catch {
        // ignore
      }
      worker = null;
      workerReady = false;
    }
  }, 10 * 60 * 1000);
}

function getWorkerScriptPath() {
  const unpacked = path.join(process.resourcesPath || '', 'app.asar.unpacked', 'electron', 'sttWorker.py');
  if (fs.existsSync(unpacked)) return unpacked;
  return path.join(__dirname, 'sttWorker.py');
}

function rejectAllPending(reason) {
  for (const [, entry] of pending) {
    clearTimeout(entry.timer);
    entry.resolve({ ok: false, text: '', message: reason });
  }
  pending.clear();
}

function ensureWorker() {
  if (worker && workerReady) {
    return Promise.resolve({ ready: true, model: workerModel });
  }
  if (startingPromise) return startingPromise;

  startingPromise = new Promise((resolve) => {
    const scriptPath = getWorkerScriptPath();
    if (!fs.existsSync(scriptPath)) {
      workerError = 'Script sttWorker.py não encontrado.';
      startingPromise = null;
      resolve({ ready: false, error: workerError });
      return;
    }

    workerReady = false;
    workerError = null;
    buffer = '';

    let settled = false;
    const finishStart = (result) => {
      if (settled) return;
      settled = true;
      startingPromise = null;
      resolve(result);
    };

    const bootTimeout = setTimeout(() => {
      workerError = 'Tempo limite ao iniciar motor de voz local.';
      finishStart({ ready: false, error: workerError });
    }, 35000);

    try {
      const child = spawn('python', ['-u', scriptPath], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      });
      worker = child;

      child.stdout.on('data', (chunk) => {
        buffer += chunk.toString('utf-8');
        let idx;
        while ((idx = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!line) continue;
          try {
            const msg = JSON.parse(line);
            if ('ready' in msg) {
              clearTimeout(bootTimeout);
              if (msg.ready) {
                workerReady = true;
                workerModel = msg.model || 'whisper';
                finishStart({ ready: true, model: workerModel });
              } else {
                workerError = msg.error || 'Motor de voz local indisponível.';
                finishStart({ ready: false, error: workerError });
              }
              continue;
            }
            if (msg.id && pending.has(msg.id)) {
              const entry = pending.get(msg.id);
              pending.delete(msg.id);
              clearTimeout(entry.timer);
              entry.resolve({
                ok: Boolean(msg.ok),
                text: String(msg.text || '').trim(),
                message: msg.error || undefined,
              });
            }
          } catch {
            // ignore non-json log lines
          }
        }
      });

      child.stderr.on('data', (chunk) => {
        const text = chunk.toString('utf-8').trim();
        if (text && !workerReady) {
          workerError = text.slice(0, 180);
        }
      });

      child.on('error', (err) => {
        clearTimeout(bootTimeout);
        worker = null;
        workerReady = false;
        workerError = err.message || 'Python não encontrado.';
        rejectAllPending(workerError);
        finishStart({ ready: false, error: workerError });
      });

      child.on('close', () => {
        clearTimeout(bootTimeout);
        worker = null;
        workerReady = false;
        rejectAllPending('Motor de voz encerrado.');
        finishStart({ ready: false, error: workerError || 'Motor de voz encerrado.' });
      });
    } catch (err) {
      clearTimeout(bootTimeout);
      workerError = err instanceof Error ? err.message : 'Falha ao iniciar Python.';
      finishStart({ ready: false, error: workerError });
    }
  });

  return startingPromise;
}

async function transcribeWavBuffer(arrayBuffer, opts = {}) {
  const bytes = Buffer.from(arrayBuffer);
  if (bytes.length < 1600) {
    return { ok: false, text: '', message: 'Áudio muito curto. Fale um pouco mais perto do microfone.' };
  }

  const tmpPath = path.join(
    os.tmpdir(),
    `novva-stt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`
  );

  try {
    fs.writeFileSync(tmpPath, bytes);

    // 1. Local faster-whisper persistent worker (offline, PT-BR, zero network errors)
    const boot = await ensureWorker();
    bumpIdleTimer();
    if (boot.ready && worker && worker.stdin && !worker.killed) {
      const id = `stt-${++reqSeq}`;
      const result = await new Promise((resolve) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          resolve({ ok: false, text: '', message: 'Tempo limite na transcrição local.' });
        }, 25000);
        pending.set(id, { resolve, timer });
        worker.stdin.write(
          JSON.stringify({
            id,
            wav: tmpPath,
            lang: opts.lang || 'pt',
            interim: Boolean(opts.interim),
          }) + '\n',
          'utf-8'
        );
      });
      if (result.ok) {
        return {
          ok: true,
          text: result.text,
          engine: `faster-whisper (${workerModel || 'local'})`,
        };
      }
      if (result.message) {
        workerError = result.message;
      }
    }

    // 2. Fallback: OpenAI / Groq Whisper API if configured by user
    if (opts.apiKey && opts.baseUrl) {
      try {
        const endpoint = `${String(opts.baseUrl).replace(/\/$/, '')}/audio/transcriptions`;
        const form = new FormData();
        form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'speech.wav');
        form.append(
          'model',
          String(opts.baseUrl).includes('groq.com') ? 'whisper-large-v3-turbo' : 'whisper-1'
        );
        form.append('language', 'pt');
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opts.apiKey}` },
          body: form,
        });
        if (res.ok) {
          const data = await res.json();
          return {
            ok: true,
            text: String(data.text || '').trim(),
            engine: 'whisper-api',
          };
        }
      } catch {
        // fall through
      }
    }

    return {
      ok: false,
      text: '',
      message: workerError || 'Motor de reconhecimento de voz indisponível.',
    };
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
  }
}

function getSttStatus() {
  return {
    ready: workerReady,
    model: workerModel,
    error: workerError,
  };
}

function warmUp() {
  void ensureWorker();
}

function dispose() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
  rejectAllPending('Encerrando Novva.');
  if (worker && !worker.killed) {
    try {
      worker.kill();
    } catch {
      // ignore
    }
  }
  worker = null;
  workerReady = false;
}

module.exports = {
  warmUp,
  getSttStatus,
  transcribeWavBuffer,
  dispose,
};
