const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');

// Local neural offline TTS via Piper (when installed) with automatic detection.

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
      execFile(process.platform === 'win32' ? 'where' : 'which', ['piper'], { timeout: 2000, windowsHide: true }, (err, stdout) => {
        if (err || !stdout) resolve(null);
        else resolve(String(stdout).trim().split(/\r?\n/)[0] || null);
      });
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

      child.stdin.write(String(text || '').trim() + '\n', 'utf8');
      child.stdin.end();
    } catch {
      resolve({ ok: false, dataUrl: null, message: 'Erro interno no Piper TTS.' });
    }
  });
}

module.exports = {
  getPiperStatus,
  synthesizePiperWav,
};
