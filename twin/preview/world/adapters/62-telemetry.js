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
  const TEL_Q = q.get('tel'), LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = (LOCAL && TEL_Q && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s]*)?$/.test(TEL_Q)) ? TEL_Q : 'https://esh27-telemetry.ariel-sivkov.workers.dev/e';
  const sid = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '-' + Math.random().toString(36).slice(2, 6);
  const T = { ev: [], lastMode: null, t0: Date.now(), sent: 0 };
  window.__w27tel = T;
  const push = (k, o) => { T.ev.push(Object.assign({ t: Date.now() - T.t0, k }, o && typeof o === 'object' ? o : {})); if (T.ev.length > 600) T.ev.splice(0, T.ev.length - 600); };
  const r1 = v => Number.isFinite(v) ? Math.round(v * 10) / 10 : 0;
  function sample() {
    if (document.hidden) return;
    const G = window.G27; if (!G || !G.S) return; const S = G.S, yzw = window.YZW;
    const m = (yzw && typeof yzw.mode === 'function' && yzw.mode()) || S.mode;
    const wp = yzw && yzw.world && yzw.world.player;
    const p = ((wp && wp.pos && m !== 'walk' && m !== 'foot' && m !== 'car' && m !== 'heli') ? wp.pos : (m === 'car' ? S.car : (m === 'heli' ? S.heli : S.p))) || { x: 0, y: 0, z: 0 };
    if (m !== T.lastMode) { push('mode', { m, from: T.lastMode }); T.lastMode = m; }
    let fps = null; try { const f = G.fps(); fps = Number.isFinite(f) ? Math.round(f) : null; } catch (e) { }
    const spd = (wp && m !== 'walk' && m !== 'foot' && m !== 'car' && m !== 'heli') ? wp.speed : (m === 'car' ? (S.car && S.car.v) : (m === 'heli' ? (S.heli && S.heli.v) : S.speed));
    push('s', { m, x: r1(p.x || 0), y: r1(p.y || 0), z: r1(p.z || 0), v: r1(Math.abs(spd || 0)), fps, in: S.inside ? 1 : 0 });
  }
  function flush(beacon) {
    if (!T.ev.length) return;
    try {
      const body = JSON.stringify({ name, sid, ver: (document.querySelector('meta[name=w27-ver]') || {}).content || '', ev: T.ev.splice(0) });
      if (beacon && typeof navigator !== 'undefined' && navigator.sendBeacon) { navigator.sendBeacon(API, new Blob([body], { type: 'text/plain' })); T.sent++; return; }
      if (typeof fetch === 'function') fetch(API, { method: 'POST', body, headers: { 'content-type': 'text/plain' }, keepalive: true }).then(() => { T.sent++; }).catch(() => { });
    } catch (_) { /* ignore serialization/beacon errors */ }
  }
  window.addEventListener('error', e => { if (!e) return; push('err', { msg: String(e.message || '').slice(0, 200), src: String(e.filename || '').split('/').pop(), line: e.lineno }); });
  window.addEventListener('unhandledrejection', e => { if (!e) return; push('err', { msg: String((e.reason && e.reason.message) || e.reason || '').slice(0, 200) }); });
  document.addEventListener('visibilitychange', () => { push(document.hidden ? 'hide' : 'show'); if (document.hidden) flush(true); });
  const sampleIv = setInterval(sample, 2000), flushIv = setInterval(() => { if (!document.hidden) flush(false); }, 15000);
  window.addEventListener('pagehide', () => { clearInterval(sampleIv); clearInterval(flushIv); flush(true); });
  push('start', { w: typeof innerWidth === 'number' ? innerWidth : 0, h: typeof innerHeight === 'number' ? innerHeight : 0, dpr: typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, touch: 'ontouchstart' in window ? 1 : 0 });
  const tag = () => { if (document.getElementById('w27tel')) return; const d = document.createElement('div'); d.id = 'w27tel'; d.textContent = '🧪 בדיקה: ' + name;
    d.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:9999;font:12px sans-serif;background:#0008;color:#fff;padding:2px 6px;border-radius:8px;pointer-events:none'; document.body.appendChild(d); };
  if (document.body) tag(); else addEventListener('DOMContentLoaded', tag);
})();
