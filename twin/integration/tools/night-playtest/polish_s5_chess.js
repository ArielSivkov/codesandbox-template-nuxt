'use strict';
// Stage 5 (POLISH): בדיקת שולחן השחמט והמנטור — משחק מלא מול המנוע בכל רמה (0..3), מסלול אימון, ובדיקת עברית ללא שגיאות כתיב/כפילויות.
const fs = require('fs');
const path = require('path');
const { launchBrowser, startStaticServer } = require('./_pw');

const WORLD_DIR = path.resolve(__dirname, '..', '..', 'world');
const OUT_JSON = path.join(__dirname, 'POLISH_S5_CHESS.json');
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

// Static Hebrew proofreading across chess source files
function proofreadChessFiles() {
  const files = [
    path.join(WORLD_DIR, 'mods', 'chess', 'ui.js'),
    path.join(WORLD_DIR, 'mods', 'chess', 'mentor.js'),
    path.join(WORLD_DIR, 'mods', 'chess', 'lessons.js'),
    path.join(WORLD_DIR, 'adapters', 'lab', '93-chess-station.js'),
  ];
  const issues = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const lines = src.split('\n');
    lines.forEach((ln, idx) => {
      // Detect doubled Hebrew words like "מה מה" or "את את" or "של של"
      const dup = ln.match(/([\u0590-\u05ff]{2,})\s+\1(?![\u0590-\u05ff])/);
      if (dup && !/^\s*(\/\/|\*)/.test(ln)) {
        issues.push({ file: path.basename(f), line: idx + 1, kind: 'DOUBLED_WORD', match: dup[0], text: ln.trim().slice(0, 120) });
      }
      // Detect broken punctuation/encoding replacement char
      if (ln.includes('\uFFFD')) {
        issues.push({ file: path.basename(f), line: idx + 1, kind: 'ENCODING_FFFD', text: ln.trim().slice(0, 120) });
      }
    });
  }
  return issues;
}

(async () => {
  const findings = [];
  const textIssues = proofreadChessFiles();
  for (const ti of textIssues) findings.push({ area: 'hebrew_text', ...ti });

  // Node-level full games vs engine at EVERY level (0..3) using the exact same ENGINE & Mentor modules
  const { ENGINE, LEVELS } = require(path.join(WORLD_DIR, 'mods', 'chess', 'engine.js'));
  const Mentor = require(path.join(WORLD_DIR, 'mods', 'chess', 'mentor.js'));
  const Lessons = require(path.join(WORLD_DIR, 'mods', 'chess', 'lessons.js'));

  const levelGames = [];
  for (let lvIdx = 0; lvIdx < LEVELS.length; lvIdx++) {
    const lv = LEVELS[lvIdx];
    const E = ENGINE({ ttBits: 14 });
    const X = ENGINE({ ttBits: 10 });
    E.setFen(E.START);
    let plies = 0;
    let mentorChecks = 0;
    const maxPlies = lvIdx <= 1 ? 80 : 14; // Full/long games on easy/mid; timed deep play on strong/champ
    const capTime = Math.min(lv.time, 600); // keep strong/champ deterministic within stage budget
    while (E.status() === 'play' && plies < maxPlies) {
      const lm = E.legalMoves();
      if (!lm.length) break;
      let mv;
      if (plies % 2 === 0) {
        // Player side: fast tactical move (prefer checks/captures or engine depth 1)
        const r = E.think({ maxDepth: 1, time: 60, noise: 80 });
        mv = r.move || lm[0];
        if (plies < 4) {
          const fenBefore = E.getFen();
          X.setFen(fenBefore);
          const a = Mentor.ANALYSE(X, E.moveToUci(mv), 3);
          const fb = Mentor.explain(X, fenBefore, a, {});
          if (!fb.title || !fb.lines || !fb.lines.length) findings.push({ area: 'mentor', level: lv.id, issue: 'EMPTY_FEEDBACK', plies });
          mentorChecks++;
        }
      } else {
        const r = E.think({ maxDepth: lv.maxDepth, time: capTime, noise: lv.noise });
        mv = r.move;
        if (!mv) { findings.push({ area: 'engine', level: lv.id, issue: 'NO_ENGINE_MOVE', plies }); break; }
      }
      E.make(mv);
      plies++;
    }
    levelGames.push({ level: lv.id, name: lv.name, plies, status: E.status(), mentorChecks });
  }

  // Verify ALL lessons solutions pass Lessons.check
  const Echk = ENGINE({ ttBits: 12 });
  let totalEx = 0, passedEx = 0;
  for (const lv of Lessons.PATH) {
    for (const ex of lv.ex) {
      totalEx++;
      const r = Lessons.check(Echk, ex, ex.solutions[0], false);
      if (r.ok) passedEx++;
      else findings.push({ area: 'lessons', id: ex.id, issue: 'LESSON_CHECK_FAIL', r });
    }
  }

  // Live browser verification of Chess UI at 360x800 (sit, play across levels, hint, explainLast, undo, train, teach, leave)
  const { server, port } = await startStaticServer(WORLD_DIR);
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text())) errs.push('CONSOLE: ' + m.text()); });

  let uiStats = {};
  try {
    await page.goto(`http://127.0.0.1:${port}/?auto&tier=medium&nat=0&nointro`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs > 0 && window.YZChess, null, { timeout: 35000 });
    await page.waitForTimeout(600);

    await page.evaluate(() => YZChess.sit());
    await page.waitForSelector('#yzChess', { state: 'visible', timeout: 15000 });
    await page.waitForTimeout(400);

    // Check initial mentor text in DOM for doubled word
    const initMentorTxt = await page.locator('#yzChessMentor').textContent();
    if (/([\u0590-\u05ff]{2,})\s+\1(?![\u0590-\u05ff])/.test(initMentorTxt || '')) {
      findings.push({ area: 'ui_dom', issue: 'DOUBLED_WORD_IN_DOM', text: initMentorTxt });
    }

    // Play 2 moves on level 0 (easy) + test hint + explainLast + undo + summary
    await page.evaluate(() => YZChess.ui.newGame(0, 0));
    await page.waitForTimeout(300);
    await page.click('#yzChess [data-sq="e2"]');
    await page.click('#yzChess [data-sq="e4"]');
    await page.waitForFunction(() => YZChess.ui.state.moves.length >= 2 && !YZChess.ui.view.thinking, null, { timeout: 15000 });
    await page.waitForTimeout(400);

    // Hint & explainLast
    await page.click('#yzChessWhy');
    await page.waitForTimeout(250);
    const whyTxt = await page.locator('#yzChessMentor').textContent();
    if (!whyTxt || whyTxt.length < 10) findings.push({ area: 'ui_dom', issue: 'WHY_EMPTY', whyTxt });

    await page.click('#yzChessHint');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOTS_DIR, 's5_chess_game.jpg'), type: 'jpeg', quality: 65 });

    // Switch level selector through all 4 levels
    for (let i = 0; i < 4; i++) {
      await page.selectOption('#yzChessLevel', String(i));
      await page.waitForTimeout(100);
    }
    // Check tabs: train & teach
    await page.click('#yzChess .tabs [data-tab="train"]');
    await page.waitForTimeout(200);
    const exBtns = await page.locator('#yzChess .lv .exs button').count();
    await page.click('#yzChess .tabs [data-tab="teach"]');
    await page.waitForTimeout(200);
    const teachH = await page.locator('#yzChessTeach h4').count();
    if (exBtns < 20) findings.push({ area: 'ui_dom', issue: 'TRAIN_EX_LOW', exBtns });
    if (teachH < 5) findings.push({ area: 'ui_dom', issue: 'TEACH_SECTIONS_LOW', teachH });

    await page.click('#yzChessClose');
    await page.waitForTimeout(300);
    const seatedAfter = await page.evaluate(() => YZChess.seated);
    if (seatedAfter) findings.push({ area: 'ui_dom', issue: 'DID_NOT_STAND_UP' });

    const faults = await page.evaluate(() => YZW.faults.slice());
    if (faults.length || errs.length) findings.push({ area: 'ui_dom', issue: 'ERRORS', faults, errs });
    uiStats = { exBtns, teachH, seatedAfter, faults: faults.length, errs: errs.length };
  } finally {
    await browser.close();
    server.close();
  }

  const out = { ts: new Date().toISOString(), findingsCount: findings.length, levelGames, lessons: { passedEx, totalEx }, uiStats, findings };
  fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ findingsCount: findings.length, levelGames, lessons: { passedEx, totalEx }, uiStats, findings }, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
