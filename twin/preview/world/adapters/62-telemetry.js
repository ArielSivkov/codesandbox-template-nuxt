/* יומן בדיקה לבודקים: פועל רק בקישור עם ?p=<שם> (למשל ?p=שון) – הבודק יודע שהוא בבדיקה (תג 🧪 על המסך).
 * כל 2 ש': מצב (רגלי/רכב/מסוק…), מיקום מקומי, גובה, מהירות, FPS, בתוך בניין. אירועים: החלפת מצב, שגיאות JS, יציאה/חזרה לדף.
 * נשלח כל 15 ש' ובסגירה לשרת esh27-telemetry (קלאודפלייר KV, נמחק אחרי 90 יום). ?tel=<כתובת> מחליף שרת – רק ב-localhost ורק לשרת מקומי (לבדיקות).
 */
(function () {
  'use strict';
  if (typeof location === 'undefined' || typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__w27tel) return;
  let q;
  try { q = new URLSearchParams(location.search); } catch (_) { return; }
  const name = (q.get('p') || '').trim().slice(0, 40);
  if (!name) return;
  // אבטחה (בדיקת מעבדת הפנים, אותה משפחה כמו C2): ?tel= מתקבל רק בפיתוח מקומי – אחרת קישור זדוני היה שולח שם, מיקום ושגיאות לשרת זר
  let host = ''; try { host = location.hostname || ''; } catch (_) {}
  const TEL_Q = q.get('tel'), LOCAL = /^(localhost|127\.0\.0\.1)$/.test(host);
  const API = (LOCAL && TEL_Q && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s]*)?$/.test(TEL_Q)) ? TEL_Q : 'https://esh27-telemetry.ariel-sivkov.workers.dev/e';
  const sid = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '-' + Math.random().toString(36).slice(2, 6);
  const T = { ev: [], lastMode: null, t0: Date.now(), sent: 0 };
  try { window.__w27tel = T; } catch (_) {}
  const push = (k, o) => { T.ev.push(Object.assign({ t: Date.now() - T.t0, k }, o && typeof o === 'object' ? o : {})); if (T.ev.length > 600) T.ev.splice(0, T.ev.length - 600); };
  const safeStr = v => { if (v == null || typeof v === 'symbol') return ''; try { return String(v); } catch (_) { return ''; } };
  const safeNum = v => { if (typeof v === 'symbol') return 0; const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r1 = v => Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
  function sample() {
    if (document.hidden) return;
    const G = window.G27; if (!G || !G.S) return; const S = G.S, yzw = window.YZW;
    let m = S.mode;
    try { if (yzw && typeof yzw.mode === 'function') m = yzw.mode() || S.mode; } catch (_) {}
    const wp = yzw && yzw.world && yzw.world.player;
    const p = ((wp && wp.pos && m !== 'walk' && m !== 'foot' && m !== 'car' && m !== 'heli') ? wp.pos : (m === 'car' ? S.car : (m === 'heli' ? S.heli : S.p))) || { x: 0, y: 0, z: 0 };
    if (m !== T.lastMode) { push('mode', { m, from: T.lastMode }); T.lastMode = m; }
    let fps = null; try { const f = G.fps(); fps = Number.isFinite(f) ? Math.round(f) : null; } catch (e) { }
    const spd = (wp && m !== 'walk' && m !== 'foot' && m !== 'car' && m !== 'heli') ? wp.speed : (m === 'car' ? (S.car && S.car.v) : (m === 'heli' ? (S.heli && S.heli.v) : S.speed));
    push('s', { m, x: r1(safeNum(p.x)), y: r1(safeNum(p.y)), z: r1(safeNum(p.z)), v: r1(Math.abs(safeNum(spd))), fps, in: S.inside ? 1 : 0 });
  }
  function flush(beacon) {
    if (!T.ev.length) return;
    try {
      const body = JSON.stringify({ name, sid, ver: (document.querySelector('meta[name=w27-ver]') || {}).content || '', ev: T.ev.splice(0) });
      if (beacon && typeof navigator !== 'undefined' && navigator.sendBeacon) { navigator.sendBeacon(API, new Blob([body], { type: 'text/plain' })); T.sent++; return; }
      if (typeof fetch === 'function') fetch(API, { method: 'POST', body, headers: { 'content-type': 'text/plain' }, keepalive: true }).then(() => { T.sent++; }).catch(() => { });
    } catch (_) { /* ignore serialization/beacon errors */ }
  }
  const onErr = e => { if (!e) return; let msg = '', src = '', line; try { msg = safeStr(e.message).slice(0, 200); } catch (_) {} try { src = safeStr(e.filename).split('/').pop(); } catch (_) {} try { line = e.lineno; } catch (_) {} push('err', { msg, src, line }); };
  const onRej = e => { if (!e) return; let msg = ''; try { const r = e.reason; msg = safeStr((r && r.message) || r).slice(0, 200); } catch (_) {} push('err', { msg }); };
  const onVis = () => { push(document.hidden ? 'hide' : 'show'); if (document.hidden) flush(true); };
  window.addEventListener('error', onErr);
  window.addEventListener('unhandledrejection', onRej);
  document.addEventListener('visibilitychange', onVis);
  const sampleIv = setInterval(sample, 2000), flushIv = setInterval(() => { if (!document.hidden) flush(false); }, 15000);
  window.addEventListener('pagehide', () => {
    try { clearInterval(sampleIv); } catch (_) {}
    try { clearInterval(flushIv); } catch (_) {}
    try { window.removeEventListener('error', onErr); } catch (_) {}
    try { window.removeEventListener('unhandledrejection', onRej); } catch (_) {}
    try { document.removeEventListener('visibilitychange', onVis); } catch (_) {}
    flush(true);
    try { window.__w27tel = null; } catch (_) {}
  });
  push('start', { w: typeof innerWidth === 'number' ? innerWidth : 0, h: typeof innerHeight === 'number' ? innerHeight : 0, dpr: typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, touch: 'ontouchstart' in window ? 1 : 0 });
  const tag = () => { if (document.getElementById('w27tel')) return; const d = document.createElement('div'); d.id = 'w27tel'; d.textContent = '🧪 בדיקה: ' + name;
    d.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:9999;font:12px sans-serif;background:#0008;color:#fff;padding:2px 6px;border-radius:8px;pointer-events:none'; document.body.appendChild(d); };
  if (document.body) tag(); else addEventListener('DOMContentLoaded', tag);
})();
