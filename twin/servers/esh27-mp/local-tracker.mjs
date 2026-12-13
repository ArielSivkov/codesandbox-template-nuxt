#!/usr/bin/env node
// local-tracker.mjs – ממסר איתות מקומי בסגנון WebTorrent, לבדיקות של מצב P2P (adapters/64-mp-p2p.js) בלי רשת חיצונית.
// עושה רק מה שממסר ציבורי עושה: מעביר הצעות (offer) ותשובות (answer) בין שחקנים עם אותו info_hash. לא רואה את התוכן (מוצפן).
// אופציונלי: מגיש גם קבצים סטטיים מתיקייה (כדי שהדף והממסר יהיו באותו מקור).
//   node twin/servers/esh27-mp/local-tracker.mjs [פורט=8612] [תיקייה סטטית]   → ws://127.0.0.1:<פורט>/trk
// מאזין רק ל-127.0.0.1. מודולים מובנים של node בלבד.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };

function wsConn(sock, onText, onClose) {
  let buf = Buffer.alloc(0), closed = false;
  const c = {
    send(s) { if (closed) return; const p = Buffer.from(s, 'utf8'), n = p.length; const h = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); try { sock.write(Buffer.concat([h, p])); } catch (_) {} },
    close() { if (closed) return; closed = true; try { sock.end(Buffer.from([0x88, 0])); } catch (_) {} onClose(c); },
  };
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 15; let n = buf[1] & 127, off = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); off = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (n > (1 << 20)) { c.close(); return; }
      if (buf.length < off + 4 + n) return;
      const mask = buf.subarray(off, off + 4), pl = Buffer.from(buf.subarray(off + 4, off + 4 + n)); for (let i = 0; i < n; i++) pl[i] ^= mask[i & 3];
      buf = buf.subarray(off + 4 + n);
      if (op === 8) { c.close(); return; }
      if (op === 9) { try { sock.write(Buffer.concat([Buffer.from([0x8a, pl.length]), pl])); } catch (_) {} continue; }
      if (op === 1) onText(c, pl.toString('utf8'));
    }
  });
  sock.on('close', () => { if (!closed) { closed = true; onClose(c); } });
  sock.on('error', () => { if (!closed) { closed = true; onClose(c); } });
  return c;
}

/** מפעיל ממסר. מחזיר { port, url, stop(), stats } */
export async function createTracker(opts = {}) {
  const swarms = new Map();   // info_hash → Map(peer_id → conn)
  const stats = { announces: 0, offers: 0, answers: 0 };
  const staticDir = opts.staticDir ? path.resolve(opts.staticDir) : null;
  const srv = http.createServer((req, res) => {
    if (!staticDir) { res.writeHead(404); res.end(); return; }
    let rel; try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (_) { res.writeHead(400); res.end(); return; }
    const f = path.resolve(staticDir, '.' + (rel.endsWith('/') ? rel + 'index.html' : rel));
    if (!f.startsWith(staticDir)) { res.writeHead(403); res.end(); return; }
    fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b); });
  });
  srv.on('upgrade', (req, sock) => {
    const k = req.headers['sec-websocket-key']; if (!k) { sock.destroy(); return; }
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(k + GUID).digest('base64') + '\r\n\r\n');
    const mine = new Map();   // info_hash → peer_id של החיבור הזה
    wsConn(sock, (c, txt) => {
      let m; try { m = JSON.parse(txt); } catch (_) { return; }
      if (!m || m.action !== 'announce' || typeof m.info_hash !== 'string' || typeof m.peer_id !== 'string') return;
      stats.announces++;
      let sw = swarms.get(m.info_hash); if (!sw) swarms.set(m.info_hash, sw = new Map());
      sw.set(m.peer_id, c); mine.set(m.info_hash, m.peer_id);
      if (m.answer && typeof m.to_peer_id === 'string') { const to = sw.get(m.to_peer_id); if (to) { stats.answers++; to.send(JSON.stringify({ action: 'announce', info_hash: m.info_hash, peer_id: m.peer_id, offer_id: m.offer_id, answer: m.answer })); } return; }
      c.send(JSON.stringify({ action: 'announce', info_hash: m.info_hash, interval: 30, complete: 0, incomplete: sw.size }));
      const others = [...sw.entries()].filter(([id]) => id !== m.peer_id);
      (Array.isArray(m.offers) ? m.offers : []).forEach((o, i) => { const t = others[i]; if (!t || !o) return; stats.offers++; t[1].send(JSON.stringify({ action: 'announce', info_hash: m.info_hash, peer_id: m.peer_id, offer_id: o.offer_id, offer: o.offer })); });
    }, c => { for (const [ih, id] of mine) { const sw = swarms.get(ih); if (sw && sw.get(id) === c) { sw.delete(id); if (!sw.size) swarms.delete(ih); } } });
  });
  await new Promise(r => srv.listen(Number.isInteger(opts.port) ? opts.port : 0, '127.0.0.1', r));
  const port = srv.address().port;
  return { port, url: 'ws://127.0.0.1:' + port + '/trk', http: 'http://127.0.0.1:' + port, stats, swarms, stop: () => new Promise(r => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(() => r()); }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = parseInt(process.argv[2] || '8612', 10), dir = process.argv[3] || null;
  createTracker({ port, staticDir: dir }).then(t => console.log('tracker ' + t.url + (dir ? '  static ' + t.http + '/' : '')));
}
