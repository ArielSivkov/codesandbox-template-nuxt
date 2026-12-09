// esh27-mp – חדרי מרובה משתתפים ל"לוח היזם · עולם תאום". Cloudflare Worker + Durable Object (כל חדר = אובייקט אחד).
// הרעיון מ-earth1926/server/main.go: לכל שחקן מזהה מהשרת, מצב {מיקום, כיוון, מצב/רכב}, והשרת מפיץ לכולם.
// שינויים מול main.go: (1) מפיצים כל עדכון מיד לשאר החדר ולא שולחים את כל המפה 30 פעמים בשנייה – אין טיימר, האובייקט יכול "לישון"
// (WebSocket Hibernation) ולא עולה כסף כשאין תנועה; (2) בדיקת מקור (Origin) כמו בשאר השרתים שלנו – main.go קיבל כל מקור;
// (3) ניקוי ערכים (מספרים סופיים, תחום, מצב מרשימה) – השרת לא מעביר שדות שלא הכיר; (4) הגבלת קצב לכל שחקן ותקרת שחקנים לחדר.
// פרוטוקול (JSON בשורה אחת, מפתחות קצרים):
//   לקוח→שרת  {t:'s', E, N, y, h, m, v, w?}  E/N = ITM אמיתי (מ'), y = גובה (מ'), h = כיוון (רדיאנים), m = מצב, v = מהירות (מ'/ש'), w = כוכבי "מבוקש" 0–5
//             {t:'ping'}
//   שרת→לקוח  {t:'hi', id, room, rate, max, peers:[s…]}  ·  {t:'s', id, nm, …}  ·  {t:'bye', id}  ·  {t:'pong'}  ·  {t:'full', max}
// סגירות מהשרת: 4001 = החדר מלא · 1009 = הודעה גדולה מדי / בינארית · 4008 = הצפה (יותר מ-FLOOD_PER_S הודעות בשנייה)
// המצב האחרון של כל שחקן נשמר על השקע עצמו (serializeAttachment) ולא בזיכרון האובייקט – כך הוא שורד "שינה" (hibernation),
// ומצטרף חדש רואה גם שחקן שעומד במקום. בזיכרון נשארים רק מוני הקצב (מתאפסים בשינה – לא נורא).
// לא נפרס. פריסה: ראו DEPLOY-CHECKLIST.md (החלטה של אריאל).
const VERSION = '0.2.0';
const ORIGINS = [/^https:\/\/raw\.githack\.com$/, /^https:\/\/([a-z0-9-]+\.)?esh27\.com$/, /^https:\/\/[a-z0-9-]+\.ariel-sivkov\.workers\.dev$/, /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/];
export const LIMITS = Object.freeze({ MAX_PLAYERS: 24, MAX_MSG: 512, MIN_GAP_MS: 120, RATE_HZ: 5, FLOOD_PER_S: 30 });
export const ROOM_RE = /^[\p{L}\p{N}_-]{1,32}$/u;   // אותו ביטוי בלקוח (65-multiplayer.js: core.roomOk) – test-mp.js משווה ביניהם
const MODES = ['walk', 'car', 'heli', 'jetpack', 'drone', 'jet', 'spaceship', 'boat', 'dev', 'present'];
const fin = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
const prop = (o, k) => { if (!o || typeof o !== 'object') return undefined; try { return o[k]; } catch (_) { return undefined; } };

// ניקוי מצב שהגיע מהלקוח. מחזיר אובייקט חדש עם שדות מוכרים בלבד, או null.
export function cleanState(o) {
  if (!o || typeof o !== 'object') return null;
  // ITM: מזרח 100–300 ק"מ, צפון 350–820 ק"מ (רשת ישראל, גס, עם שוליים); גובה −50…20,000 מ'
  const E = prop(o, 'E'), N = prop(o, 'N'), y = prop(o, 'y');
  if (!fin(E, 50000, 350000) || !fin(N, 300000, 870000) || !fin(y, -50, 20000)) return null;
  const hRaw = prop(o, 'h'), mRaw = prop(o, 'm'), vRaw = prop(o, 'v'), wRaw = prop(o, 'w');
  const h = fin(hRaw, -1000, 1000) ? hRaw : 0;
  const s = { E: r1(E), N: r1(N), y: r1(y), h: r3(Math.atan2(Math.sin(h), Math.cos(h))), m: MODES.includes(mRaw) ? mRaw : 'walk', v: fin(vRaw, -400, 400) ? r1(vRaw) : 0 };
  if (Number.isInteger(wRaw) && wRaw >= 0 && wRaw <= 5) s.w = wRaw;
  return s;
}
// שם: בלי תווי בקרה, בלי תווי HTML, ובלי תווי כיוון / רוחב-אפס (U+202E הופך את סדר האותיות ומאפשר להתחזות לשם אחר).
// חיתוך לפי תווים שלמים (לא חצי אימוג'י).
export const cleanName = s => {
  if (s == null || typeof s === 'symbol') return '';
  let str; try { str = String(s); } catch (e) { return ''; }
  return Array.from(str.replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb<>"'&]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('').trim();
};
const rndId = () => [...crypto.getRandomValues(new Uint8Array(4))].map(x => x.toString(16).padStart(2, '0')).join('');
const allowed = o => !!o && ORIGINS.some(r => r.test(o));
const J = (o, s = 200, origin) => new Response(JSON.stringify(o), { status: s, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }, allowed(origin) ? { 'access-control-allow-origin': origin, vary: 'origin' } : {}) });

export default {
  async fetch(req, env) {
    try {
      if (!req || typeof req.url !== 'string' || !req.headers || typeof req.headers.get !== 'function') {
        return J({ error: 'בקשה לא תקינה' }, 400);
      }
      let url; try { url = new URL(req.url); } catch (e) { return J({ error: 'כתובת לא תקינה' }, 400); }
      const origin = req.headers.get('origin') || '';
      const method = typeof req.method === 'string' ? req.method.toUpperCase() : 'GET';
      if (url.pathname === '/health') {
        if (method !== 'GET' && method !== 'HEAD') return J({ error: 'שיטה לא מותרת' }, 405, origin);
        return J({ ok: true, v: VERSION, rate: LIMITS.RATE_HZ, max: LIMITS.MAX_PLAYERS }, 200, origin);
      }
      const m = url.pathname.match(/^\/room\/([^/]+)$/);
      if (!m) return J({ error: 'לא נמצא' }, 404, origin);
      if (method !== 'GET') return J({ error: 'שיטה לא מותרת' }, 405, origin);
      let room; try { room = decodeURIComponent(m[1]); } catch (e) { return J({ error: 'שם חדר לא תקין' }, 400, origin); }
      if (!ROOM_RE.test(room)) return J({ error: 'שם חדר לא תקין' }, 400, origin);
      if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') return J({ error: 'צריך WebSocket' }, 426, origin);
      if (!allowed(origin)) return J({ error: 'מקור לא מורשה' }, 403, origin);
      if (!env || !env.ROOMS) return J({ error: 'השירות לא מוגדר' }, 503, origin);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
      return await stub.fetch(req);
    } catch (e) {
      return J({ error: 'שגיאה פנימית' }, 500);
    }
  },
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env;
    this.last = new Map();   // id → זמן ההודעה האחרונה שהופצה (הגבלת קצב)
    this.cnt = new Map();    // id → [תחילת חלון של שנייה, מספר הודעות בחלון] (הצפה)
    try { if (typeof WebSocketRequestResponsePair !== 'undefined' && ctx && ctx.setWebSocketAutoResponse) ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}')); } catch (e) { /* סביבה בלי תמיכה */ }
  }
  _sockets() {
    if (!this.ctx || typeof this.ctx.getWebSockets !== 'function') return [];
    let list; try { list = this.ctx.getWebSockets(); } catch (e) { return []; }
    return Array.isArray(list) ? list : [];
  }
  _getAtt(ws) {
    if (!ws || typeof ws.deserializeAttachment !== 'function') return null;
    try { return ws.deserializeAttachment(); } catch (e) { return null; }
  }
  async fetch(req) {
    try {
      const reqUrl = prop(req, 'url');
      if (!req || typeof reqUrl !== 'string') return J({ error: 'בקשה לא תקינה' }, 400);
      let url; try { url = new URL(reqUrl); } catch (e) { return J({ error: 'כתובת לא תקינה' }, 400); }
      const rawMethod = prop(req, 'method');
      if (rawMethod != null && (typeof rawMethod !== 'string' || rawMethod.toUpperCase() !== 'GET')) return J({ error: 'שיטה לא מותרת' }, 405);
      if (typeof WebSocketPair === 'undefined') return J({ error: 'WebSocketPair לא זמין' }, 501);
      let room = ''; try { room = decodeURIComponent(url.pathname.split('/').pop() || ''); } catch (e) { return J({ error: 'שם חדר לא תקין' }, 400); }
      const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
      this.accept(server, cleanName(url.searchParams.get('n')), room);
      return new Response(null, { status: 101, webSocket: client });
    } catch (e) {
      return J({ error: 'שגיאה פנימית' }, 500);
    }
  }
  // מופרד מ-fetch כדי שבדיקות יוכלו לחבר שקע מדומה
  accept(ws, name, room) {
    if (!ws || typeof ws.serializeAttachment !== 'function' || !this.ctx || typeof this.ctx.acceptWebSocket !== 'function') return null;
    const existing = this._sockets();
    if (existing.length >= LIMITS.MAX_PLAYERS) {
      try { this.ctx.acceptWebSocket(ws); } catch (e) { return null; }
      try { ws.send(JSON.stringify({ t: 'full', max: LIMITS.MAX_PLAYERS })); } catch (e) { /* */ }
      try { ws.close(4001, 'full'); } catch (e) { /* */ }
      return null;
    }
    const usedIds = new Set();
    for (const w of existing) { const p = this._getAtt(w); if (p && p.id) usedIds.add(p.id); }
    let id = rndId();
    for (let tries = 0; tries < 5 && usedIds.has(id); tries++) id = rndId();
    const nm = cleanName(name) || 'אורח-' + id.slice(0, 4);
    try { this.ctx.acceptWebSocket(ws); ws.serializeAttachment({ id, nm }); } catch (e) { return null; }
    const peers = []; for (const w of this._sockets()) { if (w === ws) continue; const p = this._getAtt(w); if (p && p.id && p.s) peers.push(Object.assign({ id: p.id }, p.s)); }
    try { ws.send(JSON.stringify({ t: 'hi', id, nm, room, rate: LIMITS.RATE_HZ, max: LIMITS.MAX_PLAYERS, peers })); } catch (e) { /* */ }
    return id;
  }
  webSocketMessage(ws, msg) {
    const a = this._getAtt(ws); if (!a || !a.id) return;
    // לקוח הגון לא שולח בינארי, לא שולח הודעה ארוכה ולא שולח עשרות הודעות בשנייה – מנתקים במקום לשלם על כל הודעה שנזרקת
    if (typeof msg !== 'string' || msg.length > LIMITS.MAX_MSG) { this.kick(ws, 1009, 'big'); return; }
    const now = Date.now(), c = this.cnt.get(a.id);
    if (!c || now - c[0] >= 1000) this.cnt.set(a.id, [now, 1]); else if (++c[1] > LIMITS.FLOOD_PER_S) { this.kick(ws, 4008, 'flood'); return; }
    let o; try { o = JSON.parse(msg); } catch (e) { return; }
    if (!o || typeof o !== 'object') return;
    if (o.t === 'ping') { try { ws.send('{"t":"pong"}'); } catch (e) { /* */ } return; }
    if (o.t !== 's') return;
    if (now - (this.last.get(a.id) || 0) < LIMITS.MIN_GAP_MS) return;   // מהר מדי – נזרק
    const s = cleanState(o); if (!s) return;
    this.last.set(a.id, now); s.nm = a.nm;
    try { ws.serializeAttachment({ id: a.id, nm: a.nm, s }); } catch (e) { return; }
    this.broadcast(JSON.stringify(Object.assign({ t: 's', id: a.id }, s)), ws);
  }
  webSocketClose(ws, code) {
    this.drop(ws);
    const safeCode = Number.isInteger(code) && code >= 1000 && code <= 4999 && code !== 1005 && code !== 1006 && code !== 1015 ? code : 1000;
    try { ws.close(safeCode, 'bye'); } catch (e) { /* כבר סגור */ }
  }
  webSocketError(ws) { this.drop(ws); }
  kick(ws, code, why) { this.drop(ws); try { ws.close(code, why); } catch (e) { /* כבר סגור */ } }
  drop(ws) {
    const a = this._getAtt(ws); if (!a || !a.id) return;   // שקע "מלא" שנדחה, או שקע שכבר טופל – אין לו מזהה
    try { ws.serializeAttachment({}); } catch (e) { /* */ }           // פעם אחת בלבד: לא יופיע יותר ברשימת השחקנים ולא יישלח bye כפול
    this.last.delete(a.id); this.cnt.delete(a.id); this.broadcast(JSON.stringify({ t: 'bye', id: a.id }), ws);
  }
  broadcast(str, except) { for (const w of this._sockets()) { if (w === except) continue; try { w.send(str); } catch (e) { /* שקע נסגר באמצע */ } } }
}
