// המנטור של עמדת השחמט (mods/chess/mentor.js): סיווג מהלכים וזיהוי עקרונות על עמדות בנויות, רמז בשני שלבים, הסבר מהלך המנוע, סיכום,
// וכמה בדיקות סטטיות: ANALYSE עצמאית (עוברת כטקסט ל-Worker), אין בקשות רשת במודול, ואין מספר דירוג או הבטחת רמה בממשק.
'use strict';
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'world', 'mods', 'chess');
const { ENGINE, WORKER_MAIN, LEVELS } = require(path.join(dir, 'engine.js')), M = require(path.join(dir, 'mentor.js'));
const E = ENGINE({ ttBits: 16 }), X = ENGINE({ ttBits: 8 });
let failed = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) failed++; };
const run = (fen, played) => { E.setFen(fen); E.ttClear(); const a = M.ANALYSE(E, played, M.DEPTH); return { a, r: M.explain(X, fen, a) }; };
const txt = r => r.title + ' | ' + r.lines.join(' | ');

// 1) מלכה תלויה: 1.e4 e5 2.Qh5 Nc6 3.Qg5?? Qxg5
{ const { r } = run('r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'h5g5');
  ok(r.cat === 'blunder', 'מלכה תלויה → טעות גסה (' + r.cat + ', הפסד ' + r.loss + ')');
  ok(r.principle === 'hanging' && r.hanging && r.hanging.type === 5 && r.hanging.sq === 'g5', 'מזוהה כלי תלוי: מלכה ב-g5');
  ok(/המלכה/.test(txt(r)) && /g5/.test(txt(r)) && /Qxg5/.test(txt(r)), 'הטקסט נוקב בשם הכלי, במשבצת ובלכידה: ' + r.lines[0]); }
// 2) מגן שזז: הצריח ב-d8 הגן על הרץ ב-d5
{ const { r } = run('3rk3/8/8/3b4/8/8/3R4/4K3 b - - 0 1', 'd8a8');     // הצריח ב-d8 הגן על הרץ ב-d5; אחרי Ra8 הרץ בלי הגנה
  ok(r.principle === 'hanging' && r.hanging.type === 3 && r.hanging.sq === 'd5', 'מגן שזז: הרץ ב-d5 נשאר בלי הגנה (' + r.lines[0] + ')');
  ok(/השאיר את הרץ/.test(r.lines[0]) && r.cat !== 'best' && M.CATS[r.cat].rank >= 4, 'מנוסח כ"המהלך השאיר את הרץ", קטגוריה ' + r.cat); }
// 3) מאפשר מט (מט הרועים)
{ const { r, a } = run('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'g8f6');
  ok(r.cat === 'blunder' && r.principle === 'allows-mate' && /Qxf7#/.test(r.lines[0]), 'Nf6?? מול מט הרועים → טעות גסה, איום מט, נוקב ב-Qxf7#');
  ok(a.playedScore <= -E.MATE_BOUND, 'ניקוד המהלך הוא ניקוד מט'); }
// 4) אותו מצב, ההגנה הנכונה
{ const { r } = run('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'g7g6');
  ok(M.CATS[r.cat].rank <= 2 && r.loss <= M.THRESHOLDS.good, 'g6 מול מט הרועים → מהלך טוב (' + r.cat + ', הפסד ' + r.loss + ')'); }
// 5) מט שהוחמץ
{ const { r } = run('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'd2d3');
  ok(r.principle === 'missed-mate' && /מט ב-1/.test(r.lines[0]) && /Qxf7#/.test(r.lines[0]), 'מט במהלך אחד שהוחמץ מזוהה: ' + r.lines[0]); }
// 6) לכידה שהוחמצה
{ const { r } = run('4k3/8/8/3b4/8/8/3R4/4K3 w - - 0 1', 'e1e2');
  ok(r.principle === 'missed-capture' && /Rxd5/.test(r.lines[0]) && /רץ/.test(r.lines[0]) && M.CATS[r.cat].rank >= 4, 'רץ לא מוגן שלא נלכד: ' + r.lines[0]); }
// 7) המהלך של המנוע עצמו = "הכי טוב", הפסד 0
{ const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'; E.setFen(fen); E.ttClear(); const a0 = M.ANALYSE(E, '', M.DEPTH);   // ניתוח בלי מהלך (כמו ברמז) → משחקים את בחירת המנוע
  const r = M.explain(X, fen, Object.assign({}, a0, { played: a0.best, playedScore: a0.bestScore, error: undefined }));
  ok(a0.error === 'illegal' && !!a0.best && r.cat === 'best' && r.loss === 0, 'מהלך המנוע עצמו (' + r.playedSan + ') → "הכי טוב", הפסד 0'); }
{ const fen = '8/8/4k3/8/8/4K3/4P3/8 w - - 0 40'; E.setFen(fen); E.ttClear(); const a0 = M.ANALYSE(E, '', M.DEPTH);   // מהלך שקט בסיום: אין לכידה/פיתוח/מרכז
  const r = M.explain(X, fen, Object.assign({}, a0, { played: a0.best, playedScore: a0.bestScore, error: undefined }));
  ok(r.cat === 'best' && r.lines.length > 0, 'גם מהלך "הכי טוב" שקט מקבל שורת הסבר, לא כרטיס ריק (' + r.playedSan + '): ' + r.lines[0]); }
// 8) בטיחות המלך: הזזת מלך במקום הצרחה
{ const { r } = run('r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'e1e2');
  ok(r.principle === 'king-safety' && M.CATS[r.cat].rank >= 3, 'Ke2 במקום הצרחה → בטיחות המלך (' + r.cat + '): ' + r.lines[0]); }
// 9) מבנה רגלים (פונקציית העזר)
{ const s = M.pawnStruct(X, '4k3/8/8/8/8/2P5/2P2P2/4K3 w - - 0 1', 0); ok(s.doubled.join() === '2' && s.isolated.join() === '2,5', 'רגלים כפולים בטור c, מבודדים ב-c וב-f'); }
// 10) ספי הקטגוריות (ערכים סינתטיים) + ריכוך
{ const c = (b, p) => M.classify({ best: 'a', played: 'b', bestScore: b, playedScore: p }).cat;
  ok(c(0, -15) === 'great' && c(0, -16) === 'good' && c(0, -50) === 'good' && c(0, -51) === 'inacc' && c(0, -120) === 'inacc' && c(0, -121) === 'mistake' && c(0, -300) === 'mistake' && c(0, -301) === 'blunder', 'ספים: 15 / 50 / 120 / 300');
  ok(c(1400, 700) === 'inacc' && c(-1000, -1400) === 'inacc', 'ריכוך: עדיין ביתרון גדול / כבר אבוד → לכל היותר אי-דיוק');
  ok(c(0, -30500) === 'blunder' && c(-1200, -30500) === 'blunder', 'מהלך שמאפשר מט כפוי → טעות גסה גם בעמדה קשה');
  ok(M.classify({ best: 'a', played: 'a', bestScore: 10, playedScore: -40 }).cat === 'best', 'אותו מהלך כמו המנוע → הכי טוב'); }
// 11) רמז: שלב 1 עיקרון בלי המהלך, שלב 2 המהלך
{ const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'; E.setFen(fen); E.ttClear(); const a = M.ANALYSE(E, '', M.DEPTH);
  const h1 = M.hint(X, fen, a, 1), h2 = M.hint(X, fen, a, 2);
  ok(a.best === 'h5f7' && /מט ב-1/.test(h1.text) && !/Qxf7|f7/.test(h1.text) && !h1.squares, 'רמז 1: עיקרון ("יש מט") בלי לגלות את המהלך');
  ok(/Qxf7#/.test(h2.text) && h2.squares.join() === 'h5,f7', 'רמז 2: המהלך עצמו + משבצות');
  const fen2 = '4k3/8/8/3b4/8/8/3R4/4K3 w - - 0 1'; E.setFen(fen2); const a2 = M.ANALYSE(E, '', M.DEPTH), g = M.hint(X, fen2, a2, 1);
  ok(/ללכוד/.test(g.text) && !/Rxd5|d5/.test(g.text), 'רמז 1 ללכידה: "יש כלי שאפשר ללכוד" בלי המשבצת'); }
// 12) הסבר מהלך המנוע: איום מט, לכידה, פיתוח
{ const q = M.explainEngineMove(X, 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3', 'd1h5', 30);
  ok(q.san === 'Qh5' && q.lines.some(l => /מאיים מט במהלך אחד: Qxf7#/.test(l)), 'Qh5: "מאיים מט במהלך אחד: Qxf7#"');
  const c = M.explainEngineMove(X, '4k3/8/8/3b4/8/8/3R4/4K3 w - - 0 1', 'd2d5');
  ok(c.lines.some(l => /לכד את הרץ ב-d5/.test(l) && /לא היה מוגן/.test(l)), 'Rxd5: "לכד את הרץ ב-d5 – הוא לא היה מוגן"');
  const d = M.explainEngineMove(X, 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'b8c6');
  ok(d.lines.some(l => /פיתוח/.test(l)) && !d.lines.some(l => /מאיים/.test(l)), 'Nc6: פיתוח, בלי איום מומצא'); }
// 13) סיכום
{ const R = [['best', 0], ['inacc', 80], ['blunder', 900], ['mistake', 200], ['good', 30], ['blunder', 400]].map(([cat, loss], i) => ({ ply: i * 2, moveNo: i + 1, fen: E.START, cat, loss, principle: cat === 'blunder' ? 'hanging' : 'none' }));
  const s = M.summary(R);
  ok(s.counts.blunder === 2 && s.counts.best === 1 && s.counts.great === 0 && s.total === 6, 'סיכום: ספירה לכל קטגוריה');
  ok(s.worst.length === 3 && s.worst.map(w => w.loss).join() === '900,400,200' && s.worst.every(w => w.fen), 'סיכום: 3 הטעויות הגדולות לפי הפסד, עם עמדה');
  ok(s.focus === 'כלי תלוי', 'סיכום: מה לתרגל = העיקרון השכיח'); }
// 14) ANALYSE עצמאית: עוברת ל-Worker כטקסט, ולכן אסור לה להשתמש במשתנים מבחוץ
{ const A2 = new Function('return (' + M.ANALYSE.toString() + ')')(); E.setFen(E.START); E.ttClear(); const a1 = M.ANALYSE(E, 'e2e4', 4); E.setFen(E.START); E.ttClear(); const a2 = A2(E, 'e2e4', 4);
  ok(a1.best === a2.best && a1.bestScore === a2.bestScore && a1.playedScore === a2.playedScore, 'ANALYSE מטקסט נותנת אותה תוצאה (עצמאית)');
  const src = '(' + WORKER_MAIN.toString() + ')((' + ENGINE.toString() + ')({ttBits:10}),' + M.ANALYSE.toString() + ');';
  const self = { postMessage(m) { self.out = m; } }; new Function('self', src)(self);
  self.onmessage({ data: { id: 7, type: 'analyse', start: E.START, moves: ['e2e4', 'e7e5'], played: 'g1f3', depth: 4, gameKey: 'k' } });
  ok(self.out && self.out.id === 7 && self.out.done && self.out.analysis && self.out.analysis.best && Number.isFinite(self.out.analysis.playedScore), 'קוד ה-Worker (כפי שנבנה ל-Blob) עונה לבקשת ניתוח');
  self.onmessage({ data: { id: 8, start: E.START, moves: ['e2e4'], opt: { time: 200, maxDepth: 3, noise: 0 }, gameKey: 'k' } });
  E.setFen(E.START); E.make(E.uciToMove('e2e4'));
  ok(self.out.id === 8 && E.uciToMove(self.out.move) !== 0, 'קוד ה-Worker מחזיר מהלך חוקי ליריב'); }
// 15) טביעת רגל וכנות: בלי רשת, בלי מספר דירוג, בלי הבטחת רמה
{ const files = ['engine.js', 'mentor.js', 'lessons.js', 'ui.js'].map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]).concat([['93-chess-station.js', fs.readFileSync(path.join(dir, '..', '..', 'adapters', 'lab', '93-chess-station.js'), 'utf8')]]);
  const net = files.filter(([, s]) => /https?:\/\/|fetch\s*\(|XMLHttpRequest|WebSocket|importScripts|sendBeacon|EventSource/.test(s)).map(f => f[0]);
  ok(!net.length, 'אין בקשות רשת ואין נכסים חיצוניים במודול השחמט' + (net.length ? ': ' + net : ''));
  const elo = files.filter(([, s]) => /\belo\b|אֵלוֹ|דירוג\s*\d|\b[12]\d{3}\s*(elo|נקודות דירוג)/i.test(s)).map(f => f[0]);
  ok(!elo.length, 'אין מספר דירוג בשום קובץ' + (elo.length ? ': ' + elo : ''));
  const ui = files.find(f => f[0] === 'ui.js')[1];
  ok(/לא נמדד מול שחקנים מדורגים/.test(ui) && /אין כאן הבטחה/.test(ui), 'הממשק אומר במפורש: החוזק לא נמדד, אין הבטחת רמה');
  ok(LEVELS.every(l => !/\d/.test(l.name)), 'שמות רמות היריב בלי מספרים'); }
// 16) שורות שנונות: כל מפתח הוא קטגוריה/עיקרון קיים, בלי מספרים ובלי הבטחת חוזק, לא חוזרות ברצף, וההסבר העובדתי נשאר
{ const keys = Object.keys(M.WITTY), lines = [].concat(...Object.values(M.WITTY));
  const bad = keys.filter(k => !(M.CATS[k] || (M.PRINCIPLES[k] != null && k !== 'none') || (M.WITTY_KEY[k] && M.PRINCIPLES[M.WITTY_KEY[k]] != null)));
  ok(!bad.length && lines.length >= 30, 'כל שורה שנונה ממופה לקטגוריה/עיקרון קיים (' + lines.length + ' שורות)' + (bad.length ? ': ' + bad : ''));
  const prom = lines.filter(l => /\d|elo|דירוג|אלוף|רב.?אמן|גרנדמאסטר|אליפות|תנצח|מובטח|מבטיח/i.test(l));
  ok(!prom.length, 'אין בשורות השנונות מספר, דירוג או הבטחת חוזק' + (prom.length ? ': ' + prom : ''));
  const st = {}, seen = []; for (let i = 0; i < 40; i++) seen.push(M.witty({ cat: 'blunder', principle: 'hanging', hanging: { type: 5 } }, st));
  ok(seen.every((w, i) => w && M.WITTY['hanging-queen'].includes(w) && w !== seen[i - 1]), 'מלכה תלויה → שורה ממאגר המלכה, אף פעם לא אותה שורה פעמיים ברצף');
  const { r } = run('r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3', 'h5g5');
  ok(M.WITTY['hanging-queen'].includes(r.witty) && /Qxg5/.test(r.lines.join(' ')), 'explain מצרף שורה שנונה ולצידה ההסבר העובדתי: ' + r.witty + ' | ' + r.lines[0]);
  const pos = []; for (let i = 0; i < 9; i++) pos.push(M.witty({ cat: 'best', principle: 'development' }, { n: i }));
  ok(pos.every(w => !w || M.WITTY.best.includes(w)) && pos.some(Boolean), 'מהלך טוב עם עיקרון פיתוח → שורת שבח, לא בדיחת "הכלים ישנים"');
  const g = M.witty({ cat: 'good', principle: 'none' }, {}); ok(g === '', 'אין שורה שנונה לקטגוריה בלי מאגר ("טוב" בלי עיקרון)'); }
// טקסטים בעברית בלי מילים כפולות (באג משחק 02.12: "ואשווה אותו למה מה שהמנוע")
{ const bad = []; for (const fn of fs.readdirSync(dir).filter(n => n.endsWith('.js'))) { const t = fs.readFileSync(path.join(dir, fn), 'utf8');
    for (const m of t.matchAll(/(?<![\p{L}])(\p{Script=Hebrew}+) \1(?![\p{L}])|למה מה ש/gu)) bad.push(fn + ': ' + m[0]); }
  ok(bad.length === 0, 'אין מילים כפולות בטקסטי השחמט' + (bad.length ? ': ' + bad.join(' · ') : '')); }
process.exit(failed ? 1 : 0);
