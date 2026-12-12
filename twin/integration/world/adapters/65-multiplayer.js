/* 65-multiplayer.js – מרובה משתתפים: שחקנים אחרים באותו חדר מופיעים כ"רוחות" (דמות / רכב / כלי טיס פשוטים, עם שם).
 * כבוי כברירת מחדל. פועל רק בקישור עם ?mp=<חדר> (למשל ?mp=שון). ?mpsrv=<wss://…> מחליף שרת (רק שרתים שלנו או המחשב הזה), ?mpn=<כינוי> מחליף שם.
 * התג הקטן על המסך מראה מצב (מחובר / לבד / מתחבר מחדש / כבוי); נגיעה בו פותחת חלונית: כינוי (נשמר במכשיר), קישור לשיתוף החדר, התנתקות.
 * פרטיות: נשלחים רק מיקום במשחק, גובה, כיוון, כלי, מהירות, כוכבי "מבוקש" וכינוי. שם החשבון לא נשלח לבד.
 * אם הופעלה "התחלה במיקום שלי (GPS)" – לא משדרים מיקום בכלל עד טעינה מחדש (אחרת המיקום האמיתי של הטלפון היה מגיע לכל החדר).
 * הרעיון מ-earth1926/server/main.go: מזהה מהשרת, מצב {מיקום, כיוון, מצב/רכב}, הפצה לכולם. כאן: שליחה ~5 פעמים בשנייה,
 * ובצד המקבל החלקה (interpolation) באיחור קבוע של 0.3 ש' בין שתי דגימות + המשך קצר (עד 0.4 ש') אם חבילה מאחרת.
 * מיקום נשלח ב-ITM אמיתי (לא בקואורדינטות הסצנה) – כך גרסאות שונות של העולם עדיין מסכימות איפה כל אחד עומד.
 * אין שרת / נפל החיבור: ניסיון חוזר עם המתנה גדלה (1→30 ש'), בלי חריגות ובלי הודעות קופצות; תג קטן מראה את המצב.
 * שרת: twin/servers/esh27-mp (Durable Object, לא נפרס).
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  // ---------------------------------------------------------------- לוגיקה טהורה (נבדקת ב-node: tools/test-mp.js)
  const core = {
    RATE_HZ: 5, DELAY: 0.3, EXTRAP: 0.4, STALE: 12, MAXBUF: 24, HIDE_DIST: 2500, PING_S: 10, DEAD_S: 25, NICK_KEY: 'yzMpNick',
    DEFAULT_SRV: 'wss://esh27-mp.ariel-sivkov.workers.dev',
    // אותו ביטוי כמו ROOM_RE בשרת (worker.js) – שם חדר שהשרת ידחה לא שווה ניסיונות חיבור אינסופיים
    ROOM_RE: /^[\p{L}\p{N}_-]{1,32}$/u,
    roomOk(s) { return typeof s === 'string' && core.ROOM_RE.test(s); },
    // שרת מותר: שלנו (workers.dev של החשבון, esh27.com) ב-wss בלבד, או המחשב הזה (בדיקות). קישור עם ?mpsrv= לשרת זר היה שולח לו מיקום וכינוי.
    srvOk(u) { return typeof u === 'string' && (/^wss:\/\/([a-z0-9-]+\.)?(ariel-sivkov\.workers\.dev|esh27\.com)(\/[\w\-./]*)?$/.test(u) || /^wss?:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?(\/[\w\-./]*)?$/.test(u)); },
    // כינוי: אותו ניקוי כמו cleanName בשרת (תווי בקרה, HTML, תווי כיוון ורוחב-אפס; עד 24 תווים שלמים)
    cleanNick(s) { const str = (s == null || typeof s === 'symbol') ? '' : String(s); return Array.from(str.replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb<>"'&]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('').trim(); },
    // הטקסט הקצר בתג: מצב החיבור + כמה בחדר
    label(st, peers, muted) {
      const MAP = { off: 'כבוי', none: 'אין תמיכה בדפדפן', connecting: 'מתחבר…', down: 'מתחבר מחדש…', full: 'החדר מלא', bad: 'קישור לא תקין' };
      const np = Number.isFinite(peers) ? Math.max(0, Math.floor(peers)) : 0;
      const t = st === 'open' ? (np > 0 ? (np + 1) + ' בחדר' : 'לבד בחדר') : (typeof st === 'string' && Object.prototype.hasOwnProperty.call(MAP, st) ? MAP[st] : (st == null || typeof st === 'symbol' ? '' : String(st)));
      return t + (muted && st === 'open' ? ' · לא משדר (GPS)' : '');
    },
    // קישור לשיתוף: רק החדר (ושרת, אם הוחלף). בלי מיקום, בלי כינוי, בלי שאר הפרמטרים של הדף.
    shareUrl(href, room, srv) {
      try {
        const u = new URL(href); u.search = ''; u.hash = '';
        const rm = (room == null || typeof room === 'symbol') ? '' : String(room);
        if (rm) u.searchParams.set('mp', rm);
        if (typeof srv === 'string' && srv && srv !== core.DEFAULT_SRV) u.searchParams.set('mpsrv', srv);
        return u.toString();
      } catch (e) { return ''; }
    },
    // חיבור "מת": נשלח ping ולא חזר שום דבר DEAD_S שניות (טלפון שעבר רשת – onclose לא תמיד מגיע)
    linkDead(quiet) { return Number.isFinite(quiet) && quiet >= core.DEAD_S; },
    MODES: Object.freeze(['walk', 'car', 'heli', 'jetpack', 'drone', 'jet', 'spaceship', 'boat', 'dev', 'present']),
    wrap(a) { return Number.isFinite(a) ? ((a + Math.PI) % TAU + TAU) % TAU - Math.PI : 0; },
    lerpAngle(a, b, k) {
      const aa = Number.isFinite(a) ? a : 0, bb = Number.isFinite(b) ? b : aa, kk = Number.isFinite(k) ? k : 0;
      return aa + core.wrap(bb - aa) * kk;
    },
    kind(m) { return m === 'car' ? 'car' : (m === 'heli' || m === 'drone' || m === 'jet' || m === 'spaceship') ? 'air' : m === 'boat' ? 'boat' : (m === 'dev' || m === 'present') ? 'eye' : 'foot'; },
    // ניקוי מצב שהגיע משחקן אחר (לא סומכים על השרת שיעשה את זה בשבילנו)
    clean(o) {
      const f = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
      if (!o || !f(o.E, 50000, 350000) || !f(o.N, 300000, 870000) || !f(o.y, -50, 20000)) return null;
      return { E: o.E, N: o.N, y: o.y, h: f(o.h, -1000, 1000) ? core.wrap(o.h) : 0, m: core.MODES.includes(o.m) ? o.m : 'walk', v: f(o.v, -400, 400) ? o.v : 0,
        w: Number.isInteger(o.w) && o.w >= 0 && o.w <= 5 ? o.w : 0, nm: core.cleanNick(o.nm) };
    },
    push(buf, t, s) {   // s = מצב נקי; t = זמן הגעה (ש')
      if (!Array.isArray(buf)) return [];
      const arr = Object.isExtensible(buf) ? buf : buf.slice();
      if (!s || typeof s !== 'object' || !Number.isFinite(t)) return arr;
      const last = arr[arr.length - 1]; if (last && t <= last.t) t = last.t + 1e-3;
      arr.push(Object.assign({ t }, s)); if (arr.length > core.MAXBUF) arr.splice(0, arr.length - core.MAXBUF); return arr;
    },
    // מיקום מוחלק לזמן ההצגה rt (= עכשיו − DELAY). מחזיר {E,N,y,h,m,v,w,ext} או null.
    sample(buf, rt) {
      if (!Array.isArray(buf) || !buf.length || !Number.isFinite(rt)) return null;
      const valid = buf.filter(x => x && typeof x === 'object' && Number.isFinite(x.t) && Number.isFinite(x.E) && Number.isFinite(x.N) && Number.isFinite(x.y));
      const n = valid.length; if (!n) return null;
      if (rt <= valid[0].t || n === 1) { const a = valid[0], o = Object.assign({}, a, { ext: 0 }); if (n === 1 && rt > a.t) o.ext = Math.min(rt - a.t, core.EXTRAP); return o; }
      const L = valid[n - 1];
      if (rt >= L.t) {   // אין עדיין חבילה חדשה – ממשיכים קצת בכיוון התנועה האחרון, ואז עוצרים
        const P = valid[n - 2], d = Math.max(L.t - P.t, 1e-3), e = Math.min(rt - L.t, core.EXTRAP), k = e / d;
        const jump = Math.hypot(L.E - P.E, L.N - P.N) / d > 120;   // "קפיצה" (שינוי מקום במפה) – לא ממשיכים קפיצה
        return Object.assign({}, L, jump ? {} : { E: L.E + (L.E - P.E) * k, N: L.N + (L.N - P.N) * k, y: L.y + (L.y - P.y) * k }, { ext: e });
      }
      let i = n - 2; while (i > 0 && valid[i].t > rt) i--;
      const a = valid[i], b = valid[i + 1], k = (rt - a.t) / Math.max(b.t - a.t, 1e-6);
      if (Math.hypot(b.E - a.E, b.N - a.N) > 200) return Object.assign({}, k < 0.5 ? a : b, { ext: 0 });   // קפיצה – בלי "מעוף" באמצע
      return { E: a.E + (b.E - a.E) * k, N: a.N + (b.N - a.N) * k, y: a.y + (b.y - a.y) * k, h: core.lerpAngle(a.h, b.h, k), m: k < 0.5 ? a.m : b.m, v: a.v + (b.v - a.v) * k, w: b.w, nm: b.nm, ext: 0 };
    },
    prune(buf, rt) { if (!Array.isArray(buf)) return []; const arr = Object.isExtensible(buf) ? buf : buf.slice(); if (!Number.isFinite(rt)) return arr; while (arr.length > 2 && arr[1] && arr[1].t < rt) arr.shift(); return arr; },
    backoff(n, r) {
      const nn = Number.isFinite(n) ? Math.max(0, Math.min(30, n)) : 0;
      const rr = Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : 0.5;
      const base = Math.min(30000, 1000 * Math.pow(2, nn));
      return Math.round(base * (0.75 + 0.5 * rr));
    },
    // האם לשלוח עכשיו: כל 1/RATE ש' אם זז/הסתובב/החליף מצב, אחרת פעם ב-2 ש' (סימן חיים)
    shouldSend(last, s, since) {
      if (!s || typeof s !== 'object' || !Number.isFinite(since)) return false;
      if (since < 1 / core.RATE_HZ - 1e-3) return false; if (!last || typeof last !== 'object') return true; if (since >= 2) return true;
      if (!Number.isFinite(s.E) || !Number.isFinite(s.N) || !Number.isFinite(s.y) || !Number.isFinite(last.E) || !Number.isFinite(last.N) || !Number.isFinite(last.y)) return true;
      return Math.hypot(s.E - last.E, s.N - last.N) > 0.05 || Math.abs(s.y - last.y) > 0.05 || Math.abs(core.wrap((Number.isFinite(s.h) ? s.h : 0) - (Number.isFinite(last.h) ? last.h : 0))) > 0.01 || s.m !== last.m || s.w !== last.w;
    },
  };
  Object.freeze(core);
  if (typeof module !== 'undefined' && module && module.exports) module.exports = core;
  if (!root || !root.YZW || typeof location === 'undefined') return;

  let qs;
  try { qs = new URLSearchParams(typeof location.search === 'string' ? location.search : ''); } catch (_) { qs = new URLSearchParams(''); }
  const ROOM = (qs.get('mp') || '').trim().slice(0, 32);
  if (!ROOM) return;   // כבוי כברירת מחדל
  // ?mpnet=p2p – בלי שרת: WebRTC בין השחקנים, הוותיק בחדר מארח (64-mp-p2p.js). ?mptrk=ws://127.0.0.1:… – ממסר איתות מקומי לבדיקות.
  const P2P = qs.get('mpnet') === 'p2p', TRK = qs.get('mptrk') || '';
  const SRV = (qs.get('mpsrv') || core.DEFAULT_SRV).replace(/\/+$/, ''), LINK_OK = core.roomOk(ROOM) && (P2P ? (!TRK || !!(root.YZP2P && root.YZP2P.C.trkOk(TRK))) : core.srvOk(SRV));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MP = { core, room: ROOM, srv: SRV, ws: null, id: null, status: 'off', tries: 0, timer: 0, peers: new Map(), sent: 0, recv: 0, lastSent: null, sendT: 0, dead: false, full: false, userOff: false, muted: false,
    recvT: 0, pingT: 0, nick: '', W: null, grp: null, chip: null, panel: null };
  try { root.YZMP = MP; } catch (_) {}
  const now = () => performance.now() / 1000;
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
  // כינוי: מהקישור (?mpn / ?p) או מה שנשמר במכשיר. שם החשבון לא נשלח לבד – רק מה שהשחקן כתב כאן בעצמו. ריק = השרת נותן "אורח-xxxx".
  MP.nick = core.cleanNick(qs.get('mpn') || qs.get('p') || store.get(core.NICK_KEY) || '');
  // GPS: ברגע שההתחלה במיקום האמיתי פעילה (קישור ?gps=1 או הכפתור בתפריט) – לא משדרים עד טעינה מחדש
  function gpsCheck() { let s = ''; try { s = typeof location.search === 'string' ? location.search : ''; } catch (_) {} if (!MP.muted && (/[?&]gps=1/.test(s) || store.get('w27.gpsSpawn') === '1')) { MP.muted = true; chip(); } return MP.muted; }
  // ---------------------------------------------------------------- חיבור
  function setStatus(s) { MP.status = s; chip(); }
  function connect() {
    if (MP.dead || MP.userOff) return; clearTimeout(MP.timer); MP.timer = 0;
    if (!LINK_OK) { setStatus('bad'); return; }   // שם חדר / שרת לא תקין – לא מנסים בכלל
    if (typeof WebSocket === 'undefined' || (P2P && !(root.YZP2P && root.YZP2P.supported))) { setStatus('none'); return; }
    // P2P: כתובת ה-IP נחשפת לשאר החדר – מתחברים רק אחרי הסכמה (פעם אחת במכשיר, בחלונית)
    if (P2P && store.get('yzMpP2POk') !== '1') { MP.userOff = true; setStatus('off'); return; }
    if (MP.ws) { const old = MP.ws; MP.ws = null; try { old.close(1000, 'bye'); } catch (e) { /* */ } }   // לא להשאיר חיבור יתום (ב-P2P הוא היה נשאר "שחקן" בחדר)
    let ws; setStatus(MP.full ? 'full' : MP.tries ? 'down' : 'connecting');   // חדר מלא: התג נשאר "מלא" גם בזמן הניסיון החוזר (פעם בדקה)
    try { ws = P2P ? root.YZP2P.socket(ROOM, MP.nick, TRK ? { trackers: [TRK] } : null) : new WebSocket(SRV + '/room/' + encodeURIComponent(ROOM) + '?n=' + encodeURIComponent(MP.nick)); } catch (e) { retry(); return; }
    MP.ws = ws;
    ws.onopen = () => { if (MP.ws !== ws) return; MP.lastSent = null; MP.sendT = 0; MP.recvT = MP.pingT = now(); };   // "מחובר" רק אחרי hi מהשרת
    ws.onmessage = ev => { if (MP.ws !== ws) return; MP.recvT = now(); let o; try { o = JSON.parse(ev.data); } catch (e) { return; } onMsg(o); };
    ws.onerror = () => { /* onclose מגיע אחריו */ };
    ws.onclose = ev => { if (MP.ws !== ws) return; lost(ev && ev.code === 4001); };
  }
  function lost(full) { MP.ws = null; MP.id = null; clearPeers(); if (MP.dead || MP.userOff) return; if (full) MP.full = true; retry(); }
  function retry() { if (MP.dead || MP.userOff) return; const ms = MP.full ? 60000 : core.backoff(MP.tries++, Math.random()); MP.nextMs = ms; setStatus(MP.full ? 'full' : 'down'); clearTimeout(MP.timer); MP.timer = setTimeout(connect, ms); }
  function hangup() { const ws = MP.ws; MP.ws = null; MP.id = null; clearTimeout(MP.timer); MP.timer = 0; if (ws) { try { ws.close(1000, 'bye'); } catch (e) { /* */ } } clearPeers(); }
  function send(o) { const ws = MP.ws; if (!ws || ws.readyState !== 1) return false; try { ws.send(typeof o === 'string' ? o : JSON.stringify(o)); MP.sent++; return true; } catch (e) { return false; } }
  function onMsg(o) {
    if (!o || typeof o !== 'object') return; MP.recv++;
    if (o.t === 'hi' && typeof o.id === 'string') { MP.id = o.id; MP.full = false; MP.tries = 0; (Array.isArray(o.peers) ? o.peers : []).forEach(p => peerState(p)); setStatus('open'); }
    else if (o.t === 's') peerState(o);
    else if (o.t === 'bye') removePeer(o.id);
    else if (o.t === 'full') { MP.full = true; }
  }
  // הפעלה / כיבוי / כינוי – מהחלונית
  MP.setOn = on => { if (on && P2P) store.set('yzMpP2POk', '1'); MP.userOff = !on; if (on) { MP.tries = 0; MP.full = false; connect(); } else { hangup(); setStatus('off'); } panel(); };
  MP.setNick = n => { const v = core.cleanNick(n); MP.nick = v; store.set(core.NICK_KEY, v); if (MP.ws && !MP.userOff) { hangup(); MP.tries = 0; connect(); } panel(); return v; };   // השם נקבע בחיבור – מתחברים מחדש
  MP.shareUrl = () => { const u = core.shareUrl(location.href, ROOM, P2P ? core.DEFAULT_SRV : SRV); return P2P && u ? u + '&mpnet=p2p' : u; };
  MP.p2p = P2P;
  function peerState(o) {
    if (!o || typeof o.id !== 'string' || o.id === MP.id) return; const s = core.clean(o); if (!s) return;
    let p = MP.peers.get(o.id); if (!p) { if (MP.peers.size >= 32) return; p = { id: o.id, buf: [], obj: null, kind: null, label: '', seen: 0 }; MP.peers.set(o.id, p); chip(); }
    core.push(p.buf, now(), s); p.seen = now();
  }
  function removePeer(id) { const p = MP.peers.get(id); if (!p) return; if (p.obj) { MP.grp && MP.grp.remove(p.obj); disposeObj(p.obj); } MP.peers.delete(id); chip(); }
  function clearPeers() { for (const id of [...MP.peers.keys()]) removePeer(id); }
  // ---------------------------------------------------------------- רוחות (גאומטריה פשוטה, משותפת)
  let GEO = null;
  function geos(T) {
    if (GEO) return GEO;
    GEO = { body: new T.CylinderGeometry(0.24, 0.28, 1.15, 10), head: new T.SphereGeometry(0.2, 12, 8), car: new T.BoxGeometry(1.8, 0.75, 4.2), cab: new T.BoxGeometry(1.6, 0.6, 2.1),
      air: new T.BoxGeometry(1.4, 0.9, 3.2), rotor: new T.CylinderGeometry(3.2, 3.2, 0.04, 20), eye: new T.OctahedronGeometry(0.7) };
    return GEO;
  }
  function colorOf(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'hsl(' + (h % 360) + ',70%,55%)'; }
  function labelSprite(T, text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    if (g) {
      g.fillStyle = 'rgba(12,20,32,.75)'; g.beginPath(); if (g.roundRect) g.roundRect(4, 8, 248, 48, 20); else g.rect(4, 8, 248, 48); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 28px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText(text, 128, 33);
    }
    const tex = new T.CanvasTexture(c); const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.4, 0.6, 1); sp.name = 'label'; return sp;
  }
  function build(p, kind) {
    const T = root.THREE, G = geos(T), col = new T.Color(colorOf(p.id)), m = new T.MeshLambertMaterial({ color: col, transparent: true, opacity: 0.82 });
    const o = new T.Group(); o.name = 'mp:' + p.id; let top = 2.1;
    if (kind === 'car' || kind === 'boat') { const b = new T.Mesh(G.car, m); b.position.y = 0.55; const c = new T.Mesh(G.cab, m); c.position.set(0, 1.2, -0.3); o.add(b, c); top = 2.3; }
    else if (kind === 'air') { const b = new T.Mesh(G.air, m); b.position.y = 0.6; const r = new T.Mesh(G.rotor, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false })); r.position.y = 1.3; r.name = 'rotor'; o.add(b, r); top = 2.4; }
    else if (kind === 'eye') { const e = new T.Mesh(G.eye, m); e.position.y = 1.2; e.name = 'spin'; o.add(e); top = 2.4; }
    else { const b = new T.Mesh(G.body, m); b.position.y = 0.6 + 0.575; const h = new T.Mesh(G.head, m); h.position.y = 1.55; o.add(b, h); }
    o.userData.top = top; return o;
  }
  function setLabel(p, s) {
    if (!p || !p.obj || !root.THREE) return;
    const txt = (s.nm || 'שחקן') + (s.w ? ' ' + '★'.repeat(s.w) : ''); if (p.label === txt) return;
    const old = p.obj.getObjectByName('label'); if (old) { p.obj.remove(old); if (old.material && old.material.map) old.material.map.dispose(); if (old.material) old.material.dispose(); }
    const sp = labelSprite(root.THREE, txt); sp.position.y = (p.obj.userData && p.obj.userData.top || 2.1) + 0.5; p.obj.add(sp); p.label = txt;
  }
  function disposeObj(o) { o.traverse(n => { if (n.material) { if (n.material.map) n.material.map.dispose(); n.material.dispose(); } }); }   // הגאומטריה משותפת – לא משחררים
  // ---------------------------------------------------------------- מצב שלי
  function mine(world) {
    if (!world || !world.player || !world.player.pos) return null;
    const c = world.coords, S = world.G27 && world.G27.S; if (!c || !c.toRealITM || !S) return null;
    const pos = world.player.pos, it = c.toRealITM(pos.x, pos.z), m = world.player.mode || 'walk';
    if (!it || !Number.isFinite(it.E) || !Number.isFinite(it.N)) return null;
    const h = m === 'car' && S.car ? S.car.h : m === 'heli' && S.heli ? S.heli.h : m === 'drone' && S.drone && S.drone.h != null ? S.drone.h : S.heading;
    const wl = root.YZWanted && root.YZWanted.level ? root.YZWanted.level() : 0;
    const y = Number.isFinite(pos.y) ? pos.y : 0;
    const v = Number.isFinite(world.player.speed) ? world.player.speed : 0;
    return { t: 's', E: Math.round(it.E * 10) / 10, N: Math.round(it.N * 10) / 10, y: Math.round(y * 10) / 10, h: Math.round(core.wrap(h || 0) * 1000) / 1000, m, v: Math.round(v * 10) / 10, w: wl | 0 };
  }
  // ---------------------------------------------------------------- תג על המסך + חלונית
  function chip() {
    const el = MP.chip; if (!el) return;
    el.textContent = '👥 ' + core.label(MP.status, MP.peers.size, MP.muted) + (P2P && MP.ws && MP.ws.role === 'host' && MP.status === 'open' ? ' · מארח' : '') + ' · ' + ROOM; el.dataset.st = MP.status;
    if (MP.panel && !MP.panel.hidden) { const st = MP.panel.querySelector('#yzMpSt'); if (st) st.textContent = stateLine(); }
  }
  const stateLine = () => core.label(MP.status, MP.peers.size, false) + (MP.status === 'bad' ? ' – שם חדר: אותיות, ספרות, מקף. עד 32.' : MP.status === 'down' ? ' – העולם ממשיך לעבוד גם לבד.' : '');
  function panel() {
    const el = MP.panel; if (!el || el.hidden) return;
    el.innerHTML = '<div class="h"><b>משחקים יחד · חדר ' + esc(ROOM) + '</b><button type="button" id="yzMpX" aria-label="סגור">✕</button></div>'
      + '<div id="yzMpSt" role="status">' + esc(stateLine()) + '</div>'
      + (P2P ? '<div class="w">🔒 חיבור ישיר בין השחקנים (בלי שרת). מוצפן במפתח שנגזר משם החדר – מי שיודע את שם החדר יכול להיכנס. כתובת ה-IP של המכשיר שלך גלויה לשאר החדר.' + (MP.userOff && store.get('yzMpP2POk') !== '1' ? ' לחץ "התחבר" כדי להסכים ולהיכנס.' : '') + '</div>' : '')
      + (MP.muted ? '<div class="w">📍 התחלת במיקום האמיתי שלך (GPS). כדי לשמור על הפרטיות המיקום שלך לא נשלח לחדר. אתה רואה אחרים; הם לא רואים אותך.</div>' : '')
      + '<label for="yzMpN">הכינוי שלי</label><div class="r"><input id="yzMpN" maxlength="24" autocomplete="off" enterkeyhint="done" placeholder="אורח" value="' + esc(MP.nick) + '"><button type="button" id="yzMpNS">שמור</button></div>'
      + '<div class="r"><button type="button" id="yzMpSh">🔗 שתף קישור לחדר</button><button type="button" id="yzMpT">' + (MP.userOff ? 'התחבר' : 'התנתק') + '</button></div>'
      + '<input id="yzMpU" readonly dir="ltr" hidden><div id="yzMpMsg" role="status"></div>'
      + '<small>נשלח לחדר: מיקום במשחק, כיוון, כלי, כינוי. בלי חשבון ובלי צ\'אט. כל מי שיש לו הקישור יכול להיכנס.</small>';
    const $ = id => el.querySelector('#' + id), msg = t => { $('yzMpMsg').textContent = t; };
    $('yzMpX').onclick = () => { el.hidden = true; };
    const save = () => { const v = MP.setNick($('yzMpN').value); const m = MP.panel.querySelector('#yzMpMsg'); if (m) m.textContent = v ? 'נשמר: ' + v : 'נשמר: בלי כינוי (אורח)'; };
    $('yzMpNS').onclick = save; $('yzMpN').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') save(); else if (e.code === 'Escape' || e.key === 'Escape') el.hidden = true; }; $('yzMpN').onkeyup = e => e.stopPropagation();
    $('yzMpT').onclick = () => MP.setOn(MP.userOff);
    $('yzMpSh').onclick = async () => {
      const url = MP.shareUrl(), u = $('yzMpU'); u.value = url; u.hidden = false;   // הקישור תמיד מוצג – גם אם ההעתקה נחסמה
      try { if (navigator.share) { await navigator.share({ title: 'עולם תאום אשדוד', text: 'בוא לחדר ' + ROOM, url }); msg('הקישור נשלח לשיתוף'); return; } } catch (e) { if (e && e.name === 'AbortError') { msg(''); return; } }
      try { await navigator.clipboard.writeText(url); msg('הקישור הועתק'); } catch (e) { try { u.focus(); u.select(); } catch (e2) { /* */ } msg('סמן את הקישור והעתק'); }
    };
  }
  const CSS = '#yzMp{position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 230px);z-index:11;font:12px system-ui,sans-serif;background:rgba(12,20,32,.8);border:1px solid rgba(255,255,255,.25);border-radius:11px;padding:4px 9px;min-height:26px;color:#eef3f8;direction:rtl;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;-webkit-tap-highlight-color:transparent}'
    + '#yzMp[data-st=open]{border-color:#5fd38d}#yzMp[data-st=down],#yzMp[data-st=connecting]{border-color:#e6b84d}#yzMp[data-st=full],#yzMp[data-st=bad]{border-color:#e07a6a}#yzMp[data-st=off]{color:#a9b4bc}'
    + '#yzMpP{position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top) + 266px);max-width:340px;max-height:calc(100vh - 274px);overflow-y:auto;box-sizing:border-box;z-index:32;background:rgba(14,22,34,.96);border:1px solid rgba(255,255,255,.22);border-radius:12px;padding:10px 12px;color:#eef3f8;font:14px system-ui,sans-serif;direction:rtl;text-align:right;display:grid;gap:8px}'
    + 'body[data-yz-mode=dev] #yzMp{top:calc(env(safe-area-inset-top) + 252px)}body[data-yz-mode=dev] #yzMpP{top:calc(env(safe-area-inset-top) + 284px);max-height:calc(100vh - 292px)}'
    + '@media (max-height:520px){#yzMp,body[data-yz-mode=dev] #yzMp{top:calc(env(safe-area-inset-top) + 212px)}#yzMpP,body[data-yz-mode=dev] #yzMpP{top:calc(env(safe-area-inset-top) + 48px);max-height:calc(100vh - 56px)}}'
    + 'body.yz-ovl #yzMp,body.yz-ovl #yzMpP,body.yz-clean #yzMp,body.yz-clean #yzMpP,body.yz-map-open #yzMp,body.yz-map-open #yzMpP,body.inside #yzMp,body.inside #yzMpP,body.yz-cmp #yzMp,body.yz-cmp #yzMpP,body.yz-acct-open #yzMp,body.yz-acct-open #yzMpP,body.yz-chess #yzMp,body.yz-chess #yzMpP{display:none!important}'
    + '#yzMpP[hidden]{display:none}#yzMpP .h{display:flex;justify-content:space-between;align-items:center;gap:8px}#yzMpP .r{display:flex;gap:8px}#yzMpP .r>*{flex:1;min-width:0}'
    + '#yzMpP button,#yzMpP input{font:inherit;min-height:40px;border-radius:9px;border:1px solid rgba(255,255,255,.25);background:#1d2a3d;color:#eef3f8;padding:0 10px}#yzMpP #yzMpX{flex:0 0 40px;min-width:40px}#yzMpP #yzMpNS{flex:0 0 76px}'
    + '#yzMpP input{background:#0c1420;width:100%;box-sizing:border-box}#yzMpP small{color:#a9b4bc;font-size:11.5px;line-height:1.35}#yzMpP .w{background:rgba(230,184,77,.14);border:1px solid #e6b84d;border-radius:9px;padding:6px 8px;font-size:12.5px}#yzMpP label{font-size:12px;color:#a9b4bc;margin-bottom:-4px}#yzMpMsg:empty{display:none}#yzMpMsg{color:#5fd38d;font-size:12.5px}';
  const spec = {
    id: 'multiplayer', name: 'מרובה משתתפים (?mp=חדר)', dept: 'integration', order: 65,
    init(world, api) {
      if (!world || !api) return;
      if (MP.chip || MP.panel || MP.vis || MP.key) spec.dispose();
      const myGen = MP.gen = (MP.gen || 0) + 1;
      MP.W = world; MP.grp = api.group('mp-ghosts'); MP.dead = false; MP.userOff = false; MP.tries = 0;
      const css = document.createElement('style'); css.id = 'yzMpCss'; css.textContent = CSS; document.head.appendChild(css);
      const el = document.createElement('button'); el.type = 'button'; el.id = 'yzMp'; el.setAttribute('aria-haspopup', 'dialog'); el.title = 'משחקים יחד – מצב, כינוי וקישור לחדר'; document.body.appendChild(el); MP.chip = el;
      const pn = document.createElement('div'); pn.id = 'yzMpP'; pn.hidden = true; pn.setAttribute('role', 'dialog'); pn.setAttribute('aria-label', 'משחקים יחד'); document.body.appendChild(pn); MP.panel = pn;
      for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'keydown', 'keyup']) pn.addEventListener(ev, e => { if (ev === 'keydown' && (e.code === 'Escape' || e.key === 'Escape')) { pn.hidden = true; e._yzHandled = true; } e.stopPropagation(); });   // הקלדת כינוי לא מזיזה את השחקן
      MP.close = () => { if (MP.panel) MP.panel.hidden = true; };
      MP.key = e => { if ((e.code === 'Escape' || e.key === 'Escape') && MP.panel && !MP.panel.hidden) { MP.panel.hidden = true; e._yzHandled = true; e.stopImmediatePropagation(); } }; if (typeof addEventListener === 'function') addEventListener('keydown', MP.key, true);
      el.onclick = () => {
        const opening = pn.hidden;
        if (opening) {
          try { if (root.YZW && root.YZW.closeSheet) root.YZW.closeSheet(); } catch (_) {}
          try { if (root.YZAcct && root.YZAcct.close) root.YZAcct.close(); } catch (_) {}
          try { if (root.YZW_VersionHUD && root.YZW_VersionHUD.closePanel) root.YZW_VersionHUD.closePanel(); } catch (_) {}
          try { if (root.ESH27UnifiedSuite && root.ESH27UnifiedSuite.closeHud) root.ESH27UnifiedSuite.closeHud(); } catch (_) {}
          try { if (root.G27NPC && root.G27NPC.ui && root.G27NPC.ui.close) root.G27NPC.ui.close(); } catch (_) {}
          ['menu', 'env', 'mine', 'card'].forEach(id => { const x = document.getElementById(id); if (x) x.style.display = 'none'; });
          try { if (document.body && document.body.classList) document.body.classList.remove('yz-card-open'); } catch (_) {}
          const mr = document.getElementById('yzMore'), mb = document.getElementById('yzMoreB');
          if (mr) mr.classList.remove('open');
          if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
        }
        pn.hidden = !pn.hidden; panel();
      };
      if (api && api.on) api.on('mode', () => { if (myGen !== MP.gen) return; MP.close(); });
      MP.vis = () => { let hid = false; try { hid = !!document.hidden; } catch (_) { return; } if (hid) return; MP.recvT = MP.pingT = now(); if (!MP.ws && MP.status === 'down') { MP.tries = 0; connect(); } };   // חזרה ללשונית – לא מחכים לסוף ההמתנה
      try { document.addEventListener('visibilitychange', MP.vis); } catch (_) {}
      gpsCheck(); connect();
    },
    update(dt, world) {
      let c = null, pl = null, me = null;
      try { c = world && world.coords; pl = world && world.player; me = pl && pl.pos; } catch (_) { return; }
      if (!c || !me) return;
      // שליחה. הקצב לפי שעון אמיתי ולא לפי dt: המארח חותך dt ל-0.1 ש', ובמכשיר איטי (פחות מ-10 פריימים בשנייה) הקצב היה יורד,
      // ומתחת ל-~1.7 פריימים בשנייה "סימן החיים" היה מאחר מעבר ל-STALE והרוח הייתה נעלמת אצל האחרים.
      const t = now();
      MP.gpsT = (MP.gpsT || 0) + 1; if (MP.gpsT % 30 === 1) gpsCheck();
      if (MP.status === 'open' && MP.id) {
        if (!MP.muted) { const s = mine(world); if (s && core.shouldSend(MP.lastSent, s, t - MP.sendT)) { if (send(s)) { MP.lastSent = s; MP.sendT = t; } } }
        if (t - MP.pingT >= core.PING_S) { MP.pingT = t; send('{"t":"ping"}'); }   // בדיוק המחרוזת שהשרת עונה עליה בלי "להתעורר"
        if (core.linkDead(t - MP.recvT)) { const ws = MP.ws; MP.ws = null; try { ws && ws.close(); } catch (e) { /* */ } lost(false); }   // onclose של השקע הישן כבר לא נספר
      }
      // רוחות
      const rt = t - core.DELAY;
      for (const p of [...MP.peers.values()]) {
        if (t - p.seen > core.STALE) { removePeer(p.id); continue; }
        core.prune(p.buf, rt); const s = core.sample(p.buf, rt); if (!s || !c.fromRealITM || !MP.grp) continue;
        const k = core.kind(s.m); if (!p.obj || p.kind !== k) { if (p.obj) { MP.grp.remove(p.obj); disposeObj(p.obj); } p.obj = build(p, k); p.kind = k; p.label = ''; MP.grp.add(p.obj); }
        setLabel(p, s);
        const q = c.fromRealITM(s.E, s.N); if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.z)) continue; let y = s.y;
        if ((k === 'foot' || k === 'car') && world.data && world.data.H) { const g = Math.max(0, world.data.H(q.x, q.z)); if (Math.abs(y - g) > 6) y = g; }   // קרקע מקומית אם הגובה שנשלח רחוק מדי ממנה
        p.obj.position.set(q.x, y, q.z); p.obj.rotation.y = s.h;
        p.obj.visible = Math.hypot(q.x - me.x, q.z - me.z) < core.HIDE_DIST;
        const safeDt = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.25) : 0;
        const r = p.obj.getObjectByName('rotor'); if (r) r.rotation.y += safeDt * 25; const sp = p.obj.getObjectByName('spin'); if (sp) sp.rotation.y += safeDt * 1.5;
      }
    },
    hudPanels: [{ id: 'mp', render(el) { if (!el) return; try { el.innerHTML = '👥 <b>' + esc(ROOM) + '</b> · ' + esc(core.label(MP.status, MP.peers.size, MP.muted)) + ' <small>נשלחו ' + MP.sent + ' · התקבלו ' + MP.recv + '</small>'; } catch (_) {} } }],
    dispose() {
      MP.gen = (MP.gen || 0) + 1; MP.gen++;
      MP.dead = true; hangup();
      if (MP.vis) { try { document.removeEventListener('visibilitychange', MP.vis); } catch (_) {} MP.vis = null; }
      if (MP.key) { try { if (typeof removeEventListener === 'function') removeEventListener('keydown', MP.key, true); } catch (_) {} MP.key = null; }
      if (MP.chip) { try { MP.chip.remove(); } catch (_) {} MP.chip = null; }
      if (MP.panel) { try { MP.panel.remove(); } catch (_) {} MP.panel = null; }
      try { const css = document.getElementById('yzMpCss'); if (css) css.remove(); } catch (_) {}
      if (GEO) { for (const g of Object.values(GEO)) try { if (g && g.dispose) g.dispose(); } catch (_) {} GEO = null; }
      try { if (MP.grp && MP.grp.parent && MP.grp.parent.remove) MP.grp.parent.remove(MP.grp); } catch (_) {}
      MP.W = null; MP.grp = null; setStatus('off');
    },
  };
  try { root.YZW.register(spec); } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
