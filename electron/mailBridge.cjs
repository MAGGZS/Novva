const tls = require('node:tls');

// Lightweight zero-dependency IMAP over TLS (port 993) email reader for Gmail, Outlook, Yahoo, iCloud.

function decodeMimeWord(str) {
  if (!str) return '';
  return String(str)
    .replace(/=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi, (_m, _charset, enc, body) => {
      try {
        if (enc.toUpperCase() === 'B') {
          return Buffer.from(body, 'base64').toString('utf8');
        }
        const raw = body.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (_x, hex) =>
          String.fromCharCode(parseInt(hex, 16))
        );
        return Buffer.from(raw, 'latin1').toString('utf8');
      } catch {
        return body;
      }
    })
    .replace(/\r?\n\s+/g, ' ')
    .trim();
}

function parseHeaders(raw) {
  const get = (name) => {
    const re = new RegExp(`^${name}:\\s*(.+?(?:\\r?\\n[ \\t].+?)*)$`, 'im');
    const m = raw.match(re);
    return m ? decodeMimeWord(m[1]) : '';
  };
  return {
    subject: get('Subject') || '(Sem assunto)',
    from: get('From') || 'Desconhecido',
    date: get('Date') || '',
  };
}

function fetchRecentEmails({ host, port = 993, user, password, limit = 8 }) {
  return new Promise((resolve) => {
    const cleanHost = String(host || '').trim();
    const cleanUser = String(user || '').trim();
    const cleanPass = String(password || '').trim();
    if (!cleanHost || !cleanUser || !cleanPass) {
      resolve({ ok: false, emails: [], message: 'Informe servidor IMAP, e-mail e senha de app.' });
      return;
    }

    let settled = false;
    let socket = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        socket?.destroy();
      } catch {
        // ignore
      }
      resolve(result);
    };

    const timeout = setTimeout(() => {
      finish({ ok: false, emails: [], message: 'Tempo limite ao conectar ao servidor IMAP.' });
    }, 12000);

    try {
      socket = tls.connect({ host: cleanHost, port: Number(port) || 993, rejectUnauthorized: true });
      socket.setEncoding('utf8');

      let buffer = '';
      let tagSeq = 0;
      let currentTag = null;
      let onTagComplete = null;

      const sendCmd = (cmd) =>
        new Promise((res, rej) => {
          const tag = `A${++tagSeq}`;
          currentTag = tag;
          onTagComplete = (status, data) => {
            if (status === 'OK') res(data);
            else rej(new Error(data || `IMAP ${status}`));
          };
          socket.write(`${tag} ${cmd}\r\n`);
        });

      const escapeStr = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

      let greeted = false;
      let accData = '';

      socket.on('data', (chunk) => {
        buffer += chunk;
        if (!greeted) {
          const nl = buffer.indexOf('\r\n');
          if (nl === -1) return;
          greeted = true;
          buffer = buffer.slice(nl + 2);
          void runFlow();
          return;
        }

        accData += chunk;
        if (currentTag) {
          const re = new RegExp(`^${currentTag}\\s+(OK|NO|BAD)(.*)$`, 'm');
          const m = accData.match(re);
          if (m) {
            const cb = onTagComplete;
            const payload = accData;
            accData = '';
            currentTag = null;
            onTagComplete = null;
            cb?.(m[1], payload);
          }
        }
      });

      socket.on('error', (err) => {
        finish({ ok: false, emails: [], message: err.message || 'Erro de conexão IMAP.' });
      });

      async function runFlow() {
        try {
          await sendCmd(`LOGIN ${escapeStr(cleanUser)} ${escapeStr(cleanPass)}`);
          const selectOut = await sendCmd('EXAMINE INBOX');
          const existsMatch = selectOut.match(/\*\s+(\d+)\s+EXISTS/i);
          const total = existsMatch ? parseInt(existsMatch[1], 10) : 0;
          if (total <= 0) {
            await sendCmd('LOGOUT').catch(() => {});
            finish({ ok: true, emails: [], unreadCount: 0, message: 'Caixa de entrada vazia.' });
            return;
          }

          let unseenIds = new Set();
          try {
            const unseenOut = await sendCmd('SEARCH UNSEEN');
            const sm = unseenOut.match(/\*\s+SEARCH([^\r\n]*)/i);
            if (sm && sm[1]) {
              for (const n of sm[1].trim().split(/\s+/)) {
                if (/^\d+$/.test(n)) unseenIds.add(Number(n));
              }
            }
          } catch {
            // ignore
          }

          const start = Math.max(1, total - Math.max(1, Math.min(15, limit)) + 1);
          const fetchOut = await sendCmd(
            `FETCH ${start}:${total} (FLAGS BODY.PEEK[HEADER.FIELDS (SUBJECT FROM DATE)])`
          );

          const blocks = fetchOut.split(/\*\s+(\d+)\s+FETCH\s+/i);
          const emails = [];
          for (let i = 1; i < blocks.length; i += 2) {
            const seqNum = Number(blocks[i]);
            const body = blocks[i + 1] || '';
            const parsed = parseHeaders(body);
            const seen = /\\Seen/i.test(body) && !unseenIds.has(seqNum);
            emails.push({
              id: `mail-${seqNum}`,
              from: parsed.from.replace(/<[^>]+>/g, '').replace(/"/g, '').trim() || parsed.from,
              subject: parsed.subject,
              date: parsed.date,
              unread: !seen,
            });
          }

          emails.reverse();
          await sendCmd('LOGOUT').catch(() => {});
          finish({
            ok: true,
            emails,
            unreadCount: unseenIds.size,
            message: `${emails.length} e-mail(s) carregados (${unseenIds.size} não lido(s)).`,
          });
        } catch (err) {
          finish({
            ok: false,
            emails: [],
            message: err instanceof Error ? err.message : 'Falha na autenticação IMAP.',
          });
        }
      }
    } catch (err) {
      finish({
        ok: false,
        emails: [],
        message: err instanceof Error ? err.message : 'Erro ao iniciar conexão IMAP.',
      });
    }
  });
}

module.exports = { fetchRecentEmails };
