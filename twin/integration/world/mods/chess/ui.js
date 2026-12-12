/* ממשק עמדת השחמט: לוח דו-ממדי מעל העולם (טלפון 360×800, עברית מימין לשמאל), המנטור, מסלול האימון ומצב ההוראה.
 * החיפוש והניתוח רצים ב-Web Worker שנבנה מ-Blob (בלי בקשת רשת), כדי שהעולם לא ייתקע; בחוט הראשי רצים רק החוקים והניסוח של המנטור.
 * אין כאן שום מספר דירוג: המנטור הוא עוזר מבוסס מנוע וחוזקו לא נמדד מול שחקנים מדורגים.
 * שימוש: const ui = ESH27Chess.UI.create({ store:{get,set}, onPosition(pieces, flipped), onClose() }); ui.open(); ui.close(); ui.destroy();
 */
(function (root) {
  'use strict';
  if (!root || typeof root !== 'object') return;
  let NS = root.ESH27Chess;
  if (!NS || typeof NS !== 'object') {
    NS = {};
    try { if (!Object.isFrozen(root)) root.ESH27Chess = NS; } catch (_) {}
  }
  const GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'], VS = '︎';
  const CSS = `
#yzChess{position:fixed;z-index:40;right:0;bottom:0;width:min(430px,100vw);max-height:calc(100dvh - 44px);overflow:auto;direction:rtl;box-sizing:border-box;padding:0 8px calc(env(safe-area-inset-bottom) + 8px);
  background:rgba(16,24,36,.96);color:#eef2f7;border-top:1px solid #3a4a60;border-radius:14px 14px 0 0;font:14px/1.45 system-ui,'Segoe UI',Arial,sans-serif;touch-action:manipulation}
#yzChess *{box-sizing:border-box}
#yzChess .hd{display:flex;align-items:center;gap:8px;margin:0 -8px 6px;padding:8px 8px 4px;position:sticky;top:0;z-index:2;background:rgb(16,24,36);border-radius:14px 14px 0 0}#yzChess .hd b{flex:1;font-size:15px}
#yzChess button{font:inherit;color:inherit;background:#22324a;border:1px solid #3a4a60;border-radius:9px;padding:7px 9px;min-height:36px;cursor:pointer}
#yzChess button.on{background:#2f6fd0;border-color:#5b96f0}#yzChess button:disabled{opacity:.45}
#yzChess .tabs{display:flex;gap:6px;margin-bottom:6px}#yzChess .tabs button{flex:1}
#yzChess .bd{direction:ltr;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);width:100%;aspect-ratio:1;border:2px solid #0b111a;border-radius:6px;overflow:hidden;user-select:none}
#yzChess .sq{position:relative;border:0;border-radius:0;padding:0;min-height:0;display:flex;align-items:center;justify-content:center;font-size:min(8.6vw,36px);line-height:1}
#yzChess .sq.l{background:#e8dcc0}#yzChess .sq.d{background:#a97c50}
#yzChess .sq.sel{box-shadow:inset 0 0 0 3px #2f6fd0}#yzChess .sq.last{background-image:linear-gradient(rgba(255,230,80,.45),rgba(255,230,80,.45))}
#yzChess .sq.hint{box-shadow:inset 0 0 0 3px #19c37d}#yzChess .sq.bad{box-shadow:inset 0 0 0 3px #e5484d}
#yzChess .sq.tg::after{content:'';position:absolute;width:26%;height:26%;border-radius:50%;background:rgba(20,40,80,.45)}
#yzChess .sq .w{color:#fff;text-shadow:0 0 2px #000,0 1px 2px #000}#yzChess .sq .b{color:#151515;text-shadow:0 0 2px #fff8}
#yzChess .sq i{position:absolute;font:9px system-ui;font-style:normal;color:#0008;pointer-events:none}#yzChess .sq i.r{top:1px;left:2px}#yzChess .sq i.f{bottom:0;right:2px}
#yzChess .st{margin:6px 0 4px;font-size:13px;color:#b9c6d8;min-height:20px}
#yzChess .mn{background:#0f1826;border:1px solid #2c3b52;border-radius:10px;padding:8px;min-height:74px;margin-bottom:6px}
#yzChess .mn h4{margin:0 0 3px;font-size:14px}#yzChess .mn p{margin:2px 0}#yzChess .mut{color:#93a3b8;font-size:12px}#yzChess .wit{font-style:italic;color:#f2c879}
#yzChess .c-best h4,#yzChess .c-great h4,#yzChess .c-good h4{color:#5ad19a}#yzChess .c-inacc h4{color:#f0c14b}#yzChess .c-mistake h4{color:#f59e42}#yzChess .c-blunder h4{color:#f06a6a}
#yzChess .row{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}#yzChess .row button{flex:1 1 30%}
#yzChess select{font:inherit;color:inherit;background:#22324a;border:1px solid #3a4a60;border-radius:9px;padding:6px;min-height:36px;flex:1}
#yzChess .lv{border:1px solid #2c3b52;border-radius:10px;padding:8px;margin-bottom:6px}#yzChess .lv h4{margin:0 0 2px}#yzChess .lv .exs{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
#yzChess .lv .exs button.done{border-color:#19c37d}
#yzChess .mini{direction:ltr;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);width:128px;aspect-ratio:1;border:1px solid #0b111a;flex:none}
#yzChess .mini span{display:flex;align-items:center;justify-content:center;font-size:12px;line-height:1}#yzChess .mini .l{background:#e8dcc0}#yzChess .mini .d{background:#a97c50}
#yzChess .mini .w{color:#fff;text-shadow:0 0 2px #000}#yzChess .mini .b{color:#151515}
#yzChess .wr{display:flex;gap:8px;align-items:flex-start;margin:6px 0}
#yzChess .teach h4{margin:8px 0 2px}#yzChess .teach ul{margin:0;padding-inline-start:18px}
@media (orientation:landscape) and (max-height:500px){#yzChess{max-height:calc(100dvh - 8px);padding-bottom:6px}#yzChess .hd{padding:4px 8px 2px;margin-bottom:4px}#yzChess .tabs{margin-bottom:4px}#yzChess .tabs button,#yzChess .hd button{min-height:30px;padding:4px 8px;font-size:13px}#yzChess .bd{max-width:min(100%,calc(100dvh - 110px));margin:0 auto}#yzChess .sq{font-size:min(5.2dvh,22px)}}`;

  function create(opt) {
    opt = (opt && typeof opt === 'object') ? opt : {};
    const { ENGINE, WORKER_MAIN, LEVELS, Mentor: M, Lessons: L } = NS;
    if (typeof ENGINE !== 'function' || !Array.isArray(LEVELS) || !LEVELS.length || !M || !L) return null;
    const hasOwn = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
    const clampLevel = lv => { if (typeof lv === 'symbol') return 1; const n = +lv; return Number.isFinite(n) ? Math.min(LEVELS.length - 1, Math.max(0, n | 0)) : 1; };
    const rawStore = (opt.store && typeof opt.store.get === 'function' && typeof opt.store.set === 'function') ? opt.store : { get: (k, d) => d, set() {} };
    const store = {
      get: (k, d) => { try { return rawStore.get(k, d); } catch (_) { return d; } },
      set: (k, v) => { try { rawStore.set(k, v); } catch (_) {} }
    };
    const E = ENGINE({ ttBits: 12 }), X = ENGINE({ ttBits: 8 });
    const G = { moves: [], sans: [], level: 1, color: 0, over: '', records: [], lastEngine: null, key: 'g0', gen: 0 };
    const V = { tab: 'game', sel: -1, targets: [], hint: [], bad: [], promo: null, thinking: false, checking: 0, ex: null, exDone: false, fb: null, panel: 'fb', hintFen: '', hintStage: 0, hintA: null };
    const stats = { mentorMainMs: null, mentorWorkerMs: null, engineMs: null, worker: false, feedbacks: 0 };
    let ov = null, styleEl = null, worker = null, workerUrl = '', reqId = 0, destroyed = false;
    const pending = new Map(), timers = new Set();
    const sched = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!destroyed) fn(); }, ms); timers.add(id); return id; };
    const $ = s => ov && ov.querySelector(s);
    const ltr = s => String(s).replace(/[A-Za-z][A-Za-z0-9+#=!?-]*/g, m => '\u2066' + m + '\u2069');   // סימון מהלך (Qg8+) נשאר משמאל לימין בתוך שורה עברית
    const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = tag === 'p' || tag === 'h4' || tag === 'li' ? ltr(txt) : txt; return e; };

    // ------------------------------------------------------------ Worker
    function mkWorker() {
      try {
        const src = '(' + WORKER_MAIN.toString() + ')((' + ENGINE.toString() + ')({ttBits:18}),' + M.ANALYSE.toString() + ');';
        workerUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        worker = new Worker(workerUrl); stats.worker = true;
        worker.onmessage = ev => { if (destroyed) return; const d = ev.data || {}, cb = pending.get(d.id); if (cb && d.done) { pending.delete(d.id); cb(d); } };
        worker.onerror = e => { console.warn('[chess] worker', e && e.message); stats.worker = false; worker = null; if (workerUrl) { try { URL.revokeObjectURL(workerUrl); } catch (_) {} workerUrl = ''; } for (const [id, cb] of pending) { pending.delete(id); if (!destroyed) cb({ id, done: true, error: 'worker' }); } };
      } catch (e) { console.warn('[chess] no worker', e); worker = null; stats.worker = false; }
    }
    let FB = null;   // גיבוי בלי Worker: אותו קוד בחוט הראשי (העולם עלול להיתקע לרגע; קורה רק אם הדפדפן חוסם Worker)
    function request(msg, cb) {
      if (destroyed) return;
      const id = ++reqId; msg.id = id;
      if (worker) {
        pending.set(id, cb);
        try { worker.postMessage(msg); return; }
        catch (e) { pending.delete(id); try { cb({ id, done: true, error: String(e) }); } catch (_) {} return; }
      }
      sched(() => { try {
        FB = FB || ENGINE({ ttBits: 16 }); FB.setFen(msg.start || FB.START); for (const u of msg.moves || []) { const m = FB.uciToMove(u); if (!m) break; FB.make(m); }
        if (msg.type === 'analyse') { const t0 = Date.now(), a = M.ANALYSE(FB, msg.played, msg.depth); a.ms = Date.now() - t0; cb({ id, done: true, analysis: a }); }
        else { const r = FB.think(msg.opt || {}); cb({ id, done: true, move: r.move ? FB.moveToUci(r.move) : '', score: r.score, ms: r.ms }); }
      } catch (e) { cb({ id, done: true, error: String(e) }); } }, 30);
    }

    // ------------------------------------------------------------ מצב משחק
    function replay() { E.setFen(E.START); G.sans = []; for (const u of G.moves) { const m = E.uciToMove(u); if (!m) break; G.sans.push(E.san(m)); E.make(m); } }
    function save() { store.set('game', { moves: G.moves, level: G.level, color: G.color, records: G.records, over: G.over === 'resign' ? 'resign' : '' }); }
    function load() {
      const o = store.get('game', null); if (o && typeof o === 'object' && Array.isArray(o.moves)) { G.moves = o.moves.filter(u => typeof u === 'string'); G.level = Number.isFinite(+o.level) ? clampLevel(o.level) : 1; G.color = o.color ? 1 : 0; G.records = Array.isArray(o.records) ? o.records.filter(r => r && typeof r === 'object') : []; G.over = (typeof o.over === 'string' && hasOwn(OVER, o.over)) ? o.over : ''; }
      replay(); G.moves.length = G.sans.length; G.key = 'g' + Date.now(); if (!G.over) checkOver(true);
    }
    const OVER = { mate: 'מט', stalemate: 'פט – תיקו', fifty: 'תיקו (50 מהלכים)', threefold: 'תיקו (חזרה משולשת)', material: 'תיקו (אין חומר למט)', resign: 'נכנעת' };
    function checkOver(quiet) { const st = E.status(); if (st !== 'play') { G.over = st; if (!quiet) { V.panel = 'sum'; } } return G.over; }
    function pieces() { const out = []; for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const pc = E.piece(r * 16 + f); if (pc) out.push({ f, r, t: pc & 7, c: pc >> 3 }); } return out; }
    function changed() { try { opt.onPosition && opt.onPosition(pieces(), flipped()); } catch (e) { console.warn('[chess] onPosition', e); } }
    function apply(uci) { const m = E.uciToMove(uci); if (!m) return false; G.sans.push(E.san(m)); E.make(m); G.moves.push(uci); return true; }

    function engineMove() {
      if (destroyed || G.over || E.side === G.color) return;
      G.level = clampLevel(G.level);
      const lv = LEVELS[G.level] || LEVELS[0], gen = G.gen; V.thinking = true; render();
      request({ start: E.START, moves: G.moves.slice(), opt: { time: lv.time, maxDepth: lv.maxDepth, noise: lv.noise }, gameKey: G.key }, d => {
        if (destroyed || gen !== G.gen) return; V.thinking = false;
        if (d.error || !d.move) { V.fb = { title: 'המנוע לא הצליח לחשב מהלך', lines: [String(d.error || '')], cat: '' }; render(); return; }
        const fen = E.getFen(); if (!apply(d.move)) { render(); return; }
        G.lastEngine = { fen, uci: d.move, score: d.score }; stats.engineMs = d.ms; V.hint = [];
        checkOver(); save(); changed(); render();
      });
    }
    function playerMove(uci) { V.resume = false;
      const fen = E.getFen(), before = G.moves.slice(), ply = before.length, gen = G.gen;
      if (!apply(uci)) return; V.sel = -1; V.targets = []; V.hint = []; V.bad = []; V.promo = null; V.panel = 'fb'; V.hintStage = 0;
      V.checking++; V.fb = null; checkOver(); save(); changed(); render();
      // שיחקת את המהלך שהרמז הציע? משתמשים באותו ניתוח (שלא יצא שהמנטור "מעדיף" פתאום מהלך אחר בחיפוש חוזר)
      const reuse = V.hintFen === fen && V.hintA && V.hintA.best === uci ? { analysis: Object.assign({}, V.hintA, { played: uci, playedScore: V.hintA.bestScore, error: undefined, ms: 0 }) } : null;
      (reuse ? (m, cb) => sched(() => cb(reuse), 0) : request)({ type: 'analyse', start: E.START, moves: before, played: uci, depth: M.DEPTH, gameKey: G.key }, d => {
        V.checking--; if (destroyed || gen !== G.gen) { render(); return; }
        if (d.error || !d.analysis || d.analysis.error) { V.fb = { title: 'המנטור לא הצליח לנתח את המהלך', lines: [], cat: '' }; render(); return; }
        const t0 = performance.now(), fb = M.explain(X, fen, d.analysis, V.wit || (V.wit = {})); stats.mentorMainMs = performance.now() - t0; stats.mentorWorkerMs = d.analysis.ms; stats.feedbacks++;
        G.records = G.records.filter(r => r.ply !== ply);
        G.records.push({ ply, moveNo: (ply >> 1) + 1, fen, played: uci, playedSan: fb.playedSan, best: fb.best, bestSan: fb.bestSan, cat: fb.cat, loss: fb.loss, principle: fb.principle, why: fb.lines[0] || '' });
        V.fb = fb; V.bad = fb.hl || []; save(); render();
      });
      engineMove();
    }
    function newGame(level, color) {
      V.resume = false; G.gen++; V.thinking = false; G.moves = []; G.sans = []; G.records = []; G.over = ''; G.lastEngine = null; G.key = 'g' + Date.now();
      if (level != null) G.level = clampLevel(level); if (color != null) G.color = color ? 1 : 0;
      E.setFen(E.START); V.sel = -1; V.targets = []; V.hint = []; V.bad = []; V.fb = null; V.panel = 'fb'; V.hintStage = 0;
      if (worker) worker.postMessage({ type: 'new' });
      save(); changed(); render(); engineMove();
    }
    function takeBack() {
      if (!G.moves.length) return; G.gen++; V.thinking = false; G.over = '';
      let n = E.side === G.color ? 2 : 1; if (G.moves.length < n) n = G.moves.length;
      G.moves.length -= n; replay(); G.records = G.records.filter(r => r.ply < G.moves.length); G.lastEngine = null;
      V.sel = -1; V.targets = []; V.hint = []; V.bad = []; V.hintStage = 0; V.panel = 'fb';
      V.fb = { title: '↩ המהלך הוחזר', lines: ['נסה מהלך אחר. לפני שמזיזים: שחים, לכידות, איומים – של שני הצדדים.'], cat: '' };
      save(); changed(); render(); engineMove();
    }
    function hint() {
      if (G.over || E.side !== G.color || V.thinking) return;
      const fen = E.getFen();
      const show = () => { const r = M.hint(X, fen, V.hintA, V.hintStage); V.panel = 'fb'; V.fb = { title: '💡 רמז', lines: [r.text], cat: '' }; V.hint = r.squares || []; render(); };
      if (V.hintFen === fen && V.hintA) { V.hintStage = Math.min(2, V.hintStage + 1); show(); return; }
      V.hintFen = fen; V.hintA = null; V.hintStage = 1; V.fb = { title: '💡 רמז', lines: ['חושב…'], cat: '' }; render();
      const gen = G.gen;
      request({ type: 'analyse', start: E.START, moves: G.moves.slice(), played: '', depth: M.DEPTH, gameKey: G.key }, d => { if (gen !== G.gen || E.getFen() !== fen || !d.analysis || !d.analysis.best) return; V.hintA = d.analysis; show(); });
    }
    function explainLast() {
      const le = G.lastEngine; V.panel = 'fb';
      if (!le) { V.fb = { title: 'אין עדיין מהלך של היריב להסביר', lines: [], cat: '' }; render(); return; }
      const r = M.explainEngineMove(X, le.fen, le.uci, le.score);
      V.fb = { title: 'המהלך של היריב: ' + r.san, lines: r.lines, cat: '' }; V.hint = r.squares || []; render();
    }

    // ------------------------------------------------------------ תרגילים
    const doneSet = () => { const v = store.get('done', []); return new Set(Array.isArray(v) ? v : []); };
    function startEx(ex) { if (!ex || typeof ex.fen !== 'string') return; V.ex = ex; V.exDone = false; E.setFen(ex.fen); V.sel = -1; V.targets = []; V.hint = []; V.bad = []; V.fb = { title: ex.title || '', lines: [ex.task || ''], cat: '' }; changed(); render(); }
    function exMove(uci) {
      const ex = V.ex, c = L.check(X, ex, uci); V.sel = -1; V.targets = [];
      if (c.ok) { E.setFen(ex.fen); E.make(E.uciToMove(uci)); V.exDone = true; const d = doneSet(); d.add(ex.id); store.set('done', [...d]); V.fb = { title: '✔ נכון!', lines: [ex.why], cat: 'best' }; changed(); }
      else V.fb = { title: '✘ לא זה', lines: [c.stalemate ? 'זה פט – ליריב אין מהלך והוא לא בשח. תיקו!' : 'נסה שוב. ' + ex.task], cat: 'mistake' };
      render();
    }
    function leaveEx() { V.ex = null; replay(); V.fb = null; V.sel = -1; V.targets = []; V.hint = []; V.bad = []; changed(); }

    // ------------------------------------------------------------ קלט לוח
    const flipped = () => (V.ex ? V.ex.fen.split(' ')[1] === 'b' : G.color === 1);
    function tap(sq) {
      if (!Number.isInteger(sq) || sq < 0 || (sq & 0x88)) return;
      const inEx = !!V.ex; if (inEx ? V.exDone : (G.over || E.side !== G.color || V.thinking)) return;
      const lm = E.legalMoves();
      if (V.sel >= 0 && V.targets.includes(sq)) {
        const cands = lm.filter(m => E.mFrom(m) === V.sel && E.mTo(m) === sq);
        if (cands.length > 1) { V.promo = cands.map(E.moveToUci); render(); return; }
        const u = E.moveToUci(cands[0]); inEx ? exMove(u) : playerMove(u); return;
      }
      const pc = E.piece(sq);
      if (pc && (pc >> 3) === E.side) { V.sel = sq; V.targets = lm.filter(m => E.mFrom(m) === sq).map(E.mTo); } else { V.sel = -1; V.targets = []; }
      V.promo = null; render();
    }

    // ------------------------------------------------------------ ציור
    function mini(fen) {
      const fStr = (typeof fen === 'string' && fen.trim()) ? fen : X.START;
      X.setFen(fStr); const bl = fStr.split(' ')[1] === 'b', d = h('div', 'mini');
      for (let i = 0; i < 64; i++) { const row = i >> 3, col = i & 7, r = bl ? row : 7 - row, f = bl ? 7 - col : col, pc = X.piece(r * 16 + f), s = h('span', (r + f) & 1 ? 'l' : 'd'); if (pc) s.appendChild(h('span', pc >> 3 ? 'b' : 'w', GLYPH[pc & 7] + VS)); d.appendChild(s); }
      return d;
    }
    function renderBoard() {
      const bd = $('.bd'), fl = flipped(); bd.textContent = '';
      const last = V.ex ? null : G.moves[G.moves.length - 1];
      for (let i = 0; i < 64; i++) {
        const row = i >> 3, col = i & 7, r = fl ? row : 7 - row, f = fl ? 7 - col : col, sq = r * 16 + f, name = E.sqName(sq), pc = E.piece(sq);
        const b = h('button', 'sq ' + ((r + f) & 1 ? 'l' : 'd')); b.dataset.sq = name; b.setAttribute('aria-label', name + (pc ? ' ' + M.PIECE[pc & 7] + ((pc & 7) === 5 ? (pc >> 3 ? ' שחורה' : ' לבנה') : (pc >> 3 ? ' שחור' : ' לבן')) : ''));
        if (sq === V.sel) b.classList.add('sel'); if (V.targets.includes(sq)) b.classList.add('tg');
        if (last && (last.slice(0, 2) === name || last.slice(2, 4) === name)) b.classList.add('last');
        if (V.hint.includes(name)) b.classList.add('hint'); if (V.bad.includes(name)) b.classList.add('bad');
        if (pc) b.appendChild(h('span', pc >> 3 ? 'b' : 'w', GLYPH[pc & 7] + VS));
        if (col === 0) b.appendChild(h('i', 'r', String(r + 1))); if (row === 7) b.appendChild(h('i', 'f', 'abcdefgh'[f]));
        b.onclick = () => tap(sq); bd.appendChild(b);
      }
    }
    function renderFb(box) {
      const fb = V.fb;
      if (V.promo) { box.appendChild(h('h4', '', 'במה להכתיר?')); const row = h('div', 'row'); for (const u of V.promo) { const b = h('button', '', M.PIECE[' pnbrq'.indexOf(u[4])]); b.dataset.promo = u; b.onclick = () => { V.promo = null; V.ex ? exMove(u) : playerMove(u); }; row.appendChild(b); } box.appendChild(row); return; }
      if (V.resume && V.tab === 'game') { box.appendChild(h('h4', '', 'יש משחק שמור (' + G.moves.length + ' מהלכים)'));
        const row = h('div', 'row'), c = h('button', 'on', '▶ להמשיך'), n = h('button', '', '♟ משחק חדש'); c.id = 'yzChessContinue'; n.id = 'yzChessFresh';
        c.onclick = () => resumeChoice(false); n.onclick = () => resumeChoice(true); row.appendChild(c); row.appendChild(n); box.appendChild(row); return; }
      if (!fb) { box.appendChild(h('h4', '', V.checking ? 'המנטור בודק את המהלך…' : 'המנטור')); if (!V.checking) box.appendChild(h('p', 'mut', 'שחק מהלך – ואשווה אותו למה שהמנוע היה משחק. אסביר רק מה שאפשר לבדוק בעמדה.')); return; }
      box.className = 'mn c-' + (fb.cat || 'x'); box.appendChild(h('h4', '', fb.title)); if (fb.witty) box.appendChild(h('p', 'wit', fb.witty)); for (const l of fb.lines || []) if (l) box.appendChild(h('p', '', l));
      if (fb.principle && fb.principle !== 'none' && hasOwn(M.PRINCIPLES, fb.principle)) box.appendChild(h('p', 'mut', 'עיקרון: ' + M.PRINCIPLES[fb.principle]));
    }
    function renderSummary(box) {
      const overText = hasOwn(OVER, G.over) ? OVER[G.over] : '';
      const s = M.summary(G.records); box.appendChild(h('h4', '', 'סיכום המשחק' + (overText ? ' · ' + overText : '')));
      if (!s.total) { box.appendChild(h('p', 'mut', 'עוד אין מהלכים שנותחו.')); return; }
      box.appendChild(h('p', '', M.ORDER.map(k => M.CATS[k].he + ': ' + s.counts[k]).join(' · ')));
      if (s.focus) box.appendChild(h('p', '', 'מה לתרגל: ' + s.focus + '.'));
      if (!s.worst.length) box.appendChild(h('p', '', 'לא נמצאו טעויות מעל סף "אי-דיוק" – לפי המנוע בעומק ' + M.DEPTH + '.'));
      s.worst.forEach((r, i) => { const w = h('div', 'wr'); w.dataset.worst = i; w.appendChild(mini(r.fen)); const t = h('div');
        const catHe = hasOwn(M.CATS, r.cat) ? M.CATS[r.cat].he : '';
        t.appendChild(h('p', '', (i + 1) + '. מהלך ' + r.moveNo + ': ' + r.playedSan + ' – ' + catHe + ' (הפסד ' + r.loss + ')')); t.appendChild(h('p', 'mut', 'המנוע העדיף ' + r.bestSan + '. ' + (r.why || ''))); w.appendChild(t); box.appendChild(w); });
      box.appendChild(h('p', 'mut', 'הפסד = סנטי-רגלי לפי המנוע של העמדה. זו הערכת מנוע, לא ציון של שחקן.'));
    }
    function renderGame(body) {
      const st = h('div', 'st'); const turn = E.side === G.color;
      const overText = hasOwn(OVER, G.over) ? OVER[G.over] : '';
      st.textContent = overText ? 'המשחק נגמר: ' + overText + (G.over === 'mate' ? (turn ? ' – הפסדת' : ' – ניצחת!') : '') : V.thinking ? 'היריב חושב…' : (turn ? 'התור שלך (' + (G.color ? 'שחור' : 'לבן') + ')' : '') + (E.inCheck() ? ' · שח!' : '');
      st.id = 'yzChessStatus'; body.appendChild(st);
      const box = h('div', 'mn'); box.id = 'yzChessMentor'; body.appendChild(box); if (V.panel === 'sum') renderSummary(box); else renderFb(box);
      const r1 = h('div', 'row'), mk = (id, t, fn, dis) => { const b = h('button', '', t); b.id = id; b.disabled = !!dis; b.onclick = fn; return b; };
      r1.appendChild(mk('yzChessHint', '💡 רמז', hint, G.over || !turn || V.thinking)); r1.appendChild(mk('yzChessUndo', '↩ החזר מהלך', takeBack, !G.moves.length));
      r1.appendChild(mk('yzChessWhy', '❓ למה היריב שיחק כך', explainLast, !G.lastEngine)); body.appendChild(r1);
      const r2 = h('div', 'row');
      r2.appendChild(mk('yzChessSum', V.panel === 'sum' ? 'חזרה למנטור' : '📋 סיכום', () => { V.panel = V.panel === 'sum' ? 'fb' : 'sum'; render(); }));
      const lv = h('select'); lv.id = 'yzChessLevel'; lv.setAttribute('aria-label', 'רמת היריב'); LEVELS.forEach((l, i) => { const o = h('option', '', 'יריב: ' + l.name); o.value = i; lv.appendChild(o); }); lv.value = G.level; lv.onchange = () => { G.level = clampLevel(lv.value); save(); }; r2.appendChild(lv);
      r2.appendChild(mk('yzChessNew', '♟ משחק חדש', () => newGame(G.level, G.color))); r2.appendChild(mk('yzChessSide', G.color ? 'אני: שחור' : 'אני: לבן', () => newGame(G.level, G.color ^ 1))); body.appendChild(r2);
      body.appendChild(h('p', 'mut', 'המנטור הוא עוזר מבוסס מנוע (עומק ' + M.DEPTH + '). חוזקו לא נמדד מול שחקנים מדורגים, ואין כאן הבטחה לרמת אלוף – רק תרגול.'));
    }
    function renderTrain(body) {
      if (V.ex) {
        const box = h('div', 'mn'); box.id = 'yzChessMentor'; body.appendChild(box); renderFb(box);
        const row = h('div', 'row'), b1 = h('button', '', 'לרשימת התרגילים'); b1.id = 'yzChessExBack'; b1.onclick = () => { leaveEx(); render(); }; row.appendChild(b1);
        const all = [].concat(...L.PATH.map(l => l.ex)), nx = all[all.indexOf(V.ex) + 1];
        if (nx) { const b2 = h('button', V.exDone ? 'on' : '', 'התרגיל הבא'); b2.id = 'yzChessExNext'; b2.onclick = () => startEx(nx); row.appendChild(b2); }
        if (!V.exDone) { const b3 = h('button', '', 'הראה פתרון'); b3.onclick = () => { X.setFen(V.ex.fen); const u = V.ex.prefer || V.ex.solutions[0]; V.hint = [u.slice(0, 2), u.slice(2, 4)]; V.fb = { title: 'פתרון: ' + X.san(X.uciToMove(u)), lines: [V.ex.why], cat: '' }; render(); }; row.appendChild(b3); }
        body.appendChild(row); return;
      }
      const d = doneSet(); body.appendChild(h('p', 'mut', 'חמש רמות, מהחוקים ועד חישוב. כל פתרון נבדק מול המנוע. ההתקדמות נשמרת רק במכשיר הזה.'));
      L.PATH.forEach((lv, i) => { const box = h('div', 'lv'); box.appendChild(h('h4', '', (i + 1) + '. ' + lv.name + ' · ' + lv.ex.filter(e => d.has(e.id)).length + '/' + lv.ex.length)); box.appendChild(h('div', 'mut', lv.goal));
        const exs = h('div', 'exs'); for (const ex of lv.ex) { const b = h('button', d.has(ex.id) ? 'done' : '', (d.has(ex.id) ? '✔ ' : '') + ex.title); b.dataset.ex = ex.id; b.onclick = () => startEx(ex); exs.appendChild(b); } box.appendChild(exs); body.appendChild(box); });
    }
    function renderTeach(body) {
      const t = h('div', 'teach'); t.id = 'yzChessTeach'; t.appendChild(h('p', 'mut', 'למי שרוצה ללמד שחמט. ' + L.TEACHING.note));
      for (const s of L.TEACHING.sections) { t.appendChild(h('h4', '', s.h)); const ul = h('ul'); for (const it of s.items) ul.appendChild(h('li', '', it)); t.appendChild(ul); }
      body.appendChild(t);
    }
    function render() {
      if (!ov) return;
      ov.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === V.tab));
      const showBoard = V.tab === 'game' || (V.tab === 'train' && V.ex); $('.bd').style.display = showBoard ? '' : 'none'; if (showBoard) renderBoard();
      const body = $('.body'); body.textContent = '';
      if (V.tab === 'game') renderGame(body); else if (V.tab === 'train') renderTrain(body); else renderTeach(body);
    }
    function setTab(t) { if (t !== 'game' && t !== 'train' && t !== 'teach') return; if (t === V.tab) return; if (V.ex) leaveEx(); V.tab = t; V.fb = t === 'game' ? V.fb : null; V.promo = null; render(); }
    function build() {
      const oldCss = document.getElementById('yzChessCss'); if (oldCss) oldCss.remove();
      const oldOv = document.getElementById('yzChess'); if (oldOv) oldOv.remove();
      styleEl = document.createElement('style'); styleEl.id = 'yzChessCss'; styleEl.textContent = CSS; document.head.appendChild(styleEl);
      ov = h('div'); ov.id = 'yzChess'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'עמדת שחמט'); ov.dir = 'rtl'; ov.style.display = 'none';
      const hd = h('div', 'hd'); hd.appendChild(h('b', '', '♟ שולחן השחמט · המנטור')); const x = h('button', '', 'לקום ✕'); x.id = 'yzChessClose'; x.onclick = () => { opt.onClose ? opt.onClose() : close(); }; hd.appendChild(x); ov.appendChild(hd);
      const tabs = h('div', 'tabs'); [['game', 'משחק'], ['train', 'מסלול אימון'], ['teach', 'מצב הוראה']].forEach(([k, l]) => { const b = h('button', '', l); b.dataset.tab = k; b.onclick = () => setTab(k); tabs.appendChild(b); }); ov.appendChild(tabs);
      ov.appendChild(h('div', 'bd')); ov.appendChild(h('div', 'body'));
      for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'wheel', 'click']) ov.addEventListener(ev, e => e.stopPropagation());   // נגיעה בלוח לא מסובבת את מצלמת העולם
      document.body.appendChild(ov);
    }
    function open() {
      if (typeof document === 'undefined' || !document || !document.head || !document.body) return;
      destroyed = false;
      if (!ov) { build(); mkWorker(); load(); }
      ov.style.display = 'block';
      // באג משחק 02.12: ישיבה פתחה עמדת מט גמורה מהשמירה. משחק שנגמר → משחק חדש (אותה רמה וצבע; התקדמות האימון נשמרת בנפרד);
      // משחק באמצע → שואלים: להמשיך או משחק חדש
      if (G.over && !V.ex) { newGame(G.level, G.color); V.fb = { title: '♟ משחק חדש', lines: ['המשחק הקודם נגמר – התחלנו משחק חדש באותה רמה.'], cat: '' }; render(); return; }
      V.resume = !V.ex && G.moves.length > 0;
      changed(); render();
      if (!V.resume && !G.over && E.side !== G.color && !V.thinking && !V.ex) engineMove();
    }
    function resumeChoice(fresh) { V.resume = false; if (fresh) { newGame(G.level, G.color); return; } render(); if (!G.over && E.side !== G.color && !V.thinking) engineMove(); }
    function close() { if (ov) ov.style.display = 'none'; }
    const isOpen = () => !!ov && ov.style.display !== 'none';
    function destroy() {
      destroyed = true; G.gen++;
      for (const id of timers) { try { clearTimeout(id); } catch (_) {} }
      timers.clear();
      if (worker) { try { worker.terminate(); } catch (_) {} worker = null; }
      if (workerUrl) { try { URL.revokeObjectURL(workerUrl); } catch (_) {} workerUrl = ''; }
      pending.clear();
      const _ov = ov, _st = styleEl; ov = styleEl = null;
      if (_ov) { try { _ov.remove(); } catch (_) {} }
      if (_st) { try { _st.remove(); } catch (_) {} }
    }

    return { open, close, isOpen, destroy, resume: fresh => resumeChoice(!!fresh), state: G, view: V, stats, pieces, newGame, takeBack, hint, explainLast, setTab, tap: name => { if (typeof name === 'string') tap(E.sqOf(name)); }, fen: () => E.getFen(), get el() { return ov; } };
  }
  NS.UI = { create };
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
