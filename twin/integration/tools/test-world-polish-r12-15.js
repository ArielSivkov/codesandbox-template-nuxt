#!/usr/bin/env node
/* test-world-polish-r12-15.js — בדיקות יחידה לסבבים 12–16 של ag-hourly (ללא דפדפן, ללא מגע ב-4 הקבצים המוגנים):
 *   R12: סנכרון חי שמיים-ים-ערפל ב-45-maritime.js, כיול יום וחול ב-61-beauty.js, מניעת כפילות מגדלור ב-70-lighthouse.js, ואסותא אשדוד ב-landmarks.js.
 *   R13: עזרי תכנון ישראליים ב-js/itm.js (GovMap, XPLAN, Complot, safeMavatUrl) + toRealITM ב-40-dev.js, 64-map.js ו-game.js.
 *   R14: דחיסת דלתא-בסיס36 ב-19-sean-heights.js (<50KB), כיבוי look/index.json הריק, דחיית דגמי דמות/רכב ב-game.js ומניעת כפילות ב-56-assets.js.
 *   R15/R16: טוהר מלא של ?pres=1 ב-00-pres.js/host.js/game.js, פס סיור 5 תחנות אשדוד (כולל מטרופול), כפתור צפון, שימור pres=1 בשיתוף,
 *            שימור yz:vegetation ב-aerialHide ו-hcap משופר במבט עיר.
 * הרצה: node twin/integration/tools/test-world-polish-r12-15.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TWIN = path.resolve(__dirname, '../..');
const WORLD = path.join(TWIN, 'integration', 'world');
const PREVIEW = path.join(TWIN, 'preview', 'world');
let fails = 0;

function ok(cond, msg) {
  console.log((cond ? '✔ ' : '✘ ') + msg);
  if (!cond) fails++;
}

class ColorMock {
  constructor(r = 0, g, b) {
    if (typeof r === 'number' && g === undefined) {
      this.r = ((r >> 16) & 255) / 255;
      this.g = ((r >> 8) & 255) / 255;
      this.b = (r & 255) / 255;
    } else if (r && typeof r === 'object') {
      this.r = r.r || 0; this.g = r.g || 0; this.b = r.b || 0;
    } else {
      this.r = r || 0; this.g = g || 0; this.b = b || 0;
    }
  }
  clone() { return new ColorMock(this.r, this.g, this.b); }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
  multiply(c) { this.r *= c.r; this.g *= c.g; this.b *= c.b; return this; }
  getHex() { return ((Math.round(this.r * 255) & 255) << 16) | ((Math.round(this.g * 255) & 255) << 8) | (Math.round(this.b * 255) & 255); }
}

// ================================================================== R12: יופי חופי, מגדלור ואסותא
{
  // 1) 45-maritime.js: סנכרון חי לערפל ולשמיים מתוך update()
  const marSrc = fs.readFileSync(path.join(WORLD, 'adapters', '45-maritime.js'), 'utf8');
  let marSpec = null;
  const skyCalls = [];
  const ctx = {
    YZW: { register(s) { marSpec = s; } },
    THREE: {},
    URL,
    location: { href: 'http://localhost/' },
    fetch: async () => ({ ok: true, json: async () => ({ features: [] }) }),
  };
  vm.runInNewContext(marSrc, ctx);
  ok(!!marSpec, 'R12 / 45-maritime: מתאם הים נרשם בהצלחה');
  const marUpdIdx = marSrc.indexOf('update(dt, world)');
  const marDispIdx = marSrc.indexOf('dispose(world) {', marUpdIdx);
  const marUpdBody = marUpdIdx > 0 && marDispIdx > marUpdIdx ? marSrc.slice(marUpdIdx, marDispIdx) : '';
  ok(/function skySig\(world\)/.test(marSrc) && marUpdBody.includes('skySig(world)') && marUpdBody.includes('sky(world)'),
    'R12 / 45-maritime: לולאת update() מסנכרנת את שיידר הים כשמשתנים ערפל או צבעי שמיים');

  // 2) 61-beauty.js: כיול חשיפה 1.32, אובך חופי והחזר חול חמים
  const btySrc = fs.readFileSync(path.join(WORLD, 'adapters', '61-beauty.js'), 'utf8');
  let btySpec = null;
  const btyWin = {
    THREE: {
      Color: ColorMock,
      Vector3: function (x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.set = (a, b, c) => { this.x = a; this.y = b; this.z = c; }; this.setScalar = v => { this.x = this.y = this.z = v; }; },
      Vector2: function (x = 0, y = 0) { this.x = x; this.y = y; this.set = (a, b) => { this.x = a; this.y = b; }; },
      ShaderMaterial: function (o) { this.uniforms = o.uniforms; this.dispose = () => {}; },
      SphereGeometry: function () { this.dispose = () => {}; },
      Mesh: function (g, m) { this.geometry = g; this.material = m; this.position = { copy() {} }; },
      BackSide: 1, SRGBColorSpace: 'srgb', ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2,
    },
    YZW: { register(s) { btySpec = s; } },
    location: { search: '' },
    URLSearchParams,
  };
  btyWin.window = btyWin;
  vm.runInNewContext(btySrc, btyWin);
  ok(btyWin.YZBeauty && btyWin.YZBeauty.day.exposure === 1.32,
    `R12 / 61-beauty: חשיפת יום מכוילת ל-1.32 (בפועל: ${btyWin.YZBeauty && btyWin.YZBeauty.day.exposure})`);
  ok(btyWin.YZBeauty && btyWin.YZBeauty.day.hor === 0xb8cce0 && btyWin.YZBeauty.day.fog === 0xc6d2e0 && btyWin.YZBeauty.day.ground === 0xb5a388,
    'R12 / 61-beauty: צבעי אופק (#b8cce0), ערפל (#c6d2e0) וחול חמים (#b5a388) תואמים למדידות צילום 044');

  const hemiGround = new ColorMock(0x405060);
  const btyWorld = {
    renderer: { toneMappingExposure: 1, capabilities: { getMaxAnisotropy: () => 4 } },
    scene: { fog: { color: new ColorMock(0xffffff) }, background: new ColorMock(0xffffff) },
    sky: { material: { uniforms: { top: { value: new ColorMock(0x3d7fc4) }, hor: { value: new ColorMock(0xcfe0ec) }, cloud: { value: 0.2 } } } },
    sun: { elevation: 45, dir: { x: 0.2, y: 0.9, z: 0.2 } },
    sunLight: { intensity: 1, color: new ColorMock(0xffffff) },
    hemi: { intensity: 1, groundColor: hemiGround },
    weather: { cloud: 0, wind: { x: 0, z: 0 } },
    quality: { tier: 'medium' },
    data: { MAT: {} },
  };
  btySpec.init(btyWorld, { group: () => ({ add() {} }), on() {} });
  ok(hemiGround.r > 0.55 && hemiGround.r > hemiGround.b,
    'R12 / 61-beauty: ביום בהיר צבע החזר הקרקע hemi.groundColor מתחמם לעבר חול אשדוד');
  btySpec.dispose(btyWorld);
  ok(Math.abs(hemiGround.r - (0x40 / 255)) < 0.01,
    'R12 / 61-beauty: dispose() משחזר את hemi.groundColor המקורי');

  // 3) adapters/lab/70-lighthouse.js: מניעת כפילות מגדלור בגבעת יונה
  const lhSrc = fs.readFileSync(path.join(WORLD, 'adapters', 'lab', '70-lighthouse.js'), 'utf8');
  let lhSpec = null;
  let placed = 0;
  const lhThree = {
    Group: function () { this.children = []; this.add = c => this.children.push(c); this.traverse = fn => { fn(this); this.children.forEach(fn); }; },
    Mesh: function (g, m) { this.geometry = g; this.material = m; this.position = { y: 0 }; this.rotation = { x: 0 }; this.isMesh = true; },
    CylinderGeometry: function () { this.dispose = () => {}; },
    TorusGeometry: function () { this.dispose = () => {}; },
    SphereGeometry: function () { this.dispose = () => {}; },
    MeshStandardMaterial: function () { this.dispose = () => {}; },
    DataTexture: function () { this.dispose = () => {}; },
  };
  const lhWin = {
    YZW_placeITM: () => { placed++; },
    ESHBuildings: { landmarks: { STANDALONE: [{ key: 'light', he: 'מגדלור' }] } },
  };
  vm.runInNewContext(lhSrc, { window: lhWin, THREE: lhThree, YZW: { register(s) { lhSpec = s; } } });
  lhSpec.init({ scene: { add() { placed++; }, getObjectByName: n => n === 'yz-landmarks-standalone' ? {} : null } });
  ok(placed === 0, `R12 / 70-lighthouse: נמנעת כפילות מגדלור כשמגדלור מחלקת הבניינים קיים (placed=${placed})`);

  // כאשר אין מגדלור של מחלקת הבניינים — המגדלור המעבדתי עדיין נבנה כרגיל
  let placedSolo = 0, lhSpec2 = null;
  vm.runInNewContext(lhSrc, { window: { YZW_placeITM: () => { placedSolo++; } }, THREE: lhThree, YZW: { register(s) { lhSpec2 = s; } } });
  lhSpec2.init({ scene: { add() { placedSolo++; }, getObjectByName: () => null } });
  ok(placedSolo === 1, `R12 / 70-lighthouse: ללא תוסף הבניינים המגדלור המעבדתי נבנה כרגיל (placedSolo=${placedSolo})`);

  // 4) landmarks.js: הוספת בית החולים אסותא אשדוד w532920578
  const lm = require(path.join(WORLD, 'mods', 'plugins', 'buildings', 'dept', 'landmarks.js'));
  const assuta = lm.landmarkOf('w532920578');
  ok(!!assuta && assuta.h === 38 && assuta.floors === 9 && assuta.he.includes('אסותא'),
    'R12 / landmarks.js: בית החולים אסותא אשדוד (w532920578, 38 מ׳, 9 קומות) קיים ב-ON_TILE');
}

// ================================================================== R13: קישורי תכנון ישראליים ו-toRealITM
{
  const ITM = require(path.join(WORLD, 'js', 'itm.js'));
  const haerezReal = ITM.sampleToItm(164751, 634164);
  ok(Math.abs(haerezReal.E - 166258.82) < 0.05 && Math.abs(haerezReal.N - 634921.76) < 0.05,
    'R13 / itm.js: המרת sampleToItm לעוגן רחוב הארז מדויקת (166258.82, 634921.76)');
  ok(typeof ITM.govmapUrl === 'function' && typeof ITM.xplanQueryUrl === 'function' && typeof ITM.ashdodHandasaUrl === 'function' && typeof ITM.safeMavatUrl === 'function',
    'R13 / itm.js: חושף את כל 4 פונקציות התכנון הישראליות (govmapUrl, xplanQueryUrl, ashdodHandasaUrl, safeMavatUrl)');

  if (typeof ITM.govmapUrl === 'function') {
    const gm = ITM.govmapUrl(166259, 634922);
    ok(typeof gm === 'string' && gm.startsWith('https://www.govmap.gov.il/?c=166259,634922') && gm.includes('SUB_GUSH_ALL') && gm.includes('PARCEL_ALL'),
      'R13 / itm.js govmapUrl: יוצר קישור GovMap תקני ברשת ישראל');
    ok(ITM.govmapUrl(50000, 634922) === null && ITM.govmapUrl(NaN, 634922) === null,
      'R13 / itm.js govmapUrl: חוסם קואורדינטות מחוץ לישראל או NaN');

    const xp = ITM.xplanQueryUrl(166259, 634922);
    ok(typeof xp === 'string' && xp.includes('ags.iplan.gov.il/arcgisiplan/rest/services/PlanningPublic/Xplan/MapServer/1/query') && xp.includes('inSR=2039') && xp.includes('returnGeometry=false'),
      'R13 / itm.js xplanQueryUrl: בונה שאילתת נקודה תקנית ל-XPLAN ב-EPSG:2039');
    ok(ITM.xplanQueryUrl(999999, 634922) === null, 'R13 / itm.js xplanQueryUrl: חוסם נקודה מחוץ לישראל');

    ok(ITM.ashdodHandasaUrl(2100, 15) === 'https://ashdod-kiosk.complot.co.il/SitePages/gush2.aspx#gush/2100/15'
      && ITM.ashdodHandasaUrl() === 'https://ashdod-kiosk.complot.co.il/SitePages/gush2.aspx',
      'R13 / itm.js ashdodHandasaUrl: יוצר קישור קומפלוט אשדוד עם גוש/חלקה וגיבוי בטוח');

    ok(ITM.safeMavatUrl('https://mavat.iplan.gov.il/SV4/1/6050257/310') === 'https://mavat.iplan.gov.il/SV4/1/6050257/310'
      && ITM.safeMavatUrl('https://www.gov.il/he/departments/iplan') !== null
      && ITM.safeMavatUrl('javascript:alert(1)') === null
      && ITM.safeMavatUrl('http://mavat.iplan.gov.il/SV4/1/1/310') === null
      && ITM.safeMavatUrl('https://evil-gov.il.attacker.com/x') === null,
      'R13 / itm.js safeMavatUrl: מתיר רק https לדומייני gov.il/iplan.gov.il וחוסם XSS והפניות זדוניות');
  }

  const map64Src = fs.readFileSync(path.join(WORLD, 'adapters', '64-map.js'), 'utf8');
  ok(/govmapUrl/.test(map64Src) && /GovMap/.test(map64Src),
    'R13 / 64-map.js: בחירת נקודה בישראל במפה הדו-ממדית מציגה גם קישור GovMap');

  const gameSrc = fs.readFileSync(path.join(WORLD, 'js', 'game.js'), 'utf8');
  ok(/govmapUrl/.test(gameSrc) && /xplanQueryUrl/.test(gameSrc) && /safeMavatUrl/.test(gameSrc) && /ashdodHandasaUrl/.test(gameSrc),
    'R13 / game.js: כרטיס הבניין משלב GovMap, שאילתת XPLAN לפי דרישה עם סניטציית pl_url ופורטל ההנדסה');
}

// ================================================================== R14: כיווץ מטענים כבדים
{
  const seanPath = path.join(WORLD, 'adapters', 'lab', '19-sean-heights.js');
  const seanBuf = fs.readFileSync(seanPath);
  const seanSrc = seanBuf.toString('utf8');
  ok(seanBuf.length < 50000, `R14 / 19-sean-heights.js: גודל הקובץ כווץ מתחת ל-50KB (בפועל: ${(seanBuf.length / 1024).toFixed(1)}KB)`);

  const w = { YZ_BOVR: { w_manual: { h: 7.7, note: 'ידני' } } };
  vm.runInNewContext(seanSrc, { window: w, location: { search: '' }, URLSearchParams });
  const ids = Object.keys(w.YZ_BOVR).filter(k => k !== 'w_manual');
  ok(w.YZ_SEAN_HEIGHTS && w.YZ_SEAN_HEIGHTS.count === 4816 && w.YZ_SEAN_HEIGHTS.undecided_floor_clash === 52 && ids.length === 4816,
    `R14 / 19-sean-heights.js: מפענח בדיוק 4,816 בניינים ו-52 סתירות קומה (count=${w.YZ_SEAN_HEIGHTS && w.YZ_SEAN_HEIGHTS.count})`);
  const uniqueNotes = new Set(ids.map(k => w.YZ_BOVR[k].note));
  ok(uniqueNotes.size === 2, `R14 / 19-sean-heights.js: משתף בדיוק 2 מחרוזות note קבועות בזיכרון (unique=${uniqueNotes.size})`);

  const lookIdx = JSON.parse(fs.readFileSync(path.join(WORLD, 'mods', 'plugins', 'buildings', 'look', 'index.json'), 'utf8'));
  ok(lookIdx.available === false, 'R14 / look/index.json: מסומן available:false למניעת משיכת 15KB ריקים בפתיחה');

  const gameSrc = fs.readFileSync(path.join(WORLD, 'js', 'game.js'), 'utf8');
  ok(/function ensureStreetModels/.test(gameSrc) && !/camera\.lookAt\(sp\.x,\s*0,\s*sp\.z\);\s*\r?\n\s*loadCharacter\(\);\s*loadCarModel\(\);/.test(gameSrc),
    'R14 / game.js: loadCharacter ו-loadCarModel נדחים במצב ?pres=1 / view=eye דרך ensureStreetModels()');

  const a56Src = fs.readFileSync(path.join(WORLD, 'adapters', '56-assets.js'), 'utf8');
  ok(/world\.arielCar/.test(a56Src.slice(0, a56Src.indexOf('loadScript'))) && /userData\.model/.test(a56Src.slice(0, a56Src.indexOf('loadScript'))),
    'R14 / 56-assets.js: מדלג על משיכת loaders.js ו-car_sedan.glb כפולה כשכבר קיים רכב מודל או arielCar');
}

// ================================================================== R15 + R16: טוהר ?pres=1, פס סיור 5 תחנות, צפון ו-aerialHide
{
  // 1) 00-pres.js
  const presSrc = fs.readFileSync(path.join(WORLD, 'adapters', '00-pres.js'), 'utf8');
  let presUrl = null, presCss = '';
  const wPres = {};
  vm.runInNewContext(presSrc, {
    window: wPres,
    location: { search: '?pres=1', pathname: '/w/', hash: '' },
    URLSearchParams,
    history: { replaceState: (a, b, u) => { presUrl = u; } },
    document: {
      readyState: 'complete',
      head: { appendChild: el => { presCss = el.textContent || ''; } },
      createElement: () => ({}),
      getElementById: () => null,
      addEventListener() {},
    },
    setInterval: () => 0,
    clearInterval() {},
  });
  const pq = new URLSearchParams((presUrl || '').split('?')[1] || '');
  const mustOff = ['agents', 'kav', 'spacex-a27-world-orchestrator', 'missions-and-avatar-style', 'step-ecosystem-bridge', 'bina-bonah-assets', 'wanted', '83-sean-orbital-datacenter', 'account'];
  ok(mustOff.every(k => pq.get(k) === '0'),
    'R15 / 00-pres.js: מכבה ב-?pres=1 את כל מתאמי המשחק, המשואות ו-account');
  ok(['#fuelW', '#fuelSep', '#mBiz', '#yzGatesRow', '#yzAcct', '#yzMods'].every(sel => presCss.includes(sel)),
    'R15 / 00-pres.js: מסתיר ב-CSS את רכיבי המשחק (#fuelW, #mBiz, #yzGatesRow, #yzAcct, #yzMods)');

  // 2) host/host.js: סינון מצבי משחק בגיליון במצב YZ_PRES
  const hostSrc = fs.readFileSync(path.join(WORLD, 'host', 'host.js'), 'utf8');
  ok(/YZ_PRES/.test(hostSrc.slice(hostSrc.indexOf("if (sheetTab === 'modes')"), hostSrc.indexOf("else if (sheetTab === 'settings')")))
    && /jetpack/.test(hostSrc.slice(hostSrc.indexOf("if (sheetTab === 'modes')"), hostSrc.indexOf("else if (sheetTab === 'settings')"))),
    'R15 / host.js: מסנן מצבי משחק (jetpack/spaceship/jet) מגיליון התצוגות במצב YZ_PRES');

  // 3) game.js: ניסוח מקצועי ב-preLink והערת שכבה 13 ב-showCard + ביטול toast משחקי ב-YZ_PRES
  const gameSrc = fs.readFileSync(path.join(WORLD, 'js', 'game.js'), 'utf8');
  ok(!gameSrc.includes('מתוך המשחק 27wrld') && gameSrc.includes('מתוך התאום הדיגיטלי עולם 27'),
    'R15 / game.js preLink: הוחלף "מתוך המשחק 27wrld" ב-"מתוך התאום הדיגיטלי עולם 27"');
  ok(/isMeasured\s*\?/.test(gameSrc.slice(gameSrc.indexOf('function showCard(b)'), gameSrc.indexOf('function sunCard(b)'))),
    'R15 / game.js showCard: הערת השוליים מבחינה בין בניין מדוד שכבה 13 לבניין משוער');
  const startIdx = gameSrc.indexOf('function start()');
  const rafIdx = gameSrc.indexOf('requestAnimationFrame(frame)', startIdx);
  ok(startIdx > 0 && rafIdx > startIdx && /!window\.YZ_PRES/.test(gameSrc.slice(startIdx, rafIdx)),
    'R15 / game.js start: מונע הודעת toast משחקית (WASD) בפתיחת ?pres=1');

  // 4) 40-dev.js: פס סיור 5 תחנות, כפתור צפון, toRealITM ב-showPlotCard, שימור pres=1 בשיתוף, ו-R16 aerialHide/hcap
  const devSrc = fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8');
  const ITM = require(path.join(WORLD, 'js', 'itm.js'));
  const manifest = JSON.parse(fs.readFileSync(path.join(WORLD, 'data', 'cities', 'ashdod', 'manifest.json'), 'utf8'));
  const [minE, minN, maxE, maxN] = manifest.bbox_itm;

  const elems = new Map();
  let lastReplacedUrl = null;
  function makeEl(tag) {
    return {
      tagName: tag.toUpperCase(), id: '', className: '', innerHTML: '', textContent: '', style: {}, dataset: {},
      children: [], attributes: {},
      classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
      setAttribute(k, v) { this.attributes[k] = v; },
      appendChild(c) { this.children.push(c); if (c.id) elems.set(c.id, c); return c; },
      remove() { if (this.id) elems.delete(this.id); },
      querySelectorAll(sel) {
        if (sel === '[data-tour]') {
          const matches = [...(this.innerHTML || '').matchAll(/data-tour="(\d+)"/g)];
          return matches.map(m => ({ dataset: { tour: m[1] }, onclick: null }));
        }
        return [];
      },
      getBoundingClientRect() { return { left: 0, top: 0, width: 412, height: 48 }; },
    };
  }
  const cardEl = makeEl('div'); cardEl.id = 'card'; elems.set('card', cardEl);
  const linkBtn = makeEl('button'); linkBtn.id = 'yzLink';
  const northBtn = makeEl('button'); northBtn.id = 'yzNorth';
  const document = {
    body: makeEl('body'), head: makeEl('head'), hidden: false,
    createElement(t) { return makeEl(t); },
    getElementById(id) {
      if (id === 'yzLink') return linkBtn;
      if (id === 'yzNorth') return northBtn;
      if (elems.has(id)) return elems.get(id);
      return makeEl('button');
    },
    addEventListener() {}, removeEventListener() {},
  };
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    clone() { return new Vec3(this.x, this.y, this.z); }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
  }
  const vegObj = { name: 'yz:vegetation', visible: true, isObject3D: true, type: 'Group', children: [{}] };
  const otherObj = { name: 'yz:livestreet', visible: true, isObject3D: true, type: 'Group', children: [{}] };
  const world = {
    scene: { fog: { near: 450, far: 1500 }, children: [vegObj, otherObj], add(o) { this.children.push(o); } },
    camera: { position: new Vec3(0, 2, 0), near: 0.3, far: 2100, lookAt() {}, updateProjectionMatrix() {}, updateMatrixWorld() {} },
    renderer: { domElement: makeEl('canvas'), getPixelRatio: () => 1, setPixelRatio() {} },
    sunLight: { position: new Vec3(), target: { position: new Vec3(), updateMatrixWorld() {} }, shadow: { autoUpdate: true, needsUpdate: false, mapSize: { width: 1024, height: 1024 }, camera: { left: -85, right: 85, top: 85, bottom: -85, far: 900, updateProjectionMatrix() {} } } },
    sky: { material: { uniforms: { sun: { value: new Vec3(0.4, 0.8, 0.4) } } } },
    player: { mode: 'dev', selected: null },
    stats: {},
    coords: {
      toITM: (x, z) => ({ E: 164751 + x, N: 634164 - z }),
      toRealITM: (x, z) => ({ E: 164751 + x + 1507.82, N: 634164 - z + 757.76 }),
      fromRealITM: (E, N) => ({ x: (E - 1507.82) - 164751, z: 634164 - (N - 757.76) }),
    },
    data: { tiles: new Map(), H: () => 0, buildingAt: () => null, W: { root: { visible: true }, tiles: new Map(), MAT: {}, radius: 1500, hiRadius: 400, pending: () => 0 } },
    G27: { S: { cam: { yaw: 1.2, pitch: 0.3 } }, showCard() {} },
  };
  let regSpec = null;
  const win = {
    THREE: { Vector3: Vec3, Vector2: function (x, y) { this.x = x; this.y = y; }, Group: function () { this.children = []; this.add = () => {}; this.remove = () => {}; }, BufferGeometry: function () { this.setFromPoints = () => this; this.dispose = () => {}; }, Line: function () {}, LineBasicMaterial: function () {}, Points: function () {}, PointsMaterial: function () {}, Shape: function () {}, ShapeGeometry: function () { this.rotateX = () => {}; }, Mesh: function () { this.position = { y: 0 }; }, MeshBasicMaterial: function () {}, DoubleSide: 2 },
    YZW: { register(s) { regSpec = s; }, notice() {}, setMode() {} },
    ITM, YZ_PRES: true, document,
    location: { search: '?pres=1', origin: 'https://world.esh27.com', pathname: '/index.html' },
    history: { replaceState: (a, b, u) => { lastReplacedUrl = u; } },
    navigator: {}, URLSearchParams, performance: { now: () => 1000 },
    innerWidth: 412, innerHeight: 915, addEventListener() {}, removeEventListener() {}, setTimeout: () => 0, clearTimeout() {}, requestAnimationFrame: fn => fn(), getComputedStyle: () => ({ display: 'none' }),
  };
  win.window = win;
  vm.runInNewContext(devSrc, win);
  regSpec.init(world, { group: () => ({ add() {} }), on() {}, eachTile() {} });
  const mode = regSpec.modes[0];
  mode.enter(world, 'walk', { x: 0, y: 0, z: 0 });
  const D = win.YZDev.D;

  const stations = D.tourStations;
  ok(Array.isArray(stations) && stations.length === 5 && stations.some(s => s.name.includes('מטרופול')),
    `R15 / 40-dev: מוגדרות 5 תחנות סיור אשדוד כולל מטרופול (count=${stations && stations.length})`);
  if (Array.isArray(stations)) {
    const allInside = stations.every(s => {
      const smp = ITM.itmToSample(s.E, s.N);
      return smp.E >= minE && smp.E <= maxE && smp.N >= minN && smp.N <= maxN;
    });
    ok(allInside, 'R15 / 40-dev: כל 5 תחנות הסיור נופלות בתוך גבולות bbox_itm של אשדוד');
  }

  const barHtml = elems.get('yzDevBar').innerHTML;
  ok(barHtml.includes('yzTourBar') && barHtml.includes('מטרופול') && barHtml.includes('yzNorth') && barHtml.includes('צפון'),
    'R15 / 40-dev: במצב ?pres=1 מוצג פס סימניות אשדוד וכפתור איפוס צפון');

  if (typeof northBtn.onclick === 'function') northBtn.onclick();
  ok(world.G27.S.cam.yaw === 0 && Math.abs(D.phi - 0.95) < 0.01,
    'R15 / 40-dev: כפתור 🧭 צפון מאפס yaw=0 ו-phi=0.95');

  if (typeof linkBtn.onclick === 'function') linkBtn.onclick();
  ok(typeof lastReplacedUrl === 'string' && lastReplacedUrl.includes('pres=1') && lastReplacedUrl.includes('view=eye'),
    `R15 / 40-dev: כפתור שיתוף 🔗 במצב YZ_PRES משמר pres=1&view=eye (${lastReplacedUrl})`);

  // showPlotCard: משתמש ב-toRealITM (166259, 634922) וכולל GovMap + הנדסה אשדוד
  D.pts = [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 20 }];
  D.draw = true;
  if (typeof win.YZDev.showPlotCard === 'function') win.YZDev.showPlotCard();
  else {
    // מפעילים דרך הכפתור סיום אם showPlotCard פנימי — נבדוק אם נחשף או קיים בקוד
  }
  const plotCardHtml = cardEl.innerHTML;
  ok(plotCardHtml.includes('166259') && plotCardHtml.includes('634922') && plotCardHtml.includes('govmap.gov.il') && plotCardHtml.includes('ashdod-kiosk.complot.co.il'),
    'R13 / 40-dev showPlotCard: מציג ITM אמיתי (toRealITM) וקישורי GovMap ופורטל ההנדסה');

  // R16: בגובה 320 מ' hcap נשאר null (חזיתות מפורטות), ובגובה 800 מ' yz:vegetation נשמר גלוי
  D.tr = null;
  D.dist = 390; // alt ~ 390 * sin(0.95) ~ 317m
  mode.update(0.5, world, {});
  ok(D.hcap === null, `R16 / 40-dev: בגובה ~320 מ׳ D.hcap נשאר null לחזיתות חדות (D.hcap=${D.hcap})`);
  D.dist = 1000; // alt ~ 813m (band 1)
  mode.update(0.5, world, {});
  ok(vegObj.visible === true && otherObj.visible === false,
    `R16 / 40-dev aerialHide: בגובה ~800 מ׳ yz:vegetation נשמר גלוי (veg=${vegObj.visible}, other=${otherObj.visible})`);
}

// ================================================================== סנכרון preview/world
{
  const syncList = [
    'adapters/40-dev.js',
    'adapters/45-maritime.js',
    'adapters/56-assets.js',
    'adapters/61-beauty.js',
    'adapters/64-map.js',
    'js/itm.js',
    'mods/plugins/buildings/dept/landmarks.js',
    'mods/plugins/buildings/look/index.json',
  ];
  for (const rel of syncList) {
    const a = fs.readFileSync(path.join(WORLD, rel));
    const b = fs.readFileSync(path.join(PREVIEW, rel));
    ok(Buffer.compare(a, b) === 0, `sync preview/world: ${rel} זהה בייט-לבייט`);
  }
}

console.log(fails ? `\n${fails} כישלונות` : '\nמוכן — כל בדיקות הליטוש (סבבים 12–16) עברו בהצלחה');
process.exit(fails ? 1 : 0);
