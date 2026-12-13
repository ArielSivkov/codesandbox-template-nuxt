// בדיקת העברת גבהים מדודים (YZ_BOVR / שכבה 13 GIS) אל מצגת היזם (present/js/data.js)
// וכפתור פתיחת המצגת מתוך כרטיס הבניין (js/game.js):
// לפני התיקון: present/js/data.js התעלם מ-window.parent.YZ_BOVR והציג גבהים משוערים (±6 מ') גם כששכבה 13 טעונה.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), assert = require('assert');
const T = path.join(__dirname, '..', '..');
const PRESENT_DIR = path.join(T, 'present');
const DATA_PATHS = [
  path.join(T, 'present/js/data.js'),
  path.join(T, 'integration/world/mods/present/js/data.js'),
  path.join(T, 'preview/world/mods/present/js/data.js'),
];

function loadGeo() {
  const geoSrc = fs.readFileSync(path.join(PRESENT_DIR, 'js/geo.js'), 'utf8');
  const ctx = { Math, Number, String, Array, Object, Date, Intl, JSON, RegExp, Error, console };
  ctx.self = ctx;
  vm.runInNewContext(geoSrc, ctx);
  assert.ok(ctx.PGEO && typeof ctx.PGEO.centroid === 'function', 'PGEO נטען');
  return ctx.PGEO;
}

function makeLocalFetch(baseDir) {
  return async function (url) {
    const clean = String(url).replace(/^data\//, '');
    const fp = path.join(baseDir, 'data', clean);
    if (!fs.existsSync(fp)) return { ok: false, status: 404 };
    let buf = fs.readFileSync(fp);
    if (fp.endsWith('.gz')) buf = zlib.gunzipSync(buf);
    return { ok: true, status: 200, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  };
}

function makeDataCtx(PGEO, fetchFn, extra) {
  const ctx = Object.assign({
    PGEO, fetch: fetchFn, TextDecoder, Object, Array, Map, Uint8Array, Int16Array, DataView,
    Math, Number, String, Promise, console, RegExp, Error,
  }, extra || {});
  ctx.self = ctx;
  const src = fs.readFileSync(DATA_PATHS[0], 'utf8');
  vm.runInNewContext(src, ctx);
  return ctx;
}

(async () => {
  const PGEO = loadGeo();
  const localFetch = makeLocalFetch(PRESENT_DIR);

  // 1. אינטגרציה על אריח אמיתי (165_631) עם גבהי שון מ-window.parent.YZ_BOVR (זרימת iframe ב-70-present.js)
  const seanSrc = fs.readFileSync(path.join(T, 'integration/world/adapters/lab/19-sean-heights.js'), 'utf8');
  const parentWin = {};
  vm.runInNewContext(seanSrc, { window: parentWin, location: { search: '' }, URLSearchParams });
  assert.ok(parentWin.YZ_BOVR && Object.keys(parentWin.YZ_BOVR).length > 4000, 'שכבה 13 טעונה בהורה');

  const iframeCtx = makeDataCtx(PGEO, localFetch, { parent: parentWin });
  const wMeasured = await iframeCtx.PDATA.loadWorld({ base: 'data/', city: 'ashdod', siteId: 'w552921285', siteTile: '165_631', radius_m: 1100 });
  const wRaw = await iframeCtx.PDATA.loadWorld({ base: 'data/', city: 'ashdod', siteId: 'w552921285', siteTile: '165_631', radius_m: 1100, overrides: null });

  let matched = 0, sigmaImproved = 0;
  for (const b of wMeasured.buildings) {
    const ov = Object.prototype.hasOwnProperty.call(parentWin.YZ_BOVR, b.id) ? parentWin.YZ_BOVR[b.id] : null;
    const raw = wRaw.byId.get(b.id);
    if (ov && ov.s > 0) {
      matched++;
      assert.strictEqual(b.height, ov.h, b.id + ': height מעודכן לפי YZ_BOVR');
      assert.strictEqual(b.sigma, 0.55, b.id + ': sigma=0.55 (לא σ האריח)');
      assert.strictEqual(b.src, 'O', b.id + ': src=O');
      assert.strictEqual(b.confIdx, 1, b.id + ': confIdx=1');
      assert.strictEqual(b.conf, 'גבוה', b.id + ': conf=גבוה');
      assert.ok(Array.isArray(b.floorsRange) && b.floorsRange[0] <= b.floors && b.floors <= b.floorsRange[1], b.id + ': טווח קומות מכיל קומות');
      assert.strictEqual(b.ovr, ov.note, b.id + ': הערת מקור עוברת');
      if (raw && raw.sigma > 0.55) sigmaImproved++;
    } else if (raw) {
      assert.strictEqual(b.height, raw.height, b.id + ': בניין ללא עקיפה שומר גובה אריח');
      assert.strictEqual(b.sigma, raw.sigma, b.id + ': בניין ללא עקיפה שומר σ אריח');
    }
  }
  assert.ok(matched >= 100, 'צפויים לפחות 100 בניינים מדודים סביב 165_631 (נמצאו ' + matched + ')');
  assert.ok(sigmaImproved >= 50, 'צפוי שיפור σ בלפחות 50 בניינים (שופרו ' + sigmaImproved + ')');

  // 2. מקרי קצה סינתטיים: overrides מפורש, hide, עקיפה ללא σ, prototype pollution וערכים פגומים
  const synthFetch = async url => {
    if (url.endsWith('manifest.json')) {
      return { ok: true, arrayBuffer: async () => Buffer.from(JSON.stringify({ tiles: ['100_200'], bbox_itm: [100000, 200000, 101000, 201000] })) };
    }
    if (url.includes('/v/100_200')) {
      const tile = {
        o: [100000, 200000],
        b: [
          { i: 'b1', r: [[0, 0, 100, 0, 0, 100, -100, 0]], z: 0, h: 120, s: 60, f: 4, fl: 2, fh: 6, src: 'R', c: 3, t: 'apartments', a: 100 },
          { i: 'bHide', r: [[200, 0, 100, 0, 0, 100, -100, 0]], z: 0, h: 90, s: 60, f: 3, fl: 2, fh: 5, src: 'R', c: 3, a: 100 },
          { i: 'bManual', r: [[400, 0, 100, 0, 0, 100, -100, 0]], z: 0, h: 130, s: 60, f: 4, fl: 2, fh: 6, src: 'R', c: 3, a: 100 },
          { i: 'toString', r: [[600, 0, 100, 0, 0, 100, -100, 0]], z: 0, h: 80, s: 40, f: 2, fl: 1, fh: 3, src: 'R', c: 3, a: 100 },
          { i: 'bBad', r: [[800, 0, 100, 0, 0, 100, -100, 0]], z: 0, h: 100, s: 50, f: 3, fl: 2, fh: 4, src: 'R', c: 3, a: 100 },
        ],
      };
      return { ok: true, arrayBuffer: async () => Buffer.from(JSON.stringify(tile)) };
    }
    return { ok: false, status: 404 };
  };

  // cross-origin parent getter שזורק SecurityError לא שובר את הטעינה
  const crossCtx = makeDataCtx(PGEO, synthFetch, {});
  Object.defineProperty(crossCtx, 'parent', { get() { throw new Error('SecurityError: blocked a frame'); } });
  const wCross = await crossCtx.PDATA.loadWorld({ center: { E: 100500, N: 200500 } });
  assert.strictEqual(wCross.buildings.length, 5, 'cross-origin parent אינו מפיל loadWorld');
  assert.strictEqual(wCross.byId.get('b1').sigma, 6, 'בלי עקיפה נשמר σ האריח');

  const wEdge = await crossCtx.PDATA.loadWorld({
    center: { E: 100500, N: 200500 },
    overrides: {
      b1: { h: 24.5, f: 8, s: 0.55, src: 'O', c: 1, note: 'שכבה 13' },
      bHide: { hide: true, note: 'צמחייה' },
      bManual: { h: 4.6, f: 1 },
      bBad: { h: NaN, s: -2, f: -1, c: 'toString' },
    },
  });
  assert.strictEqual(wEdge.byId.has('bHide'), false, 'בניין עם hide:true הוסר');
  assert.strictEqual(wEdge.buildings.length, 4);
  const eb1 = wEdge.byId.get('b1');
  assert.strictEqual(eb1.height, 24.5);
  assert.strictEqual(eb1.sigma, 0.55);
  assert.strictEqual(eb1.src, 'O');
  assert.strictEqual(eb1.confIdx, 1);
  assert.strictEqual(eb1.conf, 'גבוה');
  assert.strictEqual(eb1.floors, 8);
  assert.ok(eb1.floorsRange[0] <= 8 && 8 <= eb1.floorsRange[1], 'טווח קומות עקיף תקין');
  const ebMan = wEdge.byId.get('bManual');
  assert.strictEqual(ebMan.height, 4.6);
  assert.strictEqual(ebMan.sigma, 6, 'עקיפה ללא σ משאירה σ אריח');
  assert.strictEqual(ebMan.floors, 1);
  assert.ok(ebMan.floorsRange[0] <= 1 && 1 <= ebMan.floorsRange[1], 'מועדון: 1 בתוך הטווח');
  assert.strictEqual(wEdge.byId.get('toString').height, 8, 'toString לא שואב מ-Object.prototype');
  const ebBad = wEdge.byId.get('bBad');
  assert.strictEqual(ebBad.height, 10, 'h:NaN נדחה');
  assert.strictEqual(ebBad.sigma, 5, 's שלילי נדחה');
  assert.strictEqual(ebBad.floors, 3, 'f שלילי נדחה');
  assert.strictEqual(ebBad.conf, 'נמוך', 'c לא תקין נדחה');

  // 3. סנכרון פי 3 של present/js/data.js
  const baseBuf = fs.readFileSync(DATA_PATHS[0]);
  for (const p of DATA_PATHS.slice(1)) {
    assert.strictEqual(Buffer.compare(baseBuf, fs.readFileSync(p)), 0, 'עותק לא מסונכרן: ' + p);
  }

  // 4. כפתור הדמיית פרויקט וצל בכרטיס הבניין ב-js/game.js
  const gameSrc = fs.readFileSync(path.join(T, 'integration/world/js/game.js'), 'utf8');
  const cardBlk = gameSrc.slice(gameSrc.indexOf('function showCard('), gameSrc.indexOf('function sunCard('));
  assert.ok(cardBlk.includes('id="cPres"') && cardBlk.includes('הדמיית פרויקט וצל'), 'showCard כולל כפתור #cPres');
  assert.ok(/YZW\.world\.player\.selected\s*=\s*b/.test(cardBlk), 'לחיצה על #cPres מסמנת את הבניין הנבחר');
  assert.ok(/YZW\.setMode\(['"]present['"]\)/.test(cardBlk), 'לחיצה על #cPres פותחת את מצב present');

  console.log('מצגת יזם + YZ_BOVR: ' + matched + ' בניינים מדודים הועברו ל-PDATA (' + sigmaImproved + ' שיפרו σ ל-0.55 מ\'), מקרי קצה + cross-origin + סנכרון 3x + כפתור כרטיס #cPres. עבר.');
})().catch(e => { console.error(e); process.exit(1); });
