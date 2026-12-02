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

  // 4) ממצא 17: הקשה על גזע עץ/דקל (כולל NEARP/TREES InstancedMesh ישירים בסצנה) לא פותחת כרטיס בניין מאחוריו
  const gameSrc = fs.readFileSync(path.join(WORLD, 'js', 'game.js'), 'utf8');
  ok(/yz:vegetation/.test(gameSrc) && /hit\.distance/.test(gameSrc),
    'ממצא 17: tap() ב-game.js בודק חסימת עצים (yz:vegetation / trees) קרוב יותר מהבניין');
  ok(/scene\.children/.test(gameSrc) && /isInstancedMesh/.test(gameSrc) && /boundingSphere\s*=\s*null/.test(gameSrc),
    'ממצא 17 (דקלים קרובים NEARP/TREES): tap() בודק InstancedMesh ישירים בסצנה ומאפס boundingSphere לפני raycast');
  ok(/vegGrp\.traverse\([\s\S]*?isInstancedMesh[\s\S]*?boundingSphere\s*=\s*null/.test(gameSrc),
    'ממצא 17 (עצי yz:vegetation מקוננים): tap() מאפס boundingSphere גם על InstancedMesh בתוך vegGrp (veg-near-*) לפני raycast');

  // 5) רחפן 30 מ׳ וחזרה (בדיקת פיזיקה דטרמיניסטית ב-dt=0.1 כמו SwiftShader)
  const { createDrone, createStepper } = await import(pathToFileURL(path.join(WORLD, 'mods', 'physics', 'src', 'drone.js')).href);
  const dr = createDrone({ position: [0, 0.2, 0], groundY: 0 });
  const st = createStepper(dr);
  let drPeak = 0;
  for (let i = 0; i < 65; i++) { st.advance(0.1, { throttle: 1, pitch: 0, roll: 0, yaw: 0 }); drPeak = Math.max(drPeak, dr.s.p.y); }
  for (let i = 0; i < 85; i++) { st.advance(0.1, { throttle: -1, pitch: 0, roll: 0, yaw: 0 }); drPeak = Math.max(drPeak, dr.s.p.y); }
  ok(drPeak >= 30 && dr.s.p.y < 10, `רחפן 30 מ׳ וחזרה: שיא ${drPeak.toFixed(1)} מ׳ -> סיום ${dr.s.p.y.toFixed(1)} מ׳`);

  // 6) חללית: 55-aviation.js מאתחל מהירות שיוט vx/vz (תיקון 426efd8 ל-spaceship_brake_f11)
  const avSrc = fs.readFileSync(avPath, 'utf8');
  ok(/vx:\s*Math\.sin\(rad\)\s*\*\s*spd/.test(avSrc) && /vz:\s*-Math\.cos\(rad\)\s*\*\s*spd/.test(avSrc),
    'ממצא 11 (כניסה לחללית): 55-aviation.js מעביר vx/vz ראשוניים כך שהבלימה נמדדת ממהירות שיוט אמיתית');

  // 7) מעבר מחללית/אוויר לסירה: 45-maritime.js מאפס מיד את S.p (וקטור המיקום האמיתי), world.player.pos והמצלמה לגובה המים כבר ב-enter()
  const marSrc = fs.readFileSync(path.join(WORLD, 'adapters', '45-maritime.js'), 'utf8');
  ok(/world\.G27\.S\.p\.set\(x,\s*by,\s*z\)/.test(marSrc) && /world\.player\.pos\s*=\s*\{\s*x,\s*y:\s*by,\s*z\s*\}/.test(marSrc) && /world\.camera\.position\.set/.test(marSrc),
    'ציד באגים (סירה): 45-maritime.js מסנכרן מיד את S.p, world.player.pos והמצלמה לגובה המים בכניסה לסירה');

  // 8) ממצא 12: קווים לבנים בים במבט העין הגדולה — תיקון קירות גבול הים באריחים (OUT border spikes) + חיתוך uSeaBox מול maritime-ocean
  const farMod = require(path.join(WORLD, 'adapters', '41-far.js'));
  ok(typeof farMod.fixSeaBorderSpikes === 'function' && typeof farMod.computeSeaBox === 'function',
    'ממצא 12: 41-far.js מייצא fixSeaBorderSpikes ו-computeSeaBox לבדיקת יחידה');
  if (typeof farMod.fixSeaBorderSpikes === 'function') {
    const NT = 41;
    const hgt = new Float32Array(NT * NT).fill(-2.5);
    // Simulate real land on east half (k >= 25) and fake OUT-border spike on north border over sea (r=0, k=0..20)
    for (let r = 0; r < NT; r++) for (let k = 25; k < NT; k++) hgt[r * NT + k] = 4.0;
    for (let k = 0; k <= 20; k++) hgt[k] = 1.0;          // north border spike over sea
    for (let r = 0; r < NT; r++) hgt[r * NT] = 1.0;      // west border spike over sea
    const pos = new Float32Array(NT * NT * 3);
    const col = new Float32Array(NT * NT * 3);
    for (let i = 0; i < NT * NT; i++) pos[i * 3 + 1] = hgt[i];
    let normalsRecomputed = false;
    const tile = {
      key: '163_634', empty: false, hgt,
      terrain: {
        geometry: {
          attributes: { position: { array: pos, needsUpdate: false }, color: { array: col, needsUpdate: false } },
          computeVertexNormals() { normalsRecomputed = true; },
        },
      },
    };
    const fixed = farMod.fixSeaBorderSpikes(tile);
    ok(fixed >= 55 && hgt[5] === -2.5 && hgt[10 * NT] === -2.5 && pos[5 * 3 + 1] === -2.5 && normalsRecomputed,
      `ממצא 12: fixSeaBorderSpikes הוריד ${fixed} קודקודי גבול-ים כוזבים ל-(-2.5 מ׳) ועדכן גאומטריה`);
    ok(hgt[30] === 4.0 && hgt[20 * NT + 30] === 4.0,
      'ממצא 12: fixSeaBorderSpikes אינו נוגע ביבשה אמיתית על גבול האריח');
    const sbOcean = farMod.computeSeaBox({ visible: false, position: { x: 0, z: 0 } }, { visible: true }, { x: 120, z: -340 });
    const sbNone = farMod.computeSeaBox({ visible: false, position: { x: 0, z: 0 } }, { visible: false }, { x: 120, z: -340 });
    ok(sbOcean[2] >= 14000 && sbOcean[0] === 120 && sbOcean[1] === -340 && sbNone[2] === 0,
      'ממצא 12: computeSeaBox מפעיל uSeaBox מול maritime-ocean כשפעיל ומאפס כשהוא מוסתר מעל 1500 מ׳');
  }

  // 9) ממצא חדש 18 (חפיפת #toast על #prompt ועל המפה המוקטנת #mm בטלפון, אותר בצילום נתניה):
  const hostCss = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
  ok(/yz-toast-open/.test(gameSrc) && /classList\.add\(['"]yz-toast-open['"]\)/.test(gameSrc) && /classList\.remove\(['"]yz-toast-open['"]\)/.test(gameSrc),
    'ממצא 18: game.js מדליק ומכבה yz-toast-open ב-body בזמן הצגת #toast');
  ok(/body\.yz-toast-open\s+#prompt/.test(hostCss) && /max-width:\s*calc\(100vw\s*-\s*148px\)/.test(hostCss),
    'ממצא 18: host.css מסתיר #prompt בזמן #toast ומונע חפיפה עם המפה המוקטנת (#mm) בטלפון לאורך');

  console.log(fails ? `\n${fails} כישלונות` : '\nכל בדיקות תיקוני הלילה עברו');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

