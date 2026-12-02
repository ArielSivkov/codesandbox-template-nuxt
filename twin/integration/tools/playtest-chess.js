// משחקי בוטים מול המנוע, המנטור מנתח כל מהלך של הבוט. node בלבד, בלי LLM.
// שימוש: node tools/playtest-chess.js [games-per-bot=20] [maxPlies=80] [refDepth=8] [seed=1]
// מודד: זמן המנטור (ANALYSE + explain) לכל מהלך, חריגות/מצבים לא חוקיים, תדירות קטגוריות ועקרונות,
// דיוק/כיסוי של "טעות גסה" מול ניתוח עמוק יותר (refDepth), וחזרות על הערות (כולל שורות שנונות).
'use strict';
const path = require('path');
const dir = path.join(__dirname, '..', 'world', 'mods', 'chess');
const { ENGINE, LEVELS } = require(path.join(dir, 'engine.js')), M = require(path.join(dir, 'mentor.js'));
const [GAMES, MAXP, REFD, SEED] = [2, 3, 4, 5].map((i, k) => +(process.argv[i] || [20, 80, 8, 1][k]));
let seed = SEED; Math.random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };   // משחקים ניתנים לשחזור
const E = ENGINE({ ttBits: 16 }), R = ENGINE({ ttBits: 16 }), X = ENGINE({ ttBits: 8 }), O = ENGINE({ ttBits: 14 });
const OPP = LEVELS.find(l => l.id === 'mid');
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
const replay = (Z, moves) => { Z.setFen(Z.START); for (const u of moves) Z.make(Z.uciToMove(u)); };

const BOTS = {
  weak: Z => { const ms = Z.legalMoves(); if (Math.random() < 0.35) return Z.moveToUci(ms[Math.floor(Math.random() * ms.length)]); return Z.moveToUci(Z.think({ maxDepth: 1, time: 1e9, noise: 120 }).move); },
  strong: Z => Z.moveToUci(Z.think({ maxDepth: 5, time: 1e9 }).move),
};

function playBot(name) {
  const S = { lat: [], analyseMs: [], explainMs: [], errors: [], cats: {}, prins: {}, refCats: {}, tp: 0, fp: 0, fn: 0, tpM: 0, fpM: 0, fnM: 0, lines0: [], repeatsInRow: 0, wittyRepeatsInRow: 0, witty: 0, moves: 0, silent: 0, results: {} };
  M.ORDER.forEach(k => { S.cats[k] = 0; S.refCats[k] = 0; });
  for (let g = 0; g < GAMES; g++) {
    const color = g % 2, moves = []; let last = '', lastW = '', res = 'cap';
    const wittyState = {};
    E.ttClear(); O.ttClear();
    for (let ply = 0; ply < MAXP; ply++) {
      replay(O, moves); const st = O.status(); if (st !== 'play') { res = st === 'mate' ? (O.side === color ? 'bot-lost' : 'bot-won') : 'draw'; break; }
      let uci;
      if (O.side !== color) { uci = O.moveToUci(O.think({ maxDepth: OPP.maxDepth, time: 1e9, noise: OPP.noise }).move); }
      else {
        const fen = O.getFen(); uci = BOTS[name](O);
        try {
          replay(E, moves); const t0 = process.hrtime.bigint();
          const a = M.ANALYSE(E, uci, M.DEPTH); const t1 = process.hrtime.bigint();
          if (a.error) throw new Error('ANALYSE: ' + a.error + ' ' + uci);
          const fb = M.explain(X, fen, a, wittyState); const t2 = process.hrtime.bigint();
          S.analyseMs.push(Number(t1 - t0) / 1e6); S.explainMs.push(Number(t2 - t1) / 1e6); S.lat.push(Number(t2 - t0) / 1e6);
          if (!M.CATS[fb.cat] || !(fb.principle in M.PRINCIPLES) || (!fb.lines.length && M.CATS[fb.cat].rank > 2) || fb.lines.some(l => typeof l !== 'string' || /undefined|NaN|null/.test(l))) throw new Error('bad feedback ' + JSON.stringify(fb.lines));
          S.cats[fb.cat]++; S.prins[fb.principle] = (S.prins[fb.principle] || 0) + 1; S.moves++; if (!fb.lines.length) S.silent++;
          if (fb.lines[0] === last) S.repeatsInRow++; last = fb.lines[0]; S.lines0.push(fb.lines[0]);
          if (fb.witty) { S.witty++; if (fb.witty === lastW) S.wittyRepeatsInRow++; lastW = fb.witty; }
          // ייחוס: ניתוח עמוק יותר באותה עמדה (מנוע נפרד, אותו היסטוריית מהלכים)
          replay(R, moves); R.ttClear(); const ra = M.ANALYSE(R, uci, REFD), rc = M.classify(ra).cat; S.refCats[rc]++;
          const mb = fb.cat === 'blunder', rb = rc === 'blunder';
          if (mb && rb) S.tp++; else if (mb) S.fp++; else if (rb) S.fn++;
          const mm = M.CATS[fb.cat].rank >= 4, rm = M.CATS[rc].rank >= 4;
          if (mm && rm) S.tpM++; else if (mm) S.fpM++; else if (rm) S.fnM++;
        } catch (e) { S.errors.push('game ' + g + ' ply ' + ply + ': ' + e.message); }
      }
      if (!O.uciToMove(uci)) { S.errors.push('illegal move ' + uci + ' game ' + g); break; }
      moves.push(uci);
    }
    S.results[res] = (S.results[res] || 0) + 1;
    process.stderr.write(name + ' game ' + (g + 1) + '/' + GAMES + ' ' + res + '\n');
  }
  return S;
}

const out = {};
for (const b of Object.keys(BOTS)) {
  const S = playBot(b), f = x => +x.toFixed(1);
  const distinct = new Set(S.lines0).size;
  out[b] = {
    games: GAMES, moves: S.moves, results: S.results, errors: S.errors.length, errorSamples: S.errors.slice(0, 5),
    latencyMs: { p50: f(pct(S.lat, 0.5)), p95: f(pct(S.lat, 0.95)), max: f(pct(S.lat, 1)) }, explainMs: { p50: f(pct(S.explainMs, 0.5)), p95: f(pct(S.explainMs, 0.95)) },
    cats: S.cats, refCats: S.refCats, principles: S.prins,
    blunder: { tp: S.tp, fp: S.fp, fn: S.fn, precision: S.tp + S.fp ? f(100 * S.tp / (S.tp + S.fp)) : null, recall: S.tp + S.fn ? f(100 * S.tp / (S.tp + S.fn)) : null },
    mistakeOrWorse: { tp: S.tpM, fp: S.fpM, fn: S.fnM, precision: S.tpM + S.fpM ? f(100 * S.tpM / (S.tpM + S.fpM)) : null, recall: S.tpM + S.fnM ? f(100 * S.tpM / (S.tpM + S.fnM)) : null },
    firstLine: { distinct, total: S.lines0.length, silentGoodMoves: S.silent, sameAsPrevious: S.repeatsInRow }, witty: { shown: S.witty, sameAsPrevious: S.wittyRepeatsInRow },
  };
}
console.log(JSON.stringify({ depth: M.DEPTH, refDepth: REFD, opponent: OPP.id, maxPlies: MAXP, seed: SEED, bots: out }, null, 1));
process.exit(Object.values(out).some(o => o.errors) ? 1 : 0);
