#!/usr/bin/env node
// בדיקות יחידה לתיקוני לילה (חבילה 029, Antigravity): ממצאים 10, 11, 16, 17
// הרצה: node twin/integration/tools/test-night-fixes.js
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const WORLD = path.join(__dirname, '..', 'world');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };

(async () => {
  // 1) ממצא 10: host.js מעדכן #hAltU ל-"מ׳ מעל הקרקע" במצבי תוסף אוויריים (drone / jet / spaceship)
  const hostSrc = fs.readFileSync(path.join(WORLD, 'host', 'host.js'), 'utf8');
  ok(/syncAltUnit/.test(hostSrc) && /hAltU/.test(hostSrc) && /drone/.test(hostSrc),
    'ממצא 10: host.js מסנכרן את יחידת הגובה (#hAltU) במעבר לרחפן/מטוס/חללית');

  // 2) ממצא 11: בלימה בחללית (KeyS / ArrowDown מאטים במקום להאיץ)
  const avPath = path.join(WORLD, 'adapters', '55-aviation.js');
  const avMod = require(avPath);
  ok(typeof avMod.mapInput === 'function', 'ממצא 11: 55-aviation.js מייצא mapInput לבדיקה');
  if (typeof avMod.mapInput === 'function') {
    const { ShipSim, SHIP } = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'spaceship.js')).href);
    const { LocalFrame } = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'geo.js')).href);
    const frame = new LocalFrame(166265, 634406);
    const world = { center: frame.center, R: frame.R, surface: () => ({ y: 0, type: 'ground' }) };
    const sim = new ShipSim(SHIP, world);
    sim.reset({ x: 0, y: 5000, z: 0, vx: 0, vy: 0, vz: -660, heading: 0, pitch: 0 }); // ~2376 km/h
    const v0 = sim.hud().kmh;
    const state = { thr: 0.3 };
    const keysS = new Set(['KeyS']);
    for (let i = 0; i < 180; i++) { // 3 seconds at 60Hz
      const mapped = avMod.mapInput('ship', state, { x: 0, y: -1, up: false, down: false, yawL: false, yawR: false, keys: keysS }, 1 / 60);
      sim.update(1 / 60, mapped);
    }
    const v1 = sim.hud().kmh;
    ok(v1 < v0 - 150, `ממצא 11: לחיצה של 3 ש' על KeyS בחללית האטה מ-${v0.toFixed(0)} ל-${v1.toFixed(0)} קמ״ש`);

    // Also test ArrowDown
    sim.reset({ x: 0, y: 5000, z: 0, vx: 0, vy: 0, vz: -660, heading: 0, pitch: 0 });
    state.thr = 0.3;
    const keysDown = new Set(['ArrowDown']);
    for (let i = 0; i < 180; i++) {
      const mapped = avMod.mapInput('ship', state, { x: 0, y: -1, up: false, down: false, yawL: false, yawR: false, keys: keysDown }, 1 / 60);
      sim.update(1 / 60, mapped);
    }
    const v2 = sim.hud().kmh;
    ok(v2 < v0 - 150, `ממצא 11: לחיצה של 3 ש' על ArrowDown בחללית האטה מ-${v0.toFixed(0)} ל-${v2.toFixed(0)} קמ״ש`);
  }

  // 3) ממצא 16: גלובוס — בדיקת אופק גיאומטרית לתווית "ישראל" (נראית מעל האופק, מוסתרת רק מאחורי הכדור)
  const globeMath = require(path.join(WORLD, 'adapters', '67-globe.js'));
  ok(typeof globeMath.isHorizonVisible === 'function', 'ממצא 16: 67-globe.js מייצא isHorizonVisible לבדיקת נראות תווית');
  if (typeof globeMath.isHorizonVisible === 'function') {
    const RE = globeMath.RE_KM;
    const israel = globeMath.ll2v(31.4, 35.0, RE);
    const camNear = globeMath.ll2v(31.4, 35.0, RE + 12000);
    const camDragged = globeMath.ll2v(25.0, 65.0, RE + 15000); // ~30° drag east — Israel still clearly above horizon
    const camOpposite = globeMath.ll2v(-31.4, -145.0, RE + 15000); // antipode — behind Earth
    ok(globeMath.isHorizonVisible(israel, camNear, RE) === true, 'ממצא 16: ישראל גלויה כשהמצלמה מעליה');
    ok(globeMath.isHorizonVisible(israel, camDragged, RE) === true, 'ממצא 16: ישראל נשארת גלויה אחרי גרירה של ~30°');
    ok(globeMath.isHorizonVisible(israel, camOpposite, RE) === false, 'ממצא 16: ישראל מוסתרת כשהיא בצד השני של כדור הארץ');
  }
  const globeSrc = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
  ok(/depthTest:\s*false/.test(globeSrc), 'ממצא 16: תוויות הכדור לא נחתכות ע"י עומק הכדור (depthTest: false + בדיקת אופק)');

  // 4) ממצא 17: הקשה על גזע עץ לא פותחת כרטיס בניין מאחוריו
  const gameSrc = fs.readFileSync(path.join(WORLD, 'js', 'game.js'), 'utf8');
  ok(/yz:vegetation/.test(gameSrc) && /hit\.distance/.test(gameSrc),
    'ממצא 17: tap() ב-game.js בודק חסימת עצים (yz:vegetation / trees) קרוב יותר מהבניין');

  console.log(fails ? `\n${fails} כישלונות` : '\nכל בדיקות תיקוני הלילה עברו');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

