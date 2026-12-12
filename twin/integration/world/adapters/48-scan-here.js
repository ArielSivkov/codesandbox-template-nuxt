/* 48-scan-here.js – כפתור "📷 סרוק כאן" בגרסת הטלפון של העולם (ענף claude/scan-public).
 * לחיצה פותחת את סורק השטח (scan.esh27.com) בלשונית חדשה עם המיקום והכיוון הנוכחיים בעולם כרמז בלבד:
 *   https://scan.esh27.com/?at=<E>,<N>&hd=<מעלות>      (E,N = ITM אמיתי במטרים, hd = כיוון מצפון עם כיוון השעון)
 * הסורק קורא את הרמז, שומר אותו ב-meta.hint של הצילום ולא משתמש בו לחישוב מיקום (ה-GPS של הטלפון הוא המקור).
 * מופיע רק במכשיר מגע. ?scanhere=0 מכבה. לא נוגע ב-world.js ולא ב-adapters אחרים.
 * מיקום: סצנה → toITM (מסגרת דגימה) + sampleOffset = ITM אמיתי (כמו ב-64-map.js). כיוון: מקרינים וקטור הליכה דרך toITM ולוקחים atan2(dE, dN),
 * כדי לא להסתמך על כיוון הצירים של הסצנה.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof YZW === 'undefined' || !YZW) return;
  var search = ''; try { search = String(location.search || ''); } catch (_) {}
  if (/[?&]scanhere=0\b/.test(search)) return;
  var SCAN_ORIGIN = 'https://scan.esh27.com/';
  var W = null, btn = null, onClick = null;

  function isTouch() {
    try { if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; } catch (_) {}
    return (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
  }
  function normDeg(d) { return Math.round((((d % 360) + 360) % 360) * 10) / 10; }
  function buildScanUrl(e, n, hd) {
    var q = [];
    if (isFinite(e) && isFinite(n)) q.push('at=' + Math.round(e) + ',' + Math.round(n));
    if (isFinite(hd)) q.push('hd=' + normDeg(hd));
    return SCAN_ORIGIN + (q.length ? '?' + q.join('&') : '');
  }
  function currentPose() {
    var out = { e: NaN, n: NaN, hd: NaN };
    try {
      var c = W && W.coords, p = W && W.player && W.player.pos;
      if (!c || typeof c.toITM !== 'function' || !p) return out;
      var o = c.sampleOffset || { dE: 0, dN: 0 };
      var s = c.toITM(p.x, p.z);
      if (!s || !isFinite(s.E) || !isFinite(s.N)) return out;
      out.e = s.E + o.dE; out.n = s.N + o.dN;
      var G = W.G27, S = G && G.S;
      var h = S ? (S.mode === 'car' && S.car ? S.car.h : S.mode === 'heli' && S.heli ? S.heli.h : S.heading) : (W.player && W.player.heading);
      if (isFinite(h)) {
        var a = c.toITM(p.x + Math.sin(h) * 10, p.z + Math.cos(h) * 10);
        if (a && isFinite(a.E) && isFinite(a.N)) out.hd = Math.atan2(a.E - s.E, a.N - s.N) * 180 / Math.PI;
      }
    } catch (_) {}
    return out;
  }
  function open() {
    var pose = currentPose();
    var href = buildScanUrl(pose.e, pose.n, pose.hd);
    try { window.open(href, '_blank', 'noopener'); } catch (_) { location.href = href; }
  }
  function mount() {
    if (btn || !isTouch()) return;
    btn = document.createElement('button');
    btn.id = 'yzScanHere';
    btn.type = 'button';
    btn.textContent = '📷 סרוק כאן';
    btn.setAttribute('aria-label', 'פתיחת סורק השטח במיקום הנוכחי');
    btn.style.cssText = 'position:fixed;z-index:30;left:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 118px);padding:7px 11px;font:600 13px system-ui,-apple-system,"Segoe UI",Arial,sans-serif;direction:rtl;color:#fff;background:rgba(15,18,20,.62);border:1px solid rgba(255,255,255,.28);border-radius:18px;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);touch-action:manipulation';
    onClick = open;
    btn.addEventListener('click', onClick);
    document.body.appendChild(btn);
  }
  function unmount() {
    if (btn) { try { btn.removeEventListener('click', onClick); btn.remove(); } catch (_) {} }
    btn = null; onClick = null;
  }
  var def = {
    id: 'scan-here', name: 'כפתור "סרוק כאן" (פותח את סורק השטח במיקום הנוכחי)', dept: 'integration', order: 48,
    init: function (world) { unmount(); W = world; mount(); },
    dispose: function () { unmount(); W = null; }
  };
  try { window.YZScanHere = { buildScanUrl: buildScanUrl, currentPose: currentPose }; } catch (_) {}
  try { if (typeof YZW.register === 'function') YZW.register(def); } catch (_) {}
})();
