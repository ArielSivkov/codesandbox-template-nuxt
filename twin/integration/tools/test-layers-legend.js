#!/usr/bin/env node
/* test-layers-legend.js — בדיקת Node לשקיפות שכבות, דגימות CONFC, מקרא הקשרי למוקדי כוח וקישורי GovMap (סבב 17).
 * הרצה: node twin/integration/tools/test-layers-legend.js (יציאה 1 בכישלון)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const INT_DIR = path.join(__dirname, '..', 'world');
const PREV_DIR = path.join(__dirname, '..', '..', 'preview', 'world');

let fails = 0;
function ok(cond, msg) {
  console.log((cond ? '✔ ' : '✘ ') + msg);
  if (!cond) fails++;
}

// עזר מינימלי להדמיית DOM עבור בדיקות Node
function makeEl(tag, id) {
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    id: id || '',
    className: '',
    style: {},
    dataset: {},
    attrs: {},
    children: [],
    _innerHTML: '',
    textContent: '',
    value: '',
    listeners: {},
    classList: {
      _set: new Set(),
      add(...xs) { xs.forEach(x => this._set.add(x)); },
      remove(...xs) { xs.forEach(x => this._set.delete(x)); },
      contains(x) { return this._set.has(x); },
      toggle(x, f) { if (f === undefined) { if (this._set.has(x)) { this._set.delete(x); return false; } this._set.add(x); return true; } if (f) this._set.add(x); else this._set.delete(x); return !!f; },
    },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    remove() {},
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    getBoundingClientRect() { return { width: 412, height: 64, left: 0, top: 0 }; },
    querySelectorAll() { return []; },
    querySelector() { return null; },
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return this._innerHTML; },
    set(v) { this._innerHTML = String(v); },
  });
  return el;
}

function makeDoc() {
  const byId = new Map();
  const head = makeEl('head');
  const body = makeEl('body');
  const doc = {
    head,
    body,
    hidden: false,
    createElement(tag) {
      const el = makeEl(tag);
      return new Proxy(el, {
        set(t, prop, val) {
          t[prop] = val;
          if (prop === 'id' && val) byId.set(val, t);
          return true;
        },
      });
    },
    createDocumentFragment() {
      const f = makeEl('frag');
      return f;
    },
    getElementById(id) {
      return byId.get(id) || null;
    },
    addEventListener() {},
    removeEventListener() {},
    _reg(id, el) { el.id = id; byId.set(id, el); return el; },
  };
  return doc;
}

// 1) בדיקת 47-power-centers.js: קישור GovMap בכרטיס, רצפת מגע .cat, והשארת מקרא גלוי בסינון ריק במצב עיר
const PC = require(path.join(INT_DIR, 'adapters', '47-power-centers.js'));
const ITM = require(path.join(INT_DIR, 'js', 'itm.js'));
const dataRaw = fs.readFileSync(path.join(INT_DIR, PC.DATA_URL), 'utf8');
const parsed = PC.parseGeoJSON(dataRaw);
const ashdodPt = parsed.features.find(f => f.city === 'אשדוד');
ok(!!ashdodPt, 'נמצא מוקד כוח באשדוד לבדיקת כרטיס');

const cardHtml = PC.buildCardHtml(ashdodPt, true);
ok(
  cardHtml.includes('https://www.govmap.gov.il/?c=') && cardHtml.includes('GovMap'),
  'buildCardHtml מציג קישור GovMap תקני עבור קואורדינטות ITM בישראל'
);
const foreignCard = PC.buildCardHtml(Object.assign({}, ashdodPt, { itm_e: 1000, itm_n: 1000 }), false);
ok(!foreignCard.includes('govmap.gov.il'), 'buildCardHtml אינו מייצר קישור GovMap לקואורדינטות מחוץ לישראל');

const pcSrc = fs.readFileSync(path.join(INT_DIR, 'adapters', '47-power-centers.js'), 'utf8');
ok(
  /#yzPcLegend\s+\.cat\{[^}]*min-height:\s*2[48]px/.test(pcSrc),
  'כפתורי הסינון .cat ב-47-power-centers.js עומדים ברצפת מגע WCAG (>=24px)'
);

// הרצה חיה של 47-power-centers.js במצב עיר עם סינון לקטגוריה ריקה באשדוד
(function testPcCityLegendStayOpen() {
  const doc = makeDoc();
  doc._reg('card', makeEl('div', 'card'));
  let registered = null;
  class Vec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    project() { this.x = 0; this.y = 0; this.z = 0; return this; }
  }
  const ctx = {
    window: null,
    self: null,
    document: doc,
    THREE: { Vector3: Vec3 },
    ITM,
    innerWidth: 412,
    innerHeight: 915,
    location: { search: '' },
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(dataRaw)) }),
    YZW: { register(spec) { registered = spec; }, setMode() {} },
    addEventListener() {},
    removeEventListener() {},
    console,
    Math,
    Number,
    Object,
    Array,
    Map,
    Set,
    Promise,
    JSON,
    String,
    Boolean,
  };
  ctx.window = ctx;
  ctx.self = ctx;
  vm.runInNewContext(pcSrc, ctx);
  ok(!!registered && !!ctx.YZPowerCenters, '47-power-centers.js נטען ורושם YZPowerCenters בהדמיית דפדפן');

  const world = {
    camera: { position: { x: 0, y: 80, z: 0 } },
    coords: {
      fromRealITM(e, n) {
        // אשדוד סביב (165500, 634000) -> קרוב לראשית; שאר הארץ רחוק
        return { x: e - 165500, z: n - 634000 };
      },
    },
    data: {
      bounds: { minx: -5000, maxx: 5000, minz: -5000, maxz: 5000 },
      H: () => 10,
    },
    player: { selected: null },
  };
  registered.init(world, { on() {} });

  // נטען סינכרונית את הפיצ'רים ונרענן דרך המיקרו-משימות בעזרת Promise
  return ctx.YZPowerCenters.readyPromise.then(() => {
    const st0 = ctx.YZPowerCenters.stats();
    ok(st0.visibleMode === 'city' && st0.visibleCount > 0, `מצב עיר פעיל ומציג מוקדי אשדוד (בפועל: ${st0.visibleCount})`);
    const leg = doc.getElementById('yzPcLegend');
    ok(leg && leg.style.display === 'block', 'המקרא גלוי במצב עיר');
    // בדיקת ספירה הקשרית באשדוד (לא 100 ארצי)
    ok(leg && !leg.innerHTML.includes('מוקדי כוח · 100'), `במצב עיר המקרא מציג ספירה הקשרית מקומית ולא 100 ארצי`);

    // מציאת קטגוריה שאין לה אף מוקד באשדוד
    const ashdodCats = new Set(parsed.features.filter(f => Math.abs(f.itm_e - 165500) <= 5000 && Math.abs(f.itm_n - 634000) <= 5000).map(f => f.category));
    const emptyCat = Object.keys(parsed.categories).find(c => !ashdodCats.has(c)) || 'קטגוריה ריקה';
    ok(typeof ctx.YZPowerCenters.setCategory === 'function', 'YZPowerCenters.setCategory חשוף לסינון ואיפוס');
    if (typeof ctx.YZPowerCenters.setCategory === 'function') {
      ctx.YZPowerCenters.setCategory(emptyCat);
      const stEmpty = ctx.YZPowerCenters.stats();
      ok(stEmpty.visibleCount === 0, `סינון לקטגוריה ריקה באשדוד (${emptyCat}) נותן 0 סיכות`);
      ok(leg.style.display !== 'none', 'סינון לקטגוריה ריקה בעיר משאיר את #yzPcLegend גלוי (לא קורא ל-hideAll שמעלים את המקרא)');
      ctx.YZPowerCenters.setCategory(null);
      const stBack = ctx.YZPowerCenters.stats();
      ok(stBack.visibleCount > 0 && leg.style.display === 'block', `איפוס סינון חזרה ל-הכל מחזיר את מוקדי אשדוד (${stBack.visibleCount})`);
    }
  });
})().then(() => {
  // 2) בדיקת מחוון שקיפות שכבות ודגימות CONFC ב-40-dev.js
  const devSrc = fs.readFileSync(path.join(INT_DIR, 'adapters', '40-dev.js'), 'utf8');
  const doc2 = makeDoc();
  let devSpec = null;
  const ctx2 = {
    window: null,
    document: doc2,
    THREE: {
      Group: function () { this.children = []; this.add = x => this.children.push(x); this.remove = () => {}; },
      Vector2: function (x, y) { this.x = x; this.y = y; },
      Vector3: function (x, y, z) { this.x = x; this.y = y; this.z = z; this.clone = () => new ctx2.THREE.Vector3(this.x, this.y, this.z); },
      Raycaster: function () {},
      BufferGeometry: function () { this.setAttribute = () => {}; this.dispose = () => {}; },
      Float32BufferAttribute: function () {},
      MeshBasicMaterial: function (o) { Object.assign(this, o); this.dispose = () => {}; },
      Mesh: function (g, m) { this.geometry = g; this.material = m; },
      ShapeUtils: { triangulateShape: () => [[0, 1, 2]] },
      DoubleSide: 2,
    },
    YZW: { register(s) { devSpec = s; }, setMode() {}, notice() {} },
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
    performance: { now: () => 0 },
    location: { search: '', origin: 'http://localhost', pathname: '/' },
    history: { replaceState() {} },
    navigator: {},
    innerWidth: 412,
    innerHeight: 915,
    console,
    Math,
    Number,
    Object,
    Array,
    Map,
    Set,
    String,
    Boolean,
    URLSearchParams,
    encodeURIComponent,
  };
  ctx2.window = ctx2;
  vm.runInNewContext(devSrc, ctx2);
  ok(!!devSpec && !!ctx2.YZDev, '40-dev.js נטען ורושם YZDev בהדמיית דפדפן');

  const sampleTile = {
    key: '164_634',
    blds: [{ id: 'w1', n: 3, p: [0, 0, 10, 0, 10, 10], base: 0, top: 20, src: 'O', conf: 0, cx: 5, cz: 5, area: 50, floors: 6 }],
  };
  const mockWorld = {
    renderer: { domElement: makeEl('canvas'), getPixelRatio: () => 1, setPixelRatio() {} },
    camera: { position: { x: 0, y: 200, z: 0 }, lookAt() {}, updateMatrixWorld() {}, updateProjectionMatrix() {} },
    data: { W: { radius: 2000, hiRadius: 800, tiles: new Map([['164_634', sampleTile]]), root: { visible: true } }, tiles: new Map([['164_634', sampleTile]]), H: () => 0, buildingAt: () => null },
    player: { mode: 'dev', selected: null },
    G27: { S: { cam: { yaw: 0, pitch: 0.3 } }, showCard() {} },
    coords: { toITM: () => ({ E: 165000, N: 634000 }), toRealITM: () => ({ E: 166500, N: 634750 }) },
  };
  devSpec.init(mockWorld, { group: () => new ctx2.THREE.Group(), eachTile() {}, on() {} });
  ctx2.YZDev.D.on = true;

  ok(typeof ctx2.YZDev.setLayerOpacity === 'function', 'YZDev.setLayerOpacity קיים לשליטה בשקיפות שכבות');
  if (typeof ctx2.YZDev.setLayerOpacity === 'function') {
    ctx2.YZDev.setLayer('conf');
    const ovMesh = ctx2.YZDev.D.ov.get('164_634');
    ok(!!ovMesh, 'נוצרה כיפת שכבת ודאות לאריח');

    const clampedLow = ctx2.YZDev.setLayerOpacity(0.05);
    ok(Math.abs(clampedLow - 0.25) < 1e-6 && Math.abs(ovMesh.material.opacity - 0.25) < 1e-6, `חסימת מינימום שקיפות ל-0.25 ועדכון D.ov (בפועל: ${clampedLow})`);

    const clampedHigh = ctx2.YZDev.setLayerOpacity(2.5);
    ok(Math.abs(clampedHigh - 0.95) < 1e-6 && Math.abs(ovMesh.material.opacity - 0.95) < 1e-6, `חסימת מקסימום שקיפות ל-0.95 ועדכון D.ov (בפועל: ${clampedHigh})`);

    const opInput = doc2._reg('yzLegOp', makeEl('input', 'yzLegOp'));
    opInput.value = '0.80';

    const mid = ctx2.YZDev.setLayerOpacity(0.55);
    ok(Math.abs(mid - 0.55) < 1e-6 && Math.abs(ovMesh.material.opacity - 0.55) < 1e-6, `עדכון שקיפות ל-0.55 מעדכן את חומר השכבה`);
    ok(opInput.value === '0.55', `קריאה תכנותית אל setLayerOpacity מסנכרנת את ערך המחוון #yzLegOp (בפועל: ${opInput.value})`);

    const nanKeep = ctx2.YZDev.setLayerOpacity(NaN);
    ok(Math.abs(nanKeep - 0.55) < 1e-6, 'קלט NaN שומר על השקיפות הקיימת בלי קריסה');

    const legEl = doc2.getElementById('yzLeg');
    ok(legEl && legEl.innerHTML.includes('id="yzLegOp"'), 'המקרא #yzLeg כולל מחוון שקיפות #yzLegOp');
    ok(
      legEl && legEl.innerHTML.includes('#33bf73') && legEl.innerHTML.includes('#73cc66') && legEl.innerHTML.includes('#facc4d') && legEl.innerHTML.includes('#ed5c40'),
      'מקרא הוודאות מציג ארבע דגימות צבע מדויקות התואמות ל-CONFC'
    );

    ctx2.YZDev.setLayer('height');
    const ovHeight = ctx2.YZDev.D.ov.get('164_634');
    ok(ovHeight && Math.abs(ovHeight.material.opacity - 0.55) < 1e-6, 'כיפת גובה חדשה יורשת את השקיפות הנוכחית (0.55)');
    ok(legEl && legEl.innerHTML.includes('id="yzLegOp"'), 'גם מקרא הגובה כולל מחוון שקיפות #yzLegOp');
  }

  // 3) בדיקת קישור GovMap בכרטיס הבניין ב-68-map-layers.js + סנכרון preview
  const mapLayersPath = path.join(INT_DIR, 'adapters', '68-map-layers.js');
  const mapLayersSrc = fs.readFileSync(mapLayersPath, 'utf8');
  ok(
    mapLayersSrc.includes('govmapUrl') && mapLayersSrc.includes('toRealITM') && mapLayersSrc.includes('GovMap'),
    'buildingCard ב-68-map-layers.js מחבר קישור GovMap לפי toRealITM'
  );
  const prevMapLayersPath = path.join(PREV_DIR, 'adapters', '68-map-layers.js');
  ok(
    fs.existsSync(prevMapLayersPath) && Buffer.compare(fs.readFileSync(mapLayersPath), fs.readFileSync(prevMapLayersPath)) === 0,
    'preview/world/adapters/68-map-layers.js מסונכרן זהה למקור'
  );

  console.log(fails ? `\n${fails} כישלונות` : '\nמוכן — כל בדיקות השכבות, המקרא ושקיפות המפה עברו בהצלחה');
  process.exit(fails ? 1 : 0);
}).catch(err => {
  console.error(err);
  process.exit(1);
});
