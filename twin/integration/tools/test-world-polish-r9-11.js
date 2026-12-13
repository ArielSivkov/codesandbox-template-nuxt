#!/usr/bin/env node
/* test-world-polish-r9-11.js — בדיקות יחידה לסבבים 9–11 של ag-hourly:
 *   1. DEFER_BOOT ב-host/host.js: התאמת מזהים אמיתיים (lab-iriya-scan-cloud, 83-sean-orbital-datacenter, lab-chess-station) + לשונית ?pres=1.
 *   2. adapters/40-dev.js: רענון צל עד גובה 900 מ' בעין הגדולה (כולל 211 מ' בפתיחה), רענון באירוע env ובטעינת אריח,
 *      הצמדת טקסלים נגד ריצוד, מקרא ודאות דינמי לשכבה 13, ותווית נקייה ב-?pres=1.
 *   3. נגישות מגע WCAG 2.2 (>=24px) בסיכות 47-power-centers.js ובנקודות המצגת #dots i,
 *      והתאמת ניסוח מקורות שכבה 13 ב-present/js/app.js + סנכרון מלא פי 3.
 * הרצה: node twin/integration/tools/test-world-polish-r9-11.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const TWIN = path.resolve(__dirname, '../..');
const WORLD = path.join(TWIN, 'integration', 'world');
let fails = 0;

function ok(cond, msg) {
  console.log((cond ? '✔ ' : '✘ ') + msg);
  if (!cond) fails++;
}

// ------------------------------------------------------------------ 1) host/host.js
{
  const hostSrc = fs.readFileSync(path.join(WORLD, 'host', 'host.js'), 'utf8');
  const m = hostSrc.match(/const DEFER_BOOT = new Set\(\[([\s\S]*?)\]\)/);
  ok(!!m, 'host.js: קיימת הגדרת DEFER_BOOT');
  const ids = m ? [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : [];
  const set = new Set(ids);

  ok(set.has('lab-iriya-scan-cloud'), 'host.js DEFER_BOOT: כולל את המזהה האמיתי lab-iriya-scan-cloud (מונע טעינת 200K נקודות לפני כניסה)');
  ok(set.has('83-sean-orbital-datacenter'), 'host.js DEFER_BOOT: כולל את המזהה האמיתי 83-sean-orbital-datacenter');
  ok(set.has('lab-chess-station'), 'host.js DEFER_BOOT: כולל את המזהה האמיתי lab-chess-station');
  ok(set.has('bina-bonah-assets'), 'host.js DEFER_BOOT: כולל את bina-bonah-assets');
  ok(set.has('spacex-a27-world-orchestrator'), 'host.js DEFER_BOOT: כולל את spacex-a27-world-orchestrator');
  ok(!set.has('iriya-scan-cloud') && !set.has('sean-orbital') && !set.has('chess-station'),
    'host.js DEFER_BOOT: אין שאריות של המזהים השגויים (iriya-scan-cloud / sean-orbital / chess-station)');
  ok(/YZ_PRES\s*\?\s*'🧭 תצוגות'\s*:\s*'🎮 מצבים'/.test(hostSrc),
    'host.js renderSheet: ב-?pres=1 הלשונית מוצגת כ"🧭 תצוגות" ובמצב רגיל נשמרת "🎮 מצבים"');
}

// ------------------------------------------------------------------ 2) adapters/40-dev.js
function runDevSandbox(opts = {}) {
  const devSrc = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
  const elems = new Map();
  function makeEl(tag) {
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      innerHTML: '',
      textContent: '',
      style: {},
      dataset: {},
      children: [],
      attributes: {},
      classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      setAttribute(k, v) { this.attributes[k] = v; },
      appendChild(c) { this.children.push(c); if (c.id) elems.set(c.id, c); return c; },
      remove() { if (this.id) elems.delete(this.id); },
      querySelectorAll() { return []; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 412, height: 48 }; },
    };
    return el;
  }
  const document = {
    body: makeEl('body'),
    head: makeEl('head'),
    hidden: false,
    createElement(t) { return makeEl(t); },
    getElementById(id) {
      if (elems.has(id)) return elems.get(id);
      for (const el of elems.values()) {
        if (el.innerHTML && el.innerHTML.includes(`id="${id}"`)) return makeEl('button');
      }
      return null;
    },
    addEventListener() {},
    removeEventListener() {},
  };

  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  }
  class Vec2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
  class Group { constructor() { this.children = []; this.visible = true; } add(c) { this.children.push(c); } remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); } traverse(fn) { fn(this); this.children.forEach(fn); } }
  class BufferGeometry { setAttribute() {} dispose() {} }
  class MeshBasicMaterial { dispose() {} }
  class Mesh { constructor(g, m) { this.geometry = g; this.material = m; } }
  const THREE = {
    Vector3: Vec3,
    Vector2: Vec2,
    Group,
    BufferGeometry,
    Float32BufferAttribute: function () {},
    MeshBasicMaterial,
    Mesh,
    DoubleSide: 2,
    ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
  };

  const listeners = new Map();
  let tileCb = null;
  let regSpec = null;
  const YZW = {
    register(s) { regSpec = s; },
    notice() {},
    setMode() {},
  };

  const tiles = new Map();
  for (const t of (opts.tiles || [])) tiles.set(t.key, t);

  const sunLight = {
    position: new Vec3(),
    target: { position: new Vec3(), updated: 0, updateMatrixWorld() { this.updated++; } },
    shadow: {
      autoUpdate: true,
      needsUpdate: false,
      mapSize: { width: 1024, height: 1024 },
      camera: { left: -85, right: 85, top: 85, bottom: -85, far: 900, projCalls: 0, updateProjectionMatrix() { this.projCalls++; } },
    },
  };
  const world = {
    scene: { fog: { near: 450, far: 1500 }, children: [], add(o) { this.children.push(o); } },
    camera: { position: new Vec3(0, 2, 0), near: 0.3, far: 2100, lookAt() {}, updateProjectionMatrix() {}, updateMatrixWorld() {} },
    renderer: { domElement: makeEl('canvas'), getPixelRatio: () => 1, setPixelRatio() {} },
    sunLight,
    sky: { material: { uniforms: { sun: { value: new Vec3(0.4, 0.8, 0.4) } } } },
    player: { mode: 'dev', selected: null },
    stats: {},
    coords: { toITM: (x, z) => ({ E: 165000 + x, N: 631000 - z }) },
    data: {
      tiles,
      H: () => 0,
      buildingAt: () => null,
      W: { root: { visible: true }, tiles, MAT: {}, radius: 1500, hiRadius: 400, pending: () => 0 },
    },
    G27: { S: { cam: { yaw: 0, pitch: 0.3 } }, showCard() {} },
  };

  const api = {
    group() { return new Group(); },
    on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); return () => {}; },
    eachTile(fn) { tileCb = fn; for (const t of tiles.values()) fn(t, 'add'); },
  };

  const win = {
    THREE,
    YZW,
    YZ_PRES: !!opts.pres,
    YZ_BOVR: opts.bovr || undefined,
    document,
    location: { search: '', origin: 'https://world.esh27.com', pathname: '/' },
    history: { replaceState() {} },
    navigator: {},
    URLSearchParams,
    performance: { now: () => 1000 },
    innerWidth: 412,
    innerHeight: 915,
    addEventListener() {},
    removeEventListener() {},
    setTimeout: () => 0,
    clearTimeout() {},
    requestAnimationFrame: fn => fn(),
    getComputedStyle: () => ({ display: 'none' }),
  };
  win.window = win;

  vm.runInNewContext(devSrc, win);
  regSpec.init(world, api);
  const mode = regSpec.modes[0];
  return {
    win, world, elems, mode, spec: regSpec,
    emit(ev, arg) { (listeners.get(ev) || []).forEach(fn => fn(arg)); },
    addTile(t) { tiles.set(t.key, t); if (tileCb) tileCb(t, 'add'); },
  };
}

{
  // א) רענון צל בגובה 211 מ' בפתיחת העין הגדולה + עצירה מעל 900 מ' + רענון ב-env + טעינת אריח + הצמדת טקסלים
  const tileMeasured = {
    key: '165_631',
    blds: [
      { id: 'w1', src: 'O', conf: 0, top: 20, base: 0, n: 3, p: [0, 0, 10, 0, 10, 10] },
      { id: 'w2', src: 'O', conf: 0, top: 15, base: 0, n: 3, p: [20, 0, 30, 0, 30, 10] },
      { id: 'w3', src: 'R', conf: 3, top: 12, base: 0, n: 3, p: [40, 0, 50, 0, 50, 10] },
    ],
  };
  const s = runDevSandbox({ pres: true, tiles: [tileMeasured] });
  const D = s.win.YZDev.D;
  s.mode.enter(s.world, 'walk', { x: 10, y: 0, z: 20 });
  // מסיימים את טרנזישן הכניסה
  D.tr = null;
  s.world.sunLight.shadow.needsUpdate = false;
  const r1 = s.mode.update(0.05, s.world, {});
  ok(r1 && r1.alt > 180 && r1.alt < 250, `40-dev: גובה פתיחה במבט עיר תקין (${r1 ? r1.alt : '?'} מ׳)`);
  ok(s.world.sunLight.shadow.needsUpdate === true, '40-dev: מפת הצל מתרעננת בפתיחת העין הגדולה בגובה ~211 מ׳ (עד 900 מ׳)');

  // אחרי התייצבות (מצלמה עומדת) אין רענון חוזר בכל פריים
  s.world.sunLight.shadow.needsUpdate = false;
  s.mode.update(0.5, s.world, {});
  ok(s.world.sunLight.shadow.needsUpdate === false && s.world.sunLight.shadow.autoUpdate === false,
    '40-dev: מצלמה עומדת מקפיאה את מפת הצל (אפס עדכונים מיותרים)');

  // אירוע env (שינוי שעה/תאריך) מאפס עמידה ומרענן צל מיד
  s.emit('env', { date: new Date() });
  ok(D.still === 0, '40-dev: אירוע env מאפס את מונה העמידה D.still לציור מיידי');
  s.mode.update(0.05, s.world, {});
  ok(s.world.sunLight.shadow.needsUpdate === true, '40-dev: שינוי שעה/תאריך (env) מרענן את מפת הצל גם במצלמה עומדת בגובה 211 מ׳');

  // טעינת אריח חדש מרעננת צל
  s.world.sunLight.shadow.needsUpdate = false;
  s.mode.update(0.5, s.world, {});
  s.addTile({ key: '165_632', blds: [{ id: 'w4', src: 'O', conf: 0, top: 18, base: 0, n: 3, p: [0, 0, 5, 0, 5, 5] }] });
  s.mode.update(0.05, s.world, {});
  ok(s.world.sunLight.shadow.needsUpdate === true, '40-dev: טעינת אריח חדש מסמנת ומרעננת את מפת הצל');

  // הצמדת טקסלים: תזוזה תת-טקסלית של 0.05 מ' אינה מזיזה את יעד מפת הצל
  const sx1 = s.world.sunLight.target.position.x;
  D.tx += 0.05;
  s.mode.update(0.05, s.world, {});
  const sx2 = s.world.sunLight.target.position.x;
  ok(sx1 === sx2, `40-dev: הצמדה לרשת טקסלים מונעת ריצוד צללים בתזוזה זעירה (${sx1} === ${sx2})`);

  // מעל 900 מ' (מבט אזורי/ארצי) — הצל כבוי לשמירת ביצועים
  D.dist = 2000;
  s.world.sunLight.shadow.needsUpdate = false;
  s.emit('env', { date: new Date() });
  const rHigh = s.mode.update(0.05, s.world, {});
  ok(rHigh && rHigh.alt > 900 && s.world.sunLight.shadow.needsUpdate === false && s.world.sunLight.shadow.autoUpdate === false,
    `40-dev: מעל 900 מ׳ (${rHigh ? rHigh.alt : '?'} מ׳) מפת הצל נשארת כבויה לשמירת ביצועים`);

  // מקרא שכבת הוודאות משקף בניינים מדודים משכבה 13
  s.win.YZDev.setLayer('conf');
  const legHtml = s.elems.get('yzLeg').innerHTML;
  ok(legHtml.includes('GIS') && legHtml.includes('13') && legHtml.includes('3') && legHtml.includes('4') && !legHtml.includes('כרגע כל הגבהים בנתונים משוערים'),
    '40-dev legend: מקרא הוודאות מציג ספירה דינמית של בניינים מדודים משכבה 13 (3 מתוך 4) במקום הטקסט המיושן');

  // תווית נקייה ב-?pres=1 מול מצב משחק רגיל
  const barPres = s.elems.get('yzDevBar').innerHTML;
  ok(barPres.includes('🚶 לרחוב') && !barPres.includes('🎮 למשחק'),
    '40-dev renderBar: במצב ?pres=1 הכפתור מוצג כ"🚶 לרחוב" בלי "🎮 למשחק"');

  // בדיקה ללא בניינים מדודים וללא ?pres=1
  const sEst = runDevSandbox({
    pres: false,
    tiles: [{ key: '200_600', blds: [{ id: 'w9', src: 'R', conf: 3, top: 10, base: 0, n: 3, p: [0, 0, 5, 0, 5, 5] }] }],
  });
  sEst.mode.enter(sEst.world, 'walk', { x: 0, y: 0, z: 0 });
  sEst.win.YZDev.setLayer('conf');
  const legEst = sEst.elems.get('yzLeg').innerHTML;
  ok(legEst.includes('משוערים') && !legEst.includes('שכבה 13'),
    '40-dev legend: באזור ללא עוגני מדידה נשמר הדיווח הכן שכל הגבהים משוערים');
  const barReg = sEst.elems.get('yzDevBar').innerHTML;
  ok(barReg.includes('🎮 למשחק'), '40-dev renderBar: ללא ?pres=1 נשמרת התווית המקורית "🎮 למשחק"');
}

// ------------------------------------------------------------------ 3) WCAG 2.2 + Present attribution + x3 sync
{
  const pcSrc = fs.readFileSync(path.join(WORLD, 'adapters', '47-power-centers.js'), 'utf8');
  const pcPinRule = pcSrc.match(/#yzPcLayer\s+\.pc-pin\{([^}]+)\}/);
  ok(!!pcPinRule && /min-width:\s*24px/.test(pcPinRule[1]) && /min-height:\s*24px/.test(pcPinRule[1]),
    '47-power-centers.js: סיכות מוקדי הכוח עומדות ברצפת מגע WCAG 2.2 (>=24×24px)');

  const presHtmlPaths = [
    path.join(TWIN, 'present', 'index.html'),
    path.join(WORLD, 'mods', 'present', 'index.html'),
    path.join(TWIN, 'preview', 'world', 'mods', 'present', 'index.html'),
  ];
  const presHtml = fs.readFileSync(presHtmlPaths[0], 'utf8');
  const dotRule = presHtml.match(/#dots\s+i\{([^}]+)\}/);
  ok(!!dotRule && /width:\s*24px/.test(dotRule[1]) && /height:\s*24px/.test(dotRule[1]) && /background-clip:\s*content-box/.test(dotRule[1]),
    'present/index.html: נקודות השקופיות #dots i עומדות ברצפת מגע WCAG 2.2 (24×24px עם background-clip:content-box)');
  ok(presHtmlPaths.every(p => Buffer.compare(fs.readFileSync(p), Buffer.from(presHtml, 'utf8')) === 0),
    'present/index.html: מסונכרן זהה ב-100% בכל 3 העותקים');

  const appPaths = [
    path.join(TWIN, 'present', 'js', 'app.js'),
    path.join(WORLD, 'mods', 'present', 'js', 'app.js'),
    path.join(TWIN, 'preview', 'world', 'mods', 'present', 'js', 'app.js'),
  ];
  const appSrc = fs.readFileSync(appPaths[0], 'utf8');
  ok(/b\.src\s*===\s*['"]O['"]/.test(appSrc) && /updateAttribution/.test(appSrc) && /שכבה 13/.test(appSrc),
    'present/js/app.js: מעדכן דינמית את כרטיס הבניין, כותרת המקורות והאזהרות כשיש גבהים מדודים משכבה 13');
  ok(appPaths.every(p => Buffer.compare(fs.readFileSync(p), Buffer.from(appSrc, 'utf8')) === 0),
    'present/js/app.js: מסונכרן זהה ב-100% בכל 3 העותקים');
}

console.log(fails ? `\n${fails} כישלונות` : '\nמוכן — כל בדיקות הליטוש (סבבים 9–11) עברו בהצלחה');
process.exit(fails ? 1 : 0);
