const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');

// Multi-engine TTS bridge:
// 1. Edge Neural TTS (Microsoft PT-BR Neural voices — free, zero API key!)
// 2. Local offline Piper TTS (.onnx)

function findPiperBinary() {
  const home = os.homedir();
  const candidates = [
    path.join(home, 'piper', 'piper.exe'),
    path.join(home, 'Documents', 'piper', 'piper.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Novva', 'piper', 'piper.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'piper', 'piper.exe'),
    'C:\\piper\\piper.exe',
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function findPiperModels(piperExe) {
  const dirs = new Set();
  if (piperExe) {
    dirs.add(path.dirname(piperExe));
    dirs.add(path.join(path.dirname(piperExe), 'voices'));
  }
  dirs.add(path.join(os.homedir(), 'piper', 'voices'));
  dirs.add(path.join(process.env.LOCALAPPDATA || '', 'Novva', 'piper', 'voices'));

  const models = [];
  for (const dir of dirs) {
    if (!dir || !fs.existsSync(dir)) continue;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isFile() && /\.onnx$/i.test(entry.name)) {
          models.push({
            name: entry.name.replace(/\.onnx$/i, ''),
            path: path.join(dir, entry.name),
          });
        }
      }
    } catch {
      // ignore
    }
  }
  return models;
}

async function getPiperStatus() {
  let exe = findPiperBinary();
  if (!exe) {
    exe = await new Promise((resolve) => {
      execFile(
        process.platform === 'win32' ? 'where' : 'which',
        ['piper'],
        { timeout: 2000, windowsHide: true },
        (err, stdout) => {
          if (err || !stdout) resolve(null);
          else resolve(String(stdout).trim().split(/\r?\n/)[0] || null);
        }
      );
    });
  }
  const models = findPiperModels(exe);
  return {
    available: Boolean(exe && models.length > 0),
    binaryPath: exe,
    models,
  };
}

async function synthesizePiperWav(text, modelPath) {
  const status = await getPiperStatus();
  if (!status.available || !status.binaryPath) {
    return { ok: false, dataUrl: null, message: 'Piper TTS não instalado.' };
  }
  const chosenModel =
    (modelPath && fs.existsSync(modelPath) && modelPath) || status.models[0]?.path;
  if (!chosenModel) {
    return { ok: false, dataUrl: null, message: 'Nenhum modelo .onnx encontrado para o Piper.' };
  }

  const outWav = path.join(
    os.tmpdir(),
    `novva-piper-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.wav`
  );

  return new Promise((resolve) => {
    try {
      const child = spawn(status.binaryPath, ['--model', chosenModel, '--output_file', outWav], {
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'ignore'],
      });
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // ignore
        }
        resolve({ ok: false, dataUrl: null, message: 'Timeout no Piper TTS.' });
      }, 15000);

      child.on('error', () => {
        clearTimeout(timer);
        resolve({ ok: false, dataUrl: null, message: 'Erro ao executar Piper.' });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        try {
          if (code === 0 && fs.existsSync(outWav)) {
            const bytes = fs.readFileSync(outWav);
            fs.unlinkSync(outWav);
            resolve({
              ok: true,
              dataUrl: `data:audio/wav;base64,${bytes.toString('base64')}`,
            });
            return;
          }
        } catch {
          // ignore
        }
        resolve({ ok: false, dataUrl: null, message: 'Falha ao gerar áudio Piper.' });
      });

      child.stdin.write(String(text || '').slice(0, 600));
      child.stdin.end();
    } catch (err) {
      resolve({
        ok: false,
        dataUrl: null,
        message: err instanceof Error ? err.message : 'Erro Piper.',
      });
    }
  });
}

async function synthesizeEdgeNeural(text, opts = {}) {
  const cleanText = String(text || '').trim().slice(0, 700);
  if (!cleanText) return { ok: false, dataUrl: null, message: 'Texto vazio.' };

  const voice = String(opts.voice || 'pt-BR-FranciscaNeural').trim();
  const rateNum = Number(opts.rate || 1);
  const ratePct = Math.round((Math.max(0.7, Math.min(1.5, rateNum)) - 1) * 100);
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

  try {
    const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(cleanText, { rate: rateStr });

    const chunks = [];
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timeout Edge Neural TTS')), 12000);
      audioStream.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      audioStream.on('end', () => {
        clearTimeout(timeout);
        resolve();
      });
      audioStream.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    if (chunks.length === 0) {
      return { ok: false, dataUrl: null, message: 'Áudio vazio retornado pelo Edge Neural.' };
    }
    const buf = Buffer.concat(chunks);
    return {
      ok: true,
      dataUrl: `data:audio/mpeg;base64,${buf.toString('base64')}`,
    };
  } catch (err) {
    return {
      ok: false,
      dataUrl: null,
      message: err instanceof Error ? err.message : 'Falha no Edge Neural TTS.',
    };
  }
}

module.exports = {
  getPiperStatus,
  synthesizePiperWav,
  synthesizeEdgeNeural,
};
