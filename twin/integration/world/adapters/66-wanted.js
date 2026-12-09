/* 66-wanted.js – מערכת "מבוקש" (0–5 כוכבים), בהשראת earth1926 PoliceWantedSystem.cs. בלי אלימות: רק כוכבים, הודעה קצרה ותג קטן.
 * כמו במקור: עבירה מוסיפה "חום" (heat), 100 חום = כוכב, החום דועך עם הזמן. הבדלים מכוונים:
 *  • כוכבים = עיגול למעלה (כל תאונה מראה לפחות כוכב אחד), לא עיגול למטה כמו במקור (שם תאונה קטנה לא הייתה נראית).
 *  • דעיכה מתחילה 20 ש' אחרי העבירה האחרונה ("לא נראה") – במקור: כשאין ניידות; אצלנו אין ניידות, אז לפי זמן. ברגל דועך פי 2.
 *  • עבירה חוזרת תוך 30 ש' = פי 1.5 (שרשרת). אין ניידות ואין מרדף בשלב הזה.
 * העבירה שכבר קיימת במשחק: תאונה – רכב השחקן פוגע ברכב מעל ~11 קמ"ש (adapters/50-life-lite.js מסמן c.crash = 10). המודול רק מזהה את הסימון; לא משנה קוד קיים.
 * מודולים אחרים יכולים לדווח: YZW.bus.emit('offense', {heat, reason}) או YZWanted.add(heat, reason). ?wanted=0 מכבה.
 */
(function (root) {
  'use strict';
  const safeNum = v => { if (typeof v === 'symbol') return NaN; try { return Number(v); } catch (_) { return NaN; } };
  const safeStr = v => { if (typeof v === 'string') return v; if (v == null || typeof v === 'symbol') return ''; try { return String(v); } catch (_) { return ''; } };
  // ---------------------------------------------------------------- לוגיקה טהורה (נבדקת ב-node: tools/test-mp.js)
  const core = {
    PER_STAR: 100, MAX: 5, COOLDOWN: 20, DECAY: 2.5, FOOT_MULT: 2, CHAIN_WIN: 30, CHAIN_MULT: 1.5,
    create() { return { heat: 0, level: 0, since: 1e9, t: 0, lastOff: -1e9, count: 0 }; },
    levelOf(heat) { const h = safeNum(heat); if (!Number.isFinite(h) || h <= 0) return 0; return Math.max(0, Math.min(core.MAX, Math.ceil(h / core.PER_STAR - 1e-9))); },
    crashHeat(kmh) { const k = Number.isFinite(kmh) ? Math.max(11, Math.min(200, kmh)) : 11; return Math.round(60 + k * 0.8); },   // 11 קמ"ש → 69 (כוכב 1), 50 → 100, 100 → 140 (2)
    add(w, amount, reason) {
      if (!w || typeof w !== 'object') return { from: 0, to: 0 };
      if (!Number.isFinite(w.heat) || w.heat < 0) w.heat = 0;
      if (!Number.isFinite(w.t)) w.t = 0;
      if (!Number.isFinite(w.since) || w.since < 0) w.since = 1e9;
      if (!Number.isFinite(w.lastOff)) w.lastOff = -1e9;
      if (!Number.isFinite(w.count) || w.count < 0) w.count = 0;
      w.level = core.levelOf(w.heat);
      let amt = safeNum(amount);
      if (!Number.isFinite(amt) || !(amt > 0)) return { from: w.level, to: w.level };
      if (w.t - w.lastOff < core.CHAIN_WIN) amt *= core.CHAIN_MULT;
      const from = w.level; w.heat = Math.min(w.heat + amt, core.PER_STAR * core.MAX); w.since = 0; w.lastOff = w.t; w.count++; w.reason = safeStr(reason);
      w.level = core.levelOf(w.heat); return { from, to: w.level };
    },
    tick(w, dt, onFoot) {
      if (!w || typeof w !== 'object') return { from: 0, to: 0 };
      if (!Number.isFinite(w.heat) || w.heat < 0) w.heat = 0;
      if (!Number.isFinite(w.t)) w.t = 0;
      if (!Number.isFinite(w.since) || w.since < 0) w.since = 1e9;
      if (!Number.isFinite(w.lastOff)) w.lastOff = -1e9;
      if (!Number.isFinite(w.count) || w.count < 0) w.count = 0;
      w.level = core.levelOf(w.heat);
      if (!Number.isFinite(dt) || dt <= 0) return { from: w.level, to: w.level };
      w.t += dt; w.since += dt; const from = w.level;
      if (w.heat > 0 && w.since > core.COOLDOWN) { const e = Math.min(dt, w.since - core.COOLDOWN); w.heat = Math.max(0, w.heat - core.DECAY * (onFoot ? core.FOOT_MULT : 1) * e); w.level = core.levelOf(w.heat); }   // רק החלק שאחרי ההמתנה
      return { from, to: w.level };
    },
    stars(n) { const v = safeNum(n); const k = Number.isFinite(v) ? Math.max(0, Math.min(core.MAX, Math.floor(v))) : 0; return '★'.repeat(k) + '☆'.repeat(core.MAX - k); },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  if (!root || !root.YZW || typeof root.YZW.register !== 'function' || typeof location === 'undefined') return;
  let wantedSearch = '';
  try { wantedSearch = typeof location.search === 'string' ? location.search : ''; } catch (_) { wantedSearch = ''; }
  if (/[?&]wanted=0\b/.test(wantedSearch)) return;

  const st = core.create(), prev = new WeakMap();
  const WD = { core, st, el: null, active: false, gen: 0, level: () => st.level, add: null, offenses: [] };
  try { root.YZWanted = WD; } catch (_) {}
  function show(flash) {
    try {
      const el = WD.el; if (!el) return;
      if (!st.level) { el.hidden = true; return; }
      el.hidden = false; el.textContent = '🚨 ' + core.stars(st.level); if (typeof el.setAttribute === 'function') el.setAttribute('aria-label', 'מבוקש: ' + st.level + ' כוכבים');
      if (flash && el.classList) { el.classList.remove('fl'); void el.offsetWidth; el.classList.add('fl'); }
    } catch (_) {}
  }
  function offense(heat, reason) {
    if (!WD.active) return;
    if (!Number.isFinite(heat) || !(heat > 0)) return;
    const cleanReason = safeStr(reason).slice(0, 60);
    const h0 = st.heat, r = core.add(st, heat, cleanReason); WD.offenses.push({ t: Math.round(st.t * 10) / 10, heat: Math.round(st.heat - h0), reason: cleanReason, level: st.level }); if (WD.offenses.length > 50) WD.offenses.shift();   // heat = מה שנוסף בפועל (כולל מכפיל שרשרת ותקרה); תקרת 50 עבירות
    if (r.to > r.from) { try { if (YZW.notice) YZW.notice('🚨 מבוקש: ' + core.stars(r.to) + (cleanReason ? ' (' + cleanReason + ')' : ''), { kind: 'info', ms: 2600 }); } catch (e) { /* */ } }
    show(true); if (YZW.bus && typeof YZW.bus.emit === 'function') { try { YZW.bus.emit('wanted', { level: st.level, heat: st.heat, reason: cleanReason }); } catch (e) { /* */ } }
  }
  WD.add = (heat, reason) => { const h = safeNum(heat); offense(Number.isFinite(h) ? h : 0, reason); };
  const spec = {
    id: 'wanted', name: 'מבוקש (כוכבים)', dept: 'integration', order: 66,
    init(world, api) {
      spec.dispose();
      const myGen = ++WD.gen;
      WD.active = true;
      if (typeof document !== 'undefined') {
        const oldCss = document.getElementById('yzWantedCss'); if (oldCss) oldCss.remove();
        const oldEl = document.getElementById('yzWanted'); if (oldEl) oldEl.remove();
        const css = document.createElement('style'); css.id = 'yzWantedCss';
        css.textContent = '#yzWanted{position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 206px);z-index:11;font:13px system-ui,sans-serif;letter-spacing:1px;background:rgba(12,20,32,.78);border:1px solid #f2b84b;border-radius:9px;padding:1px 7px;color:#f6cf7f;pointer-events:none}body[data-yz-mode=dev] #yzWanted{top:calc(env(safe-area-inset-top) + 224px)}@media (max-height:520px){#yzWanted,body[data-yz-mode=dev] #yzWanted{top:calc(env(safe-area-inset-top) + 186px)}}body[data-yz-mode=globe] #yzWanted{display:none}body.yz-map-open #yzWanted,body.yz-cmp #yzWanted,body.inside #yzWanted,body.yz-ovl #yzWanted,body.yz-clean #yzWanted,body.yz-acct-open #yzWanted,body.yz-chess #yzWanted{display:none}#yzWanted[hidden]{display:none}#yzWanted.fl{animation:yzWfl .45s ease-in-out 3}@keyframes yzWfl{50%{background:#f2b84b;color:#1b0d03}}@media (prefers-reduced-motion:reduce){#yzWanted.fl{animation:none}}';
        if (document.head) document.head.appendChild(css);
        const el = document.createElement('div'); el.id = 'yzWanted'; el.hidden = true; el.setAttribute('role', 'status');
        if (document.body) document.body.appendChild(el);
        WD.el = el;
      }
      show(false);
      if (api && typeof api.on === 'function') api.on('offense', o => { if (myGen !== WD.gen) return; const oh = o ? safeNum(o.heat) : NaN; if (Number.isFinite(oh) && oh > 0) offense(oh, safeStr(o.reason).slice(0, 40)); });
    },
    update(dt, world) {
      try {
        if (!world || !world.player) return;
        // זיהוי תאונה: life-lite מסמן c.crash = 10 ברגע הפגיעה ואז סופר לאחור
        let cars = null;
        try { const L = root.YZTraffic; cars = L && L.cars; } catch (_) { cars = null; }
        if (cars && typeof cars[Symbol.iterator] === 'function') for (const c of cars) { if (!c || typeof c !== 'object') continue; const crN = safeNum(c.crash), cr = Number.isFinite(crN) ? crN : 0, p = prev.get(c) || 0;
          if (cr > 9 && cr > p + 0.5) { const S = world.G27 && world.G27.S, v = (S && S.car && Number.isFinite(S.car.v)) ? S.car.v : 0, kmh = Math.abs(v) / 0.25 * 3.6;   // life-lite הכפיל את המהירות ב-−0.25 ברגע הפגיעה
            offense(core.crashHeat(kmh), 'תאונה ' + Math.round(Math.max(11, Math.min(200, kmh))) + ' קמ"ש'); }
          prev.set(c, cr); }
        const m = world.player.mode, r = core.tick(st, dt, m === 'walk' || m === 'jetpack');
        if (r.to !== r.from) { show(false); if (YZW.bus && typeof YZW.bus.emit === 'function') { try { YZW.bus.emit('wanted', { level: st.level, heat: st.heat }); } catch (e) { /* */ } } if (r.to === 0) { try { YZW.notice('✓ כבר לא מבוקש', { kind: 'info', ms: 1800 }); } catch (e) { /* */ } } }
      } catch (_) {}
    },
    hudPanels: [{ id: 'wanted', render(el) { try { if (!el || (!st.level && !st.count)) return; el.innerHTML = '🚨 מבוקש ' + core.stars(st.level) + ' <small>חום ' + Math.round(st.heat) + ' · עבירות ' + st.count + (st.heat > 0 ? ' · דעיכה ' + (st.since > core.COOLDOWN ? 'פעילה' : 'בעוד ' + Math.ceil(core.COOLDOWN - st.since) + ' ש׳') : '') + '</small>'; } catch (_) {} } }],
    dispose() {
      WD.gen++; WD.active = false;
      if (WD.el) { try { WD.el.remove(); } catch (_) {} WD.el = null; }
      if (typeof document !== 'undefined') { try { const c = document.getElementById('yzWantedCss'); if (c) c.remove(); } catch (_) {} }
    },
  };
  try { root.YZW.register(spec); } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
