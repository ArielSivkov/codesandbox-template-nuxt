/* מחלקת הדמויות · dialogue.js — שיח כנתונים (עצי JSON), בדיקת תקינות, מריץ, וחיבור אופציונלי למודל שפה.
   ברירת מחדל: לא מקוון לגמרי. מודל השפה רק אם הוגדרה כתובת (endpoint) – ואז עם הגבלת קצב, זמן קצוב, ונפילה חזרה לעץ. */
(function (root, factory) { const D = factory(); if (typeof module === 'object' && module.exports) module.exports = D; else if (root) { try { root.NPCDialogue = D; } catch (_) {} } })(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
'use strict';
const D = {};
const hasOwn = (o, k) => !!o && typeof k !== 'symbol' && Object.prototype.hasOwnProperty.call(o, k);
const safeStr = v => (v == null || typeof v === 'symbol') ? '' : String(v);

/** בדיקת עץ: כל הצמתים נגישים מההתחלה, אין מבוי סתום (מכל צומת אפשר להגיע לסיום), כל יעד קיים, יש טקסט לכל צומת ולכל אפשרות.
    אפשרויות עם cond נספרות כנגישות (לא מניחים מה התנאי), אבל צומת שכל האפשרויות שלו מותנות – חייב שתהיה לו לפחות אחת בלי תנאי. */
D.validate = function (tree) {
  const errors = [], nodes = (tree && tree.nodes && typeof tree.nodes === 'object') ? tree.nodes : {};
  if (!tree || !tree.id) errors.push('חסר id לעץ');
  const start = tree && tree.start;
  if (!start || !hasOwn(nodes, start)) errors.push('צומת ההתחלה חסר: ' + safeStr(start));
  const ids = Object.keys(nodes);
  for (const id of ids) {
    const n = nodes[id];
    if (!n || !n.text || !safeStr(n.text).trim()) errors.push(`צומת ${id}: בלי טקסט`);
    if (!n || !Array.isArray(n.options) || !n.options.length) { errors.push(`צומת ${id}: בלי אפשרויות (מבוי סתום)`); continue; }
    const validOpts = n.options.filter(o => o && typeof o === 'object');
    if (!validOpts.length) { errors.push(`צומת ${id}: בלי אפשרויות (מבוי סתום)`); continue; }
    if (!validOpts.some(o => !o.cond)) errors.push(`צומת ${id}: כל האפשרויות מותנות – עלול להיתקע`);
    n.options.forEach((o, i) => {
      if (!o || typeof o !== 'object') { errors.push(`צומת ${id} אפשרות ${i}: ריקה`); return; }
      if (!o.text || !safeStr(o.text).trim()) errors.push(`צומת ${id} אפשרות ${i}: בלי טקסט`);
      if (o.end) return;
      if (!o.next) errors.push(`צומת ${id} אפשרות ${i}: בלי next ובלי end`);
      else if (!hasOwn(nodes, o.next)) errors.push(`צומת ${id} אפשרות ${i}: יעד לא קיים ${safeStr(o.next)}`);
      if (o.action && !['link', 'pre', 'llm', 'mark'].includes(o.action.type)) errors.push(`צומת ${id} אפשרות ${i}: פעולה לא מוכרת ${safeStr(o.action.type)}`);
    });
  }
  // נגישות מההתחלה
  const seen = new Set(); const st = start && hasOwn(nodes, start) ? [start] : [];
  while (st.length) { const id = st.pop(); if (seen.has(id) || !hasOwn(nodes, id)) continue; seen.add(id); for (const o of (nodes[id] && Array.isArray(nodes[id].options) ? nodes[id].options : [])) if (o && o.next && hasOwn(nodes, o.next)) st.push(o.next); }
  const unreachable = ids.filter(id => !seen.has(id));
  for (const u of unreachable) errors.push('צומת לא נגיש: ' + u);
  // מבוי סתום: צמתים שאין מהם דרך לסיום (רק דרך אפשרויות לא מותנות או מותנות – כל קשת נחשבת)
  const canEnd = new Set(); let changed = true;
  while (changed) { changed = false; for (const id of ids) { if (canEnd.has(id)) continue; const n = nodes[id]; if ((n && Array.isArray(n.options) ? n.options : []).some(o => o && (o.end || (o.next && canEnd.has(o.next))))) { canEnd.add(id); changed = true; } } }
  const deadEnds = ids.filter(id => !canEnd.has(id));
  for (const d of deadEnds) errors.push('אין דרך לסיים מצומת: ' + d);
  return { ok: errors.length === 0, errors, unreachable, deadEnds, nodes: ids.length };
};

/** מילוי תבניות: {greet} {street} {name} {building} וכו' */
D.fill = (s, ctx) => safeStr(s).replace(/\{(\w+)\}/g, (m, k) => hasOwn(ctx, k) && ctx[k] != null && typeof ctx[k] !== 'symbol' ? String(ctx[k]) : m);
D.greeting = function (clock, shabbatPhase) {
  if (shabbatPhase === 'shabbat') return 'שבת שלום';
  if (shabbatPhase === 'motzash') return 'שבוע טוב';
  const h = clock && Number.isFinite(clock.min) ? (((clock.min % 1440) + 1440) % 1440) / 60 : 12;
  return h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : 'ערב טוב';
};
const condOK = (c, ctx) => { if (typeof c !== 'string' || !c) return true; const neg = c[0] === '!', k = neg ? c.slice(1) : c; const v = !!(ctx && hasOwn(ctx.flags, k) && ctx.flags[k]); return neg ? !v : v; };

/** מריץ שיח: node() → {text, options:[{i,text}]}, choose(i) → {end, action} */
D.Runner = function (tree, ctx) {
  const nodes = (tree && tree.nodes && typeof tree.nodes === 'object') ? tree.nodes : {};
  let cur = tree && tree.start; const hist = [];
  const r = {
    tree, ctx,
    node() {
      const n = hasOwn(nodes, cur) ? nodes[cur] : null;
      if (!n) return { id: cur, text: '', options: [] };
      const opts = (Array.isArray(n.options) ? n.options : []).map((o, i) => ({ i, o })).filter(x => x.o && typeof x.o === 'object' && condOK(x.o.cond, ctx));
      let text;
      if (Array.isArray(n.text)) {
        const rv = ctx && ctx.rand != null && Number.isFinite(ctx.rand) ? ctx.rand : Math.random();
        const clamped = Math.max(0, Math.min(0.9999999, rv));
        text = n.text.length ? n.text[Math.floor(clamped * n.text.length)] : '';
      } else text = n.text || '';
      return { id: cur, text: D.fill(text, ctx), options: opts.map(x => ({ i: x.i, text: D.fill(x.o.text, ctx), action: x.o.action || null })) };
    },
    choose(i) {
      const n = hasOwn(nodes, cur) ? nodes[cur] : null;
      const o = n && Array.isArray(n.options) && Number.isInteger(i) && i >= 0 && i < n.options.length ? n.options[i] : null;
      if (!o || typeof o !== 'object') return { end: true };
      hist.push([cur, i]);
      if (o.end || !o.next || !hasOwn(nodes, o.next)) return { end: true, action: o.action || null };
      cur = o.next;
      return { end: false, action: o.action || null };
    },
    history: hist, get current() { return cur; },
  };
  return r;
};

/** חיבור אופציונלי למודל שפה (ממשק בלבד). לא נשלחים נתונים אישיים; רק תפקיד הדמות, הקשר המשחק והשאלה.
    endpoint: לדוגמה Cloudflare Worker (worker/llm-proxy.js) מאחורי הגבלת קצב. */
D.LLMHook = function (cfg) {
  const c = Object.assign({ endpoint: null, perMinute: 4, perSession: 30, timeoutMs: 7000, maxChars: 300 }, (cfg && typeof cfg === 'object') ? cfg : {});
  cfg = {
    endpoint: typeof c.endpoint === 'string' && c.endpoint ? c.endpoint : null,
    perMinute: (typeof c.perMinute === 'number' && Number.isFinite(c.perMinute) && c.perMinute > 0) ? c.perMinute : 4,
    perSession: (typeof c.perSession === 'number' && Number.isFinite(c.perSession) && c.perSession > 0) ? Math.floor(c.perSession) : 30,
    timeoutMs: (typeof c.timeoutMs === 'number' && Number.isFinite(c.timeoutMs) && c.timeoutMs > 0) ? c.timeoutMs : 7000,
    maxChars: (typeof c.maxChars === 'number' && Number.isFinite(c.maxChars) && c.maxChars > 0) ? Math.floor(c.maxChars) : 300,
  };
  let tokens = cfg.perMinute, last = Date.now(), used = 0;
  return {
    enabled: () => !!cfg.endpoint && (typeof navigator === 'undefined' || navigator.onLine !== false),
    remaining: () => Math.max(0, cfg.perSession - used),
    async ask(npc, question, gameCtx) {
      if (!this.enabled()) return { ok: false, reason: 'offline' };
      const now = Date.now(); tokens = Math.min(cfg.perMinute, tokens + (now - last) / 60000 * cfg.perMinute); last = now;
      if (tokens < 1 || used >= cfg.perSession) return { ok: false, reason: 'rate' };
      tokens -= 1; used++;
      const ac = typeof AbortController !== 'undefined' ? new AbortController() : null; const to = ac && setTimeout(() => ac.abort(), cfg.timeoutMs);
      try {
        const who = npc && typeof npc === 'object' ? npc : {};
        if (typeof fetch !== 'function') return { ok: false, reason: 'net' };
        const r = await fetch(cfg.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ac && ac.signal,
          body: JSON.stringify({ role: who.role || '', name: who.name || '', q: safeStr(question).slice(0, cfg.maxChars), ctx: gameCtx || {} }) });
        if (!r || !r.ok) return { ok: false, reason: 'http ' + (r ? r.status : 0) };
        const j = await r.json(); const a = safeStr(j && j.answer).slice(0, 600).trim();
        return a ? { ok: true, text: a } : { ok: false, reason: 'empty' };
      } catch (e) { return { ok: false, reason: (e && e.name === 'AbortError') ? 'timeout' : 'net' }; }
      finally { if (to) clearTimeout(to); }
    },
  };
};
return D;
});
