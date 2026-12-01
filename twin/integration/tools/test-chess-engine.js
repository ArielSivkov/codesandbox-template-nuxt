// מנוע השחמט של העמדה (mods/chess/engine.js): יצירת מהלכים מול ערכי perft הידועים, מצבי סיום, ו-FEN הלוך-חזור.
// perft = מספר העמדות אחרי d חצאי-מהלכים; הערכים הם הערכים המקובלים לעמדת הפתיחה ול"Kiwipete".
'use strict';
const path = require('path');
const { ENGINE } = require(path.join(__dirname, '..', 'world', 'mods', 'chess', 'engine.js'));
const E = ENGINE({ ttBits: 14 });
let failed = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) failed++; };
const CASES = [
  ['פתיחה', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
  ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  // עמדות נוספות (ערכים מקובלים): הכאה דרך הילוכו שחושפת שח, הכתרות
  ['סיום עם ep וריתוק', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['הכתרות', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
];
for (const [name, fen, want] of CASES) {
  E.setFen(fen); const got = want.map((_, i) => E.perft(i + 1));
  ok(got.join() === want.join(), `perft ${name}: ${got.join(', ')}` + (got.join() === want.join() ? '' : ` (צפוי ${want.join(', ')})`));
  ok(E.getFen() === fen, `FEN הלוך-חזור ${name}`);
}
E.setFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'); ok(E.status() === 'stalemate', 'פט מזוהה');
E.setFen('R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1'); ok(E.status() === 'mate', 'מט מזוהה');
E.setFen('8/8/8/4k3/8/8/8/4K2B w - - 0 1'); ok(E.status() === 'material', 'חומר לא מספיק מזוהה');
E.setFen(E.START); const r = E.think({ maxDepth: 4, time: 1e9, analyse: true }); ok(r.depth === 4 && E.legalMoves().includes(r.move), 'חיפוש בעומק קבוע מחזיר מהלך חוקי');
E.setFen('7k/8/8/8/8/8/8/R6K b - - 0 1'); E.setFen('k7/8/8/8/8/8/7r/K7 w - - 0 1');
{ const lm = E.legalMoves(); const f = E.think({ maxDepth: 3, time: 1e9, analyse: true }); ok(lm.length === 1 && f.depth === 3 && !f.forced, 'analyse: מהלך יחיד עדיין מקבל ניקוד מחיפוש (לא קיצור)'); }
// סימון מהלכים (SAN) – המנטור מצטט אותו, אז הוא חייב להיות נכון: הצרחה, לכידה עם מט, הבחנה בין שני פרשים
{ const san = (fen, u) => { E.setFen(fen); return E.san(E.uciToMove(u)); };
  ok(san('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1') === 'O-O' && san('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1c1') === 'O-O-O', 'SAN: O-O ו-O-O-O');
  ok(san('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'h5f7') === 'Qxf7#', 'SAN: Qxf7#');
  ok(san('4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1', 'b1d2') === 'Nbd2' && san('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7a8q') === 'a8=Q+', 'SAN: Nbd2, a8=Q+'); }
process.exit(failed ? 1 : 0);
