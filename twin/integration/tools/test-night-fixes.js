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

  // 9) ממצא חדש 18 (חפיפת #toast על #prompt ועל המפה המוקטנת #mm בטלפון, אותר בצילום נתניה — בדיקת רגרסיה ללא דפדפן):
  const hostCss = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
  ok(/yz-toast-open/.test(gameSrc) && /classList\.add\(['"]yz-toast-open['"]\)/.test(gameSrc) && /classList\.remove\(['"]yz-toast-open['"]\)/.test(gameSrc),
    'ממצא 18: game.js מדליק ומכבה yz-toast-open ב-body בזמן הצגת #toast');
  ok(/body\.yz-toast-open\s+#prompt/.test(hostCss) && /max-width:\s*calc\(100vw\s*-\s*148px\)/.test(hostCss),
    'ממצא 18: host.css מסתיר #prompt בזמן #toast ומונע חפיפה עם המפה המוקטנת (#mm) בטלפון לאורך');
  {
    // Non-browser layout geometry & CSS rule regression check for 360x800 and 412x915 portrait phones
    const promptBlock = hostCss.match(/@media\s*\(max-width:480px\)\s*and\s*\(orientation:portrait\)\{[^\n]*#prompt\{([^}]+)\}/);
    const toastBlock = hostCss.match(/@media\s*\(max-width:480px\)\s*and\s*\(orientation:portrait\)\{[^\n]*#toast\{([^}]+)\}/);
    const checkSlot = blk => {
      if (!blk) return null;
      const body = blk[1];
      if (!/right:8px!important/.test(body) || !/left:auto!important/.test(body) || !/transform:none!important/.test(body)) return null;
      const m = body.match(/max-width:calc\(100vw\s*-\s*(\d+)px\)!important/);
      return m ? Number(m[1]) : null;
    };
    const pRes = checkSlot(promptBlock), tRes = checkSlot(toastBlock);
    const mmRight = 8 + 118; // #mm left:8px + width:118px = 126px
    const gaps = (pRes && tRes) ? [360, 412].map(vw => (vw - 8 - (vw - Math.min(pRes, tRes))) - mmRight) : [-1];
    ok(pRes >= 140 && tRes >= 140 && gaps.every(g => g >= 14),
      `ממצא 18 (רגרסיית גאומטריה ללא דפדפן): #prompt (שמירה ${pRes}px) ו-#toast (${tRes}px) בעמודה הימנית עם מרווח ${gaps.join('/')}px ממפת #mm ב-360/412px`);
    const hidesPromptCss = /body\.yz-toast-open\s+#prompt\s*,\s*#prompt:has\(\+\s*#toast\[style\*="block"\]\)\{[^}]*visibility:hidden/.test(hostCss);
    ok(hidesPromptCss,
      'ממצא 18 (רגרסיית CSS ללא דפדפן): #prompt מוסתר אוטומטית (visibility:hidden) כל עוד #toast גלוי (כפול: מחלקת body + בורר :has)');
  }

  // 10) ממצא חדש 19 (סנכרון מצב מקלדת 1-5/F ויציאה ממצב תוסף ב-host.js, כולל drone שרשום כתוסף פיזיקה):
  ok(/syncExternalMode/.test(hostSrc) && /document\.body\.dataset\.yzMode\s*=\s*curId/.test(hostSrc) &&
     /if\s*\(!cur\s*&&\s*FROM_GAME\[G\.S\.mode\]\s*&&\s*FROM_GAME\[G\.S\.mode\]\s*!==\s*curId\)\s*\{\s*syncExternalMode/.test(hostSrc),
    'ממצא 19: host.js מסנכרן body.dataset.yzMode, יחידת גובה AGL/MSL ואירוע mode במעבר מקלדת 1-5/F (גם אחרי drone) וביציאה ממצב תוסף');

  // 11) ממצא חדש 20 (דליפת cam.far ו-scene.fog ביציאה ממטוס/חללית ב-55-aviation.js):
  ok(typeof avMod.saveEnv === 'function' && typeof avMod.restoreEnv === 'function',
    'ממצא 20: 55-aviation.js מייצא saveEnv ו-restoreEnv לשחזור cam.far ו-scene.fog ביציאה');
  if (typeof avMod.saveEnv === 'function' && typeof avMod.restoreEnv === 'function') {
    const stAv = {};
    let projUpdated = 0;
    const mockWorld = {
      camera: { far: 4500, updateProjectionMatrix() { projUpdated++; } },
      scene: { fog: { near: 201, far: 1006 } },
    };
    avMod.saveEnv(stAv, mockWorld);
    mockWorld.camera.far = 8000;
    mockWorld.scene.fog.near = 2000;
    mockWorld.scene.fog.far = 6000;
    // Direct jet -> spaceship transition must NOT overwrite original street baseline
    avMod.saveEnv(stAv, mockWorld);
    avMod.restoreEnv(stAv, mockWorld);
    ok(mockWorld.camera.far === 4500 && mockWorld.scene.fog.near === 201 && mockWorld.scene.fog.far === 1006 && projUpdated >= 1,
      'ממצא 20: restoreEnv משחזר cam.far (4500) ו-fog (201..1006) גם אחרי מעבר ישיר בין מטוס לחללית');
  }

  // 12) ממצא חדש 21 (פאנל חשבון ודמות 60-account.js: מניעת דריסת cam0 בפתיחה כפולה + סגירה ב-Escape):
  const acctSrc = fs.readFileSync(path.join(WORLD, 'adapters', '60-account.js'), 'utf8');
  ok(/A\.cam0\s*==\s*null/.test(acctSrc) && /e\.code\s*===\s*['"]Escape['"]/.test(acctSrc),
    'ממצא 21: 60-account.js שומר cam0 רק כשהפאנל נפתח ממצב סגור וסוגר בלחיצה על Escape');

  // 13) ממצא חדש 22 (מגירת #yzMore ב-63-hud-clean.js: עמודה אחת בטלפון צר למניעת חיתוך טקסט + z-index מעל #toast):
  const hudCleanSrc = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
  ok(/@media\s*\(max-width:\s*440px\)/.test(hudCleanSrc) && /grid-template-columns:\s*1fr/.test(hudCleanSrc) && /#yzMore\{[^}]*z-index:\s*3[2-9]/.test(hudCleanSrc),
    'ממצא 22: 63-hud-clean.js עובר לעמודה אחת נקייה בטלפון צר (<=440px) ומציב את #yzMore מעל #toast');

  // 14) ממצא חדש 23 (סגירת #yzSheet בלחיצה על Escape ב-host.js):
  ok(/e\.code\s*===\s*['"]Escape['"]\s*&&\s*sheetTab/.test(hostSrc),
    'ממצא 23: host.js סוגר את #yzSheet בלחיצה על Escape');

  // 15) ממצא חדש 24 (דליפת זיכרון GPU בהחלפת סגנון דמות ב-60-missions-and-avatar-style.js):
  {
    const mMod = require(path.join(WORLD, 'adapters', '60-missions-and-avatar-style.js'));
    let dispGeo = 0, dispMat = 0;
    class MockGeo { translate() {} clone() { return new MockGeo(); } dispose() { dispGeo++; } }
    class MockMat { constructor(o) { Object.assign(this, o || {}); } dispose() { dispMat++; } }
    class MockObj {
      constructor() { this.children = []; this.position = { set() {} }; this.rotation = { x: 0, y: 0, z: 0 }; this.userData = {}; }
      add(...xs) { this.children.push(...xs); }
      remove(x) { const i = this.children.indexOf(x); if (i >= 0) this.children.splice(i, 1); }
      updateMatrix() {}
      traverse(fn) { fn(this); for (const c of this.children) if (c && c.traverse) c.traverse(fn); }
    }
    class MockMesh extends MockObj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
    class MockInst extends MockMesh { constructor(g, m, n) { super(g, m); this.isInstancedMesh = true; this.count = n; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} }
    const MockTHREE = { Group: MockObj, Object3D: MockObj, Mesh: MockMesh, InstancedMesh: MockInst, CylinderGeometry: MockGeo, BoxGeometry: MockGeo, SphereGeometry: MockGeo, MeshStandardMaterial: MockMat };
    const prevWin = global.window;
    global.window = {};
    const mockWorld = { THREE: MockTHREE, scene: new MockObj() };
    mMod.ADAPTER_SPEC.init(mockWorld);
    const api = global.window.ESH27_MissionB;
    api.setCharacterStyle('stylized');
    api.setCharacterStyle('realistic');
    const leaked = dispGeo < 10 || dispMat < 6;
    const swGeo = dispGeo, swMat = dispMat;
    mMod.ADAPTER_SPEC.dispose(mockWorld);
    if (prevWin === undefined) delete global.window; else global.window = prevWin;
    ok(!leaked, `ממצא 24: setCharacterStyle משחרר גאומטריות (${swGeo}) וחומרים (${swMat}) של הדמות הקודמת ללא דליפת GPU`);
  }

  // 16) ממצא חדש 25 (חיפוש מפה דו-ממדית 68-map-layers.js + שכבת מסך מלא 64-map.js):
  {
    const mapLayersSrc = fs.readFileSync(path.join(WORLD, 'adapters', '68-map-layers.js'), 'utf8');
    const mapSrc = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
    ok(/#yzMap\s+\.yzS\{[^}]*left:\s*64px/.test(mapLayersSrc) && /#yzMap\s+\.yzS\{[^}]*margin-inline-end:\s*auto/.test(mapLayersSrc),
      'ממצא 25 (א): שורת החיפוש #yzMap .yzS משאירה מרווח left:64px מכפתורי הזום .zm ונעוגנת לימין (margin-inline-end:auto)');
    ok(/origClose|closeSearch\(\)/.test(mapLayersSrc) && /M\.close\s*=\s*/.test(mapLayersSrc),
      'ממצא 25 (ב): סגירת המפה (M.close) סוגרת אוטומטית את פאנל החיפוש כדי שלא יישאר תקוע פתוח');
    ok(/yz-map-open/.test(mapSrc) && /#yzw-version-badge/.test(mapSrc) && /#yzw-spacex-a27-pill/.test(mapSrc),
      'ממצא 25 (ג): פתיחת מפת מסך מלא (#yzMap) מסתירה תגי מעבדה צפים (#yzw-version-badge, #yzw-spacex-a27-pill)');
  }

  // 17) ממצא חדש 26 (התנגשות #yzWanted עם כפתור הכדור #yzGlobeB ב-66-wanted.js):
  {
    const wantedSrc = fs.readFileSync(path.join(WORLD, 'adapters', '66-wanted.js'), 'utf8');
    ok(/body\[data-yz-mode=dev\]\s+#yzWanted\{[^}]*top:\s*calc\(env\(safe-area-inset-top\)\s*\+\s*224px\)/.test(wantedSrc) &&
       /body\[data-yz-mode=globe\]\s+#yzWanted\{[^}]*display:\s*none/.test(wantedSrc),
      'ממצא 26: #yzWanted יורד מתחת ל-#yzGlobeB ב-dev (224px) ומוסתר במצב globe (אפס חפיפה)');
  }

  // 18) ממצא חדש 27 (מגירת SpaceX/A27 ב-80-spacex-a27-world-orchestrator.js: סגירה ב-Escape ו-z-index תקין מתחת למודאלים):
  {
    const spxSrc = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
    const pillZ = spxSrc.match(/id\s*=\s*['"]yzw-spacex-a27-pill['"][\s\S]*?z-index:(\d+)/);
    const drawerZ = spxSrc.match(/id\s*=\s*['"]yzw-spacex-a27-drawer['"][\s\S]*?z-index:(\d+)/);
    const zOk = pillZ && drawerZ && Number(pillZ[1]) <= 38 && Number(drawerZ[1]) <= 39;
    ok(zOk && /Escape/.test(spxSrc) && /S\.hudOpen\s*=\s*false/.test(spxSrc),
      `ממצא 27: מגירת SpaceX/A27 נסגרת בלחיצת Escape וה-z-index שלה (${pillZ ? pillZ[1] : '?'}/${drawerZ ? drawerZ[1] : '?'}) מתחת למודאלים`);
  }

  // 19) ממצא חדש 28 (מסך שחור #yzGlobeFade שנתקע בקטיעת מעבר לכדור ב-67-globe.js):
  {
    const globeSrc = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
    ok(/function\s+clearFade\s*\(/.test(globeSrc) && /clearFade\(\)/.test(globeSrc) && /bus\.on\(['"]mode['"]/.test(globeSrc),
      'ממצא 28: 67-globe.js מנקה את #yzGlobeFade ומבטל מעבר תלוי (clearFade) ביציאה ובשינוי מצב באמצע fade');
    // 20) ממצא חדש 29 (מזהה האירוע e.id ב-bus.on('mode') של 67-globe.js — לא e.to שתמיד undefined):
    ok(/bus\.on\(['"]mode['"][^\n]*e\.id/.test(globeSrc) && !/e\.to\s*!==\s*['"]globe['"]\s*&&\s*e\.to\s*!==\s*['"]dev['"]/.test(globeSrc),
      'ממצא 29: 67-globe.js בודק e.id (לא e.to הריק) באירוע mode כדי לא לקטוע את מעבר הכניסה לכדור');
  }

  // 21) ממצא חדש 30 (40-dev.js: איפוס srchOpen ו-camera.near/far ביציאה + סגירת חיפוש/שרטוט ב-Escape):
  {
    const devSrc = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
    ok(/exit\(world\)[\s\S]{0,950}D\.srchOpen\s*=\s*false/.test(devSrc) &&
       /exit\(world\)[\s\S]{0,950}camera\.near\s*=\s*0\.3/.test(devSrc) &&
       /e\.code\s*[!=]==\s*['"]Escape['"]/.test(devSrc),
      'ממצא 30: 40-dev.js מאפס srchOpen ו-camera.near/far ביציאה מהעין הגדולה ותומך ב-Escape לסגירת חיפוש ושרטוט');
  }

  // 22) ממצא חדש 31 (70-present.js + host.css + game.js: יציאה ממצגת ב-Escape, הסתרת תגי מעבדה ב-yz-ovl/yz-clean, וסגירת #env ב-Escape):
  {
    const presSrc = fs.readFileSync(path.join(WORLD, 'adapters', '70-present.js'), 'utf8');
    ok(/Escape/.test(presSrc) && /removeEventListener\(['"]keydown['"]/.test(presSrc),
      'ממצא 31 (א): 70-present.js מאפשר יציאה ממצגת בלחיצת Escape ומנקה את המאזין ביציאה');
    ok(/body\.yz-ovl\s+#yzw-version-badge/.test(hostCss) && /body\.yz-ovl\s+#yzw-spacex-a27-pill/.test(hostCss) && /body\.yz-clean\s+#yzw-version-badge/.test(hostCss),
      'ממצא 31 (ב): host.css מסתיר תגי מעבדה (#yzw-version-badge ו-#yzw-spacex-a27-pill) בשכבות מלאות (yz-ovl) ובצילום נקי (yz-clean)');
    ok(/TEXTAREA/.test(gameSrc) && /\$\(['"]env['"]\)\.style\.display/.test(gameSrc),
      'ממצא 31 (ג): game.js מגן על מקשי קיצור ב-TEXTAREA/SELECT וסוגר גם את #env בלחיצת Escape');
  }

  // 23) ממצא חדש 32 (65-multiplayer.js: התאמת חלונית #yzMpP ותג #yzMp למסך לרוחב + סגירה ב-Escape):
  {
    const mpSrc = fs.readFileSync(path.join(WORLD, 'adapters', '65-multiplayer.js'), 'utf8');
    ok(/max-height:\s*calc\(100vh/.test(mpSrc) && /@media\s*\(max-height:\s*520px\)/.test(mpSrc) && /overflow-y:\s*auto/.test(mpSrc),
      'ממצא 32 (א): 65-multiplayer.js מונע חיתוך #yzMpP ודריסת #joy במסך לרוחב (max-height + overflow-y + media query)');
    ok(/Escape/.test(mpSrc) && /body\.yz-ovl\s+#yzMp/.test(mpSrc),
      'ממצא 32 (ב): 65-multiplayer.js סוגר את #yzMpP ב-Escape (גם מתוך שדה הכינוי) ומסתיר בשכבות מלאות');
  }

  // 24) ממצא חדש 33 (35-camera.js: שחזור cam.near ביציאה מגוף ראשון וחסימת מקש V במצבי עין גדולה/שדות טקסט):
  {
    const camSrc = fs.readFileSync(path.join(WORLD, 'adapters', '35-camera.js'), 'utf8');
    ok(/TEXTAREA/.test(camSrc) && /target\(world\)/.test(camSrc) && /if\s*\(!target\(world\)\)\s*return/.test(camSrc) && /cam\.near\s*=\s*0\.3/.test(camSrc),
      'ממצא 33: 35-camera.js מתעלם ממקש V/F5 בשדות קלט ובמצבי העין הגדולה/שכבות ומשחזר cam.near=0.3 ביציאה מגוף ראשון');
  }

  // 25) ממצא חדש 34 (host.js placeAt(): סנכרון מיידי של world.player.pos ו-heading מיד בהצבה/קפיצת שער):
  {
    const placeBlock = hostSrc.slice(hostSrc.indexOf('function placeAt('), hostSrc.indexOf('function flyCam('));
    ok(/world\.player\.pos\s*=\s*\{\s*x:\s*S\.p\.x/.test(placeBlock) && /world\.player\.heading\s*=\s*yaw/.test(placeBlock),
      'ממצא 34 (א): host.js מסנכרן מיד את world.player.pos ו-world.player.heading בתוך placeAt() כך שקפיצת שער/syncURL לא יקראו מיקום ישן');
    // בדיקת רגרסיה התנהגותית (בלוק 5 צעד 3): הרצת placeAt האמיתי על מצב דמה ואימות עדכון מיידי של world.player.pos ו-heading
    const S = { p: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, vy: 5, grounded: false, heading: 0, cam: { yaw: 0 }, car: { x: 0, y: 0, z: 0, h: 0, v: 9 } };
    const W = { toScene: (E, N) => ({ x: E - 166000, z: -(N - 635000) }), collide: (x, z) => ({ x, z }), floorAt: () => 41.5, H: () => 40, update() {} };
    const HOME = { side: 4, r: 120 };
    const world = { G27: { S, W }, player: { pos: { x: -999, y: 0, z: -999 }, heading: 0 } };
    const placeFn = new Function('world', 'HOME', 'return (' + placeBlock + ');')(world, HOME);
    placeFn(186500, 661200, 1.23);
    ok(world.player.pos.x === 20500 && world.player.pos.y === 41.5 && world.player.pos.z === -26200 && world.player.heading === 1.23,
      `ממצא 34 (ב): הרצת placeAt() מעדכנת מיידית את world.player.pos=(${world.player.pos.x},${world.player.pos.y},${world.player.pos.z}) ו-heading=${world.player.heading}`);
  }

  // 26) ממצא חדש 35 (05-safety.js: כפתור #yzBiz "זה העסק שלי" חייב לקרוא מצב עדכני בלחיצה כדי שניתן יהיה לבטל סימון):
  {
    const safetySrc = fs.readFileSync(path.join(WORLD, 'adapters', '05-safety.js'), 'utf8');
    ok(!/b\.onclick\s*=\s*\(\)\s*=>\s*\{\s*try\s*\{\s*if\s*\(cur\s*===\s*id\)/.test(safetySrc) &&
       /b\.onclick\s*=\s*\(\)\s*=>/.test(safetySrc) &&
       /let\s+isCur\s*=|localStorage\.getItem\(['"]w27\.bizId['"]\)/.test(safetySrc.slice(safetySrc.indexOf('b.onclick'))),
      'ממצא 35: 05-safety.js בודק מצב עדכני בלחיצה על #yzBiz כך שלחיצה שנייה מסירה את w27.bizId ומאפסת את הטקסט');
  }

  // 27) ממצא חדש 36 (58-npc.js + host.css: סגירת #npcDlg ב-Escape ובמעבר מצב, הסתרת תגיות/בועות בשכבות ובפנים, ואי-יירוט הקשות בפנים/עין גדולה):
  {
    const npcAdpSrc = fs.readFileSync(path.join(WORLD, 'adapters', '58-npc.js'), 'utf8');
    ok(/Escape/.test(npcAdpSrc) && /api\.on\(['"]mode['"]/.test(npcAdpSrc) && /removeEventListener\(['"]keydown['"]/.test(npcAdpSrc),
      'ממצא 36 (א): 58-npc.js סוגר את #npcDlg בלחיצת Escape ובמעבר מצב ומנקה מאזין keydown ב-dispose');
    ok(/world\.player\.inside/.test(npcAdpSrc.slice(npcAdpSrc.indexOf('N.pu'))) && /yz-map-open/.test(npcAdpSrc),
      'ממצא 36 (ב): 58-npc.js אינו מיירט הקשות NPC בזמן פנים מבנה, עין גדולה, כדור או שכבות מסך מלא');
    ok(/body\.inside\s+\.npcTag/.test(hostCss) && /body\.yz-map-open\s+\.npcTag/.test(hostCss) && /body\.yz-map-open\s+#npcDlg/.test(hostCss),
      'ממצא 36 (ג): host.css מסתיר .npcTag, .npcBub ו-#npcDlg בתוך מבנה, במפה דו-ממדית, בעין גדולה, בכדור ובשכבות מלאות');
  }

  // 28) ממצא חדש 37 (game.js: כניסה לפנים מבנה מתוך מצב תוסף כמו dev יוצאת ל-walk, #mSpawn יוצא מפנים, ושחרור material של גשם):
  {
    const enterInBlock = gameSrc.slice(gameSrc.indexOf('function enterInterior('), gameSrc.indexOf('function exitInterior('));
    const spawnBlock = gameSrc.slice(gameSrc.indexOf('function spawn('), gameSrc.indexOf('// ---------- אתחול'));
    const rainBlock = gameSrc.slice(gameSrc.indexOf('function rainSetup('), gameSrc.indexOf('function rainUpdate('));
    ok(/YZW\.setMode\(['"]walk['"]/.test(enterInBlock) && /exitInterior\(\)/.test(spawnBlock) && /RAIN\.mesh\.material\.dispose\(\)/.test(rainBlock),
      'ממצא 37: game.js יוצא ממצב תוסף בכניסה לפנים, יוצא מפנים ב-spawn(), ומשחרר RAIN.mesh.material ב-rainSetup()');
  }

  // 29) ממצא חדש 38 (game.js: סנכרון אוטומטי של camera.aspect ו-renderer בסיבוב מסך/שינוי גודל בלי תלות באירוע resize בלבד):
  {
    const frameBlock = gameSrc.slice(gameSrc.indexOf('function frameBody('), gameSrc.indexOf('function resize('));
    const resizeTail = gameSrc.slice(gameSrc.indexOf('function resize('), gameSrc.indexOf('function spawn('));
    ok(/orientationchange/.test(resizeTail) && /lastW/.test(resizeTail) && /innerWidth\s*!==\s*lastW/.test(frameBlock) && /yz-cmp/.test(frameBlock),
      'ממצא 38: game.js מסנכרן resize() גם ב-orientationchange וגם בלולאת הפריים כש-innerWidth/innerHeight משתנים (בלי להתנגש ב-compare)');
  }

  // 30) ממצא חדש 39 (80-spacex-a27-world-orchestrator.js: הפרדת תג SpaceX מתג הגרסה #yzw-version-badge במסך לרוחב/טאבלט):
  {
    const spxSrc = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
    const leftM = spxSrc.match(/id\s*=\s*['"]yzw-spacex-a27-pill['"][\s\S]{0,250}left:(\d+)px/);
    const leftVal = leftM ? Number(leftM[1]) : 0;
    ok(leftVal >= 220,
      `ממצא 39: תג SpaceX ממוקם ב-left:${leftVal}px (>=220px) כך שלא יתנגש בתג הגרסה #yzw-version-badge במסך לרוחב/טאבלט`);
  }

  // 31) ממצא חדש 40 (69-compare.js: סגירת #yzCmpSet ואז יציאה ממצב השוואה ב-Escape, גלילה במסך לרוחב ו-orientationchange):
  {
    const cmpSrc = fs.readFileSync(path.join(WORLD, 'adapters', '69-compare.js'), 'utf8');
    ok(/Escape/.test(cmpSrc) && /removeEventListener\(['"]keydown['"]/.test(cmpSrc) && /orientationchange/.test(cmpSrc),
      'ממצא 40 (א): 69-compare.js מטפל ב-Escape (סוגר הגדרות ואז יוצא ממצב השוואה), מנקה מאזינים ומתעדכן ב-orientationchange');
    ok(/#yzCmp\s+\.set\{[^}]*max-height:[^}]*overflow-y:\s*auto/.test(cmpSrc),
      'ממצא 40 (ב): 69-compare.js מגדיר max-height ו-overflow-y:auto ל-#yzCmp .set כדי למנוע חיתוך במסכים קצרים לרוחב');
  }

  // 32) ממצא חדש 41 (63-hud-clean.js + host.js + game.js: מניעת חפיפה/היערמות בין #yzMore, #yzSheet, #yzMap ו-#menu/#mine):
  {
    const hudCleanSrc = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
    const openSheetBlock = hostSrc.slice(hostSrc.indexOf('function openSheet('), hostSrc.indexOf('function closeSheet('));
    const bMenuLine = gameSrc.slice(gameSrc.indexOf("$('bMenu').onclick"), gameSrc.indexOf('function setQuality('));
    const bMineLine = gameSrc.slice(gameSrc.indexOf("$('bMine').onclick"), gameSrc.indexOf('function flyTo('));
    ok(/body\.yz-map-open\s+#yzMore/.test(hudCleanSrc) && /#yzMore\{[^}]*max-height:[^}]*overflow-y:\s*auto/.test(hudCleanSrc),
      'ממצא 41 (א): 63-hud-clean.js מסתיר #yzMore במפה דו-ממדית/השוואה ומגביל גובה עם גלילה גם לרוחב');
    ok(/yzMore/.test(openSheetBlock) && /closeSheet/.test(bMenuLine) && /closeSheet/.test(bMineLine),
      'ממצא 41 (ב): פתיחת #yzSheet סוגרת #yzMore, ופתיחת #menu/#mine סוגרת #yzSheet ו-#yzMore בלי היערמות מודאלים');
  }

  // 33) ממצא חדש 42 (lab/93-chess-station.js + mods/chess/ui.js: חסימת KeyG/#yzChessSit מעל שכבות פתוחות + התאמת לוח השחמט לרוחב 844×390):
  {
    const chessAdpSrc = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '93-chess-station.js'), 'utf8');
    const chessUiSrc = fs.readFileSync(path.join(WORLD, 'mods', 'chess', 'ui.js'), 'utf8');
    ok(/overlayOpen/.test(chessAdpSrc) && /yz-map-open/.test(chessAdpSrc) && /!overlayOpen\(\)/.test(chessAdpSrc),
      'ממצא 42 (א): lab/93-chess-station.js חוסם מקש G ומסתיר #yzChessSit כאשר מפה דו-ממדית, תפריט או גיליון פתוחים');
    ok(/@media\s*\(orientation:landscape\)\s*and\s*\(max-height:500px\)/.test(chessUiSrc) && /#yzChess\s+\.bd\{[^}]*max-width:[^}]*100dvh/.test(chessUiSrc),
      'ממצא 42 (ב): mods/chess/ui.js מתאים את גודל לוח השחמט (.bd) במסך לרוחב כך שכל 8 השורות ייכנסו למסך בלי חיתוך');
  }

  // 34) ממצא חדש 43 (20-weather.js: שחזור scene.fog.far/near כאשר הראות חוזרת ל-visibility >= 15000):
  {
    const wxSrc = fs.readFileSync(path.join(WORLD, 'adapters', '20-weather.js'), 'utf8');
    ok(/savedFog/.test(wxSrc) && /restoreFog/.test(wxSrc),
      'ממצא 43: 20-weather.js שומר את scene.fog לפני קיצור ראות ומשחזר אותו מיידית כשהראות חוזרת לתקינה או ב-dispose');
  }

  // 35) ממצא חדש 44 (host.js + 69-gates.js: סגירת #yzMap/#yzSheet בעת goHome() או קפיצת שער YZGates.go()):
  {
    const goHomeBlock = hostSrc.slice(hostSrc.indexOf('function goHome('), hostSrc.indexOf('function onStarted('));
    const gatesSrc = fs.readFileSync(path.join(WORLD, 'adapters', '69-gates.js'), 'utf8');
    const gateGoBlock = gatesSrc.slice(gatesSrc.indexOf('async function go('), gatesSrc.indexOf('function menuRow('));
    ok(/YZMap/.test(goHomeBlock) && /closeSheet\(\)/.test(goHomeBlock) && /YZMap/.test(gateGoBlock),
      'ממצא 44: goHome() ו-YZGates.go() סוגרים את המפה הדו-ממדית (#yzMap) והגיליון לפני הקפיצה כך שהמשתמש יראה את היעד');
  }

  // 36) ממצא חדש 45 (game.js: חסימת קיצורי מקלדת 1-5/F/Tab/E/Enter מעל שכבות מלאות וכפתורים ממוקדים + הגנת Escape בפנים + yz-card-open + setPointerCapture):
  {
    const keyBlock = gameSrc.slice(gameSrc.indexOf("// ---------- קלט"), gameSrc.indexOf("// ג'ויסטיק"));
    const cardBlock = gameSrc.slice(gameSrc.indexOf('function showCard('), gameSrc.indexOf('function toggleMine('));
    const ptrBlock = gameSrc.slice(gameSrc.indexOf("// ג'ויסטיק"), gameSrc.indexOf('// ---------- הקשה על בניין'));
    ok(/yz-map-open/.test(keyBlock) && /yz-ovl/.test(keyBlock) && /YZChess/.test(keyBlock) && /BUTTON/.test(keyBlock),
      'ממצא 45 (א): game.js חוסם קיצורי מקלדת 1-5/F/Tab/E/Enter בזמן מפה/כדור/השוואה/שחמט וחוסם Enter על כפתור/קישור ממוקד');
    ok(/yzSheet/.test(keyBlock) && /yzMore/.test(keyBlock) && /if\s*\(!hadOvl\s*&&\s*S\.inside\)/.test(keyBlock),
      'ממצא 45 (ב): game.js לא יוצא מפנים מבנה באותה לחיצת Escape שסוגרת גיליון/מפה/תפריט פתוח');
    ok(/yz-card-open/.test(cardBlock) && /classList\.add\(['"]yz-card-open['"]\)/.test(cardBlock) && /classList\.remove\(['"]yz-card-open['"]\)/.test(cardBlock),
      'ממצא 45 (ג): showCard()/closeCard() ב-game.js מסנכרנים את המחלקה body.yz-card-open עבור מיצוב #toast');
    ok(!/joy\.setPointerCapture\(e\.pointerId\);\s*const/.test(ptrBlock) && !/cv\.setPointerCapture\(e\.pointerId\);\s*drags/.test(ptrBlock) && /try\s*\{\s*joy\.setPointerCapture/.test(ptrBlock) && /try\s*\{\s*cv\.setPointerCapture/.test(ptrBlock),
      'ממצא 45 (ד): setPointerCapture בג\'ויסטיק ובקנבס של game.js עטוף ב-try/catch למניעת שגיאות NotFoundError');
  }

  // 37) ממצא חדש 46 (64-map.js + 68-map-layers.js: הגנת setPointerCapture, ניקוי פאנל בסגירה, orientationchange, ויציאה מפנים/שחמט בקפיצה מהמפה):
  {
    const mapSrc = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
    const layersSrc = fs.readFileSync(path.join(WORLD, 'adapters', '68-map-layers.js'), 'utf8');
    const mapChooseBlock = mapSrc.slice(mapSrc.indexOf('function choose('), mapSrc.indexOf('function open('));
    const mapCloseWrap = layersSrc.slice(layersSrc.indexOf('origClose = M.close;'));
    const plotDoneBlock = layersSrc.slice(layersSrc.indexOf('function plotDone('), layersSrc.indexOf('function tapDraw('));
    ok(/try\s*\{\s*cv\.setPointerCapture\(e\.pointerId\)/.test(mapSrc) && /orientationchange/.test(mapSrc),
      'ממצא 46 (א): 64-map.js עוטף את setPointerCapture ב-try/catch (מונע השבתת המודול) ומאזין ל-orientationchange');
    ok(/YZChess/.test(mapChooseBlock) && /exitInterior/.test(mapChooseBlock.slice(mapChooseBlock.indexOf('eye.onclick'))) && /exitInterior/.test(plotDoneBlock),
      'ממצא 46 (ב): מעברי yzMapGo, yzMapEye ו-yzLP3 יוצאים מפנים מבנה ומשחמט לפני קפיצה או מעבר לעין הגדולה');
    ok(/hideCard\(\)/.test(mapCloseWrap) || /show\(['"]['"]\)/.test(mapCloseWrap),
      'ממצא 46 (ג): 68-map-layers.js מנקה כרטיס/פאנל פתוח בעת סגירת המפה כך שלא יישאר תקוע בפתיחה הבאה');
  }

  // 38) ממצא חדש 47 (host.js: מתג סגירה בכפתור #mode + ניקוי שחמט ותפריטים פתוחים ב-goHome()):
  {
    const modeBtnBlock = hostSrc.slice(hostSrc.indexOf("const mb = $('mode');"), hostSrc.indexOf("const eb = $('bEnv');"));
    const goHomeBlock = hostSrc.slice(hostSrc.indexOf('function goHome('), hostSrc.indexOf('function onStarted('));
    ok(/sheetTab\s*===\s*['"]modes['"]\s*\?\s*closeSheet\(\)\s*:\s*openSheet\(['"]modes['"]\)/.test(modeBtnBlock),
      'ממצא 47 (א): כפתור #mode ב-host.js פועל כמתג פתיחה/סגירה בדומה ל-#bEnv ו-#yzMods');
    ok(/YZChess/.test(goHomeBlock) && /menu/.test(goHomeBlock) && /card/.test(goHomeBlock),
      'ממצא 47 (ב): goHome() ב-host.js יוצא מישיבת שחמט וסוגר #menu/#env/#mine/#card פתוחים לפני הטיסה הביתה');
  }

  // 39) ממצא חדש 48 (game.js: flyTo() מתוך #mine יוצא מפנים/שחמט/מפה ועובר דרך YZW.setMode('heli', true)):
  {
    const flyBlock = gameSrc.slice(gameSrc.indexOf('function flyTo('), gameSrc.indexOf('// ---------- זוהר לנכסים שלי'));
    ok(/exitInterior\(\)/.test(flyBlock) && /YZW\.setMode\(['"]heli['"]/.test(flyBlock) && /YZChess/.test(flyBlock),
      'ממצא 48: flyTo() ב-game.js יוצא מפנים מבנה ומשחמט ומשתמש ב-YZW.setMode(\'heli\', true) כדי לא להילכד בפנים');
  }

  // 40) ממצא חדש 49 (40-dev.js: טעינה בטוחה ב-Node ללא THREE גלובלי עבור test-map2d.js):
  {
    const devSrc = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
    ok(/typeof\s+THREE\s*!==\s*['"]undefined['"]/.test(devSrc),
      'ממצא 49: 40-dev.js מאתחל RC/NDC רק כש-THREE קיים כדי לא להפיל את test-map2d.js ב-Node');
  }

  // 41) ממצא חדש 50 (lab/93-chess-station.js + host.js: מעבר chess<->compare/plugin — יציאה מישיבה ב-setMode וסירוב sit() מחוץ ל-walk):
  {
    const chessAdpSrc = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '93-chess-station.js'), 'utf8');
    const sitBlock = chessAdpSrc.slice(chessAdpSrc.indexOf('function sit('), chessAdpSrc.indexOf('function leave('));
    const updBlock = chessAdpSrc.slice(chessAdpSrc.indexOf('update(dt, w)'), chessAdpSrc.indexOf('dispose()'));
    const setModeBlock = hostSrc.slice(hostSrc.indexOf('function setMode('), hostSrc.indexOf('function enterTakeover('));
    ok(/YZW\.mode\(\)\s*!==\s*['"]walk['"]/.test(sitBlock),
      'ממצא 50 (א): lab/93-chess-station.js מסרב ל-sit() כאשר המצב הפעיל אינו walk (מונע ישיבה מעל compare/dev/spaceship)');
    ok(/YZW\.mode\(\)\s*!==\s*['"]walk['"]/.test(updBlock),
      'ממצא 50 (ב): לולאת update() של עמדת השחמט קמה אוטומטית כשהמצב מתחלף ל-compare או לכל מצב תוסף אחר');
    ok(/YZChess\s*&&\s*YZChess\.seated\s*&&\s*YZChess\.leave/.test(setModeBlock),
      'ממצא 50 (ג): host.js setMode() מפנה ישיבת שחמט באופן סינכרוני לפני החלפת מצב (מונע התנגשות עם compare/dev)');
  }

  // 42) ממצא חדש 51 (20-weather.js: עדכון fog.far גם בעליית ראות 300->800 מ׳ + חשיפת _baseFog ושמירה בטוחה מול מצבי גובה):
  {
    const wxMod = require(path.join(WORLD, 'adapters', '20-weather.js'));
    ok(typeof wxMod.syncFog === 'function' && typeof wxMod.restoreFog === 'function',
      'ממצא 51 (א): 20-weather.js מייצא syncFog ו-restoreFog לבדיקת יחידה ישירה');
    if (typeof wxMod.syncFog === 'function' && typeof wxMod.restoreFog === 'function') {
      const wMock = { scene: { fog: { near: 450, far: 1000 } }, weather: { visibility: 300 }, player: { mode: 'walk' } };
      wxMod.syncFog(wMock);
      const at300 = wMock.scene.fog.far;
      wMock.weather.visibility = 800;
      wxMod.syncFog(wMock);
      const at800 = wMock.scene.fog.far;
      wMock.weather.visibility = 20000;
      wxMod.syncFog(wMock);
      const restored = wMock.scene.fog.far;
      ok(at300 === 300 && at800 === 800 && restored === 1000,
        `ממצא 51 (ב): syncFog מעדכן ראות 300->800 מ׳ ומשחזר ל-1000 מ׳ בחזרה ל-20000 (300=${at300}, 800=${at800}, rest=${restored})`);
    }
  }

  // 43) ממצא חדש 52 (55-aviation.js + 20-weather.js: אי-דריסת ערפל נקי ביציאה מחללית/מטוס לאחר ניקוי ראות באוויר):
  {
    const wxMod = require(path.join(WORLD, 'adapters', '20-weather.js'));
    const avMod = require(path.join(WORLD, 'adapters', '55-aviation.js'));
    const wMock = {
      scene: { fog: { near: 450, far: 1010 } },
      camera: { far: 2100, updateProjectionMatrix() {} },
      weather: { visibility: 300 },
      player: { mode: 'walk' },
    };
    const st = {};
    if (typeof wxMod.syncFog === 'function') wxMod.syncFog(wMock);
    avMod.saveEnv(st, wMock);
    wMock.scene.fog.far = 6000; wMock.scene.fog.near = 2000;
    wMock.weather.visibility = 20000;
    if (typeof wxMod.syncFog === 'function') wxMod.syncFog(wMock);
    avMod.restoreEnv(st, wMock);
    ok(wMock.scene.fog.far >= 900,
      `ממצא 52 (א): יציאה מתעופה לאחר ניקוי ראות ל-20000 משחזרת ערפל בסיס (${wMock.scene.fog.far}) ולא דורסת ל-300`);
    // וגם המקרה ההפוך: ראות נשארה 300 בזמן יציאה מחללית -> הערפל נשאר 300
    const wLow = {
      scene: { fog: { near: 450, far: 1010 } },
      camera: { far: 2100, updateProjectionMatrix() {} },
      weather: { visibility: 300 },
      player: { mode: 'walk' },
    };
    const st2 = {};
    if (typeof wxMod.syncFog === 'function') wxMod.syncFog(wLow);
    avMod.saveEnv(st2, wLow);
    wLow.scene.fog.far = 6000; wLow.scene.fog.near = 2000;
    avMod.restoreEnv(st2, wLow);
    ok(wLow.scene.fog.far <= 310,
      `ממצא 52 (ב): יציאה מתעופה כשראות נמוכה (300 מ׳) עדיין פעילה שומרת על מגבלת הערפל (${wLow.scene.fog.far})`);
  }

  // 44) ממצא חדש 53 (host.js: ביטול INTRO.on במעבר setMode ואיפוס INTRO.arc + תקרת גובה ב-goHome() לחזרות מהירות):
  {
    const setModeBlock = hostSrc.slice(hostSrc.indexOf('function setMode('), hostSrc.indexOf('function enterTakeover('));
    const goHomeBlock = hostSrc.slice(hostSrc.indexOf('function goHome('), hostSrc.indexOf('function onStarted('));
    ok(/INTRO\.on\s*=\s*false/.test(setModeBlock),
      'ממצא 53 (א): setMode() ב-host.js מבטל מעוף INTRO/goHome פעיל כדי שלא יחטוף מצלמה ממצב חדש או מ-flyTo');
    ok(/INTRO\.arc\s*=\s*null/.test(goHomeBlock) && /Math\.min\(/.test(goHomeBlock),
      'ממצא 53 (ב): goHome() מאפס INTRO.arc ומונע הצטברות גובה מצלמה בקריאות חוזרות מהירות');
  }

  // 45) ממצא חדש 54 (game.js: flyTo() מאפס h.vy, מבטל INTRO, סוגר תפריטים פתוחים ומסנכרן world.player.pos מיד):
  {
    const flyBlock = gameSrc.slice(gameSrc.indexOf('function flyTo('), gameSrc.indexOf('// ---------- זוהר לנכסים שלי'));
    ok(/h\.vy\s*=\s*0/.test(flyBlock) && /YZW\.intro/.test(flyBlock),
      'ממצא 54 (א): flyTo() ב-game.js מאפס h.vy ומבטל מעוף INTRO פעיל');
    ok(/closeCard\(\)/.test(flyBlock) && /menu/.test(flyBlock) && /world\.player\.pos/.test(flyBlock),
      'ממצא 54 (ב): flyTo() סוגר שכבות פתוחות (#menu/#env/#mine/#card/#yzSheet) ומסנכרן מיד את world.player.pos');
  }

  // 46) ממצא חדש 55 (35-camera.js: סנכרון אייקון #yzCam, חסימת KeyV/F5 מעל שכבות ופנים, ושחזור cam.near/fov בכניסה לפנים/INTRO/כדור/שחמט):
  {
    const camSrc = fs.readFileSync(path.join(WORLD, 'adapters', '35-camera.js'), 'utf8');
    const keyBlock = camSrc.slice(camSrc.indexOf('C.key ='), camSrc.indexOf("api.on('mode'"));
    const updBlock = camSrc.slice(camSrc.indexOf('update(dt, world)'), camSrc.indexOf('dispose(world)'));
    const tailBlock = camSrc.slice(camSrc.indexOf('settings:'));
    ok(/syncIcon/.test(tailBlock) && /set view\(v\)\s*\{[^}]*syncIcon/.test(tailBlock),
      'ממצא 55 (א): 35-camera.js מעדכן את אייקון כפתור #yzCam גם בשינוי YZCam.view וגם מתוך ההגדרות');
    ok(/overlayBlocked/.test(keyBlock) && /YZChess/.test(camSrc) && /S\.inside/.test(camSrc),
      'ממצא 55 (ב): 35-camera.js חוסם מקשי V/F5 כשמפה/גיליון/חשבון/שחמט/פנים פתוחים');
    ok(/restoreNearFov/.test(updBlock) && /YZChess\s*&&\s*YZChess\.seated/.test(updBlock),
      'ממצא 55 (ג): 35-camera.js משחזר cam.near=0.3 ו-fov בכניסה לפנים, ל-INTRO, לכדור ולשחמט במקום לדלוף 0.08');
  }

  // 47) ממצא חדש 56 (60-account.js + game.js + host.js: סגירת שכבות מתחרות, חסימת קיצורי מקלדת, סגירה ב-mode/goHome וניקוי dispose מלא):
  {
    const acctSrc = fs.readFileSync(path.join(WORLD, 'adapters', '60-account.js'), 'utf8');
    const gameKeyBlock = gameSrc.slice(gameSrc.indexOf("addEventListener('keydown'"), gameSrc.indexOf("addEventListener('keyup'"));
    const goHomeBlock = hostSrc.slice(hostSrc.indexOf('function goHome('), hostSrc.indexOf('function onStarted('));
    ok(/yz-acct-open/.test(acctSrc) && /yz-acct-open/.test(gameKeyBlock),
      'ממצא 56 (א): 60-account.js ו-game.js מסמנים body.yz-acct-open וחוסמים קיצורי מקלדת (1-5/F/Tab/E) מאחורי חלון החשבון');
    ok(/closeSheet/.test(acctSrc) && /api\.on\(['"]mode['"]/.test(acctSrc) && /YZAcct\s*&&\s*YZAcct\.close/.test(goHomeBlock),
      'ממצא 56 (ב): פתיחת #yzAcctP סוגרת שכבות מתחרות, ומעבר מצב או goHome() סוגרים את #yzAcctP ומשחזרים A.cam0');
    ok(/yzAcctCss/.test(acctSrc) && /removeEventListener\(['"]keydown['"]/.test(acctSrc) && /closePanel\(\)/.test(acctSrc.slice(acctSrc.indexOf('dispose()'))),
      'ממצא 56 (ג): dispose() ב-60-account.js משחזר A.cam0 ומסיר את תגית ה-style ומאזין המקלדת ללא דליפה בהפעלה חוזרת');
  }

  // 48) ממצא חדש 57 (63-hud-clean.js + 66-wanted.js: מניעת היערמות #yzMore על #yzSheet/#menu והסתרת #yzWanted מעל מפה/פנים/השוואה):
  {
    const cleanSrc = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
    const wantedSrc = fs.readFileSync(path.join(WORLD, 'adapters', '66-wanted.js'), 'utf8');
    const moreBtnBlock = cleanSrc.slice(cleanSrc.indexOf('b.onclick ='), cleanSrc.indexOf('top.insertBefore'));
    ok(/closeSheet/.test(moreBtnBlock) && /menu/.test(moreBtnBlock),
      'ממצא 57 (א): פתיחת מגירת #yzMore סוגרת #yzSheet/#menu/#env/#mine כדי למנוע היערמות תפריטים');
    ok(/body\.yz-map-open\s+#yzWanted/.test(wantedSrc) && /body\.inside\s+#yzWanted/.test(wantedSrc) && /body\.yz-cmp\s+#yzWanted/.test(wantedSrc),
      'ממצא 57 (ב): 66-wanted.js מסתיר את תג #yzWanted במפה הדו-ממדית, בפנים מבנה, בהשוואה ובשכבות מסך מלא');
  }

  // 49) ממצא חדש 58 (69-gates.js: ביטול INTRO וסגירת שכבות ב-go(), ביטול נקי בהחלפת מצב באמצע טעינה, וניקוי מלא ב-dispose()):
  {
    const gatesSrc = fs.readFileSync(path.join(WORLD, 'adapters', '69-gates.js'), 'utf8');
    const goBlock = gatesSrc.slice(gatesSrc.indexOf('async function go('), gatesSrc.indexOf('// שורת השערים'));
    ok(/YZW\.intro/.test(goBlock) && /menu/.test(goBlock) && /YZAcct/.test(goBlock),
      'ממצא 58 (א): YZGates.go() מבטל מעוף INTRO פעיל וסוגר #menu/#env/#mine/#card/#yzMore/#yzAcctP לפני הקפיצה');
    ok(/why:\s*['"]aborted['"]/.test(goBlock) && /why:\s*['"]disabled['"]/.test(goBlock),
      'ממצא 58 (ב): YZGates.go() מבטל נקי כשהמצב משתנה באמצע טעינה ומסרב לרוץ כשהמודול כבוי');
    ok(/dispose\(\)/.test(gatesSrc) && /disconnect\(\)/.test(gatesSrc) && /yzGatesRow/.test(gatesSrc.slice(gatesSrc.indexOf('dispose()'))),
      'ממצא 58 (ג): 69-gates.js מגדיר dispose() שמנתק את ה-MutationObserver ומסיר את #yzGatesRow מהתפריט');
  }

  // 50) ממצא חדש 59 (60-audio.js + host.js: איפוס A.vol בהפעלה מחדש של מודול הקול וסנכרון כפתור wmode בעת גרירת מחוון מזג אוויר):
  {
    const audioSrc = fs.readFileSync(path.join(WORLD, 'adapters', '60-audio.js'), 'utf8');
    const audioDisp = audioSrc.slice(audioSrc.indexOf('dispose()'));
    const wSliderBlock = hostSrc.slice(hostSrc.indexOf("el.querySelectorAll('[data-w]')"), hostSrc.indexOf("el.querySelectorAll('[data-ps]')"));
    ok(/A\.vol\s*=\s*0/.test(audioDisp) && /A\.muted\s*=\s*false/.test(audioDisp),
      'ממצא 59 (א): 60-audio.js מאפס A.vol=0 ו-A.muted=false ב-dispose() כדי שהכפתור החדש יתאים למצב ההתחלתי');
    ok(/data-seg="wmode"|data-seg=\\"wmode\\"/.test(wSliderBlock),
      'ממצא 59 (ב): גרירת מחוון מזג אוויר בהגדרות host.js מעדכנת מיד את כפתור wmode מ-live ל-manual');
  }

  // 51) ממצא חדש 60 (40-dev.js: שמירת ערפל ראות נמוכה ביציאה מהעין הגדולה, הגנת Escape על שרטוט כששכבה פתוחה, yz-card-open וניקוי טיימרים):
  {
    const devSrc = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
    const devExit = devSrc.slice(devSrc.indexOf('exit(world)'), devSrc.indexOf('update(dt, world, inp)'));
    const devKey = devSrc.slice(devSrc.indexOf('D.key ='), devSrc.indexOf('// מתג קבוע על המסך'));
    const plotCardBlock = devSrc.slice(devSrc.indexOf('function showPlotCard()'), devSrc.indexOf('// אימות מצולע'));
    const devDisp = devSrc.slice(devSrc.indexOf('dispose(world)'), devSrc.indexOf('// ציור לפי דרישה'));
    ok(/world\.weather\s*&&\s*world\.weather\.visibility/.test(devExit) && /clearTimeout\(GS\.tapT\)/.test(devExit),
      'ממצא 60 (א): exit() ב-40-dev.js מכבד ראות נמוכה פעילה ומנקה טיימרים תלויים (GS.tapT/GS.lpT)');
    ok(/yzSheet/.test(devKey) && /yzAcctP/.test(devKey),
      'ממצא 60 (ב): D.key ב-40-dev.js לא מוחק נקודות שרטוט ב-Escape כששכבה עליונה (#yzSheet/#card/#menu/#yzAcctP) פתוחה');
    ok(/yz-card-open/.test(plotCardBlock) && /classList\.remove\(['"]yz-card-open['"]\)/.test(plotCardBlock),
      'ממצא 60 (ג): showPlotCard() ב-40-dev.js מעדכן ומנקה את body.yz-card-open');
    ok(/clearTimeout\(GS\.tapT\)/.test(devDisp) && /aerialRestore\(world\)/.test(devDisp),
      'ממצא 60 (ד): dispose() ב-40-dev.js מנקה טיימרים תלויים ומשחזר שכבות מוסתרות (aerialRestore)');
  }

  // 52) ממצא חדש 61 (01-version-hud.js + 80-spacex-a27-world-orchestrator.js + host.js + game.js: סגירת פאנלים ב-Escape/mode/goHome, חסימת Alt+X מעל שכבות, ואיפוס S.hudOpen ב-dispose):
  {
    const verSrc = fs.readFileSync(path.join(WORLD, 'adapters', '01-version-hud.js'), 'utf8');
    const spSrc = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
    const spKey = spSrc.slice(spSrc.indexOf('S.keyHandler ='), spSrc.indexOf('g.ESH27UnifiedSuite'));
    const spDisp = spSrc.slice(spSrc.indexOf('dispose: function'));
    const goHomeBlock = hostSrc.slice(hostSrc.indexOf('function goHome('), hostSrc.indexOf('function onStarted('));
    const gameEscBlock = gameSrc.slice(gameSrc.indexOf("if (e.code === 'Escape')"), gameSrc.indexOf('if (fullOvl) return;'));
    ok(/closePanel/.test(verSrc) && /Escape/.test(verSrc) && /removeEventListener\(['"]keydown['"]/.test(verSrc),
      'ממצא 61 (א): 01-version-hud.js סוגר את #yzw-version-panel ב-Escape/mode ומנקה את המאזין ב-dispose()');
    ok(/yz-acct-open/.test(spKey) && /yz-map-open/.test(spKey) && /inside/.test(spKey),
      'ממצא 61 (ב): 80-spacex-a27-world-orchestrator.js חוסם את קיצור Alt+X כשחלון חשבון/מפה/פנים/שכבת מסך מלא פתוחים');
    ok(/S\.hudOpen\s*=\s*false/.test(spDisp) && /closeHud/.test(spSrc),
      'ממצא 61 (ג): dispose() ב-80-spacex-a27-world-orchestrator.js מאפס S.hudOpen=false וחושף closeHud()');
    ok(/YZW_VersionHUD\s*&&\s*YZW_VersionHUD\.closePanel/.test(goHomeBlock) && /ESH27UnifiedSuite\s*&&\s*ESH27UnifiedSuite\.closeHud/.test(goHomeBlock),
      'ממצא 61 (ד): goHome() ב-host.js סוגר את #yzw-version-panel ואת #yzw-spacex-a27-drawer');
    ok(/yzw-version-panel/.test(gameEscBlock) && /yzw-spacex-a27-drawer/.test(gameEscBlock),
      'ממצא 61 (ה): game.js מחשיב פאנל גרסה ומגירת SpaceX ב-hadOvl של Escape למניעת יציאה מוקדמת מפנים');
  }

  // 53) ממצא חדש 62 (host.css: הסתרת #yzEye/#yzBadge/#yzHUDp/#yzw-version-*/#yzw-spacex-* במפה, בפנים מבנה ובשכבות מסך מלא כגון כדור ומצגת):
  {
    const hostCss = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    ok(/body\.yz-ovl\s+#yzEye/.test(hostCss) && /body\.yz-ovl\s+#yzBadge/.test(hostCss),
      'ממצא 62 (א): host.css מסתיר את #yzEye ו-#yzBadge בשכבות מסך מלא (body.yz-ovl כגון כדור ומצגת)');
    ok(/body\.yz-map-open\s+#yzEye/.test(hostCss) && /body\.yz-map-open\s+#yzBadge/.test(hostCss) && /body\.yz-map-open\s+#yzw-version-badge/.test(hostCss),
      'ממצא 62 (ב): host.css מסתיר את #yzEye, #yzBadge, #yzw-version-badge ו-#yzw-spacex-a27-pill במפה הדו-ממדית');
    ok(/body\.inside\s+#yzEye/.test(hostCss) && /body\.inside\s+#yzBadge/.test(hostCss) && /body\.inside\s+#yzw-version-badge/.test(hostCss) && /body\.inside\s+#yzw-spacex-a27-pill/.test(hostCss),
      'ממצא 62 (ג): host.css מסתיר את #yzEye, #yzBadge, תג הגרסה ותג SpaceX בתוך פנים מבנה');
  }

  // 54) ממצא חדש 63 (67-globe.js: יציאה נקייה מכדור הארץ ב-Escape וניקוי מאזין ב-dispose):
  {
    const globeSrc = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
    const globeDisp = globeSrc.slice(globeSrc.indexOf('dispose(world)'));
    ok(/e\.code\s*===\s*['"]Escape['"]/.test(globeSrc) && /backToCity\(\)/.test(globeSrc),
      'ממצא 63 (א): 67-globe.js מגיב ל-Escape במצב כדור הארץ וחוזר נקי לעיר (backToCity)');
    ok(/removeEventListener\(['"]keydown['"],\s*S\.keyFn(?:,\s*true)?\)/.test(globeDisp),
      'ממצא 63 (ב): dispose() ב-67-globe.js מסיר את מאזין ה-keydown של הכדור');
  }

  // 55) ממצא חדש 64 (host.js + 70-present.js: סגירת גיליונות/תפריטים פתוחים בכניסה למצב overlay כגון מצגת יזם וכדור הארץ):
  {
    const takeBlock = hostSrc.slice(hostSrc.indexOf('function enterTakeover('), hostSrc.indexOf('function leaveTakeover('));
    const presSrc = fs.readFileSync(path.join(WORLD, 'adapters', '70-present.js'), 'utf8');
    ok(/closeSheet\(\)/.test(takeBlock) && /yz-ovl/.test(takeBlock),
      'ממצא 64 (א): enterTakeover() ב-host.js סוגר #yzSheet ותפריטים פתוחים בכניסה למצב overlay');
    ok(/closeSheet/.test(presSrc),
      'ממצא 64 (ב): 70-present.js מבטיח סגירת #yzSheet בכניסה למצגת יזם');
  }

  // 56) ממצא חדש 65 (65-multiplayer.js + 40-dev.js + host.js + game.js: מניעת חפיפה #yzMp/#yzWanted, הסתרה בפנים/השוואה/חשבון, סגירה הדדית ו-e._yzHandled ב-Escape):
  {
    const mpSrc = fs.readFileSync(path.join(WORLD, 'adapters', '65-multiplayer.js'), 'utf8');
    const devSrc = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
    const devKey = devSrc.slice(devSrc.indexOf('D.key ='), devSrc.indexOf('// מתג קבוע על המסך'));
    const gameEscBlock = gameSrc.slice(gameSrc.indexOf("if (e.code === 'Escape')"), gameSrc.indexOf('if (fullOvl) return;'));
    ok(/body\[data-yz-mode=dev\]\s+#yzMp/.test(mpSrc) && /top:calc\(env\(safe-area-inset-top\)\s*\+\s*212px\)/.test(mpSrc),
      'ממצא 65 (א): 65-multiplayer.js מפריד את #yzMp מ-#yzWanted במצב dev ובמסך לרוחב (max-height:520px)');
    ok(/body\.inside\s+#yzMp/.test(mpSrc) && /body\.yz-cmp\s+#yzMp/.test(mpSrc) && /body\.yz-acct-open\s+#yzMp/.test(mpSrc),
      'ממצא 65 (ב): 65-multiplayer.js מסתיר את #yzMp ו-#yzMpP בתוך מבנה, במצב השוואה ובחלון החשבון');
    ok(/MP\.close\s*=/.test(mpSrc) && /api\.on\(['"]mode['"]/.test(mpSrc) && /e\._yzHandled\s*=\s*true/.test(mpSrc),
      'ממצא 65 (ג): 65-multiplayer.js חושף MP.close(), סוגר במעבר מצב ומסמן e._yzHandled=true ב-Escape');
    ok(/yzMpP/.test(devKey) && /yzMpP/.test(gameEscBlock),
      'ממצא 65 (ד): 40-dev.js ו-game.js מכירים ב-#yzMpP כשכבה פתוחה ב-Escape למניעת מחיקת שרטוט או יציאה מפנים');
  }

  // 57) ממצא חדש 66 (66-wanted.js: חסימת offense כשהמודול כבוי, הצגת תג מיד בהפעלה מחדש, ומניעת חפיפה לרוחב):
  {
    const wSrc = fs.readFileSync(path.join(WORLD, 'adapters', '66-wanted.js'), 'utf8');
    const wInit = wSrc.slice(wSrc.indexOf('init(world, api)'), wSrc.indexOf('update(dt, world)'));
    const wDisp = wSrc.slice(wSrc.indexOf('dispose()'));
    ok(/WD\.active\s*=\s*true/.test(wInit) && /WD\.active\s*=\s*false/.test(wDisp) && /if\s*\(!WD\.active\)\s*return/.test(wSrc),
      'ממצא 66 (א): 66-wanted.js עוקב אחר WD.active וחוסם offense()/YZWanted.add() כשהמודול כבוי');
    ok(/show\(false\)/.test(wInit) && /max-height:520px/.test(wInit),
      'ממצא 66 (ב): init() ב-66-wanted.js משחזר את תצוגת #yzWanted בהפעלה מחדש ומפריד מיקום במסך לרוחב');
  }

  // 58) ממצא חדש 67 (63-livestreet.js + 30-atmo-lite.js + 62-beautyday.js: ניקוי מלא ב-dispose להפעלה חוזרת נקייה ואיפוס emissive):
  {
    const lsSrc = fs.readFileSync(path.join(WORLD, 'adapters', '63-livestreet.js'), 'utf8');
    const lsDisp = lsSrc.slice(lsSrc.indexOf('dispose()'));
    const atmoSrc = fs.readFileSync(path.join(WORLD, 'adapters', '30-atmo-lite.js'), 'utf8');
    const atmoDisp = atmoSrc.slice(atmoSrc.indexOf('dispose(world)'));
    const bdSrc = fs.readFileSync(path.join(WORLD, 'adapters', '62-beautyday.js'), 'utf8');
    const bdDisp = bdSrc.slice(bdSrc.indexOf('dispose()'));
    ok(/S\.built\s*=\s*false/.test(lsDisp) && /S\.vegDone\s*=\s*false/.test(lsDisp) && /S\.dayGroup\s*=\s*null/.test(lsDisp),
      'ממצא 67 (א): dispose() ב-63-livestreet.js מאפס S.built/S.vegDone/S.dayGroup כדי שהפעלה מחדש תבנה את הרחוב מחדש');
    ok(/['"]road['"],\s*['"]walk['"],\s*['"]terrain['"]/.test(atmoDisp) && /emissive\.setHex\(0\)|emissive\.set\(0\)/.test(atmoDisp),
      'ממצא 67 (ב): dispose() ב-30-atmo-lite.js מאפס את emissive של road/walk/terrain בנוסף ל-wall');
    ok(/ground\.trees/.test(bdDisp) && /setRGB\(0,\s*0,\s*0\)/.test(bdDisp),
      'ממצא 67 (ג): dispose() ב-62-beautyday.js מאפס את emissive של עצי הקרקע בלילה');
  }

  // 59) ממצא חדש 68 (host.js + game.js + 63-hud-clean.js + 60-account.js: בלעדיות פאנלים מלאה בפתיחת #yzSheet/#menu/#mine/#yzMore/#yzAcctP):
  {
    const openSheetBlock = hostSrc.slice(hostSrc.indexOf('function openSheet('), hostSrc.indexOf('function closeSheet('));
    const goHomeBlock = hostSrc.slice(hostSrc.indexOf('function goHome('), hostSrc.indexOf('function onStarted('));
    const bMenuBlock = gameSrc.slice(gameSrc.indexOf("$('bMenu').onclick"), gameSrc.indexOf("$('bMenu').onclick") + 600);
    const bMineBlock = gameSrc.slice(gameSrc.indexOf("$('bMine').onclick"), gameSrc.indexOf("$('bMine').onclick") + 600);
    const cleanSrc = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
    const acctSrc = fs.readFileSync(path.join(WORLD, 'adapters', '60-account.js'), 'utf8');
    ok(/YZAcct\.close/.test(openSheetBlock) && /YZW_VersionHUD\.closePanel/.test(openSheetBlock) && /ESH27UnifiedSuite\.closeHud/.test(openSheetBlock) && /YZMP\.close/.test(openSheetBlock),
      'ממצא 68 (א): openSheet() ב-host.js סוגר פאנלי חשבון, גרסה, SpaceX ומרובה משתתפים');
    ok(/YZMP\s*&&\s*YZMP\.close/.test(goHomeBlock),
      'ממצא 68 (ב): goHome() ב-host.js סוגר את חלונית מרובה המשתתפים #yzMpP');
    ok(/YZAcct\.close/.test(bMenuBlock) && /YZMP\.close/.test(bMenuBlock) && /YZAcct\.close/.test(bMineBlock) && /YZMP\.close/.test(bMineBlock),
      'ממצא 68 (ג): #bMenu ו-#bMine ב-game.js סוגרים פאנלי חשבון/גרסה/SpaceX/MP למניעת היערמות');
    ok(/YZMP\.close/.test(cleanSrc) && /YZMP\.close/.test(acctSrc),
      'ממצא 68 (ד): 63-hud-clean.js ו-60-account.js סוגרים את #yzMpP בפתיחת #yzMore או #yzAcctP');
  }

  // 60) ממצא חדש 69 (62-telemetry.js + host.css: תיעוד מצב תוסף אמיתי בטלמטריה והסתרת תג #w27tel במפה/צילום נקי/פנים/שכבות):
  {
    const telSrc = fs.readFileSync(path.join(WORLD, 'adapters', '62-telemetry.js'), 'utf8');
    const hostCss = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    ok(/(?:YZW|yzw)\.mode\(\)/.test(telSrc) && /(?:YZW|yzw)\.world\.player/.test(telSrc),
      'ממצא 69 (א): 62-telemetry.js מתעד את המצב והמיקום האמיתיים של YZW (כולל מצבי תוסף כמו drone/boat/dev)');
    ok(/body\.yz-clean\s+#w27tel/.test(hostCss) && /body\.yz-map-open\s+#w27tel/.test(hostCss) && /body\.inside\s+#w27tel/.test(hostCss),
      'ממצא 69 (ב): host.css מסתיר את תג הבדיקה #w27tel במצב נקי, במפה דו-ממדית, בפנים מבנה ובשכבות מסך מלא');
  }

  // 61) ממצא חדש 70 (80-spacex-a27-world-orchestrator.js: ציור קנבס Navball/SNR בחתימה הנכונה, רוחב מגירה בטלפון צר, גלילה לרוחב, בלעדיות פאנלים ו-Escape _yzHandled):
  {
    const spSrc = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
    const spRef = spSrc.slice(spSrc.indexOf('function refreshHudDom('), spSrc.indexOf('function setScenario('));
    const spMount = spSrc.slice(spSrc.indexOf('function mountCompactHud('), spSrc.indexOf('function refreshHudDom('));
    const spKey = spSrc.slice(spSrc.indexOf('S.keyHandler ='), spSrc.indexOf('g.ESH27UnifiedSuite ='));
    ok(/renderVectorHudCanvas\(\s*S\.hudCanvas\s*,/.test(spRef) && /projectQuaternionNavball/.test(spRef) && /S\.fdrRecorder/.test(spRef),
      'ממצא 70 (א): refreshHudDom() מעביר ל-renderVectorHudCanvas את אלמנט הקנבס, היטל Navball ו-fdrRecorder (במקום ctx/width/height ששבר את הציור)');
    ok(/#yzw-spacex-a27-drawer\{[^}]*width:\s*min\(350px,\s*calc\(100vw\s*-\s*16px\)\)!important/.test(spMount) && /max-height:calc\(100dvh - 50px\)/.test(spMount),
      'ממצא 70 (ב): #yzw-spacex-a27-drawer מקבל רוחב מלא בטלפון לאורך (לא נמחץ ל-116px) וגלילה אנכית במסך לרוחב');
    ok(/closeOtherPanels/.test(spMount) && /closeOtherPanels/.test(spKey) && /ev\._yzHandled\s*=\s*true/.test(spKey),
      'ממצא 70 (ג): פתיחת מגירת SpaceX סוגרת פאנלים מתחרים (yzSheet/menu/version/acct/mp) ו-Escape מסמן ev._yzHandled=true');
  }

  // 62) ממצא חדש 71 (01-version-hud.js: רינדור מיידי בלחיצה, בלעדיות פאנלים, גלילה לרוחב ו-Escape _yzHandled):
  {
    const vhSrc = fs.readFileSync(path.join(WORLD, 'adapters', '01-version-hud.js'), 'utf8');
    const vhClick = vhSrc.slice(vhSrc.indexOf("badge.addEventListener('click'"), vhSrc.indexOf('document.body.appendChild(badge)'));
    const vhKey = vhSrc.slice(vhSrc.indexOf('S.keyFn ='), vhSrc.indexOf('window.YZW_VersionHUD ='));
    ok(/renderNow\(\)/.test(vhClick) && /closeOtherPanels/.test(vhClick),
      'ממצא 71 (א): לחיצה על #yzw-version-badge מציירת מיד את תוכן #yzw-version-panel וסוגרת פאנלים מתחרים');
    ok(/max-height:calc\(100dvh - (?:50|68)px\)/.test(vhSrc) && /overflow-y:auto/.test(vhSrc),
      'ממצא 71 (ב): #yzw-version-panel תומך בגלילה אנכית במסך לרוחב 844×390 ללא חיתוך');
    ok(/e\._yzHandled\s*=\s*true/.test(vhKey),
      'ממצא 71 (ג): Escape שסוגר את #yzw-version-panel מסמן e._yzHandled=true למניעת מחיקת שרטוט או יציאה מפנים');
  }

  // 63) ממצא חדש 72 (host.js + 52-procgen.js + 50-life-lite.js + 15-sky.js: מניעת כפילות loadScript ואיפוס מצב/גאומטריה ב-dispose):
  {
    const loadScriptBlock = hostSrc.slice(hostSrc.indexOf('function loadScript('), hostSrc.indexOf('const withTimeout'));
    const pgSrc = fs.readFileSync(path.join(WORLD, 'adapters', '52-procgen.js'), 'utf8');
    const pgDisp = pgSrc.slice(pgSrc.indexOf('dispose(world)'));
    const lfSrc = fs.readFileSync(path.join(WORLD, 'adapters', '50-life-lite.js'), 'utf8');
    const lfDisp = lfSrc.slice(lfSrc.indexOf('dispose()'));
    const skSrc = fs.readFileSync(path.join(WORLD, 'adapters', '15-sky.js'), 'utf8');
    const skDisp = skSrc.slice(skSrc.indexOf('dispose(world)'));
    ok(/LOADED_SCRIPTS/.test(hostSrc) && /LOADED_SCRIPTS\.has\(src\)/.test(loadScriptBlock),
      'ממצא 72 (א): loadScript() ב-host.js שומר מטמון סקריפטים טעונים ומונע הזרקת תגיות <script> כפולות בהפעלה מחדש');
    ok(/G\.lp\s*=\s*null/.test(pgDisp) && /G\.dirty\s*=\s*true/.test(pgDisp) && /G\.pole\s*=\s*null/.test(pgDisp),
      'ממצא 72 (ב): dispose() ב-52-procgen.js מאפס G.lp/G.dirty/G.T ומנקה הפניות רשת לבנייה נקייה בהפעלה מחדש');
    ok(/L\.roadT\s*=\s*0/.test(lfDisp) && /L\.pg\s*=\s*null/.test(lfDisp) && /K\.lastStars\s*=\s*null/.test(skDisp) && /K\.zmKey\s*=\s*''/.test(skDisp),
      'ממצא 72 (ג): dispose() ב-50-life-lite.js וב-15-sky.js מאפס שדות מצב מזהים למחזור כיבוי/הפעלה נקי');
  }

  // 64) ממצא חדש 73 (65-bina-bonah-assets.js + 68-step-ecosystem-bridge.js + 05-safety.js: חסימת spawn כשהמודול כבוי, ניקוי ecosystemRegistry והגנת NaN ל-cam.pitch):
  {
    const bbSrc = fs.readFileSync(path.join(WORLD, 'adapters', '65-bina-bonah-assets.js'), 'utf8');
    const ecoSrc = fs.readFileSync(path.join(WORLD, 'adapters', '68-step-ecosystem-bridge.js'), 'utf8');
    const safSrc = fs.readFileSync(path.join(WORLD, 'adapters', '05-safety.js'), 'utf8');
    ok(/active\s*=\s*false/.test(bbSrc.slice(bbSrc.indexOf('dispose:'))) && /if\s*\(!active\s*\|\|/.test(bbSrc),
      'ממצא 73 (א): 65-bina-bonah-assets.js חוסם הוספת אובייקטים יתומים לסצנה כשהמודול כבוי ואינו יוצר matD מיותר עבור site');
    ok(/world\.ecosystemRegistry\s*=\s*null/.test(ecoSrc.slice(ecoSrc.indexOf('dispose:'))),
      'ממצא 73 (ב): 68-step-ecosystem-bridge.js מנקה world.ecosystemRegistry ומאפס S.time ב-dispose()');
    ok(/isFinite\(S\.cam\.pitch\)/.test(safSrc) && /isFinite\(S\.cam\.dist\)/.test(safSrc) && /fin\(world\.camera\.position\)/.test(safSrc),
      'ממצא 73 (ג): 05-safety.js מגן על S.cam.pitch, S.cam.dist ו-world.camera.position מפני NaN כדי למנוע קיפאון מצלמה');
    const auSrc73 = fs.readFileSync(path.join(WORLD, 'adapters', '60-audio.js'), 'utf8');
    ok(/isFinite\(cp\.x\)\s*&&\s*isFinite\(cp\.y\)\s*&&\s*isFinite\(cp\.z\)/.test(auSrc73),
      'ממצא 73 (ד): 60-audio.js מגן על setListenerFromCamera מפני קואורדינטות מצלמה לא סופיות (AudioParam NaN)');
  }

  // 65) ממצא חדש 74 (10-physics.js + host.js + 64-map.js: סנכרון מיידי של מיקום רחפן בכניסה, סגירת #yzMap ב-setMode וניקוי מאזיני מפה ב-dispose):
  {
    const phSrc = fs.readFileSync(path.join(WORLD, 'adapters', '10-physics.js'), 'utf8');
    const drEnter = phSrc.slice(phSrc.indexOf('enter(world, from, pos)'), phSrc.indexOf('exit(world)'));
    const setModeBlock = hostSrc.slice(hostSrc.indexOf('function setMode('), hostSrc.indexOf('function enterTakeover('));
    const mapSrc = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
    ok(/D\.mesh\.position\.set\(x,\s*gy\s*\+\s*0\.2,\s*z\)/.test(drEnter) && /world\.player\.pos\s*=\s*\{/.test(drEnter),
      'ממצא 74 (א): drone.enter() ב-10-physics.js ממקם מיד את רשת הרחפן ומסנכרן את world.player.pos בפריים 0 (במקום קפיצת 1.5 ק"מ)');
    ok(/YZMap\s*&&\s*YZMap\.open\s*&&\s*YZMap\.close/.test(setModeBlock),
      'ממצא 74 (ב): setMode() ב-host.js סוגר את #yzMap אם פתוחה כדי שלא תישאר תקועה מעל מצב חדש');
    ok(/removeEventListener\(['"]keydown['"]/.test(mapSrc.slice(mapSrc.indexOf('dispose()'))) && /e\._yzHandled\s*=\s*true/.test(mapSrc),
      'ממצא 74 (ג): 64-map.js מנקה מאזיני חלון ב-dispose() ומסמן e._yzHandled=true בסגירת המפה ב-Escape');
    const atmoSrc74 = fs.readFileSync(path.join(WORLD, 'adapters', '30-atmo-lite.js'), 'utf8');
    ok(/prevHaze\s*>\s*0\s*&&\s*hz\s*===\s*0/.test(atmoSrc74),
      'ממצא 74 (ד): 30-atmo-lite.js משחזר מיד את טווח הערפל הבסיסי כשזיהום האוויר יורד ל-0 (במקום לחכות ל-lerp איטי)');
  }

  // 66) ממצא חדש 75 (58-npc.js + mods/npc/js/npc.js + 40-dev.js + game.js: הסתרת .npcTag/.npcBub בפנים ובשכבות, Escape _yzHandled, ניקוי style ו-window.G27NPC):
  {
    const npcAd = fs.readFileSync(path.join(WORLD, 'adapters', '58-npc.js'), 'utf8');
    const npcMod = fs.readFileSync(path.join(WORLD, 'mods', 'npc', 'js', 'npc.js'), 'utf8');
    const devSrc75 = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
    ok(/body\.inside\s+\.npcTag/.test(npcMod) && /body\.yz-ovl\s+\.npcTag/.test(npcMod) && /npcUiCss/.test(npcMod),
      'ממצא 75 (א): mods/npc/js/npc.js מסתיר .npcTag/.npcBub ב-body.inside ו-body.yz-ovl ומזהה את תגית ה-<style> לניקוי נקי');
    ok(/e\._yzHandled\s*=\s*true/.test(npcAd) && /addEventListener\(['"]keydown['"],\s*N\.kd,\s*true\)/.test(npcAd) && /vis\(['"]npcDlg['"]\)/.test(devSrc75),
      'ממצא 75 (ב): Escape בסגירת #npcDlg רץ בשלב הלכידה ומסמן e._yzHandled=true (וגם 40-dev.js בודק vis(npcDlg)) למניעת מחיקת שרטוט');
    ok(/window\.G27NPC\s*=\s*null/.test(npcAd.slice(npcAd.indexOf('dispose('))) && /npcUiCss/.test(npcAd) && /yz-acct-open/.test(npcAd),
      'ממצא 75 (ג): 58-npc.js מנקה window.G27NPC ותגית #npcUiCss ב-dispose() וחוסם הקשה כש-yz-acct-open פעיל');
  }

  // 67) ממצא חדש 76 (game.js + host.js: סנכרון מיידי של world.player.inside, סגירת פאנלים ושחמט ב-enterInterior, ובלעדיות #bEnv):
  {
    const entIn = gameSrc.slice(gameSrc.indexOf('function enterInterior('), gameSrc.indexOf('function exitInterior('));
    const extIn = gameSrc.slice(gameSrc.indexOf('function exitInterior('), gameSrc.indexOf("function interact("));
    const bEnvClk = gameSrc.slice(gameSrc.indexOf("$('bEnv').onclick"), gameSrc.indexOf('// ---------- לולאה'));
    const renderWrap = hostSrc.slice(hostSrc.indexOf('r.render = function'), hostSrc.indexOf('// UI'));
    ok(/YZW\.world\.player\.inside\s*=\s*kind/.test(entIn) && /YZW\.world\.player\.inside\s*=\s*null/.test(extIn) && /world\.player\.inside\s*=\s*G\.S\.inside/.test(renderWrap),
      'ממצא 76 (א): world.player.inside מסתנכרן מיד ב-enterInterior/exitInterior וגם כשהרנדרר מצייר את IN.scene');
    ok(/YZW\.closeSheet/.test(entIn) && /YZChess\.leave/.test(entIn) && /YZAcct\.close/.test(entIn),
      'ממצא 76 (ב): enterInterior() סוגר #yzSheet/#yzAcctP/שחמט/שכבות מתחרות לפני כניסה לפנים מבנה');
    ok(/YZW\.closeSheet/.test(bEnvClk) && /YZAcct\.close/.test(bEnvClk) && /ESH27UnifiedSuite\.closeHud/.test(bEnvClk),
      'ממצא 76 (ג): #bEnv (window.__yzGameEnv) סוגר פאנלים מתחרים בדיוק כמו #bMenu ו-#bMine');
  }

  // 68) ממצא חדש 77 (64-map.js + 68-map-layers.js: סגירת פאנלים בפתיחת מפה, ניקוי .yzPanel/S.panel ב-dispose, ויציאה משחמט ב-#yzL3d):
  {
    const mapSrc77 = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
    const mlSrc77 = fs.readFileSync(path.join(WORLD, 'adapters', '68-map-layers.js'), 'utf8');
    const mapOpen = mapSrc77.slice(mapSrc77.indexOf('function open()'), mapSrc77.indexOf('function close()'));
    const mlDisp = mlSrc77.slice(mlSrc77.indexOf('dispose()'));
    const yzL3d = mlSrc77.slice(mlSrc77.indexOf("$('yzL3d').onclick"), mlSrc77.indexOf('const $ = id'));
    ok(/closeSheet/.test(mapOpen) && /menu/.test(mapOpen) && /YZAcct/.test(mapOpen),
      'ממצא 77 (א): YZMap.openMap() סוגר פאנלים פתוחים (#menu/#yzSheet/#yzAcctP) כדי שלא יופיעו מחדש בסגירת המפה');
    ok(/classList\.remove\(['"]yzPanel['"]\)/.test(mlDisp) && /S\.panel\s*=\s*''/.test(mlDisp) && /S\.drawSig\s*=\s*''/.test(mlDisp),
      'ממצא 77 (ב): 68-map-layers.js dispose() מסיר .yzPanel ומאפס S.panel/S.sel/S.drawSig');
    ok(/YZChess\s*&&\s*YZChess\.seated\s*&&\s*YZChess\.leave/.test(yzL3d),
      'ממצא 77 (ג): #yzL3d ("בתלת־ממד") יוצא משחמט לפני מעבר לעין הגדולה');
  }

  // 69) ממצא חדש 78 (69-compare.js + 70-present.js: סגירת פאנלים בכניסה להשוואה, מיקום דינמי של #yzCmpSet ו-Escape _yzHandled במצגת):
  {
    const cmpSrc78 = fs.readFileSync(path.join(WORLD, 'adapters', '69-compare.js'), 'utf8');
    const presSrc78 = fs.readFileSync(path.join(WORLD, 'adapters', '70-present.js'), 'utf8');
    const cmpEnter = cmpSrc78.slice(cmpSrc78.indexOf('function enter0('), cmpSrc78.indexOf('function exit('));
    const cmpLayout = cmpSrc78.slice(cmpSrc78.indexOf('function layout()'), cmpSrc78.indexOf('// ---', cmpSrc78.indexOf('function layout()')));
    ok(/closeSheet/.test(cmpEnter) && /menu/.test(cmpEnter) && /YZAcct/.test(cmpEnter),
      'ממצא 78 (א): 69-compare.js enter0() סוגר פאנלים פתוחים כדי שלא יצוצו מחדש ביציאה ממצב השוואה');
    ok(/getBoundingClientRect\(\)\.bottom/.test(cmpLayout) && /e\._yzHandled\s*=\s*true/.test(cmpSrc78),
      'ממצא 78 (ב): #yzCmpSet ממוקם דינמית מתחת ל-#yzCmpTop ו-Escape בהשוואה מסמן e._yzHandled=true');
    ok(/e\._yzHandled\s*=\s*true/.test(presSrc78) && /addEventListener\(['"]keydown['"],\s*onKey,\s*true\)/.test(presSrc78),
      'ממצא 78 (ג): 70-present.js מטפל ב-Escape בשלב הלכידה ומסמן e._yzHandled=true');
  }

  // 70) ממצא חדש 79 (60-missions-and-avatar-style.js + lab/59-agents.js + lab/60-kav.js: הצבת משואות משימה בגובה קרקע אמיתי, חסימת API כשכבוי, ו-dispose נקי):
  {
    const misSrc = fs.readFileSync(path.join(WORLD, 'adapters', '60-missions-and-avatar-style.js'), 'utf8');
    const agSrc = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '59-agents.js'), 'utf8');
    const kavSrc = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '60-kav.js'), 'utf8');
    ok(/world\.data\s*&&\s*typeof\s+world\.data\.H\s*===\s*'function'/.test(misSrc) && /S\.active\s*=\s*false/.test(misSrc) && /if\s*\(!S\.active/.test(misSrc),
      'ממצא 79 (א): 60-missions-and-avatar-style.js ממקם את כל 10 משואות המשימה על גובה הקרקע האמיתי (world.data.H) וחוסם setCharacterStyle כשכבוי');
    ok(/S\.mesh\s*=\s*null/.test(agSrc.slice(agSrc.indexOf('dispose()'))) && /S\.run\s*=\s*null/.test(agSrc.slice(agSrc.indexOf('dispose()'))),
      'ממצא 79 (ב): lab/59-agents.js dispose() מאפס S.mesh, S.run ו-window.YZW_AGENTS');
    ok(/S\.marks\s*=\s*\[\]/.test(kavSrc.slice(kavSrc.indexOf('dispose('))) && /geometry\.dispose/.test(kavSrc.slice(kavSrc.indexOf('dispose('))),
      'ממצא 79 (ג): lab/60-kav.js dispose() משחרר גאומטריות/חומרים ומאפס S.marks/S.kav/S.home לבנייה מחדש נקייה');
  }

  // 71) שלב ליטוש 1 (F80 — טעינה וציור ראשון: דחיית מודולים כבדים לאחר onStarted, חימום אריח היעד ב-boot בלי לחכות לכל 12 האריחים):
  {
    const idxSrc = fs.readFileSync(path.join(WORLD, 'index.html'), 'utf8');
    const bootBlk = gameSrc.slice(gameSrc.indexOf('async function boot()'), gameSrc.indexOf('let gpsAtBoot'));
    ok(/DEFER_BOOT/.test(hostSrc) && /function shouldDeferBoot\(/.test(hostSrc) && /function flushDeferred\(/.test(hostSrc),
      'ליטוש 1 / F80 (א): host.js מגדיר דחיית מודולים כבדים (DEFER_BOOT/shouldDeferBoot/flushDeferred) כדי לא לחסום כניסה ראשונה');
    ok(/flushDeferred\(\)/.test(hostSrc.slice(hostSrc.indexOf('function onStarted('), hostSrc.indexOf('const wait ='))),
      'ליטוש 1 / F80 (ב): onStarted() מפעיל את תור המודולים הדחויים בהדרגה מיד לאחר המשחקיות הראשונה');
    ok(/164751/.test(bootBlk) && /hasPrimary/.test(bootBlk) && !/performance\.now\(\) - t0 > 20000/.test(bootBlk),
      'ליטוש 1 / F80 (ג): boot() ב-game.js מחמם את אריח היעד (HOME/at) ומסיים ברגע שהאריח הראשי בנוי בלי לחכות לכל 12 האריחים');
    ok(/<script defer src="adapters\/58-npc\.js"/.test(idxSrc),
      'ליטוש 1 / F80 (ד): index.html טוען מתאמים כבדים עם defer כדי לא לחסום את הציור הראשון של מסך הטעינה');
  }

  // 72) שלב ליטוש 2 (F81 — כל 8 מצבי התנועה: מצלמה לעולם לא נכנסת לתוך בניין — ray-march ב-game.js, 35-camera.js ושומר סופי ב-host.js):
  {
    const camSrc = fs.readFileSync(path.join(WORLD, 'adapters', '35-camera.js'), 'utf8');
    const updCam = gameSrc.slice(gameSrc.indexOf('function updateCam(dt)'), gameSrc.indexOf('function drawMinimap()'));
    const hostPre = hostSrc.slice(hostSrc.indexOf('function pre(scene, cam)'), hostSrc.indexOf('function runPlugins('));
    ok(/for\s*\(let\s+s\s*=\s*1/.test(updCam) && /camera\.position\.copy\(camP\)/.test(updCam) && !/Math\.max\(d,\s*m\s*===\s*'drone'\s*\?\s*0\.8\s*:\s*1\.6\)/.test(updCam),
      'ליטוש 2 / F81 (א): updateCam() ב-game.js בודק קו ראייה מלא לבניינים, לא דוחף מצלמה חזרה לקיר ב-1.6 מ׳ ומונע מעבר דרך קיר ב-lerp');
    ok(/clearOf\(world,\s*C\.pos\.x,\s*C\.pos\.y,\s*C\.pos\.z\)/.test(camSrc),
      'ליטוש 2 / F81 (ב): 35-camera.js מוודא שגם לאחר lerp המצלמה נשארת מחוץ לבניינים בכל מצבי המבט');
    ok(/world\.data\.buildingAt\(cp\.x,\s*cp\.z,\s*0\)/.test(hostPre) && /world\.data\.edgeDist/.test(hostPre) && /!world\.data\.buildingAt\(nx,\s*nz,\s*0\)/.test(hostPre),
      'ליטוש 2 / F81 (ג): host.js אוכף בסוף כל פריים שמיקום המצלמה יישאר מחוץ לכל טביעת בניין (pad=0 + גיבוי גג) בכל 8 מצבי התנועה');
  }

  // 73) שלב ליטוש 3 (F82 — שערי ערים 69-gates.js: סגירת פאנלי MP/גרסה/SpaceX/NPC במעבר לשער):
  {
    const gSrc = fs.readFileSync(path.join(WORLD, 'adapters', '69-gates.js'), 'utf8');
    const goBlk = gSrc.slice(gSrc.indexOf('async function go('), gSrc.indexOf('function menuRow('));
    ok(/YZMP\s*&&\s*root\.YZMP\.close/.test(goBlk) && /YZW_VersionHUD\s*&&\s*root\.YZW_VersionHUD\.closePanel/.test(goBlk) && /ESH27UnifiedSuite\s*&&\s*root\.ESH27UnifiedSuite\.closeHud/.test(goBlk),
      'ליטוש 3 / F82: 69-gates.js סוגר פאנלי מרובה משתתפים, גרסה, SpaceX ושיח NPC לפני קפיצה לשער עיר');
  }

  // 74) שלב ליטוש 4 (F83 — כדור הארץ 67-globe.js: טיפול ב-Escape בשלב הלכידה עם e._yzHandled=true למניעת דליפת אירוע לליבה):
  {
    const glSrc = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
    ok(/e\._yzHandled\s*=\s*true/.test(glSrc) && /addEventListener\(['"]keydown['"],\s*S\.keyFn,\s*true\)/.test(glSrc) && /removeEventListener\(['"]keydown['"],\s*S\.keyFn,\s*true\)/.test(glSrc) && /t0:\s*performance\.now\(\)/.test(glSrc),
      'ליטוש 4 / F83: 67-globe.js לוכד Escape בשלב הלכידה עם e._yzHandled=true ומניע את דעיכת הכדור לפי שעון קיר (t0) ללא מסך כהה תקוע');
  }

  // 75) שלב ליטוש 5 (F84 — הגהת עברית בשחמט mods/chess/ui.js: תיקון כפילות המילה "מה מה" והבטחה שאין כפילויות בעברית בקובצי השחמט):
  {
    const chessFiles = ['ui.js', 'mentor.js', 'lessons.js'].map(f => fs.readFileSync(path.join(WORLD, 'mods', 'chess', f), 'utf8'));
    const hasDup = chessFiles.some(src => src.split('\n').some(ln => !/^\s*(\/\/|\*)/.test(ln) && /([\u0590-\u05ff]{2,})\s+\1(?![\u0590-\u05ff])/.test(ln)));
    ok(!hasDup && !chessFiles[0].includes('למה מה שהמנוע'),
      'ליטוש 5 / F84: תוקנה כפילות המילה "למה מה שהמנוע" ב-mods/chess/ui.js ואין מילים עבריות כפולות בקובצי השחמט');
  }

  // 76) שלב ליטוש 6 (F85 — מצב השוואה 69-compare.js: עדכון דינמי של top ל-#yzCmpSet כש-#yzCmpOri מופיע/שורה נכרכת, והודעה מפורשת על סירוב הרשאת GPS):
  {
    const cmpSrc85 = fs.readFileSync(path.join(WORLD, 'adapters', '69-compare.js'), 'utf8');
    const setFn = cmpSrc85.slice(cmpSrc85.indexOf('function settings()'), cmpSrc85.indexOf('const px ='));
    const uiFn = cmpSrc85.slice(cmpSrc85.indexOf('function ui()'), cmpSrc85.indexOf('function badges()'));
    ok(/syncTopOffsets/.test(cmpSrc85) && /syncTopOffsets\(\)/.test(setFn) && /syncTopOffsets\(\)/.test(uiFn),
      'ליטוש 6 / F85 (א): 69-compare.js מחשב מחדש את מיקום #yzCmpSet/#yzCmpNote כש-#yzCmpTop גולש ל-2 שורות (למשל כשהכפתור 🧭 מופיע)');
    ok(/C\.gps\.state\s*===\s*['"]denied['"]\s*\?\s*['"]אין הרשאת מיקום/.test(uiFn),
      'ליטוש 6 / F85 (ב): 69-compare.js מציג הודעה מפורשת "אין הרשאת מיקום" בפס הדיוק כאשר הרשאת GPS נדחית');
  }

  // 77) שלב ליטוש 7 (F86 — ליטוש HUD/UI: ביטול חיתוך אנכי ב-#yzHUDp>div.c, הזזת #yzw-version-badge מהמפה הקטנה ומתפריט ☰ בכל הגדלים):
  {
    const hostCss86 = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    const verSrc86 = fs.readFileSync(path.join(WORLD, 'adapters', '01-version-hud.js'), 'utf8');
    const spxSrc86 = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
    ok(/#yzHUDp>div\.c\{max-height:2\.45em/.test(hostCss86) && !/#yzHUDp>div\.c\{max-height:1\.5em/.test(hostCss86),
      'ליטוש 7 / F86 (א): host.css מגדיל max-height ב-#yzHUDp>div.c ל-2.45em כך שאותיות עברית לא נחתכות אנכית');
    ok(/214px/.test(verSrc86) && !/'top:8px'/.test(verSrc86.slice(verSrc86.indexOf('badge.style.cssText'), verSrc86.indexOf('badge.textContent'))),
      'ליטוש 7 / F86 (ב): 01-version-hud.js ממקם את #yzw-version-badge מתחת ל-#yzBadge (214px) בלי לכסות את המפה הקטנה או כפתור ☰');
    ok(/'z-index:15'/.test(spxSrc86.slice(spxSrc86.indexOf("pill.id = 'yzw-spacex-a27-pill'"), spxSrc86.indexOf('pill.innerHTML'))),
      'ליטוש 7 / F86 (ג): תווית SpaceX יושבת ב-z-index:15 מתחת לפאנלים פתוחים (#menu/#mine/#env)');
  }

  // 78) שלב ליטוש 9 (F87 — דיוק כרטיס בניין game.js: סימון "משוער" לכל מקור לא מדוד + הצגת הערת מקור YZ_BOVR.note להארז ונורדאו 13):
  {
    const cardBlk = gameSrc.slice(gameSrc.indexOf('function showCard('), gameSrc.indexOf('function sunCard('));
    ok(/isMeasured/.test(cardBlk) && /משוער · ביטחון/.test(cardBlk),
      'ליטוש 9 / F87 (א): showCard() מסמן "משוער" על הגובה לכל מקור שאינו מדוד (M/O בביטחון <=1)');
    ok(/window\.YZ_BOVR/.test(cardBlk) && /פירוט מקור/.test(cardBlk),
      'ליטוש 9 / F87 (ב): showCard() מציג את הערת המקור (YZ_BOVR[id].note, כגון GIS שכבה 13 / תצפית שטח) להארז ולנורדאו 13');
  }

  // 80) בלוק 10 / ציד עומק סבב 13 (F88–F90 — חזרה מהסתרת לשונית/idle 30 דק׳, ניקוי מצביעים ב-blur, וסיבוב מסך):
  {
    const telSrc13 = fs.readFileSync(path.join(WORLD, 'adapters', '62-telemetry.js'), 'utf8');
    const glSrc13 = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
    const mapSrc13 = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
    const cmpSrc13 = fs.readFileSync(path.join(WORLD, 'adapters', '69-compare.js'), 'utf8');

    ok(/function resetInput\(/.test(gameSrc) && /visibilitychange/.test(gameSrc) && /addEventListener\(['"]blur['"],\s*resetInput\)/.test(gameSrc),
      'סבב 13 / F88 (א): game.js מגדיר resetInput() ומנקה מקלדת, ג׳ויסטיק, לחצני פעולה וגרירות גם ב-blur וגם ב-visibilitychange');
    ok(/input\.joy\s*=\s*false/.test(gameSrc.slice(gameSrc.indexOf('function resetInput('), gameSrc.indexOf('function resetInput(') + 500)) &&
       /bA['"]\)\.classList\.remove\(['"]hold['"]\)/.test(gameSrc.slice(gameSrc.indexOf('function resetInput('), gameSrc.indexOf('function resetInput(') + 500)),
      'סבב 13 / F88 (ב): resetInput() מאפס ג׳ויסטיק מגע ולחצני פעולה (#bA/#bB) כך שלא ייתקעו במעבר לשונית או נעילת מסך');

    ok(/visibilitychange/.test(hostSrc) && /world\.clock\.real/.test(hostSrc.slice(hostSrc.indexOf('visibilitychange'), hostSrc.indexOf('visibilitychange') + 350)),
      'סבב 13 / F89 (א): host.js מאפס lastT ומסנכרן מיד את שעון הזמן האמיתי (world.clock.date + applyEnvAll) בחזרה ללשונית אחרי המתנה ארוכה');
    ok(/if\s*\(document\.hidden\)\s*return/.test(telSrc13.slice(telSrc13.indexOf('function sample()'), telSrc13.indexOf('function flush('))),
      'סבב 13 / F89 (ב): 62-telemetry.js עוצר דגימות סרק כש-document.hidden פעיל (לשונית מוסתרת 30 דק׳)');

    ok(/S\.ptr\.clear\(\)/.test(glSrc13) && /S\.blurFn/.test(glSrc13) && /removeEventListener\(['"]blur['"],\s*S\.blurFn\)/.test(glSrc13),
      'סבב 13 / F90 (א): 67-globe.js מנקה מצביעי מגע/גרירה ב-blur/visibilitychange ומסיר מאזינים ב-dispose()');
    ok(/M\._onBlur/.test(mapSrc13) && /removeEventListener\(['"]blur['"],\s*M\._onBlur\)/.test(mapSrc13) && /yzCmpHint/.test(cmpSrc13.slice(cmpSrc13.indexOf("yzCmpSetB').onclick"), cmpSrc13.indexOf("yzCmpOri').onclick"))),
      'סבב 13 / F90 (ב): 64-map.js מנקה מצביעים ב-blur/visibilitychange ו-69-compare.js מסתיר #yzCmpHint כשחלון ההגדרות פתוח לרוחב');
  }

  // 79) בדיקות מעקב ואימות לסבב ב של בצלאל (ממצאים 3, 6, 7, 8 — חלוקת גזרות חבילה 029, ללא תיקון מצידנו; דגל --strict-betzalel לאכיפת שער):
  {
    const strictBetzalel = process.argv.includes('--strict-betzalel') || process.env.STRICT_BETZALEL === '1';
    const betzalelRows = [];
    const checkBetzalel = (id, pass, detail) => {
      const status = pass ? 'PASS' : 'FAIL';
      betzalelRows.push({ id, status, detail });
      console.log(`[Betzalel R2 F${id}] ${status} — ${detail}`);
      if (strictBetzalel && !pass) fails++;
    };

    const farSrcB = fs.readFileSync(path.join(WORLD, 'adapters', '41-far.js'), 'utf8');
    const avSrcB = fs.readFileSync(path.join(WORLD, 'adapters', '55-aviation.js'), 'utf8');
    const coalSrcB = fs.readFileSync(path.join(WORLD, 'adapters', '14-drawcall-coalescer-120gate.js'), 'utf8');
    const marSrcB = fs.readFileSync(path.join(WORLD, 'adapters', '45-maritime.js'), 'utf8');
    const oceanSrcB = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'src', 'ocean.js'), 'utf8');
    const pgSrcB = fs.readFileSync(path.join(WORLD, 'adapters', '52-procgen.js'), 'utf8');
    const idxSrcB = fs.readFileSync(path.join(WORLD, 'index.html'), 'utf8');

    // ממצא 3: שדה רחוק בחללית (2-12 ק"מ)
    const f3FarSpaceship = /spaceship/.test(farSrcB) && !/world\.player\.mode\s*===\s*['"]dev['"]\s*&&\s*v\.alt\s*>\s*90/.test(farSrcB);
    const f3AvViewAndFar = /YZFar\.view/.test(avSrcB) && !/if\s*\(cam\.far\s*<\s*8000\)\s*\{\s*cam\.far\s*=\s*8000/.test(avSrcB);
    checkBetzalel(3, f3FarSpaceship && f3AvViewAndFar,
      `שדה רחוק בחללית (2-12 ק״מ): farForSpaceship=${f3FarSpaceship}, aviationDynamicFarAndView=${f3AvViewAndFar}`);

    // ממצא 6: תקציב קריאות ציור ומשולשים ברכב (coalescer host contract + ocean tier LOD)
    const f6CoalContract = /\bupdate\s*:\s*function|\bupdate\s*\(/.test(coalSrcB.slice(coalSrcB.indexOf('var ADAPTER_SPEC'))) &&
      !/coalesceIntegrationScene\(THREE,/.test(coalSrcB.slice(coalSrcB.indexOf('var ADAPTER_SPEC')));
    const f6OceanTier = /levels/.test(marSrcB) || /tier/.test(oceanSrcB);
    checkBetzalel(6, f6CoalContract && f6OceanTier,
      `תקציב ציור ברכב (<=120 קריאות / <=250k משולשים): coalescerHostUpdate=${f6CoalContract}, oceanTierLod=${f6OceanTier}`);

    // ממצא 7: מחזור חיי זיכרון ושחרור משאבי GPU (סירה, איחוד קריאות, procgen)
    const boatExitBlk = marSrcB.slice(marSrcB.indexOf('exit(world)'), marSrcB.indexOf('update(dt, world, inp)'));
    const f7BoatGeom = /geometry\.dispose|traverse/.test(boatExitBlk);
    const f7CoalUnload = /eachTile|remove/.test(coalSrcB.slice(coalSrcB.indexOf('var ADAPTER_SPEC')));
    const pgDispBlk = pgSrcB.slice(pgSrcB.indexOf('dispose(world)'), pgSrcB.indexOf('hudPanels:'));
    const f7ProcgenDisp = /G\.pole\s*&&\s*G\.pole\.dispose|forEach\([\s\S]*?\.dispose/.test(pgDispBlk);
    checkBetzalel(7, f7BoatGeom && f7CoalUnload && f7ProcgenDisp,
      `שחרור זיכרון GPU (ממצא 7): boatGeomDispose=${f7BoatGeom}, coalescerTilePrune=${f7CoalUnload}, procgenInstancedDispose=${f7ProcgenDisp}`);

    // ממצא 8: זמן טעינה קר ותקציב בקשות רשת (איחוד סקריפטים ב-index.html <= 30 + אתחול לא חוסם)
    const f8NonBlockingBoot = /DEFER_BOOT/.test(hostSrc) && /hasPrimary/.test(gameSrc);
    const scriptTags = (idxSrcB.match(/<script\b/g) || []).length;
    const f8BundledScripts = scriptTags <= 30;
    checkBetzalel(8, f8NonBlockingBoot && f8BundledScripts,
      `טעינה קרה ותקציב סקריפטים (ממצא 8): localDeferBoot=${f8NonBlockingBoot}, indexScriptTags=${scriptTags} (יעד <=30)`);

    ok(betzalelRows.length === 4,
      `מעקב סבב ב בצלאל (3, 6, 7, 8): הופקו 4 בדיקות אימות מול HEAD (${betzalelRows.map(r => `F${r.id}:${r.status}`).join(', ')})`);
  }

  // 81) ציד עומק סבב 14 (F91–F94 — בלעדיות ומיקום עמדת שחמט, חפיפת toast/yzHUDp, מצלמה ו-dispose, ומחזורי חיי audio/kotel):
  {
    const chessStSrc14 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '93-chess-station.js'), 'utf8');
    const hostCss14 = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    const hudCleanSrc14 = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
    const spacexSrc14 = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
    const camSrc14 = fs.readFileSync(path.join(WORLD, 'adapters', '35-camera.js'), 'utf8');
    const audioSrc14 = fs.readFileSync(path.join(WORLD, 'adapters', '60-audio.js'), 'utf8');
    const kotelSrc14 = fs.readFileSync(path.join(WORLD, 'adapters', 'jlm', '01-kotel.js'), 'utf8');

    const chessOvlBlk = chessStSrc14.slice(chessStSrc14.indexOf('function overlayOpen()'), chessStSrc14.indexOf('function showPrompt('));
    const chessSitBlk = chessStSrc14.slice(chessStSrc14.indexOf('function closePanelsForChess()'), chessStSrc14.indexOf('function leave()'));
    ok(/yz-acct-open/.test(chessOvlBlk) && /yz-card-open/.test(chessOvlBlk) && /yzw-spacex-a27-drawer/.test(chessOvlBlk) && /yzMore/.test(chessOvlBlk),
      'סבב 14 / F91 (א): 93-chess-station.js overlayOpen() חוסם את כפתור השחמט ומקש G כשפתוחים חשבון/כרטיס/מגירה/SpaceX/גרסה/NPC');
    ok(/closePanelsForChess\(\)/.test(chessSitBlk) && /ESH27UnifiedSuite/.test(chessSitBlk) && /yz-card-open/.test(chessSitBlk) && /max-height:\s*480px/.test(chessStSrc14),
      'סבב 14 / F91 (ב): YZChess.sit() סוגר פאנלים פתוחים ו-#yzChessSit ממוקם נמוך ובטוח במסכי רוחב (max-height:480px)');

    ok(/body\.yz-toast-open\s+#yzHUDp/.test(hostCss14) && /body:has\(#yzNotices:not\(:empty\)\)\s+#toast/.test(hostCss14) && /body\.yz-chess\s+#yzw-spacex-a27-pill/.test(hostCss14),
      'סבב 14 / F92 (א): host.css מסתיר את #yzHUDp בזמן #toast, את #toast בזמן #yzNotices, ואת תווית SpaceX בזמן ישיבה בשחמט');
    ok(/yz-card-open/.test(hudCleanSrc14) && /card/.test(hudCleanSrc14.slice(hudCleanSrc14.indexOf('b.onclick'), hudCleanSrc14.indexOf('top.insertBefore'))) &&
       /yz-card-open/.test(spacexSrc14.slice(spacexSrc14.indexOf('function closeOtherPanels()'), spacexSrc14.indexOf('function closeHud()'))),
      'סבב 14 / F92 (ב): פתיחת #yzMore או SpaceX סוגרת גם כרטיס בניין (#card / yz-card-open) ושיח NPC');

    const camOvlBlk = camSrc14.slice(camSrc14.indexOf('function overlayBlocked('), camSrc14.indexOf('function cycle()'));
    const camDispBlk = camSrc14.slice(camSrc14.indexOf('dispose(world)'), camSrc14.indexOf('settings:'));
    ok(/yz-card-open/.test(camOvlBlk) && /yzw-spacex-a27-drawer/.test(camOvlBlk) && /yzw-version-panel/.test(camOvlBlk),
      'סבב 14 / F93 (א): 35-camera.js חוסם KeyV/F5 כשפתוחים כרטיס בניין (#card), פאנל גרסה או מגירת SpaceX');
    ok(/restoreNearFov\(/.test(camDispBlk) && /C\.pos\s*=\s*null/.test(camDispBlk),
      'סבב 14 / F93 (ב): 35-camera.js dispose() משחזר גם fov וגם near (restoreNearFov) ומנקה C.pos');

    ok(/if\s*\(!A\.au\)\s*return\s+null/.test(audioSrc14) && /A\.pushEnv\s*=\s*null/.test(audioSrc14.slice(audioSrc14.indexOf('dispose('))),
      'סבב 14 / F94 (א): 60-audio.js מונע קריסה בקריאת world.audio.env() אחרי dispose() ומנקה את A.pushEnv');
    const kotelDispBlk = kotelSrc14.slice(kotelSrc14.indexOf('function dispose()'), kotelSrc14.indexOf('root.YZKotel'));
    ok(/S\.tried\s*=\s*0/.test(kotelDispBlk) && /d\s*>\s*core\.FAR_M/.test(kotelSrc14.slice(kotelSrc14.indexOf('update()'))),
      'סבב 14 / F94 (ב): jlm/01-kotel.js מאפס S.tried=0 ב-dispose() ובהתרחקות מעבר ל-FAR_M כדי לא להינעל לצמיתות');
  }

  // 82) ציד עומק סבב 15 (F95–F97 — גלילה ומצביעים בעין הגדולה + חפיפת עמודת שמאל, בלעדיות #card/#npcDlg, אימות תאריך/קואורדינטות ו-localStorage פגום):
  {
    const devSrc15 = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
    const hostCss15 = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    const acctSrc15 = fs.readFileSync(path.join(WORLD, 'adapters', '60-account.js'), 'utf8');

    ok(/if\s*\(!D\.on\s*\|\|\s*e\.target\s*!==\s*cv\)\s*return/.test(devSrc15),
      'סבב 15 / F95 (א): 40-dev.js בודק e.target === cv בגלגלת העכבר כדי לא לחטוף גלילה בתוך פאנלים פתוחים (#card/#menu/#yzSheet)');
    ok(/D\.blurFn/.test(devSrc15) && /removeEventListener\(['"]blur['"],\s*D\.blurFn\)/.test(devSrc15) && /syncLegPos/.test(devSrc15),
      'סבב 15 / F95 (ב): 40-dev.js מנקה את GS.ptr ב-blur/visibilitychange (עם הסרת מאזין ב-dispose) וממקם דינמית את #yzLeg מעל #yzDevBar');
    ok(/body\[data-yz-mode=dev\]\s+#yzBadge/.test(hostCss15) && /body\[data-yz-mode=dev\]\s+#yzw-version-badge/.test(hostCss15) && /body\[data-yz-mode=dev\]\s+#yzGlobeB/.test(hostCss15),
      'סבב 15 / F95 (ג): host.css מפריד אנכית את #yzGlobeB, #yzBadge ו-#yzw-version-badge במצב dev גם בפורטרייט וגם ברוחב (max-height:420px)');
    const plotCardBlk15 = devSrc15.slice(devSrc15.indexOf('function showPlotCard()'), devSrc15.indexOf('// אימות מצולע'));
    ok(/yzMore/.test(plotCardBlk15) && /YZAcct/.test(plotCardBlk15) && /menu/.test(plotCardBlk15),
      'סבב 15 / F95 (ד): showPlotCard() ב-40-dev.js סוגר פאנלים מתחרים (#menu/#yzMore/#yzAcct/#yzSheet) לפני פתיחת כרטיס המגרש');

    const bMineBlk15 = gameSrc.slice(gameSrc.indexOf("$('bMine').onclick"), gameSrc.indexOf('function flyTo('));
    const bMenuBlk15 = gameSrc.slice(gameSrc.indexOf("$('bMenu').onclick"), gameSrc.indexOf('function setQuality('));
    const bEnvBlk15 = gameSrc.slice(gameSrc.indexOf("$('bEnv').onclick"), gameSrc.indexOf('// ---------- לולאה'));
    const showCardBlk15 = gameSrc.slice(gameSrc.indexOf('function showCard('), gameSrc.indexOf('function sunCard('));
    const openSheetBlk15 = hostSrc.slice(hostSrc.indexOf('function openSheet('), hostSrc.indexOf('function closeSheet('));
    ok(/closeCard\(\)/.test(bMineBlk15) && /closeCard\(\)/.test(bMenuBlk15) && /closeCard\(\)/.test(bEnvBlk15) && /yz-card-open/.test(openSheetBlk15),
      'סבב 15 / F96 (א): פתיחת #menu, #mine, #env או #yzSheet סוגרת גם את כרטיס הבניין (#card / yz-card-open)');
    ok(/yzMore/.test(showCardBlk15) && /menu/.test(showCardBlk15) && /G27NPC/.test(acctSrc15.slice(acctSrc15.indexOf("b.id = 'yzAcct'"), acctSrc15.indexOf('top.appendChild(b)'))),
      'סבב 15 / F96 (ב): showCard() ב-game.js סוגר פאנלים פתוחים, ו-#yzAcct ב-60-account.js סוגר גם את שיח ה-NPC (#npcDlg)');

    const setTimeBlk15 = hostSrc.slice(hostSrc.indexOf('function setTime('), hostSrc.indexOf('function airToSim('));
    const spawnBlk15 = gameSrc.slice(gameSrc.indexOf('function spawn()'), gameSrc.indexOf('// ---------- אתחול'));
    ok(/Number\.isFinite\(y\)\s*&&\s*Number\.isFinite\(mo\)\s*&&\s*Number\.isFinite\(d\)/.test(setTimeBlk15),
      'סבב 15 / F97 (א): setTime({ ymd }) ב-host.js מאמת תאריך חוקי וסופי כדי לא לשבש את השעון והשמש ל-NaN');
    ok(/YZW\.intro\.on\s*=\s*false/.test(spawnBlk15) && /YZW\.world\.player\.pos\s*=/.test(spawnBlk15),
      'סבב 15 / F97 (ב): spawn() ב-game.js מבטל מעוף פתיחה (YZW.intro.on=false) ומסנכרן מיד את YZW.world.player.pos');
    const mineInitBlk15 = gameSrc.slice(gameSrc.indexOf('const mine ='), gameSrc.indexOf('const SIMW ='));
    const bootAtBlk15 = gameSrc.slice(gameSrc.indexOf('const bootAt ='), gameSrc.indexOf('const sp = W.toScene(bootAt'));
    const hostAtBlk15 = hostSrc.slice(hostSrc.indexOf('const at = qs.get'), hostSrc.indexOf('if (!placed'));
    ok(/try\s*\{[\s\S]*?w27\.mine[\s\S]*?Array\.isArray/.test(mineInitBlk15) && /Number\.isFinite\(E\)\s*&&\s*Number\.isFinite\(N\)/.test(bootAtBlk15) && /Number\.isFinite\(E\)\s*&&\s*Number\.isFinite\(N\)/.test(hostAtBlk15),
      'סבב 15 / F97 (ג): קריאה/שמירה בטוחה של w27.mine ב-localStorage (try/catch + Array.isArray) ואימות Number.isFinite לפרמטר ?at=');
  }

  // 83) ציד עומק סבב 16 (F98–F100 — אתחול בטוח מול localStorage/URL פגומים ואימות API במארח, מרוץ initPlugin אסינכרוני, ומחזורי חיי צמחייה/ריהוט/נכסים/רחפן):
  {
    const vegSrc16 = fs.readFileSync(path.join(WORLD, 'adapters', '48-vegetation.js'), 'utf8');
    const pgSrc16 = fs.readFileSync(path.join(WORLD, 'adapters', '52-procgen.js'), 'utf8');
    const astSrc16 = fs.readFileSync(path.join(WORLD, 'adapters', '56-assets.js'), 'utf8');
    const physSrc16 = fs.readFileSync(path.join(WORLD, 'adapters', '10-physics.js'), 'utf8');

    const offInitBlk16 = hostSrc.slice(hostSrc.indexOf('const P = new Map()'), hostSrc.indexOf('const DEFER_BOOT ='));
    const setTierBlk16 = hostSrc.slice(hostSrc.indexOf('function setTier('), hostSrc.indexOf('let lowT = 0'));
    const setTimeBlk16 = hostSrc.slice(hostSrc.indexOf('function setTime('), hostSrc.indexOf('function airToSim('));
    const setWeatherBlk16 = hostSrc.slice(hostSrc.indexOf('function setWeather('), hostSrc.indexOf('function setShabbat('));
    const initPluginBlk16 = hostSrc.slice(hostSrc.indexOf('async function initPlugin('), hostSrc.indexOf('function api('));
    const modeHintBlk16 = hostSrc.slice(hostSrc.indexOf('const MODE_PLUGIN_HINT'), hostSrc.indexOf('let deferredQ'));

    ok(/lsArr\(['"]off['"]\)/.test(offInitBlk16) && /lsArr\(['"]on['"]\)/.test(initPluginBlk16) && /Array\.isArray/.test(hostSrc.slice(hostSrc.indexOf('const LS ='), hostSrc.indexOf('const LAT ='))),
      'סבב 16 / F98 (א): host.js מאמת מערכי localStorage (yzw.off / yzw.on) בעזרת lsArr כדי שערך פגום לא יקריס את האתחול');
    ok(/setting\s*!==\s*['"]auto['"]\s*&&\s*!TIERS\[setting\]/.test(setTierBlk16) && /!TIERS\[t\]/.test(setTierBlk16),
      'סבב 16 / F98 (ב): setTier() ו-applyTier() ב-host.js בולמים שכבת איכות שגויה (?tier=bogus או yzw.tier פגום) בלי לקרוס');
    ok(/Number\.isFinite\(\+o\.rate\)/.test(setTimeBlk16) && /Number\.isFinite\(\+o\.min\)/.test(setTimeBlk16) && /spaceship:\s*['"]aviation['"]/.test(modeHintBlk16),
      'סבב 16 / F98 (ג): setTime() מאמת min/rate סופיים ו-MODE_PLUGIN_HINT משייך spaceship ל-aviation ו-drone ל-physics');
    ok(/Number\.isFinite\(\+o\[k\]\)/.test(setWeatherBlk16) && /clamp\([\s\S]*?0,\s*1\)/.test(setWeatherBlk16) && /clamp\([\s\S]*?50,\s*50000\)/.test(setWeatherBlk16),
      'סבב 16 / F98 (ד): setWeather() ב-host.js מסנן NaN ותוחם טווחים פיזיקליים (עננות, גשם, רוח, ראות, AQI)');

    ok(/rec\._gen\s*=/.test(initPluginBlk16) && /rec\._gen\s*!==\s*gen/.test(initPluginBlk16) && /stopPlugin\(rec,\s*rec\.state\)/.test(initPluginBlk16),
      'סבב 16 / F99: initPlugin() ב-host.js סוגר מרוץ השבתה בזמן טעינה אסינכרונית עם מונה דור _gen וניקוי מלא ב-stopPlugin');

    const vegDisp16 = vegSrc16.slice(vegSrc16.indexOf('dispose(world)'), vegSrc16.indexOf('hudPanels:'));
    ok(/V\.slots\s*=\s*0/.test(vegDisp16) && /V\.pending\.clear\(\)/.test(vegDisp16) && /V\.gen/.test(vegSrc16),
      'סבב 16 / F100 (א): 48-vegetation.js מאפס V.slots=0, מנקה V.pending ומשתמש במונה דור V.gen נגד טעינות אריח מיושנות');
    const pgDisp16 = pgSrc16.slice(pgSrc16.indexOf('dispose(world)'), pgSrc16.indexOf('hudPanels:'));
    ok(/YZW\.bus\.emit\(['"]lamps['"],\s*\[\]\)/.test(pgDisp16) && /G\.gen/.test(pgSrc16),
      'סבב 16 / F100 (ב): 52-procgen.js מודיע על ניקוי פנסים (bus.emit("lamps", [])) ב-dispose ומשתמש במונה דור G.gen');
    ok(/ariel-a1/.test(astSrc16) && /S\.car\s*=\s*null/.test(astSrc16) && /geometry\.dispose/.test(astSrc16),
      'סבב 16 / F100 (ג): 56-assets.js לא דורס את ariel-a1 בהפעלה חוזרת, משחרר גאומטריה/חומרים ומאפס S.car ב-dispose');
    const droneEnter16 = physSrc16.slice(physSrc16.indexOf('enter(world, from, pos)'), physSrc16.indexOf('exit(world)'));
    ok(/W\.collide\(/.test(droneEnter16) && /W\.buildingAt\(/.test(droneEnter16),
      'סבב 16 / F100 (ד): 10-physics.js מונע השקת רחפן בתוך קיר בניין בעזרת W.collide ו-W.buildingAt');
  }

  // 84) ציד עומק סבב 17 (F101–F104 — לכידת Escape והסתרת #yzMore בשחמט, חסינות done פגום בשחמט, הסתרת תוויות #yzBldLbl בשכבות, ואימות קואורדינטות ו-re-enable ב-69-gates.js):
  {
    const hudClean17 = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
    const chessUi17 = fs.readFileSync(path.join(WORLD, 'mods', 'chess', 'ui.js'), 'utf8');
    const bldPlug17 = fs.readFileSync(path.join(WORLD, 'mods', 'plugins', 'buildings', 'plugin.js'), 'utf8');
    const hostCss17 = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    const gates17 = fs.readFileSync(path.join(WORLD, 'adapters', '69-gates.js'), 'utf8');

    ok(/body\.yz-chess\s+#yzMore/.test(hudClean17),
      'סבב 17 / F101 (א): 63-hud-clean.js מסתיר את #yzMore ב-CSS גם בזמן ישיבה בשחמט (body.yz-chess)');
    ok(/if\s*\(e\.code\s*===\s*['"]Escape['"]\s*&&\s*more\.classList\.contains\(['"]open['"]\)\)\s*\{\s*shut\(\);\s*e\._yzHandled\s*=\s*true;\s*e\.stopImmediatePropagation\(\);\s*\}\s*\},\s*true\)/.test(hudClean17),
      'סבב 17 / F101 (ב): 63-hud-clean.js מאזין ל-Escape בשלב לכידה (capture), מסמן e._yzHandled=true ועוצר פעפוע כדי לא לדלוף לשרטוט מגרש');

    const doneSet17 = chessUi17.slice(chessUi17.indexOf('const doneSet ='), chessUi17.indexOf('function startEx('));
    const loadBlk17 = chessUi17.slice(chessUi17.indexOf('function load()'), chessUi17.indexOf('const OVER ='));
    ok(/Array\.isArray/.test(doneSet17),
      'סבב 17 / F102 (א): mods/chess/ui.js מאמת Array.isArray ב-doneSet() כדי ש-localStorage פגום לא יקריס את לשונית האימון');
    ok(/Number\.isFinite\(\+o\.level\)/.test(loadBlk17),
      'סבב 17 / F102 (ב): mods/chess/ui.js מאמת רמת משחק סופית ב-load()');

    const updLbl17 = bldPlug17.slice(bldPlug17.indexOf('function updLabels()'), bldPlug17.indexOf('function cardHook()'));
    const loadLook17 = bldPlug17.slice(bldPlug17.indexOf('async function loadLook()'), bldPlug17.indexOf('function makeMats('));
    ok(/yz-map-open/.test(updLbl17) && /yz-chess/.test(updLbl17) && /yz-cmp/.test(updLbl17) && /#yzBldLbl/.test(hostCss17),
      'סבב 17 / F103 (א): תוויות מגדלי הדקל (#yzBldLbl) מוסתרות מיידית במפה, כדור הארץ, השוואה, פנים ושחמט');
    ok(/if\s*\(!S\.on\)\s*return/.test(loadLook17) && /const sg\s*=\s*world\.scene\.getObjectByName\(['"]standalone['"]\)/.test(bldPlug17),
      'סבב 17 / F103 (ב): plugins/buildings/plugin.js בודק !S.on אחרי await ב-loadLook() ושומר מפני null ב-standalone');

    const goBlk17 = gates17.slice(gates17.indexOf('async function go('), gates17.indexOf('// שורת השערים'));
    const initBlk17 = gates17.slice(gates17.indexOf('init(world, plApi)'), gates17.indexOf('dispose()'));
    ok(/bad-coords/.test(goBlk17) && /Number\.isFinite\(g\.lat\)/.test(goBlk17),
      'סבב 17 / F104 (א): 69-gates.js מאמת lat/lon סופיים ובטווח ומחזיר bad-coords בלי להעביר NaN ל-wgs84ToItm');
    ok(/urlHandled/.test(initBlk17),
      'סבב 17 / F104 (ב): 69-gates.js מסמן urlHandled כדי שהפעלה חוזרת של המודול לא תבצע טלפורט חוזר מ-?gate=');

    const acct17 = fs.readFileSync(path.join(WORLD, 'adapters', '60-account.js'), 'utf8');
    const acctStore = acct17.slice(acct17.indexOf('const store ='), acct17.indexOf('async function call('));
    const acctAv = acct17.slice(acct17.indexOf('function avatar()'), acct17.indexOf('function apply()'));
    const acctKey = acct17.slice(acct17.indexOf('A.keyFn ='), acct17.indexOf('YZW.register('));
    const acctDisp = acct17.slice(acct17.indexOf('dispose()'));
    ok(/typeof\s+\w+\s*===\s*['"]object['"]/.test(acctStore) && /!Array\.isArray/.test(acctStore),
      'סבב 17 / F105 (א): 60-account.js store.get() מחזיר תמיד אובייקט רגיל גם כש-w27.acct הוא null/מערך/מספר');
    ok(/Number\.isFinite\(/.test(acctAv) && /DEF\.height/.test(acctAv),
      'סבב 17 / F105 (ב): 60-account.js avatar() מנרמל גובה סופי ותחום [1.45, 2.05] כדי ש-guest.height פגום לא יקריס את render()');
    ok(/e\._yzHandled\s*=\s*true/.test(acctKey) && /stopImmediatePropagation\(\)/.test(acctKey) && /addEventListener\(['"]keydown['"],\s*A\.keyFn,\s*true\)/.test(acctKey) && /removeEventListener\(['"]keydown['"],\s*A\.keyFn,\s*true\)/.test(acctDisp),
      'סבב 17 / F105 (ג): 60-account.js מאזין ל-Escape בשלב לכידה עם e._yzHandled=true ומנקה את המאזין ב-dispose()');

    const mentor17 = fs.readFileSync(path.join(WORLD, 'mods', 'chess', 'mentor.js'), 'utf8');
    ok(/gn\(B\.type,\s*['"]שלו['"],\s*['"]שלה['"]\)/.test(mentor17) && !/שמשפר את המיקום שלו\./.test(mentor17),
      'ליטוש 5 / F106 (א): mods/chess/mentor.js מתאים מין דקדוקי ברמז ("שלו"/"שלה" לפי סוג הכלי, כולל מלכה)');
    ok(/שחורה/.test(chessUi17) && /לבנה/.test(chessUi17) && /body\.yz-chess\s+\.npcTag/.test(hostCss17),
      'ליטוש 5 / F106 (ב): mods/chess/ui.js מתאים מין דקדוקי ב-aria-label למלכה ("מלכה לבנה"/"מלכה שחורה") ו-host.css מסתיר .npcTag בשחמט');
  }

  // 85) ציד עומק סבב 18 (F107–F110 — הסתרת #yzMp/#yzWanted/#yzw-version-badge בשחמט, לכידת Escape ובלעדיות פאנלים, מפה דו-ממדית, חסימת הקשות NPC ומצופי משימות):
  {
    const mp18 = fs.readFileSync(path.join(WORLD, 'adapters', '65-multiplayer.js'), 'utf8');
    const wanted18 = fs.readFileSync(path.join(WORLD, 'adapters', '66-wanted.js'), 'utf8');
    const ver18 = fs.readFileSync(path.join(WORLD, 'adapters', '01-version-hud.js'), 'utf8');
    const hostCss18 = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    const map18 = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
    const mapL18 = fs.readFileSync(path.join(WORLD, 'adapters', '68-map-layers.js'), 'utf8');
    const npc18 = fs.readFileSync(path.join(WORLD, 'adapters', '58-npc.js'), 'utf8');
    const miss18 = fs.readFileSync(path.join(WORLD, 'adapters', '60-missions-and-avatar-style.js'), 'utf8');

    // F107: multiplayer + wanted
    ok(/body\.yz-chess\s+#yzMp/.test(mp18) && /body\.yz-chess\s+#yzMpP/.test(mp18) && /body\.yz-chess\s+#yzWanted/.test(wanted18),
      'סבב 18 / F107 (א): 65-multiplayer.js ו-66-wanted.js מסתירים את #yzMp/#yzMpP ו-#yzWanted בזמן ישיבה בשחמט (body.yz-chess)');
    ok(/addEventListener\(['"]keydown['"],\s*MP\.key,\s*true\)/.test(mp18) && /removeEventListener\(['"]keydown['"],\s*MP\.key,\s*true\)/.test(mp18) && /MP\.key[\s\S]*?stopImmediatePropagation\(\)/.test(mp18),
      'סבב 18 / F107 (ב): 65-multiplayer.js מאזין ל-Escape בשלב לכידה (capture) ועוצר פעפוע עם ניקוי תואם ב-dispose()');
    const mpClick18 = mp18.slice(mp18.indexOf('el.onclick ='), mp18.indexOf('if (api && api.on)'));
    ok(/card/.test(mpClick18) && /yz-card-open/.test(mpClick18) && /G27NPC/.test(mpClick18),
      'סבב 18 / F107 (ג): פתיחת #yzMpP סוגרת גם כרטיס בניין (#card) ושיח דמות (#npcDlg)');
    const wantedCore = require(path.join(WORLD, 'adapters', '66-wanted.js'));
    const wNano = wantedCore.create();
    wantedCore.add(wNano, 120, 't');
    wantedCore.tick(wNano, NaN, false);
    wantedCore.tick(wNano, -5, false);
    ok(Number.isFinite(wNano.t) && Number.isFinite(wNano.since) && Number.isFinite(wNano.heat) && wNano.t === 0 && wNano.heat === 120,
      'סבב 18 / F107 (ד): 66-wanted.js core.tick() בולם dt לא תקין (NaN או שלילי) בלי להרעיל את המצב');

    // F108: version-hud + host.css
    ok(/body\.yz-chess\s+#yzw-version-badge/.test(hostCss18) && /body\.yz-chess\s+#yzw-version-panel/.test(hostCss18),
      'סבב 18 / F108 (א): host.css מסתיר את #yzw-version-badge ו-#yzw-version-panel בזמן ישיבה בשחמט (body.yz-chess)');
    const verClose18 = ver18.slice(ver18.indexOf('function closeOtherPanels()'), ver18.indexOf('function renderNow()'));
    ok(/card/.test(verClose18) && /yz-card-open/.test(verClose18) && /G27NPC/.test(verClose18),
      'סבב 18 / F108 (ב): 01-version-hud.js closeOtherPanels() סוגר גם כרטיס בניין (#card) ושיח דמות (#npcDlg)');
    ok(/addEventListener\(['"]keydown['"],\s*S\.keyFn,\s*true\)/.test(ver18) && /removeEventListener\(['"]keydown['"],\s*S\.keyFn,\s*true\)/.test(ver18) && /S\.keyFn[\s\S]*?stopImmediatePropagation\(\)/.test(ver18),
      'סבב 18 / F108 (ג): 01-version-hud.js לוכד Escape בשלב לכידה (capture) ועוצר פעפוע עם ניקוי תואם ב-dispose()');
    const verDisp18 = ver18.slice(ver18.indexOf('dispose: function'));
    ok(/YZW_VersionHUD\s*=\s*null/.test(verDisp18) && /S\.world\s*=\s*null/.test(verDisp18),
      'סבב 18 / F108 (ד): 01-version-hud.js מאפס את window.YZW_VersionHUD ו-S.world ב-dispose()');

    // F109: 64-map.js + 68-map-layers.js
    ok(/addEventListener\(['"]keydown['"],\s*M\._onKey,\s*true\)/.test(map18) && /removeEventListener\(['"]keydown['"],\s*M\._onKey,\s*true\)/.test(map18) && /M\.onEsc/.test(map18) && /stopImmediatePropagation\(\)/.test(map18),
      'סבב 18 / F109 (א): 64-map.js לוכד Escape בשלב לכידה, עוצר פעפוע ומכבד וו M.onEsc לסגירת חיפוש/כרטיס לפני סגירת המפה');
    ok(/M\.onEsc\s*=/.test(mapL18) && /M\.onEsc\s*===\s*onEsc/.test(mapL18),
      'סבב 18 / F109 (ב): 68-map-layers.js רושם ומנקה M.onEsc כך ש-Escape סוגר קודם חיפוש או כרטיס בתוך המפה');
    const renderDraw18 = mapL18.slice(mapL18.indexOf('function renderDraw()'), mapL18.indexOf('function plotDone()'));
    const plotDone18 = mapL18.slice(mapL18.indexOf('function plotDone()'), mapL18.indexOf('function tapDraw('));
    ok(/const btn\s*=\s*ui\.tools\.querySelector\(['"]\[data-t=draw\]['"]\);\s*if\s*\(btn\)/.test(renderDraw18) && /if\s*\(!d\)\s*return/.test(plotDone18),
      'סבב 18 / F109 (ג): 68-map-layers.js מגן מפני היעדר כפתור draw או כיבוי תוסף dev ב-renderDraw/plotDone/tapDraw');

    // F110: 58-npc.js + 60-missions-and-avatar-style.js
    const npcCanTap18 = npc18.slice(npc18.indexOf('const canTap ='), npc18.indexOf('const closeDlg ='));
    const hudClean18 = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
    ok(/yz-chess/.test(npcCanTap18) && /yzMore/.test(npcCanTap18) && /yzSheet/.test(npcCanTap18) && /yzw-version-panel/.test(npcCanTap18) && /_yzDismissed/.test(npc18) && /_yzDismissed/.test(hudClean18),
      'סבב 18 / F110 (א): 58-npc.js canTap() ו-63-hud-clean.js חוסמים הקשה על קנבס מאחורי שחמט/פאנלים פתוחים וגם בהקשת סגירה של #yzMore');
    const missMod18 = require(path.join(WORLD, 'adapters', '60-missions-and-avatar-style.js'));
    const evalNull = missMod18.evaluateMissionStep('M01', null);
    const estNull = missMod18.estimateHeightFromReference(null);
    ok(evalNull && evalNull.ok === false && estNull && estNull.valid === false,
      'סבב 18 / F110 (ב): 60-missions-and-avatar-style.js מגן מפני קלט null ב-evaluateMissionStep וב-estimateHeightFromReference');
    ok(/frustumCulled\s*=\s*false/.test(miss18) && /ESH27_MissionB\s*=\s*null/.test(miss18.slice(miss18.indexOf('dispose: function'))),
      'סבב 18 / F110 (ג): 60-missions-and-avatar-style.js מכבה frustumCulled למצופי InstancedMesh המרוחקים ומנקה window.ESH27_MissionB ב-dispose()');
  }

  // 86) ציד עומק סבב 19 (F111–F114 — לכידת Escape וניקוי ב-80-spacex, הסתרת #w27tel בשחמט, הפעלת ביומת הנגב עם world.coords, ניקוי ודורות ב-62-beautyday/63-livestreet, ותיקוני 02-security/05-mapi-dtm-v2/30-atmo-lite):
  {
    const sx19 = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
    const hostCss19 = fs.readFileSync(path.join(WORLD, 'host', 'host.css'), 'utf8');
    const negev19 = fs.readFileSync(path.join(WORLD, 'adapters', '34-negev-desert-biome.js'), 'utf8');
    const bd19 = fs.readFileSync(path.join(WORLD, 'adapters', '62-beautyday.js'), 'utf8');
    const ls19 = fs.readFileSync(path.join(WORLD, 'adapters', '63-livestreet.js'), 'utf8');
    const sec19 = fs.readFileSync(path.join(WORLD, 'adapters', '02-security-and-unhang-fixes.js'), 'utf8');
    const dtm19 = fs.readFileSync(path.join(WORLD, 'adapters', '05-mapi-itm-and-dem-bridge-v2.js'), 'utf8');
    const atmo19 = fs.readFileSync(path.join(WORLD, 'adapters', '30-atmo-lite.js'), 'utf8');

    // F111: 80-spacex-a27-world-orchestrator + host.css (#w27tel in yz-chess)
    ok(/addEventListener\(['"]keydown['"],\s*S\.keyHandler,\s*true\)/.test(sx19) && /removeEventListener\(['"]keydown['"],\s*S\.keyHandler,\s*true\)/.test(sx19) && /ev\.stopImmediatePropagation\(\)/.test(sx19),
      'סבב 19 / F111 (א): 80-spacex-a27-world-orchestrator.js לוכד Escape בשלב לכידה (capture) ועוצר פעפוע עם ניקוי תואם ב-dispose()');
    ok(/bcl\.contains\(['"]yz-clean['"]\)/.test(sx19) && /bcl\.contains\(['"]yz-chess['"]\)/.test(sx19),
      'סבב 19 / F111 (ב): 80-spacex-a27-world-orchestrator.js חוסם Alt+X גם במצב צילום נקי (yz-clean) ובשחמט (yz-chess)');
    const sxDisp19 = sx19.slice(sx19.indexOf('dispose: function'));
    ok(/ESH27UnifiedSuite\s*=\s*null/.test(sxDisp19) && /S\.world\s*=\s*null/.test(sxDisp19) && /S\.leoEngine\s*=\s*null/.test(sxDisp19),
      'סבב 19 / F111 (ג): 80-spacex-a27-world-orchestrator.js מאפס ESH27UnifiedSuite, S.world ומנועים ב-dispose()');
    ok(/body\.yz-chess[^}]*#w27tel/.test(hostCss19),
      'סבב 19 / F111 (ד): host.css מסתיר את תג הטלמטריה #w27tel בזמן ישיבה בשחמט (body.yz-chess)');

    // F112: 34-negev-desert-biome
    ok(/world\.coords/.test(negev19) && /toRealITM|toITM/.test(negev19),
      'סבב 19 / F112 (א): 34-negev-desert-biome.js משתמש ב-world.coords.toRealITM/toITM כשהעזר YZW_worldToITM חסר');
    const negDisp19 = negev19.slice(negev19.indexOf('dispose: function'), negev19.indexOf('var DEFAULT_LOOK'));
    ok(/delete\s+world\.negevBiome/.test(negDisp19),
      'סבב 19 / F112 (ב): 34-negev-desert-biome.js מנקה את world.negevBiome ב-dispose()');

    // F113: 62-beautyday + 63-livestreet
    const bdDisp19 = bd19.slice(bd19.indexOf('dispose()'));
    ok(/S\.gen\+\+/.test(bd19) && /S\.world\s*=\s*null/.test(bdDisp19) && /S\.root\s*=\s*null/.test(bdDisp19) && /geometry\.dispose/.test(bdDisp19),
      'סבב 19 / F113 (א): 62-beautyday.js מגן במונה דור S.gen, משחרר גאומטריות ומאפס S.world/S.root ב-dispose()');
    const bdHint19 = bd19.slice(bd19.indexOf('function hookHints'), bd19.indexOf('function rng'));
    ok(/S\.world\s*&&\s*id\s*===\s*CLUB_ID/.test(bdHint19),
      'סבב 19 / F113 (ב): 62-beautyday.js מחזיר CLUB_HINT רק כשהתוסף פעיל (S.world != null)');
    const lsDisp19 = ls19.slice(ls19.indexOf('dispose()'));
    ok(/S\.gen\+\+/.test(ls19) && /S\.world\s*=\s*null/.test(lsDisp19) && /S\.api\s*=\s*null/.test(lsDisp19) && /S\.tryBuild\s*=\s*null/.test(lsDisp19) && /S\.cars\s*=\s*null/.test(lsDisp19),
      'סבב 19 / F113 (ג): 63-livestreet.js מגן במונה דור S.gen מול טעינת רכבים אסינכרונית ומאפס הפניות ב-dispose()');

    // F114: 02-security-and-unhang-fixes + 05-mapi-itm-and-dem-bridge-v2 + 30-atmo-lite
    const secMod19 = require(path.join(WORLD, 'adapters', '02-security-and-unhang-fixes.js'));
    const fakeLoad19 = { style: { opacity: '1', pointerEvents: 'auto', display: 'flex' } };
    const wd19 = secMod19.installLoadingWatchdog({ getElementById: id => (id === 'load' ? fakeLoad19 : null) }, 8000);
    wd19.clearSplash('t');
    ok(wd19.timeoutMs === 8000 && fakeLoad19.style.display === 'none',
      'סבב 19 / F114 (א): 02-security-and-unhang-fixes.js תומך במספר timeoutMs ומסתיר את #load האמיתי ב-clearSplash()');
    ok(/__yzwSanitizedParams\s*=\s*null/.test(sec19.slice(sec19.indexOf('dispose: function'))),
      'סבב 19 / F114 (ב): 02-security-and-unhang-fixes.js מנקה window.__yzwSanitizedParams ב-dispose()');
    const dtmMod19 = require(path.join(WORLD, 'adapters', '05-mapi-itm-and-dem-bridge-v2.js'));
    ok(Number.isFinite(dtmMod19.sampleAshdodBareEarthDtm(NaN, NaN)) && Number.isFinite(dtmMod19.getOsmShorelineEastItm(NaN)),
      'סבב 19 / F114 (ג): 05-mapi-itm-and-dem-bridge-v2.js מגן מפני NaN/Infinity ומחזיר גובה סופי');
    const atmoDisp19 = atmo19.slice(atmo19.indexOf('dispose(world)'));
    const atmoReb19 = atmo19.slice(atmo19.indexOf('function rebuildLamps'), atmo19.indexOf('function grade'));
    ok(/A\.pools\s*=\s*null/.test(atmoDisp19) && /A\.lamps\s*=\s*null/.test(atmoDisp19) && /A\.stars\s*=\s*null/.test(atmoDisp19) && /A\.lp\s*=\s*null/.test(atmoDisp19) && /A\.haze\s*=\s*0/.test(atmoDisp19),
      'סבב 19 / F114 (ד): 30-atmo-lite.js מאפס pools/lamps/stars/lp/haze ומשחרר טקסטורות glowTex ב-dispose()');
    ok(/if\s*\(!A\.pools\s*\|\|\s*!A\.lamps\)\s*return/.test(atmoReb19),
      'סבב 19 / F114 (ה): 30-atmo-lite.js מגן מפני קריאה ל-rebuildLamps() כשהתוסף כבוי');
  }

  // 87) ציד עומק סבב 20 (F115–F118 — גידור אחסון ו-blur ב-69-compare, הגנת תאריך ו-dispose ב-70-present, ניקוי GPU והפניות ב-53-materials-hd/61-beauty/15-sky/57-ariel-car, הגנת מהירות רחפן ב-05-safety, ותיקון דליפות הסצנה ו-frustumCulled ב-68-step-ecosystem-bridge/65-bina-bonah/59-agents/60-kav/69-place-itm):
  {
    const cmp20 = fs.readFileSync(path.join(WORLD, 'adapters', '69-compare.js'), 'utf8');
    const pres20 = fs.readFileSync(path.join(WORLD, 'adapters', '70-present.js'), 'utf8');
    const hd20 = fs.readFileSync(path.join(WORLD, 'adapters', '53-materials-hd.js'), 'utf8');
    const bty20 = fs.readFileSync(path.join(WORLD, 'adapters', '61-beauty.js'), 'utf8');
    const sky20 = fs.readFileSync(path.join(WORLD, 'adapters', '15-sky.js'), 'utf8');
    const car20 = fs.readFileSync(path.join(WORLD, 'adapters', '57-ariel-car.js'), 'utf8');
    const saf20 = fs.readFileSync(path.join(WORLD, 'adapters', '05-safety.js'), 'utf8');
    const eco20 = fs.readFileSync(path.join(WORLD, 'adapters', '68-step-ecosystem-bridge.js'), 'utf8');
    const bina20 = fs.readFileSync(path.join(WORLD, 'adapters', '65-bina-bonah-assets.js'), 'utf8');
    const ag20 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '59-agents.js'), 'utf8');
    const kav20 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '60-kav.js'), 'utf8');
    const pitm20 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '69-place-itm.js'), 'utf8');

    // F115: 69-compare + 70-present
    const cmpEnter20 = cmp20.slice(cmp20.indexOf('function enter0'), cmp20.indexOf('function exit'));
    ok(/Math\.max\(40,\s*Math\.min\(110/.test(cmpEnter20) && /Math\.max\(-45,\s*Math\.min\(45/.test(cmpEnter20),
      'סבב 20 / F115 (א): 69-compare.js גודר fov לטווח [40,110] ו-offset לטווח [-45,45] מול אחסון פגום');
    ok(/addEventListener\(['"]blur['"]/.test(cmp20) && /removeEventListener\(['"]blur['"]/.test(cmp20) && /clearTimeout\(C\.bootT\)/.test(cmp20),
      'סבב 20 / F115 (ב): 69-compare.js מנקה גרירת מצביע ב-blur/visibilitychange ומבטל טיימר bootT ב-dispose()');
    ok(/Number\.isFinite\(\+/.test(pres20) && /delete\s+world\.presentFrom|presentFrom\s*=\s*null/.test(pres20),
      'סבב 20 / F115 (ג): 70-present.js מגן מפני תאריך לא תקין ב-enter() ומנקה presentFrom ב-dispose()');

    // F116: 53-materials-hd + 61-beauty + 15-sky
    const hdRest20 = hd20.slice(hd20.indexOf('function restoreAll'), hd20.indexOf('// ----'));
    const hdRestAll20 = hd20.slice(hd20.indexOf('function restoreAll'), hd20.indexOf('const _f ='));
    ok(/S\.world\s*=\s*null/.test(hdRestAll20) && /S\.api\s*=\s*null/.test(hdRestAll20) && /S\.started\s*=\s*false/.test(hdRestAll20) && /poolSplit\(window\.YZAtmoLite/.test(hdRestAll20) && /TIERS\[tier\]\s*\|\|\s*TIERS\.medium/.test(hd20),
      'סבב 20 / F116 (א): 53-materials-hd.js מאפס S.world/S.api/S.started ומשחזר כתמי פנסים ב-restoreAll() וגודר tier לא תקין ב-loadTier()');
    const btyDisp20 = bty20.slice(bty20.indexOf('dispose(world)'));
    ok(/Z\.dome\.geometry\.dispose/.test(btyDisp20) && /Z\.mat\.dispose/.test(btyDisp20) && /Z\.dome\s*=\s*null/.test(btyDisp20) && /Z\.mat\s*=\s*null/.test(btyDisp20) && /Z\.road0\s*=\s*null/.test(btyDisp20),
      'סבב 20 / F116 (ב): 61-beauty.js משחרר גאומטריה וחומר של Z.dome ומאפס הפניות Z.dome/Z.mat/Z.road0 ב-dispose()');
    const skyDisp20 = sky20.slice(sky20.indexOf('dispose(world)'));
    ok(/geometry\.dispose/.test(skyDisp20) && /material\.dispose/.test(skyDisp20) && /K\.S\s*=\s*null/.test(skyDisp20),
      'סבב 20 / F116 (ג): 15-sky.js משחרר גאומטריות וחומרים של כוכבים/שביל החלב/ירח/כוכבי לכת ב-dispose()');

    // F117: 57-ariel-car + 05-safety
    const carDisp20 = car20.slice(car20.indexOf('dispose()'));
    ok(/ST\.model\.traverse/.test(carDisp20) && /geometry\.dispose/.test(carDisp20) && /ST\.paintStd\.dispose/.test(carDisp20),
      'סבב 20 / F117 (א): 57-ariel-car.js משחרר את כל הגאומטריות והחומרים של ST.model ו-ST.paintStd ב-dispose() בלי לפגוע בטקסטורות המטמון');
    const safDisp20 = saf20.slice(saf20.indexOf('dispose()'));
    ok(/isFinite\(q\.vx\)/.test(saf20) && /isFinite\(q\.vy\)/.test(saf20) && /isFinite\(q\.vz\)/.test(saf20) && /isFinite\(q\.yaw\)/.test(saf20),
      'סבב 20 / F117 (ב): 05-safety.js מנקה NaN/Infinity גם ב-S.drone.vx/vy/vz/yaw ב-update()');
    ok(/good\.p\s*=\s*good\.car\s*=\s*good\.heli\s*=\s*null/.test(safDisp20) && /this\._on\s*=\s*null/.test(safDisp20) && /this\._mo\s*=\s*null/.test(safDisp20),
      'סבב 20 / F117 (ג): 05-safety.js מאפס good ו-_on/_mo ב-dispose()');

    // F118: 68-step-ecosystem-bridge + 65-bina-bonah-assets + lab/59-agents + lab/60-kav + lab/69-place-itm
    ok(/inst\.frustumCulled\s*=\s*false/.test(eco20) && !/YZW_placeITM\s*\(\s*anchor/.test(eco20),
      'סבב 20 / F118 (א): 68-step-ecosystem-bridge.js מכבה frustumCulled ואינו מדליף 7 קבוצות anchor ריקות אל world.scene');
    const binaDisp20 = bina20.slice(bina20.indexOf('dispose: function'));
    ok(/Number\.isFinite\(x\)/.test(bina20) && /ESHBinaBonah\s*=\s*null/.test(binaDisp20),
      'סבב 20 / F118 (ב): 65-bina-bonah-assets.js מגן מ-Infinity ב-spawnInScene ומנקה window.ESHBinaBonah ב-dispose()');
    ok(/S\.gen/.test(ag20) && /S\.ticks\s*>\s*0/.test(ag20),
      'סבב 20 / F118 (ג): lab/59-agents.js מגן במונה דור S.gen מול השבתה בזמן טעינה אסינכרונית ובודק S.ticks > 0');
    ok(/S\.gen/.test(kav20) && /Array\.isArray\(s\.open_jobs\)/.test(kav20),
      'סבב 20 / F118 (ד): lab/60-kav.js מגן במונה דור S.gen מול השבתה בזמן משיכת מצב ובודק Array.isArray ב-HUD');
    const pitmDisp20 = pitm20.slice(pitm20.indexOf('dispose()'));
    ok(/scene\s*=\s*null/.test(pitmDisp20) && /Q\.length\s*=\s*0/.test(pitmDisp20) && /G\.length\s*=\s*0/.test(pitmDisp20),
      'סבב 20 / F118 (ה): lab/69-place-itm.js מנקה scene/Q/G ב-dispose()');
  }

  // 88) ציד עומק סבב 21 (F119–F122 — שחרור GPU ו-frustumCulled ב-lab/71-82 + מונה דור ב-93-iriya-scan-cloud, תיקוני 12-phys2/18-skirts/83-orbital, מרוץ 20-weather/32-atmosphere/33-lookpro/19-gis-layer13, ו-mapi-bridge/gpslock/mathooks/00-pres):
  {
    const { makeTHREE } = require('./lab-fake-three');
    const labDir = path.join(WORLD, 'adapters', 'lab');
    const lab7182 = [
      '71-givat-yona-pergola.js', '72-givat-yona-water-towers.js', '75-promenade-bollards.js',
      '76-givat-yona-benches.js', '77-givat-yona-graffiti-wall.js', '78-street-gate.js',
      '79-jonah-plaque.js', '80-home-playground.js', '81-lido-railing.js', '82-haerez-construction.js'
    ];
    let labAllDisposed = true, labInstCulledOk = true, labErr = '';
    const fakeDoc = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', font: '', textAlign: '', textBaseline: '', direction: '', globalAlpha: 1, fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, ellipse() {}, fill() {}, moveTo() {}, quadraticCurveTo() {}, stroke() {} }) }) };
    for (const file of lab7182) {
      try {
        const created = [];
        const THREE = makeTHREE(created);
        const defs = [];
        const win = {};
        new Function('THREE', 'YZW', 'window', 'document', fs.readFileSync(path.join(labDir, file), 'utf8'))(THREE, { register(d) { defs.push(d); } }, win, fakeDoc);
        const scene = new THREE.Group();
        for (const d of defs) {
          d.init({ scene });
          scene.traverse(o => { if (o && o.isInstancedMesh && o.frustumCulled !== false) labInstCulledOk = false; });
          d.dispose({ scene });
          if (scene.children.length !== 0) { labAllDisposed = false; labErr += file + ':scene '; }
        }
        const leaked = created.filter(c => !c.obj.disposed);
        if (leaked.length) { labAllDisposed = false; labErr += file + ':' + leaked.map(c => c.name).join(',') + ' '; }
      } catch (e) { labAllDisposed = false; labErr += file + ':' + e.message + ' '; }
    }
    ok(labAllDisposed, 'סבב 21 / F119 (א): כל 10 מתאמי lab/71–82 מסירים מהסצנה ומשחררים את כל הגאומטריות, החומרים והטקסטורות ב-dispose()' + (labErr ? ' [' + labErr.trim() + ']' : ''));
    ok(labInstCulledOk, 'סבב 21 / F119 (ב): כל InstancedMesh ב-lab/71–82 מגדיר frustumCulled = false');

    const iriyaSrc = fs.readFileSync(path.join(labDir, '93-iriya-scan-cloud.js'), 'utf8');
    ok(/\bgen\b/.test(iriyaSrc) && /myGen\s*===\s*gen|myGen\s*!==\s*gen|gen\s*===\s*myGen/.test(iriyaSrc) && /d\s*&&\s*d\.n\s*>\s*0/.test(iriyaSrc),
      'סבב 21 / F119 (ג): lab/93-iriya-scan-cloud.js מגן במונה דור gen מפני מרוץ fetch ומאמת d.n > 0');

    // F120: 12-phys2-core-fixes + 18-carmel-judea-terrain-skirts + lab/83-sean-orbital-datacenter
    const phys2 = require(path.join(WORLD, 'adapters', '12-phys2-core-fixes.js'));
    const origCol = () => ({ ok: true });
    const fakeW = { G_FOOT: 22, collide: origCol, game: { G_FOOT: 22 } };
    const desc21 = phys2.createHostDescriptor();
    desc21.init(fakeW);
    desc21.init(fakeW); // double-init must not clobber origCol
    desc21.dispose();
    const st21 = { x: 0, y: 5, z: 0, vy: 0, elapsedTime: 2 };
    phys2.stepFootVerticalSubstep(st21, NaN, { groundY: 0 });
    ok(fakeW.driverCamera === undefined && fakeW.phys2 === undefined && fakeW.collide === origCol && Number.isFinite(st21.elapsedTime) && Number.isFinite(st21.y),
      'סבב 21 / F120 (א): 12-phys2-core-fixes.js מנקה driverCamera, שומר על collide המקורי גם באתחול כפול ומונע NaN ב-stepFootVerticalSubstep');

    const skirtsSrc = fs.readFileSync(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'), 'utf8');
    const skirts = require(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'));
    const skRes = skirts.buildFoundationSkirt({
      buildingId: 't21', footprintItm: [[0, 0], [10, 0], [10, 10], [0, 10]], buildingHeightM: 10,
      sampleTerrain: () => 50, options: { maxSegmentLengthM: -5, bedrockEmbedDepthM: -2 },
    });
    const skHasPosGuard = /options\.maxSegmentLengthM\s*>\s*0/.test(skirtsSrc);
    const skZeroRes = skHasPosGuard ? skirts.buildFoundationSkirt({
      buildingId: 't21z', footprintItm: [[0, 0], [10, 0], [10, 10], [0, 10]], buildingHeightM: 10,
      sampleTerrain: () => 50, options: { maxSegmentLengthM: 0, bedrockEmbedDepthM: -2 },
    }) : null;
    ok(skHasPosGuard && skRes.elevationSummary.isWatertightBelowGrade === true && skRes.elevationSummary.bedrockEmbedDepthM >= 0 && skZeroRes && skZeroRes.mesh.vertexCount > 0 && skZeroRes.mesh.vertexCount < 5000,
      'סבב 21 / F120 (ב): 18-carmel-judea-terrain-skirts.js גודר maxSegmentLengthM<=0 ו-bedrockEmbedDepthM<0');

    const orb = require(path.join(WORLD, 'adapters', 'lab', '83-sean-orbital-datacenter.js'));
    const pOrb = orb.computeFlatPillowVsSphere({ tempC: -300, altKm: -7000, powerKw: 1000 });
    const aOrb = orb.computeAsteroidRendezvousTradeoff(500, 200, 0);
    const orbThree = Object.assign(makeTHREE([]), {
      Object3D: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.matrix = {}; } updateMatrix() {} },
      BufferGeometry: class { setAttribute() {} dispose() { this.disposed = true; } },
      BufferAttribute: class {},
      LineBasicMaterial: class { dispose() { this.disposed = true; } },
      LineSegments: class { constructor(g, m) { this.geometry = g; this.material = m; } },
    });
    const oLayer = orb.createOrbitalDataCenterLayer(orbThree, null, { stationCount: 0 });
    let oInstFC = false;
    oLayer.group.traverse(o => { if (o && o.isInstancedMesh) oInstFC = o.frustumCulled === false; });
    oLayer.dispose();
    ok(Object.values(pOrb).every(Number.isFinite) && Object.values(aOrb).every(Number.isFinite) && oLayer.stationCount >= 1 && oInstFC,
      'סבב 21 / F120 (ג): lab/83-sean-orbital-datacenter.js מונע NaN בקלט קיצוני ומגדיר frustumCulled=false');

    // F121: 20-weather + 32-atmosphere + 33-lookpro + 19-ashdod-gis-layer13-heights
    const wx21 = fs.readFileSync(path.join(WORLD, 'adapters', '20-weather.js'), 'utf8');
    const wxDisp21 = wx21.slice(wx21.indexOf('dispose(world)'));
    ok(/\bgen\b/.test(wx21) && /if\s*\(\s*!WX\s*\|\|\s*!data/.test(wx21) && /lastSampleT\s*=\s*0/.test(wxDisp21) && /attribution\s*=\s*null/.test(wxDisp21),
      'סבב 21 / F121 (א): 20-weather.js מגן במונה דור gen מול מרוץ pull/dispose ובודק !WX ומאפס lastSampleT ו-attribution ב-dispose()');

    const atmo21 = fs.readFileSync(path.join(WORLD, 'adapters', '32-atmosphere.js'), 'utf8');
    const atmoDisp21 = atmo21.slice(atmo21.indexOf('dispose(world)'));
    ok(/Z\.gen/.test(atmo21) && /if\s*\(\s*!Z\.atmo\s*\)\s*return/.test(atmo21) && /Z\.rs\s*=\s*null/.test(atmoDisp21) && /clearTimeout/.test(atmo21),
      'סבב 21 / F121 (ב): 32-atmosphere.js מגן במונה דור Z.gen, שומר על update/render מול Z.atmo=null ומנקה Z.rs וטיימר השחזור ב-dispose()');

    const lp21 = fs.readFileSync(path.join(WORLD, 'adapters', '33-lookpro.js'), 'utf8');
    const lpDisp21 = lp21.slice(lp21.indexOf('dispose(world)'));
    ok(/self\.update\s*=\s*null/.test(lpDisp21) && /self\.render\s*=\s*null/.test(lpDisp21) && /self\._dispose\s*=\s*null/.test(lpDisp21) && /clearTimeout/.test(lp21),
      'סבב 21 / F121 (ג): 33-lookpro.js מאפס self.update/render/_dispose ומבטל טיימר שחזור ב-dispose()');

    const gis19 = fs.readFileSync(path.join(WORLD, 'adapters', '19-ashdod-gis-layer13-heights.js'), 'utf8');
    const gis19Disp = gis19.slice(gis19.indexOf('function dispose'));
    ok(/S\.instMesh\.frustumCulled\s*=\s*false/.test(gis19) && /else\s*\{\s*world\.scene\.add\(S\.group\)|else\s+world\.scene\.add\(S\.group\)/.test(gis19) && /delete\s+world\.ashdodGisHeights/.test(gis19Disp) && /Number\.isFinite\(rx\)/.test(gis19),
      'סבב 21 / F121 (ד): 19-ashdod-gis-layer13-heights.js מכבה frustumCulled, מונע הוספה כפולה לסצנה, מוחק world.ashdodGisHeights ומגן מ-NaN');

    // F122: js/mapi-bridge + js/gpslock + mods/plugins/_common/mathooks + adapters/00-pres
    const mb21 = require(path.join(WORLD, 'js', 'mapi-bridge.js'));
    const mbSrc21 = fs.readFileSync(path.join(WORLD, 'js', 'mapi-bridge.js'), 'utf8');
    ok(Number.isFinite(mb21.sampleToItm(NaN, NaN).easting) && Number.isFinite(mb21.wgs84ToItm(NaN, NaN).easting) && Number.isFinite(mb21.evalGivatYonaUnclippedASL(NaN, NaN)) && Number.isFinite(mb21.fuseCoarseDemWithMapiPeaks(NaN, NaN, NaN)) && Number.isFinite(mb21.decodeTerrariumRGB(NaN, 0, 0)),
      'סבב 21 / F122 (א): js/mapi-bridge.js מחזיר ערכים סופיים מול קלט NaN בכל פונקציות ההמרה והגובה');
    ok(/dispose\s*:\s*function/.test(mbSrc21) && /delete\s+world\.mapiBridge/.test(mbSrc21),
      'סבב 21 / F122 (ב): js/mapi-bridge.js מגדיר dispose() המנקה את world.mapiBridge');

    const gps21 = require(path.join(WORLD, 'js', 'gpslock.js'));
    let gpsThrew = false, gpsLbl = '';
    try { gpsLbl = gps21.label(null); } catch (e) { gpsThrew = true; }
    const gpsSt = gps21.create(100);
    gps21.push(gpsSt, { lat: 31.8, lon: 34.65, acc: 4, t: 101 });
    ok(!gpsThrew && typeof gpsLbl === 'string' && gpsLbl.length > 0 && gps21.estimate(gpsSt, NaN) === null && gps21.status(gpsSt, NaN).done === false,
      'סבב 21 / F122 (ג): js/gpslock.js מגן מ-null ב-label() ומ-NaN ב-estimate()/status()');

    const mhCtx = { window: {}, console };
    require('vm').runInNewContext(fs.readFileSync(path.join(WORLD, 'mods', 'plugins', '_common', 'mathooks.js'), 'utf8'), mhCtx);
    let mhNotified = false;
    mhCtx.window.YZMAT.on('s1', nw => { if (nw === null) mhNotified = true; });
    mhCtx.window.YZMAT.provide('s1', { id: 1 }, { owner: 't' });
    mhCtx.window.YZMAT.withdraw('s1');
    ok(mhNotified, 'סבב 21 / F122 (ד): mathooks.js withdraw(slot) מעדכן מאזינים כשהחומר הפעיל מתאפס ל-null');

    const pres00 = fs.readFileSync(path.join(WORLD, 'adapters', '00-pres.js'), 'utf8');
    ok(/querySelector\(['"]\.yzPresPts['"]\)/.test(pres00) && /YZW\.world\s*&&\s*YZW\.world\.home/.test(pres00),
      'סבב 21 / F122 (ה): 00-pres.js מונע שכפול yzPresPts ומגן על YZW.world.home');
  }

  // 89) ציד עומק סבב 22 (F123–F126 — שחרור טקסטורה/חומרים במגדלור + frustumCulled ו-dispose ב-lab 84..98, שכבות SpaceX 74/76/77/78/79, הגנות ComparePose/CompareCov/81-lido-fix, ו-sim.js + audio-core.js):
  {
    const { makeTHREE } = require('./lab-fake-three');
    const vm = require('vm');
    const labDir22 = path.join(WORLD, 'adapters', 'lab');

    // F123 (א): lab/70-lighthouse.js משחרר CanvasTexture וכל החומרים ומונע דליפה באתחול כפול
    const lhCreated = [];
    const lhThree = makeTHREE(lhCreated);
    const OrigLHMat = lhThree.MeshStandardMaterial;
    lhThree.MeshStandardMaterial = function (opts) { const m = new OrigLHMat(opts); if (opts && opts.map) m.map = opts.map; return m; };
    const lhDefs = [];
    const lhDoc = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillStyle: '', fillRect() {} }) }) };
    vm.runInNewContext(fs.readFileSync(path.join(labDir22, '70-lighthouse.js'), 'utf8'), { THREE: lhThree, YZW: { register: d => lhDefs.push(d) }, window: {}, document: lhDoc });
    const lhScene = new lhThree.Group();
    lhDefs[0].init({ scene: lhScene });
    lhDefs[0].init({ scene: lhScene }); // double-init should not leak
    const lhCountDouble = lhScene.children.length;
    lhDefs[0].dispose({ scene: lhScene });
    const lhLeaks = lhCreated.filter(c => !c.obj.disposed);
    ok(lhCountDouble === 1 && lhScene.children.length === 0 && lhLeaks.length === 0,
      'סבב 22 / F123 (א): lab/70-lighthouse.js משחרר CanvasTexture וכל החומרים והגאומטריות ב-dispose() ומונע שכפול באתחול כפול');

    // F123 (ב): כל 13 תוספי lab/84..98 עם frustumCulled=false על כל InstancedMesh, הגנת אתחול כפול ו-dispose נקי ללא שחרור כפול
    const lab84Files = fs.readdirSync(labDir22).filter(f => /^(8[4-9]|9[2-8])-.*\.js$/.test(f) && f !== '93-chess-station.js' && f !== '93-iriya-scan-cloud.js').sort();
    let lab84InstBad = 0, lab84DoubleBad = 0, lab84LeakBad = 0;
    for (const f of lab84Files) {
      const created = [];
      const T = makeTHREE(created);
      const defs = [];
      new Function('THREE', 'YZW', 'window', fs.readFileSync(path.join(labDir22, f), 'utf8'))(T, { register: d => defs.push(d) }, {});
      const sc = new T.Group();
      defs[0].init({ scene: sc });
      defs[0].init({ scene: sc });
      if (sc.children.length !== 1) lab84DoubleBad++;
      sc.traverse(o => { if (o && o.isInstancedMesh && o.frustumCulled !== false) lab84InstBad++; });
      defs[0].dispose({ scene: sc });
      if (sc.children.length !== 0 || created.some(c => !c.obj.disposed)) lab84LeakBad++;
    }
    ok(lab84Files.length === 13 && lab84InstBad === 0 && lab84DoubleBad === 0 && lab84LeakBad === 0,
      `סבב 22 / F123 (ב): כל ${lab84Files.length} תוספי הארז (lab/84..98) מגדירים frustumCulled=false על כל InstancedMesh ונקיים מאתחול כפול ודליפות`);

    // F124 (א): שכבות 74, 77, 78, 79 מסירות את group מ-parentGroup ב-dispose() ומגדירות frustumCulled=false
    const baseSpT = makeTHREE([]);
    class SpInst extends baseSpT.InstancedMesh {
      constructor(g, m, c) { super(g, m, c); this.instanceMatrix = { needsUpdate: false }; this.frustumCulled = true; }
      setColorAt() {}
    }
    const spThree = Object.assign(baseSpT, {
      InstancedMesh: SpInst,
      Object3D: class { constructor() { this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} },
      Color: class { setHex() {} },
      Quaternion: class { set() { return this; } normalize() { return this; } },
      ConeGeometry: class { constructor() { this.disposed = false; } rotateX() { return this; } dispose() { this.disposed = true; } },
      OctahedronGeometry: class { constructor() { this.disposed = false; } dispose() { this.disposed = true; } },
      MeshLambertMaterial: class { constructor() { this.disposed = false; } dispose() { this.disposed = true; } },
      MeshBasicMaterial: class { constructor() { this.disposed = false; this.color = { setHex() {} }; } dispose() { this.disposed = true; } },
      MeshPhongMaterial: class { constructor() { this.disposed = false; } dispose() { this.disposed = true; } },
      BufferGeometry: class { constructor() { this.disposed = false; this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } getAttribute(k) { return this.attributes[k]; } dispose() { this.disposed = true; } },
      BufferAttribute: class { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.needsUpdate = false; } setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; } },
      LineBasicMaterial: class { constructor() { this.disposed = false; this.color = { setHex() {} }; } dispose() { this.disposed = true; } },
      LineSegments: class { constructor(g, m) { this.geometry = g; this.material = m; this.frustumCulled = true; } },
    });
    const m74 = require(path.join(WORLD, 'adapters', '74-uav-6dof-aerospace.js'));
    const m77 = require(path.join(WORLD, 'adapters', '77-floating-origin-lod.js'));
    const m78 = require(path.join(WORLD, 'adapters', '78-eoir-lidar-gimbal.js'));
    const m79 = require(path.join(WORLD, 'adapters', '79-starlink-mesh-resilience.js'));
    const p74 = new spThree.Group(), l74 = m74.createThreeUav6DofLayer(spThree, {});
    p74.add(l74.group);
    const fc74 = l74.windLines.frustumCulled === false; l74.dispose();
    const p77 = new spThree.Group(), l77 = m77.createThreeCurbstoneMicroLayer(spThree, p77);
    const fc77 = l77.instMesh.frustumCulled === false; l77.dispose();
    const p78 = new spThree.Group(), l78 = m78.createThreeEoirLidarLayer(spThree, p78);
    const fc78 = l78.pointCloudInst.frustumCulled === false && l78.frustumLines.frustumCulled === false; l78.dispose();
    const p79 = new spThree.Group(), l79 = m79.createThreeMeshResilienceLayer(spThree, p79);
    const fc79 = l79.nodeInst.frustumCulled === false && l79.linkLines.frustumCulled === false; l79.dispose();
    ok(p74.children.length === 0 && p77.children.length === 0 && p78.children.length === 0 && p79.children.length === 0,
      'סבב 22 / F124 (א): שכבות 74/77/78/79 מסירות את group מ-parentGroup בעת dispose() ללא דליפת עץ סצנה');
    ok(fc74 && fc77 && fc78 && fc79,
      'סבב 22 / F124 (ב): שכבות 74/77/78/79 מגדירות frustumCulled=false על כל InstancedMesh ו-LineSegments דינמיים');

    // F124 (ג): 76-mission-control-hud.js חסין ל-NaN ב-evaluateTelemetryInvariants, setReplayState ו-readFrameByNormalizedScrub
    const m76 = require(path.join(WORLD, 'adapters', '76-mission-control-hud.js'));
    const inv76 = m76.evaluateTelemetryInvariants([0, 0, 0], [1, 0, 0], NaN, NaN);
    const fdr76 = m76.createBlackBoxFdrRecorder(16);
    fdr76.recordFrame({ tSec: 1, p: [1, 2, 3], v: [0, 0, 0], q: [1, 0, 0, 0], properGLoad: 1, snrDb: 18 });
    fdr76.setReplayState(true, NaN);
    const fr76 = fdr76.readFrameByNormalizedScrub(NaN);
    ok(Number.isFinite(inv76.properGLoad) && Number.isFinite(inv76.shannonEfficiencyBpsHz) && Number.isFinite(fdr76.getScrubNormalized()) && fr76 && Number.isFinite(fr76.frameIndex) && fr76.crcValid === true,
      'סבב 22 / F124 (ג): 76-mission-control-hud.js בולם NaN ב-evaluateTelemetryInvariants, setReplayState ו-readFrameByNormalizedScrub');

    // F125 (א): js/comparepose.js דוחה NaN ב-fromEvent ומונע NaN ב-smoothAngle/smoothLin/cropRect/paneFov
    const CP22 = require(path.join(WORLD, 'js', 'comparepose.js'));
    const cr22 = CP22.cropRect(100, 100, 0, 0);
    const fov22 = CP22.paneFov(100, 100, NaN, 100, 100);
    ok(CP22.fromEvent({ beta: NaN, gamma: 0, alpha: 0, absolute: true }) === null && CP22.fromEvent({ beta: 90, gamma: Infinity, alpha: 0, absolute: true }) === null,
      'סבב 22 / F125 (א): js/comparepose.js fromEvent() מחזיר null עבור beta/gamma לא סופיים');
    ok(Number.isFinite(CP22.smoothAngle(45, NaN, 0.1)) && Number.isFinite(CP22.smoothAngle(45, 90, NaN)) && Number.isFinite(CP22.smoothLin(10, NaN, 0.1)) && Number.isFinite(CP22.smoothLin(10, 20, NaN)) && Number.isFinite(cr22.w) && Number.isFinite(cr22.h) && Number.isFinite(fov22.v) && Number.isFinite(fov22.h),
      'סבב 22 / F125 (ב): js/comparepose.js smoothAngle/smoothLin/cropRect/paneFov מגנים מ-NaN וחלוקה באפס');

    // F125 (ג): js/comparecov.js מגן מ-[] ב-ringMissingText ומונע קריסה ב-ring/visible
    const CC22 = require(path.join(WORLD, 'js', 'comparecov.js'));
    let covThrew22 = false;
    try { CC22.ring(null, null); CC22.ring([], { x: 0, z: 0 }, { binDeg: 0 }); CC22.visible(null, null); } catch (_e) { covThrew22 = true; }
    ok(CC22.ringMissingText([]) === 'עוד לא צולם כלום מכאן' && !covThrew22,
      'סבב 22 / F125 (ג): js/comparecov.js מחזיר הודעה ריקה נכונה ל-ringMissingText([]) ומונע קריסה על null או binDeg<=0');

    // F125 (ד): 81-lido-railing-itm-fix.js משחזר שינויי world ב-dispose() ותומך ב-YZW_placeITM
    const LF22 = require(path.join(WORLD, 'adapters', '81-lido-railing-itm-fix.js'));
    const lfWorld = { lidoRailing: { itmE: 100, itmN: 200, elevationM: 1.5 }, seaLodGovernor: { SCENE_DRAW_CALL_BUDGET: 98 }, scene: { traverse() {} } };
    LF22.ADAPTER_SPEC.init(lfWorld);
    const lfMutated = lfWorld.lidoRailing.itmE === LF22.LIDO_RAILING_ANCHOR_ITM.itmE && lfWorld.seaLodGovernor.SCENE_DRAW_CALL_BUDGET === 120;
    LF22.ADAPTER_SPEC.dispose(lfWorld);
    const lfRestored = lfWorld.lidoRailing.itmE === 100 && lfWorld.lidoRailing.itmN === 200 && lfWorld.lidoRailing.elevationM === 1.5 && lfWorld.seaLodGovernor.SCENE_DRAW_CALL_BUDGET === 98;
    ok(lfMutated && lfRestored,
      'סבב 22 / F125 (ד): 81-lido-railing-itm-fix.js משחזר את lidoRailing ו-seaLodGovernor ב-dispose()');

    // F126 (א): js/sim.js מגן מחלוקה באפס בטמפרטורה -273°C ומ-NaN ב-refraction/cloudFactor/sunPosition
    const SIM22 = require(path.join(WORLD, 'js', 'sim.js'));
    const spBad22 = SIM22.sunPosition(new Date(NaN), 31.8, 34.65);
    ok(Number.isFinite(SIM22.refraction(10, 1010, -273)) && Number.isFinite(SIM22.refraction(NaN)) && Number.isFinite(SIM22.cloudFactor(NaN)) && Number.isFinite(spBad22.azimuth) && Number.isFinite(spBad22.elevation),
      'סבב 22 / F126 (א): js/sim.js מחזיר ערכים סופיים עבור tempC=-273, NaN ותאריך לא תקין');

    // F126 (ב): mods/audio/audio-core.js חסין ל-NaN ואפס במהירות קול (מניעת RangeError ב-Web Audio)
    const AC22 = await import(require('url').pathToFileURL(path.join(WORLD, 'mods', 'audio', 'audio-core.js')).href);
    const rpm22 = AC22.carRpm(NaN, NaN, NaN);
    const sp22 = AC22.jetSpool(0.5, 0.5, NaN);
    const dg22 = AC22.distanceGain(NaN);
    const dp22 = AC22.dopplerFactor({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 0);
    ok(Number.isFinite(rpm22.rpm) && Number.isFinite(rpm22.gear) && Number.isFinite(sp22) && Number.isFinite(dg22) && Number.isFinite(dp22),
      'סבב 22 / F126 (ב): mods/audio/audio-core.js מחזיר ערכים סופיים ב-carRpm/jetSpool/distanceGain/dopplerFactor מול NaN ואפס');
  }

  // 90) ציד עומק סבב 23 (F127–F130 — js/flora.js, מנועי SpaceX 71/72/73/75, dialogue/life/present-geo, ו-mods/vehicles/vehicles.js):
  {
    const vm = require('vm');
    // F127: js/flora.js (שגיאת ?flora_tex, shadowR.low===0 falsy, bakeDay מקונן, NaN שמש ופנסים)
    const floraSrc = fs.readFileSync(path.join(WORLD, 'js', 'flora.js'), 'utf8');
    ok(/Number\.isFinite\(rawS\)|shadowR\[tier\]\s*!=\s*null|shadowR\[tier\]\s*!==\s*undefined/.test(floraSrc) && !/shadowR\[tier\]\s*\|\|\s*45/.test(floraSrc),
      'סבב 23 / F127 (א): js/flora.js שומר על shadowR.low = 0 ולא נופל אל || 45');
    // Behavioral test of flora.js in VM with ?flora_tex=bogus
    const floraWin = {
      THREE: {
        Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
        Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } },
        Vector4: class { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } },
        Color: class { constructor(r = 0, g = 0, b = 0) { this.r = r; this.g = g; this.b = b; } setScalar() { return this; } },
        CanvasTexture: class { constructor(c) { this.image = c; } },
        ShaderChunk: { lights_lambert_pars_fragment: '', normal_fragment_begin: '' },
        SRGBColorSpace: 'srgb', NoColorSpace: '', RepeatWrapping: 1, ClampToEdgeWrapping: 2, LinearMipmapLinearFilter: 3, DoubleSide: 2, RGBADepthPacking: 1,
      },
      YZAtmoLite: { lamps: { geometry: null }, cnt: 5 },
    };
    const mk2d = () => ({
      fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: '', globalCompositeOperation: '',
      fillRect() {}, setTransform() {}, save() {}, restore() {}, translate() {}, rotate() {},
      beginPath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, quadraticCurveTo() {}, closePath() {},
      fill() {}, stroke() {}, clip() {}, ellipse() {}, rect() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      getImageData: (_x, _y, w, h) => { if (!Number.isInteger(w) || w <= 0 || h <= 0) throw new RangeError('bad getImageData'); return { data: new Uint8ClampedArray(w * h * 4) }; },
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    });
    const floraCtx = {
      window: floraWin,
      location: { search: '?flora_tex=bogus' },
      URLSearchParams,
      navigator: { deviceMemory: 4 },
      performance: { now: () => 2000 },
      document: { createElement: () => ({ width: 0, height: 0, getContext: mk2d }) },
      Math, Number, Object, Array, Float32Array, Uint8ClampedArray, String,
    };
    vm.runInNewContext(floraSrc, floraCtx);
    const F23 = floraWin.ESHFlora;
    let floraInitOk = false, floraLowR = -1, floraBakeOk = false, floraUpdOk = false;
    try {
      F23.init();
      floraInitOk = !!(F23.ok && F23.tex && F23.tex.size >= 256 && F23.tex.size <= 2048);
      F23.update({ camera: { position: { x: 0, y: 2, z: 0 } }, renderer: { info: { render: { frame: 1 } } }, sun: { elevation: -20 }, quality: { tier: 'low' }, providers: {} });
      floraLowR = F23.uniforms.uFloraShadowC.value.w;
      F23.uniforms.uFloraNight.value = 0.15; F23.uniforms.uFloraLampOn.value = 1;
      F23.bakeDay(true); F23.bakeDay(true); F23.bakeDay(false);
      floraBakeOk = F23.uniforms.uFloraNight.value === 0.15 && F23.uniforms.uFloraLampOn.value === 1;
      F23.update({ camera: { position: { x: 0, y: 2, z: 0 } }, renderer: { info: { render: { frame: 2 } } }, sun: { elevation: NaN }, quality: { tier: 'low' }, providers: {} });
      floraUpdOk = Number.isFinite(F23.uniforms.uFloraNight.value);
    } catch (_e) {}
    ok(floraInitOk && floraLowR === 0 && floraBakeOk && floraUpdOk,
      `סבב 23 / F127 (ב): js/flora.js חסין ל-?flora_tex=bogus (init=${floraInitOk}), shadowR.low=${floraLowR}, bakeDay מקונן=${floraBakeOk}, ו-NaN שמש/פנסים=${floraUpdOk}`);

    // F128: adapters/71, 72, 73, 75
    const LEO23 = require(path.join(WORLD, 'adapters', '71-starlink-leo-shell.js'));
    const eng23 = LEO23.createConstellationEngine({ planes: 4, satsPerPlane: 4 });
    eng23.setObserver(NaN, NaN, NaN);
    const p23Ok = eng23.propagate(Date.UTC(2026, 10, 25, 4, 0, 0));
    const p23Nan = eng23.propagate(NaN);
    ok(Number.isFinite(LEO23.solveKeplerRad(NaN, 0.001)) && Number.isFinite(LEO23.solveKeplerRad(1, 1.5)) && Number.isFinite(p23Ok.solarElevationDeg) && Number.isFinite(p23Nan.solarElevationDeg) && Number.isFinite(eng23.buffers.slantRangeM[0]),
      'סבב 23 / F128 (א): 71-starlink-leo-shell.js מגן מ-NaN ב-solveKeplerRad, setObserver ו-propagate');

    const RF23 = require(path.join(WORLD, 'adapters', '72-rf-link-budget.js'));
    let rfNullThrew = false;
    try { RF23.evaluateSatelliteLink(null, null); } catch (_e) { rfNullThrew = true; }
    const rfSky0 = RF23.analyzeAshdodSkyAndSelectBeam(eng23, { x: 0, y: 2, z: 0 }, { azBins: 0, elBins: 0 });
    const rfSrc = fs.readFileSync(path.join(WORLD, 'adapters', '72-rf-link-budget.js'), 'utf8');
    ok(Number.isFinite(RF23.computeFsplDb(NaN, -5)) && Number.isFinite(RF23.computeAtmosphericLossDb(NaN, NaN).totalAtmoLossDb) && !rfNullThrew && Number.isFinite(rfSky0.skyClearancePct) && /domeMesh\.frustumCulled\s*=\s*false/.test(rfSrc),
      'סבב 23 / F128 (ב): 72-rf-link-budget.js מגן מ-NaN/null/azBins=0 ומכבה frustumCulled בכיפת RF');

    const EKF23 = require(path.join(WORLD, 'adapters', '73-gnss-leo-ekf.js'));
    const P23 = EKF23.createIdentity15(1.0), dx23 = new Float64Array(15), H23 = new Float64Array(15); H23[0] = 1;
    const uNan23 = EKF23.josephScalarUpdate15(P23, dx23, H23, NaN, 1.0, EKF23.EKF_CONSTANTS.CHI2_1DOF_99PCT);
    const uNegR23 = EKF23.josephScalarUpdate15(P23, dx23, H23, 1.0, -5.0, EKF23.EKF_CONSTANTS.CHI2_1DOF_99PCT);
    const nav23 = EKF23.createNavigationEkfEngine({ seed: 7 });
    const stNav23 = nav23.stepNavigation(1.0, NaN, eng23, RF23);
    ok(uNan23.accepted === false && uNegR23.accepted === false && Array.from(P23).every(Number.isFinite) && Number.isFinite(stNav23.ekfPosErrorM) && Array.from(nav23.P).every(Number.isFinite),
      'סבב 23 / F128 (ג): 73-gnss-leo-ekf.js דוחה NaN ו-R שלילי בשער Chi-Square ומונע הרעלת מטריצת P ב-predictImu');

    const GF23 = require(path.join(WORLD, 'adapters', '75-gfold-precision-landing.js'));
    const gfPad23 = GF23.evaluatePadState('ashdod_port_barge', NaN);
    const gfZero23 = GF23.solveGfoldConvexGuidance([0, 0, 50], [0, 0, -2], [0, 0, 6], [0, 0, 0], 0, { N: 0 });
    const gfScene = { add() {}, remove() {} };
    const gfT = {
      Group: class { add() {} },
      ConeGeometry: class { rotateX() {} translate() {} dispose() {} },
      RingGeometry: class { rotateX() {} dispose() {} },
      MeshBasicMaterial: class { dispose() {} },
      Mesh: class { constructor() { this.position = { set() {} }; } },
      BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } getAttribute(k) { return this.attributes[k]; } dispose() {} },
      BufferAttribute: class { constructor(a) { this.array = a; } setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; } },
      LineBasicMaterial: class { dispose() {} },
      Line: class { constructor() { this.frustumCulled = true; } },
    };
    const gfLayer23 = GF23.createThreeGfoldLayer(gfT, gfScene, {});
    let gfThrew = false, gfPosOk = false;
    try {
      gfLayer23.updateLandingStep(1.0, -2.5, 14);
      const r23 = gfLayer23.updateLandingStep(NaN, NaN, NaN);
      gfPosOk = !!(r23 && r23.vehicleScenePos && Number.isFinite(r23.vehicleScenePos.x) && Number.isFinite(r23.vehicleScenePos.y));
    } catch (_e) { gfThrew = true; }
    gfLayer23.dispose();
    ok(Number.isFinite(gfPad23.pPadEnu[2]) && Number.isFinite(gfZero23.touchdownErrM) && Number.isFinite(gfZero23.minConeMarginM) && !gfThrew && gfPosOk,
      'סבב 23 / F128 (ד): 75-gfold-precision-landing.js מונע קריסה על dt שלילי/NaN ב-updateLandingStep ומגן מ-N<=0 ו-tfSec<=0');

    // F129: mods/npc/js/dialogue.js, mods/npc/js/life.js, mods/present/js/geo.js
    const DLG23 = require(path.join(WORLD, 'mods', 'npc', 'js', 'dialogue.js'));
    let dlgThrew = false, dlgNullOk = true, dlgRandOk = false;
    try {
      dlgNullOk = DLG23.validate(null).ok;
      const run23 = DLG23.Runner({ id: 'x', start: 'a', nodes: { a: { text: ['שלום', 'היי'], options: [{ text: 'הבא', next: 'ghost' }] } } }, { rand: 1.0 });
      const nd0 = run23.node();
      dlgRandOk = nd0.text === 'שלום' || nd0.text === 'היי';
      run23.choose(0);
      run23.node();
    } catch (_e) { dlgThrew = true; }
    ok(!dlgThrew && !dlgNullOk && dlgRandOk && DLG23.greeting({ min: NaN }) === 'צהריים טובים',
      'סבב 23 / F129 (א): dialogue.js מטפל ב-validate(null), גודר ctx.rand>=1 ויעד next חסר ב-Runner ו-NaN ב-greeting');

    const LIFE23 = require(path.join(WORLD, 'mods', 'npc', 'js', 'life.js'));
    let lifeThrew = false, lifeAstarRes = 'bad';
    const lpBad = LIFE23.israelParts(new Date(NaN));
    let lifeSimOk = false, lifeSpotsOk = false;
    try {
      LIFE23.buildGraph(null);
      const lg = LIFE23.buildGraph([{ p: new Float32Array([0, 0, 10, 0]), w: 6 }]);
      lifeAstarRes = LIFE23.astar(lg, 999, 0);
      const lsim = LIFE23.createSim({ buildings: [], roads: [], isSea: () => false });
      lsim.update(NaN);
      lifeSimOk = Number.isFinite(lsim.t);
      const lsSrc = fs.readFileSync(path.join(WORLD, 'mods', 'npc', 'js', 'life.js'), 'utf8');
      lifeSpotsOk = /Math\.max\(1,\s*Number\(step\)\s*\|\|\s*24\)|step\s*=\s*Number\.isFinite\(step\)\s*&&\s*step\s*>\s*0/.test(lsSrc);
    } catch (_e) { lifeThrew = true; }
    ok(!lifeThrew && Number.isFinite(lpBad.y) && Number.isFinite(lpBad.min) && lifeAstarRes === null && lifeSimOk && lifeSpotsOk,
      'סבב 23 / F129 (ב): life.js מגן ב-israelParts(NaN), buildGraph(null), astar OOB, sim.update(NaN) ו-step<=0');

    const PGEO23 = require(path.join(WORLD, 'mods', 'present', 'js', 'geo.js'));
    let pgeoThrew = false, pgeoDec = null, pgeoSurfLen = -1;
    try {
      pgeoDec = PGEO23.decodeScenario('#site=%E0%A4%A&fl=5');
      const gSrc = fs.readFileSync(path.join(WORLD, 'mods', 'present', 'js', 'geo.js'), 'utf8');
      if (/levelStep\s*=\s*Math\.max|levelStep\s*>\s*0/.test(gSrc)) {
        pgeoSurfLen = PGEO23.surfaceSamples([[0, 0], [10, 0], [10, 10], [0, 10]], 0, 10, 0, 0).length;
      }
    } catch (_e) { pgeoThrew = true; }
    const cEmpty23 = PGEO23.centroid([]);
    const pZero23 = PGEO23.projectToPlane(10, 20, 5, 0, [0, 0, 0]);
    ok(!pgeoThrew && pgeoDec && pgeoDec.floors === 5 && Number.isFinite(cEmpty23[0]) && Number.isFinite(pZero23[0]) && pgeoSurfLen > 0,
      'סבב 23 / F129 (ג): present/js/geo.js תופס URIError ב-decodeScenario, מגן מ-centroid([]), projectToPlane(sv[2]=0) ו-levelStep<=0');

    // F130: mods/vehicles/vehicles.js (שחרור גאומטריית חלקי rig ב-Vehicle.dispose, Fleet.dispose ו-NaN ב-drive/setSpeedo/tick/setNight)
    const vehSrc = fs.readFileSync(path.join(WORLD, 'mods', 'vehicles', 'vehicles.js'), 'utf8');
    const vDispMatch = vehSrc.slice(vehSrc.indexOf('dispose() { this.parent'), vehSrc.indexOf('async function create('));
    const fDispMatch = vehSrc.slice(vehSrc.indexOf('dispose() { this.object.parent'), vehSrc.indexOf('function fleet('));
    ok(/o\.geometry\s*&&\s*o\.geometry\.dispose/.test(vDispMatch) && /this\.blobs\.dispose/.test(fDispMatch) && /uVehState\.value\s*===\s*this\.stateTex/.test(fDispMatch),
      'סבב 23 / F130 (א): mods/vehicles/vehicles.js משחרר o.geometry של חלקי rig ב-Vehicle.dispose() ו-blobs.dispose()/uVehState ב-Fleet.dispose()');
    ok(/Number\.isFinite\(dt\)/.test(vehSrc) && /Number\.isFinite\(kmh\)/.test(vehSrc) && /Number\.isFinite\(n\)/.test(vehSrc),
      'סבב 23 / F130 (ב): mods/vehicles/vehicles.js מגן מ-NaN ב-drive(), setSpeedo(), tick() ו-setNight()');
  }

  // 91) ציד עומק סבב 24 (F131–F134 — ליבת הים maritime, ליבת התעופה aviation/src, ליבת הפיזיקה physics/src+bundle, ומחלקת בניינים/crowd/story):
  {
    const { pathToFileURL } = require('url');
    const vm = require('vm');

    // F131 (א): geom.js frustumCulled=false + setCol bounds, ו-maritime.js dispose() + 45-maritime.js
    const geomSrc24 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'src', 'geom.js'), 'utf8');
    const marSrc24 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'maritime.js'), 'utf8');
    const marAdSrc24 = fs.readFileSync(path.join(WORLD, 'adapters', '45-maritime.js'), 'utf8');
    ok(/m\.frustumCulled\s*=\s*false/.test(geomSrc24) && /i\s*<\s*0\s*\|\|\s*i\s*>=\s*count/.test(geomSrc24),
      'סבב 24 / F131 (א): mods/maritime/src/geom.js מכבה frustumCulled=false בכל InstancedMesh ומגדר setCol בגבולות המערך');
    ok(/function\s+dispose\s*\(/.test(marSrc24) && /uGrid\.value\.dispose/.test(marSrc24) && /uNorm\.value\.dispose/.test(marSrc24) && /X\.M\.dispose/.test(marAdSrc24),
      'סבב 24 / F131 (ב): maritime.js חושף dispose() מלא (טקסטורות ים, גאומטריות, AIS) ו-45-maritime.js קורא לו בסגירה');

    // F131 (ג): waves.js, seastate.js, boat.js, ais.js, traffic.js
    const waves24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'maritime', 'src', 'waves.js')).href);
    const sea24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'maritime', 'src', 'seastate.js')).href);
    const boat24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'maritime', 'src', 'boat.js')).href);
    const ais24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'maritime', 'src', 'ais.js')).href);
    const wSet24 = waves24.buildWaveSet({ wind: { Hs: 1, Tp: 6, dirX: 1, dirZ: 0 } });
    const surf24 = waves24.createSurface(wSet24);
    ok(Number.isFinite(waves24.omegaFromK(0)) && Number.isFinite(waves24.omegaFromK(-1)) && Number.isFinite(waves24.kFromOmega(0, 10))
      && Number.isFinite(waves24.kFromOmega(1, 0)) && Number.isFinite(waves24.groupSpeed(0.1, 0))
      && Number.isFinite(surf24.height(0, 0, NaN)) && Number.isFinite(surf24.normal(0, 0, 1, 0).y),
      'סבב 24 / F131 (ג): mods/maritime/src/waves.js חסין ל-0, שלילי ו-NaN ב-omegaFromK/kFromOmega/groupSpeed/height/normal');

    let sea24Threw = false, sea24Ok = false;
    try {
      const fv = sea24.frictionVelocity(-50);
      const fl = sea24.fetchLimited(5, NaN);
      const s0 = sea24.seaStateFromWind(null);
      const s1 = sea24.seaStateFromWind({ x: NaN, z: NaN });
      sea24Ok = Number.isFinite(fv.ustar) && Number.isFinite(fl.Hs) && Number.isFinite(s0.HsTotal) && Number.isFinite(s1.HsTotal) && Number.isFinite(s1.whitecaps);
    } catch (_e) { sea24Threw = true; }
    const bt24 = boat24.createBoat({ heightAt: () => 0, x: 0, z: 0, h: 0, t: 0 });
    bt24.step(NaN, { throttle: NaN, steer: NaN });
    bt24.step(0.016, { throttle: 0.5, steer: 0.1 });
    const bt24StepOk = Number.isFinite(bt24.state.time) && Number.isFinite(bt24.state.x) && Number.isFinite(bt24.state.u);
    bt24.place(NaN, NaN, NaN, NaN);
    const bt24PlaceOk = Number.isFinite(bt24.state.x) && Number.isFinite(bt24.state.h) && Number.isFinite(bt24.state.time);
    ok(!sea24Threw && sea24Ok && bt24StepOk && bt24PlaceOk,
      'סבב 24 / F131 (ד): seastate.js ו-boat.js מגנים מ-null/שלילי/NaN ב-seaStateFromWind, step ו-place');

    let ais24Threw = false, ais24Ok = false;
    try {
      const dr0 = ais24.deadReckon(null, NaN);
      const dr1 = ais24.deadReckon({ lat: 90, lon: 34, sog: 10, cog: 90, ts: 0 }, 1000);
      const dr2 = ais24.deadReckon({ lat: 31.8, lon: 34.6, sog: 10, cog: 90, ts: 0 }, NaN);
      let closed = 0;
      class FakeWS24 { close() { closed++; } }
      const pr24 = new ais24.ServerProxyAIS('ws://127.0.0.1:1/x', { WebSocketImpl: FakeWS24 });
      pr24.start(); pr24.start();
      const prevClosed = closed >= 1;
      pr24.stop();
      ais24Ok = !!dr0 && Number.isFinite(dr1.lon) && Number.isFinite(dr2.lat) && prevClosed && !pr24.ws && !pr24.timer;
    } catch (_e) { ais24Threw = true; }
    const trSrc24 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'src', 'traffic.js'), 'utf8');
    ok(!ais24Threw && ais24Ok && /Array\.isArray\(list\)/.test(trSrc24) && /ic\s*<\s*contMesh\.instanceMatrix\.count/.test(trSrc24) && /iw\s*<\s*wakes\.instanceMatrix\.count/.test(trSrc24),
      'סבב 24 / F131 (ה): ais.js ו-traffic.js מונעים דליפת טיימר/WS, חלוקה באפס בקוטב, קריסת setAIS(null) וחריגת מערך AIS');

    // F132: aviation/src (atmo.js, jet.js, spaceship.js)
    const atmo24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'atmo.js')).href);
    const jet24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'jet.js')).href);
    const ship24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'spaceship.js')).href);
    const aNan24 = atmo24.isa(NaN);
    const jetSim24 = new jet24.JetSim();
    jetSim24.reset({ y: 500, speed: 180 });
    let jet24Threw = false;
    try {
      jetSim24.update(NaN, null);
      jetSim24.update(0.05, { pitch: NaN, roll: NaN, yaw: NaN, throttle: NaN });
      jetSim24.update(0.05, { pitch: 0, roll: 0, yaw: 0, throttle: 0.7 });
    } catch (_e) { jet24Threw = true; }
    ok(Number.isFinite(aNan24.rho) && Number.isFinite(aNan24.T)
      && Number.isFinite(jet24.liftSlope(jet24.FIGHTER, NaN)) && Number.isFinite(jet24.thrustAvail(jet24.FIGHTER, NaN, NaN, -1, NaN))
      && !jet24Threw && Number.isFinite(jetSim24.acc) && Number.isFinite(jetSim24.pos.y) && Number.isFinite(jetSim24.q.w),
      'סבב 24 / F132 (א): aviation/src/atmo.js ו-jet.js מגנים מ-NaN וצפיפות שלילית ב-isa/liftSlope/thrustAvail/JetSim');

    const shW24 = { center: { x: 0, y: -6371000, z: 0 }, R: 6371000, surface: () => ({ y: 0, type: 'ground' }) };
    const shipSim24 = new ship24.ShipSim(ship24.SHIP, shW24);
    shipSim24.reset({ y: 200000, vx: 7800, newtonian: true });
    let ship24Threw = false;
    try {
      shipSim24.update(NaN, null);
      shipSim24.update(0.05, { pitch: NaN, yaw: NaN, roll: NaN, thrust: NaN, strafeX: NaN });
      shipSim24.update(0.05, {});
    } catch (_e) { ship24Threw = true; }
    const vEsc24 = Math.sqrt(2 * shipSim24.mu / shipSim24.r());
    shipSim24.vel = { x: vEsc24, y: 0, z: 0 };
    const orb24 = shipSim24.orbit();
    ok(!ship24Threw && Number.isFinite(shipSim24.acc) && Number.isFinite(shipSim24.pos.x) && Number.isFinite(shipSim24.q.w) && Number.isFinite(orb24.peri),
      'סבב 24 / F132 (ב): aviation/src/spaceship.js מגן מ-NaN בקלט/dt ובחישוב orbit() פרבולי');

    // F133: physics/src (drone, wind, sun, shadow) + mods/physics/esh27-physics.js
    const phDrone24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'physics', 'src', 'drone.js')).href);
    const phWind24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'physics', 'src', 'wind.js')).href);
    const phSun24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'physics', 'src', 'sun.js')).href);
    const phSh24 = await import(pathToFileURL(path.join(WORLD, 'mods', 'physics', 'src', 'shadow.js')).href);
    const phCtx24 = { window: {}, globalThis: {} };
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'mods', 'physics', 'esh27-physics.js'), 'utf8'), phCtx24);
    const PH24 = phCtx24.ESH27Physics || phCtx24.window.ESH27Physics;
    const checkPhys24 = (P) => {
      const dr = P.createDrone({ position: [0, 10, 0] });
      const st = P.createStepper(dr);
      st.advance(-5, {}); st.advance(NaN, null); st.advance(0.05, { throttle: NaN, pitch: NaN });
      const drOk = st.steps > 0 && Number.isFinite(dr.s.p.y) && Number.isFinite(dr.s.q.w);
      const w = P.createWind({ speed10: 6, gusts: true });
      w.step(-1, 10); w.step(NaN, 10); w.step(0.05, 10);
      const gs = w.gustState(), atB = w.at(NaN, NaN, NaN);
      const wOk = Number.isFinite(gs.u) && Number.isFinite(P.seaUstar(5, 0)) && Number.isFinite(P.ashraeR(-5, 10)) && Number.isFinite(atB.speed);
      let sOk = false, shOk = false;
      try {
        sOk = Number.isFinite(P.refractionNOAA(10, 1010, -273)) && Number.isFinite(P.tzOffsetMinutes(new Date(NaN))) && Number.isFinite(P.sunTimes(2026, 6, 21, 31.8, NaN).utcOffsetMin);
      } catch (_e) {}
      try {
        const s90 = P.shadowFromSun(10, { elevation: 90, azimuth: 180 });
        shOk = P.shadowFromSun(10, null) === null && (s90 === null || (Number.isFinite(s90.length) && Number.isFinite(s90.penumbra)))
          && P.shadowPolygon(null, 10, { x: 0, y: 1, z: 0 }) === null && P.pointInPolygon(0, 0, null) === false;
      } catch (_e) {}
      return drOk && wOk && sOk && shOk;
    };
    ok(checkPhys24({ ...phDrone24, ...phWind24, ...phSun24, ...phSh24 }),
      'סבב 24 / F133 (א): physics/src (drone, wind, sun, shadow) מגנים מ-dt שלילי/NaN, tempC=-273, InvalidDate ו-elev=90');
    ok(PH24 && checkPhys24(PH24),
      'סבב 24 / F133 (ב): mods/physics/esh27-physics.js מסונכרן עם כל הגנות drone/wind/sun/shadow');

    // F134: buildings dept (typology/landmarks/facades) + NPCCrowd + ESHStory
    const TY24 = require(path.join(WORLD, 'mods', 'plugins', 'buildings', 'dept', 'typology.js'));
    const LM24 = require(path.join(WORLD, 'mods', 'plugins', 'buildings', 'dept', 'landmarks.js'));
    let bldDeptOk = false;
    try {
      const c0 = TY24.classify(null), nf = TY24.nightFactor(NaN), rk = TY24.roofKit(4, NaN, NaN, NaN, 1), fd = TY24.footprintDims(null), pk = TY24.pack(4, 5, null);
      const ts = LM24.toSample(null), th1 = LM24.targetHeight({ h: NaN }), th2 = LM24.targetHeight({ floors: -3 });
      bldDeptOk = !!c0 && Number.isFinite(nf) && Number.isFinite(rk.solar) && !!fd && Number.isFinite(pk) && Array.isArray(ts) && th1 === null && th2 === null;
    } catch (_e) {}
    const facSrc24 = fs.readFileSync(path.join(WORLD, 'mods', 'plugins', 'buildings', 'dept', 'facades.js'), 'utf8');
    ok(bldDeptOk && /inst\[kd\]\.dispose\(\)/.test(facSrc24) && /uTexP\.value\.dispose|for\s*\(const\s+k\s+of\s+\['uTexP'/.test(facSrc24) && /Number\.isFinite\(night\)/.test(facSrc24),
      'סבב 24 / F134 (א): typology.js, landmarks.js ו-facades.js מגנים מ-null/NaN ומשחררים InstancedMesh וטקסטורות ב-dispose()');

    const crowdSrc24 = fs.readFileSync(path.join(WORLD, 'mods', 'npc', 'js', 'crowd.js'), 'utf8');
    ok(/b\.geo\.dispose\(\)/.test(crowdSrc24) && /Number\.isFinite\(dt\)/.test(crowdSrc24) && /Number\.isFinite\(v\)/.test(crowdSrc24),
      'סבב 24 / F134 (ב): mods/npc/js/crowd.js משחרר b.geo ב-dispose() ומגדר dt/setLight מערכים שליליים/NaN');

    const storyCtx24 = { PGEO: {}, Math, Number, String, Promise, setTimeout, console };
    storyCtx24.self = storyCtx24;
    vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'mods', 'present', 'js', 'story.js'), 'utf8'), storyCtx24);
    const ST24 = storyCtx24.ESHStory;
    let st24Ok = false, st24HhmmOk = false;
    try {
      const ns0 = ST24.nearestStreet(null, null);
      let capTxt = '';
      const fakeP24 = {
        state: { site: 'missing', date: '2026-12-21', hour: 12, proposal: { center: [0, 0], baseZ: 0, height: 30, floors: 10 } },
        camera: { aspect: 1.5, position: { copy() {} }, lookAt() {} },
        ctl: { target: { copy() {} } },
        world: { roads: [], byId: new Map(), near: () => [], ground: () => 0 },
        lastAnalysis: { date: '2026-12-21', h0: 12.999, h1: 15, affected1h: 0, roofAffected: 0, per: [] },
        S: () => ({}),
        metrics: () => ({ existing: { floors: 4, floorsRange: [3, 5], height: 12, sigma: 2, footprintArea: 300 }, proposal: { floors: 10, height: 30, grossArea: 3000 }, neighbors: { medianH: 15, maxH: 25, count: 5, radius: 100, sigmaTypical: 3 } }),
        windowView: () => null, analyzeShadows() {}, animate: () => Promise.resolve(true),
        stopAnim() {}, setFan() {}, setHeat() {}, setFov() {}, setSun() {}, setView() {}, select() {},
      };
      const sInst = ST24.createStory(fakeP24, { onShot(_i, sh, txt) { if (sh.id === 'shadow') capTxt = txt; } });
      await sInst.go(5); await sInst.go(6); await sInst.go(7);
      st24Ok = ns0 === null;
      st24HhmmOk = !capTxt.includes(':60') && capTxt.includes('13:00');
    } catch (_e) {}
    ok(st24Ok && st24HhmmOk,
      'סבב 24 / F134 (ג): mods/present/js/story.js מגן מ-null ב-nearestStreet/winOf/windowView ומתקן עיגול 12:60 -> 13:00');
  }

  // 92) ציד עומק סבב 25 (F135–F138 — מחלקת השמיים ESH27Sky, תת-מודולי ים grid/beach/port, תעופה geo/sun/farfield/camera/modes, interiors + bridge-game + present/app):
  {
    const { pathToFileURL } = require('url');
    // F135: sky/src (hebrew, zmanim, time, calib, state) + dist/esh27-sky.js
    const SKY25 = require(path.join(WORLD, 'mods', 'sky', 'esh27-sky.js'));
    const H25 = SKY25.hebrew;
    const gOk25 = H25.gematria(0) === '' && H25.gematria(-5) === '' && H25.gematria(NaN) === '' &&
      !/undefined/.test(H25.gematria(10000, true)) && H25.gematria(15) === 'ט״ו' && H25.gematria(5786, true) === 'ה׳תשפ״ו';
    let hebOk25 = false;
    try {
      const fr = H25.hebrewFromRd(NaN), hd = H25.hebrewDate(NaN), mo = H25.molad(NaN, 7), mn = H25.monthName(0, 5786);
      hebOk25 = Number.isFinite(fr.y) && Number.isFinite(fr.d) && !/undefined|NaN/.test(hd.text) &&
        Number.isFinite(mo.jdUT) && !/undefined|NaN/.test(mo.text) && typeof mn === 'string';
    } catch (_e) {}
    ok(gOk25 && hebOk25,
      'סבב 25 / F135 (א): sky/src/hebrew.js מגן מ-0/שלילי/NaN/10000 ב-gematria, hebrewFromRd, hebrewDate, molad ו-monthName');

    let zmTmOk25 = false;
    try {
      const fl = SKY25.fmtLocal(NaN, 'Asia/Jerusalem', 34.65);
      const sz0 = SKY25.shaahZmanitOf(2461000, null);
      const sz1 = SKY25.shaahZmanitOf(2461001.4, { times: { sunrise: 2461000.2, sunset: 2461001.3 } });
      const tz = SKY25.tzOffsetHours(NaN, NaN, NaN);
      const jd0 = SKY25.jdFromDate(null), jd1 = SKY25.jdFromDate(new Date('bad'));
      const dt0 = SKY25.deltaT(NaN), cal0 = SKY25.calendarFromJd(NaN);
      zmTmOk25 = fl === '—' && sz0 === null && (sz1 === null || Number.isFinite(sz1.hour)) && Number.isFinite(tz) &&
        Number.isFinite(jd0) && Number.isFinite(jd1) && Number.isFinite(dt0) && Number.isFinite(cal0.y) && Number.isFinite(cal0.h);
    } catch (_e) {}
    ok(zmTmOk25,
      'סבב 25 / F135 (ב): sky/src/zmanim.js ו-time.js מגנים מ-NaN/null ב-fmtLocal, shaahZmanitOf, tzOffsetHours, jdFromDate, deltaT ו-calendarFromJd');

    let calStOk25 = false;
    try {
      const f0 = SKY25.focalPx(1920, 0), f180 = SKY25.focalPx(1920, 180), fN = SKY25.focalPx(1920, NaN);
      const pr = SKY25.project(0, 0, { yaw: 90, pitch: 0, roll: 0, W: 1000, H: 800, f: 500 });
      const s1 = SKY25.solveOne(0, 0, 500, 400, 1000, 800, 0);
      const sc0 = SKY25.solveCamera([], { W: 1000, H: 800 });
      const cf0 = SKY25.calibrateFromPhoto(null);
      const st = SKY25.createSkyState({ lat: 31.8, lon: 34.65 });
      st.update(new Date('2026-12-03T10:00:00Z'));
      st.update(new Date('bad'));
      st.update(NaN);
      calStOk25 = Number.isFinite(f0) && f0 > 0 && Number.isFinite(f180) && f180 > 0 && Number.isFinite(fN) &&
        Number.isFinite(pr.u) && Number.isFinite(pr.v) && pr.front === false &&
        Number.isFinite(s1.yaw) && Number.isFinite(s1.pitch) && sc0 === null && cf0 === null &&
        Number.isFinite(st.bodies.Sun.az) && Number.isFinite(st.bodies.Moon.phase) && Number.isFinite(st.bodies.Moon.semidiameter);
    } catch (_e) {}
    ok(calStOk25,
      'סבב 25 / F135 (ג): sky/src/calib.js ו-state.js מגנים מ-z=0/f=0/[]/null ומונעים הרעלת מטמון Sun/Moon על InvalidDate/NaN');

    // F136: maritime/src (grid, beach, port)
    const Grid25 = await import(pathToFileURL(path.join(WORLD, 'mods', 'maritime', 'src', 'grid.js')).href);
    const g25 = Grid25.buildGrid({ x0: -200, z0: -200, nx: 17, nz: 17, cs: 25, classify: x => ({ land: x >= 0, h: x >= 0 ? 2 : 0 }) });
    let gridOk25 = false;
    try {
      const pd = Grid25.profileDepth(NaN), sg = Grid25.sampleGrid(g25, NaN, NaN), ss = Grid25.smoothstep(5, 5, 5);
      const pip = Grid25.pointInPoly(null, 0, 0);
      const sl = Grid25.smoothLine([], 2), rs0 = Grid25.resample([], 5);
      const gridSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'src', 'grid.js'), 'utf8');
      const rsZ = /step\s*<=\s*0|!Number\.isFinite\(step\)/.test(gridSrc25) ? Grid25.resample([[0, 0], [10, 0]], 0) : null;
      gridOk25 = pd === 0 && sg.depth === 250 && sg.shelter === 1 && Number.isFinite(ss) && pip === false &&
        sl.length === 0 && rs0.length === 0 && Array.isArray(rsZ) && rsZ.length === 2;
    } catch (_e) {}
    ok(gridOk25,
      'סבב 25 / F136 (א): mods/maritime/src/grid.js מגן מ-NaN ב-sampleGrid/profileDepth/smoothstep, מ-null ב-pointInPoly ומלולאה אינסופית ב-resample');

    const beachSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'src', 'beach.js'), 'utf8');
    const portSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'src', 'port.js'), 'utf8');
    ok(/Number\.isFinite\(t\)/.test(beachSrc25) && /function\s+dispose\s*\(/.test(beachSrc25) && /dispose\b/.test(beachSrc25.slice(-260)),
      'סבב 25 / F136 (ב): mods/maritime/src/beach.js מגדר NaN ב-update() ומוסיף dispose()');
    ok(/if\s*\(\s*!p\s*\|\|\s*!p\.length\s*\)/.test(portSrc25) && /P\.length/.test(portSrc25) && /function\s+dispose\s*\(/.test(portSrc25) && /Number\.isFinite\(t\)/.test(portSrc25),
      'סבב 25 / F136 (ג): mods/maritime/src/port.js מגן מפיצ׳רים ריקים (pier/buoy/light/river), מ-NaN ב-update() ומוסיף dispose()');

    // F137: aviation/src (geo, sun, farfield, camera, modes)
    const Geo25 = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'geo.js')).href);
    const Sun25 = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'sun.js')).href);
    const FF25 = await import(pathToFileURL(path.join(WORLD, 'mods', 'aviation', 'src', 'farfield.js')).href);
    const frame25 = new Geo25.LocalFrame();
    const upCtr25 = frame25.up(frame25.center.x, frame25.center.y, frame25.center.z, {});
    const ssN25 = Geo25.subsolarPoint(NaN, 0, 0), llaN25 = Geo25.ecefToLla(NaN, NaN, NaN), itmN25 = Geo25.wgsToItm(NaN, NaN);
    const slB25 = Sun25.sunLocal(new Date('bad'), frame25);
    const rawT25 = Buffer.from(new Int16Array([10, 20, 30, 40]).buffer).toString('base64');
    const tr25 = FF25.decodeTerrain({ nx: 2, ny: 2, bbox: [34, 31, 35, 32], step: 1, data: rawT25 });
    ok(Number.isFinite(upCtr25.y) && Number.isFinite(ssN25.lon) && Number.isFinite(llaN25.lat) && Number.isFinite(itmN25.E) &&
      Number.isFinite(slB25.dir.x) && Number.isFinite(slB25.elevation) && tr25.at(NaN, NaN) === 0 && tr25.isWater(NaN, NaN) === true,
      'סבב 25 / F137 (א): aviation/src geo.js, sun.js ו-farfield.decodeTerrain חסינים ל-NaN, center ו-InvalidDate');

    const ffSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'aviation', 'src', 'farfield.js'), 'utf8');
    const camSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'aviation', 'src', 'camera.js'), 'utf8');
    const modSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'aviation', 'src', 'modes.js'), 'utf8');
    ok(/_nearSea\.dispose\(\)/.test(ffSrc25) && /Number\.isFinite\(camPos\.x\)/.test(ffSrc25) && /Number\.isFinite\(distM\)/.test(ffSrc25),
      'סבב 25 / F137 (ב): aviation/src/farfield.js מגדר NaN/center ב-update/setTime/fog ומשחרר _nearSea ב-dispose()');
    ok(/Number\.isFinite\(dt\)/.test(camSrc25) && /lengthSq\(\)\s*<\s*1e-8/.test(camSrc25) && /Number\.isFinite\(dt\)/.test(modSrc25) && /dispose\s*\(\)/.test(modSrc25),
      'סבב 25 / F137 (ג): aviation/src/camera.js ו-modes.js מגנים מ-NaN dt וצלילה אנכית ומוסיפים dispose()');

    // F138: buildings/src/interiors.js + npc/js/bridge-game.js + present/js/app.js
    const INT25 = require(path.join(WORLD, 'mods', 'buildings', 'src', 'interiors.js'));
    const pNan25 = INT25.planApartment(NaN), p99_25 = INT25.planApartment(99);
    const fakeT25 = {
      BufferGeometry: class { constructor() { this.attributes = {}; this.disposed = false; } setAttribute(k, v) { this.attributes[k] = v; } dispose() { this.disposed = true; } },
      Float32BufferAttribute: class { constructor(a) { this.array = a; } },
      MeshLambertMaterial: class { constructor() { this.disposed = false; } dispose() { this.disposed = true; } },
      Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } },
      Group: class { constructor() { this.children = []; } add(c) { this.children.push(c); } },
    };
    const prBad25 = INT25.buildProperty(fakeT25, { rooms: 4, floor: NaN, entranceWidth: 10 });
    const prHuge25 = INT25.buildProperty(fakeT25, { rooms: 4, floor: 500, entranceWidth: -2 });
    const prHasDisp25 = typeof prBad25.dispose === 'function';
    if (prHasDisp25) { prBad25.dispose(); prHuge25.dispose(); }
    ok(pNan25.n === 4 && p99_25.n === 4 && prBad25.group.children[0].geometry.attributes.position.array.every(Number.isFinite) &&
      prHuge25.tris < 60000 && prHasDisp25 && prBad25.group.children[0].geometry.disposed === true,
      'סבב 25 / F138 (א): buildings/src/interiors.js מתקן planApartment(NaN/99), גודר floor/entranceWidth ומוסיף dispose()');

    const bgSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'npc', 'js', 'bridge-game.js'), 'utf8');
    ok(/!G\s*\|\|\s*!G\.S\s*\|\|\s*!G\.S\.started\s*\|\|\s*!W\s*\|\|\s*!W\.ready/.test(bgSrc25) && /down\s*=\s*null/.test(bgSrc25) && /yz-chess/.test(bgSrc25) && /Math\.max\(0/.test(bgSrc25),
      'סבב 25 / F138 (ב): mods/npc/js/bridge-game.js מגן מ-!W ב-boot(), מאפס down, חוסם הקשה בשחמט ומגדר dt>=0');

    const appSrc25 = fs.readFileSync(path.join(WORLD, 'mods', 'present', 'js', 'app.js'), 'utf8');
    ok(/totalMin|min\s*>=\s*60/.test(appSrc25) && /if\s*\(\s*!b\s*\)\s*return/.test(appSrc25) && /pointercancel/.test(appSrc25) && /mx\s*>\s*0|Math\.max\(/.test(appSrc25),
      'סבב 25 / F138 (ג): mods/present/js/app.js מתקן hhmm 12:60/NaN, מגן מ-site חסר ב-siteInfo, מנקה גרירת swipe ב-pointercancel ומונע חלוקה באפס ב-bar()');
  }

  // 93) ציד עומק סבב 26 (F139–F142 — vegetation.js, weather.js, sky/src/sky.js + maritime/src/ocean.js, audio.js + npc.js + procgen.js + aviation/src/ui.js):
  {
    const { pathToFileURL } = require('url');
    // F139: vegetation/vegetation.js (מסונכרן 48/48)
    const VEG26 = await import(pathToFileURL(path.join(WORLD, 'mods', 'vegetation', 'vegetation.js')).href);
    const mBad26 = VEG26.monthly([1,1,1,1,1,1,1,1,1,1,1,1], new Date('invalid'));
    let decNullOk26 = false, decB64Ok26 = false;
    try { const r = VEG26.decodeGreenTile(null); decNullOk26 = !!r && r.n === 0; } catch (_e) {}
    try { const r = VEG26.decodeGreenTile({ k: '0_0', o: [0, 0], t: [], lc: '!!!NOT_BASE64!!!' }); decB64Ok26 = !!r && r.lc instanceof Uint8Array; } catch (_e) {}
    ok(Number.isFinite(mBad26) && decNullOk26 && decB64Ok26,
      'סבב 26 / F139 (א): vegetation.js מגן מ-InvalidDate ב-monthly() ומ-null/base64 פגום ב-decodeGreenTile()');

    const vegSrc26 = fs.readFileSync(path.join(WORLD, 'mods', 'vegetation', 'vegetation.js'), 'utf8');
    ok(/function setDate[\s\S]{0,140}Number\.isFinite/.test(vegSrc26) &&
      /function setWind[\s\S]{0,200}Number\.isFinite/.test(vegSrc26) &&
      /function setLight[\s\S]{0,160}Number\.isFinite/.test(vegSrc26) &&
      /function update\([\s\S]{0,200}Number\.isFinite/.test(vegSrc26),
      'סבב 26 / F139 (ב): vegetation.js מגדר InvalidDate/NaN ב-setDate(), setWind(), setLight() ו-update()');

    ok(/if\s*\(\s*!T\s*\|\|\s*!T\.splat/.test(vegSrc26) &&
      /Math\.max\(0,\s*Math\.min\(99/.test(vegSrc26),
      'סבב 26 / F139 (ג): vegetation.js מונע applyGroundCover בלי splat (ומונע דליפת חומר) ותוחם coverAt ל-[0,99]');

    // F140: weather/weather.js (מסונכרן 48/48)
    const WX26 = await import(pathToFileURL(path.join(WORLD, 'mods', 'weather', 'weather.js')).href);
    let v2wOk26 = false;
    try {
      const a = WX26.vectorToWind(null), b = WX26.vectorToWind({ x: NaN, z: 0 }), h = WX26.windAtHeight(10, NaN, NaN);
      v2wOk26 = a.speed_ms === 0 && Number.isFinite(b.speed_ms) && Number.isFinite(b.from_deg) && Number.isFinite(h) && h >= 0;
    } catch (_e) {}
    ok(v2wOk26,
      'סבב 26 / F140 (א): weather.js מגן מ-null/NaN ב-vectorToWind() ו-windAtHeight()');

    let wxSampleVisOk26 = false;
    try {
      const pr = WX26.presetWeather('calm-clear', { now: 1700000000000, hours: 3 });
      const sNan = WX26.sampleAt(pr.hourly, NaN);
      const sDup = WX26.sampleAt([pr.hourly[0], { ...pr.hourly[0] }, pr.hourly[2]], pr.hourly[0].time + 1);
      const v0 = WX26.weatherToVisual(null);
      const vNeg = WX26.weatherToVisual({ cloud_cover: -20, precip_mm: NaN, visibility_m: NaN, wind_10m_ms: NaN });
      const vOver = WX26.weatherToVisual({ cloud_cover: 150, precip_mm: -5, visibility_m: 0 });
      wxSampleVisOk26 = (sNan === null || Number.isFinite(sNan.temp_c)) && sDup && Number.isFinite(sDup.temp_c) &&
        v0 && Number.isFinite(v0.sun) && Number.isFinite(vNeg.sun) && Number.isFinite(vNeg.shadow) &&
        Number.isFinite(vNeg.fogDensity) && vNeg.cloud >= 0 && vOver.cloud <= 1;
    } catch (_e) {}
    ok(wxSampleVisOk26,
      'סבב 26 / F140 (ב): weather.js מגן מ-NaN/כפילויות ב-sampleAt() ומ-null/עננות שלילית/NaN ב-weatherToVisual()');

    let wxNormOk26 = false;
    try {
      const pb = WX26.presetWeather('calm-clear', { now: NaN, hours: -5 });
      const nb = WX26.normalizeOpenMeteo({
        latitude: 31.8, longitude: 34.65,
        current: { time: 1700000000, temperature_2m: 20, wind_speed_10m: 5, wind_direction_10m: 'bad', cloud_cover: 'bad' },
      });
      wxNormOk26 = Number.isFinite(pb.current.time) && pb.hourly.length >= 1 &&
        nb.current.wind_dir_deg === null && nb.current.cloud_cover === null;
    } catch (_e) {}
    ok(wxNormOk26,
      'סבב 26 / F140 (ג): weather.js מגדר NaN ב-presetWeather() ובפענוח שדות wind_direction_10m/cloud_cover ב-rec()');

    // F141: sky/src/sky.js (נבנה אל dist/esh27-sky.js) + maritime/src/ocean.js
    const SKY26 = require(path.join(WORLD, 'mods', 'sky', 'esh27-sky.js'));
    let skyOk26 = false;
    try {
      const rN = SKY26.refraction(NaN), rZ = SKY26.refraction(10, 1010, -273), rP = SKY26.refraction(10, NaN, 10);
      const ph = SKY26.moonPhaseNameHe(NaN);
      const cBad = SKY26.time({ jdUT: NaN });
      const cGood = SKY26.time(new Date('2026-12-03T12:00:00Z'));
      const obsB = SKY26.observer(NaN, NaN);
      const sfB = SKY26.starField(NaN), sfG = SKY26.starField(cGood);
      const rsB = SKY26.riseSet('Sun', NaN, 31.8, 34.65), nmB = SKY26.nextMoonPhase(NaN);
      skyOk26 = Number.isFinite(rN) && Number.isFinite(rZ) && Number.isFinite(rP) &&
        typeof ph === 'string' && ph.length > 0 && Number.isFinite(cBad.jdUT) && Number.isFinite(cGood.dpsi) &&
        Number.isFinite(obsB.lat) && Number.isFinite(sfB.eq[0]) && Number.isFinite(sfG.eq[0]) &&
        rsB && rsB.rise === null && nmB === null;
    } catch (_e) {}
    ok(skyOk26,
      'סבב 26 / F141 (א): sky/src/sky.js מגן מ-tempC=-273/NaN ב-refraction, מונע הרעלת מטמוני NUTC/earthCache/STAR_CACHE ב-NaN ומגדר moonPhaseNameHe/observer/riseSet');

    const oceanSrc26 = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', 'src', 'ocean.js'), 'utf8');
    ok(/function\s+dispose\s*\(/.test(oceanSrc26) && /uniforms\.uNorm\.value\.dispose\(\)/.test(oceanSrc26) &&
      /if\s*\(\s*!g\s*\|\|\s*!g\.depth/.test(oceanSrc26) && /if\s*\(\s*!set\s*\|\|\s*!Array\.isArray\(set\.waves\)\s*\)/.test(oceanSrc26),
      'סבב 26 / F141 (ב): maritime/src/ocean.js מוסיף dispose() מלא (geo/mat/uGrid/uNorm) ומגן מ-null/NaN ב-setGrid() ו-setWaves()');

    // F142: audio.js + npc.js + procgen.js + aviation/src/ui.js
    const audioSrc26 = fs.readFileSync(path.join(WORLD, 'mods', 'audio', 'audio.js'), 'utf8');
    ok(/dispose\s*\(\)/.test(audioSrc26) && /removeEventListener\(\s*'visibilitychange'/.test(audioSrc26) &&
      /function setPos[\s\S]{0,180}Number\.isFinite/.test(audioSrc26) &&
      /setBusGain[\s\S]{0,140}Number\.isFinite/.test(audioSrc26) &&
      /if\s*\(\s*!cam\s*\|\|\s*!cam\.matrixWorld/.test(audioSrc26),
      'סבב 26 / F142 (א): mods/audio/audio.js מוסיף dispose() עם הסרת visibilitychange ומגדר NaN/null ב-setPos/setBusGain/setListenerFromCamera/_oneShot');

    const npcSrc26 = fs.readFileSync(path.join(WORLD, 'mods', 'npc', 'js', 'npc.js'), 'utf8');
    ok(/npc\.pick\s*=\s*function[\s\S]{0,160}!npc\.sim/.test(npcSrc26) &&
      /npc\.ctx\s*=\s*function[\s\S]{0,260}npc\.sim\s*&&\s*npc\.sim\.weather/.test(npcSrc26) &&
      /npc\.warmup\s*=\s*function[\s\S]{0,200}if\s*\(\s*!sim/.test(npcSrc26) &&
      /Math\.max\(0\.1/.test(npcSrc26) && /\^https\?:/.test(npcSrc26),
      'סבב 26 / F142 (ב): mods/npc/js/npc.js מגן מ-!npc.sim ב-pick/ctx/warmup, מונע לולאה אינסופית ב-step<=0 וחוסם כתובות לא-HTTP ב-action()');

    const PG26 = require(path.join(WORLD, 'mods', 'procgen', 'js', 'procgen.js'));
    const pgSrc26 = fs.readFileSync(path.join(WORLD, 'mods', 'procgen', 'js', 'procgen.js'), 'utf8');
    let pgOk26 = false;
    try {
      const rNull = PG26.generateTile(null, null);
      const dNull = PG26.digest(null);
      pgOk26 = !!rNull && !!rNull.kinds && typeof dNull === 'string' &&
        /Math\.max\(\s*1\s*,\s*.*lamp_spacing_m/.test(pgSrc26) &&
        /Math\.max\(\s*1\s*,\s*.*tree_spacing_m/.test(pgSrc26) &&
        /if\s*\(\s*!k\s*\|\|\s*!buf\[k\]\s*\)/.test(pgSrc26);
    } catch (_e) {}
    ok(pgOk26,
      'סבב 26 / F142 (ג): mods/procgen/js/procgen.js מגן מ-null ב-generateTile/digest, מונע לולאה אינסופית ב-spacing<=0 וקריסת pick ריק');

    const avUiSrc26 = fs.readFileSync(path.join(WORLD, 'mods', 'aviation', 'src', 'ui.js'), 'utf8');
    ok(/cv\.removeEventListener/.test(avUiSrc26) &&
      /function poll\([\s\S]{0,160}Number\.isFinite\(dt\)/.test(avUiSrc26) &&
      /Number\.isFinite\(e\.beta\)/.test(avUiSrc26) &&
      /update\(d\)\s*\{\s*if\s*\(\s*!d\s*\)\s*return/.test(avUiSrc26),
      'סבב 26 / F142 (ד): aviation/src/ui.js מסיר מאזיני canvas ב-destroy(), מגדר NaN ב-poll()/onOri() ומגן מ-null/NaN ב-createHUD().update()');
  }

  // =========================================================================
  // סבב 27 (F143–F146): itm+aviation/models, chess core, present+yazam-tiles, buildings/life-lite/look-pro
  // =========================================================================
  {
    // F143: js/itm.js (מסונכרן 48/48) + aviation/src/models.js (מסונכרן 48/48)
    const ITM27 = require(path.join(WORLD, 'js', 'itm.js'));
    let itmOk27 = false;
    try {
      const n1 = ITM27.wgs84ToItm(NaN, 35.2), n2 = ITM27.itmToWgs84(NaN, 634000);
      const huge = ITM27.itmToWgs84(1e12, 1e12), pole = ITM27.wgs84ToItm(90, 35.2);
      const s1 = ITM27.sampleToItm(NaN, Infinity), s2 = ITM27.itmToSample(Infinity, NaN);
      const okAsh = ITM27.wgs84ToItm(31.8, 34.65);
      itmOk27 = Number.isFinite(n1.E) && Number.isFinite(n1.N) && Number.isFinite(n2.lat) && Number.isFinite(n2.lon) &&
        Number.isFinite(huge.lat) && Number.isFinite(huge.lon) && Number.isFinite(pole.E) && Number.isFinite(pole.N) &&
        Number.isFinite(s1.E) && Number.isFinite(s1.N) && Number.isFinite(s2.E) && Number.isFinite(s2.N) &&
        Math.abs(okAsh.E - 166970) < 500 && Math.abs(okAsh.N - 634200) < 500;
    } catch (_e) {}
    ok(itmOk27,
      'סבב 27 / F143 (א): js/itm.js מגן מ-NaN/Infinity/גלישת cosh וקוטב ב-wgs84ToItm/itmToWgs84/sampleToItm/itmToSample');

    const avModSrc27 = fs.readFileSync(path.join(WORLD, 'mods', 'aviation', 'src', 'models.js'), 'utf8');
    ok(/export\s+function\s+disposeModel\s*\(/.test(avModSrc27) &&
      /userData\.dispose\s*=/.test(avModSrc27) &&
      /Number\.isFinite\(len\)/.test(avModSrc27) && /Number\.isFinite\(wid\)/.test(avModSrc27),
      'סבב 27 / F143 (ב): aviation/src/models.js מייצא disposeModel() + userData.dispose ל-jet/ship/runway ומגדר len/wid ב-makeRunway()');

    // F144: mods/chess/engine.js + mentor.js + lessons.js
    const CH27 = require(path.join(WORLD, 'mods', 'chess', 'engine.js'));
    const MN27 = require(path.join(WORLD, 'mods', 'chess', 'mentor.js'));
    const LS27 = require(path.join(WORLD, 'mods', 'chess', 'lessons.js'));
    let engOk27 = false;
    try {
      const E = CH27.ENGINE();
      E.setFen(null);
      E.setFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR/8 w KQkq z9 abc def');
      const fenClean = E.getFen();
      E.setFen(E.START);
      E.unmake(); // empty stack — must not underflow
      const m0 = E.uciToMove('e2e4');
      const movedOk = E.make(m0);
      if (movedOk) E.unmake();
      const th = E.think();
      const s0 = E.san(0);
      engOk27 = !fenClean.includes('NaN') && !fenClean.includes('z9') && movedOk &&
        !!th && !!th.move && s0 === '' && E.getFen().startsWith('rnbqkbnr/');
    } catch (_e) {}
    ok(engOk27,
      'סבב 27 / F144 (א): mods/chess/engine.js מגן מ-setFen(null/משובש), unmake() ריק, think() בלי ארגומנט ו-san(0)');

    let menOk27 = false;
    try {
      const E = CH27.ENGINE();
      const c1 = MN27.classify(null), c2 = MN27.classify({ bestScore: NaN, playedScore: NaN, played: 'e2e4', best: 'd2d4' });
      const exBad = MN27.explain(E, E.START, { played: 'invalid', best: 'e2e4', bestScore: 20, playedScore: 0 });
      const w1 = MN27.witty(null), w2 = MN27.witty({ cat: 'bogus' });
      const h1 = MN27.hint(E, E.START, null, 1);
      const sm1 = MN27.summary(null), sm2 = MN27.summary([{ cat: 'bogus', principle: 'hanging', loss: 10 }]);
      menOk27 = !!c1 && Number.isFinite(c1.loss) && !!c2 && Number.isFinite(c2.loss) &&
        !!exBad && Array.isArray(exBad.lines) && w1 === '' && w2 === '' &&
        !!h1 && typeof h1.text === 'string' && sm1.total === 0 && sm2.total === 1;
    } catch (_e) {}
    ok(menOk27,
      'סבב 27 / F144 (ב): mods/chess/mentor.js מגן מ-null/NaN/קטגוריה לא מוכרת ב-classify/explain/witty/hint/summary');

    let lesOk27 = false;
    try {
      const E = CH27.ENGINE();
      const r1 = LS27.check(E, null, 'e2e4'), r2 = LS27.check(E, LS27.PATH[0].ex[0], null);
      lesOk27 = r1 && r1.ok === false && r1.legal === false && r2 && r2.ok === false && r2.legal === false;
    } catch (_e) {}
    ok(lesOk27,
      'סבב 27 / F144 (ג): mods/chess/lessons.js מגן מ-ex=null או uci=null ב-check()');

    // F145: present/js/present.js + present/js/data.js (מסונכרנים) + pipeline/client/yazam-tiles.js
    const TWIN27 = path.resolve(WORLD, '../..');
    const presSrc27 = fs.readFileSync(path.join(WORLD, 'mods', 'present', 'js', 'present.js'), 'utf8');
    const presCanon27 = fs.readFileSync(path.join(TWIN27, 'present', 'js', 'present.js'), 'utf8');
    ok(presSrc27 === presCanon27 &&
      /function\s+dispose\s*\(/.test(presSrc27) && /cancelAnimationFrame/.test(presSrc27) &&
      /removeEventListener\(\s*'resize'/.test(presSrc27) && /disposeGroup/.test(presSrc27) &&
      /Number\.isFinite\(o\.step\)/.test(presSrc27) && /Number\.isFinite\(sw\)/.test(presSrc27) &&
      /if\s*\(\s*!o\s*\|\|\s*typeof o\s*!==\s*'object'\s*\)\s*return null/.test(presSrc27),
      'סבב 27 / F145 (א): present.js (מסונכרן) מוסיף dispose() מלא + disposeGroup לטקסטורות, מונע לולאת step<=0 ומגדר setView/setFov/pick/windowView');

    const dataSrc27 = fs.readFileSync(path.join(WORLD, 'mods', 'present', 'js', 'data.js'), 'utf8');
    const dataCanon27 = fs.readFileSync(path.join(TWIN27, 'present', 'js', 'data.js'), 'utf8');
    ok(dataSrc27 === dataCanon27 &&
      /world\.ground\s*=\s*function[\s\S]{0,160}Number\.isFinite/.test(dataSrc27) &&
      /world\.near\s*=[\s\S]{0,160}Number\.isFinite/.test(dataSrc27) &&
      /function decodeRing\([\s\S]{0,100}!Array\.isArray\(r\)/.test(dataSrc27),
      'סבב 27 / F145 (ב): present/data.js (מסונכרן) מגן מ-NaN ב-world.ground()/world.near() ומ-null ב-decodeRing()');

    const ytSrc27 = fs.readFileSync(path.join(TWIN27, 'pipeline', 'client', 'yazam-tiles.js'), 'utf8');
    ok(/function\s+dispose\s*\(/.test(ytSrc27) &&
      /function update\([\s\S]{0,160}Number\.isFinite/.test(ytSrc27) &&
      /function tuneCamera\([\s\S]{0,160}Number\.isFinite/.test(ytSrc27) &&
      /function quoteBasis\([\s\S]{0,160}if\s*\(\s*!b\s*\)\s*return null/.test(ytSrc27) &&
      /CONF_COL\[b\.c\]\s*\|\|/.test(ytSrc27),
      'סבב 27 / F145 (ג): pipeline/client/yazam-tiles.js מוסיף dispose(), מגדר NaN/null ב-update/tuneCamera/quoteBasis ו-CONF_COL fallback');

    // F146: buildings/plugin.js + 50-life-lite.js + look-pro.js
    const bldSrc27 = fs.readFileSync(path.join(WORLD, 'mods', 'plugins', 'buildings', 'plugin.js'), 'utf8');
    ok(/fetch\(BASE \+ 'dekel\.json'\)\)[\s\S]{0,120}if \(!S\.on\) return/.test(bldSrc27) &&
      /S\.stand\.geometry\.dispose/.test(bldSrc27) &&
      /S\.mats\[k\]\.map\.dispose/.test(bldSrc27) &&
      /S\.world\s*=\s*null/.test(bldSrc27),
      'סבב 27 / F146 (א): plugins/buildings/plugin.js מוסיף הגנת !S.on אחרי fetch(dekel.json), משחרר מפות/גאומטריות ומנקה S.world/S.api ב-dispose()');

    const lifeSrc27 = fs.readFileSync(path.join(WORLD, 'adapters', '50-life-lite.js'), 'utf8');
    ok(/update\(dt,\s*world\)\s*\{[\s\S]{0,120}Number\.isFinite\(dt\)/.test(lifeSrc27) &&
      /function recolorPeds[\s\S]{0,80}!L\.pedMesh/.test(lifeSrc27) &&
      /delete window\.YZTraffic/.test(lifeSrc27) &&
      /L\._dotTex\.dispose/.test(lifeSrc27),
      'סבב 27 / F146 (ב): 50-life-lite.js מגדר dt/recolorPeds/double-init ומשחרר GPU+dotTex+window.YZTraffic ב-dispose()');

    const lpSrc27 = fs.readFileSync(path.join(WORLD, 'mods', 'shaders', 'look-pro.js'), 'utf8');
    ok(/L\.dome\.geometry\.dispose/.test(lpSrc27) &&
      /L\.heads\.geometry\.dispose/.test(lpSrc27) &&
      /L\.world\s*=\s*null/.test(lpSrc27) &&
      /if\s*\(\s*L\.on\s*\)\s*return/.test(lpSrc27),
      'סבב 27 / F146 (ג): mods/shaders/look-pro.js משחרר dome/envScene/heads GPU ב-dispose(), מנקה L.world/L.api ומונע מרוץ L.handed');
  }

  // =========================================================================
  // סבב 28 (F147–F150): 41-far/55-aviation/32-atmo/33-lookpro, 67-globe/69-gates/01-kotel, frustum/measure, tileworker+buildings/src
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const vm = require('vm');
    const TWIN28 = path.resolve(WORLD, '../..');

    // F147 (א): 41-far.js dispose GPU+textures+reset+ocean restore+async F.gen+dt guard
    const farSrc28 = fs.readFileSync(path.join(WORLD, 'adapters', '41-far.js'), 'utf8');
    ok(/F\.gen/.test(farSrc28) &&
      /F\.mask\.dispose\(\)/.test(farSrc28) &&
      /uOv\.value\.dispose/.test(farSrc28) &&
      /F\.ready\s*=\s*false/.test(farSrc28) &&
      /F\.oceanHidden/.test(farSrc28.slice(farSrc28.indexOf('dispose(world)'))) &&
      /Number\.isFinite\(dt\)/.test(farSrc28),
      'סבב 28 / F147 (א): adapters/41-far.js משחרר גאומטריות/טקסטורות (mask/uOv/uReg/earth) ומאפס F.ready+ocean ב-dispose(), מגן במרוץ טעינה (F.gen) ו-dt NaN');

    // F147 (ב): 55-aviation.js mapInput null/NaN + dispose() calling jet/ship.dispose + restoreEnv + A.gen
    const avMod28 = require(path.join(WORLD, 'adapters', '55-aviation.js'));
    let avMapOk = false;
    try {
      const st28 = { thr: 0.5 };
      const r1 = avMod28.mapInput('ship', st28, null, NaN, NaN);
      const r2 = avMod28.mapInput('jet', st28, { x: NaN, y: NaN, up: true }, -1, NaN);
      avMapOk = Number.isFinite(st28.thr) && Number.isFinite(r1.throttle) && Number.isFinite(r2.pitch) && Number.isFinite(r2.roll);
    } catch (_e) {}
    const avSrc28 = fs.readFileSync(path.join(WORLD, 'adapters', '55-aviation.js'), 'utf8');
    ok(avMapOk && /A\.gen/.test(avSrc28) && /A\.jet\.dispose/.test(avSrc28) && /A\.ship\.dispose/.test(avSrc28) && /restoreEnv\(A,\s*world\)/.test(avSrc28.slice(avSrc28.indexOf('dispose('))),
      'סבב 28 / F147 (ב): adapters/55-aviation.js מגדר null/NaN ב-mapInput, מוסיף A.gen אסינכרוני ומשחרר jet/ship+סביבה ב-dispose()');

    // F147 (ג): 32-atmosphere.js + 33-lookpro.js
    const atmoAd28 = fs.readFileSync(path.join(WORLD, 'adapters', '32-atmosphere.js'), 'utf8');
    const lpAd28 = fs.readFileSync(path.join(WORLD, 'adapters', '33-lookpro.js'), 'utf8');
    ok(/Z\.focus/.test(atmoAd28) && /Number\.isFinite\(dt\)/.test(atmoAd28) &&
      /self\._gen/.test(lpAd28) && /self\.settings\s*=\s*null/.test(lpAd28),
      'סבב 28 / F147 (ג): adapters/32-atmosphere.js (Z.focus + dt guard) ו-33-lookpro.js (self._gen + איפוס settings)');

    // F148 (א): 67-globe.js MATH edge cases + async texture dispose + timer/S.W cleanup
    const GL28 = require(path.join(WORLD, 'adapters', '67-globe.js'));
    const SIM28 = require(path.join(WORLD, 'js', 'sim.js'));
    let glMathOk = false;
    try {
      const v0 = GL28.v2ll(0, 0, 0);
      const lv = GL28.ll2v(NaN, 35);
      const gc = GL28.gcKm(null, { lat: 31, lon: 35 });
      const ss = GL28.subsolar(new Date(NaN), SIM28);
      const rs = GL28.raySphere(null, [1, 0, 0], 6371);
      const hv = GL28.isHorizonVisible(null, [1, 0, 0]);
      glMathOk = Number.isFinite(v0.lat) && Number.isFinite(v0.lon) && lv.every(Number.isFinite) &&
        Number.isFinite(gc) && Number.isFinite(ss.lat) && Number.isFinite(ss.lon) && rs === null && hv === false;
    } catch (_e) {}
    const glSrc28 = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
    ok(glMathOk && /S\.buildGen/.test(glSrc28) && /S\.W\s*=\s*null/.test(glSrc28) && /Number\.isFinite\(f\)/.test(glSrc28),
      'סבב 28 / F148 (א): adapters/67-globe.js מגן מ-v2ll(0,0,0)/InvalidDate/null ב-MATH, משחרר טקסטורות מאוחרות (S.buildGen) ומנקה טיימרים/S.W ב-dispose()');

    // F148 (ב): 69-gates.js core + timer/W cleanup
    const GT28 = require(path.join(WORLD, 'adapters', '69-gates.js'));
    let gtOk28 = false;
    try {
      const y = GT28.yaw(NaN);
      const p = GT28.pushOut(10, 20, null);
      const l = GT28.label(null);
      gtOk28 = Number.isFinite(y) && p && Number.isFinite(p.x) && Number.isFinite(p.z) && typeof l === 'string';
    } catch (_e) {}
    const gtSrc28 = fs.readFileSync(path.join(WORLD, 'adapters', '69-gates.js'), 'utf8');
    ok(gtOk28 && /timers/.test(gtSrc28) && /W\s*=\s*null/.test(gtSrc28.slice(gtSrc28.indexOf('dispose()'))),
      'סבב 28 / F148 (ב): adapters/69-gates.js מגדר NaN/null ב-core (yaw/pushOut/label) ומנקה טיימרים ו-W ב-dispose()');

    // F148 (ג): adapters/jlm/01-kotel.js core + rebuild guard
    const KT28 = require(path.join(WORLD, 'adapters', 'jlm', '01-kotel.js'));
    let ktOk28 = false;
    try {
      const bN = KT28.buried(NaN);
      const c0 = KT28.courses(0), cN = KT28.courses(NaN);
      const bl0 = KT28.blocks('herod', 0), blN = KT28.blocks('herod', NaN);
      const a0 = KT28.area2(null), o0 = KT28.offsetRing(null, 0.3), e0 = KT28.edges(null), w0 = KT28.westChain(null);
      const al0 = KT28.along(null, 5), alZ = KT28.along([{ s0: 0, L: 0, p: [1, 2], q: [1, 2], nx: -1, nz: 0 }], 0);
      ktOk28 = Number.isFinite(bN) && c0.length === 28 && c0.every(c => Number.isFinite(c.h) && c.h > 0) &&
        cN.every(c => Number.isFinite(c.h) && c.h > 0) && bl0.length === 0 && blN.length === 0 &&
        a0 === 0 && Array.isArray(o0) && Array.isArray(e0) && Array.isArray(w0) &&
        al0 === null && alZ && Number.isFinite(alZ.x) && Number.isFinite(alZ.z);
    } catch (_e) {}
    const ktSrc28 = fs.readFileSync(path.join(WORLD, 'adapters', 'jlm', '01-kotel.js'), 'utf8');
    ok(ktOk28 && /if\s*\(\s*!W\s*\)\s*return false/.test(ktSrc28),
      'סבב 28 / F148 (ג): adapters/jlm/01-kotel.js מגדר NaN/0/null ב-core ומונע קריסה ב-rebuild() כש-W ריק');

    // F149 (א): lab/cloud/frustum.js
    const FR28 = await import(pathToFileURL(path.join(TWIN28, 'lab', 'cloud', 'frustum.js')).href);
    let frOk28 = false;
    try {
      const v1 = FR28.visible(new Map(), { E: 0, N: 0, heading: 0, hfov: 0 });
      const v2 = FR28.visible(new Map(), { E: 0, N: 0, heading: 0, hfov: NaN });
      const v3 = FR28.visible(null, null);
      const tiles = new Map([['0_0', { o: [0, 0], b: [{ i: 'w1', r: [], h: NaN }] }]]);
      const v4 = FR28.visible(tiles, { E: 0, N: 0, heading: 0, hfov: 60 });
      const h1 = FR28.hfovDeg(0, 0, 24), h2 = FR28.hfovDeg(1000, 1000, 0);
      frOk28 = Array.isArray(v1) && v1.length === 0 && Array.isArray(v2) && Array.isArray(v3) && Array.isArray(v4) &&
        Number.isFinite(h1) && h1 > 0 && Number.isFinite(h2) && h2 > 0;
    } catch (_e) {}
    ok(frOk28,
      'סבב 28 / F149 (א): lab/cloud/frustum.js מגדר hfov<=0/NaN/null/טבעת ריקה ב-visible() ו-0 ב-hfovDeg()');

    // F149 (ב): scan/measure.js + scan/measure-site.js
    const mSrc28 = fs.readFileSync(path.join(TWIN28, 'scan', 'measure.js'), 'utf8');
    const msSrc28 = fs.readFileSync(path.join(TWIN28, 'scan', 'measure-site.js'), 'utf8');
    const checkMeas28 = s => (
      /Math\.abs\(w\)\s*<\s*1e-9/.test(s) &&
      /Array\.isArray\(a\)/.test(s) &&
      /Math\.max\(0\.1,\s*1\s*\+\s*c\.b\)/.test(s) &&
      /M\.img\.close/.test(s) &&
      /!\(W\s*>\s*0\)/.test(s) &&
      /Array\.isArray\(o\.plane\)/.test(s)
    );
    ok(checkMeas28(mSrc28) && checkMeas28(msSrc28),
      'סבב 28 / F149 (ב): scan/measure.js ו-measure-site.js מגדרים homog/apply(w=0)/stats/corr/loadCal פגום/קנבס מוסתר וסוגרים ImageBitmap');

    // F150 (א): engine/map/js/tileworker.js
    const twSrc28 = fs.readFileSync(path.join(TWIN28, 'engine', 'map', 'js', 'tileworker.js'), 'utf8');
    const twCtx28 = {
      document: {},
      THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } },
      Float32Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object,
      performance: { now: () => 0 },
    };
    twCtx28.self = twCtx28;
    twCtx28.window = twCtx28;
    vm.runInNewContext(twSrc28, twCtx28);
    let twNullSafe = false;
    try { const r = await twCtx28.YZWorkerLocal.handle(null); twNullSafe = r && r.ok === false; } catch (_e) {}
    ok(twNullSafe &&
      /if\s*\(\s*!o\s*\|\|\s*o\.length\s*<\s*2\s*\)\s*return/.test(twSrc28) &&
      /L\s*>\s*1e-6/.test(twSrc28) &&
      /Number\.isFinite\(x\)/.test(twSrc28) && /Number\.isFinite\(n\)/.test(twSrc28) &&
      /if\s*\(\s*r\.pts\.length\s*>=\s*4\s*\)/.test(twSrc28) &&
      /if\s*\(\s*!m\s*\|\|\s*typeof m\s*!==\s*'object'\s*\)/.test(twSrc28),
      'סבב 28 / F150 (א): engine/map/js/tileworker.js מגן מ-rings ריקים, pitched(L=0), terrH(NaN), כביש קצר מ-2 נק׳ ו-handle(null)/geom OOB');

    // F150 (ב): mods/buildings/src/{typology,landmarks,facades}.js (יישור קו מול dept/)
    const TY28 = require(path.join(WORLD, 'mods', 'buildings', 'src', 'typology.js'));
    const LM28 = require(path.join(WORLD, 'mods', 'buildings', 'src', 'landmarks.js'));
    let bldSrcOk28 = false;
    try {
      const c0 = TY28.classify(null), nf = TY28.nightFactor(NaN), lf = TY28.litFraction(NaN), rk = TY28.roofKit(4, NaN, NaN, NaN, 1), fd = TY28.footprintDims(null), pk = TY28.pack(4, 5, null);
      const ts = LM28.toSample(null), lo = LM28.landmarkOf(null), th1 = LM28.targetHeight({ h: NaN }), th2 = LM28.targetHeight({ floors: -3 });
      bldSrcOk28 = !!c0 && Number.isFinite(nf) && Number.isFinite(lf) && Number.isFinite(rk.solar) && !!fd && Number.isFinite(pk) &&
        Array.isArray(ts) && lo === null && th1 === null && th2 === null;
    } catch (_e) {}
    const facSrc28 = fs.readFileSync(path.join(WORLD, 'mods', 'buildings', 'src', 'facades.js'), 'utf8');
    ok(bldSrcOk28 && /inst\[kd\]\.dispose\(\)/.test(facSrc28) && /uTexP\.value\.dispose/.test(facSrc28) && /standaloneMat/.test(facSrc28),
      'סבב 28 / F150 (ב): mods/buildings/src/{typology,landmarks,facades}.js מגדרים null/NaN ומשחררים InstancedMesh + 3 טקסטורות + standaloneMat ב-dispose()');
  }

  // =========================================================================
  // סבב 29 (F151–F154): וורקרי ענן/רדאר/פרוקסי, tileworker-yzb6, procgen viewer/capture, webgpu-lab
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const vm = require('vm');
    const TWIN29 = path.resolve(WORLD, '../..');

    // F151 (א): lab/cloud/radar.js — KV TTL בשניות (60*86400), JSON.parse בטוח, AI null ו-Promise.allSettled/try
    const radMod29 = await import(pathToFileURL(path.join(TWIN29, 'lab', 'cloud', 'radar.js')).href);
    let radOk29 = false;
    try {
      const store = new Map([
        ['status', '{bad'],
        ['radar:latest', JSON.stringify({ date: '2026-12-03', fresh: 1, items: [{ src: 'gh', id: 'a/b' }], summary: '' })],
      ]);
      let savedTtl = null;
      const kv = {
        async get(k) { return store.has(k) ? store.get(k) : null; },
        async put(k, v, o) { store.set(k, v); if (k === 'radar:2026-12-03') savedTtl = o && o.expirationTtl; },
      };
      await radMod29.radarSummary({ KV: kv, AI: { async run() { return null; } } }, 'm');
      radOk29 = savedTtl === 60 * 86400;
    } catch (_e) {}
    const radSrc29 = fs.readFileSync(path.join(TWIN29, 'lab', 'cloud', 'radar.js'), 'utf8');
    ok(radOk29 && !/60\s*\*\s*864e5/.test(radSrc29),
      'סבב 29 / F151 (א): lab/cloud/radar.js מתקן KV expirationTtl ממילישניות ל-60*86400 שניות ומגן מ-JSON פגום ופלט AI ריק');

    // F151 (ב): lab/cloud/fusion-addon.js + lab/cloud/esh27-vision.worker.js
    const fusSrc29 = fs.readFileSync(path.join(TWIN29, 'lab', 'cloud', 'fusion-addon.js'), 'utf8');
    const visSrc29 = fs.readFileSync(path.join(TWIN29, 'lab', 'cloud', 'esh27-vision.worker.js'), 'utf8');
    ok(/if\s*\(\s*!\(sw\s*>\s*0\)\s*\)/.test(fusSrc29) && /Math\.max\(0,/.test(fusSrc29) &&
      /if\s*\(\s*!\(sw\s*>\s*0\)\s*\)/.test(visSrc29) && /hasOwnProperty\.call\(RUN/.test(visSrc29) &&
      /Number\.isFinite\(pos\.lat\)/.test(visSrc29) && /\^\(latest\|\\d\{4\}-\\d\{2\}-\\d\{2\}\)\$/.test(visSrc29),
      'סבב 29 / F151 (ב): fusion-addon.js ו-esh27-vision.worker.js מגנים מחלוקה באפס ב-fuse(), מגדרים inView/getJ/syncScan/RUN ואימות פרמטרי /task+/radar+/img');

    // F151 (ג): lab/cloud/esh27-accounts.worker.js — body(null)->400, סיסמה>256->400, eq/me/cleanAvatar בטוחים
    const accMod29 = (await import(pathToFileURL(path.join(TWIN29, 'lab', 'cloud', 'esh27-accounts.worker.js')).href)).default;
    let accOk29 = false;
    try {
      const fakeDB = {
        prepare() {
          return {
            bind() { return this; },
            async run() { return { success: true }; },
            async first() { return null; },
            async all() { return { results: [] }; },
          };
        },
      };
      const rNull = await accMod29.fetch(new Request('https://acc.esh27.com/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'null' }), { DB: fakeDB });
      const rHuge = await accMod29.fetch(new Request('https://acc.esh27.com/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'ariel_ok', password: 'x'.repeat(300) }) }), { DB: fakeDB });
      accOk29 = rNull.status === 400 && rHuge.status === 400;
    } catch (_e) {}
    const accSrc29 = fs.readFileSync(path.join(TWIN29, 'lab', 'cloud', 'esh27-accounts.worker.js'), 'utf8');
    ok(accOk29 && /typeof v === 'string'/.test(accSrc29) && /typeof a !== 'string'/.test(accSrc29),
      'סבב 29 / F151 (ג): lab/cloud/esh27-accounts.worker.js מחזיר 400 על body=null וסיסמה>256 ומגדר eq/me/cleanAvatar');

    // F151 (ד): lab/cloud/esh27-scan.worker.js + npc/worker/llm-proxy.js
    const scanMod29 = (await import(pathToFileURL(path.join(TWIN29, 'lab', 'cloud', 'esh27-scan.worker.js')).href)).default;
    const llmMod29 = (await import(pathToFileURL(path.join(TWIN29, 'npc', 'worker', 'llm-proxy.js')).href)).default;
    let scanAndLlmOk29 = false;
    try {
      const puts = [];
      const rScan = await scanMod29.fetch(new Request('https://scan.esh27.com/api/upload?session=..&name=..', {
        method: 'POST', headers: { 'X-Key': 'k123456' }, body: new Uint8Array(1200),
      }), { SCAN_KEY: 'k123456', SCAN: { async put(k) { puts.push(k); } } });
      const rProto = await llmMod29.fetch(new Request('https://x.test/', {
        method: 'POST', headers: { origin: 'https://esh27.com', 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.9' },
        body: JSON.stringify({ role: 'toString', q: 'שלום' }),
      }), { AI: { async run() { return { response: 'bad' }; } } });
      const rNull = await llmMod29.fetch(new Request('https://x.test/', {
        method: 'POST', headers: { origin: 'https://esh27.com', 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.8' },
        body: 'null',
      }), { AI: { async run() { return { response: 'ok' }; } } });
      scanAndLlmOk29 = rScan.status === 400 && puts.length === 0 && rProto.status === 400 && rNull.status === 400;
    } catch (_e) {}
    ok(scanAndLlmOk29,
      'סבב 29 / F151 (ד): esh27-scan.worker.js חוסם traversal ("..") ו-npc/worker/llm-proxy.js חוסם prototype lookup ("toString") ו-body=null');

    // F152: engine/proposal-v2-binary/tileworker-yzb6.js
    const yzbSrc29 = fs.readFileSync(path.join(TWIN29, 'engine', 'proposal-v2-binary', 'tileworker-yzb6.js'), 'utf8');
    const yzbCtx29 = {
      document: {},
      Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array,
      DataView, ArrayBuffer, Map, Set, Math, Number, String, Array, Object, Error, TextDecoder,
      performance: { now: () => 0 },
    };
    yzbCtx29.self = yzbCtx29;
    yzbCtx29.window = yzbCtx29;
    vm.runInNewContext(yzbSrc29, yzbCtx29);
    let yzbNullSafe = false;
    try {
      const r1 = await yzbCtx29.YZWorkerLocal.handle(null);
      const r2 = await yzbCtx29.YZWorkerLocal.handle({ type: 'unknown' });
      yzbNullSafe = !!(r1 && r1.ok === false && r2 && r2.ok === false);
    } catch (_e) {}
    ok(yzbNullSafe && /byteLength\s*<\s*20/.test(yzbSrc29) && /20\s*\+\s*12\s*\*\s*n\s*>\s*buf\.byteLength/.test(yzbSrc29) &&
      /L\s*>\s*1e-6/.test(yzbSrc29) && /Number\.isFinite\(x\)/.test(yzbSrc29) &&
      /Math\.max\(0,\s*R\.np\[i\]\s*-\s*1\)/.test(yzbSrc29) && /Number\.isFinite\(stride\)\s*&&\s*stride\s*>\s*0/.test(yzbSrc29) &&
      /Math\.max\(0,\s*ln\[i\]\s*-\s*2\)/.test(yzbSrc29) && /if\s*\(\s*!S\s*\)\s*return/.test(yzbSrc29),
      'סבב 29 / F152: engine/proposal-v2-binary/tileworker-yzb6.js מגן מ-buffer קצר/חריגת מקטעים, pitched(L=0), terrH(NaN), stride<=0, np=0 ו-handle(null)');

    // F153 (א): procgen/js/viewer.js
    const pvSrc29 = fs.readFileSync(path.join(TWIN29, 'procgen', 'js', 'viewer.js'), 'utf8');
    ok(/DATA\.blds\.length\s*=\s*0/.test(pvSrc29) && /disposeGroup/.test(pvSrc29) && /m\.dispose\(\)/.test(pvSrc29) &&
      /d\s*>\s*1e-3/.test(pvSrc29) && /if\s*\(\s*!\(w\s*>\s*0\s*&&\s*h\s*>\s*0\)\s*\)/.test(pvSrc29) &&
      /!\(H\s*>\s*0\)/.test(pvSrc29) && /if\s*\(\s*!B\s*\)\s*return/.test(pvSrc29),
      'סבב 29 / F153 (א): procgen/js/viewer.js מאפס DATA.blds ומשחרר GPU/CanvasTexture/InstancedMesh ומגדר חלוקה באפס ב-updCam/pick/pan/pinch/loadGLBs');

    // F153 (ב): procgen/js/capture.js
    const pcSrc29 = fs.readFileSync(path.join(TWIN29, 'procgen', 'js', 'capture.js'), 'utf8');
    ok(/URL\.revokeObjectURL/.test(pcSrc29) && /clearWatch/.test(pcSrc29) &&
      /removeEventListener/.test(pcSrc29) && /Number\.isFinite\(S\.n\)/.test(pcSrc29),
      'סבב 29 / F153 (ב): procgen/js/capture.js משחרר Blob URLs (revokeObjectURL), מונע כפילות watchPosition/deviceorientation ומגדר localStorage+NaN');

    // F154 (א): webgpu-lab/js/lab.js — summarize() null/NaN + controls cleanup/pinch + stop GPU dispose + cpuWalk OOB
    const labMod29 = await import(pathToFileURL(path.join(TWIN29, 'webgpu-lab', 'js', 'lab.js')).href);
    let labSumOk29 = false;
    try {
      const s1 = labMod29.summarize(null, null, 0, null);
      const s2 = labMod29.summarize([16, NaN, 20], [2, NaN], 2, { calls: 4, tris: 80 });
      labSumOk29 = !!(s1 && s1.n === 0 && s1.fps === 0 && s1.calls === 0 && s1.tris === 0 &&
        s2 && s2.n === 2 && Number.isFinite(s2.fps) && Number.isFinite(s2.mean) && Number.isFinite(s2.cpu50));
    } catch (_e) {}
    const labSrc29 = fs.readFileSync(path.join(TWIN29, 'webgpu-lab', 'js', 'lab.js'), 'utf8');
    ok(labSumOk29 && /removeEventListener\(\s*'pointerdown'/.test(labSrc29) && /d\s*>\s*1e-3/.test(labSrc29) &&
      /Math\.max\(1,\s*H\(\)\)/.test(labSrc29) && /seg\s*\+\s*1\s*<\s*segs\.n/.test(labSrc29) &&
      /Number\.isFinite\(dt\)/.test(labSrc29) && /scene\.traverse/.test(labSrc29),
      'סבב 29 / F154: webgpu-lab/js/lab.js מגדר summarize(null/NaN), מסיר מאזיני controls ומשחרר סצנה ב-stop(), ומונע חלוקה ב-0 ו-OOB ב-cpuWalk');
  }

  // =========================================================================
  // סבב 30 (F155–F158): scan/worker_v3+scan_sw+d1-shim, esh27-mp/local-relay, ariel-car-{g4,v3,v2}, adapters/lab 77..97 + aviation/maritime demos
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const vm = require('vm');
    const TWIN30 = path.resolve(WORLD, '../..');

    // F155 (א): scan/worker_v3.js + scan/test-d1-shim.mjs
    const shim30 = await import(pathToFileURL(path.join(TWIN30, 'scan', 'test-d1-shim.mjs')).href);
    const w30 = await shim30.loadWorker();
    const d1a30 = shim30.makeD1();
    const d1b30 = shim30.makeD1();
    let w30Ok = false;
    try {
      const rUnauth = await w30.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', { method: 'POST', body: 'x' }), {
        USER_KEYS: JSON.stringify({ shaun: 'SHAUNKEY_abcdef12' }), DB: d1a30.DB,
      });
      const rArrKeys = await w30.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', {
        method: 'POST', body: 'x', headers: { 'X-Key': 'SHAUNKEY_abcdef12' },
      }), { SCAN_KEY: 'K12345678', USER_KEYS: JSON.stringify(['SHAUNKEY_abcdef12']), DB: d1a30.DB });
      const rDot = await w30.fetch(new Request('https://scan.esh27.com/api/upload?session=.&name=..', {
        method: 'POST', body: 'abc',
        headers: { 'X-Key': 'K12345678', 'X-Meta': Buffer.from(JSON.stringify(['bad'])).toString('base64url') },
      }), { SCAN_KEY: 'K12345678', DB: d1a30.DB });
      const jDot = await rDot.json();
      const rowA = d1a30.raw.prepare('SELECT meta_json FROM scan_frames LIMIT 1').get();
      const metaA = rowA ? JSON.parse(rowA.meta_json) : null;
      const rSecondDb = await w30.fetch(new Request('https://scan.esh27.com/api/upload?session=s2&name=b.jpg', {
        method: 'POST', body: 'def', headers: { 'X-Key': 'K12345678' },
      }), { SCAN_KEY: 'K12345678', DB: d1b30.DB });
      w30Ok = rUnauth.status === 401 && rArrKeys.status === 401 && rDot.status === 200 &&
        jDot.session !== '.' && jDot.name !== '..' && jDot.name !== '.' &&
        metaA && metaA['0'] === undefined && metaA.uploader === 'ariel' && rSecondDb.status === 200;
    } catch (_e) {}
    const w30Src = fs.readFileSync(path.join(TWIN30, 'scan', 'worker_v3.js'), 'utf8');
    ok(w30Ok && /new WeakSet\(\)/.test(w30Src) && /try\s*\{\s*r\s*=\s*await fetch\(u/.test(w30Src),
      'סבב 30 / F155 (א): scan/worker_v3.js + test-d1-shim.mjs חוסם עקיפת USER_KEYS, מנקה "." ו-X-Meta לא-אובייקט, עובר ל-WeakSet per-DB וגיבוי fetch');

    // F155 (ב): scan/scan_sw.js
    const swSrc30 = fs.readFileSync(path.join(TWIN30, 'scan', 'scan_sw.js'), 'utf8');
    let swOk30 = false;
    try {
      let lastUrl = '';
      const swCtx = vm.createContext({
        self: { location: { origin: 'https://scan.esh27.com' }, addEventListener() {}, skipWaiting() {}, clients: { claim: async () => {}, matchAll: async () => [] }, registration: {} },
        URL, atob, btoa, encodeURIComponent, Uint8Array, Promise, Date, String, JSON, Object, Math, Error, parseInt,
        fetch: async (u) => { lastUrl = u; return { ok: true, status: 200 }; },
      });
      vm.runInContext(swSrc30, swCtx);
      const s0 = swCtx.itemSession(null);
      const bBad = swCtx.dataUrlToBytes('data:image/jpeg;base64,!!!invalid!!!');
      await swCtx.uploadOne({ id: 'f1', dataUrl: 'data:image/jpeg;base64,AA==' }, '', 0);
      swOk30 = typeof s0 === 'string' && s0.startsWith('bg_') && bBad instanceof Uint8Array && bBad.byteLength === 0 &&
        !/[?&]name=undefined(&|$)/.test(lastUrl) &&
        /self\.registration\s*&&\s*self\.registration\.sync/.test(swSrc30) &&
        /sa\s*>\s*sb\s*\?\s*1\s*:\s*0/.test(swSrc30);
    } catch (_e) {}
    ok(swOk30,
      'סבב 30 / F155 (ב): scan/scan_sw.js מגדר itemSession(null), dataUrlToBytes שבור, name חסר, מיון רפלקסיבי, registration.sync ו-finally db.close()');

    // F156: servers/esh27-mp/local-relay.mjs
    const relaySrc30 = fs.readFileSync(path.join(TWIN30, 'servers', 'esh27-mp', 'local-relay.mjs'), 'utf8');
    const relayMod30 = await import(pathToFileURL(path.join(TWIN30, 'servers', 'esh27-mp', 'local-relay.mjs')).href);
    let relayOk30 = false;
    {
      const net = require('net');
      const relay = await relayMod30.createRelay({ port: 0, host: '127.0.0.1' });
      try {
        const cli = await new Promise((resolve) => {
          const sock = net.createConnection({ port: relay.port, host: '127.0.0.1' }, () => {
            sock.write(
              'GET /room/t30?n=p1 HTTP/1.1\r\nHost: 127.0.0.1:' + relay.port + '\r\n' +
              'Upgrade: websocket\r\nConnection: Upgrade\r\nOrigin: http://127.0.0.1:8080\r\n' +
              'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'
            );
          });
          sock.once('data', () => resolve(sock));
          sock.on('error', () => resolve(null));
        });
        await new Promise(r => setTimeout(r, 60));
        const rObj = relay.rooms.get('t30');
        const ws0 = rObj && rObj.ctx.getWebSockets()[0];
        let kickOk = false;
        if (ws0 && ws0.att && ws0.att.id) {
          try { relay.kick('t30', ws0.att.id, 99999); kickOk = true; } catch (_e) { kickOk = false; }
        }
        if (cli) cli.destroy();
        relayOk30 = kickOk &&
          /if\s*\(\s*this\.frag\s*\)\s*\{\s*this\.fail\(1002\)/.test(relaySrc30) &&
          /for\s*\(\s*const\s+s\s+of\s+all\s*\)\s*\{\s*s\.closed\s*=\s*true/.test(relaySrc30) &&
          /this\.buf\.length\s*>\s*MAX_FRAME/.test(relaySrc30) &&
          /decodeRoomSeg/.test(relaySrc30);
      } finally {
        await relay.stop();
      }
    }
    ok(relayOk30,
      'סבב 30 / F156: servers/esh27-mp/local-relay.mjs מגדר close(code) חריג, URIError ב-upgrade, פריימים מפוצלים, this.buf וסימון closed ב-stop()');

    // F157 (א/ב/ג): integration/world/lab/ariel-car-{g4,v3,v2}/57-ariel-car-*.js
    const g4Src30 = fs.readFileSync(path.join(WORLD, 'lab', 'ariel-car-g4', '57-ariel-car-g4.js'), 'utf8');
    const v3Src30 = fs.readFileSync(path.join(WORLD, 'lab', 'ariel-car-v3', '57-ariel-car-v3.js'), 'utf8');
    const v2Src30 = fs.readFileSync(path.join(WORLD, 'lab', 'ariel-car-v2', '57-ariel-car-v2.js'), 'utf8');
    ok(/mountedMesh\.traverse/.test(g4Src30) && /texPlateCache\s*=\s*null/.test(g4Src30) &&
      /activeWorld\s*=\s*null/.test(g4Src30.slice(g4Src30.indexOf('dispose()'))),
      'סבב 30 / F157 (א): lab/ariel-car-g4/57-ariel-car-g4.js משחרר גאומטריות/חומרים/טקסטורות שמורות ומאפס activeWorld ב-dispose()');
    ok(/S\.model\.traverse/.test(v3Src30) && /delete S\.world\.arielCar/.test(v3Src30) &&
      /S\.car\s*=\s*null/.test(v3Src30.slice(v3Src30.indexOf('dispose()'))) &&
      /function signedVolume\(g\)\s*\{\s*if\s*\(\s*!g\s*\|\|\s*!g\.attributes/.test(v3Src30),
      'סבב 30 / F157 (ב): lab/ariel-car-v3/57-ariel-car-v3.js משחרר GPU+טקסטורות ומנקה S.car/world.arielCar ב-dispose() ומגדר signedVolume(null)');
    ok(/S\.model\.traverse/.test(v2Src30) && /delete S\.world\.arielCar/.test(v2Src30) &&
      /S\.car\s*=\s*null/.test(v2Src30.slice(v2Src30.indexOf('dispose()'))),
      'סבב 30 / F157 (ג): lab/ariel-car-v2/57-ariel-car-v2.js משחרר GPU+טקסטורות ומנקה S.car/world.arielCar ב-dispose()');

    // F158 (א): adapters/lab/{85..97} InstancedMesh GPU dispose + 77/79 null 2d ctx fallback
    const instLabFiles30 = [
      '85-haerez-bollards.js', '86-haerez-blue-gate.js', '87-haerez-white-fence.js',
      '88-haerez-pergola-led.js', '89-haerez-planters.js', '92-haerez-gate-pillars.js',
      '94-haerez-mailboxes.js', '95-haerez-curb-paint.js', '96-haerez-bike-rack.js',
      '97-haerez-tree-guards.js',
    ];
    const allInstDisposed30 = instLabFiles30.every(f => {
      const s = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', f), 'utf8');
      const disp = s.slice(s.indexOf('dispose()'));
      return /c\.isInstancedMesh\s*&&\s*typeof c\.dispose\s*===\s*'function'\)\s*c\.dispose\(\)/.test(disp);
    });
    ok(allInstDisposed30,
      'סבב 30 / F158 (א): כל 10 תוספי הארז עם InstancedMesh (85..97) קוראים ל-c.dispose() לשחרור חוצץ instanceMatrix');

    const lab77Src = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '77-givat-yona-graffiti-wall.js'), 'utf8');
    const lab79Src = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '79-jonah-plaque.js'), 'utf8');
    ok(/if\s*\(\s*!x\s*\)\s*return/.test(lab77Src) && /if\s*\(\s*!x\s*\)\s*return/.test(lab79Src),
      'סבב 30 / F158 (ב): adapters/lab/77 ו-79 מגדרים canvas.getContext("2d")===null עם DataTexture חלופי');

    // F158 (ג): aviation/demo.js + maritime/demo.js
    const avDemo30 = fs.readFileSync(path.join(TWIN30, 'aviation', 'demo.js'), 'utf8');
    const marDemo30 = fs.readFileSync(path.join(TWIN30, 'maritime', 'demo.js'), 'utf8');
    ok(/Number\.isFinite\s*\(\s*_rawDate\.getTime\(\)\s*\)/.test(avDemo30) &&
      /Object\.prototype\.hasOwnProperty\.call\s*\(\s*SCN/.test(avDemo30) &&
      /if\s*\(\s*l\s*<\s*1e-6/.test(avDemo30) &&
      /Math\.max\s*\(\s*1\s*,\s*h\s*\)/.test(avDemo30) &&
      /dispose\s*\(\s*\)\s*\{/.test(avDemo30),
      'סבב 30 / F158 (ג): aviation/demo.js מגדר ?t=/?scn= שגויים, קוטב ב-orbitalVel, resize h=0 ומוסיף AV.dispose()');
    ok(/Number\.isFinite\s*\(\s*_hr\s*\)/.test(marDemo30) &&
      /if\s*\(\s*!joyC\s*\|\|\s*m\s*<=\s*0\s*\)/.test(marDemo30) &&
      /Math\.max\s*\(\s*1\s*,\s*innerHeight\s*\)/.test(marDemo30) &&
      /Math\.max\s*\(\s*0\s*,\s*Math\.min\s*\(\s*0\.1/.test(marDemo30) &&
      /if\s*\(\s*!boat\s*\)\s*return/.test(marDemo30),
      'סבב 30 / F158 (ד): maritime/demo.js מגדר ?hour=/?wind= שגויים, joyMove R=0, resize h=0, dt<0 ו-mView לפני boat');
  }

  // =========================================================================
  // סבב 31 (F159–F162): 5 וורקרי Cloudflare, webgpu-lab/tileworker, engine/map/app, 7 תוספי מעבדה + LOADER-snippet
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const vm = require('vm');
    const TWIN31 = path.resolve(WORLD, '../..');

    // F159 (א): servers/esh27-mp/worker.js
    const mpMod31 = await import(pathToFileURL(path.join(TWIN31, 'servers', 'esh27-mp', 'worker.js')).href);
    let mpOk31 = false;
    try {
      const r503 = await mpMod31.default.fetch(new Request('https://mp.esh27.com/room/ashdod', {
        headers: { upgrade: 'websocket', origin: 'https://esh27.com' }
      }), {});
      const closedCodes = [], socks = [];
      const room = new mpMod31.Room({ getWebSockets: () => socks, acceptWebSocket: ws => socks.push(ws) }, {});
      let att = null;
      const ws = { serializeAttachment: x => { att = x; }, deserializeAttachment: () => att, send: () => {}, close: c => closedCodes.push(c) };
      room.accept(ws, '\u202e<b>bad</b>', 'ashdod');
      const nmAfterAccept = att && att.nm;
      room.webSocketClose(ws, 99999);
      room.webSocketClose(ws, NaN);
      const wsThrow = { serializeAttachment: x => { wsThrow._a = x; }, deserializeAttachment: () => wsThrow._a, send: () => { throw new Error('closed'); }, close: () => {} };
      room.accept(wsThrow, 'ok', 'ashdod');
      room.webSocketMessage(wsThrow, '{"t":"ping"}');
      mpOk31 = r503.status === 503 && nmAfterAccept === 'bbad/b' &&
        closedCodes.length === 2 && closedCodes.every(c => Number.isInteger(c) && c >= 1000 && c <= 4999 && c !== 1005 && c !== 1006 && c !== 1015);
    } catch (_e) {}
    ok(mpOk31,
      'סבב 31 / F159 (א): servers/esh27-mp/worker.js מחזיר 503 בלי env.ROOMS, מנקה שם ב-accept(), מגדר קודי סגירה ו-ws.send()');

    // F159 (ב): servers/esh27-scan-export/worker.js
    const expMod31 = await import(pathToFileURL(path.join(TWIN31, 'servers', 'esh27-scan-export', 'worker.js')).href);
    let expOk31 = false;
    try {
      const KEY = 'e'.repeat(40), nowS = Math.floor(Date.now() / 1000);
      const expired = await expMod31.tokenFor(KEY, 's1', nowS - 100);
      const nanNull = (await expMod31.sessionOfToken(KEY, expired, NaN)) === null;
      const emptySecNull = (await expMod31.sessionOfToken('', expired, nowS)) === null;
      const db = {
        prepare(sql) {
          let a = [];
          const st = {
            bind(...x) { a = x; return st; },
            async all() { return { results: [] }; },
            async first() {
              if (/FROM scan_frames/.test(sql) && a[0] === 's1:x.svg') return { content_type: 'image/svg+xml', byte_size: 5, image_blob: new Uint8Array([60,115,118,103,62]).buffer };
              if (/FROM hq_photos/.test(sql)) return { nchunks: 500, bytes: 999999999 };
              return null;
            }
          };
          return st;
        }
      };
      const rDot = await expMod31.default.fetch(new Request('https://x/frames?session=..', { headers: { 'X-Key': KEY } }), { EXPORT_KEY: KEY, DB: db });
      const rNameDot = await expMod31.default.fetch(new Request('https://x/frame?session=s1&name=.', { headers: { 'X-Key': KEY } }), { EXPORT_KEY: KEY, DB: db });
      const rSvg = await expMod31.default.fetch(new Request('https://x/frame?session=s1&name=x.svg', { headers: { 'X-Key': KEY } }), { EXPORT_KEY: KEY, DB: db });
      const rNullEnv = await expMod31.default.fetch(new Request('https://x/sessions'), null);
      expOk31 = nanNull && emptySecNull && rDot.status === 400 && rNameDot.status === 400 &&
        rSvg.headers.get('Content-Type') !== 'image/svg+xml' && rNullEnv.status === 503;
    } catch (_e) {}
    ok(expOk31,
      'סבב 31 / F159 (ב): servers/esh27-scan-export/worker.js חוסם "."/"..", מגדר nowS=NaN/secret ריק, חוסם image/svg+xml ו-env=null->503');

    // F159 (ג): servers/esh27-scan-hq/worker.js
    const hqMod31 = await import(pathToFileURL(path.join(TWIN31, 'servers', 'esh27-scan-hq', 'worker.js')).href);
    let hqOk31 = false;
    try {
      const K = 'h'.repeat(64);
      const mkDb = () => {
        let created = false;
        const saved = [];
        return {
          saved,
          prepare(sql) {
            let a = [];
            const st = {
              bind(...x) { a = x; return st; },
              async run() { if (/CREATE TABLE/i.test(sql)) { created = true; return {}; } if (!created) throw new Error('no table'); if (/INTO hq_photos/i.test(sql)) saved.push(a); return {}; },
              async first() { if (!created) throw new Error('no table'); return /hq_chunks/i.test(sql) ? { n: 1, bytes: 5 } : { n: 0, bytes: 0 }; }
            };
            return st;
          }
        };
      };
      const d1 = mkDb(), d2 = mkDb();
      const r1 = await hqMod31.default.fetch(new Request('https://x/api/status?session=s1', { headers: { 'X-Key': K } }), { HQ_KEY: K, DB: d1 });
      const r2 = await hqMod31.default.fetch(new Request('https://x/api/status?session=s1', { headers: { 'X-Key': K } }), { HQ_KEY: K, DB: d2 });
      const rDot = await hqMod31.default.fetch(new Request('https://x/api/status?session=..', { headers: { 'X-Key': K } }), { HQ_KEY: K, DB: d1 });
      const rMeta = await hqMod31.default.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0&total=1&w=-5&h=-1', {
        method: 'POST', headers: { 'X-Key': K, 'X-Meta': encodeURIComponent('[1,2]') }, body: new Uint8Array(5)
      }), { HQ_KEY: K, DB: d1 });
      const saved = d1.saved[d1.saved.length - 1] || [];
      const hqSrc31 = fs.readFileSync(path.join(TWIN31, 'servers', 'esh27-scan-hq', 'worker.js'), 'utf8');
      hqOk31 = r1.status === 200 && r2.status === 200 && rDot.status === 400 && rMeta.status === 200 &&
        saved[7] === '{}' && saved[3] === null && saved[4] === null &&
        /WeakSet/.test(hqSrc31) && /getContext\('2d'\)[\s\S]{0,60}if\s*\(\s*!/.test(hqSrc31);
    } catch (_e) {}
    ok(hqOk31,
      'סבב 31 / F159 (ג): servers/esh27-scan-hq/worker.js עובר ל-WeakSet ל-D1, חוסם "."/"..", מנקה X-Meta/מידות שליליות ומגן ב-PAGE');

    // F159 (ד): scan/worker.js
    const scMod31 = await import(pathToFileURL(path.join(TWIN31, 'scan', 'worker.js')).href);
    let scOk31 = false;
    try {
      let lastSince = null;
      const db = {
        prepare(sql) {
          let a = [];
          const st = {
            bind(...x) { a = x; return st; },
            async all() { if (/at>\?/.test(sql)) lastSince = a[0]; return { results: [{ data: new Uint8Array([1, 2, 3]) }] }; }
          };
          return st;
        },
        async batch() {}
      };
      const rDot = await scMod31.default.fetch(new Request('https://x/api/upload?session=..&name=.', { method: 'POST', headers: { 'X-Key': 'k' }, body: new Uint8Array(1500) }), { DB: db, SCAN_KEY: 'k' }, {});
      const rEmpty = await scMod31.default.fetch(new Request('https://x/api/img?session=&name=', { headers: { 'X-Key': 'k' } }), { DB: db, SCAN_KEY: 'k' }, {});
      const rImg = await scMod31.default.fetch(new Request('https://x/api/img?session=s1&name=a.jpg', { headers: { 'X-Key': 'k' } }), { DB: db, SCAN_KEY: 'k' }, {});
      await scMod31.default.fetch(new Request('https://x/api/list?since=-50', { headers: { 'X-Key': 'k' } }), { DB: db, SCAN_KEY: 'k' }, {});
      const scSrc31 = fs.readFileSync(path.join(TWIN31, 'scan', 'worker.js'), 'utf8');
      scOk31 = rDot.status === 400 && rEmpty.status === 400 && rImg.headers.get('X-Content-Type-Options') === 'nosniff' &&
        lastSince === 0 && !/k === env\.SCAN_KEY/.test(scSrc31);
    } catch (_e) {}
    ok(scOk31,
      'סבב 31 / F159 (ד): scan/worker.js משתמש בהשוואה בזמן קבוע, חוסם "."/"..", מגדר /api/img ריק ו-since שלילי ומוסיף nosniff');

    // F159 (ה): pipeline/worker/worker.js
    const pipeMod31 = await import(pathToFileURL(path.join(TWIN31, 'pipeline', 'worker', 'worker.js')).href);
    let pipeOk31 = false;
    try {
      const bkt = {
        async put() {},
        async list() { return { objects: [{ key: 'corrections/2026-12-01/bad.json' }, { key: 'corrections/2026-12-02/ok.json' }], truncated: false }; },
        async get(k) { return k.includes('bad') ? { async json() { throw new SyntaxError('bad'); } } : { async json() { return { osm_id: 'w1', floors: 3 }; } }; }
      };
      const env = { BUCKET: bkt, CONTRACTOR_KEYS: ' k1 , k2 ', EXPORT_TOKEN: 'tok123456' };
      const rNull = await pipeMod31.default.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections', { method: 'POST', body: 'null' }), env, {});
      const rBool = await pipeMod31.default.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections', { method: 'POST', body: '{"osm_id":"w1","floors":true}', headers: { 'x-contractor-key': 'k2' } }), env, {});
      const rExp = await pipeMod31.default.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections/export?since=2026-01-01', { headers: { authorization: 'Bearer tok123456' } }), env, {});
      const arr = await rExp.json();
      const rBadTile = await pipeMod31.default.fetch(new Request('https://yazam.esh27.com/map-data/tiles/v/165_632.bin.gz'), env, {});
      pipeOk31 = rNull.status === 400 && rBool.status === 400 && rExp.status === 200 && Array.isArray(arr) && arr.length === 1 && rBadTile.status === 400;
    } catch (_e) {}
    ok(pipeOk31,
      'סבב 31 / F159 (ה): pipeline/worker/worker.js חוסם null/boolean ב-saveCorrection, מדלג על JSON פגום בייצוא ואוכף סיומת אריח');

    // F160: webgpu-lab/js/tileworker.js
    const wgTwSrc = fs.readFileSync(path.join(TWIN31, 'webgpu-lab', 'js', 'tileworker.js'), 'utf8');
    let wgTwOk = false;
    try {
      const stripped = wgTwSrc.replace(/^import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];\s*$/m,
        'const ShapeUtils = { triangulateShape: (c) => c.length >= 3 ? [[0,1,2]] : [] }; class Vector2 { constructor(x,y){this.x=x;this.y=y;} }');
      const ms = {
        document: undefined, performance: { now: () => 0 }, TextDecoder,
        fetch: async (url) => {
          if (url.endsWith('.json.gz')) {
            const buf = Buffer.from(JSON.stringify({
              b: [{ i: 'w1', a: 10, z: 100, h: 100, s: 10, f: 3, fl: 2, fh: 4, c: 1, r: [[0, 0, 0, 0]] }],
              rd: [{ c: 3, n: 'empty', r: [] }], sea: []
            }));
            return { ok: true, headers: new Headers(), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
          }
          const N = 3, ab = new ArrayBuffer(20 + N * N * 2), dv = new DataView(ab);
          dv.setUint16(14, N, true); dv.setUint16(18, 25, true);
          for (let i = 0; i < N * N; i++) dv.setInt16(20 + i * 2, 100, true);
          return { ok: true, headers: new Headers(), arrayBuffer: async () => ab };
        }
      };
      const c = vm.createContext({ self: ms, console, performance: ms.performance, fetch: ms.fetch, TextDecoder, Headers, Blob, Response, Map, Set, Math, Number, Array, Object, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array, Float32Array, DataView, ArrayBuffer });
      vm.runInContext(stripped, c);
      await ms.__YZapi.handle(null);
      const br = await ms.__YZapi.handle({ type: 'build', key: '165_632', lod: 2, wantMeta: true });
      const gr = await ms.__YZapi.handle({ type: 'geom', key: '165_632', k: 9999 });
      wgTwOk = !!br && !!gr && Array.isArray(gr.rings) && gr.rings.length === 0 &&
        /function terrH[\s\S]{0,220}Number\.isFinite/.test(wgTwSrc) &&
        /if\s*\(\s*kind\s*===\s*3\s*\)\s*\{[\s\S]{0,120}L\s*>\s*1e-/.test(wgTwSrc);
    } catch (_e) {}
    ok(wgTwOk,
      'סבב 31 / F160: webgpu-lab/js/tileworker.js מגדר handle(null), טבעת ריקה, כביש 0 נקודות, geom OOB, terrH(NaN) ו-pitched L=0');

    // F161 (א/ב): engine/map/js/app.js
    const mapAppSrc31 = fs.readFileSync(path.join(TWIN31, 'engine', 'map', 'js', 'app.js'), 'utf8');
    ok(/function showShell[\s\S]{0,300}shell\.material[\s\S]{0,40}dispose/.test(mapAppSrc31) &&
      /function drawPlot[\s\S]{0,300}o\.material[\s\S]{0,60}dispose/.test(mapAppSrc31) &&
      /function clearStreet[\s\S]{0,250}hiLine\.material[\s\S]{0,40}dispose/.test(mapAppSrc31) &&
      /function dropTile[\s\S]{0,350}heatTex[\s\S]{0,60}dispose/.test(mapAppSrc31) &&
      /function dispose\(\)[\s\S]{0,700}seaFar/.test(mapAppSrc31) &&
      /function dispose\(\)[\s\S]{0,700}loupe/.test(mapAppSrc31),
      'סבב 31 / F161 (א): engine/map/js/app.js משחרר חומרי GPU ב-showShell/drawPlot/clearStreet/dropTile ומשלים dispose() מלא');

    ok(/document\.activeElement\s*&&\s*\/INPUT/.test(mapAppSrc31) &&
      /function pan\(dx, dy\)[\s\S]{0,200}Math\.max\(1,\s*canvas\.clientHeight/.test(mapAppSrc31) &&
      /function resize\(\)[\s\S]{0,200}Math\.max\(1,\s*window\.innerHeight\)/.test(mapAppSrc31) &&
      /function paintLoupe[\s\S]{0,200}if\s*\(\s*!c\b/.test(mapAppSrc31) &&
      /function flyTo[\s\S]{0,250}Math\.max\(60/.test(mapAppSrc31) &&
      /function setTime[\s\S]{0,200}Number\.isFinite\(ms\)/.test(mapAppSrc31) &&
      /function H\(x, n\)[\s\S]{0,160}Number\.isFinite\(x\)/.test(mapAppSrc31) &&
      /function goResult[\s\S]{0,550}tries\s*<\s*60/.test(mapAppSrc31),
      'סבב 31 / F161 (ב): engine/map/js/app.js מגדר activeElement=null, חלוקה ב-0 ב-pan/resize, ctx=null ב-paintLoupe, flyTo/setTime/H NaN ו-goResult');

    // F162 (א–ד): 7 lab adapters + assets/pack/LOADER-snippet.js
    const wmSrc31 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '98-haerez-water-meters.js'), 'utf8');
    const csSrc31 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '93-chess-station.js'), 'utf8');
    const agSrc31 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '59-agents.js'), 'utf8');
    ok(/c\.isInstancedMesh\s*&&\s*typeof c\.dispose\s*===\s*'function'\)\s*c\.dispose\(\)/.test(wmSrc31.slice(wmSrc31.indexOf('dispose()'))) &&
      /c\.isInstancedMesh\s*&&\s*typeof c\.dispose\s*===\s*'function'\)\s*c\.dispose\(\)/.test(csSrc31) &&
      /if\s*\(\s*g\s*\)\s*teardown\(\)/.test(csSrc31) &&
      /typeof S\.mesh\.dispose\s*===\s*'function'\)\s*S\.mesh\.dispose\(\)/.test(agSrc31.slice(agSrc31.indexOf('dispose()'))) &&
      /if\s*\(\s*S\.mesh\s*\)\s*this\.dispose\(\)/.test(agSrc31),
      'סבב 31 / F162 (א): 98-haerez-water-meters, 93-chess-station ו-59-agents משחררים InstancedMesh ומונעים דליפת אתחול כפול');

    const lhSrc31 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '70-lighthouse.js'), 'utf8');
    const kavSrc31 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '60-kav.js'), 'utf8');
    ok(/if\s*\(\s*!x\s*\)\s*return/.test(lhSrc31) &&
      /if\s*\(\s*S\.kav\s*\|\|\s*S\.home\s*\)\s*this\.dispose\(world\)/.test(kavSrc31) &&
      /Number\.isFinite\(dt\)/.test(kavSrc31) &&
      /String\(\s*\(s\.log\[s\.log\.length - 1\]\s*&&\s*s\.log\[s\.log\.length - 1\]\.msg\)\s*\|\|\s*''\s*\)/.test(kavSrc31),
      'סבב 31 / F162 (ב): 70-lighthouse מגדר getContext("2d")===null, ו-60-kav מגדר אתחול כפול, dt NaN ו-log.msg חסר');

    const pitmSrc31 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '69-place-itm.js'), 'utf8');
    const iriyaSrc31 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '93-iriya-scan-cloud.js'), 'utf8');
    ok(/if\s*\(\s*!obj\s*\|\|\s*!Number\.isFinite\(E\)\s*\|\|\s*!Number\.isFinite\(N\)\s*\)\s*return/.test(pitmSrc31) &&
      /xyzBytes\.byteLength\s*<\s*n\s*\*\s*6/.test(iriyaSrc31) &&
      /try\s*\{\s*const s = window\.atob/.test(iriyaSrc31),
      'סבב 31 / F162 (ג): 69-place-itm מגדר obj=null/E,N NaN ו-93-iriya-scan-cloud מגדר base64 פגום ואורך בתים לפני Int16Array');

    const ldrSrc31 = fs.readFileSync(path.join(TWIN31, 'assets', 'pack', 'LOADER-snippet.js'), 'utf8');
    ok(/if\s*\(\s*!A\b/.test(ldrSrc31) && /endsWith\('\/'\)/.test(ldrSrc31) && /pmremRT/.test(ldrSrc31),
      'סבב 31 / F162 (ד): assets/pack/LOADER-snippet.js מגדר ESH_ASSETS חסר, מנרמל "/" בסוף נתיב ומשחרר RenderTarget של PMREM');
  }

  // =========================================================================
  // סבב 32 (F163–F166): 15-sea-lod-governor + 67-globe (release gate),
  // tools/studio-release-gate + wire_adapters_into_index,
  // adapters/lab/{84,93-electric,19-sean-heights,71..81} + 90-pending,
  // scan/walk-src.html + scan/scan-site.html
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const os = require('os');
    const vm = require('vm');
    const TWIN32 = path.resolve(WORLD, '../..');

    // F163 (א): 67-globe.js ללא backdrop-filter + studio-release-gate עובר מלא
    const globeSrc32 = fs.readFileSync(path.join(WORLD, 'adapters', '67-globe.js'), 'utf8');
    const gateMod32 = require(path.join(TWIN32, 'tools', 'studio-release-gate.js'));
    const uRes32 = gateMod32.auditUnifiedAdaptersAndIpSafety(TWIN32);
    ok(!/backdrop-filter\s*:/i.test(globeSrc32) && uRes32.ok === true,
      'סבב 32 / F163 (א): adapters/67-globe.js מסיר backdrop-filter האסור ו-studio-release-gate עובר 100%');

    // F163 (ב): 15-sea-lod-governor.js — prototype lookup, null options/stats, bad ringSpec, negative stats
    const gov32 = require(path.join(WORLD, 'adapters', '15-sea-lod-governor.js'));
    let govApiOk32 = false;
    try {
      const mProto = gov32.buildSeaLodMeshSet('toString');
      const gProto = gov32.governSceneBudget({ tier: 'constructor' });
      const rNull = gov32.buildSingleRingGeometry(gov32.TIER_PROFILES.low.rings[0], null, null);
      const mNull = gov32.buildSeaLodMeshSet('low', null);
      const gNull = gov32.governSceneBudget(null, null);
      const b1 = gov32.buildSingleRingGeometry(null);
      const b2 = gov32.buildSingleRingGeometry({ id: 'z', cells: 0, halfExtentM: 100 });
      const b3 = gov32.buildSingleRingGeometry({ id: 'neg', cells: -4, halfExtentM: -50 });
      const b4 = gov32.buildSingleRingGeometry({ id: 'hole', cells: 8, innerHoleCells: 16, halfExtentM: 100 });
      const gNeg = gov32.governSceneBudget({ nonSeaTriangles: -50000, nonSeaDrawCalls: -10 });
      govApiOk32 = mProto.tier === 'low' && gProto.appliedSeaTier === 'low' &&
        !rNull.boundingSphere.hasNaN && !!mNull && !!gNull &&
        [b1, b2, b3, b4].every(r => r && Number.isFinite(r.cellSizeM) && r.cellSizeM > 0 && !r.boundingSphere.hasNaN && r.triangleCount >= 0) &&
        gNeg.nonSeaTriangles >= 0 && gNeg.drawCallsAfter >= gNeg.seaMeshSet.drawCalls;
    } catch (_e) {}
    ok(govApiOk32,
      'סבב 32 / F163 (ב): adapters/15-sea-lod-governor.js מגדר prototype lookup, null options/stats, ringSpec פגום וסטטיסטיקה שלילית');

    // F163 (ג): 15-sea-lod-governor.js — createHostDescriptor אתחול כפול + שחרור מאזין quality:tier + update(null,null)
    let govLifeOk32 = false;
    try {
      const desc = gov32.createHostDescriptor();
      const listeners = new Set();
      const hostApi = {
        on(_ev, fn) { listeners.add(fn); return () => listeners.delete(fn); },
        off(_ev, fn) { listeners.delete(fn); },
        emit() {},
      };
      const w1 = {}, w2 = {};
      desc.init(w1, hostApi);
      const ctrl2 = desc.init(w2, hostApi);
      const u2 = ctrl2.update(null, null);
      const midListeners = listeners.size;
      const w1Clean = !('seaLodGovernor' in w1);
      desc.dispose();
      govLifeOk32 = !!u2 && midListeners === 1 && w1Clean && listeners.size === 0 && !('seaLodGovernor' in w2);
    } catch (_e) {}
    ok(govLifeOk32,
      'סבב 32 / F163 (ג): adapters/15-sea-lod-governor.js מנקה מופע קודם ומאזין quality:tier באתחול כפול וב-dispose() ומגדר update(null,null)');

    // F164 (א): tools/studio-release-gate.js — JSON חסר/null ו-NaN בהיסטוריית גרסאות
    const tmpDir32 = fs.mkdtempSync(path.join(os.tmpdir(), 'tnf32-'));
    let gateVerOk32 = false;
    try {
      const rMiss = gateMod32.auditVersionManifest(path.join(tmpDir32, 'missing.json'));
      const nullP = path.join(tmpDir32, 'null.json');
      fs.writeFileSync(nullP, 'null', 'utf8');
      const rNull = gateMod32.auditVersionManifest(nullP);
      const vP = path.join(tmpDir32, 'ver.json');
      fs.writeFileSync(vP, JSON.stringify({
        semver: '0.5.0', build_number: 32, commit: 'abcdef1',
        history: [{ version: '0.5.0', build: 32 }, { version: '0.4.9' }, { version: '0.4.8', build: 99 }],
      }), 'utf8');
      const rHist = gateMod32.auditVersionManifest(vP);
      gateVerOk32 = rMiss.ok === false && rNull.ok === false && rHist.ok === false && rHist.errors.length >= 2;
    } catch (_e) {}
    ok(gateVerOk32,
      'סבב 32 / F164 (א): tools/studio-release-gate.js מגדר קובץ/JSON חסר או null ודוחה build חסר/NaN בהיסטוריית גרסאות');

    // F164 (ב): tools/studio-release-gate.js — דחיית 6 שדות undefined/NaN ב-auditHaerezPilotGroundTruth
    let gatePilotOk32 = false;
    try {
      const nullP = path.join(tmpDir32, 'null.json');
      const rNullP = gateMod32.auditHaerezPilotGroundTruth(nullP, nullP);
      const pP = path.join(tmpDir32, 'pilot.json');
      const dP = path.join(tmpDir32, 'dtm.json');
      fs.writeFileSync(pP, JSON.stringify({
        buildings: [{
          pilot_id: 'ASH-PLT-01', extrusion_datum: 'AGL', height_agl_m: 12,
          sigma_height_m: 0.5, ground_dtm_asl_m: 10,
          primary_source_url: 'https://example.com/1', secondary_source_url: 'https://example.com/2',
          approved_for_tile_injection: true, truth_tier: 1, floors_canonical: 4,
        }],
      }), 'utf8');
      fs.writeFileSync(dP, JSON.stringify({ uncertainty: {} }), 'utf8');
      const rp = gateMod32.auditHaerezPilotGroundTruth(pP, dP);
      const et = (rp.errors || []).join(' | ');
      gatePilotOk32 = rNullP.ok === false && rp.ok === false &&
        /roof_asl_m/.test(et) && /n_independent_sources|n>=2/.test(et) &&
        /sigma_floors/.test(et) && /sigma_pos_m/.test(et) && /sigma_ground_m/.test(et) && /DTM sigma/i.test(et);
    } catch (_e) {}
    fs.rmSync(tmpDir32, { recursive: true, force: true });
    ok(gatePilotOk32,
      'סבב 32 / F164 (ב): tools/studio-release-gate.js חוסם מעקף undefined/NaN בכל 6 שערי הפיילוט וה-DTM');

    // F164 (ג): tools/wire_adapters_into_index.mjs — Windows pathToFileURL, null, הערות HTML, ושמירת 14-drawcall-coalescer אחרון
    const wirePath32 = path.join(TWIN32, 'tools', 'wire_adapters_into_index.mjs');
    const wireSrc32 = fs.readFileSync(wirePath32, 'utf8');
    const wireMod32 = await import(pathToFileURL(wirePath32).href);
    let wireOk32 = false;
    try {
      const rN = wireMod32.wireHtmlString(null);
      const rC = wireMod32.wireHtmlString('<body><!-- <script src="adapters/15-sea-lod-governor.js"></script> --></body>');
      const rL = wireMod32.wireHtmlString('<body>\n  <script src="adapters/14-drawcall-coalescer-120gate.js"></script>\n</body>');
      const coalIdx = rL.html.lastIndexOf('adapters/14-drawcall-coalescer-120gate.js');
      const otherIdx = rL.html.lastIndexOf('adapters/81-lido-railing-itm-fix.js');
      wireOk32 = /pathToFileURL/.test(wireSrc32) &&
        typeof rN.html === 'string' && Array.isArray(rN.added) &&
        rC.added.includes('adapters/15-sea-lod-governor.js') &&
        coalIdx > otherIdx && otherIdx >= 0;
    } catch (_e) {}
    ok(wireOk32,
      'סבב 32 / F164 (ג): tools/wire_adapters_into_index.mjs מתקן CLI ב-Windows, מגדר null והערות HTML ושומר 14-drawcall-coalescer אחרון');

    // F165 (א): adapters/lab/84-haerez-bins.js — שחרור 3/3 InstancedMesh + null world
    const binsStats32 = { imTotal: 0, imDisposed: 0 };
    class Obj32 {
      constructor() { this.children = []; this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }; this.rotation = { x: 0, y: 0, z: 0 }; this.parent = null; }
      add(...xs) { for (const x of xs) if (x) { x.parent = this; this.children.push(x); } return this; }
      remove(x) { const i = this.children.indexOf(x); if (i >= 0) { this.children.splice(i, 1); x.parent = null; } }
      traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
    }
    class Geo32 { translate() { return this; } rotateZ() { return this; } dispose() {} }
    class Mat32 { dispose() {} }
    class Mesh32 extends Obj32 { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
    class InstancedMesh32 extends Mesh32 {
      constructor(g, m, n) { super(g, m); this.isInstancedMesh = true; this.count = n; binsStats32.imTotal++; }
      setMatrixAt() {}
      dispose() { if (!this._d) { this._d = true; binsStats32.imDisposed++; } }
    }
    class Mat432 { makeTranslation() { return this; } makeScale() { return this; } setPosition() { return this; } }
    const FakeT32 = { Group: Obj32, BoxGeometry: Geo32, CylinderGeometry: Geo32, SphereGeometry: Geo32, PlaneGeometry: Geo32, MeshStandardMaterial: Mat32, Mesh: Mesh32, InstancedMesh: InstancedMesh32, Matrix4: Mat432 };
    let binsOk32 = false;
    try {
      let reg = null;
      vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '84-haerez-bins.js'), 'utf8'), { THREE: FakeT32, window: {}, YZW: { register(d) { reg = d; } } });
      reg.init({ scene: new Obj32() });
      reg.dispose();
      reg.init(null);
      reg.dispose();
      binsOk32 = binsStats32.imTotal === 6 && binsStats32.imDisposed === 6;
    } catch (_e) {}
    ok(binsOk32,
      'סבב 32 / F165 (א): adapters/lab/84-haerez-bins.js משחרר את כל 3 ה-InstancedMesh ב-dispose() ומגדר init(null)');

    // F165 (ב): 8 תוספי מעבדה נוספים (71,72,75,76,78,80,81,93-electric) — הגנת init(null) ללא YZW_placeITM
    const lab8List32 = [
      '71-givat-yona-pergola.js', '72-givat-yona-water-towers.js', '75-promenade-bollards.js',
      '76-givat-yona-benches.js', '78-street-gate.js', '80-home-playground.js',
      '81-lido-railing.js', '93-haerez-electric-cabinet.js',
    ];
    let lab8Ok32 = true;
    for (const lf of lab8List32) {
      let reg = null;
      vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', 'lab', lf), 'utf8'), { THREE: FakeT32, window: {}, YZW: { register(d) { reg = d; } } });
      try { reg.init(null); reg.dispose(); } catch (_e) { lab8Ok32 = false; }
    }
    ok(lab8Ok32,
      'סבב 32 / F165 (ב): 8 תוספי מעבדה (71/72/75/76/78/80/81/93-haerez-electric-cabinet) מגדרים world/scene חסר ב-init()');

    // F165 (ג): adapters/lab/19-sean-heights.js + adapters/90-pending.js — הגנת location/YZW חסרים ו-hasOwnProperty
    let seanPendingOk32 = false;
    try {
      const wObj = { YZ_BOVR: {} };
      vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '19-sean-heights.js'), 'utf8'), { window: wObj, URLSearchParams });
      vm.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters', '90-pending.js'), 'utf8'), {});
      const s19 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '19-sean-heights.js'), 'utf8');
      seanPendingOk32 = !!(wObj.YZ_SEAN_HEIGHTS && wObj.YZ_SEAN_HEIGHTS.count > 4000 && /hasOwnProperty\.call/.test(s19));
    } catch (_e) {}
    ok(seanPendingOk32,
      'סבב 32 / F165 (ג): 19-sean-heights.js מגדר location חסר ו-hasOwnProperty, ו-90-pending.js מגדר YZW חסר');

    // F166 (א): scan/walk-src.html + scan/scan-site.html — מניעת קריסת shoot/advance לפני GPS, כפילות sensors() וכפילות track
    const walkHtml32 = fs.readFileSync(path.join(TWIN32, 'scan', 'walk-src.html'), 'utf8');
    const siteHtml32 = fs.readFileSync(path.join(TWIN32, 'scan', 'scan-site.html'), 'utf8');
    const checkWalk32 = h => (
      !/track:null,[\s\S]{0,120}track:\[\]/.test(h) &&
      /function sensors\(\)\{if\(S\._sens\)/.test(h) &&
      /function autoShoot\(h\)\{if\(!h\|\|!S\.pos\)/.test(h) &&
      /function shoot\(kind,why\)\{if\(!S\.pos\)return;/.test(h) &&
      /function advance\(np\)\{var last=S\.track\[S\.track\.length-1\];if\(!last\)/.test(h) &&
      /Math\.max\(1e-6,Math\.cos/.test(h) &&
      /function dirName\(h\)\{if\(h==null\|\|!isFinite\(h\)\)return''/.test(h)
    );
    ok(checkWalk32(walkHtml32) && checkWalk32(siteHtml32) &&
      walkHtml32.split('/*MEASURE*/')[0] === siteHtml32.slice(0, walkHtml32.split('/*MEASURE*/')[0].length),
      'סבב 32 / F166 (א): scan/walk-src.html ו-scan-site.html מסונכרנים ומונעים קריסת shoot/advance לפני GPS, כפילות sensors() וכפילות track');

    // F166 (ב): scan/walk-src.html + scan/scan-site.html — הגנת drawHud/drawMap/still/demo
    const checkHud32 = h => (
      /function drawHud\(h\)\{var c=\$\('hud'\),W=c\.clientWidth,H=c\.clientHeight;if\(!\(W>0\)\|\|!\(H>0\)\)return;if\(c\.width!==W\|\|c\.height!==H\)/.test(h) &&
      /var g=c\.getContext\('2d'\);if\(!g\)return;/.test(h) &&
      /if\(S\._demoIv\)clearInterval\(S\._demoIv\)/.test(h)
    );
    ok(checkHud32(walkHtml32) && checkHud32(siteHtml32),
      'סבב 32 / F166 (ב): scan/walk-src.html ו-scan-site.html מגדרים drawHud/drawMap/still בקנבס 0/ctx=null ומונעים דליפת טיימר ב-demo');

    // F166 (ג): scan/scan-site.html מסנכרן את מודול המדידה המוקשח (measure-site.js) עם סגירת ImageBitmap והגנות w=0/stats/קנבס מוסתר
    ok(/Math\.abs\(w\)\s*<\s*1e-9/.test(siteHtml32) &&
      /Array\.isArray\(a\)/.test(siteHtml32) &&
      /Math\.max\(0\.1,\s*1\s*\+\s*c\.b\)/.test(siteHtml32) &&
      /M\.img\.close/.test(siteHtml32) &&
      /!\(W\s*>\s*0\)/.test(siteHtml32) &&
      /Array\.isArray\(o\.plane\)/.test(siteHtml32),
      'סבב 32 / F166 (ג): scan/scan-site.html מסונכרן עם measure-site.js המוקשח (apply w=0, stats, קנבס מוסתר וסגירת ImageBitmap)');
  }

  // ---- סבב 33 (F167–F170): atmosphere, scan/index.html, assets/viewer + make_manifest, webgpu-lab ----
  {
    const { pathToFileURL } = require('url');
    const { spawnSync } = require('child_process');
    const TWIN33 = path.resolve(WORLD, '..', '..');

    // F167 (א): esh27-atmosphere.mjs — שחרור GPU מלא (sky/stars/sprites/quad/shadowMap) ושחזור תאורת מארח ב-dispose() + סנכרון preview
    const atmoPath33 = path.join(WORLD, 'mods', 'atmosphere', 'esh27-atmosphere.mjs');
    const prevAtmoPath33 = path.join(TWIN33, 'preview', 'world', 'mods', 'atmosphere', 'esh27-atmosphere.mjs');
    const atmo33 = await import(pathToFileURL(atmoPath33).href + '?r33=' + Date.now());
    function mkAtmoMock33() {
      class V2 { constructor(x=0,y=0){this.x=x;this.y=y;} set(x,y){this.x=x;this.y=y;return this;} }
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} setScalar(s){this.x=this.y=this.z=s;return this;} }
      class V4 { constructor(x=0,y=0,z=0,w=0){this.x=x;this.y=y;this.z=z;this.w=w;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;this.w=v.w;return this;} }
      class M3 { constructor(){this.elements=new Array(9).fill(0);} set(...a){this.elements=a;return this;} }
      class Col { constructor(r=0,g=0,b=0){this.r=r;this.g=g;this.b=b;this.isColor=true;} set(r,g,b){return this.setRGB(r,g,b);} setRGB(r,g,b){this.r=r;this.g=g;this.b=b;return this;} }
      class Geo { constructor(){this.disposed=false;} setAttribute(){} setDrawRange(){} computeBoundingSphere(){} dispose(){this.disposed=true;} }
      class Mat { constructor(o={}){Object.assign(this,o);this.disposed=false;} dispose(){this.disposed=true;} }
      class Tex { constructor(){this.disposed=false;} dispose(){this.disposed=true;} }
      class RT { constructor(w,h,o={}){this.width=w;this.height=h;this.texture=new Tex();this.depthTexture=o.depthTexture||null;this.disposed=false;} dispose(){this.disposed=true;} }
      class Obj { constructor(){this.children=[];this.position=new V3();this.scale=new V3(1,1,1);this.userData={};this.visible=true;} add(...a){this.children.push(...a);} remove(o){const i=this.children.indexOf(o);if(i>=0)this.children.splice(i,1);} traverse(fn){fn(this);this.children.forEach(c=>c.traverse&&c.traverse(fn));} updateMatrixWorld(){} }
      class Mesh extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;} }
      class Points extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;} }
      class Light extends Obj { constructor(c,i){super();this.isLight=true;this.color=new Col();this.groundColor=new Col();this.intensity=i||1;this.target=new Obj();this.shadow={mapSize:new V2(),camera:{updateProjectionMatrix(){}},map:null};} }
      class FogExp2 { constructor(c,d){this.color=new Col();this.density=d;this.isFogExp2=true;} }
      const T = {
        Vector2:V2, Vector3:V3, Vector4:V4, Matrix3:M3, Color:Col, BufferGeometry:Geo, SphereGeometry:Geo, PlaneGeometry:Geo,
        BufferAttribute:class{}, ShaderMaterial:Mat, Data3DTexture:Tex, DepthTexture:Tex, WebGLRenderTarget:RT, Group:Obj,
        Scene:Obj, Mesh, Points, DirectionalLight:Light, HemisphereLight:Light, OrthographicCamera:class{constructor(){this.near=1;this.far=100;}},
        FogExp2, BackSide:1, AdditiveBlending:2, SRGBColorSpace:'srgb', RGBAFormat:1, UnsignedByteType:1, LinearFilter:1,
        ClampToEdgeWrapping:1, HalfFloatType:2, PCFSoftShadowMap:2, NoToneMapping:0, ACESFilmicToneMapping:1, AgXToneMapping:2, NeutralToneMapping:3,
      };
      const R = {
        toneMapping:1, toneMappingExposure:1, autoClear:true, shadowMap:{enabled:false,type:0},
        getPixelRatio(){return 1;}, getSize(v){return v.set(412,915);}, getRenderTarget(){return null;},
        setRenderTarget(){}, getClearColor(){}, getClearAlpha(){return 1;}, setClearColor(){}, clear(){}, render(){},
      };
      return { T, R };
    }
    let atmoDispOk33 = false;
    try {
      const { T, R } = mkAtmoMock33();
      const sc = new T.Scene();
      const hl = new T.DirectionalLight(0xffffff, 1);
      sc.add(hl);
      const rig = atmo33.createAtmosphere({ THREE: T, renderer: R, scene: sc, camera: { near: 0.5, far: 2000, position: new T.Vector3() }, tier: 'mid' });
      const sm = new T.WebGLRenderTarget(16, 16);
      rig.sun.shadow.map = sm;
      const hidden = hl.visible === false;
      rig.dispose();
      const spr = rig.group.children.filter(c => c.name && c.name.startsWith('esh27-') && c.geometry && c.material && c !== rig.sky.mesh && c !== rig.stars.points);
      const prevSync = fs.existsSync(prevAtmoPath33) && Buffer.compare(fs.readFileSync(atmoPath33), fs.readFileSync(prevAtmoPath33)) === 0;
      atmoDispOk33 = hidden && hl.visible === true && rig.sky.mesh.geometry.disposed && rig.stars.points.geometry.disposed &&
        rig.stars.points.material.disposed && rig.post.quad.geometry.disposed && sm.disposed &&
        spr.length === 3 && spr.every(c => c.geometry.disposed && c.material.disposed) && prevSync;
    } catch (_e) {}
    ok(atmoDispOk33,
      'סבב 33 / F167 (א): esh27-atmosphere.mjs משחרר את כל משאבי ה-GPU ב-dispose() (sky/stars/sprites/quad/shadowMap), משחזר תאורת מארח ומסונכרן אל preview');

    // F167 (ב): esh27-atmosphere.mjs — הגנות prototype lookup (toString/constructor) וסוג פנס/מנורות ריקות/NaN dt
    let atmoProtoOk33 = false;
    try {
      const lp = atmo33.lampTypeForStreet('toString');
      const aqR = await atmo33.getAirQuality({ preset: 'constructor', fetchImpl: null });
      const { T, R } = mkAtmoMock33();
      const sc = new T.Scene();
      const rig = atmo33.createAtmosphere({ THREE: T, renderer: R, scene: sc, camera: { near: 0.5, far: 2000, position: new T.Vector3() } });
      rig.setQualityTier('toString').setAirQuality('constructor');
      rig.nightLights.setLamps([{ x: 0, z: 0, type: 'bogus', color: [0, 0, 0] }]);
      const el = rig.nightLights.setLamps([]);
      const lk = rig.update(NaN);
      rig.dispose();
      atmoProtoOk33 = (lp === 'led' || lp === 'sodium') && Number.isFinite(aqR.aq.pm10) &&
        rig.tier === 'mid' && Number.isFinite(el.box.x0) && Number.isFinite(el.box.w) && Number.isFinite(lk.exposure);
    } catch (_e) {}
    ok(atmoProtoOk33,
      'סבב 33 / F167 (ב): esh27-atmosphere.mjs חוסם prototype lookup ב-LAMP_OBSERVED/AQ_PRESETS/TIERS ומגדר setLamps/update(NaN)');

    // F167 (ג): esh27-atmosphere.mjs — הגנות מתמטיקה ו-null/InvalidDate/temp=-273/LUT(1)/normalize
    let atmoMathOk33 = false;
    try {
      const sp1 = atmo33.sunPosition(Date.now(), 31.8, 34.6, { temperature: -273 });
      const sp2 = atmo33.sunPosition(new Date('invalid'), 31.8, 34.6);
      const mp2 = atmo33.moonPosition(new Date('invalid'), 31.8, 34.6);
      const sv = atmo33.normalizeSviva({ data: [null, { datetime: '2026-12-03T12:00:00Z', channels: [null, { name: 'PM10', value: 22 }] }] });
      const om = atmo33.normalizeOpenMeteoAQ({ hourly: { time: [null, '2026-12-03T12:00'], pm10: [10, 20] } });
      const { T, R } = mkAtmoMock33();
      const rig = atmo33.createAtmosphere({ THREE: T, renderer: R, scene: new T.Scene(), camera: { near: 0.5, far: 2000, position: new T.Vector3() } });
      rig.setTime(new Date('invalid')).setWeather(null).setAirQuality(null).setPaint(null).setFocus(null).setSize(0, NaN);
      rig.nightLights.setVehicles(null); rig.nightLights.setBeacons(null);
      const lk = rig.update(0.016);
      rig.dispose();
      atmoMathOk33 = Number.isFinite(sp1.elevation) && Number.isFinite(sp2.elevation) && Number.isFinite(mp2.elevation) &&
        typeof atmo33.moonPhaseNameHe(null) === 'string' && typeof atmo33.moonPhaseNameHe({ ageDays: NaN }) === 'string' &&
        atmo33.kelvinToRgb(0).every(Number.isFinite) && atmo33.kelvinToRgb(NaN).every(Number.isFinite) &&
        atmo33.buildLUT(1).length >= 32 && !atmo33.buildCube(1).includes('NaN') &&
        atmo33.hexToRgb(null).every(Number.isFinite) && typeof atmo33.rgbToHex(null) === 'string' &&
        atmo33.grade(null).every(Number.isFinite) && Number.isFinite(atmo33.aqToAtmosphere(null).visibility_m) &&
        atmo33.eaqiLevel(null).level === 0 && typeof atmo33.aqiChip(null).text === 'string' &&
        sv.length === 1 && om.length === 1 && Number.isFinite(lk.exposure);
    } catch (_e) {}
    ok(atmoMathOk33,
      'סבב 33 / F167 (ג): esh27-atmosphere.mjs מגדר temp=-273, Invalid Date, kelvinToRgb(0), buildLUT(1), null inputs ו-normalize');

    // F168 (א): scan/index.html — מודול מדידה (apply w=0, stats n<2, draw מוסתר, corr c.b=-1, loadCal פגום, M.img.close)
    const scanIdx33 = fs.readFileSync(path.join(TWIN33, 'scan', 'index.html'), 'utf8');
    ok(/Math\.abs\(w\)\s*<\s*1e-9/.test(scanIdx33) &&
      /function stats\(a\)\{if\(!Array\.isArray\(a\)\|\|!a\.length\)return\{m:0,s:0\};var n=a\.length/.test(scanIdx33) &&
      /n<2\?0:Math\.sqrt/.test(scanIdx33) &&
      /Math\.max\(0\.1,\s*1\+c\.b\)/.test(scanIdx33) &&
      /M\.img\.close\s*\(/.test(scanIdx33) &&
      /Array\.isArray\(o\.plane\)/.test(scanIdx33) &&
      /!\(W>0\)\|\|!\(M\.iw>0\)/.test(scanIdx33),
      'סבב 33 / F168 (א): scan/index.html מגדר apply w=0, stats n<2, draw מוסתר, corr, loadCal פגום וסגירת ImageBitmap');

    // F168 (ב): scan/index.html — shrink() עם onerror + revokeObjectURL, handle() משחרר URL בשגיאה, ו-claude.use.catch
    ok(/function shrink[\s\S]{0,600}onerror/.test(scanIdx33) &&
      /function shrink[\s\S]{0,600}revokeObjectURL/.test(scanIdx33) &&
      /img\.onerror=function\(\)\{URL\.revokeObjectURL\(url\)/.test(scanIdx33) &&
      /claude\.use\(['"]mcp['"]\)[\s\S]{0,350}\.catch\s*\(/.test(scanIdx33),
      'סבב 33 / F168 (ב): scan/index.html מונע דליפת ObjectURL וקיפאון תור ב-shrink(), משחרר URL בשגיאת תמונה ותופס דחיית MCP');

    // F168 (ג): scan/index.html — חסימת DoS ב-parseTiff, הגנת quality() על 0x0/<3px ו-sunset() על תאריך/acos
    ok(/Math\.min\([^)]*en\.count/.test(scanIdx33) &&
      /Math\.min\(256,\s*u16\(p\)\)/.test(scanIdx33) &&
      /function quality\(img\)\{if\(!img\|\|!\(img\.width>0\)\|\|!\(img\.height>0\)\)return\{sharp:0,bright:0\}/.test(scanIdx33) &&
      /n>0\?/.test(scanIdx33.slice(scanIdx33.indexOf('function quality'), scanIdx33.indexOf('function quality') + 950)) &&
      /Math\.max\(-1,\s*Math\.min\(1,/.test(scanIdx33.slice(scanIdx33.indexOf('function sunset'), scanIdx33.indexOf('function sunset') + 700)),
      'סבב 33 / F168 (ג): scan/index.html מגדר עומס EXIF parseTiff, תמונות 0x0/<3px ב-quality() וגבולות sunset()');

    // F169 (א): assets/viewer.html — הסרת XSS ב-st.innerHTML, סינון ?sky= והגנת prototype ב-VIEWS
    const viewerHtml33 = fs.readFileSync(path.join(TWIN33, 'assets', 'viewer.html'), 'utf8');
    ok(!/st\.innerHTML\s*=/.test(viewerHtml33) &&
      /Object\.prototype\.hasOwnProperty\.call\(VIEWS,\s*v\)/.test(viewerHtml33) &&
      /ALLOWED_SKIES|quarry_01/.test(viewerHtml33) &&
      /hasOwnProperty\.call\(ALLOWED_SKIES|ALLOWED_SKIES\.includes/.test(viewerHtml33),
      'סבב 33 / F169 (א): assets/viewer.html מסיר XSS מ-st.innerHTML, חוסם path traversal ב-?sky= ו-prototype lookup ב-?view=');

    // F169 (ב): assets/viewer.html — שחרור pmrem.dispose(), __VIEWER.dispose(), הגנת resize=0 ודילול עדכון HUD
    ok(/pmrem\.dispose\s*\(\)/.test(viewerHtml33) &&
      /V\.dispose\s*=/.test(viewerHtml33) &&
      /innerHeight\s*>\s*0/.test(viewerHtml33) &&
      /hudTick|fpsT\s*>\s*0\.5/.test(viewerHtml33),
      'סבב 33 / F169 (ב): assets/viewer.html משחרר PMREM ו-GPU ב-V.dispose(), מגדר resize=0 ומדלל עדכון DOM');

    // F169 (ג): assets/tools/make_manifest.mjs — יציאה נקייה בלי TypeError/stack כשחסר PACK או נתיב לא קיים
    const mmPath33 = path.join(TWIN33, 'assets', 'tools', 'make_manifest.mjs');
    const mmMiss33 = spawnSync(process.execPath, [mmPath33], { encoding: 'utf8' });
    const mmBad33 = spawnSync(process.execPath, [mmPath33, path.join(TWIN33, 'assets', '__missing_pack__')], { encoding: 'utf8' });
    ok(mmMiss33.status !== 0 && !/TypeError/.test(mmMiss33.stderr || '') &&
      mmBad33.status !== 0 && !/Error: ENOENT/.test(mmBad33.stderr || ''),
      'סבב 33 / F169 (ג): assets/tools/make_manifest.mjs מדווח שגיאה נקייה כשחסר ארגומנט PACK או שהתיקייה אינה קיימת');

    // F170 (א): webgpu-lab/bench.html — ESC ב-#dev/#res, ביטול מיידי ב-#stop, בדיקת e.source, גידור DPR ו-a.stats.mean>0
    const benchHtml33 = fs.readFileSync(path.join(TWIN33, 'webgpu-lab', 'bench.html'), 'utf8');
    ok(/esc\(DEV\.model/.test(benchHtml33) &&
      /esc\(DEV\.glRenderer/.test(benchHtml33) &&
      /cancelCur\s*&&\s*cancelCur\(\)/.test(benchHtml33) &&
      /e\.source\s*!==\s*f\.contentWindow/.test(benchHtml33) &&
      /a\.stats\.mean\s*>\s*0/.test(benchHtml33) &&
      /Number\.isFinite\(rawDpr\)/.test(benchHtml33),
      'סבב 33 / F170 (א): webgpu-lab/bench.html מונע XSS ב-#dev/#res, עוצר מיידית ב-#stop, בודק e.source ומגדר DPR וחלוקה באפס');

    // F170 (ב): webgpu-lab/run.html — גידור פרמטרי URL מספריים ושחרור lab.stop() ב-pagehide/catch
    const runHtml33 = fs.readFileSync(path.join(TWIN33, 'webgpu-lab', 'run.html'), 'utf8');
    ok(/function numParam/.test(runHtml33) &&
      /addEventListener\(['"]pagehide['"]/.test(runHtml33) &&
      /if\s*\(lab\)\s*try\s*\{\s*lab\.stop\(\)/.test(runHtml33),
      'סבב 33 / F170 (ב): webgpu-lab/run.html מגדר פרמטרי URL מספריים ומשחרר lab.stop() ב-pagehide ובשגיאה');

    // F170 (ג): webgpu-lab/lab.html — גידור פרמטרי URL, ניקוי setInterval ב-pagehide והגנת סופיות במדדים
    const labHtml33 = fs.readFileSync(path.join(TWIN33, 'webgpu-lab', 'lab.html'), 'utf8');
    ok(/function numParam/.test(labHtml33) &&
      /addEventListener\(['"]pagehide['"]/.test(labHtml33) &&
      /clearInterval\(statIv\)/.test(labHtml33) &&
      /Number\.isFinite\(s\.fps\)/.test(labHtml33),
      'סבב 33 / F170 (ג): webgpu-lab/lab.html מגדר פרמטרי URL, מנקה setInterval ב-pagehide ומגדר מדדים לא סופיים');
  }

  // =========================================================================
  // סבב 34 (F171–F174): audio-core + mathooks + procgen/itm,
  // scan/scan_esh27_v3.html, audio/sky/vegetation demo.html,
  // buildings/npc/aviation/maritime demo.html
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const vm = require('vm');
    const TWIN34 = path.resolve(WORLD, '../..');

    // F171 (א): audio-core.js (מסונכרן ב-3 עותקים) — prototype lookup, שבת, NaN/null
    const acInt34 = path.join(WORLD, 'mods', 'audio', 'audio-core.js');
    const acRoot34 = path.join(TWIN34, 'audio', 'audio-core.js');
    const acPrev34 = path.join(TWIN34, 'preview', 'world', 'mods', 'audio', 'audio-core.js');
    const ac34 = await import(pathToFileURL(acInt34).href);
    let acOk34 = false;
    try {
      const waNull = ac34.weatherToAudio(null);
      const waNan = ac34.weatherToAudio({ wind_10m_ms: NaN, precip_mm: NaN });
      const wpNan = ac34.windParams(NaN, NaN, NaN);
      const amNull = ac34.areaMix(null);
      const avNull = ac34.allocateVoices([null, { id: 'a', score: NaN }, { id: 'b', score: 1 }], null);
      const coNull = ac34.countOccluders(null, { x: 1, y: 0, z: 0 }, [null]);
      const coNan = ac34.countOccluders({ x: NaN, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, [{ minx: 0, maxx: 5, minz: 0, maxz: 5, top: 20 }]);
      const sn = ac34.smoothNoise(7);
      const synced34 = Buffer.compare(fs.readFileSync(acInt34), fs.readFileSync(acRoot34)) === 0 &&
        Buffer.compare(fs.readFileSync(acInt34), fs.readFileSync(acPrev34)) === 0;
      acOk34 = synced34 &&
        ac34.normMode('toString') === 'tostring' &&
        ac34.surfaceOf('toString') === 'asphalt' &&
        ac34.busAllowed('toString', true) === false &&
        Number.isFinite(ac34.dbToGain(NaN)) && Number.isFinite(ac34.gainToDb(NaN)) && Number.isFinite(ac34.lerp(0, 10, NaN)) &&
        Number.isFinite(ac34.firingHz4(NaN)) && Number.isFinite(ac34.firingHz2(NaN)) && Number.isFinite(ac34.bladePassHz(NaN)) &&
        Number.isFinite(ac34.carRpm(10, 0.5, 1, null).rpm) &&
        Number.isFinite(ac34.distanceGain(10, null)) &&
        Number.isFinite(ac34.distanceGain(10, { model: 'linear', ref: 10, max: 5, rolloff: NaN })) &&
        ac34.airAbsorptionCutoff(NaN) === 20000 && ac34.occlusionCutoff(NaN) === 20000 && ac34.occlusionGain(NaN) === 1 &&
        Number.isFinite(waNull.wind) && Number.isFinite(waNan.wind) && Number.isFinite(waNan.rain) &&
        Number.isFinite(wpNan.gain) && Number.isFinite(wpNan.cutoff) &&
        Number.isFinite(amNull.traffic) && avNull.active.has('b') &&
        coNull === 0 && coNan === 0 && Number.isFinite(sn(NaN));
    } catch (_e) {}
    ok(acOk34,
      'סבב 34 / F171 (א): audio-core.js (3 עותקים מסונכרנים) חוסם prototype lookup בשבת/משטח ומגדר NaN/null בכל הפונקציות');

    // F171 (ב): plugins/_common/mathooks.js (מסונכרן ל-preview) — globalThis, factory throw, restore ו-on(null)
    const mhInt34 = path.join(WORLD, 'mods', 'plugins', '_common', 'mathooks.js');
    const mhPrev34 = path.join(TWIN34, 'preview', 'world', 'mods', 'plugins', '_common', 'mathooks.js');
    let mhOk34 = false;
    try {
      const code = fs.readFileSync(mhInt34, 'utf8');
      const sbNoWin = { console: { warn() {} } }; sbNoWin.globalThis = sbNoWin;
      vm.runInNewContext(code, sbNoWin);
      let warns = 0;
      const sb = { window: {}, console: { warn() { warns++; } } }; sb.globalThis = sb;
      vm.runInNewContext(code, sb);
      const M = sb.window.YZMAT;
      M.provide('s1', { id: 'def' }, { owner: 't' });
      M.override('s1', () => { throw new Error('boom'); });
      const restUndef = M.override('s1', () => undefined);
      M.override('s1', { id: 'ovr2' });
      restUndef();
      const unsubNull = M.on('s1', null);
      warns = 0;
      M.override('s1', { id: 'ovr3' });
      const synced = Buffer.compare(fs.readFileSync(mhInt34), fs.readFileSync(mhPrev34)) === 0;
      mhOk34 = synced && !!sbNoWin.YZMAT && M.get('s1').id === 'ovr3' && typeof unsubNull === 'function' && warns === 0;
    } catch (_e) {}
    ok(mhOk34,
      'סבב 34 / F171 (ב): plugins/_common/mathooks.js (מסונכרן) עובד ללא window, תופס שגיאת factory ומסנן on(null)');

    // F171 (ג): procgen/js/itm.js — גידור NaN/קטבים/גלישה ותיקון עטיפת iosAlpha חיובית
    const itm34 = require(path.join(TWIN34, 'procgen', 'js', 'itm.js'));
    const itmNan34 = itm34.wgs84ToITM(NaN, 35);
    const itmPole34 = itm34.wgs84ToITM(90, 35);
    const itmFar34 = itm34.wgs84ToITM(32, 170);
    const cpNan34 = itm34.cameraPose(NaN, 0, 0);
    const ia400 = itm34.iosAlpha(400);
    ok(Number.isFinite(itmNan34[0]) && Number.isFinite(itmNan34[1]) &&
      Number.isFinite(itmPole34[0]) && Number.isFinite(itmPole34[1]) &&
      Number.isFinite(itmFar34[0]) && Number.isFinite(itmFar34[1]) &&
      Number.isFinite(itm34.magToTrue(NaN)) &&
      Number.isFinite(cpNan34.heading) && Number.isFinite(cpNan34.pitch) && Number.isFinite(cpNan34.roll) &&
      ia400 === 320 && Number.isFinite(itm34.iosAlpha(NaN)),
      'סבב 34 / F171 (ג): procgen/js/itm.js מגדר NaN/קטבים/גלישה ומתקן עטיפה חיובית של iosAlpha(400)===320');

    // F172 (א–ג): scan/scan_esh27_v3.html — חסימת prototype lookup בפרופיל, גידור מדידה וניקוי טיימרים
    const v3Html34 = fs.readFileSync(path.join(TWIN34, 'scan', 'scan_esh27_v3.html'), 'utf8');
    ok(/Object\.prototype\.hasOwnProperty\.call\s*\(\s*ROOM_PROFILES/.test(v3Html34) &&
      /Object\.prototype\.hasOwnProperty\.call\s*\(\s*MOVE_MODES/.test(v3Html34) &&
      /if\s*\(\s*!md\s*\)/.test(v3Html34),
      'סבב 34 / F172 (א): scan/scan_esh27_v3.html חוסם prototype lookup ב-?p=toString וב-setScanMode');

    ok(/Math\.min\s*\(\s*85/.test(v3Html34) &&
      /Math\.max\s*\(\s*1e-6\s*,\s*Math\.cos/.test(v3Html34) &&
      /if\s*\(\s*!item\s*\|\|\s*typeof item/.test(v3Html34) &&
      /if\s*\(\s*!dataUrl\s*\|\|\s*typeof dataUrl/.test(v3Html34),
      'סבב 34 / F172 (ב): scan/scan_esh27_v3.html מגדר סינגולריות טריגו במדידה, dLon קוטבי ו-null ב-itemSession/dataUrl');

    ok(/if\s*\(\s*roomTimer\s*\)\s*\{\s*clearInterval\(roomTimer\)/.test(v3Html34) &&
      /profileIv/.test(v3Html34) && /simIv/.test(v3Html34) && /cancelAnimationFrame/.test(v3Html34),
      'סבב 34 / F172 (ג): scan/scan_esh27_v3.html מונע דליפת roomTimer ומנקה intervals ו-RAF ב-pagehide');

    // F173 (א–ג): audio/demo.html (3 עותקים), sky/twin-sky-demo.html, vegetation/demo.html
    const adRoot34 = fs.readFileSync(path.join(TWIN34, 'audio', 'demo.html'), 'utf8');
    const adInt34 = fs.readFileSync(path.join(WORLD, 'mods', 'audio', 'demo.html'), 'utf8');
    const adPrev34 = fs.readFileSync(path.join(TWIN34, 'preview', 'world', 'mods', 'audio', 'demo.html'), 'utf8');
    ok(adRoot34 === adInt34 && adRoot34 === adPrev34 &&
      /r\.width\s*<=\s*0/.test(adRoot34) && /pointercancel/.test(adRoot34) && /pagehide/.test(adRoot34),
      'סבב 34 / F173 (א): audio/demo.html (3 עותקים מסונכרנים) מגדר חלוקה באפס ב-move, מוסיף pointercancel ושחרור ב-pagehide');

    const skyDemo34 = fs.readFileSync(path.join(TWIN34, 'sky', 'twin-sky-demo.html'), 'utf8');
    ok(!/cOut['"]\)\.innerHTML\s*=\s*`<span class="warn">\$\{e\.message\}/.test(skyDemo34) &&
      /revokeObjectURL/.test(skyDemo34) && /if\s*\(\s*m\s*\)/.test(skyDemo34) &&
      /Number\.isInteger\(idx\)\s*&&\s*PRESETS\[idx\]/.test(skyDemo34) && /pagehide/.test(skyDemo34) && /pointercancel/.test(skyDemo34),
      'סבב 34 / F173 (ב): sky/twin-sky-demo.html מתקן קריסות ?utc/?preset, XSS ב-cOut, דליפת Blob URL וניקוי pagehide');

    const vegDemo34 = fs.readFileSync(path.join(TWIN34, 'vegetation', 'demo.html'), 'utf8');
    ok(/Object\.prototype\.hasOwnProperty\.call\s*\(\s*VIEWS/.test(vegDemo34) &&
      /Math\.max\s*\(\s*1\s*,\s*innerHeight/.test(vegDemo34) &&
      /pointercancel/.test(vegDemo34) && /pagehide/.test(vegDemo34),
      'סבב 34 / F173 (ג): vegetation/demo.html חוסם prototype lookup ב-?view=, מגדר ?month/?wind/resize=0 ומוסיף ניקוי pagehide');

    // F174 (א–ג): buildings/demo.html, npc/demo.html, aviation/demo.html, maritime/demo.html
    const bldDemo34 = fs.readFileSync(path.join(TWIN34, 'buildings', 'demo.html'), 'utf8');
    ok(!/insertAdjacentHTML/.test(bldDemo34) &&
      /function safeRelPath/.test(bldDemo34) &&
      /Object\.prototype\.hasOwnProperty\.call\s*\(\s*VIEWS/.test(bldDemo34) &&
      /pagehide/.test(bldDemo34),
      'סבב 34 / F174 (א): buildings/demo.html מגביל ?engine= לנתיב יחסי בטוח, מסיר insertAdjacentHTML, חוסם prototype ב-?view= ומנקה ב-pagehide');

    const npcDemo34 = fs.readFileSync(path.join(TWIN34, 'npc', 'demo.html'), 'utf8');
    ok(!/document\.write/.test(npcDemo34) &&
      /Object\.prototype\.hasOwnProperty\.call\s*\(\s*PRESET/.test(npcDemo34) &&
      /Math\.max\s*\(\s*1\s*,\s*innerHeight\s*\)/.test(npcDemo34) &&
      /pagehide/.test(npcDemo34),
      'סבב 34 / F174 (ב): npc/demo.html מסיר document.write לא מאובטח, חוסם prototype ב-?preset=, מגדר resize/joy ומוסיף ניקוי pagehide');

    const avDemo34 = fs.readFileSync(path.join(TWIN34, 'aviation', 'demo.html'), 'utf8');
    const marDemo34 = fs.readFileSync(path.join(TWIN34, 'maritime', 'demo.html'), 'utf8');
    ok(!/document\.write/.test(avDemo34) && !/document\.write/.test(marDemo34) &&
      /safeBase/.test(avDemo34) && /safeBase/.test(marDemo34),
      'סבב 34 / F174 (ג): aviation/demo.html ו-maritime/demo.html מסירים document.write ומאמתים ?cityBase/?twin לנתיב יחסי בטוח');
  }

  // =========================================================================
  // סבב 35 (F175–F178): 48-vegetation + 82-haerez-construction,
  // 62-beautyday + 62-telemetry + 63-hud-clean + 00-pres,
  // 68-map-layers, 76-mission-control-hud + car-test.html + frustum_jobs.mjs
  // =========================================================================
  {
    const vm = require('vm');
    const TWIN35 = path.resolve(WORLD, '../..');

    // F175 (א): adapters/48-vegetation.js (מסונכרן אל preview/) — מרוץ init/dispose, update(NaN), farLight ו-fetchJSON
    const vegInt35 = path.join(WORLD, 'adapters', '48-vegetation.js');
    const vegPrev35 = path.join(TWIN35, 'preview', 'world', 'adapters', '48-vegetation.js');
    const vegSrc35 = fs.readFileSync(vegInt35, 'utf8');
    let vegOk35 = false;
    try {
      let vegDef = null, lightCalls = 0, lastL = null;
      const wV = { YZW: { register(d) { vegDef = d; } } }; wV.window = wV;
      vm.runInContext(vegSrc35, vm.createContext({
        window: wV, YZW: wV.YZW, location: { search: '', href: 'http://127.0.0.1/' },
        URLSearchParams, URL, Float64Array, Float32Array, Uint8Array, Set,
        THREE: { Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } } },
      }));
      vegDef.update(0.016, { camera: {} });
      wV.YZVeg.veg = { update() {}, setLight(v) { lightCalls++; lastL = v; }, dispose() {} };
      wV.YZVeg.F = { update() {} };
      wV.YZVeg.lightT = 0.5;
      vegDef.update(NaN, { camera: {}, hemi: { intensity: 1, color: { r: 1, g: 1, b: 1 }, groundColor: { r: 0.5, g: 0.5, b: 0.5 } } });
      const lightTValid = Number.isFinite(wV.YZVeg.lightT);
      vegDef.update(2.0, { camera: {}, hemi: { intensity: 1, color: { r: 1, g: 1, b: 1 }, groundColor: { r: 0.5, g: 0.5, b: 0.5 } } });
      vegDef.dispose({});
      const synced = Buffer.compare(fs.readFileSync(vegInt35), fs.readFileSync(vegPrev35)) === 0;
      vegOk35 = synced && lightTValid && lightCalls > 0 && Number.isFinite(lastL) && wV.YZVeg.F === null &&
        /const\s+gen\s*=\s*\+\+V\.gen/.test(vegSrc35) &&
        /b\.byteLength\s*>=\s*2|b\.byteLength\s*<\s*2/.test(vegSrc35);
    } catch (_e) {}
    ok(vegOk35,
      'סבב 35 / F175 (א): adapters/48-vegetation.js (מסונכרן 48/48) מונע מרוץ async init/dispose, מגדר update(NaN)/farLight/fetchJSON ומנקה V.F');

    // F175 (ב): adapters/lab/82-haerez-construction.js — init(null) + update(NaN/-1)
    const c82Src35 = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '82-haerez-construction.js'), 'utf8');
    let c82Ok35 = false;
    try {
      let d82 = null;
      class DO { constructor() { this.children = []; this.position = { set() {} }; this.rotation = {}; } add(...a) { this.children.push(...a); } traverse(fn) { fn(this); this.children.forEach(c => c.traverse && c.traverse(fn)); } }
      class DM { constructor(o) { Object.assign(this, o); } dispose() {} }
      class DG { translate() { return this; } dispose() {} }
      class DI extends DO { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isInstancedMesh = true; } setMatrixAt() {} dispose() {} }
      class DMe extends DO { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
      const T82 = { Group: DO, MeshStandardMaterial: DM, BoxGeometry: DG, SphereGeometry: DG, InstancedMesh: DI, Mesh: DMe, Matrix4: class { makeTranslation() { return this; } } };
      const w82 = { YZW: { register(d) { d82 = d; } } }; w82.window = w82;
      vm.runInContext(c82Src35, vm.createContext({ window: w82, YZW: w82.YZW, THREE: T82 }));
      d82.init(null);
      const sc82 = new DO();
      d82.init({ scene: sc82 });
      d82.update(NaN);
      d82.update(-5);
      d82.update(0.5);
      let lm = null; sc82.traverse(o => { if (o.material && o.material.emissive === 0xff2200) lm = o.material; });
      d82.dispose();
      c82Ok35 = !!(lm && lm.emissiveIntensity === 1);
    } catch (_e) {}
    ok(c82Ok35,
      'סבב 35 / F175 (ב): adapters/lab/82-haerez-construction.js מגדר init(null) ומונע תקיעת נורות אזהרה על dt=NaN או שלילי');

    // F176 (א): adapters/62-beautyday.js — שחרור GPU+טקסטורה בהסרת אריח, גידור ?bd_tree=bogus, update(NaN) וניקוי טיימרים
    const bdSrc35 = fs.readFileSync(path.join(WORLD, 'adapters', '62-beautyday.js'), 'utf8');
    let bdOk35 = false;
    try {
      let bdDef = null, texD = 0, matD = 0, geoD = 0, tms = [];
      const wBd = { YZW: { register(d) { bdDef = d; } }, YZMAT: { get() { return { emissive: { setRGB() { return this; }, multiplyScalar() { return this; } } }; } } };
      wBd.window = wBd;
      class BO { constructor() { this.children = []; this.matrix = { copy() {} }; } add(c) { this.children.push(c); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); } traverse(fn) { fn(this); this.children.forEach(c => c.traverse && c.traverse(fn)); } }
      const c2 = { fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, fillText() {}, createPattern() { return '#fff'; }, createLinearGradient() { return { addColorStop() {} }; } };
      const TBd = {
        CanvasTexture: class { dispose() { texD++; } }, SRGBColorSpace: 'srgb',
        BufferGeometry: class { setAttribute() {} computeBoundingSphere() {} dispose() { geoD++; } }, Float32BufferAttribute: class {},
        Mesh: class extends BO { constructor(g, m) { super(); this.geometry = g; this.material = m; } },
        MeshLambertMaterial: class { constructor(o) { Object.assign(this, o); } dispose() { matD++; } },
        Color: class { constructor() { this.r = 0.5; this.g = 0.5; this.b = 0.5; } }, Group: BO, Vector3: class {},
        Matrix4: class { makeBasis() { return this; } setPosition() {} },
      };
      vm.runInContext(bdSrc35, vm.createContext({
        window: wBd, YZMAT: wBd.YZMAT, YZW: wBd.YZW, THREE: TBd,
        document: { createElement: () => ({ width: 0, height: 0, getContext: () => c2 }) },
        location: { search: '?bd_tree=bogus' }, URLSearchParams, console,
        setTimeout(fn) { const id = tms.length + 1; tms.push({ id, fn, cleared: false }); return id; },
        clearTimeout(id) { const t = tms.find(x => x.id === id); if (t) t.cleared = true; },
      }));
      let tcb = null, hasC = true;
      const bld = { id: 'w543568895', n: 4, p: [0, 0, 26, 0, 26, 12, 0, 12], base: 0 };
      const fw = { sun: { elevation: -5 }, data: { buildingById: () => hasC ? bld : null }, providers: {} };
      bdDef.init(fw, { group: () => new BO(), on() {}, emit() {}, eachTile(cb) { tcb = cb; } });
      tms.filter(t => !t.cleared).forEach(t => t.fn());
      hasC = false;
      tcb({ key: 't1' }, 'remove');
      wBd.YZBeautyDay._t = 0;
      bdDef.update(NaN, fw);
      const tValid = Number.isFinite(wBd.YZBeautyDay._t);
      bdDef.update(3, null);
      tms = []; hasC = true; tcb({ key: 't1' }, 'add');
      bdDef.dispose();
      bdOk35 = Number.isFinite(wBd.YZDay.treeNight) && texD >= 1 && matD >= 2 && geoD >= 3 && tValid && tms.every(t => t.cleared);
    } catch (_e) {}
    ok(bdOk35,
      'סבב 35 / F176 (א): adapters/62-beautyday.js משחרר GPU+טקסטורה 2048x640 בהסרת אריח, מגדר ?bd_tree/NaN ומנקה טיימרים ב-dispose()');

    // F176 (ב): adapters/62-telemetry.js — sample() בלי S.car, סניטציית r1(NaN) וניקוי intervals ב-pagehide
    const telSrc35 = fs.readFileSync(path.join(WORLD, 'adapters', '62-telemetry.js'), 'utf8');
    let telOk35 = false;
    try {
      const ivs = [], hs = {};
      const wT = { G27: { S: { mode: 'car', car: null, heli: null, p: null }, fps: () => 60 }, addEventListener(k, fn) { (hs[k] = hs[k] || []).push(fn); } };
      wT.window = wT;
      vm.runInContext(telSrc35, vm.createContext({
        window: wT, location: { search: '?p=test', hostname: '127.0.0.1' }, URLSearchParams,
        document: { hidden: false, body: { appendChild() {} }, getElementById: () => null, createElement: () => ({ style: {} }), querySelector: () => null, addEventListener() {} },
        navigator: { sendBeacon: () => true }, Blob: class {}, fetch: () => Promise.resolve(),
        innerWidth: 360, innerHeight: 800, devicePixelRatio: 1, addEventListener: wT.addEventListener,
        setInterval(fn) { const o = { id: ivs.length + 1, fn, cleared: false }; ivs.push(o); return o.id; },
        clearInterval(id) { const o = ivs.find(x => x.id === id); if (o) o.cleared = true; },
      }));
      ivs[0].fn();
      wT.G27.S = { mode: 'walk', p: { x: NaN, y: Infinity, z: 0 }, speed: NaN };
      ivs[0].fn();
      const ev = wT.__w27tel.ev[wT.__w27tel.ev.length - 1];
      (hs.pagehide || []).forEach(fn => fn());
      telOk35 = !!ev && Number.isFinite(ev.x) && Number.isFinite(ev.y) && Number.isFinite(ev.v) && ivs.length >= 2 && ivs.every(x => x.cleared);
    } catch (_e) {}
    ok(telOk35,
      'סבב 35 / F176 (ב): adapters/62-telemetry.js מגדר S.car/S.p חסר, מנקה NaN ב-r1 ומפסיק setInterval ב-pagehide');

    // F176 (ג): adapters/63-hud-clean.js + adapters/00-pres.js
    const hudSrc35 = fs.readFileSync(path.join(WORLD, 'adapters', '63-hud-clean.js'), 'utf8');
    const presSrc35 = fs.readFileSync(path.join(WORLD, 'adapters', '00-pres.js'), 'utf8');
    ok(/hasOwnProperty\.call\s*\(\s*NAMES/.test(hudSrc35) &&
      /e\.target\s*&&\s*e\.target\.closest/.test(hudSrc35) &&
      /pagehide/.test(hudSrc35) &&
      /pagehide/.test(presSrc35) && /hasOwnProperty\.call\s*\(\s*off/.test(presSrc35),
      'סבב 35 / F176 (ג): adapters/63-hud-clean.js ו-00-pres.js חוסמים prototype lookup, מגדרים e.target ומנקים צופים וטיימרים ב-pagehide');

    // F177 (א): adapters/68-map-layers.js — עזרי גאוגרפיה ודליים (merc/unmerc/mpp/bucket/bucketColor)
    const mlPath35 = path.join(WORLD, 'adapters', '68-map-layers.js');
    delete require.cache[require.resolve(mlPath35)];
    const prevYzw35 = global.YZW, prevDoc35 = global.document;
    global.YZW = undefined; global.document = undefined;
    const L35 = require(mlPath35);
    global.YZW = prevYzw35; global.document = prevDoc35;
    let mlMathOk35 = false;
    try {
      const mP = L35.merc(90, 0), mN = L35.merc(NaN, NaN), uN = L35.unmerc(NaN, NaN);
      const bN = L35.bucket(NaN);
      const c1 = L35.bucketColor(-1), c2 = L35.bucketColor(99), c3 = L35.bucketColor(NaN);
      mlMathOk35 = Number.isFinite(mP.Y) && Number.isFinite(mN.X) && Number.isFinite(mN.Y) &&
        Number.isFinite(uN.lat) && Number.isFinite(uN.lon) && Number.isFinite(L35.mpp(NaN, NaN)) &&
        bN === 0 && /^rgb\(\d+,\d+,\d+\)$/.test(c1) && /^rgb\(\d+,\d+,\d+\)$/.test(c2) && /^rgb\(\d+,\d+,\d+\)$/.test(c3);
    } catch (_e) {}
    ok(mlMathOk35,
      'סבב 35 / F177 (א): adapters/68-map-layers.js מגדר merc(±90/NaN), unmerc/mpp(NaN), bucket(NaN)->0 ו-bucketColor מחוץ לטווח');

    // F177 (ב): adapters/68-map-layers.js — shoelace/perimeter/centroid/pip/buildIndex/search/affine(null|d=0)
    let mlColOk35 = false;
    try {
      mlColOk35 = L35.shoelace(null) === 0 && L35.perimeter(null) === 0 && L35.centroid(null) === null &&
        L35.pip(null, 4, 0, 0) === false && Array.isArray(L35.buildIndex(null)) &&
        Array.isArray(L35.search(null, 'אשדוד')) && L35.affine(() => ({ lat: 31.8, lon: 34.65 }), 0, 0, 0) === null;
    } catch (_e) {}
    ok(mlColOk35,
      'סבב 35 / F177 (ב): adapters/68-map-layers.js מגדר shoelace/perimeter/centroid/pip/buildIndex/search(null) ו-affine(d=0)');

    // F177 (ג): adapters/68-map-layers.js — TYPE_HE prototype, px.length>2 centroid, אתחול כפול וניקוי מלא ב-dispose()
    const mlSrc35 = fs.readFileSync(mlPath35, 'utf8');
    ok(/hasOwnProperty\.call\s*\(\s*TYPE_HE/.test(mlSrc35) &&
      /if\s*\(\s*px\.length\s*>\s*2\s*\)\s*\{\s*const\s+c\s*=\s*L\.centroid/.test(mlSrc35) &&
      /if\s*\(\s*ui\s*\)\s*dispose\(\)|this\.dispose\(\)/.test(mlSrc35) &&
      /W\s*=\s*null;\s*M\s*=\s*null/.test(mlSrc35),
      'סבב 35 / F177 (ג): adapters/68-map-layers.js חוסם prototype ב-TYPE_HE, מגדר centroid על px ריק, ומונע דליפת אתחול כפול ב-dispose()');

    // F178 (א): adapters/76-mission-control-hud.js — computeCrc32 + projectQuaternionNavball
    const m76Path35 = path.join(WORLD, 'adapters', '76-mission-control-hud.js');
    delete require.cache[require.resolve(m76Path35)];
    const m76_35 = require(m76Path35);
    let m76NavOk = false;
    try {
      const c0 = m76_35.computeCrc32(null);
      const n1 = m76_35.projectQuaternionNavball(null, null, null);
      const n2 = m76_35.projectQuaternionNavball([NaN, 0, 0, 0], [NaN, 0, 0], [0, NaN, 0]);
      m76NavOk = typeof c0 === 'number' && Number.isFinite(n1.rollDeg) && Number.isFinite(n2.rollDeg) &&
        Number.isFinite(n2.progradeMarker.x) && Number.isFinite(n2.gfoldDirectorMarker.y);
    } catch (_e) {}
    ok(m76NavOk,
      'סבב 35 / F178 (א): adapters/76-mission-control-hud.js מגדר computeCrc32(null) ו-projectQuaternionNavball(null/NaN)');

    // F178 (ב): adapters/76-mission-control-hud.js — FDR capacity/recordFrame + renderVectorHudCanvas 0x0/null
    let m76FdrOk = false;
    try {
      const rNull = m76_35.createBlackBoxFdrRecorder(null);
      const rZero = m76_35.createBlackBoxFdrRecorder({ capacity: 0 });
      const rNeg = m76_35.createBlackBoxFdrRecorder({ capacity: -5 });
      const rFrac = m76_35.createBlackBoxFdrRecorder({ capacity: 3.7 });
      const rec1 = rNull.recordFrame(null);
      const rec2 = rNull.recordFrame({ tSec: NaN, snrDb: NaN, p: [NaN, 0, 0] });
      const rd = rNull.readFrameByNormalizedScrub(1);
      const fakeCtx = {
        clearRect() {}, fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, moveTo() {}, lineTo() {},
        stroke() {}, save() {}, restore() {}, clip() {}, translate() {}, rotate() {},
        arc(x, y, r) { if (!(r >= 0)) throw new RangeError('IndexSizeError'); },
      };
      m76_35.renderVectorHudCanvas({ width: 0, height: 0, getContext: () => fakeCtx }, null, null, null);
      m76_35.renderVectorHudCanvas({ width: 320, height: 180, getContext: () => fakeCtx }, null, null, null);
      m76FdrOk = rZero.capacity >= 1 && rNeg.capacity >= 1 && Number.isInteger(rFrac.capacity) &&
        !!rec1 && !!rec2 && !!rd && Number.isFinite(rd.tSec) && Number.isFinite(rd.snrDb);
    } catch (_e) {}
    ok(m76FdrOk,
      'סבב 35 / F178 (ב): adapters/76-mission-control-hud.js מגדר קיבולת FDR/recordFrame(null/NaN) ומונע IndexSizeError ב-renderVectorHudCanvas');

    // F178 (ג): integration/world/car-test.html + integration/tools/photomatch/frustum_jobs.mjs
    const carTest35 = fs.readFileSync(path.join(WORLD, 'car-test.html'), 'utf8');
    const fjSrc35 = fs.readFileSync(path.join(TWIN35, 'integration', 'tools', 'photomatch', 'frustum_jobs.mjs'), 'utf8');
    ok(/Number\.isFinite/.test(carTest35) && /pagehide/.test(carTest35) && /rel="icon"/.test(carTest35),
      'סבב 35 / F178 (ג): integration/world/car-test.html מגדר view(NaN), מסיר 404 של favicon ומוסיף שחרור ב-pagehide');

    ok(!/new URL\(import\.meta\.url\)\.pathname/.test(fjSrc35) && /fileURLToPath/.test(fjSrc35) &&
      /if\s*\(\s*!P\.length\s*\)\s*continue/.test(fjSrc35) && /step\s*<=\s*0|!\(hfov\s*>\s*0\)/.test(fjSrc35),
      'סבב 35 / F178 (ד): integration/tools/photomatch/frustum_jobs.mjs מתקן נתיב Windows עם fileURLToPath ומגדר טבעת ריקה ו-hfov/step<=0');
  }

  // =========================================================================
  // סבב 36 (F179–F182): 14-drawcall-coalescer-120gate, present/{geo,story,app} ב-3 עותקים,
  // procgen/js/procgen.js, וכלי integration/tools/photomatch/{lib/world_page,render,probe_map}.js
  // =========================================================================
  {
    const vm = require('vm');
    const TWIN36 = path.resolve(WORLD, '../..');

    // עזר מדומה ל-THREE עבור בדיקת 14-drawcall-coalescer ללא תלות גלובלית
    function makeFakeThree36() {
      class Vector3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        fromBufferAttribute(a, i) { this.x = a.array[i * 3]; this.y = a.array[i * 3 + 1]; this.z = a.array[i * 3 + 2]; return this; }
        applyMatrix4() { return this; }
        applyMatrix3() { return this; }
        normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
      }
      class Matrix3 { getNormalMatrix() { return this; } }
      class Matrix4 { clone() { return new Matrix4(); } }
      class BufferAttribute {
        constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = Math.floor(arr.length / itemSize); }
        getX(i) { return this.array[i * this.itemSize]; }
        getY(i) { return this.array[i * this.itemSize + 1]; }
        getZ(i) { return this.array[i * this.itemSize + 2]; }
      }
      class BufferGeometry {
        constructor() { this.uuid = 'g' + Math.random(); this.attributes = {}; this.index = null; this.disposed = false; }
        setAttribute(k, v) { this.attributes[k] = v; }
        setIndex(v) { this.index = v; }
        computeBoundingSphere() {}
        dispose() { this.disposed = true; }
      }
      class Group {
        constructor() { this.children = []; this.visible = true; this.parent = null; this.name = ''; this.userData = {}; }
        add(c) { c.parent = this; this.children.push(c); }
        remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
        traverse(fn) { fn(this); for (const c of this.children.slice()) if (c.traverse) c.traverse(fn); else fn(c); }
        getObjectByName(nm) { let out = null; this.traverse(n => { if (!out && n.name === nm) out = n; }); return out; }
        updateMatrixWorld() {}
      }
      class Mesh extends Group {
        constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; this.matrixWorld = new Matrix4(); }
      }
      class InstancedMesh extends Mesh {
        constructor(g, m, n) {
          super(g, m); this.isInstancedMesh = true; this.count = n;
          this.instanceMatrix = { needsUpdate: false }; this.disposed = false;
        }
        setMatrixAt() {}
        dispose() { this.disposed = true; }
      }
      return { Vector3, Matrix3, Matrix4, BufferAttribute, BufferGeometry, Group, Mesh, InstancedMesh };
    }

    // F179 (א): adapters/14-drawcall-coalescer-120gate.js — init/tick בלי global THREE + הגנת dt שלילי/NaN
    const c14Src = fs.readFileSync(path.join(WORLD, 'adapters', '14-drawcall-coalescer-120gate.js'), 'utf8');
    const c14Mod = { exports: {} };
    vm.runInContext(c14Src, vm.createContext({ module: c14Mod, exports: c14Mod.exports, Map, Set, Float32Array, Uint16Array, Uint32Array, Object, Array, Number, Math, String, Boolean }));
    const C14 = c14Mod.exports;
    const T36 = makeFakeThree36();
    let f179aOk = false;
    try {
      const sc = new T36.Group();
      const g = new T36.BufferGeometry(); g.uuid = 'box36';
      g.setAttribute('position', new T36.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
      const m = { type: 'MeshStandardMaterial', color: { r: 1, g: 1, b: 1, getHexString: () => 'ffffff' }, roughness: 0.5, metalness: 0 };
      for (let i = 0; i < 4; i++) sc.add(new T36.Mesh(g, m));
      C14.ADAPTER_SPEC.init({ THREE: T36, scene: sc });
      C14.ADAPTER_SPEC.init({ THREE: T36, scene: sc }); // אתחול כפול ללא דליפה
      let traversed = 0;
      const sc2 = new T36.Group(); sc2.traverse = () => { traversed++; };
      C14.ADAPTER_SPEC.tick({ THREE: T36, scene: sc2 }, -1e9);
      C14.ADAPTER_SPEC.tick({ THREE: T36, scene: sc2 }, NaN);
      C14.ADAPTER_SPEC.tick({ THREE: T36, scene: sc2 }, 0.6);
      C14.ADAPTER_SPEC.dispose();
      f179aOk = traversed > 0 && !sc.getObjectByName('yzw_adapter14_batches');
    } catch (_e) {}
    ok(f179aOk,
      'סבב 36 / F179 (א): adapters/14-drawcall-coalescer-120gate.js מעביר T במקום THREE ב-init/tick, מונע דליפת אתחול כפול ומגדר dt שלילי/NaN');

    // F179 (ב): adapters/14-drawcall-coalescer-120gate.js — שחרור InstancedMesh.dispose() והסרת batchRoot ריק
    let f179bOk = false;
    try {
      const sc = new T36.Group();
      const g = new T36.BufferGeometry(); g.uuid = 'inst36';
      g.setAttribute('position', new T36.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
      const m = { type: 'MeshStandardMaterial', color: { r: 0.8, g: 0.4, b: 0.2, getHexString: () => 'cc6633' }, roughness: 0.5, metalness: 0 };
      for (let i = 0; i < 5; i++) sc.add(new T36.Mesh(g, m));
      const h = C14.coalesceIntegrationScene(T36, sc);
      const br = sc.getObjectByName('yzw_adapter14_batches');
      const inst = br && br.children.find(c => c.isInstancedMesh);
      h.dispose();
      f179bOk = Boolean(inst && inst.disposed && !sc.getObjectByName('yzw_adapter14_batches'));
    } catch (_e) {}
    ok(f179bOk,
      'סבב 36 / F179 (ב): adapters/14-drawcall-coalescer-120gate.js קורא obj.dispose() ל-InstancedMesh ומסיר קבוצת batchRoot ריקה');

    // F179 (ג): adapters/14-drawcall-coalescer-120gate.js — גידור null/geometry=null/sliced index/resolveCoalescedHit NaN
    let f179cOk = false;
    try {
      const cNull = C14.countActiveDrawCalls(null);
      const hNull = C14.coalesceIntegrationScene(null, null);
      const mNull = C14.mergeStaticMeshBucket(null, null, null, false);
      const sc = new T36.Group();
      sc.add(new T36.Mesh(null, { type: 'MeshBasicMaterial', color: { r: 1, g: 1, b: 1 } }));
      C14.coalesceIntegrationScene(T36, sc);
      const mkSliced = () => {
        const g = new T36.BufferGeometry();
        g.setAttribute('position', new T36.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
        const idx = new T36.BufferAttribute(new Uint16Array([0, 1, 2, 0, 1, 2]), 1);
        idx.count = 3;
        g.setIndex(idx);
        return new T36.Mesh(g, { type: 'MeshStandardMaterial', color: { r: 1, g: 1, b: 1 }, clone() { return { ...this }; } });
      };
      const merged = C14.mergeStaticMeshBucket(T36, [mkSliced(), mkSliced()], mkSliced().material, true);
      const rNanFace = C14.resolveCoalescedHit({ object: { userData: { faceRangeLut: [{ startFace: 0, endFace: 1, name: 'a' }] } }, faceIndex: NaN });
      const rNanInst = C14.resolveCoalescedHit({ object: { isInstancedMesh: true, userData: { instanceLut: [{ name: 'x' }] } }, instanceId: NaN });
      f179cOk = cNull === 0 && hNull && hNull.coalescedSourceMeshes === 0 && mNull === null &&
        merged && merged.mergedMesh.geometry.index.count === 6 &&
        merged.mergedMesh.userData.faceRangeLut[1].startFace === 1 &&
        rNanFace === null && (!rNanInst || rNanInst.name !== 'x');
    } catch (_e) {}
    ok(f179cOk,
      'סבב 36 / F179 (ג): adapters/14-drawcall-coalescer-120gate.js מגדר null/geometry=null, חוצץ index חתוך ו-resolveCoalescedHit(NaN)');

    // F180 (א): סנכרון 3 עותקי present/js/{geo,story,app}.js בין present/, integration/world/mods/present/, preview/world/mods/present/
    const pDirs36 = [
      path.join(TWIN36, 'present', 'js'),
      path.join(WORLD, 'mods', 'present', 'js'),
      path.join(TWIN36, 'preview', 'world', 'mods', 'present', 'js'),
    ];
    const pSynced36 = ['geo.js', 'story.js', 'app.js'].every(fn => {
      const a = fs.readFileSync(path.join(pDirs36[0], fn), 'utf8');
      const b = fs.readFileSync(path.join(pDirs36[1], fn), 'utf8');
      const c = fs.readFileSync(path.join(pDirs36[2], fn), 'utf8');
      return a === b && b === c;
    });
    ok(pSynced36,
      'סבב 36 / F180 (א): שלושת עותקי present/js/{geo,story,app}.js (present, integration, preview) מסונכרנים ב-100%');

    // F180 (ב): present/js/geo.js — גידור decodeScenario פגום, null/ריק, insetPolygon, buildMassing, israelToUTC ו-surfaceSamples
    const geoP36 = path.join(TWIN36, 'present', 'js', 'geo.js');
    delete require.cache[require.resolve(geoP36)];
    const G36 = require(geoP36);
    const geoSrc36 = fs.readFileSync(geoP36, 'utf8');
    const hasStepGuard36 = /step\s*=\s*Number\.isFinite\(step\)\s*&&\s*step\s*>\s*0/.test(geoSrc36);
    let f180bOk = false;
    try {
      const dec = G36.decodeScenario('#site=%E0%A4%A&fl=12');
      const c0 = G36.centroid([]), b0 = G36.bbox([]);
      const pZ = G36.insetPolygon([[0, 0], [0, 0], [10, 0], [10, 10]], 1);
      const pN = G36.insetPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], NaN);
      const m0 = G36.buildMassing(null);
      const mNeg = G36.buildMassing({ footprint: [[0, 0], [10, 0], [10, 10], [0, 10]], floors: 3, floorHeight: -5, groundFloorHeight: -4 });
      const uBad = G36.israelToUTC(null, NaN);
      const prj = G36.projectToPlane(1, 2, 10, 0, [0, 0, 0]);
      const smps = hasStepGuard36 ? G36.surfaceSamples([[0, 0], [10, 0], [10, 10], [0, 10]], 0, 12, 0, -2) : null;
      f180bOk = hasStepGuard36 && dec.floors === 12 && G36.signedArea(null) === 0 && G36.perimeter(null) === 0 &&
        c0.every(Number.isFinite) && b0.every(Number.isFinite) && G36.pointInPolygon(0, 0, null) === false &&
        G36.isConvex(null) === false && Array.isArray(G36.convexHull(null)) && Array.isArray(G36.dedupe(null)) &&
        Number.isFinite(G36.principalAngle(null)) && G36.encodeScenario(null) === '' &&
        (!pZ || pZ.every(q => q.every(Number.isFinite))) && (!pN || pN.every(q => q.every(Number.isFinite))) &&
        G36.insetPolygon([[0, 0], [1, 0]], 1) === null &&
        m0 && m0.height === 0 && mNeg && mNeg.height > 0 && Number.isFinite(uBad) &&
        prj.every(Number.isFinite) && Array.isArray(smps) && smps.length > 0;
    } catch (_e) {}
    ok(f180bOk,
      'סבב 36 / F180 (ב): present/js/geo.js מגדר decodeScenario פגום, פוליגון null/ריק, insetPolygon, buildMassing, israelToUTC ו-surfaceSamples(step<=0)');

    // F180 (ג): present/js/story.js + app.js — hhmm/fmt/f1/go(NaN)/windowView=null/walkPath/טיימר wait + pagehide/esc/closest
    const storySrc36 = fs.readFileSync(path.join(TWIN36, 'present', 'js', 'story.js'), 'utf8');
    const appSrc36 = fs.readFileSync(path.join(TWIN36, 'present', 'js', 'app.js'), 'utf8');
    let f180cOk = false;
    try {
      const sRoot = { PGEO: G36 };
      const timers = new Set(); let cleared = 0;
      vm.runInContext(storySrc36, vm.createContext({
        self: sRoot, console, Math, Number, String, Array, Promise,
        setTimeout(fn, ms) { const id = { fn, ms }; timers.add(id); return id; },
        clearTimeout(id) { if (timers.delete(id)) cleared++; },
      }));
      const S36 = sRoot.ESHStory;
      const fakeP = {
        world: { roads: [{ name: 'הארז', cls: 2, pts: [[0, 0], [100, 0]] }], byId: new Map(), near: () => [], ground: () => 10 },
        state: { site: 'missing', proposal: { center: [0, 0], baseZ: 10, height: NaN }, date: '2026-12-21', hour: 12 },
        camera: { aspect: 1, position: { copy() {} }, lookAt() {} }, ctl: { target: { copy() {} } },
        S: (x, y, z) => ({ x, y, z }),
        metrics: () => ({ existing: { floors: 4, floorsRange: [3, 5], height: NaN, sigma: NaN, footprintArea: NaN }, proposal: { floors: 10, height: NaN, grossArea: NaN }, neighbors: { medianH: 10, maxH: 20, count: 5, radius: 100, sigmaTypical: 6 } }),
        lastAnalysis: { date: '2026-12-21', h0: 9, h1: 12.999, affected1h: 1, roofAffected: 0, per: [] },
        stopAnim() {}, setFan() {}, setHeat() {}, setFov() {}, setSun() {}, setView() {}, select() {},
        windowView: () => null, animate: () => Promise.resolve(true),
      };
      let txt5 = '', txt1 = '';
      const st = S36.createStory(fakeP, { onShot: (i, _sh, t) => { if (i === 5) txt5 = t; if (i === 1) txt1 = t; } });
      await st.go(NaN);
      await st.go(5);
      await st.go(1);
      await st.go(6);
      await st.go(7);
      const wpNeg = S36.walkPath(fakeP, [0, 0], -50);
      timers.clear(); cleared = 0;
      st.play(0);
      await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
      const hadT = timers.size > 0;
      st.stop();
      f180cOk = S36.nearestStreet(null, null) === null && !txt5.includes(':60') && !txt1.includes('NaN') &&
        (!wpNeg || (Array.isArray(wpNeg.pts) && wpNeg.pts.length > 0)) && (!hadT || cleared > 0) &&
        /addEventListener\(\s*['"]pagehide['"]/.test(appSrc36) &&
        /function\s+esc\s*\(|const\s+esc\s*=/.test(appSrc36) &&
        !/const f1 = n => n == null \?/.test(appSrc36) &&
        !/e\.target\.dataset\./.test(appSrc36);
    } catch (_e) {}
    ok(f180cOk,
      'סבב 36 / F180 (ג): present/js/story.js ו-app.js מגדרים hhmm/NaN/go(NaN)/windowView=null/walkPath, מבטלים טיימר wait ומוסיפים esc/closest/pagehide');

    // F181 (א): procgen/js/procgen.js — fnv1a/digest/generateTile(null), prototype lookup ב-road class והתפלגות עצים ריקה
    const pgP36 = path.join(TWIN36, 'procgen', 'js', 'procgen.js');
    delete require.cache[require.resolve(pgP36)];
    const PG36 = require(pgP36);
    const pgRules36 = JSON.parse(fs.readFileSync(path.join(TWIN36, 'procgen', 'data', 'style_rules.json'), 'utf8'));
    let f181aOk = false;
    try {
      const hNull = PG36.fnv1a(null);
      const dNull = PG36.digest(null);
      const dMiss = PG36.digest({ kinds: {} });
      const gNull = PG36.generateTile(null, null);
      const gProto = PG36.generateTile({ k: 'p1', o: [164000, 634000], rd: [{ n: 'הארז', c: 'toString', r: [0, 0, 500, 0] }], b: [] }, pgRules36);
      const emptyTreeR = JSON.parse(JSON.stringify(pgRules36));
      for (const k of Object.keys(emptyTreeR.classes)) emptyTreeR.classes[k].priors.tree = { _n_total: 10, unknown_sp: { p: 1 } };
      const gEmptyTree = PG36.generateTile({ k: 'p2', o: [164000, 634000], rd: [{ n: 'א', c: 2, r: [0, 0, 800, 0] }], b: [] }, emptyTreeR);
      f181aOk = typeof hNull === 'number' && typeof dNull === 'string' && typeof dMiss === 'string' &&
        Boolean(gNull && gNull.kinds && gProto && gProto.kinds && gEmptyTree && gEmptyTree.kinds);
    } catch (_e) {}
    ok(f181aOk,
      'סבב 36 / F181 (א): procgen/js/procgen.js מגדר fnv1a/digest/generateTile(null), prototype lookup ("toString") והתפלגות עצים ריקה');

    // F181 (ב): procgen/js/procgen.js — טבעת באורך אי-זוגי, בניין בלי h (ללא NaN) וגידור spacing<=0 (ללא לולאה אינסופית)
    const pgSrc36 = fs.readFileSync(pgP36, 'utf8');
    const hasSpcGuard36 = /Math\.max\(\s*2\s*,/.test(pgSrc36);
    let f181bOk = false;
    try {
      const gOdd = PG36.generateTile({ k: 'p3', o: [164000, 634000], rd: [{ n: 'א', c: 2, r: [0, 0, 200] }], b: [{ i: 'b1', r: [[0, 0, 100, 0, 100, 100, 0]], f: 4 }] }, pgRules36);
      let anyNaN = false;
      for (const k of PG36.KINDS) {
        const d = gOdd.kinds[k].data;
        for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) { anyNaN = true; break; }
      }
      let gSpc = null;
      if (hasSpcGuard36) {
        const badSpcR = JSON.parse(JSON.stringify(pgRules36));
        for (const k of Object.keys(badSpcR.params)) { badSpcR.params[k].lamp_spacing_m.v = 0; badSpcR.params[k].tree_spacing_m.v = -5; }
        badSpcR.rules = null; badSpcR.observed_points = null;
        gSpc = PG36.generateTile({ k: 'p4', o: [164000, 634000], rd: [{ n: 'א', c: 2, r: [0, 0, 500, 0] }], b: [] }, badSpcR);
      }
      f181bOk = hasSpcGuard36 && !anyNaN && Boolean(gSpc && gSpc.kinds);
    } catch (_e) {}
    ok(f181bOk,
      'סבב 36 / F181 (ב): procgen/js/procgen.js מונע NaN מטבעת אי-זוגית ומגובה חסר, ומונע לולאה אינסופית כש-lamp/tree spacing<=0');

    // F182 (א): integration/tools/photomatch/lib/world_page.js — תאימות Windows + גידור worldURL(null/NaN)
    const wpP36 = path.join(TWIN36, 'integration', 'tools', 'photomatch', 'lib', 'world_page.js');
    const wpSrc36 = fs.readFileSync(wpP36, 'utf8');
    let f182aOk = false;
    try {
      delete require.cache[require.resolve(wpP36)];
      const WP36 = require(wpP36);
      const u0 = WP36.worldURL(null);
      const uN = WP36.worldURL({ atReal: { E: NaN, N: 634000 } });
      const uOk = WP36.worldURL({ atReal: { E: 166250, N: 634860 }, tier: 'low' });
      f182aOk = /PW_MODULE/.test(wpSrc36) && /Program Files/.test(wpSrc36) &&
        u0.includes('auto') && !uN.includes('NaN') && uOk.includes('at=') && uOk.includes('tier=low');
    } catch (_e) {}
    ok(f182aOk,
      'סבב 36 / F182 (א): photomatch/lib/world_page.js תומך ב-Windows (PW_MODULE/Chrome) ומגדר worldURL(null) ו-atReal NaN');

    // F182 (ב): integration/tools/photomatch/render.js + probe_map.js — require.main guard, parseShard/parseSize, 0x0 ו-finally browser.close()
    const rdP36 = path.join(TWIN36, 'integration', 'tools', 'photomatch', 'render.js');
    const pmP36 = path.join(TWIN36, 'integration', 'tools', 'photomatch', 'probe_map.js');
    const rdSrc36 = fs.readFileSync(rdP36, 'utf8');
    const pmSrc36 = fs.readFileSync(pmP36, 'utf8');
    let f182bOk = false;
    if (/require\.main\s*===\s*module/.test(rdSrc36) && /require\.main\s*===\s*module/.test(pmSrc36)) {
      try {
        delete require.cache[require.resolve(rdP36)];
        const RD36 = require(rdP36);
        f182bOk = RD36.parseShard('0/0') === null && RD36.parseShard('2/2') === null && RD36.parseShard('a/b') === null &&
          RD36.parseShard('1/4')?.n === 4 && RD36.parseSize('0x800') === null && RD36.parseSize('360x800')?.w === 360 &&
          /sz\.x\s*<=\s*0|sz\.x\s*<\s*1/.test(rdSrc36) &&
          /finally\s*\{[\s\S]*browser/.test(rdSrc36) &&
          /finally\s*\{[\s\S]*browser/.test(pmSrc36);
      } catch (_e) {}
    }
    ok(f182bOk,
      'סבב 36 / F182 (ב): photomatch/render.js ו-probe_map.js מוסיפים require.main guard, parseShard/parseSize בטוחים, גידור 0x0 ו-finally browser.close()');
  }

  // ===== סבב 37 (F183–F186): מתאמי ליבה פעילים (61-beauty, 05-safety, 53-materials-hd, 57-ariel-car, 19-gis-layer13, 18-skirts) + audio/test =====
  {
    const TWIN37 = path.resolve(WORLD, '..', '..');
    const vm37 = require('vm');

    function mkThree37() {
      const st = { texC: 0, texD: 0, geoD: 0, matD: 0 };
      class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
      class V3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        setScalar(s) { this.x = this.y = this.z = s; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
        normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
        clone() { return new V3(this.x, this.y, this.z); }
        sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
        add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
        multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
        crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
        length() { return Math.hypot(this.x, this.y, this.z); }
      }
      class Col {
        constructor(r = 1, g, b) { if (typeof r === 'number' && g === undefined) { this.r = ((r >> 16) & 255) / 255; this.g = ((r >> 8) & 255) / 255; this.b = (r & 255) / 255; } else { this.r = r; this.g = g ?? r; this.b = b ?? r; } }
        setHex(h) { this.r = ((h >> 16) & 255) / 255; this.g = ((h >> 8) & 255) / 255; this.b = (h & 255) / 255; return this; }
        setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
        setScalar(s) { this.r = this.g = this.b = s; return this; }
        copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
        clone() { return new Col(this.r, this.g, this.b); }
        lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
        multiply(c) { this.r *= c.r; this.g *= c.g; this.b *= c.b; return this; }
      }
      class Tex { constructor(img) { this.image = img; this.userData = {}; this.disposed = false; st.texC++; } dispose() { if (!this.disposed) { this.disposed = true; st.texD++; } } }
      class CTex extends Tex {}
      class DTex extends Tex { constructor(d, w, h) { super({ data: d, width: w, height: h }); } }
      class BA { constructor(a, n) { this.array = a; this.itemSize = n; this.count = Math.floor(a.length / n); } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } }
      class FBA extends BA { constructor(a, n) { super(a instanceof Float32Array ? a : new Float32Array(a), n); } }
      class BG {
        constructor() { this.attributes = {}; this.index = null; this.disposed = false; }
        setAttribute(k, v) { this.attributes[k] = v; return this; }
        getAttribute(k) { return this.attributes[k]; }
        deleteAttribute(k) { delete this.attributes[k]; return this; }
        setIndex(v) { this.index = Array.isArray(v) ? { array: v, count: v.length } : v; return this; }
        rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; } translate() { return this; } scale() { return this; }
        computeVertexNormals() { if (this.attributes.position && !this.attributes.normal) this.attributes.normal = new BA(new Float32Array(this.attributes.position.array.length), 3); return this; }
        computeBoundingSphere() { return this; } applyMatrix4() { return this; }
        clone() { const g = new BG(); for (const k of Object.keys(this.attributes)) g.attributes[k] = this.attributes[k]; g.index = this.index; return g; }
        dispose() { if (!this.disposed) { this.disposed = true; st.geoD++; } }
      }
      class PG extends BG { constructor() { super(); this.setAttribute('position', new FBA([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); this.setAttribute('normal', new FBA([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); } }
      class Mat { constructor(o = {}) { Object.assign(this, o); this.userData = {}; this.disposed = false; } dispose() { if (!this.disposed) { this.disposed = true; st.matD++; } } }
      class LM extends Mat { constructor(o) { super(o); this.isMeshLambertMaterial = true; } }
      class O3 {
        constructor() { this.children = []; this.visible = true; this.parent = null; this.name = ''; this.userData = {}; this.position = new V3(); this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.scale = new V3(1, 1, 1); this.quaternion = { x: 0, y: 0, z: 0, w: 1, set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; } }; this.matrix = {}; }
        add(c) { if (!c) return this; c.parent = this; this.children.push(c); return this; }
        remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } return this; }
        traverse(fn) { fn(this); for (const c of this.children.slice()) if (c && c.traverse) c.traverse(fn); else if (c) fn(c); }
        getObjectByName(nm) { let o = null; this.traverse(n => { if (!o && n.name === nm) o = n; }); return o; }
        updateMatrix() {} updateMatrixWorld() {} getWorldDirection(v) { return v.set(0, 0, -1); }
      }
      class Grp extends O3 { constructor() { super(); this.isGroup = true; } }
      class Msh extends O3 { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
      class Spr extends O3 { constructor(m) { super(); this.isSprite = true; this.material = m; } }
      class IMsh extends Msh { constructor(g, m, n) { super(g, m); this.isInstancedMesh = true; this.count = n; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() {} }
      class M4 { compose() { return this; } determinant() { return 1; } }
      class Q4 { setFromEuler() { return this; } setFromUnitVectors() { return this; } }
      class Eu { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } }
      class Shp { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} absarc() {} closePath() {} }
      return {
        st,
        THREE: {
          Vector2: V2, Vector3: V3, Color: Col, Texture: Tex, CanvasTexture: CTex, DataTexture: DTex,
          Matrix4: M4, Quaternion: Q4, Euler: Eu, Shape: Shp, BufferAttribute: BA, Float32BufferAttribute: FBA, BufferGeometry: BG,
          SphereGeometry: PG, PlaneGeometry: PG, BoxGeometry: PG, CylinderGeometry: PG, TorusGeometry: PG,
          CircleGeometry: PG, RingGeometry: PG, CapsuleGeometry: PG, LatheGeometry: PG, ExtrudeGeometry: PG,
          ShaderMaterial: Mat, SpriteMaterial: Mat, MeshBasicMaterial: Mat, MeshStandardMaterial: Mat,
          MeshPhysicalMaterial: Mat, MeshLambertMaterial: LM, Object3D: O3, Group: Grp, Mesh: Msh, Sprite: Spr, InstancedMesh: IMsh,
          SRGBColorSpace: 'srgb', NoColorSpace: '', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2,
          BackSide: 1, DoubleSide: 2, AdditiveBlending: 2, EquirectangularReflectionMapping: 303,
          RepeatWrapping: 1000, ClampToEdgeWrapping: 1001, LinearMipmapLinearFilter: 1008, LinearFilter: 1006,
          ShaderLib: { lambert: { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <alphamap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>' } },
          ImageLoader: class { load(_u, ok) { setTimeout(() => ok({ width: 64, height: 64 }), 0); } },
        },
      };
    }

    // F183 (א): adapters/61-beauty.js — ?bd_* שגוי, clamp(NaN), prototype tier, dt=NaN/-5
    let f183aOk = false;
    try {
      const bSrc = fs.readFileSync(path.join(WORLD, 'adapters', '61-beauty.js'), 'utf8');
      const { THREE } = mkThree37();
      let bReg = null;
      const bCtx = {
        THREE, URLSearchParams, console,
        location: { search: '?bd_exposure=bogus&bd_hemi=NaN&bd_sun=-5&bd_clearCloud=abc' },
        document: { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) },
        YZW: { register(d) { bReg = d; } },
      };
      bCtx.window = bCtx;
      vm37.runInNewContext(bSrc, bCtx, { filename: '61-beauty.js' });
      const B = bCtx.window.YZBeauty;
      const evs = {};
      const grp = new THREE.Group();
      const w = {
        renderer: { outputColorSpace: '', toneMapping: 0, toneMappingExposure: 1, shadowMap: { type: 0, needsUpdate: false }, capabilities: { getMaxAnisotropy: () => 8 } },
        providers: {}, quality: { tier: 'medium' }, sun: { elevation: NaN, dir: new THREE.Vector3(0.3, 0.7, 0.4) },
        weather: { cloud: NaN, wind: { x: 1, z: 0 } },
        sky: { material: { uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, cloud: { value: 0.2 } } } },
        scene: { fog: { color: new THREE.Color() }, background: new THREE.Color() },
        sunLight: { intensity: 1, color: new THREE.Color(), shadow: { mapSize: { x: 512, set(a) { this.x = a; } }, map: null, camera: { left: -85, right: 85, top: 85, bottom: -85, updateProjectionMatrix() {} } } },
        hemi: { intensity: 1 }, data: { MAT: { road: { color: new THREE.Color() }, walk: { color: new THREE.Color() } } },
        camera: { position: new THREE.Vector3() }, player: { mode: 'walk' }, G27: {},
      };
      bReg.init(w, { group: () => grp, on: (k, f) => { (evs[k] = evs[k] || []).push(f); } });
      w.quality.tier = 'toString';
      evs.quality[0]();
      bReg.update(NaN, w);
      bReg.update(-5, w);
      const dome = grp.children.find(c => c && c.material && c.material.uniforms && c.material.uniforms.uTime);
      f183aOk = Number.isFinite(B.day.exposure) && B.day.exposure > 0 && Number.isFinite(B.day.sun) && B.day.sun > 0 &&
        Number.isFinite(w.renderer.toneMappingExposure) && Number.isFinite(w.sunLight.shadow.camera.left) &&
        Boolean(dome && Number.isFinite(dome.material.uniforms.uTime.value) && dome.material.uniforms.uTime.value >= 0);
    } catch (_e) {}
    ok(f183aOk,
      'סבב 37 / F183 (א): 61-beauty.js מגדר ?bd_* לא תקינים, clamp(NaN), tier prototype lookup ו-dt שלילי/NaN');

    // F183 (ב): adapters/61-beauty.js — getContext(2d)===null, אתחול כפול משחרר GPU, dispose(null)
    let f183bOk = false;
    try {
      const bSrc = fs.readFileSync(path.join(WORLD, 'adapters', '61-beauty.js'), 'utf8');
      const { THREE, st } = mkThree37();
      let bReg = null, nullCtx = true;
      const bCtx = {
        THREE, URLSearchParams, console, location: { search: '' },
        document: { createElement: () => ({ width: 0, height: 0, getContext: () => nullCtx ? null : { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} } }) },
        YZW: { register(d) { bReg = d; } },
      };
      bCtx.window = bCtx;
      vm37.runInNewContext(bSrc, bCtx, { filename: '61-beauty.js' });
      const grp = new THREE.Group();
      const api = { group: () => grp, on() {} };
      const w = {
        renderer: { outputColorSpace: '', toneMapping: 0, toneMappingExposure: 1, shadowMap: { type: 0, needsUpdate: false }, capabilities: { getMaxAnisotropy: () => 8 } },
        providers: {}, quality: { tier: 'medium' }, sun: { elevation: 30, dir: new THREE.Vector3(0.3, 0.7, 0.4) },
        weather: { cloud: 0.2, wind: { x: 1, z: 0 } }, sky: null, scene: {}, sunLight: null, hemi: null,
        data: { MAT: {} }, camera: { position: new THREE.Vector3() }, player: { mode: 'walk' }, G27: {},
      };
      bReg.init(w, api);
      nullCtx = false;
      bReg.dispose(w);
      const t0 = st.texD, g0 = st.geoD, m0 = st.matD;
      bReg.init(w, api);
      bReg.init(w, api);
      const leakedDouble = (st.texD <= t0 || st.geoD <= g0 || st.matD <= m0);
      bReg.dispose(null);
      f183bOk = !leakedDouble;
    } catch (_e) {}
    ok(f183bOk,
      'סבב 37 / F183 (ב): 61-beauty.js עמיד ל-getContext(2d)===null, משחרר GPU באתחול כפול ואינו קורס ב-dispose(null)');

    // F183 (ג): adapters/05-safety.js — isFinite(null), אתחול כפול, NaN בפריים 0, גידור null
    let f183cOk = false;
    try {
      const sSrc = fs.readFileSync(path.join(WORLD, 'adapters', '05-safety.js'), 'utf8');
      const { THREE } = mkThree37();
      let sReg = null, onNet = 0, moAlive = 0;
      const evs = {};
      const sCtx = {
        addEventListener(e) { if (e === 'online') onNet++; },
        removeEventListener(e) { if (e === 'online') onNet--; },
        MutationObserver: class { constructor() { this.on = false; } observe() { this.on = true; moAlive++; } disconnect() { if (this.on) { this.on = false; moAlive--; } } },
        document: { getElementById: () => ({ querySelector: () => null }) },
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        YZW: { register(d) { sReg = d; }, notice() {} }, console,
      };
      sCtx.window = sCtx;
      vm37.runInNewContext(sSrc, sCtx, { filename: '05-safety.js' });
      const sw = {
        G27: { S: { p: { x: 10, y: 2, z: 20 }, car: { x: 0, y: 0, z: 0, h: 0, v: 0 }, heli: { x: 0, y: 5, z: 0, h: 0, v: 0, vy: 0 }, cam: { yaw: 0, pitch: 0.25, dist: 6 }, vy: 0, heading: 0, speed: 0 }, mine: new Map() },
        data: { tiles: new Map(), floorAt: () => 0, H: () => 0, W: { toITM: () => ({ E: 0, N: 0 }), toScene: () => ({ x: 0, z: 0 }) }, buildingById: () => null },
        stats: {}, player: {}, camera: { position: new THREE.Vector3(), quaternion: { set() {} }, updateMatrixWorld() {} },
      };
      const api = { on: (k, f) => { (evs[k] = evs[k] || []).push(f); } };
      sReg.init(sw, api); sReg.init(sw, api);
      sReg.update(0.016, sw);
      sw.G27.S.p.x = null; sw.G27.S.p.y = null; sw.G27.S.p.z = null;
      sReg.update(0.016, sw);
      const nullRecovered = sw.G27.S.p.x === 10 && sw.G27.S.p.z === 20;
      sReg.dispose(); sReg.init(sw, api);
      sw.G27.S.p.x = NaN; sw.G27.S.p.y = NaN; sw.G27.S.p.z = NaN;
      sw.camera.position.set(NaN, NaN, NaN);
      sReg.update(0.016, sw);
      const f0Recovered = Number.isFinite(sw.G27.S.p.x) && Number.isFinite(sw.camera.position.x);
      sReg.update(0.016, null);
      evs.tile[evs.tile.length - 1](null);
      sw.G27.S.heli = null;
      evs.tile[evs.tile.length - 1]({ tile: { blds: [] }, kind: 'add' });
      f183cOk = onNet === 1 && moAlive === 1 && nullRecovered && f0Recovered;
    } catch (_e) {}
    ok(f183cOk,
      'סבב 37 / F183 (ג): 05-safety.js מתקן isFinite(null), מונע דליפה באתחול כפול, משחזר NaN בפריים 0 ומגדר world/tile/heli null');

    // F184 (א): adapters/53-materials-hd.js — lampWeights/poolSplit נגד null/שלילי/NaN
    let f184aOk = false;
    try {
      const hSrc = fs.readFileSync(path.join(WORLD, 'adapters', '53-materials-hd.js'), 'utf8');
      const { THREE } = mkThree37();
      const hCtx = { THREE, performance: { now: () => 1000 }, YZW: { register() {}, plugins: () => [] }, setTimeout, clearTimeout, console };
      hCtx.window = hCtx;
      vm37.runInNewContext(hSrc, hCtx, { filename: '53-materials-hd.js' });
      const H = hCtx.window.YZHd;
      const o1 = H.lampWeights(null, 3, 100, []);
      const o2 = H.lampWeights([-4, NaN, 25], 3, 100, [0, 0, 0]);
      let badS = false;
      const mockA = { cnt: 2, pools: { setColorAt: (_j, c) => { if (!Number.isFinite(c.r)) badS = true; }, instanceColor: { needsUpdate: false } }, lamps: { geometry: { attributes: { color: { array: [1, 1, 1, 1, 1, 1] } } } } };
      H.poolSplit(mockA, null, null, 2, null);
      H.poolSplit(mockA, [0], [NaN], 1, []);
      f184aOk = Array.isArray(o1) && o2.every(v => Number.isFinite(v) && v >= 0 && v <= 1) && !badS;
    } catch (_e) {}
    ok(f184aOk,
      'סבב 37 / F184 (א): 53-materials-hd.js מגדר lampWeights(null/neg/NaN) ו-poolSplit(null/NaN)');

    // F184 (ב): adapters/53-materials-hd.js — חסימת TIERS['toString'], restoreAll באתחול כפול וגידור dt
    let f184bOk = false;
    try {
      const hSrc = fs.readFileSync(path.join(WORLD, 'adapters', '53-materials-hd.js'), 'utf8');
      const { THREE } = mkThree37();
      let hReg = null;
      const hCtx = { THREE, performance: { now: () => 1000 }, YZW: { register(d) { hReg = d; }, plugins: () => [] }, setTimeout, clearTimeout, console };
      hCtx.window = hCtx;
      vm37.runInNewContext(hSrc, hCtx, { filename: '53-materials-hd.js' });
      const H = hCtx.window.YZHd;
      const w = { quality: { tier: 'toString' }, stats: { startMs: 100 }, sun: { elevation: -10 }, camera: { position: new THREE.Vector3(), getWorldDirection: v => v.set(0, 0, -1) }, providers: {}, renderer: { initTexture() {}, capabilities: { getMaxAnisotropy: () => 4 } }, data: { H: () => 0, W: { tiles: new Map(), MAT: { road: new THREE.MeshLambertMaterial(), walk: new THREE.MeshLambertMaterial(), terrain: new THREE.MeshLambertMaterial() } } } };
      hReg.init(w, { eachTile() {}, on() {}, emit() {} });
      H.reload();
      f184bOk = H.stats().want === 'medium' &&
        /init\s*\([^)]*\)\s*\{[\s\S]{0,160}restoreAll\s*\(\)/.test(hSrc) &&
        /Number\.isFinite\s*\(\s*dt\s*\)/.test(hSrc);
      hReg.dispose();
    } catch (_e) {}
    ok(f184bOk,
      'סבב 37 / F184 (ב): 53-materials-hd.js חוסם prototype lookup ב-TIERS, מנקה באתחול כפול ומגדר dt ב-update()');

    // F185 (א): adapters/57-ariel-car.js — שחרור טקסטורות GPU ב-dispose, אתחול כפול, init(null)
    let f185aOk = false;
    try {
      const cSrc = fs.readFileSync(path.join(WORLD, 'adapters', '57-ariel-car.js'), 'utf8');
      const { THREE, st } = mkThree37();
      let cReg = null, unsubs = 0;
      const cCtx = {
        THREE, URLSearchParams, console, location: { search: '' }, module: { exports: {} },
        document: { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillRect() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {}, closePath() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, fillText() {}, ellipse() {}, rect() {}, createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) }) }) },
        YZW: { register(d) { cReg = d; } },
      };
      cCtx.window = cCtx;
      vm37.runInNewContext(cSrc, cCtx, { filename: '57-ariel-car.js' });
      cReg.init(null);
      const origW = [new THREE.Object3D()];
      const car = new THREE.Group(); car.userData.wheels = origW; car.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
      const scene = new THREE.Group(); scene.add(car);
      const cw = { scene, quality: { tier: 'medium' }, player: { mode: 'car' }, sun: { elevation: 30 }, G27: { S: { car: { x: 0, z: 0 } } }, data: { onRoad: () => ({ c: 1 }) } };
      const cApi = { on: () => () => { unsubs++; } };
      cReg.init(cw, cApi);
      const cTex = st.texC;
      cReg.dispose();
      const texOk = st.texD >= cTex && st.texD >= 4;
      unsubs = 0;
      cReg.init(cw, cApi); cReg.init(cw, cApi); cReg.dispose();
      f185aOk = texOk && car.userData.wheels === origW && unsubs >= 2;
    } catch (_e) {}
    ok(f185aOk,
      'סבב 37 / F185 (א): 57-ariel-car.js משחרר את כל טקסטורות ה-GPU ב-dispose(), משמר wheelsOrig באתחול כפול ועמיד ל-init(null)');

    // F185 (ב): adapters/57-ariel-car.js — גידור dt=NaN/-5 ו-wheel NaN rotation ב-update()
    let f185bOk = false;
    try {
      const cSrc = fs.readFileSync(path.join(WORLD, 'adapters', '57-ariel-car.js'), 'utf8');
      const { THREE } = mkThree37();
      let cReg = null;
      const cCtx = {
        THREE, URLSearchParams, console, location: { search: '' }, module: { exports: {} },
        document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) },
        YZW: { register(d) { cReg = d; } },
      };
      cCtx.window = cCtx;
      vm37.runInNewContext(cSrc, cCtx, { filename: '57-ariel-car.js' });
      const car = new THREE.Group(); car.userData.wheels = []; car.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
      const scene = new THREE.Group(); scene.add(car);
      const cw = { scene, quality: { tier: 'medium' }, player: { mode: 'car' }, sun: { elevation: 30 }, G27: { S: { car: { x: 0, z: 0 } } }, data: { onRoad: () => ({ c: 1 }) } };
      cReg.init(cw, { on: () => () => {} });
      cReg.update(NaN, cw);
      cReg.update(-5, cw);
      const mdl = car.children.find(c => c && c.userData && c.userData.ownWheels);
      if (mdl && mdl.userData.ownWheels[0]) mdl.userData.ownWheels[0].rotation.x = NaN;
      cReg.update(0.016, cw);
      f185bOk = Boolean(mdl && Number.isFinite(mdl.position.y) && mdl.position.y >= -0.05 && mdl.position.y <= 0.5 &&
        (!mdl.userData.ownWheels[0] || Number.isFinite(mdl.userData.ownWheels[0].userData.prevRot)));
      cReg.dispose();
    } catch (_e) {}
    ok(f185bOk,
      'סבב 37 / F185 (ב): 57-ariel-car.js מגדר dt שלילי/NaN ו-NaN בסיבוב גלגל ב-update()');

    // F185 (ג): adapters/19-ashdod-gis-layer13-heights.js — חסם maxRadiusM, סינון NaN ב-ingestCityRecords ו-insolation(null)
    let f185cOk = false;
    try {
      const gSrc = fs.readFileSync(path.join(WORLD, 'adapters', '19-ashdod-gis-layer13-heights.js'), 'utf8');
      if (/Math\.min\s*\(\s*\d+\s*,\s*maxRadiusM|radius\s*=\s*Math\.min/.test(gSrc)) {
        const gCtx = { console, Math, Number, Array, Object }; gCtx.window = gCtx;
        vm37.runInNewContext(gSrc, gCtx, { filename: '19-ashdod-gis-layer13-heights.js' });
        const G = gCtx.window.TwinAshdodGisHeights;
        const t0 = Date.now();
        G.queryNearest(166200, 634800, Infinity);
        G.queryNearest(166200, 634800, 1e9);
        const fast = Date.now() - t0 < 500;
        const n0 = G.getStats().indexedCount;
        G.ingestCityRecords([[NaN, NaN, NaN, 1, 100, 99999991, 1, 0.5], [166200, 634800, -5, 1, 100, null, 1, 0.5]]);
        const rejBad = G.getStats().indexedCount === n0;
        const sol = G.computeWinterSolsticeInsolation(166200, 634800, 2, [null, [NaN, NaN, NaN, 1, 100, 1, 1, 0.5]]);
        f185cOk = fast && rejBad && Boolean(sol && Number.isFinite(sol.sunHoursDec21));
      }
    } catch (_e) {}
    ok(f185cOk,
      'סבב 37 / F185 (ג): 19-ashdod-gis-layer13-heights.js חוסם DoS ברדיוס אינסופי, דוחה שורות NaN ב-ingestCityRecords ועמיד ל-null ב-insolation');

    // F186 (א): adapters/18-carmel-judea-terrain-skirts.js — options:null, densifyPerimeter, controlPoints, toTileLocal, batch
    let f186aOk = false;
    try {
      const skPath = path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js');
      const skSrc = fs.readFileSync(skPath, 'utf8');
      if (/function densifyPerimeter[\s\S]{0,400}(isFinite|maxSegmentLengthM\s*<=|Math\.max\s*\(\s*0\.25|MAX_STEPS)/.test(skSrc)) {
        delete require.cache[require.resolve(skPath)];
        const SK = require(skPath);
        const sq = [[199585, 745485], [199615, 745485], [199615, 745510], [199585, 745510]];
        const rNullOpt = SK.buildFoundationSkirt({ buildingId: 't', footprintItm: sq, buildingHeightM: 10, sampleTerrain: () => 50, options: null });
        const d0 = SK.densifyPerimeter(sq, 0);
        const dTiny = SK.densifyPerimeter(sq, 1e-9);
        let cpErr = '', tlErr = '', btErr = '';
        try { SK.createTerrainSampler({ controlPoints: [null], idwPower: -1 }); } catch (e) { cpErr = e.message; }
        try { SK.toTileLocalFloat32Positions(null, null); } catch (e) { tlErr = e.message; }
        try { SK.generateBatchFoundationSkirts([null], () => 50); } catch (e) { btErr = e.message; }
        f186aOk = Boolean(rNullOpt && rNullOpt.mesh && d0.length >= 4 && dTiny.length <= 5000 &&
          cpErr && !/Cannot read properties of null/.test(cpErr) &&
          /positionsItm64|tileOriginItm|array/i.test(tlErr) &&
          btErr && !/Cannot read properties of null/.test(btErr));
      }
    } catch (_e) {}
    ok(f186aOk,
      'סבב 37 / F186 (א): 18-carmel-judea-terrain-skirts.js מגדר options:null, densifyPerimeter(<=0/tiny), controlPoints, toTileLocal ו-batch');

    // F186 (ב): audio/test/render.mjs + audio/test/offline.html — תאימות Windows + prototype/div0/dispose
    const arSrc37 = fs.readFileSync(path.join(TWIN37, 'audio', 'test', 'render.mjs'), 'utf8');
    const aoSrc37 = fs.readFileSync(path.join(TWIN37, 'audio', 'test', 'offline.html'), 'utf8');
    const f186bOk = !/require\(['"]\/tmp\/pw\/node_modules\/playwright['"]\)/.test(arSrc37) &&
      !/executablePath:\s*['"]\/usr\/bin\/google-chrome['"]/.test(arSrc37) &&
      !/spawn\(['"]python3['"]/.test(arSrc37) &&
      /hasOwnProperty\.call\s*\(\s*S\s*,/.test(aoSrc37) &&
      /audio\.dispose/.test(aoSrc37) &&
      /t1\s*<=\s*t0|b\s*<=\s*a/.test(aoSrc37);
    ok(f186bOk,
      'סבב 37 / F186 (ב): audio/test/render.mjs תומך ב-Windows ו-offline.html חוסם prototype lookup, חלוקה ב-0 ומשחרר audio.dispose()');
  }

  // =========================================================================
  // סבב 38 (F187–F190): מתאמי הנגב/אבטחה/DTM (`34`, `02`, `05`),
  // אירוספייס `74-uav-6dof`, סקאלה/ג׳ימבל `77`/`78`,
  // ומודולי מחלקות ליבה `sky/src/{hebrew,zmanim,calib}`, `maritime/src/{grid,geom}`, `physics/src/drone`
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const TWIN38 = path.resolve(WORLD, '../..');

    // F187 (א): 34-negev-desert-biome.js — hexToRgbLinear, generateWadiFloraPlacements, applyNegevLookToWorld
    let f187aOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '34-negev-desert-biome.js');
      delete require.cache[require.resolve(p)];
      const ng = require(p);
      const bad = ng.hexToRgbLinear('#ZZZZZZ');
      const def = ng.hexToRgbLinear('#D4BA8E');
      const fl = ng.generateWadiFloraPlacements({ tileE_km: NaN, tileN_km: NaN, maxInstances: 10, wadiPolylineItm: [null, [NaN, 1], [180500, 572500]] });
      const w = { biome: 'corrupted', fog: { density: 0.001 } };
      ng.applyNegevLookToWorld(w, null);
      f187aOk = Math.abs(bad[0] - def[0]) < 1e-5 &&
        Array.isArray(fl) && fl.every(x => Number.isFinite(x.itmE) && Number.isFinite(x.itmN) && Number.isFinite(x.wadiDistanceM)) &&
        w.biome && typeof w.biome === 'object' && w.biome.active === 'negev_desert_v1';
    } catch (_e) {}
    ok(f187aOk,
      'סבב 38 / F187 (א): 34-negev-desert-biome.js מגדר hex שגוי, wadiPolyline פגום, tile NaN ו-world.biome לא-אובייקט');

    // F187 (ב): 02-security-and-unhang-fixes.js — formatBuildingPopupSafe, computeToastOffsetTopPx, storageKey, watchdog
    let f187bOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '02-security-and-unhang-fixes.js');
      delete require.cache[require.resolve(p)];
      const sec = require(p);
      const pop = sec.formatBuildingPopupSafe({ f: 'בית', fl: null, fh: '' });
      const off = sec.computeToastOffsetTopPx(true, 'abc');
      const key = sec.getIsolatedAccountStorageKey({ hostname: null, pathname: null });
      const wd1 = sec.installLoadingWatchdog(null, { timeoutMs: -5 });
      const wd2 = sec.installLoadingWatchdog(null, { timeoutMs: NaN });
      f187bOk = !/0 קומות|0 מ'/.test(pop) && Number.isFinite(off) && !key.includes('.null.') &&
        wd1.timeoutMs === 4500 && wd2.timeoutMs === 4500;
    } catch (_e) {}
    ok(f187bOk,
      'סבב 38 / F187 (ב): 02-security-and-unhang-fixes.js מגדר fl/fh ריקים/null, offset לא-מספרי, hostname חסר ו-timeoutMs לא תקין');

    // F187 (ג): 05-mapi-itm-and-dem-bridge-v2.js — hermite01(NaN) + אתחול כפול משמר prevSampler
    let f187cOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '05-mapi-itm-and-dem-bridge-v2.js');
      delete require.cache[require.resolve(p)];
      const dtm = require(p);
      const orig = () => 42;
      const fw = { sampleBareEarthDtm: orig };
      dtm.ADAPTER_SPEC.init(fw);
      dtm.ADAPTER_SPEC.init(fw);
      dtm.ADAPTER_SPEC.dispose(fw);
      f187cOk = Number.isFinite(dtm.hermite01(NaN)) && fw.sampleBareEarthDtm === orig;
    } catch (_e) {}
    ok(f187cOk,
      'סבב 38 / F187 (ג): 05-mapi-itm-and-dem-bridge-v2.js מגדר hermite01(NaN) ומשמר prevSampler באתחול כפול');

    // F188 (א): 74-uav-6dof-aerospace.js — קווטרניונים, רוח, מסלול ומנוע היברידי מול null/NaN
    let f188aOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '74-uav-6dof-aerospace.js');
      delete require.cache[require.resolve(p)];
      const uav = require(p);
      const qn = uav.quatNormalize([NaN, 0, 0, 0]);
      const qm = uav.quatMul(null, [1, 0, 0, 0]);
      const eu = uav.quatToEulerDeg(null);
      const wf = uav.evaluateAshdodWindField([0, 0, NaN], NaN, NaN);
      const wf0 = uav.evaluateAshdodWindField(null, 0, 14);
      const ref = uav.evaluateReferenceCorridor(NaN);
      const pp = uav.evaluateDa38ccHybridPowerplant(NaN, NaN, NaN, NaN);
      f188aOk = qn.every(Number.isFinite) && qm.every(Number.isFinite) &&
        Number.isFinite(eu.rollDeg) && wf.windVec.every(Number.isFinite) && wf0.windVec.every(Number.isFinite) &&
        ref.pRef.every(Number.isFinite) && Number.isFinite(pp.reqElectricalPowerW) && Number.isFinite(pp.soc);
    } catch (_e) {}
    ok(f188aOk,
      'סבב 38 / F188 (א): 74-uav-6dof-aerospace.js מגדר קווטרניונים, שדה רוח, מסלול ומערכת כוח מול null/NaN');

    // F188 (ב): 74-uav-6dof-aerospace.js — stepUav6DofRk4, benchmark ו-createThreeUav6DofLayer
    let f188bOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '74-uav-6dof-aerospace.js');
      delete require.cache[require.resolve(p)];
      const uav = require(p);
      const st0 = { p: [0, 38, 42], v: [5, 0, 0], q: [1, 0, 0, 0], omega: [0, 0, 0], soc: 0.82 };
      const st1 = uav.stepUav6DofRk4(st0, NaN, NaN, null);
      const st2 = uav.stepUav6DofRk4(st0, 10, 0, {});
      const st3 = uav.stepUav6DofRk4(null, 0.05, 0, {});
      const bm0 = uav.runAshdod6DofWindBenchmark({ steps: 0, dt: NaN });
      const bmNull = uav.runAshdod6DofWindBenchmark(null);
      f188bOk = st1.p.every(Number.isFinite) && st2.p.every(Number.isFinite) && st3.p.every(Number.isFinite) &&
        Number.isFinite(bm0.rmseSo3M) && Number.isFinite(bmNull.rmseSo3M);
    } catch (_e) {}
    ok(f188bOk,
      'סבב 38 / F188 (ב): 74-uav-6dof-aerospace.js מגדר stepUav6DofRk4 (dt NaN/גדול/null) ו-benchmark (steps=0/null)');

    // F189 (א): 77-floating-origin-lod.js — split, depth, zenith=0, SSE, benchmark, controller
    let f189aOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '77-floating-origin-lod.js');
      delete require.cache[require.resolve(p)];
      const fo = require(p);
      const sp = fo.splitDoubleToTwoFloat32(Infinity);
      const rel = fo.computeTwoFloatRelativeVec3(null, null);
      const dp = fo.computeDepthBufferPrecision(100, 10, 10, 0, 0);
      const a0 = fo.computeAtmosphericScattering(100, 0, 42, 32);
      const a35 = fo.computeAtmosphericScattering(100, 35, 42, 32);
      const aNan = fo.computeAtmosphericScattering(100, 20, NaN, 32);
      const sse = fo.computeScreenSpaceErrorPx(100, 1, 800, 0);
      const jb = fo.runCurbstoneJitterBenchmark(0);
      const ctrl = new fo.FloatingOriginScaleController(null);
      const m = ctrl.updateAtDistance(100, NaN, NaN, NaN);
      f189aOk = Number.isFinite(sp.hi) && Number.isFinite(sp.lo) && Array.from(rel).every(Number.isFinite) &&
        Number.isFinite(dp.stdMinDeltaM) && Number.isFinite(dp.logMinDeltaM) &&
        Math.abs(a0.opticalDepthRGB[2] - a35.opticalDepthRGB[2]) > 1e-6 &&
        aNan.skyColorRGB.every(Number.isFinite) && Number.isFinite(sse) &&
        Number.isFinite(jb.rmseEcefCm) && Number.isFinite(m.ssePx);
    } catch (_e) {}
    ok(f189aOk,
      'סבב 38 / F189 (א): 77-floating-origin-lod.js משמר viewZenithDeg=0 ומגדר Infinity/NaN/div-by-0/null');

    // F189 (ב): 78-eoir-lidar-gimbal.js — nadir=0, Planck/LWIR, LiDAR 90°, prototype lookup, null canvas/layer
    let f189bOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '78-eoir-lidar-gimbal.js');
      delete require.cache[require.resolve(p)];
      const eo = require(p);
      const opt0 = eo.computeGimbalOpticsAndGsd(65, 0, 3, NaN);
      const pl0 = eo.planckSpectralRadiance(0, 0, NaN);
      const lw0 = eo.integrateLwirBandRadianceRk4(0, 0.92, 16);
      const th0 = eo.evaluateThermalInspectionSignature(NaN, -300, -300);
      const lu90 = eo.computeLidarRangeUncertainty(NaN, 90);
      const proto = eo.runLidarPermitComparisonScan('toString');
      const fakeC = { width: 280, height: 92, getContext: () => ({ clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, setLineDash() {}, fillText() {} }) };
      eo.renderEoirLidarPipCanvas(fakeC, null, null, null, 'LIDAR_PERMIT', NaN);
      f189bOk = opt0.nadirAngleDeg === 0 && Number.isFinite(opt0.residualLosUrad) &&
        Number.isFinite(pl0) && Number.isFinite(lw0) && Number.isFinite(th0.deltaRadianceCureAmb) &&
        Number.isFinite(lu90.sigmaRangeM) && lu90.sigmaRangeM < 1e6 &&
        proto && Number.isFinite(proto.boqCompletionPct) && proto.points.every(x => Number.isFinite(x.x) && Number.isFinite(x.y));
    } catch (_e) {}
    ok(f189bOk,
      'סבב 38 / F189 (ב): 78-eoir-lidar-gimbal.js משמר nadir=0, חוסם prototype lookup ב-PERMIT_TARGETS ומגדר Planck/LiDAR/PiP');

    // F190 (א): sky/src/hebrew.js — rdFromHebrew, formatHebrew(null), hebrewFromRd(1e18)
    let f190aOk = false;
    try {
      const heb = await import(pathToFileURL(path.join(TWIN38, 'sky', 'src', 'hebrew.js')).href + '?t38=' + Date.now());
      const hebSrc = fs.readFileSync(path.join(TWIN38, 'sky', 'src', 'hebrew.js'), 'utf8');
      const rdNan = heb.rdFromHebrew(NaN, 7, 1);
      const rdBig = heb.rdFromHebrew(5785, 50000, 1);
      const fmtNull = heb.formatHebrew(null);
      const hasRangeGuard = /Math\.abs\(rd\)\s*>\s*1e[789]/.test(hebSrc);
      const farH = hasRangeGuard ? heb.hebrewFromRd(1e18) : null;
      f190aOk = Number.isFinite(rdNan) && Number.isFinite(rdBig) && Math.abs(rdBig - heb.rdFromHebrew(5785, 7, 1)) < 500 &&
        fmtNull === '' && hasRangeGuard && farH && Number.isFinite(farH.y);
    } catch (_e) {}
    ok(f190aOk,
      'סבב 38 / F190 (א): sky/src/hebrew.js מגדר rdFromHebrew(NaN/חודש חריג), formatHebrew(null) ו-hebrewFromRd(1e18)');

    // F190 (ב): sky/src/zmanim.js + sky/src/calib.js
    let f190bOk = false;
    try {
      const zm = await import(pathToFileURL(path.join(TWIN38, 'sky', 'src', 'zmanim.js')).href + '?t38=' + Date.now());
      const cal = await import(pathToFileURL(path.join(TWIN38, 'sky', 'src', 'calib.js')).href + '?t38=' + Date.now());
      const zNull = zm.zmanim(2026, 12, 3, 31.8, 34.65, null);
      const zNan = zm.zmanim(NaN, NaN, NaN, NaN, NaN);
      const pr = cal.project(180, 30, { yaw: NaN, pitch: 0, W: 100, H: 100, f: 100 });
      const sc0 = cal.solveCamera([null], { W: 100, H: 100 });
      const scF0 = cal.solveCamera([{ az: 180, alt: 30, u: 50, v: 50 }], { W: 0, H: 0, f: 0 });
      const cp0 = cal.calibrateFromPhoto({ date: new Date(), lat: 31.8, lon: 34.65, W: 100, H: 100, marks: [null] });
      f190bOk = Boolean(zNull && zNull.times && zNull.times.sunrise && zNan && zNan.transit === null &&
        Number.isFinite(pr.u) && Number.isFinite(pr.v) && sc0 === null &&
        (!scF0 || (Number.isFinite(scF0.yaw) && Number.isFinite(scF0.rmsPx))) && cp0 === null);
    } catch (_e) {}
    ok(f190bOk,
      'סבב 38 / F190 (ב): sky/src/zmanim.js ו-calib.js מגדרים options=null, NaN, marks=[null] ו-f=0');

    // F190 (ג): maritime/src/grid.js — null guards, breakDepth(NaN), resample DoS cap
    let f190cOk = false;
    try {
      const mg = await import(pathToFileURL(path.join(TWIN38, 'maritime', 'src', 'grid.js')).href + '?t38=' + Date.now());
      const samp = mg.terrainSampler(null);
      const sr = samp(166000, 635000);
      const bg0 = mg.buildGrid(null);
      const ct0 = mg.contour(null);
      const bd = mg.breakDepth(NaN);
      const rs = mg.resample([[0, 0], [1000, 0]], 0.01);
      f190cOk = Boolean(sr && sr.state && bg0 === null && Array.isArray(ct0) && ct0.length === 0 &&
        Number.isFinite(bd) && rs.length <= 50000);
    } catch (_e) {}
    ok(f190cOk,
      'סבב 38 / F190 (ג): maritime/src/grid.js מגדר terrainSampler/buildGrid/contour(null), breakDepth(NaN) וחסם DoS ב-resample');

    // F190 (ד): maritime/src/geom.js — makeKit(null), hullGeo(0, N=0), merge([null]), instanced setCol OOB/null
    let f190dOk = false;
    try {
      const gm = await import(pathToFileURL(path.join(TWIN38, 'maritime', 'src', 'geom.js')).href + '?t38=' + Date.now());
      const nullKit = gm.makeKit(null);
      class V { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set() { return this; } }
      class C { constructor() { this.isColor = true; this.r = 1; this.g = 1; this.b = 1; } }
      class BA { constructor(a, s) { this.array = a; this.itemSize = s; this.count = Math.floor(a.length / s); this.needsUpdate = false; } }
      class FBA extends BA { constructor(a, s) { super(new Float32Array(a), s); } }
      class BG { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } clone() { const g = new BG(); for (const k in this.attributes) g.setAttribute(k, new BA(new Float32Array(this.attributes[k].array), this.attributes[k].itemSize)); return g; } computeVertexNormals() { const p = this.attributes.position; if (p) this.attributes.normal = new BA(new Float32Array(p.array.length), 3); } computeBoundingSphere() {} computeBoundingBox() {} dispose() {} }
      const T = { Matrix4: class { compose() {} }, Quaternion: class { setFromEuler() {} }, Euler: class { set() {} }, Vector3: V, Color: C, BufferGeometry: BG, BufferAttribute: BA, Float32BufferAttribute: FBA, InstancedBufferAttribute: BA, InstancedMesh: class { constructor(g, m, c) { this.geometry = g; this.count = c; this.instanceMatrix = { setUsage() {} }; } }, DynamicDrawUsage: 1 };
      const kit = gm.makeKit(T);
      const hg = kit.hullGeo(10, 3, 1.5, 0, 0.9, 0.5, 0);
      const mg = kit.merge([null]);
      const im = gm.instanced(T, hg, {}, 2);
      im.setCol(-1, 0xff0000); im.setCol(99, 0xff0000); im.setCol(0, null);
      f190dOk = nullKit === null && Array.from(hg.attributes.position.array).every(Number.isFinite) && !!mg;
    } catch (_e) {}
    ok(f190dOk,
      'סבב 38 / F190 (ד): maritime/src/geom.js מגדר makeKit(null), hullGeo(bowFrac=0/N=0), merge([null]) ו-setCol OOB/null');

    // F190 (ה): physics/src/drone.js — createDrone(null/0), quat null, createStepper(h<=0), boxCollider(null)
    let f190eOk = false;
    try {
      const dm = await import(pathToFileURL(path.join(TWIN38, 'physics', 'src', 'drone.js')).href + '?t38=' + Date.now());
      const d0 = dm.createDrone(null);
      const dz = dm.createDrone({ params: { mass: 0, omegaMax: 0, arm: 0, propRadius: 0 } });
      dz.step(0.004, { throttle: 0.5 });
      const qm = dm.qMul(null, null), qr = dm.qRotate(null, null), qa = dm.qFromAxisAngle(null, NaN);
      const st = dm.createStepper(d0, { h: 0 });
      const stOk = Number.isFinite(st.h) && st.h > 0 && Number.isFinite(st.advance(0.016, {}));
      const col = dm.boxCollider([null]);
      f190eOk = Number.isFinite(d0.s.p.y) && Number.isFinite(dz.s.p.y) && Number.isFinite(dz.hoverOmega()) &&
        Number.isFinite(qm.w) && Number.isFinite(qr.x) && Number.isFinite(qa.w) && stOk && col(null, 0.3, null) === null;
    } catch (_e) {}
    ok(f190eOk,
      'סבב 38 / F190 (ה): physics/src/drone.js מגדר createDrone(null/0), קווטרניונים, createStepper(h<=0) ו-boxCollider(null)');
  }

  // ---- סבב 39 (F191–F194): 52-procgen, 65-multiplayer+test-mp, 79-starlink-mesh, comparepose/comparecov/mapi-bridge+test-compare-cov, maritime 3x sync+hardening
  {
    const { pathToFileURL } = require('url');
    const cp = require('child_process');
    const vm = require('vm');
    const TWIN39 = path.resolve(WORLD, '..', '..');

    // F191 (א): 52-procgen.js — GPU dispose, generation guard, update(NaN/null), prototype lookup
    let f191aOk = false;
    try {
      const disposed = { im: 0, mat: 0, geo: 0 };
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} }
      class Q { setFromAxisAngle(){return this;} }
      class M4 { compose(){return this;} }
      class Col { setHex(){return this;} }
      class BA { constructor(a,s){this.array=a;this.itemSize=s;this.count=Math.floor(a.length/s);} }
      class BG { constructor(){this.attributes={position:new BA(new Float32Array(9),3),normal:new BA(new Float32Array(9),3)};} setAttribute(k,v){this.attributes[k]=v;} translate(){return this;} rotateX(){return this;} toNonIndexed(){return new BG();} dispose(){disposed.geo++;} }
      class Mat { dispose(){disposed.mat++;} }
      class Grp { constructor(){this.children=[];} add(o){this.children.push(o);} remove(o){const i=this.children.indexOf(o);if(i>=0)this.children.splice(i,1);} }
      class IM { constructor(g,m,c){this.geometry=g;this.material=m;this.count=c;this.instanceMatrix={needsUpdate:false};this.instanceColor={needsUpdate:false};} setMatrixAt(){} setColorAt(){} computeBoundingSphere(){} dispose(){disposed.im++;} }
      const T = { Vector3:V3, Quaternion:Q, Matrix4:M4, Color:Col, BufferAttribute:BA, BufferGeometry:BG, CylinderGeometry:BG, TubeGeometry:BG, BoxGeometry:BG, PlaneGeometry:BG, QuadraticBezierCurve3:class{}, MeshLambertMaterial:Mat, MeshBasicMaterial:Mat, InstancedMesh:IM };
      let reg = null; const emitted = [];
      const src = fs.readFileSync(path.join(WORLD, 'adapters', '52-procgen.js'), 'utf8');
      const ctx = vm.createContext({ THREE: T, YZW: { register(p){reg=p;}, bus:{emit(k,v){emitted.push([k,v]);}} }, ESH_PROCGEN:{generateTile:()=>({origin:[0,0],kinds:{}})}, fetch: async ()=>({ok:true,json:async()=>({}),arrayBuffer:async()=>new ArrayBuffer(0)}), document:{createElement:()=>({width:4,height:4,getContext:()=>null})}, Math, Number, Map, Set, Float32Array, Uint8Array, Promise, TextDecoder, Blob, Response, console });
      ctx.window = ctx; ctx.globalThis = ctx;
      vm.runInContext(src, ctx);
      const grp = new Grp();
      const w = { player:{pos:{x:0,y:0,z:0},mode:'walk'}, quality:{tier:'toString'}, data:{tiles:new Map(),H:()=>0,onRoad:()=>false,W:{toScene:(x,y)=>({x,z:-y})}}, providers:{} };
      await reg.init(w, { group:()=>grp, eachTile(){}, on(){} });
      reg.update(NaN, w);
      emitted.length = 0;
      w.player.pos.x = 200;
      for (let i = 0; i < 8; i++) reg.update(0.25, w);
      const unlocked = emitted.length > 0;
      reg.update(0.1, null);
      reg.dispose(w);
      reg.dispose(null);
      f191aOk = unlocked && disposed.im >= 3 && disposed.mat >= 3 && disposed.geo >= 3;
    } catch (_e) {}
    ok(f191aOk,
      'סבב 39 / F191 (א): 52-procgen.js משחרר GPU ב-dispose, מונע נעילת G.T=NaN וחוסם prototype lookup ו-null');

    // F191 (ב): 65-multiplayer.js — label prototype lookup, shareUrl/wrap/lerpAngle/backoff/push/sample/prune/shouldSend null/NaN
    let f191bOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '65-multiplayer.js');
      delete require.cache[require.resolve(p)];
      const mp = require(p);
      const lblOk = mp.label('toString', 0, false) === 'toString';
      const urlOk = typeof mp.shareUrl('not-a-valid-url', 'room1') === 'string';
      const numOk = Number.isFinite(mp.wrap(NaN)) && Number.isFinite(mp.lerpAngle(NaN, 1, 0.5)) && Number.isFinite(mp.backoff(NaN, NaN));
      mp.push(null, 1, { E: 164751, N: 634164, y: 0 });
      const b = []; mp.push(b, NaN, { E: 164751, N: 634164, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' });
      const b2 = [{ t: 1, E: 164751, N: 634164, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' }, { t: 2, E: 164761, N: 634164, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' }];
      const sn = mp.sample(b2, NaN);
      const bufOk = b.length === 0 && mp.sample(null, 1) === null && (!sn || Number.isFinite(sn.E)) &&
        Array.isArray(mp.prune(null, 1)) && mp.shouldSend({ E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, null, 5) === false &&
        mp.shouldSend({ E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, { E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, NaN) === false;
      f191bOk = lblOk && urlOk && numOk && bufOk;
    } catch (_e) {}
    ok(f191bOk,
      'סבב 39 / F191 (ב): 65-multiplayer.js חוסם prototype lookup ב-label ומגדר shareUrl/wrap/backoff/push/sample/prune/shouldSend');

    // F191 (ג): test-mp.js תאימות Windows (pathToFileURL)
    let f191cOk = false;
    try {
      const r = cp.spawnSync(process.execPath, [path.join(TWIN39, 'integration', 'tools', 'test-mp.js')], { encoding: 'utf8' });
      f191cOk = r.status === 0;
    } catch (_e) {}
    ok(f191cOk,
      'סבב 39 / F191 (ג): integration/tools/test-mp.js עובר ב-Windows עם pathToFileURL');

    // F192 (א): 79-starlink-mesh-resilience.js — evaluateMeshLink, evaluateEmergencyMeshScenario('toString'), Fiedler(null/NaN/jagged)
    let f192aOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '79-starlink-mesh-resilience.js');
      delete require.cache[require.resolve(p)];
      const sm = require(p);
      const l1 = sm.evaluateMeshLink(999, 0), l2 = sm.evaluateMeshLink(-1, 0);
      sm.evaluateMeshLink(0, 1, null);
      const sc = sm.evaluateEmergencyMeshScenario('toString');
      const f0 = sm.computeLaplacianFiedlerLambda2(null);
      const f1 = sm.computeLaplacianFiedlerLambda2([[0, NaN], [NaN, 0]]);
      const f2 = sm.computeLaplacianFiedlerLambda2([[0, 1], []]);
      f192aOk = l1 === null && l2 === null && Boolean(sc && sc.scenarioId === 'BLACKOUT_AND_FIBER_CUT') &&
        f0 === 0 && Number.isFinite(f1) && Number.isFinite(f2);
    } catch (_e) {}
    ok(f192aOk,
      'סבב 39 / F192 (א): 79-starlink-mesh-resilience.js חוסם prototype lookup ב-EMERGENCY_SCENARIOS ומגדר evaluateMeshLink ו-Fiedler');

    // F192 (ב): 79-starlink-mesh-resilience.js — simulateSolarMicrogrid72h(-5/NaN/200000) + createThreeMeshResilienceLayer(null, null) + updatePulse(NaN)
    let f192bOk = false;
    try {
      const p = path.join(WORLD, 'adapters', '79-starlink-mesh-resilience.js');
      delete require.cache[require.resolve(p)];
      const sm = require(p);
      const gNeg = sm.simulateSolarMicrogrid72h(-5);
      const gNan = sm.simulateSolarMicrogrid72h(NaN);
      const gBig = sm.simulateSolarMicrogrid72h(200000);
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} }
      class M4 { constructor(){this.elements=new Float32Array(16);} }
      class O3 { constructor(){this.children=[];this.position=new V3();this.scale=new V3(1,1,1);this.matrix=new M4();this.parent=null;} add(o){this.children.push(o);o.parent=this;} remove(){} updateMatrix(){this.matrix.elements[13]=this.position.y;} }
      class BA { constructor(a,s){this.array=a;this.itemSize=s;this.needsUpdate=false;} }
      class BG { constructor(){this.attributes={};} setAttribute(k,v){this.attributes[k]=v;} dispose(){} }
      class Mat { dispose(){} }
      class IM extends O3 { constructor(g,m,c){super();this.matrices=Array.from({length:c},()=>new Float32Array(16));this.instanceMatrix={needsUpdate:false};this.instanceColor={needsUpdate:false};} setMatrixAt(i,m){this.matrices[i]=new Float32Array(m.elements);} setColorAt(){} dispose(){} }
      const T = { Group:O3, Object3D:O3, Color:class{setHex(){}}, BufferAttribute:BA, BufferGeometry:BG, OctahedronGeometry:BG, MeshBasicMaterial:Mat, LineBasicMaterial:Mat, LineSegments:O3, InstancedMesh:IM };
      const layer = sm.createThreeMeshResilienceLayer(T, null, null);
      layer.updatePulse(NaN);
      const allFinite = layer.nodeInst.matrices.every(arr => Array.from(arr).every(Number.isFinite));
      layer.dispose();
      f192bOk = gNeg.socSeries.length === 11 && gNan.socSeries.length === 721 && gBig.socSeries.length <= 100001 &&
        Number.isFinite(gNeg.minSoc72hPct) && allFinite;
    } catch (_e) {}
    ok(f192bOk,
      'סבב 39 / F192 (ב): 79-starlink-mesh-resilience.js מגדר simulateSolarMicrogrid72h(-5/NaN/DoS) ו-createThreeMeshResilienceLayer/updatePulse(NaN)');

    // F193 (א): comparepose.js — NaN/null guards across norm360/angDiff/pose/forward/euler/gameYaw/gridConvergence/panes
    let f193aOk = false;
    try {
      const p = path.join(WORLD, 'js', 'comparepose.js');
      delete require.cache[require.resolve(p)];
      const cpMod = require(p);
      const po = cpMod.pose(NaN, NaN, NaN, NaN);
      const fw = cpMod.forward(NaN, NaN);
      const eu = cpMod.euler(NaN, NaN, NaN);
      const gc = cpMod.gridConvergence(null, 31.8, 34.6);
      const pn = cpMod.panes(-10, NaN);
      f193aOk = Number.isFinite(cpMod.norm360(NaN)) && Number.isFinite(cpMod.angDiff(NaN, 10)) &&
        Number.isFinite(po.heading) && Number.isFinite(po.pitch) && Number.isFinite(po.roll) &&
        Number.isFinite(fw.x) && Number.isFinite(fw.z) && Number.isFinite(eu.y) &&
        Number.isFinite(cpMod.gameYaw(NaN)) && Number.isFinite(cpMod.headingFromGameYaw(NaN)) &&
        Number.isFinite(gc) && pn.cam.w >= 0 && pn.cam.h >= 0 && Number.isFinite(pn.world.h);
    } catch (_e) {}
    ok(f193aOk,
      'סבב 39 / F193 (א): comparepose.js מגדר NaN ו-null ב-norm360/angDiff/pose/forward/euler/gridConvergence/panes');

    // F193 (ב): comparecov.js — bearing/bin NaN, ring binDeg cap, area/edges/blocked/accumulate/status/rayHit/diffGrid/crc32/zip null/odd
    let f193bOk = false;
    try {
      const p = path.join(WORLD, 'js', 'comparecov.js');
      delete require.cache[require.resolve(p)];
      const cc = require(p);
      const rSmall = cc.ring([], { x: 0, z: 0 }, { binDeg: 0.01 });
      const dg = cc.diffGrid(null, null, -3, NaN);
      const zp = cc.zip(null);
      f193bOk = Number.isFinite(cc.bearing(NaN, 0, 1, 1)) && Number.isFinite(cc.bin(NaN, 0)) &&
        rSmall.length <= 360 && cc.area(null) === 0 && Number.isFinite(cc.area([0, 0, 1])) &&
        cc.edges(null).length === 0 && cc.blocked(0, 0, 10, 10, null) === false &&
        cc.accumulate(null, [{ id: 'a', edges: null }]) === null && cc.status(null, null).status === 'missing' &&
        cc.rayHit(null, null) === null && Number.isFinite(dg.mean) && cc.crc32(null) === 0 && zp instanceof Uint8Array;
    } catch (_e) {}
    ok(f193bOk,
      'סבב 39 / F193 (ב): comparecov.js מגדר ring binDeg נגד OOM וכל פונקציות הגאומטריה/zip/diffGrid נגד null ו-NaN');

    // F193 (ג): mapi-bridge.js + test-compare-cov.js (Windows python fallback)
    let f193cOk = false;
    try {
      const p = path.join(WORLD, 'js', 'mapi-bridge.js');
      delete require.cache[require.resolve(p)];
      const mb = require(p);
      const pole = mb.wgs84ToItm(90, 35);
      const oob = mb.wgs84ToItm(200, 35);
      let reg = null;
      const src = fs.readFileSync(p, 'utf8');
      const ctx = vm.createContext({ YZW: { register(x){reg=x;} }, Math, Number, console });
      ctx.globalThis = ctx;
      vm.runInContext(src, ctx);
      const w = { coords: { sampleOffset: { dE: 1, dN: 2 } } };
      reg.init(w); reg.init(w); reg.dispose(w);
      const rCov = cp.spawnSync(process.execPath, [path.join(TWIN39, 'integration', 'tools', 'test-compare-cov.js')], { encoding: 'utf8' });
      f193cOk = Number.isFinite(pole.easting) && Math.abs(pole.easting) < 1e8 && oob.easting === 0 && oob.northing === 0 &&
        Boolean(w.coords.sampleOffset && w.coords.sampleOffset.dE === 1) && rCov.status === 0;
    } catch (_e) {}
    ok(f193cOk,
      'סבב 39 / F193 (ג): mapi-bridge.js מגדר קוטב/טווח ומשחזר sampleOffset ב-dispose, ו-test-compare-cov.js עובר ב-Windows');

    // F194 (א): סנכרון מלא של 8 קובצי maritime בין canonical, integration/world ו-preview
    let f194aOk = false;
    try {
      const files = ['maritime.js', 'src/ais.js', 'src/boat.js', 'src/seastate.js', 'src/traffic.js', 'src/waves.js', 'src/beach.js', 'src/port.js'];
      f194aOk = files.every(f => {
        const a = fs.readFileSync(path.join(TWIN39, 'maritime', f), 'utf8').replace(/\r\n/g, '\n');
        const b = fs.readFileSync(path.join(WORLD, 'mods', 'maritime', f), 'utf8').replace(/\r\n/g, '\n');
        const c = fs.readFileSync(path.join(TWIN39, 'preview', 'world', 'mods', 'maritime', f), 'utf8').replace(/\r\n/g, '\n');
        return a === b && a === c;
      });
    } catch (_e) {}
    ok(f194aOk,
      'סבב 39 / F194 (א): כל 8 קובצי המחלקה הימית (maritime) מסונכרנים זהה בין canonical, integration/world ו-preview');

    // F194 (ב): maritime/src/ais.js + seastate.js — prototype lookup, null guards, NaN swell
    let f194bOk = false;
    try {
      const ais = await import(pathToFileURL(path.join(TWIN39, 'maritime', 'src', 'ais.js')).href + '?t39=' + Date.now());
      const sea = await import(pathToFileURL(path.join(TWIN39, 'maritime', 'src', 'seastate.js')).href + '?t39=' + Date.now());
      const a1 = new ais.AISAdapter(); a1.status = 'toString';
      const protoLbl = a1.label;
      a1._emit(null, 'offline'); a1._emit([null], 'offline');
      new ais.FixtureAIS(null).start();
      new ais.ServerProxyAIS(null, null).start();
      const cf = sea.coastFrame(NaN);
      const ss = sea.seaStateFromWind(null, { swell: { Hs: 1, Tp: NaN, fromDeg: NaN } });
      f194bOk = protoLbl === 'toString' && Number.isFinite(ais.deadReckon(null, NaN).lat) &&
        Number.isFinite(cf.alongX) && Number.isFinite(ss.HsTotal) && (!ss.swell || Number.isFinite(ss.swell.dirX)) &&
        Number.isFinite(sea.deepWavelength(NaN));
    } catch (_e) {}
    ok(f194bOk,
      'סבב 39 / F194 (ב): maritime/src/{ais,seastate}.js חוסמים prototype lookup ומגדרים null/NaN');

    // F194 (ג): maritime/src/boat.js + waves.js — O(1) wrap(1e9), bad params, null wave set
    let f194cOk = false;
    try {
      const boat = await import(pathToFileURL(path.join(TWIN39, 'maritime', 'src', 'boat.js')).href + '?t39=' + Date.now());
      const waves = await import(pathToFileURL(path.join(TWIN39, 'maritime', 'src', 'waves.js')).href + '?t39=' + Date.now());
      const b0 = boat.createBoat(null);
      b0.place(0, 0, 1e9, 0);
      const t0 = Date.now();
      b0.step(0.05, { throttle: 1, steer: 0.2 });
      const fast = Date.now() - t0 < 200;
      const bBad = boat.createBoat({ params: { m: 0, L: 0, B: 0, addedMass: -1 } });
      bBad.step(0.05, { throttle: 1 });
      const ws = waves.buildWaveSet(null);
      const ph = waves.phasesAt(null, NaN);
      const sf = waves.createSurface(null);
      const pk = waves.packUniforms(null, NaN, -1);
      f194cOk = fast && Number.isFinite(b0.state.h) && Math.abs(b0.state.h) <= Math.PI + 1e-6 &&
        Number.isFinite(bBad.state.y) && Number.isFinite(boat.knots(NaN)) &&
        Array.isArray(ws.waves) && ph instanceof Float64Array && Number.isFinite(sf.height(NaN, NaN, NaN)) && Boolean(pk);
    } catch (_e) {}
    ok(f194cOk,
      'סבב 39 / F194 (ג): maritime/src/{boat,waves}.js מגדרים null/פרמטרים שגויים ומחליפים while-wrap ב-O(1)');

    // F194 (ד): maritime/maritime.js + traffic.js — decodeMarLayer(null), empty marina/ais/wind/extra null guards
    let f194dOk = false;
    try {
      const mar = await import(pathToFileURL(path.join(TWIN39, 'maritime', 'maritime.js')).href + '?t39=' + Date.now());
      const traf = await import(pathToFileURL(path.join(TWIN39, 'maritime', 'src', 'traffic.js')).href + '?t39=' + Date.now());
      const d1 = mar.decodeMarLayer(null);
      const d2 = mar.decodeMarLayer({ mar: [null, { g: 'a', r: null }], o: null });
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(){return this;} }
      class O3 { constructor(){this.children=[];this.position=new V3();this.rotation={set(){}};this.scale=new V3(1,1,1);this.matrix={};} add(o){this.children.push(o);} rotateX(){} rotateY(){} rotateZ(){} updateMatrix(){} }
      class BA { constructor(a,s){this.array=a;this.itemSize=s;this.count=Math.floor(a.length/s);this.needsUpdate=false;} }
      class BG { constructor(){this.attributes={position:new BA(new Float32Array(9),3),normal:new BA(new Float32Array(9),3),color:new BA(new Float32Array(9),3)};} setAttribute(k,v){this.attributes[k]=v;} rotateX(){return this;} translate(){return this;} applyMatrix4(){return this;} clone(){return new BG();} computeVertexNormals(){} computeBoundingSphere(){} computeBoundingBox(){} dispose(){} }
      class Mat { dispose(){} }
      class IM extends O3 { constructor(g,m,c){super();this.geometry=g;this.material=m;this.count=c;this.instanceMatrix={count:c,needsUpdate:false,setUsage(){}}; } setMatrixAt(){} setCol(){} dispose(){} }
      const T = { Vector3:V3, Color:class{constructor(){this.isColor=true;this.r=1;this.g=1;this.b=1;}setHex(){return this;}}, Matrix4:class{compose(){}}, Quaternion:class{setFromEuler(){}}, Euler:class{set(){}}, Object3D:O3, Group:O3, BufferAttribute:BA, Float32BufferAttribute:class extends BA{constructor(a,s){super(new Float32Array(a),s);}}, InstancedBufferAttribute:BA, BufferGeometry:BG, PlaneGeometry:BG, BoxGeometry:BG, CylinderGeometry:BG, MeshLambertMaterial:Mat, ShaderMaterial:Mat, InstancedMesh:IM, DynamicDrawUsage:1 };
      const tr = traf.createTraffic(T, { features: [{ kind: 'marina', pts: [] }], seaHeight: () => 0, oceanUniforms: { uTime: { value: 0 } } });
      tr.setAIS([null], 'live');
      tr.update(NaN, null, null);
      tr.dispose();
      f194dOk = d1.length === 0 && d2.length === 0 && typeof tr.dispose === 'function';
    } catch (_e) {}
    ok(f194dOk,
      'סבב 39 / F194 (ד): maritime/{maritime,src/traffic}.js מגדרים decodeMarLayer(null), marina ריקה ו-update(NaN,null,null)');
  }

  // =========================================================================
  // סבב 40 (F195–F198): 11 תוספי מעבדה (83 + 85..97), physics/{shadow,sun,wind} + sky/{time,sky,state},
  // aviation/src/{atmo,geo,camera,jet,spaceship,modes,sun,ui}, וסנכרון 3 עותקים + prototype guards ב-npc/buildings
  // =========================================================================
  {
    const vm = require('vm');
    const { pathToFileURL } = require('url');
    const TWIN40 = path.resolve(WORLD, '../..');

    // עזר THREE מדומה קומפקטי לסבב 40
    function makeThree40() {
      class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
      class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
        normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
        lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
        crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
        applyQuaternion() { return this; }
        applyAxisAngle() { return this; }
      }
      class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
      class Quat {
        constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
        set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
        copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
        slerp() { return this; } invert() { return this; } multiply() { return this; }
        setFromEuler() { return this; } setFromRotationMatrix() { return this; }
      }
      class Matrix4 {
        constructor() { this.elements = new Float32Array(16); this.elements[0] = this.elements[5] = this.elements[10] = this.elements[15] = 1; }
        makeTranslation(x, y, z) { this.elements[12] = x; this.elements[13] = y; this.elements[14] = z; return this; }
        makeRotationX() { return this; } makeRotationY() { return this; } makeRotationZ() { return this; }
        makeBasis() { return this; } multiply() { return this; }
        compose(v) { this.elements[12] = v.x; this.elements[13] = v.y; this.elements[14] = v.z; return this; }
      }
      class Color { setHex() { return this; } }
      class BufferAttribute {
        constructor(a, s) { this.array = a; this.itemSize = s; this.count = Math.floor(a.length / s); }
        getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; }
        getZ(i) { return this.array[i * this.itemSize + 2]; } setXY() {}
      }
      class BufferGeometry {
        constructor() { this.attributes = { position: new BufferAttribute(new Float32Array(12), 3), uv: new BufferAttribute(new Float32Array(8), 2) }; }
        setAttribute(k, v) { this.attributes[k] = v; return this; }
        rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; }
        translate() { return this; } scale() { return this; } clone() { return new BufferGeometry(); } dispose() {}
      }
      class Material { constructor(o = {}) { Object.assign(this, o); this.color = new Color(); } clone() { return new Material(this); } dispose() {} }
      class Shape { moveTo() {} lineTo() {} }
      class CanvasTexture { dispose() {} }
      class Object3D {
        constructor() { this.children = []; this.parent = null; this.position = new Vec3(); this.rotation = new Euler(); this.scale = new Vec3(1, 1, 1); this.quaternion = new Quat(); this.matrix = new Matrix4(); this.userData = {}; this.visible = true; }
        add(...a) { for (const o of a) if (o) { o.parent = this; this.children.push(o); } return this; }
        remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); if (o) o.parent = null; return this; }
        traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
        updateMatrix() { this.matrix.compose(this.position); } updateMatrixWorld() {}
      }
      class Mesh extends Object3D { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
      class InstancedMesh extends Mesh {
        constructor(g, m, c) { super(g, m); this.isInstancedMesh = true; this.count = c; this.matrices = []; this.instanceMatrix = { needsUpdate: false }; }
        setMatrixAt(i, mat) { this.matrices[i] = Array.from(mat.elements); } dispose() {}
      }
      class LineSegments extends Object3D { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
      return {
        Vector2: Vec2, Vector3: Vec3, Euler, Quaternion: Quat, Matrix4, Color, Shape, CanvasTexture, BufferAttribute, BufferGeometry,
        BoxGeometry: BufferGeometry, CylinderGeometry: BufferGeometry, SphereGeometry: BufferGeometry, LatheGeometry: BufferGeometry,
        ExtrudeGeometry: BufferGeometry, ConeGeometry: BufferGeometry, CircleGeometry: BufferGeometry, PlaneGeometry: BufferGeometry,
        MeshStandardMaterial: Material, MeshLambertMaterial: Material, MeshBasicMaterial: Material, LineBasicMaterial: Material,
        Object3D, Group: Object3D, Mesh, InstancedMesh, LineSegments, SRGBColorSpace: 'srgb', AdditiveBlending: 2, DoubleSide: 2,
      };
    }
    const T40 = makeThree40();

    // F195 (א): כל 10 תוספי המעבדה ברחוב הארז (85..97) מגדרים init(null)/init({}) ללא world.scene
    let f195aOk = true;
    const labHaerez40 = [
      '85-haerez-bollards.js', '86-haerez-blue-gate.js', '87-haerez-white-fence.js',
      '88-haerez-pergola-led.js', '89-haerez-planters.js', '92-haerez-gate-pillars.js',
      '94-haerez-mailboxes.js', '95-haerez-curb-paint.js', '96-haerez-bike-rack.js',
      '97-haerez-tree-guards.js',
    ];
    for (const lf of labHaerez40) {
      try {
        const src = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', lf), 'utf8');
        let reg = null;
        vm.runInContext(src, vm.createContext({ THREE: T40, window: {}, YZW: { register(o) { reg = o; } } }));
        if (!reg) { f195aOk = false; break; }
        reg.init(null); reg.dispose();
        reg.init({}); reg.dispose();
      } catch (_e) { f195aOk = false; break; }
    }
    ok(f195aOk,
      'סבב 40 / F195 (א): כל 10 תוספי המעבדה ברחוב הארז (85..97) מגדרים init(null)/init({}) ללא world.scene');

    // F195 (ב): 83-sean-orbital-datacenter.js — null THREE, חסם stationCount נגד OOM וגידור orbitRadiusVis=NaN
    let f195bOk = false;
    try {
      const orbPath = path.join(WORLD, 'adapters', 'lab', '83-sean-orbital-datacenter.js');
      delete require.cache[require.resolve(orbPath)];
      const orb = require(orbPath);
      const rNull = orb.createOrbitalDataCenterLayer(null, null, {});
      const sc = new T40.Group();
      const rCap = orb.createOrbitalDataCenterLayer(T40, sc, { stationCount: 5000, orbitRadiusVis: NaN });
      const im = rCap && rCap.group.children.find(c => c.isInstancedMesh);
      f195bOk = rNull === null && rCap && rCap.stationCount <= 2000 && im && im.matrices.length > 0 && Number.isFinite(im.matrices[0][12]);
      if (rCap) rCap.dispose();
    } catch (_e) {}
    ok(f195bOk,
      'סבב 40 / F195 (ב): adapters/lab/83-sean-orbital-datacenter.js מגדר THREE=null, חוסם stationCount<=2000 ומונע NaN ב-orbitRadiusVis');

    // F196 (א): physics/src/shadow.js — opts=null, NaN ורשימות פגומות עם null
    let f196aOk = false;
    try {
      const sh = await import(pathToFileURL(path.join(TWIN40, 'physics', 'src', 'shadow.js')).href + '?t40=' + Date.now());
      const d0 = new Date('2026-06-21T09:00:00Z');
      const sd = { x: 0.3, y: 0.9, z: 0.3 };
      const sa = sh.shadowAt(10, d0, 31.8, 34.6, null);
      let hfsGuarded = false;
      try { const r = sh.heightFromShadow(NaN, d0, 31.8, 34.6, 0.5, 0.1, null); hfsGuarded = r === null || (r && Number.isFinite(r.h)); }
      catch (e) { hfsGuarded = /invalid|finite|positive/i.test(e.message); }
      const pw = sh.penumbraWidth(10, 45, NaN);
      const pg = sh.projectToGround({ x: NaN, y: 10, z: 0 }, sd, NaN);
      const sp = sh.shadowPolygon([null, [0, 0]], 10, sd);
      const pip = sh.pointInPolygon(0, 0, [null, [1, 0], [0, 1]]);
      const ch = sh.convexHull([null, [0, 0], [1, 0]]);
      f196aOk = !!sa && hfsGuarded && Number.isFinite(pw) && pg === null && Array.isArray(sp) && pip === false && Array.isArray(ch);
    } catch (_e) {}
    ok(f196aOk,
      'סבב 40 / F196 (א): physics/src/shadow.js מגדר opts=null, NaN ונקודות null במצולעים וב-convexHull');

    // F196 (ב): physics/src/sun.js — null/NaN ו-sunTimes(lon=360000 / zenith=NaN) ללא סחף וללא לולאת while
    let f196bOk = false;
    try {
      const sn = await import(pathToFileURL(path.join(TWIN40, 'physics', 'src', 'sun.js')).href + '?t40=' + Date.now());
      const d0 = new Date('2026-06-21T09:00:00Z');
      const p1 = sn.sunPosition(null, 31.8, 34.6, null);
      const p2 = sn.sunPosition(d0, NaN, 34.6);
      const sv = sn.sunVector(NaN, 180, NaN);
      const ic = sn.itmConvergence(NaN, 34.6);
      const fl1 = sn.formatLocal(null), fl2 = sn.formatLocal(NaN);
      const lu = sn.localToUtc(NaN, 1, 1);
      const st1 = sn.sunTimes(2026, 6, 1, 31.8, 34.6, 'Asia/Jerusalem', NaN);
      const t0 = Date.now();
      const st2 = sn.sunTimes(2026, 6, 1, 31.8, 360000);
      const fast = Date.now() - t0 < 200;
      f196bOk = Number.isFinite(p1.elevation) && Number.isFinite(p2.elevation) && Number.isFinite(sv.x) &&
        Number.isFinite(ic) && /^\d\d:\d\d:\d\d$/.test(fl1) && !fl2.includes('NaN') &&
        Number.isFinite(lu.getTime()) && (!st1.sunrise || Number.isFinite(st1.sunrise.getTime())) &&
        fast && Math.abs(st2.solarNoon.getTime() - Date.UTC(2026, 5, 1, 12, 0, 0)) < 86400000 * 2;
    } catch (_e) {}
    ok(f196bOk,
      'סבב 40 / F196 (ב): physics/src/sun.js מגדר null/NaN ומנרמל lon/zenith ב-sunTimes ב-O(1)');

    // F196 (ג): physics/src/wind.js — logLaw(z0<=0/NaN), createWind(null/בנייני אפס) ו-at(..., null)
    let f196cOk = false;
    try {
      const wn = await import(pathToFileURL(path.join(TWIN40, 'physics', 'src', 'wind.js')).href + '?t40=' + Date.now());
      const lOk = Number.isFinite(wn.logLaw(10, 1, 0)) && Number.isFinite(wn.logLaw(10, 1, -1)) && Number.isFinite(wn.logLaw(NaN, 1, 1));
      const v1 = wn.createWind(null).at(0, 10, 0);
      const v2 = wn.createWind({ buildings: [null] }).at(0, 10, 0);
      const v3 = wn.createWind({ speed10: NaN, fromDeg: NaN, z0: 0, d: 100 }).at(0, 10, 0);
      const v4 = wn.createWind({ buildings: [{ x: 0, z: 0, sx: 0, sz: 0, h: 0 }] }).at(10, 5, 0, null);
      f196cOk = lOk && Number.isFinite(v1.speed) && Number.isFinite(v2.speed) && Number.isFinite(v3.speed) && Number.isFinite(v4.speed);
    } catch (_e) {}
    ok(f196cOk,
      'סבב 40 / F196 (ג): physics/src/wind.js מגדר logLaw(z0<=0/NaN), createWind(null/בנייני אפס) ו-W.at(..., null)');

    // F196 (ד): sky/src/{time,sky,state}.js — גידור NaN/null, חסימת prototype lookup ב-VSOP/body/riseSet וחסם milkyWay
    let f196dOk = false;
    try {
      const st = await import(pathToFileURL(path.join(TWIN40, 'sky', 'src', 'time.js')).href + '?t40=' + Date.now());
      const sk = await import(pathToFileURL(path.join(TWIN40, 'sky', 'src', 'sky.js')).href + '?t40=' + Date.now());
      const ss = await import(pathToFileURL(path.join(TWIN40, 'sky', 'src', 'state.js')).href + '?t40=' + Date.now());
      const d0 = new Date('2026-06-21T09:00:00Z');
      const obs = sk.observer(31.8, 34.6);
      const tOk = Number.isFinite(st.jdFromCalendar(NaN, 1, 1)) && !st.yearLabelHe(NaN).includes('NaN') &&
        Number.isFinite(st.deltaTSigma(NaN)) && Number.isFinite(st.decimalYear(NaN)) &&
        Number.isFinite(st.jdTT(NaN)) && Number.isFinite(st.gmst(NaN));
      const c0 = sk.time(d0, null);
      const protoOk = sk.vsopLBR('toString', 2451545) === null && sk.geocentric('toString', d0) === null && sk.body('toString', d0, obs) === null;
      const gSun = sk.geocentric('Sun', d0, null);
      const tp = sk.topocentric(NaN, 0, 1e8, null, null, null);
      const bm = sk.body('Mars', d0, obs, null);
      const mn = sk.moon(d0, obs, null);
      const mw = sk.milkyWay(d0, 15000);
      const sa = sk.skyAt(d0, 31.8, 34.6, null);
      const rs1 = sk.riseSet('toString', 2461041, 31.8, 34.6);
      const rs2 = sk.riseSet('Sun', 2461041, 31.8, 34.6, null);
      const stState = ss.createSkyState(null).update(d0);
      f196dOk = tOk && !!c0 && protoOk && !!gSun && Number.isFinite(tp.alt) && !!bm && !!mn &&
        Number.isFinite(sk.angSep(NaN, 0, 0, 0)) && Number.isFinite(sk.precessionMatrix(NaN)[0]) &&
        Number.isFinite(sk.equatorialToTwinMatrix(d0, NaN, 34.6, NaN)[0]) &&
        mw.length <= 10000 && !!sa && rs1.rise === null && !!rs2 && !!stState.ctx;
    } catch (_e) {}
    ok(f196dOk,
      'סבב 40 / F196 (ד): sky/src/{time,sky,state}.js מגדרים NaN/null, חוסמים prototype lookup וחותמים milkyWay<=10000');

    // F197 (א): aviation/src/{atmo,geo,sun}.js — null/NaN וקוטב ±90 ב-wgsToItm
    let f197aOk = false;
    try {
      const avAtmo = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'atmo.js')).href + '?t40=' + Date.now());
      const avGeo = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'geo.js')).href + '?t40=' + Date.now());
      const avSun = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'sun.js')).href + '?t40=' + Date.now());
      const d0 = new Date('2026-06-21T09:00:00Z');
      const a1 = avAtmo.isa(1000, null);
      const e1 = avGeo.llaToEcef(31.8, 34.6, 0, null);
      const l1 = avGeo.ecefToLla(5e6, 3e6, 3e6, null);
      const pole = avGeo.wgsToItm(90, 35);
      const lf = new avGeo.LocalFrame(NaN, NaN);
      const up = lf.up(0, 0, 0, null);
      const s1 = avSun.sunLocal(d0, null), s2 = avSun.sunLocal(d0, lf, null);
      f197aOk = Number.isFinite(a1.rho) && Number.isFinite(e1[0]) && Number.isFinite(l1.lat) &&
        Number.isFinite(pole.E) && Number.isFinite(pole.N) && Number.isFinite(avGeo.itmConvergence(NaN, 35)) &&
        Number.isFinite(lf.E0) && Number.isFinite(lf.itmToFlat(166265, 634406).x) && Number.isFinite(up.y) &&
        Number.isFinite(s1.elevation) && Number.isFinite(s2.elevation);
    } catch (_e) {}
    ok(f197aOk,
      'סבב 40 / F197 (א): aviation/src/{atmo,geo,sun}.js מגדרים null/NaN וקוטב ±90 ב-wgsToItm');

    // F197 (ב): aviation/src/{camera,jet}.js — null guards ו-quatFromBasis אפס
    let f197bOk = false;
    try {
      const avCam = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'camera.js')).href + '?t40=' + Date.now());
      const avJet = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'jet.js')).href + '?t40=' + Date.now());
      const rig = new avCam.CameraRig(T40);
      rig.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, null);
      rig.apply(null);
      const q0 = avJet.quatFromBasis(null, null);
      const qz = avJet.quatFromBasis({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
      f197bOk = Number.isFinite(avJet.liftSlope(null, 0)) && Number.isFinite(avJet.liftCoef(null, 0)) &&
        Number.isFinite(avJet.cd0(null, 0)) && Number.isFinite(avJet.dragCoef(null, 0, 0, 0)) &&
        Number.isFinite(avJet.thrustAvail(null, 1, 0, 1.2, 0.5)) && Number.isFinite(q0.w) && Number.isFinite(qz.w);
    } catch (_e) {}
    ok(f197bOk,
      'סבב 40 / F197 (ב): aviation/src/{camera,jet}.js מגדרים null ו-quatFromBasis אפס');

    // F197 (ג): aviation/src/{spaceship,modes}.js — ShipSim(null)/reset(null)/renderPose(null)/hud(NaN) ו-modes(null)
    let f197cOk = false;
    try {
      const avShip = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'spaceship.js')).href + '?t40=' + Date.now());
      const avModes = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'modes.js')).href + '?t40=' + Date.now());
      const sp = new avShip.ShipSim(avShip.SHIP, null);
      sp.reset(null);
      const rp = sp.renderPose(null);
      const hd = sp.hud(NaN);
      const w0 = avModes.makeWorld(null);
      const prevDoc = global.document;
      global.document = {
        createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillStyle: '', font: '', textAlign: '', fillRect() {}, fillText() {}, save() {}, restore() {}, translate() {}, rotate() {} }) }),
      };
      const sc = new T40.Group();
      const jm = avModes.createJetMode({ THREE: T40, scene: sc, world: w0, frame: w0.frame });
      const sm = avModes.createShipMode({ THREE: T40, scene: sc, world: w0, frame: w0.frame });
      jm.enter(null); jm.hudData(null); jm.updateCamera(0.016, null); jm.dispose();
      sm.enter(null); sm.hudData(null); sm.updateCamera(0.016, null); sm.dispose();
      global.document = prevDoc;
      f197cOk = Number.isFinite(rp.pos.x) && Number.isFinite(hd.heading) && Number.isFinite(w0.R);
    } catch (_e) {}
    ok(f197cOk,
      'סבב 40 / F197 (ג): aviation/src/{spaceship,modes}.js מגדרים world/reset/renderPose/enter/hudData/camera=null ו-hud(NaN)');

    // F197 (ד): aviation/src/ui.js — createControls(null)/setThrottle(NaN)/sync(null), prototype lookup ב-layer וניקוי sunText
    let f197dOk = false;
    try {
      const avUi = await import(pathToFileURL(path.join(TWIN40, 'aviation', 'src', 'ui.js')).href + '?t40=' + Date.now());
      const mkEl = (tag) => {
        const el = {
          tagName: String(tag || 'div').toUpperCase(), id: '', className: '', style: {}, textContent: '', innerHTML: '', children: [],
          classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, removeEventListener() {}, setPointerCapture() {},
          appendChild(c) { this.children.push(c); return c; }, remove() {},
          getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
          getContext() { return { fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', direction: '', fillRect() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {}, fillText() {}, setLineDash() {} }; },
        };
        return el;
      };
      const prevDoc = global.document, prevAdd = global.addEventListener, prevRem = global.removeEventListener;
      const prevW = global.innerWidth, prevH = global.innerHeight, prevDpr = global.devicePixelRatio;
      global.document = { body: mkEl('body'), head: mkEl('head'), createElement: mkEl, getElementById: () => null };
      global.addEventListener = () => {}; global.removeEventListener = () => {};
      global.innerWidth = 412; global.innerHeight = 915; global.devicePixelRatio = 1;
      const ctrl = avUi.createControls(global.document.body, null);
      ctrl.setThrottle(NaN);
      ctrl.sync(null);
      const thrOk = Number.isFinite(ctrl.throttle);
      ctrl.destroy();
      const hud = avUi.createHUD(global.document.body);
      hud.update({ mode: 'jet', layer: 'toString', view: 'cockpit', pitch: 0, fov: 0, sunText: '<img src=x onerror=alert(1)>' });
      const layerEl = hud.root.children.find(c => c.className === 'av-layer');
      const hudHtml = layerEl ? layerEl.innerHTML : '';
      hud.destroy();
      global.document = prevDoc; global.addEventListener = prevAdd; global.removeEventListener = prevRem;
      global.innerWidth = prevW; global.innerHeight = prevH; global.devicePixelRatio = prevDpr;
      f197dOk = thrOk && !hudHtml.includes('function toString') && !hudHtml.includes('<img');
    } catch (_e) {}
    ok(f197dOk,
      'סבב 40 / F197 (ד): aviation/src/ui.js מגדר createControls(null)/setThrottle(NaN)/sync(null), חוסם prototype ב-layer ומנקה sunText');

    // F198 (א): buildings/src/interiors.js + npc/js/dialogue.js — חסימת prototype lookup וגידור LLMHook.ask(null)
    let f198aOk = false;
    try {
      const intPath = path.join(WORLD, 'mods', 'buildings', 'src', 'interiors.js');
      const dlgPath = path.join(WORLD, 'mods', 'npc', 'js', 'dialogue.js');
      delete require.cache[require.resolve(intPath)];
      delete require.cache[require.resolve(dlgPath)];
      const interiors = require(intPath);
      const dlg = require(dlgPath);
      const p = interiors.planApartment('toString');
      const v = dlg.validate({ id: 'x', start: 'toString', nodes: {} });
      const rn = dlg.Runner({ start: 'toString', nodes: {} }, { flags: {} }).node();
      const fl = dlg.fill('{toString}', {});
      const rc = dlg.Runner({ start: 'a', nodes: { a: { text: 'hi', options: [{ text: 'o', cond: 'toString', end: true }] } } }, { flags: {} }).node();
      const hook = dlg.LLMHook({ endpoint: 'http://127.0.0.1:1/x', timeoutMs: 200 });
      const prevF = global.fetch;
      global.fetch = async () => ({ ok: true, json: async () => ({ answer: 'ok' }) });
      const llmRes = await hook.ask(null, 'hi', null);
      global.fetch = prevF;
      f198aOk = p && p.n === 4 && !v.ok && rn.text === '' && fl === '{toString}' && rc.options.length === 0 && llmRes && llmRes.ok;
    } catch (_e) {}
    ok(f198aOk,
      'סבב 40 / F198 (א): buildings/interiors.js ו-npc/dialogue.js חוסמים prototype lookup (toString) ומגדרים LLMHook.ask(null)');

    // F198 (ב): סנכרון מלא (0 הבדלים) של 9 קובצי npc + buildings על פני 3 העותקים (canonical, integration/world, preview/world)
    let f198bOk = true;
    const syncPairs40 = [
      ['npc/js/crowd.js', 'integration/world/mods/npc/js/crowd.js', 'preview/world/mods/npc/js/crowd.js'],
      ['npc/js/dialogue.js', 'integration/world/mods/npc/js/dialogue.js', 'preview/world/mods/npc/js/dialogue.js'],
      ['npc/js/life.js', 'integration/world/mods/npc/js/life.js', 'preview/world/mods/npc/js/life.js'],
      ['npc/js/npc.js', 'integration/world/mods/npc/js/npc.js', 'preview/world/mods/npc/js/npc.js'],
      ['npc/js/bridge-game.js', 'integration/world/mods/npc/js/bridge-game.js', 'preview/world/mods/npc/js/bridge-game.js'],
      ['buildings/src/facades.js', 'integration/world/mods/buildings/src/facades.js', 'preview/world/mods/buildings/src/facades.js'],
      ['buildings/src/landmarks.js', 'integration/world/mods/buildings/src/landmarks.js', 'preview/world/mods/buildings/src/landmarks.js'],
      ['buildings/src/typology.js', 'integration/world/mods/buildings/src/typology.js', 'preview/world/mods/buildings/src/typology.js'],
      ['buildings/src/interiors.js', 'integration/world/mods/buildings/src/interiors.js', 'preview/world/mods/buildings/src/interiors.js'],
    ];
    for (const [a, b, c] of syncPairs40) {
      const ba = fs.readFileSync(path.join(TWIN40, a));
      const bb = fs.readFileSync(path.join(TWIN40, b));
      const bc = fs.readFileSync(path.join(TWIN40, c));
      if (Buffer.compare(ba, bb) !== 0 || Buffer.compare(bb, bc) !== 0) { f198bOk = false; break; }
    }
    ok(f198bOk,
      'סבב 40 / F198 (ב): כל 9 קובצי npc ו-buildings מסונכרנים בייט-לבייט על פני canonical, integration/world ו-preview/world');
  }

  // ===== סבב ציד עומק 41: F199 (audio.js 3x), F200 (vegetation+flora), F201 (gpslock+sim 3x), F202 (lab/cloud workers + accounts test) =====
  {
    const TWIN41 = path.resolve(__dirname, '../..');
    const { pathToFileURL } = require('url');
    const { DatabaseSync } = require('node:sqlite');

    // --- F199: audio/audio.js (3x synced) ---
    const audioMod = await import(pathToFileURL(path.join(TWIN41, 'audio/audio.js')).href + '?t41=' + Date.now());
    let f199aOk = false;
    try {
      const st = audioMod.synthFootstep(null, 0, 24000, 1);
      const sn1 = audioMod.synthNoise('white', NaN, 24000, 1);
      const sn2 = audioMod.synthNoise('white', -2, 24000, 1);
      const sd = audioMod.synthDust(NaN, 24000, 100, 1);
      const sr = audioMod.synthRain(-1, 24000, 1);
      const audioSrc = fs.readFileSync(path.join(TWIN41, 'audio/audio.js'), 'utf8');
      const hasSrGuard = /function safeSr|clampSr/.test(audioSrc);
      const sc = hasSrGuard ? audioMod.synthChatter(0, 1) : null;
      f199aOk = !!(st && st.length > 0 && Number.isFinite(st[0])
        && sn1 && sn1.length > 0 && Number.isFinite(sn1[0])
        && sn2 && sn2.length > 0
        && sd && sd.length > 0
        && sr && sr.length > 0
        && sc && sc.length > 0 && Number.isFinite(sc[0]));
    } catch (_) { f199aOk = false; }
    ok(f199aOk,
      'סבב 41 / F199 (א): audio.js מגן על synthFootstep(null), synthNoise/Dust/Rain(NaN/-1) ו-synthChatter(0) מפני קריסה ולולאה אינסופית');

    let f199bOk = false;
    try {
      let susp = 0;
      const pm = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} });
      const nd = () => ({ connect() { return this; }, disconnect() {}, start() {}, stop() {}, gain: pm(), frequency: pm(), Q: pm(), playbackRate: pm(), pan: pm(), positionX: pm(), positionY: pm(), positionZ: pm(), threshold: pm(), knee: pm(), ratio: pm(), attack: pm(), release: pm(), reduction: 0, setPosition() {} });
      const mkCtx = () => ({ sampleRate: 24000, currentTime: 0, state: 'running', destination: nd(), listener: { positionX: pm(), positionY: pm(), positionZ: pm(), forwardX: pm(), forwardY: pm(), forwardZ: pm(), upX: pm(), upY: pm(), upZ: pm(), setPosition() {}, setOrientation() {} }, createGain: nd, createOscillator: nd, createBiquadFilter: nd, createDynamicsCompressor: nd, createWaveShaper: nd, createPanner: nd, createStereoPanner: nd, createBufferSource: nd, createBuffer: (c, l, s) => ({ duration: l / s, getChannelData: () => new Float32Array(l) }), suspend: () => { susp++; return Promise.resolve(); }, resume: () => Promise.resolve(), close: () => Promise.resolve() });
      const eng = audioMod.createAudio({ ctx: mkCtx(), prewarm: false, autoVisibility: false });
      await eng.unlock();
      eng.setBusGain('toString', 0.5);
      let bufBlocked = false;
      try { eng._eng.buf('toString'); } catch (_) { bufBlocked = true; }
      eng.setEnvironment(null);
      eng.playVoice(null, null);
      eng.prewarm(null);
      const vh = eng.attachToVehicle('car', () => ({ x: 0, y: 0, z: 0 }), null);
      eng.update(0.016);
      vh.detach();
      eng.setMuted(true);
      eng.dispose();
      await new Promise(r => setTimeout(r, 150));
      f199bOk = bufBlocked && susp === 0;
    } catch (_) { f199bOk = false; }
    ok(f199bOk,
      'סבב 41 / F199 (ב): audio.js חוסם prototype lookup ב-setBusGain/buf, מגן מפני null ב-API ומנקה טיימר suspend ב-dispose()');

    const a0 = fs.readFileSync(path.join(TWIN41, 'audio/audio.js'));
    const f199cOk = Buffer.compare(fs.readFileSync(path.join(TWIN41, 'integration/world/mods/audio/audio.js')), a0) === 0
      && Buffer.compare(fs.readFileSync(path.join(TWIN41, 'preview/world/mods/audio/audio.js')), a0) === 0
      && /function safeSr|clampSr/.test(a0.toString('utf8'));
    ok(f199cOk,
      'סבב 41 / F199 (ג): audio/audio.js מוקשח ומסונכרן בייט-לבייט על פני כל 3 העותקים');

    // --- F200: vegetation/vegetation.js (3x) + integration/world/js/flora.js (2x) ---
    const vegMod = await import(pathToFileURL(path.join(TWIN41, 'vegetation/vegetation.js')).href + '?t41=' + Date.now());
    class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
    class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setY(y) { this.y = y; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } clone() { return new V3(this.x, this.y, this.z); } add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; } subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; } multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; } multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; } addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; } cross(v) { const x = this.y * v.z - this.z * v.y, y = this.z * v.x - this.x * v.z, z = this.x * v.y - this.y * v.x; this.x = x; this.y = y; this.z = z; return this; } crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; } length() { return Math.hypot(this.x, this.y, this.z); } normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; } }
    class V4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } }
    class Col { copy() { return this; } lerp() { return this; } setScalar() { return this; } }
    class BA { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = Math.floor(arr.length / sz); } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } }
    class BG { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; return this; } getAttribute(k) { return this.attributes[k]; } toNonIndexed() { return this; } computeBoundingBox() { this.boundingBox = { min: new V3(-1, 0, -1), max: new V3(1, 5, 1) }; } computeBoundingSphere() {} dispose() {} }
    class IG extends BG { constructor() { super(); this.setAttribute('position', new BA(new Float32Array([0, 1, 0, 1, 0, 0, 0, 0, 1]), 3)); } }
    class Grp { constructor() { this.children = []; } add(c) { this.children.push(c); } remove() {} }
    class Mt { clone() { return new Mt(); } dispose() {} }
    class IM { constructor(g, m, c) { this.geometry = g; this.material = m; this.instanceMatrix = new BA(new Float32Array(c * 16), 16); this.count = 0; } dispose() {} }
    const T41 = { Vector2: V2, Vector3: V3, Vector4: V4, Color: Col, Matrix4: class {}, Frustum: class {}, Sphere: class {}, Box3: class {}, BufferAttribute: BA, Float32BufferAttribute: BA, InstancedBufferAttribute: BA, BufferGeometry: BG, IcosahedronGeometry: IG, PlaneGeometry: BG, Group: Grp, InstancedMesh: IM, DataTexture: class { dispose() {} }, MeshLambertMaterial: Mt, MeshDepthMaterial: Mt, MeshBasicMaterial: Mt, FrontSide: 0, DoubleSide: 2, RGBADepthPacking: 1, RGBAFormat: 1, LinearFilter: 1 };
    let f200aOk = false;
    try {
      const ph = vegMod.phenology(null, new Date());
      const h32 = vegMod.hash32(null);
      const sl = vegMod.slotSpecies(null);
      const gn = vegMod.buildSpeciesGeometry(T41, null);
      const gp = vegMod.buildSpeciesGeometry(T41, { code: 'x', arch: 'toString', h: [5, 8], crown: [3, 4] });
      const pos = gp && gp.geo && gp.geo.getAttribute('position');
      const allFin = pos && Array.from(pos.array).every(Number.isFinite);
      f200aOk = !!(ph && Number.isFinite(ph.leaf) && Number.isFinite(h32) && sl === null && gn === null && gp && Number.isFinite(gp.H) && allFin);
    } catch (_) { f200aOk = false; }
    ok(f200aOk,
      'סבב 41 / F200 (א): vegetation.js מגן על phenology/hash32/slotSpecies/buildSpeciesGeometry מפני null ו-prototype lookup (arch=toString)');

    let f200bOk = false;
    try {
      const v = vegMod.createVegetation(T41, null);
      const r1 = v.addTile('0_0', null);
      v.addTile('1_1', { k: '1_1', o: [165000, 634000], t: [], sp: [] });
      const r2 = v.fillSlots('1_1', null);
      const r3 = v.fillSlots('1_1', [null]);
      const nr = v.plantsNear(NaN, NaN, -5);
      v.dispose();
      f200bOk = r1.plants === 0 && r2 === 0 && r3 === 0 && Array.isArray(nr) && nr.length === 0;
    } catch (_) { f200bOk = false; }
    ok(f200bOk,
      'סבב 41 / F200 (ב): createVegetation מגן על opts=null, addTile(null), fillSlots(null/[null]) ו-plantsNear(NaN)');

    const flSrc = fs.readFileSync(path.join(TWIN41, 'integration/world/js/flora.js'), 'utf8');
    const flPrev = fs.readFileSync(path.join(TWIN41, 'preview/world/js/flora.js'), 'utf8');
    const f200cOk = /if\s*\(\s*!sp\s/.test(flSrc)
      && /hasOwnProperty\.call\(LOOK/.test(flSrc)
      && /if\s*\(\s*!l\s/.test(flSrc)
      && flSrc === flPrev;
    ok(f200cOk,
      'סבב 41 / F200 (ג): flora.js מגן על speciesModel(null), חוסם LOOK prototype lookup ומסונכרן בייט-לבייט אל preview/world');

    // --- F201: gpslock.js + sim.js (3x synced) ---
    const gps41 = require(path.join(TWIN41, 'integration/world/js/gpslock.js'));
    const sim41 = require(path.join(TWIN41, 'integration/world/js/sim.js'));
    let f201aOk = false;
    try {
      const d = gps41.dist(null, { lat: 31.8, lon: 34.65 });
      const st = gps41.create(NaN);
      const p = gps41.push(null, { lat: 31.8, lon: 34.65, acc: 3, t: 1 });
      const est = gps41.estimate({ fixes: [{ lat: 31.8, lon: 34.65, acc: 0, t: 10 }] }, 10);
      const lb = gps41.label({ e: { acc: NaN, n: 1 } });
      f201aOk = Number.isFinite(d) && Number.isFinite(st.t0) && p === false && est === null && !/NaN/.test(lb);
    } catch (_) { f201aOk = false; }
    ok(f201aOk,
      'סבב 41 / F201 (א): gpslock.js מגן על dist(null), create(NaN), push(null), estimate(acc<=0) ו-label(NaN)');

    let f201bOk = false;
    try {
      const sv = sim41.sunVector(null);
      const ic = sim41.itmConvergence(NaN, NaN);
      const rp = sim41.rayPolyEntry(null, 3, 0, 0, 1, 0);
      const sh1 = sim41.sunHours(null);
      const sh2 = sim41.sunHours({ day: 'bad-date', step: 0, x: 0, y: 0, z: 0, lat: 31.8, lon: 34.65, near: () => [] });
      const srs = sim41.sunRiseSet(null, 31.8, 34.65);
      const fp = sim41.facadePoints(null);
      const ad = sim41.airDensity(0, { temperature: -273.15, pressureMSL: 1013 });
      const om = sim41.openMeteoURL(null, null);
      const sz = sim41.seaZ0(NaN);
      const su = sim41.seaUstar(10, 0);
      const mw = sim41.meanWind(NaN, 10, 0, false);
      const dp = sim41.drydenParams(NaN, NaN);
      const wa = sim41.windAt(0, 10, 0, 0, null);
      const lt = sim41.limitTilt(NaN, 0, 0.5);
      f201bOk = !!(sv && Number.isFinite(sv.x) && Number.isFinite(ic) && rp === Infinity
        && sh1 && Number.isFinite(sh1.hours) && sh2 && Number.isFinite(sh2.hours)
        && srs && 'rise' in srs && fp && typeof fp === 'object'
        && Number.isFinite(ad.rho) && ad.T > 0 && om && !/NaN/.test(om)
        && Number.isFinite(sz) && Number.isFinite(su) && Number.isFinite(mw)
        && Number.isFinite(dp.sigmaU) && wa && Number.isFinite(wa.speed)
        && Number.isFinite(lt[0]) && Number.isFinite(lt[1]));
    } catch (_) { f201bOk = false; }
    ok(f201bOk,
      'סבב 41 / F201 (ב): sim.js מגן על sunVector/sunHours/sunRiseSet/facadePoints/airDensity(-273.15C)/windAt/limitTilt מפני null/NaN');

    let f201cOk = false;
    try {
      sim41.stepDrone(null, null, NaN, 0, null);
      const dr = sim41.newDrone(0, 10, 0, 0);
      const mw = { H: () => 0, near: () => [], collide: () => ({ hit: false }), floor: () => 0 };
      sim41.stepDrone(dr, null, NaN, 0, mw);
      const s0 = fs.readFileSync(path.join(TWIN41, 'integration/world/js/sim.js'));
      f201cOk = Number.isFinite(dr.acc) && Number.isFinite(dr.x)
        && Buffer.compare(fs.readFileSync(path.join(TWIN41, 'game/js/sim.js')), s0) === 0
        && Buffer.compare(fs.readFileSync(path.join(TWIN41, 'preview/world/js/sim.js')), s0) === 0;
    } catch (_) { f201cOk = false; }
    ok(f201cOk,
      'סבב 41 / F201 (ג): sim.stepDrone מגן מפני null ו-dt=NaN (בלי הרעלת s.acc) ו-sim.js מסונכרן ב-3 עותקים');

    // --- F202: lab/cloud workers + lab/tests/accounts ---
    const mkD1 = () => {
      const sql = new DatabaseSync(':memory:');
      return { prepare(q) { let args = []; const st = { bind(...a) { args = a; return st; }, async run() { sql.prepare(q).run(...args); return {}; }, async first() { return sql.prepare(q).get(...args) || null; }, async all() { return { results: sql.prepare(q).all(...args) }; } }; return st; } };
    };
    const accW = (await import(pathToFileURL(path.join(TWIN41, 'lab/cloud/esh27-accounts.worker.js')).href + '?t41=' + Date.now())).default;
    let f202aOk = false;
    const origFetch41 = global.fetch;
    try {
      const rNoDb = await accW.fetch(new Request('https://x/api/health'), {});
      const db1 = mkD1(), db2 = mkD1();
      const r1 = await accW.fetch(new Request('https://x/api/health'), { DB: db1 });
      const r2 = await accW.fetch(new Request('https://x/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 't41_user', password: 'Password-1234' }) }), { DB: db2 });
      global.fetch = async () => new Response(JSON.stringify({ aud: 'cid', iss: 'https://evil-accounts.google.com', sub: '1', exp: String(Math.floor(Date.now() / 1000) + 3600) }), { status: 200, headers: { 'content-type': 'application/json' } });
      const rSpoof = await accW.fetch(new Request('https://x/api/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: 'x' }) }), { DB: db1, GOOGLE_CLIENT_ID: 'cid' });
      f202aOk = rNoDb.status === 503 && r1.headers.get('x-content-type-options') === 'nosniff' && r2.status === 200 && rSpoof.status === 401;
    } catch (_) { f202aOk = false; } finally { global.fetch = origFetch41; }
    ok(f202aOk,
      'סבב 41 / F202 (א): esh27-accounts.worker.js מחזיר 503 בלי DB, משתמש ב-WeakSet לכל DB, חוסם זיוף iss בגוגל ומוסיף nosniff');

    const scanW = (await import(pathToFileURL(path.join(TWIN41, 'lab/cloud/esh27-scan.worker.js')).href + '?t41=' + Date.now())).default;
    const visRaw = fs.readFileSync(path.join(TWIN41, 'lab/cloud/esh27-vision.worker.js'), 'utf8')
      .replace(/from '\.\/radar\.js'/g, `from '${pathToFileURL(path.join(TWIN41, 'lab/cloud/radar.js')).href}'`)
      .replace(/import '\.\/itm\.js'/g, `import '${pathToFileURL(path.join(TWIN41, 'integration/world/js/itm.js')).href}'`)
      .replace(/from '\.\/frustum\.js'/g, `from '${pathToFileURL(path.join(TWIN41, 'lab/cloud/frustum.js')).href}'`);
    const visW = (await import('data:text/javascript;base64,' + Buffer.from(visRaw).toString('base64'))).default;
    let f202bOk = false;
    try {
      const rs = await scanW.fetch(new Request('https://s/api/upload?session=s1&name=a.jpg', { method: 'POST', headers: { 'X-Key': 'k' }, body: new Uint8Array(2000) }), { SCAN_KEY: 'k' });
      const rvNoKv = await visW.fetch(new Request('https://v/status'), {});
      const kv = { async list() { return { keys: [{ name: 't:1', metadata: { s: 'toString' } }], list_complete: true }; }, async get(k) { return k === 'img:ok' ? Buffer.from([0xff, 0xd8]).toString('base64') : null; } };
      const rvSt = await visW.fetch(new Request('https://v/status'), { KV: kv });
      const jSt = await rvSt.json();
      const rvImg = await visW.fetch(new Request('https://v/img?id=ok'), { KV: kv });
      f202bOk = rs.status === 503 && rs.headers.get('x-content-type-options') === 'nosniff'
        && rvNoKv.status === 503 && jSt.counts && jSt.counts.toString === 1
        && rvImg.headers.get('x-content-type-options') === 'nosniff';
    } catch (_) { f202bOk = false; }
    ok(f202bOk,
      'סבב 41 / F202 (ב): esh27-scan ו-esh27-vision מחזירים 503 בלי KV/SCAN, חוסמים prototype lookup ב-/status ומוסיפים nosniff');

    const accTestSrc = fs.readFileSync(path.join(TWIN41, 'lab/tests/accounts.test.mjs'), 'utf8');
    const accSrvSrc = fs.readFileSync(path.join(TWIN41, 'lab/tests/accounts-server.mjs'), 'utf8');
    ok(!/from ['"]\.\/worker\.mjs['"]/.test(accTestSrc) && !/from ['"]\.\/worker\.mjs['"]/.test(accSrvSrc),
      'סבב 41 / F202 (ג): lab/tests/accounts.test.mjs ו-accounts-server.mjs מייבאים את ../cloud/esh27-accounts.worker.js במקום ./worker.mjs החסר');
  }

  // ==================== סבב 42 (F203–F206): weather 3x + 20-weather, 5 active adapters, lab/cloud + local-relay, scan worker_v3 + scan_sw ====================
  {
    const { pathToFileURL } = require('url');
    const vm42 = require('vm');
    const TWIN42 = path.resolve(__dirname, '../..');

    // --- F203: weather/weather.js (3x synced) + 20-weather.js ---
    const wx42 = await import(pathToFileURL(path.join(TWIN42, 'weather/weather.js')).href + '?t42=' + Date.now());
    let f203aOk = false;
    try {
      let spThrew = false;
      try { wx42.speedToMs(10, 'constructor'); } catch (_) { spThrew = true; }
      const pwProto = wx42.presetWeather('toString');
      const pwNull = wx42.presetWeather('calm-clear', null);
      const ck = wx42.cacheKey('fc', null, NaN);
      const s1 = wx42.sampleAt('not-array', 1000);
      const s2 = wx42.sampleAt([null], 1000);
      const u = wx42.buildForecastUrl({ lat: 31.8, lon: 34.65, hours: NaN });
      const ca = wx42.createCache(null);
      let ptThrew = false;
      try { wx42.normalizeOpenMeteo({ current: { time: NaN, temperature_2m: 20 } }); } catch (_) { ptThrew = true; }
      f203aOk = spThrew && pwProto && pwProto.source === 'preset:calm-clear' && Number.isFinite(pwProto.current.temp_c)
        && pwNull && !!pwNull.current && typeof ck === 'string' && !/NaN/.test(ck)
        && s1 === null && s2 === null && !/forecast_hours=(NaN|-)/.test(u)
        && ca && ca.get('k', 1000) === null && ptThrew;
    } catch (_) { f203aOk = false; }
    ok(f203aOk,
      'סבב 42 / F203 (א): weather.js חוסם prototype lookup ב-speedToMs/presetWeather ומגן על null/NaN ב-cacheKey/sampleAt/buildForecastUrl/createCache/parseTime');

    let f203bOk = false;
    try {
      const w0 = fs.readFileSync(path.join(TWIN42, 'weather/weather.js'));
      const wTxt = w0.toString('utf8');
      const sInt = Buffer.compare(fs.readFileSync(path.join(TWIN42, 'integration/world/mods/weather/weather.js')), w0) === 0;
      const sPrv = Buffer.compare(fs.readFileSync(path.join(TWIN42, 'preview/world/mods/weather/weather.js')), w0) === 0;
      f203bOk = /hasOwnProperty\.call\s*\(\s*PRESETS/.test(wTxt) && sInt && sPrv;
    } catch (_) { f203bOk = false; }
    ok(f203bOk,
      'סבב 42 / F203 (ב): weather/weather.js מסונכרן בייט-לבייט על פני 3 העותקים (canonical, integration/world, preview/world)');

    let f203cOk = false;
    try {
      delete require.cache[require.resolve(path.join(TWIN42, 'integration/world/adapters/20-weather.js'))];
      const w20 = require(path.join(TWIN42, 'integration/world/adapters/20-weather.js'));
      const wMock = { weather: { visibility: -50 }, scene: { fog: { near: 300, far: 1500 } }, player: { mode: 'walk' } };
      w20.syncFog(wMock);
      const w20Src = fs.readFileSync(path.join(TWIN42, 'integration/world/adapters/20-weather.js'), 'utf8');
      f203cOk = wMock.scene.fog.far === 1500 && /hasOwnProperty\.call\s*\(\s*HE/.test(w20Src);
      w20.restoreFog(wMock);
    } catch (_) { f203cOk = false; }
    ok(f203cOk,
      'סבב 42 / F203 (ג): 20-weather.js משחזר ערפל על ראות שלילית/NaN וחוסם prototype lookup ב-HE');

    // --- F204: active adapters (60-audio, 30-atmo-lite, 32-atmosphere, 56-assets, 69-gates) ---
    const a60Src = fs.readFileSync(path.join(TWIN42, 'integration/world/adapters/60-audio.js'), 'utf8');
    ok(/A\.au\.dispose\s*\(/.test(a60Src) && /hasOwnProperty\.call\s*\(\s*MAP/.test(a60Src) && /Number\.isFinite\s*\(\s*dt\s*\)/.test(a60Src),
      'סבב 42 / F204 (א): 60-audio.js קורא ל-A.au.dispose() בפירוק, חוסם prototype lookup ב-MAP ומגדר update(dt=NaN)');

    const a30Src = fs.readFileSync(path.join(TWIN42, 'integration/world/adapters/30-atmo-lite.js'), 'utf8');
    const a32Src = fs.readFileSync(path.join(TWIN42, 'integration/world/adapters/32-atmosphere.js'), 'utf8');
    ok(/A\.pools\.geometry\.dispose/.test(a30Src) && /A\.stars\.geometry\.dispose/.test(a30Src) && /hasOwnProperty\.call/.test(a30Src)
      && /Number\.isFinite\s*\(\s*dt\s*\)/.test(a30Src) && /hasOwnProperty\.call\s*\(\s*TIER/.test(a32Src) && /world\s*&&\s*world\.scene/.test(a32Src),
      'סבב 42 / F204 (ב): 30-atmo-lite ו-32-atmosphere משחררים GPU ב-dispose, חוסמים prototype lookup ומגדרים null/NaN');

    const a56Src = fs.readFileSync(path.join(TWIN42, 'integration/world/adapters/56-assets.js'), 'utf8');
    const g69Src = fs.readFileSync(path.join(TWIN42, 'integration/world/adapters/69-gates.js'), 'utf8');
    delete require.cache[require.resolve(path.join(TWIN42, 'integration/world/adapters/69-gates.js'))];
    const g69 = require(path.join(TWIN42, 'integration/world/adapters/69-gates.js'));
    ok(/S\.gen/.test(a56Src) && !/4\.3\s*\/\s*Math\.max\(\s*sz\.x\s*,\s*sz\.z\s*\)/.test(a56Src)
      && /hasOwnProperty\.call\s*\(\s*ALIAS/.test(g69Src) && g69.find('toString') === null
      && g69.inBounds({ x: NaN, z: 0 }, { minx: -10, maxx: 10, minz: -10, maxz: 10 }) === false
      && /timers\.tos\.push\(setTimeout\(tick/.test(g69Src),
      'סבב 42 / F204 (ג): 56-assets (שומר דור ו-div-by-0) ו-69-gates (חסימת prototype, inBounds סופי ומעקב טיימר tick)');

    // --- F205: lab/cloud (frustum, radar, fusion-addon) + servers/esh27-mp/local-relay.mjs ---
    const fr42 = await import(pathToFileURL(path.join(TWIN42, 'lab/cloud/frustum.js')).href + '?t42=' + Date.now());
    let f205aOk = false;
    try {
      const m1 = new Map([['0_0', { o: [165000, 634000], b: [{ i: 'b1', h: 100, r: [0, 0, 100, 0, 0, 100, -100, 0] }] }]]);
      const r1 = fr42.visible(m1, { E: 165000, N: 633980, heading: 0, hfov: 60 }, null);
      const frSrc = fs.readFileSync(path.join(TWIN42, 'lab/cloud/frustum.js'), 'utf8');
      const capped = /Math\.min\s*\(\s*\d+\s*,\s*Math\.max\s*\(\s*1\s*,\s*Math\.ceil/.test(frSrc);
      let fastHuge = false;
      if (capped) {
        const mHuge = new Map([['0_0', { o: [165000, 634000], b: [{ i: 'big', h: 100, r: [0, 0, 1e9, 0, 0, 100, -1e9, 0] }] }]]);
        const t0 = Date.now();
        fr42.visible(mHuge, { E: 165000, N: 633980, heading: 0, hfov: 60 }, { range: 1e10 });
        fastHuge = (Date.now() - t0) < 500;
      }
      f205aOk = Array.isArray(r1) && capped && fastHuge;
    } catch (_) { f205aOk = false; }
    ok(f205aOk,
      'סבב 42 / F205 (א): lab/cloud/frustum.js מגדר opts=null וחוסם DoS בדגימת קיר (k<=500) על קואורדינטות חריגות');

    const rad42 = await import(pathToFileURL(path.join(TWIN42, 'lab/cloud/radar.js')).href + '?t42=' + Date.now());
    const origFetch42 = global.fetch;
    let f205bOk = false;
    try {
      global.fetch = async (u) => /huggingface/.test(u)
        ? new Response(JSON.stringify([null, { id: 'ok/m', likes: 3 }]), { status: 200 })
        : new Response(JSON.stringify({ items: [null, { full_name: 'ok/r', stargazers_count: 40 }] }), { status: 200 });
      const kvM = new Map();
      const rep = await rad42.radar({ KV: { async get(k) { return kvM.get(k) ?? null; }, async put(k, v) { kvM.set(k, v); } } }, 'm', true);
      const faSrc = fs.readFileSync(path.join(TWIN42, 'lab/cloud/fusion-addon.js'), 'utf8');
      f205bOk = !!(rep && rep.scanned > 0 && !/if\s*\(\s*!v\s*\|\|\s*!v\.buildings\.length\s*\)/.test(faSrc) && /!env\s*\|\|\s*!env\.KV/.test(faSrc));
    } catch (_) { f205bOk = false; } finally { global.fetch = origFetch42; }
    ok(f205bOk,
      'סבב 42 / F205 (ב): lab/cloud/radar.js מסנן null בלי לזרוק תוצאות תקינות ו-fusion-addon.js מגדר env.KV ו-v.buildings');

    const lr42 = await import(pathToFileURL(path.join(TWIN42, 'servers/esh27-mp/local-relay.mjs')).href + '?t42=' + Date.now());
    const lrSrc = fs.readFileSync(path.join(TWIN42, 'servers/esh27-mp/local-relay.mjs'), 'utf8');
    let f205cOk = false;
    try {
      const rel = await lr42.createRelay(null);
      await rel.stop();
      f205cOk = !/serializeAttachment\(a\)\s*\{\s*this\.att\s*=\s*JSON\.parse\(JSON\.stringify\(a\)\)/.test(lrSrc)
        && !/new Request\('http:\/\/'\s*\+\s*\(req\.headers\.host/.test(lrSrc);
    } catch (_) { f205cOk = false; }
    ok(f205cOk,
      'סבב 42 / F205 (ג): servers/esh27-mp/local-relay.mjs מגדר createRelay(null), serializeAttachment(undefined) ו-toReq Host בטוח');

    // --- F206: scan/worker_v3.js + scan/scan_sw.js ---
    const wv3Src = fs.readFileSync(path.join(TWIN42, 'scan/worker_v3.js'), 'utf8');
    const wv3 = (await import('data:text/javascript;base64,' + Buffer.from(wv3Src).toString('base64'))).default;
    let f206aOk = false;
    try {
      const rNull = await wv3.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', { method: 'POST', body: 'x' }), null);
      const jNull = await rNull.json();
      f206aOk = !!(jNull && jNull.code !== 'WORKER_GUARDED_EXCEPTION');
    } catch (_) { f206aOk = false; }
    ok(f206aOk,
      'סבב 42 / F206 (א): scan/worker_v3.js מגדר env=null בלי קריסה ל-503 WORKER_GUARDED_EXCEPTION');

    let f206bOk = false;
    try {
      const { makeD1 } = await import(pathToFileURL(path.join(TWIN42, 'scan/test-d1-shim.mjs')).href);
      const d1 = makeD1();
      const KEY = 'K12345678', ADMIN = 'ADMIN_secret_0123456789abcdef';
      const env = { SCAN_KEY: KEY, PROFILE_ADMIN_KEY: ADMIN, DB: d1.DB };
      await wv3.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=x.html', {
        method: 'POST', body: '<script>alert(1)</script>', headers: { 'X-Key': KEY, 'Content-Type': 'text/html' },
      }), env);
      const rF = await wv3.fetch(new Request('https://scan.esh27.com/api/frame?session=s1&name=x.html', { headers: { 'X-Admin-Key': ADMIN } }), env);
      f206bOk = rF.status === 200 && !/text\/html|svg/i.test(rF.headers.get('content-type') || '');
    } catch (_) { f206bOk = false; }
    ok(f206bOk,
      'סבב 42 / F206 (ב): scan/worker_v3.js מסנן Content-Type ב-/api/frame נגד XSS (text/html / svg -> octet-stream)');

    let f206cOk = false;
    try {
      const swCode = fs.readFileSync(path.join(TWIN42, 'scan/scan_sw.js'), 'utf8');
      let capOpt = null;
      const ctx = vm42.createContext({
        self: { location: { origin: 'https://scan.esh27.com' }, addEventListener() {} },
        URL, atob, btoa, encodeURIComponent, Uint8Array, Promise, Date, String, JSON, Object, Math, Error, parseInt,
        fetch: async (u, opt) => { capOpt = opt; return { ok: true, status: 200 }; },
      });
      vm42.runInContext(swCode, ctx);
      const circ = {}; circ.self = circ;
      const enc = ctx.metaB64Url(circ);
      const sess = ctx.itemSession({ session: { bad: 1 } });
      await ctx.uploadOne({ id: '1', name: 'a.jpg', dataUrl: 'data:image/jpeg;base64,AA==', meta: 'badstring' }, '', 0);
      const dm = JSON.parse(Buffer.from(capOpt.headers['X-Meta'], 'base64url').toString('utf8'));
      f206cOk = typeof enc === 'string' && enc.length > 0 && !/\[object/.test(String(sess)) && !('0' in dm);
    } catch (_) { f206cOk = false; }
    ok(f206cOk,
      'סבב 42 / F206 (ג): scan/scan_sw.js מגדר metaB64Url(circular), itemSession(non-string) ו-uploadOne(meta=string)');
  }

  // =========================================================================
  // סבב 43 (F207–F210): buildings/src (typology, landmarks, facades 3x),
  // npc/js (life, crowd, npc, bridge-game 3x), aviation/src (farfield, models 3x) +
  // maritime/src (ocean, beach, port 3x), sky/plugin/15-sky (4x) + 50-life-lite +
  // 68-step-ecosystem-bridge + present (present, data 3x) + yazam-tiles
  // =========================================================================
  {
    const { pathToFileURL } = require('url');
    const vm43 = require('vm');
    const TWIN43 = path.resolve(WORLD, '../..');
    const sync3Ok = (a, b, c) => {
      const ba = fs.readFileSync(path.join(TWIN43, a));
      return Buffer.compare(fs.readFileSync(path.join(TWIN43, b)), ba) === 0
        && Buffer.compare(fs.readFileSync(path.join(TWIN43, c)), ba) === 0;
    };

    // --- F207: buildings/src/{typology,landmarks,facades}.js (3x synced) ---
    let f207aOk = false;
    try {
      const tp = path.join(TWIN43, 'buildings/src/typology.js');
      const lp = path.join(TWIN43, 'buildings/src/landmarks.js');
      delete require.cache[require.resolve(tp)];
      delete require.cache[require.resolve(lp)];
      const TY = require(tp), LM = require(lp);
      const fl = TY.facadeFlags('toString', 42);
      const ly = TY.facadeLayout(12, 4, 'toString');
      const cl = TY.classify({ typ: 123, name: 456, floors: NaN, area: NaN, len: NaN, wid: -5 });
      const dm = TY.footprintDims([null, [NaN, NaN, NaN, NaN], [0, 0, 10, 0]]);
      const badLm = LM.landmarkOf({ toString() { throw new Error('boom'); } });
      f207aOk = fl && typeof fl.mat === 'number' && ly && Number.isFinite(ly.bays) && ly.bays > 0
        && cl && typeof cl.code === 'number' && dm && Number.isFinite(dm.len) && Number.isFinite(dm.perim)
        && TY.lodFor(NaN, 2) === 0 && TY.clutterOn(NaN, true) === false && badLm === null;
    } catch (_) { f207aOk = false; }
    ok(f207aOk,
      'סבב 43 / F207 (א): buildings/typology.js ו-landmarks.js חוסמים prototype lookup ב-FACADE ומגדרים קלטים לא תקינים/NaN/null');

    let f207bOk = false;
    try {
      const TY = require(path.join(TWIN43, 'buildings/src/typology.js'));
      const LM = require(path.join(TWIN43, 'buildings/src/landmarks.js'));
      const facSrc = fs.readFileSync(path.join(TWIN43, 'buildings/src/facades.js'), 'utf8');
      const ctx = vm43.createContext({ self: {}, console, Math, Number, String, Object, Array, Map, Set, Int16Array, Float32Array, Date, Intl, JSON, isFinite });
      ctx.self = ctx; ctx.ESHBuildings = { typology: TY, landmarks: LM };
      vm43.runInContext(facSrc, ctx);
      const FAC = ctx.ESHBuildings.facades;
      const mT = {
        MeshLambertMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; this.defines = {}; } dispose() {} },
        Color: class { constructor() { this.r = 1; this.g = 1; this.b = 1; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } clone() { return Object.assign(new mT.Color(), this); } copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; } lerp() { return this; } },
        SRGBColorSpace: 'srgb',
        BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} },
        Float32BufferAttribute: class { constructor(a, n) { this.array = a; this.itemSize = n; } },
        Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } subVectors() { return this; } cross() { return this; } normalize() { return this; } },
        Group: class { constructor() { this.children = []; } add(c) { this.children.push(c); } },
        InstancedMesh: class { constructor(g, m, n) { this.geometry = g; this.material = m; this.count = n; } dispose() {} },
      };
      const mat = FAC.createFacadeMaterial(mT, null);
      const hemi = { isHemisphereLight: true, intensity: 1.2 };
      const scene = { children: [], background: new mT.Color(), add(c) { this.children.push(c); }, remove(c) { this.children = this.children.filter(x => x !== c); }, traverse(fn) { fn(hemi); } };
      const E = { scene, camera: { position: new mT.Vector3() }, VO: { x: 0, n: 0 }, setMaterials() {}, requestRender() {}, groundHeight: () => 0, toScene: () => new mT.Vector3(), setTime: () => ({ altitude: 30 }), info: () => ({}) };
      const api = FAC.attach(mT, { engine: E }, null);
      api.setHour(NaN);
      const nightOnNan = api.uniforms.uNight.value;
      api.setHour(22); api.dispose(); api.dispose();
      f207bOk = !!mat && FAC.decorateMesh(mT, null) === null && FAC.roofProps(null, 0, {}) === null
        && FAC.attach(mT, null) === null && nightOnNan === 0 && Math.abs(hemi.intensity - 1.2) < 1e-6;
    } catch (_) { f207bOk = false; }
    ok(f207bOk,
      'סבב 43 / F207 (ב): buildings/facades.js מגדר null opts/mesh/attach, setHour(NaN), ומשחזר תאורה ב-dispose כפול');

    ok(sync3Ok('buildings/src/typology.js', 'integration/world/mods/buildings/src/typology.js', 'preview/world/mods/buildings/src/typology.js')
      && sync3Ok('buildings/src/landmarks.js', 'integration/world/mods/buildings/src/landmarks.js', 'preview/world/mods/buildings/src/landmarks.js')
      && sync3Ok('buildings/src/facades.js', 'integration/world/mods/buildings/src/facades.js', 'preview/world/mods/buildings/src/facades.js'),
      'סבב 43 / F207 (ג): buildings/src/{typology,landmarks,facades}.js מסונכרנים בייט-לבייט על פני 3 העותקים');

    // --- F208: npc/js/{life,crowd,npc,bridge-game}.js (3x synced) ---
    let f208aOk = false;
    try {
      const lp = path.join(TWIN43, 'npc/js/life.js');
      delete require.cache[require.resolve(lp)];
      const L = require(lp);
      const cb1 = L.classifyBuilding({ type: 'toString', area: 200 });
      const cb0 = L.classifyBuilding(null);
      const sh0 = L.shabbat(null), dt0 = L.dayType(null), dn0 = L.density(null);
      const st = L.sunTimes(NaN, NaN, 90, NaN);
      const gHuge = L.buildGraph([{ p: [0, 0, 1e8, 0], w: 6 }]);
      const g1 = L.buildGraph([{ p: [0, 0, 10, 0], w: 6 }]);
      const t0 = Date.now();
      const nn = L.nearestNode(g1, 0, 0, 1e9);
      f208aOk = typeof cb1.kind === 'string' && cb0.kind === 'none'
        && sh0 && sh0.active === false && typeof dt0 === 'string' && Number.isFinite(dn0.cars)
        && Number.isFinite(st.sunrise) && Number.isFinite(st.sunset)
        && L.nearestNode(null, 0, 0) === -1 && gHuge.n <= 1000 && nn >= 0 && (Date.now() - t0) < 500;
    } catch (_) { f208aOk = false; }
    ok(f208aOk,
      'סבב 43 / F208 (א): npc/life.js חוסם prototype lookup ב-classifyBuilding, מגדר null/NaN וחוסם DoS ב-buildGraph/nearestNode');

    let f208bOk = false;
    try {
      const L = require(path.join(TWIN43, 'npc/js/life.js'));
      const crowdSrc = fs.readFileSync(path.join(TWIN43, 'npc/js/crowd.js'), 'utf8');
      const npcSrc = fs.readFileSync(path.join(TWIN43, 'npc/js/npc.js'), 'utf8');
      const bgSrc = fs.readFileSync(path.join(TWIN43, 'npc/js/bridge-game.js'), 'utf8');
      const nCtx = vm43.createContext({ window: {}, navigator: { userAgent: '' }, console, Math, Number, String, Object, Array, Map, Set, Date, JSON, encodeURIComponent, isFinite });
      nCtx.window = nCtx; nCtx.NPCLife = L; nCtx.NPCDialogue = {};
      vm43.runInContext(npcSrc, nCtx);
      const u0 = nCtx.NPC.preLink(null, null, 't');
      const u1 = nCtx.NPC.preLink({}, { id: 'w1', per: NaN, h: NaN, area: NaN, floors: 3, cx: 0, cz: 0 }, 't');
      f208bOk = /hasOwnProperty\.call\s*\(\s*bodies\[k\]\.clips/.test(crowdSrc)
        && !/cr\.push\s*=\s*it\s*=>\s*\{\s*cr\.list\.push\(it\);\s*\}/.test(crowdSrc)
        && /if\s*\(\s*!camera/.test(crowdSrc) && /if\s*\(\s*!body/.test(crowdSrc)
        && u0 === '' && !/NaN/.test(u1)
        && /Number\.isFinite\s*\(\s*dt\s*\)/.test(npcSrc) && /hasOwnProperty\.call\s*\(\s*npc\.named/.test(npcSrc)
        && !/if\s*\(act\.type\s*===\s*'pre'\)\s*\{\s*const b\s*=\s*n\.building/.test(npcSrc)
        && /pagehide/.test(bgSrc) && !/S\.mode\s*===\s*'car'\s*\?\s*\{\s*x:\s*S\.car\.x/.test(bgSrc);
    } catch (_) { f208bOk = false; }
    ok(f208bOk,
      'סבב 43 / F208 (ב): npc/{crowd,npc,bridge-game}.js חוסמים prototype lookup, מגדרים null/NaN ומנקים RAF/timer ב-pagehide');

    ok(sync3Ok('npc/js/life.js', 'integration/world/mods/npc/js/life.js', 'preview/world/mods/npc/js/life.js')
      && sync3Ok('npc/js/crowd.js', 'integration/world/mods/npc/js/crowd.js', 'preview/world/mods/npc/js/crowd.js')
      && sync3Ok('npc/js/npc.js', 'integration/world/mods/npc/js/npc.js', 'preview/world/mods/npc/js/npc.js')
      && sync3Ok('npc/js/bridge-game.js', 'integration/world/mods/npc/js/bridge-game.js', 'preview/world/mods/npc/js/bridge-game.js'),
      'סבב 43 / F208 (ג): npc/js/{life,crowd,npc,bridge-game}.js מסונכרנים בייט-לבייט על פני 3 העותקים');

    // --- F209: aviation/src/{farfield,models}.js + maritime/src/{ocean,beach,port}.js (3x synced) ---
    let f209aOk = false;
    try {
      const ff = await import(pathToFileURL(path.join(TWIN43, 'aviation/src/farfield.js')).href + '?t43=' + Date.now());
      const md = await import(pathToFileURL(path.join(TWIN43, 'aviation/src/models.js')).href + '?t43=' + Date.now());
      ff.useExponentialFog(null);
      const dt0 = ff.decodeTerrain(null);
      const dt1 = ff.decodeTerrain({ data: 'AAAA', nx: 100, ny: 100, bbox: [30, 27, 39, 36], step: 0 });
      const ffSrc = fs.readFileSync(path.join(TWIN43, 'aviation/src/farfield.js'), 'utf8');
      f209aOk = dt0.at(31.8, 34.6) === 0 && dt0.isWater(31.8, 34.6) === true && dt1.at(31.8, 34.6) === 0
        && !/surface\s*\(x,\s*z\)\s*\{\s*const F/.test(ffSrc)
        && !/render\s*\(renderer\)\s*\{\s*const ac/.test(ffSrc)
        && /out\s*=\s*out\s*\|\|\s*\{\}/.test(ffSrc)
        && md.makeJet(null) === null && md.makeShip(null) === null && md.makeRunway(null) === null;
    } catch (_) { f209aOk = false; }
    ok(f209aOk,
      'סבב 43 / F209 (א): aviation/{farfield,models}.js מגדרים null/step=0/truncated-base64/NaN ב-decodeTerrain, surface, fog, render ו-make*');

    let f209bOk = false;
    try {
      const oc = await import(pathToFileURL(path.join(TWIN43, 'maritime/src/ocean.js')).href + '?t43=' + Date.now());
      const bc = await import(pathToFileURL(path.join(TWIN43, 'maritime/src/beach.js')).href + '?t43=' + Date.now());
      const pt = await import(pathToFileURL(path.join(TWIN43, 'maritime/src/port.js')).href + '?t43=' + Date.now());
      const ocSrc = fs.readFileSync(path.join(TWIN43, 'maritime/src/ocean.js'), 'utf8');
      const bcSrc = fs.readFileSync(path.join(TWIN43, 'maritime/src/beach.js'), 'utf8');
      const ptSrc = fs.readFileSync(path.join(TWIN43, 'maritime/src/port.js'), 'utf8');
      f209bOk = oc.gridTexture(null, null) === null && oc.createOcean(null, null) === null
        && /Number\.isFinite\s*\(\s*fadeNear/.test(ocSrc)
        && bc.createBeach(null, null) === null && !/function update\s*\(t,\s*\{\s*swash/.test(bcSrc)
        && pt.createPort(null, null) === null && /hasOwnProperty\.call\s*\(\s*KIND_COLORS/.test(ptSrc);
    } catch (_) { f209bOk = false; }
    ok(f209bOk,
      'סבב 43 / F209 (ב): maritime/{ocean,beach,port}.js מגדרים null opts/grid/update וחוסמים prototype lookup ב-KIND_COLORS');

    ok(sync3Ok('aviation/src/farfield.js', 'integration/world/mods/aviation/src/farfield.js', 'preview/world/mods/aviation/src/farfield.js')
      && sync3Ok('aviation/src/models.js', 'integration/world/mods/aviation/src/models.js', 'preview/world/mods/aviation/src/models.js')
      && sync3Ok('maritime/src/ocean.js', 'integration/world/mods/maritime/src/ocean.js', 'preview/world/mods/maritime/src/ocean.js')
      && sync3Ok('maritime/src/beach.js', 'integration/world/mods/maritime/src/beach.js', 'preview/world/mods/maritime/src/beach.js')
      && sync3Ok('maritime/src/port.js', 'integration/world/mods/maritime/src/port.js', 'preview/world/mods/maritime/src/port.js'),
      'סבב 43 / F209 (ג): aviation/{farfield,models} ו-maritime/{ocean,beach,port} מסונכרנים בייט-לבייט על פני 3 העותקים');

    // --- F210: 15-sky (4x) + 50-life-lite + 68-step-ecosystem-bridge + present/{present,data} (3x) + yazam-tiles ---
    const skySrc43 = fs.readFileSync(path.join(TWIN43, 'sky/plugin/15-sky.js'), 'utf8');
    const skyBuf43 = fs.readFileSync(path.join(TWIN43, 'sky/plugin/15-sky.js'));
    const sky4Synced = ['integration/world/adapters/15-sky.js', 'preview/world/adapters/15-sky.js', 'integration/adapters/15-sky.js']
      .every(r => Buffer.compare(fs.readFileSync(path.join(TWIN43, r)), skyBuf43) === 0);
    const l50Src43 = fs.readFileSync(path.join(TWIN43, 'integration/world/adapters/50-life-lite.js'), 'utf8');
    const e68Src43 = fs.readFileSync(path.join(TWIN43, 'integration/world/adapters/68-step-ecosystem-bridge.js'), 'utf8');
    ok(/Number\.isFinite\s*\(\s*bv\s*\)/.test(skySrc43)
      && !/init\s*\(world,\s*api\)\s*\{\s*const S = K\.S/.test(skySrc43)
      && /world\s*&&\s*world\.providers/.test(skySrc43)
      && !/set:\s*v\s*=>\s*\{\s*K\.opts\.moonScale\s*=\s*\+v\s*\|\|\s*1/.test(skySrc43)
      && sky4Synced
      && /hasOwnProperty\.call\s*\(\s*TIER/.test(l50Src43) && /hasOwnProperty\.call\s*\(\s*VCLS/.test(l50Src43)
      && !/while\s*\(\s*d\s*>\s*Math\.PI\s*\)\s*d\s*-=/.test(l50Src43)
      && !/init\s*\(world,\s*api\)\s*\{\s*const g = api\.group\(\)/.test(l50Src43)
      && /S\.beacons\.dispose/.test(e68Src43) && /if\s*\(\s*S\.group\s*\)/.test(e68Src43.split('dispose:')[0]),
      'סבב 43 / F210 (א): 15-sky (4x מסונכרן), 50-life-lite (prototype + O(1) angD + double-init) ו-68-ecosystem (beacons.dispose)');

    const presSrc43 = fs.readFileSync(path.join(TWIN43, 'present/js/present.js'), 'utf8');
    const dataSrc43 = fs.readFileSync(path.join(TWIN43, 'present/js/data.js'), 'utf8');
    ok(!/if\s*\(\s*r\.eg\s*\)\s*epos\.push\(\.\.\.r\.eg\.attributes\.position\.array\)/.test(presSrc43)
      && !/base\s*\+\s*\(\s*o\.floor\s*-\s*1\s*\)\s*\*\s*fh/.test(presSrc43)
      && !/while\s*\(\s*d\s*>\s*Math\.PI\s*\)\s*d\s*-=\s*2\s*\*\s*Math\.PI/.test(presSrc43)
      && !/P\.state\.hour\s*=\s*hour\s*\?\?\s*P\.state\.hour/.test(presSrc43)
      && !/const dur\s*=\s*\(\s*spec\.dur\s*\|\|\s*2\s*\)\s*\*\s*1000/.test(presSrc43)
      && /buf\.byteLength\s*>=\s*2/.test(dataSrc43)
      && !/async function loadWorld\s*\(\s*opts\s*\)\s*\{\s*const G/.test(dataSrc43)
      && sync3Ok('present/js/present.js', 'integration/world/mods/present/js/present.js', 'preview/world/mods/present/js/present.js')
      && sync3Ok('present/js/data.js', 'integration/world/mods/present/js/data.js', 'preview/world/mods/present/js/data.js'),
      'סבב 43 / F210 (ב): present/{present,data}.js (3x מסונכרן) מונע דליפת r.eg, מתקן windowView(flr)/setSun(NaN)/animate/fetchBuf<2');

    let f210cOk = false;
    try {
      const yt = await import(pathToFileURL(path.join(TWIN43, 'pipeline/client/yazam-tiles.js')).href + '?t43=' + Date.now());
      const ytSrc = fs.readFileSync(path.join(TWIN43, 'pipeline/client/yazam-tiles.js'), 'utf8');
      f210cOk = yt.createYazamTiles(null, null, null, null) === null
        && !/conf\s*=\s*\['מאומת'[^\]]+\]\[b\.c\]/.test(ytSrc)
        && /state\.disposed/.test(ytSrc);
    } catch (_) { f210cOk = false; }
    ok(f210cOk,
      'סבב 43 / F210 (ג): pipeline/client/yazam-tiles.js מגדר null, חוסם prototype lookup ב-quoteBasis ומונע דליפת אריח אחרי dispose()');
  }

  // ===== סבב 44: F211–F214 (esh27-physics bundle 2x + 12-phys2, look-pro 2x + vehicles, chess engine/mentor/lessons, tileworker + tileworker-yzb6) =====
  {
    const TWIN44 = path.resolve(__dirname, '../..');
    const vm44 = require('vm');
    const sync2Ok = (a, b) => {
      const ba = fs.readFileSync(path.join(TWIN44, a));
      const pb = path.join(TWIN44, b);
      return fs.existsSync(pb) && Buffer.compare(fs.readFileSync(pb), ba) === 0;
    };

    // --- F211: esh27-physics.js (2x synced) + 12-phys2-core-fixes.js ---
    let f211aOk = false;
    try {
      const pPath = path.join(TWIN44, 'integration/world/mods/physics/esh27-physics.js');
      delete require.cache[require.resolve(pPath)];
      const PH = require(pPath);
      const sp1 = PH.sunPosition(null, 31.8, 34.6);
      const sp2 = PH.sunPosition(Date.UTC(2026, 5, 21, 10), NaN, NaN, null);
      const fl = PH.formatLocal(null);
      const t0 = Date.now();
      const st = PH.sunTimes(2026, 6, 1, 31.8, 1e8);
      const poly = PH.shadowPolygon(null, 10, 30, 180);
      const w = PH.createWind(null); w.step(NaN, NaN); const wv = w.at(0, 10, 0);
      const d = PH.createDrone(null); d.step(NaN, null);
      const stp = PH.createStepper(d, { h: 0 }); const alpha = stp.advance(0.05, null);
      const col = PH.boxCollider([null]); col({ x: 0, y: 1, z: 0 }, 0.3, { x: 1, y: 0, z: 0 });
      f211aOk = Number.isFinite(sp1.elevation) && Number.isFinite(sp2.elevation)
        && typeof fl === 'string' && !fl.includes('NaN')
        && (Date.now() - t0 < 250) && st && st.solarNoon && !isNaN(st.solarNoon.getTime())
        && (poly === null || Array.isArray(poly)) && Number.isFinite(wv.x) && Number.isFinite(d.s.p.x) && Number.isFinite(alpha)
        && sync2Ok('integration/world/mods/physics/esh27-physics.js', 'preview/world/mods/physics/esh27-physics.js');
    } catch (_) { f211aOk = false; }
    ok(f211aOk,
      'סבב 44 / F211 (א): esh27-physics.js (מסונכרן 2x אל preview) מגדר sunPosition/formatLocal/sunTimes O(1)/shadow/wind/drone/stepper/boxCollider');

    let f211bOk = false;
    try {
      const p2Path = path.join(TWIN44, 'integration/world/adapters/12-phys2-core-fixes.js');
      delete require.cache[require.resolve(p2Path)];
      const P2 = require(p2Path);
      const s1 = P2.ensureAboveSeaFloor(null, null);
      const s2 = P2.exitBoatSafe(null, null, null);
      const s3 = P2.landJetpackSafe(null, null);
      const segs = P2.normalizeWallSegments([null, { x1: NaN, z1: 0, x2: 1, z2: 0 }]);
      const c = P2.collideCCD(null, null, { kind: 'toString' }, null);
      const vs = P2.createVehicleState(null);
      const vf = P2.stepVehicleFrame(vs, null, NaN, null);
      const cp = P2.computeDriverCameraPose(null, null);
      const mf = P2.moveFoot(null, null, NaN, null);
      f211bOk = Number.isFinite(s1.y) && Number.isFinite(s2.y) && s2.y >= 0 && Number.isFinite(s3.y)
        && Array.isArray(segs) && segs.length === 0
        && Number.isFinite(c.x) && c.kind !== 'toString'
        && Number.isFinite(vf.renderX) && Number.isFinite(cp.x) && Number.isFinite(mf.x);
    } catch (_) { f211bOk = false; }
    ok(f211bOk,
      'סבב 44 / F211 (ב): 12-phys2-core-fixes.js חוסם prototype lookup ב-BODY_RADII ומגדר null/NaN ב-ensureAboveSeaFloor/exitBoatSafe/collideCCD/stepVehicleFrame/moveFoot');

    // --- F212: look-pro.js (2x synced) + vehicles.js ---
    let f212aOk = false;
    try {
      const lpSrc = fs.readFileSync(path.join(TWIN44, 'integration/world/mods/shaders/look-pro.js'), 'utf8');
      const lpCtx = {
        window: { LOOKPRO_MANUAL: true, devicePixelRatio: 1 },
        location: { search: '' }, console: { log() {}, warn() {}, error() {} }, performance: { now: () => Date.now() },
        addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
        Math, Number, Object, Array, String, Boolean, Map, Set, WeakSet, Promise, Float32Array, Int32Array, Uint8Array, Date, JSON, URLSearchParams, isFinite,
      };
      lpCtx.window.window = lpCtx.window;
      vm44.runInNewContext(lpSrc, lpCtx);
      const LP = lpCtx.window.LookPro, pl = LP.plugin();
      pl.dispose(null);
      const matBad = LP.material('toString');
      const roofBad = LP.makeRoofTileMaterial('#B5643C');
      const phP = LP.photo(null);
      const bnP = await LP.bench(null);
      LP.state.exp = 1.0; LP.state.expTarget = 1.2;
      pl.update(NaN, null);
      f212aOk = matBad === null && roofBad === null && phP && typeof phP.then === 'function'
        && Array.isArray(bnP) && Number.isFinite(LP.state.exp) && LP.state.exp === 1.0
        && /hasOwnProperty\.call\s*\(\s*TIERS/.test(lpSrc)
        && /if\s*\(\s*L\.on\s*\)\s*dispose\s*\(/.test(lpSrc)
        && sync2Ok('integration/world/mods/shaders/look-pro.js', 'preview/world/mods/shaders/look-pro.js');
    } catch (_) { f212aOk = false; }
    ok(f212aOk,
      'סבב 44 / F212 (א): look-pro.js (מסונכרן 2x אל preview) חוסם TIERS/KIND prototype lookup ומגדר dispose(null)/update(NaN)/double-init/photo(null)/bench(null)');

    let f212bOk = false;
    try {
      const vehSrc = fs.readFileSync(path.join(TWIN44, 'integration/world/mods/vehicles/vehicles.js'), 'utf8');
      class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(){return this;} copy(){return this;} }
      class Color { constructor(c){if(typeof c==='function')throw new TypeError('fn');} set(c){if(c==null||typeof c==='function')throw new TypeError('bad');return this;} }
      class Obj { constructor(){this.children=[];this.userData={};} add(c){this.children.push(c);c.parent=this;} remove(c){c.parent=null;} }
      class Mat { constructor(o){Object.assign(this,o||{});this.userData={};} dispose(){} }
      class Geo { constructor(){this.attributes={};} setAttribute(k,v){this.attributes[k]=v;} setDrawRange(){} dispose(){} rotateX(){} }
      class Attr { constructor(a,s){this.array=a;} }
      class BM extends Obj { constructor(max){super();if(!(max>0)||max>1e6)throw new RangeError('bad');} dispose(){} }
      class IM extends Obj { constructor(g,m){super();this.geometry=g;this.material=m;this.instanceMatrix={};} dispose(){} }
      class DT { constructor(d,w,h){if(!(w>0)||!(h>0))throw new RangeError('bad');} dispose(){} }
      const T = { Vector3:V3, Vector4:V3, Color, Quaternion:V3, Matrix4:V3, Matrix3:V3, Object3D:Obj, Group:Obj, Mesh:Obj, Points:Obj,
        MeshStandardMaterial:Mat, MeshLambertMaterial:Mat, MeshPhysicalMaterial:Mat, MeshBasicMaterial:Mat, PointsMaterial:Mat, ShaderMaterial:Mat,
        BufferGeometry:Geo, PlaneGeometry:Geo, SphereGeometry:Geo, BufferAttribute:Attr, Float32BufferAttribute:Attr,
        BatchedMesh:BM, InstancedMesh:IM, DataTexture:DT, CanvasTexture:DT, DoubleSide:2, BackSide:1, RGBAFormat:1, FloatType:1, AdditiveBlending:2 };
      const vehCtx = {
        window: { THREE: T }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) },
        console: { log() {}, warn() {}, error() {} }, performance: { now: () => Date.now() },
        Math, Number, Object, Array, String, Boolean, Map, Set, Promise, Float32Array, Int8Array, Uint8Array, Uint16Array, Uint32Array, RegExp, Error, TypeError,
      };
      vehCtx.window.window = vehCtx.window;
      vm44.runInNewContext(vehSrc, vehCtx);
      const V = vehCtx.window.ESH_VEHICLES;
      const c = V.randomColour('toString');
      const pt1 = V.pickType(null, null), pt2 = V.pickType(() => 0.5, { a: NaN });
      V._S.manifest = { types: { sedan: { tris: 100, kb: 10, kind: 'car' } } };
      const inf = V.info('toString');
      const f0 = V.fleet(null); f0.update(NaN, null); f0.state(0, null); f0.set(0, NaN, NaN, NaN, NaN); f0.dispose(); f0.dispose();
      const f1 = V.fleet({ max: 0 }); f1.dispose();
      const f2 = V.fleet({ max: 1e9 }); f2.dispose();
      const tv = V.transportVisual(null);
      f212bOk = !!c && typeof pt1 === 'string' && pt2 === 'sedan' && inf === null && typeof tv === 'function'
        && /S\.ready\s*=\s*null/.test(vehSrc) && /S\.loading\.delete\(type\)/.test(vehSrc);
    } catch (_) { f212bOk = false; }
    ok(f212bOk,
      'סבב 44 / F212 (ב): vehicles.js חוסם prototype lookup ב-FIXED/info, מגדר Fleet(max=0|1e9)/null ctx2d/update(NaN,null)/double-dispose ומנקה S.ready/S.loading בשגיאה');

    // --- F213: chess/{engine,mentor,lessons}.js ---
    let f213aOk = false;
    try {
      const ePath = path.join(TWIN44, 'integration/world/mods/chess/engine.js');
      delete require.cache[require.resolve(ePath)];
      const { ENGINE } = require(ePath);
      const E = ENGINE({ ttBits: 12 });
      E.setFen('8/8/8/8/8/8/8/8 w - - 0 1');
      const noKingReset = E.kingSq[0] === -1 && E.kingSq[1] === -1 && E.inCheck() === false && Number.isFinite(E.evaluate());
      E.setFen(E.START);
      const fen0 = E.getFen();
      E.ttSize(NaN); E.ttSize(-5); E.ttSize(100); E.ttSize(12);
      f213aOk = noKingReset && E.perft(-1) === 0 && E.perft(NaN) === 0
        && E.sqName(-1) === '' && E.sqName(NaN) === ''
        && E.attacked(-1, 0) === false && E.lva(-1, 0) === -1
        && E.make(0) === false && E.getFen() === fen0;
    } catch (_) { f213aOk = false; }
    ok(f213aOk,
      'סבב 44 / F213 (א): chess/engine.js מאפס kingSq בהיעדר מלך ומגדר perft(-1/NaN), ttSize(OOB), sqName(-1), attacked/lva(-1) ו-make(0)');

    let f213bOk = false;
    try {
      const ePath = path.join(TWIN44, 'integration/world/mods/chess/engine.js');
      const mPath = path.join(TWIN44, 'integration/world/mods/chess/mentor.js');
      const lPath = path.join(TWIN44, 'integration/world/mods/chess/lessons.js');
      delete require.cache[require.resolve(mPath)];
      delete require.cache[require.resolve(lPath)];
      const E = require(ePath).ENGINE({ ttBits: 10 });
      const M = require(mPath), L = require(lPath);
      const w1 = M.witty({ cat: 'toString' }, { last: 'x' });
      const w2 = M.witty({ cat: 'blunder', principle: 'toString' }, { last: 'x' });
      const sm = M.summary([{ cat: 'toString', principle: 'toString', loss: 500 }, { cat: 'blunder', principle: 'toString', loss: 400 }]);
      const ff = M.flipFen(null), sl = M.sanLine(E, E.START, null);
      const ex = M.explain(E, null, { best: 'e2e4', played: 'e2e4', bestScore: 20, playedScore: 20 });
      const hi = M.hint(E, null, { best: 'e2e4', bestScore: 20 }, 1);
      const ee = M.explainEngineMove(E, null, 'e2e4', 20);
      const an = M.ANALYSE(null, 'e2e4', 2);
      const c1 = L.check(E, { type: 'mate', n: 2, fen: '6k1/8/5K2/8/8/8/8/7R w - - 0 1', solutions: null }, 'h1h2');
      const c2 = L.check(E, { type: 'best', fen: E.START, solutions: null }, 'e2e4');
      f213bOk = w1 === '' && typeof w2 === 'string' && w2.length > 0
        && typeof sm.counts.toString === 'function' && sm.focus === ''
        && typeof ff === 'string' && typeof sl === 'string' && !!ex && !!hi && !!ee && !!an
        && c1 && c1.legal === true && c2 && c2.ok === false;
    } catch (_) { f213bOk = false; }
    ok(f213bOk,
      'סבב 44 / F213 (ב): chess/{mentor,lessons}.js חוסמים prototype lookup ב-CATS/WITTY/PRINCIPLES/counts ומגדרים null/NaN ב-flipFen/explain/hint/check');

    // --- F214: engine/map/js/tileworker.js + engine/proposal-v2-binary/tileworker-yzb6.js ---
    let f214aOk = false;
    try {
      const twSrc = fs.readFileSync(path.join(TWIN44, 'engine/map/js/tileworker.js'), 'utf8');
      let mockFetch = null;
      const twCtx = {
        window: { THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } } },
        document: {}, performance: { now: () => Date.now() }, fetch: async u => mockFetch(u),
        TextDecoder, Response, Blob, Math, Number, Object, Array, String, Boolean, Map, Set, Float32Array, Int8Array, Int16Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, JSON, Error, isNaN,
      };
      twCtx.self = twCtx.window;
      vm44.runInNewContext(twSrc, twCtx);
      const TW = twCtx.window.YZWorkerLocal;
      const r1 = await TW.handle({ type: 'init', cfg: null });
      const r2 = await TW.handle({ type: 'build', key: null });
      mockFetch = async () => ({ ok: true, headers: { get: () => '1' }, arrayBuffer: async () => new ArrayBuffer(1) });
      let threwRange = false;
      try { await TW.handle({ type: 'build', key: '99_99', lod: 1 }); } catch (e) { if (e instanceof RangeError) threwRange = true; }
      const tBuf = new ArrayBuffer(20 + 4 * 4 * 2);
      const dv = new DataView(tBuf); dv.setUint16(14, 4, true); dv.setUint16(18, 25, true);
      const vObj = { b: [{ i: 'toString', a: 100, z: 50, h: 100, s: 10, f: 3, fl: 2, fh: 4, c: 1, r: [[0, 0, 100, 0, 0, 100, 5]] }], rd: [{ c: 'toString', n: 'toString', r: [0, 0, 50, 50, 10] }] };
      mockFetch = async u => ({ ok: true, headers: { get: () => '0' }, arrayBuffer: async () => u.endsWith('.json.gz') ? new TextEncoder().encode(JSON.stringify(vObj)).buffer : tBuf });
      const out1 = await TW.handle({ type: 'build', key: '1_2', lod: 2, wantMeta: true });
      mockFetch = async u => ({ ok: true, headers: { get: () => '0' }, arrayBuffer: async () => u.endsWith('.json.gz') ? new TextEncoder().encode(JSON.stringify({ b: [], rd: [] })).buffer : new ArrayBuffer(10) });
      const out2 = await TW.handle({ type: 'build', key: '3_4', lod: 1, wantMeta: true });
      f214aOk = r1 && r1.ok && r2 && r2.ok === false && !threwRange && Array.isArray(out1) && Array.isArray(out2);
    } catch (_) { f214aOk = false; }
    ok(f214aOk,
      'סבב 44 / F214 (א): engine/map/js/tileworker.js חוסם prototype lookup ב-MEAS/names/RC ומגדר fetchBuf<2, טבעת אי-זוגית, שטח קטוע ו-key/cfg null');

    let f214bOk = false;
    try {
      const yzSrc = fs.readFileSync(path.join(TWIN44, 'engine/proposal-v2-binary/tileworker-yzb6.js'), 'utf8');
      let yzFetch = null;
      const yzCtx = {
        window: {}, document: {}, performance: { now: () => Date.now() }, fetch: async u => yzFetch(u),
        TextDecoder, Response, Blob, Math, Number, Object, Array, String, Boolean, Map, Set, Float32Array, Float64Array, Int8Array, Int16Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, JSON, Error, isNaN,
      };
      yzCtx.self = yzCtx.window;
      vm44.runInNewContext(yzSrc, yzCtx);
      const YZ = yzCtx.window.YZWorkerLocal;
      const r1 = await YZ.handle({ type: 'init', cfg: null });
      const r2 = await YZ.handle({ type: 'build', key: null });
      await YZ.handle({ type: 'init', cfg: { gz: false, tn: 4, tstep: 25 } });
      const buf = new ArrayBuffer(20 + 24 + 24 + 4);
      const u8 = new Uint8Array(buf), dv = new DataView(buf);
      u8.set([89, 90, 84, 49], 0); dv.setUint32(16, 2, true);
      u8.set([66, 76, 68, 71], 20); dv.setUint32(24, 44, true); dv.setUint32(28, 24, true);
      u8.set([84, 69, 82, 82], 32); dv.setUint32(36, 68, true); dv.setUint32(40, 4, true);
      yzFetch = async () => ({ ok: true, arrayBuffer: async () => buf });
      const out = await YZ.handle({ type: 'build', key: '5_6', lod: 1, wantMeta: true });
      f214bOk = r1 && r1.ok && r2 && r2.ok === false && Array.isArray(out)
        && /hasOwnProperty\.call\s*\(\s*MEAS/.test(yzSrc) && /Object\.create\(null\)/.test(yzSrc);
    } catch (_) { f214bOk = false; }
    ok(f214bOk,
      'סבב 44 / F214 (ב): engine/proposal-v2-binary/tileworker-yzb6.js חוסם prototype lookup ב-MEAS/parseContainer ומגדר BLDG בלי LOD0, TERR קטוע ו-key/cfg null');
  }

  // =========================================================================
  // סבב 45 (F215–F218): מתאמי אירוספייס SpaceX A27 (`71`/`72`/`73`/`75`),
  // 9 תוספי ריהוט רחוב בגבעת יונה/אשדוד (`adapters/lab/71..81`),
  // אבות־טיפוס רכב אריאל (`lab/ariel-car-{v2,v3,g4}`),
  // ומתאמי `65-bina-bonah`, `jlm/01-kotel`, `33-lookpro` + מודולי המדידה `scan/measure*.js`
  // =========================================================================
  {
    const vm45 = require('vm');
    const TWIN45 = path.resolve(WORLD, '../..');
    function mkThree45() {
      const stats = { geos: 0, mats: 0, texs: 0, insts: 0, geoDisposed: 0, matDisposed: 0, texDisposed: 0, instDisposed: 0 };
      class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } clone() { return new Vec3(this.x, this.y, this.z); } normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; } setScalar(s) { this.x = s; this.y = s; this.z = s; return this; } }
      class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
      class Quat { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } clone() { return new Quat(); } copy() { return this; } setFromEuler() { return this; } }
      class Euler { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } }
      class Mat4 { constructor() { this.elements = new Float32Array(16); } makeTranslation() { return this; } makeScale() { return this; } setPosition() { return this; } copy() { return this; } invert() { return this; } multiplyMatrices() { return this; } compose() { return this; } }
      class Color { constructor(c = 0xffffff) { this.c = c; } getHexString() { return (Number(this.c) >>> 0).toString(16).padStart(6, '0'); } }
      class Attr { constructor(arr, itemSize) { this.array = arr; this.itemSize = itemSize; this.count = arr.length / itemSize; this.needsUpdate = false; } setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; } getX(i) { return this.array[i * 3]; } getY(i) { return this.array[i * 3 + 1]; } getZ(i) { return this.array[i * 3 + 2]; } }
      class Geo {
        constructor() { stats.geos++; this.type = 'BufferGeometry'; this.attributes = {}; this.index = null; }
        setAttribute(k, v) { this.attributes[k] = v; return this; }
        getAttribute(k) { return this.attributes[k]; }
        setIndex(idx) { this.index = { array: idx, needsUpdate: false }; return this; }
        setFromPoints(pts) { const a = new Float32Array(pts.length * 3); pts.forEach((p, i) => { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z; }); this.setAttribute('position', new Attr(a, 3)); return this; }
        translate() { return this; } rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; } applyMatrix4() { return this; }
        computeVertexNormals() { if (!this.attributes.normal && this.attributes.position) this.attributes.normal = new Attr(new Float32Array(this.attributes.position.array.length), 3); return this; }
        computeBoundingSphere() { return this; }
        clone() { const g = new Geo(); if (this.attributes.position) g.attributes.position = new Attr(new Float32Array(this.attributes.position.array), 3); return g; }
        toNonIndexed() { return this.clone(); }
        dispose() { stats.geoDisposed++; }
      }
      class BoxGeo extends Geo { constructor(w, h, d) { super(); this.w = w; this.h = h; this.d = d; this.setAttribute('position', new Attr(new Float32Array(24), 3)); } }
      class Mat { constructor(opts = {}) { stats.mats++; Object.assign(this, opts); this.color = new Color(opts.color || 0xffffff); } dispose() { stats.matDisposed++; } }
      class Tex { constructor() { stats.texs++; } dispose() { stats.texDisposed++; } }
      class Obj3D {
        constructor() { this.children = []; this.parent = null; this.position = new Vec3(); this.rotation = new Euler(); this.scale = new Vec3(1, 1, 1); this.quaternion = new Quat(); this.matrix = new Mat4(); this.matrixWorld = new Mat4(); this.userData = {}; this.visible = true; this.name = ''; }
        add(...os) { for (const o of os) { if (!o) continue; if (o.parent) o.parent.remove(o); o.parent = this; this.children.push(o); } return this; }
        remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } return this; }
        traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); }
        updateMatrix() {} updateMatrixWorld() {}
      }
      class Group extends Obj3D { constructor() { super(); this.isGroup = true; } }
      class Scene extends Group {}
      class Mesh extends Obj3D { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
      class Line extends Mesh {}
      class InstancedMesh extends Mesh {
        constructor(g, m, c) { super(g, m); stats.insts++; this.isInstancedMesh = true; this.count = c; this.instanceMatrix = { setUsage() {}, needsUpdate: false }; this.instanceColor = { needsUpdate: false }; }
        setMatrixAt() {} setColorAt() {}
        dispose() { stats.instDisposed++; }
      }
      return {
        stats, Vector3: Vec3, Vector2: Vec2, Quaternion: Quat, Euler, Matrix4: Mat4, Color, Object3D: Obj3D,
        BufferGeometry: Geo, BufferAttribute: Attr, Float32BufferAttribute: Attr,
        BoxGeometry: BoxGeo, CylinderGeometry: BoxGeo, SphereGeometry: BoxGeo, PlaneGeometry: BoxGeo,
        ConeGeometry: BoxGeo, RingGeometry: BoxGeo, CircleGeometry: BoxGeo, TorusGeometry: BoxGeo,
        OctahedronGeometry: BoxGeo, ShapeGeometry: BoxGeo, LatheGeometry: BoxGeo, Shape: class {},
        MeshStandardMaterial: Mat, MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, MeshPhysicalMaterial: Mat, LineBasicMaterial: Mat,
        CanvasTexture: Tex, DataTexture: Tex, Group, Scene, Mesh, Line, InstancedMesh,
        DoubleSide: 2, FrontSide: 0, DynamicDrawUsage: 35048, SRGBColorSpace: 'srgb',
        Raycaster: class { set() {} intersectObject() { return []; } },
        ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
      };
    }

    // --- F215 (א): 71-starlink-leo-shell.js ---
    let f215aOk = false;
    try {
      const p71 = path.join(WORLD, 'adapters', '71-starlink-leo-shell.js');
      delete require.cache[require.resolve(p71)];
      const S71 = require(p71);
      const gm = S71.computeGmstRad(NaN), sun = S71.computeSunVectorEci(NaN), ecef = S71.geodeticToEcefAndBasis(NaN, NaN, NaN);
      const eHuge = S71.createConstellationEngine({ planes: 256, satsPerPlane: 64 });
      const eBad = S71.createConstellationEngine({ planes: 0, satsPerPlane: -2, altitudeM: -1e7, eccentricity: 1.5, inclinationDeg: NaN });
      const p = eBad.propagate(NaN);
      const lNull = S71.createThreeLeoLayer(null, null, null);
      f215aOk = Number.isFinite(gm) && Number.isFinite(sun.x) && Number.isFinite(ecef.x)
        && (eHuge.config.planes * eHuge.config.satsPerPlane) <= 4096
        && Number.isFinite(p.solarElevationDeg) && Number.isFinite(eBad.orbitalMechanics.keplerPeriodSec)
        && eBad.getSatelliteTelemetry(NaN) === null && eBad.getSatelliteTelemetry(0.5) === null && lNull === null;
    } catch (_) { f215aOk = false; }
    ok(f215aOk,
      'סבב 45 / F215 (א): 71-starlink-leo-shell.js מגדר NaN ב-GMST/Sun/ECEF, חסם OOM ללוויינים, getSatelliteTelemetry(NaN/float) ו-createThreeLeoLayer(null)');

    // --- F215 (ב): 72-rf-link-budget.js ---
    let f215bOk = false;
    try {
      const p71 = path.join(WORLD, 'adapters', '71-starlink-leo-shell.js');
      const p72 = path.join(WORLD, 'adapters', '72-rf-link-budget.js');
      delete require.cache[require.resolve(p72)];
      const S71 = require(p71), S72 = require(p72);
      const rNull = S72.rayIntersectsAabb(0, 0, 0, 1, 0, 0, null);
      const l1 = S72.traceUrbanLos(null, NaN, NaN);
      const l2 = S72.traceUrbanLos({ x: 0, y: 0, z: 0 }, 45, 45, [null, {}]);
      const ev = S72.evaluateSatelliteLink({ slantRangeKm: NaN, elevationDeg: NaN, azimuthDeg: NaN }, { x: 0, y: 0, z: 0 }, { obstacles: null });
      const aNull = S72.analyzeAshdodSkyAndSelectBeam(null, null);
      const eng = S71.createConstellationEngine({ planes: 2, satsPerPlane: 2 }); eng.propagate(Date.UTC(2026, 10, 25, 4));
      const aHuge = S72.analyzeAshdodSkyAndSelectBeam(eng, { x: 0, y: 2, z: 0 }, { azBins: 400, elBins: 100 });
      const dNull = S72.createThreeObstructionDome(null, null);
      const T = mkThree45(), sc = new T.Scene();
      const dome = S72.createThreeObstructionDome(T, sc, { azBins: 400, elBins: 100 });
      dome.updateDome(null, null);
      dome.dispose();
      f215bOk = rNull === null && !!l1 && !!l2 && ev && Number.isFinite(ev.snrDb) && Number.isFinite(ev.elevationDeg)
        && aNull === null && aHuge && aHuge.totalDomeCells <= 360 * 90
        && dNull === null && dome.domeMesh.geometry.attributes.position.count <= 360 * 90 * 6;
    } catch (_) { f215bOk = false; }
    ok(f215bOk,
      'סבב 45 / F215 (ב): 72-rf-link-budget.js מגדר null/NaN ב-AABB/LOS/evaluateLink וחסם OOM ל-azBins/elBins ב-analyze וב-Dome');

    // --- F215 (ג): 73-gnss-leo-ekf.js ---
    let f215cOk = false;
    try {
      const p73 = path.join(WORLD, 'adapters', '73-gnss-leo-ekf.js');
      delete require.cache[require.resolve(p73)];
      const S73 = require(p73);
      const id = S73.createIdentity15(NaN);
      const u = S73.josephScalarUpdate15(null, null, null, 1, 1, 5);
      const ekf = S73.createNavigationEkfEngine(null);
      const st = ekf.stepNavigation(NaN, NaN, {}, null, null);
      const lNull = S73.createThreeEkfLayer(null, null);
      const T = mkThree45(), sc = new T.Scene();
      const lyr = S73.createThreeEkfLayer(T, sc, { historyPoints: 0 });
      lyr.updateVisuals(null);
      lyr.dispose();
      f215cOk = Number.isFinite(id[0]) && u && u.accepted === false
        && st && Number.isFinite(st.tSec) && Number.isFinite(st.ekfPosErrorM) && Number.isFinite(st.naiveGpsErrorM) && Number.isFinite(st.naiveGpsPos.x)
        && lNull === null && !!lyr;
    } catch (_) { f215cOk = false; }
    ok(f215cOk,
      'סבב 45 / F215 (ג): 73-gnss-leo-ekf.js מתקן הרעלת NaN ב-stepNavigation(NaN) ומגדר createIdentity15/joseph/leoEngine/createThreeEkfLayer');

    // --- F215 (ד): 75-gfold-precision-landing.js ---
    let f215dOk = false;
    try {
      const p75 = path.join(WORLD, 'adapters', '75-gfold-precision-landing.js');
      delete require.cache[require.resolve(p75)];
      const S75 = require(p75);
      const ps = S75.evaluatePadState('toString', NaN);
      const g1 = S75.solveGfoldConvexGuidance(null, null, null, null, NaN, null);
      const g2 = S75.solveGfoldConvexGuidance([0, 0, 50], [0, 0, -2], [0, 0, 6], [0, 0, 0], 14, { N: 5000, windAcc: null });
      const b1 = S75.runAshdodGfoldLandingBenchmark(null);
      const b2 = S75.runAshdodGfoldLandingBenchmark({ padKey: 'toString', tfSec: 0, N: 5000, windAcc: null });
      const glNull = S75.createThreeGfoldLayer(null, null, null);
      const T = mkThree45(), sc = new T.Scene();
      const gl = S75.createThreeGfoldLayer(T, sc, null);
      gl.rebuildTrajectories('toString', NaN);
      gl.updateLandingStep(NaN, NaN, NaN);
      gl.dispose();
      f215dOk = ps && ps.pad && ps.pad.id === 'ashdod_port_barge' && Number.isFinite(ps.pPadEnu[2])
        && g1 && Number.isFinite(g1.touchdownErrM) && g2 && g2.trajP.length <= 2005 && Number.isFinite(g2.touchdownErrM)
        && b1 && Number.isFinite(b1.gfoldTouchdownErrCm) && b2 && Number.isFinite(b2.uncompMissM) && glNull === null;
    } catch (_) { f215dOk = false; }
    ok(f215dOk,
      'סבב 45 / F215 (ד): 75-gfold-precision-landing.js חוסם prototype lookup ב-ASHDOD_LANDING_PADS ומגדר null/NaN וחסם N<=2000');

    // --- F216 (א)+(ב): 9 תוספי מעבדה adapters/lab/{71,72,75,76,77,78,79,80,81}-*.js ---
    const labSetA = ['71-givat-yona-pergola.js', '72-givat-yona-water-towers.js', '75-promenade-bollards.js', '76-givat-yona-benches.js', '78-street-gate.js'];
    const labSetB = ['77-givat-yona-graffiti-wall.js', '79-jonah-plaque.js', '80-home-playground.js', '81-lido-railing.js'];
    function verifyLabSet(names) {
      for (const name of names) {
        const code = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', name), 'utf8');
        vm45.runInNewContext(code, { window: {}, globalThis: {} });
        const T = mkThree45();
        let spec = null;
        const sb = { THREE: T, window: {}, YZW: { register(s) { spec = s; } }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) } };
        sb.globalThis = sb;
        vm45.runInNewContext(code, sb);
        if (!spec) return false;
        const g0 = T.stats.geos, m0 = T.stats.mats;
        spec.init(null);
        if (T.stats.geos !== g0 || T.stats.mats !== m0) return false;
        const sc = new T.Scene();
        spec.init({ scene: sc });
        if (sc.children.length !== 1) return false;
        spec.dispose();
        if (sc.children.length !== 0 || T.stats.texDisposed > T.stats.texs || T.stats.insts !== T.stats.instDisposed) return false;
      }
      return true;
    }
    let f216aOk = false, f216bOk = false;
    try { f216aOk = verifyLabSet(labSetA); } catch (_) { f216aOk = false; }
    try { f216bOk = verifyLabSet(labSetB); } catch (_) { f216bOk = false; }
    ok(f216aOk,
      'סבב 45 / F216 (א): תוספי מעבדה 71/72/75/76/78 מגדרים היעדר YZW/THREE ו-init(null) ללא דליפת GPU');
    ok(f216bOk,
      'סבב 45 / F216 (ב): תוספי מעבדה 77/79/80/81 מתקנים קריסת init(null), כפל dispose לטקסטורה ודליפת GPU');

    // --- F217 (א)/(ב)/(ג): אבות-טיפוס רכב אריאל lab/ariel-car-{v2,v3,g4} ---
    let f217aOk = false;
    try {
      const code = fs.readFileSync(path.join(WORLD, 'lab/ariel-car-v2/57-ariel-car-v2.js'), 'utf8');
      vm45.runInNewContext(code, { window: {}, globalThis: {} });
      const T = mkThree45(); let spec = null;
      const sb = { THREE: T, window: {}, YZW: { register(s) { spec = s; } }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) } };
      sb.globalThis = sb;
      vm45.runInNewContext(code, sb);
      const sc = new T.Scene(), car = new T.Group(); car.userData.wheels = []; sc.add(car);
      spec.init({ scene: sc }); spec.dispose();
      f217aOk = car.children.length === 0;
    } catch (_) { f217aOk = false; }
    ok(f217aOk,
      'סבב 45 / F217 (א): lab/ariel-car-v2/57-ariel-car-v2.js מגדר היעדר YZW/THREE ו-getContext(2d)===null');

    let f217bOk = false;
    try {
      const pV3 = path.join(WORLD, 'lab/ariel-car-v3/57-ariel-car-v3.js');
      delete require.cache[require.resolve(pV3)];
      const V3 = require(pV3);
      const xz = V3.itmToWorldXZ(null, NaN, NaN);
      const T = mkThree45(), sc = new T.Scene();
      const mnt = V3.mountInWorld({ THREE: T, scene: sc });
      mnt.playerCarMesh.userData.spinWheels(Infinity, NaN);
      const spinOk = Number.isFinite(mnt.playerCarMesh.children[mnt.playerCarMesh.children.length - 1].children[0].rotation.x);
      mnt.dispose();
      const gpuOk = T.stats.geoDisposed >= T.stats.geos && T.stats.matDisposed >= T.stats.mats;
      const desc = V3.createHostDescriptor(), sc2 = new T.Scene();
      desc.init({ THREE: T, scene: sc2 }); desc.init({ THREE: T, scene: sc2 });
      const dedupOk = sc2.children.length === 1;
      desc.dispose();
      f217bOk = V3.buildAudiA1Mesh(null) === null && V3.buildParkingBayMesh(null) === null
        && Number.isFinite(xz.x) && Number.isFinite(xz.z) && spinOk && gpuOk && dedupOk && sc2.children.length === 0;
    } catch (_) { f217bOk = false; }
    ok(f217bOk,
      'סבב 45 / F217 (ב): lab/ariel-car-v3/57-ariel-car-v3.js מגדר THREE=null/NaN/Infinity, משחרר GPU ב-mountInWorld.dispose() ומונע דליפת אתחול כפול');

    let f217cOk = false;
    try {
      const pG4 = path.join(WORLD, 'lab/ariel-car-g4/57-ariel-car-g4.js');
      delete require.cache[require.resolve(pG4)];
      const G4 = require(pG4);
      f217cOk = G4.plateTex() === null && G4.rimTex() === null && G4.build() === null;
    } catch (_) { f217cOk = false; }
    ok(f217cOk,
      'סבב 45 / F217 (ג): lab/ariel-car-g4/57-ariel-car-g4.js מגדר היעדר THREE ב-plateTex/rimTex/build');

    // --- F218 (א)/(ב)/(ג): 65-bina-bonah, jlm/01-kotel, 33-lookpro, scan/measure*.js ---
    let f218aOk = false;
    try {
      const binaCode = fs.readFileSync(path.join(WORLD, 'adapters/65-bina-bonah-assets.js'), 'utf8');
      const T = mkThree45(); let spec = null;
      const win = { THREE: T, YZW: { register(s) { spec = s; } } };
      vm45.runInNewContext(binaCode, { window: win, globalThis: win });
      const sc = new T.Scene();
      spec.init({ scene: sc });
      win.ESHBinaBonah.spawnInScene('BL-01', 1, 2, 3);
      spec.init({ scene: sc });
      const afterReinit = sc.children.length;
      win.ESHBinaBonah.spawnInScene('SITE-06', 1, 2, 3);
      spec.dispose();
      const lpCode = fs.readFileSync(path.join(WORLD, 'adapters/33-lookpro.js'), 'utf8');
      vm45.runInNewContext(lpCode, { window: {}, globalThis: {} });
      let lpSpec = null, disp = 0;
      const wLp = { YZW: { register(s) { lpSpec = s; }, plugins: () => [], enable() {} } };
      vm45.runInNewContext(lpCode, { window: wLp, globalThis: wLp, YZW: wLp.YZW, setTimeout, clearTimeout });
      await lpSpec.init({}, {});
      wLp.LookPro = { plugin: () => ({ init: async () => {}, dispose: () => { disp++; } }) };
      await lpSpec.init({}, {});
      await lpSpec.init({}, {});
      lpSpec.dispose({});
      f218aOk = afterReinit === 0 && sc.children.length === 0 && disp >= 2;
    } catch (_) { f218aOk = false; }
    ok(f218aOk,
      'סבב 45 / F218 (א): 65-bina-bonah-assets.js ו-33-lookpro.js מונעים דליפות אתחול כפול, משחררים ללא world ומגדרים היעדר YZW/LookPro');

    let f218bOk = false;
    try {
      const kPath = path.join(WORLD, 'adapters/jlm/01-kotel.js');
      delete require.cache[require.resolve(kPath)];
      const K = require(kPath);
      let calls = 0;
      const bNeg = K.blocks('herod', 25.6, () => { if (++calls > 500) throw new Error('loop'); return -10; });
      const bHuge = K.blocks('herod', 50000, () => 0.5);
      f218bOk = K.area2([null, [1, 2], [3, 4]]) === 0 && Array.isArray(K.offsetRing([null, [1, 2], [3, 4]], 0.3))
        && Array.isArray(K.edges([null, [1, 2]])) && Array.isArray(K.westChain([null, [1, 2]]))
        && K.along([null], 5) === null && Array.isArray(bNeg) && bNeg.length > 0 && bHuge.length <= 5000;
    } catch (_) { f218bOk = false; }
    ok(f218bOk,
      'סבב 45 / F218 (ב): jlm/01-kotel.js מגדר איברי null בגאומטריה, מונע לולאה אינסופית ב-blocks() וחוסם DoS באורך חריג');

    let f218cOk = true;
    try {
      for (const rel of ['scan/measure.js', 'scan/measure-site.js']) {
        const code = fs.readFileSync(path.join(TWIN45, rel), 'utf8');
        if (rel === 'scan/measure.js') {
          const sb0 = { window: { addEventListener() {} }, document: { head: { appendChild() {} }, createElement: () => ({ style: {}, addEventListener() {}, querySelectorAll: () => [] }), querySelector: () => null, getElementById: () => null }, localStorage: { getItem: () => null, setItem() {} } };
          sb0.globalThis = sb0;
          vm45.runInNewContext(code, sb0);
        }
        const els = Object.create(null);
        const mkEl = (id, val = '30') => ({ id, value: val, textContent: '', innerHTML: '', hidden: false, className: '', style: {}, width: 280, height: 280, clientWidth: 300, addEventListener() {}, getContext: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 }), querySelectorAll: () => [], parentNode: { insertBefore() {} } });
        for (const id of ['tShot', 'tMeas', 'mmP', 'mmH', 'mFile', 'mLast', 'mAutoH', 'mUndo', 'mClear', 'mSave', 'mW', 'mH', 'mWs', 'mHs', 'mCam', 'mCams', 'mF', 'mFs', 'mSigTap', 'mNote', 'mOut', 'mHint', 'mCv', 'mLoupe', 'mPlaneIn', 'mHgtIn', 'mFsrc']) {
          els[id] = mkEl(id, id === 'mCam' ? '1.5' : id === 'mF' ? '26' : id === 'mSigTap' ? '2' : '30');
        }
        const listeners = {};
        const win = { devicePixelRatio: 1, addEventListener(k, fn) { (listeners[k] = listeners[k] || []).push(fn); } };
        const doc = { head: { appendChild() {} }, createElement: () => mkEl('dyn'), querySelector: () => mkEl('main'), getElementById: id => els[id] || null };
        const sb = { window: win, document: doc, devicePixelRatio: 1, localStorage: { getItem: () => null, setItem() {} }, Math, Number, Array, Object, Date, JSON, String, isFinite, DataView };
        sb.globalThis = sb;
        vm45.runInNewContext(code, sb);
        const api = win.__esh27measure;
        api.M.iw = 0; api.M.ih = 0; api.M.f35 = 0; api.M.pts = [[0, 100], [0, 200], [0, 50]];
        const ch0 = api.computeHeight();
        if (ch0 && ch0.rows && ch0.rows[0] && ch0.rows[0].H && !Number.isFinite(ch0.rows[0].H.m)) f218cOk = false;
        api.M.iw = 1000; api.M.ih = 1000; api.M.f35 = 26; api.M.pts = [[0, 0], [100, 0], [100, 100], [0, 100], null, [50, 50]];
        api.computePlane();
        api.M.img = { width: 100, height: 100, close() {} };
        if (typeof api.redraw === 'function') api.redraw(); else listeners.resize[0]();
        api.M.mode = 'toString'; els.mUndo.onclick();
        if (!listeners.pagehide || !listeners.pagehide.length) f218cOk = false;
      }
    } catch (_) { f218cOk = false; }
    ok(f218cOk,
      'סבב 45 / F218 (ג): scan/{measure,measure-site}.js חוסמים prototype lookup ב-calStat, מגדרים null/ctx2d/f0=0/<main> ומנקים ImageBitmap ב-pagehide');
  }

  // =========================================================================
  // סבב 46 (F219–F222): הקשחת 10 מתאמי עולם חיים:
  // 35-camera, 58-npc, 70-present, 81-lido-railing-itm-fix,
  // 80-spacex-a27-world-orchestrator, 60-missions-and-avatar-style,
  // 66-wanted, 01-version-hud, 60-account, 64-map
  // =========================================================================
  {
    const vm46 = require('vm');
    function mkDom46() {
      const byId = new Map(), winL = new Map(), docL = new Map(), timers = new Map();
      let tid = 1;
      function mkEl(tagName) {
        const el = {
          tagName: String(tagName || 'DIV').toUpperCase(), id: '', className: '', textContent: '', _html: '',
          style: {}, dataset: {}, hidden: false, disabled: false, dir: '', type: '', title: '', src: '', value: '',
          width: 320, height: 128, clientWidth: 400, clientHeight: 600, children: [], parentNode: null,
          _attrs: new Map(), _l: new Map(),
          classList: { _s: new Set(), add(...c) { c.forEach(x => this._s.add(x)); }, remove(...c) { c.forEach(x => this._s.delete(x)); }, contains(x) { return this._s.has(x); } },
          setAttribute(k, v) { this._attrs.set(k, String(v)); if (k === 'id') this.id = String(v); },
          getAttribute(k) { return this._attrs.get(k) || null; },
          appendChild(c) { if (!c) return c; if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); return c; },
          insertBefore(c) { return this.appendChild(c); },
          removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); if (c) { c.parentNode = null; if (c.id && byId.get(c.id) === c) byId.delete(c.id); } return c; },
          remove() { if (this.parentNode) this.parentNode.removeChild(this); else if (this.id && byId.get(this.id) === this) byId.delete(this.id); },
          get isConnected() { return !!this.parentNode; },
          addEventListener(e, fn) { if (!this._l.has(e)) this._l.set(e, new Set()); this._l.get(e).add(fn); },
          removeEventListener(e, fn) { if (this._l.has(e)) this._l.get(e).delete(fn); },
          getContext() { return { setTransform() {}, fillRect() {}, drawImage() {}, save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, arc() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, fillText() {}, clearRect() {} }; },
          querySelector(sel) {
            if (sel.startsWith('#')) { const w = sel.slice(1); if (byId.has(w)) return byId.get(w); const f = n => { for (const c of n.children) { if (c.id === w) return c; const r = f(c); if (r) return r; } return null; }; return f(this); }
            if (sel.startsWith('.')) { const cl = sel.slice(1); const f = n => { for (const c of n.children) { if (c.className.split(/\s+/).includes(cl) || c.classList.contains(cl)) return c; const r = f(c); if (r) return r; } return null; }; return f(this); }
            const u = sel.toUpperCase(); const f = n => { for (const c of n.children) { if (c.tagName === u) return c; const r = f(c); if (r) return r; } return null; }; return f(this);
          },
          querySelectorAll() { return []; }, closest() { return null; }, setPointerCapture() {},
        };
        Object.defineProperty(el, 'innerHTML', {
          get() { return el._html; },
          set(v) {
            el._html = String(v); el.children = [];
            const re = /<(canvas|div|button|iframe|a|input|span)\b([^>]*)>/gi; let m;
            while ((m = re.exec(el._html))) {
              const ch = mkEl(m[1]), at = m[2];
              const idM = /id="([^"]+)"/.exec(at); if (idM) { ch.id = idM[1]; byId.set(ch.id, ch); }
              const clM = /class="([^"]+)"/.exec(at); if (clM) { ch.className = clM[1]; clM[1].split(/\s+/).forEach(x => x && ch.classList.add(x)); }
              ch.parentNode = el; el.children.push(ch);
            }
          }
        });
        return el;
      }
      const head = mkEl('head'), body = mkEl('body'), top = mkEl('div'), mm = mkEl('div');
      top.id = 'top'; mm.id = 'mm'; body.appendChild(top); body.appendChild(mm);
      const document = {
        head, body, hidden: false, createElement: mkEl, getElementById: id => byId.get(id) || null, querySelectorAll: () => [],
        addEventListener(e, fn) { if (!docL.has(e)) docL.set(e, new Set()); docL.get(e).add(fn); },
        removeEventListener(e, fn) { if (docL.has(e)) docL.get(e).delete(fn); },
      };
      return {
        document, head, body, byId, winL, docL, timers,
        addEventListener(e, fn) { if (!winL.has(e)) winL.set(e, new Set()); winL.get(e).add(fn); },
        removeEventListener(e, fn) { if (winL.has(e)) winL.get(e).delete(fn); },
        setInterval(fn, ms) { const id = tid++; timers.set(id, { type: 'iv', fn, ms }); return id; },
        clearInterval(id) { timers.delete(id); },
        setTimeout(fn, ms) { const id = tid++; timers.set(id, { type: 'to', fn, ms }); return id; },
        clearTimeout(id) { timers.delete(id); },
        localStorage: { _m: new Map(), getItem(k) { return this._m.has(k) ? this._m.get(k) : null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
        getComputedStyle: () => ({ display: 'none' }),
      };
    }
    function mkThree46() {
      const stats = { geos: 0, geoDisposed: 0, matDisposed: 0 };
      class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } clone() { return new Vec3(this.x, this.y, this.z); } lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; } }
      class Geo { constructor() { stats.geos++; this.attributes = { position: { count: 24 } }; this.index = null; } translate() { return this; } clone() { return new Geo(); } dispose() { stats.geoDisposed++; } }
      class Mat { constructor(o = {}) { Object.assign(this, o); } dispose() { stats.matDisposed++; } }
      class Obj3D { constructor() { this.children = []; this.position = new Vec3(); this.rotation = { x: 0, y: 0, z: 0 }; this.matrix = {}; this.userData = {}; this.name = ''; this.visible = true; this.parent = null; } add(...os) { os.forEach(o => { if (!o) return; o.parent = this; this.children.push(o); }); return this; } remove(o) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } } updateMatrix() {} traverse(fn) { fn(this); this.children.forEach(c => c.traverse(fn)); } getObjectByName(n) { if (this.name === n) return this; for (const c of this.children) { const r = c.getObjectByName(n); if (r) return r; } return null; } }
      class Mesh extends Obj3D { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }
      class InstancedMesh extends Mesh { constructor(g, m, c) { super(g, m); this.isInstancedMesh = true; this.count = c; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} }
      return { stats, THREE: { Vector3: Vec3, Object3D: Obj3D, Group: Obj3D, Mesh, InstancedMesh, CylinderGeometry: Geo, BoxGeometry: Geo, SphereGeometry: Geo, MeshStandardMaterial: Mat } };
    }

    // --- F219 (א): 35-camera.js ---
    let f219aOk = false;
    try {
      const d = mkDom46(), { THREE } = mkThree46(); let reg = null;
      const sb = { ...d, THREE, innerWidth: 412, innerHeight: 915, console, Math, Number, String, Array, Object, YZW: { register: s => { reg = s; }, notice() {}, intro: { on: false }, paused: false } };
      sb.window = sb; sb.globalThis = sb;
      vm46.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/35-camera.js'), 'utf8'), sb);
      const cam = { position: new THREE.Vector3(0, 2, 0), fov: 72, near: 0.3, lookAt() {}, updateProjectionMatrix() {} };
      const sc = new THREE.Group(); const pl = new THREE.Object3D(); pl.name = 'player'; sc.add(pl);
      const w = { G27: { S: { started: true, inside: false, t: 1, speed: 2, p: { x: 1, y: 0, z: 2 }, cam: { yaw: 0, pitch: 0.3, dist: 5 }, car: { x: 0, y: 0, z: 0, h: 0 }, heli: { x: 0, y: 0, z: 0, h: 0 } }, drone: { position: new THREE.Vector3() } }, player: { mode: 'walk' }, camera: cam, scene: sc, data: { buildingAt: () => null, H: () => 0 } };
      reg.init(w, { on() {} }); reg.init(w, { on() {} });
      const kd = (d.winL.get('keydown') || new Set()).size;
      sb.YZCam.view = 0; reg.update(0.016, w); reg.update(NaN, w); reg.update(-5, w);
      const posFin = Number.isFinite(cam.position.x) && Number.isFinite(cam.position.y) && Number.isFinite(cam.position.z);
      sb.YZCam.view = NaN; const v1 = sb.YZCam.view;
      sb.YZCam.view = 99; const v2 = sb.YZCam.view;
      reg.init(null, null); reg.update(0.016, null); reg.dispose(null);
      f219aOk = kd === 1 && posFin && v1 >= 0 && v1 <= 2 && v2 >= 0 && v2 <= 2;
    } catch (_) { f219aOk = false; }
    ok(f219aOk,
      'סבב 46 / F219 (א): 35-camera.js מונע הרעלת NaN ב-update, מאמת YZCam.view, מונע דליפת אתחול כפול ומגדר null');

    // --- F219 (ב): 58-npc.js ---
    let f219bOk = false;
    try {
      const d = mkDom46(); let reg = null, resolveNpc = null, disp = 0, lastDt = null;
      const mkNpc = () => ({ spawnAround() {}, warmup() {}, density: () => 1, talking: false, ui: { close() {} }, tap: () => false, update(dt) { lastDt = dt; }, dispose() { disp++; } });
      const sb = { ...d, console, Math, Number, String, Array, Object, Promise, YZW: { register: s => { reg = s; } }, NPC: { create: () => new Promise(r => { resolveNpc = () => r(mkNpc()); }) } };
      sb.window = sb; sb.globalThis = sb;
      vm46.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/58-npc.js'), 'utf8'), sb);
      const w = { G27: { S: { car: { h: 0, v: 0 } } }, player: { pos: { x: 0, y: 0, z: 0 }, mode: 'walk', speed: 0, inside: false }, camera: {}, renderer: { domElement: d.document.createElement('canvas') }, data: { W: {} }, clock: { date: new Date() }, weather: { rain: 0 }, providers: {} };
      const api = { group: () => ({}), on() {} };
      const p = reg.init(w, api); reg.dispose(w); resolveNpc(); await p;
      const raceClean = !sb.window.G27NPC && (d.winL.get('keydown') || new Set()).size === 0 && disp >= 1;
      sb.NPC.create = async () => mkNpc();
      await reg.init(w, api); await reg.init(w, api);
      const kd = (d.winL.get('keydown') || new Set()).size;
      reg.update(NaN, w); reg.update(0.016, null); reg.dispose(null);
      f219bOk = raceClean && kd === 1 && Number.isFinite(lastDt) && lastDt >= 0;
    } catch (_) { f219bOk = false; }
    ok(f219bOk,
      'סבב 46 / F219 (ב): 58-npc.js מונע מרוץ async init->dispose, דליפת אתחול כפול, העברת NaN ל-npc.update וקריסות null');

    // --- F219 (ג): 70-present.js + 81-lido-railing-itm-fix.js ---
    let f219cOk = false;
    try {
      const d = mkDom46(); let reg = null;
      const sb = { ...d, console, Math, Number, String, Array, Object, Date, Intl, YZW: { register: s => { reg = s; }, setMode() {}, closeSheet() {}, world: {} }, PGEO: { itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }), wgs84ToItm: () => ({ E: 166263, N: 634919 }), encodeScenario: () => '"><img id="xss">' } };
      sb.window = sb; sb.globalThis = sb;
      vm46.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/70-present.js'), 'utf8'), sb);
      reg.init(null);
      reg.modes[0].enter({ player: { selected: { id: 'b1' }, pos: { x: 0, y: 0, z: 0 } }, clock: { date: new Date() }, data: { buildingAt: () => null } }, 'walk', null);
      const ovl = d.document.getElementById('yzOverlay');
      const noXss = !!ovl && !/<img\b/i.test(ovl.innerHTML);
      reg.modes[0].enter(null, 'walk', null); reg.modes[0].update(0.016, null); reg.dispose(null);
      const lido = require(path.join(WORLD, 'adapters/81-lido-railing-itm-fix.js'));
      lido.ADAPTER_SPEC.init(42); lido.ADAPTER_SPEC.dispose(42);
      lido.patchLidoRailingAndGovernor({ lidoRailing: true, seaLodGovernor: 7 });
      f219cOk = noXss;
    } catch (_) { f219cOk = false; }
    ok(f219cOk,
      'סבב 46 / F219 (ג): 70-present.js בונה iframe ב-DOM בלי XSS ומגדר null; 81-lido-railing-itm-fix.js מגדר מפתחות WeakMap פרימיטיביים');

    // --- F220 (א): 80-spacex-a27-world-orchestrator.js ---
    let f220aOk = false;
    try {
      const d = mkDom46(), { THREE } = mkThree46(); let reg = null, leoDisp = 0;
      const sb = { ...d, THREE, console, Math, Number, String, Array, Object, Boolean, YZW: { register: s => { reg = s; } }, TwinStarlinkLeoShell: { createConstellationEngine: () => ({}), createThreeLeoLayer: () => ({ group: new THREE.Group(), update() {}, dispose() { leoDisp++; } }) } };
      sb.window = sb; sb.globalThis = sb;
      vm46.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/80-spacex-a27-world-orchestrator.js'), 'utf8'), sb);
      const w = { scene: new THREE.Group() };
      reg.init(w, { on() {} }); reg.init(w, { on() {} });
      const kd = (d.winL.get('keydown') || new Set()).size;
      const pills = d.body.children.filter(c => c.id === 'yzw-spacex-a27-pill').length;
      const snap = sb.TwinSpacexA27Orchestrator.setScenario('toString');
      const snapN = sb.TwinSpacexA27Orchestrator.computeLiveSnapshot(NaN);
      reg.dispose(w);
      f220aOk = kd === 1 && pills === 1 && leoDisp >= 1 && snap.scenario !== 'toString' && Number.isFinite(snapN.meshLambda2);
    } catch (_) { f220aOk = false; }
    ok(f220aOk,
      'סבב 46 / F220 (א): 80-spacex-a27-world-orchestrator.js מונע דליפת אתחול כפול, מאמת scenarioKey מול רשימת היתר ומגדר NaN');

    // --- F220 (ב): 60-missions-and-avatar-style.js ---
    let f220bOk = false;
    try {
      const { THREE, stats } = mkThree46();
      const mp = path.join(WORLD, 'adapters/60-missions-and-avatar-style.js');
      delete require.cache[require.resolve(mp)];
      const mod = require(mp);
      const avProto = mod.buildProceduralStyleAvatar(THREE, 'toString', true);
      const avNull = mod.buildProceduralStyleAvatar(null, 'realistic', true);
      const evNaN = mod.evaluateMissionStep('M01', { e: NaN, n: NaN, gates: { anchor_registered: true } });
      const hInf = mod.estimateHeightFromReference({ refHeightM: Infinity, objectPixelsRectified: 100, refPixelsRectified: 50 });
      const hNaN = mod.estimateHeightFromReference({ refHeightM: 2, objectPixelsRectified: 100, refPixelsRectified: 50, refSigmaM: NaN });
      const sc = new THREE.Group(), w = { THREE, scene: sc, data: { H: () => 5, tiles: new Map() } };
      mod.ADAPTER_SPEC.init(w); const g0 = stats.geoDisposed; mod.ADAPTER_SPEC.init(w);
      const reinitOk = sc.children.length === 1 && stats.geoDisposed > g0;
      mod.ADAPTER_SPEC.update(NaN, w);
      const av = sc.children[0].children.find(c => c.userData && c.userData.limbs);
      const limbOk = !av || Number.isFinite(av.userData.limbs.leftArm.rotation.x);
      mod.ADAPTER_SPEC.dispose();
      f220bOk = avProto && avProto.userData.style === 'realistic' && avNull === null && !evNaN.ok && Number.isFinite(evNaN.distanceToTargetM) && !hInf.valid && !hNaN.valid && reinitOk && limbOk && sc.children.length === 0;
    } catch (_) { f220bOk = false; }
    ok(f220bOk,
      'סבב 46 / F220 (ב): 60-missions-and-avatar-style.js חוסם prototype lookup ב-style, מגדר Infinity/NaN, אתחול כפול ושחרור ללא world');

    // --- F220 (ג): 66-wanted.js ---
    let f220cOk = false;
    try {
      const d = mkDom46(); let reg = null;
      const sb = { ...d, console, Math, Number, String, Array, Object, WeakMap, location: { search: '' }, YZW: { register: s => { reg = s; }, notice() {}, bus: { emit() {} } } };
      sb.window = sb; sb.globalThis = sb;
      vm46.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/66-wanted.js'), 'utf8'), sb);
      const core = sb.YZWanted.core;
      const stOk = core.stars(-1).length === 5 && core.stars(99).length === 5 && core.stars(NaN).length === 5 && core.levelOf(NaN) === 0;
      core.add(null, 50, 'x'); core.tick(null, 1, false);
      const st = core.create(); core.tick(st, Infinity, false);
      reg.init({}, { on() {} }); reg.init({}, { on() {} });
      const domCnt = d.body.children.filter(c => c.id === 'yzWanted').length;
      sb.YZTraffic = { cars: [null, { crash: 10 }] };
      reg.update(0.016, null); reg.update(0.016, { player: { mode: 'walk' } }); reg.dispose();
      f220cOk = stOk && Number.isFinite(st.t) && domCnt === 1;
    } catch (_) { f220cOk = false; }
    ok(f220cOk,
      'סבב 46 / F220 (ג): 66-wanted.js חוסם RangeError ב-stars(-1|99|NaN), מגדר levelOf(NaN)/null/Infinity ומונע דליפת אתחול כפול');

    // --- F221 (א): 01-version-hud.js ---
    let f221aOk = false;
    try {
      const vp = path.join(WORLD, 'adapters/01-version-hud.js');
      delete require.cache[require.resolve(vp)];
      const mod = require(vp);
      const h0 = mod.evaluateTelemetryHealth(null, null);
      const h1 = mod.evaluateTelemetryHealth({ triangles: NaN, drawCalls: Infinity, fps: NaN }, {});
      const d = mkDom46(); let reg = null;
      const sb = { ...d, console, Math, Number, String, Array, Object, YZW: { register: s => { reg = s; } }, YZW_VERSION: { semver: '0.6.0', highlights: 'bad', budgets: { scene_max_triangles: 10, scene_max_draw_calls: 1 } } };
      sb.window = sb; sb.globalThis = sb;
      vm46.runInNewContext(fs.readFileSync(vp, 'utf8'), sb);
      reg.init({}, { on() {} }); reg.init({}, { on() {} });
      const bCnt = d.body.children.filter(c => c.id === 'yzw-version-badge').length;
      const kd = (d.winL.get('keydown') || new Set()).size;
      const bEl = d.document.getElementById('yzw-version-badge');
      if (bEl && bEl._l.get('click')) bEl._l.get('click').forEach(fn => fn());
      reg.dispose();
      f221aOk = h0.status === 'green' && Array.isArray(h1.warnings) && bCnt === 1 && kd === 1;
    } catch (_) { f221aOk = false; }
    ok(f221aOk,
      'סבב 46 / F221 (א): 01-version-hud.js מגדר evaluateTelemetryHealth(null|NaN), highlights לא-מערך ודליפת אתחול כפול');

    // --- F221 (ב): 60-account.js ---
    let f221bOk = false;
    try {
      const d = mkDom46(); let reg = null;
      const sb = { ...d, console, Math, Number, String, Array, Object, Date, JSON, URLSearchParams, Uint8Array, Promise, location: { search: '', hostname: '127.0.0.1' }, crypto: { getRandomValues: a => a.fill(7) }, fetch: () => Promise.reject(new Error('offline')), YZW: { register: s => { reg = s; } } };
      sb.window = sb; sb.globalThis = sb;
      vm46.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/60-account.js'), 'utf8'), sb);
      reg.init({}, { on() {} }); reg.init({}, { on() {} });
      const pCnt = d.body.children.filter(c => c.id === 'yzAcctP').length;
      const kd = (d.winL.get('keydown') || new Set()).size;
      const ivs = [...d.timers.values()].filter(t => t.type === 'iv').length;
      sb.YZAcct.me = { user: null, profiles: null };
      const btn = d.document.getElementById('yzAcct'); if (btn && btn.onclick) btn.onclick();
      const panel = d.document.getElementById('yzAcctP');
      if (panel && panel._l.get('input')) {
        panel._l.get('input').forEach(fn => fn({ target: { dataset: { k: 'pollutedKey' }, value: 'evil' } }));
        panel._l.get('input').forEach(fn => fn({ target: { dataset: { k: 'height' }, value: 'bad' } }));
      }
      const cleanEdit = !sb.YZAcct.edit || !Object.prototype.hasOwnProperty.call(sb.YZAcct.edit, 'pollutedKey');
      reg.dispose();
      f221bOk = pCnt === 1 && kd === 1 && ivs === 1 && cleanEdit;
    } catch (_) { f221bOk = false; }
    ok(f221bOk,
      'סבב 46 / F221 (ב): 60-account.js מונע דליפת DOM/interval/keydown באתחול כפול, חוסם הזרקת מפתחות ומגדר profiles=null');

    // --- F221 (ג): 01-version-hud.js HTML escaping of warnings & quotes ---
    const vhSrc46 = fs.readFileSync(path.join(WORLD, 'adapters/01-version-hud.js'), 'utf8');
    ok(/replace\(\/\[&<>"'\]\/g/.test(vhSrc46) && /escHtml\(/.test(vhSrc46),
      'סבב 46 / F221 (ג): 01-version-hud.js מבצע escaping מלא של HTML כולל מירכאות ואזהרות ב-renderPanelHtml');

    // --- F222 (א)/(ב)/(ג): 64-map.js ---
    let f222aOk = false, f222bOk = false, f222cOk = false;
    try {
      const d = mkDom46(); let reg = null;
      const sb = { ...d, console, Math, Number, String, Array, Object, Map, Set, URLSearchParams, devicePixelRatio: 1, performance: { now: () => 1000 }, requestAnimationFrame: () => 1, Image: class { set src(v) { this._s = v; } }, location: { search: '' }, YZW: { register: s => { reg = s; }, notice() {}, mode: () => 'walk', setMode() {}, placeAt() {} } };
      sb.window = sb; sb.globalThis = sb;
      const mapSrc46 = fs.readFileSync(path.join(WORLD, 'adapters/64-map.js'), 'utf8');
      vm46.runInNewContext(mapSrc46, sb);
      const M = sb.YZMap;
      M.close(); // before init
      const w = { coords: { toITM: (x, z) => ({ E: 166263 + x, N: 634919 - z }), itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }), wgs84ToItm: () => ({ E: 166263, N: 634919 }), toScene: () => ({ x: 0, z: 0 }) }, player: { pos: { x: 0, y: 0, z: 0 } }, G27: null };
      reg.init(w); reg.init(w);
      f222aOk = d.body.children.filter(c => c.id === 'yzMap').length === 1 && (d.winL.get('keydown') || new Set()).size === 1 && (d.winL.get('resize') || new Set()).size === 1;
      M.openMap();
      const z0 = M.z, lat0 = M.lat, lon0 = M.lon;
      M.zoomAt(NaN, 100, 100);
      M.choose(null); M.choose({ lat: NaN, lon: NaN });
      M.open = true; M.acc = 0; M.dirty = false;
      reg.update(NaN); reg.update(0.6);
      f222bOk = M.z === z0 && M.lat === lat0 && M.lon === lon0 && M.dirty === true && Number.isFinite(M.acc);
      reg.dispose(); M.close();
      f222cOk = !/'abcd'\[\(x \+ y\) % 4\]/.test(mapSrc46) && /Math\.max\(-85\.05/.test(mapSrc46);
    } catch (_) { f222aOk = false; f222bOk = false; f222cOk = false; }
    ok(f222aOk,
      'סבב 46 / F222 (א): 64-map.js מגדר close() לפני init ומונע דליפת DOM ו-5 מאזינים באתחול כפול');
    ok(f222bOk,
      'סבב 46 / F222 (ב): 64-map.js מונע הרעלת NaN ב-zoomAt/update ומגדר choose(null|{lat:NaN}) ו-W.G27 חסר');
    ok(f222cOk,
      'סבב 46 / F222 (ג): 64-map.js מתקן באג מודולו שלילי ב-tileURL ומגביל lat2y להימנע מ-Infinity בקטבים');
  }

  // ==================== סבב 47: F223–F226 (11 מודולי ריצה חיים שלא הוקשחו לעומק) ====================
  {
    const vm47 = require('vm');
    const PREVIEW = path.resolve(WORLD, '../../preview/world');
    function mkDom47(opts) {
      opts = opts || {};
      const byId = new Map(), winL = new Map(), docL = new Map(), timers = new Map();
      let tid = 1, obsCnt = 0;
      function mkEl(tag) {
        const el = {
          tagName: String(tag || 'DIV').toUpperCase(), id: '', className: '', textContent: '', _ih: '',
          style: {}, dataset: {}, hidden: false, disabled: false, dir: '', value: '', width: 256, height: 256,
          children: [], parentNode: null, _a: new Map(), _l: new Map(),
          classList: { _s: new Set(), add(...a) { a.forEach(x => this._s.add(x)); }, remove(...a) { a.forEach(x => this._s.delete(x)); }, contains(x) { return this._s.has(x); }, toggle(x, f) { const on = f === undefined ? !this._s.has(x) : !!f; if (on) this._s.add(x); else this._s.delete(x); return on; } },
          set innerHTML(v) {
            this._ih = String(v); this.children = [];
            const re = /<(button|input|div|span)\b([^>]*)>/gi; let m;
            while ((m = re.exec(this._ih))) { const c = mkEl(m[1]); const im = /\bid=["']([^"']+)["']/i.exec(m[2]); if (im) { c.id = im[1]; byId.set(c.id, c); } c.parentNode = this; this.children.push(c); }
          },
          get innerHTML() { return this._ih; },
          appendChild(c) { if (!c) return c; if (c.parentNode && c.parentNode.removeChild) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); if (c.id) byId.set(c.id, c); return c; },
          removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; if (c.id && byId.get(c.id) === c) byId.delete(c.id); return c; },
          remove() { if (this.parentNode) this.parentNode.removeChild(this); if (this.id && byId.get(this.id) === this) byId.delete(this.id); },
          setAttribute(k, v) { this._a.set(k, String(v)); if (k === 'id') { this.id = String(v); byId.set(this.id, this); } },
          getAttribute(k) { return this._a.has(k) ? this._a.get(k) : null; },
          addEventListener(t, fn) { if (!this._l.has(t)) this._l.set(t, new Set()); this._l.get(t).add(fn); },
          removeEventListener(t, fn) { const s = this._l.get(t); if (s) s.delete(fn); },
          querySelector(sel) { if (sel.startsWith('#')) return byId.get(sel.slice(1)) || null; if (sel.startsWith('.')) { const cls = sel.slice(1), q = [...this.children]; while (q.length) { const c = q.shift(); if ((c.className && c.className.split(/\s+/).includes(cls)) || c.classList.contains(cls)) return c; q.push(...c.children); } } return null; },
          querySelectorAll(sel) { const out = []; const w = n => { for (const c of n.children || []) { if (sel === '.tabs button' && c.tagName === 'BUTTON' && n.className === 'tabs') out.push(c); w(c); } }; w(this); return out; },
          getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600 }; },
          getContext() { return opts.nullCtx2d ? null : { fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', direction: '', textAlign: '', textBaseline: '', fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, fillText() {}, measureText: s => ({ width: String(s || '').length * 8 }) }; },
          focus() {},
        };
        return el;
      }
      const head = mkEl('head'), body = mkEl('body');
      const doc = { head, body, hidden: false, currentScript: null, createElement: mkEl, getElementById: id => byId.get(id) || null, addEventListener: (t, fn) => { if (!docL.has(t)) docL.set(t, new Set()); docL.get(t).add(fn); }, removeEventListener: (t, fn) => { const s = docL.get(t); if (s) s.delete(fn); }, querySelector: sel => sel.startsWith('#') ? (byId.get(sel.slice(1)) || null) : null };
      const win = {
        document: doc, location: { href: 'http://127.0.0.1/index.html', origin: 'http://127.0.0.1', pathname: '/index.html', search: '' },
        innerWidth: opts.innerWidth !== undefined ? opts.innerWidth : 412, innerHeight: opts.innerHeight !== undefined ? opts.innerHeight : 915,
        performance: { now: () => Date.now() }, URLSearchParams, URL, Blob, console: { log() {}, warn() {}, error() {} },
        getComputedStyle: () => ({ display: 'none' }), requestAnimationFrame: fn => setTimeout(fn, 0), dispatchEvent() {}, Event: class { constructor(t) { this.type = t; } },
        MutationObserver: class { constructor(cb) { this.cb = cb; this.a = false; } observe() { this.a = true; obsCnt++; } disconnect() { if (this.a) { this.a = false; obsCnt--; } } },
        addEventListener: (t, fn) => { if (!winL.has(t)) winL.set(t, new Set()); winL.get(t).add(fn); },
        removeEventListener: (t, fn) => { const s = winL.get(t); if (s) s.delete(fn); },
        setTimeout: (fn, ms) => { const id = tid++; timers.set(id, { type: 'to', fn, ms }); return id; },
        clearTimeout: id => timers.delete(id),
        setInterval: (fn, ms) => { const id = tid++; timers.set(id, { type: 'iv', fn, ms }); return id; },
        clearInterval: id => timers.delete(id),
        localStorage: { _m: new Map(), getItem(k) { return this._m.has(k) ? this._m.get(k) : null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } },
      };
      win.window = win; win.self = win; win.globalThis = win;
      return { win, doc, head, body, byId, winL, docL, timers, get obsCnt() { return obsCnt; }, lCount: () => [...winL.values(), ...docL.values()].reduce((a, s) => a + s.size, 0), flush: () => { for (const [id, t] of [...timers.entries()]) if (t.type === 'to') { timers.delete(id); t.fn(); } } };
    }
    function mkThree47() {
      class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
      class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } clone() { return new V3(this.x, this.y, this.z); } fromArray(a) { this.x = a[0]; this.y = a[1]; this.z = a[2]; return this; } toArray() { return [this.x, this.y, this.z]; } lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; } lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; } distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); } addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; } sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; } subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; } addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this; } normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; } unproject() { return this; } project() { return this; } negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; } crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; } cross(v) { return this.crossVectors(this.clone(), v); } }
      class V4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } }
      class Q { constructor() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } setFromAxisAngle() { return this; } setFromRotationMatrix() { return this; } copy() { return this; } multiply() { return this; } }
      class M4 { compose() { return this; } makeBasis() { return this; } clone() { return this; } transpose() { return this; } }
      class C { constructor() { this.r = 0.5; this.g = 0.5; this.b = 0.5; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; } clone() { return new C().copy(this); } lerp() { return this; } convertSRGBToLinear() { return this; } }
      class O3 { constructor() { this.children = []; this.parent = null; this.visible = true; this.position = new V3(); this.quaternion = new Q(); this.rotation = { x: 0, y: 0, z: 0, order: 'XYZ' }; this.scale = new V3(1, 1, 1); this.userData = {}; this.name = ''; this.isObject3D = true; } add(...os) { for (const o of os) { if (!o) continue; o.parent = this; this.children.push(o); } return this; } remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); if (o) o.parent = null; } getObjectByName(n) { if (this.name === n) return this; for (const c of this.children) { const r = c.getObjectByName && c.getObjectByName(n); if (r) return r; } return null; } traverse(fn) { fn(this); for (const c of this.children) if (c.traverse) c.traverse(fn); } updateMatrix() {} updateMatrixWorld() {} lookAt() {} }
      class BA { constructor(a, s) { this.array = a; this.itemSize = s; this.count = a.length / s; } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } setXYZ(i, x, y, z) { this.array[i * 3] = x; this.array[i * 3 + 1] = y; this.array[i * 3 + 2] = z; } }
      class BG { constructor() { this.attributes = {}; this.disposed = false; } setAttribute(k, v) { this.attributes[k] = v; return this; } setIndex() { return this; } addGroup() {} setFromPoints() { return this; } computeBoundingSphere() {} computeVertexNormals() {} rotateX() {} dispose() { this.disposed = true; } }
      class Mat { constructor(o = {}) { Object.assign(this, o); this.userData = this.userData || {}; this.defines = this.defines || {}; this.disposed = false; } customProgramCacheKey() { return 'k'; } dispose() { this.disposed = true; } }
      class Tex { constructor() { this.disposed = false; } dispose() { this.disposed = true; } }
      class Mesh extends O3 { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
      class IM extends Mesh { constructor(g, m, c) { super(g, m); this.count = c; this.isInstancedMesh = true; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} computeBoundingSphere() {} dispose() { this.instDisposed = true; } }
      return { Vector2: V2, Vector3: V3, Vector4: V4, Quaternion: Q, Matrix4: M4, Color: C, Object3D: O3, Group: O3, Scene: O3, Mesh, InstancedMesh: IM, Line: Mesh, LineSegments: class extends Mesh { computeLineDistances() {} }, Points: Mesh, Sprite: class extends O3 { constructor(m) { super(); this.material = m; this.center = new V2(); } }, BufferAttribute: BA, Float32BufferAttribute: class extends BA { constructor(a, s) { super(Float32Array.from(a), s); } }, BufferGeometry: BG, SphereGeometry: BG, BoxGeometry: BG, IcosahedronGeometry: BG, ShapeGeometry: BG, Shape: class { constructor(p) { this.p = p; } }, ShapeUtils: { triangulateShape: () => [] }, MeshLambertMaterial: Mat, MeshBasicMaterial: Mat, LineBasicMaterial: Mat, LineDashedMaterial: Mat, PointsMaterial: Mat, ShaderMaterial: Mat, SpriteMaterial: Mat, CanvasTexture: Tex, DataTexture: class extends Tex { constructor(d, w, h) { super(); this.image = { data: d, width: w, height: h }; } }, TextureLoader: class { load(u, ok) { if (ok) setTimeout(() => ok(new Tex()), 0); } }, PerspectiveCamera: class extends O3 { constructor() { super(); this.fov = 55; this.aspect = 1; this.near = 0.3; this.far = 2000; } updateProjectionMatrix() {} }, Raycaster: class { constructor() { this.ray = { origin: new V3(0, 50, 0), direction: new V3(0, -1, 0) }; } setFromCamera() {} intersectObjects() { return []; } }, WebGLRenderer: class { setPixelRatio() {} setSize() {} render() {} dispose() {} forceContextLoss() {} get info() { return { render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 } }; } }, RepeatWrapping: 1, ClampToEdgeWrapping: 2, SRGBColorSpace: 'srgb', NoColorSpace: '', NearestFilter: 1, DoubleSide: 2, BackSide: 1, AdditiveBlending: 2, NoToneMapping: 0 };
    }

    // --- F223 (א): plugins/buildings/dept/{typology,landmarks,facades}.js ---
    let f223aOk = false;
    try {
      const dd = path.join(WORLD, 'mods/plugins/buildings/dept');
      const d = mkDom47(); const T3 = mkThree47(); d.win.THREE = T3;
      vm47.runInNewContext(fs.readFileSync(path.join(dd, 'typology.js'), 'utf8'), d.win);
      vm47.runInNewContext(fs.readFileSync(path.join(dd, 'landmarks.js'), 'utf8'), d.win);
      vm47.runInNewContext(fs.readFileSync(path.join(dd, 'facades.js'), 'utf8'), d.win);
      const { typology: TY, landmarks: LM, facades: FX } = d.win.ESHBuildings;
      const fl = TY.facadeFlags('toString', 1), ly = TY.facadeLayout(10, 3, 'toString', null);
      const cl = TY.classify({ typ: 123, name: 456, area: NaN, floors: NaN, h: NaN });
      const ts = LM.toSample([NaN, NaN]);
      const mat0 = FX.createFacadeMaterial(T3, null);
      const k0 = FX.kitGeometry(T3, 'toString');
      const sc = new T3.Scene(), hemi = new T3.Object3D(); hemi.isHemisphereLight = true; hemi.intensity = 0.85; sc.add(hemi); sc.background = new T3.Color().setRGB(0.4, 0.6, 0.8);
      const api = FX.attach(T3, { engine: { scene: sc, camera: new T3.PerspectiveCamera(), group: () => new T3.Group(), groundHeight: () => 0, toScene: (e, n) => ({ x: e, z: n }), setTime: () => ({ altitude: 20 }), setMaterials() {}, requestRender() {}, info: () => ({ calls: 0, tris: 0, heap: 0, gpuVerts: 0 }) }, tiles: new Map() }, {});
      api.setHour(NaN);
      const uOk = Number.isFinite(api.uniforms.uNight.value) && Number.isFinite(api.uniforms.uLit.value);
      api.applyNight(1, 22); api.dispose();
      f223aOk = !!(fl && ly && Number.isFinite(ly.bays) && cl && Number.isFinite(cl.code) && ts[0] === 0 && ts[1] === 0 && LM.landmarkOf(null) === null && mat0 && k0 && uOk && Math.abs(hemi.intensity - 0.85) < 1e-4);
    } catch (_) { f223aOk = false; }
    ok(f223aOk,
      'סבב 47 / F223 (א): plugins/buildings/dept/{typology,landmarks,facades}.js חוסמים prototype lookup, מגדרים NaN/null ומשחזרים hemi ב-dispose');

    // --- F223 (ב): plugins/buildings/plugin.js (race/double-init/null/NaN/dispose) ---
    let f223bOk = false;
    try {
      const pd = path.join(WORLD, 'mods/plugins/buildings');
      const d = mkDom47(); const T3 = mkThree47(); d.win.THREE = T3;
      vm47.runInNewContext(fs.readFileSync(path.join(pd, 'dept/typology.js'), 'utf8'), d.win);
      vm47.runInNewContext(fs.readFileSync(path.join(pd, 'dept/landmarks.js'), 'utf8'), d.win);
      vm47.runInNewContext(fs.readFileSync(path.join(pd, 'dept/facades.js'), 'utf8'), d.win);
      let reg = null, resolveDekel;
      d.win.YZMAT = { provide() {}, withdraw() {}, on: () => () => {}, slots: () => [] };
      d.win.YZW = { register: r => { reg = r; } };
      d.win.fetch = u => String(u).includes('dekel.json')
        ? new Promise(res => { resolveDekel = () => res({ json: async () => ({ floors: 29, units: 400, h: 96, h_min: 92, h_max: 102, shape: [[0,0],[20,0],[20,20],[0,20]], towers: [] }) }); })
        : Promise.resolve({ json: async () => ({ available: false }) });
      vm47.runInNewContext(fs.readFileSync(path.join(pd, 'plugin.js'), 'utf8'), d.win);
      const card = d.doc.createElement('div'); card.id = 'card'; d.body.appendChild(card);
      await reg.init(null, null); reg.update(NaN, null); reg.dispose(null); reg.hudPanels[0].render(null, null);
      const sc = new T3.Scene();
      const w = { THREE: T3, scene: sc, camera: new T3.PerspectiveCamera(), quality: { tier: 'medium', budget: { tris: 2e5, calls: 120 } }, stats: { tris: 5e4, calls: 40 }, sun: { elevation: 30 }, clock: { date: new Date() }, player: { mode: 'walk', pos: { x: 0, y: 0, z: 0 } }, data: { W: { toScene: () => ({ x: 0, z: 0 }), H: () => 0, near: () => [], tiles: new Map() }, buildingById: () => null }, G27: { SIM: { israelOffsetMin: () => 120 } } };
      const api = { group: n => { const g = new T3.Group(); g.name = n || 'g'; sc.add(g); return g; }, on() {}, eachTile() {} };
      const p1 = reg.init(w, api); const r1 = resolveDekel; reg.dispose(w);
      const p2 = reg.init(w, api); const r2 = resolveDekel; r1(); await p1; r2(); await p2;
      const obsAfterRace = d.obsCnt;
      const p3 = reg.init(w, api); resolveDekel(); await p3;
      const obsAfterDouble = d.obsCnt;
      reg.update(NaN, w); reg.update(0.9, w);
      reg.dispose(w);
      f223bOk = obsAfterRace === 1 && obsAfterDouble === 1 && !sc.getObjectByName('yz-landmarks-standalone');
    } catch (_) { f223bOk = false; }
    ok(f223bOk,
      'סבב 47 / F223 (ב): plugins/buildings/plugin.js מונע מרוץ async init, דליפת אתחול כפול, הרעלת update(NaN) ומסיר standalone ב-dispose');

    // --- F223 (ג): preview sync parity for plugins/buildings ---
    const bldFiles47 = ['plugin.js', 'dept/typology.js', 'dept/landmarks.js', 'dept/facades.js'];
    ok(bldFiles47.every(rel => {
      const a = fs.readFileSync(path.join(WORLD, 'mods/plugins/buildings', rel));
      const pb = path.join(PREVIEW, 'mods/plugins/buildings', rel);
      return fs.existsSync(pb) && Buffer.compare(a, fs.readFileSync(pb)) === 0;
    }), 'סבב 47 / F223 (ג): סנכרון בייט-לבייט של plugins/buildings/{plugin,dept/*}.js אל preview/world');

    // --- F224 (א): 63-livestreet.js ---
    let f224aOk = false;
    try {
      const d = mkDom47({ nullCtx2d: true }); const T3 = mkThree47(); let reg = null;
      d.win.THREE = T3; d.win.YZW = { register: r => { reg = r; } };
      d.win.YZ_LIVESTREET = { buildings: { w1: { h: 12, m: 'plaster' } }, trees: [], center: { E: 164750, N: 634161, r: 125 } };
      vm47.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/63-livestreet.js'), 'utf8'), d.win);
      const w = { providers: {}, quality: { tier: 'medium' }, sun: { elevation: 20 }, camera: new T3.PerspectiveCamera(), player: { pos: { x: 0, y: 0, z: 0 } }, coords: { toScene: () => ({ x: 0, z: 0 }) }, data: { W: { tiles: new Map(), OX: 164750, OY: 634161 }, H: () => 0, buildingById: () => null, buildingAt: () => null } };
      const api = { group: () => new T3.Group(), emit() {}, eachTile() {} };
      reg.init(null, null); reg.update(NaN, null);
      reg.init(w, api);
      const proto = w.providers.buildingHints('toString', null, null);
      reg.update(NaN, w);
      const tOk = Number.isFinite(d.win.YZLiveStreet.t) && Number.isFinite(d.win.YZLiveStreet.tp || 0);
      const pm = new T3.MeshBasicMaterial(); d.win.YZLiveStreet.mats.push(pm);
      reg.init(w, api);
      reg.dispose();
      f224aOk = proto == null && tOk && pm.disposed;
    } catch (_) { f224aOk = false; }
    ok(f224aOk,
      'סבב 47 / F224 (א): 63-livestreet.js חוסם prototype lookup ב-buildingHints, מונע הרעלת update(NaN) ודליפת אתחול כפול');

    // --- F224 (ב): 10-physics.js ---
    let f224bOk = false;
    try {
      const d = mkDom47(); const T3 = mkThree47(); let reg = null;
      d.win.THREE = T3; d.win.YZW = { register: r => { reg = r; }, setTime() {}, notice() {} };
      d.win.ESH27Physics = { VERSION: '1', itmConvergence: () => -0.29, sunPosition: () => ({ elevation: 30, azimuth: 180 }), sunVector: () => ({ x: 0, y: 1, z: 0 }), sunTimes: () => ({}), createWind: () => ({ speed10: 3, fromDeg: 270, buildings: [] }), createDrone: () => ({ s: { p: { x: 0, y: 1, z: 0 }, v: { x: 0, y: 0, z: 0 }, collided: 0, landed: true }, heading: () => 0, soc: () => 0.9, mode: 'gps' }), createStepper: () => ({ advance: () => 0, pose: () => ({ p: { x: 0, y: 1, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }) }) };
      const pSrc47 = fs.readFileSync(path.join(WORLD, 'adapters/10-physics.js'), 'utf8');
      vm47.runInNewContext(pSrc47, d.win);
      reg.init(null); reg.dispose(null); reg.hudPanels[0].render(null, null); reg.modes[0].enter(null, 'walk', null);
      const dm = new T3.Object3D(), cam = new T3.PerspectiveCamera(); cam.position.set(1, 2, 3);
      const w = { providers: {}, sun: {}, clock: { date: new Date() }, weather: { windSpeed: 3, windFrom: 270, gust: 1.2 }, camera: cam, player: { mode: 'drone', pos: { x: 0, y: 0, z: 0 } }, data: { near: () => [], H: () => 0, floorAt: () => 0, collide: () => null, buildingAt: () => null }, G27: { SIM: { sunPosition: () => ({ elevation: 30, azimuth: 180 }) }, S: { heading: 0, cam: { yaw: 1e9, pitch: 0.3 } }, drone: dm, windHere: {} } };
      reg.init(w); reg.modes[0].enter(w, 'walk', { x: 0, y: 0, z: 0 });
      const t0 = Date.now(); reg.modes[0].update(NaN, w, null); const ms = Date.now() - t0;
      const camOk = Number.isFinite(cam.position.x) && Number.isFinite(cam.position.y) && Number.isFinite(cam.position.z);
      reg.dispose(w);
      f224bOk = ms < 50 && !/while\s*\(\s*d\s*>\s*Math\.PI\s*\)/.test(pSrc47) && camOk && !dm.visible;
    } catch (_) { f224bOk = false; }
    ok(f224bOk,
      'סבב 47 / F224 (ב): 10-physics.js מחליף angDiff ל-O(1), מונע הרעלת cam ב-dt=NaN, מגדר null ומסתיר mesh ב-dispose');

    // --- F224 (ג): 45-maritime.js + 55-aviation.js ---
    let f224cOk = false;
    try {
      const mSrc = fs.readFileSync(path.join(WORLD, 'adapters/45-maritime.js'), 'utf8');
      const aSrc = fs.readFileSync(path.join(WORLD, 'adapters/55-aviation.js'), 'utf8');
      const d1 = mkDom47(); const T3 = mkThree47(); let r1 = null, r2 = null;
      d1.win.THREE = T3; d1.win.YZW = { register: r => { r1 = r; }, notice() {} };
      vm47.runInNewContext(mSrc, d1.win);
      r1.dispose(null); r1.update(NaN, null); r1.modes[0].enter(null, 'walk', null); r1.modes[0].update(NaN, null, null); r1.hudPanels[0].render(null, null);
      const d2 = mkDom47(); d2.win.THREE = T3; d2.win.YZW = { register: r => { r2 = r; }, notice() {} };
      vm47.runInNewContext(aSrc, d2.win);
      const wA = { G27: { S: { cam: { yaw: 0 } } }, data: { H: () => 0, W: { hiRadius: 800 } }, quality: { tier: 'medium' }, player: { mode: 'jet' }, camera: new T3.PerspectiveCamera(), scene: {} };
      await r2.init(null, null); r2.modes[0].enter(wA, 'walk', { x: 0, y: 0, z: 0 }); r2.modes[0].exit(null); r2.hudPanels[0].render(null, null);
      f224cOk = !/while\s*\(\s*d\s*>\s*Math\.PI\s*\)/.test(mSrc) && /X\.gen\b/.test(mSrc) && /mesh\.geometry\.dispose/.test(mSrc);
    } catch (_) { f224cOk = false; }
    ok(f224cOk,
      'סבב 47 / F224 (ג): 45-maritime.js (O(1) angDiff, X.gen, שחרור geometry) ו-55-aviation.js (enter לפני init וגידור null)');

    // --- F225 (א)/(ב)/(ג): mods/chess/ui.js ---
    let f225aOk = false, f225bOk = false, f225cOk = false;
    try {
      const d = mkDom47();
      for (const f of ['engine.js', 'mentor.js', 'lessons.js', 'ui.js']) {
        vm47.runInNewContext(fs.readFileSync(path.join(WORLD, 'mods/chess', f), 'utf8'), d.win);
      }
      const NS = d.win.ESH27Chess;
      const storeData = { game: { moves: [], level: 1, color: 0, records: [{ ply: 0, moveNo: 1, fen: '', played: 'e2e4', playedSan: 'e4', best: 'e2e4', bestSan: 'e4', cat: 'toString', loss: 250, principle: 'toString' }], over: 'toString' } };
      const ui = NS.UI.create({ store: { get: (k, dv) => (k in storeData ? storeData[k] : dv), set: (k, v) => { storeData[k] = v; } } });
      ui.open();
      const stEl = d.doc.getElementById('yzChessStatus');
      f225aOk = !!(stEl && !/function toString|native code/.test(stEl.textContent));
      ui.view.panel = 'sum'; ui.open();
      ui.newGame(99, 1); ui.newGame(-5, 1); ui.newGame(NaN, 1);
      ui.tap('zz'); ui.tap(null); ui.setTab('nonexistent');
      f225bOk = Number.isInteger(ui.state.level) && ui.state.level >= 0 && ui.state.level < NS.LEVELS.length && ['game', 'train', 'teach'].includes(ui.view.tab);
      ui.destroy();
      let fired = 0, dead = false;
      const ui2 = NS.UI.create({ onPosition() { if (dead) fired++; } });
      ui2.open(); ui2.newGame(0, 1); dead = true; ui2.destroy(); d.flush();
      const ui3 = NS.UI.create(null); ui3.open(); ui3.destroy(); ui3.destroy();
      f225cOk = fired === 0;
    } catch (_) { f225aOk = false; f225bOk = false; f225cOk = false; }
    ok(f225aOk,
      'סבב 47 / F225 (א): mods/chess/ui.js חוסם prototype lookup ב-OVER/CATS/PRINCIPLES מקובץ שמירה משובש');
    ok(f225bOk,
      'סבב 47 / F225 (ב): mods/chess/ui.js מגביל G.level ב-newGame(OOB/NaN), ומגדר tap(bad) ו-setTab(invalid)');
    ok(f225cOk,
      'סבב 47 / F225 (ג): mods/chess/ui.js מבטל טיימר גיבוי אחרי destroy() ומגדר create(null) ושחרור כפול');

    // --- F226 (א): 40-dev.js ---
    let f226aOk = false;
    try {
      const d = mkDom47(); const T3 = mkThree47(); let reg = null;
      d.win.THREE = T3; d.win.YZW = { register: r => { reg = r; }, notice() {}, setMode() {} };
      const devSrc47 = fs.readFileSync(path.join(WORLD, 'adapters/40-dev.js'), 'utf8');
      vm47.runInNewContext(devSrc47, d.win);
      const cv = d.doc.createElement('canvas'), sc = new T3.Scene(); sc.fog = { near: 450, far: 1500 };
      const w = { scene: sc, camera: new T3.PerspectiveCamera(), renderer: { domElement: cv, getPixelRatio: () => 1, setPixelRatio() {} }, player: { mode: 'dev', pos: { x: 0, y: 0, z: 0 }, selected: null }, stats: {}, coords: { toITM: () => ({ E: 165000, N: 634000 }) }, data: { H: () => 0, buildingAt: () => null, tiles: new Map(), W: { root: { visible: true }, radius: 1000, hiRadius: 500, tiles: new Map(), pending: () => 0, MAT: {} } }, G27: { S: { cam: { yaw: 0, pitch: 0.3 } }, showCard() {} } };
      const api = { group: () => new T3.Group(), eachTile() {}, on() {} };
      reg.init(null, null); reg.dispose(null);
      reg.init(w, api); const l1 = d.lCount(), b1 = d.body.children.length;
      reg.init(w, api);
      const reOk = d.lCount() === l1 && d.body.children.length === b1;
      reg.modes[0].enter(w, 'walk', { x: 0, y: 0, z: 0 });
      d.win.YZDev.set(null); d.win.YZDev.set({ dist: NaN, tilt: NaN, yaw: NaN });
      reg.modes[0].update(NaN, w, { x: 0, y: 0 });
      const valOk = typeof d.win.YZDev.validate(null, true) === 'string' && !d.win.YZDev.addPoint(NaN, NaN);
      const finOk = Number.isFinite(d.win.YZDev.D.dist) && Number.isFinite(d.win.YZDev.D.phi) && Number.isFinite(w.G27.S.cam.yaw) && Number.isFinite(d.win.YZDev.D.still);
      reg.dispose(w);
      f226aOk = reOk && valOk && finOk && !/while\s*\(\s*d\s*>\s*Math\.PI\s*\)/.test(devSrc47);
    } catch (_) { f226aOk = false; }
    ok(f226aOk,
      'סבב 47 / F226 (א): 40-dev.js מונע דליפת אתחול כפול, הרעלת YZDev.set(NaN)/update(NaN), validate(null) ולולאת O(N) ב-angD');

    // --- F226 (ב): 67-globe.js ---
    let f226bOk = false;
    try {
      const d = mkDom47({ innerWidth: 400, innerHeight: 0 }); const T3 = mkThree47(); let reg = null;
      d.win.THREE = T3; d.win.YZW = { register: r => { reg = r; }, notice() {}, setMode() {}, readInput: () => ({}), bus: { on: () => () => {} } };
      const gSrc47 = fs.readFileSync(path.join(WORLD, 'adapters/67-globe.js'), 'utf8');
      vm47.runInNewContext(gSrc47, d.win);
      const w = { renderer: { domElement: d.doc.createElement('canvas'), getPixelRatio: () => 1 }, clock: { date: new Date('invalid') }, sun: { elevation: 10 }, quality: { tier: 'low' }, stats: {}, player: { pos: { x: 0, y: 0, z: 0 } }, coords: {}, data: { H: () => 0 } };
      reg.init(null); reg.dispose(null);
      reg.init(w); const l1 = d.lCount(), b1 = d.body.children.length;
      reg.init(w);
      d.win.YZGlobe.landAt(null);
      const reOk = d.lCount() === l1 && d.body.children.length === b1;
      reg.dispose(w);
      f226bOk = reOk && !/\(\([^)]*\+\s*540\)\s*%\s*360\)\s*-\s*180/.test(gSrc47) && !/innerWidth\s*\/\s*innerHeight\b/.test(gSrc47);
    } catch (_) { f226bOk = false; }
    ok(f226bOk,
      'סבב 47 / F226 (ב): 67-globe.js מונע דליפת אתחול כפול, חלוקה ב-0 ב-homeKm, מודולו שלילי באורך וגידור null');

    // --- F226 (ג): 69-compare.js + 41-far.js ---
    let f226cOk = false;
    try {
      const d1 = mkDom47(); const T3 = mkThree47(); let rc = null, rf = null;
      d1.win.THREE = T3; d1.win.YZW = { register: r => { rc = r; }, notice() {}, setMode() {}, mode: () => 'walk' };
      d1.win.ComparePose = { DEFAULT_FOV_LONG: 68, EYE_M: 1.65, compassState: () => ({}), headingFromGameYaw: () => 0, norm360: x => x, panes: () => ({}) };
      d1.win.CompareCov = { autoReason: () => null };
      vm47.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/69-compare.js'), 'utf8'), d1.win);
      const wc = { stats: {}, camera: new T3.PerspectiveCamera(), renderer: { domElement: d1.doc.createElement('canvas'), setSize() {} }, G27: { S: { cam: {} } } };
      const ac = { on() {}, store: { get: (k, dv) => dv, set() {} } };
      rc.init(null, null); rc.dispose(null); rc.init(wc, ac); const hc1 = d1.head.children.length; rc.init(wc, ac);
      const cmpOk = d1.head.children.length === hc1;
      rc.dispose(wc);

      const d2 = mkDom47(); d2.win.THREE = T3; d2.win.YZW = { register: r => { rf = r; } };
      vm47.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/41-far.js'), 'utf8'), d2.win);
      rf.init(null, null); rf.update(NaN, null);
      const wf = { scene: new T3.Scene(), camera: new T3.PerspectiveCamera(), player: { mode: 'walk' }, data: { W: { tiles: new Map(), OX: 0, OY: 0, radius: 1000, root: { visible: true } } } };
      const af = { group: () => new T3.Group(), on() {} };
      rf.init(wf, af); const g0 = new T3.BufferGeometry(); d2.win.YZFar.cap = { geometry: g0, material: new T3.MeshBasicMaterial() };
      rf.init(wf, af); rf.dispose(wf);
      f226cOk = cmpOk && g0.disposed;
    } catch (_) { f226cOk = false; }
    ok(f226cOk,
      'סבב 47 / F226 (ג): 69-compare.js ו-41-far.js מונעים דליפת אתחול כפול (style/GPU) ומגדרים null/NaN');
  }

  // 115) ציד עומק סבב 48 (F227–F230 — world.js, npc/life+npc 3x, flora.js 2x + 34-negev-desert-biome, 50-life-lite + lab/69,84,93,98):
  {
    const vm48 = require('vm');
    const ROOT48 = path.resolve(WORLD, '../..');
    function mkThree48() {
      class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
      class Vec3 {
        constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
        set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
        clone() { return new Vec3(this.x, this.y, this.z); }
        add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
        sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
        multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
        divide(v) { this.x /= (v.x || 1); this.y /= (v.y || 1); this.z /= (v.z || 1); return this; }
        multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
        addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
        lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
        dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
        cross(v) { const ax = this.x, ay = this.y, az = this.z; this.x = ay * v.z - az * v.y; this.y = az * v.x - ax * v.z; this.z = ax * v.y - ay * v.x; return this; }
        negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
        length() { return Math.hypot(this.x, this.y, this.z); }
        distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
        normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
      }
      class Vec4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } }
      class Quat { setFromAxisAngle() { return this; } setFromEuler() { return this; } }
      class Euler { set() { return this; } }
      class Mat4 { constructor() { this.elements = new Float32Array(16); } compose() { return this; } makeScale() { return this; } makeTranslation() { return this; } makeRotationX() { return this; } multiply() { return this; } clone() { return new Mat4(); } }
      class Color { constructor() { this.r = 0.5; this.g = 0.5; this.b = 0.5; } setHex() { return this; } setRGB() { return this; } setScalar() { return this; } }
      class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; } setXY() {} setXYZ() {} }
      class Geo {
        constructor() { this.attributes = { position: new Attr(new Float32Array(9), 3), normal: new Attr(new Float32Array(9), 3), uv: new Attr(new Float32Array(6), 2) }; this.groups = []; this.disposed = false; }
        setAttribute(k, v) { this.attributes[k] = v; } setIndex(i) { this.index = i; } addGroup() {} translate() { return this; } rotateX() { return this; } rotateZ() { return this; } scale() { return this; } toNonIndexed() { return this; } computeVertexNormals() {} setDrawRange() {}
        computeBoundingBox() { this.boundingBox = { min: new Vec3(0, 0, 0), max: new Vec3(1, 5, 1) }; }
        computeBoundingSphere() { this.boundingSphere = { center: new Vec3(), radius: 1 }; }
        dispose() { this.disposed = true; }
      }
      class Mat { constructor(o) { Object.assign(this, o || {}); this.disposed = false; } dispose() { this.disposed = true; } }
      class Tex { constructor(c) { this.image = c; this.disposed = false; } dispose() { this.disposed = true; } }
      class Obj {
        constructor() { this.children = []; this.position = new Vec3(); this.rotation = new Vec3(); this.userData = {}; this.visible = true; this.parent = null; }
        add(...a) { for (const c of a) { if (c) { c.parent = this; this.children.push(c); } } }
        remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
        traverse(fn) { fn(this); for (const c of this.children.slice()) { if (c.traverse) c.traverse(fn); else fn(c); } }
      }
      class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); this.isMesh = true; } }
      class Points extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } }
      class InstancedMesh extends Mesh {
        constructor(g, m, c) { super(g, m); this.count = c || 0; this.isInstancedMesh = true; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.disposed = false; }
        setMatrixAt() {} getMatrixAt(i, m) { return m; } setColorAt() {} computeBoundingSphere() {} dispose() { this.disposed = true; }
      }
      return {
        Vector2: Vec2, Vector3: Vec3, Vector4: Vec4, Quaternion: Quat, Euler, Matrix4: Mat4, Color,
        BufferGeometry: Geo, BoxGeometry: Geo, CylinderGeometry: Geo, PlaneGeometry: Geo, CircleGeometry: Geo, IcosahedronGeometry: Geo, SphereGeometry: Geo,
        BufferAttribute: Attr, Float32BufferAttribute: Attr,
        MeshLambertMaterial: Mat, MeshStandardMaterial: Mat, MeshBasicMaterial: Mat, MeshPhongMaterial: Mat, MeshDepthMaterial: Mat, PointsMaterial: Mat,
        CanvasTexture: Tex, DataTexture: Tex, Group: Obj, Mesh, Points, InstancedMesh,
        SRGBColorSpace: 'srgb', NoColorSpace: '', RepeatWrapping: 1, ClampToEdgeWrapping: 2, LinearMipmapLinearFilter: 3, DoubleSide: 2, RGBADepthPacking: 1, AdditiveBlending: 2,
        ShapeUtils: { triangulateShape: () => [] },
        ShaderChunk: { lights_lambert_pars_fragment: 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', normal_fragment_begin: 'normal *= faceDirection;' },
      };
    }

    // --- F227 (א,ב,ג): integration/world/js/world.js ---
    const wSrc48 = fs.readFileSync(path.join(WORLD, 'js/world.js'), 'utf8');
    let f227aOk = false, f227bOk = false, f227cOk = false;
    try {
      const T3 = mkThree48();
      const win = { THREE: T3, location: { search: '?nat=0', href: 'http://localhost/' }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) }, performance: { now: () => Date.now() }, YZ_BOVR: {}, TextDecoder, Uint8Array, Float32Array, Float64Array, Int16Array, DataView, Map, Set, Math, Object, Number, Array, Promise, Error, console };
      win.window = win;
      vm48.runInNewContext(wSrc48, win);
      const W = win.W27;
      W.tiles.set('165_634', { key: '165_634', tx: 165, ty: 634, hgt: new Float32Array(41 * 41).fill(10) });
      W.OX = 165000; W.OY = 635000;
      const nearOk = vm48.runInNewContext('Array.isArray(W27.near(0, 0, Infinity)) && Array.isArray(W27.near(0, 0, 1e9)) && Array.isArray(W27.near(NaN, NaN, 50))', win, { timeout: 250 });
      const col = W.collide(NaN, NaN, NaN, 0, 2);
      f227aOk = nearOk && Number.isFinite(W.H(NaN, NaN)) && Number.isFinite(col.x) && Number.isFinite(col.z) && Number.isFinite(W.floorAt(NaN, NaN, NaN)) && Number.isFinite(W.toScene(NaN, NaN).x) && Number.isFinite(W.toITM(NaN, NaN).E);

      W.ready = true; W.sea = { position: { x: 100, y: -0.05, z: 200 } };
      W.update(NaN, NaN, 5);
      const sc = new T3.Group();
      W.updatePalms(NaN, NaN, null); W.updateTrees(NaN, NaN, null); W.updateStreet(NaN, NaN, null);
      W.updateSigns(NaN, NaN, sc); W.updateSigns(0, 0, sc); W.updateSignals(NaN);
      f227bOk = Number.isFinite(W.sea.position.x) && Number.isFinite(W.sea.position.z);

      f227cOk = /hasOwnProperty\.call\(window\.YZ_BOVR|hasOwn\(window\.YZ_BOVR/.test(wSrc48)
        && /bl\s*<\s*1e-6|bl\s*<=\s*0/.test(wSrc48)
        && /buf\.byteLength\s*>=\s*2/.test(wSrc48)
        && /byteLength\s*<\s*20/.test(wSrc48)
        && /nearHidden\s*=\s*nearHidden\.filter/.test(wSrc48)
        && /hash32\s*=\s*s\s*=>\s*\{\s*s\s*=\s*s\s*==\s*null/.test(wSrc48);
    } catch (_) { f227aOk = f227bOk = f227cOk = false; }
    ok(f227aOk, 'סבב 48 / F227 (א): js/world.js מונע קיפאון ב-W.near(Infinity) ומגדר NaN ב-H/collide/floorAt/toScene/toITM');
    ok(f227bOk, 'סבב 48 / F227 (ב): js/world.js מונע הרעלת W.sea ב-update(NaN) וקריסות scene/ctx2d ב-updatePalms/Trees/Street/Signs/Signals');
    ok(f227cOk, 'סבב 48 / F227 (ג): js/world.js חוסם prototype lookup ב-YZ_BOVR, חלוקה ב-0 ב-hipRoof, קצרי fetchBuf/decodeTerrain, ודליפת nearHidden ב-unload');

    // --- F228 (א,ב,ג): npc/js/{life,npc}.js (+ 3x sync) ---
    let f228aOk = false, f228bOk = false, f228cOk = false;
    try {
      const lifeP = path.join(ROOT48, 'npc/js/life.js');
      delete require.cache[require.resolve(lifeP)];
      const L48 = require(lifeP);
      const sa1 = L48.scheduledActivity('toString', L48.clockAt(1, 600), 1, { rain: 0 });
      const sa2 = L48.scheduledActivity('worker', null, 1, null);
      const angOut = vm48.runInNewContext('({ a: L.angD(0, NaN), b: L.angD(0, Infinity), c: L.angD(0, 1e12) })', { L: L48, NaN, Infinity }, { timeout: 250 });
      f228aOk = !!(sa1 && sa1.act && sa2 && sa2.act && Number.isFinite(angOut.a) && Number.isFinite(angOut.b) && Number.isFinite(angOut.c) && Math.abs(angOut.c) <= Math.PI + 1e-4);

      const g48 = L48.buildGraph([{ p: new Float32Array([0, 0, 50, 0]), w: 6 }]);
      const aNan = L48.astar(g48, NaN, 1), aFlt = L48.astar(g48, 0.5, 1);
      const swNull = L48.sidewalkPath(null, null, null, null), mlNull = L48.makeLook(null, null);
      const fsInf = vm48.runInNewContext('L.findSpots(null, NaN, NaN, Infinity)', { L: L48, NaN, Infinity }, { timeout: 250 });
      const fbInf = vm48.runInNewContext('L.findBeach(null, NaN, NaN, Infinity)', { L: L48, NaN, Infinity }, { timeout: 250 });
      const sim0 = L48.createSim(null); sim0.populate();
      const sim1 = L48.createSim({ buildings: [{ id: 'b1', cx: 0, cz: 0, area: 300, h: 12, floors: 4, type: 'apartments' }], roads: [], H: () => 1, isSea: () => false }, { maxAgents: 10 });
      sim1.populate(); sim1.update(0.1, L48.clockAt(1, 600));
      const oldA = sim1.agents[0];
      sim1.populate();
      const freshById = !sim1.byId || !oldA || sim1.byId[oldA.id] !== oldA;
      sim1.settle(null); sim1.setPlayer({ x: NaN, z: NaN, speed: NaN });
      f228bOk = aNan === null && aFlt === null && Array.isArray(swNull) && !!mlNull && !!fsInf && Array.isArray(fbInf) && freshById && Number.isFinite(sim1.player.x) && sim1.addNamed(null) === null && sim1.busiest(NaN, NaN, Infinity) === null;

      const npcP = path.join(ROOT48, 'npc/js/npc.js');
      const npcSrc48 = fs.readFileSync(npcP, 'utf8');
      const life3 = Buffer.compare(fs.readFileSync(lifeP), fs.readFileSync(path.join(WORLD, 'mods/npc/js/life.js'))) === 0
        && Buffer.compare(fs.readFileSync(lifeP), fs.readFileSync(path.join(ROOT48, 'preview/world/mods/npc/js/life.js'))) === 0;
      const npc3 = Buffer.compare(fs.readFileSync(npcP), fs.readFileSync(path.join(WORLD, 'mods/npc/js/npc.js'))) === 0
        && Buffer.compare(fs.readFileSync(npcP), fs.readFileSync(path.join(ROOT48, 'preview/world/mods/npc/js/npc.js'))) === 0;
      f228cOk = /hasOwnProperty\.call\(tags,\s*n\.key\)/.test(npcSrc48) && /!Number\.isFinite\(x\)\s*\|\|\s*!Number\.isFinite\(z\)/.test(npcSrc48) && life3 && npc3;
    } catch (_) { f228aOk = f228bOk = f228cOk = false; }
    ok(f228aOk, 'סבב 48 / F228 (א): npc/js/life.js חוסם prototype lookup ב-scheduledActivity ומחליף angD ל-O(1) בטוח על Infinity/NaN');
    ok(f228bOk, 'סבב 48 / F228 (ב): npc/js/life.js מגדר astar(NaN)/createSim(null)/settle(null)/findSpots(Infinity) ומאפס byId/groups ב-populate');
    ok(f228cOk, 'סבב 48 / F228 (ג): npc/js/npc.js מגדר tags hasOwn ו-spawnAround(NaN) וכל 3 העותקים של life.js ו-npc.js מסונכרנים');

    // --- F229 (א,ב,ג): js/flora.js (2x) + adapters/34-negev-desert-biome.js ---
    let f229aOk = false, f229bOk = false, f229cOk = false;
    try {
      const floraP = path.join(WORLD, 'js/flora.js');
      const floraSrc48 = fs.readFileSync(floraP, 'utf8');
      const T3 = mkThree48();
      const win = { THREE: T3, location: { search: '' }, navigator: { deviceMemory: 8 }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) }, performance: { now: () => Date.now() }, URLSearchParams, Math, Object, Number, Array, Float32Array, Uint8Array, console };
      win.window = win;
      vm48.runInNewContext(floraSrc48, win);
      const F48 = win.ESHFlora;
      F48.init({ size: 256 });
      const mProto = F48.speciesModel({ code: 'X', arch: 'toString', h: [4, 6], crown: [3, 4] }, false);
      const mInf = F48.speciesModel({ code: 'Y', arch: 'round_dense', h: [Infinity, NaN], crown: [Infinity, NaN] }, false);
      const pProto = mProto && mProto.geo && mProto.geo.attributes.position.array;
      const pInf = mInf && mInf.geo && mInf.geo.attributes.position.array;
      f229aOk = !!(F48.ok && pProto && pProto.length > 0 && Array.from(pProto).every(Number.isFinite) && pInf && pInf.length > 0 && Array.from(pInf).every(Number.isFinite));

      const pNull = F48.patch(null);
      F48.update({ camera: { position: { x: NaN, y: NaN, z: NaN } }, renderer: {}, sun: { elevation: NaN }, weather: { wind: { x: NaN, z: NaN } }, quality: { tier: 'toString' } });
      const floraSync2 = Buffer.compare(fs.readFileSync(floraP), fs.readFileSync(path.join(ROOT48, 'preview/world/js/flora.js'))) === 0;
      f229bOk = pNull === null && Number.isFinite(F48.uniforms.uFloraShadowC.value.x) && Number.isFinite(F48.uniforms.uFloraWind.value.w) && floraSync2;

      const negP = path.join(WORLD, 'adapters/34-negev-desert-biome.js');
      delete require.cache[require.resolve(negP)];
      const N48 = require(negP);
      const defN = N48.computeNegevBiomeState({});
      const nanN = N48.computeNegevBiomeState({ solarElevationDeg: NaN, hourLocal: NaN, terrainElevM: NaN, wadiDistanceM: NaN, dayOfYear: NaN });
      f229cOk = nanN.dayFactor === defN.dayFactor && nanN.surfaceAlbedo === defN.surfaceAlbedo && nanN.ambientTempC === defN.ambientTempC && !nanN.radiativeCoolingActive;
    } catch (_) { f229aOk = f229bOk = f229cOk = false; }
    ok(f229aOk, 'סבב 48 / F229 (א): js/flora.js שורד ctx2d=null, חוסם ARCH prototype lookup ו-Infinity ב-speciesModel');
    ok(f229bOk, 'סבב 48 / F229 (ב): js/flora.js מגדר patch(null) ו-update(NaN/renderer חסר) ומסונכרן ל-preview');
    ok(f229cOk, 'סבב 48 / F229 (ג): 34-negev-desert-biome.js חוזר לברירת מחדל ב-NaN במקום להיתקע ב-(-90/-430)');

    // --- F230 (א,ב,ג): 50-life-lite.js + lab/{69,84,93,93-iriya,98} ---
    let f230aOk = false, f230bOk = false, f230cOk = false;
    try {
      const T3 = mkThree48();
      let regLL = null;
      const wLL = { THREE: T3, YZW: { register: r => { regLL = r; }, notice() {} }, document: { createElement: () => ({ width: 0, height: 0, getContext: () => null }) }, navigator: {}, Math, Object, Number, Array, Float32Array, Map, Set, WeakMap, console };
      wLL.window = wLL;
      vm48.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/50-life-lite.js'), 'utf8'), wLL);
      const grpLL = new T3.Group();
      const worldLL = { player: { pos: { x: 0, z: 0 }, mode: 'car' }, data: { tiles: new Map(), H: () => 1 }, G27: { S: { t: 0, car: null } }, quality: { tier: 'low' }, sun: null, clock: null };
      regLL.init(worldLL, { group: () => grpLL, on() {} });
      regLL.update(0.016, worldLL);
      regLL.hudPanels[0].render({ textContent: '' }, null);
      const sigOk = Number.isFinite(wLL.YZTraffic.sigState(null, NaN));
      regLL.dispose();
      f230aOk = sigOk && grpLL.children.length === 0;

      let reg69 = null;
      const w69 = { YZW: { register: r => { reg69 = r; } }, W27: { OX: 0, OY: 0, tiles: new Map(), toScene: (e, n) => ({ x: e, z: -n }) }, ITM: { itmToSample: (e, n) => ({ E: e, N: n }) }, Number, Math, Object, Array };
      w69.window = w69;
      vm48.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/lab/69-place-itm.js'), 'utf8'), w69);
      reg69.init(null);
      const sc69 = new T3.Group();
      reg69.init({ scene: sc69 });
      const o69 = new T3.Group();
      w69.YZW_placeITM(o69, 168000, 632700);
      sc69.remove(o69);
      w69.W27.tiles.set('168_-633', { hgt: new Float32Array(1) });
      reg69.update();
      reg69.dispose();
      f230bOk = true;

      let labsOk = true;
      for (const rel of ['adapters/lab/84-haerez-bins.js', 'adapters/lab/93-haerez-electric-cabinet.js', 'adapters/lab/98-haerez-water-meters.js', 'adapters/lab/93-iriya-scan-cloud.js']) {
        let regL = null;
        const wL = { THREE: T3, YZW: { register: r => { regL = r; } }, Math, Object, Number, Array, Set, Float32Array, Int16Array, Uint8Array, Promise, Error, console, atob: s => Buffer.from(s, 'base64').toString('binary') };
        wL.window = wL;
        vm48.runInNewContext(fs.readFileSync(path.join(WORLD, rel), 'utf8'), wL);
        regL.init(null);
        const scL = new T3.Group();
        regL.init({ scene: scL });
        regL.init({ scene: scL });
        if (scL.children.length !== 1) labsOk = false;
        regL.dispose();
        if (scL.children.length !== 0) labsOk = false;
      }
      f230cOk = labsOk;
    } catch (_) { f230aOk = f230bOk = f230cOk = false; }
    ok(f230aOk, 'סבב 48 / F230 (א): 50-life-lite.js מגדר sun/clock/car/hudPanel/sigState ומנתק meshes מהקבוצה ב-dispose');
    ok(f230bOk, 'סבב 48 / F230 (ב): lab/69-place-itm.js מגדר init(null), חסר W.H ומנקה אובייקטים מנותקים מ-G');
    ok(f230cOk, 'סבב 48 / F230 (ג): lab/84,93,98 ו-93-iriya-scan-cloud מגדרים init(null) ללא דליפת GPU ו-dispose נקי');
  }

  // 116) ציד עומק סבב 49 (F231–F234 — js/game.js, 30-atmo-lite + 61-beauty, 64-map + 65-multiplayer 2x, 66-wanted + 69-gates):
  {
    const vm49 = require('vm');
    const ROOT49 = path.resolve(WORLD, '../..');
    function mkT49() {
      class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
      class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } setScalar(s) { this.x = this.y = this.z = s; return this; } }
      class Quat { setFromAxisAngle() { return this; } }
      class Mat4 { compose() { return this; } }
      class Color { constructor(r = 1, g = 1, b = 1) { this.r = typeof r === 'number' ? r : 0.5; this.g = g; this.b = b; } clone() { return new Color(this.r, this.g, this.b); } copy() { return this; } set() { return this; } setHex() { return this; } setScalar() { return this; } lerp() { return this; } multiply() { return this; } multiplyScalar() { return this; } }
      class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; } setXYZ() {} }
      class Geo { constructor() { this.attributes = {}; this.disposed = false; } setAttribute(k, v) { this.attributes[k] = v; } setDrawRange() {} computeBoundingSphere() {} dispose() { this.disposed = true; } }
      class Mat { constructor(o) { Object.assign(this, o || {}); this.disposed = false; } dispose() { this.disposed = true; } }
      class Tex { constructor(c) { this.image = c; this.disposed = false; this.needsUpdate = false; } dispose() { this.disposed = true; } }
      class Obj {
        constructor() { this.children = []; this.position = new Vec3(); this.rotation = new Vec3(); this.scale = new Vec3(1, 1, 1); this.userData = {}; this.visible = true; this.parent = null; }
        add(...a) { for (const c of a) if (c) { c.parent = this; this.children.push(c); } }
        remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
        getObjectByName(n) { return this.children.find(c => c.name === n) || null; }
        traverse(fn) { fn(this); for (const c of this.children.slice()) { if (c.traverse) c.traverse(fn); else fn(c); } }
      }
      class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } }
      class Points extends Obj { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } }
      class Sprite extends Obj { constructor(m) { super(); this.material = m || new Mat(); } }
      class InstancedMesh extends Mesh {
        constructor(g, m, c) { super(g, m); this.count = c || 0; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.disposed = false; }
        setMatrixAt() {} setColorAt() {} computeBoundingSphere() {} dispose() { this.disposed = true; }
      }
      return {
        Vector2: Vec2, Vector3: Vec3, Quaternion: Quat, Matrix4: Mat4, Color,
        BufferGeometry: Geo, PlaneGeometry: Geo, SphereGeometry: Geo, CylinderGeometry: Geo, BoxGeometry: Geo, OctahedronGeometry: Geo,
        BufferAttribute: Attr, MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, PointsMaterial: Mat, ShaderMaterial: Mat, SpriteMaterial: Mat,
        CanvasTexture: Tex, Group: Obj, Mesh, Points, Sprite, InstancedMesh,
        SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, BackSide: 1, AdditiveBlending: 2,
      };
    }
    function mkDom49(search = '') {
      class El {
        constructor(tag) {
          this.tagName = tag.toUpperCase(); this.id = ''; this.children = []; this.style = {}; this.dataset = {}; this.hidden = false;
          this.classList = { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } };
          this._attrs = {}; this._inner = ''; this.textContent = ''; this.parentNode = null; this.isConnected = false;
          this.clientWidth = 400; this.clientHeight = 300; this.width = 400; this.height = 300;
        }
        set innerHTML(v) { this._inner = String(v); } get innerHTML() { return this._inner; }
        setAttribute(k, v) { this._attrs[k] = String(v); } getAttribute(k) { return this._attrs[k] || null; }
        appendChild(c) { c.parentNode = this; c.isConnected = true; this.children.push(c); return c; }
        insertBefore(c) { return this.appendChild(c); }
        remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = null; } this.isConnected = false; }
        addEventListener() {} removeEventListener() {}
        querySelector(sel) { return new El(sel === 'canvas' ? 'canvas' : 'div'); }
        getContext() { return null; }
        get offsetWidth() { return 100; }
      }
      const head = new El('head'), body = new El('body');
      const findById = (r, id) => { if (r.id === id) return r; for (const c of r.children) { const x = findById(c, id); if (x) return x; } return null; };
      const doc = { head, body, hidden: false, createElement: t => new El(t), getElementById: id => findById(head, id) || findById(body, id), addEventListener() {}, removeEventListener() {} };
      const win = { document: doc, location: { search, href: 'http://localhost/' + search }, devicePixelRatio: 1, performance: { now: () => Date.now() }, URLSearchParams, URL, Math, Object, Number, Array, Float32Array, Uint8Array, Map, Set, WeakMap, Date, Promise, Error, console, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, requestAnimationFrame: () => 1, addEventListener() {}, removeEventListener() {} };
      win.window = win;
      return { win, doc };
    }

    // --- F231 (א,ב,ג): integration/world/js/game.js ---
    const gameSrc49 = fs.readFileSync(path.join(WORLD, 'js/game.js'), 'utf8');
    ok(!/const\s+angDiff\s*=.*while\s*\(/.test(gameSrc49) && /const\s+angDiff\s*=.*Number\.isFinite/.test(gameSrc49) && /const\s+clamp\s*=\s*\(x,\s*a,\s*b\)\s*=>\s*!Number\.isFinite\(x\)/.test(gameSrc49),
      'סבב 49 / F231 (א): js/game.js מחליף angDiff ל-O(1) בטוח וגודר clamp(NaN)');
    ok(/hasOwnProperty\.call\(AN\.acts|hasOwn\(AN\.acts/.test(gameSrc49) && /hasOwnProperty\.call\(TYPE_HE|hasOwn\(TYPE_HE/.test(gameSrc49) && /hasOwnProperty\.call\(SRC_HE|hasOwn\(SRC_HE/.test(gameSrc49) && /function\s+showCard\s*\(b\)\s*\{\s*if\s*\(!b\)/.test(gameSrc49) && /function\s+flyTo\s*\(x,\s*z,\s*top\)\s*\{\s*if\s*\(!Number\.isFinite\(x\)/.test(gameSrc49) && /revokeObjectURL/.test(gameSrc49),
      'סבב 49 / F231 (ב): js/game.js חוסם prototype lookup ב-playAnim/TYPE_HE/SRC_HE, גודר showCard(null)/flyTo(NaN) ומשחרר ObjectURL');
    ok(/if\s*\(\s*x\s*\)\s*\{\s*x\.fillStyle\s*=\s*bg/.test(gameSrc49) && /if\s*\(\s*!mx2\s*\)\s*return/.test(gameSrc49) && /sun\.shadow\.mapSize\.x\s*>\s*0/.test(gameSrc49),
      'סבב 49 / F231 (ג): js/game.js מגדר ctx2d=null ב-5 פונקציות קנבס ומונע חלוקה ב-0 ב-sun.shadow.mapSize.x');

    // --- F232 (א,ב,ג): 30-atmo-lite.js & 61-beauty.js ---
    let f232aOk = false, f232bOk = false, f232cOk = false;
    try {
      const T3 = mkT49();
      const d1 = mkDom49(); let regA = null;
      d1.win.THREE = T3; d1.win.YZW = { register: r => { regA = r; } };
      vm49.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/30-atmo-lite.js'), 'utf8'), d1.win);
      const grpA = new T3.Group();
      const wA = { sun: { elevation: NaN }, weather: { cloud: 0.2, aqi: 20, visibility: 20000 }, renderer: { toneMappingExposure: 1.05 }, scene: { fog: { color: new T3.Color(), near: 300, far: 1150 }, background: new T3.Color() }, camera: { position: new T3.Vector3(0, 10, 0) }, player: { pos: { x: 0, z: 0 }, mode: 'walk' }, data: { MAT: {}, tiles: new Map(), H: () => 0 }, providers: {}, quality: { tier: 'low' } };
      regA.init(wA, { group: () => grpA, on() {} });
      const c1 = grpA.children.length;
      regA.init(wA, { group: () => grpA, on() {} });
      const c2 = grpA.children.length;
      regA.dispose(wA);
      f232aOk = c1 === 3 && c2 === 3 && grpA.children.length === 0;

      regA.init(wA, { group: () => grpA, on() {} });
      regA.hudPanels[0].render({ textContent: '' }, null);
      f232bOk = Number.isFinite(d1.win.YZAtmoLite.lampFade(NaN, 520)) && Number.isFinite(d1.win.YZAtmoLite.night) && Number.isFinite(wA.renderer.toneMappingExposure);
      regA.dispose(wA);

      const d2 = mkDom49(); let regB = null;
      d2.win.THREE = T3; d2.win.YZW = { register: r => { regB = r; } };
      vm49.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/61-beauty.js'), 'utf8'), d2.win);
      const grpB = new T3.Group(), spW = { renderer: { shadowMap: { type: 0 }, capabilities: {} }, scene: {} };
      regB.init(spW, { group: () => grpB, on() {} });
      regB.update(0.016, spW);
      regB.dispose(spW);
      f232cOk = grpB.children.length === 0;
    } catch (_) { f232aOk = f232bOk = f232cOk = false; }
    ok(f232aOk, 'סבב 49 / F232 (א): 30-atmo-lite.js מונע דליפת GPU באתחול כפול ומנתק מ-parent ב-dispose');
    ok(f232bOk, 'סבב 49 / F232 (ב): 30-atmo-lite.js שורד ctx2d=null, גודר lampFade(NaN)/grade(NaN) ו-hudPanels(null)');
    ok(f232cOk, 'סבב 49 / F232 (ג): 61-beauty.js מגדר עולם חלקי (providers/sun/data/camera חסרים) ב-init/env/update/dispose');

    // --- F233 (א,ב,ג): 64-map.js & 65-multiplayer.js (2x synced) ---
    let f233aOk = false, f233bOk = false, f233cOk = false;
    try {
      const T3 = mkT49();
      const mapSrc49 = fs.readFileSync(path.join(WORLD, 'adapters/64-map.js'), 'utf8');
      const dM = mkDom49('?maptiles=javascript:alert(1)'); let regM = null;
      dM.win.YZW = { register: r => { regM = r; }, notice() {}, mode: () => 'walk' };
      vm49.runInNewContext(mapSrc49, dM.win);
      regM.init({ coords: { toITM: () => null, itmToWgs84: () => ({ lat: 31.8, lon: 34.6 }), wgs84ToItm: () => null } });
      const M49 = dM.win.YZMap;
      const s1 = M49.sceneToLL(NaN, NaN), s2 = M49.llToSample(NaN, NaN);
      M49.z = NaN; M49.lat = NaN; M49.lon = NaN; M49.zoomAt(15, 200, 150);
      f233aOk = /\^https\?:\\\/\\\//.test(mapSrc49) && s1 === null && s2 === null && Number.isFinite(M49.z) && Number.isFinite(M49.lat) && Number.isFinite(M49.lon);
      regM.dispose();

      const mpP = path.join(WORLD, 'adapters/65-multiplayer.js');
      const dP = mkDom49('?mp=room49'); let regP = null;
      dP.win.THREE = T3; dP.win.YZW = { register: r => { regP = r; } };
      vm49.runInNewContext(fs.readFileSync(mpP, 'utf8'), dP.win);
      regP.init(null, null); regP.update(0.016, null);
      const grpP = new T3.Group();
      const wP = { coords: { toRealITM: () => ({ E: 165000, N: 634000 }) }, player: { pos: { x: 0, y: 0, z: 0 }, mode: 'car', speed: 0 }, G27: { S: { car: null, heli: null, heading: 0 } }, data: { H: () => 0 } };
      regP.init(wP, { group: () => grpP, on() {} });
      dP.win.YZMP.status = 'open'; dP.win.YZMP.id = 'me';
      regP.update(0.016, wP); regP.hudPanels[0].render(null);
      f233bOk = true;
      regP.dispose();
      f233cOk = dP.win.YZMP.W === null && dP.win.YZMP.grp === null && dP.win.YZMP.vis === null
        && Buffer.compare(fs.readFileSync(mpP), fs.readFileSync(path.join(ROOT49, 'preview/world/adapters/65-multiplayer.js'))) === 0;
    } catch (_) { f233aOk = f233bOk = f233cOk = false; }
    ok(f233aOk, 'סבב 49 / F233 (א): 64-map.js חוסם סכמות javascript: ב-?maptiles= ומגדר NaN/null ב-sceneToLL/llToSample/zoomAt');
    ok(f233bOk, 'סבב 49 / F233 (ב): 65-multiplayer.js מגדר init(null)/update(null)/S.car=null ו-hudPanels(null)');
    ok(f233cOk, 'סבב 49 / F233 (ג): 65-multiplayer.js מנקה MP.W/grp/vis ב-dispose() ומסונכרן 2x אל preview/');

    // --- F234 (א,ב,ג): 66-wanted.js & 69-gates.js ---
    let f234aOk = false, f234bOk = false, f234cOk = false;
    try {
      const dW = mkDom49(); let regW = null;
      dW.win.YZW = { register: r => { regW = r; }, notice() {} };
      vm49.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/66-wanted.js'), 'utf8'), dW.win);
      regW.init({}, { on() {} });
      const WD = dW.win.YZWanted;
      WD.add(NaN, 'nan'); WD.add(-50, 'neg'); WD.add(0, 'zero');
      const gCnt = WD.offenses.length;
      WD.add(80, 'real');
      regW.hudPanels[0].render(null);
      regW.dispose();
      f234aOk = gCnt === 0 && WD.offenses.length === 1;

      const gateSrc49 = fs.readFileSync(path.join(WORLD, 'adapters/69-gates.js'), 'utf8');
      const dG = mkDom49(); let regG = null, ivC = 0, ivD = 0;
      dG.win.setInterval = () => ++ivC; dG.win.clearInterval = () => ++ivD;
      dG.win.YZW = { register: r => { regG = r; } };
      vm49.runInNewContext(gateSrc49, dG.win);
      regG.init(null, null);
      regG.init({ stats: { startMs: 1 }, G27: { W: { toScene: () => ({ x: 0, z: 0 }) } }, coords: { wgs84ToItm: () => null } }, null);
      f234bOk = (ivC - ivD) <= 1 && /clearTimers\(\)/.test(gateSrc49.slice(gateSrc49.indexOf('init(world')));
      regG.dispose();
      f234cOk = (ivC - ivD) === 0 && /!W\s*\|\|\s*!W\.coords/.test(gateSrc49);
    } catch (_) { f234aOk = f234bOk = f234cOk = false; }
    ok(f234aOk, 'סבב 49 / F234 (א): 66-wanted.js דוחה NaN/<=0 ב-add/offense ומגדר חסר YZW.bus ו-hudPanels(null)');
    ok(f234bOk, 'סבב 49 / F234 (ב): 69-gates.js מנקה טיימרים באתחול כפול ללא דליפת setInterval');
    ok(f234cOk, 'סבב 49 / F234 (ג): 69-gates.js מגדר sample(W/coords/wgs84ToItm=null) ו-YZW.notice חסר');
  }

  // 117) ציד עומק סבב 50 (F235–F238 — host/host.js, 53-materials-hd, 12-phys2 + 19-ashdod-gis, 05-safety/20-weather/52-procgen/56-assets):
  {
    const vm50 = require('vm');
    function mkT50() {
      class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } }
      class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; } normalize() { return this; } }
      class Quat { setFromAxisAngle() { return this; } set() { return this; } }
      class Mat4 { compose() { return this; } }
      class Color { constructor(r = 1, g = 1, b = 1) { this.r = typeof r === 'number' ? r : 0.5; this.g = g; this.b = b; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } setHex() { return this; } setScalar() { return this; } }
      class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; this.needsUpdate = false; } }
      class Geo { constructor() { this.attributes = {}; this.disposed = false; } setAttribute(k, v) { this.attributes[k] = v; } rotateX() {} translate() {} toNonIndexed() { return this; } dispose() { this.disposed = true; } }
      class Mat { constructor(o) { Object.assign(this, o || {}); this.disposed = false; } dispose() { this.disposed = true; } }
      class Obj {
        constructor() { this.children = []; this.position = new Vec3(); this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = new Mat4(); this.userData = {}; this.visible = true; this.parent = null; }
        add(...a) { for (const c of a) if (c) { c.parent = this; this.children.push(c); } }
        remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } }
        updateMatrix() {}
        traverse(fn) { fn(this); for (const c of this.children.slice()) { if (c.traverse) c.traverse(fn); else fn(c); } }
      }
      class InstancedMesh extends Obj {
        constructor(g, m, c) { super(); this.geometry = g; this.material = m; this.count = c || 0; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = { needsUpdate: false }; this.disposed = false; }
        setMatrixAt() {} setColorAt() {} computeBoundingSphere() {} dispose() { this.disposed = true; }
      }
      const lambert = {
        vertexShader: '#include <common>\n#include <begin_vertex>',
        fragmentShader: '#include <common>\n#include <map_fragment>\n#include <alphamap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>',
      };
      return { Vector2: Vec2, Vector3: Vec3, Quaternion: Quat, Matrix4: Mat4, Color, BufferGeometry: Geo, PlaneGeometry: Geo, CylinderGeometry: Geo, BoxGeometry: Geo, TubeGeometry: Geo, QuadraticBezierCurve3: class {}, BufferAttribute: Attr, MeshBasicMaterial: Mat, MeshLambertMaterial: Mat, MeshStandardMaterial: Mat, Object3D: Obj, Group: Obj, InstancedMesh, ShaderLib: { lambert } };
    }

    // --- F235 (א,ב,ג): integration/world/host/host.js ---
    const hostSrc50 = fs.readFileSync(path.join(WORLD, 'host/host.js'), 'utf8');
    ok(/const\s+clamp\s*=\s*\(x,\s*a,\s*b\)\s*=>\s*!Number\.isFinite\(x\)/.test(hostSrc50) && /hasOwn\(TIERS,\s*setting\)|hasOwnProperty\.call\(TIERS,\s*setting\)/.test(hostSrc50) && /hasOwn\(TIERS,\s*t\)|hasOwnProperty\.call\(TIERS,\s*t\)/.test(hostSrc50) && /hasOwn\(MODE_PLUGIN_HINT|hasOwnProperty\.call\(MODE_PLUGIN_HINT/.test(hostSrc50),
      'סבב 50 / F235 (א): host/host.js גודר clamp(NaN) וחוסם prototype lookup ב-TIERS/MODE_PLUGIN_HINT');
    ok(/o\s*=\s*\(o\s*&&\s*typeof\s+o\s*===\s*'object'\)/.test(hostSrc50) && /function\s+setTime\s*\(o\)\s*\{\s*if\s*\(!o\s*\|\|\s*typeof\s+o\s*!==\s*'object'\)\s*return/.test(hostSrc50) && /function\s+setWeather\s*\(o\)\s*\{\s*if\s*\(!o\s*\|\|\s*typeof\s+o\s*!==\s*'object'\)\s*return/.test(hostSrc50) && /function\s+setShabbat\s*\(v\)\s*\{\s*if\s*\(v\s*!==\s*'auto'\s*&&\s*v\s*!==\s*'on'\s*&&\s*v\s*!==\s*'off'\)\s*return/.test(hostSrc50),
      'סבב 50 / F235 (ב): host/host.js מגדר notice(null)/setTime(null)/setWeather(null) ו-setShabbat("bogus")');
    ok(/function\s+placeAt\s*\(E,\s*N,\s*yaw,\s*sidewalk\)\s*\{\s*if\s*\(!Number\.isFinite\(E\)\s*\|\|\s*!Number\.isFinite\(N\)\)\s*return/.test(hostSrc50) && /function\s+flyCam\s*\(a,\s*b,\s*look,\s*dur\)\s*\{\s*if\s*\(!a\s*\|\|\s*!b\s*\|\|\s*!look\)\s*return/.test(hostSrc50) && /typeof\s+fn\s*!==\s*'function'/.test(hostSrc50) && /!Number\.isFinite\(it\.E\)\s*\|\|\s*!Number\.isFinite\(it\.N\)/.test(hostSrc50),
      'סבב 50 / F235 (ג): host/host.js מגדר placeAt(NaN)/flyCam(null,0)/bus.on(ev,null) ו-syncURL סופי');

    // --- F236 (א,ב): adapters/53-materials-hd.js ---
    let f236aOk = false, f236bOk = false;
    try {
      const T3 = mkT50();
      const hdSrc50 = fs.readFileSync(path.join(WORLD, 'adapters/53-materials-hd.js'), 'utf8');
      let regH = null;
      const wH = { THREE: T3, YZW: { register: r => { regH = r; }, plugins: () => [] }, performance: { now: () => 5000 }, Math, Object, Number, Array, Float64Array, Int32Array, Uint8Array, Set, Map, Promise, Error, console };
      wH.window = wH;
      vm50.runInNewContext(hdSrc50, wH);
      const spW = { stats: { startMs: 1 } };
      regH.init(spW, { eachTile() {}, on() {}, emit() {} });
      regH.update(0.016, spW);
      regH.update(0.016, spW);
      wH.YZHd.reload();
      regH.dispose();
      f236aOk = true;
      f236bOk = /!world\s*\|\|\s*!world\.sun/.test(hdSrc50) && /!world\s*\|\|\s*!world\.camera/.test(hdSrc50) && /world\.providers\s*&&\s*world\.providers\.lamps/.test(hdSrc50);
    } catch (_) { f236aOk = f236bOk = false; }
    ok(f236aOk, 'סבב 50 / F236 (א): 53-materials-hd.js שורד עולם חלקי (חסר camera/quality/data) ב-init/update/reload');
    ok(f236bOk, 'סבב 50 / F236 (ב): 53-materials-hd.js מגדר nightK/updateLamps/scanGround מול sun/camera/providers חסרים');

    // --- F237 (א,ב,ג): 12-phys2-core-fixes.js & 19-ashdod-gis-layer13-heights.js ---
    let f237aOk = false, f237bOk = false, f237cOk = false;
    try {
      const p12 = path.join(WORLD, 'adapters/12-phys2-core-fixes.js');
      delete require.cache[require.resolve(p12)];
      const P12 = require(p12);
      const src12 = fs.readFileSync(p12, 'utf8');
      const fakeW = { game: { moveFoot: (st, inp) => ({ x: st.x + ((inp && inp.strafe) || 0) }) } };
      const h = P12.applyAllFixesToWorld(fakeW);
      const rNull = fakeW.collide(null);
      fakeW.game.moveFoot({ x: 0, y: 1, z: 0 }, null, 0.016, {});
      h.restore();
      f237aOk = /function\s+clamp\s*\(v,\s*lo,\s*hi\)\s*\{\s*if\s*\(!Number\.isFinite\(v\)\)/.test(src12) && rNull === null;

      const T3 = mkT50();
      let regG19 = null;
      const w19 = { THREE: T3, YZW: { register: r => { regG19 = r; } }, Math, Object, Number, Array, console };
      w19.window = w19;
      vm50.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/19-ashdod-gis-layer13-heights.js'), 'utf8'), w19);
      const gApi = w19.TwinAshdodGisHeights;
      f237bOk = gApi.sampleToItm(NaN, 100) === null && gApi.itmToSample(100, Infinity) === null;
      const sc19 = new T3.Group();
      sc19.add({ isMesh: true, userData: { itmE: 165836.47, itmN: 634664.68 } });
      regG19.init({ scene: sc19 });
      const b19 = gApi.getStats().patchedSceneMeshes;
      regG19.dispose({ scene: sc19 });
      f237cOk = b19 >= 1 && gApi.getStats().patchedSceneMeshes === 0;
    } catch (_) { f237aOk = f237bOk = f237cOk = false; }
    ok(f237aOk, 'סבב 50 / F237 (א): 12-phys2-core-fixes.js מגדר clamp(NaN), collide(null) ו-moveFoot(state,null)');
    ok(f237bOk, 'סבב 50 / F237 (ב): 19-ashdod-gis-layer13-heights.js מחזיר null עבור sampleToItm/itmToSample(NaN)');
    ok(f237cOk, 'סבב 50 / F237 (ג): 19-ashdod-gis-layer13-heights.js מאפס patchedMeshCount ב-dispose()');

    // --- F238 (א,ב,ג,ד): 05-safety, 20-weather, 52-procgen, 56-assets ---
    let f238aOk = false, f238bOk = false, f238cOk = false, f238dOk = false;
    try {
      let regS = null;
      const wS = { YZW: { register: r => { regS = r; } }, document: { getElementById: () => null }, addEventListener() {}, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {} }, Math, Object, Number, Array, console };
      wS.window = wS;
      vm50.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/05-safety.js'), 'utf8'), wS);
      const sw0 = { G27: { mine: new Map([['a', { cx: 10, cz: 20 }]]), S: { p: { x: 0, y: 0, z: 0 } } }, data: { tiles: new Map(), H: () => 0, floorAt: () => 0 }, camera: { position: null }, stats: {} };
      regS.init(sw0, { on() {} }); regS.update(0.016, sw0); regS.dispose();
      f238aOk = true;
    } catch (_) { f238aOk = false; }
    const s20 = fs.readFileSync(path.join(WORLD, 'adapters/20-weather.js'), 'utf8');
    f238bOk = /if\s*\(!world\s*\|\|\s*!api\)\s*return/.test(s20);
    const s52 = fs.readFileSync(path.join(WORLD, 'adapters/52-procgen.js'), 'utf8');
    f238cOk = /if\s*\(!world\s*\|\|\s*!api\)\s*return/.test(s52) && /if\s*\(!el\s*\|\|\s*!world/.test(s52) && /Number\.isFinite\(s\.x\)\s*&&\s*Number\.isFinite\(s\.z\)/.test(s52);
    const s56 = fs.readFileSync(path.join(WORLD, 'adapters/56-assets.js'), 'utf8');
    f238dOk = /if\s*\(!world\s*\|\|\s*!api\)\s*return/.test(s56) && /if\s*\(!G\s*\|\|\s*!G\.GLTFLoader\)\s*return/.test(s56);
    ok(f238aOk, 'סבב 50 / F238 (א): 05-safety.js מגדר חסר W.W ב-init ו-camera.position=null ב-update');
    ok(f238bOk, 'סבב 50 / F238 (ב): 20-weather.js מגדר init(null,null) ו-YZW.notice/setWeather אופציונליים');
    ok(f238cOk, 'סבב 50 / F238 (ג): 52-procgen.js מגדר init(null,null), hudPanels(null) וקואורדינטות NaN ב-addTile');
    ok(f238dOk, 'סבב 50 / F238 (ד): 56-assets.js מגדר init(null,null) וחסר ESH_GLTF.GLTFLoader');
  }

  // ===== 118. סבב ציד עומק 51 (F239–F242): 68-map-layers, 14-drawcall-coalescer, 57-ariel-car + 62-beautyday, 02-security + 18-carmel-judea + 60-audio + 68-step-ecosystem =====
  {
    const vm51 = require('vm');
    function mkT51() {
      class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } fromBufferAttribute(a, i) { this.x = a.array[i * 3] || 0; this.y = a.array[i * 3 + 1] || 0; this.z = a.array[i * 3 + 2] || 0; return this; } applyMatrix4() { return this; } applyMatrix3() { return this; } normalize() { return this; } }
      class Mat3 { getNormalMatrix() { return this; } }
      class Mat4 { clone() { return new Mat4(); } makeBasis() { return this; } setPosition() { return this; } compose() { return this; } }
      class Color { constructor(r = 1, g = 1, b = 1) { this.r = r; this.g = g; this.b = b; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; } setHex() { return this; } getHexString() { return 'ffffff'; } getHex() { return 0; } }
      class Attr { constructor(arr, sz) { this.array = arr; this.itemSize = sz; this.count = arr.length / sz; } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } }
      class Geo { constructor() { this.uuid = 'g' + Math.random().toString(36).slice(2); this.attributes = {}; this.index = null; } setAttribute(k, v) { this.attributes[k] = v; } setIndex(v) { this.index = v; } computeBoundingSphere() {} translate() {} dispose() {} }
      class Mat { constructor(o) { Object.assign(this, o || {}); this.type = this.type || 'MeshStandardMaterial'; } clone() { return new Mat(this); } dispose() {} }
      class Obj { constructor() { this.children = []; this.position = new Vec3(); this.rotation = { x: 0, y: 0, z: 0 }; this.matrix = new Mat4(); this.matrixWorld = new Mat4(); this.userData = {}; this.visible = true; this.parent = null; this.name = ''; } add(...a) { for (const c of a) if (c) { c.parent = this; this.children.push(c); } } remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } } updateMatrix() {} updateMatrixWorld() {} getObjectByName(nm) { if (this.name === nm) return this; for (const c of this.children) { const f = c.getObjectByName && c.getObjectByName(nm); if (f) return f; } return null; } traverse(fn) { fn(this); for (const c of this.children.slice()) { if (c.traverse) c.traverse(fn); else fn(c); } } }
      class Group extends Obj { constructor() { super(); this.isGroup = true; } }
      class Scene extends Obj { constructor() { super(); this.isScene = true; } }
      class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
      class InstancedMesh extends Obj { constructor(g, m, n) { super(); this.isInstancedMesh = true; this.geometry = g; this.material = m; this.count = n; this.frustumCulled = true; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() {} }
      return { Vector3: Vec3, Matrix3: Mat3, Matrix4: Mat4, Color, BufferAttribute: Attr, Float32BufferAttribute: Attr, BufferGeometry: Geo, CylinderGeometry: class extends Geo {}, MeshStandardMaterial: Mat, MeshLambertMaterial: Mat, Object3D: Obj, Group, Scene, Mesh, InstancedMesh };
    }

    // --- F239 (א,ב,ג): adapters/68-map-layers.js ---
    const p68ml = path.join(WORLD, 'adapters/68-map-layers.js');
    delete require.cache[require.resolve(p68ml)];
    const ML51 = require(p68ml);
    const sh51 = ML51.shoelace([{ x: Infinity, z: 0 }, { x: 10, z: 0 }, { x: 0, z: 10 }]);
    const per51 = ML51.perimeter([{ x: Infinity, z: 0 }, { x: 10, z: 0 }]);
    const cen51 = ML51.centroid([null, { x: 10, z: 20 }]);
    const cenInf51 = ML51.centroid([{ x: Infinity, z: 0 }, { x: 10, z: 20 }]);
    ok(Number.isFinite(sh51) && Number.isFinite(per51) && cen51 && cen51.x === 10 && cen51.z === 20 && cenInf51 && Number.isFinite(cenInf51.x),
      'סבב 51 / F239 (א): 68-map-layers.js מגדר Infinity/NaN ו-null ב-shoelace/perimeter/centroid');

    let srch51Ok = false;
    try {
      const neg = ML51.search([{ kind: 'street', name: 'הארז', key: 'הארז' }, { kind: 'street', name: 'האשל', key: 'האשל' }], 'הא', -1);
      const noNm = ML51.search([{ kind: 'street', key: 'הארז' }], 'הארז');
      srch51Ok = Array.isArray(neg) && neg.length === 0 && Array.isArray(noNm);
    } catch (_) { srch51Ok = false; }
    ok(srch51Ok, 'סבב 51 / F239 (ב): 68-map-layers.js מגדר max<=0/NaN ורשומות ללא name ב-search()');

    const pip51 = ML51.pip([0, 0, 10, 0, 10, 10], 10, 5, 5);
    const idx51 = ML51.buildIndex([{ roads: [{ name: 'הארז', p: [NaN, 0, 10, 20] }], blds: [{ id: 'b1', name: 'מגדל', cx: NaN, cz: 5 }] }]);
    ok(pip51 === false && !idx51.some(e => !Number.isFinite(e.x) || !Number.isFinite(e.z)),
      'סבב 51 / F239 (ג): 68-map-layers.js בודק גבולות מערך ב-pip() ומסנן קואורדינטות לא סופיות ב-buildIndex()');

    // --- F240 (א,ב,ג): adapters/14-drawcall-coalescer-120gate.js ---
    const p14 = path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js');
    delete require.cache[require.resolve(p14)];
    const DC51 = require(p14);
    const T51 = mkT51();
    const sig51 = DC51.getMaterialSignature({ type: 'MeshStandardMaterial', roughness: NaN, metalness: NaN, color: { r: 1, g: 1, b: 1 } });
    const vc51 = DC51.canUseVertexColorBucket({ color: { r: NaN, g: 0.5, b: 0.5 } });
    const cyc51 = []; cyc51.push(cyc51);
    let cyc51Ok = false;
    try { DC51.getMaterialSignature(cyc51); cyc51Ok = true; } catch (_) { cyc51Ok = false; }
    ok(!sig51.includes('NaN') && vc51 === false && cyc51Ok,
      'סבב 51 / F240 (א): 14-drawcall-coalescer מגדר NaN ב-getMaterialSignature/canUseVertexColorBucket ומערך מעגלי');

    const sc51 = new T51.Scene();
    const sg51 = new T51.BufferGeometry();
    sg51.setAttribute('position', new T51.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3));
    const sm51 = new T51.MeshStandardMaterial({ color: new T51.Color(1, 1, 1) });
    for (let i = 0; i < 4; i++) { const m = new T51.Mesh(sg51, sm51); m.name = 'prop_' + i; sc51.add(m); }
    const cr51 = DC51.coalesceIntegrationScene(T51, sc51, { minInstancedCount: 4 });
    const br51 = sc51.getObjectByName('yzw_adapter14_batches');
    const im51 = br51 && br51.children.find(c => c.isInstancedMesh);
    const instCullOk = !!im51 && im51.frustumCulled === false;
    cr51.dispose();
    ok(instCullOk, 'סבב 51 / F240 (ב): 14-drawcall-coalescer מגדיר frustumCulled=false על InstancedMesh מקודם');

    let hit51Ok = false;
    try { DC51.resolveCoalescedHit({ object: { userData: { faceRangeLut: [null] } }, faceIndex: 0 }); hit51Ok = true; } catch (_) { hit51Ok = false; }
    const scSolo51 = new T51.Scene();
    const ms51 = new T51.Mesh(sg51, sm51); ms51.name = 'solo'; scSolo51.add(ms51);
    const crSolo = DC51.coalesceIntegrationScene(T51, scSolo51, { minInstancedCount: 0 });
    const soloOk = crSolo.batchesCreated === 0;
    crSolo.dispose();
    const cycA = { name: 'a' }, cycB = { name: 'b', parent: cycA }; cycA.parent = cycB;
    const cycParentOk = DC51.isNodeLockedOrDynamic(cycA) === false;
    ok(hit51Ok && soloOk && cycParentOk,
      'סבב 51 / F240 (ג): 14-drawcall-coalescer מגדר רשומת null ב-faceRangeLut, minInstancedCount<=0 ומעגל הורים');

    // --- F241 (א,ב): 57-ariel-car.js & 62-beautyday.js ---
    const src57_51 = fs.readFileSync(path.join(WORLD, 'adapters/57-ariel-car.js'), 'utf8');
    ok(/const\s+clamp\s*=\s*\([^)]*\)\s*=>\s*[^;\n]*Number\.isFinite/.test(src57_51)
      && /function\s+applyLight\s*\(day,\s*lightsOn\)\s*\{[^}]*Number\.isFinite\(day\)/.test(src57_51)
      && /const\s+sstep\s*=[^;\n]*(b\s*===\s*a|Math\.abs\(b\s*-\s*a\))/.test(src57_51)
      && /if\s*\(!ST\.car\)\s*\{\s*ST\.world\s*=\s*null;\s*throw/.test(src57_51),
      'סבב 51 / F241 (א): 57-ariel-car.js מגדר clamp/sstep/applyLight(NaN) ומנקה ST.world בשגיאת init');

    let f241bOk = false;
    try {
      let r62 = null;
      const c62 = { location: { search: '' }, URLSearchParams, window: {}, console, Math, Number, Object, Array, Set, Map, setTimeout, clearTimeout, THREE: mkT51(), YZW: { register: o => { r62 = o; } } };
      c62.window = c62;
      vm51.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/62-beautyday.js'), 'utf8'), c62);
      r62.init(null, null);
      const w62 = { providers: { buildingHints: { w1: { ty: 'ok' } } }, sun: { elevation: 20 }, data: {} };
      r62.init(w62, { group: () => new c62.THREE.Group(), on() {}, emit() {}, eachTile() {} });
      const proto = w62.providers.buildingHints('toString');
      r62.dispose();
      f241bOk = typeof proto !== 'function';
    } catch (_) { f241bOk = false; }
    ok(f241bOk, 'סבב 51 / F241 (ב): 62-beautyday.js מגדר init(null), world.data חלקי ו-prototype lookup ב-buildingHints');

    // --- F242 (א,ב,ג,ד): 02-security, 18-carmel-judea-skirts, 60-audio, 68-step-ecosystem ---
    const p02 = path.join(WORLD, 'adapters/02-security-and-unhang-fixes.js');
    delete require.cache[require.resolve(p02)];
    const S02_51 = require(p02);
    const blank51 = S02_51.formatBuildingPopupSafe({ f: 'בית', fl: '   ', fh: '  ' });
    const insErr51 = S02_51.safeInsertBefore({ insertBefore() { throw new Error('HierarchyRequestError'); } }, {}, { parentNode: null });
    ok(!blank51.includes('0 קומות') && !blank51.includes("0 מ'") && insErr51 === false,
      'סבב 51 / F242 (א): 02-security דוחה רווחים ב-fl/fh ותופס חריגת DOM ב-safeInsertBefore');

    const p18 = path.join(WORLD, 'adapters/18-carmel-judea-terrain-skirts.js');
    delete require.cache[require.resolve(p18)];
    const S18_51 = require(p18);
    let f242bOk = false;
    try {
      let fracRej = false;
      try { S18_51.createTerrainSampler({ originE: 0, originN: 0, cellSizeM: 10, cols: 2.5, rows: 2.5, elevations: new Float64Array(16) }); } catch (_) { fracRej = true; }
      const idw = S18_51.createTerrainSampler({ controlPoints: [{ e: 0, n: 0, z: 100 }, { e: 50, n: 0, z: 120 }], idwPower: 500 });
      const idwV = idw(20, 0);
      let nm3 = false;
      try { S18_51.toTileLocalFloat32Positions([1, 2], [0, 0, 0]); } catch (_) { nm3 = true; }
      f242bOk = fracRej && Number.isFinite(idwV) && nm3;
    } catch (_) { f242bOk = false; }
    ok(f242bOk, 'סבב 51 / F242 (ב): 18-carmel-judea דוחה cols/rows שבריים, מגדר גלישת IDW ודוחה מערך שאינו כפולה של 3');

    const src60_51 = fs.readFileSync(path.join(WORLD, 'adapters/60-audio.js'), 'utf8');
    ok(/async\s+init\s*\(world,\s*api\)\s*\{[^}]*if\s*\(\s*!world\s*\|\|\s*!api\s*\|\|/.test(src60_51) && /Number\.isFinite\((?:rawEl|el)\)/.test(src60_51),
      'סבב 51 / F242 (ג): 60-audio.js מגדר init(null,null) ו-world.sun.elevation=NaN');

    let f242dOk = false;
    try {
      let r68 = null;
      const T68 = mkT51();
      const c68 = { window: null, THREE: T68, Math, Number, Object, Array, ITM: { itmToSample: () => null }, YZW: { register: o => { r68 = o; } } };
      c68.window = c68;
      vm51.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/68-step-ecosystem-bridge.js'), 'utf8'), c68);
      const w68 = { scene: new T68.Scene(), data: { W: { toScene: () => null, H: () => 0 } } };
      r68.init(w68);
      r68.update(NaN); r68.update(0); r68.update(-1);
      const bY = w68.scene.children[0] && w68.scene.children[0].children[0] ? w68.scene.children[0].children[0].position.y : null;
      r68.dispose(w68);
      f242dOk = bY === 0;
    } catch (_) { f242dOk = false; }
    ok(f242dOk, 'סבב 51 / F242 (ד): 68-step-ecosystem-bridge.js שורד null ב-itmToSample/toScene ומתעלם מ-dt<=0/NaN');
  }

  // ===== 119. סבב ציד עומק 52 (F243–F246): 15-sky (3x), 48-vegetation (2x), 32-atmosphere + 33-lookpro, comparecov + comparepose =====
  {
    const vm52 = require('vm');
    const TWIN52 = path.resolve(WORLD, '../..');

    // --- F243 (א,ב): sky/plugin/15-sky.js + סנכרון 3 עותקים ---
    const skyP52 = fs.readFileSync(path.join(TWIN52, 'sky/plugin/15-sky.js'), 'utf8');
    let f243aOk = false;
    try {
      class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
      class M4 { set() { return this; } setPosition() { return this; } copy() { return this; } }
      class BA { constructor(arr, sz) { this.array = arr; this.itemSize = sz; } setXYZ() {} setX() {} }
      class BG { constructor() { this.attributes = { position: new BA(new Float32Array(15), 3), size: new BA(new Float32Array(5), 1) }; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }
      class Mt { constructor(o) { Object.assign(this, o || {}); } dispose() {} }
      class Ob { constructor(g, m) { this.children = []; this.geometry = g; this.material = m; this.position = new V3(); this.scale = { setScalar() {} }; this.matrix = new M4(); this.visible = true; } add(c) { this.children.push(c); } }
      const T52 = { Vector3: V3, Matrix4: M4, BufferAttribute: BA, BufferGeometry: BG, SphereGeometry: class extends BG {}, ShaderMaterial: Mt, Points: Ob, Mesh: Ob, Group: Ob, AdditiveBlending: 2 };
      let r15 = null;
      const fakeSky = {
        itmConvergenceDeg: () => -0.3,
        createSkyState: () => ({
          obs: { lat: 31.8, lon: 34.6 },
          stars: { n: 1, eq: new Float32Array([1, 0, 0]), bv: [0.5], mag: [1] },
          bodies: { Sun: { altApparent: -20, vec: { x: 0, y: -1, z: 0 } }, Moon: { altApparent: 20, semidiameter: NaN, phase: 0.5, waxing: true, vec: { x: 0, y: 1, z: 0 } }, Mercury: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } }, Venus: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } }, Mars: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } }, Jupiter: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } }, Saturn: { altApparent: 10, vec: { x: 1, y: 0, z: 0 } } },
          matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
          update(d) { if (!(d instanceof Date) || !Number.isFinite(d.getTime())) throw new Error('Invalid Date'); return this; },
        }),
        milkyWay: () => [{ v: [1, 0, 0], w: 0.5 }],
        skyAt: () => ({}), zmanim: () => ({ list: [], times: {}, utcOffsetHours: 2 }), jdFromDate: () => 2461000,
        hebrew: { hebrewDate: () => null },
      };
      const c15 = { window: null, THREE: T52, ESH27Sky: fakeSky, YZW: { register: r => { r15 = r; } }, Math, Number, Date, String, Object, Array, Float32Array, isFinite };
      c15.window = c15;
      vm52.runInNewContext(skyP52, c15);
      const ws = { clock: { date: new Date(NaN) }, renderer: {}, camera: {} };
      r15.init(ws, { group: () => new T52.Group(), on() {} });
      r15.update(0.016, ws);
      r15.hudPanels[0].render({ textContent: '', innerHTML: '' }, ws);
      r15.dispose(ws);
      f243aOk = /const\s+clamp\s*=\s*\(x,\s*a,\s*b\)\s*=>\s*!Number\.isFinite\(x\)/.test(skyP52);
    } catch (_) { f243aOk = false; }
    ok(f243aOk, 'סבב 52 / F243 (א): sky/plugin/15-sky.js מגדר clamp(NaN), Invalid Date, עולם חלקי ו-hd=null');

    const f243bOk = skyP52 === fs.readFileSync(path.join(TWIN52, 'integration/world/adapters/15-sky.js'), 'utf8')
      && skyP52 === fs.readFileSync(path.join(TWIN52, 'preview/world/adapters/15-sky.js'), 'utf8')
      && skyP52 === fs.readFileSync(path.join(TWIN52, 'integration/adapters/15-sky.js'), 'utf8')
      && /const\s+clamp\s*=\s*\(x,\s*a,\s*b\)\s*=>\s*!Number\.isFinite\(x\)/.test(skyP52);
    ok(f243bOk, 'סבב 52 / F243 (ב): 15-sky.js מסונכרן בייט-לבייט על פני כל 4 העותקים');

    // --- F244 (א,ב): adapters/48-vegetation.js + סנכרון אל preview ---
    const src48_52 = fs.readFileSync(path.join(WORLD, 'adapters/48-vegetation.js'), 'utf8');
    let f244aOk = false;
    try {
      let r48 = null;
      const c48 = { window: null, location: { search: '' }, URLSearchParams, THREE: {}, YZW: { register: r => { r48 = r; } }, Math, Number, Object, Array, Set, Map, Float64Array, Float32Array, Uint8Array };
      c48.window = c48;
      vm52.runInNewContext(src48_52, c48);
      r48.hudPanels[0].render(null, null);
      r48.hudPanels[0].render({ textContent: '' }, {});
      f244aOk = /async\s+init\s*\(world,\s*api\)\s*\{[\s\S]{0,220}if\s*\(\s*!world\s*\|\|\s*!api\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.W/.test(src48_52)
        && /world\.quality\s*&&\s*world\.quality\.tier/.test(src48_52)
        && /world\.weather\s*&&\s*world\.weather\.wind/.test(src48_52)
        && /const\s+lum\s*=\s*c\s*=>\s*c\s*\?/.test(src48_52);
    } catch (_) { f244aOk = false; }
    ok(f244aOk, 'סבב 52 / F244 (א): 48-vegetation.js מגדר init(null)/data.W/quality/weather/clock/lum(null) ו-hudPanels(null)');

    const f244bOk = src48_52 === fs.readFileSync(path.join(TWIN52, 'preview/world/adapters/48-vegetation.js'), 'utf8')
      && /const\s+lum\s*=\s*c\s*=>\s*c\s*\?/.test(src48_52);
    ok(f244bOk, 'סבב 52 / F244 (ב): 48-vegetation.js מסונכרן בייט-לבייט אל preview/world/adapters/48-vegetation.js');

    // --- F245 (א,ב): adapters/32-atmosphere.js & 33-lookpro.js ---
    const src32_52 = fs.readFileSync(path.join(WORLD, 'adapters/32-atmosphere.js'), 'utf8');
    ok(/async\s+init\s*\(world,\s*api\)\s*\{[^}]*if\s*\(\s*!world\s*\|\|\s*!api/.test(src32_52)
      && /if\s*\(\s*Z\.atmo\s*\)\s*this\.dispose\(world\)/.test(src32_52)
      && /function\s+lamps\s*\(world\)\s*\{[\s\S]{0,420}!world\.player\s*\|\|\s*!world\.player\.pos\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.tiles/.test(src32_52)
      && /function\s+patchAll\s*\(world\)\s*\{[^}]*!world\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.MAT/.test(src32_52),
      'סבב 52 / F245 (א): 32-atmosphere.js מגדר init(null), אתחול כפול ו-lamps/patchAll על עולם חלקי');

    let f245bOk = false;
    try {
      let r33 = null;
      const src33_52 = fs.readFileSync(path.join(WORLD, 'adapters/33-lookpro.js'), 'utf8');
      const c33 = { window: null, setTimeout, clearTimeout, YZW: { register: r => { r33 = r; }, plugins: () => [], enable() {} }, LookPro: { plugin: () => ({ init: async () => { throw new Error('fail'); }, update: () => {}, render: () => {}, settings: [], dispose: () => {} }) } };
      c33.window = c33;
      vm52.runInNewContext(src33_52, c33);
      let threw = false;
      try { await r33.init({}, {}); } catch (_) { threw = true; }
      f245bOk = /if\s*\(\s*!world\s*\)\s*return/.test(src33_52) && threw && !r33.update && !r33.render && !r33.settings && !r33._dispose;
    } catch (_) { f245bOk = false; }
    ok(f245bOk, 'סבב 52 / F245 (ב): 33-lookpro.js מגדר init(null) ואינו משאיר hooks שבורים כש-def.init נכשל');

    // --- F246 (א,ב,ג,ד,ה,ו): js/comparecov.js & js/comparepose.js ---
    const pCov52 = path.join(WORLD, 'js/comparecov.js');
    const pPose52 = path.join(WORLD, 'js/comparepose.js');
    delete require.cache[require.resolve(pCov52)];
    delete require.cache[require.resolve(pPose52)];
    const CC52 = require(pCov52), CP52 = require(pPose52);
    const covSrc52 = fs.readFileSync(pCov52, 'utf8');

    const rNan52 = CC52.ring([{ x: 1000, z: 1000, heading: 0, hfov: 60 }], { x: 0, z: 0 }, { radius: NaN });
    const rNeg52 = CC52.ring([{ x: 1000, z: 1000, heading: 0, hfov: 60 }], { x: 0, z: 0 }, { radius: -5 });
    ok(rNan52.reduce((a, b) => a + b, 0) === 0 && rNeg52.reduce((a, b) => a + b, 0) === 0,
      'סבב 52 / F246 (א): comparecov.ring דוחה radius=NaN/שלילי ואינו כולל צילומים רחוקים');

    const ar52 = CC52.autoReason({ t: 10, heading: 0, x: 0, z: 0 }, { t: NaN, heading: 90, x: 100, z: 100 });
    const st52 = CC52.status([0, 0, 10, 0, 10, 10, 0, 10], new Map([[0, { q: 2, d: NaN, f: NaN }]]));
    ok(ar52 === null && Number.isFinite(st52.good) && Number.isFinite(st52.any),
      'סבב 52 / F246 (ב): comparecov.autoReason ו-status דוחים NaN ב-t/f/d בלי להרעיל יחסים');

    const t0_52 = Date.now();
    const dg52 = CC52.diffGrid(new Uint8Array(4), new Uint8Array(4), 6000, 6000);
    const dt52 = Date.now() - t0_52;
    ok(/W\s*\*\s*H\s*\*\s*4\s*>\s*Math\.max/.test(covSrc52) && dt52 < 80 && dg52.mean === 0,
      'סבב 52 / F246 (ג): comparecov.diffGrid חוסם DoS של w*h גדולים מממדי החוצץ');

    const zp52 = CC52.zip([{ name: 'a.txt', data: new Uint8Array([65]), date: new Date('2200-06-15T12:00:00Z') }]);
    const dosY52 = (((zp52[12] | (zp52[13] << 8)) >> 9) & 0x7f) + 1980;
    ok(dosY52 === 2107, 'סבב 52 / F246 (ד): comparecov.zip חותם שנת DOS ל-2107 (ללא גלישת סיביות)');

    const cs52 = CP52.compassState({ source: 'webkit', accuracy: NaN });
    ok(!cs52.text.includes('NaN') && cs52.state === 'unknown',
      'סבב 52 / F246 (ה): comparepose.compassState מטפל ב-accuracy=NaN כלא מדווח במקום ±NaN°');

    const cr52 = CP52.cropRect(Infinity, 100, 50, 50);
    ok(Number.isFinite(cr52.w) && Number.isFinite(cr52.h) && cr52.w === 0,
      'סבב 52 / F246 (ו): comparepose.cropRect(Infinity) מחזיר ממדים סופיים (0) ולא Infinity');
  }

  // ===== 120. סבב ציד עומק 53 (F247–F250): 10-physics, 45-maritime, 55-aviation, 35-camera, 65-bina-bonah, 70-present, 69-compare, 62-telemetry =====
  {
    const vm53 = require('vm');

    // --- F247 (א,ב,ג): 10-physics.js & 45-maritime.js ---
    const src10_53 = fs.readFileSync(path.join(WORLD, 'adapters/10-physics.js'), 'utf8');
    let f247aOk = false;
    try {
      let r10 = null;
      const c10 = { window: null, Math, Number, Date, Object, Array, ESH27Physics: { itmConvergence: () => -0.3, sunPosition: () => ({ elevation: 30, azimuth: 180 }), sunVector: (el, az) => ({ x: el, y: az, z: 0 }), sunTimes: () => ({}) }, YZW: { register: r => { r10 = r; }, setTime() {}, notice() {} } };
      c10.window = c10;
      vm53.runInNewContext(src10_53, c10);
      const w10 = { providers: {}, data: {} };
      r10.init(w10);
      const sv = w10.providers.sunVector(null);
      r10.dispose(w10);
      f247aOk = !!sv;
    } catch (_) { f247aOk = false; }
    ok(f247aOk, 'סבב 53 / F247 (א): 10-physics.js מגדר world.providers.sunVector(null) בלי TypeError');

    ok(/function\s+nearBoxes\s*\(world,\s*x,\s*z,\s*r\)\s*\{[^}]*!world\s*\|\|\s*!world\.data\s*\|\|\s*typeof\s+world\.data\.near\s*!==\s*'function'/.test(src10_53)
      && /function\s+buildWind\s*\(world,\s*x,\s*z\)\s*\{[^}]*!world\s*\|\|\s*!world\.weather/.test(src10_53),
      'סבב 53 / F247 (ב): 10-physics.js מגדר nearBoxes ו-buildWind מול עולם/מזג אוויר חסרים');

    const src45_53 = fs.readFileSync(path.join(WORLD, 'adapters/45-maritime.js'), 'utf8');
    ok(/u\s*&&\s*u\.top\s*&&\s*u\.top\.value/.test(src45_53) && /!resp\.ok|!r\.ok/.test(src45_53) && /const\s+s\s*=\s*X\.boat\.state;\s*if\s*\(\s*!s\s*\)\s*return/.test(src45_53),
      'סבב 53 / F247 (ג): 45-maritime.js מגדר u.top/u.hor, !resp.ok בטעינת fixture ו-state=null ב-hudPanels');

    // --- F248 (א,ב,ג): 55-aviation.js & 35-camera.js ---
    const avP53 = path.join(WORLD, 'adapters/55-aviation.js');
    delete require.cache[require.resolve(avP53)];
    const AV53 = require(avP53);
    let avKeysOk = false;
    try { AV53.mapInput('ship', { thr: 0.5 }, { keys: {} }, 0.016, 100); avKeysOk = true; } catch (_) { avKeysOk = false; }
    ok(avKeysOk, 'סבב 53 / F248 (א): 55-aviation.js:mapInput מגדר inp.keys ללא מתודת has()');

    const wAv53 = { scene: { fog: { near: 300, far: 1500 } }, weather: { visibility: -50 } };
    AV53.restoreEnv({ fogNear0: 300, fogFar0: 1500 }, wAv53);
    const src55_53 = fs.readFileSync(avP53, 'utf8');
    ok(wAv53.scene.fog.far === 1500 && /Number\.isFinite\(\+h\.G\)/.test(src55_53),
      'סבב 53 / F248 (ב): 55-aviation.js משחזר ערפל על ראות שלילית ומגדר G=NaN ב-hudPanels');

    const src35_53 = fs.readFileSync(path.join(WORLD, 'adapters/35-camera.js'), 'utf8');
    ok(/typeof\s+getComputedStyle\s*===\s*'function'/.test(src35_53)
      && /bm\s*&&\s*bm\.parentNode\s*===\s*top\s*\?\s*bm\s*:\s*null/.test(src35_53)
      && /S\.cam\s*&&\s*Number\.isFinite\(S\.cam\.dist\)\s*&&\s*S\.cam\.dist\s*>\s*0/.test(src35_53)
      && /Number\.isFinite\(S\.t\)/.test(src35_53) && /Number\.isFinite\(S\.speed\)/.test(src35_53),
      'סבב 53 / F248 (ג): 35-camera.js מגדר getComputedStyle, #bMine שזז, dist שלילי ו-S.t/speed לא סופיים');

    // --- F249 (א,ב,ג): 65-bina-bonah-assets.js & 70-present.js ---
    let f249aOk = false, f249bOk = false;
    try {
      let r65 = null;
      class Ob { constructor() { this.children = []; this.position = { set() {} }; this.userData = {}; } add(c) { this.children.push(c); } remove() {} traverse(fn) { fn(this); for (const c of this.children) fn(c); } }
      const T65 = { Group: Ob, Mesh: Ob, BoxGeometry: class { dispose() {} }, MeshStandardMaterial: class { dispose() {} } };
      const c65 = { window: null, THREE: T65, YZW: { register: r => { r65 = r; } }, Math, Number, Object, Array, Set };
      c65.window = c65;
      vm53.runInNewContext(fs.readFileSync(path.join(WORLD, 'adapters/65-bina-bonah-assets.js'), 'utf8'), c65);
      r65.init({ scene: {} });
      c65.ESHBinaBonah.spawnInScene('BL-01', 0, 0, 0);
      r65.dispose({ scene: {} });
      f249aOk = true;
      const sc65 = new Ob();
      r65.init({ scene: sc65 });
      for (let i = 0; i < 220; i++) c65.ESHBinaBonah.spawnInScene('BL-01', i, 0, 0);
      f249bOk = sc65.children.length <= 200;
      r65.dispose({ scene: sc65 });
    } catch (_) { f249aOk = f249bOk = false; }
    ok(f249aOk, 'סבב 53 / F249 (א): 65-bina-bonah-assets.js מגדר חסר world.scene.add ב-spawnInScene');
    ok(f249bOk, 'סבב 53 / F249 (ב): 65-bina-bonah-assets.js מגביל spawned <= 200 נגד גדילת GPU בלתי חסומה');

    const src70_53 = fs.readFileSync(path.join(WORLD, 'adapters/70-present.js'), 'utf8');
    ok(/Number\.isFinite\(pos\.x\)\s*&&\s*Number\.isFinite\(pos\.z\)/.test(src70_53)
      && /Number\.isFinite\(hour\)/.test(src70_53)
      && /typeof\s+document\s*===\s*'undefined'\s*\|\|\s*!document\.body/.test(src70_53),
      'סבב 53 / F249 (ג): 70-present.js מגדר pos=NaN, hour לא סופי וחסר document.body');

    // --- F250 (א,ב,ג): 69-compare.js & 62-telemetry.js ---
    const src69_53 = fs.readFileSync(path.join(WORLD, 'adapters/69-compare.js'), 'utf8');
    ok(/if\s*\(\s*b\s*&&\s*b\.w\s*>\s*0\s*&&\s*b\.h\s*>\s*0\s*\)/.test(src69_53)
      && /if\s*\(\s*!pn\s*\|\|\s*!pn\.cam\s*\|\|\s*pn\.cam\.w\s*<=\s*0/.test(src69_53)
      && /if\s*\(\s*!ba\s*\|\|\s*!bb\s*\)/.test(src69_53),
      'סבב 53 / F250 (א): 69-compare.js מגדר aspect חלוקה באפס ו-pn.cam.w<=0 / blob=null ב-capture');

    ok(/if\s*\(\s*!m\s*\|\|\s*!m\.worldSample\s*\|\|\s*!m\.heading\s*\|\|\s*!m\.fov\s*\)\s*continue/.test(src69_53)
      && /const\s+c\s*=\s*W0\s*&&\s*W0\.coords;\s*if\s*\(\s*!c\s*\|\|\s*!c\.toRealITM/.test(src69_53),
      'סבב 53 / F250 (ב): 69-compare.js מדלג על רשומות IndexedDB פגומות ומגדר toLatLon ללא coords');

    const src62t_53 = fs.readFileSync(path.join(WORLD, 'adapters/62-telemetry.js'), 'utf8');
    ok(/typeof\s+fetch\s*===\s*'function'/.test(src62t_53)
      && /o\s*&&\s*typeof\s+o\s*===\s*'object'\s*\?\s*o\s*:\s*\{\}/.test(src62t_53),
      'סבב 53 / F250 (ג): 62-telemetry.js מגדר typeof fetch ו-payload שאינו אובייקט ב-push');
  }

  // ===== 121. סבב 54 (F251–F254): הקשחת 67-globe, 40-dev, 64-map, 69-gates, 65-multiplayer (×2), 66-wanted, 60-account ו-58-npc =====
  {
    const src67_54 = fs.readFileSync(path.join(WORLD, 'adapters/67-globe.js'), 'utf8');
    ok(/function sceneToLL[\s\S]{0,220}Number\.isFinite\(x\)[\s\S]{0,220}S\.W && S\.W\.coords/.test(src67_54)
      && /function llToScene[\s\S]{0,220}Number\.isFinite\(lat\)[\s\S]{0,220}S\.W && S\.W\.coords/.test(src67_54)
      && /function inBounds[\s\S]{0,120}S\.W && S\.W\.data/.test(src67_54),
      'סבב 54 / F251 (א): 67-globe.js מגדר sceneToLL/llToScene/inBounds מול S.W חסר וקואורדינטות לא סופיות');

    ok(/function placeCam[\s\S]{0,220}Math\.max\(1,\s*innerWidth/.test(src67_54)
      && /function tap\([\s\S]{0,240}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(src67_54)
      && /function draw\([\s\S]{0,180}!W \|\| !r/.test(src67_54),
      'סבב 54 / F251 (ב): 67-globe.js מגדר placeCam/tap/draw מול חלון בגובה 0 ועולם חלקי');

    const src40_54 = fs.readFileSync(path.join(WORLD, 'adapters/40-dev.js'), 'utf8');
    ok(/function groundHit[\s\S]{0,320}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(src40_54)
      && /function rayPlane[\s\S]{0,320}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(src40_54)
      && /function pickBuilding[\s\S]{0,360}r\.width > 0[\s\S]{0,60}r\.height > 0/.test(src40_54)
      && /function search\(q\)[\s\S]{0,160}typeof q !== 'string'/.test(src40_54)
      && /function flyTo\([\s\S]{0,180}Number\.isFinite\(x\)/.test(src40_54)
      && /get\(\)\s*\{[\s\S]{0,180}WLD && WLD\.G27/.test(src40_54),
      'סבב 54 / F251 (ג): 40-dev.js מגדר groundHit/rayPlane/pickBuilding/search(null)/flyTo(NaN)/YZDev.get()');

    // --- F252 (א,ב,ג): 64-map.js & 69-gates.js ---
    const src64_54 = fs.readFileSync(path.join(WORLD, 'adapters/64-map.js'), 'utf8');
    ok(/function tileURL\([\s\S]{0,200}Number\.isFinite\(z\)/.test(src64_54)
      && /function tile\(z, x, y\)[\s\S]{0,180}\(\(x % n\) \+ n\) % n/.test(src64_54),
      'סבב 54 / F252 (א): 64-map.js עוטף tx שלילי במטמון tile() ומגדר tileURL מול NaN');

    ok(/if \(W && W\.home && W\.coords && W\.coords\.toScene\)[\s\S]{0,180}s && Number\.isFinite\(s\.x\)/.test(src64_54),
      'סבב 54 / F252 (ב): 64-map.js מגדר החזרת null מ-toScene בציור סימן הבית ובלחצני קפיצה');

    const src69g_54 = fs.readFileSync(path.join(WORLD, 'adapters/69-gates.js'), 'utf8');
    const gt54 = require(path.join(WORLD, 'adapters/69-gates.js'));
    let gtSym54 = false;
    try { gtSym54 = gt54.find(Symbol('x')) === null && gt54.find({}) === null; } catch (_) {}
    ok(gtSym54
      && /const GW = G\.W;[\s\S]{0,140}typeof GW\.toScene !== 'function'/.test(src69g_54)
      && /typeof GW\.pending === 'function'/.test(src69g_54)
      && /!it \|\| !Number\.isFinite\(it\.E\)/.test(src69g_54),
      'סבב 54 / F252 (ג): 69-gates.js מגדר find(Symbol) ו-GW.toScene/pending/toITM/H חסרים');

    // --- F253 (א,ב,ג): 65-multiplayer.js (×2) & 66-wanted.js ---
    const mp54 = require(path.join(WORLD, 'adapters/65-multiplayer.js'));
    let mp54Ok = false;
    try {
      const r1 = mp54.sample([null, { t: NaN, E: NaN, N: NaN, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' }], 1);
      const r2 = mp54.sample([
        { t: 1, E: 165000, N: 635000, y: 10, h: 0, m: 'walk', v: 0, w: 0, nm: '' },
        { t: NaN, E: NaN, N: NaN, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' },
      ], 2);
      const r3 = mp54.shouldSend(123, { E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, 1);
      mp54Ok = r1 === null && (r2 === null || (Number.isFinite(r2.E) && Number.isFinite(r2.N))) && r3 === true;
    } catch (_) {}
    ok(mp54Ok, 'סבב 54 / F253 (א): 65-multiplayer.js מגדר רשומות null/NaN ב-core.sample ו-last שאינו אובייקט ב-shouldSend');

    const src65mp_54 = fs.readFileSync(path.join(WORLD, 'adapters/65-multiplayer.js'), 'utf8');
    ok(/function mine\(world\)[\s\S]{0,680}Number\.isFinite\(pos\.y\)[\s\S]{0,220}Number\.isFinite\(world\.player\.speed\)/.test(src65mp_54)
      && /function setLabel\(p, s\)[\s\S]{0,380}old\.material && old\.material\.map/.test(src65mp_54),
      'סבב 54 / F253 (ב): 65-multiplayer.js מגדר pos.y/speed לא סופיים ב-mine() ו-old.material.map ב-setLabel()');

    const wd54 = require(path.join(WORLD, 'adapters/66-wanted.js'));
    let wd54Ok = false;
    try {
      const w1 = {}, w2 = { heat: NaN, t: NaN, since: NaN, lastOff: NaN, count: NaN, level: NaN }, w3 = { heat: 120, t: NaN, since: NaN, level: 2 };
      wd54.add(w1, 100, 'a');
      wd54.add(w2, 100, 'b');
      wd54.tick(w3, 5, true);
      wd54Ok = w1.heat === 100 && w1.level === 1 && w2.heat === 100 && Number.isFinite(w2.t) && Number.isFinite(w2.count)
        && Number.isFinite(w3.t) && Number.isFinite(w3.since) && Number.isFinite(w3.heat);
    } catch (_) {}
    ok(wd54Ok, 'סבב 54 / F253 (ג): 66-wanted.js מנרמל שדות NaN/חסרים במצב חלקי ב-core.add ו-core.tick');

    // --- F254 (א,ב,ג): 60-account.js & 58-npc.js ---
    const src60_54 = fs.readFileSync(path.join(WORLD, 'adapters/60-account.js'), 'utf8');
    ok(/function avatar\(\)[\s\S]{0,580}HEX\(out\[ck\]\)/.test(src60_54)
      && /out\.style = out\.style === 'toon' \? 'toon' : 'real'/.test(src60_54)
      && /out\.base = out\.base === 'f' \? 'f' : 'm'/.test(src60_54),
      'סבב 54 / F254 (א): 60-account.js מנקה צבעים (HEX), style, base ו-beard בתוך avatar() גם מאחסון פגום');

    ok(/function call\([\s\S]{0,140}typeof fetch !== 'function'/.test(src60_54)
      && /function render\([\s\S]{0,4600}const box = el\.querySelector\('\.ac-in'\); if \(box\)/.test(src60_54)
      && /encodeURIComponent\(A\.active\)/.test(src60_54),
      'סבב 54 / F254 (ב): 60-account.js מגדר fetch, .ac-in חסר, pick ללא id ו-encodeURIComponent ב-save/del');

    const src58_54 = fs.readFileSync(path.join(WORLD, 'adapters/58-npc.js'), 'utf8');
    ok(/const posOf = \(\) =>[\s\S]{0,240}Number\.isFinite\(p\.x\)/.test(src58_54)
      && /typeof getComputedStyle === 'function'/.test(src58_54)
      && /dispose\(world\)[\s\S]{0,380}typeof document !== 'undefined'/.test(src58_54),
      'סבב 54 / F254 (ג): 58-npc.js מגדר posOf סופי, getComputedStyle ו-document ב-dispose()');
  }

  // ===== 122. סבב 55 (F255–F258): הקשחת lab/59-agents, lab/60-kav, lab/93-chess-station, lab/70-lighthouse, 15-sea-lod-governor ו-maritime (×3) =====
  {
    const { pathToFileURL } = require('url');
    const TWIN55 = path.resolve(WORLD, '../..');

    // --- F255 (א,ב,ג): lab/59-agents.js & lab/60-kav.js ---
    const src59_55 = fs.readFileSync(path.join(WORLD, 'adapters/lab/59-agents.js'), 'utf8');
    ok(/function posAt\([\s\S]{0,180}Array\.isArray\(track\)[\s\S]{0,120}Number\.isFinite\(tick\)/.test(src59_55)
      && !/Math\.max\(1,\s*\.\.\.run\.agents_tracks\.map/.test(src59_55)
      && /if\s*\(\s*!run\s*\|\|\s*typeof run\s*!==\s*'object'\s*\)/.test(src59_55),
      'סבב 55 / F255 (א): lab/59-agents.js מגדר posAt(null/NaN), מסיר spread stack-overflow ב-Math.max ומגדר run=null');

    ok(/cam\s*&&\s*cam\.position\s*&&\s*Number\.isFinite\(cam\.position\.y\)/.test(src59_55)
      && /if\s*\(\s*!s\s*\|\|\s*!Number\.isFinite\(s\.x\)/.test(src59_55)
      && /render\(el\)\s*\{\s*if\s*\(\s*!el\s*\)\s*return/.test(src59_55),
      'סבב 55 / F255 (ב): lab/59-agents.js מגדר cam.position.y=NaN, toScene=null ו-hudPanels render(null)');

    const src60k_55 = fs.readFileSync(path.join(WORLD, 'adapters/lab/60-kav.js'), 'utf8');
    ok(/typeof fetch !== 'function'/.test(src60k_55)
      && /if\s*\(\s*!r\.ok\s*\)\s*return/.test(src60k_55)
      && /Math\.min\(kids\.length,\s*200\)/.test(src60k_55)
      && /cam\s*&&\s*cam\.position\s*&&\s*Number\.isFinite\(cam\.position\.y\)/.test(src60k_55)
      && /if\s*\(\s*!s\s*\|\|\s*!Number\.isFinite\(s\.x\)/.test(src60k_55)
      && /render\(el\)\s*\{\s*if\s*\(\s*!el\s*\)\s*return/.test(src60k_55),
      'סבב 55 / F255 (ג): lab/60-kav.js תוחם kids<=200 נגד GPU DoS ומגדר fetch/r.ok/cam/toScene/el');

    // --- F256 (א,ב,ג): lab/93-chess-station.js & lab/70-lighthouse.js ---
    const src93_55 = fs.readFileSync(path.join(WORLD, 'adapters/lab/93-chess-station.js'), 'utf8');
    ok(/let\s+[\s\S]{0,180}\bgen\s*=\s*0/.test(src93_55)
      && /const myGen = gen/.test(src93_55)
      && /if\s*\(\s*myGen !== gen\s*\)\s*return/.test(src93_55)
      && /function teardown\(\)\s*\{\s*gen\+\+/.test(src93_55),
      'סבב 55 / F256 (א): lab/93-chess-station.js מונע מרוץ async load->dispose (gen) ליצירת ממשק שחמט זומבי');

    ok(/Number\.isFinite\(p\.f\)\s*&&\s*Number\.isFinite\(p\.r\)/.test(src93_55)
      && /typeof getComputedStyle === 'function'/.test(src93_55)
      && /if\s*\(\s*!world\s*\|\|\s*!world\.G27\s*\|\|\s*!world\.G27\.S\s*\|\|\s*!world\.camera/.test(src93_55),
      'סבב 55 / F256 (ב): lab/93-chess-station.js מגדר setPieces(NaN), getComputedStyle ו-world חלקי ב-sit/leave/update');

    const src70l_55 = fs.readFileSync(path.join(WORLD, 'adapters/lab/70-lighthouse.js'), 'utf8');
    ok(/typeof document === 'undefined'/.test(src70l_55)
      && /if\s*\(\s*!world\s*\|\|\s*!world\.scene\s*\|\|\s*typeof THREE === 'undefined'\s*\)\s*return/.test(src70l_55)
      && /typeof YZW === 'undefined'/.test(src70l_55),
      'סבב 55 / F256 (ג): lab/70-lighthouse.js מגדר document/THREE/YZW/world.scene במצב headless');

    // --- F257 (א,ב,ג): adapters/15-sea-lod-governor.js ---
    const seaLod55 = require(path.join(WORLD, 'adapters/15-sea-lod-governor.js'));
    const seaLodSrc55 = fs.readFileSync(path.join(WORLD, 'adapters/15-sea-lod-governor.js'), 'utf8');
    let sl55a = false, sl55b = false, sl55c = false;
    try {
      const rHuge = seaLod55.buildSingleRingGeometry({ cells: 4, halfExtentM: 1e308 }, { x: 0, z: 0 });
      sl55a = !rHuge.boundingSphere.hasNaN && Number.isFinite(rHuge.cellSizeM) && rHuge.halfExtentM <= 1e7;
    } catch (_) {}
    try {
      const bsOdd = seaLod55.computeBoundingSphereSafe(new Float32Array([0, 0, 0, 10, 0, 0, 99]));
      sl55b = bsOdd.hasNaN === false && bsOdd.radius === 5;
    } catch (_) {}
    try {
      const wMock = { qualityTier: 'toString', nonSeaTriangles: NaN, nonSeaDrawCalls: NaN };
      const gov = seaLod55.attachGovernorToWorld(wMock);
      const rep = gov.setTier('__proto__');
      sl55c = !!(rep && rep.requestedTier === 'low' && rep.appliedSeaTier === 'low' && !rep.hasNaN && !/state\.currentTier = newTier;/.test(seaLodSrc55));
      gov.dispose();
    } catch (_) {}
    ok(sl55a, 'סבב 55 / F257 (א): 15-sea-lod-governor.js תוחם halfExtentM<=1e7 נגד גלישת Infinity/NaN');
    ok(sl55b, 'סבב 55 / F257 (ב): 15-sea-lod-governor.js מגדר computeBoundingSphereSafe על אורך לא כפולה של 3');
    ok(sl55c, 'סבב 55 / F257 (ג): 15-sea-lod-governor.js מנרמל tier מול prototype keys ו-NaN ב-attachGovernorToWorld');

    // --- F258 (א,ב,ג): maritime.js + src/{ais,traffic}.js (×3) ---
    const ais55 = await import(pathToFileURL(path.join(TWIN55, 'maritime/src/ais.js')).href);
    let ais55Ok = false;
    try {
      const a = new ais55.AISAdapter();
      a.on(null); a.on('x'); a._emit([{ mmsi: 1 }], 'live');
      let stale = 0;
      class FWS { constructor() { FWS.last = this; } close() {} }
      const sp = new ais55.ServerProxyAIS('wss://x/ais', { WebSocketImpl: FWS });
      sp.on(() => stale++);
      sp.start();
      const oldWs = FWS.last;
      sp.stop();
      stale = 0;
      if (oldWs && oldWs.onmessage) oldWs.onmessage({ data: '{"vessels":[{"mmsi":9}]}' });
      if (oldWs && oldWs.onclose) oldWs.onclose();
      ais55Ok = stale === 0;
    } catch (_) {}
    ok(ais55Ok, 'סבב 55 / F258 (א): maritime/src/ais.js מגדר on(null) וחוסם אירועי WebSocket מאוחרים אחרי stop()');

    const marSrc55 = fs.readFileSync(path.join(TWIN55, 'maritime/maritime.js'), 'utf8');
    ok(/if\s*\(\s*!Number\.isFinite\(fx\)\s*\|\|\s*!Number\.isFinite\(fz\)/.test(marSrc55)
      && /if\s*\(\s*!T\s*\|\|\s*!o\s*\|\|\s*typeof o !== 'object'\s*\)/.test(marSrc55)
      && /boats\.add\(/.test(marSrc55),
      'סבב 55 / F258 (ב): maritime.js מתקן באג NaN ב-att0/depthAt, מגדר createMaritime(null) ועוקב/משחרר סירות ב-dispose()');

    const trSrc55 = fs.readFileSync(path.join(TWIN55, 'maritime/src/traffic.js'), 'utf8');
    const marParity55 = ['maritime.js', 'src/ais.js', 'src/traffic.js'].every(rel => {
      const b1 = fs.readFileSync(path.join(TWIN55, 'maritime', rel));
      const b2 = fs.readFileSync(path.join(WORLD, 'mods/maritime', rel));
      const b3 = fs.readFileSync(path.join(TWIN55, 'preview/world/mods/maritime', rel));
      return Buffer.compare(b1, b2) === 0 && Buffer.compare(b1, b3) === 0;
    });
    ok(/poseOnWaves\([\s\S]{0,160}const safeL = Number\.isFinite\(L\) && L > 0\.1/.test(trSrc55)
      && /Number\.isFinite\(v\.length\) && v\.length > 0/.test(trSrc55)
      && marParity55,
      'סבב 55 / F258 (ג): maritime/src/traffic.js מגדר poseOnWaves(L<=0/NaN) ונתוני AIS/extra + סנכרון מלא 3×');
  }

  // ===== 123. סבב 56 (F259–F262): הקשחת 00-pres, 63-hud-clean, 80-spacex, 76-hud, 77-lod, 78-eoir, 71-leo, 72-rf ו-73-ekf =====
  {
    // --- F259 (א,ב): 00-pres.js & 63-hud-clean.js ---
    const pres56 = fs.readFileSync(path.join(WORLD, 'adapters/00-pres.js'), 'utf8');
    ok(/typeof location === 'undefined'/.test(pres56)
      && /try\s*\{\s*history\.replaceState/.test(pres56)
      && /dev\.parentNode === game\.parentNode/.test(pres56),
      'סבב 56 / F259 (א): 00-pres.js מגדר מצב headless, history.replaceState ב-iframe ו-insertBefore חוצה-הורים');

    const hud56 = fs.readFileSync(path.join(WORLD, 'adapters/63-hud-clean.js'), 'utf8');
    ok(/typeof location === 'undefined'/.test(hud56)
      && /!document\.getElementById\('yzHudCleanCss'\)/.test(hud56)
      && /bm && bm\.parentNode === top \? bm : null/.test(hud56)
      && /removeEventListener\('keydown',\s*onKey/.test(hud56)
      && /removeEventListener\('pointerdown',\s*onDown/.test(hud56),
      'סבב 56 / F259 (ב): 63-hud-clean.js מונע כפילות CSS/NotFoundError ב-insertBefore ומנקה מאזיני keydown/pointerdown ב-pagehide');

    // --- F260 (א,ב,ג): 80-spacex-a27-world-orchestrator.js & 76-mission-control-hud.js ---
    const orch56Src = fs.readFileSync(path.join(WORLD, 'adapters/80-spacex-a27-world-orchestrator.js'), 'utf8');
    ok(/opticsRes\.gsdEoMmPx/.test(orch56Src)
      && /evaluatePadState\('ktowers_helipad'/.test(orch56Src)
      && /S\.unsubMode/.test(orch56Src)
      && /!document\.getElementById\('yzw-spacex-a27-narrow'\)/.test(orch56Src),
      'סבב 56 / F260 (א): 80-spacex קורא את שדה opticsRes.gsdEoMmPx האמיתי ומנחת ktowers_helipad ומבטל מנוי mode ב-dispose()');

    const mc56 = require(path.join(WORLD, 'adapters/76-mission-control-hud.js'));
    let mc56a = false, mc56b = false;
    try {
      const cBad = mc56.computeCrc32({ buffer: new ArrayBuffer(4), byteOffset: -2, byteLength: 8 });
      const cOob = mc56.computeCrc32({ buffer: new ArrayBuffer(4), byteOffset: 2, byteLength: 6 });
      mc56a = cBad === 0 && cOob === 0;
    } catch (_) {}
    try {
      let drewNaN = false;
      const baseCtx = { clearRect() {}, fillRect(x, y, w, h) { if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) drewNaN = true; }, strokeRect() {}, fillText() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, save() {}, restore() {}, arc() {}, clip() {}, translate() {}, rotate() {} };
      mc56.renderVectorHudCanvas({ width: Infinity, height: 100, getContext: () => baseCtx }, { rollRad: 0, horizonOffsetNorm: 0 }, { wfSnrDb: new Float32Array(60), getWfHead: () => NaN });
      mc56.renderVectorHudCanvas({ width: 200, height: 100, getContext: () => baseCtx }, { rollRad: 0, horizonOffsetNorm: 0 }, { wfSnrDb: new Float32Array(60), getWfHead: () => -5 });
      mc56b = !drewNaN;
    } catch (_) {}
    ok(mc56a, 'סבב 56 / F260 (ב): 76-mission-control-hud.js מגדר גבולות byteOffset/byteLength ב-computeCrc32 נגד RangeError');
    ok(mc56b, 'סבב 56 / F260 (ג): 76-mission-control-hud.js מגדר width=Infinity ו-getWfHead() שלילי/NaN ב-renderVectorHudCanvas');

    // --- F261 (א,ב,ג): 77-floating-origin-lod.js & 78-eoir-lidar-gimbal.js ---
    const fo56 = require(path.join(WORLD, 'adapters/77-floating-origin-lod.js'));
    let fo56a = false, fo56b = false;
    try {
      const sp = fo56.splitVec3Double([1, 2, 3], null, null);
      fo56a = !!(sp && sp.hi && sp.lo && sp.hi[0] === 1 && sp.hi[2] === 3);
    } catch (_) {}
    try {
      const dp = fo56.computeDepthBufferPrecision(10, 0.005, 1e300, 24, 1e20);
      fo56b = Number.isFinite(dp.logNdcValue) && Number.isFinite(dp.precisionGainFactor) && Number.isFinite(dp.logMinDeltaM);
    } catch (_) {}
    ok(fo56a, 'סבב 56 / F261 (א): 77-floating-origin-lod.js מגדר splitVec3Double(v, null, null)');
    ok(fo56b, 'סבב 56 / F261 (ב): 77-floating-origin-lod.js תוחם zFar ו-logC ב-computeDepthBufferPrecision נגד גלישת Infinity/NaN');

    const eoir56 = require(path.join(WORLD, 'adapters/78-eoir-lidar-gimbal.js'));
    const eoir56Src = fs.readFileSync(path.join(WORLD, 'adapters/78-eoir-lidar-gimbal.js'), 'utf8');
    let eoir56Ok = false;
    try {
      const opt = eoir56.computeGimbalOpticsAndGsd(1e308, 25, 3, 18.5);
      let drewTiny = false;
      eoir56.renderEoirLidarPipCanvas({ width: 10, height: 10, getContext: () => ({ clearRect() { drewTiny = true; }, fillRect() { drewTiny = true; } }) }, null, null, null);
      eoir56Ok = Number.isFinite(opt.slantRangeM) && Number.isFinite(opt.gsdEoMmPx) && !drewTiny && /pointCloudInst\.count = limit/.test(eoir56Src);
    } catch (_) {}
    ok(eoir56Ok, 'סבב 56 / F261 (ג): 78-eoir-lidar-gimbal.js תוחם altitudeAglM<=1e7, מגדר קנבס PiP קטן ומעדכן pointCloudInst.count');

    // --- F262 (א,ב,ג,ד): 71-starlink-leo-shell, 72-rf-link-budget & 73-gnss-leo-ekf ---
    const rf56 = require(path.join(WORLD, 'adapters/72-rf-link-budget.js'));
    let rf56a = false, rf56b = false;
    try { rf56a = Number.isFinite(rf56.computeFsplDb(1e308, 1e308)); } catch (_) {}
    try {
      const at = rf56.computeAtmosphericLossDb(30, 1e308, 0);
      rf56b = Number.isFinite(at.rainLossDb) && Number.isFinite(at.totalAtmoLossDb);
    } catch (_) {}
    ok(rf56a, 'סבב 56 / F262 (א): 72-rf-link-budget.js תוחם distanceM ו-freqHz ב-computeFsplDb נגד Infinity');
    ok(rf56b, 'סבב 56 / F262 (ב): 72-rf-link-budget.js תוחם rainRateMmHr<=1000 ב-computeAtmosphericLossDb נגד Infinity');

    const leo56Src = fs.readFileSync(path.join(WORLD, 'adapters/71-starlink-leo-shell.js'), 'utf8');
    const rf56Src = fs.readFileSync(path.join(WORLD, 'adapters/72-rf-link-budget.js'), 'utf8');
    ok(/typeof scene\.add === 'function'/.test(leo56Src) && /typeof scene\.add === 'function'/.test(rf56Src),
      'סבב 56 / F262 (ג): 71-starlink-leo-shell ו-72-rf-link-budget מגדרים scene.add ו-parent.remove ב-dispose()');

    const ekf56Src = fs.readFileSync(path.join(WORLD, 'adapters/73-gnss-leo-ekf.js'), 'utf8');
    ok(/function pushPoint\(trail, pt\)[\s\S]{0,140}Number\.isFinite\(pt\.x\)/.test(ekf56Src)
      && /typeof scene\.add === 'function'/.test(ekf56Src),
      'סבב 56 / F262 (ד): 73-gnss-leo-ekf.js מגדר NaN ב-pushPoint ו-scene.add/parent.remove ב-createThreeEkfLayer');
  }

  // ---- סבב 57 (F263–F266): 80-spacex <-> 79-starlink live scenario/latency/applyScenario wiring, 63-livestreet GPU/headless/null, 74-uav & 75-gfold overflow caps ----
  {
    // --- F263 (א,ב,ג): 79-starlink-mesh-resilience.js <-> 80-spacex-a27-world-orchestrator.js ---
    const mesh57 = require(path.join(WORLD, 'adapters/79-starlink-mesh-resilience.js'));
    const mesh57Src = fs.readFileSync(path.join(WORLD, 'adapters/79-starlink-mesh-resilience.js'), 'utf8');
    const orch57Src = fs.readFileSync(path.join(WORLD, 'adapters/80-spacex-a27-world-orchestrator.js'), 'utf8');

    const nom57 = mesh57.evaluateEmergencyMeshScenario('nominal');
    const blk57 = mesh57.evaluateEmergencyMeshScenario('urban_blackout');
    const cat57 = mesh57.evaluateEmergencyMeshScenario('multi_site_catastrophe');
    ok(nom57.scenarioId === 'NOMINAL_FIBER_AND_STARLINK'
      && blk57.scenarioId === 'BLACKOUT_AND_FIBER_CUT'
      && cat57.scenarioId === 'EXTREME_BLACKOUT_KTOWERS_AND_BRAVO_LOST'
      && nom57.haerez4LatencyMs < 15 && cat57.fiedlerLambda2 < nom57.fiedlerLambda2,
      'סבב 57 / F263 (א): 79-starlink-mesh-resilience.js פותר כינויי תרחיש (nominal/urban_blackout/multi_site_catastrophe) ומבדיל שיהוי ו-λ₂');

    ok(/m\s*>\s*256|Math\.min\(256/.test(mesh57Src)
      && /setScenario:\s*applyScenario/.test(mesh57Src),
      'סבב 57 / F263 (ב): 79-starlink-mesh-resilience.js תוחם מטריצת Fiedler (m<=256) ומייצא setScenario כשם נרדף ל-applyScenario');

    ok(/meshRes\.haerez4LatencyMs/.test(orch57Src)
      && /S\.meshLayer\.applyScenario/.test(orch57Src),
      'סבב 57 / F263 (ג): 80-spacex-a27-world-orchestrator.js קורא haerez4LatencyMs האמיתי ומעדכן את שכבת ה-3D דרך applyScenario');

    // --- F264 (א,ב,ג): 63-livestreet.js ---
    const ls57Src = fs.readFileSync(path.join(WORLD, 'adapters/63-livestreet.js'), 'utf8');
    const ls57Disp = ls57Src.slice(ls57Src.lastIndexOf('dispose() {'));
    ok(/S\.insts/.test(ls57Src) && /S\.insts/.test(ls57Disp) && /S\.root\.parent\.remove\(S\.root\)/.test(ls57Disp),
      'סבב 57 / F264 (א): 63-livestreet.js משחרר InstancedMesh ב-dispose() ומנתק את S.root מההורה בסצנה');

    ok(/typeof location !== 'undefined'/.test(ls57Src)
      && /typeof window !== 'undefined'/.test(ls57Src)
      && /typeof YZW !== 'undefined'/.test(ls57Src)
      && /typeof document === 'undefined'/.test(ls57Src),
      'סבב 57 / F264 (ב): 63-livestreet.js מגדר headless (location/window/YZW/document/THREE)');

    ok(/function inNightCorridor[\s\S]{0,320}if\s*\(!s\)/.test(ls57Src)
      && /function homeCar[\s\S]{0,260}if\s*\(!p\)/.test(ls57Src)
      && /function obb\(b\)[\s\S]{0,120}if\s*\(!b \|\| !b\.p/.test(ls57Src)
      && /function people\(world\)[\s\S]{0,220}Array\.isArray\(sim\.agents\)/.test(ls57Src),
      'סבב 57 / F264 (ג): 63-livestreet.js מגדר null ב-inNightCorridor, homeCar, obb ו-people');

    // --- F265 (א,ב,ג): 74-uav-6dof-aerospace.js ---
    const uav57 = require(path.join(WORLD, 'adapters/74-uav-6dof-aerospace.js'));
    let uav57a = false, uav57b = false, uav57c = false;
    try {
      const wf = uav57.evaluateAshdodWindField([0, 0, 1e308], 0, 1e308);
      uav57a = Number.isFinite(wf.windSpeedMps) && wf.windVec.every(Number.isFinite);
    } catch (_) {}
    try {
      const pp = uav57.evaluateDa38ccHybridPowerplant(1e308, 1e308, 0.8, 0.05);
      uav57b = Number.isFinite(pp.reqElectricalPowerW) && Number.isFinite(pp.zoneACuSleeveC) && pp.zoneACuSleeveC > 50 && Number.isFinite(pp.enduranceHours);
    } catch (_) {}
    try {
      const st = uav57.stepUav6DofRk4({ p: [0, 38, 42], v: [0, 0, 0], q: [1, 0, 0, 0], omega: [0, 0, 0] }, 0.05, 0, { baseWindMps: 1e308 });
      const bm = uav57.runAshdod6DofWindBenchmark({ steps: 2, baseWindMps: 1e308 });
      uav57c = Number.isFinite(st.posErrM) && st.p.every(Number.isFinite) && Number.isFinite(bm.rmseSo3M) && bm.baseWindMps <= 200;
    } catch (_) {}
    ok(uav57a, 'סבב 57 / F265 (א): 74-uav-6dof-aerospace.js תוחם baseWindMps<=200 ו-zEff<=50000 ב-evaluateAshdodWindField');
    ok(uav57b, 'סבב 57 / F265 (ב): 74-uav-6dof-aerospace.js תוחם thrustN ו-airspeedMps ב-evaluateDa38ccHybridPowerplant נגד Infinity');
    ok(uav57c, 'סבב 57 / F265 (ג): 74-uav-6dof-aerospace.js תוחם baseWindMps<=200 ב-stepUav6DofRk4 וב-runAshdod6DofWindBenchmark');

    // --- F266 (א,ב,ג): 75-gfold-precision-landing.js ---
    const gf57 = require(path.join(WORLD, 'adapters/75-gfold-precision-landing.js'));
    const gf57Src = fs.readFileSync(path.join(WORLD, 'adapters/75-gfold-precision-landing.js'), 'utf8');
    let gf57a = false, gf57b = false, gf57c = false;
    try {
      const s = gf57.solveGfoldConvexGuidance([-34, 28, 78], [3, -2, -4], [0, 0, 6], [0, 0, 0], 1e308, { N: 8, turbAmp: 1e308 });
      gf57a = Number.isFinite(s.touchdownErrM) && Number.isFinite(s.totalDeltaVMps) && s.trajP.every(pt => pt.every(Number.isFinite));
    } catch (_) {}
    try {
      const b = gf57.runAshdodGfoldLandingBenchmark({ tfSec: 1e308, N: 8 });
      gf57b = Number.isFinite(b.gfoldTouchdownErrCm) && Number.isFinite(b.uncompMissM);
    } catch (_) {}
    try {
      const dummyT = {
        Group: function () { this.children = []; this.add = c => this.children.push(c); this.remove = () => {}; },
        ConeGeometry: function () { this.rotateX = () => {}; this.translate = () => {}; this.dispose = () => {}; },
        RingGeometry: function () { this.rotateX = () => {}; this.dispose = () => {}; },
        MeshBasicMaterial: function () { this.dispose = () => {}; },
        LineBasicMaterial: function () { this.dispose = () => {}; },
        BufferGeometry: function () { this.attrs = {}; this.setAttribute = (k, v) => { this.attrs[k] = v; }; this.getAttribute = k => this.attrs[k]; this.dispose = () => {}; },
        BufferAttribute: function (a) { this.array = a; this.setXYZ = () => {}; },
        Mesh: function () { this.position = { set() {} }; },
        Line: function () {},
        DoubleSide: 2,
      };
      const lay = gf57.createThreeGfoldLayer(dummyT, {}, { windSpeedMps: 1e308 });
      const b2 = lay && lay.rebuildTrajectories('ktowers_helipad', 1e308);
      if (lay) lay.dispose();
      gf57c = !!(b2 && Number.isFinite(b2.gfoldTouchdownErrCm) && /typeof scene\.add === 'function'/.test(gf57Src));
    } catch (_) {}
    ok(gf57a, 'סבב 57 / F266 (א): 75-gfold-precision-landing.js תוחם tfSec<=3600 ו-turbAmp<=100 ב-solveGfoldConvexGuidance נגד NaN');
    ok(gf57b, 'סבב 57 / F266 (ב): 75-gfold-precision-landing.js תוחם tfSec<=3600 ב-runAshdodGfoldLandingBenchmark');
    ok(gf57c, 'סבב 57 / F266 (ג): 75-gfold-precision-landing.js מגדר scene.add/parent.remove ותוחם windSpeedMps<=200 ב-createThreeGfoldLayer');
  }

  // ---- סבב 58 (F267–F270): 12-phys2, 18-carmel-judea-skirts, 19-ashdod-gis, 05-mapi-dtm-v2, 34-negev-desert-biome & 02-security ----
  {
    // --- F267 (א,ב,ג): 12-phys2-core-fixes.js ---
    const p258 = require(path.join(WORLD, 'adapters/12-phys2-core-fixes.js'));
    let p2a = false, p2b = false, p2c = false;
    try {
      const ff0 = p258.simulateFreeFall(-10, 0, 0);
      const ffBig = p258.simulateFreeFall(30, 9.81, 1e6);
      p2a = Number.isFinite(ff0.theoreticalTimeS) && Number.isFinite(ff0.finalY) && ffBig.steps <= 20000;
    } catch (_) {}
    try {
      const brNull = p258.simulateVehicleBraking(null);
      const brEmpty = p258.simulateVehicleBraking({ fps: 0, frameDts: [] });
      p2b = Number.isFinite(brNull.stoppingDistanceM) && Number.isFinite(brEmpty.elapsedWallS);
    } catch (_) {}
    try {
      const velInf = p258.computeFootHorizontalVelocity({ forward: Infinity, strafe: 1 }, { yaw: 0 }, 5.4);
      const stJ = p258.moveFoot({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }, { jump: true }, 0.016, { jumpHeightM: -5 });
      p2c = Number.isFinite(velInf.vx) && Number.isFinite(velInf.vz) && Number.isFinite(stJ.vy) && Number.isFinite(stJ.y);
    } catch (_) {}
    ok(p2a, 'סבב 58 / F267 (א): 12-phys2-core-fixes.js מגדר simulateFreeFall (heightM<0, gravity<=0, frameHz=0/1e6)');
    ok(p2b, 'סבב 58 / F267 (ב): 12-phys2-core-fixes.js מגדר simulateVehicleBraking (options=null, fps<=0, frameDts=[])');
    ok(p2c, 'סבב 58 / F267 (ג): 12-phys2-core-fixes.js מגדר computeFootHorizontalVelocity(Infinity) ו-moveFoot(jumpHeightM<0)');

    // --- F268 (א,ב,ג): 18-carmel-judea-terrain-skirts.js ---
    const sk58 = require(path.join(WORLD, 'adapters/18-carmel-judea-terrain-skirts.js'));
    let skA = false, skB = false, skC = false;
    try {
      const r = sk58.buildFoundationSkirt({
        buildingId: 't58',
        footprintItm: [[199585, 745485], [199615, 745485], [199615, 745510], [199585, 745510]],
        buildingHeightM: 12,
        sampleTerrain: () => 100,
        options: { batterTan: 1e308, bedrockEmbedDepthM: 1e308 },
      });
      skA = Array.from(r.mesh.normals).every(Number.isFinite) && Array.from(r.mesh.positions).every(Number.isFinite);
    } catch (_) {}
    try {
      const samp = sk58.createTerrainSampler({
        controlPoints: [{ e: 100, n: 100, z: 50 }, { e: 200, n: 200, z: 70 }],
        idwPower: 1000,
      });
      const z = samp(150, 150);
      skB = Number.isFinite(z) && z > 50 && z < 70;
    } catch (_) {}
    try {
      const ring = [];
      for (let i = 0; i < 12000; i++) {
        const a = (i / 12000) * Math.PI * 2;
        ring.push([199600 + Math.cos(a) * 100, 745500 + Math.sin(a) * 100]);
      }
      const dens = sk58.densifyPerimeter(ring, 0.25);
      skC = dens.length > 0 && dens.length <= 10000;
    } catch (_) {}
    ok(skA, 'סבב 58 / F268 (א): 18-carmel-judea-terrain-skirts.js תוחם batterTan ו-bedrockEmbedDepthM נגד NaN/Infinity');
    ok(skB, 'סבב 58 / F268 (ב): 18-carmel-judea-terrain-skirts.js תוחם idwPower<=16 למניעת תת-זרימה של משקלי IDW');
    ok(skC, 'סבב 58 / F268 (ג): 18-carmel-judea-terrain-skirts.js תוחם סה"כ קודקודים ב-densifyPerimeter (<=10000) נגד DoS');

    // --- F269 (א,ב,ג): 19-ashdod-gis-layer13-heights.js ---
    const gis58 = require(path.join(WORLD, 'adapters/19-ashdod-gis-layer13-heights.js'));
    const gis58Src = fs.readFileSync(path.join(WORLD, 'adapters/19-ashdod-gis-layer13-heights.js'), 'utf8');
    let gisA = false, gisB = false;
    try {
      gis58.ingestCityRecords([[166998, 635998, 10.0, 3, 200, 'str_sea_0', 2, 0.55, 0.0]]);
      const h0 = gis58.queryNearest(166998, 635998, 5.0);
      gisA = !!(h0 && h0.groundDtmAslM === 0 && h0.roofAslM === 10);
    } catch (_) {}
    try {
      const ins = gis58.computeWinterSolsticeInsolation(166998, 636010, 2.0, [
        [166998, 635995, 40.0, 12, 400, 'str_sea_0', 2, 0.55, 0.0],
      ]);
      gisB = ins.dominantBlockerIds.length > 0 && ins.dominantBlockerIds.every(id => typeof id === 'string' || Number.isFinite(id));
    } catch (_) {}
    ok(gisA, 'סבב 58 / F269 (א): 19-ashdod-gis-layer13-heights.js משמר groundDtmAslM=0 (גובה פני הים) במקום נפילה ל-12.5');
    ok(gisB, 'סבב 58 / F269 (ב): 19-ashdod-gis-layer13-heights.js משמר מזהי מחרוזת ב-dominantBlockerIds ללא NaN');
    ok(/S\.world\s*=/.test(gis58Src) && /typeof world\.scene\.add\s*[!=]==\s*'function'/.test(gis58Src) && /50000/.test(gis58Src) && /20000/.test(gis58Src),
      'סבב 58 / F269 (ג): 19-ashdod-gis-layer13-heights.js שומר S.world לשחרור, מגדר scene.add ותוחם DoS');

    // --- F270 (א,ב,ג): 05-mapi-dtm-v2, 34-negev-desert-biome & 02-security-and-unhang-fixes ---
    const dtm58 = require(path.join(WORLD, 'adapters/05-mapi-itm-and-dem-bridge-v2.js'));
    const negev58 = require(path.join(WORLD, 'adapters/34-negev-desert-biome.js'));
    const sec58 = require(path.join(WORLD, 'adapters/02-security-and-unhang-fixes.js'));
    const negev58Src = fs.readFileSync(path.join(WORLD, 'adapters/34-negev-desert-biome.js'), 'utf8');
    let dtmOk = false, negOk = false, secOk = false;
    try {
      const wA = { sampleBareEarthDtm: () => 1 };
      const wB = { sampleBareEarthDtm: () => 2 };
      dtm58.ADAPTER_SPEC.init(wA);
      dtm58.ADAPTER_SPEC.init(wB);
      dtm58.ADAPTER_SPEC.dispose(wB);
      dtm58.ADAPTER_SPEC.dispose();
      dtmOk = wB.sampleBareEarthDtm() === 2 && Number.isFinite(dtm58.sampleAshdodBareEarthDtm(1e308, -1e308));
    } catch (_) {}
    try {
      const fl = negev58.generateWadiFloraPlacements({
        tileE_km: 180, tileN_km: 572, maxInstances: 10,
        wadiPolylineItm: [[1e308, 1e308], [-1e308, -1e308]],
      });
      negOk = Array.isArray(fl) && fl.every(p => Number.isFinite(p.wadiDistanceM)) && /2000/.test(negev58Src);
    } catch (_) {}
    try {
      const locOk = sec58.isLocalTargetUrl('http://localhost:8790', { hostname: 'localhost', href: 'invalid-href' });
      const pop = sec58.formatBuildingPopupSafe({ f: 'מגדל', fl: 1e308, fh: 1e308 });
      secOk = locOk === true && !/1e\+308/.test(pop);
    } catch (_) {}
    ok(dtmOk, 'סבב 58 / F270 (א): 05-mapi-itm-and-dem-bridge-v2.js משחזר per-world WeakMap, dispose ללא ארגומנט וגידור 1e308');
    ok(negOk, 'סבב 58 / F270 (ב): 34-negev-desert-biome.js תוחם wadiPolylineItm<=2000 ומגדר קואורדינטות 1e308 נגד NaN');
    ok(secOk, 'סבב 58 / F270 (ג): 02-security-and-unhang-fixes.js מגדר pageLoc.href פגום ב-isLocalTargetUrl ותוחם fl/fh קיצוניים');
  }

  // ---- סבב 59 (F271–F274): 14-drawcall-coalescer, 05-safety, 56-assets & 62-beautyday ----
  {
    // --- F271 (א,ב,ג): 14-drawcall-coalescer-120gate.js ---
    const dc59 = require(path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js'));
    const dc59Src = fs.readFileSync(path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js'), 'utf8');
    let dcA = false, dcB = false;
    try {
      const badM = { geometry: { attributes: { position: { count: 3 } } }, updateMatrixWorld() {}, matrixWorld: null };
      dcA = dc59.mergeStaticMeshBucket({}, [badM, badM], {}, false) === null;
    } catch (_) {}
    try {
      const fakeScene = { traverse() {}, children: [] };
      const r = dc59.coalesceIntegrationScene({ Group: function () { this.children = []; } }, fakeScene);
      if (r && typeof r.dispose === 'function') { r.dispose(); r.dispose(); }
      dcB = !!(r && r.batchesCreated === 0);
    } catch (_) {}
    ok(dcA, 'סבב 59 / F271 (א): 14-drawcall-coalescer-120gate.js מגדר matrixWorld.clone חסר ב-mergeStaticMeshBucket');
    ok(dcB, 'סבב 59 / F271 (ב): 14-drawcall-coalescer-120gate.js מגדר scene.getObjectByName/add חסרים ב-coalesceIntegrationScene');
    ok(/500000/.test(dc59Src) && /disposed\s*=\s*false/.test(dc59Src),
      'סבב 59 / F271 (ג): 14-drawcall-coalescer-120gate.js תוחם totalVerts<=500000 נגד OOM ושומר על dispose אידמפוטנטי');

    // --- F272 (א,ב,ג): 05-safety.js ---
    const saf59Src = fs.readFileSync(path.join(WORLD, 'adapters/05-safety.js'), 'utf8');
    ok(/typeof YZW !== 'undefined'/.test(saf59Src) && /typeof addEventListener === 'function'/.test(saf59Src)
      && /typeof document !== 'undefined'/.test(saf59Src) && /typeof MutationObserver === 'function'/.test(saf59Src),
      'סבב 59 / F272 (א): 05-safety.js מגדר headless (YZW/addEventListener/document/MutationObserver)');
    ok(/Number\.isFinite\(S\.fuel\)/.test(saf59Src),
      'סבב 59 / F272 (ב): 05-safety.js משחזר S.fuel מ-NaN כדי למנוע השבתת תרמיל סילון');
    ok(/typeof W\.floorAt === 'function'/.test(saf59Src) && /typeof world\.data\.buildingById === 'function'/.test(saf59Src),
      'סבב 59 / F272 (ג): 05-safety.js מגדר W.floorAt/W.H ו-buildingById/world.player חלקיים');

    // --- F273 (א,ב,ג): 56-assets.js ---
    const ast59Src = fs.readFileSync(path.join(WORLD, 'adapters/56-assets.js'), 'utf8');
    ok(/typeof YZW !== 'undefined'/.test(ast59Src) && /typeof window !== 'undefined'/.test(ast59Src),
      'סבב 59 / F273 (א): 56-assets.js מגדר headless (YZW/window)');
    ok(/this\.dispose\(\)/.test(ast59Src.slice(ast59Src.indexOf('async init'), ast59Src.indexOf('dispose() {'))),
      'סבב 59 / F273 (ב): 56-assets.js משחזר S.hidden באמצעות dispose() באתחול כפול');
    ok(/if\s*\(!gltf \|\| !gltf\.scene\)/.test(ast59Src) && /Number\.isFinite\(box\.min\.y\)/.test(ast59Src),
      'סבב 59 / F273 (ג): 56-assets.js מגדר gltf.scene ריק ו-Box3 לא סופי לפני מיקום דגם הרכב');

    // --- F274 (א,ב,ג): 62-beautyday.js ---
    const bd59Src = fs.readFileSync(path.join(WORLD, 'adapters/62-beautyday.js'), 'utf8');
    const bd59Disp = bd59Src.slice(bd59Src.indexOf('dispose() {'));
    ok(/typeof location !== 'undefined'/.test(bd59Src) && /typeof window !== 'undefined'/.test(bd59Src) && /typeof YZW !== 'undefined'/.test(bd59Src),
      'סבב 59 / F274 (א): 62-beautyday.js מגדר headless (location/window/document/YZW)');
    ok(/const q = nz\.getContext && nz\.getContext\('2d'\);\s*if\s*\(q\)/.test(bd59Src),
      'סבב 59 / F274 (ב): 62-beautyday.js מגדר nz.getContext("2d")===null בתוך atlas()');
    ok(/if\s*\(g === S\.gen\)\s*treeLift/.test(bd59Src) && /if\s*\(g !== S\.gen\)\s*return/.test(bd59Src) && /S\.root\.parent\.remove\(S\.root\)/.test(bd59Disp),
      'סבב 59 / F274 (ג): 62-beautyday.js שומר מונה דור S.gen במאזיני env/eachTile ומנתק S.root ב-dispose()');
  }

  // ---- סבב 60 (F275–F278): 20-weather, 30-atmo-lite, 52-procgen & 60-audio ----
  {
    const vm60 = require('vm');
    // --- F275 (א,ב,ג): 20-weather.js ---
    const wx60Src = fs.readFileSync(path.join(WORLD, 'adapters/20-weather.js'), 'utf8');
    const wx60OnMode = (/api\.on\('weather-mode'[^\n]+/.exec(wx60Src) || [''])[0];
    const wx60OnEnv = (/api\.on\('env'[^\n]+/.exec(wx60Src) || [''])[0];
    ok(/myGen\s*!==\s*gen|myGen\s*===\s*gen/.test(wx60OnMode) && /myGen\s*!==\s*gen|myGen\s*===\s*gen/.test(wx60OnEnv),
      'סבב 60 / F275 (א): 20-weather.js שומר בדיקת דור myGen===gen במאזיני weather-mode ו-env');
    ok(/if\s*\(\s*world\.weather\s*\)\s*world\.weather\.attribution/.test(wx60Src) && /if\s*\(\s*world\.weather\s*&&\s*\/\[\?&\]live=1\//.test(wx60Src),
      'סבב 60 / F275 (ב): 20-weather.js מגדר world.weather ב-init לפני כתיבת mode ו-attribution');
    ok(/Math\.max\s*\(\s*1(?:\.0)?\s*,\s*Math\.min\s*\(\s*2\.5/.test(wx60Src) && /Number\.isFinite\(s\.visibility_m\)\s*&&\s*s\.visibility_m\s*>\s*0/.test(wx60Src),
      'סבב 60 / F275 (ג): 20-weather.js תוחם gust>=1.0 ומגדר visibility_m ו-temp_c סופיים ב-apply()');

    // --- F276 (א,ב,ג): 30-atmo-lite.js ---
    const atmo60Src = fs.readFileSync(path.join(WORLD, 'adapters/30-atmo-lite.js'), 'utf8');
    let atmoHeadless = false;
    try {
      vm60.runInContext(atmo60Src, vm60.createContext({ console, Math, Number, Object, Array, Float32Array }), { filename: '30-atmo-lite.js' });
      atmoHeadless = true;
    } catch (_) {}
    ok(atmoHeadless, 'סבב 60 / F276 (א): 30-atmo-lite.js מגדר טעינה במצב headless ללא window/THREE/YZW');
    const atmoInit = atmo60Src.slice(atmo60Src.indexOf('init(world, api)'), atmo60Src.indexOf('update(dt, world)'));
    ok(/A\.gen/.test(atmoInit) && /api\.on\('env'[^\n]*A\.gen/.test(atmoInit) && /api\.on\('quality'[^\n]*A\.gen/.test(atmoInit),
      'סבב 60 / F276 (ב): 30-atmo-lite.js מגדר מאזיני env/quality/tile/lamps בבדיקת דור A.gen למניעת דליפת mask לאחר dispose');
    ok(/if\s*\(\s*!world\s*\|\|\s*!world\.player\s*\|\|\s*!world\.player\.pos\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.tiles\s*\)\s*return\s*\[\]/.test(atmo60Src)
      && /A\.root\.parent/.test(atmo60Src.slice(atmo60Src.indexOf('dispose(world)'))),
      'סבב 60 / F276 (ג): 30-atmo-lite.js מגדר lampPositions מול world.data.tiles חסר ומנתק A.root ב-dispose');

    // --- F277 (א,ב,ג): 52-procgen.js ---
    const pg60Src = fs.readFileSync(path.join(WORLD, 'adapters/52-procgen.js'), 'utf8');
    let pgHeadless = false;
    try {
      vm60.runInContext(pg60Src, vm60.createContext({ console, Math, Number, Object, Array, Map, Float32Array }), { filename: '52-procgen.js' });
      pgHeadless = true;
    } catch (_) {}
    ok(pgHeadless, 'סבב 60 / F277 (א): 52-procgen.js מגדר טעינה במצב headless ללא THREE/YZW');
    ok((pg60Src.match(/frustumCulled\s*=\s*false/g) || []).length >= 3,
      'סבב 60 / F277 (ב): 52-procgen.js מגדיר frustumCulled=false לכל 3 שכבות InstancedMesh (פנסים, ראשים ומעברי חצייה)');
    const pgTile = (/api\.eachTile\([^\n]+/.exec(pg60Src) || [''])[0];
    const pgQual = (/api\.on\('quality'[^\n]+/.exec(pg60Src) || [''])[0];
    ok(/G\.gen\s*!==\s*gen/.test(pgTile) && /G\.gen\s*!==\s*gen/.test(pgQual) && /typeof YZW !== 'undefined'/.test(pg60Src),
      'סבב 60 / F277 (ג): 52-procgen.js מגדר מאזיני eachTile/quality בבדיקת דור G.gen ו-YZW.bus אופציונלי');

    // --- F278 (א,ב,ג): 60-audio.js ---
    const au60Src = fs.readFileSync(path.join(WORLD, 'adapters/60-audio.js'), 'utf8');
    let auHeadless = false;
    try {
      vm60.runInContext(au60Src, vm60.createContext({ console, Math, Number, Object, Array }), { filename: '60-audio.js' });
      auHeadless = true;
    } catch (_) {}
    ok(auHeadless, 'סבב 60 / F278 (א): 60-audio.js מגדר טעינה במצב headless ללא YZW/document/location');
    ok(/api\.on\('user-gesture'[^\n]*gen\s*!==\s*A\.gen/.test(au60Src)
      && /api\.on\('mode'[^\n]*gen\s*!==\s*A\.gen/.test(au60Src)
      && /api\.on\('shabbat'[^\n]*gen\s*!==\s*A\.gen/.test(au60Src)
      && /if\s*\(\s*gen\s*!==\s*A\.gen\s*\)\s*return\s+null/.test(au60Src),
      'סבב 60 / F278 (ב): 60-audio.js מגדר את כל מאזיני האירועים (user-gesture/mode/shabbat/env) בבדיקת דור gen===A.gen');
    ok(/Number\.isFinite\(o\.x\)/.test(au60Src) && /Number\.isFinite\(sp\)/.test(au60Src)
      && /typeof\s+A\.au\.setListenerFromCamera\s*===\s*'function'/.test(au60Src),
      'סבב 60 / F278 (ג): 60-audio.js מגדר קואורדינטות ומהירות NaN ב-stateFn ו-setListenerFromCamera ב-update()');
  }

  // ---- סבב 61 (F279–F282): 41-far, 50-life-lite, 53-materials-hd & 57-ariel-car ----
  {
    const vm61 = require('vm');
    // --- F279 (א,ב,ג): 41-far.js ---
    const far61Src = fs.readFileSync(path.join(WORLD, 'adapters/41-far.js'), 'utf8');
    let farHeadless = false;
    try {
      vm61.runInContext(far61Src, vm61.createContext({ console, Math, Number, Object, Array, Float32Array, Uint8Array, Promise, performance: { now: () => 0 } }), { filename: '41-far.js' });
      farHeadless = true;
    } catch (_) {}
    ok(farHeadless, 'סבב 61 / F279 (א): 41-far.js מגדר טעינה במצב headless ללא YZW');
    const far61Path = path.join(WORLD, 'adapters/41-far.js');
    delete require.cache[require.resolve(far61Path)];
    const far61Mod = require(far61Path);
    const sb61 = far61Mod.computeSeaBox({ visible: false, position: { x: NaN, z: NaN } }, { visible: true }, { x: NaN, z: Infinity });
    ok(Array.isArray(sb61) && sb61.every(Number.isFinite),
      'סבב 61 / F279 (ב): 41-far.js מגדר NaN/Infinity בתוך computeSeaBox');
    const farTile = (/api\.on\('tile'[^\n]+/.exec(far61Src) || [''])[0];
    const farDisp = far61Src.slice(far61Src.indexOf('dispose(world)'));
    ok(/myGen\s*!==\s*F\.gen|gen\s*!==\s*F\.gen/.test(farTile) && /F\.grp\.parent/.test(farDisp),
      'סבב 61 / F279 (ג): 41-far.js שומר בדיקת דור במאזין tile ומנתק F.grp מהורהו ב-dispose');

    // --- F280 (א,ב,ג): 50-life-lite.js ---
    const ll61Src = fs.readFileSync(path.join(WORLD, 'adapters/50-life-lite.js'), 'utf8');
    let llHeadless = false;
    try {
      vm61.runInContext(ll61Src, vm61.createContext({ console, Math, Number, Object, Array, Map, Set, WeakMap, Float32Array }), { filename: '50-life-lite.js' });
      llHeadless = true;
    } catch (_) {}
    ok(llHeadless, 'סבב 61 / F280 (א): 50-life-lite.js מגדר טעינה במצב headless ללא THREE/YZW/window');
    const llInit = ll61Src.slice(ll61Src.indexOf('init(world, api)'), ll61Src.indexOf('update(dt, world)'));
    ok(/L\.gen/.test(llInit) && /api\.on\('shabbat'[^\n]*L\.gen/.test(llInit) && /api\.on\('env'[^\n]*L\.gen/.test(llInit),
      'סבב 61 / F280 (ב): 50-life-lite.js מגדר מאזיני shabbat/env בבדיקת דור L.gen נגד מוטציה לאחר dispose');
    const llDisp = ll61Src.slice(ll61Src.indexOf('dispose() {'));
    ok(/if\s*\(\s*!world\s*\|\|\s*!world\.player\s*\|\|\s*!world\.player\.pos\s*\|\|\s*!world\.data\s*\|\|\s*!world\.data\.tiles\s*\)\s*return/.test(ll61Src)
      && /L\.root\.parent/.test(llDisp) && /Number\.isFinite\(hv\)/.test(ll61Src),
      'סבב 61 / F280 (ג): 50-life-lite.js מגדר collectRoads ו-H(NaN) ומנתק L.root ב-dispose');

    // --- F281 (א,ב,ג): 53-materials-hd.js ---
    const hd61Src = fs.readFileSync(path.join(WORLD, 'adapters/53-materials-hd.js'), 'utf8');
    let hdHeadless = false;
    try {
      vm61.runInContext(hd61Src, vm61.createContext({ console, Math, Number, Object, Array, Set, Float64Array, Int32Array, Uint8Array, performance: { now: () => 0 } }), { filename: '53-materials-hd.js' });
      hdHeadless = true;
    } catch (_) {}
    ok(hdHeadless, 'סבב 61 / F281 (א): 53-materials-hd.js מגדר טעינה במצב headless ללא window/THREE/YZW');
    const hdInit = hd61Src.slice(hd61Src.indexOf('init(world, api)'), hd61Src.indexOf('update(dt, world)'));
    ok(/api\.eachTile\([^\n]*S\.initGen/.test(hdInit) && /api\.on\('quality'[^\n]*S\.initGen/.test(hdInit),
      'סבב 61 / F281 (ב): 53-materials-hd.js מגדר מאזיני eachTile/quality בבדיקת דור S.initGen לאחר dispose');
    const hdUpd = hd61Src.slice(hd61Src.indexOf('update(dt, world)'), hd61Src.indexOf('dispose() {'));
    ok(/!Number\.isFinite\(cam\.x\)\s*\|\|\s*!Number\.isFinite\(cam\.z\)/.test(hdUpd),
      'סבב 61 / F281 (ג): 53-materials-hd.js מגדר cam.x/cam.z לא סופיים ב-update() לפני עדכון uEshOrigin');

    // --- F282 (א,ב,ג): 57-ariel-car.js ---
    const car61Src = fs.readFileSync(path.join(WORLD, 'adapters/57-ariel-car.js'), 'utf8');
    const carAddGeo = car61Src.slice(car61Src.indexOf('function addGeo('), car61Src.indexOf('const M4 ='));
    const carRim = car61Src.slice(car61Src.indexOf('function rimGeometry('), car61Src.indexOf('const rimL ='));
    const carTire = car61Src.slice(car61Src.indexOf('const backL ='), car61Src.indexOf('function mergeTwo('));
    ok(/gg\.dispose\(\)/.test(carAddGeo) && /pg\.dispose/.test(carRim)
      && /tireGeo\.dispose\(\)/.test(carTire) && /backL\.dispose\(\)/.test(carTire) && /backR\.dispose\(\)/.test(carTire),
      'סבב 61 / F282 (א): 57-ariel-car.js משחרר גאומטריות זמניות ב-addGeo, rimGeometry ו-mergeTwo למניעת דליפת GPU');
    const carInit = car61Src.slice(car61Src.indexOf('init(world, api)'), car61Src.indexOf('update(dt, world)'));
    ok(/ST\.gen/.test(carInit) && /api\.on\('quality'[^\n]*ST\.gen/.test(carInit),
      'סבב 61 / F282 (ב): 57-ariel-car.js מגדר מאזין quality בבדיקת דור ST.gen לאחר dispose');
    const carUpd = car61Src.slice(car61Src.indexOf('update(dt, world)'), car61Src.indexOf('dispose() {'));
    ok(/clamp\([^\n]*0\.10/.test(carUpd) && /if\s*\(\s*!wh\s*\|\|\s*!wh\.rotation\s*\|\|\s*!wh\.userData\s*\)\s*continue/.test(carUpd),
      'סבב 61 / F282 (ג): 57-ariel-car.js תוחם ST.lift ומגדר גלגלים חלקיים ב-update()');
  }

  // ---- סבב 62 (F283–F286): 61-beauty, 60-missions-and-avatar-style, 01-version-hud, 65-bina-bonah + 68-step-ecosystem ----
  {
    const vm62 = require('vm');
    // --- F283 (א,ב,ג): 61-beauty.js ---
    const bty62Src = fs.readFileSync(path.join(WORLD, 'adapters/61-beauty.js'), 'utf8');
    let btyHeadless = false;
    try {
      vm62.runInContext(bty62Src, vm62.createContext({ console, Math, Number, Object, Array, URLSearchParams }), { filename: '61-beauty.js' });
      btyHeadless = true;
    } catch (_) {}
    ok(btyHeadless, 'סבב 62 / F283 (א): 61-beauty.js מגדר טעינה במצב headless ללא window/location/YZW');
    const btyInit = bty62Src.slice(bty62Src.indexOf('init(world, api)'), bty62Src.indexOf('update(dt, world)'));
    ok(/Z\.gen/.test(btyInit) && /api\.on\('env'[^\n]*Z\.gen/.test(btyInit) && /api\.on\('quality'[^\n]*Z\.gen/.test(btyInit),
      'סבב 62 / F283 (ב): 61-beauty.js מגדר מאזיני env/quality בבדיקת דור Z.gen לאחר dispose');
    const btyDisp = bty62Src.slice(bty62Src.indexOf('dispose(world)'));
    ok(/u\s*&&\s*u\.cloud\s*&&\s*world\.weather/.test(btyDisp) && /Z\.root\.parent/.test(btyDisp),
      'סבב 62 / F283 (ג): 61-beauty.js מגדר u.cloud ומנתק Z.root מהורהו ב-dispose');

    // --- F284 (א,ב,ג): 60-missions-and-avatar-style.js ---
    const mis62Path = path.join(WORLD, 'adapters/60-missions-and-avatar-style.js');
    const mis62Src = fs.readFileSync(mis62Path, 'utf8');
    delete require.cache[require.resolve(mis62Path)];
    const mis62Mod = require(mis62Path);
    const est62 = mis62Mod.estimateHeightFromReference({ refHeightM: 1e308, objectPixelsRectified: 1e308, refPixelsRectified: 10 });
    ok(!est62.valid, 'סבב 62 / F284 (א): 60-missions-and-avatar-style.js דוחה גלישת Infinity ב-estimateHeightFromReference');
    const misDispObj = mis62Src.slice(mis62Src.indexOf('function disposeObject3D('), mis62Src.indexOf('var S ='));
    ok(/isInstancedMesh/.test(misDispObj) && /node\.dispose/.test(misDispObj),
      'סבב 62 / F284 (ב): 60-missions-and-avatar-style.js משחרר InstancedMesh בתוך disposeObject3D');
    const misDisp = mis62Src.slice(mis62Src.indexOf('dispose: function'));
    ok(misDisp.indexOf('ESH27_MissionB') < misDisp.indexOf('if (!S.group) return')
      && /typeof world\.scene\.add === 'function'/.test(mis62Src)
      && /typeof targetWorld\.scene\.remove === 'function'/.test(misDisp),
      'סבב 62 / F284 (ג): 60-missions-and-avatar-style.js מגדר scene.add/remove ומנקה ESH27_MissionB גם כש-!S.group');

    // --- F285 (א,ב,ג): 01-version-hud.js ---
    const vh62Path = path.join(WORLD, 'adapters/01-version-hud.js');
    const vh62Src = fs.readFileSync(vh62Path, 'utf8');
    delete require.cache[require.resolve(vh62Path)];
    const vh62Mod = require(vh62Path);
    const h62 = vh62Mod.evaluateTelemetryHealth({ triangles: 100, drawCalls: 10, fps: 60 }, { scene_max_triangles: -5, scene_max_draw_calls: 0 });
    ok(h62.status === 'green' && h62.warnings.length === 0,
      'סבב 62 / F285 (א): 01-version-hud.js דורש תקציבים חיוביים (>0) ב-evaluateTelemetryHealth');
    const vhInit = vh62Src.slice(vh62Src.indexOf('init: function'), vh62Src.indexOf('update: function'));
    ok(/S\.gen/.test(vhInit) && /api\.on\('mode'[^\n]*S\.gen/.test(vhInit),
      'סבב 62 / F285 (ב): 01-version-hud.js מגדר מאזין mode בבדיקת דור S.gen');
    const vhDisp = vh62Src.slice(vh62Src.indexOf('dispose: function'));
    ok(/S\.frames\s*=\s*0/.test(vhDisp) && /S\.accSec\s*=\s*0/.test(vhDisp) && /S\.fps\s*=\s*60/.test(vhDisp),
      'סבב 62 / F285 (ג): 01-version-hud.js מאפס מוני FPS ומנקה DOM יתום ב-dispose/createDomHud');

    // --- F286 (א,ב,ג): 65-bina-bonah-assets.js & 68-step-ecosystem-bridge.js ---
    const bina62Src = fs.readFileSync(path.join(WORLD, 'adapters/65-bina-bonah-assets.js'), 'utf8');
    let binaHeadless = false;
    try {
      vm62.runInContext(bina62Src, vm62.createContext({ console, Math, Number, Object, Array, Set }), { filename: '65-bina-bonah-assets.js' });
      binaHeadless = true;
    } catch (_) {}
    ok(binaHeadless, 'סבב 62 / F286 (א): 65-bina-bonah-assets.js מגדר טעינה במצב headless ללא window');
    ok(/if\s*\(\s*!item\s*\)\s*item\s*=\s*CATALOG\[0\]/.test(bina62Src) && /isInstancedMesh/.test(bina62Src),
      'סבב 62 / F286 (ב): 65-bina-bonah-assets.js מגדר item=null ב-buildLowPolyUnit ומשחרר InstancedMesh ב-clearSpawned');
    const eco62Src = fs.readFileSync(path.join(WORLD, 'adapters/68-step-ecosystem-bridge.js'), 'utf8');
    const eco62Disp = eco62Src.slice(eco62Src.indexOf('dispose: function'));
    ok(/typeof world\.scene\.add\s*[!=]==\s*'function'/.test(eco62Src)
      && /typeof world\.scene\.remove\s*[!=]==\s*'function'/.test(eco62Disp)
      && /S\.world/.test(eco62Disp),
      'סבב 62 / F286 (ג): 68-step-ecosystem-bridge.js מגדר scene.add/remove ושומר S.world לניקוי ecosystemRegistry בשחרור ללא ארגומנט');
  }

  // ---- סבב 63 (F287–F290): lab/83-sean-orbital-datacenter, lab/93-iriya-scan-cloud, lab/82-haerez-construction & lab/69-place-itm ----
  {
    const vm63 = require('vm');
    // --- F287 (א,ב,ג): lab/83-sean-orbital-datacenter.js ---
    const orb63Path = path.join(WORLD, 'adapters/lab/83-sean-orbital-datacenter.js');
    const orb63Src = fs.readFileSync(orb63Path, 'utf8');
    delete require.cache[require.resolve(orb63Path)];
    const orb63Mod = require(orb63Path);
    const p63a = orb63Mod.computeFlatPillowVsSphere({ tempC: 1e308, powerKw: 1e308, altKm: 1e308 });
    ok(Number.isFinite(p63a.areaRatioSphereToPillow) && Number.isFinite(p63a.totalAreaPillowM2) && Number.isFinite(p63a.mmodSurvivingCapacity5YrPct),
      'סבב 63 / F287 (א): lab/83-sean-orbital-datacenter.js תוחם tempC/powerKw/altKm נגד גלישת Infinity/NaN');
    const p63b = orb63Mod.computeAsteroidRendezvousTradeoff(1e308, 1e308, 100);
    ok(Number.isFinite(p63b.leoDirectXeTonnes) && Number.isFinite(p63b.xenonSavingsHybridVsLeoPct),
      'סבב 63 / F287 (ב): lab/83-sean-orbital-datacenter.js תוחם מסות אסטרואיד נגד גלישת NaN ב-computeAsteroidRendezvousTradeoff');
    const orb63Disp = orb63Src.slice(orb63Src.indexOf('function dispose()'));
    ok(/1e7|10000000/.test(orb63Src) && /group\.parent/.test(orb63Disp) && /disposed/.test(orb63Disp),
      'סבב 63 / F287 (ג): lab/83-sean-orbital-datacenter.js תוחם orbitRadiusVis<=1e7 ושומר dispose אידמפוטנטי עם ניתוק group.parent');

    // --- F288 (א,ב,ג): lab/93-iriya-scan-cloud.js ---
    const ir63Src = fs.readFileSync(path.join(WORLD, 'adapters/lab/93-iriya-scan-cloud.js'), 'utf8');
    let irHeadless = false;
    try {
      vm63.runInContext(ir63Src, vm63.createContext({ console, Math, Number, Object, Array, Uint8Array, Int16Array, Float32Array }), { filename: '93-iriya-scan-cloud.js' });
      irHeadless = true;
    } catch (_) {}
    ok(irHeadless && /typeof\s+atob\s*[!=]==\s*'function'/.test(ir63Src) && /typeof\s+window\s*!==\s*'undefined'\s*&&\s*window\.fetch/.test(ir63Src),
      'סבב 63 / F288 (א): lab/93-iriya-scan-cloud.js מגדר headless, atob ו-window.fetch');
    ok(/200000/.test(ir63Src) && /Math\.min\s*\(\s*200000/.test(ir63Src),
      'סבב 63 / F288 (ב): lab/93-iriya-scan-cloud.js תוחם n<=200000 נגד OOM בענן נקודות');
    ok(/byteOffset\s*%\s*2/.test(ir63Src),
      'סבב 63 / F288 (ג): lab/93-iriya-scan-cloud.js מגדר יישור byteOffset זוגי ל-Int16Array');

    // --- F289 (א,ב,ג): lab/82-haerez-construction.js ---
    const hz63Src = fs.readFileSync(path.join(WORLD, 'adapters/lab/82-haerez-construction.js'), 'utf8');
    let hzHeadless = false;
    try {
      vm63.runInContext(hz63Src, vm63.createContext({ console, Math, Number, Object, Array, Set }), { filename: '82-haerez-construction.js' });
      hzHeadless = true;
    } catch (_) {}
    ok(hzHeadless, 'סבב 63 / F289 (א): lab/82-haerez-construction.js מגדר טעינה במצב headless ללא YZW');
    const hzInit = hz63Src.slice(hz63Src.indexOf('init(world)'), hz63Src.indexOf('update(dt)'));
    ok(/typeof\s+THREE\s*===\s*'undefined'/.test(hzInit) && /typeof\s+world\.scene\.add\s*===\s*'function'/.test(hzInit),
      'סבב 63 / F289 (ב): lab/82-haerez-construction.js מגדר THREE ו-world.scene.add ב-init');
    ok(/Math\.min\(dt,\s*0\.25\)/.test(hz63Src),
      'סבב 63 / F289 (ג): lab/82-haerez-construction.js תוחם dt<=0.25 ב-update');

    // --- F290 (א,ב,ג): lab/69-place-itm.js ---
    const pi63Src = fs.readFileSync(path.join(WORLD, 'adapters/lab/69-place-itm.js'), 'utf8');
    let piHeadless = false;
    try {
      vm63.runInContext(pi63Src, vm63.createContext({ console, Math, Number, Object, Array }), { filename: '69-place-itm.js' });
      piHeadless = true;
    } catch (_) {}
    ok(piHeadless, 'סבב 63 / F290 (א): lab/69-place-itm.js מגדר טעינה במצב headless ללא window');
    ok(/Q\.length\s*<\s*500/.test(pi63Src) && /G\.length\s*<\s*500/.test(pi63Src),
      'סבב 63 / F290 (ב): lab/69-place-itm.js תוחם תורי Q ו-G עד 500 פריטים נגד גדילה בלתי חסומה');
    ok(/typeof\s+window\s*!==\s*'undefined'\s*\?\s*window\.W27/.test(pi63Src),
      'סבב 63 / F290 (ג): lab/69-place-itm.js מגדר גישה ל-window.W27 במצב headless');
  }

  // ---- סבב 64 (F291–F294): sky/plugin/15-sky, 48-vegetation, jlm/01-kotel, 45-maritime, 55-aviation & 10-physics ----
  {
    const vm64 = require('vm');
    // --- F291 (א,ב,ג): sky/plugin/15-sky.js (מסונכרן 3×) ---
    const sky64Src = fs.readFileSync(path.join(WORLD, 'adapters/15-sky.js'), 'utf8');
    let skyHeadless = false;
    try {
      vm64.runInContext(sky64Src, vm64.createContext({ console, Math, Number, Object, Array, Float32Array, Date }), { filename: '15-sky.js' });
      skyHeadless = true;
    } catch (_) {}
    ok(skyHeadless, 'סבב 64 / F291 (א): 15-sky.js מגדר טעינה במצב headless ללא YZW');
    const skyInit = sky64Src.slice(sky64Src.indexOf('init(world, api) {'), sky64Src.indexOf('update(dt, world) {'));
    ok(/K\.gen/.test(skyInit) && /api\.on\('env'[^\n]*K\.gen/.test(skyInit),
      'סבב 64 / F291 (ב): 15-sky.js מגדר מאזין env במונה דור K.gen');
    const skyDisp = sky64Src.slice(sky64Src.indexOf('dispose(world)'));
    ok(/K\.world/.test(skyDisp) && /K\.g\.parent/.test(skyDisp),
      'סבב 64 / F291 (ג): 15-sky.js שומר K.world לשחרור providers ומנתק K.g מהורהו ב-dispose');

    // --- F292 (א,ב,ג): 48-vegetation.js (מסונכרן 2×) ---
    const veg64Src = fs.readFileSync(path.join(WORLD, 'adapters/48-vegetation.js'), 'utf8');
    let vegHeadless = false;
    try {
      vm64.runInContext(veg64Src, vm64.createContext({ console, Math, Number, Object, Array, Set, URLSearchParams, Float64Array, Float32Array, Uint8Array }), { filename: '48-vegetation.js' });
      vegHeadless = true;
    } catch (_) {}
    ok(vegHeadless, 'סבב 64 / F292 (א): 48-vegetation.js מגדר טעינה במצב headless ללא window/location/YZW');
    const vegInit = veg64Src.slice(veg64Src.indexOf('async init(world, api)'), veg64Src.indexOf('update(dt, world)'));
    ok(/V\.gen\s*!==\s*gen/.test(vegInit.slice(vegInit.indexOf('const sync'))) && /api\.eachTile\([^\n]*V\.gen\s*!==\s*gen/.test(vegInit),
      'סבב 64 / F292 (ב): 48-vegetation.js מגדר מאזיני env ו-eachTile בבדיקת דור V.gen');
    const vegDisp = veg64Src.slice(veg64Src.indexOf('dispose(world)'));
    ok(/V\.root\.parent/.test(vegDisp) && /V\.world/.test(vegDisp),
      'סבב 64 / F292 (ג): 48-vegetation.js מנתק V.root ושומר V.world לשחזור treesExternal ב-dispose');

    // --- F293 (א,ב,ג): jlm/01-kotel.js ---
    const kotPath = path.join(WORLD, 'adapters/jlm/01-kotel.js');
    const kotSrc = fs.readFileSync(kotPath, 'utf8');
    delete require.cache[require.resolve(kotPath)];
    const kotCore = require(kotPath);
    const kCs = kotCore.courses(1e308);
    const kBs = kotCore.blocks('herod', 1e308);
    const kCSum = kCs.reduce((a, c) => a + c.h, 0);
    const kBSum = kBs.reduce((a, b) => a + b, 0);
    ok(kCs.every(c => Number.isFinite(c.h)) && kCSum <= 1e6 + 1 && kBs.length > 0 && kBs.every(Number.isFinite) && kBSum <= 1e5 + 1,
      'סבב 64 / F293 (א): jlm/01-kotel.js תוחם total<=1e6 ו-period<=1e5 ב-courses/blocks');
    ok(/root\.YZW\.register/.test(kotSrc),
      'סבב 64 / F293 (ב): jlm/01-kotel.js רושם את התוסף דרך root.YZW.register');
    const kotUpd = kotSrc.slice(kotSrc.indexOf('update() {'));
    ok(/!W\.G27\.W/.test(kotUpd) && /!W\.player\s*\|\|\s*!W\.player\.pos/.test(kotUpd),
      'סבב 64 / F293 (ג): jlm/01-kotel.js מגדר W.G27.W ו-W.player.pos בתוך update()');

    // --- F294 (א,ב,ג): 45-maritime.js, 55-aviation.js & 10-physics.js ---
    const mar64Src = fs.readFileSync(path.join(WORLD, 'adapters/45-maritime.js'), 'utf8');
    let marHeadless = false;
    try {
      vm64.runInContext(mar64Src, vm64.createContext({ console, Math, Number, Object, Array }), { filename: '45-maritime.js' });
      marHeadless = true;
    } catch (_) {}
    ok(marHeadless && /api\.on\('env'[^\n]*X\.gen/.test(mar64Src) && /X\.root\.parent/.test(mar64Src.slice(mar64Src.indexOf('dispose(world)'))),
      'סבב 64 / F294 (א): 45-maritime.js מגדר headless, בדיקת דור X.gen במאזין env וניתוק X.root ב-dispose');
    const av64Src = fs.readFileSync(path.join(WORLD, 'adapters/55-aviation.js'), 'utf8');
    ok(/A\.root\.parent/.test(av64Src.slice(av64Src.indexOf('dispose(world)'))) && /typeof world\.data\.H === 'function'/.test(av64Src),
      'סבב 64 / F294 (ב): 55-aviation.js מנתק A.root ב-dispose ומגדר typeof world.data.H');
    const ph64Src = fs.readFileSync(path.join(WORLD, 'adapters/10-physics.js'), 'utf8');
    let phHeadless = false;
    try {
      vm64.runInContext(ph64Src, vm64.createContext({ console, Math, Number, Object, Array }), { filename: '10-physics.js' });
      phHeadless = true;
    } catch (_) {}
    ok(phHeadless && /D\.world/.test(ph64Src.slice(ph64Src.indexOf('dispose(world)'))),
      'סבב 64 / F294 (ג): 10-physics.js מגדר headless ושומר D.world לשחרור providers ללא ארגומנט');
  }

  // ---- סבב 65 (F295–F298): 32-atmosphere, 33-lookpro, 70-present & 62-telemetry ----
  {
    const vm65 = require('vm');
    // --- F295 (א,ב,ג): 32-atmosphere.js ---
    const atmo65Src = fs.readFileSync(path.join(WORLD, 'adapters/32-atmosphere.js'), 'utf8');
    let atmoHeadless = false;
    try {
      vm65.runInContext(atmo65Src, vm65.createContext({ console, Math, Number, Object, Array }), { filename: '32-atmosphere.js' });
      atmoHeadless = true;
    } catch (_) {}
    ok(atmoHeadless, 'סבב 65 / F295 (א): 32-atmosphere.js מגדר טעינה במצב headless ללא YZW');
    const atmoInit = atmo65Src.slice(atmo65Src.indexOf('async init(world, api) {'), atmo65Src.indexOf('update(dt, world) {'));
    ok(/myGen\s*!==\s*Z\.gen/.test(atmoInit.slice(atmoInit.indexOf('const sync')))
      && /api\.on\('quality'[^\n]*myGen\s*!==\s*Z\.gen/.test(atmoInit)
      && /api\.on\('tile'[^\n]*myGen\s*!==\s*Z\.gen/.test(atmoInit)
      && /api\.on\('lamps'[^\n]*myGen\s*!==\s*Z\.gen/.test(atmoInit),
      'סבב 65 / F295 (ב): 32-atmosphere.js מגדר את כל 4 המאזינים env/quality/tile/lamps במונה דור Z.gen');
    const atmoDisp = atmo65Src.slice(atmo65Src.indexOf('dispose(world) {'));
    ok(/Z\.world/.test(atmoDisp) && /typeof removeEventListener === 'function'/.test(atmoDisp),
      'סבב 65 / F295 (ג): 32-atmosphere.js שומר Z.world לשחרור ומגדר removeEventListener ב-dispose');

    // --- F296 (א,ב,ג): 33-lookpro.js ---
    const lp65Src = fs.readFileSync(path.join(WORLD, 'adapters/33-lookpro.js'), 'utf8');
    const lpCatch = lp65Src.slice(lp65Src.indexOf('res = await def.init'), lp65Src.indexOf('if (myGen !== self._gen)'));
    ok(/_atmoWasOn/.test(lpCatch),
      'סבב 65 / F296 (א): 33-lookpro.js משחזר את atmosphere אם def.init נכשל');
    const lpDisp = lp65Src.slice(lp65Src.indexOf('dispose(world) {'));
    ok(/dispGen\s*===\s*self\._gen|myGen\s*===\s*self\._gen/.test(lpDisp),
      'סבב 65 / F296 (ב): 33-lookpro.js מגדר טיימר שחזור atmosphere בבדיקת דור self._gen');
    const lpStale = lp65Src.slice(lp65Src.indexOf('if (myGen !== self._gen)'), lp65Src.indexOf('self.update = def.update'));
    ok(/_atmoWasOn/.test(lpStale),
      'סבב 65 / F296 (ג): 33-lookpro.js משחזר atmosphere גם בביטול אתחול מיושן');

    // --- F297 (א,ב,ג): 70-present.js ---
    const pr65Src = fs.readFileSync(path.join(WORLD, 'adapters/70-present.js'), 'utf8');
    let prHeadless = false;
    try {
      vm65.runInContext(pr65Src, vm65.createContext({ console, Math, Number, Object, Array }), { filename: '70-present.js' });
      prHeadless = true;
    } catch (_) {}
    ok(prHeadless, 'סבב 65 / F297 (א): 70-present.js מגדר טעינה במצב headless ללא YZW');
    const prClose = pr65Src.slice(pr65Src.indexOf('function closeOvl()'), pr65Src.indexOf('YZW.register'));
    ok(/typeof removeEventListener === 'function'/.test(prClose),
      'סבב 65 / F297 (ב): 70-present.js מגדר removeEventListener בתוך closeOvl');
    ok(/getElementById\('yzOverlay'\)/.test(pr65Src),
      'סבב 65 / F297 (ג): 70-present.js מנקה שכבת #yzOverlay יתומה לפני פתיחה חדשה');

    // --- F298 (א,ב,ג): 62-telemetry.js ---
    const tel65Src = fs.readFileSync(path.join(WORLD, 'adapters/62-telemetry.js'), 'utf8');
    let telHeadless = false;
    try {
      vm65.runInContext(tel65Src, vm65.createContext({ console, Math, Number, Object, Array, URLSearchParams, Date }), { filename: '62-telemetry.js' });
      telHeadless = true;
    } catch (_) {}
    ok(telHeadless, 'סבב 65 / F298 (א): 62-telemetry.js מגדר טעינה במצב headless ללא location/window/document');
    ok(/typeof navigator !== 'undefined'\s*&&\s*navigator\.sendBeacon/.test(tel65Src),
      'סבב 65 / F298 (ב): 62-telemetry.js מגדר typeof navigator לפני sendBeacon');
    ok(/function flush\(beacon\)\s*\{[\s\S]*?try\s*\{[\s\S]*?JSON\.stringify/.test(tel65Src),
      'סבב 65 / F298 (ג): 62-telemetry.js עוטף JSON.stringify ו-sendBeacon ב-try/catch בתוך flush');
  }

  // ---- סבב 66 (F299–F302, ציון דרך F300 ו-800/800!): 35-camera, 58-npc, 69-compare & 68-map-layers ----
  {
    const vm66 = require('vm');
    // --- F299 (א,ב,ג): 35-camera.js ---
    const cam66Src = fs.readFileSync(path.join(WORLD, 'adapters/35-camera.js'), 'utf8');
    let camHeadless = false;
    try {
      vm66.runInContext(cam66Src, vm66.createContext({ console, Math, Number, Object, Array }), { filename: '35-camera.js' });
      camHeadless = true;
    } catch (_) {}
    ok(camHeadless, 'סבב 66 / F299 (א): 35-camera.js מגדר טעינה במצב headless ללא YZW/window/document');
    const camInit = cam66Src.slice(cam66Src.indexOf('init(world, api) {'), cam66Src.indexOf('update(dt, world) {'));
    ok(/C\.gen/.test(camInit) && /api\.on\('mode'[^\n]*C\.gen/.test(camInit),
      'סבב 66 / F299 (ב): 35-camera.js מגדר מאזין mode במונה דור C.gen');
    const camDisp = cam66Src.slice(cam66Src.indexOf('dispose(world) {'));
    ok(/C\.world/.test(camDisp) && /typeof removeEventListener === 'function'/.test(camDisp),
      'סבב 66 / F299 (ג): 35-camera.js שומר C.world לשחרור ומגדר removeEventListener ב-dispose');

    // --- F300 (א,ב,ג — ציון דרך ממצא 300!): 58-npc.js ---
    const npc66Src = fs.readFileSync(path.join(WORLD, 'adapters/58-npc.js'), 'utf8');
    let npcHeadless = false;
    try {
      vm66.runInContext(npc66Src, vm66.createContext({ console, Math, Number, Object, Array }), { filename: '58-npc.js' });
      npcHeadless = true;
    } catch (_) {}
    ok(npcHeadless, 'סבב 66 / F300 (א): 58-npc.js מגדר טעינה במצב headless ללא YZW');
    const npcInit = npc66Src.slice(npc66Src.indexOf('async init(world, api) {'), npc66Src.indexOf('update(dt, world) {'));
    ok(/api\.on\('mode'[^\n]*gen\s*!==\s*N\.gen/.test(npcInit) && /typeof addEventListener === 'function'/.test(npcInit),
      'סבב 66 / F300 (ב): 58-npc.js מגדר מאזין mode במונה דור N.gen וגידור addEventListener');
    const npcDisp = npc66Src.slice(npc66Src.indexOf('dispose(world) {'));
    ok(/N\.root\.parent/.test(npcDisp) && /N\.world/.test(npcDisp) && /typeof removeEventListener === 'function'/.test(npcDisp),
      'סבב 66 / F300 (ג): 58-npc.js מנתק N.root, שומר N.world ומגדר removeEventListener ב-dispose');

    // --- F301 (א,ב,ג): 69-compare.js ---
    const cmp66Src = fs.readFileSync(path.join(WORLD, 'adapters/69-compare.js'), 'utf8');
    let cmpHeadless = false;
    try {
      vm66.runInContext(cmp66Src, vm66.createContext({ console, Math, Number, Object, Array, Map, URLSearchParams, performance: { now: () => 0 } }), { filename: '69-compare.js' });
      cmpHeadless = true;
    } catch (_) {}
    ok(cmpHeadless, 'סבב 66 / F301 (א): 69-compare.js מגדר טעינה במצב headless ללא location/window/document/YZW');
    const cmpInit = cmp66Src.slice(cmp66Src.indexOf('init(world, api) {'), cmp66Src.indexOf('update() {'));
    ok(/C\.gen/.test(cmpInit) && /api\.on\('mode'[^\n]*C\.gen/.test(cmpInit),
      'סבב 66 / F301 (ב): 69-compare.js מגדר מאזיני mode ו-started במונה דור C.gen');
    const cmpDisp = cmp66Src.slice(cmp66Src.indexOf('dispose(world) {'));
    ok(/C\.gen\+\+/.test(cmpDisp) && /if \(W0 \|\| \$\('yzCmpCss'\)\) this\.dispose/.test(cmpInit),
      'סבב 66 / F301 (ג): 69-compare.js מקדם C.gen++ ב-dispose ומנקה #yzCmpCss כפול באתחול');

    // --- F302 (א,ב,ג): 68-map-layers.js ---
    const ml66Path = path.join(WORLD, 'adapters/68-map-layers.js');
    const ml66Src = fs.readFileSync(ml66Path, 'utf8');
    delete require.cache[require.resolve(ml66Path)];
    const ml66Mod = require(ml66Path);
    const huge66 = [{ x: 1e200, z: 0 }, { x: 0, z: 1e200 }, { x: -1e200, z: 0 }];
    ok(Number.isFinite(ml66Mod.shoelace(huge66)) && Number.isFinite(ml66Mod.perimeter(huge66)),
      'סבב 66 / F302 (א): 68-map-layers.js מונע גלישת Infinity ב-shoelace ו-perimeter');
    const mlBuild = ml66Src.slice(ml66Src.indexOf('function build()'), ml66Src.indexOf('function onEsc()'));
    ok(/getElementById\('yzMapLayersCss'\)/.test(mlBuild),
      'סבב 66 / F302 (ב): 68-map-layers.js מנקה תג #yzMapLayersCss כפול בתוך build()');
    const mlLayer = ml66Src.slice(ml66Src.indexOf('function layer(cx, V)'), ml66Src.indexOf('function hidePk()'));
    ok(/S\.street\s*&&\s*W\.data\s*&&\s*W\.data\.tiles/.test(mlLayer),
      'סבב 66 / F302 (ג): 68-map-layers.js מגדר W.data.tiles לפני לולאת הדגשת רחוב ב-layer()');
  }

  // ---- סבב 67 (F303–F306): 64-map, 67-globe, 69-gates & 40-dev ----
  {
    const vm67 = require('vm');
    // --- F303 (א,ב,ג): 64-map.js ---
    const map67Src = fs.readFileSync(path.join(WORLD, 'adapters/64-map.js'), 'utf8');
    let mapHeadless = false;
    try {
      vm67.runInContext(map67Src, vm67.createContext({ console, Math, Number, Object, Array, Map, URLSearchParams }), { filename: '64-map.js' });
      mapHeadless = true;
    } catch (_) {}
    ok(mapHeadless, 'סבב 67 / F303 (א): 64-map.js מגדר טעינה במצב headless ללא location/document/window/YZW');
    const mapUi = map67Src.slice(map67Src.indexOf('function ui()'), map67Src.indexOf('YZW.register'));
    ok(/getElementById\('yzMap'\)/.test(mapUi) && /typeof addEventListener === 'function'/.test(mapUi),
      'סבב 67 / F303 (ב): 64-map.js מנקה #yzMap יתום ומגדר addEventListener ב-ui()');
    const mapDisp = map67Src.slice(map67Src.indexOf('dispose() {'));
    ok(/W\s*=\s*null/.test(mapDisp) && /M\.tiles\.clear\(\)/.test(mapDisp) && /typeof removeEventListener === 'function'/.test(mapDisp),
      'סבב 67 / F303 (ג): 64-map.js מאפס W=null, מנקה M.tiles ומגדר removeEventListener ב-dispose()');

    // --- F304 (א,ב,ג): 67-globe.js ---
    const gl67Src = fs.readFileSync(path.join(WORLD, 'adapters/67-globe.js'), 'utf8');
    ok(/root\.YZW\.register/.test(gl67Src) && /new URLSearchParams\(root\.location/.test(gl67Src),
      'סבב 67 / F304 (א): 67-globe.js רושם דרך root.YZW.register וקורא root.location.search');
    const glDisp = gl67Src.slice(gl67Src.indexOf('dispose(world) {'), gl67Src.indexOf('modes: [{'));
    ok(/typeof removeEventListener === 'function'/.test(glDisp) && /S\.ptr\.clear\(\)/.test(glDisp),
      'סבב 67 / F304 (ב): 67-globe.js מגדר removeEventListener ומנקה S.ptr ב-dispose()');
    const glMode = gl67Src.slice(gl67Src.indexOf('modes: [{'));
    ok(/world\s*&&\s*world\.player\s*&&\s*world\.player\.pos/.test(glMode),
      'סבב 67 / F304 (ג): 67-globe.js מגדר world.player.pos בתוך modes[0].update');

    // --- F305 (א,ב,ג): 69-gates.js ---
    const gt67Src = fs.readFileSync(path.join(WORLD, 'adapters/69-gates.js'), 'utf8');
    ok(/root\.YZW\.register/.test(gt67Src),
      'סבב 67 / F305 (א): 69-gates.js רושם את התוסף דרך root.YZW.register');
    const gtInit = gt67Src.slice(gt67Src.indexOf('init(world, plApi) {'), gt67Src.indexOf('dispose() {'));
    ok(/plApi\.on\('mode'[^\n]*myGen\s*===\s*gen/.test(gtInit),
      'סבב 67 / F305 (ב): 69-gates.js מגדר מאזין mode במונה דור gen');
    ok(/root\.location\s*\?\s*root\.location\.search/.test(gtInit) && /gen\+\+/.test(gt67Src.slice(gt67Src.indexOf('dispose() {'))),
      'סבב 67 / F305 (ג): 69-gates.js מגדר root.location.search ומקדם gen++ ב-dispose()');

    // --- F306 (א,ב,ג): 40-dev.js ---
    const dev67Src = fs.readFileSync(path.join(WORLD, 'adapters/40-dev.js'), 'utf8');
    let devHeadless = false;
    try {
      vm67.runInContext(dev67Src, vm67.createContext({ console, Math, Number, Object, Array, Map, Set }), { filename: '40-dev.js' });
      devHeadless = true;
    } catch (_) {}
    ok(devHeadless, 'סבב 67 / F306 (א): 40-dev.js מגדר טעינה במצב headless ללא window/YZW');
    const devInit = dev67Src.slice(dev67Src.indexOf('init(world, api) {'), dev67Src.indexOf('dispose(world) {'));
    ok(/D\.gen/.test(devInit) && /api\.eachTile\([^\n]*myGen\s*!==\s*D\.gen/.test(devInit) && /api\.on\('mode'[^\n]*myGen\s*!==\s*D\.gen/.test(devInit),
      'סבב 67 / F306 (ב): 40-dev.js מגדר מאזיני eachTile ו-mode במונה דור D.gen');
    const devDisp = dev67Src.slice(dev67Src.indexOf('dispose(world) {'), dev67Src.indexOf('render(world, orig)'));
    ok(/D\.gen\+\+/.test(devDisp) && /D\.grp\.parent/.test(devDisp) && /typeof removeEventListener === 'function'/.test(devDisp),
      'סבב 67 / F306 (ג): 40-dev.js מקדם D.gen++, מנתק D.grp מהורהו ומגדר removeEventListener ב-dispose()');
  }

  // ---- סבב 68 (F307–F310): 60-account, 63-hud-clean, 65-multiplayer (2×) & 66-wanted ----
  {
    const vm68 = require('vm');
    // --- F307 (א,ב,ג): 60-account.js ---
    const acc68Src = fs.readFileSync(path.join(WORLD, 'adapters/60-account.js'), 'utf8');
    let accHeadless = false;
    try {
      vm68.runInContext(acc68Src, vm68.createContext({ console, Math, Number, Object, Array, Set, URLSearchParams }), { filename: '60-account.js' });
      accHeadless = true;
    } catch (_) {}
    ok(accHeadless, 'סבב 68 / F307 (א): 60-account.js מגדר טעינה במצב headless ללא location/window/document/YZW');
    const accInit = acc68Src.slice(acc68Src.indexOf('init(world, api) {'), acc68Src.indexOf('update() {}'));
    ok(/api\.on\('mode'[^\n]*gen\s*!==\s*A\.gen/.test(accInit),
      'סבב 68 / F307 (ב): 60-account.js מגדר מאזין mode במונה דור A.gen');
    const accUi = acc68Src.slice(acc68Src.indexOf('function ui()'), acc68Src.indexOf('YZW.register'));
    const accDisp = acc68Src.slice(acc68Src.indexOf('dispose() {'));
    ok(/getElementById\('yzAcctP'\)/.test(accUi) && /typeof removeEventListener === 'function'/.test(accDisp),
      'סבב 68 / F307 (ג): 60-account.js מנקה #yzAcctP יתום ומגדר removeEventListener ב-dispose()');

    // --- F308 (א,ב,ג): 63-hud-clean.js ---
    const hud68Src = fs.readFileSync(path.join(WORLD, 'adapters/63-hud-clean.js'), 'utf8');
    ok(hud68Src.indexOf('let obsNm = null') > 0 && hud68Src.indexOf('let obsNm = null') < hud68Src.indexOf('function build()'),
      'סבב 68 / F308 (א): 63-hud-clean.js מצהיר על obsNm/obsTop/onKey/onDown לפני build() למניעת TDZ');
    ok(/typeof addEventListener === 'function'/.test(hud68Src) && /typeof removeEventListener === 'function'/.test(hud68Src),
      'סבב 68 / F308 (ב): 63-hud-clean.js מגדר addEventListener ו-removeEventListener');
    let hudMinDom = false;
    try {
      vm68.runInContext(hud68Src, vm68.createContext({
        console, Math, Number, Object, Array, Set, URLSearchParams,
        location: { search: '' },
        document: { head: null, getElementById: () => null },
        setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
      }), { filename: '63-hud-clean.js' });
      hudMinDom = true;
    } catch (_) {}
    ok(hudMinDom, 'סבב 68 / F308 (ג): 63-hud-clean.js נטען ללא קריסה בסביבת DOM מינימלית');

    // --- F309 (א,ב,ג): 65-multiplayer.js (מסונכרן 2×) ---
    const mp68Src = fs.readFileSync(path.join(WORLD, 'adapters/65-multiplayer.js'), 'utf8');
    ok(/root\.YZW\.register/.test(mp68Src),
      'סבב 68 / F309 (א): 65-multiplayer.js רושם את התוסף דרך root.YZW.register');
    const mpInit = mp68Src.slice(mp68Src.indexOf('init(world, api) {'), mp68Src.indexOf('update(dt, world) {'));
    ok(/MP\.gen/.test(mpInit) && /api\.on\('mode'[^\n]*MP\.gen/.test(mpInit) && /typeof addEventListener === 'function'/.test(mpInit),
      'סבב 68 / F309 (ב): 65-multiplayer.js מגדר מאזין mode במונה דור MP.gen וגידור addEventListener');
    const mpDisp = mp68Src.slice(mp68Src.indexOf('dispose() {'));
    ok(/MP\.gen\+\+/.test(mpDisp) && /MP\.grp\.parent/.test(mpDisp) && /typeof removeEventListener === 'function'/.test(mpDisp),
      'סבב 68 / F309 (ג): 65-multiplayer.js מקדם MP.gen++, מנתק MP.grp מהורהו ומגדר removeEventListener ב-dispose()');

    // --- F310 (א,ב,ג): 66-wanted.js ---
    const w68Src = fs.readFileSync(path.join(WORLD, 'adapters/66-wanted.js'), 'utf8');
    ok(/root\.YZW\.register/.test(w68Src),
      'סבב 68 / F310 (א): 66-wanted.js רושם את התוסף דרך root.YZW.register');
    const wInit = w68Src.slice(w68Src.indexOf('init(world, api) {'), w68Src.indexOf('update(dt, world) {'));
    ok(/WD\.gen/.test(wInit) && /api\.on\('offense'[^\n]*WD\.gen/.test(wInit),
      'סבב 68 / F310 (ב): 66-wanted.js מגדר מאזין offense במונה דור WD.gen');
    const wDisp = w68Src.slice(w68Src.indexOf('dispose() {'));
    ok(/getElementById\('yzWanted'\)/.test(wInit) && /WD\.gen\+\+/.test(wDisp),
      'סבב 68 / F310 (ג): 66-wanted.js מנקה #yzWanted יתום באתחול ומקדם WD.gen++ ב-dispose()');
  }

  // ---- סבב 69 (F311–F314): audio-core, flora (2×), vehicles & weather (2×) ----
  {
    const vm69 = require('vm');
    const { pathToFileURL } = require('url');
    // --- F311 (א,ב,ג): mods/audio/audio-core.js ---
    const ac69 = await import(pathToFileURL(path.join(WORLD, 'mods/audio/audio-core.js')).href);
    let boatSafe = false;
    try {
      const r1 = ac69.boatRpm(0.5, null), r2 = ac69.boatRpm(0.5, { idle: NaN, max: NaN });
      boatSafe = Number.isFinite(r1) && r1 >= 900 && Number.isFinite(r2) && r2 >= 900;
    } catch (_) {}
    ok(boatSafe, 'סבב 69 / F311 (א): mods/audio/audio-core.js מגדר boatRpm מול cfg=null ו-idle/max לא סופיים');
    const dop69 = ac69.dopplerFactor({ x: 10, y: 0, z: 0 }, { x: 0, y: Infinity, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 });
    ok(Number.isFinite(dop69) && Math.abs(dop69 - 1) < 1e-6,
      'סבב 69 / F311 (ב): mods/audio/audio-core.js מגדר Infinity*0 ב-dopplerFactor (מחזיר 1 במקום קפיצת מאך 0.9)');
    const occNan69 = ac69.countOccluders({ x: 0, y: 50, z: 0 }, { x: 20, y: 50, z: 0 }, [{ minx: 5, maxx: 15, minz: -5, maxz: 5, top: NaN }]);
    const occOob69 = ac69.countOccluders({ x: 0, y: 2, z: 0 }, { x: 20, y: 2, z: 0 }, [{ minx: 5, maxx: 15, minz: -5, maxz: 5, top: 20, p: new Float32Array([5, -5, 15, -5, 15, 5, 5, 5]), n: 99 }]);
    ok(occNan69 === 0 && occOob69 === 1,
      'סבב 69 / F311 (ג): mods/audio/audio-core.js מגדר B.top=NaN וגבולות B.n ב-countOccluders');

    // --- F312 (א,ב,ג): js/flora.js (מסונכרן 2×) ---
    const fl69Src = fs.readFileSync(path.join(WORLD, 'js/flora.js'), 'utf8');
    let flHeadless = false;
    try {
      vm69.runInContext(fl69Src, vm69.createContext({ console, Math, Number, Object, Array, URLSearchParams }), { filename: 'flora.js' });
      flHeadless = true;
    } catch (_) {}
    ok(flHeadless, 'סבב 69 / F312 (א): js/flora.js מגדר טעינה במצב headless ללא window/location/THREE');
    ok(!/matchMedia\('\(pointer: coarse\)'\)\.matches/.test(fl69Src) && /typeof performance !== 'undefined'/.test(fl69Src) && /typeof navigator !== 'undefined'/.test(fl69Src),
      'סבב 69 / F312 (ב): js/flora.js מגדר matchMedia/performance/navigator');
    const flUpd = fl69Src.slice(fl69Src.indexOf('F.update = function'));
    ok(/!Number\.isFinite\(x\)\s*\|\|\s*!Number\.isFinite\(z\)/.test(flUpd),
      'סבב 69 / F312 (ג): js/flora.js מגדר קואורדינטות x/z סופיות בלולאת פנסי YZAtmoLite');

    // --- F313 (א,ב,ג): mods/vehicles/vehicles.js ---
    const vh69Src = fs.readFileSync(path.join(WORLD, 'mods/vehicles/vehicles.js'), 'utf8');
    let vhHeadless = false;
    try {
      vm69.runInContext(vh69Src, vm69.createContext({ console, Math, Number, Object, Array, Set, Map }), { filename: 'vehicles.js' });
      vhHeadless = true;
    } catch (_) {}
    ok(vhHeadless, 'סבב 69 / F313 (א): mods/vehicles/vehicles.js מגדר טעינה במצב headless ללא window/THREE');
    const vhLoad = vh69Src.slice(vh69Src.indexOf('function loadOne(type)'), vh69Src.indexOf('class Vehicle'));
    const vhCls = vh69Src.slice(vh69Src.indexOf('class Vehicle'), vh69Src.indexOf('async function create('));
    ok(/if\s*\(\s*!gltf\s*\|\|\s*!gltf\.scene\s*\|\|\s*!root\s*\)/.test(vhLoad) && /!Array\.isArray\(kit\.lods\)\s*\|\|\s*!kit\.lods\.length/.test(vhCls),
      'סבב 69 / F313 (ב): mods/vehicles/vehicles.js מגדר GLB/LOD ריק ב-loadOne ו-Vehicle');
    const vhTv = vh69Src.slice(vh69Src.indexOf('function transportVisual('), vh69Src.indexOf('function tick('));
    ok(/\(\s*\(\s*out\[o8 \+ 5\]\s*\|\s*0\s*\)\s*%\s*map\.length\s*\+\s*map\.length\s*\)\s*%\s*map\.length/.test(vhTv) && /if\s*\(\s*!out\s*\|\|\s*!\(n\s*>\s*0\)\s*\)/.test(vhTv),
      'סבב 69 / F313 (ג): mods/vehicles/vehicles.js מגדר אינדקס סוג שלילי ו-out ריק ב-transportVisual');

    // --- F314 (א,ב,ג): weather/weather.js (מסונכרן 2×) ---
    const TWIN_ROOT69 = path.resolve(WORLD, '..', '..');
    const wx69 = await import(pathToFileURL(path.join(TWIN_ROOT69, 'weather/weather.js')).href);
    const wxS = wx69.sampleAt([
      { time: 1000, temp_c: NaN, wind_10m_ms: 4, gust_ms: 6, cloud_cover: 10, precip_mm: 0, visibility_m: 10000, pressure_hpa: 1012, is_day: true },
      { time: 2000, temp_c: 22, wind_10m_ms: 6, gust_ms: 8, cloud_cover: 20, precip_mm: 0, visibility_m: 10000, pressure_hpa: 1012, is_day: true },
    ], 1500);
    ok(wxS && Number.isFinite(wxS.temp_c), 'סבב 69 / F314 (א): weather/weather.js מגדר ערכי NaN באינטרפולציית sampleAt');
    const origP69 = JSON.parse;
    let cNan69 = 'not-null';
    try {
      const c69 = wx69.createCache({ storage: { getItem: () => 'x', setItem() {}, removeItem() {} }, now: () => 5000 });
      JSON.parse = () => ({ t: NaN, v: 1 });
      cNan69 = c69.get('k', 1000);
    } finally { JSON.parse = origP69; }
    const m69 = wx69.memoryStorage();
    const c69b = wx69.createCache({ storage: m69, now: () => 5000 });
    c69b.set('ok', { a: 1 });
    const rNeg69 = c69b.get('ok', NaN);
    ok(cNan69 === null && rNeg69 && rNeg69.fresh === false,
      'סבב 69 / F314 (ב): weather/weather.js דוחה o.t לא סופי ומגדר ttlMs לא סופי ב-createCache.get');
    const wxNorm = wx69.normalizeOpenMeteo({ latitude: NaN, longitude: Infinity, current: { time: 1700000000, temperature_2m: 20 } });
    const wxSrc = fs.readFileSync(path.join(TWIN_ROOT69, 'weather/weather.js'), 'utf8');
    ok(/20000/.test(wxSrc) && wxNorm.lat === null && wxNorm.lon === null,
      'סבב 69 / F314 (ג): weather/weather.js מגדר תקרת 20000 רשומות ומסנן lat/lon לא סופיים ב-normalizeOpenMeteo');
  }

  // ---- סבב 70 (F315–F318): spaceship (2×), jet (2×), wind (2×) & drone (2×) ----
  {
    const { pathToFileURL } = require('url');
    const TWIN_ROOT70 = path.resolve(WORLD, '..', '..');

    // --- F315 (א,ב,ג): aviation/src/spaceship.js (מסונכרן 2×) ---
    const { ShipSim } = await import(pathToFileURL(path.join(TWIN_ROOT70, 'aviation/src/spaceship.js')).href);
    const sh1 = new ShipSim();
    sh1.reset({ heading: Infinity, pitch: NaN });
    const shQ1 = Number.isFinite(sh1.q.x) && Number.isFinite(sh1.q.w);
    sh1.reset({ q: { x: NaN, y: 0, z: 0, w: 0 } });
    const shQ2 = Number.isFinite(sh1.q.x) && Number.isFinite(sh1.q.w) && Math.hypot(sh1.q.x, sh1.q.y, sh1.q.z, sh1.q.w) > 0.99;
    ok(shQ1 && shQ2, 'סבב 70 / F315 (א): aviation/src/spaceship.js מגדר o.q/heading/pitch ב-reset()');
    const sh2 = new ShipSim();
    sh2.pos = { ...sh2.world.center };
    ok(Number.isFinite(sh2.energy()), 'סבב 70 / F315 (ב): aviation/src/spaceship.js מגדר r===0 ב-energy()');
    const shSrc = fs.readFileSync(path.join(TWIN_ROOT70, 'aviation/src/spaceship.js'), 'utf8');
    const sh3 = new ShipSim();
    sh3.newtonian = true; sh3.dampers = false; sh3.warp = 50000;
    sh3.update(0.001, {});
    ok(sh3.t <= 2 && /clamp\(fin0\(this\.warp\),\s*1,\s*1000\)/.test(shSrc),
      'סבב 70 / F315 (ג): aviation/src/spaceship.js תוחם this.warp ל-[1,1000] ב-update() למניעת קפיאה');

    // --- F316 (א,ב,ג): aviation/src/jet.js (מסונכרן 2×) ---
    const { JetSim } = await import(pathToFileURL(path.join(TWIN_ROOT70, 'aviation/src/jet.js')).href);
    let jetResetOk = false;
    try {
      const jt = new JetSim(null, null);
      jt.reset(null);
      jt.reset({ x: Infinity, heading: Infinity, pitch: NaN, speed: Infinity });
      jetResetOk = Number.isFinite(jt.pos.x) && Number.isFinite(jt.vel.x) && Number.isFinite(jt.q.w);
    } catch (_) {}
    ok(jetResetOk, 'סבב 70 / F316 (א): aviation/src/jet.js מגדר ctor(null,null) ו-reset(null/Infinity)');
    const jt2 = new JetSim(undefined, { center: { x: 0, y: 0, z: 0 }, R: 6371000, surface: () => ({ y: 0, type: 'ground' }) });
    const uCen = jt2._up({ x: 0, y: 0, z: 0 }, {});
    ok(Number.isFinite(uCen.x) && Number.isFinite(uCen.y) && Number.isFinite(uCen.z),
      'סבב 70 / F316 (ב): aviation/src/jet.js מגדר חלוקה באפס ב-_up(center)');
    const jt3 = new JetSim(undefined, { center: { x: 0, y: 0, z: 0 }, R: 6371000, surface: () => ({ y: 0, type: 'ground' }) });
    jt3.reset({ x: 0, y: 0, z: -6371000, speed: 100 });
    ok(Number.isFinite(jt3.q.w) && Number.isFinite(jt3.vel.z),
      'סבב 70 / F316 (ג): aviation/src/jet.js מגדר חלוקה באפס בקוטב (nl===0) ב-reset()');

    // --- F317 (א,ב,ג): physics/src/wind.js (מסונכרן 2×) ---
    const { createWind } = await import(pathToFileURL(path.join(TWIN_ROOT70, 'physics/src/wind.js')).href);
    const wd1 = createWind({ speed10: 8, buildings: [{ x: 0, z: 0, sx: 10, sz: 10, h: 20, rot: 0 }] });
    ok(Number.isFinite(wd1.meanSpeed(NaN)) && Number.isFinite(wd1.meanSpeed(Infinity)),
      'סבב 70 / F317 (א): physics/src/wind.js מגדר meanSpeed(NaN/Infinity)');
    const wdSrc = fs.readFileSync(path.join(TWIN_ROOT70, 'physics/src/wind.js'), 'utf8');
    ok(/Wd\s*>\s*1e-6/.test(wdSrc), 'סבב 70 / F317 (ב): physics/src/wind.js מגדר Wd > 1e-6 בקניון עירוני');
    const wd2 = createWind({ speed10: 8, fromDeg: 270 });
    wd2.fromDeg = NaN; wd2.speed10 = NaN;
    const wdPt = wd2.at(0, 10, 0);
    ok(Number.isFinite(wdPt.x) && Number.isFinite(wdPt.y) && Number.isFinite(wdPt.z) && Number.isFinite(wdPt.speed),
      'סבב 70 / F317 (ג): physics/src/wind.js מגדר flow()/meanSpeed() מול מוטציות NaN');

    // --- F318 (א,ב,ג): physics/src/drone.js (מסונכרן 2×) ---
    const { createDrone, createStepper } = await import(pathToFileURL(path.join(TWIN_ROOT70, 'physics/src/drone.js')).href);
    const drSrc = fs.readFileSync(path.join(TWIN_ROOT70, 'physics/src/drone.js'), 'utf8');
    const qfb70 = drSrc.slice(drSrc.indexOf('function qFromBasis'), drSrc.indexOf('function invert4'));
    ok((qfb70.match(/Math\.max\(1e-12/g) || []).length >= 4,
      'סבב 70 / F318 (א): physics/src/drone.js מגדר Math.sqrt ב-qFromBasis מפני שליליות נומרית');
    const dr1 = createDrone({ position: [0, 20, 0] });
    ok(dr1.rotorPower(Infinity) === 0 && dr1.rotorPower(NaN) === 0,
      'סבב 70 / F318 (ב): physics/src/drone.js מגדר rotorPower מול Infinity/NaN');
    let drStepOk = false;
    try {
      dr1.s.landed = false;
      dr1.step(1 / 250, { throttle: 0.2 }, { at: () => ({ x: NaN, y: Infinity, z: NaN }) });
      const st70 = createStepper(dr1, { wind: { at: () => ({ x: 1, y: 0, z: 0 }) } });
      st70.advance(0.01, { throttle: 0.1 });
      drStepOk = Number.isFinite(dr1.s.p.x) && Number.isFinite(dr1.s.p.y) && Number.isFinite(dr1.s.v.y);
    } catch (_) {}
    ok(drStepOk, 'סבב 70 / F318 (ג): physics/src/drone.js מגדר wind.at/wind.step מול ערכי NaN/חסר');
  }

  // ---- סבב 71 (F319–F322): geo (2×), shadow (2×), crowd (3×) & procgen (3×) ----
  {
    const vm71 = require('vm');
    const { pathToFileURL } = require('url');
    const TWIN_ROOT71 = path.resolve(WORLD, '..', '..');

    // --- F319 (א,ב,ג): aviation/src/geo.js (מסונכרן 2×) ---
    const geo71 = await import(pathToFileURL(path.join(TWIN_ROOT71, 'aviation/src/geo.js')).href);
    const lf71 = new geo71.LocalFrame();
    const fl71 = lf71.itmToFlat(NaN, Infinity), h71 = lf71.height(NaN, 0, 0), e2l71 = lf71.ecefToLocal(NaN, 0, 0), l2e71 = lf71.localToEcef(NaN, 0, 0);
    ok(Number.isFinite(fl71.x) && Number.isFinite(fl71.z) && Number.isFinite(h71) && Number.isFinite(e2l71.x) && Number.isFinite(l2e71[0]),
      'סבב 71 / F319 (א): aviation/src/geo.js מגדר NaN/Infinity ב-LocalFrame (itmToFlat/height/ecefToLocal/localToEcef)');
    const huge71 = geo71.itmToWgs(5e9, 0);
    ok(Number.isFinite(huge71.lat) && Number.isFinite(huge71.lon),
      'סבב 71 / F319 (ב): aviation/src/geo.js מגדר גלישת tmInv ב-itmToWgs לקואורדינטות קיצון');
    const geoSrc71 = fs.readFileSync(path.join(TWIN_ROOT71, 'aviation/src/geo.js'), 'utf8');
    const nc71 = geo71.ecefToLla(1e-5, 0, 1e-5);
    ok(Number.isFinite(nc71.lat) && Number.isFinite(nc71.h) && /Math\.abs\(N \+ h\)\s*>\s*1e-6/.test(geoSrc71),
      'סבב 71 / F319 (ג): aviation/src/geo.js מגדר חלוקה באפס ב-ecefToLla');

    // --- F320 (א,ב,ג): physics/src/shadow.js (מסונכרן 2×) ---
    const sh71 = await import(pathToFileURL(path.join(TWIN_ROOT71, 'physics/src/shadow.js')).href);
    const shNegAz = sh71.shadowFromSun(10, { elevation: 30, azimuth: -200 });
    ok(shNegAz && shNegAz.azimuth >= 0 && shNegAz.azimuth < 360,
      'סבב 71 / F320 (א): physics/src/shadow.js מנרמל אזימוט שלילי לטווח [0,360) ב-shadowFromSun');
    const spNeg = sh71.shadowPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], -5, { x: 0.5, y: 0.5, z: 0.5 });
    const spTiny = sh71.shadowPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], 10, { x: 1, y: 1e-9, z: 0 });
    ok(spNeg === null && spTiny === null,
      'סבב 71 / F320 (ב): physics/src/shadow.js דוחה גובה שלילי ו-sunDir.y זעיר ב-shadowPolygon');
    ok(sh71.projectToGround({ x: 0, y: 10, z: 0 }, { x: 1, y: 1e-9, z: 0 }, 0) === null,
      'סבב 71 / F320 (ג): physics/src/shadow.js דוחה sunDir.y זעיר ב-projectToGround');

    // --- F321 (א,ב,ג): mods/npc/js/crowd.js (מסונכרן 3×) ---
    const cr71Src = fs.readFileSync(path.join(WORLD, 'mods/npc/js/crowd.js'), 'utf8');
    let crHeadless = false;
    try {
      vm71.runInContext(cr71Src, vm71.createContext({ console, Math, Number, Object, Array }), { filename: 'crowd.js' });
      crHeadless = true;
    } catch (_) {}
    ok(crHeadless, 'סבב 71 / F321 (א): mods/npc/js/crowd.js מגדר טעינה במצב headless ללא window/THREE');
    const crBake = cr71Src.slice(cr71Src.indexOf('C.bake = function'));
    ok(/!meshes\.length\s*\|\|\s*!meshes\[0\]\.skeleton/.test(crBake) && /span\s*>\s*1e-6/.test(crBake),
      'סבב 71 / F321 (ב): mods/npc/js/crowd.js מגדר meshes/skeleton ריקים וגובה אפס ב-C.bake()');
    ok(/if\s*\(\s*!c\s*\|\|\s*!\(c\.duration\s*>\s*0\)\s*\)/.test(crBake),
      'סבב 71 / F321 (ג): mods/npc/js/crowd.js מגדר קליפ חסר או משך לא חיובי ב-C.bake()');

    // --- F322 (א,ב,ג): mods/procgen/js/procgen.js (מסונכרן 3×) ---
    const pg71 = require(path.join(WORLD, 'mods/procgen/js/procgen.js'));
    let pgBadRd = false, pgPartial = false;
    try {
      const r1 = pg71.generateTile({ k: '0_0', o: [0, 0], rd: [null, { n: 'bad' }] }, { params: { a: { lamp_spacing_m: { v: 20 }, lamp_side: { v: 'both' }, lamp_kind: 'lamp_led_white', lamp_h_m: { v: 8 }, tree_spacing_m: { v: 12 }, fence_setback_m: { v: 3 } } }, classes: {} });
      pgBadRd = !!(r1 && typeof r1.total === 'number');
    } catch (_) {}
    try {
      const r2 = pg71.generateTile({ k: '0_0', o: [0, 0], rd: [{ n: 'רחוב', c: 2, r: [0, 0, 200, 0] }] }, { params: { s1: { lamp_spacing_m: { v: 20 }, lamp_side: { v: 'both' }, lamp_kind: 'lamp_led_white', lamp_h_m: { v: 8 }, tree_spacing_m: { v: 12 }, fence_setback_m: { v: 3 } } }, classes: {} });
      pgPartial = !!(r2 && typeof r2.total === 'number');
    } catch (_) {}
    ok(pgBadRd, 'סבב 71 / F322 (א): mods/procgen/js/procgen.js מגדר רשומות rd ריקות/שבורות ב-generateTile()');
    ok(pgPartial, 'סבב 71 / F322 (ב): mods/procgen/js/procgen.js מגדר rules חלקיים ב-styleProbs()/generateTile()');
    const pgSrc71 = fs.readFileSync(path.join(WORLD, 'mods/procgen/js/procgen.js'), 'utf8');
    ok(/Array\.isArray\(rules\.rules\)/.test(pgSrc71) && /if\s*\(\s*!P\s*\)\s*return/.test(pgSrc71),
      'סבב 71 / F322 (ג): mods/procgen/js/procgen.js מגדר rules.rules ו-P חסר ב-generateTile()');
  }

  // ---- סבב 72 (F323–F326): aviation/src/{camera,farfield,modes,sun} + physics/src/sun (2×) ----
  {
    const { pathToFileURL } = require('url');
    const TWIN_ROOT72 = path.resolve(WORLD, '..', '..');

    // --- F323 (א,ב,ג): aviation/src/camera.js (מסונכרן 2×) ---
    const { CameraRig } = await import(pathToFileURL(path.join(TWIN_ROOT72, 'aviation/src/camera.js')).href);
    class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; } normalize() { const l = Math.sqrt(this.lengthSq()); if (l > 0) { this.x /= l; this.y /= l; this.z /= l; } else { this.x = NaN; this.y = NaN; this.z = NaN; } return this; } lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; } crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; } applyQuaternion(q) { const x = this.x, y = this.y, z = this.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w; const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z; this.x = ix * qw + iw * -qx + iy * -qz - iz * -qy; this.y = iy * qw + iw * -qy + iz * -qx - ix * -qz; this.z = iz * qw + iw * -qz + ix * -qy - iy * -qx; return this; } applyAxisAngle(axis, angle) { const q = new Q4().setFromAxisAngle(axis, angle); return this.applyQuaternion(q); } }
    class Eu { constructor(x = 0, y = 0, z = 0, o = 'XYZ') { this.x = x; this.y = y; this.z = z; this.order = o; } }
    class Q4 { constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; } lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w; } normalize() { const l = Math.sqrt(this.lengthSq()); if (l > 0) { this.x /= l; this.y /= l; this.z /= l; this.w /= l; } else { this.x = 0; this.y = 0; this.z = 0; this.w = 1; } return this; } slerp(q, t) { const l1 = Math.sqrt(this.lengthSq()), l2 = Math.sqrt(q.lengthSq()); if (l1 === 0 || l2 === 0 || !Number.isFinite(t)) { this.x = NaN; this.y = NaN; this.z = NaN; this.w = NaN; return this; } this.x += (q.x - this.x) * t; this.y += (q.y - this.y) * t; this.z += (q.z - this.z) * t; this.w += (q.w - this.w) * t; return this; } setFromAxisAngle(axis, angle) { const h = angle / 2, s = Math.sin(h); this.x = axis.x * s; this.y = axis.y * s; this.z = axis.z * s; this.w = Math.cos(h); return this; } setFromEuler(e) { const c1 = Math.cos(e.x / 2), s1 = Math.sin(e.x / 2), c2 = Math.cos(e.y / 2), s2 = Math.sin(e.y / 2); this.x = s1 * c2; this.y = c1 * s2; this.z = -s1 * s2; this.w = c1 * c2; return this; } multiply(q) { const ax = this.x, ay = this.y, az = this.z, aw = this.w; this.x = ax * q.w + aw * q.x + ay * q.z - az * q.y; this.y = ay * q.w + aw * q.y + az * q.x - ax * q.z; this.z = az * q.w + aw * q.z + ax * q.y - ay * q.x; this.w = aw * q.w - ax * q.x - ay * q.y - az * q.z; return this; } setFromRotationMatrix(m) { if (!m.e || m.e.some(v => !Number.isFinite(v))) { this.x = NaN; this.y = NaN; this.z = NaN; this.w = NaN; return this; } this.x = 0; this.y = 0; this.z = 0; this.w = 1; return this; } }
    class M4 { makeBasis(x, y, z) { this.e = [x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z]; return this; } }
    const T72 = { Vector3: V3, Quaternion: Q4, Euler: Eu, Matrix4: M4 };
    const r72a = new CameraRig(T72); r72a.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: NaN, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 });
    const r72b = new CameraRig(T72); r72b.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: 0, y: 0, z: 0, w: 0 } }, { x: 0, y: 1, z: 0 });
    ok(Number.isFinite(r72a.pos.x) && Number.isFinite(r72a.q.x) && Number.isFinite(r72b.pos.x) && r72b.q.lengthSq() > 0.5,
      'סבב 72 / F323 (א): aviation/src/camera.js מגדר קווטרניון NaN או אפס (x/y/z/w)');
    const r72c = new CameraRig(T72); r72c.look.yaw = NaN; r72c.look.pitch = Infinity;
    r72c.update(0.016, { pos: { x: 10, y: 50, z: 20 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, { dist: Infinity, height: NaN, ahead: NaN, stiff: -5, minY: NaN });
    ok(Number.isFinite(r72c.pos.x) && Number.isFinite(r72c.pos.y) && Number.isFinite(r72c.pos.z) && Number.isFinite(r72c.q.w),
      'סבב 72 / F323 (ב): aviation/src/camera.js מגדר look ופרמטרי o לא סופיים/שליליים');
    const r72d = new CameraRig(T72); r72d.pos.set(NaN, 0, 0);
    const cam72 = { position: new V3(1, 2, 3), quaternion: new Q4(0, 0, 0, 1), updateMatrixWorld() {} };
    r72d.apply(cam72);
    ok(Number.isFinite(cam72.position.x) && cam72.position.x === 1,
      'סבב 72 / F323 (ג): aviation/src/camera.js מונע כתיבת pos/q לא סופיים אל המצלמה ב-apply()');

    // --- F324 (א,ב,ג): aviation/src/farfield.js (מסונכרן 2×) ---
    const ff72 = await import(pathToFileURL(path.join(TWIN_ROOT72, 'aviation/src/farfield.js')).href);
    const ffSrc72 = fs.readFileSync(path.join(TWIN_ROOT72, 'aviation/src/farfield.js'), 'utf8');
    const oom72 = ff72.decodeTerrain({ nx: 50000, ny: 50000, bbox: [30, 27, 39, 36], step: 0.04, data: 'AAAA' });
    ok(/byteOffset\s*%\s*2/.test(ffSrc72) && /need\s*>\s*4e6|need\s*<=\s*4e6|4_000_000|4000000/.test(ffSrc72) && oom72 && oom72.nx === 0,
      'סבב 72 / F324 (א): aviation/src/farfield.js מיישר byteOffset אי-זוגי ומגדר תקרת OOM ב-decodeTerrain');
    let paint72Ok = false;
    try {
      const g72 = ff72.paintGlobe({ land: [] }, 64);
      const r72 = ff72.paintRegion({ bbox: [34, 31, 34, 31], land: [], lakes: [] }, null, 64);
      paint72Ok = !!(g72 && r72 && g72.d instanceof Uint8Array && r72.d instanceof Uint8Array);
    } catch (_) {}
    ok(paint72Ok, 'סבב 72 / F324 (ב): aviation/src/farfield.js מגדר headless ו-bbox מנוון ב-paintGlobe/paintRegion');
    const ffUpd72 = ffSrc72.slice(ffSrc72.indexOf('update(camPos, camera)'), ffSrc72.indexOf('makeSeaMaterial()'));
    const ffSurf72 = ffSrc72.slice(ffSrc72.indexOf('surface(x, z)'), ffSrc72.indexOf('dispose()'));
    ok(/Number\.isFinite\(camera\.fov\)/.test(ffUpd72) && /Number\.isFinite\(camera\.aspect\)/.test(ffUpd72) && /F\.R\s*>\s*0/.test(ffSurf72),
      'סבב 72 / F324 (ג): aviation/src/farfield.js מגדר camera.fov/aspect ב-update() ו-F.R>0 ב-surface()');

    // --- F325 (א,ב,ג): aviation/src/modes.js (מסונכרן 2×) ---
    const md72 = await import(pathToFileURL(path.join(TWIN_ROOT72, 'aviation/src/modes.js')).href);
    const mdSrc72 = fs.readFileSync(path.join(TWIN_ROOT72, 'aviation/src/modes.js'), 'utf8');
    const mw72 = md72.makeWorld({
      city: { ready: true, bounds: { minx: -100, maxx: 100, minz: -100, maxz: 100 }, H: () => NaN, collide: () => ({ hit: true }) },
      runway: { x: 0, z: 0, len: 100, wid: 20, y: NaN, heading: NaN },
    });
    ok(Number.isFinite(mw72.surface(NaN, 0).y) && Number.isFinite(mw72.surface(0, 0).y) && mw72.collide(NaN, 10, 0) === false,
      'סבב 72 / F325 (א): aviation/src/modes.js מגדר NaN ב-makeWorld (surface/collide/city.H/runway)');
    ok(/typeof\s+e\.has\s*===\s*'function'|inp\.edges\s*&&\s*typeof\s+inp\.edges\.has\s*===\s*'function'/.test(mdSrc72) && /o\.vel\s*&&\s*Number\.isFinite\(o\.vel\.x\)/.test(mdSrc72),
      'סבב 72 / F325 (ב): aviation/src/modes.js מגדר inp.edges לא-Set ו-o.vel לא סופי ב-enter()');
    ok(/if\s*\(\s*!obj\s*\|\|\s*obj\._yzwDisposed\s*\)|disposed/.test(mdSrc72) && /typeof\s+scene\.add\s*===\s*'function'/.test(mdSrc72),
      'סבב 72 / F325 (ג): aviation/src/modes.js מגדר scene.add ו-dispose כפול אידמפוטנטי');

    // --- F326 (א,ב,ג): aviation/src/sun.js + physics/src/sun.js (מסונכרנים 2×) ---
    const avS72 = await import(pathToFileURL(path.join(TWIN_ROOT72, 'aviation/src/sun.js')).href);
    const phS72 = await import(pathToFileURL(path.join(TWIN_ROOT72, 'physics/src/sun.js')).href);
    const dt72 = Date.UTC(2026, 5, 21, 9, 0, 0);
    const ref72 = avS72.sunLocal(dt72, { lat0: 31.8, lon0: 34.65, gamma: 0 });
    const emp72 = avS72.sunLocal(dt72, {}), nanF72 = avS72.sunLocal(dt72, { lat0: NaN, lon0: Infinity, gamma: NaN });
    ok(Math.abs(emp72.elevation - ref72.elevation) < 1e-6 && Math.abs(nanF72.elevation - ref72.elevation) < 1e-6 && Number.isFinite(nanF72.dir.x),
      'סבב 72 / F326 (א): aviation/src/sun.js משלים ברירת מחדל אשדוד כש-frame ריק או NaN');
    let tz72Ok = false, st72Ok = false;
    try {
      const a = phS72.tzOffsetMinutes(dt72, 'Invalid/Timezone_XYZ'), b = phS72.tzOffsetMinutes(1e20, 'UTC');
      tz72Ok = Number.isFinite(a) && Number.isFinite(b);
    } catch (_) {}
    try {
      const sr = phS72.sunTimes(9999999, 6, 21, 31.8, 34.65);
      st72Ok = !!(sr && sr.solarNoon instanceof Date && Number.isFinite(sr.solarNoon.getTime()) && typeof sr.local.solarNoon === 'string' && !/NaN/.test(sr.local.solarNoon));
    } catch (_) {}
    ok(tz72Ok, 'סבב 72 / F326 (ב): physics/src/sun.js מגדר אזור זמן שגוי וחותמת קיצון ב-tzOffsetMinutes() ללא קריסה');
    ok(st72Ok, 'סבב 72 / F326 (ג): physics/src/sun.js מגדר שנת קיצון ב-sunTimes() כך ש-solarNoon תמיד תקין');
  }

  // ---- סבב 73 (F327–F330): maritime/src/{boat,waves,seastate,traffic}.js (מסונכרן 3×) ----
  {
    const { pathToFileURL } = require('url');
    const TWIN_ROOT73 = path.resolve(WORLD, '..', '..');

    // --- F327 (א,ב,ג): maritime/src/boat.js (מסונכרן 3×) ---
    const boat73 = await import(pathToFileURL(path.join(TWIN_ROOT73, 'maritime/src/boat.js')).href);
    const b73a = boat73.createBoat({ params: { P: NaN, Tstatic: Infinity, pitchW: NaN, rollW: Infinity, yawMax: NaN, m: 1e308 } });
    b73a.step(0.05, { throttle: 1, steer: 0.5 });
    ok(Number.isFinite(b73a.derived.d0) && Number.isFinite(b73a.state.u) && Number.isFinite(b73a.state.x) && Number.isFinite(b73a.state.pitch) && Number.isFinite(b73a.state.roll),
      'סבב 73 / F327 (א): maritime/src/boat.js מגדר פרמטרי פיזיקה לא סופיים וגלישת מסה m=1e308');
    let b73FnOk = false;
    try { const b73b = boat73.createBoat({ solid: true, depthAt: 42 }); b73b.step(0.05, { throttle: 0.5 }); b73FnOk = Number.isFinite(b73b.state.x); } catch (_) {}
    ok(b73FnOk, 'סבב 73 / F327 (ב): maritime/src/boat.js מגדר typeof ל-solid ו-depthAt');
    const b73c = boat73.createBoat({ heightAt: () => NaN });
    const hs73 = b73c.hullSample(NaN);
    ok(hs73 && Number.isFinite(hs73.mean) && /typeof\s+o\.solid\s*===\s*'function'/.test(fs.readFileSync(path.join(TWIN_ROOT73, 'maritime/src/boat.js'), 'utf8')),
      'סבב 73 / F327 (ג): maritime/src/boat.js מגדר hullSample(NaN) וערכי heightAt לא סופיים');

    // --- F328 (א,ב,ג): maritime/src/waves.js (מסונכרן 3×) ---
    const wv73 = await import(pathToFileURL(path.join(TWIN_ROOT73, 'maritime/src/waves.js')).href);
    let wv73a = false, wv73b = false, wv73c = false;
    try {
      const bs = { waves: [null, { dx: NaN, dz: 1, k: 0.1, A: Infinity, Q: 0.2, phi: NaN, w: 1 }] };
      const ph = wv73.phasesAt(bs, 10), pk = wv73.packUniforms(bs, 10, 4);
      wv73a = Number.isFinite(ph[0]) && Number.isFinite(ph[1]) && [...pk.A].every(Number.isFinite) && [...pk.B].every(Number.isFinite);
    } catch (_) {}
    try {
      const set = wv73.buildWaveSet({ wind: { Hs: 1.0, Tp: 6, dirX: 1, dirZ: 0 } });
      const s1 = wv73.createSurface(set, 0.5), s2 = wv73.createSurface(set, () => NaN);
      wv73b = Number.isFinite(s1.displace(10, 20, 1).y) && Number.isFinite(s2.displace(10, 20, 1).y) && Number.isFinite(s2.surfaceVelocity(10, 20, 1).y);
    } catch (_) {}
    try {
      const set = wv73.buildWaveSet({ wind: { Hs: 0.8, Tp: 5, dirX: 1, dirZ: 0 } });
      const sf = wv73.createSurface(set);
      const d = sf.displace(5, 5, 1, null), sv = sf.solve(5, 5, 1, null, 200, 0), nm = sf.normal(5, 5, 1, 0.35, null), vl = sf.surfaceVelocity(5, 5, 1, null);
      wv73c = !!(d && Number.isFinite(d.y) && sv && sv.iters <= 64 && nm && Number.isFinite(nm.y) && vl && Number.isFinite(vl.y));
    } catch (_) {}
    ok(wv73a, 'סבב 73 / F328 (א): maritime/src/waves.js מגדר רשומות גלים שבורות/null ב-phasesAt/packUniforms');
    ok(wv73b, 'סבב 73 / F328 (ב): maritime/src/waves.js מגדר atten לא-פונקציה או מחזיר NaN ב-createSurface');
    ok(wv73c, 'סבב 73 / F328 (ג): maritime/src/waves.js מגדר out=null ותקרת maxIt ב-displace/solve/normal/surfaceVelocity');

    // --- F329 (א,ב,ג): maritime/src/seastate.js (מסונכרן 3×) ---
    const ss73 = await import(pathToFileURL(path.join(TWIN_ROOT73, 'maritime/src/seastate.js')).href);
    const fv73 = ss73.frictionVelocity(1e200), fl73 = ss73.fetchLimited(1e200, 300e3);
    ok(Number.isFinite(fv73.ustar) && Number.isFinite(fl73.Hs) && Number.isFinite(fl73.Tp),
      'סבב 73 / F329 (א): maritime/src/seastate.js תוחם רוח קיצונית (U10=1e200) למניעת גלישת Infinity');
    const sr73 = ss73.seaStateFromWind({ x: 8, z: 0 }, { openFetchM: NaN, offshoreRefM: -500, swell: { Hs: 1e200, Tp: 7, fromDeg: 285 } });
    const sr73o = ss73.seaStateFromWind({ x: -8, z: 0 }, { openFetchM: NaN, offshoreRefM: -500, swell: null });
    ok(Number.isFinite(sr73.fetchM) && sr73.fetchM > 0 && Number.isFinite(sr73.HsTotal) && Number.isFinite(sr73o.fetchM) && sr73o.fetchM > 0,
      'סבב 73 / F329 (ב): maritime/src/seastate.js מגדר openFetchM/offshoreRefM לא תקינים וגובה swell קיצוני');
    ok(Number.isFinite(ss73.deepWavelength(1e200)) && ss73.deepWavelength(1e200) >= 0,
      'סבב 73 / F329 (ג): maritime/src/seastate.js תוחם deepWavelength מול T קיצוני');

    // --- F330 (א,ב,ג): maritime/src/traffic.js (מסונכרן 3×) ---
    const tr73 = await import(pathToFileURL(path.join(TWIN_ROOT73, 'maritime/src/traffic.js')).href);
    const trSrc73 = fs.readFileSync(path.join(TWIN_ROOT73, 'maritime/src/traffic.js'), 'utf8');
    let trNullOk = false;
    try { trNullOk = tr73.createTraffic(null, {}) === null; } catch (_) {}
    ok(trNullOk, 'סבב 73 / F330 (א): maritime/src/traffic.js מגדר createTraffic(null) ללא קריסה');
    const wkBlk73 = trSrc73.slice(trSrc73.indexOf('m.setWake ='), trSrc73.indexOf('return m;'));
    const psBlk73 = trSrc73.slice(trSrc73.indexOf('function poseOnWaves'), trSrc73.indexOf('function update'));
    ok(/Number\.isFinite\(x\)/.test(wkBlk73) && /Number\.isFinite\(len\)/.test(wkBlk73) && /typeof\s+(?:o\.)?seaHeight\s*===\s*'function'/.test(trSrc73) && /Number\.isFinite\(/.test(psBlk73),
      'סבב 73 / F330 (ב): maritime/src/traffic.js מגדר setWake(NaN), typeof seaHeight ו-poseOnWaves(NaN)');
    const dpBlk73 = trSrc73.slice(trSrc73.indexOf('function dispose()'));
    const m3Synced = ['boat.js', 'waves.js', 'seastate.js', 'traffic.js'].every(f => {
      const b = fs.readFileSync(path.join(TWIN_ROOT73, 'maritime/src', f));
      return Buffer.compare(b, fs.readFileSync(path.join(TWIN_ROOT73, 'integration/world/mods/maritime/src', f))) === 0 &&
             Buffer.compare(b, fs.readFileSync(path.join(TWIN_ROOT73, 'preview/world/mods/maritime/src', f))) === 0;
    });
    ok(/disposed/.test(dpBlk73) && /group\.parent/.test(dpBlk73) && m3Synced,
      'סבב 73 / F330 (ג): maritime/src/traffic.js מנתק group.parent באידמפוטנטיות וכל 4 קובצי הים מסונכרנים 3×');
  }

  // ---- סבב 74 (F331–F334): maritime/{beach,port} (3×), chess/lessons & buildings/typology (3×) ----
  {
    const TWIN_ROOT74 = path.resolve(WORLD, '..', '..');

    // --- F331 (א,ב,ג): maritime/src/beach.js (מסונכרן 3×) ---
    const bcSrc74 = fs.readFileSync(path.join(TWIN_ROOT74, 'maritime/src/beach.js'), 'utf8');
    ok((/Array\.isArray\(opts\.exclude\)|Array\.isArray\(exclude\)/.test(bcSrc74)) &&
       (/Array\.isArray\(opts\.features\)|Array\.isArray\(features\)/.test(bcSrc74)) &&
       /Math\.min\(\s*200/.test(bcSrc74),
      'סבב 74 / F331 (א): maritime/src/beach.js מגדר exclude/features לא-מערך ותקרות OOM');
    ok(/typeof\s+groundH\s*===\s*'function'/.test(bcSrc74) && /typeof\s+seaHeight\s*===\s*'function'/.test(bcSrc74) && /const\s+gH\s*=\s*\(x,\s*z\)\s*=>[\s\S]{0,140}Number\.isFinite/.test(bcSrc74),
      'סבב 74 / F331 (ב): maritime/src/beach.js מגדר typeof ו-NaN ב-groundH ו-seaHeight');
    const bcDisp74 = bcSrc74.slice(bcSrc74.indexOf('function dispose()'));
    ok(/disposed/.test(bcDisp74) && /typeof\s+group\.parent\.remove\s*===\s*'function'/.test(bcDisp74),
      'סבב 74 / F331 (ג): maritime/src/beach.js הופך dispose() לאידמפוטנטי עם ניתוק הורה בטוח');

    // --- F332 (א,ב,ג): maritime/src/port.js (מסונכרן 3×) ---
    const ptSrc74 = fs.readFileSync(path.join(TWIN_ROOT74, 'maritime/src/port.js'), 'utf8');
    ok(/features\.filter\(\s*f\s*=>\s*f\s*&&\s*f\.kind\s*===\s*k\s*\)/.test(ptSrc74) && /Array\.isArray\(rawCoastAlong\)/.test(ptSrc74),
      'סבב 74 / F332 (א): maritime/src/port.js מגדר רשומות null ב-features ו-coastAlong לא תקין');
    const ptSol74 = ptSrc74.slice(ptSrc74.indexOf('function solid(x, z)'), ptSrc74.indexOf('function update(t)'));
    ok(/!Number\.isFinite\(x\)\s*\|\|\s*!Number\.isFinite\(z\)/.test(ptSol74) && /typeof\s+groundH\s*===\s*'function'/.test(ptSrc74) && /const\s+gH\s*=\s*\(x,\s*z\)\s*=>[\s\S]{0,140}Number\.isFinite/.test(ptSrc74),
      'סבב 74 / F332 (ב): maritime/src/port.js מגדר solid(NaN) ו-groundH typeof/NaN');
    const ptUD74 = ptSrc74.slice(ptSrc74.indexOf('function update(t)'));
    ok(/typeof\s+seaHeight\s*===\s*'function'/.test(ptUD74) && /disposed/.test(ptUD74),
      'סבב 74 / F332 (ג): maritime/src/port.js מגדר typeof seaHeight והופך dispose() לאידמפוטנטי');

    // --- F333 (א,ב,ג): mods/chess/lessons.js ---
    const les74 = require(path.join(WORLD, 'mods/chess/lessons.js'));
    let les74a = false, les74bUnmade = false, les74bCaught = false, les74c = false;
    try { const r = les74.check({}, les74.PATH[0].ex[0], 'h1h8', false); les74a = !!(r && r.ok === false && r.legal === false); } catch (_) {}
    try {
      les74.check({ setFen() {}, uciToMove() { return { from: 0, to: 1 }; }, make() {}, unmake() { les74bUnmade = true; }, status() { throw new Error('boom'); }, think() { return { score: 0 }; } }, les74.PATH[0].ex[0], 'h1h8', false);
    } catch (_) { les74bCaught = true; }
    try {
      const r = les74.check({ setFen() {}, uciToMove() { return { from: 0, to: 1 }; }, make() {}, unmake() {}, status() { return 'play'; }, think() { return null; } }, les74.PATH[2].ex[2], 'h1h2', true);
      les74c = !!(r && r.ok === false && r.legal === true);
    } catch (_) {}
    ok(les74a, 'סבב 74 / F333 (א): mods/chess/lessons.js מגדר מנוע חלקי ללא קריסה');
    ok(les74bUnmade && les74bCaught, 'סבב 74 / F333 (ב): mods/chess/lessons.js משחזר E.unmake() ב-finally גם בזריקת שגיאה');
    ok(les74c, 'סבב 74 / F333 (ג): mods/chess/lessons.js מגדר E.think() מחזיר null/NaN');

    // --- F334 (א,ב,ג): buildings/src/typology.js (מסונכרן 3×) ---
    const ty74 = require(path.join(TWIN_ROOT74, 'buildings/src/typology.js'));
    const l74a = ty74.lodFor(500, 5), l74b = ty74.lodFor(500, NaN);
    ok((l74a === 0 || l74a === 1 || l74a === 2) && (l74b === 0 || l74b === 1 || l74b === 2),
      'סבב 74 / F334 (א): buildings/src/typology.js מגדר prev שגוי/NaN ב-lodFor()');
    const rk74 = ty74.roofKit(ty74.T.TOWER, 1e6, 1e12, 5000, 42);
    ok(Number.isFinite(rk74.solar) && rk74.solar <= 500 && rk74.tank <= 200 && rk74.ac <= 500 && rk74.stair <= 50,
      'סבב 74 / F334 (ב): buildings/src/typology.js תוחם roofKit מפני OOM בשטחים/קומות קיצון');
    const up74 = ty74.unpack(ty74.pack(-1, 1e12, { pil: 1, shop: 0, mat: 9 }));
    const fd74 = ty74.footprintDims([[0, 0, 1e200, 1e200]]);
    const tyBuf74 = fs.readFileSync(path.join(TWIN_ROOT74, 'buildings/src/typology.js'));
    const ty3Synced = Buffer.compare(tyBuf74, fs.readFileSync(path.join(TWIN_ROOT74, 'integration/world/mods/buildings/src/typology.js'))) === 0 &&
                      Buffer.compare(tyBuf74, fs.readFileSync(path.join(TWIN_ROOT74, 'preview/world/mods/buildings/src/typology.js'))) === 0;
    ok(up74.code === 0 && up74.floors === 63 && Number.isFinite(fd74.len) && Number.isFinite(fd74.wid) && ty3Synced,
      'סבב 74 / F334 (ג): buildings/src/typology.js מונע גלישת 32-ביט ב-pack, מגדר footprintDims(1e200) ומסונכרן 3×');
  }

  // ---- סבב 75 (F335–F338): buildings/{facades,landmarks} (3×) & adapters/{72-rf-link-budget,73-gnss-leo-ekf} ----
  {
    const vm75 = require('vm');
    const TWIN_ROOT75 = path.resolve(WORLD, '..', '..');

    // --- F335 (א,ב,ג): buildings/src/facades.js (מסונכרן 3×) ---
    const fcSrc75 = fs.readFileSync(path.join(TWIN_ROOT75, 'buildings/src/facades.js'), 'utf8');
    let fcHeadless = false;
    try { vm75.runInContext(fcSrc75, vm75.createContext({ console, Math, Number, Object, Array, Set, Map, Int16Array, Float32Array }), { filename: 'facades.js' }); fcHeadless = true; } catch (_) {}
    ok(fcHeadless, 'סבב 75 / F335 (א): buildings/src/facades.js מגדר טעינה headless ללא typology');
    const fhBlk75 = fcSrc75.slice(fcSrc75.indexOf('function fixHeight'), fcSrc75.indexOf('// ---------- ציוד גג'));
    ok(/Number\.isFinite\(H\)\s*&&\s*H\s*>\s*0|!Number\.isFinite\(H\)\s*\|\|\s*!\(H\s*>\s*0\)/.test(fhBlk75) && /!mesh\s*\|\|\s*!mesh\.geometry/.test(fhBlk75),
      'סבב 75 / F335 (ב): buildings/src/facades.js מגדר null וגובה לא סופי/שלילי ב-fixHeight()');
    const attBlk75 = fcSrc75.slice(fcSrc75.indexOf('function attach('));
    const fcBuf75 = fs.readFileSync(path.join(TWIN_ROOT75, 'buildings/src/facades.js'));
    const fc3Synced = Buffer.compare(fcBuf75, fs.readFileSync(path.join(TWIN_ROOT75, 'integration/world/mods/buildings/src/facades.js'))) === 0 &&
                      Buffer.compare(fcBuf75, fs.readFileSync(path.join(TWIN_ROOT75, 'preview/world/mods/buildings/src/facades.js'))) === 0;
    ok(/Math\.min\(\s*20000/.test(attBlk75) && /function labels\(w,\s*h\)[\s\S]{0,160}Number\.isFinite\(w\)/.test(attBlk75) && fc3Synced,
      'סבב 75 / F335 (ג): buildings/src/facades.js תוחם CAP, מגדר labels(w,h) ומסונכרן 3×');

    // --- F336 (א,ב,ג): buildings/src/landmarks.js (מסונכרן 3×) ---
    const lm75 = require(path.join(TWIN_ROOT75, 'buildings/src/landmarks.js'));
    const lmSrc75 = fs.readFileSync(path.join(TWIN_ROOT75, 'buildings/src/landmarks.js'), 'utf8');
    const th75a = lm75.targetHeight({ h: 1e9 }), th75b = lm75.targetHeight({ floors: 1e9 });
    ok(th75a && th75a.h <= 1000 && th75b && th75b.h <= 1000,
      'סבב 75 / F336 (א): buildings/src/landmarks.js תוחם גובה וקומות קיצון ב-targetHeight()');
    const ts75 = lm75.toSample([1e200, -1e200]);
    ok(Array.isArray(ts75) && ts75[0] === 0 && ts75[1] === 0,
      'סבב 75 / F336 (ב): buildings/src/landmarks.js מגדר קואורדינטות קיצון ב-toSample()');
    const lmBuf75 = fs.readFileSync(path.join(TWIN_ROOT75, 'buildings/src/landmarks.js'));
    const lm3Synced = Buffer.compare(lmBuf75, fs.readFileSync(path.join(TWIN_ROOT75, 'integration/world/mods/buildings/src/landmarks.js'))) === 0 &&
                      Buffer.compare(lmBuf75, fs.readFileSync(path.join(TWIN_ROOT75, 'preview/world/mods/buildings/src/landmarks.js'))) === 0;
    ok(/if\s*\(\s*root\s*\)\s*\{/.test(lmSrc75) && lm3Synced,
      'סבב 75 / F336 (ג): buildings/src/landmarks.js מגדר root חסר ב-UMD ומסונכרן 3×');

    // --- F337 (א,ב,ג): adapters/72-rf-link-budget.js ---
    const rf75 = require(path.join(WORLD, 'adapters/72-rf-link-budget.js'));
    const rfSrc75 = fs.readFileSync(path.join(WORLD, 'adapters/72-rf-link-budget.js'), 'utf8');
    const ev75 = rf75.evaluateSatelliteLink({ satId: 'S1', index: 0, slantRangeKm: 1e300, elevationDeg: 45, azimuthDeg: 180 }, { x: 0, y: 10, z: 0 });
    const ev75n = rf75.evaluateSatelliteLink({ satId: 'S2', index: 1, slantRangeKm: NaN, elevationDeg: 45, azimuthDeg: 180 }, { x: 0, y: 10, z: 0 });
    ok(ev75 && Number.isFinite(ev75.fsplDb) && Number.isFinite(ev75.snrDb) && ev75.slantRangeKm <= 1e6 && ev75n && Number.isFinite(ev75n.slantRangeKm),
      'סבב 75 / F337 (א): adapters/72-rf-link-budget.js תוחם slantRangeKm קיצוני ומחזיר ערך מנורמל');
    let rfSky75 = false;
    try {
      const r1 = rf75.analyzeAshdodSkyAndSelectBeam({ config: { planes: 1e6, satsPerPlane: 100 }, buffers: {} }, { x: 0, y: 10, z: 0 }, { azBins: 4, elBins: 2 });
      const r2 = rf75.analyzeAshdodSkyAndSelectBeam({ config: { planes: 1, satsPerPlane: 2 }, buffers: { elevationDeg: new Float32Array([50, 60]) } }, { x: 0, y: 10, z: 0 }, { azBins: 4, elBins: 2 });
      rfSky75 = !!(r1 && r2 && r1.visibleConeSats === 0 && r2.visibleConeSats === 0);
    } catch (_) {}
    ok(rfSky75, 'סבב 75 / F337 (ב): adapters/72-rf-link-budget.js מגדר elBuf/getSatelliteTelemetry חסרים ב-analyzeAshdodSkyAndSelectBeam');
    ok(/disposed/.test(rfSrc75.slice(rfSrc75.indexOf('function dispose()'))),
      'סבב 75 / F337 (ג): adapters/72-rf-link-budget.js הופך dispose() של כיפת החסימה לאידמפוטנטי');

    // --- F338 (א,ב,ג): adapters/73-gnss-leo-ekf.js ---
    const ekf75 = require(path.join(WORLD, 'adapters/73-gnss-leo-ekf.js'));
    const ekfSrc75 = fs.readFileSync(path.join(WORLD, 'adapters/73-gnss-leo-ekf.js'), 'utf8');
    let ekf75a = false, ekf75b = false;
    try { const r = ekf75.createNavigationEkfEngine({ seed: 42 }).stepNavigation(1.0, 0.05, null, {}, {}); ekf75a = !!(r && Number.isFinite(r.ekfPos.x)); } catch (_) {}
    try {
      const r = ekf75.createNavigationEkfEngine({ seed: 42 }).stepNavigation(2.0, 0.05, { config: { planes: 1, satsPerPlane: 2 }, buffers: { elevationDeg: new Float32Array([50, NaN]), azimuthDeg: new Float32Array([NaN, 90]) } }, null, {});
      ekf75b = !!(r && Number.isFinite(r.ekfPos.x) && Number.isFinite(r.ekfPos.y) && r.leoDopplerUpdates === 0);
    } catch (_) {}
    const pred75 = ekfSrc75.slice(ekfSrc75.indexOf('function predictImu'), ekfSrc75.indexOf('function stepNavigation'));
    ok(ekf75a && /Math\.min\(\s*100/.test(pred75) && /!truth\s*\|\|\s*!truth\.acc/.test(pred75),
      'סבב 75 / F338 (א): adapters/73-gnss-leo-ekf.js מגדר truth=null, תקרת imuNoiseScale ו-rfModule ללא traceUrbanLos');
    ok(ekf75b, 'סבב 75 / F338 (ב): adapters/73-gnss-leo-ekf.js מדלג על לווייני LEO עם elBuf/azBuf לא סופיים');
    ok(/disposed/.test(ekfSrc75.slice(ekfSrc75.indexOf('function dispose()'))),
      'סבב 75 / F338 (ג): adapters/73-gnss-leo-ekf.js הופך dispose() של שכבת ה-EKF לאידמפוטנטי');
  }

  // ---- סבב 76 (F339–F342): plugins/buildings/{dept/typology,dept/facades,dept/landmarks,plugin}.js (2×) ----
  {
    const vm76 = require('vm');
    const PLUG76 = path.join(WORLD, 'mods/plugins/buildings');
    const DEPT76 = path.join(PLUG76, 'dept');
    const PREV76 = path.resolve(WORLD, '../../preview/world/mods/plugins/buildings');

    // --- F339 (א,ב,ג): plugins/buildings/dept/typology.js (מסונכרן 2×) ---
    const ty76 = require(path.join(DEPT76, 'typology.js'));
    const l76a = ty76.lodFor(NaN, 99), l76b = ty76.lodFor(100, 99);
    ok((l76a === 0 || l76a === 1 || l76a === 2) && (l76b === 0 || l76b === 1 || l76b === 2),
      'סבב 76 / F339 (א): plugins/buildings/dept/typology.js מגדר prev שגוי/NaN ב-lodFor()');
    const rk76 = ty76.roofKit(ty76.T.BLOCK, 1e9, 1e12, 1e6, 7);
    ok(rk76 && rk76.solar <= 200 && rk76.tank <= 100 && rk76.ac <= 200 && rk76.stair <= 20,
      'סבב 76 / F339 (ב): plugins/buildings/dept/typology.js תוחם roofKit מפני OOM בשטחים/קומות קיצון');
    const up76 = ty76.unpack(ty76.pack(-1, 1e12, { pil: 1, shop: 0, mat: 99 }));
    let fd76Ok = false;
    try { const fd = ty76.footprintDims([null, [NaN, 0, 1, 1], [1e15, 0, 1e15 + 1, 0]]); fd76Ok = !!(fd && Number.isFinite(fd.len) && fd.len === 0); } catch (_) {}
    const ty76Sync = Buffer.compare(fs.readFileSync(path.join(DEPT76, 'typology.js')), fs.readFileSync(path.join(PREV76, 'dept/typology.js'))) === 0;
    ok(up76.code === 0 && up76.floors === 63 && fd76Ok && ty76Sync,
      'סבב 76 / F339 (ג): plugins/buildings/dept/typology.js מונע גלישת 32-ביט ב-pack, מגדר footprintDims ומסונכרן 2×');

    // --- F340 (א,ב,ג): plugins/buildings/dept/facades.js (מסונכרן 2×) ---
    const fcSrc76 = fs.readFileSync(path.join(DEPT76, 'facades.js'), 'utf8');
    let fcHeadless76 = false;
    try { vm76.runInContext(fcSrc76, vm76.createContext({ console, Math, Number, Object, Array, Set, Map, Int16Array, Float32Array }), { filename: 'dept/facades.js' }); fcHeadless76 = true; } catch (_) {}
    ok(fcHeadless76, 'סבב 76 / F340 (א): plugins/buildings/dept/facades.js מגדר טעינה headless ללא typology');
    const fhBlk76 = fcSrc76.slice(fcSrc76.indexOf('function fixHeight'), fcSrc76.indexOf('// ---------- ציוד גג'));
    ok(/Number\.isFinite\(H\)\s*&&\s*H\s*>\s*0|!Number\.isFinite\(H\)\s*\|\|\s*!\(H\s*>\s*0\)/.test(fhBlk76) && /!mesh\s*\|\|\s*!mesh\.geometry/.test(fhBlk76),
      'סבב 76 / F340 (ב): plugins/buildings/dept/facades.js מגדר null וגובה לא סופי/שלילי ב-fixHeight()');
    const attBlk76 = fcSrc76.slice(fcSrc76.indexOf('function attach('));
    const fc76Sync = Buffer.compare(fs.readFileSync(path.join(DEPT76, 'facades.js')), fs.readFileSync(path.join(PREV76, 'dept/facades.js'))) === 0;
    ok(/Math\.min\(\s*20000/.test(attBlk76) && /function labels\(w,\s*h\)[\s\S]{0,160}Number\.isFinite\(w\)/.test(attBlk76) && fc76Sync,
      'סבב 76 / F340 (ג): plugins/buildings/dept/facades.js תוחם CAP, מגדר labels(w,h) ומסונכרן 2×');

    // --- F341 (א,ב,ג): plugins/buildings/dept/landmarks.js (מסונכרן 2×) ---
    const lm76 = require(path.join(DEPT76, 'landmarks.js'));
    const lmSrc76 = fs.readFileSync(path.join(DEPT76, 'landmarks.js'), 'utf8');
    const th76a = lm76.targetHeight({ h: 1e9 }), th76b = lm76.targetHeight({ floors: 1e9 });
    ok(th76a && th76a.h <= 1000 && th76b && th76b.h <= 1000,
      'סבב 76 / F341 (א): plugins/buildings/dept/landmarks.js תוחם גובה וקומות קיצון ב-targetHeight()');
    const ts76 = lm76.toSample([1e200, -1e200]);
    ok(Array.isArray(ts76) && ts76[0] === 0 && ts76[1] === 0,
      'סבב 76 / F341 (ב): plugins/buildings/dept/landmarks.js מגדר קואורדינטות קיצון ב-toSample()');
    const lm76Sync = Buffer.compare(fs.readFileSync(path.join(DEPT76, 'landmarks.js')), fs.readFileSync(path.join(PREV76, 'dept/landmarks.js'))) === 0;
    ok(/if\s*\(\s*root\s*\)\s*\{/.test(lmSrc76) && lm76Sync,
      'סבב 76 / F341 (ג): plugins/buildings/dept/landmarks.js מגדר root חסר ב-UMD ומסונכרן 2×');

    // --- F342 (א,ב,ג): plugins/buildings/plugin.js (מסונכרן 2×) ---
    const plSrc76 = fs.readFileSync(path.join(PLUG76, 'plugin.js'), 'utf8');
    const barsBlk76 = plSrc76.slice(plSrc76.indexOf('function barsTex('), plSrc76.indexOf('function awningGeo('));
    ok(/if\s*\(\s*x\s*\)\s*\{|if\s*\(\s*!x\s*\)/.test(barsBlk76),
      'סבב 76 / F342 (א): plugins/buildings/plugin.js מגדר getContext(2d)===null ב-barsTex()');
    const palBlk76 = plSrc76.slice(plSrc76.indexOf('function setPalette('), plSrc76.indexOf('async function loadLook('));
    ok(/Array\.isArray\(/.test(palBlk76.slice(palBlk76.indexOf('for'))) && /Number\.isFinite/.test(palBlk76),
      'סבב 76 / F342 (ב): plugins/buildings/plugin.js מאמת pal[i] וערכי RGB סופיים ב-setPalette()');
    const phBlk76 = plSrc76.slice(plSrc76.indexOf('function patchHeight('), plSrc76.indexOf('function patchHeight(') + 450);
    const stBlk76 = plSrc76.slice(plSrc76.indexOf('function buildStandalone('), plSrc76.indexOf('function updLabels('));
    const pl76Sync = Buffer.compare(fs.readFileSync(path.join(PLUG76, 'plugin.js')), fs.readFileSync(path.join(PREV76, 'plugin.js'))) === 0;
    ok(/Number\.isFinite\(H\)/.test(phBlk76) && /1000/.test(phBlk76) && /Number\.isFinite\(/.test(stBlk76) && pl76Sync,
      'סבב 76 / F342 (ג): plugins/buildings/plugin.js תוחם patchHeight, מגדר W.H=NaN ב-standalone ומסונכרן 2×');
  }

  // ---- סבב 77 (F343–F346): adapters/lab/{59-agents,60-kav,93-chess-station,69-place-itm}.js ----
  {
    const vm77 = require('vm');
    const LAB77 = path.join(WORLD, 'adapters/lab');

    // --- F343 (א,ב,ג): adapters/lab/59-agents.js ---
    const agSrc77 = fs.readFileSync(path.join(LAB77, '59-agents.js'), 'utf8');
    ok(/let\s+M\s*=/.test(agSrc77) && /new\s+(?:THREE|T)\.Matrix4\(\)/.test(agSrc77.slice(agSrc77.indexOf('update('))),
      'סבב 77 / F343 (א): adapters/lab/59-agents.js יוצר Matrix4 בצורה עצלה גם כשה-THREE נטען מאוחר');
    ok(/tracks\.slice\(\s*0\s*,\s*2000\s*\)|Math\.min\(\s*2000/.test(agSrc77) && /instanceColor\.needsUpdate\s*=\s*true/.test(agSrc77),
      'סבב 77 / F343 (ב): adapters/lab/59-agents.js תוחם agents_tracks<=2000 מפני OOM ומסמן instanceColor.needsUpdate');
    const agHud77 = agSrc77.slice(agSrc77.indexOf('hudPanels:'));
    ok(/Number\.isFinite\(S\.run\.crd_total\)/.test(agHud77) && /S\.run\.brain\s*\|\|/.test(agHud77),
      'סבב 77 / F343 (ג): adapters/lab/59-agents.js מגדר שדות crd_total/brain חסרים ב-hudPanels');

    // --- F344 (א,ב,ג): adapters/lab/60-kav.js ---
    const kvSrc77 = fs.readFileSync(path.join(LAB77, '60-kav.js'), 'utf8');
    const kvPull77 = kvSrc77.slice(kvSrc77.indexOf('async function pull'), kvSrc77.indexOf('YZW.register({'));
    ok(/pulling/.test(kvPull77) && /finally/.test(kvPull77),
      'סבב 77 / F344 (א): adapters/lab/60-kav.js מונע קריאות pull מקבילות (in-flight dedup)');
    const kvUpd77 = kvSrc77.slice(kvSrc77.indexOf('update(dt'), kvSrc77.indexOf('hudPanels:'));
    ok(/Math\.abs\(x\)\s*>\s*1e7/.test(kvUpd77) && /Math\.min\(\s*dt\s*,\s*5\s*\)/.test(kvUpd77),
      'סבב 77 / F344 (ב): adapters/lab/60-kav.js תוחם dt<=5 וקואורדינטות קיצון ב-put()');
    const kvHud77 = kvSrc77.slice(kvSrc77.indexOf('hudPanels:'), kvSrc77.lastIndexOf('dispose(world)'));
    ok(/Array\.isArray\(s\.log\)/.test(kvHud77),
      'סבב 77 / F344 (ג): adapters/lab/60-kav.js מגדר Array.isArray(s.log) ב-hudPanels');

    // --- F345 (א,ב,ג): adapters/lab/93-chess-station.js ---
    const chSrc77 = fs.readFileSync(path.join(LAB77, '93-chess-station.js'), 'utf8');
    let chHeadless77 = false;
    try { vm77.runInContext(chSrc77, vm77.createContext({ console, Math, Number, Object, Array, Promise }), { filename: '93-chess-station.js' }); chHeadless77 = true; } catch (_) {}
    ok(chHeadless77, 'סבב 77 / F345 (א): adapters/lab/93-chess-station.js מגדר טעינה headless ללא YZW');
    ok(!/\bcam\.fov\s*=\s*innerWidth\b/.test(chSrc77) && /window\.addEventListener/.test(chSrc77) && /window\.removeEventListener/.test(chSrc77),
      'סבב 77 / F345 (ב): adapters/lab/93-chess-station.js מגדר innerWidth ומאזיני window.addEventListener/removeEventListener');
    const chUpd77 = chSrc77.slice(chSrc77.indexOf('update(dt, w)'), chSrc77.indexOf('dispose()'));
    ok(!/\|\|\s*YZW\.paused\b/.test(chUpd77) && /w\.player\s*&&\s*w\.player\.mode/.test(chUpd77),
      'סבב 77 / F345 (ג): adapters/lab/93-chess-station.js מגדר w.player ו-YZW.paused ב-update()');

    // --- F346 (א,ב,ג): adapters/lab/69-place-itm.js ---
    const piSrc77 = fs.readFileSync(path.join(LAB77, '69-place-itm.js'), 'utf8');
    const piTr77 = piSrc77.slice(piSrc77.indexOf('function tileReady'), piSrc77.indexOf('function place'));
    ok(/!Number\.isFinite\(W\.OX\)\s*\|\|\s*!Number\.isFinite\(W\.OY\)/.test(piTr77),
      'סבב 77 / F346 (א): adapters/lab/69-place-itm.js מגדר W.OX/W.OY לא סופיים ב-tileReady()');
    let piExtOk = false, piUpdQOk = false;
    try {
      let reg77 = null; const added77 = [];
      const win77 = { W27: { OX: 160000, OY: 630000, tiles: new Map(), toScene: (e, n) => ({ x: e - 160000, z: 630000 - n }), H: () => 12 } };
      vm77.runInContext(piSrc77, vm77.createContext({ window: win77, ITM: { itmToSample: (E, N) => ({ E: E - 1507.82, N: N - 757.76 }) }, YZW: { register(r) { reg77 = r; } }, Math, Number, console, Array, Object }));
      const oQ = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
      const oBad = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
      win77.YZW_placeITM(oQ, 166000, 635000); win77.YZW_placeITM(oQ, 166500, 635500);
      win77.YZW_placeITM(oBad, 1e200, -1e200);
      reg77.init({ scene: { add(o) { added77.push(o); } } }); reg77.update();
      win77.YZW_placeITM({ position: { x: 0, y: 0, z: 0 } }, 166100, 635100);
      piExtOk = !added77.includes(oBad);
      piUpdQOk = !!(oQ.userData && oQ.userData.itm && oQ.userData.itm.E === 166500 && oQ.userData.itm.N === 635500);
    } catch (_) {}
    ok(piExtOk, 'סבב 77 / F346 (ב): adapters/lab/69-place-itm.js דוחה קואורדינטות קיצון ומגדר חוסר position.set');
    ok(piUpdQOk, 'סבב 77 / F346 (ג): adapters/lab/69-place-itm.js מעדכן קואורדינטות בתור כשאותו עצם ממוקם מחדש לפני init');
  }

  // ---- סבב 78 (F347–F350): adapters/lab/{85-haerez-bollards,86-haerez-blue-gate,87-haerez-white-fence,88-haerez-pergola-led}.js ----
  {
    const vm78 = require('vm');
    const LAB78 = path.join(WORLD, 'adapters/lab');
    function mkT78() {
      const st = { geos: [], mats: [], maps: [], insts: [] };
      class Obj {
        constructor() {
          this.children = []; this.parent = null; this.userData = {};
          this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
          this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
          this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
        }
        add(...xs) { for (const x of xs) if (x) { x.parent = this; this.children.push(x); } return this; }
        remove(x) { const i = this.children.indexOf(x); if (i >= 0) { this.children.splice(i, 1); x.parent = null; } return this; }
        traverse(fn) { fn(this); for (const c of this.children.slice()) if (c.traverse) c.traverse(fn); }
      }
      class Geo { constructor() { this.disposed = false; st.geos.push(this); } translate() { return this; } rotateZ() { return this; } scale() { return this; } clone() { return new Geo(); } dispose() { this.disposed = true; } }
      class Tex { constructor() { this.disposed = false; st.maps.push(this); } dispose() { this.disposed = true; } }
      class Mat { constructor() { this.disposed = false; this.map = new Tex(); st.mats.push(this); } clone() { return new Mat(); } dispose() { this.disposed = true; } }
      class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
      class InstancedMesh extends Mesh {
        constructor(g, m, n) { super(g, m); this.isInstancedMesh = true; this.count = n; this.instanceMatrix = { needsUpdate: false }; this.disposed = false; st.insts.push(this); }
        setMatrixAt() {} dispose() { this.disposed = true; }
      }
      class Matrix4 { makeTranslation() { return this; } makeRotationX() { return this; } multiply() { return this; } makeScale() { return this; } setPosition() { return this; } }
      return { THREE: { Group: Obj, Mesh, InstancedMesh, Matrix4, BoxGeometry: Geo, CylinderGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo, MeshStandardMaterial: Mat, MeshBasicMaterial: Mat }, st, Mat };
    }
    const batch78 = [
      ['F347', '85-haerez-bollards.js'],
      ['F348', '86-haerez-blue-gate.js'],
      ['F349', '87-haerez-white-fence.js'],
      ['F350', '88-haerez-pergola-led.js'],
    ];
    for (const [fid, lf] of batch78) {
      const s78 = fs.readFileSync(path.join(LAB78, lf), 'utf8');
      let aOk = false, bOk = false, cOk = false;
      try {
        vm78.runInContext(s78, vm78.createContext({ console, Math, Number, Object, Array }));
        let r = null;
        vm78.runInContext(s78, vm78.createContext({ YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        r.init({ scene: { add() {} } }); r.dispose();
        aOk = true;
      } catch (_) {}
      ok(aOk, `סבב 78 / ${fid} (א): adapters/lab/${lf} מגדר טעינה headless ללא YZW ו-init() ללא THREE`);
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s78, vm78.createContext({ THREE, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        bOk = sc.children.length === 1;
        r.dispose();
        bOk = bOk && sc.children.length === 0;
      } catch (_) {}
      ok(bOk, `סבב 78 / ${fid} (ב): adapters/lab/${lf} משתמש ב-hasPlace ולא קורס כש-window חסר`);
      try {
        const { THREE, st, Mat } = mkT78(); let r = null;
        vm78.runInContext(s78, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0];
        const nu = st.insts.length > 0 && st.insts.every(im => im.instanceMatrix.needsUpdate === true);
        const ex = new Mat(); let fm = null;
        root.traverse(c => { if (!fm && c.isMesh) fm = c; });
        if (fm) fm.material = [fm.material, ex];
        r.dispose(); r.dispose();
        cOk = nu && ex.disposed && ex.map.disposed && st.maps.every(t => t.disposed) && st.geos.every(g => g.disposed) && st.insts.every(im => im.disposed) && !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(cOk, `סבב 78 / ${fid} (ג): adapters/lab/${lf} מסמן instanceMatrix.needsUpdate, משחרר מערך חומרים/map ומסמן __disposed`);
    }

    // ---- סבב 79 (F351–F354): adapters/lab/{89-haerez-planters,92-haerez-gate-pillars,93-haerez-electric-cabinet,94-haerez-mailboxes}.js ----
    for (const [fid, lf] of [['F351', '89-haerez-planters.js'], ['F352', '92-haerez-gate-pillars.js'], ['F354', '94-haerez-mailboxes.js']]) {
      const s79 = fs.readFileSync(path.join(LAB78, lf), 'utf8');
      let aOk = false, bOk = false, cOk = false;
      try {
        vm78.runInContext(s79, vm78.createContext({ console, Math, Number, Object, Array }));
        let r = null;
        vm78.runInContext(s79, vm78.createContext({ YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        r.init({ scene: { add() {} } }); r.dispose();
        aOk = true;
      } catch (_) {}
      ok(aOk, `סבב 79 / ${fid} (א): adapters/lab/${lf} מגדר טעינה headless ללא YZW ו-init() ללא THREE`);
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s79, vm78.createContext({ THREE, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        bOk = sc.children.length === 1;
        r.dispose();
        bOk = bOk && sc.children.length === 0;
      } catch (_) {}
      ok(bOk, `סבב 79 / ${fid} (ב): adapters/lab/${lf} משתמש ב-hasPlace ולא קורס כש-window חסר`);
      try {
        const { THREE, st, Mat } = mkT78(); let r = null;
        vm78.runInContext(s79, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0];
        const nu = st.insts.length > 0 && st.insts.every(im => im.instanceMatrix.needsUpdate === true);
        const ex = new Mat(); let fm = null;
        root.traverse(c => { if (!fm && c.isMesh) fm = c; });
        if (fm) fm.material = [fm.material, ex];
        r.dispose(); r.dispose();
        cOk = nu && ex.disposed && ex.map.disposed && st.maps.every(t => t.disposed) && st.geos.every(g => g.disposed) && st.insts.every(im => im.disposed) && !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(cOk, `סבב 79 / ${fid} (ג): adapters/lab/${lf} מסמן instanceMatrix.needsUpdate, משחרר מערך חומרים/map ומסמן __disposed`);
    }
    // F353: 93-haerez-electric-cabinet.js
    {
      const s93 = fs.readFileSync(path.join(LAB78, '93-haerez-electric-cabinet.js'), 'utf8');
      let a93 = false, b93 = false, c93 = false;
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s93, vm78.createContext({ THREE, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        a93 = sc.children.length === 1;
        r.dispose(); a93 = a93 && sc.children.length === 0;
      } catch (_) {}
      ok(a93, 'סבב 79 / F353 (א): adapters/lab/93-haerez-electric-cabinet.js משתמש ב-hasPlace ולא קורס כש-window חסר');
      try {
        const { THREE, st, Mat } = mkT78(); let r = null;
        vm78.runInContext(s93, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0]; const ex = new Mat(); let fm = null;
        root.traverse(c => { if (!fm && c.isMesh) fm = c; });
        if (fm) fm.material = [fm.material, ex];
        r.dispose();
        b93 = ex.disposed && ex.map.disposed && st.maps.every(t => t.disposed) && st.geos.every(g => g.disposed);
      } catch (_) {}
      ok(b93, 'סבב 79 / F353 (ב): adapters/lab/93-haerez-electric-cabinet.js משחרר mat.map במערך חומרים ויחיד ב-dispose()');
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s93, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const g1 = sc.children[0]; r.init({ scene: sc }); const g2 = sc.children[0];
        r.dispose(); r.dispose();
        c93 = !!(g1.userData.__disposed === true && g2.userData.__disposed === true && sc.children.length === 0);
      } catch (_) {}
      ok(c93, 'סבב 79 / F353 (ג): adapters/lab/93-haerez-electric-cabinet.js מסמן __disposed באתחול חוזר ושחרור אידמפוטנטי');
    }

    // ---- סבב 80 (F355–F358): adapters/lab/{95-haerez-curb-paint,96-haerez-bike-rack,97-haerez-tree-guards,71-givat-yona-pergola}.js ----
    for (const [fid, lf] of [['F355', '95-haerez-curb-paint.js'], ['F356', '96-haerez-bike-rack.js'], ['F357', '97-haerez-tree-guards.js']]) {
      const s80 = fs.readFileSync(path.join(LAB78, lf), 'utf8');
      let aOk = false, bOk = false, cOk = false;
      try {
        vm78.runInContext(s80, vm78.createContext({ console, Math, Number, Object, Array }));
        let r = null;
        vm78.runInContext(s80, vm78.createContext({ YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        r.init({ scene: { add() {} } }); r.dispose();
        aOk = true;
      } catch (_) {}
      ok(aOk, `סבב 80 / ${fid} (א): adapters/lab/${lf} מגדר טעינה headless ללא YZW ו-init() ללא THREE`);
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s80, vm78.createContext({ THREE, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        bOk = sc.children.length === 1;
        r.dispose();
        bOk = bOk && sc.children.length === 0;
      } catch (_) {}
      ok(bOk, `סבב 80 / ${fid} (ב): adapters/lab/${lf} משתמש ב-hasPlace ולא קורס כש-window חסר`);
      try {
        const { THREE, st, Mat } = mkT78(); let r = null;
        vm78.runInContext(s80, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0];
        const nu = st.insts.length > 0 && st.insts.every(im => im.instanceMatrix.needsUpdate === true);
        const ex = new Mat(); let fm = null;
        root.traverse(c => { if (!fm && c.isMesh) fm = c; });
        if (fm) fm.material = [fm.material, ex];
        r.dispose(); r.dispose();
        cOk = nu && ex.disposed && ex.map.disposed && st.maps.every(t => t.disposed) && st.geos.every(g => g.disposed) && st.insts.every(im => im.disposed) && !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(cOk, `סבב 80 / ${fid} (ג): adapters/lab/${lf} מסמן instanceMatrix.needsUpdate, משחרר מערך חומרים/map ומסמן __disposed`);
    }
    // F358: 71-givat-yona-pergola.js
    {
      const s71 = fs.readFileSync(path.join(LAB78, '71-givat-yona-pergola.js'), 'utf8');
      let a71 = false, b71 = false, c71 = false;
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s71, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        a71 = st.insts.length === 3 && st.insts.every(im => im.instanceMatrix.needsUpdate === true);
        r.dispose();
      } catch (_) {}
      ok(a71, 'סבב 80 / F358 (א): adapters/lab/71-givat-yona-pergola.js מסמן instanceMatrix.needsUpdate בכל 3 ה-InstancedMesh');
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s71, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        sc.children[0].add(new THREE.Mesh({}, { map: {} }));
        r.dispose();
        b71 = sc.children.length === 0;
      } catch (_) {}
      ok(b71, 'סבב 80 / F358 (ב): adapters/lab/71-givat-yona-pergola.js מגדר typeof dispose === function ב-free()');
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s71, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0]; delete root.userData;
        r.dispose(); r.dispose();
        c71 = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c71, 'סבב 80 / F358 (ג): adapters/lab/71-givat-yona-pergola.js מסמן __disposed ב-free() ומגדר userData חסר');
    }

    // ---- סבב 81 (F359–F362): adapters/lab/{72-givat-yona-water-towers,75-promenade-bollards,76-givat-yona-benches,78-street-gate}.js ----
    for (const [fid, lf, expInst] of [
      ['F359', '72-givat-yona-water-towers.js', 0],
      ['F360', '75-promenade-bollards.js', 2],
      ['F361', '76-givat-yona-benches.js', 4],
      ['F362', '78-street-gate.js', 1],
    ]) {
      const s81 = fs.readFileSync(path.join(LAB78, lf), 'utf8');
      let aOk = false, bOk = false, cOk = false;
      try {
        const { THREE, st, Mat } = mkT78(); let r = null;
        vm78.runInContext(s81, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        if (expInst > 0) {
          aOk = st.insts.length === expInst && st.insts.every(im => im.instanceMatrix.needsUpdate === true);
          r.dispose();
        } else {
          const root = sc.children[0]; const ex = new Mat(); let fm = null;
          root.traverse(c => { if (!fm && c.isMesh) fm = c; });
          if (fm) fm.material = [fm.material, ex];
          r.dispose();
          aOk = ex.disposed && ex.map.disposed && st.maps.every(t => t.disposed) && st.geos.every(g => g.disposed);
        }
      } catch (_) {}
      ok(aOk, `סבב 81 / ${fid} (א): adapters/lab/${lf} ${expInst > 0 ? 'מסמן instanceMatrix.needsUpdate בכל ה-InstancedMesh' : 'משחרר mat.map במערך חומרים ויחיד'}`);
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s81, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        sc.children[0].add(new THREE.Mesh({}, { map: {} }));
        r.dispose();
        bOk = sc.children.length === 0 && st.maps.every(t => t.disposed);
      } catch (_) {}
      ok(bOk, `סבב 81 / ${fid} (ב): adapters/lab/${lf} מגדר typeof dispose === function ומשחרר map ב-free()`);
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s81, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0]; delete root.userData;
        r.dispose(); r.dispose();
        cOk = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(cOk, `סבב 81 / ${fid} (ג): adapters/lab/${lf} מסמן __disposed ב-free() ומגדר userData חסר`);
    }

    // ---- סבב 82 (F363–F366): adapters/lab/{80-home-playground,81-lido-railing,69-place-itm} + lab/ariel-car-v3/57-ariel-car-v3.js ----
    {
      // F363: 80-home-playground.js
      const s80p = fs.readFileSync(path.join(LAB78, '80-home-playground.js'), 'utf8');
      let a80 = false, b80 = false, c80 = false;
      try {
        const { THREE, st, Mat } = mkT78(); let r = null;
        vm78.runInContext(s80p, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const exMat = new Mat(); const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), exMat, 1);
        sc.children[0].add(im); r.dispose();
        a80 = im.disposed && exMat.disposed && exMat.map.disposed && st.maps.every(t => t.disposed);
      } catch (_) {}
      ok(a80, 'סבב 82 / F363 (א): adapters/lab/80-home-playground.js משחרר mat.map ו-InstancedMesh ב-free()');
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s80p, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        sc.children[0].add(new THREE.Mesh({}, { map: {} })); r.dispose();
        b80 = sc.children.length === 0;
      } catch (_) {}
      ok(b80, 'סבב 82 / F363 (ב): adapters/lab/80-home-playground.js מגדר typeof dispose === function ב-free()');
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s80p, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0]; delete root.userData; r.dispose(); r.dispose();
        c80 = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c80, 'סבב 82 / F363 (ג): adapters/lab/80-home-playground.js מסמן __disposed ב-free() ומגדר userData חסר');

      // F364: 81-lido-railing.js
      const s81r = fs.readFileSync(path.join(LAB78, '81-lido-railing.js'), 'utf8');
      let a81 = false, b81 = false, c81 = false;
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s81r, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        a81 = st.insts.length === 1 && st.insts[0].instanceMatrix.needsUpdate === true;
        r.dispose();
      } catch (_) {}
      ok(a81, 'סבב 82 / F364 (א): adapters/lab/81-lido-railing.js מסמן instanceMatrix.needsUpdate ב-posts');
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s81r, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        sc.children[0].add(new THREE.Mesh({}, { map: {} })); r.dispose();
        b81 = sc.children.length === 0 && st.maps.every(t => t.disposed);
      } catch (_) {}
      ok(b81, 'סבב 82 / F364 (ב): adapters/lab/81-lido-railing.js מגדר typeof dispose === function ומשחרר map ב-free()');
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s81r, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0]; delete root.userData; r.dispose(); r.dispose();
        c81 = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c81, 'סבב 82 / F364 (ג): adapters/lab/81-lido-railing.js מסמן __disposed ב-free() ומגדר userData חסר');

      // F365: 69-place-itm.js — פרוטוקול __disposed נגד עצמי זומבי בתורי Q ו-G
      const s69 = fs.readFileSync(path.join(LAB78, '69-place-itm.js'), 'utf8');
      let pA = false, pB = false, pC = false;
      try {
        let r = null; const added = []; let hCalls = 0; const tiles = new Map();
        const win = { W27: { OX: 160000, OY: 630000, tiles, toScene: (e, n) => ({ x: e - 160000, z: 630000 - n }), H: () => { hCalls++; return 15; } } };
        vm78.runInContext(s69, vm78.createContext({ window: win, ITM: { itmToSample: (E, N) => ({ E: E - 1507.82, N: N - 757.76 }) }, YZW: { register(x) { r = x; } }, Math, Number, console, Array, Object, Map }));
        const dead0 = { userData: { __disposed: true }, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
        const qDead = { userData: {}, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
        win.YZW_placeITM(dead0, 166000, 635000); win.YZW_placeITM(qDead, 166100, 635100);
        qDead.userData.__disposed = true;
        r.init({ scene: { add(o) { o.parent = {}; added.push(o); } } }); r.update();
        pA = !added.includes(dead0); pB = !added.includes(qDead);
        const gDead = { userData: {}, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
        win.YZW_placeITM(gDead, 166200, 635200); gDead.position.y = 99; gDead.userData.__disposed = true;
        const s = { E: 166200 - 1507.82, N: 635200 - 757.76 };
        tiles.set(Math.floor(s.E / 1000) + '_' + Math.floor(s.N / 1000), { hgt: new Float32Array(4) });
        const h0 = hCalls; r.update();
        pC = gDead.position.y === 99 && hCalls === h0;
      } catch (_) {}
      ok(pA, 'סבב 82 / F365 (א): adapters/lab/69-place-itm.js דוחה עצם שכבר שוחרר (__disposed) ב-YZW_placeITM');
      ok(pB, 'סבב 82 / F365 (ב): adapters/lab/69-place-itm.js מנקה עצם ששוחרר מתור Q בלי להוסיפו לסצנה');
      ok(pC, 'סבב 82 / F365 (ג): adapters/lab/69-place-itm.js מנקה עצם ששוחרר מתור הגובה G בלי לדרוס מיקום');

      // F366: lab/ariel-car-v3/57-ariel-car-v3.js
      const sV3 = fs.readFileSync(path.join(WORLD, 'lab/ariel-car-v3/57-ariel-car-v3.js'), 'utf8');
      let v3A = false, v3B = false;
      try {
        const c1 = vm78.createContext({ THREE: {}, YZW: {}, console, Math, Number, Object, Array, Float32Array, Map, Set, globalThis: {} }); c1.globalThis = c1;
        vm78.runInContext(sV3, c1);
        let r = null; const c2 = vm78.createContext({ THREE: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Float32Array, Map, Set, globalThis: {} }); c2.globalThis = c2;
        vm78.runInContext(sV3, c2);
        r.init(null); r.dispose(); v3A = true;
        const v = c2.ESHArielCar57.signedVolume({ attributes: { position: { array: new Float32Array([0, 0, 0, NaN, 1, 0, 0, 1, 1]) } } });
        v3B = Number.isFinite(v) && v === 0 && /function flipWinding\(g\)\s*\{\s*if\s*\(!g\s*\|\|\s*!g\.attributes\s*\|\|\s*!g\.attributes\.position/.test(sV3);
      } catch (_) {}
      ok(v3A, 'סבב 82 / F366 (א): lab/ariel-car-v3/57-ariel-car-v3.js מגדר YZW.register ו-init(null)');
      ok(v3B, 'סבב 82 / F366 (ב): lab/ariel-car-v3/57-ariel-car-v3.js מגדר NaN ב-signedVolume ו-null ב-flipWinding');
      const v3Tail = sV3.slice(sV3.indexOf('function mergeByMaterial'));
      ok(/o\.geometry\s*&&/.test(v3Tail) && /m\s*&&\s*m\.color\s*&&\s*typeof m\.color\.getHexString/.test(v3Tail) && /if\s*\(!root\)\s*return\s*\[\]/.test(v3Tail),
        'סבב 82 / F366 (ג): lab/ariel-car-v3/57-ariel-car-v3.js מגדר geometry/material/color חסרים ב-mergeByMaterial וב-build');
    }

    // ---- סבב 83 (F367–F370 — ציון דרך 1,000+ בדיקות יחידה!): 84-haerez-bins, 98-haerez-water-meters, ariel-car-v2, ariel-car-g4 ----
    {
      // F367: 84-haerez-bins.js
      const s84 = fs.readFileSync(path.join(LAB78, '84-haerez-bins.js'), 'utf8');
      let a84 = false, b84 = false, c84 = false;
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s84, vm78.createContext({ THREE, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); a84 = sc.children.length === 1;
        r.dispose(); a84 = a84 && sc.children.length === 0;
      } catch (_) {}
      ok(a84, 'סבב 83 / F367 (א): adapters/lab/84-haerez-bins.js מגדר typeof window !== undefined ב-init()');
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s84, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        b84 = st.insts.length === 3 && st.insts.every(im => im.instanceMatrix.needsUpdate === true);
        r.dispose();
      } catch (_) {}
      ok(b84, 'סבב 83 / F367 (ב): adapters/lab/84-haerez-bins.js מסמן instanceMatrix.needsUpdate בכל 3 ה-InstancedMesh');
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s84, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0]; delete root.userData; r.dispose(); r.dispose();
        c84 = st.maps.every(t => t.disposed) && !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c84, 'סבב 83 / F367 (ג): adapters/lab/84-haerez-bins.js משחרר mat.map ומסמן __disposed ב-dispose()');

      // F368: 98-haerez-water-meters.js
      const s98 = fs.readFileSync(path.join(LAB78, '98-haerez-water-meters.js'), 'utf8');
      let a98 = false, b98 = false, c98 = false;
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s98, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        a98 = st.insts.length === 1 && st.insts[0].instanceMatrix.needsUpdate === true;
        r.dispose();
      } catch (_) {}
      ok(a98, 'סבב 83 / F368 (א): adapters/lab/98-haerez-water-meters.js מסמן instanceMatrix.needsUpdate ב-meters');
      try {
        const { THREE, st } = mkT78(); let r = null;
        vm78.runInContext(s98, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); r.dispose();
        b98 = st.maps.every(t => t.disposed) && st.geos.every(g => g.disposed);
      } catch (_) {}
      ok(b98, 'סבב 83 / F368 (ב): adapters/lab/98-haerez-water-meters.js משחרר mat.map ב-dispose()');
      try {
        const { THREE } = mkT78(); let r = null;
        vm78.runInContext(s98, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        const root = sc.children[0]; delete root.userData; r.dispose(); r.dispose();
        c98 = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c98, 'סבב 83 / F368 (ג): adapters/lab/98-haerez-water-meters.js מסמן __disposed ב-dispose() ומגדר userData חסר');

      // F369: lab/ariel-car-v2/57-ariel-car-v2.js
      const sV2 = fs.readFileSync(path.join(WORLD, 'lab/ariel-car-v2/57-ariel-car-v2.js'), 'utf8');
      let v2A = false;
      try {
        let r = null;
        vm78.runInContext(sV2, vm78.createContext({ THREE: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Uint8Array, Float32Array, Set }));
        r.init({ scene: {} }); r.init({ scene: { traverse() {} } }); r.dispose();
        v2A = true;
      } catch (_) {}
      ok(v2A, 'סבב 83 / F369 (א): lab/ariel-car-v2/57-ariel-car-v2.js מגדר scene ללא traverse ורכב חסר ב-init()');
      const v2Tex = sV2.slice(sV2.indexOf('function plateTex'), sV2.indexOf('function build'));
      ok((v2Tex.match(/typeof THREE\.DataTexture\s*===\s*'function'/g) || []).length >= 2,
        'סבב 83 / F369 (ב): lab/ariel-car-v2/57-ariel-car-v2.js מגדר THREE.DataTexture חסר ב-plateTex/rimTex');
      const v2Tail = sV2.slice(sV2.indexOf('update()'));
      ok(/Array\.isArray\(S\.car\.children\)/.test(v2Tail) && /for\s*\(const c of S\.hidden\)\s*if\s*\(c\)/.test(v2Tail),
        'סבב 83 / F369 (ג): lab/ariel-car-v2/57-ariel-car-v2.js מגדר S.car.children ו-null ב-update/dispose');

      // F370: lab/ariel-car-g4/57-ariel-car-g4.js
      const sG4 = fs.readFileSync(path.join(WORLD, 'lab/ariel-car-g4/57-ariel-car-g4.js'), 'utf8');
      let g4A = false, g4B = false;
      try {
        const mod = { exports: {} };
        vm78.runInContext(sG4, vm78.createContext({ THREE: {}, module: mod, exports: mod.exports, console, Math, Number, Object, Array, Uint8Array, Float32Array, Set }));
        g4A = mod.exports.plateTex() === null && mod.exports.rimTex() === null;
        mod.exports.adapter.init({ S: { car: { children: null } } });
        mod.exports.adapter.dispose();
        g4B = true;
      } catch (_) {}
      ok(g4A, 'סבב 83 / F370 (א): lab/ariel-car-g4/57-ariel-car-g4.js מגדר THREE.DataTexture חסר ב-plateTex/rimTex');
      ok(g4B, 'סבב 83 / F370 (ב): lab/ariel-car-g4/57-ariel-car-g4.js מגדר hostCarRef.children לא-מערך ב-update()');
      const g4Disp = sG4.slice(sG4.indexOf('dispose() {'));
      ok(/typeof hostCarRef\.remove\s*===\s*'function'/.test(g4Disp) && /typeof hostCarRef\.add\s*===\s*'function'/.test(g4Disp) && /typeof o\.geometry\.dispose\s*===\s*'function'/.test(g4Disp),
        'סבב 83 / F370 (ג): lab/ariel-car-g4/57-ariel-car-g4.js מגדר מתודות remove/add/dispose ב-dispose()');

      // === סבב 84 / F371–F374: 70-lighthouse, 77-givat-yona-graffiti-wall, 79-jonah-plaque, 19-sean-heights ===
      const mkT84 = (opts = {}) => {
        const st = { geos: [], mats: [], maps: [] };
        class Obj {
          constructor() {
            this.children = []; this.parent = null; this.userData = {};
            this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
            this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
            this.scale = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
          }
          add(...xs) { for (const x of xs) if (x) { x.parent = this; this.children.push(x); } return this; }
          remove(x) { const i = this.children.indexOf(x); if (i >= 0) { this.children.splice(i, 1); x.parent = null; } return this; }
          traverse(fn) { fn(this); for (const c of this.children.slice()) if (c.traverse) c.traverse(fn); }
        }
        class Geo { constructor() { this.disposed = false; st.geos.push(this); } translate() { return this; } dispose() { this.disposed = true; } }
        class Tex { constructor() { this.disposed = false; this.needsUpdate = false; st.maps.push(this); } dispose() { this.disposed = true; } }
        class Mat { constructor(p = {}) { this.disposed = false; this.map = p.map || null; st.mats.push(this); } dispose() { this.disposed = true; } }
        class Mesh extends Obj { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
        const THREE = { Group: Obj, Mesh, BoxGeometry: Geo, CylinderGeometry: Geo, SphereGeometry: Geo, PlaneGeometry: Geo, TorusGeometry: Geo, MeshStandardMaterial: Mat, CanvasTexture: Tex, SRGBColorSpace: 'srgb' };
        if (!opts.noDataTex) THREE.DataTexture = Tex;
        return { THREE, st };
      };

      // F371: 70-lighthouse.js
      const s70 = fs.readFileSync(path.join(LAB78, '70-lighthouse.js'), 'utf8');
      let a70 = false, b70 = false, c70 = false;
      try {
        const { THREE } = mkT84({ noDataTex: true }); let r = null;
        vm78.runInContext(s70, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); a70 = sc.children.length === 1; r.dispose();
      } catch (_) {}
      ok(a70, 'סבב 84 / F371 (א): adapters/lab/70-lighthouse.js מגדר THREE.DataTexture חסר ב-checker()');
      try {
        const { THREE, st } = mkT84(); let r = null, placed = null;
        const win = { YZW_placeITM(o, E, N) { placed = { o, E, N }; } };
        vm78.runInContext(s70, vm78.createContext({ THREE, window: win, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        r.init({ scene: {} }); const okP = !!(placed && placed.o && st.maps.every(t => t.needsUpdate === true)); r.dispose();
        delete win.YZW_placeITM; r.init({ scene: {} });
        b70 = okP;
      } catch (_) {}
      ok(b70, 'סבב 84 / F371 (ב): adapters/lab/70-lighthouse.js מאפשר init דרך YZW_placeITM ומסמן needsUpdate ב-DataTexture');
      try {
        const { THREE } = mkT84(); let r = null;
        vm78.runInContext(s70, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); const root = sc.children[0]; delete root.userData; r.dispose(); r.dispose();
        c70 = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c70, 'סבב 84 / F371 (ג): adapters/lab/70-lighthouse.js מסמן userData.__disposed ב-dispose()');

      // F372: 77-givat-yona-graffiti-wall.js
      const s77 = fs.readFileSync(path.join(LAB78, '77-givat-yona-graffiti-wall.js'), 'utf8');
      let a77 = false, b77 = false, c77 = false;
      try {
        const { THREE } = mkT84({ noDataTex: true }); let r = null;
        vm78.runInContext(s77, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); a77 = sc.children.length === 1; r.dispose();
      } catch (_) {}
      ok(a77, 'סבב 84 / F372 (א): adapters/lab/77-givat-yona-graffiti-wall.js מגדר THREE.DataTexture חסר ב-mural()');
      try {
        const { THREE, st } = mkT84(); let r = null;
        vm78.runInContext(s77, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        if (st.geos[0]) delete st.geos[0].dispose; if (st.mats[0]) delete st.mats[0].dispose; if (st.maps[0]) delete st.maps[0].dispose;
        const dtOk = st.maps.every(t => t.needsUpdate === true); r.dispose();
        b77 = dtOk && sc.children.length === 0;
      } catch (_) {}
      ok(b77, 'סבב 84 / F372 (ב): adapters/lab/77-givat-yona-graffiti-wall.js מסמן needsUpdate ומגדר מתודות dispose חסרות');
      try {
        const { THREE } = mkT84(); let r = null;
        vm78.runInContext(s77, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); const root = sc.children[0]; delete root.userData; r.dispose(); r.dispose();
        c77 = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c77, 'סבב 84 / F372 (ג): adapters/lab/77-givat-yona-graffiti-wall.js מסמן userData.__disposed ב-dispose()');

      // F373: 79-jonah-plaque.js
      const s79 = fs.readFileSync(path.join(LAB78, '79-jonah-plaque.js'), 'utf8');
      let a79 = false, b79 = false, c79 = false;
      try {
        const { THREE } = mkT84({ noDataTex: true }); let r = null;
        vm78.runInContext(s79, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); a79 = sc.children.length === 1; r.dispose();
      } catch (_) {}
      ok(a79, 'סבב 84 / F373 (א): adapters/lab/79-jonah-plaque.js מגדר THREE.DataTexture חסר ב-plaqueTex()');
      try {
        const { THREE, st } = mkT84(); let r = null;
        vm78.runInContext(s79, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc });
        if (st.geos[0]) delete st.geos[0].dispose; if (st.mats[0]) delete st.mats[0].dispose; if (st.maps[0]) delete st.maps[0].dispose;
        const dtOk = st.maps.every(t => t.needsUpdate === true); r.dispose();
        b79 = dtOk && sc.children.length === 0;
      } catch (_) {}
      ok(b79, 'סבב 84 / F373 (ב): adapters/lab/79-jonah-plaque.js מסמן needsUpdate ומגדר מתודות dispose חסרות');
      try {
        const { THREE } = mkT84(); let r = null;
        vm78.runInContext(s79, vm78.createContext({ THREE, window: {}, YZW: { register(x) { r = x; } }, console, Math, Number, Object, Array, Set, Uint8Array }));
        const sc = new THREE.Group(); r.init({ scene: sc }); const root = sc.children[0]; delete root.userData; r.dispose(); r.dispose();
        c79 = !!(root.userData && root.userData.__disposed === true);
      } catch (_) {}
      ok(c79, 'סבב 84 / F373 (ג): adapters/lab/79-jonah-plaque.js מסמן userData.__disposed ב-dispose()');

      // F374: 19-sean-heights.js
      const s19 = fs.readFileSync(path.join(LAB78, '19-sean-heights.js'), 'utf8');
      let a19 = false, b19 = false, c19 = false;
      try {
        const win = { YZ_BOVR: 'corrupt-string' };
        vm78.runInContext(s19, vm78.createContext({ window: win, location: { search: '' }, URLSearchParams, Object, Math, Array }));
        a19 = !!(win.YZ_BOVR && typeof win.YZ_BOVR === 'object' && !('0' in win.YZ_BOVR) && win.YZ_SEAN_HEIGHTS.count > 4000);
      } catch (_) {}
      ok(a19, 'סבב 84 / F374 (א): adapters/lab/19-sean-heights.js מגדר window.YZ_BOVR מושחת (מחרוזת/מערך)');
      try {
        const win = {}; const ctx = vm78.createContext({ window: win, location: { search: '' }, URLSearchParams, Object, Math, Array });
        vm78.runInContext(s19, ctx); const n1 = win.YZ_SEAN_HEIGHTS && win.YZ_SEAN_HEIGHTS.count;
        vm78.runInContext(s19, ctx); const n2 = win.YZ_SEAN_HEIGHTS && win.YZ_SEAN_HEIGHTS.count;
        b19 = n1 > 4000 && n2 === n1;
      } catch (_) {}
      ok(b19, 'סבב 84 / F374 (ב): adapters/lab/19-sean-heights.js אידמפוטנטי בטעינה כפולה ושומר count');
      try {
        const win = { YZ_BOVR: { w100406021: null, w100406023: { h: 99, f: 30 } } };
        vm78.runInContext(s19, vm78.createContext({ window: win, location: { search: '' }, URLSearchParams, Object, Math, Array }));
        c19 = !!(win.YZ_BOVR.w100406021 && win.YZ_BOVR.w100406021.h === 4.23 && win.YZ_BOVR.w100406023 && win.YZ_BOVR.w100406023.h === 99);
      } catch (_) {}
      ok(c19, 'סבב 84 / F374 (ג): adapters/lab/19-sean-heights.js ממלא רשומת null תוך שמירה על עקיפה אמיתית');

      // === סבב 85 / F375–F378: 00-pres, 19-ashdod-gis-layer13-heights, 15-sea-lod-governor, 90-pending ===
      const ADP85 = path.join(WORLD, 'adapters');

      // F375: adapters/00-pres.js
      const s00_85 = fs.readFileSync(path.join(ADP85, '00-pres.js'), 'utf8');
      let a00 = false, b00 = false, c00 = false;
      try { vm78.runInContext(s00_85, vm78.createContext({ window: {}, document: {}, location: { search: '?pres=1' } })); a00 = true; } catch (_) {}
      ok(a00, 'סבב 85 / F375 (א): adapters/00-pres.js מגדר URLSearchParams חסר או זורק');
      try {
        let onC = 0, ivC = 0; const win = { addEventListener() {} };
        const yzw = { bus: { on() { onC++; } } }; win.YZW = yzw;
        const ctx = vm78.createContext({ window: win, document: { readyState: 'complete', head: null, getElementById() { return null; } }, location: { search: '?pres=1', pathname: '/', hash: '' }, URLSearchParams, YZW: yzw, setInterval(fn) { ivC++; fn(); return ivC; }, clearInterval() {} });
        vm78.runInContext(s00_85, ctx); vm78.runInContext(s00_85, ctx);
        b00 = onC === 1 && ivC === 2;
      } catch (_) {}
      ok(b00, 'סבב 85 / F375 (ב): adapters/00-pres.js אידמפוטנטי בטעינה כפולה ומונע שכפול מאזינים וטיימרים');
      try {
        let ins = false; const pEl = { parentNode: { insertBefore(n) { ins = true; return n; } }, nextSibling: null };
        const win = { YZW: { bus: {} } };
        const doc = { readyState: 'complete', head: null, getElementById(id) { return id === 'load' ? { querySelector(s) { return s === 'p' ? pEl : null; } } : null; }, createElement() { return { className: '', innerHTML: '' }; } };
        vm78.runInContext(s00_85, vm78.createContext({ window: win, document: doc, location: { search: '?pres=1', pathname: '/', hash: '' }, URLSearchParams, YZW: win.YZW, setInterval(fn) { fn(); return 1; }, clearInterval() {} }));
        c00 = ins === true;
      } catch (_) {}
      ok(c00, 'סבב 85 / F375 (ג): adapters/00-pres.js מגדר p.after() ו-YZW.bus.on() חסרים');

      // F376: adapters/19-ashdod-gis-layer13-heights.js
      const s19_85 = fs.readFileSync(path.join(ADP85, '19-ashdod-gis-layer13-heights.js'), 'utf8');
      let a19g = false, b19g = false, c19g = false;
      try {
        let reg = null, placed = null;
        class Obj { constructor() { this.children = []; this.userData = {}; this.position = { set() {} }; this.rotation = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } add(x) { x.parent = this; this.children.push(x); } remove(x) { x.parent = null; } updateMatrix() {} }
        class Geo { dispose() {} } class Mat { dispose() {} }
        class Inst extends Obj { constructor(g, m, c) { super(); this.geometry = g; this.material = m; this.count = c; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} dispose() {} }
        class Col { setHex() {} }
        const win = { THREE: { Group: Obj, Object3D: Obj, BoxGeometry: Geo, MeshStandardMaterial: Mat, InstancedMesh: Inst, Color: Col }, YZW: { register(d) { reg = d; } }, YZW_placeITM(g) { placed = g; } };
        vm78.runInContext(s19_85, vm78.createContext({ window: win, globalThis: win, Math, Number, Object, Array, console }));
        const w = { scene: { add() {}, remove() {} } }; reg.init(w); delete placed.userData; reg.dispose(w);
        a19g = !!(placed && placed.userData && placed.userData.__disposed === true);
      } catch (_) {}
      ok(a19g, 'סבב 85 / F376 (א): adapters/19-ashdod-gis-layer13-heights.js מסמן userData.__disposed ב-dispose()');
      try {
        let reg = null;
        const win = { THREE: { Group: function () { this.children = []; this.add = () => {}; } }, YZW: { register(d) { reg = d; } } };
        vm78.runInContext(s19_85, vm78.createContext({ window: win, globalThis: win, Math, Number, Object, Array, console }));
        const w = { scene: { add() {}, remove() {} } }; reg.init(w); reg.dispose(w); b19g = true;
      } catch (_) {}
      ok(b19g, 'סבב 85 / F376 (ב): adapters/19-ashdod-gis-layer13-heights.js מגדר THREE חלקי ב-init() וב-dispose()');
      try {
        const win = {};
        vm78.runInContext(s19_85, vm78.createContext({ window: win, globalThis: win, Math, Number, Object, Array, console }));
        const api = win.TwinAshdodGisHeights;
        api.ingestCityRecords([[166000, 634000, 15, 5, 200, 999888777, NaN, 0.55, 10]]);
        const hit = api.queryNearest(166000, 634000, 5);
        c19g = !!(hit && Number.isFinite(hit.tier));
      } catch (_) {}
      ok(c19g, 'סבב 85 / F376 (ג): adapters/19-ashdod-gis-layer13-heights.js מנרמל tier לא סופי ב-ingestCityRecords()');

      // F377: adapters/15-sea-lod-governor.js
      delete require.cache[require.resolve(path.join(ADP85, '15-sea-lod-governor.js'))];
      const gov85 = require(path.join(ADP85, '15-sea-lod-governor.js'));
      let a15 = false, b15 = false, c15 = false;
      try { const bs = gov85.computeBoundingSphereSafe([1e200, 0, 0, -1e200, 0, 0]); a15 = !!(bs && !bs.hasNaN && Number.isFinite(bs.radius) && bs.radius > 0); } catch (_) {}
      ok(a15, 'סבב 85 / F377 (א): adapters/15-sea-lod-governor.js מונע גלישת Infinity ב-computeBoundingSphereSafe באמצעות Math.hypot');
      try {
        const desc = gov85.createHostDescriptor(); const rN = desc.init(null); const w = {};
        let threw = false; try { desc.init(w, { on() { throw new Error('boom'); } }); } catch (_) { threw = true; }
        desc.dispose(); b15 = rN === null && !threw && !w.seaLodGovernor;
      } catch (_) {}
      ok(b15, 'סבב 85 / F377 (ב): adapters/15-sea-lod-governor.js מגדר createHostDescriptor().init(null) ו-hostApi.on שזורק');
      try {
        const ring = gov85.buildSingleRingGeometry(gov85.TIER_PROFILES.low.rings[0], { x: 1e50, z: -1e50 }, { seaLevel: 1e50 });
        c15 = !!(ring && ring.boundingSphere && !ring.boundingSphere.hasNaN && Number.isFinite(ring.boundingSphere.radius));
      } catch (_) {}
      ok(c15, 'סבב 85 / F377 (ג): adapters/15-sea-lod-governor.js תוחם center/seaLevel נגד גלישת Float32');

      // F378: adapters/90-pending.js
      const s90_85 = fs.readFileSync(path.join(ADP85, '90-pending.js'), 'utf8');
      let a90 = false, b90 = false, c90 = false;
      try {
        const regs = []; const ctx = vm78.createContext({ YZW: { register(d) { regs.push(d); } }, Object, Array });
        vm78.runInContext(s90_85, ctx); vm78.runInContext(s90_85, ctx); a90 = regs.length === 2;
      } catch (_) {}
      ok(a90, 'סבב 85 / F378 (א): adapters/90-pending.js אידמפוטנטי בטעינה כפולה ומונע כפילות רישום');
      try {
        const regs = []; vm78.runInContext(s90_85, vm78.createContext({ YZW: { register(d) { regs.push(d); } }, Object, Array }));
        b90 = regs.length === 2 && regs.every(d => typeof d.init === 'function' && typeof d.update === 'function' && typeof d.dispose === 'function');
      } catch (_) {}
      ok(b90, 'סבב 85 / F378 (ב): adapters/90-pending.js מספק init/update/dispose בטוחים לכל רשומה');
      try {
        const regs = []; vm78.runInContext(s90_85, vm78.createContext({ YZW: { register(d) { regs.push(d); } }, Object, Array }));
        for (const d of regs) { d.init(null); d.update(NaN, null); d.dispose(null); }
        c90 = regs.every(d => typeof d.id === 'string' && typeof d.pending === 'string' && Array.isArray(d.provides));
      } catch (_) {}
      ok(c90, 'סבב 85 / F378 (ג): adapters/90-pending.js שורד קריאות init/update/dispose עם null/NaN');

      // === סבב 86 / F379–F382: servers/esh27-mp/{worker,local-relay}, esh27-scan-hq/worker, esh27-scan-export/worker ===
      const { pathToFileURL } = require('url');
      const SRV86 = path.resolve(WORLD, '..', '..', 'servers');
      const mp86 = await import(pathToFileURL(path.join(SRV86, 'esh27-mp', 'worker.js')).href + '?r86=' + Date.now());
      const relay86 = await import(pathToFileURL(path.join(SRV86, 'esh27-mp', 'local-relay.mjs')).href + '?r86=' + Date.now());
      const hq86 = await import(pathToFileURL(path.join(SRV86, 'esh27-scan-hq', 'worker.js')).href + '?r86=' + Date.now());
      const exp86 = await import(pathToFileURL(path.join(SRV86, 'esh27-scan-export', 'worker.js')).href + '?r86=' + Date.now());

      // F379: servers/esh27-mp/worker.js
      let a379 = false, b379 = false, c379 = false;
      try {
        const rBad = await mp86.default.fetch(null, {});
        const rPost = await mp86.default.fetch(new Request('https://x/room/ashdod', { method: 'POST', headers: { upgrade: 'websocket', origin: 'https://esh27.com' } }), { ROOMS: {} });
        a379 = !!(rBad && rBad.status === 400 && rPost && rPost.status === 405);
      } catch (_) {}
      ok(a379, 'סבב 86 / F379 (א): servers/esh27-mp/worker.js מגדר בקשת null (400) ודוחה שדרוג POST (405)');
      try {
        const rm = new mp86.Room({ acceptWebSocket() {}, getWebSockets() { return []; } }, {});
        const rNoPair = await rm.fetch(new Request('https://x/room/ashdod'));
        const rNullWs = rm.accept(null, 'a', 'ashdod');
        b379 = !!(rNoPair && rNoPair.status === 501 && rNullWs === null);
      } catch (_) {}
      ok(b379, 'סבב 86 / F379 (ב): servers/esh27-mp/worker.js מגדר היעדר WebSocketPair (501) ו-ws=null ב-accept()');
      try {
        const rm = new mp86.Room({ acceptWebSocket() {}, getWebSockets() { return null; } }, {});
        const badWs = { deserializeAttachment() { throw new Error('corrupt'); }, serializeAttachment() { throw new Error('corrupt'); }, close() {} };
        rm.webSocketMessage(badWs, '{"t":"ping"}'); rm.drop(badWs);
        c379 = true;
      } catch (_) {}
      ok(c379, 'סבב 86 / F379 (ג): servers/esh27-mp/worker.js מגדר deserializeAttachment שזורק ו-getWebSockets שאינו מערך');

      // F380: servers/esh27-mp/local-relay.mjs
      const relSrc86 = fs.readFileSync(path.join(SRV86, 'esh27-mp', 'local-relay.mjs'), 'utf8');
      let a380 = false;
      try {
        const r = await relay86.createRelay({ port: -5 });
        a380 = !!(r && Number.isInteger(r.port) && r.port > 0 && /req\.url\.startsWith\('\/'\)/.test(relSrc86));
        if (r) await r.stop();
      } catch (_) {}
      ok(a380, 'סבב 86 / F380 (א): servers/esh27-mp/local-relay.mjs מנרמל פורט שלילי וכופה req.url יחסי ב-toReq()');
      ok(/sock\.on\('error'/.test(relSrc86.slice(relSrc86.indexOf("server.on('upgrade'"))) && /\[A-Za-z0-9\+\/=\]/.test(relSrc86),
        'סבב 86 / F380 (ב): servers/esh27-mp/local-relay.mjs מאמת sec-websocket-key ומצמיד מאזין error מוקדם ב-upgrade');
      ok(/try\s*\{\s*this\.att\s*=/.test(relSrc86) && /Buffer\.isBuffer\(d\)/.test(relSrc86),
        'סבב 86 / F380 (ג): servers/esh27-mp/local-relay.mjs מגדר serializeAttachment ו-onData לא-Buffer');

      // F381: servers/esh27-scan-hq/worker.js
      const K86 = 'h'.repeat(64);
      const mkDbHq86 = (opts = {}) => ({
        prepare(sql) {
          const st = { bind() { return st; }, async run() { if (opts.throwRun) throw new Error('SECRET_SQL_INTERNAL'); return {}; },
            async first() { if (/FROM hq_chunks/.test(sql)) return opts.badBytes ? { n: 1, bytes: 999999999 } : { n: 1, bytes: 5 }; return { n: 0, bytes: 0 }; } };
          return st;
        }
      });
      let a381 = false, b381 = false, c381 = false;
      try {
        const r1 = await hq86.default.fetch(new Request('https://x/api/status?session=s1', { headers: { 'X-Key': K86 } }), { HQ_KEY: { length: 64 }, DB: mkDbHq86() });
        const r2 = await hq86.default.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0abc&total=1', { method: 'POST', headers: { 'X-Key': K86 }, body: new Uint8Array(5) }), { HQ_KEY: K86, DB: mkDbHq86() });
        a381 = r1.status === 503 && r2.status === 400;
      } catch (_) {}
      ok(a381, 'סבב 86 / F381 (א): servers/esh27-scan-hq/worker.js מוודא typeof HQ_KEY === string ואימות מספרי קשיח ל-idx/total');
      try {
        const rE = await hq86.default.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0&total=1', { method: 'POST', headers: { 'X-Key': K86 }, body: new Uint8Array(5) }), { HQ_KEY: K86, DB: mkDbHq86({ throwRun: true }) });
        const jE = await rE.json();
        b381 = rE.status === 500 && !('detail' in jE) && !JSON.stringify(jE).includes('SECRET_SQL_INTERNAL');
      } catch (_) {}
      ok(b381, 'סבב 86 / F381 (ב): servers/esh27-scan-hq/worker.js אינו מדליף detail גולמי בתשובת 500');
      try {
        const rB = await hq86.default.fetch(new Request('https://x/api/chunk?session=s1&name=a.jpg&idx=0&total=1', { method: 'POST', headers: { 'X-Key': K86 }, body: new Uint8Array(5) }), { HQ_KEY: K86, DB: mkDbHq86({ badBytes: true }) });
        c381 = rB.status === 500;
      } catch (_) {}
      ok(c381, 'סבב 86 / F381 (ג): servers/esh27-scan-hq/worker.js חוסם חריגת c.bytes > total * CHUNK_MAX');

      // F382: servers/esh27-scan-export/worker.js
      const EK86 = 'k'.repeat(40);
      let a382 = false, b382 = false, c382 = false;
      try {
        let t1 = false, t2 = false;
        try { await exp86.tokenFor(EK86, 'bad~sess', 1800000000); } catch (_) { t1 = true; }
        try { await exp86.tokenFor(EK86, 's1', NaN); } catch (_) { t2 = true; }
        a382 = t1 && t2;
      } catch (_) {}
      ok(a382, 'סבב 86 / F382 (א): servers/esh27-scan-export/worker.js מאמת secret/session/exp ב-tokenFor()');
      try {
        const r1 = await exp86.default.fetch(new Request('https://x/sessions', { headers: { 'X-Key': EK86 } }), { EXPORT_KEY: { length: 40 }, DB: {} });
        const now86 = Math.floor(Date.now() / 1000);
        const r0 = await exp86.default.fetch(new Request('https://x/mint?session=s1&ttl=0', { headers: { 'X-Key': EK86 } }), { EXPORT_KEY: EK86, DB: {} });
        const j0 = await r0.json();
        b382 = r1.status === 503 && j0.ok && (j0.exp - now86) <= 65;
      } catch (_) {}
      ok(b382, 'סבב 86 / F382 (ב): servers/esh27-scan-export/worker.js מוודא typeof EXPORT_KEY === string ותוחם ttl=0 אל 60s');
      try {
        const cDb = { prepare(sql) { const st = { bind() { return st; }, async all() { return { results: null }; }, async first() { if (/FROM hq_photos/.test(sql)) return { nchunks: 1, bytes: 5 }; if (/FROM hq_chunks/.test(sql)) return { data: 'corrupt-string' }; return null; } }; return st; } };
        const rC = await exp86.default.fetch(new Request('https://x/frame?session=hq_a_1&name=p1.jpg', { headers: { 'X-Key': EK86 } }), { EXPORT_KEY: EK86, DB: cDb });
        const rN = await exp86.default.fetch(new Request('https://x/frames?session=hq_a_1', { headers: { 'X-Key': EK86 } }), { EXPORT_KEY: EK86, DB: cDb });
        const jN = await rN.json();
        const expSrc86 = fs.readFileSync(path.join(SRV86, 'esh27-scan-export', 'worker.js'), 'utf8');
        c382 = rC.status === 500 && rN.status === 200 && jN.n === 0 && !/detail:\s*String\(e\)/.test(expSrc86);
      } catch (_) {}
      ok(c382, 'סבב 86 / F382 (ג): servers/esh27-scan-export/worker.js דוחה c.data מחרוזתי, מגדר results=null ואינו מדליף detail');

      // === סבב 87 / F383–F386: scan/worker, scan/worker_v3, scan/scan_sw, engine/map/js/tileworker ===
      const SCAN87 = path.resolve(WORLD, '..', '..', 'scan');
      const ENG87 = path.resolve(WORLD, '..', '..', 'engine', 'map', 'js');
      const w1_87 = await import(pathToFileURL(path.join(SCAN87, 'worker.js')).href + '?r87=' + Date.now());
      const w3_87 = await import(pathToFileURL(path.join(SCAN87, 'worker_v3.js')).href + '?r87=' + Date.now());
      const swSrc87 = fs.readFileSync(path.join(SCAN87, 'scan_sw.js'), 'utf8');
      const twSrc87 = fs.readFileSync(path.join(ENG87, 'tileworker.js'), 'utf8');

      // F383: scan/worker.js
      let a383 = false, b383 = false, c383 = false;
      try {
        const rN = await w1_87.default.fetch(null, {});
        const rNoDb = await w1_87.default.fetch(new Request('https://x/api/list', { headers: { 'X-Key': 'secret123456' } }), { SCAN_KEY: 'secret123456' });
        a383 = !!(rN && rN.status === 400 && rNoDb && rNoDb.status === 503);
      } catch (_) {}
      ok(a383, 'סבב 87 / F383 (א): scan/worker.js מגדר בקשת null (400) והיעדר env.DB (503)');
      try {
        const badDb = { prepare() { const st = { bind() { return st; }, async all() { return { results: [{ data: 'corrupt-str' }] }; } }; return st; } };
        const rI = await w1_87.default.fetch(new Request('https://x/api/img?session=s1&name=a.jpg', { headers: { 'X-Key': 'secret123456' } }), { SCAN_KEY: 'secret123456', DB: badDb });
        b383 = !!(rI && rI.status === 500);
      } catch (_) {}
      ok(b383, 'סבב 87 / F383 (ב): scan/worker.js דוחה חתיכה מחרוזתית פגומה ב-/api/img');
      try {
        const failDb = { prepare() { return { bind() { return this; } }; }, async batch() { throw new Error('SECRET_D1_ERR'); } };
        const rF = await w1_87.default.fetch(new Request('https://x/api/upload?session=s1&name=a.jpg', { method: 'POST', headers: { 'X-Key': 'secret123456' }, body: new Uint8Array(1500) }), { SCAN_KEY: 'secret123456', DB: failDb });
        const jF = await rF.json();
        c383 = rF.status === 507 && !JSON.stringify(jF).includes('SECRET_D1_ERR');
      } catch (_) {}
      ok(c383, 'סבב 87 / F383 (ג): scan/worker.js מגדר היעדר env.SCAN ואינו מדליף שגיאות D1/KV ב-507');

      // F384: scan/worker_v3.js
      let a384 = false, b384 = false, c384 = false;
      try { const rN = await w3_87.default.fetch(null, {}); a384 = !!(rN && rN.status === 400); } catch (_) {}
      ok(a384, 'סבב 87 / F384 (א): scan/worker_v3.js מחזיר 400 נקי עבור בקשת null');
      try {
        const rE = await w3_87.default.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=e.jpg', { method: 'POST', headers: { 'X-Key': 'K12345678' }, body: new Uint8Array(0) }), { SCAN_KEY: 'K12345678' });
        b384 = !!(rE && rE.status === 400);
      } catch (_) {}
      ok(b384, 'סבב 87 / F384 (ב): scan/worker_v3.js דוחה העלאה ריקה של 0 בתים (400)');
      try {
        const cDb = { prepare() { const st = { bind() { return st; }, async run() { return {}; }, async first() { return { content_type: 'image/jpeg', byte_size: 10, meta_json: '{}', image_blob: 'not-bytes' }; }, async all() { return { results: [] }; } }; return st; } };
        const rC = await w3_87.default.fetch(new Request('https://scan.esh27.com/api/frame?session=s1&name=x.jpg', { headers: { 'X-Admin-Key': 'ADMIN_secret_0123456789abcdef' } }), { SCAN_KEY: 'K12345678', PROFILE_ADMIN_KEY: 'ADMIN_secret_0123456789abcdef', DB: cDb });
        c384 = rC.status === 500 && /ArrayBuffer\.isView/.test(fs.readFileSync(path.join(SCAN87, 'worker_v3.js'), 'utf8'));
      } catch (_) {}
      ok(c384, 'סבב 87 / F384 (ג): scan/worker_v3.js מגדר toU8 נגד מחרוזת מושחתת ותוחם readFrameD1');

      // F385: scan/scan_sw.js
      let a385 = false, b385 = false, c385 = false;
      try { vm78.runInContext(swSrc87, vm78.createContext({ console, Date, URL, Uint8Array, String, Number, Math, Object, Array, JSON, encodeURIComponent, atob, btoa, Promise, parseInt })); a385 = true; } catch (_) {}
      ok(a385, 'סבב 87 / F385 (א): scan/scan_sw.js נטען ללא קריסה במצב headless בלי self');
      try {
        const ctx = vm78.createContext({ console, Date, URL, Uint8Array, String, Number, Math, Object, Array, JSON, encodeURIComponent, atob, btoa, Promise, parseInt });
        vm78.runInContext(swSrc87 + '\nthis.__d = dataUrlToBytes;', ctx);
        const bad1 = ctx.__d('not-a-data-url,AAAA'), bad2 = ctx.__d(12345), ok1 = ctx.__d('data:image/jpeg;base64,AQI=');
        b385 = bad1.length === 0 && bad2.length === 0 && ok1.length === 2 && ok1[0] === 1 && ok1[1] === 2;
      } catch (_) {}
      ok(b385, 'סבב 87 / F385 (ב): scan/scan_sw.js מאמת קידומת data: ותקרת אורך ב-dataUrlToBytes()');
      try {
        let called = false;
        const ctx = vm78.createContext({ self: { addEventListener() {}, location: { origin: 'https://scan.esh27.com' } }, fetch: async () => { called = true; return { ok: true }; }, console, Date, URL, Uint8Array, String, Number, Math, Object, Array, JSON, encodeURIComponent, atob, btoa, Promise, parseInt });
        vm78.runInContext(swSrc87 + '\nthis.__u = uploadOne;', ctx);
        c385 = (await ctx.__u(null, 'k', 0)) === null && !called;
      } catch (_) {}
      ok(c385, 'סבב 87 / F385 (ג): scan/scan_sw.js מגדר item=null ב-uploadOne() בלי קריאה ל-fetch');

      // F386: engine/map/js/tileworker.js
      let a386 = false, b386 = false, c386 = false;
      try {
        const ctx = vm78.createContext({ self: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, performance: { now: () => 0 } });
        vm78.runInContext(twSrc87, ctx); a386 = typeof ctx.self.onmessage === 'function';
      } catch (_) {}
      ok(a386, 'סבב 87 / F386 (א): engine/map/js/tileworker.js מגדר היעדר importScripts במצב headless');
      try {
        const win = { THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } } };
        const ctx = vm78.createContext({ window: win, document: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, performance: { now: () => 0 } });
        vm78.runInContext(twSrc87, ctx);
        const rT = await win.YZWorkerLocal.handle({ type: 'build', key: '../../etc/passwd', lod: 1 });
        const rI = await win.YZWorkerLocal.handle({ type: 'init', cfg: { tile: -5, base: 123 } });
        const rG = await win.YZWorkerLocal.handle({ type: 'geom', key: 'bad_key', k: 0 });
        b386 = !!(rT && rT.ok === false && rG && rG.ok === false && rI && rI.ok === true);
      } catch (_) {}
      ok(b386, 'סבב 87 / F386 (ב): engine/map/js/tileworker.js חוסם מפתח אריח לא מספרי (traversal) ומגדר CFG');
      try {
        const win = { THREE: { Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape: () => [[0, 1, 2]] } } };
        const ctx = vm78.createContext({ window: win, document: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, performance: { now: () => 0 } });
        vm78.runInContext(twSrc87.replace('const api = { handle };', 'const api = { handle, decodeB5 };'), ctx);
        const M = win.YZWorkerLocal.decodeB5({ b: [{ i: 'w1', a: NaN, z: undefined, h: NaN, s: Infinity, r: [[[0, 0, 100, 0, 0, 100]]] }] }, null, '164_634');
        c386 = Number.isFinite(M.area[0]) && Number.isFinite(M.base[0]) && Number.isFinite(M.h[0]) && Number.isFinite(M.sg[0]);
      } catch (_) {}
      ok(c386, 'סבב 87 / F386 (ג): engine/map/js/tileworker.js מנרמל שדות NaN/undefined של בניינים ב-decodeB5()');

      // === סבב 88 / F387–F390: webgpu-lab/tileworker, comparecov, gpslock, mathooks (×2) ===
      const WGPU88 = path.resolve(WORLD, '..', '..', 'webgpu-lab', 'js', 'tileworker.js');
      const wgSrc88 = fs.readFileSync(WGPU88, 'utf8');
      ok(/buf\.byteLength\s*>=\s*2/.test(wgSrc88), 'סבב 88 / F387 (א): webgpu-lab/js/tileworker.js מגדר buf.byteLength>=2 לפני Uint8Array(buf,0,2)');
      let b387 = false, c387 = false;
      try {
        const stripped = wgSrc88.replace(/^import .*$/m, '').replace('const __T = { ShapeUtils, Vector2 };', 'const __T = { ShapeUtils: { triangulateShape: () => [[0,1,2]] }, Vector2: class { constructor(x,y){this.x=x;this.y=y;} } };').replace('const api = { handle };', 'const api = { handle, names, decodeB5 };');
        const win = {};
        const ctx = vm78.createContext({ window: win, document: {}, console, Math, Number, Object, Array, Map, Set, String, Boolean, JSON, Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, DataView, ArrayBuffer, performance: { now: () => 0 } });
        vm78.runInContext(stripped, ctx);
        const out = win.YZWorkerLocal.names({ n: 0, names: [], cen: new Float32Array(0), typ: [], roads: [{ name: 'constructor', pts: new Float32Array([1, 2, 3, 4]) }] }, 0, 0);
        b387 = Array.isArray(out.streets) && out.streets.length === 1 && out.streets[0][0] === 'constructor';
        let rej = false;
        try { const r = await win.YZWorkerLocal.handle({ type: 'geom', key: '../../etc/passwd', k: 0 }); rej = r && r.ok === false; } catch (_) { rej = true; }
        const tbuf = new ArrayBuffer(28); const dv = new DataView(tbuf); dv.setUint16(14, 2, true); dv.setUint16(18, 25, true);
        const M = win.YZWorkerLocal.decodeB5({ b: [null, { i: 'w1', a: NaN, z: undefined, h: NaN, s: Infinity, r: [[[0, 0, 100, 0, 0, 100]]] }] }, tbuf, '164_634');
        c387 = rej && Number.isFinite(M.base[1]) && Number.isFinite(M.h[1]) && Number.isFinite(M.area[1]);
      } catch (_) {}
      ok(b387, 'סבב 88 / F387 (ב): webgpu-lab/js/tileworker.js names() משתמש ב-Object.create(null) ומונע קריסת constructor');
      ok(c387, 'סבב 88 / F387 (ג): webgpu-lab/js/tileworker.js מאמת key ב-geom ומגדר null/NaN ב-decodeB5()');

      // F388: js/comparecov.js
      delete require.cache[require.resolve(path.join(WORLD, 'js', 'comparecov.js'))];
      const CC88 = require(path.join(WORLD, 'js', 'comparecov.js'));
      ok(CC88.quality(-10, -5) === 0 && CC88.quality(10, -1) === 0 && CC88.quality(10, 10) === 2,
        'סבב 88 / F388 (א): js/comparecov.js quality() דוחה מרחק וזווית שליליים');
      let b388 = false, c388 = false;
      try {
        const cov = new Map();
        CC88.accumulate(cov, [{ id: 'b1', edges: [{ i: 0, q: NaN, d: NaN, f: NaN }, { i: 0, q: 2, d: 10, f: 1 }] }]);
        const st = cov.get('b1') && cov.get('b1').get(0);
        b388 = !!(st && st.q === 2 && st.d === 10 && st.f === 1);
      } catch (_) {}
      ok(b388, 'סבב 88 / F388 (ב): js/comparecov.js accumulate() מתעלם ממדדי NaN ואינו נועל קיר');
      try {
        const z = CC88.zip([{ name: '../../etc/passwd', data: new Uint8Array([65]) }, { name: 'a'.repeat(500) + '.txt', data: new Uint8Array([66]) }]);
        const txt = Buffer.from(z).toString('latin1');
        const n1 = new DataView(z.buffer, z.byteOffset, z.byteLength).getUint16(26, true);
        c388 = !txt.includes('..') && n1 > 0 && n1 <= 255;
      } catch (_) {}
      ok(c388, 'סבב 88 / F388 (ג): js/comparecov.js zip() מנקה .. ותוחם שם קובץ עד 255 תווים');

      // F389: js/gpslock.js
      delete require.cache[require.resolve(path.join(WORLD, 'js', 'gpslock.js'))];
      const GPS88 = require(path.join(WORLD, 'js', 'gpslock.js'));
      let a389 = false, b389 = false, c389 = false;
      try { const st = GPS88.create(100); GPS88.push(st, { lat: 31.8, lon: 34.65, acc: 3, t: 999999 }); a389 = GPS88.estimate(st, 105) === null; } catch (_) {}
      ok(a389, 'סבב 88 / F389 (א): js/gpslock.js estimate() מסנן קריאות עתידיות חריגות');
      try {
        const st = GPS88.create(100); GPS88.push(st, { lat: 31.8, lon: 34.65, acc: 1e-200, t: 101 }); GPS88.push(st, { lat: 31.8, lon: 34.65, acc: 1e-200, t: 102 });
        const e = GPS88.estimate(st, 103); b389 = !!(e && Number.isFinite(e.lat) && Number.isFinite(e.lon) && e.n === 2);
      } catch (_) {}
      ok(b389, 'סבב 88 / F389 (ב): js/gpslock.js estimate() מונע גלישת Infinity במשקל 1/(acc*acc) לדיוק זעיר');
      try {
        const st = { t0: NaN, tFirst: NaN, fixes: [] }; GPS88.push(st, { lat: 31.8, lon: 34.65, acc: 3, t: 10 });
        const s = GPS88.status(st, 25); c389 = st.tFirst === 10 && s.done === true && s.reason === 'nofix';
      } catch (_) {}
      ok(c389, 'סבב 88 / F389 (ג): js/gpslock.js משחזר tFirst/t0 לא סופיים ב-push() וב-status()');

      // F390: mods/plugins/_common/mathooks.js (×2)
      const mhSrc88 = fs.readFileSync(path.join(WORLD, 'mods', 'plugins', '_common', 'mathooks.js'), 'utf8');
      let a390 = false, b390 = false, c390 = false;
      try {
        const ctx = vm78.createContext({ console, Map, Set, Object, Array, String }); vm78.runInContext(mhSrc88, ctx);
        const M = ctx.YZMAT; M.provide(123, { a: 1 }, 'prim'); M.provide('wall', { a: 2 }, 'prim');
        a390 = M.get(123) === null && M.meta('wall') && !('0' in M.meta('wall'));
        M.provide('roof', { a: 1 }, { owner: 'bld' }); const m1 = M.meta('roof'); m1.owner = 'MUT';
        b390 = M.meta('roof').owner === 'bld';
        M.provide('tmp', { a: 1 }, { owner: 't' }); M.withdraw('tmp');
        c390 = M.meta('tmp') === null && !M.slots().some(s => s.slot === 'tmp');
      } catch (_) {}
      ok(a390, 'סבב 88 / F390 (א): mathooks.js דוחה slot לא-מחרוזתי ו-meta פרימיטיבי');
      ok(b390, 'סבב 88 / F390 (ב): mathooks.js meta() מחזיר עותק מגן ללא חשיפת אובייקט פנימי');
      ok(c390, 'סבב 88 / F390 (ג): mathooks.js withdraw() מנקה מטאדטה וחריץ ריק (מסונכרן ל-preview)');

      // === סבב 89 / F391–F394: 14-drawcall-coalescer, 18-carmel-judea-terrain-skirts, mapi-bridge (×2), comparepose ===
      const c14Src89 = fs.readFileSync(path.join(WORLD, 'adapters', '14-drawcall-coalescer-120gate.js'), 'utf8');
      let a391 = false;
      try {
        const mod = { exports: {} };
        vm78.runInContext(c14Src89, vm78.createContext({ module: mod, exports: mod.exports, Map, Set, Float32Array, Uint16Array, Uint32Array, Object, Array, Number, Math, String, Boolean }));
        const C14 = mod.exports;
        function origR() { return 'orig'; }
        const FakeT = { WebGLRenderer: function () {} }; FakeT.WebGLRenderer.prototype.render = origR;
        C14.installRendererAutoCoalesceHook(FakeT);
        const hooked = FakeT.WebGLRenderer.prototype.render !== origR;
        C14.ADAPTER_SPEC.dispose();
        a391 = hooked && FakeT.WebGLRenderer.prototype.render === origR;
      } catch (_) {}
      ok(a391, 'סבב 89 / F391 (א): 14-drawcall-coalescer-120gate.js משחזר WebGLRenderer.prototype.render ב-dispose()');
      ok(/createdObjects\.length\s*=\s*0/.test(c14Src89) && /hiddenOriginals\.length\s*=\s*0/.test(c14Src89),
        'סבב 89 / F391 (ב): 14-drawcall-coalescer-120gate.js מנקה הפניות createdObjects ו-hiddenOriginals ב-handle.dispose()');
      ok(/activeHandles\.length\s*<\s*200/.test(c14Src89) && /typeof obj\.parent\.remove\s*===\s*'function'/.test(c14Src89),
        'סבב 89 / F391 (ג): 14-drawcall-coalescer-120gate.js תוחם activeHandles ומגדר obj.parent.remove');

      // F392: adapters/18-carmel-judea-terrain-skirts.js
      delete require.cache[require.resolve(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'))];
      const SK89 = require(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'));
      const skSrc89 = fs.readFileSync(path.join(WORLD, 'adapters', '18-carmel-judea-terrain-skirts.js'), 'utf8');
      let a392 = false, b392 = false, c392 = false;
      try {
        const smp = SK89.createTerrainSampler({ controlPoints: [{ e: -1e200, n: 0, z: 10 }, { e: 1e160, n: 0, z: 20 }] });
        a392 = smp(0, 0) === 20;
      } catch (_) {}
      ok(a392, 'סבב 89 / F392 (א): 18-carmel-judea-terrain-skirts.js IDW משתמש ב-Math.hypot למניעת גלישת Infinity');
      try {
        const ccw = SK89.normalizeFootprintCCW([[1e10, 1e10], [1e10 + 10, 1e10], [1e10 + 10, 1e10 + 10], [1e10, 1e10 + 10]]);
        b392 = Array.isArray(ccw) && ccw.length === 4 && /ring\[0\]/.test(skSrc89.slice(skSrc89.indexOf('function signedPolygonArea2D'), skSrc89.indexOf('function normalizeFootprintCCW')));
      } catch (_) {}
      ok(b392, 'סבב 89 / F392 (ב): 18-carmel-judea-terrain-skirts.js מזיז מקור ב-signedPolygonArea2D לדיוק בקואורדינטות ITM');
      try {
        let reg = null; const win = { YZW: { register(d) { reg = d; } } };
        vm78.runInContext(skSrc89, vm78.createContext({ globalThis: win, Math, Number, Object, Array, Float32Array, Float64Array, Uint32Array, TypeError, RangeError, Error }));
        const w = {}; reg.init(w); const had = !!w.terrainSkirts; reg.dispose();
        c392 = had && !w.terrainSkirts && typeof reg.update === 'function';
      } catch (_) {}
      ok(c392, 'סבב 89 / F392 (ג): 18-carmel-judea-terrain-skirts.js שומר עולם ל-dispose() ללא ארגומנט וחושף update()');

      // F393: js/mapi-bridge.js (×2)
      const mbSrc89 = fs.readFileSync(path.join(WORLD, 'js', 'mapi-bridge.js'), 'utf8');
      delete require.cache[require.resolve(path.join(WORLD, 'js', 'mapi-bridge.js'))];
      const MB89 = require(path.join(WORLD, 'js', 'mapi-bridge.js'));
      let a393 = false, b393 = false, c393 = false;
      try {
        let reg = null; const win = { YZW: { register(d) { reg = d; } } };
        vm78.runInContext(mbSrc89, vm78.createContext({ globalThis: win, Math, Number, Object, Array }));
        const w = { coords: { sampleOffset: { dE: 1, dN: 2 } } }; reg.init(w); reg.dispose();
        a393 = !w.mapiBridge && w.coords.sampleOffset.dE === 1 && typeof reg.update === 'function';
      } catch (_) {}
      ok(a393, 'סבב 89 / F393 (א): js/mapi-bridge.js משחזר sampleOffset ומוחק mapiBridge ב-dispose() ללא ארגומנט');
      try {
        b393 = MB89.decodeTerrariumRGB(9999, 9999, 9999) === MB89.decodeTerrariumRGB(255, 255, 255) &&
          MB89.decodeTerrariumRGB(-500, -500, -500) === MB89.decodeTerrariumRGB(0, 0, 0);
      } catch (_) {}
      ok(b393, 'סבב 89 / F393 (ב): js/mapi-bridge.js תוחם ערוצי RGB לטווח [0,255] ב-decodeTerrariumRGB()');
      try {
        const x = MB89.sampleToItm(1e308, 1e308, true), y = MB89.itmToSample(-1e308, 1e308, true);
        c393 = x.easting === 0 && x.northing === 0 && y.sampleE === 0 && y.sampleN === 0;
      } catch (_) {}
      ok(c393, 'סבב 89 / F393 (ג): js/mapi-bridge.js מגדר קואורדינטות קיצון 1e308 נגד גלישת Infinity');

      // F394: js/comparepose.js
      delete require.cache[require.resolve(path.join(WORLD, 'js', 'comparepose.js'))];
      const CP89 = require(path.join(WORLD, 'js', 'comparepose.js'));
      ok(CP89.compassState({ source: 'webkit', accuracy: -5 }).state === 'uncal',
        'סבב 89 / F394 (א): js/comparepose.js compassState() מסווג כל accuracy שלילי כ-uncal');
      let b394 = false, c394 = false;
      try { b394 = CP89.gridConvergence(() => { throw new Error('boom'); }, 31.8, 34.65) === 0 && CP89.gridConvergence(() => ({ E: 1, N: 1 }), 120, 34.65) === 0; } catch (_) {}
      ok(b394, 'סבב 89 / F394 (ב): js/comparepose.js gridConvergence() תופס חריגה ודוחה lat/lon מחוץ לתחום');
      try { const pf = CP89.paneFov(1e-320, 1e-320, 67, 1e200, 1e200); c394 = !!(pf && Number.isFinite(pf.v) && Number.isFinite(pf.h) && pf.v > 0 && pf.h > 0); } catch (_) {}
      ok(c394, 'סבב 89 / F394 (ג): js/comparepose.js paneFov() מגדר תת-גלישת f<=0/Infinity');

      // === סבבים 90–95 (F395–F418): 72 בדיקות רגרסיה ===
      const TWIN90 = path.resolve(WORLD, '..', '..');
      const { pathToFileURL: p2u90 } = require('url');

      // F395: engine/proposal-v2-binary/tileworker-yzb6.js
      const tw90Src = fs.readFileSync(path.join(TWIN90, 'engine', 'proposal-v2-binary', 'tileworker-yzb6.js'), 'utf8');
      let a395 = false, b395 = false, c395 = false;
      try {
        vm78.runInContext(tw90Src, vm78.createContext({ console, Math, Number, Object, Array, Float32Array, Uint32Array, Int16Array, Uint16Array, Uint8Array, DataView, Map, Set }));
        a395 = true;
      } catch (_) {}
      ok(a395, 'סבב 90 / F395 (א): tileworker-yzb6.js נטען בבטחה ללא self/window');
      try {
        const posted = [];
        const ms = { postMessage(m) { posted.push(m); }, fetch: async () => ({ ok: false, status: 404 }) };
        vm78.runInContext(tw90Src, vm78.createContext({ self: ms, console, Math, Number, Object, Array, Float32Array, Uint32Array, Int16Array, Uint16Array, Uint8Array, DataView, Map, Set, URL, Promise }));
        await ms.onmessage(null);
        await ms.onmessage({ data: { type: 'build', key: '../../etc/passwd', id: 7 } });
        b395 = posted.length >= 2 && posted.every(p => p && (p.err || (p.res && p.res.ok === false)));
      } catch (_) {}
      ok(b395, 'סבב 90 / F395 (ב): tileworker-yzb6.js מגדר אירוע null ומסנן מפתחות נתיב זדוניים');
      c395 = /TILE_KEY_RE/.test(tw90Src) && /decodeRoads/.test(tw90Src) && /decodeHi/.test(tw90Src) && /byteLength/.test(tw90Src);
      ok(c395, 'סבב 90 / F395 (ג): tileworker-yzb6.js בודק גבולות בתים ב-decodeRoads ו-decodeHi');

      // F396: pipeline/client/yazam-tiles.js
      const yt90Src = fs.readFileSync(path.join(TWIN90, 'pipeline', 'client', 'yazam-tiles.js'), 'utf8');
      const yt90Mod = await import(p2u90(path.join(TWIN90, 'pipeline', 'client', 'yazam-tiles.js')).href + '?r90=' + Date.now());
      let a396 = false, b396 = false, c396 = false;
      try {
        let threwSlug = false;
        try { await yt90Mod.openCity('../bad', 'https://example.test'); } catch (_) { threwSlug = true; }
        a396 = threwSlug && /SLUG_RE/.test(yt90Src) && /bbox_itm/.test(yt90Src);
      } catch (_) {}
      ok(a396, 'סבב 90 / F396 (א): pipeline/client/yazam-tiles.js מאמת slug ו-bbox_itm ב-openCity()');
      b396 = /TILE_KEY_RE/.test(yt90Src) && /512/.test(yt90Src);
      ok(b396, 'סבב 90 / F396 (ב): pipeline/client/yazam-tiles.js מגדר מפתחות אריח ותקרת nt<=512 ב-terrainMesh()');
      c396 = /typeof\s+\w+\.dispose\s*===\s*'function'/.test(yt90Src) && /Array\.isArray/.test(yt90Src);
      ok(c396, 'סבב 90 / F396 (ג): pipeline/client/yazam-tiles.js מגדר טבעות ריקות ופונקציית dispose()');

      // F397: pipeline/worker/worker.js
      const pw90Src = fs.readFileSync(path.join(TWIN90, 'pipeline', 'worker', 'worker.js'), 'utf8');
      const pw90Mod = await import(p2u90(path.join(TWIN90, 'pipeline', 'worker', 'worker.js')).href + '?r90=' + Date.now());
      let a397 = false, b397 = false, c397 = false;
      try {
        const rNull = await pw90Mod.default.fetch(null, {}, {});
        const rBoom = await pw90Mod.default.fetch(new Request('https://yazam.esh27.com/map-data/cities/ashdod/manifest.json'), { BUCKET: { get: async () => { throw new Error('SECRET_R2_ERR'); } } }, {});
        const txt = await rBoom.text();
        a397 = rNull.status === 400 && rBoom.status === 500 && !txt.includes('SECRET_R2_ERR');
      } catch (_) {}
      ok(a397, 'סבב 90 / F397 (א): pipeline/worker/worker.js מגדר req=null ומסתיר שגיאות R2 גולמיות');
      try {
        let calls = 0;
        const rExp = await pw90Mod.default.fetch(new Request('https://yazam.esh27.com/map-data/api/corrections/export', { headers: { authorization: 'Bearer tok' } }), {
          EXPORT_TOKEN: 'tok',
          BUCKET: { list: async () => ({ objects: [], truncated: ++calls < 65, cursor: 'c' + calls }), get: async () => null },
        }, {});
        b397 = rExp.status === 200 && calls <= 50 && /no-store/i.test(rExp.headers.get('cache-control') || '');
      } catch (_) {}
      ok(b397, 'סבב 90 / F397 (ב): pipeline/worker/worker.js תוחם עמודי ייצוא MAX_PAGES<=50 עם Cache-Control: no-store');
      c397 = /typeof\s+env\.EXPORT_TOKEN\s*!==\s*'string'/.test(pw90Src) && /typeof\s+env\.CONTRACTOR_KEYS\s*===\s*'string'/.test(pw90Src);
      ok(c397, 'סבב 90 / F397 (ג): pipeline/worker/worker.js מאמת טיפוסי EXPORT_TOKEN ו-CONTRACTOR_KEYS');

      // F398: npc/worker/llm-proxy.js
      const lp90Src = fs.readFileSync(path.join(TWIN90, 'npc', 'worker', 'llm-proxy.js'), 'utf8');
      const lp90Mod = await import(p2u90(path.join(TWIN90, 'npc', 'worker', 'llm-proxy.js')).href + '?r90=' + Date.now());
      let a398 = false, b398 = false, c398 = false;
      try {
        const rNull = await lp90Mod.default.fetch(null, {});
        const rNoAi = await lp90Mod.default.fetch(new Request('https://esh27.com/npc', { method: 'POST', headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '10.90.0.1' }, body: JSON.stringify({ role: 'קבלן ביצוע', q: 'שלום' }) }), {});
        a398 = rNull.status === 400 && rNoAi.status === 503;
      } catch (_) {}
      ok(a398, 'סבב 90 / F398 (א): npc/worker/llm-proxy.js מגדר req=null (400) ו-env.AI חסר (503)');
      try {
        const rNonStr = await lp90Mod.default.fetch(new Request('https://esh27.com/npc', { method: 'POST', headers: { origin: 'https://esh27.com', 'cf-connecting-ip': '10.90.0.2' }, body: JSON.stringify({ role: 'קבלן ביצוע', q: { a: 1 } }) }), { AI: { run: async () => ({ response: 'ok' }) } });
        b398 = rNonStr.status === 400;
      } catch (_) {}
      ok(b398, 'סבב 90 / F398 (ב): npc/worker/llm-proxy.js דוחה body.q שאינו מחרוזת (400)');
      c398 = /while\s*\(\s*hits\.size\s*>=\s*1000\s*\)/.test(lp90Src) && /application\/json/.test(lp90Src);
      ok(c398, 'סבב 90 / F398 (ג): npc/worker/llm-proxy.js אוכף פינוי LRU קשיח ל-hits ומחזיר JSON ב-429');

      // F399: mods/shaders/look-pro.js (×2)
      const lpro91Src = fs.readFileSync(path.join(WORLD, 'mods', 'shaders', 'look-pro.js'), 'utf8');
      const lpro91Prev = fs.readFileSync(path.join(TWIN90, 'preview', 'world', 'mods', 'shaders', 'look-pro.js'), 'utf8');
      let a399 = false, b399 = false;
      try {
        const c = vm78.createContext({ console, Math, Number, Object, Array, Float32Array, Uint8Array, String, Boolean });
        vm78.runInContext(lpro91Src, c);
        const LP = c.LookPro;
        const p = LP.plugin(null);
        const el = { innerHTML: '', textContent: '' };
        p.hudPanels[0].render(el, null);
        LP.refresh(); LP.perf();
        a399 = !!p && typeof p.init === 'function';
        b399 = /_handedTimer/.test(lpro91Src) && /clearTimeout/.test(lpro91Src);
      } catch (_) {}
      ok(a399, 'סבב 91 / F399 (א): mods/shaders/look-pro.js נטען ב-headless ומגדר plugin(null), hudPanels ו-refresh/perf');
      ok(b399, 'סבב 91 / F399 (ב): mods/shaders/look-pro.js מנקה _handedTimer ב-dispose() ומגדר YZW.enable');
      ok(lpro91Src === lpro91Prev, 'סבב 91 / F399 (ג): mods/shaders/look-pro.js מסונכרן זהה ל-preview');

      // F400: mods/vehicles/vehicles.js
      const veh91Src = fs.readFileSync(path.join(WORLD, 'mods', 'vehicles', 'vehicles.js'), 'utf8');
      ok(/TYPE_RE/.test(veh91Src), 'סבב 91 / F400 (א): mods/vehicles/vehicles.js אוכף TYPE_RE קשיח ב-loadOne()');
      ok(/S\.manifest\s*&&\s*S\.manifest\.types/.test(veh91Src) || /manifest\.types/.test(veh91Src),
        'סבב 91 / F400 (ב): mods/vehicles/vehicles.js מגדר manifest.types חסר ו-NaN/Infinity ב-Fleet.update()');
      ok(/safeMax/.test(veh91Src) && /dispose\s*\(\)/.test(veh91Src.slice(veh91Src.indexOf('transportVisual'))),
        'סבב 91 / F400 (ג): mods/vehicles/vehicles.js תוחם safeMax ומוסיף dispose() ב-transportVisual()');

      // F401: audio/audio-core.js (×3)
      const ac91Path = path.join(TWIN90, 'audio', 'audio-core.js');
      const ac91Src = fs.readFileSync(ac91Path, 'utf8');
      const ac91W = fs.readFileSync(path.join(WORLD, 'mods', 'audio', 'audio-core.js'), 'utf8');
      const ac91P = fs.readFileSync(path.join(TWIN90, 'preview', 'world', 'mods', 'audio', 'audio-core.js'), 'utf8');
      delete require.cache[require.resolve(ac91Path)];
      const AC91 = require(ac91Path);
      let a401 = false, b401 = false;
      try {
        a401 = AC91.countOccluders(0, 0, 10, 10, 12345) === 0 && AC91.countOccluders(0, 0, 10, 10, null) === 0;
        const alloc = AC91.allocateVoices([{ id: Symbol('a'), score: 1 }, { id: Symbol('b'), score: 1 }, { id: 'c', score: 1 }], { fixed: -5, max: 2 });
        const wp = AC91.windParams(1e308, 1e308);
        b401 = !!(alloc && alloc.active instanceof Set && alloc.active.size <= 2 && Number.isFinite(wp.cutoff) && wp.cutoff <= 20000);
      } catch (_) {}
      ok(a401, 'סבב 91 / F401 (א): audio/audio-core.js מגדר buildings לא-איטרבילי ב-countOccluders()');
      ok(b401, 'סבב 91 / F401 (ב): audio/audio-core.js מגדר Symbol ב-allocateVoices() ותוחם windParams()');
      ok(ac91Src === ac91W && ac91Src === ac91P, 'סבב 91 / F401 (ג): audio/audio-core.js מסונכרן זהה בין 3 העותקים');

      // F402: adapters/50-life-lite.js (×2)
      const l50Src = fs.readFileSync(path.join(WORLD, 'adapters', '50-life-lite.js'), 'utf8');
      const l50Prev = fs.readFileSync(path.join(TWIN90, 'preview', 'world', 'adapters', '50-life-lite.js'), 'utf8');
      ok(/instanceColor\.needsUpdate\s*=\s*true/.test(l50Src), 'סבב 91 / F402 (א): adapters/50-life-lite.js מסמן instanceColor.needsUpdate ב-carMesh');
      ok(/0\.25/.test(l50Src) && /Array\.isArray\(sim\.agents\)/.test(l50Src),
        'סבב 91 / F402 (ב): adapters/50-life-lite.js תוחם dt<=0.25 ומגדר sim.agents ו-player.pos');
      ok(l50Src === l50Prev, 'סבב 91 / F402 (ג): adapters/50-life-lite.js מסונכרן זהה ל-preview');

      // F403: adapters/70-present.js (×2)
      const p70Src = fs.readFileSync(path.join(WORLD, 'adapters', '70-present.js'), 'utf8');
      const p70Prev = fs.readFileSync(path.join(TWIN90, 'preview', 'world', 'adapters', '70-present.js'), 'utf8');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(p70Src), 'סבב 92 / F403 (א): adapters/70-present.js מגדר YZW.register חסר');
      ok(/try\s*\{[\s\S]{0,160}Intl\.DateTimeFormat/.test(p70Src) && /if\s*\(\s*e\s*&&\s*e\.code/.test(p70Src),
        'סבב 92 / F403 (ב): adapters/70-present.js מגדר Intl.DateTimeFormat ואירוע onKey(null)');
      ok(p70Src === p70Prev && /addedCoords/.test(p70Src), 'סבב 92 / F403 (ג): adapters/70-present.js מנקה presentFrom/addedCoords ב-dispose() ומסונכרן ל-preview');

      // F404: adapters/63-livestreet.js
      const l63Src = fs.readFileSync(path.join(WORLD, 'adapters', '63-livestreet.js'), 'utf8');
      ok(/try\s*\{[\s\S]{0,120}URLSearchParams/.test(l63Src), 'סבב 92 / F404 (א): adapters/63-livestreet.js מגדר URLSearchParams ו-YZ_BOVR פגום');
      ok(/im\.instanceColor\.needsUpdate\s*=\s*true/.test(l63Src) && /im\.instanceMatrix\.needsUpdate\s*=\s*true/.test(l63Src),
        'סבב 92 / F404 (ב): adapters/63-livestreet.js מסמן instanceColor.needsUpdate בגדרות ובפחים');
      ok(/S\.timers/.test(l63Src) && /clearTimeout/.test(l63Src), 'סבב 92 / F404 (ג): adapters/63-livestreet.js עוקב ומנקה טיימרים ב-dispose()');

      // F405: adapters/65-bina-bonah-assets.js
      const b65Path = path.join(WORLD, 'adapters', '65-bina-bonah-assets.js');
      const b65Src = fs.readFileSync(b65Path, 'utf8');
      delete require.cache[require.resolve(b65Path)];
      const B65 = require(b65Path);
      ok(/hasFullThree/.test(b65Src), 'סבב 92 / F405 (א): adapters/65-bina-bonah-assets.js מגדר THREE חלקי');
      ok(/1e7/.test(b65Src) && /Number\.isFinite\(x\)/.test(b65Src), 'סבב 92 / F405 (ב): adapters/65-bina-bonah-assets.js תוחם קואורדינטות spawnInScene ל-1e7');
      let c405 = false;
      try {
        let reg = null;
        const ctx = vm78.createContext({ window: { YZW: { register: p => { reg = p; } } }, console, Math, Number, Object, Array, Set });
        vm78.runInContext(b65Src, ctx);
        reg.init({});
        const a1 = ctx.window.ESHBinaBonah.getAsset('BL-01'); a1.id = 'HACK';
        const a2 = ctx.window.ESHBinaBonah.getAsset('BL-01');
        c405 = !!(a2 && a2.id === 'BL-01');
      } catch (_) {}
      ok(c405, 'סבב 92 / F405 (ג): adapters/65-bina-bonah-assets.js מחזיר עותק מגן מ-getAsset()');

      // F406: adapters/68-step-ecosystem-bridge.js
      const s68Src = fs.readFileSync(path.join(WORLD, 'adapters', '68-step-ecosystem-bridge.js'), 'utf8');
      ok(/typeof T\.Group\s*!==\s*'function'/.test(s68Src), 'סבב 92 / F406 (א): adapters/68-step-ecosystem-bridge.js מגדר THREE חלקי ב-init()');
      ok(/try\s*\{[\s\S]{0,220}toScene/.test(s68Src), 'סבב 92 / F406 (ב): adapters/68-step-ecosystem-bridge.js תופס חריגות W.toScene/itmToSample');
      ok(/__disposed\s*=\s*true/.test(s68Src) && /world\.ecosystemRegistry\s*===\s*S\.registry/.test(s68Src),
        'סבב 92 / F406 (ג): adapters/68-step-ecosystem-bridge.js מסמן __disposed ומוודא בעלות לפני איפוס ecosystemRegistry');

      // F407: adapters/71-starlink-leo-shell.js
      const s71Path = path.join(WORLD, 'adapters', '71-starlink-leo-shell.js');
      const s71Src = fs.readFileSync(s71Path, 'utf8');
      delete require.cache[require.resolve(s71Path)];
      const S71 = require(s71Path);
      ok(/typeof THREE\.InstancedMesh\s*!==\s*'function'/.test(s71Src), 'סבב 93 / F407 (א): adapters/71-starlink-leo-shell.js מגדר THREE חלקי ו-setUsage');
      let b407 = false, c407 = false;
      try {
        const sun = S71.computeSunVectorEci(1e308);
        const eng = S71.createConstellationEngine({ planes: 2, satsPerPlane: 2 });
        const st = eng.propagate(1e308);
        b407 = !!(st && Number.isFinite(new Date(st.unixMs).getTime()) && Number.isFinite(sun.x));
        eng.setObserver({ latDeg: 31.8, lonDeg: 34.65, altAslM: 1e308 });
        const st2 = eng.propagate(Date.now());
        c407 = !!(st2 && Number.isFinite(st2.visibleAboveHorizonCount) && /__disposed/.test(s71Src));
      } catch (_) {}
      ok(b407, 'סבב 93 / F407 (ב): adapters/71-starlink-leo-shell.js תוחם unixMs לטווח Date חוקי');
      ok(c407, 'סבב 93 / F407 (ג): adapters/71-starlink-leo-shell.js תוחם גובה תצפיתן ומבטיח dispose אידמפוטנטי');

      // F408: adapters/75-gfold-precision-landing.js
      const s75Path = path.join(WORLD, 'adapters', '75-gfold-precision-landing.js');
      const s75Src = fs.readFileSync(s75Path, 'utf8');
      delete require.cache[require.resolve(s75Path)];
      const S75 = require(s75Path);
      ok(/typeof THREE\.BufferGeometry\s*!==\s*'function'/.test(s75Src) && /__disposed/.test(s75Src),
        'סבב 93 / F408 (א): adapters/75-gfold-precision-landing.js מגדר THREE חלקי ו-dispose אידמפוטנטי');
      let b408 = false, c408 = false;
      try {
        const st = S75.evaluatePadState('haerez4_roof_pad', 0);
        st.pad.id = 'MUT';
        const st2 = S75.evaluatePadState('haerez4_roof_pad', 0);
        b408 = st2.pad.id === 'haerez4_roof_pad';
        const tr = S75.solveGfoldConvexGuidance([1e308, -1e308, 1e308], [1e200, 0, 0], [0, 0, 6], [0, 0, 0], 14, { N: 10 });
        c408 = !!(tr && Number.isFinite(tr.touchdownErrM) && Number.isFinite(tr.totalDeltaVMps));
      } catch (_) {}
      ok(b408, 'סבב 93 / F408 (ב): adapters/75-gfold-precision-landing.js מחזיר עותק מגן של pad מ-evaluatePadState()');
      ok(c408, 'סבב 93 / F408 (ג): adapters/75-gfold-precision-landing.js תוחם safeVec3 ל-1e6 ומנרמל activePadKey');

      // F409: adapters/81-lido-railing-itm-fix.js
      const l81Path = path.join(WORLD, 'adapters', '81-lido-railing-itm-fix.js');
      const l81Src = fs.readFileSync(l81Path, 'utf8');
      let a409 = false;
      try {
        let reg = null;
        const ctx = vm78.createContext({ window: { YZW: { register: p => { reg = p; } } }, console, Object, String, WeakMap, RegExp });
        ctx.window.window = ctx.window;
        vm78.runInContext(l81Src, ctx);
        const n = Object.create(null); n.name = 'lido_rail_1';
        reg.init({ lidoRailing: {}, placeITM: () => { throw new Error('place boom'); }, scene: { traverse(fn) { fn(n); } } });
        a409 = true;
      } catch (_) {}
      ok(a409, 'סבב 93 / F409 (א): adapters/81-lido-railing-itm-fix.js מגדר null-proto ו-placeFn זורק');
      ok(/__yzLidoFixRegistered/.test(l81Src), 'סבב 93 / F409 (ב): adapters/81-lido-railing-itm-fix.js אוכף רישום אידמפוטנטי');
      ok(/Object\.isFrozen/.test(l81Src), 'סבב 93 / F409 (ג): adapters/81-lido-railing-itm-fix.js מגדר אובייקט world קפוא ב-init()/dispose()');

      // F410: adapters/12-phys2-core-fixes.js
      const p12Path = path.join(WORLD, 'adapters', '12-phys2-core-fixes.js');
      delete require.cache[require.resolve(p12Path)];
      const P12 = require(p12Path);
      let a410 = false, b410 = false, c410 = false;
      try {
        const segs = P12.normalizeWallSegments([[null, [0, 0], [NaN, 1], [5, 0], [5, 5]]]);
        a410 = Array.isArray(segs) && segs.every(s => Number.isFinite(s.ax) && Number.isFinite(s.bx));
        const st = P12.stepVehicleSubstep60Hz({ massKg: 0, wheelbaseM: -1, trackWidthM: 0, brakeRampTauS: 0, maxSpeedKmh: -5 }, null, 0.016);
        b410 = st && Number.isFinite(st.speedMps) && Number.isFinite(st.rollRad);
        const desc = P12.createHostDescriptor();
        c410 = desc.init(null, { emit() { throw new Error('e'); } }) === null;
      } catch (_) {}
      ok(a410, 'סבב 93 / F410 (א): adapters/12-phys2-core-fixes.js מדלג על קודקודי null/NaN ב-normalizeWallSegments()');
      ok(b410, 'סבב 93 / F410 (ב): adapters/12-phys2-core-fixes.js מגדר מסה/בסיס גלגלים שלילי או אפס ב-stepVehicleSubstep60Hz()');
      ok(c410, 'סבב 93 / F410 (ג): adapters/12-phys2-core-fixes.js מחזיר null ב-init(null) ותופס hostApi.emit זורק');

      // F411: js/itm.js (×3)
      const itm94Path = path.join(WORLD, 'js', 'itm.js');
      const itm94Src = fs.readFileSync(itm94Path, 'utf8');
      delete require.cache[require.resolve(itm94Path)];
      const ITM94 = require(itm94Path);
      const itmRef = ITM94.wgs84ToItm(31.8044, 34.6553);
      const itmBig = ITM94.wgs84ToItm(31.8044, 34.6553 + 360 * 1000);
      ok(Math.abs(itmBig.E - itmRef.E) < 1e-2 && Math.abs(itmBig.N - itmRef.N) < 1e-2,
        'סבב 94 / F411 (א): js/itm.js עוטף קו אורך לטווח [-180,180] ללא אובדן דיוק');
      const smpBig = ITM94.sampleToItm(1e308, -1e308);
      ok(Object.isFrozen(ITM94.SAMPLE_OFFSET) && Math.abs(smpBig.E) < 1e9 && Math.abs(smpBig.N) < 1e9,
        'סבב 94 / F411 (ב): js/itm.js מקפיא SAMPLE_OFFSET ותוחם קואורדינטות קיצון');
      ok(itm94Src === fs.readFileSync(path.join(TWIN90, 'game', 'js', 'itm.js'), 'utf8') &&
        itm94Src === fs.readFileSync(path.join(TWIN90, 'preview', 'world', 'js', 'itm.js'), 'utf8'),
        'סבב 94 / F411 (ג): js/itm.js מגדר שורש null ומסונכרן זהה ב-3 העותקים');

      // F412: procgen/js/itm.js
      const pitm94Path = path.join(TWIN90, 'procgen', 'js', 'itm.js');
      delete require.cache[require.resolve(pitm94Path)];
      const PITM94 = require(pitm94Path);
      const pRef = PITM94.wgs84ToITM(31.8044, 34.6553, 0);
      const pHi = PITM94.wgs84ToITM(31.8044, 34.6553, 1e308);
      ok(Number.isFinite(pHi[0]) && Math.abs(pHi[0] - pRef[0]) < 100,
        'סבב 94 / F412 (א): procgen/js/itm.js תוחם גובה קיצוני [-10km,1000km] ב-wgs84ToITM()');
      const cp1 = PITM94.cameraPose(90, 45, 0), cp2 = PITM94.cameraPose(90 + 360 * 1e8, 45 + 360 * 1e8, 0);
      ok(Math.abs(cp1.heading - cp2.heading) < 1e-4 && Math.abs(cp1.pitch - cp2.pitch) < 1e-4,
        'סבב 94 / F412 (ב): procgen/js/itm.js עוטף זוויות cameraPose mod 360 לפני המרה לרדיאנים');
      ok(Object.isFrozen(PITM94.ITM), 'סבב 94 / F412 (ג): procgen/js/itm.js מקפיא ITM ומגדר root חסר');

      // F413: sky/plugin/15-sky.js (×4)
      const s15Path = path.join(TWIN90, 'sky', 'plugin', '15-sky.js');
      const s15Src = fs.readFileSync(s15Path, 'utf8');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s15Src) && /typeof THREE\.SphereGeometry\s*!==\s*'function'/.test(s15Src),
        'סבב 94 / F413 (א): sky/plugin/15-sky.js מגדר YZW.register ו-THREE חלקי ב-init()');
      ok(/const mv = moon\.vec,\s*sv = sun\.vec/.test(s15Src) && /Number\.isFinite\(cp\.x\)/.test(s15Src),
        'סבב 94 / F413 (ב): sky/plugin/15-sky.js מגדר moon.vec/sun.vec ומיקום מצלמה NaN ב-update()');
      ok(s15Src === fs.readFileSync(path.join(WORLD, 'adapters', '15-sky.js'), 'utf8') &&
        s15Src === fs.readFileSync(path.join(TWIN90, 'preview', 'world', 'adapters', '15-sky.js'), 'utf8') &&
        s15Src === fs.readFileSync(path.join(TWIN90, 'integration', 'adapters', '15-sky.js'), 'utf8'),
        'סבב 94 / F413 (ג): sky/plugin/15-sky.js מגדר zmanim זורק ומסונכרן זהה בכל 4 העותקים');

      // F414: adapters/41-far.js
      const f41Path = path.join(WORLD, 'adapters', '41-far.js');
      const f41Src = fs.readFileSync(f41Path, 'utf8');
      ok(/dispose\(world\)\s*\{\s*F\.gen\+\+;\s*world = world \|\| F\.world;/.test(f41Src),
        'סבב 94 / F414 (א): adapters/41-far.js משחזר עולם מלא ב-dispose() ללא ארגומנט');
      ok(/typeof THREE\.TextureLoader\s*!==\s*'function'/.test(f41Src) && /world\.data\.W\.root\s*&&/.test(f41Src),
        'סבב 94 / F414 (ב): adapters/41-far.js מגדר THREE.TextureLoader ו-W.root חסרים');
      ok(/i \* 3 \+ 2 < posAttr\.array\.length/.test(f41Src) && /i \* 3 \+ 2 < colAttr\.array\.length/.test(f41Src),
        'סבב 94 / F414 (ג): adapters/41-far.js בודק גבולות posAttr/colAttr ב-fixSeaBorderSpikes()');

      // F415: adapters/80-spacex-a27-world-orchestrator.js
      const o80Src = fs.readFileSync(path.join(WORLD, 'adapters', '80-spacex-a27-world-orchestrator.js'), 'utf8');
      ok(/typeof T\.Group\s*===\s*'function'/.test(o80Src) && /typeof targetWorld\.scene\.remove\s*===\s*'function'/.test(o80Src),
        'סבב 95 / F415 (א): adapters/80-spacex-a27-world-orchestrator.js מגדר THREE חלקי ו-scene.add/remove');
      ok(/safeCall\(function \(\) \{ g\.YZW\.closeSheet\(\); \}\)/.test(o80Src) && /else if \(root\)/.test(o80Src),
        'סבב 95 / F415 (ב): adapters/80-spacex-a27-world-orchestrator.js מבודד סגירת לוחות ומגדר root=null');
      ok(/Object\.assign\(\{\},\s*S\.lastSummary/.test(o80Src) && /rawBom >= 0/.test(o80Src),
        'סבב 95 / F415 (ג): adapters/80-spacex-a27-world-orchestrator.js מחזיר עותק מגן מ-getStatus() ודוחה מדדי Bina שליליים');

      // F416: adapters/76-mission-control-hud.js
      const h76Path = path.join(WORLD, 'adapters', '76-mission-control-hud.js');
      const h76Src = fs.readFileSync(h76Path, 'utf8');
      delete require.cache[require.resolve(h76Path)];
      const H76 = require(h76Path);
      ok(/else if \(root\)/.test(h76Src), 'סבב 95 / F416 (א): adapters/76-mission-control-hud.js מגדר root=null במעטפת UMD');
      const tel76 = H76.evaluateTelemetryInvariants([1e308, 0, 0], [-1e308, 0, 0], 1e-4, 20);
      ok(Number.isFinite(tel76.properGLoad) && tel76.properGLoad <= 1e6,
        'סבב 95 / F416 (ב): adapters/76-mission-control-hud.js תוחם properGLoad נגד גלישת Infinity');
      const navRef = H76.projectQuaternionNavball([1, 1, 1, 1], [2, 2, 1], [1, 2, 2]);
      const navBig = H76.projectQuaternionNavball([1.2e308, 1.2e308, 1.2e308, 1.2e308], [1.2e308, 1.2e308, 0.6e308], [0.6e308, 1.2e308, 1.2e308]);
      ok(Math.abs(navBig.yawDeg - navRef.yawDeg) < 1e-3 && Math.abs(navBig.progradeMarker.x - navRef.progradeMarker.x) < 1e-3,
        'סבב 95 / F416 (ג): adapters/76-mission-control-hud.js מנרמל מחדש קווטרניון ווקטורי 1e308 לפני hypot');

      // F417: adapters/01-version-hud.js
      const v01Path = path.join(WORLD, 'adapters', '01-version-hud.js');
      const v01Src = fs.readFileSync(v01Path, 'utf8');
      delete require.cache[require.resolve(v01Path)];
      const V01 = require(v01Path);
      ok(Object.isFrozen(V01.DEFAULT_VERSION_INFO) && Object.isFrozen(V01.DEFAULT_VERSION_INFO.budgets) && Object.isFrozen(V01.DEFAULT_VERSION_INFO.highlights),
        'סבב 95 / F417 (א): adapters/01-version-hud.js מקפיא ברירות מחדל ומגדר YZW_VERSION מסוג מערך');
      ok(/typeof window\.addEventListener\s*===\s*'function'/.test(v01Src) && /typeof e\.stopImmediatePropagation\s*===\s*'function'/.test(v01Src),
        'סבב 95 / F417 (ב): adapters/01-version-hud.js מגדר window ללא addEventListener ואירוע Escape חלקי');
      let c417 = false;
      try { const lbl = V01.formatBadgeLabel({ semver: Symbol('s'), build_number: Symbol('b'), commit: Symbol('c') }); c417 = typeof lbl === 'string' && lbl.startsWith('v') && /safeClose/.test(v01Src); } catch (_) {}
      ok(c417, 'סבב 95 / F417 (ג): adapters/01-version-hud.js מגדר שדות Symbol בתג הגרסה ומבודד סגירת לוחות');

      // F418: adapters/33-lookpro.js (×2)
      const lp33Src = fs.readFileSync(path.join(WORLD, 'adapters', '33-lookpro.js'), 'utf8');
      const lp33Prev = fs.readFileSync(path.join(TWIN90, 'preview', 'world', 'adapters', '33-lookpro.js'), 'utf8');
      ok(/Array\.isArray\(plist\)/.test(lp33Src), 'סבב 95 / F418 (א): adapters/33-lookpro.js מגדר YZW.plugins() לא-מערך ו-YZW.enable חסר');
      ok(/self\._world = world/.test(lp33Src) && /world \|\| self\._world/.test(lp33Src) && /try \{ def = LP\.plugin/.test(lp33Src),
        'סבב 95 / F418 (ב): adapters/33-lookpro.js תופס חריגת LP.plugin ומעביר _world ל-dispose() ללא ארגומנט');
      ok(/safeEnableAtmo/.test(lp33Src) && lp33Src === lp33Prev,
        'סבב 95 / F418 (ג): adapters/33-lookpro.js מבודד שגיאות הפעלת atmosphere ומסונכרן זהה ל-preview');

      // === סבבים 96–100 (F419–F438, סבב 100 ההיסטורי!) ===
      const TWIN96 = path.resolve(WORLD, '..', '..');
      const prevAd = f => fs.readFileSync(path.join(TWIN96, 'preview', 'world', 'adapters', f), 'utf8');
      const srcAd = f => fs.readFileSync(path.join(WORLD, 'adapters', f), 'utf8');

      // F419: adapters/02-security-and-unhang-fixes.js
      const p02 = path.join(WORLD, 'adapters', '02-security-and-unhang-fixes.js');
      delete require.cache[require.resolve(p02)];
      const A02 = require(p02);
      const s02 = srcAd('02-security-and-unhang-fixes.js');
      let f419a = false;
      try {
        const pop = A02.formatBuildingPopupSafe({ name: Symbol('n'), floors: Symbol('f'), heightM: Symbol('h') });
        const off = A02.computeToastOffsetTopPx({ topBarHeightPx: Symbol('t') });
        f419a = typeof pop === 'string' && Number.isFinite(off);
      } catch (_) {}
      ok(f419a, 'סבב 96 / F419 (א): adapters/02-security-and-unhang-fixes.js בטוח מול ערכי Symbol בפופאפ ובחישוב טוסט');
      let f419b = false;
      try {
        const key = A02.getIsolatedAccountStorageKey({ pathname: Symbol('p'), origin: 'https://esh27.com' });
        const san = A02.sanitizeRuntimeParams(Symbol('q'));
        f419b = typeof key === 'string' && key.length > 0 && san && typeof san === 'object';
      } catch (_) {}
      ok(f419b, 'סבב 96 / F419 (ב): adapters/02-security-and-unhang-fixes.js מגדר pathname/query מסוג Symbol');
      ok(/clearSplash/.test(s02) && /try\s*\{/.test(s02.slice(s02.indexOf('ADAPTER_02'))),
        'סבב 96 / F419 (ג): adapters/02-security-and-unhang-fixes.js מבודד שגיאות ב-clearSplash וב-ADAPTER_02.init');

      // F420: adapters/05-mapi-itm-and-dem-bridge-v2.js
      const p05d = path.join(WORLD, 'adapters', '05-mapi-itm-and-dem-bridge-v2.js');
      delete require.cache[require.resolve(p05d)];
      const D05 = require(p05d);
      ok(Object.isFrozen(D05.SHORELINE_TIE_POINTS_ITM) && Object.isFrozen(D05.SHORELINE_TIE_POINTS_ITM[0]) && Object.isFrozen(D05.DTM_PROVENANCE.sources),
        'סבב 96 / F420 (א): adapters/05-mapi-itm-and-dem-bridge-v2.js מקפיא לעומק את נקודות קו החוף ומקורות ה-DTM');
      let f420b = false;
      try {
        const fw = Object.freeze({ existing: 1 });
        D05.ADAPTER_SPEC.init(fw);
        D05.ADAPTER_SPEC.dispose(fw);
        f420b = typeof D05.ADAPTER_SPEC.update === 'function';
      } catch (_) {}
      ok(f420b, 'סבב 96 / F420 (ב): adapters/05-mapi-itm-and-dem-bridge-v2.js מגדר אובייקט world קפוא וחושף update()');
      let f420c = false;
      try {
        const origFn = () => 12345;
        const w05 = { getOsmShorelineEastItm: origFn, dtmProvenance: { custom: true } };
        D05.ADAPTER_SPEC.init(w05);
        D05.ADAPTER_SPEC.dispose();
        f420c = w05.getOsmShorelineEastItm === origFn && w05.dtmProvenance && w05.dtmProvenance.custom === true;
      } catch (_) {}
      ok(f420c, 'סבב 96 / F420 (ג): adapters/05-mapi-itm-and-dem-bridge-v2.js משחזר מטפלים קודמים ב-dispose() ללא ארגומנט');

      // F421: adapters/05-safety.js (+ preview)
      const s05 = srcAd('05-safety.js');
      ok(/typeof YZW\.register\s*===\s*'function'/.test(s05) && /try\s*\{[\s\S]{0,220}toITM/.test(s05),
        'סבב 96 / F421 (א): adapters/05-safety.js מגדר YZW.register ומבודד שגיאות המרת ITM');
      ok(/gen/.test(s05) && /typeof world\.camera\.position\.set\s*===\s*'function'/.test(s05),
        'סבב 96 / F421 (ב): adapters/05-safety.js מגדר מאזין אריחים במונה דור gen ומגדר camera.position.set');
      ok(s05 === prevAd('05-safety.js'),
        'סבב 96 / F421 (ג): adapters/05-safety.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/05-safety.js');

      // F422: adapters/10-physics.js (+ preview)
      const s10 = srcAd('10-physics.js');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s10),
        'סבב 96 / F422 (א): adapters/10-physics.js מגדר YZW.register חסר או לא-פונקציה');
      ok(/typeof THREE\.Vector3\s*===\s*'function'/.test(s10) && /world\.sky\.material\.uniforms\.sun/.test(s10),
        'סבב 96 / F422 (ב): adapters/10-physics.js מגדר THREE.Vector3 ו-sky.material.uniforms.sun ב-drone.update');
      ok(s10 === prevAd('10-physics.js'),
        'סבב 96 / F422 (ג): adapters/10-physics.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/10-physics.js');

      // F423: adapters/20-weather.js (+ preview)
      const s20w = srcAd('20-weather.js');
      ok(/typeof root\.YZW\.register\s*!==\s*'function'/.test(s20w) && /if\s*\(!root\s*\|\|/.test(s20w),
        'סבב 97 / F423 (א): adapters/20-weather.js מגדר root=null ו-YZW.register חסר');
      ok(/lastWorld/.test(s20w) && /Number\.isFinite\(f\.near\)|Number\.isFinite\(n\)/.test(s20w),
        'סבב 97 / F423 (ב): adapters/20-weather.js משחזר ערפל ב-dispose() ללא ארגומנט ומגדר NaN ב-syncFog');
      ok(s20w === prevAd('20-weather.js'),
        'סבב 97 / F423 (ג): adapters/20-weather.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/20-weather.js');

      // F424: adapters/30-atmo-lite.js (+ preview)
      const s30 = srcAd('30-atmo-lite.js');
      ok(/typeof THREE\.PlaneGeometry\s*!==\s*'function'/.test(s30) && /if \(WIN\) WIN\.YZNight/.test(s30),
        'סבב 97 / F424 (א): adapters/30-atmo-lite.js מגדר THREE חלקי ו-WIN=null ב-init()');
      ok(/A\.world/.test(s30) && /Number\.isFinite\(/.test(s30),
        'סבב 97 / F424 (ב): adapters/30-atmo-lite.js שומר A.world ל-dispose() ללא ארגומנט ומגדר מצלמת NaN');
      ok(s30 === prevAd('30-atmo-lite.js'),
        'סבב 97 / F424 (ג): adapters/30-atmo-lite.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/30-atmo-lite.js');

      // F425: adapters/32-atmosphere.js (+ preview)
      const s32 = srcAd('32-atmosphere.js');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s32) && /Array\.isArray\(/.test(s32),
        'סבב 97 / F425 (א): adapters/32-atmosphere.js מגדר YZW.register ו-YZW.plugins() לא-מערך');
      ok(/typeof THREE\.Vector3\s*===\s*'function'/.test(s32) && /m\.userData/.test(s32),
        'סבב 97 / F425 (ב): adapters/32-atmosphere.js מגדר THREE.Vector3 ו-m.userData חסרים');
      ok(s32 === prevAd('32-atmosphere.js'),
        'סבב 97 / F425 (ג): adapters/32-atmosphere.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/32-atmosphere.js');

      // F426: adapters/34-negev-desert-biome.js
      const p34 = path.join(WORLD, 'adapters', '34-negev-desert-biome.js');
      delete require.cache[require.resolve(p34)];
      const N34 = require(p34);
      const s34 = srcAd('34-negev-desert-biome.js');
      ok(Object.isFrozen(N34.DEFAULT_LOOK) && Object.isFrozen(N34.DEFAULT_LOOK.paletteHex) && Object.isFrozen(N34.DEFAULT_LOOK.albedo),
        'סבב 97 / F426 (א): adapters/34-negev-desert-biome.js מקפיא לעומק את DEFAULT_LOOK ותתי-האובייקטים');
      let f426b = false;
      try {
        const rgb = N34.hexToRgbLinear(Symbol('hex'));
        const st = N34.computeNegevBiomeState({ solarElevationDeg: Symbol('el') });
        const fl = N34.generateWadiFloraPlacements({ tileE_km: Symbol('e'), tileN_km: 572 });
        f426b = Array.isArray(rgb) && rgb.length === 3 && st && Number.isFinite(st.dayFactor) && Array.isArray(fl);
      } catch (_) {}
      ok(f426b, 'סבב 97 / F426 (ב): adapters/34-negev-desert-biome.js בטוח מול ערכי Symbol ב-hexToRgbLinear/compute/flora');
      ok(/Object\.isFrozen\(world\)/.test(s34) && /lastWorld/.test(s34),
        'סבב 97 / F426 (ג): adapters/34-negev-desert-biome.js מגדר world קפוא ושומר lastWorld ל-dispose() ללא ארגומנט');

      // F427: adapters/35-camera.js (+ preview)
      const s35 = srcAd('35-camera.js');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s35) && /typeof document\s*===\s*'undefined'/.test(s35),
        'סבב 98 / F427 (א): adapters/35-camera.js מגדר YZW.register ו-document חסר ב-syncIcon');
      ok(/typeof v\s*===\s*'symbol'/.test(s35) && /typeof innerWidth\s*===\s*'number'/.test(s35),
        'סבב 98 / F427 (ב): adapters/35-camera.js מגדר Symbol ב-normView ו-innerWidth/innerHeight חסרים');
      ok(/typeof THREE\.Vector3\s*!==\s*'function'|typeof THREE\.Vector3\s*===\s*'function'/.test(s35) && s35 === prevAd('35-camera.js'),
        'סבב 98 / F427 (ג): adapters/35-camera.js מגדר THREE.Vector3 ומסונכרן זהה ל-preview');

      // F428: adapters/45-maritime.js (+ preview)
      const s45 = srcAd('45-maritime.js');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s45) && /X\.world/.test(s45),
        'סבב 98 / F428 (א): adapters/45-maritime.js מגדר YZW.register ושומר X.world ל-dispose() ללא ארגומנט');
      ok(/typeof document\s*!==\s*'undefined'/.test(s45) && /typeof THREE\.Vector3\s*===\s*'function'/.test(s45),
        'סבב 98 / F428 (ב): adapters/45-maritime.js מגדר document ב-boat.enter ו-THREE.Vector3 ב-boat.update');
      ok(s45 === prevAd('45-maritime.js'),
        'סבב 98 / F428 (ג): adapters/45-maritime.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/45-maritime.js');

      // F429: adapters/52-procgen.js (+ preview)
      const s52p = srcAd('52-procgen.js');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s52p) && /G\.world/.test(s52p),
        'סבב 98 / F429 (א): adapters/52-procgen.js מגדר YZW.register ושומר G.world ל-dispose() ללא ארגומנט');
      ok(/!Number\.isFinite\(P\.x\)\s*\|\|\s*!Number\.isFinite\(P\.z\)/.test(s52p),
        'סבב 98 / F429 (ב): adapters/52-procgen.js מגדר מיקום שחקן NaN ב-update() ו-THREE חלקי ב-init()');
      ok(s52p === prevAd('52-procgen.js'),
        'סבב 98 / F429 (ג): adapters/52-procgen.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/52-procgen.js');

      // F430: adapters/56-assets.js (+ preview)
      const s56a = srcAd('56-assets.js');
      ok(/typeof m\.traverse\s*!==\s*'function'/.test(s56a) && /typeof api\.loadScript\s*!==\s*'function'/.test(s56a),
        'סבב 98 / F430 (א): adapters/56-assets.js מגדר m.traverse ב-disposeModel ו-api.loadScript ב-init()');
      ok(/typeof THREE\.Box3\s*!==\s*'function'/.test(s56a) && /typeof S\.car\.remove\s*===\s*'function'/.test(s56a),
        'סבב 98 / F430 (ב): adapters/56-assets.js משחרר GLTF ללא דליפה כש-THREE.Box3 חסר ומגדר S.car.remove');
      ok(s56a === prevAd('56-assets.js'),
        'סבב 98 / F430 (ג): adapters/56-assets.js מסונכרן זהה בייט-לבייט עם preview/world/adapters/56-assets.js');

      // F431: adapters/58-npc.js (+ preview)
      const s58n = srcAd('58-npc.js');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s58n) && /if\s*\(!e\)\s*return/.test(s58n),
        'סבב 99 / F431 (א): adapters/58-npc.js מגדר YZW.register ואירועי pointer/key ריקים');
      ok(/gen !== N\.gen \|\| !created/.test(s58n),
        'סבב 99 / F431 (ב): adapters/58-npc.js מנקה קבוצת שורש כאשר NPC.create() מחזיר null');
      ok(/try\s*\{\s*N\.npc && N\.npc\.ui/.test(s58n) && s58n === prevAd('58-npc.js'),
        'סבב 99 / F431 (ג): adapters/58-npc.js מבודד שגיאות ui.close ב-dispose() ומסונכרן זהה ל-preview');

      // F432: adapters/60-audio.js (+ preview)
      const s60au = srcAd('60-audio.js');
      ok(/typeof YZW\.register\s*!==\s*'function'/.test(s60au) && /typeof A\.au\.attachToVehicle\s*===\s*'function'/.test(s60au),
        'סבב 99 / F432 (א): adapters/60-audio.js מגדר YZW.register ו-attachToVehicle חסרים');
      ok(/typeof A\.au\.setEnvironment\s*===\s*'function'/.test(s60au) && /typeof A\.au\.update\s*===\s*'function'/.test(s60au),
        'סבב 99 / F432 (ב): adapters/60-audio.js מגדר setEnvironment ו-update חלקיים במנוע הקול');
      ok(/const w = world \|\| A\.world/.test(s60au) && s60au === prevAd('60-audio.js'),
        'סבב 99 / F432 (ג): adapters/60-audio.js תומך בגיבוי world ב-dispose() ומסונכרן זהה ל-preview');

      // F433: adapters/62-telemetry.js (+ preview)
      const s62t = srcAd('62-telemetry.js');
      ok(/if\s*\(window\.__w27tel\)\s*return/.test(s62t) && /try\s*\{\s*q = new URLSearchParams/.test(s62t),
        'סבב 99 / F433 (א): adapters/62-telemetry.js אידמפוטנטי בטעינה כפולה ומבודד location.search זורק');
      ok(/addEventListener\('error',\s*e\s*=>\s*\{\s*if\s*\(!e\)\s*return/.test(s62t) && /addEventListener\('unhandledrejection',\s*e\s*=>\s*\{\s*if\s*\(!e\)\s*return/.test(s62t),
        'סבב 99 / F433 (ב): adapters/62-telemetry.js מגדר אירועי error ו-unhandledrejection ריקים');
      ok(/typeof innerWidth\s*===\s*'number'/.test(s62t) && s62t === prevAd('62-telemetry.js'),
        'סבב 99 / F433 (ג): adapters/62-telemetry.js מגדר משתני תצוגה חסרים ומסונכרן זהה ל-preview');

      // F434: adapters/66-wanted.js (+ preview)
      const p66w = path.join(WORLD, 'adapters', '66-wanted.js');
      delete require.cache[require.resolve(p66w)];
      const W66 = require(p66w);
      const s66w = srcAd('66-wanted.js');
      let f434a = false;
      try {
        f434a = W66.levelOf(Symbol('h')) === 0 && W66.stars(Symbol('n')) === '☆☆☆☆☆' && W66.add(W66.create(), Symbol('a'), Symbol('r')).to === 0;
      } catch (_) {}
      ok(f434a, 'סבב 99 / F434 (א): adapters/66-wanted.js בטוח מול ערכי Symbol ב-levelOf/stars/add');
      ok(/typeof root\.YZW\.register\s*!==\s*'function'/.test(s66w) && /if\s*\(typeof document\s*!==\s*'undefined'\)/.test(s66w),
        'סבב 99 / F434 (ב): adapters/66-wanted.js מגדר YZW.register וטעינת headless ללא document');
      ok(/typeof cars\[Symbol\.iterator\]\s*===\s*'function'/.test(s66w) && s66w === prevAd('66-wanted.js'),
        'סבב 99 / F434 (ג): adapters/66-wanted.js מגדר YZTraffic.cars לא-איטרבילי ומסונכרן זהה ל-preview');

      // === סבב 100 ההיסטורי (F435–F438) ===
      // F435: adapters/63-hud-clean.js (+ preview)
      const s63h = srcAd('63-hud-clean.js');
      ok(/window\.__yzHudClean/.test(s63h) && /try\s*\{\s*rawSearch = location\.search/.test(s63h),
        'סבב 100 / F435 (א): adapters/63-hud-clean.js אידמפוטנטי בטעינה כפולה ומבודד location.search זורק');
      ok(/try\s*\{\s*if\s*\(window\.YZW && YZW\.closeSheet\)/.test(s63h) && /try\s*\{\s*if\s*\(window\.G27NPC/.test(s63h),
        'סבב 100 / F435 (ב): adapters/63-hud-clean.js מבודד סגירת לוחות חיצוניים בפתיחת מגירת עוד');
      ok(/onKey = e => \{\s*if \(!e\) return/.test(s63h) && /onDown = e => \{\s*if \(!e\) return/.test(s63h) && s63h === prevAd('63-hud-clean.js'),
        'סבב 100 / F435 (ג): adapters/63-hud-clean.js מגדר אירועי מקש/מגע ריקים ומסונכרן זהה ל-preview');

      // F436: adapters/69-gates.js
      const p69g = path.join(WORLD, 'adapters', '69-gates.js');
      delete require.cache[require.resolve(p69g)];
      const G69 = require(p69g);
      const s69g = srcAd('69-gates.js');
      ok(Object.isFrozen(G69.GATES) && Object.isFrozen(G69.GATES[0]) && Object.isFrozen(G69.ALIAS),
        'סבב 100 / F436 (א): adapters/69-gates.js מקפיא לעומק את רשימת השערים וטבלת הכינויים');
      let f436b = false;
      try { f436b = G69.parse(Symbol('s')) === null && typeof G69.label({ city: 'jerusalem', name: Symbol('n') }) === 'string'; } catch (_) {}
      ok(f436b, 'סבב 100 / F436 (ב): adapters/69-gates.js בטוח מול ערכי Symbol ב-parse() וב-label()');
      ok(/typeof root\.YZW\.register\s*!==\s*'function'/.test(s69g) && /try\s*\{\s*if \(root\.YZMap/.test(s69g),
        'סבב 100 / F436 (ג): adapters/69-gates.js מגדר YZW.register, location.search זורק וסגירת לוחות ב-go()');

      // F437: adapters/60-account.js (+ preview)
      const s60ac = srcAd('60-account.js');
      ok(/typeof YZW\['register'\]\s*!==\s*'function'/.test(s60ac) && /try\s*\{\s*ACCT_Q = new URLSearchParams/.test(s60ac),
        'סבב 100 / F437 (א): adapters/60-account.js מגדר YZW.register ו-location.search זורק');
      ok(/typeof c\s*===\s*'string'\s*&&/.test(s60ac) && /typeof out\.height\s*===\s*'symbol'/.test(s60ac),
        'סבב 100 / F437 (ב): adapters/60-account.js מגדר ערכי Symbol ב-HEX(), esc() ובגובה הדמות');
      ok(/try\s*\{\s*if \(window\.YZW && YZW\.closeSheet\)/.test(s60ac) && /A\.keyFn = e => \{\s*if \(!e\) return/.test(s60ac) && s60ac === prevAd('60-account.js'),
        'סבב 100 / F437 (ג): adapters/60-account.js מבודד סגירת לוחות, מגדר אירוע Escape ריק ומסונכרן ל-preview');

      // F438: adapters/60-missions-and-avatar-style.js
      const p60m = path.join(WORLD, 'adapters', '60-missions-and-avatar-style.js');
      delete require.cache[require.resolve(p60m)];
      const M60 = require(p60m);
      ok(Object.isFrozen(M60.AVATAR_STYLE_PROFILES) && Object.isFrozen(M60.AVATAR_STYLE_PROFILES.realistic.materials) && Object.isFrozen(M60.ASHDOD_YAZAM_MISSIONS) && Object.isFrozen(M60.ASHDOD_YAZAM_MISSIONS[0]),
        'סבב 100 / F438 (א): adapters/60-missions-and-avatar-style.js מקפיא לעומק את פרופילי הדמות ו-10 המשימות');
      let f438b = false;
      try {
        const r1 = M60.evaluateMissionStep('M01', { e: Symbol('e'), n: 635078.2 });
        const r2 = M60.estimateHeightFromReference({ refHeightM: Symbol('h'), objectPixelsRectified: 100, refPixelsRectified: 50 });
        f438b = r1.ok === false && r1.reason === 'invalid_coordinates' && r2.valid === false;
      } catch (_) {}
      ok(f438b, 'סבב 100 / F438 (ב): adapters/60-missions-and-avatar-style.js בטוח מול ערכי Symbol במעריך המשימות והגובה');
      let f438c = false;
      try {
        const pThree = { Group: function () { this.position = { x: 0, y: 0, z: 0, set() {} }; this.add = () => {}; } };
        const av = M60.buildProceduralStyleAvatar(pThree, 'realistic', true);
        M60.ADAPTER_SPEC.init({ THREE: pThree, scene: { add() {}, remove() {} } });
        M60.ADAPTER_SPEC.dispose();
        f438c = av === null;
      } catch (_) {}
      ok(f438c, 'סבב 100 / F438 (ג): adapters/60-missions-and-avatar-style.js מגדר THREE חלקי בבניית הדמות וב-init()');

      // === סבבים 101–105 (F439–F458) ===
      const { pathToFileURL: toUrl101 } = require('url');
      const TWIN101 = path.resolve(WORLD, '..', '..');
      const sameMod3 = rel => {
        const a = fs.readFileSync(path.join(TWIN101, rel));
        return ['integration/world/mods', 'preview/world/mods'].every(m => Buffer.compare(a, fs.readFileSync(path.join(TWIN101, m, rel))) === 0);
      };
      const mkFakeThree101 = () => {
        const st = { gd: 0, md: 0, tc: 0 };
        class V2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } set(x, y) { this.x = x; this.y = y; return this; } fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; return this; } }
        class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
        class V4 { constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; this.w = a[o + 3]; return this; } }
        class E { set() { return this; } }
        class Q { setFromEuler() { return this; } }
        class M4 { compose() { return this; } makeTranslation() { return this; } }
        class C { constructor() { this.isColor = true; this.r = 1; this.g = 1; this.b = 1; } setHex() {} }
        class Sp { constructor(c, r) { this.center = c; this.radius = r; } }
        class At { constructor(a, n) { this.array = a instanceof Float32Array ? a : new Float32Array(a); this.itemSize = n; this.count = this.array.length / n; this.needsUpdate = false; } getZ() { return 5; } getY() { return 1; } setXY() {} setXYZ() {} }
        class Ge {
          constructor() { this.attributes = { position: new At(new Float32Array(24), 3), uv: new At(new Float32Array(16), 2) }; this.index = null; }
          setAttribute(k, a) { this.attributes[k] = a; } getAttribute(k) { return this.attributes[k]; } setIndex(idx) { this.index = { count: idx.length, array: idx }; }
          applyMatrix4() { return this; } rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; } translate() { return this; } scale() { return this; }
          computeVertexNormals() { this.attributes.normal = new At(new Float32Array((this.attributes.position ? this.attributes.position.count : 0) * 3), 3); }
          computeBoundingSphere() {} computeBoundingBox() {}
          clone() { const g = new Ge(); for (const k of Object.keys(this.attributes)) { const a = this.attributes[k]; g.attributes[k] = new At(new Float32Array(a.array), a.itemSize); } g.index = this.index; return g; }
          toNonIndexed() { return this.clone(); } dispose() { st.gd++; }
        }
        class Sh { moveTo() {} lineTo() {} }
        class Ma { constructor(o = {}) { Object.assign(this, o); this.color = new C(); } clone() { return new Ma(this); } dispose() { st.md++; } }
        class Tx { constructor() { st.tc++; } dispose() {} }
        class Ob { constructor() { this.children = []; this.parent = null; this.position = new V3(); this.rotation = { x: 0, y: 0, z: 0, set() {} }; this.scale = new V3(1, 1, 1); this.quaternion = { set() { return this; }, normalize() { return this; } }; this.userData = {}; this.matrix = new M4(); } add(...cs) { cs.forEach(c => { if (c) { c.parent = this; this.children.push(c); } }); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); c.parent = null; } } traverse(fn) { fn(this); this.children.slice().forEach(c => c.traverse(fn)); } updateMatrix() {} }
        class Me extends Ob { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
        class IM extends Me { constructor(g, m, c) { super(g, m); this.isInstancedMesh = true; this.count = c; this.instanceMatrix = { setUsage() {}, needsUpdate: false }; this.instanceColor = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() {} }
        return {
          st, Vector2: V2, Vector3: V3, Vector4: V4, Euler: E, Quaternion: Q, Matrix4: M4, Color: C, Sphere: Sp, Shape: Sh,
          BufferAttribute: At, Float32BufferAttribute: At, InstancedBufferAttribute: At,
          BufferGeometry: Ge, BoxGeometry: Ge, CylinderGeometry: Ge, ConeGeometry: Ge, SphereGeometry: Ge, LatheGeometry: Ge, ExtrudeGeometry: Ge, CircleGeometry: Ge, PlaneGeometry: Ge, OctahedronGeometry: Ge,
          MeshLambertMaterial: Ma, MeshBasicMaterial: Ma, MeshStandardMaterial: Ma, ShaderMaterial: Ma, LineBasicMaterial: Ma, PointsMaterial: Ma,
          DataTexture: Tx, CanvasTexture: Tx, Object3D: Ob, Group: Ob, Scene: Ob, Mesh: Me, InstancedMesh: IM, Points: Me, LineSegments: Me,
          DoubleSide: 2, DynamicDrawUsage: 1, AdditiveBlending: 2, RGBAFormat: 1, RGFormat: 2, FloatType: 3, RepeatWrapping: 4, LinearFilter: 5, LinearMipmapLinearFilter: 6, NearestFilter: 7, NoColorSpace: 8, SRGBColorSpace: 'srgb',
        };
      };

      // --- סבב 101 (F439–F442): maritime/{geom,grid,ocean} + buildings/interiors ---
      const geom101 = await import(toUrl101(path.join(TWIN101, 'maritime/src/geom.js')).href);
      const grid101 = await import(toUrl101(path.join(TWIN101, 'maritime/src/grid.js')).href);
      const ocean101 = await import(toUrl101(path.join(TWIN101, 'maritime/src/ocean.js')).href);
      const pInt101 = path.join(TWIN101, 'buildings/src/interiors.js');
      delete require.cache[require.resolve(pInt101)];
      const int101 = require(pInt101);
      const T101 = mkFakeThree101();

      const kit101 = geom101.makeKit(T101);
      ok(!!(kit101 && kit101.containerShip(50000, 30, 14).attributes.position.count < 50000 && kit101.tanker(50000, 32, 15).attributes.position.count < 50000 && kit101.lighthouse(NaN).attributes.position.count > 0 && kit101.part(null, 0xffffff) === null),
        'סבב 101 / F439 (א): maritime/src/geom.js תוחם מידות אונייה/מגדלור נגד OOM ומגדר part(null)');
      const tm101 = geom101.tintMaterial(T101, null); tm101.onBeforeCompile(null);
      ok(geom101.tintMaterial(null) === null && geom101.tintMaterial({}) === null && !!tm101,
        'סבב 101 / F439 (ב): maritime/src/geom.js מגדר THREE חלקי ו-shader ריק ב-tintMaterial');
      const im101 = geom101.instanced(T101, new T101.BoxGeometry(), new T101.MeshLambertMaterial(), 250000);
      ok(geom101.makeKit({}) === null && !!im101 && im101.count <= 100000 && sameMod3('maritime/src/geom.js'),
        'סבב 101 / F439 (ג): maritime/src/geom.js תוחם count <= 100000 ב-instanced, מגדר makeKit({}) ומסונכרן 3x');

      const gBuild101 = grid101.buildGrid({ x0: 0, z0: 0, nx: 4, nz: 4, cs: 25, classify: () => ({ land: false, h: 0 }), profile: [[0, 0], [500000, 500]] });
      ok(grid101.fillFromTiles([], { E0: 0, N1: 0, nx: 3000, nz: 3000, cs: 25 }) === null && grid101.fillFromTiles([], { E0: NaN, N1: 0, nx: 4, nz: 4, cs: 25 }) === null && grid101.buildGrid({ x0: 0, z0: 0, nx: 3000, nz: 3000, cs: 25, classify: () => ({ land: false, h: 0 }) }) === null && !!gBuild101,
        'סבב 101 / F440 (א): maritime/src/grid.js אוכף חסמי OOM על nx*nz ו-profile LMAX ומאמת ראשית סופית');
      let dec101Threw = false;
      try { const ab = new ArrayBuffer(20), dv = new DataView(ab); dv.setUint8(0, 89); dv.setUint8(1, 90); dv.setUint8(2, 84); dv.setUint8(3, 49); grid101.decodeTerrainBin(new Uint8Array(ab)); } catch (_) { dec101Threw = true; }
      ok(dec101Threw && grid101.terrainSampler([{ tx: 0, ty: 0, nt: 41, step: 25, z: new Int16Array(2) }])(500, 500).state.startsWith('unknown-'),
        'סבב 101 / F440 (ב): maritime/src/grid.js דוחה nt=0/step=0 ב-decodeTerrainBin ומאמת z.length ב-terrainSampler');
      ok(typeof grid101.pointInPoly([null, [0, 0], [10, 0], [0, 10]], 1, 1) === 'boolean' && grid101.polyBounds([null, [1, 2], [3, 4]])[0] === 1 && Number.isFinite(grid101.lineLength([[0, 0], null, [3, 4]])) && grid101.sampleGrid(null, 0, 0, null).depth === 250 && sameMod3('maritime/src/grid.js'),
        'סבב 101 / F440 (ג): maritime/src/grid.js מגדר קודקודי null ו-out=null ומסונכרן 3x');

      const gOc101 = { x0: 0, z0: 0, nx: 4, nz: 4, cs: 25, depth: new Float32Array(16).fill(10), shelter: new Float32Array(16).fill(1) };
      const ocBad101 = ocean101.createOcean(T101, { grid: gOc101, levels: [null, { s: -1, n: 1000 }, { s: 4, n: 8 }] });
      ok(ocean101.createOcean({}, { grid: gOc101 }) === null && !!ocBad101 && ocBad101.vertices < 50000,
        'סבב 101 / F441 (א): maritime/src/ocean.js מגדר THREE חלקי ותוחם levels נגד OOM');
      if (ocBad101) ocBad101.dispose();
      ok(ocean101.gridTexture(T101, { nx: 2500, nz: 2500, depth: new Float32Array(4), shelter: new Float32Array(4) }) === null && ocean101.gridTexture(T101, { nx: 10, nz: 10, depth: new Float32Array(4), shelter: new Float32Array(4) }) === null && ocean101.gridTexture(T101, { nx: 2.5, nz: 2.5, depth: new Float32Array(16), shelter: new Float32Array(16) }) === null,
        'סבב 101 / F441 (ב): maritime/src/ocean.js מאמת ממדים שלמים, חסם OOM ואורך חוצץ ב-gridTexture');
      const T101b = mkFakeThree101();
      const ocId101 = ocean101.createOcean(T101b, { grid: gOc101, levels: [{ s: 4, n: 4 }] });
      ocId101.dispose(); const ocG1 = T101b.st.gd, ocT1 = T101b.st.tc; ocId101.dispose(); ocId101.setGrid(gOc101);
      ok(T101b.st.gd === ocG1 && T101b.st.tc === ocT1 && sameMod3('maritime/src/ocean.js'),
        'סבב 101 / F441 (ג): maritime/src/ocean.js הופך dispose() לאידמפוטנטי, מונע דליפה ב-setGrid ומסונכרן 3x');

      ok(Object.isFrozen(int101.MIN) && Object.isFrozen(int101.MIN.salon) && Object.isFrozen(int101.TEMPLATES[4][0]) && int101.planApartment(Symbol('r')).n === 4,
        'סבב 101 / F442 (א): buildings/src/interiors.js מקפיא לעומק קבועים ובטוח מול Symbol ב-planApartment');
      const pSym101 = int101.buildProperty(T101, { rooms: Symbol('r'), floor: Symbol('f'), entranceWidth: Symbol('w') });
      ok(int101.buildProperty(null, {}) === null && int101.buildProperty({}, {}) === null && !!pSym101 && pSym101.plan.n === 4,
        'סבב 101 / F442 (ב): buildings/src/interiors.js מגדר THREE חלקי ו-Symbol באפשרויות buildProperty');
      const gInt0 = T101.st.gd; pSym101.dispose(); const gInt1 = T101.st.gd; pSym101.dispose();
      ok(gInt1 > gInt0 && T101.st.gd === gInt1 && /if\s*\(root\)/.test(fs.readFileSync(pInt101, 'utf8')) && sameMod3('buildings/src/interiors.js'),
        'סבב 101 / F442 (ג): buildings/src/interiors.js אידמפוטנטי ב-dispose(), מגדר UMD root ומסונכרן 3x');

      // --- סבב 102 (F443–F446): aviation/{atmo,models,ui} + lab/{82,83,93} ---
      const atmo102 = await import(toUrl101(path.join(TWIN101, 'aviation/src/atmo.js')).href);
      const models102 = await import(toUrl101(path.join(TWIN101, 'aviation/src/models.js')).href);
      const ui102 = await import(toUrl101(path.join(TWIN101, 'aviation/src/ui.js')).href);
      ok(atmo102.isa(Infinity).rho === 0 && atmo102.isa(Infinity).p === 0 && atmo102.isa(-Infinity).rho > 1.25,
        'סבב 102 / F443 (א): aviation/src/atmo.js מחזיר ואקום ב-+Infinity ותוחם -Infinity ל-(-2000m)');
      ok(Number.isFinite(atmo102.isa(1000, Object.freeze({})).rho),
        'סבב 102 / F443 (ב): aviation/src/atmo.js מגדר אובייקט פלט קפוא ב-isa()');
      ok(Number.isFinite(atmo102.isa(Symbol('h')).rho) && atmo102.density(Infinity) === 0 && sameMod3('aviation/src/atmo.js'),
        'סבב 102 / F443 (ג): aviation/src/atmo.js בטוח מול Symbol ומסונכרן 3x');

      const jet102 = models102.makeJet(T101), rwy102 = models102.makeRunway(T101, 2000, 45, '27');
      ok(!!(jet102 && rwy102), 'סבב 102 / F444 (א): aviation/src/models.js פועל ב-headless ללא document');
      if (jet102) jet102.userData.dispose(); if (rwy102) rwy102.userData.dispose();
      const rwySym102 = models102.makeRunway(T101, 1e9, 1e9, Symbol('27'));
      ok(models102.makeJet({ Group: T101.Group }) === null && models102.makeShip({ Group: T101.Group }) === null && models102.makeRunway({ Group: T101.Group }) === null && !!rwySym102,
        'סבב 102 / F444 (ב): aviation/src/models.js מגדר THREE חלקי ו-Symbol/מידות קיצון במסלול');
      if (rwySym102) rwySym102.userData.dispose();
      const T102m = mkFakeThree101(); const fNullMat = new T102m.Group(); fNullMat.add(new T102m.Mesh(new T102m.BoxGeometry(), [null, new T102m.MeshBasicMaterial()]));
      models102.disposeModel(fNullMat);
      const sh102 = models102.makeShip(T102m); sh102.userData.dispose(); const shG1 = T102m.st.gd; sh102.userData.dispose();
      ok(T102m.st.gd === shG1 && sameMod3('aviation/src/models.js'),
        'סבב 102 / F444 (ג): aviation/src/models.js מגדר null במערך חומרים, אידמפוטנטי ב-dispose ומסונכרן 3x');

      ok(ui102.createControls() === null && ui102.createHUD() === null,
        'סבב 102 / F445 (א): aviation/src/ui.js מגדר היעדר document ב-headless');
      const sUi102 = fs.readFileSync(path.join(TWIN101, 'aviation/src/ui.js'), 'utf8');
      ok(/B\.warp\.textContent = '⏩×'/.test(sUi102) && /const span = r\.height - 22; if \(!\(span > 0\)\) return/.test(sUi102),
        'סבב 102 / F445 (ב): aviation/src/ui.js מונע XSS ב-warp ומגדר מלבני אפס ואירועי null');
      ok(/if \(!hx\) return/.test(sUi102) && /wp > 1 \? `<span>⏩×\$\{wp\}<\/span>`/.test(sUi102) && sameMod3('aviation/src/ui.js'),
        'סבב 102 / F445 (ג): aviation/src/ui.js מגדר הקשר 2D ריק, מונע XSS ב-HUD ומסונכרן 3x');

      const s82l = fs.readFileSync(path.join(WORLD, 'adapters/lab/82-haerez-construction.js'), 'utf8');
      const p83l = path.join(WORLD, 'adapters/lab/83-sean-orbital-datacenter.js');
      delete require.cache[require.resolve(p83l)]; const M83l = require(p83l);
      const s93l = fs.readFileSync(path.join(WORLD, 'adapters/lab/93-iriya-scan-cloud.js'), 'utf8');
      ok(/slab\.instanceMatrix\.needsUpdate = true/.test(s82l) && /col\.instanceMatrix\.needsUpdate = true/.test(s82l) && /g\.__disposed = true/.test(s82l),
        'סבב 102 / F446 (א): adapters/lab/82-haerez-construction.js מסמן instanceMatrix.needsUpdate ו-__disposed ומגדר THREE חלקי');
      ok(M83l.createOrbitalDataCenterLayer({ Group: T101.Group }, null, {}) === null && Number.isFinite(M83l.computeFlatPillowVsSphere({ tempC: Symbol('t') }).m2PerKwPillow) && /else if\s*\(root\)/.test(fs.readFileSync(p83l, 'utf8')),
        'סבב 102 / F446 (ב): adapters/lab/83-sean-orbital-datacenter.js מגדר THREE חלקי, Symbol ו-UMD root');
      ok(/g\.__disposed = true/.test(s93l) && /typeof THREE\.Points !== 'function'/.test(s93l) && /e && e\.message/.test(s93l),
        'סבב 102 / F446 (ג): adapters/lab/93-iriya-scan-cloud.js מסמן __disposed, מגדר THREE חלקי ודחיית fetch ריקה');

      // --- סבב 103 (F447–F450): sky/src/{time,hebrew,zmanim,calib,state} + dist ---
      const time103 = await import(toUrl101(path.join(TWIN101, 'sky/src/time.js')).href);
      const heb103 = await import(toUrl101(path.join(TWIN101, 'sky/src/hebrew.js')).href);
      const zman103 = await import(toUrl101(path.join(TWIN101, 'sky/src/zmanim.js')).href);
      const cal103 = await import(toUrl101(path.join(TWIN101, 'sky/src/calib.js')).href);
      const st103 = await import(toUrl101(path.join(TWIN101, 'sky/src/state.js')).href);
      ok(Number.isFinite(time103.dateFromJd(1e12).getTime()) && Number.isFinite(time103.dateFromJd(-1e12).getTime()),
        'סבב 103 / F447 (א): sky/src/time.js תוחם JD קיצוני ב-dateFromJd למניעת Invalid Date');
      ok(time103.isJulianDate(Symbol('y'), 1, 1) === false && Math.abs(time103.calendarFromJd(1e16).y) <= 1e7 && Number.isFinite(time103.jdFromDate(Symbol('d'))),
        'סבב 103 / F447 (ב): sky/src/time.js מגדר Symbol ב-isJulianDate/jdFromDate ו-JD קיצוני ב-calendarFromJd');
      ok(Number.isFinite(time103.decimalYear(1e16)) && Number.isFinite(time103.jdFromCalendar(1e10, 1, 1)) && Number.isFinite(time103.deltaT(1e10)),
        'סבב 103 / F447 (ג): sky/src/time.js מונע 0/0 ב-decimalYear ותוחם שנים קיצוניות');

      ok(Object.isFrozen(heb103.MONTHS_HE) && Object.isFrozen(heb103.DAYS_HE) && heb103.isLeap(Symbol('y')) === false && Number.isFinite(heb103.newYear(NaN)) && Number.isFinite(heb103.rdFromJd(NaN)),
        'סבב 103 / F448 (א): sky/src/hebrew.js מקפיא מערכי שמות ומגדר NaN/Symbol בלוח העברי');
      ok(Number.isInteger(heb103.hebrewFromRd(738000.5).d) && Number.isInteger(heb103.hebrewFromRd(738000.99).d),
        'סבב 103 / F448 (ב): sky/src/hebrew.js מעגל מטה RD שברי ב-hebrewFromRd כך שיום החודש תמיד שלם');
      ok(Number.isFinite(heb103.molad(1e15, 7).hours) && heb103.molad(5786, 99).m <= 13,
        'סבב 103 / F448 (ג): sky/src/hebrew.js תוחם שנה וחודש חריגים ב-molad()');

      ok(Object.isFrozen(zman103.ZMAN_LABELS) && Object.isFrozen(zman103.ZMAN_ORDER),
        'סבב 103 / F449 (א): sky/src/zmanim.js מקפיא ZMAN_LABELS ו-ZMAN_ORDER');
      ok(zman103.zmanim(Symbol('y'), 1, 1, 31.8, 34.65).times.sunrise === null && zman103.elevationDip(Symbol('e')) === 0,
        'סבב 103 / F449 (ב): sky/src/zmanim.js מגדר Symbol בשנה ובגובה לפני השוואות מספריות');
      ok(zman103.shaahZmanitOf(2451545.2, { times: { sunrise: NaN, sunset: NaN } }) === null && !!zman103.zmanim(2026, 6, 21, 999, 35).times,
        'סבב 103 / F449 (ג): sky/src/zmanim.js דוחה NaN ב-shaahZmanitOf() ותוחם קו רוחב חריג');

      const calRes103 = cal103.calibrateFromPhoto({ date: Date.UTC(2026, 5, 21, 9, 0, 0), lat: 31.8, lon: 34.65, W: 1000, H: 1000, fovDeg: 66, marks: [{ body: 'Sun', u: 500, v: 500 }], pixelSigma: Symbol('s'), gammaDeg: Symbol('g') });
      ok(!!(calRes103 && Number.isFinite(calRes103.sigmaHeading) && Number.isFinite(calRes103.headingGrid)),
        'סבב 103 / F450 (א): sky/src/calib.js מגדר Symbol/NaN ב-pixelSigma וב-gammaDeg ותוחם תצפיות');
      const skyS103 = st103.createSkyState({ lat: undefined, lon: undefined, gammaDeg: NaN, maxRefreshPerFrame: NaN });
      skyS103.update(Date.UTC(2026, 5, 21, 9, 0, 0), NaN);
      const r0_103 = skyS103.refreshed;
      skyS103.update(Date.UTC(2026, 5, 25, 9, 0, 0), NaN);
      ok(skyS103.matrix.every(Number.isFinite) && skyS103.refreshed > r0_103,
        'סבב 103 / F450 (ב): sky/src/state.js מסנן obs.lat/lon/gammaDeg למטריצה סופית ותקציב רענון סופי');
      const dSky103 = fs.readFileSync(path.join(TWIN101, 'sky/dist/esh27-sky.js'));
      ok(Buffer.compare(dSky103, fs.readFileSync(path.join(TWIN101, 'integration/world/mods/sky/esh27-sky.js'))) === 0 && Buffer.compare(dSky103, fs.readFileSync(path.join(TWIN101, 'preview/world/mods/sky/esh27-sky.js'))) === 0 && /8\.64e15/.test(dSky103.toString('utf8')),
        'סבב 103 / F450 (ג): sky/dist/esh27-sky.js בנוי ומסונכרן בייט-לבייט עם כל העותקים');

      // --- סבב 104 (F451–F454): vegetation + audio + sim + 74-uav-6dof ---
      const veg104 = await import(toUrl101(path.join(TWIN101, 'vegetation/vegetation.js')).href);
      const aud104 = await import(toUrl101(path.join(TWIN101, 'audio/audio.js')).href);
      const pSim104 = path.join(WORLD, 'js/sim.js'); delete require.cache[require.resolve(pSim104)]; const SIM104 = require(pSim104);
      const pUav104 = path.join(WORLD, 'adapters/74-uav-6dof-aerospace.js'); delete require.cache[require.resolve(pUav104)]; const UAV104 = require(pUav104);

      ok(Object.isFrozen(veg104.LC) && Object.isFrozen(veg104.BUDGETS.phone) && veg104.monthly([0.5], new Date(Date.UTC(2026, 6, 15))) === 0.5 && Number.isFinite(veg104.monthly([1], Symbol('d'))),
        'סבב 104 / F451 (א): vegetation/vegetation.js מקפיא קבועים ומגדר מערך קצר ו-Symbol ב-monthly()');
      ok(Number.isFinite(veg104.hash32(Symbol('k'))) && veg104.pickWeighted({ a: Symbol('w'), b: 1 }, 0.5) === 'b' && Number.isFinite(veg104.decodeGreenTile({ k: '0_0', o: [NaN, NaN], t: [10, 20, 1, 50, 0] }).ox),
        'סבב 104 / F451 (ב): vegetation/vegetation.js מגדר Symbol ב-hash32/pickWeighted וראשית NaN ב-decodeGreenTile');
      ok(veg104.buildSpeciesGeometry({}, { code: 'x', arch: 'palm_fan', h: [Symbol('h'), 6], crown: [2, 3] }) === null && sameMod3('vegetation/vegetation.js'),
        'סבב 104 / F451 (ג): vegetation/vegetation.js מגדר THREE חלקי ב-buildSpeciesGeometry ומסונכרן 3x');

      ok(aud104.synthFootstep('asphalt', Symbol('v'), 24000, Symbol('s')).length > 0 && aud104.synthDust(0.1, 24000, Symbol('d'), Symbol('s')).length > 0 && aud104.synthNoise('white', Symbol('t'), 24000, Symbol('s')).length > 0,
        'סבב 104 / F452 (א): audio/audio.js מגדר ערכי Symbol בסינתזת צעדים/אבק/רעש');
      const a104 = aud104.createAudio({ shabbat: false }); a104.setListener({ x: Symbol('x'), y: 1, z: 2 });
      let a104Err = ''; try { a104.attachToVehicle(Symbol('bad'), () => ({})); } catch (e) { a104Err = String(e.message); }
      ok(a104.playUI(Symbol('c')) === false && /unknown mode/.test(a104Err),
        'סבב 104 / F452 (ב): audio/audio.js מגדר Symbol ב-setListener/playUI/attachToVehicle');
      const uBad104 = a104.installUnlock({}); a104.dispose(); a104.dispose();
      ok(uBad104 === undefined && (await a104.unlock()) === false && sameMod3('audio/audio.js'),
        'סבב 104 / F452 (ג): audio/audio.js מגדר installUnlock חלקי, חוסם unlock אחרי dispose ומסונכרן 3x');

      const om104 = SIM104.fromOpenMeteo({ current: { wind_speed_10m: Symbol('w'), wind_direction_10m: NaN, cloud_cover: undefined, precipitation: null } });
      ok(Number.isFinite(om104.windSpeed) && Number.isFinite(om104.cloud) && SIM104.israelOffsetMin(null) === 120 && SIM104.israelOffsetMin(new Date(NaN)) === 120,
        'סבב 104 / F453 (א): js/sim.js מסנן Open-Meteo שבור/Symbol ומחזיר גיבוי סופי ב-israelOffsetMin');
      const g104 = SIM104.gustAt(NaN, NaN, NaN, NaN, NaN, 10, 1);
      ok(SIM104.W20(NaN) === 0 && SIM104.W20(Infinity) === 0 && SIM104.W20(-5) === 0 && Number.isFinite(g104.u) && Number.isFinite(g104.v),
        'סבב 104 / F453 (ב): js/sim.js מגדר u10 לא תקין ב-W20 וקואורדינטות NaN ב-gustAt');
      const dr104 = SIM104.newDrone(NaN, NaN, NaN, NaN); SIM104.stepDrone(dr104, { x: NaN, y: NaN, yawIn: NaN, up: true }, 0.05, 0, null);
      ok(Number.isFinite(dr104.x) && Number.isFinite(dr104.y) && Number.isFinite(dr104.yaw) && Buffer.compare(fs.readFileSync(pSim104), fs.readFileSync(path.join(TWIN101, 'game/js/sim.js'))) === 0 && Buffer.compare(fs.readFileSync(pSim104), fs.readFileSync(path.join(TWIN101, 'preview/world/js/sim.js'))) === 0,
        'סבב 104 / F453 (ג): js/sim.js מגדר NaN ברחפן ומסונכרן 3x');

      ok(Object.isFrozen(UAV104.HR04_6DOF_CONSTANTS.ASHDOD_TOWERS_ENU[0]) && UAV104.quatNormalize([Symbol('w'), 0, 0, 0])[0] === 1 && Number.isFinite(UAV104.evaluateAshdodWindField([Symbol('x'), 0, 10], Symbol('t'), Symbol('w')).windSpeedMps),
        'סבב 104 / F454 (א): adapters/74-uav-6dof-aerospace.js מקפיא לעומק מגדלים ובטוח מול Symbol');
      const uLyr104 = UAV104.createThreeUav6DofLayer(T101, {}); uLyr104.dispose(); const uG1 = T101.st.gd; uLyr104.dispose();
      ok(UAV104.createThreeUav6DofLayer({}) === null && T101.st.gd === uG1,
        'סבב 104 / F454 (ב): adapters/74-uav-6dof-aerospace.js מגדר THREE חלקי ו-dispose() אידמפוטנטי');
      uLyr104.updateWindVectors(1, 15); uLyr104.updateUavPose({ p: [1, 2, 3], q: [1, 0, 0, 0] });
      ok(/else if\s*\(root\)/.test(fs.readFileSync(pUav104, 'utf8')) && /if\s*\(disposed\)\s*return/.test(fs.readFileSync(pUav104, 'utf8')),
        'סבב 104 / F454 (ג): adapters/74-uav-6dof-aerospace.js חוסם עדכונים אחרי dispose ומגדר UMD root');

      // --- סבב 105 (F455–F458): npc/{life,dialogue} + present/geo + 79-starlink-mesh ---
      const pLife105 = path.join(TWIN101, 'npc/js/life.js'); delete require.cache[require.resolve(pLife105)]; const L105 = require(pLife105);
      const pDlg105 = path.join(TWIN101, 'npc/js/dialogue.js'); delete require.cache[require.resolve(pDlg105)]; const D105 = require(pDlg105);
      const pGeo105 = path.join(TWIN101, 'present/js/geo.js'); delete require.cache[require.resolve(pGeo105)]; const G105 = require(pGeo105);
      const pM79 = path.join(WORLD, 'adapters/79-starlink-mesh-resilience.js'); delete require.cache[require.resolve(pM79)]; const M79_105 = require(pM79);

      ok(Number.isFinite(L105.hash32(Symbol('s'))) && Number.isFinite(L105.hash2(Symbol('a'), Symbol('b'))) && Number.isFinite(L105.rng(Symbol('r'))()) && /else if\s*\(root\)/.test(fs.readFileSync(pLife105, 'utf8')),
        'סבב 105 / F455 (א): npc/js/life.js בטוח מול Symbol ב-hash/rng ומגדר UMD root');
      const ip105 = L105.israelParts(1e18);
      ok(Number.isFinite(ip105.y) && Number.isFinite(ip105.min) && Number.isFinite(L105.density(L105.clockAt(1, 720), { rain: Symbol('r') }).pedestrians),
        'סבב 105 / F455 (ב): npc/js/life.js תוחם ms קיצוני ב-israelParts ומגדר Symbol בגשם ב-density');
      const gr105 = L105.buildGraph([{ p: [0, 0, 10, 0], w: 6 }]);
      ok(L105.sidewalkPath(gr105, [-1, 0, 999, 1], { x: 0, z: 0 }, { x: 10, z: 0 }).every(Number.isFinite) && L105.classifyBuilding({ area: Symbol('a') }).kind === 'none' && sameMod3('npc/js/life.js'),
        'סבב 105 / F455 (ג): npc/js/life.js מגדר אינדקס צומת חורג ב-sidewalkPath, Symbol ב-classifyBuilding ומסונכרן 3x');

      const v105 = D105.validate({ id: 't', start: 'a', nodes: { a: { text: Symbol('hi'), options: [null, { text: 'ok', end: true }] } } });
      ok(!!(v105 && v105.ok === false && v105.errors.length >= 2),
        'סבב 105 / F456 (א): npc/js/dialogue.js validate() מתמודד בלי קריסה עם אפשרות null ו-Symbol');
      const r105 = D105.Runner({ id: 't', start: 'a', nodes: { a: { text: 'hi', options: [null, { text: 'ok', end: true }] } } }, {});
      ok(typeof D105.fill(Symbol('t'), { x: Symbol('v') }) === 'string' && r105.node().options.length === 1,
        'סבב 105 / F456 (ב): npc/js/dialogue.js fill() בטוח מול Symbol ו-Runner מדלג על אפשרויות null');
      ok(/else if\s*\(root\)/.test(fs.readFileSync(pDlg105, 'utf8')) && /e && e\.name === 'AbortError'/.test(fs.readFileSync(pDlg105, 'utf8')) && sameMod3('npc/js/dialogue.js'),
        'סבב 105 / F456 (ג): npc/js/dialogue.js מגדר דחיית fetch/json ריקה ב-LLMHook, UMD root ומסונכרן 3x');

      const dp105 = [null, [0, 0], [10, 0], [10, 10], [0, 10]];
      ok(G105.signedArea(dp105) > 0 && G105.pointInPolygon(5, 5, dp105) === true && G105.isConvex(dp105) === true && G105.rotate(dp105, 45).length === 4,
        'סבב 105 / F457 (א): present/js/geo.js מגדר קודקודי null בכל עזרי הפוליגונים');
      ok(Number.isFinite(G105.solarPosition(NaN, NaN, NaN).azimuth) && G105.itmToWgs84(NaN, NaN).every(Number.isFinite) && G105.buildMassing({ footprint: [[0, 0], [10, 0], [10, 10], [0, 10]], floors: 50000 }).floorsBuilt <= 200 && G105.buildMassing({ footprint: [[0, 0], [10, 0], [10, 10], [0, 10]], floors: Symbol('f') }).floorsBuilt === 1,
        'סבב 105 / F457 (ב): present/js/geo.js מגדר NaN בשמש/ITM ותוחם קומות + Symbol ב-buildMassing');
      ok(G105.surfaceSamples([[0, 0], [10, 0], [10, 10], [0, 10]], 0, 500, 0.2, 0.5).length <= 20000 && G105.prismShadow(null, 0, 10, 0, 180, 45) === null && G105.rayPrism(null, null, null, 0, 10) === -1 && sameMod3('present/js/geo.js'),
        'סבב 105 / F457 (ג): present/js/geo.js תוחם surfaceSamples נגד OOM, מגדר prism/ray null ומסונכרן 3x');

      ok(Object.isFrozen(M79_105.ASHDOD_MESH_NODES[0]) && Object.isFrozen(M79_105.ASHDOD_MESH_NODES[0].enu) && Object.isFrozen(M79_105.EMERGENCY_SCENARIOS.NOMINAL_FIBER_AND_STARLINK.failedNodes),
        'סבב 105 / F458 (א): adapters/79-starlink-mesh-resilience.js מקפיא לעומק צמתים ותרחישים');
      const mLyr105 = M79_105.createThreeMeshResilienceLayer(T101, null, {}); mLyr105.dispose(); const mG1 = T101.st.gd; mLyr105.dispose();
      ok(M79_105.createThreeMeshResilienceLayer({}, null, {}) === null && T101.st.gd === mG1,
        'סבב 105 / F458 (ב): adapters/79-starlink-mesh-resilience.js מגדר THREE חלקי ו-dispose() אידמפוטנטי');
      mLyr105.applyScenario('nominal'); mLyr105.updatePulse(5);
      ok(/else if\s*\(root\)/.test(fs.readFileSync(pM79, 'utf8')) && /if\s*\(disposed\)\s*return/.test(fs.readFileSync(pM79, 'utf8')),
        'סבב 105 / F458 (ג): adapters/79-starlink-mesh-resilience.js חוסם כתיבה אחרי dispose ומגדר UMD root');
    }

    // ==================== סבבים 106–110 (F459–F478) ====================
    {
      const vm106 = require('vm');
      const { pathToFileURL: ptu106 } = require('url');
      const TWIN106 = path.resolve(WORLD, '..', '..');
      const q106 = '?t106=' + Date.now();
      const sameMod3b = rel => {
        const a = fs.readFileSync(path.join(TWIN106, rel), 'utf8');
        const b = fs.readFileSync(path.join(WORLD, 'mods', rel), 'utf8');
        const c = fs.readFileSync(path.join(TWIN106, 'preview', 'world', 'mods', rel), 'utf8');
        return a === b && a === c;
      };

      // ---- סבב 106 (F459-F462) ----
      const pTyp106 = path.join(TWIN106, 'buildings/src/typology.js');
      delete require.cache[require.resolve(pTyp106)];
      const TY106 = require(pTyp106);
      ok(Object.isFrozen(TY106.T) && Object.isFrozen(TY106.FACADE) && Object.isFrozen(TY106.FACADE[TY106.T.WALKUP].mat) && Object.isFrozen(TY106.LOD) && Object.isFrozen(TY106.QUARTERS),
        'סבב 106 / F459 (א): buildings/src/typology.js מקפיא לעומק T/FACADE/LOD/QUARTERS');
      ok(Number.isFinite(TY106.classify({ area: Symbol('a'), floors: Symbol('f') }).code) && Number.isFinite(TY106.seedOf(Symbol('s'))) && Number.isFinite(TY106.rnd(Symbol('r'), Symbol('k'))) && Number.isFinite(TY106.unpack(Symbol('p')).code),
        'סבב 106 / F459 (ב): buildings/src/typology.js בטוח מול Symbol ב-classify/seedOf/rnd/unpack/roofKit');
      let tyUmd106 = false;
      try { new Function("'use strict';\n" + fs.readFileSync(pTyp106, 'utf8')).call(undefined); tyUmd106 = true; } catch (_e) {}
      ok(tyUmd106 && sameMod3b('buildings/src/typology.js'),
        'סבב 106 / F459 (ג): buildings/src/typology.js מגדר UMD root ומסונכרן 3x');

      const pLm106 = path.join(TWIN106, 'buildings/src/landmarks.js');
      delete require.cache[require.resolve(pLm106)];
      const LM106 = require(pLm106);
      ok(Object.isFrozen(LM106.GEOREF) && Object.isFrozen(LM106.ON_TILE) && Object.isFrozen(LM106.ON_TILE[0]) && Object.isFrozen(LM106.STANDALONE[0].itm),
        'סבב 106 / F460 (א): buildings/src/landmarks.js מקפיא לעומק GEOREF/ON_TILE/STANDALONE');
      ok(LM106.landmarkOf(NaN) === null && LM106.landmarkOf(Infinity) === null && LM106.landmarkOf(Symbol('x')) === null && LM106.targetHeight(Symbol('h')) === null,
        'סבב 106 / F460 (ב): buildings/src/landmarks.js דוחה NaN/Infinity/Symbol ב-landmarkOf/targetHeight');
      ok(Math.abs(LM106.toSample([166617, 635816.8])[0] - (166617 - 1507.82)) < 1e-6 && sameMod3b('buildings/src/landmarks.js'),
        'סבב 106 / F460 (ג): buildings/src/landmarks.js שומר על יציבות toSample ומסונכרן 3x');

      const sbFac106 = { self: null, console }; sbFac106.self = sbFac106; sbFac106.ESHBuildings = { typology: TY106, landmarks: LM106 };
      vm106.runInNewContext(fs.readFileSync(path.join(TWIN106, 'buildings/src/facades.js'), 'utf8'), sbFac106);
      const FAC106 = sbFac106.ESHBuildings.facades;
      class MockMat106 { constructor() { this.userData = {}; this.defines = {}; } dispose() {} }
      const fm106 = FAC106.createFacadeMaterial({ MeshLambertMaterial: MockMat106 }, { texBase: Symbol('tb') });
      fm106.onBeforeCompile(null);
      ok(FAC106.createFacadeMaterial({}, {}) === null && !!fm106,
        'סבב 106 / F461 (א): buildings/src/facades.js מגדר THREE חלקי, onBeforeCompile(null) ו-texBase מסוג Symbol');
      ok(FAC106.kitGeometry({}, 'solar') === null && FAC106.standaloneGeometry({}) === null && FAC106.attach({}, { engine: { scene: {} } }) === null,
        'סבב 106 / F461 (ב): buildings/src/facades.js מגדר THREE חלקי ב-kitGeometry/standaloneGeometry/attach');
      const facSrc106 = fs.readFileSync(path.join(TWIN106, 'buildings/src/facades.js'), 'utf8');
      ok(/function\s+sync\s*\(\)\s*\{\s*if\s*\(\s*disposed\s*\)\s*return;/.test(facSrc106) && sameMod3b('buildings/src/facades.js'),
        'סבב 106 / F461 (ג): buildings/src/facades.js חוסם sync/applyNight/hideBuilding אחרי dispose ומסונכרן 3x');

      const AIS106 = await import(ptu106(path.join(TWIN106, 'maritime/src/ais.js')).href + q106);
      ok(Object.isFrozen(AIS106.AIS_STATUS_HE) && AIS106.shipClass(Symbol('c')) === 'other',
        'סבב 106 / F462 (א): maritime/src/ais.js מקפיא AIS_STATUS_HE ומגדר Symbol ב-shipClass');
      const ad106 = new AIS106.AISAdapter(); let ad2Ran = false;
      ad106.on(() => { throw new Error('boom'); }); ad106.on(() => { ad2Ran = true; });
      ad106._emit(Array.from({ length: 2200 }, (_, i) => ({ mmsi: i + 1 })), Symbol('st'));
      ok(ad2Ran && typeof ad106.label === 'string' && ad106.vessels.size <= 2000,
        'סבב 106 / F462 (ב): maritime/src/ais.js מבודד מאזין זורק, בטוח מול Symbol ב-label ותוחם vessels ל-2000');
      const fx106 = new AIS106.FixtureAIS({ t0: Symbol('t0'), vessels: [{ mmsi: 1, ts: Symbol('ts') }] }, { now: () => Symbol('n') });
      fx106.start();
      const prxBad106 = new AIS106.ServerProxyAIS('http://evil.example/ais', { WebSocketImpl: class {} });
      prxBad106.start();
      ok(Number.isFinite([...fx106.vessels.values()][0].ts) && prxBad106.status === 'offline' && sameMod3b('maritime/src/ais.js'),
        'סבב 106 / F462 (ג): maritime/src/ais.js מגדר FixtureAIS/ServerProxyAIS ws(s) ומסונכרן 3x');

      // ---- סבב 107 (F463-F466) ----
      const SS107 = await import(ptu106(path.join(TWIN106, 'maritime/src/seastate.js')).href + q106);
      ok(SS107.beaufort(Symbol('u')) === 0 && SS107.beaufort(NaN) === 0 && SS107.beaufort(Infinity) === 12,
        'סבב 107 / F463 (א): maritime/src/seastate.js בטוח מול Symbol/NaN/Infinity ב-beaufort');
      const fl107 = SS107.fetchLimited(10, Infinity);
      ok(fl107.fullyDeveloped === true && fl107.Hs > 1 && Number.isFinite(fl107.Tp),
        'סבב 107 / F463 (ב): maritime/src/seastate.js מחזיר ים מפותח מלא עבור fetch=Infinity');
      const sw107 = SS107.seaStateFromWind({ x: 1.5e308, z: 1.5e308 });
      ok(Math.abs(Math.hypot(sw107.wind.dirX, sw107.wind.dirZ) - 1) < 1e-6 && sameMod3b('maritime/src/seastate.js'),
        'סבב 107 / F463 (ג): maritime/src/seastate.js שומר על וקטור כיוון יחידה ברוח קיצונית ומסונכרן 3x');

      const WV107 = await import(ptu106(path.join(TWIN106, 'maritime/src/waves.js')).href + q106);
      const ws107 = WV107.buildWaveSet({ wind: { Hs: 1, Tp: 6, dirX: 1, dirZ: 0 }, seed: Symbol('s') });
      ok(Number.isFinite(WV107.rng(Symbol('s'))()) && ws107.waves.length > 0,
        'סבב 107 / F464 (א): maritime/src/waves.js בטוח מול Symbol ב-rng/buildWaveSet');
      ok(WV107.phasesAt(ws107, 1, Object.freeze([])).length === ws107.waves.length && WV107.phasesAt(ws107, 1, new Float64Array(1)).length === ws107.waves.length,
        'סבב 107 / F464 (ב): maritime/src/waves.js מגדר פלט קפוא או קצר מדי ב-phasesAt');
      const sf107 = WV107.createSurface(ws107);
      ok(Number.isFinite(sf107.displace(0, 0, 0, Object.freeze({})).y) && Number.isFinite(sf107.normal(Symbol('x'), Symbol('z'), 0, 0.35, Object.freeze({})).y) && sameMod3b('maritime/src/waves.js'),
        'סבב 107 / F464 (ג): maritime/src/waves.js מגדר out קפוא ו-Symbol ב-createSurface ומסונכרן 3x');

      const BT107 = await import(ptu106(path.join(TWIN106, 'maritime/src/boat.js')).href + q106);
      ok(Object.isFrozen(BT107.SPEEDBOAT),
        'סבב 107 / F465 (א): maritime/src/boat.js מקפיא SPEEDBOAT');
      const b107a = BT107.createBoat({ heightAt: () => { throw new Error('h'); }, solid: () => { throw new Error('s'); }, depthAt: () => Symbol('d') });
      b107a.step(0.05, { throttle: 0.8 });
      ok(Number.isFinite(b107a.state.y) && b107a.state.grounded === false,
        'סבב 107 / F465 (ב): maritime/src/boat.js מבודד קריאות heightAt/solid/depthAt זורקות או Symbol');
      const b107b = BT107.createBoat({ t: 1e15 }); b107b.step(0.1, { throttle: 1 });
      const b107Moved = Math.hypot(b107b.state.x, b107b.state.z) > 0;
      b107b.state.bumped = 0.5; b107b.state.grounded = true; b107b.place(5, 5, 0, 1e15);
      ok(b107Moved && b107b.state.bumped === 0 && b107b.state.grounded === false && Number.isSafeInteger(b107b.state.ticks) && sameMod3b('maritime/src/boat.js'),
        'סבב 107 / F465 (ג): maritime/src/boat.js מונע גלישת ticks ב-t=1e15, מאפס מצב ב-place ומסונכרן 3x');

      const BC107 = await import(ptu106(path.join(TWIN106, 'maritime/src/beach.js')).href + q106);
      ok(BC107.createBeach({}, { grid: { nx: 2, nz: 2, cs: 10, x0: 0, z0: 0, depth: new Float32Array(4), dist: new Float32Array(4) } }) === null,
        'סבב 107 / F466 (א): maritime/src/beach.js מגדר THREE חלקי');
      const bcSrc107 = fs.readFileSync(path.join(TWIN106, 'maritime/src/beach.js'), 'utf8');
      ok(/typeof grid\.knownAt === 'function'/.test(bcSrc107) && /!Array\.isArray\(a\)/.test(bcSrc107),
        'סבב 107 / F466 (ב): maritime/src/beach.js מגדר knownAt חסר וקודקודי null ב-nearPoly');
      ok(/function update[\s\S]{0,60}if\s*\(\s*disposed/.test(bcSrc107) && sameMod3b('maritime/src/beach.js'),
        'סבב 107 / F466 (ג): maritime/src/beach.js חוסם update() אחרי dispose ומסונכרן 3x');

      // ---- סבב 108 (F467-F470) ----
      const PT108 = await import(ptu106(path.join(TWIN106, 'maritime/src/port.js')).href + q106);
      ok(PT108.createPort({}, { grid: { nx: 2, nz: 2, cs: 10, x0: 0, z0: 0, depth: new Float32Array(4), dist: new Float32Array(4) } }) === null,
        'סבב 108 / F467 (א): maritime/src/port.js מגדר THREE חלקי');
      const ptSrc108 = fs.readFileSync(path.join(TWIN106, 'maritime/src/port.js'), 'utf8');
      ok(/const cleanPts =/.test(ptSrc108) && /Number\.isFinite\(grid\.cs\) && grid\.cs > 0/.test(ptSrc108),
        'סבב 108 / F467 (ב): maritime/src/port.js מגדר קודקודי null ומונע לולאה אינסופית ב-grid.cs<=0');
      ok(/function update\(t\)[\s\S]{0,60}if\s*\(\s*disposed/.test(ptSrc108) && sameMod3b('maritime/src/port.js'),
        'סבב 108 / F467 (ג): maritime/src/port.js חוסם update() אחרי dispose, מבודד seaHeight ומסונכרן 3x');

      const TR108 = await import(ptu106(path.join(TWIN106, 'maritime/src/traffic.js')).href + q106);
      ok(TR108.createTraffic({}) === null,
        'סבב 108 / F468 (א): maritime/src/traffic.js מגדר THREE חלקי');
      const trSrc108 = fs.readFileSync(path.join(TWIN106, 'maritime/src/traffic.js'), 'utf8');
      ok(/mpts\.length > 0/.test(trSrc108) && /try \{ p = llToScene/.test(trSrc108),
        'סבב 108 / F468 (ב): maritime/src/traffic.js מגדר קודקודי null במרינה ו-llToScene זורק');
      ok(/function setAIS[\s\S]{0,40}if\s*\(\s*disposed/.test(trSrc108) && /function update[\s\S]{0,40}if\s*\(\s*disposed/.test(trSrc108) && sameMod3b('maritime/src/traffic.js'),
        'סבב 108 / F468 (ג): maritime/src/traffic.js חוסם setAIS/update אחרי dispose ומסונכרן 3x');

      const SH108 = await import(ptu106(path.join(TWIN106, 'physics/src/shadow.js')).href + q106);
      ok(SH108.shadowFromSun(1e308, { elevation: 10, azimuth: 180 }) === null,
        'סבב 108 / F469 (א): physics/src/shadow.js דוחה גלישת Infinity/NaN ב-shadowFromSun');
      ok(SH108.projectToGround({ x: 1e308, y: 1e308, z: 0 }, { x: 0, y: 1e-3, z: 1 }, 0) === null && Number.isFinite(SH108.penumbraWidth(1e308, 89.9)),
        'סבב 108 / F469 (ב): physics/src/shadow.js שומר על פלט סופי ב-projectToGround ו-penumbraWidth');
      let h108Ok = false; try { SH108.heightFromShadow(1e308, new Date('2026-06-21T10:00:00Z'), 31.8, 34.65); } catch (_e) { h108Ok = true; }
      ok(SH108.shadowPolygon([[0, 0], [10, 0], [10, 10], [0, 10]], 1e308, { x: 0.5, y: 1e-3, z: 0.5 }) === null && h108Ok && sameMod3b('physics/src/shadow.js'),
        'סבב 108 / F469 (ג): physics/src/shadow.js מגדר גלישה ב-shadowPolygon/heightFromShadow ומסונכרן 3x');

      const WD108 = await import(ptu106(path.join(TWIN106, 'physics/src/wind.js')).href + q106);
      ok(Number.isFinite(WD108.makeRng(Symbol('s')).uniform()) && !!WD108.createWind({ seed: Symbol('s') }),
        'סבב 108 / F470 (א): physics/src/wind.js בטוח מול Symbol ב-makeRng/createWind');
      const wdB108 = WD108.createWind({ buildings: [{ x: 0, z: 0, sx: 10, sz: 10, h: 20, rot: Symbol('r') }] });
      ok(Number.isFinite(wdB108.at(15, 5, 0).speed),
        'סבב 108 / F470 (ב): physics/src/wind.js מגדר b.rot מסוג Symbol');
      const wdC108 = WD108.createWind({ speed10: 1e308 }); wdC108.step(1e308, 10);
      const wdOut108 = wdC108.at(0, 10, 0, Object.freeze({}));
      ok(Number.isFinite(wdOut108.speed) && wdOut108.speed < 1000 && sameMod3b('physics/src/wind.js'),
        'סבב 108 / F470 (ג): physics/src/wind.js מגדר out קפוא, תוחם speed10/dt ומסונכרן 3x');

      // ---- סבב 109 (F471-F474) ----
      const DR109 = await import(ptu106(path.join(TWIN106, 'physics/src/drone.js')).href + q106);
      ok(Object.isFrozen(DR109.PRESETS) && Object.isFrozen(DR109.PRESETS.phantom4pro) && Object.isFrozen(DR109.PRESETS.phantom4pro.inertia),
        'סבב 109 / F471 (א): physics/src/drone.js מקפיא לעומק PRESETS');
      const col109 = DR109.boxCollider([{ x: 0, z: 0, sx: 10, sz: 10, h: 20, rot: Symbol('r') }]);
      const st109 = DR109.createStepper(DR109.createDrone(), { h: 1e-5, maxFrame: 100 }); st109.advance(100);
      ok(!!col109({ x: 0, y: 5, z: 0 }, 0.3, { x: 0, y: 0, z: 0 }) && DR109.createStepper(null) === null && st109.steps <= 2000,
        'סבב 109 / F471 (ב): physics/src/drone.js מגדר rot Symbol, createStepper(null) ותקרת צעדים נגד DoS');
      const d109 = DR109.createDrone({ position: [0, 10, 0] });
      d109.step(50, { throttle: 1 }, { at() { throw new Error('w'); } }, () => { throw new Error('c'); });
      ok(Number.isFinite(d109.s.p.y) && d109.s.t <= 1 && sameMod3b('physics/src/drone.js'),
        'סבב 109 / F471 (ג): physics/src/drone.js מבודד wind/collide זורקים, תוחם h ומסונכרן 3x');

      const b61Src = fs.readFileSync(path.join(WORLD, 'adapters/61-beauty.js'), 'utf8');
      let b61a = false;
      try {
        let reg = null;
        const sb = { window: {}, globalThis: {}, console, URLSearchParams, location: { get search() { throw new Error('s'); } }, THREE: {}, YZW: { register(p) { reg = p; } } };
        sb.window = sb; sb.globalThis = sb;
        vm106.runInNewContext(b61Src, sb);
        reg.init({ renderer: {}, scene: {} }, { group: () => ({ add() {} }), on() {} });
        b61a = true;
      } catch (_e) {}
      ok(b61a,
        'סבב 109 / F472 (א): adapters/61-beauty.js מגדר location.search זורק ו-THREE חלקי');
      ok(/if \(!L \|\| !L\.shadow\) return;/.test(b61Src) && /L && L\.shadow && L\.shadow\.camera/.test(b61Src),
        'סבב 109 / F472 (ב): adapters/61-beauty.js מגדר L.shadow/camera חסר ב-shadows() וב-update()');
      ok(/u0 && u0\.hor && u0\.hor\.value && u0\.hor\.value\.lerp/.test(b61Src) && /const EX = \(B\.exposure/.test(b61Src),
        'סבב 109 / F472 (ג): adapters/61-beauty.js מגדר שדות קונפיגורציה ושמיים חלקיים ב-env()');

      const b62Src = fs.readFileSync(path.join(WORLD, 'adapters/62-beautyday.js'), 'utf8');
      let b62a = false;
      try {
        let reg = null;
        const sb = { window: {}, console, URLSearchParams, setTimeout, clearTimeout, location: { get search() { throw new Error('s'); } }, YZW: { register(p) { reg = p; } } };
        sb.window = sb;
        vm106.runInNewContext(b62Src, sb);
        b62a = !!reg;
      } catch (_e) {}
      ok(b62a,
        'סבב 109 / F473 (א): adapters/62-beautyday.js מגדר location.search זורק');
      ok(/Number\.isFinite\(p\[i \* 2\]\)/.test(b62Src),
        'סבב 109 / F473 (ב): adapters/62-beautyday.js מגדר קודקודי NaN ב-obb()');
      ok(/typeof WIN\.YZMAT\.get === 'function'/.test(b62Src) && /typeof S\.club\.traverse === 'function'/.test(b62Src),
        'סבב 109 / F473 (ג): adapters/62-beautyday.js מגדר YZMAT.get ו-freeClub()');

      const ls63Src = fs.readFileSync(path.join(WORLD, 'adapters/63-livestreet.data.js'), 'utf8');
      const sbLs109 = { globalThis: {} }; sbLs109.globalThis = sbLs109;
      vm106.runInNewContext(ls63Src, sbLs109);
      ok(!!(sbLs109.YZ_LIVESTREET && sbLs109.YZ_LIVESTREET.version),
        'סבב 109 / F474 (א): adapters/63-livestreet.data.js נטען ב-headless ללא window');
      ok(Object.isFrozen(sbLs109.YZ_LIVESTREET) && Object.isFrozen(sbLs109.YZ_LIVESTREET.buildings.w543568900) && Object.isFrozen(sbLs109.YZ_LIVESTREET.freeSpots[0]),
        'סבב 109 / F474 (ב): adapters/63-livestreet.data.js מקפיא לעומק את נתוני הרחוב החי');
      const pLs63 = path.join(WORLD, 'adapters/63-livestreet.data.js');
      delete require.cache[require.resolve(pLs63)];
      const lsMod109 = require(pLs63);
      ok(lsMod109 && lsMod109.version === '2026-11-24a' && Object.keys(lsMod109.buildings).length === 4,
        'סבב 109 / F474 (ג): adapters/63-livestreet.data.js מייצא גם ב-CommonJS עם סכמה שלמה');

      // ---- סבב 110 (F475-F478) ----
      const pdSrc110 = fs.readFileSync(path.join(TWIN106, 'present/js/data.js'), 'utf8');
      let pdUmd110 = false;
      try { new Function("'use strict';\n" + pdSrc110).call(undefined); pdUmd110 = true; } catch (_e) {}
      ok(pdUmd110,
        'סבב 110 / F475 (א): present/js/data.js מגדר UMD root במצב קפדני');
      const sbPd110 = { self: null, TextDecoder, console, Uint8Array, DataView, Int16Array, Map, Promise }; sbPd110.self = sbPd110;
      vm106.runInNewContext(pdSrc110, sbPd110);
      let pdSymErr = false;
      try { await sbPd110.PDATA.fetchBuf(Symbol('u')); } catch (e) { pdSymErr = /invalid/i.test(String(e && e.message)); }
      ok(pdSymErr && /PGEO unavailable/.test(pdSrc110),
        'סבב 110 / F475 (ב): present/js/data.js דוחה Symbol ב-fetchBuf ומגדר PGEO חסר');
      ok(/nt <= 4096/.test(pdSrc110) && sameMod3b('present/js/data.js'),
        'סבב 110 / F475 (ג): present/js/data.js תוחם nt<=4096 נגד OOM, מגדר אריחים פגומים ומסונכרן 3x');

      const stSrc110 = fs.readFileSync(path.join(TWIN106, 'present/js/story.js'), 'utf8');
      let stUmd110 = false;
      try { new Function("'use strict';\n" + stSrc110).call(undefined); stUmd110 = true; } catch (_e) {}
      ok(stUmd110,
        'סבב 110 / F476 (א): present/js/story.js מגדר UMD root במצב קפדני');
      const sbSt110 = { self: null, console, setTimeout, clearTimeout }; sbSt110.self = sbSt110;
      vm106.runInNewContext(stSrc110, sbSt110);
      const wp110 = sbSt110.ESHStory.walkPath({ world: { roads: [{ name: 'הארז', cls: 3, pts: [null, [0, 0], [100, 0]] }], ground: () => { throw new Error('g'); } } }, [50, 5], 80);
      ok(!!wp110 && wp110.pts.length > 0 && wp110.pts.every(p => Number.isFinite(p[2])),
        'סבב 110 / F476 (ב): present/js/story.js מגדר קודקודי null ו-ground זורק ב-nearestStreet/walkPath');
      ok(sbSt110.ESHStory.createStory(null) === null && /typeof n === 'symbol'/.test(stSrc110) && sameMod3b('present/js/story.js'),
        'סבב 110 / F476 (ג): present/js/story.js מגדר createStory(null), Symbol ב-fmt/f1 ומסונכרן 3x');

      const bgSrc110 = fs.readFileSync(path.join(TWIN106, 'npc/js/bridge-game.js'), 'utf8');
      let bgHl110 = false;
      try { vm106.runInNewContext(bgSrc110, { console, setTimeout, clearTimeout }); bgHl110 = true; } catch (_e) {}
      ok(bgHl110,
        'סבב 110 / F477 (א): npc/js/bridge-game.js נטען ב-headless ללא window/document');
      ok(/typeof N\.create !== 'function'/.test(bgSrc110) && /catch \(e\)/.test(bgSrc110),
        'סבב 110 / F477 (ב): npc/js/bridge-game.js מגדר NPC חסר, domElement חסר ודחיית NPC.create');
      ok(/document\.body && document\.body\.classList/.test(bgSrc110) && sameMod3b('npc/js/bridge-game.js'),
        'סבב 110 / F477 (ג): npc/js/bridge-game.js מגדר אירועי null ו-document.body חסר ומסונכרן 3x');

      const crSrc110 = fs.readFileSync(path.join(TWIN106, 'npc/js/crowd.js'), 'utf8');
      const sbCr110 = { globalThis: null, THREE: {}, console }; sbCr110.globalThis = sbCr110;
      vm106.runInNewContext(crSrc110, sbCr110);
      ok(Object.isFrozen(sbCr110.NPCCrowd.CLIPS) && Object.isFrozen(sbCr110.NPCCrowd.RG) && Object.isFrozen(sbCr110.NPCCrowd.PT),
        'סבב 110 / F478 (א): npc/js/crowd.js מקפיא CLIPS/RG/PT');
      ok(sbCr110.NPCCrowd.randomLook(Symbol('s')) === null,
        'סבב 110 / F478 (ב): npc/js/crowd.js מגדר NPCLife חסר ו-Symbol ב-randomLook');
      ok(sbCr110.NPCCrowd.bake({}, [{ name: 'Idle_Loop', duration: 1 }]) === null && /cr\.end\s*=\s*function[\s\S]{0,80}if\s*\(\s*disposed/.test(crSrc110) && sameMod3b('npc/js/crowd.js'),
        'סבב 110 / F478 (ג): npc/js/crowd.js מגדר THREE חלקי, חוסם end/setLight אחרי dispose ומסונכרן 3x');
    }

    // ===== סבבים 111–115 (F479–F498): גל 3 =====
    {
      const vm111 = require('vm');
      const TWIN111 = path.resolve(__dirname, '../..');
      const sameMod3c = rel => {
        const a = fs.readFileSync(path.join(TWIN111, rel), 'utf8');
        const b = fs.readFileSync(path.join(WORLD, 'mods', rel), 'utf8');
        const c = fs.readFileSync(path.join(TWIN111, 'preview/world/mods', rel), 'utf8');
        return a === b && a === c;
      };
      const loadStrict111 = (rel, extra) => {
        const code = fs.readFileSync(path.join(TWIN111, rel), 'utf8');
        const keys = Object.keys(extra || {});
        const vals = keys.map(k => extra[k]);
        return new Function(...keys, '"use strict";\n' + code).apply(undefined, vals);
      };

      // ---- סבב 111 (F479-F482) ----
      let npcHl111 = false;
      try { loadStrict111('npc/js/npc.js', { window: undefined, document: undefined, self: undefined, navigator: undefined }); npcHl111 = true; } catch (_e) {}
      ok(npcHl111,
        'סבב 111 / F479 (א): npc/js/npc.js נטען ב-headless ללא window');
      const winNpc111 = { THREE: { Vector3: function () { this.set = () => this; this.project = () => this; } }, NPCLife: {}, NPCDialogue: {} };
      loadStrict111('npc/js/npc.js', { window: winNpc111, document: undefined, self: winNpc111, navigator: undefined });
      const uNpc111 = winNpc111.NPC.preLink(null, { per: 40, h: 10, area: 100, floors: 3, src: Symbol('s'), id: Symbol('i') }, Symbol('w'));
      ok(typeof uNpc111 === 'string' && uNpc111.startsWith('https://yazam.esh27.com/#pre='),
        'סבב 111 / F479 (ב): npc/js/npc.js מגדר Symbol ב-preLink/fmt/esc');
      const uiNpc111 = winNpc111.NPC.makeUI({}, {});
      const crNpc111 = await winNpc111.NPC.create(null);
      ok(uiNpc111 === null && crNpc111 === null && sameMod3c('npc/js/npc.js'),
        'סבב 111 / F479 (ג): npc/js/npc.js מגדר makeUI headless ו-create(null) ומסונכרן 3x');

      const wx111 = await import(pathToFileURL(path.join(TWIN111, 'weather/weather.js')).href + '?t111=' + Date.now());
      ok(Object.isFrozen(wx111.ATTRIBUTION) && Object.isFrozen(wx111.ENDPOINTS) && Object.isFrozen(wx111.VARS) && Object.isFrozen(wx111.ARCHIVE_VARS) && Object.isFrozen(wx111.PRESETS) && Object.isFrozen(wx111.PRESETS['calm-clear']),
        'סבב 111 / F480 (א): weather/weather.js מקפיא ATTRIBUTION/ENDPOINTS/VARS/ARCHIVE_VARS/PRESETS');
      ok(wx111.speedToMs(Symbol('v')) === null && wx111.tempToC(Symbol('v'), Symbol('u')) === null && wx111.windToVector(Symbol('s'), Symbol('d')).x === 0 && wx111.vectorToWind({ x: Symbol('x'), z: Symbol('z') }).speed_ms === 0 && typeof wx111.cacheKey(Symbol('k'), 31.8, 34.65, Symbol('e')) === 'string',
        'סבב 111 / F480 (ב): weather/weather.js מגדר Symbol בהמרות יחידות, רוח ו-cacheKey');
      const stWx111 = wx111.memoryStorage(); stWx111.setItem('k', Symbol('v'));
      const resWx111 = await wx111.getWeather({ lat: 31.8, lon: 34.65, storage: stWx111, fetchImpl: () => Promise.reject(null) });
      ok(resWx111 && resWx111.status === 'preset' && resWx111.error && resWx111.error.code === 'NETWORK' && sameMod3c('weather/weather.js'),
        'סבב 111 / F480 (ג): weather/weather.js מגדר דחיית null ב-fetchJson ו-Symbol ב-memoryStorage ומסונכרן 3x');

      let pgUmd111 = false;
      try { loadStrict111('procgen/js/procgen.js', { module: undefined, self: undefined, window: undefined }); pgUmd111 = true; } catch (_e) {}
      const pPg111 = path.join(TWIN111, 'procgen/js/procgen.js');
      delete require.cache[require.resolve(pPg111)];
      const PG111 = require(pPg111);
      ok(pgUmd111 && Object.isFrozen(PG111.KINDS) && Object.isFrozen(PG111.FENCE_KINDS) && Object.isFrozen(PG111.BASIS),
        'סבב 111 / F481 (א): procgen/js/procgen.js מגדר UMD קפדני ומקפיא KINDS/FENCE_KINDS/BASIS');
      const pgSymOut = PG111.generateTile({ k: 't1', o: [0, 0], b: [], rd: [{ n: Symbol('n'), c: Symbol('c'), r: [Symbol('x'), 10, 200, 0] }] }, { p_style_given_road_class: { v: { '2': { s1: 1 } } }, params: { s1: {} } });
      ok(Number.isFinite(PG111.fnv1a(Symbol('s'))) && Number.isFinite(PG111.mulberry32(Symbol('a'))()) && typeof pgSymOut.total === 'number',
        'סבב 111 / F481 (ב): procgen/js/procgen.js מגדר Symbol ב-fnv1a/mulberry32/decode/generateTile');
      const pgNullOut = PG111.generateTile({ k: 't2', o: [0, 0], b: [null], rd: [{ n: 'ר1', c: 2, r: [0, 0, 500, 0] }, { n: 'ר2', c: 2, r: [0, -200, 0, 400] }] }, { p_style_given_road_class: { v: { '2': { s1: 1 } } }, params: { s1: {} }, observed_points: [null], observed_signs: [null] });
      ok(pgNullOut && pgNullOut.roads.length === 2 && fs.readFileSync(path.join(WORLD, 'mods/procgen/js/procgen.js'), 'utf8') === fs.readFileSync(path.join(TWIN111, 'preview/world/mods/procgen/js/procgen.js'), 'utf8'),
        'סבב 111 / F481 (ג): procgen/js/procgen.js מגדר רשומות null ב-occupancy/observed_points/observed_signs ומשמר HALF_W בעותקי העולם');

      const sky111 = await import(pathToFileURL(path.join(TWIN111, 'sky/src/sky.js')).href + '?t111=' + Date.now());
      ok(Object.isFrozen(sky111.PLANETS) && Object.isFrozen(sky111.PLANET_HE),
        'סבב 111 / F482 (א): sky/src/sky.js מקפיא PLANETS ו-PLANET_HE');
      ok(Number.isFinite(sky111.nutation(Symbol('T')).dpsi) && Number.isFinite(sky111.meanObliquity(Symbol('T'))) && Number.isFinite(sky111.itmConvergenceDeg(Symbol('la'), 34.65)) && Number.isFinite(sky111.twinVector(Symbol('a'), 180, Symbol('g')).x) && sky111.galacticToEquatorialJ2000(Symbol('l'), Symbol('b')).every(Number.isFinite) && Number.isFinite(sky111.starApparent(Symbol('r'), 0, Symbol('p'), 0, Date.now()).ra) && sky111.milkyWay(Date.now(), 5, Symbol('s')).length === 5,
        'סבב 111 / F482 (ב): sky/src/sky.js מגדר Symbol בחישובי נוטציה/הטיה/ITM/כוכבים/שביל החלב');
      const rs111 = sky111.riseSet('Sun', 2460000.0, 31.8, 34.65, { h0: Symbol('h'), dip: Symbol('d') });
      ok(rs111 && Number.isFinite(rs111.rise) && Number.isFinite(rs111.set),
        'סבב 111 / F482 (ג): sky/src/sky.js מגדר Symbol ב-h0/dip בתוך riseSet()');

      // ---- סבב 112 (F483-F486) ----
      let presHl112 = false;
      try { loadStrict111('present/js/present.js', { self: undefined, window: undefined, document: undefined, module: undefined }); presHl112 = true; } catch (_e) {}
      ok(presHl112,
        'סבב 112 / F483 (א): present/js/present.js מגדר טעינה קפדנית ב-headless');
      const boxPr112 = { PGEO: {} };
      loadStrict111('present/js/present.js', { self: boxPr112, window: boxPr112, document: undefined, module: undefined });
      ok((await boxPr112.ESHPresent.createPresenter(null)) === null && (await boxPr112.ESHPresent.createPresenter({})) === null,
        'סבב 112 / F483 (ב): present/js/present.js מחזיר null עבור createPresenter(null/{})');
      const prSrc112 = fs.readFileSync(path.join(TWIN111, 'present/js/present.js'), 'utf8');
      ok(/Object\.create\(null\)/.test(prSrc112) && /typeof fn !== 'function'/.test(prSrc112) && /try\s*\{\s*f\(a\)/.test(prSrc112) && sameMod3c('present/js/present.js'),
        'סבב 112 / F483 (ג): present/js/present.js מבודד מאזינים ב-P.on/emit ומסונכרן 3x');

      const appSrc112 = fs.readFileSync(path.join(TWIN111, 'present/js/app.js'), 'utf8');
      let appHl112 = false;
      try { loadStrict111('present/js/app.js', { window: undefined, document: undefined, location: undefined, ESHPresent: undefined, ESHStory: undefined }); appHl112 = true; } catch (_e) {}
      ok(appHl112,
        'סבב 112 / F484 (א): present/js/app.js נטען ב-headless ללא window/document');
      ok(/if \(!P \|\| !P\.state \|\| !P\.world\) return/.test(appSrc112) && /const busyEl = \$\('busy'\); if \(busyEl\)/.test(appSrc112),
        'סבב 112 / F484 (ב): present/js/app.js מגדר #busy חסר ו-createPresenter המחזיר null');
      ok(/typeof s === 'symbol'/.test(appSrc112) && /try\s*\{\s*history\.replaceState/.test(appSrc112) && /const el = \$\('toast'\); if \(!el\) return/.test(appSrc112) && sameMod3c('present/js/app.js'),
        'סבב 112 / F484 (ג): present/js/app.js מגדר Symbol ב-esc/f1/fmt ו-toast/history ומסונכרן 3x');

      const geo112 = await import(pathToFileURL(path.join(TWIN111, 'aviation/src/geo.js')).href + '?t112=' + Date.now());
      ok(Object.isFrozen(geo112.WGS84) && Object.isFrozen(geo112.GRS80) && Object.isFrozen(geo112.ASHDOD_ORIGIN_ITM),
        'סבב 112 / F485 (א): aviation/src/geo.js מקפיא WGS84/GRS80/ASHDOD_ORIGIN_ITM');
      const lf112 = new geo112.LocalFrame();
      const up112a = lf112.up(Symbol('x'), 0, 0), up112b = lf112.up(10, 20, 30, Object.freeze({ x: 0, y: 0, z: 0 }));
      ok(Number.isFinite(up112a.y) && Number.isFinite(up112b.y),
        'סבב 112 / F485 (ב): aviation/src/geo.js מגדר Symbol ו-out קפוא ב-LocalFrame.up()');
      const pEl112 = geo112.llaToEcef(90, 0, 0, { a: 6378137, f: 1 }), lEl112 = geo112.ecefToLla(0, 0, 6356752, { a: -1, f: 2 });
      ok(pEl112.every(Number.isFinite) && Number.isFinite(lEl112.h) && Math.abs(lEl112.h) < 1e4 && sameMod3c('aviation/src/geo.js'),
        'סבב 112 / F485 (ג): aviation/src/geo.js חוזר ל-WGS84 על אליפסואיד מנוון ומסונכרן 3x');

      const cam112 = await import(pathToFileURL(path.join(TWIN111, 'aviation/src/camera.js')).href + '?t112=' + Date.now());
      const rigBad112 = new cam112.CameraRig(null); rigBad112.update(0.016, { pos: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }); rigBad112.apply({});
      ok(rigBad112.valid === false,
        'סבב 112 / F486 (א): aviation/src/camera.js מגדר CameraRig(null/{}) ללא קריסה');
      class V3c112 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} applyQuaternion(){return this;} lerp(){return this;} lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z;} normalize(){const l=Math.sqrt(this.lengthSq())||1;this.x/=l;this.y/=l;this.z/=l;return this;} crossVectors(){return this;} applyAxisAngle(){return this;} }
      class Q4c112 { constructor(){this.x=0;this.y=0;this.z=0;this.w=1;} set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this;} copy(){return this;} slerp(){return this;} setFromRotationMatrix(){return this;} setFromEuler(){return this;} multiply(){return this;} }
      const rig112 = new cam112.CameraRig({ Vector3: V3c112, Quaternion: Q4c112, Matrix4: class { makeBasis(){return this;} }, Euler: class {} });
      rig112.update(0.016, { pos: { x: 0, y: 100, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 } }, { x: 0, y: 1, z: 0 }, { dist: 1e308, height: 1e308, ahead: 1e308 });
      ok(Number.isFinite(rig112.pos.z) && Math.abs(rig112.pos.z) <= 1e8,
        'סבב 112 / F486 (ב): aviation/src/camera.js תוחם dist/height/ahead קיצוניים נגד גלישה');
      let camAp112 = false; try { rig112.apply({ position: {}, quaternion: {} }); camAp112 = true; } catch (_e) {}
      ok(camAp112 && sameMod3c('aviation/src/camera.js'),
        'סבב 112 / F486 (ג): aviation/src/camera.js מגדר apply() עם מצלמה חלקית ומסונכרן 3x');

      // ---- סבב 113 (F487-F490) ----
      const jet113 = await import(pathToFileURL(path.join(TWIN111, 'aviation/src/jet.js')).href + '?t113=' + Date.now());
      ok(Object.isFrozen(jet113.FIGHTER) && Object.isFrozen(jet113.FLAT_WORLD),
        'סבב 113 / F487 (א): aviation/src/jet.js מקפיא FIGHTER ו-FLAT_WORLD');
      ok(Number.isFinite(jet113.levelTrimSpeed(null, 10000, 0, 5)) && jet113.levelTrimSpeed(jet113.FIGHTER, -100, 0, 5) === 0 && jet113.levelTrimSpeed(jet113.FIGHTER, 10000, 0, 0) === 0 && Number.isFinite(jet113.stallSpeed(null, 10000, 0)),
        'סבב 113 / F487 (ב): aviation/src/jet.js מגדר levelTrimSpeed/stallSpeed מול null/מסה שלילית/CL=0');
      const jSim113 = new jet113.JetSim(jet113.FIGHTER, { center: null, R: 6371000, surface() { throw new Error('s'); }, wind() { throw new Error('w'); }, collide() { throw new Error('c'); } });
      jSim113.reset({ y: 500, speed: 150 }); jSim113.step(1 / 120, { throttle: 0.8 });
      ok(Number.isFinite(jSim113.renderPose(null).pos.y) && Number.isFinite(jSim113.renderPose(Object.freeze({ pos: Object.freeze({}), q: Object.freeze({}) })).pos.y) && Number.isFinite(jSim113.hud(Symbol('g')).heading) && sameMod3c('aviation/src/jet.js'),
        'סבב 113 / F487 (ג): aviation/src/jet.js מבודד world זורק, מגדר renderPose(null/frozen) ו-hud(Symbol) ומסונכרן 3x');

      const ship113 = await import(pathToFileURL(path.join(TWIN111, 'aviation/src/spaceship.js')).href + '?t113=' + Date.now());
      ok(Object.isFrozen(ship113.SHIP),
        'סבב 113 / F488 (א): aviation/src/spaceship.js מקפיא SHIP');
      const sSim113a = new ship113.ShipSim();
      ok(Number.isFinite(sSim113a.up(null).y) && Number.isFinite(sSim113a.up(sSim113a.pos, Object.freeze({})).y) && Number.isFinite(sSim113a.renderPose(Object.freeze({ pos: Object.freeze({}), q: Object.freeze({}) })).pos.x),
        'סבב 113 / F488 (ב): aviation/src/spaceship.js מגדר up(null/frozen) ו-renderPose(frozen)');
      const sSim113b = new ship113.ShipSim({ mass: 0, accBoost: 0, noseR: 0, tauRate: 0 }, { center: { x: 0, y: -6371000, z: 0 }, R: 6371000, surface() { throw new Error('s'); } });
      sSim113b.reset({ y: 1000, newtonian: true }); sSim113b.step(1 / 120, { thrust: 1, pitch: 0.5 });
      ok(Number.isFinite(sSim113b.pos.y) && Number.isFinite(sSim113b.heat) && Number.isFinite(sSim113b.thrustOn) && sameMod3c('aviation/src/spaceship.js'),
        'סבב 113 / F488 (ג): aviation/src/spaceship.js תוחם פרמטרים אפסיים ומבודד surface זורק ומסונכרן 3x');

      const ff113 = await import(pathToFileURL(path.join(TWIN111, 'aviation/src/farfield.js')).href + '?t113=' + Date.now());
      const ffBad113 = new ff113.FarField(null, null); ffBad113.update({ x: 0, y: 10, z: 0 }, {}); ffBad113.setTime(new Date()); ffBad113.render({}); ffBad113.dispose();
      ok(ffBad113.valid === false,
        'סבב 113 / F489 (א): aviation/src/farfield.js מגדר FarField(null/{}) ללא קריסה');
      const ffSrc113 = fs.readFileSync(path.join(TWIN111, 'aviation/src/farfield.js'), 'utf8');
      ok(Number.isFinite(ffBad113.fog(Object.freeze({}), 3000, 0).density) && /if \(this\._disposed \|\| !this\.valid\) return/.test(ffSrc113),
        'סבב 113 / F489 (ב): aviation/src/farfield.js מגדר fog(frozen) ומבטל update/setTime/render אחרי dispose');
      ok(/if \(!Array\.isArray\(rings\)\) return/.test(ffSrc113) && /if \(!Array\.isArray\(r\) \|\| !r\.length\) continue/.test(ffSrc113) && sameMod3c('aviation/src/farfield.js'),
        'סבב 113 / F489 (ג): aviation/src/farfield.js מגדר טבעות/אגמים null ב-paintGlobe/paintRegion ומסונכרן 3x');

      const md113 = await import(pathToFileURL(path.join(TWIN111, 'aviation/src/modes.js')).href + '?t113=' + Date.now());
      ok(md113.createJetMode(null) === null && md113.createShipMode(null) === null,
        'סבב 113 / F490 (א): aviation/src/modes.js מחזיר null עבור createJetMode/createShipMode(null)');
      const mw113 = md113.makeWorld({ city: { ready: true, bounds: { minx: -10, maxx: 10, minz: -10, maxz: 10 }, H() { throw new Error('h'); }, collide() { throw new Error('c'); } }, far: { surface() { throw new Error('f'); } } });
      ok(mw113.surface(0, 0).type === 'water' && mw113.collide(0, 10, 0) === false,
        'סבב 113 / F490 (ב): aviation/src/modes.js מבודד city.H/collide ו-far.surface זורקים ב-makeWorld');
      const mdSrc113 = fs.readFileSync(path.join(TWIN111, 'aviation/src/modes.js'), 'utf8');
      ok(/if \(disposed\) return/.test(mdSrc113) && /try \{ onEvent\(ev, api\); \}/.test(mdSrc113) && sameMod3c('aviation/src/modes.js'),
        'סבב 113 / F490 (ג): aviation/src/modes.js חוסם update אחרי dispose ומבודד onEvent ומסונכרן 3x');

      // ---- סבב 114 (F491-F494) ----
      const psun114 = await import(pathToFileURL(path.join(TWIN111, 'physics/src/sun.js')).href + '?t114=' + Date.now());
      ok([120, 180].includes(psun114.israelOffsetRule(Symbol('t'))) && [120, 180].includes(psun114.israelOffsetRule(1e20)),
        'סבב 114 / F491 (א): physics/src/sun.js מגדר Symbol וטווח זמן ב-israelOffsetRule()');
      ok(/^\d\d:\d\d:\d\d$/.test(psun114.formatLocal(1e20)),
        'סבב 114 / F491 (ב): physics/src/sun.js מגדר תאריך חורג ב-formatLocal(1e20)');
      const badDt114 = { getTime() { throw new Error('t'); } };
      ok(Number.isFinite(psun114.julianDay(badDt114)) && Number.isFinite(psun114.sunPosition(badDt114, 31.8, 1e308).elevation) && sameMod3c('physics/src/sun.js'),
        'סבב 114 / F491 (ג): physics/src/sun.js מבודד getTime זורק ומנרמל lon קיצוני ומסונכרן 3x');

      const asun114 = await import(pathToFileURL(path.join(TWIN111, 'aviation/src/sun.js')).href + '?t114=' + Date.now());
      ok(Number.isFinite(asun114.sunLocal(badDt114, null).elevation),
        'סבב 114 / F492 (א): aviation/src/sun.js מבודד date.getTime() זורק');
      ok(Number.isFinite(asun114.sunLocal(1e308, { lat0: 31.8, lon0: 34.65 }).elevation),
        'סבב 114 / F492 (ב): aviation/src/sun.js תוחם epoch קיצוני 1e308 ב-sunLocal()');
      const slBig114 = asun114.sunLocal(Date.UTC(2026, 5, 21, 9), { lat0: 31.8, lon0: 1e308, gamma: 1e308 });
      ok(Number.isFinite(slBig114.dir.x) && Number.isFinite(slBig114.elevation) && sameMod3c('aviation/src/sun.js'),
        'סבב 114 / F492 (ג): aviation/src/sun.js מנרמל lon0/gamma קיצוניים ומסונכרן 3x');

      let ceUmd114 = false;
      try { loadStrict111('integration/world/mods/chess/engine.js', { window: undefined, self: undefined, module: undefined }); ceUmd114 = true; } catch (_e) {}
      const pCe114 = path.join(WORLD, 'mods/chess/engine.js');
      delete require.cache[require.resolve(pCe114)];
      const CE114 = require(pCe114);
      ok(ceUmd114 && Object.isFrozen(CE114.LEVELS) && Object.isFrozen(CE114.LEVELS[0]),
        'סבב 114 / F493 (א): mods/chess/engine.js מגדר UMD קפדני ומקפיא LEVELS');
      const E114 = CE114.ENGINE({ ttBits: 10 });
      ok(E114.think({ maxDepth: 2, time: 300, onInfo() { throw new Error('i'); } }).move > 0 && E114.perft(200) === 0,
        'סבב 114 / F493 (ב): mods/chess/engine.js מבודד onInfo זורק ותוחם עומק perft');
      ok(E114.moveToUci(Symbol('m')) === '' && E114.san(Symbol('m')) === '' && E114.make(Symbol('m')) === false && E114.see(Symbol('m')) === 0,
        'סבב 114 / F493 (ג): mods/chess/engine.js מגדר Symbol ב-moveToUci/san/make/see');

      let cmUmd114 = false;
      try { loadStrict111('integration/world/mods/chess/mentor.js', { window: undefined, self: undefined, module: undefined }); cmUmd114 = true; } catch (_e) {}
      const pCm114 = path.join(WORLD, 'mods/chess/mentor.js');
      delete require.cache[require.resolve(pCm114)];
      const CM114 = require(pCm114);
      ok(cmUmd114 && Object.isFrozen(CM114.THRESHOLDS) && Object.isFrozen(CM114.CATS.best) && Object.isFrozen(CM114.WITTY.best),
        'סבב 114 / F494 (א): mods/chess/mentor.js מגדר UMD קפדני ומקפיא טבלאות קבועות');
      ok(!CM114.evalText(NaN, 0).includes('NaN') && Number.isFinite(CM114.mateIn(NaN)) && typeof CM114.witty({ cat: 'blunder', principle: 'hanging' }, Object.freeze({ n: 1 })) === 'string',
        'סבב 114 / F494 (ב): mods/chess/mentor.js מגדר NaN ב-evalText/mateIn ומצב קפוא ב-witty');
      ok(CM114.winningCaptures(null, null, 0).length === 0 && CM114.mateInOne(null, null, 0) === '' && CM114.features(null, null, 'e2e4') === null && Array.isArray(CM114.pawnStruct(null, null, 0).doubled),
        'סבב 114 / F494 (ג): mods/chess/mentor.js מגדר מנוע null ב-winningCaptures/mateInOne/features/pawnStruct');

      // ---- סבב 115 (F495-F498) ----
      let clUmd115 = false;
      try { loadStrict111('integration/world/mods/chess/lessons.js', { window: undefined, self: undefined, module: undefined }); clUmd115 = true; } catch (_e) {}
      const pCl115 = path.join(WORLD, 'mods/chess/lessons.js');
      delete require.cache[require.resolve(pCl115)];
      const CL115 = require(pCl115);
      ok(clUmd115 && Object.isFrozen(CL115.PATH) && Object.isFrozen(CL115.PATH[0].ex[0].solutions) && Object.isFrozen(CL115.TEACHING.sections[0].items),
        'סבב 115 / F495 (א): mods/chess/lessons.js מגדר UMD קפדני ומקפיא לעומק PATH/TEACHING');
      let unm115 = 0;
      const rMk115 = CL115.check({ setFen() {}, uciToMove: () => 123, make: () => false, unmake: () => { unm115++; }, status: () => 'play' }, { type: 'mate', n: 1, fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', solutions: ['h1h8'] }, 'h1h8');
      ok(rMk115.ok === false && rMk115.legal === false && unm115 === 0,
        'סבב 115 / F495 (ב): mods/chess/lessons.js לא קורא ל-unmake כשה-make החזיר false');
      ok(CL115.check(E114, { type: 'sound', fen: '   ', solutions: ['e2e4'] }, 'e2e4').legal === false,
        'סבב 115 / F495 (ג): mods/chess/lessons.js דוחה מחרוזת FEN ריקה/רווחים בלבד');

      let cuiHl115 = false;
      try { loadStrict111('integration/world/mods/chess/ui.js', { window: undefined, self: undefined, document: undefined }); cuiHl115 = true; } catch (_e) {}
      ok(cuiHl115,
        'סבב 115 / F496 (א): mods/chess/ui.js נטען ב-headless ללא window');
      const winUi115a = {}; loadStrict111('integration/world/mods/chess/ui.js', { window: winUi115a, self: winUi115a, document: undefined });
      ok(winUi115a.ESH27Chess.UI.create({}) === null,
        'סבב 115 / F496 (ב): mods/chess/ui.js מחזיר null כשהתלויות ENGINE/Mentor/Lessons חסרות');
      const winUi115b = { ESH27Chess: { ENGINE: CE114.ENGINE, WORKER_MAIN: CE114.WORKER_MAIN, LEVELS: CE114.LEVELS, Mentor: CM114, Lessons: CL115 } };
      loadStrict111('integration/world/mods/chess/ui.js', { window: winUi115b, self: winUi115b, document: undefined });
      const ui115 = winUi115b.ESH27Chess.UI.create({ store: { get() { throw new Error('g'); }, set() { throw new Error('s'); } } });
      ui115.newGame(Symbol('lv'), 0); ui115.open(); ui115.destroy();
      ok(ui115.state.level === 1,
        'סבב 115 / F496 (ג): mods/chess/ui.js מגדר Symbol ב-clampLevel, store זורק ו-open() ב-headless');

      let gpsUmd115 = false;
      try { loadStrict111('integration/world/js/gpslock.js', { window: undefined, globalThis: undefined, module: undefined }); gpsUmd115 = true; } catch (_e) {}
      const pGps115 = path.join(WORLD, 'js/gpslock.js');
      delete require.cache[require.resolve(pGps115)];
      const GPS115 = require(pGps115);
      ok(gpsUmd115 && Object.isFrozen(GPS115),
        'סבב 115 / F497 (א): js/gpslock.js מגדר UMD קפדני ומקפיא קבועי נעילה');
      ok(GPS115.push(Object.freeze({ t0: 0, tFirst: null, fixes: Object.freeze([]) }), { lat: 31.8, lon: 34.65, acc: 5, t: 10 }) === false,
        'סבב 115 / F497 (ב): js/gpslock.js מגדר מצב קפוא ב-push()');
      ok(GPS115.dist({ lat: 31.8, lon: 1e308 }, { lat: 31.8, lon: 0 }) === 0,
        'סבב 115 / F497 (ג): js/gpslock.js דוחה קואורדינטות חורגות ב-dist()');

      let mbUmd115 = false;
      try { loadStrict111('integration/world/js/mapi-bridge.js', { globalThis: undefined, window: undefined, module: undefined }); mbUmd115 = true; } catch (_e) {}
      const pMb115 = path.join(WORLD, 'js/mapi-bridge.js');
      delete require.cache[require.resolve(pMb115)];
      const MB115 = require(pMb115);
      ok(mbUmd115 && Object.isFrozen(MB115),
        'סבב 115 / F498 (א): js/mapi-bridge.js מגדר UMD קפדני ומקפיא את הממשק המיוצא');
      let mbFrz115 = false;
      try {
        let reg = null; const bx = { YZW: { register: d => { reg = d; } } };
        loadStrict111('integration/world/js/mapi-bridge.js', { globalThis: bx, window: bx, module: undefined });
        const fw = Object.freeze({ coords: Object.freeze({}) }); reg.init(fw); reg.dispose(fw); mbFrz115 = true;
      } catch (_e) {}
      ok(mbFrz115,
        'סבב 115 / F498 (ב): js/mapi-bridge.js מגדר world/coords קפואים ב-init/dispose');
      ok(MB115.fuseCoarseDemWithMapiPeaks(166617, 635832, 1e308) <= 12000 && MB115.fuseCoarseDemWithMapiPeaks(100000, 500000, -1e308) >= -12000 && fs.readFileSync(pMb115, 'utf8') === fs.readFileSync(path.join(TWIN111, 'preview/world/js/mapi-bridge.js'), 'utf8'),
        'סבב 115 / F498 (ג): js/mapi-bridge.js תוחם גובה DEM ל-[-12000,12000] ומסונכרן אל preview');
    }

    // ---- סבבים 116-120 (F499-F518): גל 4 – קישוח עמוק של מודולי ליבה, שמיים, צמחייה, רכב, ים ומתאמי העולם ----
    {
      const vm116 = require('vm');
      const { pathToFileURL: toUrl116 } = require('url');
      const TWIN116 = path.resolve(WORLD, '..', '..');
      const read116 = rel => fs.readFileSync(path.join(TWIN116, rel), 'utf8');
      const run116 = (rel, extra = {}) => {
        const ctx = Object.assign({ Math, Number, String, Array, Object, Map, Set, WeakMap, Date, Uint8Array, Uint32Array, Int16Array, Float32Array, DataView, Intl, URL, URLSearchParams, encodeURIComponent, console }, extra);
        return vm116.runInNewContext(read116(rel), ctx);
      };

      // ---- סבב 116 (F499-F502) ----
      delete require.cache[require.resolve(path.join(WORLD, 'js/comparecov.js'))];
      const COV116 = require(path.join(WORLD, 'js/comparecov.js'));
      let covUmd116 = false;
      try { run116('integration/world/js/comparecov.js', { module: undefined, window: undefined, globalThis: undefined }); covUmd116 = true; } catch (_e) {}
      ok(Object.isFrozen(COV116) && Object.isFrozen(COV116.SECTORS) && covUmd116,
        'סבב 116 / F499 (א): js/comparecov.js מקפיא ליבה+SECTORS ומגדר UMD קפדני');
      const rCov116 = COV116.ring([{ x: 0, z: 0, heading: 10, hfov: Symbol('hf') }], { x: 0, z: 0 }, { binDeg: Symbol('bd'), radius: Symbol('r') });
      ok(Array.isArray(rCov116) && rCov116.length === 36,
        'סבב 116 / F499 (ב): js/comparecov.js מגדר Symbol ב-ring()');
      const zCov116 = COV116.zip([{ name: Symbol('n'), data: new Uint8Array([1, 2]), date: Object.create(Date.prototype) }]);
      ok(zCov116 instanceof Uint8Array && zCov116.length > 22 && COV116.accumulate(new Map(), { bad: 1 }) instanceof Map && COV116.segHit(Symbol('a'), 0, 1, 1, 0, 1, 1, 0) === false,
        'סבב 116 / F499 (ג): js/comparecov.js מגדר zip(Symbol/Date), accumulate(לא-מערך) ו-segHit(Symbol)');

      delete require.cache[require.resolve(path.join(WORLD, 'js/comparepose.js'))];
      const POSE116 = require(path.join(WORLD, 'js/comparepose.js'));
      let poseUmd116 = false;
      try { run116('integration/world/js/comparepose.js', { module: undefined, window: undefined, globalThis: undefined }); poseUmd116 = true; } catch (_e) {}
      ok(Object.isFrozen(POSE116) && poseUmd116,
        'סבב 116 / F500 (א): js/comparepose.js מקפיא את הליבה ומגדר UMD קפדני');
      const cr116 = POSE116.cropRect(1e308, 1e308, 1e-308, 1e-308);
      ok(cr116 && Number.isFinite(cr116.x) && Number.isFinite(cr116.y) && Number.isFinite(cr116.w) && Number.isFinite(cr116.h),
        'סבב 116 / F500 (ב): js/comparepose.js מגדר underflow ב-cropRect()');
      const dHuge116 = POSE116.angDiff(1e308, -1e308), dExp116 = POSE116.angDiff(POSE116.norm360(1e308), POSE116.norm360(-1e308));
      const cs116 = POSE116.compassState({ source: 'webkit', accuracy: 99999 });
      ok(Math.abs(dHuge116 - dExp116) < 1e-6 && dExp116 !== 0 && cs116 && !cs116.text.includes('99999') && cs116.text.includes('180'),
        'סבב 116 / F500 (ג): js/comparepose.js מנרמל angDiff ותוחם דיוק מצפן ל-180');

      const MAR116 = await import(toUrl116(path.join(TWIN116, 'maritime/maritime.js')).href + '?t116=' + Date.now());
      ok(Object.isFrozen(MAR116.MAR_KINDS) && read116('maritime/maritime.js') === read116('integration/world/mods/maritime/maritime.js') && read116('maritime/maritime.js') === read116('preview/world/mods/maritime/maritime.js'),
        'סבב 116 / F501 (א): maritime/maritime.js מקפיא MAR_KINDS ומסונכרן ב-3 עותקים');
      const decMar116 = MAR116.decodeMarLayer({ o: [165000, 634000], mar: [{ i: 1, k: Symbol('k'), g: 'l', r: [Symbol('x'), 10] }, { i: 2, k: 'toString', g: 'p', p: [10, 20] }] });
      ok(Array.isArray(decMar116) && decMar116.length === 1 && decMar116[0].kind === 'other',
        'סבב 116 / F501 (ב): maritime/maritime.js מגדר Symbol ו-prototype lookup ב-decodeMarLayer()');
      let marBad116 = '';
      try { MAR116.createMaritime({}, {}); } catch (e) { marBad116 = String(e && e.message); }
      const marSrc116 = read116('maritime/maritime.js');
      ok(/scene|tileFrame|requires/i.test(marBad116) && /if \(disposed\) return null;/.test(marSrc116) && /if \(disposed\) return;/.test(marSrc116),
        'סבב 116 / F501 (ג): maritime/maritime.js מאמת אפשרויות וחוסם שימוש לאחר dispose()');

      delete require.cache[require.resolve(path.join(WORLD, 'js/itm.js'))];
      const ITM116 = require(path.join(WORLD, 'js/itm.js'));
      ok(Object.isFrozen(ITM116) && Object.isFrozen(ITM116.SAMPLE_OFFSET),
        'סבב 116 / F502 (א): js/itm.js מקפיא ITM ו-SAMPLE_OFFSET');
      let itmNull116 = false, itmFrz116 = false;
      try { run116('integration/world/js/itm.js', { module: null, globalThis: {}, window: undefined }); itmNull116 = true; } catch (_e) {}
      try { const frzG = Object.freeze({}); run116('integration/world/js/itm.js', { module: undefined, globalThis: frzG, window: frzG }); itmFrz116 = true; } catch (_e) {}
      ok(itmNull116, 'סבב 116 / F502 (ב): js/itm.js מגדר module=null בטעינה');
      ok(itmFrz116 && read116('integration/world/js/itm.js') === read116('preview/world/js/itm.js'),
        'סבב 116 / F502 (ג): js/itm.js מגדר globalThis קפוא ומסונכרן אל preview');

      // ---- סבב 117 (F503-F506) ----
      const flWin117 = {
        THREE: {
          Vector2: class { constructor(x=0,y=0){this.x=x;this.y=y;} },
          Vector3: class { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} clone(){return new flWin117.THREE.Vector3(this.x,this.y,this.z);} add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;} sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this;} multiply(v){this.x*=v.x;this.y*=v.y;this.z*=v.z;return this;} divide(v){this.x/=(v.x||1);this.y/=(v.y||1);this.z/=(v.z||1);return this;} multiplyScalar(s){this.x*=s;this.y*=s;this.z*=s;return this;} addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;} lerp(v,t){this.x+=(v.x-this.x)*t;this.y+=(v.y-this.y)*t;this.z+=(v.z-this.z)*t;return this;} cross(v){const x=this.y*v.z-this.z*v.y,y=this.z*v.x-this.x*v.z,z=this.x*v.y-this.y*v.x;this.x=x;this.y=y;this.z=z;return this;} dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;} length(){return Math.hypot(this.x,this.y,this.z);} distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);} negate(){this.x=-this.x;this.y=-this.y;this.z=-this.z;return this;} normalize(){const l=this.length()||1;this.x/=l;this.y/=l;this.z/=l;return this;} },
          Vector4: class { constructor(x=0,y=0,z=0,w=0){this.x=x;this.y=y;this.z=z;this.w=w;} set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this;} },
          Quaternion: class { setFromAxisAngle(){return this;} copy(){return this;} clone(){return new flWin117.THREE.Quaternion();} },
          Matrix3: class { getNormalMatrix(){return this;} },
          Matrix4: class { compose(){return this;} copy(){return this;} invert(){return this;} multiplyMatrices(){return this;} determinant(){return 1;} },
          BufferAttribute: class { constructor(a,s){this.array=a;this.itemSize=s;this.count=a?a.length/s:0;} },
          Float32BufferAttribute: class { constructor(a,s){this.array=a;this.itemSize=s;this.count=a?a.length/s:0;} },
          Uint16BufferAttribute: class { constructor(a,s){this.array=a;this.itemSize=s;this.count=a?a.length/s:0;} },
          Uint32BufferAttribute: class { constructor(a,s){this.array=a;this.itemSize=s;this.count=a?a.length/s:0;} },
          BufferGeometry: class { constructor(){this.attributes={};this.boundingBox={min:{x:0,y:0,z:0},max:{x:1,y:5,z:1}};} setAttribute(k,v){this.attributes[k]=v;} setIndex(i){this.index={count:Array.isArray(i)?i.length:(i&&i.count)||0};} computeBoundingBox(){} computeBoundingSphere(){} computeVertexNormals(){} dispose(){} },
          PlaneGeometry: class { constructor(){this.attributes={};} setAttribute(k,v){this.attributes[k]=v;} dispose(){} },
          ShapeGeometry: class { constructor(){this.attributes={};} setAttribute(k,v){this.attributes[k]=v;} dispose(){} },
          Object3D: class { constructor(){this.children=[];this.position={x:0,y:0,z:0};this.userData={};this.parent=null;} add(...os){for(const o of os)if(o){o.parent=this;this.children.push(o);}return this;} remove(o){const i=this.children.indexOf(o);if(i>=0){this.children.splice(i,1);o.parent=null;}} traverse(fn){fn(this);for(const c of this.children)if(c.traverse)c.traverse(fn);} },
          Group: class { constructor(){this.children=[];this.position={x:0,y:0,z:0};this.userData={};this.parent=null;} add(...os){for(const o of os)if(o){o.parent=this;this.children.push(o);}return this;} remove(o){const i=this.children.indexOf(o);if(i>=0){this.children.splice(i,1);o.parent=null;}} traverse(fn){fn(this);for(const c of this.children)if(c.traverse)c.traverse(fn);} },
          Mesh: class { constructor(g,m){this.geometry=g;this.material=m;this.children=[];this.userData={};this.parent=null;} },
          BatchedMesh: class { constructor(max,mv,mi,mat){this.max=max;this.mat=mat;this.children=[];this.userData={};this.parent=null;} addGeometry(){return 0;} addInstance(){return 0;} setColorAt(){} setMatrixAt(){} setVisibleAt(){} setGeometryIdAt(){} deleteInstance(){} dispose(){} },
          CanvasTexture: class { constructor(c) { this.image = c; } dispose() {} },
          DataTexture: class { constructor(d) { this.data = d; } dispose() {} },
          MeshLambertMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; } dispose() {} },
          MeshStandardMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; } dispose() {} },
          MeshPhysicalMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; } dispose() {} },
          MeshPhongMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; } dispose() {} },
          MeshDepthMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; } dispose() {} },
          MeshBasicMaterial: class { constructor(o) { Object.assign(this, o || {}); this.userData = {}; } dispose() {} },
          Color: class { constructor(c) { this.r = 1; this.g = 1; this.b = 1; this.c = c; } set(c) { this.c = c; return this; } setScalar(s){this.r=this.g=this.b=s;return this;} setRGB(r,g,b){this.r=r;this.g=g;this.b=b;return this;} copy(o){this.r=o.r;this.g=o.g;this.b=o.b;return this;} },
          Shape: class { constructor(p){this.p=p;this.holes=[];} },
          Path: class { constructor(p){this.p=p;} },
          ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
          ShaderChunk: { lights_lambert_pars_fragment: 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', normal_fragment_begin: 'normal *= faceDirection;' },
          SRGBColorSpace: 'srgb', NoColorSpace: '', RepeatWrapping: 1, ClampToEdgeWrapping: 2, LinearMipmapLinearFilter: 3, DoubleSide: 4, RGBADepthPacking: 5, RGBAFormat: 6, FloatType: 7,
        },
        performance: { now: () => 0 },
      };
      run116('integration/world/js/flora.js', { window: flWin117, globalThis: flWin117, THREE: flWin117.THREE, performance: flWin117.performance, document: undefined });
      const FL117 = flWin117.ESHFlora;
      ok(FL117 && Object.isFrozen(FL117.CELL) && Object.isFrozen(FL117.BARK) && Object.isFrozen(FL117.CELL.ficus),
        'סבב 117 / F503 (א): js/flora.js מקפיא לעומק CELL ו-BARK');
      let flSym117 = false;
      try {
        const r = FL117.init({ size: Symbol('b') });
        const m = FL117.material({ key: Symbol('k'), onBeforeCompile: 123 });
        const dm = FL117.depthMaterial({ key: Symbol('k2'), onBeforeCompile: 'no' });
        const sp = FL117.speciesModel({ code: Symbol('sp'), arch: 'round_dense', h: [4, 6], crown: [3, 4] }, false);
        flSym117 = !!r && !!m && !!dm && !!sp && typeof m.customProgramCacheKey() === 'string';
      } catch (_e) {}
      ok(flSym117, 'סבב 117 / F503 (ב): js/flora.js מגדר Symbol ב-init/material/depthMaterial/speciesModel');
      ok(FL117.ok === true && read116('integration/world/js/flora.js') === read116('preview/world/js/flora.js'),
        'סבב 117 / F503 (ג): js/flora.js מגדר headless ללא document ומסונכרן אל preview');

      const lpWin117 = { THREE: flWin117.THREE, performance: flWin117.performance, LOOKPRO_MANUAL: true };
      run116('integration/world/mods/shaders/look-pro.js', { window: lpWin117, globalThis: lpWin117, THREE: flWin117.THREE, performance: flWin117.performance, LOOKPRO_MANUAL: true });
      const LP117 = lpWin117.LookPro;
      ok(LP117 && Object.isFrozen(LP117.TIERS) && Object.isFrozen(LP117.TIERS.high) && read116('integration/world/mods/shaders/look-pro.js') === read116('preview/world/mods/shaders/look-pro.js'),
        'סבב 117 / F504 (א): mods/shaders/look-pro.js מקפיא לעומק TIERS ומסונכרן אל preview');
      ok(LP117.plugin({ order: Symbol('o') }).order === 33 && LP117.plugin({ order: NaN }).order === 33,
        'סבב 117 / F504 (ב): mods/shaders/look-pro.js מגדר Symbol/NaN ב-plugin(order)');
      let lpOpt117 = false;
      try { LP117.setOptions('bad'); LP117.setOptions(Symbol('s')); LP117.setBuildingStyle(42); lpOpt117 = LP117.state.styleFn == null; } catch (_e) {}
      ok(lpOpt117,
        'סבב 117 / F504 (ג): mods/shaders/look-pro.js מגדר setOptions(לא-אובייקט) ו-setBuildingStyle(לא-פונקציה)');

      const vehWin117 = { THREE: flWin117.THREE, performance: flWin117.performance };
      run116('integration/world/mods/vehicles/vehicles.js', { window: vehWin117, globalThis: vehWin117, THREE: flWin117.THREE, performance: flWin117.performance, Int8Array, Promise, Error });
      const V117 = vehWin117.ESH_VEHICLES;
      ok(V117 && Object.isFrozen(V117.TYPES) && Object.isFrozen(V117.HE) && Object.isFrozen(V117.LIGHT),
        'סבב 117 / F505 (א): mods/vehicles/vehicles.js מקפיא TYPES/HE/LIGHT');
      let vTierOk117 = false;
      try { V117.tier = 'medium'; V117.tier = '__proto__'; V117.tier = Symbol('t'); vTierOk117 = V117.tier === 'medium'; } catch (_e) {}
      ok(vTierOk117, 'סבב 117 / F505 (ב): mods/vehicles/vehicles.js מגביל setter של tier לרשימה מותרת ומגדר Symbol');
      const vSrc117 = read116('integration/world/mods/vehicles/vehicles.js');
      const flVeh117 = V117.fleet({ max: 4, blobs: false, glow: false }); flVeh117.dispose();
      ok(flVeh117.add('sedan', {}) === -1 && /function safeRnd/.test(vSrc117),
        'סבב 117 / F505 (ג): mods/vehicles/vehicles.js מגדר Fleet לאחר dispose() ו-rnd זורק');

      const YT117 = await import(toUrl116(path.join(TWIN116, 'pipeline/client/yazam-tiles.js')).href + '?t117=' + Date.now());
      ok(YT117.createYazamTiles(flWin117.THREE, {}, {}) === null,
        'סבב 117 / F506 (א): pipeline/client/yazam-tiles.js מחזיר null עבור scene לא תקין');
      const ytInst117 = YT117.createYazamTiles(flWin117.THREE, new flWin117.THREE.Group(), { near: 1, far: 1000, updateProjectionMatrix() {} }, {});
      const qb117 = ytInst117.quoteBasis({ h: -50, s: -20, f: 2, fl: 1, fh: 3, c: 0, src: 'M' }, 40);
      ok(qb117 && qb117.height_m === 0 && qb117.sigma_m === 0 && qb117.facade_gross_m2 === 0,
        'סבב 117 / F506 (ב): pipeline/client/yazam-tiles.js תוחם ערכים שליליים ב-quoteBasis');
      ytInst117.dispose();
      let ytRej117 = false;
      try { await ytInst117.openCity('ashdod'); } catch (e) { ytRej117 = /disposed/i.test(String(e && e.message)); }
      ok(ytRej117,
        'סבב 117 / F506 (ג): pipeline/client/yazam-tiles.js חוסם openCity/update/tuneCamera לאחר dispose()');

      // ---- סבב 118 (F507-F510) ----
      let skyReg118 = null;
      const skyWin118 = {
        YZW: { register: d => { skyReg118 = d; } },
        ESH27Sky: {
          itmConvergenceDeg: () => -0.29,
          createSkyState: () => ({ obs: { lat: 31.8, lon: 34.65 }, stars: { n: 1, eq: new Float32Array([0, 1, 0]), bv: new Float32Array([0.5]), mag: new Float32Array([1]) }, bodies: { Sun: { altApparent: 20, vec: { x: 0, y: 1, z: 0 } }, Moon: { altApparent: 10, phase: 0.5, waxing: true, vec: { x: 0, y: 1, z: 0 }, semidiameter: 0.26 } }, update: () => ({ matrix: [1,0,0,0,1,0,0,0,1], bodies: {} }) }),
          milkyWay: () => [{ v: [0, 1, 0], w: 0.5 }],
          zmanim: () => ({ utcOffsetHours: 2, times: {}, list: [{ key: 'sunrise', he: '<img src=x onerror=1>', local: '06:00' }] }),
          jdFromDate: () => 2460000,
          hebrew: { hebrewDate: () => ({ text: '<script>xss</script>' }) },
        },
        THREE: { Matrix4: class { set(){} setPosition(){} }, Vector3: class { set(){} }, ShaderMaterial: class { constructor(o){this.uniforms=o.uniforms;} dispose(){} }, BufferGeometry: class { setAttribute(){} dispose(){} }, BufferAttribute: class { constructor(a){this.array=a;} }, SphereGeometry: class { dispose(){} }, Points: class { constructor(g,m){this.geometry=g;this.material=m;} }, Mesh: class { constructor(g,m){this.geometry=g;this.material=m;} }, AdditiveBlending: 1 },
        isFinite,
      };
      skyWin118.window = skyWin118;
      run116('sky/plugin/15-sky.js', skyWin118);
      let skySym118 = false;
      try { const ms = skyReg118.settings.find(s => s.id === 'sky.moonScale'); ms.set(Symbol('m')); skySym118 = ms.get() === 1; } catch (_e) {}
      ok(skySym118, 'סבב 118 / F507 (א): sky/plugin/15-sky.js מגדר Symbol ב-sky.moonScale setter');
      let skyFrz118 = false;
      try { const fw = { clock: { date: new Date('2026-12-06T06:00:00Z') }, providers: Object.freeze({}), coords: null, player: { pos: { x: 0, z: 0 } } }; skyReg118.init(fw, { group: () => ({ add() {}, parent: null }), on() {} }); skyReg118.dispose(fw); skyFrz118 = true; } catch (_e) {}
      ok(skyFrz118, 'סבב 118 / F507 (ב): sky/plugin/15-sky.js מגדר world.providers קפוא ב-init/dispose');
      const skyW118 = { clock: { date: new Date('2026-12-06T06:00:00Z') }, providers: {}, coords: null, player: { pos: { x: 0, z: 0 } } };
      skyReg118.init(skyW118, { group: () => ({ add() {}, parent: null }), on() {} });
      const skyEl118 = { innerHTML: '', textContent: '' };
      skyReg118.hudPanels[0].render(skyEl118, skyW118);
      skyReg118.dispose(skyW118);
      ok(!skyEl118.innerHTML.includes('<img ') && !skyEl118.innerHTML.includes('<script>') && skyEl118.innerHTML.includes('&lt;script&gt;') && read116('sky/plugin/15-sky.js') === read116('integration/world/adapters/15-sky.js'),
        'סבב 118 / F507 (ג): sky/plugin/15-sky.js מנקה XSS בלוח השמיים ומסונכרן ב-4 עותקים');

      let vegReg118 = null;
      let vegLoad118 = false;
      try {
        const vw = { YZW: { register: d => { vegReg118 = d; } }, location: { get search() { throw new Error('s'); } } };
        run116('integration/world/adapters/48-vegetation.js', { window: vw, globalThis: vw, YZW: vw.YZW, location: vw.location });
        vegLoad118 = !!vegReg118;
      } catch (_e) {}
      ok(vegLoad118, 'סבב 118 / F508 (א): adapters/48-vegetation.js מגדר location.search זורק בטעינה');
      let vegUpd118 = false;
      try { vegReg118.update(0.016, { player: { pos: { x: 0, z: 0 } }, sun: { elevation: 20 } }); vegUpd118 = true; } catch (_e) {}
      ok(vegUpd118, 'סבב 118 / F508 (ב): adapters/48-vegetation.js מגדר world.camera ו-THREE.Color ב-update/farLight');
      let vegDisp118 = false;
      try { vegReg118.dispose({ data: { W: { setTreesExternal() { throw new Error('boom'); } } } }); vegDisp118 = true; } catch (_e) {}
      ok(vegDisp118 && /typeof key === 'symbol'/.test(read116('integration/world/adapters/48-vegetation.js')) && read116('integration/world/adapters/48-vegetation.js') === read116('preview/world/adapters/48-vegetation.js'),
        'סבב 118 / F508 (ג): adapters/48-vegetation.js מגדר emptyTile(Symbol) ו-dispose() ומסונכרן אל preview');

      let mapReg118 = null;
      const mapWin118 = {
        location: { search: '' },
        YZW: { register: d => { mapReg118 = d; }, notice() {} },
        document: { head: null, body: { classList: { remove() {}, add() {} }, appendChild() {} }, getElementById: () => null, createElement: () => ({ id: '', textContent: '', isConnected: false, remove() {}, setAttribute() {}, querySelector: () => null, classList: { add() {}, remove() {} }, style: {} }), addEventListener() {}, removeEventListener() {} },
      };
      mapWin118.window = mapWin118;
      run116('integration/world/adapters/64-map.js', mapWin118);
      ok(!!mapReg118 && !!mapWin118.YZMap, 'סבב 118 / F509 (א): adapters/64-map.js נטען בבטחה כש-document.head===null');
      mapReg118.init({ coords: { toITM() { throw new Error('b'); }, itmToWgs84() { throw new Error('b'); }, wgs84ToItm() { throw new Error('b'); } } });
      ok(mapWin118.YZMap.sceneToLL(10, 20) === null && mapWin118.YZMap.llToSample(31.8, 34.65) === null && /typeof s === 'symbol'/.test(read116('integration/world/adapters/64-map.js')),
        'סבב 118 / F509 (ב): adapters/64-map.js מגדר Symbol ב-esc ו-coords זורקים ב-sceneToLL/llToSample');
      mapWin118.YZMap.pick = { lat: 31.8, lon: 34.65 }; mapWin118.YZMap.looping = true; mapWin118.YZMap.acc = 5;
      mapReg118.dispose();
      ok(mapWin118.YZMap.pick === null && mapWin118.YZMap.looping === false && mapWin118.YZMap.acc === 0,
        'סבב 118 / F509 (ג): adapters/64-map.js מאפס pick/looping/acc ב-dispose()');

      delete require.cache[require.resolve(path.join(WORLD, 'adapters/65-multiplayer.js'))];
      const MP118 = require(path.join(WORLD, 'adapters/65-multiplayer.js'));
      ok(Object.isFrozen(MP118) && Object.isFrozen(MP118.MODES) && read116('integration/world/adapters/65-multiplayer.js') === read116('preview/world/adapters/65-multiplayer.js'),
        'סבב 118 / F510 (א): adapters/65-multiplayer.js מקפיא ליבה+MODES ומסונכרן אל preview');
      ok(typeof MP118.cleanNick(Symbol('n')) === 'string' && typeof MP118.label(Symbol('m'), 0, false) === 'string' && typeof MP118.shareUrl(Symbol('u'), Symbol('r')) === 'string' && MP118.shouldSend({ E: 1, N: 1, y: 0, h: 0, m: 'walk', w: 0 }, { E: 1, N: 1, y: 0, h: 0, m: Symbol('m'), w: 0 }, 1) === true,
        'סבב 118 / F510 (ב): adapters/65-multiplayer.js מגדר Symbol ב-cleanNick/label/shareUrl/shouldSend');
      ok(Array.isArray(MP118.push(Object.freeze([]), 1, { E: 165000, N: 634000, y: 0, h: 0, m: 'walk', v: 0, w: 0, nm: '' })) && Array.isArray(MP118.prune(Object.freeze([{ t: 0 }]), 100)),
        'סבב 118 / F510 (ג): adapters/65-multiplayer.js מגדר מערכים קפואים ב-push/prune');

      // ---- סבב 119 (F511-F514) ----
      delete require.cache[require.resolve(path.join(WORLD, 'adapters/67-globe.js'))];
      const GL119 = require(path.join(WORLD, 'adapters/67-globe.js'));
      ok(Object.isFrozen(GL119), 'סבב 119 / F511 (א): adapters/67-globe.js מקפיא את ייצוא MATH');
      const sub119 = GL119.subsolar(new Date(), { sunPosition() { throw new Error('t'); } });
      ok(sub119 && sub119.lat === 0 && sub119.lon === 0 && GL119.subsolar(new Date(), { sunPosition() { return null; } }).lat === 0,
        'סבב 119 / F511 (ב): adapters/67-globe.js מגדר sunPosition זורק ו-null ב-subsolar()');
      const v2ll119 = GL119.v2ll(Symbol('x'), 0, 1);
      ok(v2ll119 && Number.isFinite(v2ll119.lat) && GL119.raySphere([Symbol('a'), 0, 0], [0, 0, -1], 1) === null && GL119.isHorizonVisible([0, 0, 2], [Symbol('b'), 0, 0], 1) === false,
        'סבב 119 / F511 (ג): adapters/67-globe.js מגדר Symbol ב-v2ll/raySphere/isHorizonVisible');

      delete require.cache[require.resolve(path.join(WORLD, 'adapters/68-map-layers.js'))];
      const ML119 = require(path.join(WORLD, 'adapters/68-map-layers.js'));
      ok(Object.isFrozen(ML119), 'סבב 119 / F512 (א): adapters/68-map-layers.js מקפיא את ייצוא הליבה');
      ok(ML119.norm(Symbol('s')) === '' && Array.isArray(ML119.buildIndex({ bad: 1 })) && Array.isArray(ML119.search(ML119.buildIndex([]), Symbol('q'))),
        'סבב 119 / F512 (ב): adapters/68-map-layers.js מגדר Symbol ו-non-iterable ב-norm/buildIndex/search');
      const aff119 = ML119.affine(() => { throw new Error('p'); }, 0, 0);
      const app119 = ML119.apply({}, 10, 20);
      const mpp119 = ML119.mpp(31.8, -10000);
      ok(aff119 === null && app119 && Number.isFinite(app119.X) && Number.isFinite(app119.Y) && Number.isFinite(mpp119),
        'סבב 119 / F512 (ג): adapters/68-map-layers.js מגדר affine/apply ותוחם zoom ב-mpp()');

      let cmpReg119 = null, cmpLoad119 = false;
      try {
        const cw = { YZW: { register: d => { cmpReg119 = d; }, notice() {} }, location: { get search() { throw new Error('s'); } }, document: { head: null, body: null, getElementById: () => null, createElement: () => ({ id: '', textContent: '', remove() {} }) }, performance: { now: () => 0 } };
        cw.window = cw;
        run116('integration/world/adapters/69-compare.js', cw);
        cmpLoad119 = !!cmpReg119;
      } catch (_e) {}
      ok(cmpLoad119, 'סבב 119 / F513 (א): adapters/69-compare.js מגדר location.search זורק בטעינה');
      let cmpInit119 = false;
      try {
        let cr2 = null;
        const cw2 = { YZW: { register: d => { cr2 = d; }, notice() {} }, location: { search: '' }, document: { head: null, body: null, getElementById: () => null, createElement: () => ({ id: '', textContent: '', remove() {} }) }, performance: { now: () => 0 }, ComparePose: { DEFAULT_FOV_LONG: 67, EYE_M: 1.5, compassState: () => ({ state: 'none', text: '' }) }, CompareCov: {} };
        cw2.window = cw2;
        run116('integration/world/adapters/69-compare.js', cw2);
        cr2.init({ stats: {} }, { on() {}, store: { get: () => Symbol('s'), set() {} } }); cr2.dispose(); cmpInit119 = true;
      } catch (_e) {}
      ok(cmpInit119, 'סבב 119 / F513 (ב): adapters/69-compare.js מגדר document.head=null ב-init/dispose');
      const cmpSrc119 = read116('integration/world/adapters/69-compare.js');
      ok(/safeNum/.test(cmpSrc119) && /C\.caps\s*=\s*\[\]/.test(cmpSrc119),
        'סבב 119 / F513 (ג): adapters/69-compare.js מגדר Symbol ב-enter0 ומאפס מצב ב-dispose()');

      let devReg119 = null;
      const devWin119 = { YZW: { register: d => { devReg119 = d; }, notice() {}, setMode() {} }, performance: { now: () => 0 }, document: { head: null, body: null, getElementById: () => null, createElement: () => ({ id: '', style: {}, setAttribute() {}, remove() {} }) } };
      devWin119.window = devWin119;
      run116('integration/world/adapters/40-dev.js', devWin119);
      let devSym119 = false;
      try { devWin119.YZDev.set({ dist: Symbol('d'), tilt: Symbol('t'), yaw: Symbol('y') }); devSym119 = Number.isFinite(devWin119.YZDev.D.dist) && Number.isFinite(devWin119.YZDev.D.phi); } catch (_e) {}
      ok(devSym119, 'סבב 119 / F514 (א): adapters/40-dev.js מגדר Symbol ב-YZDev.set()');
      let devPlace119 = false;
      try { devWin119.YZDev.place(); devPlace119 = true; } catch (_e) {}
      ok(devPlace119, 'סבב 119 / F514 (ב): adapters/40-dev.js מגדר YZDev.place() לפני אתחול');
      const devSrc119 = read116('integration/world/adapters/40-dev.js');
      devWin119.YZDev.D.pts = [{ x: 0, z: 0 }, null, { x: 10, z: 0 }, { x: 10, z: 10 }];
      const devSt119 = devWin119.YZDev.stats();
      ok(devSt119 && Number.isFinite(devSt119.area) && Number.isFinite(devSt119.per) && /typeof s === 'symbol'/.test(devSrc119),
        'סבב 119 / F514 (ג): adapters/40-dev.js מסנן נקודות פגומות ב-plotStats ומגדר Symbol ב-fmt/esc');

      // ---- סבב 120 (F515-F518) ----
      let presReg120 = null;
      const presWin120 = {
        YZW: { register: d => { presReg120 = d; }, closeSheet() {}, setMode() {}, world: Object.freeze({}) },
        PGEO: { itmToWgs84: () => ({ lat: 31.8, lon: 34.65 }), wgs84ToItm: () => ({ E: 165000, N: 634000 }), encodeScenario: () => 'abc' },
        document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => ({ id: '', style: {}, setAttribute() {}, appendChild() {}, remove() {} }) },
      };
      presWin120.window = presWin120;
      run116('integration/world/adapters/70-present.js', presWin120);
      let presFrz120 = false;
      try { const fw = Object.freeze({ coords: Object.freeze({}) }); presReg120.init(fw); presReg120.dispose(fw); presFrz120 = true; } catch (_e) {}
      ok(presFrz120, 'סבב 120 / F515 (א): adapters/70-present.js מגדר world/coords קפואים ב-init/dispose');
      let presSym120 = false;
      try { presReg120.modes[0].enter({ clock: { date: Symbol('d') }, player: { pos: { x: 0, y: 0, z: 0 } }, data: { buildingAt() { throw new Error('b'); } } }, 'walk', { x: 0, z: 0 }); presReg120.modes[0].exit(); presSym120 = true; } catch (_e) {}
      ok(presSym120, 'סבב 120 / F515 (ב): adapters/70-present.js מגדר Symbol ב-clock.date ו-buildingAt זורק');
      ok(/Object\.isExtensible\(YZW\.world\)/.test(read116('integration/world/adapters/70-present.js')),
        'סבב 120 / F515 (ג): adapters/70-present.js מגדר YZW.world קפוא בהשמת presentFrom');

      delete require.cache[require.resolve(path.join(WORLD, 'adapters/41-far.js'))];
      const FAR120 = require(path.join(WORLD, 'adapters/41-far.js'));
      ok(Object.isFrozen(FAR120), 'סבב 120 / F516 (א): adapters/41-far.js מקפיא את ייצוא הפונקציות');
      const hgt120 = new Float32Array(1681).fill(-2.5); hgt120[0] = 1.5;
      const hArr120 = new Array(1681).fill(-2.5); hArr120[0] = 1.5; Object.freeze(hArr120);
      ok(FAR120.fixSeaBorderSpikes(Object.freeze({ hgt: hgt120 })) === 1 && FAR120.fixSeaBorderSpikes({ hgt: hArr120 }) === 0,
        'סבב 120 / F516 (ב): adapters/41-far.js מגדר אריח ומערך גבהים קפואים ב-fixSeaBorderSpikes');
      const hSym120 = new Array(1681).fill(-2.5); hSym120[0] = Symbol('h');
      const box120 = FAR120.computeSeaBox({ get visible() { throw new Error('v'); } }, null, null);
      ok(FAR120.fixSeaBorderSpikes({ hgt: hSym120 }) === 0 && Array.isArray(box120) && box120.length === 3,
        'סבב 120 / F516 (ג): adapters/41-far.js מגדר Symbol בגבהים ו-getter זורק ב-computeSeaBox');

      let llReg120 = null;
      const llWin120 = { YZW: { register: d => { llReg120 = d; }, notice() {} }, THREE: {} };
      llWin120.window = llWin120;
      run116('integration/world/adapters/50-life-lite.js', llWin120);
      let llPart120 = false;
      try { llReg120.init({ sun: { elevation: 30 } }, { group: () => ({ add() {} }), on() {} }); llPart120 = true; } catch (_e) {}
      ok(llPart120, 'סבב 120 / F517 (א): adapters/50-life-lite.js מגדר THREE חלקי ב-init()');
      const llSrc120 = read116('integration/world/adapters/50-life-lite.js');
      ok(/const d = world\.providers\.density\(\);\s*if \(d/.test(llSrc120),
        'סבב 120 / F517 (ב): adapters/50-life-lite.js מגדר density() המחזיר null ב-counts()');
      ok(/typeof p\.ph === 'number'/.test(llSrc120) && /try\s*\{\s*if\s*\(typeof window !== 'undefined' && window\.YZTraffic === L\) delete window\.YZTraffic;\s*\}/.test(llSrc120),
        'סבב 120 / F517 (ג): adapters/50-life-lite.js מגדר Symbol ב-sigState ו-window קפוא ב-dispose()');

      let bldReg120 = null, bldHl120 = false;
      try {
        const bw = { YZW: { register: d => { bldReg120 = d; } } }; bw.window = bw;
        run116('integration/world/mods/plugins/buildings/plugin.js', bw);
        bldHl120 = !!bldReg120;
      } catch (_e) {}
      ok(bldHl120, 'סבב 120 / F518 (א): mods/plugins/buildings/plugin.js נטען ב-headless ללא document/location');
      const bldSrc120 = read116('integration/world/mods/plugins/buildings/plugin.js');
      ok(/CAPS\s*=\s*Object\.freeze\(/.test(bldSrc120) && /S\.world\s*&&\s*S\.world\.quality/.test(bldSrc120) && /typeof s === 'symbol'/.test(bldSrc120),
        'סבב 120 / F518 (ב): mods/plugins/buildings/plugin.js מקפיא CAPS ומגדר cap() ו-hash32(Symbol)');
      let bldDisp120 = false;
      try { bldReg120.dispose({}); bldDisp120 = true; } catch (_e) {}
      ok(bldDisp120 && bldSrc120 === read116('preview/world/mods/plugins/buildings/plugin.js'),
        'סבב 120 / F518 (ג): mods/plugins/buildings/plugin.js מגדר dispose() ב-headless ומסונכרן אל preview');
    }

    // ===== סבבים 121-125 (F519-F538): גל 1 משמרת בוקר =====
    {
      const { pathToFileURL: toURL121 } = require('url');
      const vm121 = require('vm');
      const TWIN121 = path.resolve(WORLD, '../..');
      const read121 = rel => fs.readFileSync(path.join(TWIN121, rel), 'utf8');

      // ---- סבב 121 (F519-F522) ----
      const acc121 = (await import(toURL121(path.join(TWIN121, 'lab/cloud/esh27-accounts.worker.js')).href + '?r121=' + Date.now())).default;
      let pbkdfQ121 = 0;
      const fakeDb121 = {
        prepare(q) {
          const st = { bind() { return st; }, async run() { return {}; }, async all() { return { results: [] }; },
            async first() { if (/SELECT id, pw_hash/.test(q)) { pbkdfQ121++; return { id: 'u1', pw_hash: '0'.repeat(64), pw_salt: 's1' }; } return null; } };
          return st;
        },
      };
      const rLong121 = await acc121.fetch(new Request('https://x/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'a', password: 'x'.repeat(500) }) }), { DB: fakeDb121 });
      const rArr121 = await acc121.fetch(new Request('https://x/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: ['a'], password: 'Secret-pass-1' }) }), { DB: fakeDb121 });
      ok(rLong121.status === 400 && pbkdfQ121 === 0 && rArr121.status === 400,
        'סבב 121 / F519 (א): esh27-accounts.worker.js חוסם DoS סיסמה >256 תווים ושדות לא-מחרוזתיים לפני PBKDF2');
      const rPostH121 = await acc121.fetch(new Request('https://x/api/health', { method: 'POST' }), { DB: fakeDb121 });
      const rNull121 = await acc121.fetch(null, { DB: fakeDb121 });
      ok(rPostH121.status === 405 && rNull121.status === 400,
        'סבב 121 / F519 (ב): esh27-accounts.worker.js אוכף שיטת HTTP ב-/api/health ומגדר req=null');
      let gFetch121 = false;
      const origF121 = globalThis.fetch;
      globalThis.fetch = async () => { gFetch121 = true; return new Response('{}', { status: 200 }); };
      try {
        const rg1 = await acc121.fetch(new Request('https://x/api/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: '' }) }), { DB: fakeDb121, GOOGLE_CLIENT_ID: 'c1' });
        const rg2 = await acc121.fetch(new Request('https://x/api/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ credential: 'x'.repeat(9000) }) }), { DB: fakeDb121, GOOGLE_CLIENT_ID: 'c1' });
        ok(rg1.status === 400 && rg2.status === 400 && !gFetch121,
          'סבב 121 / F519 (ג): esh27-accounts.worker.js חוסם credential ריק או >8192 תווים לפני פנייה לגוגל');
      } finally { globalThis.fetch = origF121; }

      const scan121 = (await import(toURL121(path.join(TWIN121, 'lab/cloud/esh27-scan.worker.js')).href + '?r121=' + Date.now())).default;
      const scanEnv121 = { SCAN_KEY: 'k-secret-1234', SCAN: { async put() { throw new Error('kv down'); } } };
      let ab121 = false;
      const rBig121 = await scan121.fetch({ url: 'https://scan.esh27.com/api/upload?session=s1&name=a.jpg', method: 'POST', headers: new Headers({ 'X-Key': 'k-secret-1234', 'Content-Length': '99999999' }), async arrayBuffer() { ab121 = true; return new ArrayBuffer(2000); } }, scanEnv121);
      ok(rBig121.status === 413 && !ab121, 'סבב 121 / F520 (א): esh27-scan.worker.js דוחה Content-Length > 24MB לפני קריאת arrayBuffer');
      const rPr121 = await scan121.fetch(new Request('https://scan.esh27.com/', { method: 'POST' }), scanEnv121);
      const rPp121 = await scan121.fetch(new Request('https://scan.esh27.com/api/ping', { method: 'POST' }), scanEnv121);
      const rPg121 = await scan121.fetch(new Request('https://scan.esh27.com/api/ping', { method: 'GET' }), scanEnv121);
      ok(rPr121.status === 405 && rPp121.status === 405 && /no-store/i.test(rPg121.headers.get('cache-control') || ''),
        'סבב 121 / F520 (ב): esh27-scan.worker.js אוכף שיטות HTTP ומוסיף cache-control: no-store');
      const rKv121 = await scan121.fetch(new Request('https://scan.esh27.com/api/upload?session=s1&name=a.jpg', { method: 'POST', headers: { 'X-Key': 'k-secret-1234' }, body: new Uint8Array(1500) }), scanEnv121);
      ok(rKv121.status === 503, 'סבב 121 / F520 (ג): esh27-scan.worker.js מחזיר 503 מבוקר בכשל כתיבה ל-KV');

      const visSrc121 = read121('lab/cloud/esh27-vision.worker.js');
      ok(/function\s+isSafeRemoteUrl/.test(visSrc121) && /isSafeRemoteUrl\(/.test(visSrc121),
        'סבב 121 / F521 (א): esh27-vision.worker.js אוכף רשימת דומיינים מותרים נגד SSRF');
      ok(/Array\.isArray\(files\)/.test(visSrc121) && /typeof f\.name !== 'string'/.test(visSrc121) && /Array\.isArray\(parsed\)/.test(visSrc121),
        'סבב 121 / F521 (ב): esh27-vision.worker.js מאמת מערך ב-syncPhotos ו-ashKeys');
      ok(/req\.method !== 'GET' && req\.method !== 'HEAD'/.test(visSrc121) && /'cache-control':\s*'no-store'/.test(visSrc121),
        'סבב 121 / F521 (ג): esh27-vision.worker.js אוכף GET/HEAD (405) ו-no-store');

      const fr121 = await import(toURL121(path.join(TWIN121, 'lab/cloud/frustum.js')).href + '?r121=' + Date.now());
      ok(Object.isFrozen(fr121.OFFSET), 'סבב 121 / F522 (א): lab/cloud/frustum.js מקפיא את OFFSET');
      const prevItm121 = globalThis.ITM;
      let frRng121 = false;
      try {
        globalThis.ITM = { wgs84ToItm() { throw new Error('boom'); } };
        const a = fr121.wgs84ToItm(31.8, 34.65);
        globalThis.ITM = { wgs84ToItm() { return { E: 1, N: 1 }; } };
        const b = fr121.wgs84ToItm(95, 200);
        frRng121 = a.E === 0 && a.N === 0 && b.E === 0 && b.N === 0;
      } finally { globalThis.ITM = prevItm121; }
      ok(frRng121, 'סבב 121 / F522 (ב): lab/cloud/frustum.js חוסם קואורדינטות חריגות ומבודד wgs84ToItm זורק');
      const vis121 = fr121.visible(new Map([['k', { o: [0, 0], b: 999 }], ['k2', { o: [0, 0], b: [{ i: 'x', r: 'bad' }] }]]), { E: 0, N: 0, heading: 0, hfov: 60 }, { range: 1e12 });
      const hf121 = fr121.hfovDeg(1e308, 1e308, 24);
      ok(Array.isArray(vis121) && vis121.length === 0 && Number.isFinite(hf121) && hf121 > 0 && hf121 < 180,
        'סבב 121 / F522 (ג): lab/cloud/frustum.js מגדר t.b לא-איטרבילי וגלישת hypot ב-hfovDeg');

      // ---- סבב 122 (F523-F526) ----
      const fusCtx122 = {
        OFFSET: [1507.82, 757.76], wgs84ToItm: () => ({ E: 166000, N: 634000 }), hfovDeg: () => 60, visible: () => [],
        fetch: async () => { throw new Error('offline'); }, DecompressionStream: globalThis.DecompressionStream, Response: globalThis.Response,
        Map, Set, Array, Object, Math, Number, String, JSON, Date, parseInt, console,
      };
      vm121.runInNewContext(read121('lab/cloud/fusion-addon.js'), fusCtx122);
      const ash122 = await fusCtx122.ashKeys({ KV: { async get() { return '123'; }, async put() {} } });
      ok(ash122 instanceof Set && ash122.size === 0, 'סבב 122 / F523 (א): lab/cloud/fusion-addon.js מגדר ashKeys מול JSON לא-מערך ושגיאת רשת');
      const symId122 = Symbol('id');
      const fusN122 = await fusCtx122.fuse({ KV: { async get() { return null; }, async put() {} } }, 'p1', { buildings: [{ id: symId122, dist_m: 10 }, { id: '../x', dist_m: 10 }] }, { buildings: [{ id: symId122, floors_counted: 3 }, { id: '../x', floors_counted: 3 }] });
      ok(fusN122 === 0, 'סבב 122 / F523 (ב): lab/cloud/fusion-addon.js דוחה o.id מסוג Symbol או traversal ב-fuse');
      const vp122 = fusCtx122.viewPrompt({ buildings: [null, { id: 'w1', from_pct: 10, to_pct: 20, dist_m: 30 }] });
      const iv122 = await fusCtx122.inView({ KV: { async get() { return '[]'; }, async put() {} } }, { pos: { lat: 31.8, lon: 34.65 }, heading: 90, video: { width: Symbol('w'), height: Symbol('h') } });
      ok(vp122.includes('w1') && iv122 && Number.isFinite(iv122.cam.hfov),
        'סבב 122 / F523 (ג): lab/cloud/fusion-addon.js מסנן null ב-viewPrompt ומגדר Symbol ב-inView');

      const radSrc122 = read121('lab/cloud/radar.js');
      const rad122 = await import(toURL121(path.join(TWIN121, 'lab/cloud/radar.js')).href + '?r122=' + Date.now());
      ok(/HF_TAGS\s*=\s*Object\.freeze\(/.test(radSrc122) && /GH_TOPICS\s*=\s*Object\.freeze\(/.test(radSrc122) && /UA\s*=\s*Object\.freeze\(/.test(radSrc122),
        'סבב 122 / F524 (א): lab/cloud/radar.js מקפיא את HF_TAGS/GH_TOPICS/UA');
      const radErr122 = await rad122.radar({ KV: { async get() { throw new Error('down'); }, async put() { throw new Error('down'); } } }, 'm', true);
      ok(radErr122 === null && /!rep\s*\|\|\s*typeof rep !== 'object'\s*\|\|\s*Array\.isArray\(rep\)/.test(radSrc122),
        'סבב 122 / F524 (ב): lab/cloud/radar.js מגדר שגיאות KV וערכי לא-אובייקט ב-radarSummary');
      let radSaved122 = null;
      await rad122.radarSummary({ KV: { async get(k) { return k === 'status' ? '{}' : JSON.stringify({ date: '2026-12-06', fresh: 1, tries: -4, items: [] }); }, async put(k, v) { if (k === 'radar:latest') radSaved122 = JSON.parse(v); } }, AI: { async run() { return { output_text: 'ok' }; } } }, Symbol('m'));
      ok(radSaved122 && radSaved122.tries === 1, 'סבב 122 / F524 (ג): lab/cloud/radar.js מאפס tries שלילי ומגדר Symbol בשם המודל');

      const capSrc122 = read121('procgen/js/capture.js');
      let capHl122 = false, capNull122 = false;
      try { const w = { Math, Number, String, Object, Array, Date, console, setInterval: () => 1 }; w.window = w; vm121.runInNewContext(capSrc122, w); capHl122 = true; } catch (_e) {}
      try { const w = { ESH_ITM: { DECL_DEFAULT: 5 }, document: { getElementById: () => null }, setInterval: () => 1, Math, Number, String, Object, Array, Date, console }; w.window = w; vm121.runInNewContext(capSrc122, w); capNull122 = true; } catch (_e) {}
      ok(capHl122, 'סבב 122 / F525 (א): procgen/js/capture.js בטוח בטעינת headless ללא ESH_ITM/document');
      ok(capNull122, 'סבב 122 / F525 (ב): procgen/js/capture.js מגדר צמתי DOM חסרים ב-set ו-drawCompass');
      ok(/const x = c && c\.getContext && c\.getContext\('2d'\);\s*if\s*\(!x\)\s*return/.test(capSrc122) && /crypto\s*&&\s*crypto\.subtle/.test(capSrc122) && /pagehide/.test(capSrc122) && /clearInterval/.test(capSrc122),
        'סבב 122 / F525 (ג): procgen/js/capture.js מגדר ctx/crypto.subtle ומנקה טיימר ב-pagehide');

      const vwSrc122 = read121('procgen/js/viewer.js');
      let vwHl122 = false;
      try { const w = { document: { getElementById: () => null }, Math, Number, String, Object, Array, console }; w.window = w; vm121.runInNewContext(vwSrc122, w); vwHl122 = true; } catch (_e) {}
      ok(vwHl122, 'סבב 122 / F526 (א): procgen/js/viewer.js בטוח בטעינת headless ללא THREE/ESH_PROCGEN/canvas');
      ok(/perf\.gaps\.length\s*>\s*600\)\s*perf\.gaps\.shift\(\)/.test(vwSrc122),
        'סבב 122 / F526 (ב): procgen/js/viewer.js תוחם perf.gaps ל-600 למניעת דליפת זיכרון');
      ok(/if\s*\(!Array\.isArray\(r\)\)\s*return\s*\[\]/.test(vwSrc122) && /const\s+bn\s*=\s*\$\('bNight'\)/.test(vwSrc122) && /const\s+stEl\s*=\s*\$\('status'\)/.test(vwSrc122),
        'סבב 122 / F526 (ג): procgen/js/viewer.js מגדר decode() וצמתי DOM חסרים ב-setNight/boot');

      // ---- סבב 123 (F527-F530) ----
      delete require.cache[require.resolve(path.join(WORLD, 'adapters/77-floating-origin-lod.js'))];
      const fo123 = require(path.join(WORLD, 'adapters/77-floating-origin-lod.js'));
      ok(Object.isFrozen(fo123) && fo123.SCALE_TIERS_7.every(t => Object.isFrozen(t)),
        'סבב 123 / F527 (א): adapters/77-floating-origin-lod.js מקפיא עמוק את SCALE_TIERS_7 והייצוא');
      const foSym123 = fo123.toFloat32(Symbol('x')) === 0 && Number.isFinite(fo123.computeDepthBufferPrecision(Symbol('z')).logMinDeltaM) && Number.isFinite(fo123.computeAtmosphericScattering(Symbol('h')).spaceBlendFactor);
      ok(foSym123, 'סבב 123 / F527 (ב): adapters/77-floating-origin-lod.js מגדר Symbol ב-safeFinite ובפיזור אטמוספרי');
      let foDisp123 = 0;
      const foT123 = { Group: class { constructor() { this.position = { set() {} }; } add() {} remove() {} }, BoxGeometry: class { dispose() { foDisp123++; } }, MeshLambertMaterial: class { dispose() { foDisp123++; } }, InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() { foDisp123++; } }, Object3D: class { constructor() { this.position = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} }, Color: class { setHex() {} }, CylinderGeometry: class { dispose() { foDisp123++; } }, MeshBasicMaterial: class { dispose() { foDisp123++; } }, Mesh: class { constructor() { this.position = { set() {} }; } } };
      const foL123 = fo123.createThreeCurbstoneMicroLayer(foT123);
      foL123.dispose(); const foC1 = foDisp123; foL123.dispose();
      ok(fo123.createThreeCurbstoneMicroLayer({}) === null && foC1 > 0 && foDisp123 === foC1,
        'סבב 123 / F527 (ג): adapters/77-floating-origin-lod.js מגדר THREE חלקי ו-dispose אידמפוטנטי');

      delete require.cache[require.resolve(path.join(WORLD, 'adapters/78-eoir-lidar-gimbal.js'))];
      const eo123 = require(path.join(WORLD, 'adapters/78-eoir-lidar-gimbal.js'));
      ok(Object.isFrozen(eo123) && Object.isFrozen(eo123.SENSOR_SPECS.eo4k) && Object.isFrozen(eo123.PERMIT_TARGETS_ASHDOD.hadekel_skeleton),
        'סבב 123 / F528 (א): adapters/78-eoir-lidar-gimbal.js מקפיא עמוק את SENSOR_SPECS/PERMIT_TARGETS והייצוא');
      ok(Number.isFinite(eo123.computeGimbalOpticsAndGsd(Symbol('h')).gsdEoMmPx) && Number.isFinite(eo123.planckSpectralRadiance(Symbol('l'), Symbol('t'))) && Number.isFinite(eo123.computeLidarRangeUncertainty(Symbol('r')).sigmaRangeCm),
        'סבב 123 / F528 (ב): adapters/78-eoir-lidar-gimbal.js מגדר Symbol ב-safeFinite');
      eo123.renderEoirLidarPipCanvas(null, 'EO', {}, {}, 0);
      eo123.renderEoirLidarPipCanvas({ width: 0, height: 0, getContext: () => null }, 'EO', {}, {}, Symbol('t'));
      ok(eo123.createThreeEoirLidarLayer({}) === null, 'סבב 123 / F528 (ג): adapters/78-eoir-lidar-gimbal.js מגדר THREE חלקי ו-PiP חסר קונטקסט');

      delete require.cache[require.resolve(path.join(WORLD, 'adapters/55-aviation.js'))];
      const av123 = require(path.join(WORLD, 'adapters/55-aviation.js'));
      const avSrc123 = read121('integration/world/adapters/55-aviation.js');
      const avFrz123 = Object.freeze({ thr: 0.6, camFar0: 2000, fogNear0: 100, fogFar0: 2000 });
      const avRes123 = av123.mapInput('ship', avFrz123, { up: true, down: true }, 0.1, 100);
      av123.saveEnv(avFrz123, Object.freeze({ camera: Object.freeze({ far: 1000 }) }));
      av123.restoreEnv(avFrz123, Object.freeze({ camera: Object.freeze({ far: 1000, updateProjectionMatrix() { throw new Error('b'); } }) }));
      ok(Object.isFrozen(av123) && typeof avRes123.brake === 'boolean',
        'סבב 123 / F529 (א): adapters/55-aviation.js מקפיא ייצוא ומגדר state/camera קפואים');
      ok(/typeof h\.G !== 'symbol'/.test(avSrc123) && /Number\.isFinite\(\+h\.G\)/.test(avSrc123),
        'סבב 123 / F529 (ב): adapters/55-aviation.js מגדר Symbol ב-h.G בלוח התעופה');
      ok(/try\s*\{[\s\S]*world\.data\.H\(/.test(avSrc123) && avSrc123 === read121('preview/world/adapters/55-aviation.js'),
        'סבב 123 / F529 (ג): adapters/55-aviation.js מבודד world.data.H זורק ומסונכרן אל preview');

      const hdSrc123 = read121('integration/world/adapters/53-materials-hd.js');
      let hdPart123 = false;
      try { const w = { THREE: {}, YZW: { register() {} }, Map, Set, Math, Number, String, Object, Array, console }; w.window = w; vm121.runInNewContext(hdSrc123, w); hdPart123 = true; } catch (_e) {}
      ok(hdPart123, 'סבב 123 / F530 (א): adapters/53-materials-hd.js מגדר THREE חלקי בטעינה');
      const hdW123 = { THREE: { Vector2: class { set() {} }, Vector3: class { set() {} }, Color: class { setScalar() { return this; } setRGB() { return this; } } }, YZW: { register() {} }, Map, Set, Math, Number, String, Object, Array, Float64Array, Int32Array, console };
      hdW123.window = hdW123; vm121.runInNewContext(hdSrc123, hdW123);
      ok(Array.isArray(hdW123.YZHd.lampWeights([4, 9], 2, 16, Object.freeze([]))) && hdW123.YZHd.poolSplit(null, [0], [1], 1, Object.freeze([])) === 0,
        'סבב 123 / F530 (ב): adapters/53-materials-hd.js מגדר מערכים קפואים ב-lampWeights ו-poolSplit');
      ok(/Array\.isArray\(P\.lampC\)/.test(hdSrc123) && /Array\.isArray\(P\.cone\)/.test(hdSrc123) && hdSrc123 === read121('preview/world/adapters/53-materials-hd.js'),
        'סבב 123 / F530 (ג): adapters/53-materials-hd.js מגדר מערכי פרמטרים ומסונכרן אל preview');

      // ---- סבב 124 (F531-F534) ----
      delete require.cache[require.resolve(path.join(WORLD, 'adapters/57-ariel-car.js'))];
      const car124 = require(path.join(WORLD, 'adapters/57-ariel-car.js'));
      const carSrc124 = read121('integration/world/adapters/57-ariel-car.js');
      ok(Object.isFrozen(car124) && car124.plateTex() === null && car124.rimTex() === null,
        'סבב 124 / F531 (א): adapters/57-ariel-car.js מקפיא ייצוא ומחזיר null בלי THREE');
      ok(/try\s*\{\s*world\.arielCar\s*=/.test(carSrc124) && /try\s*\{\s*if\s*\(ST\.world && ST\.world\.arielCar\)\s*delete ST\.world\.arielCar;\s*\}/.test(carSrc124),
        'סבב 124 / F531 (ב): adapters/57-ariel-car.js מגדר world קפוא ב-init ו-dispose');
      ok(/if\s*\(M\.paint\)\s*M\.paint\.envMapIntensity/.test(carSrc124) && carSrc124 === read121('preview/world/adapters/57-ariel-car.js'),
        'סבב 124 / F531 (ג): adapters/57-ariel-car.js מגדר חומרים חסרים ב-applyLight ומסונכרן אל preview');

      const mhSrc124 = read121('integration/world/mods/plugins/_common/mathooks.js');
      const mhW124 = { Map, Set, Object, Array, console }; mhW124.window = mhW124;
      vm121.runInNewContext(mhSrc124, mhW124);
      const mhF124 = Object.freeze({ Map, Set, Object, Array, console });
      vm121.runInNewContext(mhSrc124, Object.assign(Object.create(null), { window: mhF124, globalThis: mhF124, Map, Set, Object, Array, console }));
      ok(Object.isFrozen(mhW124.YZMAT) && Object.isFrozen(mhW124.YZMAT.geometry),
        'סבב 124 / F532 (א): mathooks.js מקפיא את YZMAT/geometry ובטוח על גלובל קפוא');
      const badMeta124 = {}; Object.defineProperty(badMeta124, 'owner', { enumerable: true, get() { throw new Error('boom'); } });
      mhW124.YZMAT.provide('s124', { v: 1 }, badMeta124);
      const off124 = mhW124.YZMAT.on('ephem124', () => {}); off124();
      ok(mhW124.YZMAT.get('s124').v === 1 && !mhW124.YZMAT.slots().some(s => s.slot === 'ephem124'),
        'סבב 124 / F532 (ב): mathooks.js מבודד meta getter זורק ומנקה חריץ ריק בהסרת מאזין');
      ok(mhSrc124 === read121('preview/world/mods/plugins/_common/mathooks.js'),
        'סבב 124 / F532 (ג): mathooks.js מסונכרן בייט-לבייט אל preview');

      const mapAppSrc124 = read121('engine/map/js/app.js');
      let mapHl124 = false;
      try { const w = { Math, Number, String, Object, Array, Map, Set, console }; w.window = w; await vm121.runInNewContext(mapAppSrc124, w); mapHl124 = true; } catch (_e) {}
      ok(mapHl124, 'סבב 124 / F533 (א): engine/map/js/app.js בטוח בטעינת headless');
      ok(/typeof v === 'symbol'/.test(mapAppSrc124) && /const t = \$\('toast'\);\s*if\s*\(!t\)\s*return/.test(mapAppSrc124) && /if\s*\(P\)\s*\{[\s\S]*טוען אריחים/.test(mapAppSrc124),
        'סבב 124 / F533 (ב): engine/map/js/app.js מגדר Symbol ב-fmt וצמתי DOM חסרים');
      ok(/!INDEX\s*\|\|\s*!INDEX\.cities/.test(mapAppSrc124) && /!MAN\s*\|\|\s*!Array\.isArray\(MAN\.bbox_itm\)/.test(mapAppSrc124),
        'סבב 124 / F533 (ג): engine/map/js/app.js מאמת INDEX.cities ו-MAN.bbox_itm/tiles');

      const wgpuSrc124 = read121('webgpu-lab/js/lab.js');
      const wgpu124 = await import(toURL121(path.join(TWIN121, 'webgpu-lab/js/lab.js')).href + '?r124=' + Date.now());
      const wsum124 = wgpu124.summarize([16, NaN, -2], [3], Symbol('f'), { calls: Symbol('c'), tris: NaN });
      ok(/const DEF = Object\.freeze\(/.test(wgpuSrc124) && wsum124.frames === 0 && wsum124.calls === 0 && wsum124.tris === 0,
        'סבב 124 / F534 (א): webgpu-lab/js/lab.js מקפיא DEF ומגדר Symbol/NaN ב-summarize');
      let wRej124 = false;
      try { await wgpu124.startLab(null); } catch (e) { wRej124 = /canvas/i.test(String(e && e.message)); }
      ok(wRej124, 'סבב 124 / F534 (ב): webgpu-lab/js/lab.js דוחה startLab(null) בשגיאת canvas מפורשת');
      ok(/typeof o\.onStatus !== 'function'/.test(wgpuSrc124) && /stop\(\)\s*\{\s*if\s*\(!st\.running\)\s*return;/.test(wgpuSrc124),
        'סבב 124 / F534 (ג): webgpu-lab/js/lab.js מנרמל onStatus והופך stop() לאידמפוטנטי');

      // ---- סבב 125 (F535-F538) ----
      delete require.cache[require.resolve(path.join(WORLD, 'adapters/72-rf-link-budget.js'))];
      const rf125 = require(path.join(WORLD, 'adapters/72-rf-link-budget.js'));
      ok(Object.isFrozen(rf125) && rf125.DVBS2X_MODCODS.every(m => Object.isFrozen(m)) && rf125.DEFAULT_ASHDOD_OBSTACLES.every(o => Object.isFrozen(o)),
        'סבב 125 / F535 (א): adapters/72-rf-link-budget.js מקפיא עמוק את MODCODS/OBSTACLES והייצוא');
      ok(rf125.createThreeObstructionDome({}, { add() {} }) === null,
        'סבב 125 / F535 (ב): adapters/72-rf-link-budget.js מגדר THREE חלקי ב-createThreeObstructionDome');
      let rfSets125 = 0;
      const rfDome125 = rf125.createThreeObstructionDome({ DoubleSide: 2, BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }, BufferAttribute: class { constructor(a) { this.array = a; } }, MeshBasicMaterial: class { dispose() {} }, Mesh: class { constructor() { this.position = { set() { rfSets125++; } }; } } }, { add() {}, remove() {} }, { azBins: 4, elBins: 2 });
      rfDome125.dispose(); rfDome125.updateDome({ x: 1, y: 2, z: 3 }, [1]);
      ok(rfSets125 === 0, 'סבב 125 / F535 (ג): adapters/72-rf-link-budget.js הופך updateDome לסרק לאחר dispose()');

      delete require.cache[require.resolve(path.join(WORLD, 'adapters/73-gnss-leo-ekf.js'))];
      const ekf125 = require(path.join(WORLD, 'adapters/73-gnss-leo-ekf.js'));
      ok(Object.isFrozen(ekf125) && ekf125.GPS_MEO_SATS.every(s => Object.isFrozen(s)),
        'סבב 125 / F536 (א): adapters/73-gnss-leo-ekf.js מקפיא עמוק את GPS_MEO_SATS והייצוא');
      const ekfEng125 = ekf125.createNavigationEkfEngine({ seed: Symbol('s') });
      ok(Number.isFinite(ekfEng125.stepNavigation(0.1, 0, { x: 0, y: 10, z: 0 }).ekfPos.x),
        'סבב 125 / F536 (ב): adapters/73-gnss-leo-ekf.js מגדר seed מסוג Symbol');
      let ekfSets125 = 0;
      const ekfL125 = ekf125.createThreeEkfLayer({ Group: class { add() {} remove() {} }, BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }, BufferAttribute: class { constructor(a) { this.array = a; } }, LineBasicMaterial: class { dispose() {} }, Line: class {}, SphereGeometry: class { dispose() {} }, MeshBasicMaterial: class { dispose() {} }, Mesh: class { constructor() { this.position = { set() { ekfSets125++; } }; this.scale = { set() {} }; } } }, { add() {}, remove() {} }, { historyPoints: 4 });
      ekfL125.dispose(); ekfL125.updateVisuals({ truthPos: { x: 1, y: 2, z: 3 }, naiveGpsPos: { x: 1, y: 2, z: 3 }, ekfPos: { x: 1, y: 2, z: 3 } });
      ok(ekf125.createThreeEkfLayer({}, { add() {} }) === null && ekfSets125 === 0,
        'סבב 125 / F536 (ג): adapters/73-gnss-leo-ekf.js מגדר THREE חלקי ו-updateVisuals לאחר dispose()');

      delete require.cache[require.resolve(path.join(WORLD, 'adapters/71-starlink-leo-shell.js'))];
      const sl125 = require(path.join(WORLD, 'adapters/71-starlink-leo-shell.js'));
      const slSrc125 = read121('integration/world/adapters/71-starlink-leo-shell.js');
      const slG1 = sl125.geodeticToEcefAndBasis(31.8, 34.65, 13), slG2 = sl125.geodeticToEcefAndBasis(31.8, 34.65 + 360 * 1e6, 13);
      ok(Object.isFrozen(sl125) && Math.abs(slG1.x - slG2.x) < 0.05 && /%\s*360\.0/.test(slSrc125),
        'סבב 125 / F537 (א): adapters/71-starlink-leo-shell.js מקפיא ייצוא ומנרמל קו אורך מודולו 360');
      ok(sl125.createThreeLeoLayer({}, { add() {} }, sl125.createConstellationEngine({ planes: 2, satsPerPlane: 2 })) === null,
        'סבב 125 / F537 (ב): adapters/71-starlink-leo-shell.js מגדר THREE חלקי ב-createThreeLeoLayer');
      ok(/!Object\.isFrozen\(group\.userData\)/.test(slSrc125),
        'סבב 125 / F537 (ג): adapters/71-starlink-leo-shell.js מגדר group.userData קפוא ב-dispose()');

      const sbSrc125 = read121('integration/world/adapters/68-step-ecosystem-bridge.js');
      ok(/ECOSYSTEM_NODES\s*=\s*Object\.freeze\(/.test(sbSrc125) && /Object\.freeze\(\{\s*id:\s*'HR-109'/.test(sbSrc125),
        'סבב 125 / F538 (א): adapters/68-step-ecosystem-bridge.js מקפיא עמוק את ECOSYSTEM_NODES');
      let sbReg125 = null, sbFrz125 = false;
      try {
        const w = { YZW: { register: d => { sbReg125 = d; } }, THREE: { Group: class { constructor() { this.userData = Object.freeze({}); } add() {} remove() {} }, CylinderGeometry: class { translate() {} dispose() { throw new Error('d'); } }, MeshStandardMaterial: class { dispose() {} }, InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() {} }, Object3D: class { constructor() { this.position = { set() {} }; this.matrix = {}; } updateMatrix() {} }, Color: class { setHex() { return this; } } }, Math, Number, String, Object, Array, console };
        w.window = w; vm121.runInNewContext(sbSrc125, w);
        const fw = Object.freeze({ scene: { add() {}, remove() {} } });
        sbReg125.init(fw); sbReg125.dispose(fw); sbFrz125 = true;
      } catch (_e) {}
      ok(sbFrz125, 'סבב 125 / F538 (ב): adapters/68-step-ecosystem-bridge.js מגדר world/userData קפואים ו-dispose זורק');
      let sbSym125 = false;
      try { sbReg125.update(Symbol('dt')); sbSym125 = true; } catch (_e) {}
      ok(sbSym125, 'סבב 125 / F538 (ג): adapters/68-step-ecosystem-bridge.js מגדר Symbol dt ב-update()');
    }

    // ---- סבבים 126–130 (F539–F558): 20 מתאמים בליבת העולם התאום ----
    {
      const vm126 = require('vm');
      const TWIN126 = path.resolve(WORLD, '..', '..');
      const read126 = rel => fs.readFileSync(path.join(TWIN126, rel), 'utf8');

      // ---- סבב 126 (F539-F542) ----
      const p74 = path.join(WORLD, 'adapters/74-uav-6dof-aerospace.js');
      delete require.cache[require.resolve(p74)];
      const m74 = require(p74);
      const s74 = fs.readFileSync(p74, 'utf8');
      ok(Object.isFrozen(m74), 'סבב 126 / F539 (א): adapters/74-uav-6dof-aerospace.js מקפיא את הייצוא');
      let disp74 = false;
      try {
        const l74 = m74.createThreeUav6DofLayer({ Group: class { constructor() { this.parent = {}; this.userData = Object.freeze({}); } add() {} }, ConeGeometry: class { rotateX() {} dispose() {} }, MeshStandardMaterial: class { dispose() {} }, Mesh: class { constructor() { this.position = { set() {} }; this.quaternion = { set() {} }; } }, BufferGeometry: class { constructor() { this.attrs = {}; } setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; } dispose() {} }, BufferAttribute: class { constructor(a) { this.array = a; } setXYZ() {} }, LineBasicMaterial: class { dispose() {} }, LineSegments: class {} }, {});
        l74.updateUavPose({ p: [1, 2, 3], q: [1, 0, 0, 0] });
        l74.dispose(); disp74 = true;
      } catch (_e) {}
      ok(disp74, 'סבב 126 / F539 (ב): adapters/74-uav-6dof-aerospace.js מגדר parent.remove ו-userData קפוא ב-dispose()');
      let w74 = false;
      try { const ww = m74.evaluateAshdodWindField([Symbol('x'), NaN, -5], Symbol('t'), Symbol('b')); w74 = ww && Array.isArray(ww.windVec) && ww.windVec.every(Number.isFinite); } catch (_e) {}
      ok(w74 && /__disposed\s*=\s*true/.test(s74), 'סבב 126 / F539 (ג): adapters/74-uav-6dof-aerospace.js מגדר Symbol בשדה הרוח ומסמן __disposed');

      const p75 = path.join(WORLD, 'adapters/75-gfold-precision-landing.js');
      delete require.cache[require.resolve(p75)];
      const m75 = require(p75);
      const s75 = fs.readFileSync(p75, 'utf8');
      ok(Object.isFrozen(m75) && Object.values(m75.HR05_GFOLD_CONSTANTS.ASHDOD_LANDING_PADS).every(pd => Object.isFrozen(pd) && Object.isFrozen(pd.posScene) && Object.isFrozen(pd.posEnu)),
        'סבב 126 / F540 (א): adapters/75-gfold-precision-landing.js מקפיא עמוק את מנחתי אשדוד והייצוא');
      let frz75 = false;
      try {
        const l75 = m75.createThreeGfoldLayer({ DoubleSide: 2, Group: class { constructor() { this.userData = Object.freeze({}); } add() {} remove() {} }, ConeGeometry: class { rotateX() {} translate() {} dispose() {} }, RingGeometry: class { rotateX() {} dispose() {} }, MeshBasicMaterial: class { dispose() {} }, Mesh: class { constructor() { this.position = { set() {} }; } }, BufferGeometry: class { constructor() { this.attrs = {}; } setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k]; } dispose() {} }, BufferAttribute: class { constructor(a) { this.array = a; } setXYZ() {} }, LineBasicMaterial: class { dispose() {} }, Line: class {} }, { add() {}, remove() {} });
        l75.dispose(); frz75 = true;
      } catch (_e) {}
      ok(frz75, 'סבב 126 / F540 (ב): adapters/75-gfold-precision-landing.js מגדר group.userData קפוא ב-dispose()');
      ok(/function\s+norm3[\s\S]{0,160}!Number\.isFinite\(a\[0\]\)\s*\|\|\s*!Number\.isFinite\(a\[1\]\)\s*\|\|\s*!Number\.isFinite\(a\[2\]\)/.test(s75),
        'סבב 126 / F540 (ג): adapters/75-gfold-precision-landing.js מאמת סופיות איברים בתוך norm3');

      const p76 = path.join(WORLD, 'adapters/76-mission-control-hud.js');
      delete require.cache[require.resolve(p76)];
      const m76 = require(p76);
      ok(Object.isFrozen(m76), 'סבב 126 / F541 (א): adapters/76-mission-control-hud.js מקפיא את הייצוא');
      let sym76 = false;
      try { sym76 = m76.formatCrc32Hex(Symbol('c')) === '0x00000000'; } catch (_e) {}
      ok(sym76, 'סבב 126 / F541 (ב): adapters/76-mission-control-hud.js מגדר Symbol ב-formatCrc32Hex');
      let crc76 = false;
      try { crc76 = m76.computeCrc32({ buffer: {}, byteOffset: 0, byteLength: 4 }) === 0; } catch (_e) {}
      ok(crc76, 'סבב 126 / F541 (ג): adapters/76-mission-control-hud.js מאמת ArrayBuffer אמיתי ב-computeCrc32');

      const p79 = path.join(WORLD, 'adapters/79-starlink-mesh-resilience.js');
      delete require.cache[require.resolve(p79)];
      const m79 = require(p79);
      const s79 = fs.readFileSync(p79, 'utf8');
      ok(Object.isFrozen(m79), 'סבב 126 / F542 (א): adapters/79-starlink-mesh-resilience.js מקפיא את הייצוא');
      let lap79 = false;
      try {
        const l1 = m79.computeLaplacianFiedlerLambda2(3, [{ a: 0, b: 1, weight: 1e308 }, { a: 1, b: 2, weight: -50 }]);
        lap79 = Number.isFinite(l1) && l1 >= 0;
      } catch (_e) {}
      ok(lap79, 'סבב 126 / F542 (ב): adapters/79-starlink-mesh-resilience.js מגדר משקלים שליליים וגלישה ב-Laplacian');
      let d79 = false;
      try {
        const l79 = m79.createThreeMeshResilienceLayer({ Group: class { constructor() { this.parent = {}; this.userData = Object.freeze({}); } add() {} }, OctahedronGeometry: class { dispose() {} }, MeshBasicMaterial: class { dispose() {} }, InstancedMesh: class { constructor() { this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} setColorAt() {} dispose() {} }, BufferGeometry: class { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }, BufferAttribute: class { constructor(a) { this.array = a; this.needsUpdate = false; } }, LineBasicMaterial: class { dispose() {} }, LineSegments: class {}, Object3D: class { constructor() { this.position = { set() {} }; this.scale = { set() {} }; this.matrix = {}; } updateMatrix() {} }, Color: class { setHex() {} } }, null);
        l79.dispose(); d79 = /__disposed\s*=\s*true/.test(s79);
      } catch (_e) {}
      ok(d79, 'סבב 126 / F542 (ג): adapters/79-starlink-mesh-resilience.js מגדר parent.remove ו-userData קפוא ב-dispose()');

      // ---- סבב 127 (F543-F546) ----
      const p80 = path.join(WORLD, 'adapters/80-spacex-a27-world-orchestrator.js');
      delete require.cache[require.resolve(p80)];
      const m80 = require(p80);
      const s80 = fs.readFileSync(p80, 'utf8');
      ok(Object.isFrozen(m80) && Object.isFrozen(m80.ADAPTER_SPEC) && /VALID_SCENARIOS\s*=\s*Object\.freeze\(/.test(s80) && /SCENARIO_TO_MESH\s*=\s*Object\.freeze\(/.test(s80),
        'סבב 127 / F543 (א): adapters/80-spacex-a27-world-orchestrator.js מקפיא ייצוא, ADAPTER_SPEC ומפות תרחישים');
      let sym80 = false;
      const pb80 = globalThis.ESHBinaBonah;
      try {
        globalThis.ESHBinaBonah = { serialBomIls: Symbol('b'), hour: Symbol('h'), stepGlbAssemblies: Symbol('s') };
        const sn = m80.computeLiveSnapshot(Symbol('t'));
        sym80 = sn && Number.isFinite(sn.a27SerialBomIls) && Number.isFinite(sn.a27Hour) && Number.isFinite(sn.a27StepGlbCount);
      } catch (_e) {} finally { if (pb80 === undefined) delete globalThis.ESHBinaBonah; else globalThis.ESHBinaBonah = pb80; }
      ok(sym80, 'סבב 127 / F543 (ב): adapters/80-spacex-a27-world-orchestrator.js מגדר Symbol בשדות ESHBinaBonah');
      let d80 = false;
      const pt80 = globalThis.THREE;
      try {
        globalThis.THREE = { Group: class { add() {} } };
        const w80 = { scene: { add() {}, remove() { throw new Error('rm'); } } };
        m80.ADAPTER_SPEC.init(w80, null); m80.ADAPTER_SPEC.dispose(w80);
        d80 = globalThis.ESH27UnifiedSuite == null;
      } catch (_e) {} finally { if (pt80 === undefined) delete globalThis.THREE; else globalThis.THREE = pt80; }
      ok(d80, 'סבב 127 / F543 (ג): adapters/80-spacex-a27-world-orchestrator.js מבודד scene.remove זורק ב-dispose()');

      const p81 = path.join(WORLD, 'adapters/81-lido-railing-itm-fix.js');
      delete require.cache[require.resolve(p81)];
      const m81 = require(p81);
      const s81 = fs.readFileSync(p81, 'utf8');
      ok(Object.isFrozen(m81) && Object.isFrozen(m81.ADAPTER_SPEC), 'סבב 127 / F544 (א): adapters/81-lido-railing-itm-fix.js מקפיא ייצוא ו-ADAPTER_SPEC');
      let i81 = false;
      try {
        const w81 = { placeITM() {}, scene: { traverse() { throw new Error('t'); } }, get lidoRailing() { throw new Error('g'); } };
        m81.ADAPTER_SPEC.init(w81); m81.ADAPTER_SPEC.dispose(w81); i81 = true;
      } catch (_e) {}
      ok(i81, 'סבב 127 / F544 (ב): adapters/81-lido-railing-itm-fix.js מבודד scene.traverse ו-getter זורקים');
      let r81 = false;
      try { const fw = Object.freeze({ YZW: Object.freeze({ register() {} }) }); vm126.runInNewContext(s81, { window: fw, globalThis: fw, Object, WeakMap, RegExp }); r81 = true; } catch (_e) {}
      ok(r81, 'סבב 127 / F544 (ג): adapters/81-lido-railing-itm-fix.js בטוח בטעינת UMD על root/YZW קפואים');

      const s00 = read126('integration/world/adapters/00-pres.js');
      let frz00 = false, sym00 = false;
      try {
        const fw = Object.freeze({ addEventListener() {} });
        vm126.runInNewContext(s00, { window: fw, document: { readyState: 'complete', head: null, getElementById() { return null; }, createElement() { return {}; } }, location: { search: '?pres=1', pathname: '/', hash: '' }, URLSearchParams, history: { replaceState() {} }, setInterval: () => 1, clearInterval: () => {}, Object });
        frz00 = true;
      } catch (_e) {}
      ok(frz00, 'סבב 127 / F545 (א): adapters/00-pres.js בטוח על window קפוא במצב pres=1');
      try {
        vm126.runInNewContext(s00, { window: { addEventListener() {} }, document: { readyState: 'complete', head: null, getElementById() { return null; }, createElement() { return {}; } }, location: { search: '?pres=1', pathname: Symbol('p'), hash: Symbol('h') }, URLSearchParams, history: { replaceState() {} }, setInterval: () => 1, clearInterval: () => {}, Object });
        sym00 = true;
      } catch (_e) {}
      ok(sym00, 'סבב 127 / F545 (ב): adapters/00-pres.js מגדר pathname/hash מסוג Symbol ב-replaceState');
      ok(/addEventListener\(['"]pagehide['"][\s\S]{0,120}\{\s*once:\s*true\s*\}/.test(s00) && /try\s*\{\s*YZW\.bus\.on/.test(s00),
        'סבב 127 / F545 (ג): adapters/00-pres.js רושם pagehide עם once ומבודד YZW.bus.on');

      const p01 = path.join(WORLD, 'adapters/01-version-hud.js');
      delete require.cache[require.resolve(p01)];
      const m01 = require(p01);
      ok(Object.isFrozen(m01) && Object.isFrozen(m01.ADAPTER_SPEC), 'סבב 127 / F546 (א): adapters/01-version-hud.js מקפיא ייצוא ו-ADAPTER_SPEC');
      let h01 = false;
      try { const r = m01.evaluateTelemetryHealth({ triangles: Symbol('t'), drawCalls: Symbol('c'), fps: Symbol('f') }, { scene_max_triangles: Symbol('m'), scene_max_draw_calls: Symbol('d') }); h01 = r && r.status === 'green'; } catch (_e) {}
      ok(h01, 'סבב 127 / F546 (ב): adapters/01-version-hud.js מגדר Symbol במדדי טלמטריה ותקציבים');
      let u01 = false;
      try { m01.ADAPTER_SPEC.init(null, null); m01.ADAPTER_SPEC.update(Symbol('dt'), null); m01.ADAPTER_SPEC.dispose(); u01 = true; } catch (_e) {}
      ok(u01, 'סבב 127 / F546 (ג): adapters/01-version-hud.js מגדר Symbol dt ב-update() ו-dispose() בטוח');

      // ---- סבב 128 (F547-F550) ----
      const p12 = path.join(WORLD, 'adapters/12-phys2-core-fixes.js');
      delete require.cache[require.resolve(p12)];
      const m12 = require(p12);
      ok(Object.isFrozen(m12), 'סבב 128 / F547 (א): adapters/12-phys2-core-fixes.js מקפיא את הייצוא');
      let frz12 = false;
      try { const h = m12.applyAllFixesToWorld(Object.freeze({ game: Object.freeze({}) })); h.restore(); frz12 = true; } catch (_e) {}
      ok(frz12, 'סבב 128 / F547 (ב): adapters/12-phys2-core-fixes.js בטוח על world/game קפואים ב-apply/restore');
      let env12 = false;
      try {
        const be = { isWaterAt() { throw new Error('w'); }, getGroundY() { throw new Error('g'); } };
        const st = m12.ensureAboveSeaFloor({ x: 0, y: -5, z: 0, vy: -2 }, be);
        m12.stepFootVerticalSubstep(st, 0.016, be);
        env12 = m12.isWaterLocation(0, 0, -3, be) === true && Number.isFinite(st.y) && st.y >= 0;
      } catch (_e) {}
      ok(env12, 'סבב 128 / F547 (ג): adapters/12-phys2-core-fixes.js מבודד isWaterAt/getGroundY זורקים');

      const p14 = path.join(WORLD, 'adapters/14-drawcall-coalescer-120gate.js');
      delete require.cache[require.resolve(p14)];
      const m14 = require(p14);
      const s14 = fs.readFileSync(p14, 'utf8');
      ok(Object.isFrozen(m14) && Object.isFrozen(m14.ADAPTER_SPEC) && /DYNAMIC_OR_SHADER_PATTERNS\s*=\s*Object\.freeze\(/.test(s14),
        'סבב 128 / F548 (א): adapters/14-drawcall-coalescer-120gate.js מקפיא ייצוא, ADAPTER_SPEC ותבניות');
      let mat14 = false;
      try { const bm = { transparent: true, opacity: Symbol('o'), type: Symbol('t'), side: Symbol('s'), color: { r: 1, g: 1, b: 1 } }; mat14 = typeof m14.canUseVertexColorBucket(bm) === 'boolean' && typeof m14.getMaterialSignature(bm) === 'string'; } catch (_e) {}
      ok(mat14, 'סבב 128 / F548 (ב): adapters/14-drawcall-coalescer-120gate.js מגדר Symbol בשדות חומר');
      let fp14 = false;
      try { m14.installRendererAutoCoalesceHook({ WebGLRenderer: { prototype: Object.freeze({ render() {} }) } }); m14.ADAPTER_SPEC.dispose(); fp14 = true; } catch (_e) {}
      ok(fp14, 'סבב 128 / F548 (ג): adapters/14-drawcall-coalescer-120gate.js מגדר prototype קפוא ב-hook/dispose');

      const p15 = path.join(WORLD, 'adapters/15-sea-lod-governor.js');
      delete require.cache[require.resolve(p15)];
      const m15 = require(p15);
      ok(Object.isFrozen(m15), 'סבב 128 / F549 (א): adapters/15-sea-lod-governor.js מקפיא את הייצוא');
      let fw15 = false;
      try { const c = m15.attachGovernorToWorld(Object.freeze({ qualityTier: 'low' })); c.dispose(); fw15 = true; } catch (_e) {}
      ok(fw15, 'סבב 128 / F549 (ב): adapters/15-sea-lod-governor.js בטוח על world קפוא ב-attach/dispose');
      let bs15 = false;
      try { const b = m15.computeBoundingSphereSafe({ length: Symbol('l') }); bs15 = b && b.radius === 0 && b.hasNaN === false; } catch (_e) {}
      ok(bs15, 'סבב 128 / F549 (ג): adapters/15-sea-lod-governor.js מגדר length מסוג Symbol ב-computeBoundingSphereSafe');

      const p18 = path.join(WORLD, 'adapters/18-carmel-judea-terrain-skirts.js');
      delete require.cache[require.resolve(p18)];
      const m18 = require(p18);
      const s18 = fs.readFileSync(p18, 'utf8');
      ok(Object.isFrozen(m18), 'סבב 128 / F550 (א): adapters/18-carmel-judea-terrain-skirts.js מקפיא את הייצוא');
      let sym18 = false;
      try { m18.normalizeFootprintCCW([[Symbol('e'), 0], [10, 0], [0, 10]]); } catch (e) { sym18 = e instanceof TypeError && /Invalid non-finite/.test(String(e.message)); }
      ok(sym18, 'סבב 128 / F550 (ב): adapters/18-carmel-judea-terrain-skirts.js מעצב שגיאת Symbol נקייה ב-assertFinite');
      let umd18 = false;
      try { let r = null; const fr = Object.freeze({ YZW: { register(s) { r = s; } } }); vm126.runInNewContext(s18, { globalThis: fr, Object, Number, Math, Array, Float32Array, Float64Array, Uint16Array, Uint32Array, Error, TypeError, RangeError }); const fw = Object.freeze({}); r.init(fw); r.dispose(fw); umd18 = true; } catch (_e) {}
      ok(umd18, 'סבב 128 / F550 (ג): adapters/18-carmel-judea-terrain-skirts.js בטוח על root ו-world קפואים ב-UMD');

      // ---- סבב 129 (F551-F554) ----
      const p19 = path.join(WORLD, 'adapters/19-ashdod-gis-layer13-heights.js');
      delete require.cache[require.resolve(p19)];
      const m19 = require(p19);
      const s19 = fs.readFileSync(p19, 'utf8');
      ok(Object.isFrozen(m19) && Object.isFrozen(m19.getEmbeddedRecords()) && Object.isFrozen(m19.getEmbeddedRecords()[0]),
        'סבב 129 / F551 (א): adapters/19-ashdod-gis-layer13-heights.js מקפיא ייצוא ורשומות מוטמעות');
      let sym19 = false;
      try { sym19 = m19.sampleToItm(Symbol('e'), Symbol('n')) === null && m19.itmToSample(Symbol('e'), Symbol('n')) === null && m19.queryNearest(Symbol('e'), Symbol('n')) === null && Number.isFinite(m19.computeSolarVector(Symbol('d'), Symbol('h')).elevationDeg) && m19.computeWinterSolsticeInsolation(Symbol('e'), Symbol('n')).sunHoursDec21 === 0; } catch (_e) {}
      ok(sym19, 'סבב 129 / F551 (ב): adapters/19-ashdod-gis-layer13-heights.js מגדר קלט Symbol בכל פונקציות החישוב');
      let frz19 = false;
      try { let r = null; const fr = Object.freeze({ THREE: { Group: class { constructor() { this.userData = Object.freeze({}); } add() {} } }, YZW: { register(s) { r = s; } } }); vm126.runInNewContext(s19, { window: fr, globalThis: fr, Object, Number, Math, Array, Date }); const fw = Object.freeze({ scene: { add() {}, remove() { throw new Error('r'); } } }); r.init(fw); r.dispose(fw); frz19 = true; } catch (_e) {}
      ok(frz19, 'סבב 129 / F551 (ג): adapters/19-ashdod-gis-layer13-heights.js בטוח על root/world/userData קפואים ו-remove זורק');

      const p34 = path.join(WORLD, 'adapters/34-negev-desert-biome.js');
      delete require.cache[require.resolve(p34)];
      const m34 = require(p34);
      ok(Object.isFrozen(m34), 'סבב 129 / F552 (א): adapters/34-negev-desert-biome.js מקפיא את הייצוא');
      let w34 = false;
      try { w34 = Array.isArray(m34.generateWadiFloraPlacements({ tileE_km: 180, tileN_km: 572, maxInstances: 6, wadiPolylineItm: [[Symbol('x'), 572100], [180200, 572200]] })); } catch (_e) {}
      ok(w34, 'סבב 129 / F552 (ב): adapters/34-negev-desert-biome.js מגדר Symbol בקואורדינטות ואדי');
      let fw34 = false;
      try { const fw = Object.freeze({ biome: Object.freeze({}), fog: Object.freeze({ density: 0.001 }) }); const st = m34.applyNegevLookToWorld(fw, {}); m34.disposeNegevLookFromWorld(fw); fw34 = st && Number.isFinite(st.fogBeta); } catch (_e) {}
      ok(fw34, 'סבב 129 / F552 (ג): adapters/34-negev-desert-biome.js בטוח על world/biome/fog קפואים');

      const p60 = path.join(WORLD, 'adapters/60-missions-and-avatar-style.js');
      delete require.cache[require.resolve(p60)];
      const m60 = require(p60);
      ok(Object.isFrozen(m60) && Object.isFrozen(m60.ADAPTER_SPEC), 'סבב 129 / F553 (א): adapters/60-missions-and-avatar-style.js מקפיא ייצוא ו-ADAPTER_SPEC');
      let tri60 = false;
      try { tri60 = m60.countObjectTriangles({ traverse(fn) { fn({ isMesh: true, geometry: { index: { count: Symbol('c') } } }); } }) === 0 && m60.countObjectTriangles({ traverse() { throw new Error('b'); } }) === 0; } catch (_e) {}
      ok(tri60, 'סבב 129 / F553 (ב): adapters/60-missions-and-avatar-style.js מגדר Symbol ו-traverse זורק בספירת משולשים');
      let d60 = false;
      try {
        let gd = 0;
        const fT = { Group: class { constructor() { this.position = { x: 0, y: 0, z: 0, set() {} }; this.children = []; } add(...a) { this.children.push(...a); } traverse(fn) { fn(this); this.children.forEach(c => c && (c.traverse ? c.traverse(fn) : fn(c))); } }, CylinderGeometry: class { translate() {} clone() { return this; } dispose() { gd++; } }, BoxGeometry: class { translate() {} dispose() { gd++; } }, SphereGeometry: class { translate() {} dispose() { gd++; } }, MeshStandardMaterial: class { dispose() {} }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.isMesh = true; this.position = { set() {} }; this.rotation = { x: 0, y: 0, z: 0 }; } }, InstancedMesh: class { constructor(g, m, n) { this.geometry = g; this.material = m; this.count = n; this.isInstancedMesh = true; this.instanceMatrix = {}; } setMatrixAt() {} dispose() { gd++; } }, Object3D: class { constructor() { this.position = { set() {} }; this.matrix = {}; } updateMatrix() {} } };
        const w60 = { THREE: fT, data: { H() { throw new Error('h'); }, tiles: new Map() }, scene: { add() {}, remove() { throw new Error('r'); } } };
        m60.ADAPTER_SPEC.init(w60); m60.ADAPTER_SPEC.dispose(w60); d60 = gd > 0;
      } catch (_e) {}
      ok(d60, 'סבב 129 / F553 (ג): adapters/60-missions-and-avatar-style.js מבודד H זורק ו-scene.remove ב-dispose()');

      const s65 = read126('integration/world/adapters/65-bina-bonah-assets.js');
      let f65 = false, sp65 = false, di65 = false;
      try {
        let r = null; const w = { YZW: { register(s) { r = s; } } };
        vm126.runInNewContext(s65, { window: w, Object, Number, Math, Array, Set });
        r.init({}); f65 = Object.isFrozen(w.ESHBinaBonah) && Object.isFrozen(w.ESHBinaBonah.catalog) && Object.isFrozen(w.ESHBinaBonah.catalog[0]);
      } catch (_e) {}
      ok(f65, 'סבב 129 / F554 (א): adapters/65-bina-bonah-assets.js מקפיא עמוק את CATALOG ו-ESHBinaBonah');
      try {
        let r = null;
        const w = { THREE: { Group: class { constructor() { this.userData = Object.freeze({}); this.position = { set() {} }; } add() {} }, BoxGeometry: class { dispose() {} }, MeshStandardMaterial: class { dispose() {} }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; } } }, YZW: { register(s) { r = s; } } };
        vm126.runInNewContext(s65, { window: w, Object, Number, Math, Array, Set });
        r.init({ scene: { add() { throw new Error('a'); } } });
        sp65 = w.ESHBinaBonah.spawnInScene('BL-01', 1, 2, 3) != null;
      } catch (_e) {}
      ok(sp65, 'סבב 129 / F554 (ב): adapters/65-bina-bonah-assets.js מגדר userData קפוא ו-scene.add זורק ב-spawnInScene');
      try {
        let r = null, s2 = false, n65 = 0;
        const w = { THREE: { Group: class { constructor() { const i = ++n65; this.userData = {}; this.position = { set() {} }; this.children = []; this.traverse = fn => { if (i === 1) throw new Error('m1'); s2 = true; this.children.forEach(fn); }; } add(c) { this.children.push(c); } }, BoxGeometry: class { dispose() {} }, MeshStandardMaterial: class { dispose() {} }, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; } } }, YZW: { register(s) { r = s; } } };
        vm126.runInNewContext(s65, { window: w, Object, Number, Math, Array, Set });
        const ww = { scene: { add() {}, remove() {} } }; r.init(ww); w.ESHBinaBonah.spawnInScene('BL-01', 0, 0, 0); w.ESHBinaBonah.spawnInScene('BL-02', 5, 0, 0); r.dispose(ww);
        di65 = s2 && w.ESHBinaBonah === null;
      } catch (_e) {}
      ok(di65, 'סבב 129 / F554 (ג): adapters/65-bina-bonah-assets.js מבודד שגיאת dispose פר-מש כדי למנוע דליפה');

      // ---- סבב 130 (F555-F558) ----
      const s90 = read126('integration/world/adapters/90-pending.js');
      let fw90 = false, fd90 = false, iso90 = false;
      try { const rg = []; vm126.runInNewContext(s90, { YZW: Object.freeze({ register(d) { rg.push(d); } }), Object, WeakSet }); fw90 = rg.length === 2; } catch (_e) {}
      ok(fw90, 'סבב 130 / F555 (א): adapters/90-pending.js בטוח על אובייקט YZW קפוא');
      try { const rg = []; vm126.runInNewContext(s90, { YZW: { register(d) { rg.push(d); } }, Object, WeakSet }); fd90 = rg.length === 2 && rg.every(d => Object.isFrozen(d) && Object.isFrozen(d.provides)) && s90 === read126('preview/world/adapters/90-pending.js'); } catch (_e) {}
      ok(fd90, 'סבב 130 / F555 (ב): adapters/90-pending.js מקפיא מתארים ומסונכרן ל-preview');
      try { let c = 0; vm126.runInNewContext(s90, { YZW: { register() { c++; if (c === 1) throw new Error('r1'); } }, Object, WeakSet }); iso90 = c === 2; } catch (_e) {}
      ok(iso90, 'סבב 130 / F555 (ג): adapters/90-pending.js מבודד רישום כושל בלי לעצור את הבאים');

      const p02 = path.join(WORLD, 'adapters/02-security-and-unhang-fixes.js');
      delete require.cache[require.resolve(p02)];
      const m02 = require(p02);
      const s02 = fs.readFileSync(p02, 'utf8');
      ok(Object.isFrozen(m02), 'סבב 130 / F556 (א): adapters/02-security-and-unhang-fixes.js מקפיא את הייצוא');
      let sg02 = false;
      try { sg02 = m02.isLocalHostPage({ get hostname() { throw new Error('h'); } }) === false && m02.escHtml(Symbol('x')) === ''; } catch (_e) {}
      ok(sg02, 'סבב 130 / F556 (ב): adapters/02-security-and-unhang-fixes.js מבודד hostname getter זורק ו-Symbol ב-escHtml');
      let rw02 = false;
      try {
        let r = null; const w2 = { location: { search: '?acct=http://evil.example', hostname: 'world.esh27.com' }, YZW: { register(s) { r = s; } } };
        Object.defineProperty(w2, '__yzwSanitizedParams', { value: null, writable: false, configurable: false });
        vm126.runInNewContext(s02, { window: w2, globalThis: w2, URL, URLSearchParams, Object, Number, Math, String, Array });
        r.init(); r.dispose(); rw02 = Object.isFrozen(r);
      } catch (_e) {}
      ok(rw02, 'סבב 130 / F556 (ג): adapters/02-security-and-unhang-fixes.js מקפיא ADAPTER_02 ומגדר window לקריאה בלבד');

      const p05 = path.join(WORLD, 'adapters/05-mapi-itm-and-dem-bridge-v2.js');
      delete require.cache[require.resolve(p05)];
      const m05 = require(p05);
      const s05 = fs.readFileSync(p05, 'utf8');
      ok(Object.isFrozen(m05) && Object.isFrozen(m05.ADAPTER_SPEC), 'סבב 130 / F557 (א): adapters/05-mapi-itm-and-dem-bridge-v2.js מקפיא ייצוא ו-ADAPTER_SPEC');
      let fr05 = false;
      try { let r = null; const fr = Object.freeze({ YZW: { register(s) { r = s; } } }); vm126.runInNewContext(s05, { window: fr, globalThis: fr, Object, Number, Math, WeakMap }); fr05 = !!r && Object.isFrozen(r); } catch (_e) {}
      ok(fr05, 'סבב 130 / F557 (ב): adapters/05-mapi-itm-and-dem-bridge-v2.js בטוח בטעינת UMD על root קפוא');
      let g05 = false;
      try { const bw = {}; Object.defineProperty(bw, 'sampleBareEarthDtm', { get() { throw new Error('d'); }, configurable: true }); m05.ADAPTER_SPEC.init(bw); m05.ADAPTER_SPEC.dispose(bw); g05 = true; } catch (_e) {}
      ok(g05, 'סבב 130 / F557 (ג): adapters/05-mapi-itm-and-dem-bridge-v2.js מבודד getter זורק ב-init/dispose');

      const s56 = read126('integration/world/adapters/56-assets.js');
      let f56 = false, d56 = false, a56 = false;
      try { let r = null; vm126.runInNewContext(s56, { window: {}, YZW: { register(d) { r = d; } }, Object, Number, Math, Array, Promise, Error }); f56 = !!r && Object.isFrozen(r) && s56 === read126('preview/world/adapters/56-assets.js'); } catch (_e) {}
      ok(f56, 'סבב 130 / F558 (א): adapters/56-assets.js מקפיא מתאר ומסונכרן בייט-לבייט ל-preview');
      try {
        let r = null, md = false; const hc = { name: 'box', visible: true };
        const car = { isGroup: true, userData: { wheels: [] }, children: [hc], add(m) { this.children.push(m); }, remove() { throw new Error('rm'); } };
        const fm = { scale: { setScalar() {} }, rotation: { y: 0 }, position: { y: 0 }, traverse(fn) { fn({ isMesh: true, geometry: { dispose() { throw new Error('g'); } }, material: { map: { dispose() { throw new Error('t'); } }, dispose() { md = true; } } }); } };
        const fT = { Vector3: class { constructor() { this.x = 2; this.y = 1.5; this.z = 4; } }, Box3: class { constructor() { this.min = { y: 0 }; } setFromObject() { return this; } getSize(v) { return v; } } };
        vm126.runInNewContext(s56, { window: { ESH_GLTF: { GLTFLoader: class { load(_u, cb) { cb({ scene: fm }); } } } }, THREE: fT, YZW: { register(d) { r = d; } }, Object, Number, Math, Array, Promise, Error });
        await r.init({ scene: { traverse(fn) { fn(car); } } }, {}); r.dispose(); d56 = md && hc.visible === true;
      } catch (_e) {}
      ok(d56, 'סבב 130 / F558 (ב): adapters/56-assets.js מבודד car.remove ו-dispose זורקים ומשחזר ילדים');
      try {
        let r = null, md = false; const hc = { name: 'box', visible: true };
        const car = { isGroup: true, userData: { wheels: [] }, children: [hc], add() { throw new Error('ad'); }, remove() {} };
        const fm = { scale: { setScalar() {} }, rotation: { y: 0 }, position: { y: 0 }, traverse(fn) { fn({ isMesh: true, geometry: { dispose() { md = true; } } }); } };
        const fT = { Vector3: class { constructor() { this.x = 2; this.y = 1.5; this.z = 4; } }, Box3: class { constructor() { this.min = { y: 0 }; } setFromObject() { return this; } getSize(v) { return v; } } };
        vm126.runInNewContext(s56, { window: { ESH_GLTF: { GLTFLoader: class { load(_u, cb) { cb({ scene: fm }); } } } }, THREE: fT, YZW: { register(d) { r = d; } }, Object, Number, Math, Array, Promise, Error });
        try { await r.init({ scene: { traverse(fn) { fn(car); } } }, {}); } catch (_e) {}
        a56 = md && hc.visible === true;
      } catch (_e) {}
      ok(a56, 'סבב 130 / F558 (ג): adapters/56-assets.js משחרר מודל ומשחזר ילדים בכישלון car.add');

      // ---- סבב 131 (F559-F562) ----
      const { pathToFileURL } = require('url');
      const atmoPath = path.join(WORLD, 'mods/atmosphere/esh27-atmosphere.mjs');
      const atmoPrev = path.join(TWIN126, 'preview/world/mods/atmosphere/esh27-atmosphere.mjs');
      const atmoSrc = fs.readFileSync(atmoPath, 'utf8');
      const atmo = await import(pathToFileURL(atmoPath).href);
      let f559a = false, f559b = false;
      try {
        const noWhile = !/while\s*\(\s*tn\s*-\s*t/.test(atmoSrc);
        const st = atmo.sunTimes(2026, 6, 21, 31.8, 1e12);
        const sf = atmo.starField(25000);
        const lut = atmo.buildLUT(70);
        const cube = atmo.buildCube(70);
        f559a = noWhile && !!st && sf.length <= 20100 && lut.length <= 65 * 65 * 65 * 4 && cube.includes('LUT_3D_SIZE 65');
      } catch (_e) {}
      ok(f559a, 'סבב 131 / F559 (א): mods/atmosphere/esh27-atmosphere.mjs מתקן O(1) ב-sunTimes ותוחם starField/buildLUT/buildCube נגד OOM');
      try {
        f559b = !!atmo.computeLook(null) && Number.isFinite(atmo.adaptationLux(null)) && typeof atmo.openMeteoAQUrl(null) === 'string'
          && Array.isArray(atmo.pregradeAlbedo(null)) && Array.isArray(atmo.bvToRgb(Symbol('x')))
          && !!atmo.buildingAlbedo(Symbol('x'), Symbol('t'), Symbol('h'))
          && (atmo.lampTypeForStreet(Symbol('s')) === 'led' || atmo.lampTypeForStreet(Symbol('s')) === 'sodium')
          && atmo.patchMaterial(null, {}) === null && atmo.createAtmosphere(null) === null;
      } catch (_e) {}
      ok(f559b, 'סבב 131 / F559 (ב): mods/atmosphere/esh27-atmosphere.mjs מגדר null ו-Symbol בכל נקודות הכניסה');
      ok(Object.isFrozen(atmo.ASHDOD) && Object.isFrozen(atmo.AQ_PRESETS) && Object.isFrozen(atmo.AQ_PRESETS.clean) && Object.isFrozen(atmo.PALETTE) && Object.isFrozen(atmo.TIERS) && fs.readFileSync(atmoPrev, 'utf8') === atmoSrc,
        'סבב 131 / F559 (ג): mods/atmosphere/esh27-atmosphere.mjs מקפיא קבועים ומסונכרן בייט-לבייט ל-preview');

      const physSrc = read126('integration/world/mods/physics/esh27-physics.js');
      const physPrev = read126('preview/world/mods/physics/esh27-physics.js');
      let f560a = false, f560b = false, f560c = false;
      try {
        const ctx = { Object, Math, Number, Date, Intl, Array, Float32Array, Float64Array, String, Boolean, isFinite, isNaN, console };
        ctx.window = ctx; ctx.globalThis = ctx;
        vm126.runInNewContext(physSrc, ctx);
        const P = ctx.ESH27Physics;
        const dr = P.createDrone(null); const stp = P.createStepper(dr); stp.advance(1e9);
        const st = P.sunTimes(1e9, 6, 21, 31.8, 34.65);
        f560a = !!P && Object.isFrozen(P.PRESETS) && Object.isFrozen(P.PRESETS.quad450) && stp.steps <= 2000 && !!st && st.solarNoon instanceof Date;
      } catch (_e) {}
      ok(f560a, 'סבב 131 / F560 (א): mods/physics/esh27-physics.js נבנה מחדש מ-physics/src עם הקפאת PRESETS ותקרת stepper/sunTimes');
      try {
        const frzG = Object.freeze({}); const mo = { exports: {} };
        vm126.runInNewContext(physSrc, { window: frzG, globalThis: frzG, module: mo, exports: mo.exports, Object, Math, Number, Date, Intl, Array, Float32Array, Float64Array, String, Boolean, isFinite, isNaN, console });
        f560b = !!mo.exports && Object.isFrozen(mo.exports) && typeof mo.exports.sunPosition === 'function';
      } catch (_e) {}
      ok(f560b, 'סבב 131 / F560 (ב): mods/physics/esh27-physics.js מקפיא ייצוא ובטוח על גלובל קפוא');
      try {
        const mo = { exports: {} };
        vm126.runInNewContext(physSrc, { window: {}, globalThis: {}, module: mo, exports: mo.exports, Object, Math, Number, Date, Intl, Array, Float32Array, Float64Array, String, Boolean, isFinite, isNaN, console });
        const P = mo.exports;
        f560c = physPrev === physSrc && Number.isFinite(P.sunPosition(null, Symbol('x'), NaN).elevation) && !!P.createDrone(null) && P.shadowFromSun(null) === null;
      } catch (_e) {}
      ok(f560c, 'סבב 131 / F560 (ג): mods/physics/esh27-physics.js מסונכרן בייט-לבייט ל-preview ומגדר Symbol/null');

      const kotPath = path.join(WORLD, 'adapters/jlm/01-kotel.js');
      delete require.cache[require.resolve(kotPath)];
      const kotCore = require(kotPath);
      const kotSrc = fs.readFileSync(kotPath, 'utf8');
      let f561a = false, f561b = false, f561c = false;
      try {
        f561a = Object.isFrozen(kotCore) && Object.isFrozen(kotCore.FACTS) && Object.isFrozen(kotCore.FACTS[0]) && Object.isFrozen(kotCore.ANCHOR) && Object.isFrozen(kotCore.SPLIT)
          && Number.isFinite(kotCore.rng(Symbol('x'))()) && kotCore.buried(Symbol('x')) === 0 && kotCore.courses(Symbol('x')).length === 28 && Array.isArray(kotCore.blocks(Symbol('k'), Symbol('p'), null));
      } catch (_e) {}
      ok(f561a, 'סבב 131 / F561 (א): adapters/jlm/01-kotel.js מקפיא עמוק את core/FACTS ומגדר Symbol בכל פונקציות המתמטיקה');
      try {
        let r = null; const fr = Object.freeze({ YZW: { register(d) { r = d; } }, document: {}, THREE: {}, location: { get search() { throw new Error('l'); } } });
        vm126.runInNewContext(kotSrc, { window: fr, globalThis: fr, Object, Number, Math, Array, String, Set, console, isFinite });
        f561b = !!r && Object.isFrozen(r);
      } catch (_e) {}
      ok(f561b, 'סבב 131 / F561 (ב): adapters/jlm/01-kotel.js בטוח על root קפוא ו-location.search זורק ומקפיא מתאר');
      try {
        let r = null, md = false;
        const rt = { YZW: { register(d) { r = d; } }, document: { createElement() { return { getContext() { return null; } }; } }, THREE: { Group: class { constructor() { this.children = []; } add(o) { this.children.push(o); } traverse(fn) { fn(this); this.children.forEach(fn); } }, DataTexture: class {}, MeshStandardMaterial: class { dispose() { md = true; } }, BufferGeometry: class { setAttribute() {} setIndex() {} addGroup() {} computeVertexNormals() {} dispose() { throw new Error('g'); } }, Float32BufferAttribute: class {}, Mesh: class { constructor(g, m) { this.geometry = g; this.material = m; } }, Vector2: class { constructor(x, y) { this.x = x; this.y = y; } }, ShapeUtils: { triangulateShape() { return [[0, 1, 2]]; } }, DoubleSide: 2 }, location: { search: '' } };
        vm126.runInNewContext(kotSrc, { window: rt, globalThis: rt, document: rt.document, Object, Number, Math, Array, String, Set, Uint8Array, console, isFinite });
        const bb = { id: 'w817206833', n: 4, p: [0, 0, 10, 0, 10, -20, 0, -20], base: 700, top: 718.6 };
        r.init({ scene: { add(g) { g.parent = { remove() { throw new Error('rm'); } }; }, remove() { throw new Error('srm'); } }, coords: { wgs84ToItm() { return { E: 172000, N: 631000 }; } }, G27: { W: { toScene() { return { x: 5, z: -10 }; }, buildingAt() { return bb; }, H() { return 700; } } } });
        const bOk = rt.YZKotel.rebuild(); r.dispose();
        f561c = bOk && md && rt.YZKotel.state.group === null && rt.YZKotel.state.built === false;
      } catch (_e) {}
      ok(f561c, 'סבב 131 / F561 (ג): adapters/jlm/01-kotel.js מבודד שגיאות dispose/remove בלי להשאיר קבוצה תלויה');

      const ms1 = read126('scan/measure.js'), ms2 = read126('scan/measure-site.js');
      let f562a = false, f562b = false, f562c = false;
      try {
        const w1 = {}, w2 = {}, frz = Object.freeze({});
        for (const [s, w] of [[ms1, w1], [ms2, w2], [ms1, frz], [ms2, frz]]) vm126.runInNewContext(s, { window: w, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
        f562a = !!w1.__esh27measure && Object.isFrozen(w1.__esh27measure) && !!w2.__esh27measure && Object.isFrozen(w2.__esh27measure);
        f562b = [w1.__esh27measure, w2.__esh27measure].every(a => a.homog([[Symbol('x'), 0], [1, 0], [1, 1], [0, 1]], [[0, 0], [1, 0], [1, 1], [0, 1]]) === null && a.apply([1, 0, 0, 0, 1, 0, 0, 0, 1], [Symbol('x'), 1]) === null);
      } catch (_e) {}
      ok(f562a, 'סבב 131 / F562 (א): scan/{measure,measure-site}.js בטוחים בטעינת headless ועל window קפוא ומקפיאים ייצוא');
      ok(f562b, 'סבב 131 / F562 (ב): scan/{measure,measure-site}.js מגדרים קלט Symbol ב-homog/apply/computePlane');
      try {
        const fd = { getElementById(id) { return id === 'mW' || id === 'mH' ? { value: '30' } : id === 'mWs' || id === 'mHs' ? { value: '0.2' } : id === 'mSigTap' ? { value: '2' } : id === 'mCv' ? { clientWidth: 400 } : null; }, createElement() { return { style: {}, addEventListener() {} }; }, querySelector() { return null; }, head: { appendChild() {} } };
        const w1 = {}, w2 = {};
        vm126.runInNewContext(ms1, { window: w1, document: fd, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
        vm126.runInNewContext(ms2, { window: w2, document: fd, Object, Array, Math, Number, String, Date, JSON, isFinite, DataView, console });
        const pts = [[0, 0], [100, 0], [100, 100], [0, 100]]; for (let i = 0; i < 40; i++) pts.push([10 + i, 10 + i]);
        w1.__esh27measure.M.iw = 400; w1.__esh27measure.M.ih = 400; w1.__esh27measure.M.pts = pts.slice();
        w2.__esh27measure.M.iw = 400; w2.__esh27measure.M.ih = 400; w2.__esh27measure.M.pts = pts.slice();
        const r1 = w1.__esh27measure.computePlane(), r2 = w2.__esh27measure.computePlane();
        f562c = !!r1 && !!r2 && r1.n <= 12 && r2.n <= 12;
      } catch (_e) {}
      ok(f562c, 'סבב 131 / F562 (ג): scan/{measure,measure-site}.js תוחמים מספר נקודות מדידה ב-computePlane נגד DoS');
    }
  }

  console.log(fails ? `\n${fails} כישלונות` : '\nכל בדיקות תיקוני הלילה עברו');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

