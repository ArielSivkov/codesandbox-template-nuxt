#!/usr/bin/env node
// local-relay.mjs – ממסר מקומי לבדיקות של esh27-mp. מריץ את אותו worker.js (ניתוב, בדיקת מקור, ניקוי, מגבלות, המחלקה Room)
// מאחורי שרת WebSocket קטן שכתוב כאן עם מודולים מובנים של node בלבד (http, crypto) – בלי תלויות ובלי קלאודפלייר.
//   node twin/servers/esh27-mp/local-relay.mjs [פורט=8611]      → ws://127.0.0.1:<פורט>/room/<חדר>?n=<כינוי>
// מה זהה לפריסה: כל מה שב-worker.js (אותו קובץ, לא עותק). מה שונה, ולכן לא נבדק כאן: הרשת של קלאודפלייר, TLS, "שינה" אמיתית
// (כאן יש רק hibernate() שמדמה אותה: בונה מחדש את Room על אותם שקעים), תמחור, ומגבלת גודל ההודעה של הפלטפורמה (כאן 1MiB).
// לא לשימוש ציבורי: מאזין רק ל-127.0.0.1.
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker, { Room, cleanName } from './worker.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', MAX_FRAME = 1 << 20;

// שקע בצד השרת עם הממשק ש-Room משתמש בו (send / close / serializeAttachment / deserializeAttachment)
class Sock {
  constructor(sock, hooks) { this.sock = sock; this.hooks = hooks; this.closed = false; this.att = null; this.buf = Buffer.alloc(0); this.frag = null; this.frozen = false; this.sentN = 0;
    sock.on('data', d => this.onData(d)); sock.on('close', () => this.gone(1006)); sock.on('error', () => this.gone(1006)); }
  serializeAttachment(a) { try { this.att = a == null ? null : JSON.parse(JSON.stringify(a)); } catch (_) { this.att = null; } }
  deserializeAttachment() { try { return this.att == null ? null : JSON.parse(JSON.stringify(this.att)); } catch (_) { return null; } }
  frame(op, payload) {
    const n = payload.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
    if (!this.sock.destroyed && !this.frozen) { try { this.sock.write(Buffer.concat([h, payload])); } catch (_) { /* socket write failed */ } }
  }
  send(s) { if (this.closed) throw new Error('closed'); this.sentN++; const txt = (s == null || typeof s === 'symbol') ? '' : String(s); this.frame(1, Buffer.from(txt, 'utf8')); }
  close(code = 1000, reason = '') {
    if (this.closed) return; this.closed = true;
    const c = Number.isInteger(code) && code >= 1000 && code <= 4999 ? code : 1000;
    const rStr = (reason == null || typeof reason === 'symbol') ? '' : String(reason);
    const r = Buffer.from(rStr, 'utf8').subarray(0, 100), p = Buffer.alloc(2 + r.length); p.writeUInt16BE(c, 0); r.copy(p, 2);
    this.frame(8, p); if (!this.sock.destroyed) { try { this.sock.end(); } catch (_) {} } setTimeout(() => { if (!this.sock.destroyed) { try { this.sock.destroy(); } catch (_) {} } }, 200).unref();
  }
  gone(code) { if (this.closed) return; this.closed = true; this.hooks.close(this, code); }
  onData(d) {
    if (this.frozen || this.closed || d == null) return;
    if (!Buffer.isBuffer(d)) d = Buffer.from(d);
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    if (this.buf.length > MAX_FRAME + 64) { this.buf = Buffer.alloc(0); this.fail(1009); return; }
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const fin = b[0] & 0x80, rsv = b[0] & 0x70, op = b[0] & 15, masked = b[1] & 0x80; let n = b[1] & 127, off = 2;
      if (rsv) { this.fail(1002); return; }                                         // RFC 6455 §5.2: ללא הרחבות, סיביות RSV חייבות להיות 0
      if (op >= 8 && (!fin || n > 125)) { this.fail(1002); return; }                // RFC 6455 §5.5: מסגרות בקרה לא מפוצלות ועד 125 בתים
      if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); off = 4; }
      else if (n === 127) { if (b.length < 10) return; const big = b.readBigUInt64BE(2); if (big > BigInt(MAX_FRAME)) { this.fail(1009); return; } n = Number(big); off = 10; }
      if (!masked || n > MAX_FRAME) { this.fail(masked ? 1009 : 1002); return; }   // לקוח חייב למסך (RFC 6455 §5.1)
      if (b.length < off + 4 + n) return;
      const mask = b.subarray(off, off + 4), pl = Buffer.from(b.subarray(off + 4, off + 4 + n)); for (let i = 0; i < n; i++) pl[i] ^= mask[i & 3];
      this.buf = b.subarray(off + 4 + n);
      if (op === 8) { if (n === 1) { this.fail(1002); return; } const code = n >= 2 ? pl.readUInt16BE(0) : 1005; if (!this.closed) { this.closed = true; this.frame(8, pl.subarray(0, 2)); this.sock.end(); this.hooks.close(this, code); } return; }
      if (op === 9) { this.frame(10, pl); continue; }
      if (op === 10) continue;
      if (op === 0) { if (!this.frag) { this.fail(1002); return; } this.frag.parts.push(pl); this.frag.n += n; if (this.frag.n > MAX_FRAME) { this.fail(1009); return; } }
      else if (op === 1 || op === 2) { if (this.frag) { this.fail(1002); return; } this.frag = { op, parts: [pl], n }; }
      else { this.fail(1002); return; }
      if (fin) { const f = this.frag; this.frag = null; const all = Buffer.concat(f.parts); if (!this.closed) this.hooks.message(this, f.op === 1 ? all.toString('utf8') : all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength)); }
    }
  }
  fail(code) { if (this.closed) return; this.close(code, 'protocol'); this.hooks.close(this, code); }
}

/** מפעיל ממסר. מחזיר { port, url, rooms, stop(), hibernate(חדר), kick(חדר, מזהה, קוד), freeze(חדר, מזהה), stats } */
export async function createRelay(opts) {
  const safeGet = (obj, k) => { try { return obj && typeof obj === 'object' ? obj[k] : undefined; } catch (_) { return undefined; } };
  const rawPort = safeGet(opts, 'port'), rawHost = safeGet(opts, 'host');
  const port = Number.isInteger(rawPort) && rawPort >= 0 && rawPort <= 65535 ? rawPort : 0;
  const host = typeof rawHost === 'string' && rawHost.trim() ? rawHost.trim() : '127.0.0.1';
  const rooms = new Map(), stats = { conns: 0, msgsIn: 0, rejected: 0 }, all = new Set();
  const getRoom = name => {
    let r = rooms.get(name); if (r) return r;
    const ctx = { socks: [], acceptWebSocket(ws) { this.socks.push(ws); }, getWebSockets() { this.socks = this.socks.filter(s => !s.closed); return this.socks.slice(); } };
    r = { name, ctx, room: new Room(ctx, {}) }; rooms.set(name, r); return r;
  };
  const sweep = r => { if (!r.ctx.getWebSockets().length) rooms.delete(r.name); };   // חדר ריק נעלם, כמו אובייקט שפונה מהזיכרון
  const hooks = r => ({
    message(s, m) { stats.msgsIn++; try { r.room.webSocketMessage(s, m); } catch (e) { console.error('relay: webSocketMessage threw', e); } if (s.closed) { all.delete(s); sweep(r); } },   // Room ניתק אותו (הצפה / הודעה גדולה)
    close(s, code) { all.delete(s); try { r.room.webSocketClose(s, code); } catch (e) { console.error('relay: webSocketClose threw', e); } sweep(r); },
  });
  // env.ROOMS כמו בקלאודפלייר: ה-worker מחליט (מקור, שם חדר, שדרוג) ורק אז פונה לחדר; כאן "הפנייה לחדר" מחזירה סימון שהשדרוג אושר
  const env = { ROOMS: { idFromName: n => n, get: name => ({ fetch: async () => ({ status: 101, roomName: name }) }) } };
  const toReq = req => {
    let rawUrl = '/', rawMeth = 'GET', rawHdrs = {};
    try {
      rawUrl = (req && typeof req.url === 'string' && req.url.startsWith('/')) ? req.url.replace(/^\/+/, '/') : '/';
      rawMeth = req && req.method;
      rawHdrs = req && req.headers;
    } catch (_) { rawUrl = '/'; rawMeth = 'GET'; rawHdrs = {}; }
    const u = new URL(rawUrl, 'http://127.0.0.1');
    const method = typeof rawMeth === 'string' && /^[A-Z]{3,16}$/i.test(rawMeth) ? rawMeth.toUpperCase() : 'GET';
    const hdrPairs = [];
    if (rawHdrs && typeof rawHdrs === 'object') {
      for (const k of Object.keys(rawHdrs)) {
        if (/^(connection|sec-websocket-|host$)/i.test(k)) continue;
        try { const v = rawHdrs[k]; if (v != null && typeof v !== 'symbol') hdrPairs.push([k, String(v)]); } catch (_) {}
      }
    }
    return new Request(u.href, { method, headers: hdrPairs });
  };
  const server = http.createServer(async (req, res) => {
    try { const r = await worker.fetch(toReq(req), env); const body = r.text ? await r.text() : ''; const h = {}; if (r.headers) r.headers.forEach((v, k) => { h[k] = v; }); res.writeHead(r.status === 101 ? 426 : r.status, h); res.end(body); }
    catch (e) { res.writeHead(500); res.end(); }
  });
  server.on('upgrade', async (req, sock) => {
    sock.on('error', () => { try { sock.destroy(); } catch (_) {} });
    let r; try { r = await worker.fetch(toReq(req), env); } catch (e) { sock.destroy(); return; }
    const key = req.headers['sec-websocket-key'];
    const keyOk = typeof key === 'string' && /^[A-Za-z0-9+/=]{16,64}$/.test(key);
    if (r.status !== 101 || !keyOk) { stats.rejected++; const body = r.text ? await r.text() : ''; const st = r.status === 101 ? 400 : r.status;
      sock.end(`HTTP/1.1 ${st} ${http.STATUS_CODES[st] || ''}\r\ncontent-type: application/json; charset=utf-8\r\ncontent-length: ${Buffer.byteLength(body)}\r\nconnection: close\r\n\r\n${body}`); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`); sock.setNoDelay(true);
    const decodeRoomSeg = seg => { try { return decodeURIComponent(seg || ''); } catch (_) { return String(seg || ''); } };
    let url; try { url = new URL(typeof req.url === 'string' ? req.url.replace(/^\/+/, '/') : '/', 'http://127.0.0.1'); } catch (_) { sock.destroy(); return; }
    const R = getRoom(r.roomName), ws = new Sock(sock, hooks(R)); all.add(ws); stats.conns++;
    // אותן שלוש שורות כמו Room.fetch (שם יש WebSocketPair של קלאודפלייר, שאין ב-node)
    R.room.accept(ws, cleanName(url.searchParams.get('n')), decodeRoomSeg(url.pathname.split('/').pop()));
    if (ws.closed) { all.delete(ws); sweep(R); }
  });
  await new Promise((res, rej) => { server.once('error', rej); server.listen(port, host, res); });
  const find = (room, id) => { const r = rooms.get(room); return r && r.ctx.getWebSockets().find(s => s.att && s.att.id === id); };
  let stopped = false;
  return {
    port: server.address().port, url: 'ws://' + host + ':' + server.address().port, rooms, stats, server,
    /** מדמה "שינה": האובייקט נבנה מחדש (הזיכרון שלו נמחק), השקעים והמידע שעליהם נשארים */
    hibernate(room) { const r = rooms.get(room); if (!r) return false; r.room = new Room(r.ctx, {}); return true; },
    /** השרת סוגר חיבור של שחקן (כמו פריסה מחדש) */
    kick(room, id, code = 1012) { const s = find(room, id), r = rooms.get(room); if (!s) return false; s.close(code, 'kick'); all.delete(s); try { r.room.webSocketClose(s, code); } catch (_) {} sweep(r); return true; },
    /** "חור שחור": החיבור נשאר פתוח אבל שום דבר לא עובר בו (כמו טלפון שעבר מ-WiFi לסלולר) */
    freeze(room, id) { const s = find(room, id); if (!s) return false; s.frozen = true; return true; },
    async stop() {
      for (const s of all) { s.closed = true; try { s.sock.destroy(); } catch (_) {} }
      all.clear(); rooms.clear();
      if (stopped) return;
      stopped = true;
      if (server.closeAllConnections) { try { server.closeAllConnections(); } catch (_) {} }
      await new Promise(res => { try { server.close(() => res()); } catch (_) { res(); } });
    },
  };
}

if (process.argv[1] && path.resolve(fileURLToPath(import.meta.url)).toLowerCase() === path.resolve(process.argv[1]).toLowerCase()) {
  const port = +(process.argv[2] || 8611);
  createRelay({ port }).then(r => console.log(`esh27-mp ממסר מקומי: ${r.url}/room/<חדר>  ·  בעולם: ?mp=<חדר>&mpsrv=${r.url}`)).catch(e => { console.error('הממסר לא עלה: ' + e.message); process.exit(1); });
}
