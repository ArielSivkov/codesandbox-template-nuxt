/* 64-mp-p2p.js – מרובה משתתפים בלי שרת (WebRTC בין השחקנים). פועל רק עם ?mp=<חדר>&mpnet=p2p (65-multiplayer.js בוחר בו).
 * הרעיון של אריאל: "שחקן מחובר יוצר שרת, והאנשים מתחברים אליו". כאן:
 *   • איתות (signaling): ממסרי WebTorrent ציבוריים (wss) – רק כדי שהשחקנים ימצאו זה את זה. הממסר רואה "האש" של החדר והצעות מוצפנות.
 *   • הצפנה: מפתח AES-GCM שנגזר משם החדר (PBKDF2). ההצעות (SDP, כולל כתובות IP) מוצפנות, ובלי שם החדר אי אפשר להתחבר.
 *     התעבורה בין השחקנים עצמה מוצפנת ב-DTLS של WebRTC (מובנה בדפדפן).
 *   • מארח: השחקן הוותיק בחדר (זמן כניסה, ואז מזהה). אורחים שולחים רק אליו; הוא חותם מזהה+כינוי (אין התחזות), מגביל קצב ומפיץ.
 *     המארח יוצא – כל אחד מחשב מחדש, והוותיק הבא הופך למארח מיד (החיבורים בין כולם כבר קיימים).
 * החוצה: YZP2P.socket(room, nick, opts) מחזיר אובייקט שמתנהג כמו WebSocket מול השרת esh27-mp (אותו פרוטוקול: hi / s / bye / pong / full),
 * כך ש-65-multiplayer.js לא משתנה כמעט. מגבלות: NAT סימטרי (חלק מהרשתות הסלולריות) צריך TURN – אין לנו (בחינם). כתובת ה-IP גלויה לשאר החדר.
 * הלוגיקה הטהורה (בחירת מארח, גזירת מפתח, הצפנה) נבדקת ב-node: tools/test-mp-p2p.js. אין תלות חיצונית ואין CDN.
 */
(function (root) {
  'use strict';
  const C = {
    V: 1, HB_S: 2, DEAD_S: 8, DISC_MS: 4000, MAX: 24, MAX_MSG: 512, MIN_GAP_MS: 120, OFFERS: 4, ANNOUNCE_S: 30, OFFER_TTL_S: 55, ICE_WAIT_MS: 2500, ITER: 60000,
    TRACKERS: ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev'],   // נבדקו 13.12.2026 (btorrent.xyz לא ענה)
    ICE: [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }],
    // ממסר מותר: הציבוריים שברשימה (wss) או המחשב הזה (בדיקות). ממסר זר היה לומד מי נמצא בחדר.
    trkOk(u) { return typeof u === 'string' && (C.TRACKERS.includes(u) || /^wss?:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?(\/[\w\-./]*)?$/.test(u)); },
    // מארח = הוותיק ביותר. a = [{id, j}] (j = זמן כניסה במ"ש). שוויון → המזהה הקטן. מחזיר מזהה או null.
    pickHost(list) {
      let best = null;
      for (const p of Array.isArray(list) ? list : []) {
        if (!p || typeof p.id !== 'string' || !Number.isFinite(p.j)) continue;
        if (!best || p.j < best.j || (p.j === best.j && p.id < best.id)) best = p;
      }
      return best ? best.id : null;
    },
    norm(room) { return 'esh27-world-mp|' + String(room == null ? '' : room).normalize('NFC'); },
    rnd(n) { const a = new Uint8Array(n), s = '0123456789abcdefghijklmnopqrstuvwxyz'; (root.crypto || globalThis.crypto).getRandomValues(a); let o = ''; for (const x of a) o += s[x % 36]; return o; },
    b64(u8) { let s = ''; for (const x of u8) s += String.fromCharCode(x); return btoa(s); },
    unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; },
    // "האש" החדר לממסר: 20 תווי hex מ-SHA-256 (לא שם החדר עצמו)
    async infoHash(room) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ih|' + C.norm(room)))); return [...h].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 20); },
    async key(room) {
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(C.norm(room)), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('esh27-mp-p2p-v1'), iterations: C.ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    },
    async seal(key, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))); return C.b64(iv) + '$' + C.b64(ct); },
    async open(key, s) {   // מחזיר טקסט או null (מפתח אחר / זיוף)
      try { const [a, b] = String(s).split('$'); if (!a || !b) return null; return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: C.unb64(a) }, key, C.unb64(b))); } catch (e) { return null; }
    },
  };
  if (typeof module !== 'undefined' && module && module.exports) module.exports = C;
  if (!root || typeof root.RTCPeerConnection === 'undefined') { if (root) root.YZP2P = { C, supported: false }; return; }

  const cleanNick = s => { const str = (s == null || typeof s === 'symbol') ? '' : String(s); return Array.from(str.replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb<>"'&]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 24).join('').trim(); };

  function socket(room, nick, opts) {
    opts = opts || {};
    const trackers = (Array.isArray(opts.trackers) && opts.trackers.length ? opts.trackers : C.TRACKERS).filter(C.trkOk);
    const self = C.rnd(20), joined = Date.now(), myNick = cleanNick(nick) || 'אורח-' + self.slice(0, 4);
    const S = { readyState: 0, onopen: null, onmessage: null, onclose: null, onerror: null, id: self, role: 'guest', host: self, peers: new Map(), stats: { offers: 0, answers: 0, dropped: 0 } };
    const pool = new Map();     // offer_id → {pc, dc, t}
    const tws = new Map();      // כתובת ממסר → WebSocket
    const last = new Map();     // מזהה → המצב האחרון (למצטרפים חדשים)
    let key = null, ih = '', timer = 0, hbT = 0, closed = false;
    const onHide = () => shut(1001);
    const emit = o => { if (closed) return; const cb = S.onmessage; if (typeof cb === 'function') { try { cb({ data: JSON.stringify(o) }); } catch (e) { /* */ } } };
    // שחקן "חי" = ערוץ פתוח, אמר hello, ושמענו ממנו ב-DEAD_S השניות האחרונות (דופק כל HB_S). בלי זה מארח שסגר את הדף
    // נשאר "disconnected/open" כ-30 ש' (עד שהדפדפן מוותר), כולם ממשיכים לשלוח אליו, ומצטרף חדש בוחר מארח אחר – שני מארחים.
    const openPeers = () => [...S.peers.values()].filter(p => p.open && Number.isFinite(p.j) && !p.dead);
    const tx = (p, o) => { if (!p || !p.dc || p.dc.readyState !== 'open') return false; try { p.dc.send(typeof o === 'string' ? o : JSON.stringify(o)); return true; } catch (e) { return false; } };
    function elect() {
      const h = C.pickHost([{ id: self, j: joined }].concat(openPeers().map(p => ({ id: p.id, j: p.j }))));
      S.host = h; S.role = h === self ? 'host' : 'guest';
    }
    function iceDone(pc) { return new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const t = setTimeout(res, C.ICE_WAIT_MS); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); }); }
    function newPc() { return new RTCPeerConnection({ iceServers: opts.ice || C.ICE }); }
    function wire(p) {
      const dc = p.dc;
      dc.onopen = () => { p.open = true; tx(p, { t: 'hello', v: C.V, j: joined, n: myNick }); };
      dc.onclose = () => gone(p);
      dc.onmessage = ev => { p.rx = Date.now(); onPeer(p, ev.data); };
      p.pc.onconnectionstatechange = () => {
        const s = p.pc.connectionState;
        if (s === 'failed' || s === 'closed') gone(p);
        else if (s === 'disconnected') { clearTimeout(p.discT); p.discT = setTimeout(() => { if (p.pc.connectionState !== 'connected') gone(p); }, C.DISC_MS); }
      };
    }
    function adopt(peerId, pc, dc) {   // חיבור חדש לשחקן. כפילות (שני הצדדים ענו בו-זמנית) → נשאר החיבור שבו ההצעה של המזהה הקטן
      const ex = S.peers.get(peerId);
      if (ex && !ex.dead) { try { pc.close(); } catch (e) { /* */ } return null; }
      const p = { id: peerId, pc, dc, open: false, j: NaN, nick: '', gapT: 0, rx: Date.now() };
      S.peers.set(peerId, p); if (dc) wire(p); return p;
    }
    function gone(p) {
      if (p.dead) return; p.dead = true; p.open = false;
      if (S.peers.get(p.id) === p) S.peers.delete(p.id);
      try { p.pc.close(); } catch (e) { /* */ }
      if (Number.isFinite(p.j)) { last.delete(p.id); emit({ t: 'bye', id: p.id }); if (S.role === 'host') for (const q of openPeers()) tx(q, { t: 'bye', id: p.id }); }
      elect();
    }
    function onPeer(p, data) {
      if (typeof data !== 'string' || data.length > C.MAX_MSG) { S.stats.dropped++; return; }
      let o; try { o = JSON.parse(data); } catch (e) { return; }
      if (!o || typeof o !== 'object') return;
      if (o.t === 'hello') {
        if (Number.isFinite(p.j)) return;   // פעם אחת
        p.j = Number.isFinite(o.j) ? o.j : Date.now(); p.nick = cleanNick(o.n) || 'אורח-' + p.id.slice(0, 4);
        elect();
        if (S.role === 'host') {
          if (openPeers().length > C.MAX - 1) { tx(p, { t: 'full', max: C.MAX }); setTimeout(() => gone(p), 300); return; }
          for (const [id, s] of last) if (id !== p.id) tx(p, s);   // מצטרף חדש רואה גם מי שעומד במקום
        }
        return;
      }
      if (!Number.isFinite(p.j)) return;   // לפני hello – לא מקבלים כלום
      if (o.t === 'hb') return;
      if (o.t === 'leave') { gone(p); return; }
      if (o.t === 'full') { if (p.id === S.host) shut(4001); return; }
      if (o.t === 'bye') { if (p.id === S.host && typeof o.id === 'string' && o.id !== self && !S.peers.has(o.id)) { last.delete(o.id); emit({ t: 'bye', id: o.id }); } return; }
      if (o.t !== 's') return;
      const fromHost = p.id === S.host;
      if (S.role === 'host') {   // אורח שולח אליי: חותמים מזהה+כינוי מהחיבור, מגבילים קצב, מפיצים
        const t = Date.now(); if (t - p.gapT < C.MIN_GAP_MS) { S.stats.dropped++; return; } p.gapT = t;
        const s = Object.assign({}, o, { t: 's', id: p.id, nm: p.nick }); last.set(p.id, s); emit(s);
        const str = JSON.stringify(s); for (const q of openPeers()) if (q !== p) tx(q, str);
      } else if (fromHost) {     // מהמארח: מצב של כל אחד בחדר (חוץ ממני)
        if (typeof o.id !== 'string' || o.id === self) return;
        last.set(o.id, o); emit(o);
      } else {                   // מעבר מארח: שחקן ששולח ישירות – רק המצב של עצמו
        if (o.id != null && o.id !== p.id) return;
        const s = Object.assign({}, o, { id: p.id, nm: p.nick }); last.set(p.id, s); emit(s);
      }
    }
    // -------------------------------------------------------------- ממסרים (איתות)
    async function makeOffers() {
      if (closed || S.peers.size >= C.MAX - 1) return [];
      const t = Date.now();
      for (const [oid, o] of pool) if (t - o.t > C.OFFER_TTL_S * 1000) { try { o.pc.close(); } catch (e) { /* */ } pool.delete(oid); }
      // במקביל: כל הצעה מחכה לאיסוף כתובות (ICE) עד ICE_WAIT_MS, ובדף עמוס (טעינת העולם) זה מצטבר
      return Promise.all(Array.from({ length: C.OFFERS }, async () => {
        const pc = newPc(), dc = pc.createDataChannel('w27', { ordered: true });
        await pc.setLocalDescription(await pc.createOffer()); await iceDone(pc);
        const oid = C.rnd(20); pool.set(oid, { pc, dc, t: Date.now() });
        return { offer_id: oid, offer: { type: 'offer', sdp: await C.seal(key, pc.localDescription.sdp) } };
      }));
    }
    async function announce() {
      if (closed) return;
      const live = [...tws.values()].filter(w => w.readyState === 1); if (!live.length) return;
      let offers = []; try { offers = await makeOffers(); } catch (e) { offers = []; }
      S.stats.offers += offers.length;
      for (const w of live) { try { w.send(JSON.stringify({ action: 'announce', info_hash: ih, peer_id: self, numwant: offers.length, uploaded: 0, downloaded: 0, event: 'started', offers })); } catch (e) { /* */ } }
    }
    async function onTracker(w, data) {
      let m; try { m = JSON.parse(data); } catch (e) { return; }
      if (!m || m.info_hash !== ih || typeof m.peer_id !== 'string' || m.peer_id === self || closed) return;
      if (m.offer && m.offer_id) {
        if (S.peers.has(m.peer_id) || S.peers.size >= C.MAX - 1) return;
        const sdp = await C.open(key, m.offer.sdp); if (!sdp) return;   // מפתח אחר = לא באותו חדר
        if (S.peers.has(m.peer_id)) return;
        const pc = newPc(), p = adopt(m.peer_id, pc, null); if (!p) return;
        pc.ondatachannel = ev => { p.dc = ev.channel; wire(p); };
        try {
          await pc.setRemoteDescription({ type: 'offer', sdp }); await pc.setLocalDescription(await pc.createAnswer()); await iceDone(pc);
          const enc = await C.seal(key, pc.localDescription.sdp);
          w.send(JSON.stringify({ action: 'announce', info_hash: ih, peer_id: self, to_peer_id: m.peer_id, offer_id: m.offer_id, answer: { type: 'answer', sdp: enc } }));
          S.stats.answers++;
          setTimeout(() => { if (!p.open) gone(p); }, 20000);
        } catch (e) { gone(p); }
      } else if (m.answer && m.offer_id) {
        const o = pool.get(m.offer_id); if (!o) return; pool.delete(m.offer_id);
        const sdp = await C.open(key, m.answer.sdp); if (!sdp) { try { o.pc.close(); } catch (e) { /* */ } return; }
        const ex = S.peers.get(m.peer_id);
        if (ex && !ex.dead) { if (self < m.peer_id) { gone(ex); } else { try { o.pc.close(); } catch (e) { /* */ } return; } }   // כפילות: ההצעה של המזהה הקטן נשארת
        const p = adopt(m.peer_id, o.pc, o.dc); if (!p) return;
        try { await o.pc.setRemoteDescription({ type: 'answer', sdp }); } catch (e) { gone(p); return; }
        setTimeout(() => { if (!p.open) gone(p); }, 20000);
      }
    }
    function dial(url) {
      if (closed || (tws.has(url) && tws.get(url).readyState <= 1)) return;
      let w; try { w = new WebSocket(url); } catch (e) { return; }
      tws.set(url, w);
      w.onopen = () => { if (S.readyState === 0 && !closed) { S.readyState = 1; elect(); if (typeof S.onopen === 'function') S.onopen({}); emit({ t: 'hi', id: self, nm: myNick, room, rate: 5, max: C.MAX, peers: [], p2p: true }); } announce(); };
      w.onmessage = ev => { onTracker(w, ev.data); };
      w.onerror = () => { /* onclose */ };
      w.onclose = () => { if (tws.get(w.url) === w || tws.get(url) === w) tws.delete(url); if (!closed && S.readyState === 0 && ![...tws.values()].some(x => x.readyState <= 1)) shut(1006); };
    }
    function shut(code) {
      if (closed) return; closed = true; clearInterval(timer); clearInterval(hbT); S.readyState = 3;
      try { root.removeEventListener('pagehide', onHide); } catch (e) { /* */ }
      for (const p of S.peers.values()) tx(p, '{"t":"leave"}');   // יציאה מסודרת: המארח הבא נבחר מיד, לא אחרי DEAD_S
      for (const w of tws.values()) { try { w.close(); } catch (e) { /* */ } } tws.clear();
      for (const o of pool.values()) { try { o.pc.close(); } catch (e) { /* */ } } pool.clear();
      for (const p of [...S.peers.values()]) { p.dead = true; try { p.pc.close(); } catch (e) { /* */ } } S.peers.clear();
      const cb = S.onclose; if (typeof cb === 'function') { try { cb({ code: code || 1000 }); } catch (e) { /* */ } }
    }
    S.send = str => {
      if (closed || S.readyState !== 1) throw new Error('closed');
      let o; try { o = typeof str === 'string' ? JSON.parse(str) : str; } catch (e) { return; }
      if (!o || typeof o !== 'object') return;
      if (o.t === 'ping') { setTimeout(() => emit({ t: 'pong' }), 0); return; }   // אין שרת – הקישור "חי" כל עוד הדף חי
      if (o.t !== 's') return;
      elect();
      if (S.role === 'host') { const s = Object.assign({}, o, { id: self, nm: myNick }), j = JSON.stringify(s); last.set(self, s); for (const q of openPeers()) tx(q, j); }
      else { const h = S.peers.get(S.host); if (!tx(h, o)) for (const q of openPeers()) tx(q, o); }   // מארח לא זמין לרגע – לכולם ישירות
    };
    S.close = code => shut(code || 1000);
    S.info = () => ({ id: self, role: S.role, host: S.host, peers: openPeers().map(p => ({ id: p.id, nick: p.nick, j: p.j })), links: [...S.peers.values()].map(p => p.nick + ':' + (p.pc && p.pc.connectionState) + '/' + (p.dc ? p.dc.readyState : '-')), trackers: [...tws.entries()].map(([u, w]) => u + ':' + w.readyState), stats: Object.assign({}, S.stats) });
    (async () => {
      try { key = await C.key(room); ih = await C.infoHash(room); } catch (e) { shut(1011); return; }
      if (!trackers.length) { shut(1008); return; }
      if (closed) return;   // נסגר בזמן גזירת המפתח
      for (const u of trackers) dial(u);
      timer = setInterval(() => { for (const u of trackers) dial(u); announce(); }, C.ANNOUNCE_S * 1000);
      hbT = setInterval(() => { const t = Date.now(); for (const p of [...S.peers.values()]) { if (!p.open) continue; if (t - p.rx > C.DEAD_S * 1000) gone(p); else tx(p, '{"t":"hb"}'); } }, C.HB_S * 1000);
      try { root.addEventListener('pagehide', onHide); } catch (e) { /* */ }
    })();
    return S;
  }
  root.YZP2P = { C, supported: true, socket };
})(typeof window !== 'undefined' ? window : globalThis);
