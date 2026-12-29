/* המנטור של עמדת השחמט — לוגיקה בלבד (בלי ממשק), רצה גם ב-node לבדיקות.
 * המנטור הוא עוזר מבוסס מנוע: אחרי כל מהלך של השחקן משווים אותו למהלך שהמנוע עצמו מעדיף, בעומק קבוע (DEPTH).
 * חוזק המנוע לא נמדד מול שחקנים מדורגים, ולכן אין כאן שום מספר דירוג ושום הבטחה לרמה.
 *
 * יחידות: "סנטי-רגלי" לפי סולם ההערכה של המנוע שלנו (רגלי ≈ 85–100). הפסד = ניקוד המהלך הטוב ביותר − ניקוד המהלך ששוחק,
 * שניהם ממבט השחקן; ניקוד מט נחתך ל-±CLAMP כדי שההפרש יישאר סופי.
 *
 * קטגוריות (ספים שהוגדרו כאן, לא תקן חיצוני):
 *   best    "הכי טוב"   – אותו מהלך שהמנוע בחר
 *   great   "מצוין"     – הפסד ≤ 15
 *   good    "טוב"       – הפסד ≤ 50
 *   inacc   "אי-דיוק"   – הפסד ≤ 120
 *   mistake "טעות"      – הפסד ≤ 300
 *   blunder "טעות גסה"  – הפסד > 300, או מהלך שמאפשר מט כפוי כשלא היה כזה
 * ריכוך (מתועד): אם אחרי המהלך השחקן עדיין ביתרון ≥ 600 – לכל היותר "אי-דיוק"; אם העמדה כבר הייתה אבודה (≤ −900) – לכל היותר "אי-דיוק".
 *
 * ה"למה" נגזר רק ממה שאפשר לבדוק בעמדה: כלי תלוי (SEE), לכידה/שח/מט שהוחמצו, פיתוח, בטיחות המלך, מרכז, מבנה רגלים.
 * כשאין עיקרון שאפשר להוכיח – המנטור אומר זאת במפורש ולא ממציא סיבה.
 */
(function (root) {
  'use strict';
  const deepFreeze = o => { if (o && typeof o === 'object') { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };
  const DEPTH = 6, CLAMP = 1500;
  const THRESHOLDS = deepFreeze({ great: 15, good: 50, inacc: 120, mistake: 300 });
  const CATS = deepFreeze({
    best: { he: 'הכי טוב', icon: '★', rank: 0 }, great: { he: 'מצוין', icon: '✔', rank: 1 }, good: { he: 'טוב', icon: '✓', rank: 2 },
    inacc: { he: 'אי-דיוק', icon: '?!', rank: 3 }, mistake: { he: 'טעות', icon: '?', rank: 4 }, blunder: { he: 'טעות גסה', icon: '??', rank: 5 },
  });
  const ORDER = deepFreeze(['best', 'great', 'good', 'inacc', 'mistake', 'blunder']);
  const PIECE = deepFreeze(['', 'רגלי', 'פרש', 'רץ', 'צריח', 'מלכה', 'מלך']);
  const PRINCIPLES = deepFreeze({
    'allows-mate': 'איום מט', 'missed-mate': 'מט שהוחמץ', hanging: 'כלי תלוי', 'missed-capture': 'לכידה שהוחמצה', 'missed-check': 'שח שהוחמץ',
    'king-safety': 'בטיחות המלך', development: 'פיתוח', centre: 'שליטה במרכז', 'pawn-structure': 'מבנה רגלים', none: '',
  });

  /* שורות שנונות (טיוטה מ-Gemini, נבחרו ונערכו ידנית). כל שורה נצמדת רק לקטגוריה/עיקרון שהמנטור כבר הוכיח,
   * לא טוענת שום עובדה חדשה על העמדה, ובאה תמיד לצד ההסבר העובדתי. 'hanging-queen' = hanging כשהכלי התלוי הוא מלכה. */
  const WITTY = deepFreeze({
    'hanging-queen': ['המלכה יצאה לטיול לבד…', 'הוד מלכותה הלכה בלי שומרי ראש.', 'המלכה החליטה לטייל לבד בסמטה.', 'המלכה שלך בחרה בפרישה מוקדמת.'],
    hanging: ['הכלי הזה פשוט אוהב מתנות חינם.', 'אופס, שכחנו לקשור אותו ללוח.', 'פילנתרופיה זה יפה, אבל לא ככה.', 'מישהו פה נפרד מחבר יקר.'],
    'allows-mate': ['השטיח האדום נפרש – לכלים של היריב.', 'הדלת נפתחה, והרוח כבר נכנסת.', 'זה מה שנקרא קבלת פנים חמה.'],
    'missed-mate': ['הניצחון נופף לשלום והמשכת ללכת.', 'היה פה זיקוק שנשאר בקופסה.', 'השער היה ריק, והכדור הלך החוצה.'],
    'missed-capture': ['הייתה שם ארוחה והעדפת לצום.', 'מתנות כאלה לא מחזירים לחנות.', 'לפעמים מותר ואף רצוי לקחת.'],
    'missed-check': ['השארת את המלך שלו לנשום בשקט.', 'צעקה קטנה של "שח" לא הייתה מזיקה.'],
    'king-safety': ['המלך שלך אוהב לחיות על הקצה.', 'קצת הגנה לא תזיק להוד מלכותו.', 'השארת חלון פתוח ביום סוער.'],
    development: ['הכלים מאחור עדיין ישנים עם שמיכה.', 'צבא שלם מחכה לפקודת יציאה.', 'כדאי להעיר את החבר\'ה מהספסל.'],
    centre: ['האקשן באמצע, למה להישאר בצדדים?', 'המרכז זה הנדל״ן הכי מבוקש כאן.'],
    'pawn-structure': ['הרגלים שלך עומדים כמו בפקק תנועה.', 'החיילים שלך איבדו את השורה.'],
    best: ['בול בפוני.', 'מדויק ונקי.', 'מתי התחלת לקרוא מחשבות?'],
    great: ['יופי של מהלך.', 'נקי, כמעט בלי שריטה.'],
    blunder: ['בוא נעמיד פנים שזה לא קרה.', 'היד החליקה או שזה ניסוי?', 'נשימה עמוקה, וממשיכים.'],
    mistake: ['זה עבד יותר טוב בדמיון.', 'כוונה טובה, ביצוע פחות.'],
    inacc: ['כמעט, אבל רק כמעט.', 'שריטה קטנה בצבע, לא נורא.'],
  });
  const HAS_OWN = Object.prototype.hasOwnProperty;
  const WITTY_KEY = deepFreeze({ 'hanging-queen': 'hanging' });   // מפתח מיוחד → העיקרון שהוא מחדד
  /** בוחר שורה שנונה לפי מה שכבר הוכח. state = {last, n} שמחזיק המשחק; אף פעם לא אותה שורה פעמיים ברצף. */
  function witty(res, state) {
    if (!res || typeof res.cat !== 'string' || !HAS_OWN.call(CATS, res.cat)) return '';
    const st = (state && typeof state === 'object' && !Object.isFrozen(state)) ? state : wittyState;
    st.n = (st.n || 0) + 1;
    let key = CATS[res.cat].rank >= 3 && typeof res.principle === 'string' && res.principle !== 'none' && HAS_OWN.call(WITTY, res.principle) ? res.principle : res.cat;   // על מהלך טוב עיקרון הוא שבח – לא בדיחת "לא פיתחת"
    if (key === 'hanging' && res.hanging && res.hanging.type === 5) key = 'hanging-queen';
    const pool = HAS_OWN.call(WITTY, key) ? WITTY[key] : null; if (!Array.isArray(pool) || !pool.length) return '';
    if (CATS[res.cat].rank <= 2 && st.n % 3) return '';   // על מהלכים טובים – רק לפעמים, שלא יימאס
    let i = st.n % pool.length; if (pool[i] === st.last) i = (i + 1) % pool.length;
    if (pool[i] === st.last) return '';
    st.last = pool[i]; return pool[i];
  }
  const wittyState = {};

  /* ניתוח בעומק קבוע. רצה בתוך ה-Worker (מועברת כטקסט) ולכן עצמאית לגמרי – בלי משתנים מבחוץ.
   * E חייב לעמוד בעמדה שלפני מהלך השחקן. מחזירה ניקוד ממבט הצד שבתור. */
  function ANALYSE(E, playedUci, depth) {
    const d = Number.isFinite(depth) ? Math.max(1, Math.min(16, depth | 0)) : 4;
    if (!E || typeof E.think !== 'function') return { depth: d, best: '', bestScore: 0, bestPv: [], played: playedUci || '', playedScore: 0, reply: '', nodes: 0, error: 'no-engine' };
    const BIG = 1e9, uci = m => E.moveToUci(m);
    const best = E.think({ maxDepth: d, time: BIG, analyse: true });
    const out = { depth: d, best: best.move ? uci(best.move) : '', bestScore: best.score, bestPv: (best.pv || []).map(uci), played: playedUci, playedScore: best.score, reply: '', nodes: best.nodes || 0 };
    const pm = E.uciToMove(playedUci);
    if (!pm) { out.error = 'illegal'; return out; }
    if (pm === best.move) { out.reply = out.bestPv[1] || ''; return out; }
    E.make(pm);
    try {
      const st = E.status();
      if (st === 'mate') out.playedScore = E.MATE - 1;
      else if (st !== 'play') out.playedScore = 0;
      else { const r = E.think({ maxDepth: Math.max(1, d - 1), time: BIG, analyse: true }); out.playedScore = -r.score; out.reply = r.move ? uci(r.move) : ''; out.nodes += r.nodes || 0; }
    } finally {
      E.unmake();
    }
    return out;
  }

  const MATE = 31000, MATE_BOUND = 30000;
  const clampS = s => s > CLAMP ? CLAMP : s < -CLAMP ? -CLAMP : s;
  const mateIn = s => Number.isFinite(s) ? Math.max(1, Math.ceil((MATE - Math.abs(s)) / 2)) : 1;

  /** קטגוריה + הפסד בסנטי-רגלי מתוך תוצאת ANALYSE */
  function classify(a) {
    if (!a || typeof a !== 'object') return { cat: 'good', loss: 0, soft: '' };
    const bRaw = Number.isFinite(a.bestScore) ? a.bestScore : 0, pRaw = Number.isFinite(a.playedScore) ? a.playedScore : bRaw;
    const bs = clampS(bRaw), ps = clampS(pRaw), loss = Math.max(0, bs - ps);
    if (a.played && a.played === a.best) return { cat: 'best', loss: 0 };
    let cat = loss <= THRESHOLDS.great ? 'great' : loss <= THRESHOLDS.good ? 'good' : loss <= THRESHOLDS.inacc ? 'inacc' : loss <= THRESHOLDS.mistake ? 'mistake' : 'blunder';
    let soft = '';
    if (pRaw <= -MATE_BOUND && bRaw > -MATE_BOUND) cat = 'blunder';
    else if (CATS[cat].rank > 3 && ps >= 600) { cat = 'inacc'; soft = 'עדיין ביתרון גדול'; }
    else if (CATS[cat].rank > 3 && bs <= -900) { cat = 'inacc'; soft = 'העמדה כבר הייתה קשה מאוד'; }
    return { cat, loss, soft };
  }

  // ---------------------------------------------------------------- עזרי עמדה (על מנוע עזר X; לא משנים את מנוע המשחק)
  const safeFen = fen => (typeof fen === 'string' && fen.trim()) ? fen.trim() : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const flipFen = fen => { const p = safeFen(fen).split(/\s+/); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; return p.join(' '); };
  const fenSide = fen => safeFen(fen).split(/\s+/)[1] === 'b' ? 1 : 0;
  const fenMoveNo = fen => { const n = +(safeFen(fen).split(/\s+/)[5] || 1); return Number.isFinite(n) && n >= 1 ? n : 1; };
  const isCap = (X, m) => !!X.piece(X.mTo(m)) || X.mFlag(m) === 1;
  const victimOf = (X, m) => X.mFlag(m) === 1 ? 1 : X.piece(X.mTo(m)) & 7;
  /** לכידות מרוויחות (SEE > 0) שיש לצד `by` בעמדה fen, גם אם התור אינו שלו. [{from,to,type,gain,undefended,uci}] מהגדול לקטן */
  function winningCaptures(X, fen, by) {
    if (!X || typeof X.setFen !== 'function') return [];
    fen = safeFen(fen);
    X.setFen(fenSide(fen) === by ? fen : flipFen(fen));
    if (fenSide(fen) !== by && X.attacked(X.kingSq[by ^ 1], by)) return [];   // הצד השני בשח – עמדה הפוכה לא חוקית, לא מסיקים ממנה
    const out = [];
    for (const m of X.legalMoves()) {
      if (!isCap(X, m)) continue; const g = X.see(m); if (g <= 0) continue;
      const to = X.mTo(m);
      out.push({ from: X.mFrom(m), to, type: victimOf(X, m), gain: g, undefended: !X.attacked(to, by ^ 1), uci: X.moveToUci(m) });
    }
    return out.sort((a, b) => b.gain - a.gain);
  }
  /** מט במהלך אחד שיש לצד `by` (גם כשהתור אינו שלו) → SAN או '' */
  function mateInOne(X, fen, by) {
    if (!X || typeof X.setFen !== 'function') return '';
    fen = safeFen(fen);
    X.setFen(fenSide(fen) === by ? fen : flipFen(fen));
    if (fenSide(fen) !== by && X.attacked(X.kingSq[by ^ 1], by)) return '';
    for (const m of X.legalMoves()) { X.make(m); const mate = X.status() === 'mate'; X.unmake(); if (mate) return X.san(m); }
    return '';
  }
  function features(X, fen, uci) {
    if (!X || typeof X.setFen !== 'function') return null;
    X.setFen(safeFen(fen)); const m = X.uciToMove(uci); if (!m) return null;
    const from = X.mFrom(m), to = X.mTo(m), pc = X.piece(from), t = pc & 7, c = pc >> 3, home = c ? 7 : 0, san = X.san(m);
    const cap = isCap(X, m);
    return { m, uci, san, from, to, type: t, color: c, cap, victim: cap ? victimOf(X, m) : 0, see: cap ? X.see(m) : 0, victimUndefended: cap && X.mFlag(m) !== 1 ? !X.attacked(to, c ^ 1) : false,
      check: /[+#]$/.test(san), mate: /#$/.test(san), castle: X.mFlag(m) === 2, promo: X.mPro(m),
      develops: (t === 2 || t === 3) && (from >> 4) === home && (to >> 4) !== home,
      centre: t === 1 && (to === 0x33 || to === 0x34 || to === 0x43 || to === 0x44),
      fromHome: (from >> 4) === home, toName: X.sqName(to), fromName: X.sqName(from) };
  }
  function pawnStruct(X, fen, color) {   // {doubled:[טורים], isolated:[טורים]}
    if (!X || typeof X.setFen !== 'function') return { doubled: [], isolated: [] };
    X.setFen(safeFen(fen)); const cnt = new Array(8).fill(0);
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) if (X.piece(r * 16 + f) === (1 | (color << 3))) cnt[f]++;
    const doubled = [], isolated = [];
    for (let f = 0; f < 8; f++) { if (cnt[f] > 1) doubled.push(f); if (cnt[f] && !(f > 0 && cnt[f - 1]) && !(f < 7 && cnt[f + 1])) isolated.push(f); }
    return { doubled, isolated };
  }
  const fileHe = f => 'abcdefgh'[f];
  function sanLine(X, fen, ucis, max) {
    if (!X || !Array.isArray(ucis) || !ucis.length) return '';
    X.setFen(safeFen(fen)); const out = []; let n = 0;
    for (const u of ucis.slice(0, max || 4)) { const m = X.uciToMove(u); if (!m) break; out.push(X.san(m)); X.make(m); n++; }
    while (n--) X.unmake();
    return out.join(' ');
  }
  const the = t => 'ה' + PIECE[t];
  const gn = (t, m, f) => t === 5 ? f : m;   // מלכה = נקבה, שאר הכלים זכר
  const evalText = (score, side) => {   // ניקוד ממבט הצד שבתור → טקסט ממבט הלבן
    const sc = Number.isFinite(score) ? score : 0;
    if (Math.abs(sc) >= MATE_BOUND) return 'המנוע רואה מט ב-' + mateIn(sc) + ((sc > 0) === (side === 0) ? ' ללבן' : ' לשחור');
    const w = (side === 0 ? sc : -sc) / 100, a = Math.abs(w);
    return 'הערכת המנוע: ' + (a < 0.3 ? 'שוויון בערך' : (w > 0 ? 'יתרון ללבן' : 'יתרון לשחור') + ' ' + a.toFixed(1)) + ' (ביחידות רגלי של המנוע, עומק ' + DEPTH + ')';
  };

  // ---------------------------------------------------------------- משוב על מהלך השחקן
  /** X = מנוע עזר; fen = העמדה לפני המהלך; a = תוצאת ANALYSE. מחזיר {cat, loss, principle, title, lines[], bestSan, playedSan, hl} */
  function explain(X, fen, a, wstate) {
    if (!X || !a || typeof a !== 'object') return { cat: 'good', loss: 0, principle: 'none', lines: [], playedSan: '', bestSan: '', best: '', played: '', fen: fen || '', title: '' };
    fen = safeFen(fen);
    const c = classify(a), me = fenSide(fen), opp = me ^ 1, moveNo = fenMoveNo(fen);
    const P = features(X, fen, a.played), B = features(X, fen, a.best) || P;
    if (!P) return { cat: c.cat, loss: c.loss, principle: 'none', lines: ['אין מהלך חוקי להסביר.'], playedSan: '', bestSan: B ? B.san : '', best: a.best || '', played: a.played || '', fen, title: '' };
    const res = { cat: c.cat, loss: c.loss, principle: 'none', lines: [], playedSan: P.san, bestSan: B.san, best: a.best, played: a.played, fen };
    const cat = CATS[c.cat]; res.title = cat.icon + ' ' + cat.he + (c.cat === 'best' ? '' : ' · הפסד ' + c.loss + ' סנטי-רגלי') + (c.soft ? ' (' + c.soft + ')' : '');
    X.setFen(fen); X.make(P.m); const fenAfter = X.getFen(), stAfter = X.status(); X.unmake();
    if (cat.rank <= 2) {   // מהלך טוב: מציינים עיקרון רק אם הוא באמת מתקיים
      if (P.mate) res.lines.push('מט!');
      else if (P.cap && P.see > 0) { res.lines.push('לכדת ' + PIECE[P.victim] + (P.victimUndefended ? gn(P.victim, ' שלא היה מוגן', ' שלא הייתה מוגנת') : ' ברווח חומר') + '.'); }
      else if (P.castle) { res.lines.push('הצרחה: המלך בטוח יותר והצריח נכנס למשחק.'); res.principle = 'king-safety'; }
      else if (P.develops && moveNo <= 12) { res.lines.push('פיתוח: הוצאת ' + PIECE[P.type] + ' למשחק.'); res.principle = 'development'; }
      else if (P.centre && moveNo <= 12) { res.lines.push('רגלי במרכז: תופס מקום ופותח קווים לכלים.'); res.principle = 'centre'; }
      if (c.cat !== 'best') res.lines.push('המנוע העדיף במעט את ' + B.san + '.');
      else if (!res.lines.length) res.lines.push('זה בדיוק המהלך שהמנוע בחר בעמדה הזו.');   // שלא יישאר כרטיס ריק
      res.witty = witty(res, wstate);
      return res;
    }
    // --- מהלך חלש: מחפשים סיבה שאפשר להוכיח, לפי סדר חומרה
    const pv = a.bestPv && a.bestPv.length ? sanLine(X, fen, a.bestPv, 4) : B.san;
    let why = null;
    if (a.playedScore <= -MATE_BOUND && a.bestScore > -MATE_BOUND) {
      const m1 = stAfter === 'play' ? mateInOne(X, fenAfter, opp) : '';
      why = ['allows-mate', 'אחרי המהלך הזה ליריב יש מט ב-' + mateIn(a.playedScore) + (m1 ? ' (' + m1 + ')' : '') + '. לפני כל מהלך: מה היריב מאיים על המלך שלי?'];
    } else if (a.bestScore >= MATE_BOUND && a.playedScore < MATE_BOUND) {
      why = ['missed-mate', 'היה מט ב-' + mateIn(a.bestScore) + ': ' + pv + '. כשהמלך של היריב חשוף – בודקים קודם כל שחים.'];
    }
    if (!why && stAfter === 'play') {   // כלי תלוי אחרי המהלך
      const pre = winningCaptures(X, fen, opp), post = winningCaptures(X, fenAfter, opp);
      let h = post.find(x => x.uci === a.reply) || (post[0] && post[0].gain >= 200 ? post[0] : null);
      if (h && h.type !== 6) {
        const moved = h.to === P.to, was = pre.some(x => x.to === (moved ? P.from : h.to));
        X.setFen(fenAfter); const rs = X.san(X.uciToMove(h.uci));
        const T = h.type, state = h.undefended ? 'בלי שום הגנה' : gn(T, 'מותקף חזק יותר ממה שהוא מוגן', 'מותקפת חזק יותר ממה שהיא מוגנת'), wasAtt = gn(T, 'היה מותקף', 'הייתה מותקפת');
        const txt = moved ? (was ? the(T) + ' ' + wasAtt + ', וגם במשבצת ' + P.toName + gn(T, ' הוא ', ' היא ') + state + '.' : the(T) + ' שהזזת ל-' + P.toName + gn(T, ' נשאר ', ' נשארה ') + state + '.')
          : (was ? the(T) + ' ב-' + X.sqName(h.to) + ' כבר ' + wasAtt + ', והמהלך לא טיפל בזה.' : 'המהלך השאיר את ' + the(T) + ' ב-' + X.sqName(h.to) + ' ' + state + '.');
        why = ['hanging', txt + ' היריב לוכד: ' + rs + '.']; res.hanging = { type: h.type, sq: X.sqName(h.to) }; res.hl = [X.sqName(h.to)];
      }
    }
    if (!why && B.cap && B.see >= 100 && !(P.cap && P.see >= B.see)) {
      why = ['missed-capture', 'פספסת לכידה: ' + B.san + ' מרוויח ' + PIECE[B.victim] + (B.victimUndefended ? gn(B.victim, ' שלא היה מוגן', ' שלא הייתה מוגנת') : '') + '.'];
    }
    if (!why && B.check && !P.check && c.loss > THRESHOLDS.inacc) why = ['missed-check', 'היה שח חזק: ' + pv + '.'];
    if (!why && moveNo <= 12) {
      X.setFen(fen); const couldCastle = X.legalMoves().some(m => X.mFlag(m) === 2);
      const rights = fen.split(/\s+/)[2] || '-', hadRights = me ? /[kq]/.test(rights) : /[KQ]/.test(rights);
      if (B.castle && !P.castle) why = ['king-safety', 'בטיחות המלך: המנוע העדיף להצריח (' + B.san + ').'];
      else if (P.type === 6 && !P.castle && hadRights) why = ['king-safety', 'הזזת את המלך ואיבדת את הזכות להצריח' + (couldCastle ? ' – ואפשר היה להצריח כבר עכשיו' : '') + '. המנוע העדיף ' + B.san + '.'];
      else if (B.develops && !P.develops) {
        const extra = P.type === 5 && moveNo <= 6 ? ' המלכה יצאה מוקדם – היא תהפוך למטרה.' : (P.type >= 2 && P.type <= 4 && !P.fromHome ? ' הזזת שוב כלי שכבר יצא.' : (P.type === 1 && (P.to & 7) % 7 === 0 ? ' מהלך רגלי בקצה לא עוזר לפיתוח.' : ''));
        why = ['development', 'פיתוח: המנוע העדיף להוציא כלי (' + B.san + ').' + extra];
      } else if (B.centre && !P.centre) why = ['centre', 'שליטה במרכז: המנוע העדיף ' + B.san + '.'];
    }
    if (!why && (P.type === 1 || P.cap)) {
      const s0 = pawnStruct(X, fen, me), s1 = pawnStruct(X, fenAfter, me);
      const nd = s1.doubled.filter(f => !s0.doubled.includes(f)), ni = s1.isolated.filter(f => !s0.isolated.includes(f));
      if (nd.length) why = ['pawn-structure', 'מבנה רגלים: נוצרו רגלים כפולים בטור ' + fileHe(nd[0]) + '. המנוע העדיף ' + B.san + '.'];
      else if (ni.length) why = ['pawn-structure', 'מבנה רגלים: נוצר רגלי מבודד בטור ' + fileHe(ni[0]) + '. המנוע העדיף ' + B.san + '.'];
    }
    if (why) { res.principle = why[0]; res.lines.push(why[1]); if (!/המנוע העדיף|היה מט|היה שח|פספסת/.test(why[1])) res.lines.push('המנוע העדיף ' + B.san + '.'); }
    else res.lines.push('המנוע העדיף ' + pv + '. לא זיהיתי כאן עיקרון אחד ברור – שווה לשחזר את ההמשך על הלוח.');
    res.witty = witty(res, wstate);
    return res;
  }

  // ---------------------------------------------------------------- רמז: קודם עיקרון, ורק בבקשה שנייה מהלך
  /** a = תוצאת ANALYSE על העמדה (played לא חשוב). stage 1 = עיקרון; stage 2 = המהלך עצמו */
  function hint(X, fen, a, stage) {
    if (!X || !a || !a.best) return { text: 'אין מהלכים חוקיים.', stage };
    fen = safeFen(fen);
    const me = fenSide(fen), B = features(X, fen, a.best); if (!B) return { text: 'אין מהלכים חוקיים.', stage };
    if (stage >= 2) return { stage: 2, text: 'המנוע מציע: ' + B.san + '.', squares: [B.fromName, B.toName] };
    let t;
    const mine = winningCaptures(X, fen, me ^ 1).filter(x => x.type !== 6);
    if (a.bestScore >= MATE_BOUND) t = 'יש מט ב-' + mateIn(a.bestScore) + '. חפש שחים – ובדוק לאן המלך יכול לברוח.';
    else if (B.cap && B.see >= 100) t = 'יש כלי של היריב שאפשר ללכוד ברווח. עבור על הכלים שלו: מי לא מוגן?';
    else if (mine.length && (mine.some(x => x.to === B.from) || mine[0].gain >= 200)) t = the(mine[0].type) + ' שלך ' + gn(mine[0].type, 'מותקף', 'מותקפת') + '. קודם כל מטפלים בו: להזיז, להגן או לחסום.';
    else if (B.check) t = 'יש שח שמשפר את העמדה. בדוק את כל השחים.';
    else if (B.castle) t = 'בטיחות המלך: הגיע הזמן לדאוג למלך.';
    else if (B.promo) t = 'יש רגלי שקרוב להכתרה. קדם אותו.';
    else if (B.develops) t = 'פיתוח: יש כלי שעוד לא יצא למשחק.';
    else if (B.centre) t = 'מרכז: חזק את השליטה במשבצות d4, e4, d5, e5.';
    else t = 'אין כאן מכה מיידית. חפש מהלך של ' + PIECE[B.type] + ' שמשפר את המיקום ' + gn(B.type, 'שלו', 'שלה') + '.';
    return { stage: 1, text: t + ' (עוד לחיצה – המהלך עצמו)' };
  }

  // ---------------------------------------------------------------- הסבר למהלך האחרון של המנוע
  /** fen = העמדה לפני מהלך המנוע; uci = המהלך; score = ניקוד החיפוש ממבט המנוע (לא חובה) */
  function explainEngineMove(X, fen, uci, score) {
    if (!X) return { lines: ['אין מהלך להסביר.'] };
    fen = safeFen(fen);
    const eng = fenSide(fen), me = eng ^ 1, F = features(X, fen, uci); if (!F) return { lines: ['אין מהלך להסביר.'] };
    const lines = [];
    X.setFen(fen);
    let fenAfter = fen, st = 'play';
    if (X.make(F.m) !== false) {
      try { fenAfter = X.getFen(); st = X.status(); } finally { X.unmake(); }
    }
    if (F.mate) lines.push('מט. המלך שלך מותקף ואין לו לאן ללכת.');
    if (F.castle) lines.push('הצרחה: המלך למקום בטוח, הצריח למרכז.');
    if (F.promo) lines.push('הכתרה: הרגלי הפך ל' + PIECE[F.promo] + '.');
    if (F.cap) lines.push('לכד את ' + the(F.victim) + ' ב-' + F.toName + (F.victimUndefended ? gn(F.victim, ' – הוא לא היה מוגן.', ' – היא לא הייתה מוגנת.') : F.see > 0 ? ' – ההחלפה מרוויחה חומר.' : F.see === 0 ? ' – החלפה שווה.' : '.'));
    if (F.check && !F.mate) lines.push('נותן שח: חייבים להגיב לשח לפני כל דבר אחר.');
    if (st === 'play') {
      const m1 = mateInOne(X, fenAfter, eng); if (m1) lines.push('מאיים מט במהלך אחד: ' + m1 + '. חייבים למנוע!');
      const pre = winningCaptures(X, fen, eng), post = winningCaptures(X, fenAfter, eng).filter(x => x.type !== 6 && !pre.some(p => p.to === x.to));
      if (post.length) lines.push('מאיים על ' + the(post[0].type) + ' שלך ב-' + X.sqName(post[0].to) + (post[0].undefended ? gn(post[0].type, ' (לא מוגן).', ' (לא מוגנת).') : ' (ההחלפה שם טובה לו).'));
    }
    if (!lines.length) {
      if (F.develops) lines.push('פיתוח: מוציא ' + PIECE[F.type] + ' למשחק.');
      else if (F.centre) lines.push('תופס מרכז עם רגלי.');
      else lines.push('מהלך שקט: משפר את מיקום ' + the(F.type) + '. אין איום מיידי שזיהיתי.');
    }
    if (Number.isFinite(score)) lines.push(evalText(-score, me));
    return { san: F.san, lines, squares: [F.fromName, F.toName] };
  }

  // ---------------------------------------------------------------- סיכום משחק
  /** records: [{moveNo, fen, played, playedSan, best, bestSan, cat, loss, principle, why}] → {counts, total, worst:[עד 3]} */
  function summary(records) {
    records = Array.isArray(records) ? records : [];
    const counts = {}; ORDER.forEach(k => { counts[k] = 0; });
    for (const r of records) if (r && typeof r.cat === 'string' && HAS_OWN.call(counts, r.cat)) counts[r.cat]++;
    const safeLoss = r => (r && typeof r.loss !== 'symbol' && Number.isFinite(Number(r.loss))) ? Number(r.loss) : 0;
    const worst = records.filter(r => r && typeof r.cat === 'string' && HAS_OWN.call(CATS, r.cat) && CATS[r.cat].rank >= 3).sort((a, b) => safeLoss(b) - safeLoss(a)).slice(0, 3);
    const byPr = Object.create(null); for (const r of records) if (r && typeof r.principle === 'string' && r.principle !== 'none' && HAS_OWN.call(PRINCIPLES, r.principle) && typeof r.cat === 'string' && HAS_OWN.call(CATS, r.cat) && CATS[r.cat].rank >= 3) byPr[r.principle] = (byPr[r.principle] || 0) + 1;
    const top = Object.keys(byPr).sort((a, b) => byPr[b] - byPr[a])[0];
    return { counts, total: records.length, worst, focus: top && HAS_OWN.call(PRINCIPLES, top) ? PRINCIPLES[top] : '' };
  }

  const api = { DEPTH, CLAMP, THRESHOLDS, CATS, ORDER, PIECE, PRINCIPLES, WITTY, WITTY_KEY, witty, ANALYSE, classify, explain, hint, explainEngineMove, summary, winningCaptures, mateInOne, features, pawnStruct, sanLine, evalText, mateIn, flipFen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) { try { if (!root.ESH27Chess && !Object.isFrozen(root)) root.ESH27Chess = {}; if (root.ESH27Chess && !Object.isFrozen(root.ESH27Chess)) root.ESH27Chess.Mentor = api; } catch (_) {} }
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
