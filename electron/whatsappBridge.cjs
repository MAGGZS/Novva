const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

// Lightweight local WhatsApp Web client via Baileys (QR Code auth + real contacts sync + direct send)
let sock = null;
let statusListener = null;
let reconnectTimer = null;
let manualDisconnect = false;

let currentStatus = {
  state: 'disconnected', // 'disconnected' | 'connecting' | 'qr' | 'connected'
  qrDataUrl: null,
  meName: null,
  mePhone: null,
  contactsCount: 0,
  message: 'Desconectado',
};

const contactsMap = new Map(); // jid -> { jid, name, phone }

function getAuthDir() {
  return path.join(app.getPath('userData'), 'wa-auth');
}

function getContactsFile() {
  return path.join(app.getPath('userData'), 'wa-contacts.json');
}

function loadSavedContacts() {
  try {
    const f = getContactsFile();
    if (!fs.existsSync(f)) return;
    const arr = JSON.parse(fs.readFileSync(f, 'utf-8'));
    if (Array.isArray(arr)) {
      for (const c of arr) {
        if (c?.jid) contactsMap.set(c.jid, c);
      }
    }
  } catch {
    // ignore
  }
}

function saveContacts() {
  try {
    const arr = Array.from(contactsMap.values()).slice(0, 2000);
    fs.writeFileSync(getContactsFile(), JSON.stringify(arr, null, 2), 'utf-8');
  } catch {
    // ignore
  }
}

function upsertContacts(list) {
  let changed = false;
  for (const item of list || []) {
    const jid = item?.id || item?.jid;
    if (!jid || (!jid.endsWith('@s.whatsapp.net') && !jid.endsWith('@lid'))) continue;
    const phone = jid.split('@')[0].split(':')[0];
    const name = String(item.name || item.notify || item.verifiedName || '').trim();
    const prev = contactsMap.get(jid);
    const mergedName = name || prev?.name || phone;
    if (!prev || prev.name !== mergedName) {
      contactsMap.set(jid, { jid, name: mergedName, phone });
      changed = true;
    }
  }
  if (changed) {
    saveContacts();
    emitStatus({ contactsCount: contactsMap.size });
  }
}

function emitStatus(patch) {
  currentStatus = { ...currentStatus, ...patch, contactsCount: contactsMap.size };
  statusListener?.(currentStatus);
}

function setStatusListener(fn) {
  statusListener = fn;
}

function getStatus() {
  return { ...currentStatus, contactsCount: contactsMap.size };
}

function getContacts() {
  return Array.from(contactsMap.values())
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, 500);
}

function normalizeStr(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveTargetJid(phoneOrName) {
  const raw = String(phoneOrName || '').trim();
  if (!raw) return null;

  // Direct JID
  if (raw.includes('@s.whatsapp.net') || raw.includes('@g.us')) {
    return { jid: raw, displayName: raw.split('@')[0] };
  }

  // Exact or fuzzy match in synced real contacts
  const norm = normalizeStr(raw);
  const digits = raw.replace(/\D/g, '');

  const all = Array.from(contactsMap.values());
  const exact = all.find(
    (c) =>
      normalizeStr(c.name) === norm ||
      (digits.length >= 8 && c.phone.endsWith(digits.slice(-8)))
  );
  if (exact) return { jid: exact.jid, displayName: exact.name };

  const partial = all.find((c) => normalizeStr(c.name).includes(norm));
  if (partial) return { jid: partial.jid, displayName: partial.name };

  // Raw Brazilian or international phone number
  if (digits.length >= 10) {
    const full = digits.length <= 11 ? `55${digits}` : digits;
    return { jid: `${full}@s.whatsapp.net`, displayName: raw };
  }

  return null;
}

async function connect() {
  if (sock && (currentStatus.state === 'connected' || currentStatus.state === 'connecting' || currentStatus.state === 'qr')) {
    return getStatus();
  }

  manualDisconnect = false;
  loadSavedContacts();
  emitStatus({ state: 'connecting', qrDataUrl: null, message: 'Iniciando conexão WhatsApp...' });

  try {
    const baileys = await import('@whiskeysockets/baileys');
    const makeWASocket = baileys.default || baileys.makeWASocket;
    const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = baileys;
    const QRCode = require('qrcode');

    const authDir = getAuthDir();
    fs.mkdirSync(authDir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = undefined;
    }

    // Minimal silent logger to keep Electron console clean
    const silentLogger = {
      level: 'silent',
      trace: () => {},
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
      fatal: () => {},
      child: () => silentLogger,
    };

    sock = makeWASocket({
      auth: state,
      version,
      printQRInTerminal: false,
      logger: silentLogger,
      browser: ['Novva Desktop', 'Chrome', '1.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('contacts.upsert', (contacts) => upsertContacts(contacts));
    sock.ev.on('contacts.update', (contacts) => upsertContacts(contacts));
    sock.ev.on('messaging-history.set', ({ contacts }) => upsertContacts(contacts));
    sock.ev.on('messages.upsert', ({ messages }) => {
      for (const m of messages || []) {
        const jid = m?.key?.remoteJid;
        const pushName = m?.pushName;
        if (jid && pushName) {
          upsertContacts([{ id: jid, name: pushName }]);
        }
      }
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, { width: 220, margin: 1 });
          emitStatus({
            state: 'qr',
            qrDataUrl,
            message: 'Escaneie o QR Code no WhatsApp do seu celular (Aparelhos conectados).',
          });
        } catch {
          emitStatus({ state: 'qr', qrDataUrl: null, message: 'QR gerado.' });
        }
      }

      if (connection === 'open') {
        const meId = sock?.user?.id || '';
        const mePhone = meId.split('@')[0].split(':')[0] || null;
        const meName = sock?.user?.name || 'WhatsApp Conectado';
        emitStatus({
          state: 'connected',
          qrDataUrl: null,
          meName,
          mePhone,
          message: `Conectado como ${meName}${mePhone ? ` (+${mePhone})` : ''}.`,
        });
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason?.loggedOut || statusCode === 401;
        sock = null;

        if (loggedOut) {
          try {
            fs.rmSync(getAuthDir(), { recursive: true, force: true });
          } catch {
            // ignore
          }
          emitStatus({
            state: 'disconnected',
            qrDataUrl: null,
            meName: null,
            mePhone: null,
            message: 'Sessão encerrada. Clique em Conectar para gerar novo QR Code.',
          });
          return;
        }

        if (!manualDisconnect) {
          emitStatus({
            state: 'connecting',
            qrDataUrl: null,
            message: 'Reconectando ao WhatsApp...',
          });
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            void connect();
          }, 2500);
        } else {
          emitStatus({
            state: 'disconnected',
            qrDataUrl: null,
            meName: null,
            mePhone: null,
            message: 'Desconectado.',
          });
        }
      }
    });

    return getStatus();
  } catch (err) {
    sock = null;
    const msg = err instanceof Error ? err.message : 'Erro ao iniciar Baileys WhatsApp.';
    emitStatus({ state: 'disconnected', qrDataUrl: null, message: msg });
    return getStatus();
  }
}

async function disconnect(clearAuth = false) {
  manualDisconnect = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sock) {
    try {
      if (clearAuth) await sock.logout();
      else sock.end(undefined);
    } catch {
      // ignore
    }
    sock = null;
  }
  if (clearAuth) {
    try {
      fs.rmSync(getAuthDir(), { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
  emitStatus({
    state: 'disconnected',
    qrDataUrl: null,
    meName: null,
    mePhone: null,
    message: clearAuth ? 'WhatsApp desconectado e sessão limpa.' : 'WhatsApp desconectado.',
  });
  return getStatus();
}

async function sendMessage(phoneOrName, message) {
  const cleanText = String(message || '').trim();
  if (!cleanText) return { ok: false, message: 'Mensagem vazia.' };
  if (!sock || currentStatus.state !== 'connected') {
    return {
      ok: false,
      notConnected: true,
      message: 'WhatsApp não está conectado via QR Code.',
    };
  }

  const resolved = resolveTargetJid(phoneOrName);
  if (!resolved) {
    return {
      ok: false,
      message: `Contato "${phoneOrName}" não encontrado nos contatos sincronizados. Informe o número com DDD (ex: 11999998888).`,
    };
  }

  try {
    await sock.sendMessage(resolved.jid, { text: cleanText });
    return {
      ok: true,
      recipient: resolved.displayName,
      message: `Mensagem enviada pelo WhatsApp para ${resolved.displayName}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Falha ao enviar pelo WhatsApp.',
    };
  }
}

function autoReconnectIfSaved() {
  try {
    const authDir = getAuthDir();
    if (fs.existsSync(path.join(authDir, 'creds.json'))) {
      loadSavedContacts();
      void connect();
    }
  } catch {
    // ignore
  }
}

function dispose() {
  manualDisconnect = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  try {
    sock?.end?.(undefined);
  } catch {
    // ignore
  }
  sock = null;
}

module.exports = {
  setStatusListener,
  getStatus,
  getContacts,
  connect,
  disconnect,
  sendMessage,
  autoReconnectIfSaved,
  dispose,
};
