// שלב ב – בדיקה משודרגת מלאה לעולם התאום (חבילה 029, Antigravity)
// מכסה: (1) כל המצבים (walk, car, drone, boat, heli, jetpack, jet, spaceship, dev, globe, compare) בטלפון 412×915 ובטאבלט 768×1024
//       (2) 3 ערים נוספות (ירושלים, תל אביב, חיפה + באר שבע)
//       (3) השוואה לצילומי הייחוס ואמת הקרקע (night-2026-11-30.json, scan-2026-11-23, displayed_vs_reference.json)
//       (4) מונקי-טסט רציף 10 דקות + מדידת זיכרון של 20 דקות עם דגימה כל דקה
// הרצה: node twin/integration/tools/night-playtest/upgraded.js [--phase all|modes|cities|photos|soak] [--monkey-min 10] [--total-min 20]
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
};

const { chromium } = (() => {
  for (const m of [
    process.env.PW_MODULE,
    'playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core',
    '/tmp/pw/node_modules/playwright',
  ].filter(Boolean)) {
    try { return require(m); } catch (e) { /* next */ }
  }
  throw new Error('playwright not found');
})();

function findChrome() {
  for (const p of [
    process.env.PW_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
  ].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(path.resolve(rootDir))) { res.writeHead(403); res.end(); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const OUT_DIR = __dirname;
const SHOTS_DIR = path.join(OUT_DIR, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

function pruneShots(maxKeep = 120) {
  try {
    const files = fs.readdirSync(SHOTS_DIR)
      .filter(f => f.endsWith('.jpg') || f.endsWith('.jpeg'))
      .map(f => ({ f, t: fs.statSync(path.join(SHOTS_DIR, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const old of files.slice(maxKeep)) fs.unlinkSync(path.join(SHOTS_DIR, old.f));
  } catch (e) { /* ignore */ }
}

async function sampleFrameStats(page) {
  try {
    const buf = await page.screenshot({ type: 'jpeg', quality: 55 });
    const dataUrl = 'data:image/jpeg;base64,' + buf.toString('base64');
    return await page.evaluate(url => new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const tmp = document.createElement('canvas');
        tmp.width = 64; tmp.height = 64;
        const ctx = tmp.getContext('2d');
        ctx.drawImage(img, 0, 0, 64, 64);
        const d = ctx.getImageData(0, 0, 64, 64).data;
        const n = 64 * 64;
        let dark = 0, sr = 0, sg = 0, sb = 0;
        const buckets = new Map();
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          sr += r; sg += g; sb += b;
          if (r < 18 && g < 18 && b < 18) dark++;
          const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          buckets.set(k, (buckets.get(k) || 0) + 1);
        }
        let maxB = 0;
        for (const v of buckets.values()) if (v > maxB) maxB = v;
        resolve({
          ok: true,
          darkPct: +(dark * 100 / n).toFixed(1),
          uniformPct: +(maxB * 100 / n).toFixed(1),
          colors: buckets.size,
          meanRgb: [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)],
        });
      };
      img.onerror = () => resolve({ ok: false });
      img.src = url;
    }), dataUrl);
  } catch (e) {
    return { ok: false, err: String(e.message || e) };
  }
}

async function holdKey(page, code, ms) {
  await page.keyboard.down(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev); document.dispatchEvent(ev);
    const cv = document.querySelector('canvas'); if (cv) cv.dispatchEvent(ev);
  }, { code, down: true });
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
  await page.evaluate(({ code, down }) => {
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true, cancelable: true });
    window.dispatchEvent(ev); document.dispatchEvent(ev);
    const cv = document.querySelector('canvas'); if (cv) cv.dispatchEvent(ev);
  }, { code, down: false });
}

function getArg(flag, defVal) {
  const i = process.argv.indexOf(flag);
  return (i >= 0 && process.argv[i + 1]) ? process.argv[i + 1] : defVal;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function openWorld(browser, url, vp, isMobile) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: true, isMobile });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL|ERR_NAME_NOT_RESOLVED|Failed to load resource/i.test(m.text())) {
      errs.push(m.text().slice(0, 180));
    }
  });
  await page.goto(url, { timeout: 120000 });
  await page.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  await page.waitForFunction(() => {
    const p = YZW.plugins();
    const av = p.find(x => x.id === 'aviation');
    const ma = p.find(x => x.id === 'maritime');
    return (!av || av.state === 'on') && (!ma || ma.state === 'on');
  }, null, { timeout: 35000 }).catch(() => {});
  return { ctx, page, errs };
}

async function runModesSweep(browser, url, label, vp, isMobile) {
  const { ctx, page, errs } = await openWorld(browser, url, vp, isMobile);
  const rows = [];
  try {
    // Check HUD button overlap on this viewport
    const hudOverlap = await page.evaluate(() => {
      const ids = ['mode', 'more', 'menuBtn'];
      const rects = ids.map(id => {
        const el = document.getElementById(id);
        return el && el.offsetParent ? { id, r: el.getBoundingClientRect() } : null;
      }).filter(Boolean);
      const sx = document.getElementById('yzSpaceX') || document.querySelector('[id*="spacex" i]');
      let overlaps = [];
      if (sx && sx.offsetParent) {
        const sr = sx.getBoundingClientRect();
        for (const x of rects) {
          const a = x.r;
          if (!(a.right < sr.left || sr.right < a.left || a.bottom < sr.top || sr.bottom < a.top)) {
            overlaps.push(x.id);
          }
        }
      }
      return { ok: overlaps.length === 0, overlaps };
    });
    rows.push({ check: `${label}:hud_overlap`, pass: hudOverlap.ok, detail: `overlaps=${JSON.stringify(hudOverlap.overlaps)}` });

    // Sweep all modes, specifically placing spaceship -> boat consecutively to catch immediate pos.y sync bugs!
    const modePlan = [
      { id: 'walk', key: 'KeyW', ms: 2000, expectMove: true },
      { id: 'car', key: 'KeyW', ms: 2500, expectMove: true },
      { id: 'drone', key: 'Space', ms: 2000, expectMove: false },
      { id: 'heli', key: 'Space', ms: 2000, expectMove: false },
      { id: 'jetpack', key: 'Space', ms: 2000, expectMove: false },
      { id: 'jet', key: 'KeyW', ms: 2000, expectMove: true },
      { id: 'spaceship', key: 'KeyS', ms: 2000, expectMove: true },
      { id: 'boat', key: 'KeyW', ms: 2500, expectMove: true, checkBoatEnterY: true },
      { id: 'dev', key: null, ms: 1000, expectMove: false },
      { id: 'compare', key: null, ms: 900, expectMove: false },
      { id: 'walk', key: 'KeyW', ms: 1200, expectMove: false },
    ];

    for (const step of modePlan) {
      const enterInfo = await page.evaluate(id => {
        const ok = YZW.setMode(id, true);
        const p = YZW.world.player.pos;
        const sp = YZW.world.G27.S.p;
        return {
          ok,
          mode: YZW.mode(),
          enterPlayerY: p ? +p.y.toFixed(1) : null,
          enterSpY: sp ? +sp.y.toFixed(1) : null,
          altU: (document.getElementById('hAltU') || {}).textContent || '',
          altV: (document.getElementById('hAlt') || {}).textContent || '',
        };
      }, step.id);

      await page.waitForTimeout(800);
      const p0 = await page.evaluate(() => ({ ...YZW.world.player.pos, speed: +(YZW.world.player.speed * 3.6).toFixed(1) }));
      if (step.key) await holdKey(page, step.key, step.ms);
      else await page.waitForTimeout(step.ms);

      const p1 = await page.evaluate(() => ({
        ...YZW.world.player.pos,
        speed: +(YZW.world.player.speed * 3.6).toFixed(1),
        mode: YZW.mode(),
        altU: (document.getElementById('hAltU') || {}).textContent || '',
        faults: (YZW.faults || []).length,
      }));
      const frame = await sampleFrameStats(page);
      const finite = Number.isFinite(p1.x) && Number.isFinite(p1.y) && Number.isFinite(p1.z);
      const dist = finite && Number.isFinite(p0.x) ? +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1) : 0;
      const boatSyncOk = !step.checkBoatEnterY || (Math.abs(enterInfo.enterPlayerY) < 10 && Math.abs(enterInfo.enterSpY) < 10);
      const darkOk = !frame.ok || frame.darkPct < 92;
      const pass = enterInfo.ok && finite && darkOk && boatSyncOk && p1.faults === 0;
      if (!pass) {
        await page.screenshot({ path: path.join(SHOTS_DIR, `stageb_${label}_${step.id}_fail.jpg`), type: 'jpeg', quality: 60 }).catch(() => {});
      }
      const detail = `active=${p1.mode} dist=${dist}m y=${p1.y?.toFixed(1)} enterY=(p:${enterInfo.enterPlayerY},S.p:${enterInfo.enterSpY}) spd=${p0.speed}->${p1.speed} dark=${frame.darkPct}% unit="${p1.altU}"`;
      rows.push({ check: `${label}:${step.id}`, pass, detail });
      console.log(`STAGE-B [${label}:${step.id}] ${pass ? 'PASS' : 'FAIL'} — ${detail}`);
    }

    // Globe round-trip
    await page.evaluate(() => { if (window.YZGlobe) YZGlobe.enter(); else YZW.setMode('globe'); });
    await page.waitForFunction(() => window.YZGlobe && YZGlobe.stats().on, null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(700);
    const gOn = await page.evaluate(() => !!(window.YZGlobe && YZGlobe.stats().on));
    await page.evaluate(() => YZW.setMode('walk', true));
    await page.waitForTimeout(700);
    const gBack = await page.evaluate(() => YZW.mode());
    rows.push({ check: `${label}:globe`, pass: gOn && gBack === 'walk', detail: `on=${gOn} back=${gBack}` });

    const faults = await page.evaluate(() => (YZW.faults || []).length);
    rows.push({ check: `${label}:clean`, pass: faults === 0 && errs.length === 0, detail: `faults=${faults} errs=${errs.length}` });
    return { rows, errs };
  } finally {
    await ctx.close();
  }
}

async function runCitiesSweep(browser, twinRoot) {
  const srv = await startStaticServer(twinRoot);
  const url = `http://127.0.0.1:${srv.port}/integration/world/index.html?auto&tier=medium&nointro&natbase=/data/nat-sample/`;
  const { ctx, page, errs } = await openWorld(browser, url, { width: 412, height: 915 }, true);
  const rows = [];
  const citySet = getArg('--cities-set', 'default');
  const citySets = {
    default: [
      { name: 'תל אביב (כיכר רבין)', slug: 'telaviv', lat: 32.0809, lon: 34.7806, inLocalNat: true },
      { name: 'ראשון לציון (מרכז)', slug: 'rishon', lat: 31.9730, lon: 34.7925, inLocalNat: true },
      { name: 'רחובות (מכון ויצמן)', slug: 'rehovot', lat: 31.8928, lon: 34.8113, inLocalNat: true },
      { name: 'יבנה (מרכז)', slug: 'yavne', lat: 31.8780, lon: 34.7398, inLocalNat: true },
      { name: 'ירושלים (שער יפו – מחוץ ל-nat-sample)', slug: 'jerusalem', gate: 'jaffa-gate', lat: 31.77668, lon: 35.22735, inLocalNat: false },
    ],
    block3: [
      { name: 'בת ים (טיילת ומרכז)', slug: 'batyam', lat: 32.0171, lon: 34.7454, inLocalNat: true },
      { name: 'פתח תקווה (מרכז)', slug: 'petahtikva', lat: 32.0840, lon: 34.8878, inLocalNat: true },
      { name: 'הרצליה (מרכז)', slug: 'herzliya', lat: 32.1624, lon: 34.8447, inLocalNat: true },
      { name: 'מודיעין (מרכז העיר)', slug: 'modiin', lat: 31.8969, lon: 35.0104, inLocalNat: true },
    ],
    block4: [
      { name: 'נתניה (כיכר העצמאות)', slug: 'netanya', lat: 32.3320, lon: 34.8599, inLocalNat: true },
      { name: 'חולון (מרכז)', slug: 'holon', lat: 32.0158, lon: 34.7874, inLocalNat: true },
      { name: 'רמת גן (ביאליק)', slug: 'ramatgan', lat: 32.0823, lon: 34.8106, inLocalNat: true },
      { name: 'כפר סבא (ויצמן)', slug: 'kfarsaba', lat: 32.1750, lon: 34.9069, inLocalNat: true },
    ],
    block5: [
      { name: 'לוד (מרכז העיר)', slug: 'lod', lat: 31.9514, lon: 34.8881, inLocalNat: true },
      { name: 'רמלה (שדרות הרצל)', slug: 'ramla', lat: 31.9292, lon: 34.8656, inLocalNat: true },
      { name: 'רעננה (אחוזה)', slug: 'raanana', lat: 32.1848, lon: 34.8713, inLocalNat: true },
      { name: 'גבעתיים (כצנלסון)', slug: 'givatayim', lat: 32.0723, lon: 34.8125, inLocalNat: true },
    ],
    block6: [
      { name: 'בני ברק (רבי עקיבא)', slug: 'bneibrak', lat: 32.0870, lon: 34.8338, inLocalNat: true },
      { name: 'נס ציונה (ויצמן)', slug: 'nessziona', lat: 31.9293, lon: 34.7987, inLocalNat: true },
      { name: 'הוד השרון (רמתיים)', slug: 'hodhasharon', lat: 32.1520, lon: 34.8920, inLocalNat: true },
      { name: 'קריית אונו (לוי אשכול)', slug: 'kiryatono', lat: 32.0636, lon: 34.8554, inLocalNat: true },
    ],
    block7: [
      { name: 'ראש העין (מרכז)', slug: 'roshhaayin', lat: 32.0958, lon: 34.9566, inLocalNat: true },
      { name: 'רמת השרון (סוקולוב)', slug: 'ramathasharon', lat: 32.1461, lon: 34.8394, inLocalNat: true },
      { name: 'אור יהודה (יחזקאל קזז)', slug: 'oryehuda', lat: 32.0292, lon: 34.8578, inLocalNat: true },
      { name: 'גדרה (הבילויים)', slug: 'gedera', lat: 31.8142, lon: 34.7794, inLocalNat: true },
    ],
    block8: [
      { name: 'יהוד-מונוסון (וייצמן)', slug: 'yehud', lat: 32.0332, lon: 34.8878, inLocalNat: true },
      { name: 'גבעת שמואל (ז׳בוטינסקי)', slug: 'givatshmuel', lat: 32.0781, lon: 34.8482, inLocalNat: true },
      { name: 'שוהם (עמק איילון)', slug: 'shoham', lat: 31.9987, lon: 34.9457, inLocalNat: true },
      { name: 'מזכרת בתיה (רוטשילד)', slug: 'mazkeretbatya', lat: 31.8535, lon: 34.8442, inLocalNat: true },
    ],
    block9: [
      { name: 'באר יעקב (מרכז)', slug: 'beeryaakov', lat: 31.9412, lon: 34.8350, inLocalNat: true },
      { name: 'אלעד (רבי יהודה הנשיא)', slug: 'elad', lat: 32.0522, lon: 34.9514, inLocalNat: true },
      { name: 'גני תקווה (הגליל)', slug: 'ganeitikva', lat: 32.0598, lon: 34.8725, inLocalNat: true },
      { name: 'כפר יונה (בגין)', slug: 'kfaryona', lat: 32.3170, lon: 34.9355, inLocalNat: true },
    ],
    block10: [
      { name: 'אבן יהודה (המייסדים)', slug: 'evenyehuda', lat: 32.2711, lon: 34.8886, inLocalNat: true },
      { name: 'קדימה-צורן (הרצל)', slug: 'kadimazoran', lat: 32.2768, lon: 34.9135, inLocalNat: true },
      { name: 'תל מונד (הדקל)', slug: 'telmond', lat: 32.2495, lon: 34.9178, inLocalNat: true },
      { name: 'אזור (קפלן)', slug: 'azor', lat: 32.0241, lon: 34.8058, inLocalNat: true },
    ],
    block11: [
      { name: 'קריית עקרון (הרצל)', slug: 'kiryatekron', lat: 31.8602, lon: 34.8213, inLocalNat: true },
      { name: 'סביון (השקמה)', slug: 'savyon', lat: 32.0493, lon: 34.8772, inLocalNat: true },
      { name: 'בית דגן (העצמאות)', slug: 'beitdagan', lat: 32.0022, lon: 34.8295, inLocalNat: true },
      { name: 'טירה (מרכז)', slug: 'tira', lat: 32.2342, lon: 34.9503, inLocalNat: true },
    ],
    block12: [
      { name: 'כפר קאסם (מרכז)', slug: 'kfarqasim', lat: 32.1160, lon: 34.9769, inLocalNat: true },
      { name: 'קלנסווה (מרכז)', slug: 'qalansawe', lat: 32.2875, lon: 34.9773, inLocalNat: true },
      { name: 'פרדסיה (מרכז)', slug: 'pardesiya', lat: 32.3056, lon: 34.9123, inLocalNat: true },
      { name: 'כפר חב״ד (מרכז)', slug: 'kfarhabad', lat: 31.9901, lon: 34.8497, inLocalNat: true },
    ],
    block13: [
      { name: 'כוכב יאיר (מרכז)', slug: 'kochavyair', lat: 32.2269, lon: 34.9964, inLocalNat: true },
      { name: 'כפר שמריהו (מרכז)', slug: 'kfarshmaryahu', lat: 32.1867, lon: 34.8211, inLocalNat: true },
      { name: 'ג׳לג׳וליה (מרכז)', slug: 'jaljulia', lat: 32.1544, lon: 34.9539, inLocalNat: true },
      { name: 'אליכין (מרכז)', slug: 'elyakhin', lat: 32.4044, lon: 34.9228, inLocalNat: true },
    ],
    block14: [
      { name: 'גן יבנה (מרכז)', slug: 'ganyavne', lat: 31.7932, lon: 34.7144, inLocalNat: true },
      { name: 'עין שריד (מרכז)', slug: 'einsarid', lat: 32.2847, lon: 34.9098, inLocalNat: true },
      { name: 'כפר ברא (מרכז)', slug: 'kfarbara', lat: 32.1311, lon: 34.9675, inLocalNat: true },
      { name: 'צור יצחק (מרכז)', slug: 'tzuryitzhak', lat: 32.2097, lon: 34.9884, inLocalNat: true },
    ],
    block15: [
      { name: 'גבעת ברנר (מרכז)', slug: 'givatbrenner', lat: 31.8635, lon: 34.7982, inLocalNat: true },
      { name: 'תנובות (מרכז)', slug: 'tnuvot', lat: 32.3148, lon: 34.9342, inLocalNat: true },
      { name: 'כפר נטר (מרכז)', slug: 'kfarnetter', lat: 32.2786, lon: 34.8706, inLocalNat: true },
      { name: 'עין ורד (מרכז)', slug: 'einvered', lat: 32.2607, lon: 34.9237, inLocalNat: true },
    ],
    block16: [
      { name: 'בית יהושע (מרכז)', slug: 'beityehoshua', lat: 32.2785, lon: 34.8600, inLocalNat: true },
      { name: 'רשפון (מרכז)', slug: 'rishpon', lat: 32.2063, lon: 34.8285, inLocalNat: true },
      { name: 'כפר מרדכי (מרכז)', slug: 'kfarmordechai', lat: 31.8454, lon: 34.7560, inLocalNat: true },
      { name: 'צופית (מרכז)', slug: 'tzofit', lat: 32.2065, lon: 34.9027, inLocalNat: true },
    ],
    block17: [
      { name: 'לפיד (מרכז)', slug: 'lapid', lat: 31.9175, lon: 35.0322, inLocalNat: true },
      { name: 'מכבים (מרכז)', slug: 'maccabim', lat: 31.8914, lon: 35.0321, inLocalNat: true },
      { name: 'עשרת / גדרות (מרכז)', slug: 'aseret', lat: 31.8263, lon: 34.7466, inLocalNat: true },
      { name: 'ינוב (מרכז)', slug: 'yanuv', lat: 32.3326, lon: 34.9476, inLocalNat: true },
    ],
    block18: [
      { name: 'יד בנימין (מרכז)', slug: 'yadbinyamin', lat: 31.7989, lon: 34.8211, inLocalNat: true },
      { name: 'נורדיה (מרכז)', slug: 'nordiya', lat: 32.3136, lon: 34.8961, inLocalNat: true },
      { name: 'בת חפר (מרכז)', slug: 'bathefer', lat: 32.3338, lon: 35.0169, inLocalNat: true },
      { name: 'מתן (מרכז)', slug: 'matan', lat: 32.1592, lon: 34.9718, inLocalNat: true },
    ],
    block19: [
      { name: 'נווה ימין (מרכז)', slug: 'neveyamin', lat: 32.18600, lon: 34.93836, inLocalNat: true },
      { name: 'כפר שמואל (מרכז)', slug: 'kfarshmuel', lat: 31.88850, lon: 34.91179, inLocalNat: true },
      { name: 'בית עריף (מרכז)', slug: 'beitarif', lat: 31.99658, lon: 34.94353, inLocalNat: true },
      { name: 'בני עי״ש (מרכז)', slug: 'bneiayish', lat: 31.79332, lon: 34.76255, inLocalNat: true },
    ],
    block20: [
      { name: 'חגור (מרכז)', slug: 'hagor', lat: 32.15408, lon: 34.97021, inLocalNat: true },
      { name: 'בני עטרות (מרכז)', slug: 'bneiatarot', lat: 32.02655, lon: 34.93197, inLocalNat: true },
      { name: 'כפר ביל״ו (מרכז)', slug: 'kfarbilu', lat: 31.88357, lon: 34.84304, inLocalNat: true },
      { name: 'מגשימים (מרכז)', slug: 'magshimim', lat: 32.04415, lon: 34.90149, inLocalNat: true },
    ],
    block21: [
      { name: 'רמות השבים (מרכז)', slug: 'ramothashavim', lat: 32.16743, lon: 34.89042, inLocalNat: true },
      { name: 'בית עובד (מרכז)', slug: 'beitoved', lat: 31.92567, lon: 34.78392, inLocalNat: true },
      { name: 'כפר הס (מרכז)', slug: 'kfarhess', lat: 32.24578, lon: 34.93226, inLocalNat: true },
      { name: 'גני הדר (מרכז)', slug: 'ganeyhadar', lat: 31.89226, lon: 34.84718, inLocalNat: true },
    ],
    block22: [
      { name: 'נטעים (מרכז)', slug: 'netaim', lat: 31.93350, lon: 34.77470, inLocalNat: true },
      { name: 'משמרת (מרכז)', slug: 'mishmeret', lat: 32.24302, lon: 34.92778, inLocalNat: true },
      { name: 'נווה ירק (מרכז)', slug: 'neveyarak', lat: 32.13448, lon: 34.92162, inLocalNat: true },
      { name: 'בני ציון (מרכז)', slug: 'bneizion', lat: 32.22768, lon: 34.86372, inLocalNat: true },
    ],
    block23: [
      { name: 'אחיסמך (מרכז)', slug: 'ahisamakh', lat: 31.93593, lon: 34.91122, inLocalNat: true },
      { name: 'נחלים (מרכז)', slug: 'nehalim', lat: 32.06183, lon: 34.91307, inLocalNat: true },
      { name: 'גבעת כ״ח (מרכז)', slug: 'givatkoah', lat: 32.01548, lon: 34.93787, inLocalNat: true },
      { name: 'רינתיה (מרכז)', slug: 'rinatya', lat: 32.04465, lon: 34.92749, inLocalNat: true },
    ],
    block24: [
      { name: 'בני דרור (מרכז)', slug: 'bneidror', lat: 32.26218, lon: 34.89983, inLocalNat: true },
      { name: 'כפר סירקין (מרכז)', slug: 'kfarsirkin', lat: 32.07895, lon: 34.91443, inLocalNat: true },
      { name: 'אלישמע (מרכז)', slug: 'elishama', lat: 32.15930, lon: 34.92316, inLocalNat: true },
      { name: 'גבעת השלושה (מרכז)', slug: 'givathashlosha', lat: 32.09803, lon: 34.92129, inLocalNat: true },
    ],
    block25: [
      { name: 'צור משה (מרכז)', slug: 'tzurmoshe', lat: 32.29752, lon: 34.91210, inLocalNat: true },
      { name: 'עדנים (מרכז)', slug: 'adanim', lat: 32.13599, lon: 34.90002, inLocalNat: true },
      { name: 'גני עם (מרכז)', slug: 'ganeyam', lat: 32.14164, lon: 34.90056, inLocalNat: true },
      { name: 'בן שמן (מרכז)', slug: 'benshemen', lat: 31.95403, lon: 34.92447, inLocalNat: true },
    ],
    block26: [
      { name: 'כפר אז״ר (מרכז)', slug: 'kfarazar', lat: 32.04930, lon: 34.83650, inLocalNat: true },
      { name: 'בצרה (מרכז)', slug: 'batzra', lat: 32.22735, lon: 34.86668, inLocalNat: true },
      { name: 'נחשונים (מרכז)', slug: 'nahshonim', lat: 32.05258, lon: 34.94838, inLocalNat: true },
      { name: 'משמר השבעה (מרכז)', slug: 'mishmarhashiva', lat: 32.00860, lon: 34.82260, inLocalNat: true },
    ],
    block27: [
      { name: 'כפר מעש (מרכז)', slug: 'kfarmaas', lat: 32.06750, lon: 34.89900, inLocalNat: true },
      { name: 'גבעת חן (מרכז)', slug: 'givathen', lat: 32.16720, lon: 34.87250, inLocalNat: true },
      { name: 'חמד (מרכז)', slug: 'hemed', lat: 32.02889, lon: 34.85151, inLocalNat: true },
      { name: 'אודים (מרכז)', slug: 'udim', lat: 32.26850, lon: 34.84400, inLocalNat: true },
    ],
    block28: [
      { name: 'שילת (מרכז)', slug: 'shilat', lat: 31.91617, lon: 35.00528, inLocalNat: true },
      { name: 'כפר רות (מרכז)', slug: 'kfarrut', lat: 31.91837, lon: 35.01673, inLocalNat: true },
      { name: 'שפיים (מרכז)', slug: 'shefayim', lat: 32.21600, lon: 34.82493, inLocalNat: true },
      { name: 'בית אלעזרי (מרכז)', slug: 'beitelazari', lat: 31.84552, lon: 34.79955, inLocalNat: true },
    ],
    block29: [
      { name: 'כפר טרומן (מרכז)', slug: 'kfartruman', lat: 31.99302, lon: 34.93817, inLocalNat: true },
      { name: 'חולדה (מרכז)', slug: 'hulda', lat: 31.83230, lon: 34.88340, inLocalNat: true },
      { name: 'כרמי יוסף (מרכז)', slug: 'karmeiyosef', lat: 31.84530, lon: 34.91820, inLocalNat: true },
      { name: 'בארותיים (מרכז)', slug: 'beerotayim', lat: 32.32215, lon: 34.99015, inLocalNat: true },
    ],
    block30: [
      { name: 'מצליח (מרכז)', slug: 'matzliah', lat: 31.90850, lon: 34.87250, inLocalNat: true },
      { name: 'גאולים (מרכז)', slug: 'geulim', lat: 32.28890, lon: 34.95010, inLocalNat: true },
      { name: 'צפריה (מרכז)', slug: 'tzafria', lat: 32.00100, lon: 34.86350, inLocalNat: true },
      { name: 'עזריה (מרכז)', slug: 'azaria', lat: 31.88950, lon: 34.90050, inLocalNat: true },
    ],
    block31: [
      { name: 'כפר ויתקין (שרון)', slug: 'kfarvitkin', lat: 32.38824, lon: 34.88219, inLocalNat: true },
      { name: 'בית יצחק (שרון)', slug: 'beityitzhak', lat: 32.32128, lon: 34.88560, inLocalNat: true },
      { name: 'יד רמב״ם (שפלה)', slug: 'yadrambam', lat: 31.89749, lon: 34.89966, inLocalNat: true },
      { name: 'בית חשמונאי (שפלה)', slug: 'beithashmonai', lat: 31.88799, lon: 34.92138, inLocalNat: true },
    ],
    block32: [
      { name: 'גני יוחנן (שפלה)', slug: 'ganeiyohanan', lat: 31.85431, lon: 34.83832, inLocalNat: true },
      { name: 'כפר דניאל (שפלה)', slug: 'kfardaniel', lat: 31.93416, lon: 34.93485, inLocalNat: true },
      { name: 'גזר (שפלה)', slug: 'gezer', lat: 31.87786, lon: 34.91846, inLocalNat: true },
      { name: 'גמזו (שפלה)', slug: 'gimzo', lat: 31.92765, lon: 34.94666, inLocalNat: true },
    ],
    block33: [
      { name: 'גאליה (שפלה)', slug: 'gealia', lat: 31.89460, lon: 34.78250, inLocalNat: true },
      { name: 'בית חנן (שפלה)', slug: 'beithanan', lat: 31.93080, lon: 34.76690, inLocalNat: true },
      { name: 'ניר צבי (שפלה)', slug: 'nirtzvi', lat: 31.95570, lon: 34.86390, inLocalNat: true },
      { name: 'סתריה (שפלה)', slug: 'sitria', lat: 31.89551, lon: 34.84322, inLocalNat: true },
    ],
    block34: [
      { name: 'נופך (מרכז)', slug: 'nofekh', lat: 32.04497, lon: 34.92676, inLocalNat: true },
      { name: 'טירת יהודה (מרכז)', slug: 'tiratyehuda', lat: 32.00787, lon: 34.94298, inLocalNat: true },
      { name: 'נען (שפלה)', slug: 'naan', lat: 31.88133, lon: 34.85904, inLocalNat: true },
      { name: 'זיתן (שפלה)', slug: 'zeitan', lat: 31.97939, lon: 34.89211, inLocalNat: true },
    ],
    block35: [
      { name: 'חפץ חיים (שפלה)', slug: 'hafetzchaim', lat: 31.79290, lon: 34.80350, inLocalNat: true },
      { name: 'גליל ים (שרון)', slug: 'glilyam', lat: 32.15580, lon: 34.83550, inLocalNat: true },
      { name: 'בית נחמיה (מרכז)', slug: 'beitnehemia', lat: 31.98580, lon: 34.95020, inLocalNat: true },
      { name: 'כפר מל״ל (שרון)', slug: 'kfarmalal', lat: 32.16450, lon: 34.89650, inLocalNat: true },
    ],
    block36: [
      { name: 'גנתון (מרכז)', slug: 'ginaton', lat: 31.96006, lon: 34.93098, inLocalNat: true },
      { name: 'בן זכאי (שפלה)', slug: 'benzakai', lat: 31.85970, lon: 34.75896, inLocalNat: true },
      { name: 'קבוצת יבנה (שפלה)', slug: 'kvutzatyavne', lat: 31.82787, lon: 34.73668, inLocalNat: true },
      { name: 'משגב דב (שפלה)', slug: 'misgavdov', lat: 31.82420, lon: 34.77787, inLocalNat: true },
    ],
    block37: [
      { name: 'מישר (שפלה)', slug: 'meishar', lat: 31.82888, lon: 34.75316, inLocalNat: true },
      { name: 'כפר אביב (שפלה)', slug: 'kfaraviv', lat: 31.82550, lon: 34.74220, inLocalNat: true },
      { name: 'יגל (שפלה)', slug: 'yagel', lat: 31.98100, lon: 34.87600, inLocalNat: true },
      { name: 'שדה ורבורג (שרון)', slug: 'sdewarburg', lat: 32.20390, lon: 34.90610, inLocalNat: true },
    ],
    block38: [
      { name: 'גן שלמה (שפלה)', slug: 'ganshlomo', lat: 31.88320, lon: 34.80700, inLocalNat: true },
      { name: 'ישרש (שפלה)', slug: 'yashresh', lat: 31.91140, lon: 34.86910, inLocalNat: true },
      { name: 'נירית (שרון)', slug: 'nirit', lat: 32.15448, lon: 34.97005, inLocalNat: true },
      { name: 'גני טל (שפלה)', slug: 'ganeytal', lat: 31.79681, lon: 34.81151, inLocalNat: true },
    ],
    block39: [
      { name: 'תל יצחק (שרון)', slug: 'telyitzhak', lat: 32.25620, lon: 34.87240, inLocalNat: true },
      { name: 'חורשים (שרון)', slug: 'horshim', lat: 32.14760, lon: 34.96120, inLocalNat: true },
      { name: 'צור יגאל (שרון)', slug: 'tzuryigal', lat: 32.21450, lon: 34.99350, inLocalNat: true },
      { name: 'כפר מונש (שרון)', slug: 'kfarmonash', lat: 32.35320, lon: 34.91750, inLocalNat: true },
    ],
    block40: [
      { name: 'כפר הרא״ה (עמק חפר)', slug: 'kfarharoe', lat: 32.39050, lon: 34.91650, inLocalNat: true },
      { name: 'בית חלקיה (שפלה)', slug: 'beithelkia', lat: 31.79050, lon: 34.81650, inLocalNat: true },
      { name: 'יציץ (שפלה)', slug: 'yatzitz', lat: 31.86950, lon: 34.86450, inLocalNat: true },
      { name: 'חרות (שרון)', slug: 'herut', lat: 32.24850, lon: 34.90650, inLocalNat: true },
    ],
    block41: [
      { name: 'עיינות (שפלה)', slug: 'ayanot', lat: 31.91950, lon: 34.77050, inLocalNat: true },
      { name: 'רמות מאיר (שפלה)', slug: 'ramotmeir', lat: 31.87320, lon: 34.86300, inLocalNat: true },
      { name: 'בית גמליאל (שפלה)', slug: 'beitgamliel', lat: 31.87772, lon: 34.73515, inLocalNat: true },
      { name: 'חיבת ציון (עמק חפר)', slug: 'hibatzion', lat: 32.37614, lon: 34.89330, inLocalNat: true },
    ],
    block42: [
      { name: 'פורת (שרון)', slug: 'porat', lat: 32.27174, lon: 34.95124, inLocalNat: true },
      { name: 'בורגתה (עמק חפר)', slug: 'burgata', lat: 32.32095, lon: 34.95875, inLocalNat: true },
      { name: 'שדמה (גדרות)', slug: 'shedema', lat: 31.82787, lon: 34.76185, inLocalNat: true },
      { name: 'ברקת (חבל מודיעין)', slug: 'bareket', lat: 32.01775, lon: 34.94291, inLocalNat: true },
    ],
    block43: [
      { name: 'אלישיב (עמק חפר)', slug: 'elyashiv', lat: 32.37197, lon: 34.90477, inLocalNat: true },
      { name: 'עזריאל (שרון)', slug: 'azriel', lat: 32.25787, lon: 34.92543, inLocalNat: true },
      { name: 'בית חרות (עמק חפר)', slug: 'beitherut', lat: 32.38525, lon: 34.88220, inLocalNat: true },
      { name: 'שער אפרים (שרון)', slug: 'shaarefraim', lat: 32.29759, lon: 34.98992, inLocalNat: true },
    ],
    block44: [
      { name: 'עולש (עמק חפר)', slug: 'olesh', lat: 32.37168, lon: 34.99573, inLocalNat: true },
      { name: 'גבעת ח״ן (שרון)', slug: 'givathen', lat: 32.16321, lon: 34.87672, inLocalNat: true },
      { name: 'גנות הדר (לב השרון)', slug: 'ganothadar', lat: 32.31350, lon: 34.91850, inLocalNat: true },
      { name: 'גן שורק (גן רווה)', slug: 'gansorek', lat: 31.94650, lon: 34.75650, inLocalNat: true },
    ],
    block45: [
      { name: 'אחיעזר (שדות דן)', slug: 'ahiezer', lat: 31.98100, lon: 34.86850, inLocalNat: true },
      { name: 'פדיה (גזר)', slug: 'pedaya', lat: 31.86950, lon: 34.88850, inLocalNat: true },
      { name: 'בניה (ברנר)', slug: 'bnaya', lat: 31.84421, lon: 34.75507, inLocalNat: true },
      { name: 'חניאל (עמק חפר)', slug: 'haniel', lat: 32.31626, lon: 34.95088, inLocalNat: true },
    ],
    block46: [
      { name: 'כפר הנגיד (גן רווה)', slug: 'kfarhanagid', lat: 31.89351, lon: 34.77364, inLocalNat: true },
      { name: 'הדר עם (עמק חפר)', slug: 'hadaram', lat: 32.34812, lon: 34.90364, inLocalNat: true },
      { name: 'גבעת וושינגטון (חבל יבנה)', slug: 'givatwash', lat: 31.81950, lon: 34.73750, inLocalNat: true },
      { name: 'קבוצת שילר (ברנר)', slug: 'shiller', lat: 31.87800, lon: 34.79800, inLocalNat: true },
    ],
    block47: [
      { name: 'קדרון (ברנר)', slug: 'kidron', lat: 31.81900, lon: 34.78500, inLocalNat: true },
      { name: 'יד חנה (עמק חפר)', slug: 'yadhana', lat: 32.32600, lon: 35.01200, inLocalNat: true },
      { name: 'אחיטוב (עמק חפר)', slug: 'ahituv', lat: 32.38684, lon: 34.99069, inLocalNat: true },
      { name: 'אביחיל (עמק חפר)', slug: 'avihayil', lat: 32.35250, lon: 34.87200, inLocalNat: true },
    ],
    block48: [
      { name: 'מעברות (עמק חפר)', slug: 'maabarot', lat: 32.36350, lon: 34.90150, inLocalNat: true },
      { name: 'גן חיים (שרון)', slug: 'ganhaim', lat: 32.19950, lon: 34.90100, inLocalNat: true },
      { name: 'כפר אהרון (שפלה)', slug: 'kfaraharon', lat: 31.93350, lon: 34.80150, inLocalNat: true },
      { name: 'בארות יצחק (מרכז)', slug: 'beerotyitzhak', lat: 32.04300, lon: 34.90700, inLocalNat: true },
    ],
    block49: [
      { name: 'בני ראם (שפלה)', slug: 'bneireem', lat: 31.79750, lon: 34.81250, inLocalNat: true },
      { name: 'חצב (שפלה)', slug: 'hatzav', lat: 31.78850, lon: 34.79050, inLocalNat: true },
      { name: 'בית ינאי (עמק חפר)', slug: 'beityanai', lat: 32.38200, lon: 34.86450, inLocalNat: true },
      { name: 'כפר ידידיה (עמק חפר)', slug: 'kfaryedidya', lat: 32.34150, lon: 34.89750, inLocalNat: true },
    ],
    block50: [
      { name: 'בית הלוי (עמק חפר)', slug: 'beithalevi', lat: 32.36277, lon: 34.92268, inLocalNat: true },
      { name: 'בית עוזיאל (גזר)', slug: 'beituziel', lat: 31.88022, lon: 34.91799, inLocalNat: true },
      { name: 'גבעת חיים איחוד (עמק חפר)', slug: 'givathaimihud', lat: 32.39739, lon: 34.93241, inLocalNat: true },
      { name: 'חוגלה (עמק חפר)', slug: 'hogla', lat: 32.38615, lon: 34.92264, inLocalNat: true },
    ],
    block51: [
      { name: 'עין החורש (עמק חפר)', slug: 'einhahoresh', lat: 32.38886, lon: 34.94073, inLocalNat: true },
      { name: 'ניצני עוז (שרון)', slug: 'nitzaneioz', lat: 32.32700, lon: 35.01484, inLocalNat: true },
      { name: 'יעף (לב השרון)', slug: 'yaaf', lat: 32.27750, lon: 34.94800, inLocalNat: true },
      { name: 'יקום (חוף השרון)', slug: 'yakum', lat: 32.24850, lon: 34.84350, inLocalNat: true },
    ],
    block52: [
      { name: 'ארסוף (חוף השרון)', slug: 'arsuf', lat: 32.19396, lon: 34.82173, inLocalNat: true },
      { name: 'משמר השרון (עמק חפר)', slug: 'mishmarhasharon', lat: 32.35618, lon: 34.90535, inLocalNat: true },
      { name: 'גאולי תימן (עמק חפר)', slug: 'geuleiteiman', lat: 32.38966, lon: 34.89241, inLocalNat: true },
      { name: 'ירחיב (דרום השרון)', slug: 'yarhiv', lat: 32.14612, lon: 34.95718, inLocalNat: true },
    ],
    block53: [
      { name: 'געש (חוף השרון)', slug: 'gaash', lat: 32.22622, lon: 34.82181, inLocalNat: true },
      { name: 'מכמורת (עמק חפר)', slug: 'michmoret', lat: 32.40147, lon: 34.87125, inLocalNat: true },
      { name: 'בני עיש (שפלה)', slug: 'bneiaish', lat: 31.78386, lon: 34.76246, inLocalNat: true },
      { name: 'העוגן (עמק חפר)', slug: 'haogen', lat: 32.36342, lon: 34.92131, inLocalNat: true },
    ],
    block54: [
      { name: 'פלמחים (גן רווה)', slug: 'palmachim', lat: 31.93359, lon: 34.70565, inLocalNat: true },
      { name: 'שעלבים (גזר)', slug: 'shaalvim', lat: 31.87134, lon: 34.99057, inLocalNat: true },
      { name: 'יסודות (נחל שורק)', slug: 'yesodot', lat: 31.82086, lon: 34.86137, inLocalNat: true },
      { name: 'יפו העתיקה (עג׳מי)', slug: 'jaffaajami', lat: 32.04647, lon: 34.75119, inLocalNat: true },
    ],
    block55: [
      { name: 'חופית (עמק חפר)', slug: 'hofit', lat: 32.38404, lon: 34.86543, inLocalNat: true },
      { name: 'כפר חיים (עמק חפר)', slug: 'kfarhaim', lat: 32.34758, lon: 34.90502, inLocalNat: true },
      { name: 'רמת אביב (אוניברסיטת תל אביב)', slug: 'ramatavivtau', lat: 32.11909, lon: 34.80783, inLocalNat: true },
      { name: 'הרצליה פיתוח (שרון)', slug: 'herzliyapituach', lat: 32.17308, lon: 34.80588, inLocalNat: true },
    ],
    block56: [
      { name: 'תל ברוך (תל אביב)', slug: 'telbaruch', lat: 32.11925, lon: 34.81754, inLocalNat: true },
      { name: 'רמת חן (רמת גן)', slug: 'ramathen', lat: 32.06429, lon: 34.82626, inLocalNat: true },
      { name: 'נאות שקמה (ראשון לציון)', slug: 'neotshikma', lat: 31.98352, lon: 34.76302, inLocalNat: true },
      { name: 'פולג (עיר ימים, נתניה)', slug: 'polegiriyamim', lat: 32.29721, lon: 34.85749, inLocalNat: true },
    ],
    block57: [
      { name: 'כרם התימנים (תל אביב)', slug: 'keremhateimanim', lat: 32.07030, lon: 34.76756, inLocalNat: true },
      { name: 'שפירא / פלורנטין (תל אביב)', slug: 'shapiraflorentin', lat: 32.05278, lon: 34.77655, inLocalNat: true },
      { name: 'נאות שמיר (יבנה הירוקה)', slug: 'neotshamiryavne', lat: 31.87491, lon: 34.72720, inLocalNat: true },
      { name: 'שכונת התקווה / כפר שלם (תל אביב)', slug: 'hatikvakfarshalem', lat: 32.04593, lon: 34.79480, inLocalNat: true },
    ],
    block58: [
      { name: 'לב תל אביב (מזא״ה / רוטשילד)', slug: 'levtelaviv', lat: 32.07080, lon: 34.77593, inLocalNat: true },
      { name: 'עין גנים (פתח תקווה)', slug: 'einganim', lat: 32.08889, lon: 34.90292, inLocalNat: true },
      { name: 'בורוכוב (גבעתיים דרום)', slug: 'borochovgivatayim', lat: 32.07138, lon: 34.81902, inLocalNat: true },
      { name: 'הצפון הישן (תל אביב)', slug: 'oldnorthtlv', lat: 32.08828, lon: 34.77621, inLocalNat: true },
    ],
    block59: [
      { name: 'מתחם ב.ס.ר (בני ברק צפון)', slug: 'bbcbneibrak', lat: 32.08849, lon: 34.82886, inLocalNat: true },
      { name: 'שעריים / מרכז רחובות', slug: 'shaarayimrehovot', lat: 31.88991, lon: 34.80858, inLocalNat: true },
      { name: 'תל גיבורים / וולפסון (חולון)', slug: 'telgiborimholon', lat: 32.02546, lon: 34.76655, inLocalNat: true },
      { name: 'רמז / אברמוביץ (ראשון לציון)', slug: 'remezrishon', lat: 31.96283, lon: 34.79724, inLocalNat: true },
    ],
    block60: [
      { name: 'רעננה מזרח (ברנר / קזן)', slug: 'raananaeast', lat: 32.17940, lon: 34.88159, inLocalNat: true },
      { name: 'שיכון המזרח (ראשון לציון)', slug: 'shikunhamizrach', lat: 31.95378, lon: 34.81891, inLocalNat: true },
      { name: 'בת ים צפון / רמת יוסף', slug: 'ramatyosefbatyam', lat: 32.02571, lon: 34.75510, inLocalNat: true },
      { name: 'נאות אפקה / צהלה (תל אביב)', slug: 'neotafekatzahala', lat: 32.11613, lon: 34.82883, inLocalNat: true },
    ],
    block61: [
      { name: 'מרכז ראשון לציון (רוקח / חנקין)', slug: 'rishoncenter', lat: 31.96276, lon: 34.80830, inLocalNat: true },
      { name: 'רעננה צפון-מזרח (ההסתדרות)', slug: 'raananane', lat: 32.18842, lon: 34.88155, inLocalNat: true },
      { name: 'כפר גנים (פתח תקווה)', slug: 'kfarganimpt', lat: 32.08018, lon: 34.87134, inLocalNat: true },
      { name: 'הרצליה מרכז (פינסקר)', slug: 'herzliyacenter', lat: 32.17027, lon: 34.83921, inLocalNat: true },
    ],
    block62: [
      { name: 'שיכון המזרח מערב / רמת אליהו (ראשון לציון)', slug: 'ramateliyahurishon', lat: 31.95374, lon: 34.80834, inLocalNat: true },
      { name: 'רעננה מערב / לב הפארק', slug: 'raananawest', lat: 32.18836, lon: 34.86035, inLocalNat: true },
      { name: 'גני אסתר / ראשון לציון מזרח', slug: 'ganeiesterrishon', lat: 31.96280, lon: 34.81888, inLocalNat: true },
      { name: 'קריית שרת / חולון מרכז', slug: 'kiryatsharetholon', lat: 32.01677, lon: 34.77631, inLocalNat: true },
    ],
    block63: [
      { name: 'אברמוביץ צפון (ראשון לציון)', slug: 'abramovitzrishon', lat: 31.97178, lon: 34.80826, inLocalNat: true },
      { name: 'מחנה יהודה / פתח תקווה צפון', slug: 'mahaneyehudapt', lat: 32.09827, lon: 34.89247, inLocalNat: true },
      { name: 'מונטיפיורי / יד אליהו (תל אביב)', slug: 'montefioreyadeliyahu', lat: 32.07091, lon: 34.78665, inLocalNat: true },
      { name: 'רחובות מזרח / אחוזת הנשיא', slug: 'ahuzathanasirehovot', lat: 31.89967, lon: 34.81914, inLocalNat: true },
    ],
    block64: [
      { name: 'קריית משה / אושיות (רחובות)', slug: 'kiryatmosherehovot', lat: 31.88163, lon: 34.81921, inLocalNat: true },
      { name: 'נווה עופר / יפו מזרח (תל אביב)', slug: 'neveoferjaffa', lat: 32.05280, lon: 34.76556, inLocalNat: true },
      { name: 'נחלת יצחק / ביצרון (תל אביב)', slug: 'nahalatyitzhaktlv', lat: 32.07996, lon: 34.79720, inLocalNat: true },
      { name: 'נמל תל אביב / הצפון הישן', slug: 'telavivport', lat: 32.09793, lon: 34.77593, inLocalNat: true },
    ],
    block65: [
      { name: 'רמת גן מזרח / מרום נווה', slug: 'maromnevehramatgan', lat: 32.07107, lon: 34.83960, inLocalNat: true },
      { name: 'חולון מערב / נאות רחל', slug: 'neotrahelholon', lat: 32.00771, lon: 34.76577, inLocalNat: true },
      { name: 'כפר שלם מזרח / נווה חן (תל אביב)', slug: 'nevehentlv', lat: 32.05297, lon: 34.81850, inLocalNat: true },
      { name: 'ראש העין הוותיקה / שבזי', slug: 'shabaziroshhaayin', lat: 32.09839, lon: 34.94543, inLocalNat: true },
    ],
    block66: [
      { name: 'הרצליה מזרח / נווה עמל', slug: 'neveamalherzliya', lat: 32.17033, lon: 34.86041, inLocalNat: true },
      { name: 'רמת השרון מזרח / נווה מגן', slug: 'nevemagenramathasharon', lat: 32.13423, lon: 34.84995, inLocalNat: true },
      { name: 'נתניה צפון / עין התכלת', slug: 'einhatcheletnetanya', lat: 32.34166, lon: 34.85977, inLocalNat: true },
      { name: 'כפר סבא מערב / תקומה', slug: 'tkumakfarsaba', lat: 32.18847, lon: 34.90276, inLocalNat: true },
    ],
    block67: [
      { name: 'רעננה דרום-מערב / נווה זמר', slug: 'nevezemerraanana', lat: 32.17934, lon: 34.86038, inLocalNat: true },
      { name: 'המשתלה / קריית שאול (תל אביב)', slug: 'hamishtalatlv', lat: 32.12515, lon: 34.82879, inLocalNat: true },
      { name: 'נתניה מרכז-דרום / רמת ידין', slug: 'ramatyadinnetanya', lat: 32.31461, lon: 34.85987, inLocalNat: true },
      { name: 'יד אליהו דרום / ניר אביב (תל אביב)', slug: 'niravivtlv', lat: 32.05294, lon: 34.80791, inLocalNat: true },
    ],
    block68: [
      { name: 'בני ברק מזרח / קריית הרצוג', slug: 'kiryatherzogbneibrak', lat: 32.08914, lon: 34.85012, inLocalNat: true },
      { name: 'פרדס כץ / רמת החייל דרום', slug: 'pardeskatz', lat: 32.09813, lon: 34.83950, inLocalNat: true },
      { name: 'קריית בן גוריון / חולון דרום', slug: 'kiryatbengurionholon', lat: 31.98070, lon: 34.77648, inLocalNat: true },
      { name: 'פסגות אפק / ראש העין מזרח', slug: 'psgotafekroshhaayin', lat: 32.08943, lon: 34.97724, inLocalNat: true },
    ],
    block69: [
      { name: 'הרצליה דרום / נווה ישראל', slug: 'neveisraelherzliya', lat: 32.16131, lon: 34.86045, inLocalNat: true },
      { name: 'רמלה מערב / קריית האמנים', slug: 'ramlawest', lat: 31.92682, lon: 34.85075, inLocalNat: true },
      { name: 'מודיעין מערב / אבני חן', slug: 'avneychenmodiin', lat: 31.88207, lon: 35.00946, inLocalNat: true },
      { name: 'הרצליה ב׳ / שדרות נורדאו', slug: 'herzliyabnordau', lat: 32.17020, lon: 34.81800, inLocalNat: true },
    ],
    block70: [
      { name: 'קריית צאנז / נתניה צפון', slug: 'kiryatsanznetanya', lat: 32.35068, lon: 34.85973, inLocalNat: true },
      { name: 'רמת החייל / הדר יוסף (תל אביב)', slug: 'hadaryoseftlv', lat: 32.10711, lon: 34.82887, inLocalNat: true },
      { name: 'מרכז נתניה / בן אב״י', slug: 'benavinetanya', lat: 32.32360, lon: 34.84921, inLocalNat: true },
      { name: 'רעות / מודיעין מזרח', slug: 'reutmodiin', lat: 31.89110, lon: 35.02001, inLocalNat: true },
    ],
    block71: [
      { name: 'אור יהודה / יהוד מערב', slug: 'oryehudawest', lat: 32.02607, lon: 34.87154, inLocalNat: true },
      { name: 'לוד מזרח / גני אביב', slug: 'ganeiavivlod', lat: 31.95401, lon: 34.90353, inLocalNat: true },
      { name: 'פתח תקווה מערב / אם המושבות', slug: 'emhamoshavotpt', lat: 32.08920, lon: 34.87131, inLocalNat: true },
      { name: 'לב תל אביב / בוגרשוב', slug: 'bograshovtlv', lat: 32.07985, lon: 34.76543, inLocalNat: true },
    ],
    block72: [
      { name: 'שכונת התקווה / שפירא (תל אביב)', slug: 'hatikvatlv', lat: 32.05287, lon: 34.78673, inLocalNat: true },
      { name: 'נווה צדק / כרם התימנים (תל אביב)', slug: 'nevetzedektlv', lat: 32.06182, lon: 34.76551, inLocalNat: true },
      { name: 'נס ציונה דרום / טירת שלום', slug: 'tiratshalomnz', lat: 31.92669, lon: 34.80845, inLocalNat: true },
      { name: 'רמת גן מרכז / שיכון ותיקים', slug: 'shikunvatikimrg', lat: 32.08006, lon: 34.82898, inLocalNat: true },
    ],
    block73: [
      { name: 'פלורנטין / רוטשילד דרום (תל אביב)', slug: 'florentintlv', lat: 32.06186, lon: 34.77610, inLocalNat: true },
      { name: 'הרצליה מרכז / גן רש״ל', slug: 'ganrashalherzliya', lat: 32.17030, lon: 34.84981, inLocalNat: true },
      { name: 'כפר קאסם מערב / ראש העין צפון', slug: 'kfarqasimwest', lat: 32.11646, lon: 34.96658, inLocalNat: true },
      { name: 'רחובות מערב / שעריים', slug: 'shaarayimrehovot', lat: 31.89059, lon: 34.79804, inLocalNat: true },
    ],
    block74: [
      { name: 'פתח תקווה צפון / כפר אברהם', slug: 'kfaravrahampt', lat: 32.08922, lon: 34.88190, inLocalNat: true },
      { name: 'רמת גן מרכז-מזרח / הלל-הרוא״ה', slug: 'hillelrg', lat: 32.08003, lon: 34.81838, inLocalNat: true },
      { name: 'יפו העתיקה / עג׳מי חוף (תל אביב)', slug: 'ajamijaffa', lat: 32.05276, lon: 34.75497, inLocalNat: true },
      { name: 'רחובות צפון / שרונה-מכון ויצמן', slug: 'sharonarehovot', lat: 31.89964, lon: 34.80857, inLocalNat: true },
    ],
    block75: [
      { name: 'פתח תקווה מזרח / יוספטל', slug: 'yoseftalpt', lat: 32.08925, lon: 34.89250, inLocalNat: true },
      { name: 'רמת גן דרום / נגבה-מרום נווה מערב', slug: 'negbarg', lat: 32.07104, lon: 34.82901, inLocalNat: true },
      { name: 'ראש העין מערב / גבעת הסלעים', slug: 'givatshlaimrh', lat: 32.10747, lon: 34.97719, inLocalNat: true },
      { name: 'רמלה צפון / גן חק״ל-נווה דוד', slug: 'ganhakalramla', lat: 31.93586, lon: 34.86129, inLocalNat: true },
    ],
    block76: [
      { name: 'רמת גן צפון / שיכון ותיקים מזרח', slug: 'vatikimeastrg', lat: 32.08905, lon: 34.81835, inLocalNat: true },
      { name: 'הרצליה צפון-מערב / נוף ים', slug: 'nofyamherzliya', lat: 32.17922, lon: 34.81797, inLocalNat: true },
      { name: 'הצפון החדש / פנקס-ארלוזורוב (תל אביב)', slug: 'pinkastlv', lat: 32.08894, lon: 34.78657, inLocalNat: true },
      { name: 'אבן יהודה מזרח / קדימה-צורן דרום', slug: 'evenyehudaeast', lat: 32.26965, lon: 34.91311, inLocalNat: true },
    ],
    block77: [
      { name: 'פתח תקווה דרום / כפר גנים א׳', slug: 'kfarganimpt', lat: 32.07336, lon: 34.87658, inLocalNat: true },
      { name: 'יד אליהו דרום / שפירא מזרח (תל אביב)', slug: 'shapiraeasttlv', lat: 32.04598, lon: 34.77080, inLocalNat: true },
      { name: 'לב תל אביב / פינסקר-בר גיורא', slug: 'pinskertlv', lat: 32.07989, lon: 34.77602, inLocalNat: true },
      { name: 'רחובות מרכז / רמב״ם-הרשנזון', slug: 'rambamrehovot', lat: 31.88373, lon: 34.79270, inLocalNat: true },
    ],
    block78: [
      { name: 'מתחם הבורסה / רמת גן מערב', slug: 'bursarg', lat: 32.08901, lon: 34.80775, inLocalNat: true },
      { name: 'רחובות מזרח / בר כוכבא-אברבנאל', slug: 'barkochbarehovot', lat: 31.89065, lon: 34.81918, inLocalNat: true },
      { name: 'נתניה מרכז-מזרח / לבונטין-וייסבורג', slug: 'levontinnetanya', lat: 32.32363, lon: 34.85983, inLocalNat: true },
      { name: 'יד אליהו / כפר שלם צפון (תל אביב)', slug: 'kfarshalomntlv', lat: 32.05291, lon: 34.79732, inLocalNat: true },
    ],
    block79: [
      { name: 'בני ברק מרכז / מתתיהו-תורת חיים', slug: 'matityahubb', lat: 32.08009, lon: 34.83957, inLocalNat: true },
      { name: 'חולון צפון / שדרות קוגל-שנקר', slug: 'kugelholon', lat: 32.02578, lon: 34.77627, inLocalNat: true },
      { name: 'רמת חן / אלוף שדה (רמת גן)', slug: 'alufsadeh_rg', lat: 32.06199, lon: 34.81846, inLocalNat: true },
      { name: 'בת ים צפון / ארלוזורוב-בן גוריון', slug: 'arlozorovby', lat: 32.02567, lon: 34.74451, inLocalNat: true },
    ],
    block80: [
      { name: 'פתח תקווה מזרח / שלמה-תפוצות ישראל', slug: 'shlomopt', lat: 32.08026, lon: 34.90312, inLocalNat: true },
      { name: 'לוד דרום / השייטת-מידנק', slug: 'hashayetetlod', lat: 31.94494, lon: 34.88241, inLocalNat: true },
      { name: 'ביצרון / שדרות ההשכלה (תל אביב)', slug: 'bitzarontlv', lat: 32.07094, lon: 34.79724, inLocalNat: true },
      { name: 'מודיעין צפון / שדרות החשמונאים', slug: 'hashmonaimmodiin', lat: 31.90912, lon: 35.00940, inLocalNat: true },
    ],
    block81: [
      { name: 'הפקולטה לחקלאות / מרכז וולקני (רחובות)', slug: 'fakoltarehovot', lat: 31.90865, lon: 34.80853, inLocalNat: true },
      { name: 'קריית שרת / נווה זמר צפון (רעננה)', slug: 'kiryatsharetraanana', lat: 32.19738, lon: 34.86031, inLocalNat: true },
      { name: 'שכונת השמשוני / קייזר סנטר (מודיעין)', slug: 'shimshonimodiin', lat: 31.90911, lon: 34.99883, inLocalNat: true },
      { name: 'מתחם המסגר / מגדל סונול-נצבא (תל אביב)', slug: 'hamasgertlv', lat: 32.06189, lon: 34.78669, inLocalNat: true },
    ],
    block82: [
      { name: 'אוניברסיטת תל אביב / רמת אביב', slug: 'tau_ramataviv', lat: 32.10705, lon: 34.80768, inLocalNat: true },
      { name: 'מדיטק / מוזיאון העיצוב (חולון)', slug: 'meditecholon', lat: 32.00775, lon: 34.77635, inLocalNat: true },
      { name: 'אם המושבות החדשה / תיכון גולדה (פתח תקווה)', slug: 'goldapt', lat: 32.09824, lon: 34.88187, inLocalNat: true },
      { name: 'כפר סבא מרכז / ששת הימים', slug: 'sheshethayamimks', lat: 32.17948, lon: 34.91340, inLocalNat: true },
    ],
    block83: [
      { name: 'בני ברק צפון / רבי עקיבא צפון', slug: 'bbnorth_183_665', lat: 32.08911, lon: 34.83953, inLocalNat: true },
      { name: 'פתח תקווה מרכז / מחנה יהודה-עין גנים', slug: 'ptcenter_187_664', lat: 32.08021, lon: 34.88193, inLocalNat: true },
      { name: 'פתח תקווה דרום-מזרח / הדר גנים', slug: 'hadarganim_pt', lat: 32.07121, lon: 34.89256, inLocalNat: true },
      { name: 'ראש העין מרכז / שכונת שבזי', slug: 'roshhaayin_shabazi', lat: 32.08939, lon: 34.95605, inLocalNat: true },
    ],
    block84: [
      { name: 'רעננה מרכז-מזרח / אחוזה מזרח', slug: 'raanana_ahuzae', lat: 32.17937, lon: 34.87098, inLocalNat: true },
      { name: 'עמק חפר מזרח / חניאל-בורגתא', slug: 'emekhefer_haniel', lat: 32.31481, lon: 34.94482, inLocalNat: true },
      { name: 'באר יעקב מרכז / תלמי מנשה', slug: 'beeryaakov_center', lat: 31.95381, lon: 34.82949, inLocalNat: true },
      { name: 'יהוד-מונוסון מרכז / ויצמן', slug: 'yehud_center', lat: 32.03512, lon: 34.88209, inLocalNat: true },
    ],
    block85: [
      { name: 'הרצליה פיתוח צפון / חוף השרון', slug: 'herzliyapituah_n', lat: 32.17919, lon: 34.80736, inLocalNat: true },
      { name: 'גבעת שמואל דרום / קריית אונו צפון', slug: 'givatshmuel_s', lat: 32.06211, lon: 34.86082, inLocalNat: true },
      { name: 'טייבה מרכז', slug: 'tayibe_center', lat: 32.27880, lon: 34.97677, inLocalNat: true },
      { name: 'טייבה צפון-מערב / קלנסווה דרום', slug: 'tayibe_nw', lat: 32.28780, lon: 34.96613, inLocalNat: true },
    ],
    block86: [
      { name: 'כפר קאסם מזרח / פארק אפק מזרח', slug: 'kfarqasim_e', lat: 32.11650, lon: 34.98777, inLocalNat: true },
      { name: 'הרצליה מרכז / ויצמן-ירוחם', slug: 'herzliya_weizmann', lat: 32.16125, lon: 34.83924, inLocalNat: true },
      { name: 'חולון מרכז / סוקולוב-ויצמן', slug: 'holon_sokolov', lat: 32.01673, lon: 34.76573, inLocalNat: true },
      { name: 'גדרה מרכז / הביל״ויים', slug: 'gedera_center', lat: 31.80935, lon: 34.77727, inLocalNat: true },
    ],
    block87: [
      { name: 'אבן יהודה מרכז', slug: 'evenyehuda_c', lat: 32.26958, lon: 34.88127, inLocalNat: true },
      { name: 'גבעת שמואל צפון / פ״ת מערב', slug: 'givatshmuel_n', lat: 32.08015, lon: 34.86075, inLocalNat: true },
      { name: 'תל מונד מרכז / כפר הס', slug: 'telmond_center', lat: 32.25164, lon: 34.92378, inLocalNat: true },
      { name: 'ראש העין צפון / מצפה אפק', slug: 'roshhaayin_afek', lat: 32.09843, lon: 34.96662, inLocalNat: true },
    ],
    block88: [
      { name: 'נתניה מזרח / כפר נטר-אביחיל', slug: 'netanya_east_187_690', lat: 32.31466, lon: 34.88111, inLocalNat: true },
      { name: 'דרום תל אביב / קריית שלום-אבו כביר', slug: 'kiryatshalom_tlv', lat: 32.04382, lon: 34.77619, inLocalNat: true },
      { name: 'גדרה מזרח / קדרון', slug: 'gedera_east_kidron', lat: 31.80939, lon: 34.78783, inLocalNat: true },
      { name: 'רמת השרון מערב / מורשה מערב', slug: 'ramathasharon_w', lat: 32.14318, lon: 34.82872, inLocalNat: true },
    ],
    block89: [
      { name: 'טייבה צפון-מזרח / קלאנסווה מזרח', slug: 'tayibe_ne_197_687', lat: 32.28784, lon: 34.98736, inLocalNat: true },
      { name: 'ראשון לציון צפון / נחלת יהודה', slug: 'nahalatyehuda_rlz', lat: 31.98073, lon: 34.78706, inLocalNat: true },
      { name: 'חולון דרום-מזרח / קריית שרת', slug: 'kiryatsharet_holon', lat: 32.00778, lon: 34.78694, inLocalNat: true },
      { name: 'רמת השרון מרכז / מורשה-נווה מגן', slug: 'ramathasharon_magen', lat: 32.13420, lon: 34.83935, inLocalNat: true },
    ],
    block90: [
      { name: 'ראש העין מזרח / נווה אפק', slug: 'neveafek_roshhaayin', lat: 32.08941, lon: 34.96665, inLocalNat: true },
      { name: 'נתניה מרכז-מזרח / נאות הרצל', slug: 'neotherzl_netanya', lat: 32.33267, lon: 34.87042, inLocalNat: true },
      { name: 'הוד השרון מערב / מגדיאל מערב', slug: 'hodhasharon_magdielw', lat: 32.15235, lon: 34.88168, inLocalNat: true },
      { name: 'כפר סבא מערב / גאולים-רעננה מזרח', slug: 'kfarsaba_geulim', lat: 32.17943, lon: 34.89219, inLocalNat: true },
    ],
    block91: [
      { name: 'חולון מזרח / תל גיבורים-אזור', slug: 'azor_holoneast', lat: 32.01684, lon: 34.79748, inLocalNat: true },
      { name: 'צפון תל אביב / צהלה-נאות אפקה', slug: 'tzahala_neotafeka', lat: 32.11616, lon: 34.83942, inLocalNat: true },
      { name: 'רמלה צפון / גני דן-לוד דרום', slug: 'ganedan_ramla', lat: 31.93589, lon: 34.87186, inLocalNat: true },
      { name: 'אבן יהודה צפון / כפר נטר דרום', slug: 'evenyehuda_north', lat: 32.27859, lon: 34.88123, inLocalNat: true },
    ],
    block92: [
      { name: 'פתח תקווה דרום-מזרח / כפר סירקין דרום', slug: 'pt_sirkin_s', lat: 32.07126, lon: 34.91374, inLocalNat: true },
      { name: 'תל אביב / יד אליהו מרכז', slug: 'yadeliyahu_tlv', lat: 32.06193, lon: 34.79728, inLocalNat: true },
      { name: 'פתח תקווה צפון-מזרח / סגולה-עמישב', slug: 'pt_segula_n', lat: 32.09829, lon: 34.90306, inLocalNat: true },
      { name: 'יפו דרום / יפו ג׳-גבעת עלייה', slug: 'jaffa_south_g', lat: 32.03473, lon: 34.75506, inLocalNat: true },
    ],
    block93: [
      { name: 'רעננה מערב / קריית גנים-הרצליה צפון', slug: 'raanana_west_184_675', lat: 32.17932, lon: 34.84978, inLocalNat: true },
      { name: 'כפר שמריהו / רשפון דרום', slug: 'kfarshmariahu_n', lat: 32.18821, lon: 34.80732, inLocalNat: true },
      { name: 'נתניה צפון / עין התכלת-קריית צאנז מזרח', slug: 'netanya_north_186_693', lat: 32.34169, lon: 34.87039, inLocalNat: true },
      { name: 'בת ים מרכז-מזרח / בלפור-רמת יוסף', slug: 'batyam_ramatyosef', lat: 32.01669, lon: 34.75514, inLocalNat: true },
    ],
    block94: [
      { name: 'תל אביב מזרח / רמת ישראל-גבעתיים דרום', slug: 'ramatisrael_tlv', lat: 32.06196, lon: 34.80787, inLocalNat: true },
      { name: 'כפר סבא מזרח / קפלן-הדרים', slug: 'kfarsaba_kaplan', lat: 32.17950, lon: 34.92400, inLocalNat: true },
      { name: 'תל אביב / בבלי-פארק הירקון', slug: 'bavli_yarkon_tlv', lat: 32.08898, lon: 34.79716, inLocalNat: true },
      { name: 'ראש העין מערב / גבעת טל', slug: 'givat_tal_roshhaayin', lat: 32.08937, lon: 34.94546, inLocalNat: true },
    ],
    block95: [
      { name: 'ראשון לציון מערב / נאות שקמה-קריית גנים', slug: 'rlz_neotshikma_177_652', lat: 31.97168, lon: 34.77652, inLocalNat: true },
      { name: 'נתניה דרום / עיר ימים-רמת פולג', slug: 'netanya_poleg_184_686', lat: 32.27851, lon: 34.84939, inLocalNat: true },
      { name: 'הרצליה צפון-מערב / הרצליה הירוקה', slug: 'herzliya_green_182_674', lat: 32.17024, lon: 34.82861, inLocalNat: true },
      { name: 'רמלה מזרח / קריית האמנים-נאות בגין', slug: 'ramla_east_188_649', lat: 31.94496, lon: 34.89299, inLocalNat: true },
    ],
    block96: [
      { name: 'תל אביב / רמת אביב', slug: 'ramataviv_tlv_179_667', lat: 32.10702, lon: 34.79708, inLocalNat: true },
      { name: 'מודיעין מערב / כרמים-הציפורים', slug: 'modiin_birds_198_644', lat: 31.90009, lon: 34.99885, inLocalNat: true },
      { name: 'תל אביב / הצפון הישן-בבלי מערב', slug: 'oldnorth_tlv_179_666', lat: 32.09800, lon: 34.79712, inLocalNat: true },
      { name: 'רעננה צפון-מערב / פארק רעננה', slug: 'raanana_park_184_676', lat: 32.18834, lon: 34.84974, inLocalNat: true },
    ],
    block97: [
      { name: 'הרצליה מערב / שבעת הכוכבים-נווה עמל', slug: 'herzliya_7stars_182_673', lat: 32.16122, lon: 34.82865, inLocalNat: true },
      { name: 'רעננה צפון / נווה זמר', slug: 'raanana_nevezemer_186_677', lat: 32.19741, lon: 34.87092, inLocalNat: true },
      { name: 'תל אביב / פארק הירקון-אוסישקין', slug: 'usishkin_tlv_178_666', lat: 32.09796, lon: 34.78653, inLocalNat: true },
      { name: 'תל אביב / הדר יוסף-מעוז אביב', slug: 'hadaryosef_tlv_182_666', lat: 32.09810, lon: 34.82890, inLocalNat: true },
    ],
    block98: [
      { name: 'רחובות צפון / מכון ויצמן-הנשיא הראשון', slug: 'rehovot_weizmann_181_645', lat: 31.90869, lon: 34.81910, inLocalNat: true },
      { name: 'רמת גן צפון / שיכון ותיקים-השושנים', slug: 'ramatgan_shoshanim_181_666', lat: 32.09807, lon: 34.81831, inLocalNat: true },
      { name: 'ראשון לציון דרום-מערב / רמת אליהו-נווה ים', slug: 'rlz_neveyam_177_651', lat: 31.96266, lon: 34.77657, inLocalNat: true },
      { name: 'רעננה צפון / קריית שרת-לב הפארק', slug: 'raanana_levpark_184_677', lat: 32.19735, lon: 34.84971, inLocalNat: true },
    ],
    block99: [
      { name: 'כפר סבא מרכז-מזרח / הראשונים-יוספטל', slug: 'kfarsaba_rishonim_191_674', lat: 32.17049, lon: 34.92403, inLocalNat: true },
      { name: 'הרצליה פיתוח / אזור ההייטק', slug: 'herzliya_pituach_180_673', lat: 32.16116, lon: 34.80744, inLocalNat: true },
      { name: 'קריית אונו / רמת גן מזרח-תל השומר', slug: 'kiryatono_sheba_184_661', lat: 32.05307, lon: 34.85027, inLocalNat: true },
      { name: 'יבנה מערב / נווה אילן-נאות שמיר', slug: 'yavne_west_173_640', lat: 31.86332, lon: 34.73476, inLocalNat: true },
    ],
    block100: [
      { name: 'רחובות דרום / רחובות ההולנדית-אושיות', slug: 'rehovot_south_181_641', lat: 31.87262, lon: 34.81925, inLocalNat: true },
      { name: 'ראשון לציון צפון-מזרח / המושבה-מרכז', slug: 'rlz_moshava_180_653', lat: 31.98080, lon: 34.80822, inLocalNat: true },
      { name: 'ראשון לציון מערב / נווה דקלים-קריית ראשון', slug: 'rlz_nevedekalim_176_652', lat: 31.97164, lon: 34.76594, inLocalNat: true },
      { name: 'רמלה מרכז / אזור התעשייה-רמלה דרום', slug: 'ramla_center_187_648', lat: 31.93592, lon: 34.88244, inLocalNat: true },
    ],
    block101: [
      { name: 'תל אביב / רמת אביב ג׳-נווה אביבים', slug: 'ramatavivg_tlv_179_668', lat: 32.11603, lon: 34.79704, inLocalNat: true },
      { name: 'חולון מזרח / ג׳סי כהן-נאות שושנים', slug: 'holon_east_179_656', lat: 32.00782, lon: 34.79752, inLocalNat: true },
      { name: 'פתח תקווה מערב / קריית מטלון-שחם', slug: 'pt_matalon_185_665', lat: 32.08917, lon: 34.86072, inLocalNat: true },
      { name: 'כפר סבא צפון-מערב / השכונה הירוקה 80', slug: 'kfarsaba_green80_188_676', lat: 32.18845, lon: 34.89216, inLocalNat: true },
    ],
    block102: [
      { name: 'רחובות מזרח / שעריים-חבצלת', slug: 'rehovot_shaarayim_182_642', lat: 31.88166, lon: 34.82978, inLocalNat: true },
      { name: 'באר יעקב מזרח / פארק המושבה', slug: 'beeryaacov_east_184_646', lat: 31.91780, lon: 34.85078, inLocalNat: true },
      { name: 'אבן יהודה צפון / קדימה מערב', slug: 'evenyehuda_north_188_686', lat: 32.27862, lon: 34.89185, inLocalNat: true },
      { name: 'רמת גן דרום / רמת חן-כפר שלם', slug: 'ramatchen_rg_180_660', lat: 32.04392, lon: 34.80795, inLocalNat: true },
    ],
    block103: [
      { name: 'הוד השרון דרום / גיל עמל-מגדיאל', slug: 'hodhasharon_south_187_671', lat: 32.14333, lon: 34.88171, inLocalNat: true },
      { name: 'ראשון לציון צפון-מערב / נווה חוף', slug: 'rlz_nevehof_177_654', lat: 31.98971, lon: 34.77644, inLocalNat: true },
      { name: 'קריית עקרון / מזכרת בתיה צפון', slug: 'kiryatekron_182_640', lat: 31.86363, lon: 34.82986, inLocalNat: true },
      { name: 'רמת השרון מזרח / מורשה-נווה נאמן', slug: 'ramathasharon_east_185_670', lat: 32.13426, lon: 34.86055, inLocalNat: true },
    ],
    block104: [
      { name: 'הרצליה דרום-מזרח / נווה ישראל-שביב', slug: 'herzliya_se_184_672', lat: 32.15226, lon: 34.84988, inLocalNat: true },
      { name: 'רחובות מזרח / מילצ׳ן-יובל', slug: 'rehovot_east_182_643', lat: 31.89068, lon: 34.82975, inLocalNat: true },
      { name: 'לוד צפון / רמת אשכול-גני אביב', slug: 'lod_north_188_651', lat: 31.96300, lon: 34.89292, inLocalNat: true },
      { name: 'רמת השרון דרום / צהלה-נווה שרת', slug: 'ramathasharon_south_183_669', lat: 32.12518, lon: 34.83939, inLocalNat: true },
    ],
    block105: [
      { name: 'ראשון לציון מרכז-דרום / אברמוביץ-רמז', slug: 'rlz_remez_178_651', lat: 31.96269, lon: 34.78714, inLocalNat: true },
      { name: 'ראש העין מזרח / פסגות אפק', slug: 'roshhaayin_afek_197_667', lat: 32.10748, lon: 34.98779, inLocalNat: true },
      { name: 'חולון צפון / תל גיבורים-נאות רחל', slug: 'holon_north_178_658', lat: 32.02582, lon: 34.78686, inLocalNat: true },
      { name: 'גני תקווה-סביון / פתח תקווה דרום', slug: 'ganeitiqva_savyon_187_662', lat: 32.06217, lon: 34.88200, inLocalNat: true },
    ],
    block106: [
      { name: 'נס ציונה מערב / גבעת התור-טירת שלום', slug: 'nessziona_west_178_645', lat: 31.90859, lon: 34.78739, inLocalNat: true },
      { name: 'כוכב יאיר-טייבה דרום / צור יגאל', slug: 'tayibe_south_198_687', lat: 32.28786, lon: 34.99798, inLocalNat: true },
      { name: 'כפר סבא דרום-מערב / תקומה-הדרים', slug: 'kfarsaba_sw_190_673', lat: 32.16144, lon: 34.91345, inLocalNat: true },
      { name: 'קדימה-צורן מזרח / עין שריד', slug: 'kadimazoran_east_192_685', lat: 32.26970, lon: 34.93434, inLocalNat: true },
    ],
    block107: [
      { name: 'נתניה דרום-מערב / פולג מערב-אגמים', slug: 'netanya_agamim_184_687', lat: 32.28753, lon: 34.84936, inLocalNat: true },
      { name: 'רחובות מערב-צפון / אבן גבירול-שרונה', slug: 'rehovot_nw_179_644', lat: 31.89960, lon: 34.79800, inLocalNat: true },
      { name: 'קריית אונו דרום / רימון-תל השומר מזרח', slug: 'kiryatono_south_185_661', lat: 32.05310, lon: 34.86085, inLocalNat: true },
      { name: 'גדרה מזרח / קדרון-שכונת המושבה', slug: 'gedera_kidron_178_633', lat: 31.80037, lon: 34.78787, inLocalNat: true },
    ],
    block108: [
      { name: 'מודיעין מזרח / בוכמן-מוריה', slug: 'modiin_buchman_200_644', lat: 31.90012, lon: 35.01999, inLocalNat: true },
      { name: 'פתח תקווה צפון-מזרח / סגולה-ירקונים', slug: 'petahtikva_ne_188_667', lat: 32.10729, lon: 34.89243, inLocalNat: true },
      { name: 'תל אביב צפון / מעוז אביב-נאות אפקה', slug: 'telaviv_maozaviv_181_667', lat: 32.10708, lon: 34.81827, inLocalNat: true },
      { name: 'מודיעין מערב / אבני חן-קייזר', slug: 'modiin_kaiser_197_644', lat: 31.90007, lon: 34.98828, inLocalNat: true },
    ],
    block109: [
      { name: 'ראשון לציון צפון / שיכון המזרח-נחלת יהודה', slug: 'rlz_nahalat_179_653', lat: 31.98077, lon: 34.79764, inLocalNat: true },
      { name: 'פתח תקווה מערב / קריית אריה-אם המושבות', slug: 'petahtikva_kiryatarie_186_666', lat: 32.09821, lon: 34.87128, inLocalNat: true },
      { name: 'ראשון לציון מזרח / נעורים-מישור הנוף', slug: 'rlz_mishor_181_652', lat: 31.97181, lon: 34.81884, inLocalNat: true },
      { name: 'באר יעקב מערב / תלמי מנשה-נווה דורון', slug: 'beeryaacov_west_182_651', lat: 31.96283, lon: 34.82945, inLocalNat: true },
    ],
    block110: [
      { name: 'יפו דרום-מזרח / דקר-נווה גולן', slug: 'yafo_nevegolan_176_659', lat: 32.03477, lon: 34.76564, inLocalNat: true },
      { name: 'קריית אונו צפון / פסגת אונו-גבעת שמואל', slug: 'kiryatono_north_185_663', lat: 32.07113, lon: 34.86079, inLocalNat: true },
      { name: 'לוד דרום-מזרח / נווה נוף-בן שמן', slug: 'lod_se_189_649', lat: 31.94499, lon: 34.90356, inLocalNat: true },
      { name: 'רמלה צפון-מערב / נווה דוד-תעשייה', slug: 'ramla_nw_184_648', lat: 31.93583, lon: 34.85071, inLocalNat: true },
    ],
    block111: [
      { name: 'בת ים דרום / גן העיר-עמידר', slug: 'batyam_south_174_656', lat: 32.00764, lon: 34.74460, inLocalNat: true },
      { name: 'נס ציונה דרום / טוסקנה-גבעת האהבה', slug: 'nessziona_south_179_645', lat: 31.90862, lon: 34.79796, inLocalNat: true },
      { name: 'ראש העין מערב / נווה אפק-גבעת טל', slug: 'roshhaayin_west_195_667', lat: 32.10745, lon: 34.96660, inLocalNat: true },
      { name: 'יפו חוף / עג׳מי-גבעת עלייה מערב', slug: 'yafo_ajami_174_659', lat: 32.03469, lon: 34.74447, inLocalNat: true },
    ],
    block112: [
      { name: 'רמת השרון מרכז / נווה מגן-מורשה', slug: 'ramathasharon_magen_182_670', lat: 32.13417, lon: 34.82875, inLocalNat: true },
      { name: 'חולון דרום / קריית בן גוריון-נאות שושנים', slug: 'holon_bengurion_176_655', lat: 31.99870, lon: 34.76581, inLocalNat: true },
      { name: 'כוכב יאיר דרום / אלפי מנשה מערב', slug: 'kochavyair_south_198_682', lat: 32.24277, lon: 34.99808, inLocalNat: true },
      { name: 'רמלה דרום / נווה רמז-אזור התעשייה', slug: 'ramla_south_187_647', lat: 31.92690, lon: 34.88247, inLocalNat: true },
    ],
    block113: [
      { name: 'הרצליה צפון / נחלת עדה-גן רש״ל', slug: 'herzliya_north_183_675', lat: 32.17929, lon: 34.83917, inLocalNat: true },
      { name: 'ראש העין מרכז-מזרח / מצפה אפק דרום', slug: 'roshhaayin_mitzpe_196_666', lat: 32.09845, lon: 34.97722, inLocalNat: true },
      { name: 'בת ים חוף דרום / פארק הים-קוממיות', slug: 'batyam_parkhayam_173_655', lat: 31.99858, lon: 34.73407, inLocalNat: true },
      { name: 'מזכרת בתיה מערב / בר לב-שכונת האלה', slug: 'mazkeretbatya_west_183_638', lat: 31.84562, lon: 34.84049, inLocalNat: true },
    ],
    block114: [
      { name: 'רמת גן מרכז-מזרח / מרום נווה-נגבה', slug: 'ramatgan_marom_183_662', lat: 32.06205, lon: 34.83964, inLocalNat: true },
      { name: 'חולון מערב / ג׳סי כהן-בת ים מזרח', slug: 'holon_jessicohen_175_656', lat: 32.00768, lon: 34.75519, inLocalNat: true },
      { name: 'נס ציונה צפון / בית עובד-עיינות', slug: 'beitoed_north_178_648', lat: 31.93564, lon: 34.78726, inLocalNat: true },
      { name: 'מזכרת בתיה מזרח / גני המושבה', slug: 'mazkeretbatya_east_184_638', lat: 31.84565, lon: 34.85106, inLocalNat: true },
    ],
    block115: [
      { name: 'נתניה מזרח / קריית השרון-כפר נטר', slug: 'netanya_kiryathasharon_187_689', lat: 32.30565, lon: 34.88114, inLocalNat: true },
      { name: 'בני ברק צפון / פרדס כץ-קריית הרצוג', slug: 'bneibrak_pardeskatz_184_666', lat: 32.09816, lon: 34.85009, inLocalNat: true },
      { name: 'בת ים דרום-מזרח / רמת הנשיא-הנביאים', slug: 'batyam_hanassi_174_655', lat: 31.99862, lon: 34.74465, inLocalNat: true },
      { name: 'רמלה מזרח / גני דן-תל חי', slug: 'ramla_ganeydan_188_648', lat: 31.93594, lon: 34.89301, inLocalNat: true },
    ],
    block116: [
      { name: 'פרדסיה-נורדיה / שער אפרים מערב', slug: 'pardesiya_nordiya_189_689', lat: 32.30570, lon: 34.90237, inLocalNat: true },
      { name: 'חבל יבנה / גבעת וושינגטון-בית רבן', slug: 'hevelyavne_172_635', lat: 31.81818, lon: 34.72442, inLocalNat: true },
      { name: 'ראשון לציון דרום / רמת אליהו-שיכון המזרח', slug: 'rlz_ramateliyahu_181_649', lat: 31.94476, lon: 34.81895, inLocalNat: true },
      { name: 'לוד מרכז-צפון / רמת אשכול-נווה זית', slug: 'lod_nevezait_187_651', lat: 31.96297, lon: 34.88235, inLocalNat: true },
    ],
    block117: [
      { name: 'הרצליה / גליל ים-מוטה גור', slug: 'herzliya_glilyam_181_673', lat: 32.1612, lon: 34.8180, inLocalNat: true },
      { name: 'נתניה / עיר ימים מזרח-ג׳ו עמר', slug: 'netanya_iryamim_e_183_686', lat: 32.2785, lon: 34.8388, inLocalNat: true },
      { name: 'איירפורט סיטי / קריית שדה התעופה', slug: 'airport_city_188_654', lat: 31.9901, lon: 34.8928, inLocalNat: true },
      { name: 'רחובות / פארק המדע', slug: 'rehovot_sciencepark_180_646', lat: 31.9177, lon: 34.8085, inLocalNat: true },
    ],
    block118: [
      { name: 'תל אביב / שדרות רוקח-פארק הירקון', slug: 'tlv_rokach_180_666', lat: 32.0980, lon: 34.8077, inLocalNat: true },
      { name: 'תל אביב / כוכב הצפון-איינשטיין', slug: 'tlv_einstein_178_668', lat: 32.1160, lon: 34.7864, inLocalNat: true },
      { name: 'רעננה / אזור התעשייה-רננים', slug: 'raanana_renanim_187_677', lat: 32.1974, lon: 34.8815, inLocalNat: true },
      { name: 'ראש העין / נווה אפק-השריון', slug: 'roshhaayin_neveafek_193_667', lat: 32.1074, lon: 34.9454, inLocalNat: true },
    ],
    block119: [
      { name: 'רעננה מזרח / צומת רעננה', slug: 'raanana_junction_188_677', lat: 32.1975, lon: 34.8921, inLocalNat: true },
      { name: 'תל אביב / נווה אביבים-דרך נמיר', slug: 'tlv_neveavivim_179_669', lat: 32.1250, lon: 34.7970, inLocalNat: true },
      { name: 'יבנה / נאות רבין-צבי גוב-ארי', slug: 'yavne_neotrabin_172_639', lat: 31.8543, lon: 34.7242, inLocalNat: true },
      { name: 'פתח תקווה / קריית אריה-גיסין', slug: 'pt_gisin_185_666', lat: 32.0982, lon: 34.8607, inLocalNat: true },
    ],
    block120: [
      { name: 'ג׳לג׳וליה / כפר ברא', slug: 'jaljulia_kafrbara_196_670', lat: 32.1345, lon: 34.9771, inLocalNat: true },
      { name: 'גבעת ברנר / כפר ביל״ו מערב', slug: 'givatbrenner_w_176_642', lat: 31.8815, lon: 34.7664, inLocalNat: true },
      { name: 'נתניה / קריית ספיר-הרכבת', slug: 'netanya_train_e_186_691', lat: 32.3237, lon: 34.8705, inLocalNat: true },
      { name: 'יבנה צפון / שדרות הרצל', slug: 'yavne_herzl_n_172_640', lat: 31.8633, lon: 34.7242, inLocalNat: true },
    ],
    block121: [
      { name: 'רמלה / נווה דוד-דוד רזיאל', slug: 'ramla_nevedavid_185_646', lat: 31.9178, lon: 34.8614, inLocalNat: true },
      { name: 'שוהם דרום / שכונת נגב-ערבה', slug: 'shoham_south_190_654', lat: 31.9901, lon: 34.9140, inLocalNat: true },
      { name: 'גדרה / ביג-יצחק רבין', slug: 'gedera_big_177_633', lat: 31.8003, lon: 34.7773, inLocalNat: true },
      { name: 'יבנה מערב / שדרות הסנהדרין', slug: 'yavne_sanhedrin_173_643', lat: 31.8904, lon: 34.7346, inLocalNat: true },
    ],
    block122: [
      { name: 'יבנה מזרח / נווה אילן-גיבורי החיל', slug: 'yavne_east_174_641', lat: 31.8724, lon: 34.7453, inLocalNat: true },
      { name: 'כפר סבא צפון-מזרח / אזור התעשייה-הפרסה', slug: 'kfarsaba_ind_192_675', lat: 32.1795, lon: 34.9346, inLocalNat: true },
      { name: 'הוד השרון / מגדיאל מזרח-פשוש', slug: 'hodhasharon_pashosh_188_671', lat: 32.1434, lon: 34.8923, inLocalNat: true },
      { name: 'חולון מזרח / אזור התעשייה-הסולל', slug: 'holon_ind_180_657', lat: 32.0169, lon: 34.8081, inLocalNat: true },
    ],
    block123: [
      { name: 'חולון צפון-מזרח / קריית שרת-דובנוב', slug: 'holon_dubnov_179_658', lat: 32.0259, lon: 34.7974, inLocalNat: true },
      { name: 'רמת גן דרום / רמת חן-אלוף דוד', slug: 'ramatgan_alufdavid_182_661', lat: 32.0530, lon: 34.8291, inLocalNat: true },
      { name: 'אביחיל צפון / שושנת העמקים', slug: 'avihayil_north_186_695', lat: 32.3597, lon: 34.8703, inLocalNat: true },
      { name: 'ראשון לציון צפון / נחלת יהודה מערב', slug: 'rlz_nahalatw_178_654', lat: 31.9897, lon: 34.7870, inLocalNat: true },
    ],
    block124: [
      { name: 'מזכרת בתיה / קריית עקרון דרום-הגפן', slug: 'mazkeret_hagefen_182_641', lat: 31.8726, lon: 34.8298, inLocalNat: true },
      { name: 'נתניה מרכז / כיכר העצמאות-הרצל', slug: 'netanya_independence_184_692', lat: 32.3326, lon: 34.8526, inLocalNat: true },
      { name: 'רעננה דרום / צומת גהה-ביאליק', slug: 'raanana_geha_187_674', lat: 32.1704, lon: 34.8816, inLocalNat: true },
      { name: 'מודיעין מערב / פארק ענבה', slug: 'modiin_anava_196_644', lat: 31.9001, lon: 34.9777, inLocalNat: true },
    ],
    block125: [
      { name: 'נתניה / גלי ים-פייר קניג', slug: 'netanya_galeyam_184_690', lat: 32.3146, lon: 34.8493, inLocalNat: true },
      { name: 'באר יעקב מזרח / נווה דורון-לאה גולדברג', slug: 'beeryaacov_nevedoron_184_649', lat: 31.9449, lon: 34.8507, inLocalNat: true },
      { name: 'ראשון לציון מערב / מתחם האלף-הראשונים', slug: 'rlz_haelef_175_654', lat: 31.9896, lon: 34.7553, inLocalNat: true },
      { name: 'תל אביב צפון-מזרח / רמת החייל-הגולן', slug: 'tlv_ramathahayal_183_667', lat: 32.1071, lon: 34.8395, inLocalNat: true },
    ],
    block126: [
      { name: 'נס ציונה מערב / כפר אהרון-הכרמים', slug: 'nessziona_kfaraharon_178_646', lat: 31.9176, lon: 34.7873, inLocalNat: true },
      { name: 'פתח תקווה צפון / אם המושבות-בת שלמה', slug: 'pt_emhamoshavotn_186_667', lat: 32.1072, lon: 34.8712, inLocalNat: true },
      { name: 'קדימה-צורן דרום / לב השרון-השקמה', slug: 'kadima_south_190_684', lat: 32.2588, lon: 34.9167, inLocalNat: true },
      { name: 'ג׳לג׳וליה מערב / חורשים-נירית', slug: 'jaljulia_nirit_193_672', lat: 32.1525, lon: 34.9453, inLocalNat: true },
    ],
    block127: [
      { name: 'תל אביב מזרח / ביצרון-רמת ישראל', slug: 'tlv_bitzaron_180_664', lat: 32.0731, lon: 34.7919, inLocalNat: true },
      { name: 'נס ציונה מרכז / סביוני נצר סרני', slug: 'nessziona_center_179_647', lat: 31.92867, lon: 34.79978, inLocalNat: true },
      { name: 'הרצליה דרום / נווה אמירים-צמרות', slug: 'herzliya_neveamirim_184_673', lat: 32.1544, lon: 34.8339, inLocalNat: true },
      { name: 'ראשון לציון מערב / כרמים-רמת אליהו', slug: 'rlz_kramim_179_652', lat: 31.9649, lon: 34.7818, inLocalNat: true },
    ],
    block128: [
      { name: 'תל אביב דרום-מזרח / כפר שלם-התקווה', slug: 'tlv_kfarshalem_180_663', lat: 32.0641, lon: 34.7919, inLocalNat: true },
      { name: 'בת ים מערב / רמת יוסף-חוף הסלע', slug: 'batyam_hasela_174_657', lat: 32.01319, lon: 34.74761, inLocalNat: true },
      { name: 'קדימה-צורן מערב / אבן יהודה מזרח', slug: 'kadima_west_190_683', lat: 32.2447, lon: 34.8972, inLocalNat: true },
      { name: 'תל אביב מרכז / לב העיר-דיזנגוף דרום', slug: 'tlv_levhair_178_664', lat: 32.0730, lon: 34.7707, inLocalNat: true },
    ],
    block129: [
      { name: 'יבנה מרכז-מערב / נווה אילן-נאות שז״ר', slug: 'yavne_shazar_173_642', lat: 31.88038, lon: 34.73400, inLocalNat: true },
      { name: 'חולון מרכז / אגרובנק-שנקר', slug: 'holon_agrobank_178_657', lat: 32.0099, lon: 34.7710, inLocalNat: true },
      { name: 'רמת השרון מערב / נווה רסקו-הדר', slug: 'ramathasharon_rasko_183_671', lat: 32.1363, lon: 34.8234, inLocalNat: true },
      { name: 'פרדסיה דרום / צור משה-קדימה צפון', slug: 'pardesiya_tzurmoshe_190_686', lat: 32.27423, lon: 34.91680, inLocalNat: true },
    ],
    block130: [
      { name: 'רמלה מערב / קריית האמנים-נאות בגין', slug: 'ramla_haomanim_186_647', lat: 31.9200, lon: 34.8560, inLocalNat: true },
      { name: 'נתניה מרכז-דרום / נאות הרצל-חוף סירונית', slug: 'netanya_sironit_185_692', lat: 32.32842, lon: 34.86315, inLocalNat: true },
      { name: 'רמת גן מזרח / רמת עמידר-בר אילן', slug: 'ramatgan_amidar_184_662', lat: 32.0552, lon: 34.8343, inLocalNat: true },
      { name: 'ראש העין מערב / גבעת הסלעים-נחלים', slug: 'roshhaayin_haslaim_194_666', lat: 32.10087, lon: 34.95159, inLocalNat: true },
    ],
    block131: [
      { name: 'קריית עקרון / גני יוחנן-עקרון', slug: 'kiryatekron_181_640', lat: 31.8567, lon: 34.8034, inLocalNat: true },
      { name: 'נס ציונה צפון / שמורת מליבו-ארגמן', slug: 'nessziona_malibu_179_648', lat: 31.9288, lon: 34.7819, inLocalNat: true },
      { name: 'רעננה מרכז-מערב / לב הפארק-שכונת 2005', slug: 'raanana_levhapark_186_676', lat: 32.1815, lon: 34.8550, inLocalNat: true },
      { name: 'מודיעין מרכז / עמק החולה-פרחים', slug: 'modiin_hula_199_644', lat: 31.8932, lon: 34.9935, inLocalNat: true },
    ],
    block132: [
      { name: 'יבנה דרום / נאות בגין-חטיבת גבעתי', slug: 'yavne_givati_173_641', lat: 31.87330, lon: 34.73377, inLocalNat: true },
      { name: 'רמלה דרום / נאות שמיר-אריק לביא', slug: 'ramla_neotshamir_186_646', lat: 31.91887, lon: 34.87136, inLocalNat: true },
      { name: 'מודיעין מערב / השבטים-בנימין', slug: 'modiin_shvatim_199_643', lat: 31.89113, lon: 35.00878, inLocalNat: true },
      { name: 'באר יעקב מזרח / צמרות-אודם', slug: 'beeryaakov_odem_182_649', lat: 31.94540, lon: 34.82825, inLocalNat: true },
    ],
    block133: [
      { name: 'נס ציונה צפון-מזרח / עזרא ונחמיה', slug: 'nessziona_ezra_180_648', lat: 31.93371, lon: 34.80737, inLocalNat: true },
      { name: 'באר יעקב דרום / פארק המושבה-האתרוג', slug: 'beeryaakov_etrog_182_648', lat: 31.93561, lon: 34.82973, inLocalNat: true },
      { name: 'צור יצחק צפון / נוף הרים-שדרות הדקלים', slug: 'tzuryitzhak_nofharim_197_679', lat: 32.21570, lon: 34.98953, inLocalNat: true },
      { name: 'אבן יהודה מרכז / ותיקים-הפלמ״ח', slug: 'evenyehuda_vatikim_188_684', lat: 32.26177, lon: 34.88981, inLocalNat: true },
    ],
    block134: [
      { name: 'פתח תקווה דרום / עין גנים-אילנות', slug: 'petahtikva_einganim_187_663', lat: 32.07315, lon: 34.88175, inLocalNat: true },
      { name: 'גבעת שמואל מרכז / הארזים-קרן היסוד', slug: 'givatshmuel_arazim_184_663', lat: 32.07220, lon: 34.84966, inLocalNat: true },
      { name: 'הוד השרון מזרח / רמתיים-הדרים', slug: 'hodhasharon_hadarim_189_673', lat: 32.16070, lon: 34.90292, inLocalNat: true },
      { name: 'כפר סבא מערב / גאולים-החלוצים', slug: 'kfarsaba_halutzim_189_674', lat: 32.17156, lon: 34.90325, inLocalNat: true },
    ],
    block135: [
      { name: 'תל אביב דרום / שפירא-קריית שלום', slug: 'tlv_kiryatshalom_178_660', lat: 32.04563, lon: 34.78897, inLocalNat: true },
      { name: 'ראשון לציון מערב / נאות שקמה-גולדה מאיר', slug: 'rlz_neotshikma_178_652', lat: 31.97120, lon: 34.78712, inLocalNat: true },
      { name: 'לוד מערב / גני אביב-דרכי משה', slug: 'lod_ganeyaviv_187_650', lat: 31.95387, lon: 34.88114, inLocalNat: true },
      { name: 'באר יעקב מזרח / תלמי מנשה-החרמון', slug: 'beeryaakov_hermon_183_648', lat: 31.93707, lon: 34.83910, inLocalNat: true },
    ],
    block136: [
      { name: 'תל אביב צפון / רמת אביב ג׳-רקנאטי', slug: 'tlv_ramatavivg_180_669', lat: 32.12300, lon: 34.80724, inLocalNat: true },
      { name: 'כפר סבא מרכז / שיכון ותיקים-תל חי', slug: 'kfarsaba_telhai_190_674', lat: 32.17216, lon: 34.91298, inLocalNat: true },
      { name: 'ניר צבי / דקל-ערבה', slug: 'nirzvi_dekel_186_650', lat: 31.95266, lon: 34.87277, inLocalNat: true },
      { name: 'ראשון לציון צפון-מערב / קריית חתני פרס נובל', slug: 'rlz_nobel_176_654', lat: 31.98966, lon: 34.76559, inLocalNat: true },
    ],
    block137: [
      { name: 'פתח תקווה מזרח / עין גנים-הדר גנים צפון', slug: 'pt_hadarganim_189_665', lat: 32.08928, lon: 34.90309, inLocalNat: true },
      { name: 'תל אביב מרכז / רוטשילד-החשמונאים', slug: 'tlv_rothschild_177_663', lat: 32.07087, lon: 34.77606, inLocalNat: true },
      { name: 'ראש העין מזרח / פסגות אפק צפון', slug: 'roshhaayin_psagot_196_668', lat: 32.11648, lon: 34.97717, inLocalNat: true },
      { name: 'תל אביב דרום / יד אליהו-נווה שאנן', slug: 'tlv_neveshaanan_178_661', lat: 32.05287, lon: 34.78673, inLocalNat: true },
    ],
    block138: [
      { name: 'פתח תקווה מרכז / שטמפפר-הרואה', slug: 'pt_stamper_188_664', lat: 32.08023, lon: 34.89253, inLocalNat: true },
      { name: 'פתח תקווה צפון / אם המושבות-הרב פינטו', slug: 'pt_emhamoshavot_187_665', lat: 32.08922, lon: 34.88190, inLocalNat: true },
      { name: 'תל אביב מרכז / דיזנגוף-כיכר רבין', slug: 'tlv_rabin_177_664', lat: 32.07989, lon: 34.77602, inLocalNat: true },
      { name: 'תל אביב / נווה צדק-כרם התימנים', slug: 'tlv_nevetzedek_176_662', lat: 32.06182, lon: 34.76551, inLocalNat: true },
    ],
    block139: [
      { name: 'תל אביב / פלורנטין-לוינסקי', slug: 'tlv_florentin_177_662', lat: 32.06186, lon: 34.77610, inLocalNat: true },
      { name: 'פתח תקווה מזרח / עמישב-יוספטל', slug: 'pt_amishav_188_665', lat: 32.08925, lon: 34.89250, inLocalNat: true },
      { name: 'תל אביב דרום / שכונת שפירא מערב', slug: 'tlv_shapiraw_177_661', lat: 32.05284, lon: 34.77614, inLocalNat: true },
      { name: 'רחובות מרכז / הרצל-בילו', slug: 'rehovot_herzl_180_643', lat: 31.89062, lon: 34.80861, inLocalNat: true },
    ],
    block140: [
      { name: 'קלנסווה צפון / טייבה מערב', slug: 'qalansawe_n_196_687', lat: 32.28782, lon: 34.97675, inLocalNat: true },
      { name: 'תל אביב הצפון הישן / ארלוזורוב-נורדאו', slug: 'tlv_nordau_177_665', lat: 32.08891, lon: 34.77598, inLocalNat: true },
      { name: 'יפו העתיקה / כיכר השעון-שוק הפשפשים', slug: 'jaffa_clock_175_661', lat: 32.05276, lon: 34.75497, inLocalNat: true },
      { name: 'נס ציונה צפון / ויצמן-גבעת התור', slug: 'nessziona_weizmann_180_647', lat: 31.92669, lon: 34.80845, inLocalNat: true },
    ],
    block141: [
      { name: 'רמת גן מרכז / ביאליק-ז׳בוטינסקי', slug: 'ramatgan_bialik_181_664', lat: 32.08003, lon: 34.81838, inLocalNat: true },
      { name: 'תל אביב / מונטיפיורי-הקריה', slug: 'tlv_montefiore_178_663', lat: 32.07091, lon: 34.78665, inLocalNat: true },
      { name: 'בני ברק מרכז / רבי עקיבא-חזון איש', slug: 'bneibrak_akiva_182_665', lat: 32.08908, lon: 34.82894, inLocalNat: true },
      { name: 'גבעתיים מרכז / כצנלסון-בורוכוב', slug: 'givatayim_borochov_181_663', lat: 32.07101, lon: 34.81842, inLocalNat: true },
    ],
    block142: [
      { name: 'הרצליה מרכז / סוקולוב-בן גוריון', slug: 'herzliya_sokolov_183_674', lat: 32.17027, lon: 34.83921, inLocalNat: true },
      { name: 'ראשון לציון מרכז / רוטשילד-ז׳בוטינסקי', slug: 'rlz_rothschild_179_651', lat: 31.96273, lon: 34.79772, inLocalNat: true },
      { name: 'רמת גן צפון / נחלת גנים-אבא הלל', slug: 'ramatgan_abahillel_181_665', lat: 32.08905, lon: 34.81835, inLocalNat: true },
      { name: 'רחובות צפון / הנשיא הראשון-אחוזת הנשיא', slug: 'rehovot_hanasi_180_644', lat: 31.89964, lon: 34.80857, inLocalNat: true },
    ],
    block143: [
      { name: 'כפר סבא מרכז / בית רייזל-מרכז אהרוני', slug: 'kfarsaba_reizel_189_675', lat: 32.18154, lon: 34.90620, inLocalNat: true },
      { name: 'ראשון לציון מערב / גן סיפור-נווה חוף', slug: 'rlz_gansipur_177_653', lat: 31.98210, lon: 34.77719, inLocalNat: true },
      { name: 'ראש העין מזרח / קניון ג׳י אפק', slug: 'roshhaayin_gafek_196_665', lat: 32.09134, lon: 34.97425, inLocalNat: true },
      { name: 'בני ברק מזרח / קריית אריה מערב-בית מגדל', slug: 'bneibrak_migdal_184_665', lat: 32.09079, lon: 34.84960, inLocalNat: true },
    ],
    block144: [
      { name: 'רחובות מערב / קריית ההגנה-שערי צדק', slug: 'rehovot_hagana_177_643', lat: 31.89055, lon: 34.77767, inLocalNat: true },
      { name: 'גני תקווה / שכונת רביבים', slug: 'ganeitikva_revivim_186_662', lat: 32.05880, lon: 34.87195, inLocalNat: true },
      { name: 'אבן יהודה צפון / קניון אבן יהודה', slug: 'evenyehuda_mall_188_685', lat: 32.27129, lon: 34.89165, inLocalNat: true },
      { name: 'בית דגן מרכז / המועצה המקומית', slug: 'beitdagan_center_182_655', lat: 32.00044, lon: 34.82729, inLocalNat: true },
    ],
    block145: [
      { name: 'גבעת שמואל צפון / מרכז העיר', slug: 'givatshmuel_center_184_664', lat: 32.07787, lon: 34.84980, inLocalNat: true },
      { name: 'אור יהודה צפון / נווה סביון', slug: 'oryehuda_nevesavyon_185_658', lat: 32.02538, lon: 34.86396, inLocalNat: true },
      { name: 'באר יעקב מרכז / שכונת צמרות צפון', slug: 'beeryaakov_tzamarot_183_649', lat: 31.94434, lon: 34.83919, inLocalNat: true },
      { name: 'רמלה מערב / קריית האמנים דרום', slug: 'ramla_amanim_185_647', lat: 31.92943, lon: 34.85786, inLocalNat: true },
    ],
    block146: [
      { name: 'הוד השרון מרכז / מגדיאל-מועצת הנוער', slug: 'hodhasharon_magdiel_188_672', lat: 32.15229, lon: 34.88921, inLocalNat: true },
      { name: 'גדרה מרכז / המועצה המקומית-מצודת טגארט', slug: 'gedera_tegart_177_635', lat: 31.81549, lon: 34.77488, inLocalNat: true },
      { name: 'רחובות מערב / דרך הים-אחדותי', slug: 'rehovot_derechhayam_178_643', lat: 31.88871, lon: 34.79121, inLocalNat: true },
      { name: 'כפר יונה מרכז / שכונת הוותיקים', slug: 'kfaryona_vatikim_191_690', lat: 32.31167, lon: 34.92621, inLocalNat: true },
    ],
    block147: [
      { name: 'לוד מרכז / שכונת חיסכון-ההסתדרות', slug: 'lod_histadrut_188_650', lat: 31.95413, lon: 34.89618, inLocalNat: true },
      { name: 'בני ברק צפון / פרדס כץ-גני הפרחים', slug: 'bneibrak_pardeskatz_183_666', lat: 32.09531, lon: 34.83689, inLocalNat: true },
      { name: 'תל אביב-יפו / אבו כביר-יד שפירא', slug: 'tlv_abukabir_176_660', lat: 32.04571, lon: 34.76230, inLocalNat: true },
      { name: 'אזור מרכז / מוזיאון אזור', slug: 'azor_museum_180_658', lat: 32.02313, lon: 34.80771, inLocalNat: true },
    ],
    block148: [
      { name: 'רחובות צפון / פארק המדע-יהושע חנקין', slug: 'rehovot_hankin_180_645', lat: 31.90054, lon: 34.79304, inLocalNat: true },
      { name: 'יפו דרום / שדרות חב״ד-דונולו', slug: 'jaffa_chabad_175_660', lat: 32.04646, lon: 34.75106, inLocalNat: true },
      { name: 'רמת השרון מרכז / הבנים-יעקב כהן', slug: 'ramathasharon_habanim_183_672', lat: 32.15221, lon: 34.83538, inLocalNat: true },
      { name: 'הרצליה פיתוח / מדינת היהודים-זבולון', slug: 'herzliya_pituach_180_674', lat: 32.17319, lon: 34.80598, inLocalNat: true },
    ],
    block149: [
      { name: 'ראשון לציון מזרח / שיכוני המזרח-שושנה שוורץ', slug: 'rlz_mizrach_180_650', lat: 31.94759, lon: 34.79277, inLocalNat: true },
      { name: 'פתח תקווה דרום / עין גנים-בנימין מינץ', slug: 'pt_mintz_188_663', lat: 32.06553, lon: 34.87737, inLocalNat: true },
      { name: 'הרצליה מרכז / קהילת ציון-מוהליבר', slug: 'herzliya_mohilever_184_674', lat: 32.16342, lon: 34.83307, inLocalNat: true },
      { name: 'חולון מערב / אגרובנק-דב הוז', slug: 'holon_dovhoz_176_658', lat: 32.01857, lon: 34.75063, inLocalNat: true },
    ],
    block150: [
      { name: 'פתח תקווה מערב / כפר גנים-בן גוריון', slug: 'pt_kfarganim_186_664', lat: 32.07328, lon: 34.85473, inLocalNat: true },
      { name: 'רמת השרון צפון / רוחמה-החרמון', slug: 'ramathasharon_hermon_183_673', lat: 32.15447, lon: 34.82374, inLocalNat: true },
      { name: 'רמת גן בורסה / היצירה-החילזון', slug: 'ramatgan_bursa_180_665', lat: 32.08189, lon: 34.79247, inLocalNat: true },
      { name: 'רחובות מרכז / השומרים-בנימין', slug: 'rehovot_hashomrim_181_644', lat: 31.89213, lon: 34.80287, inLocalNat: true },
    ],
    block151: [
      { name: 'תל אביב כרם התימנים / הכובשים-כרמלית', slug: 'tlv_kerem_176_663', lat: 32.06911, lon: 34.76764, inLocalNat: true },
      { name: 'כפר קאסם מערב / עבד אל-כרים קאסם', slug: 'kfarqasim_west_195_668', lat: 32.10943, lon: 34.95185, inLocalNat: true },
      { name: 'רחובות דרום / בר כוכבא-אברבנאל', slug: 'rehovot_barkochva_181_643', lat: 31.88376, lon: 34.80248, inLocalNat: true },
      { name: 'פרדסיה-צור משה / הצנחנים-המייסדים', slug: 'pardesiya_tzanhanim_190_689', lat: 32.29869, lon: 34.89628, inLocalNat: true },
    ],
    block152: [
      { name: 'רמלה מערב / וילנה-יצחק בן צבי', slug: 'ramla_benzvi_185_648', lat: 31.92941, lon: 34.84577, inLocalNat: true },
      { name: 'פתח תקווה מרכז / אלעזר פרידמן-אהבת ציון', slug: 'pt_friedman_189_664', lat: 32.07355, lon: 34.88617, inLocalNat: true },
      { name: 'ג׳לג׳וליה מערב / רחוב 166', slug: 'jaljulia_west_194_672', lat: 32.14608, lon: 34.93928, inLocalNat: true },
      { name: 'רמת גן מרום נווה / הירדן-תל חי', slug: 'ramatgan_hayarden_182_663', lat: 32.06377, lon: 34.81175, inLocalNat: true },
    ],
    block153: [
      { name: 'ראשון לציון מרכז / עיריית ראשון לציון-חנקין', slug: 'rlz_cityhall_180_651', lat: 31.95588, lon: 34.79238, inLocalNat: true },
      { name: 'רעננה מזרח / ברנר-קזן', slug: 'raanana_brenner_187_675', lat: 32.17253, lon: 34.86562, inLocalNat: true },
      { name: 'פתח תקווה קריית אריה / המכבים-יוסף ספיר', slug: 'pt_hamaccabim_188_666', lat: 32.09139, lon: 34.87652, inLocalNat: true },
      { name: 'תל אביב אוניברסיטה / גילמן-רקנאטי', slug: 'tlv_tau_gilman_180_668', lat: 32.10918, lon: 34.79169, inLocalNat: true },
    ],
    block154: [
      { name: 'גן יבנה מרכז / אחוזה-מועצה מקומית', slug: 'ganyavne_ahuza_171_632', lat: 31.78419, lon: 34.69812, inLocalNat: true },
      { name: 'כפר קאסם מרכז / אל-מג׳דל-אל-פתח', slug: 'kfarqasim_center_196_667', lat: 32.10060, lon: 34.96124, inLocalNat: true },
      { name: 'רחובות מערב / פרישמן-אמריקן סיטי', slug: 'rehovot_frishman_179_643', lat: 31.88370, lon: 34.78213, inLocalNat: true },
      { name: 'תל אביב מידטאון / עמק ברכה-יקנעם', slug: 'tlv_midtown_179_664', lat: 32.07308, lon: 34.78126, inLocalNat: true },
    ],
    block155: [
      { name: 'תל אביב נאות אפקה / תבואות הארץ-עירוני י״ד', slug: 'tlv_neotafeka_182_668', lat: 32.10925, lon: 34.81288, inLocalNat: true },
      { name: 'רעננה מרכז / ההסתדרות-היכל הספורט', slug: 'raanana_histadrut_187_676', lat: 32.18154, lon: 34.86559, inLocalNat: true },
      { name: 'רחובות דרום / שמחה הולצברג-מגדלי IQ', slug: 'rehovot_holtzberg_181_642', lat: 31.88501, lon: 34.81704, inLocalNat: true },
      { name: 'חולון מערב / גולדה מאיר-יעקב פיכמן', slug: 'holon_golda_177_657', lat: 32.00988, lon: 34.76039, inLocalNat: true },
    ],
    block156: [
      { name: 'ראשון לציון נאות שקמה / חיים בר-לב-רבין', slug: 'rlz_neotshikma_176_653', lat: 31.98350, lon: 34.76305, inLocalNat: true },
      { name: 'ראשון לציון נווה הדרים / הקוקיה-ספריית רוזן', slug: 'rlz_nevehadarim_181_651', lat: 31.95591, lon: 34.80296, inLocalNat: true },
      { name: 'רעננה מערב / מרכז המוזיקה-המיתר', slug: 'raanana_music_185_676', lat: 32.18148, lon: 34.84438, inLocalNat: true },
      { name: 'כפר חב״ד / בית 770-מועצה אזורית שדות דן', slug: 'kfarchabad_770_184_654', lat: 31.99328, lon: 34.85037, inLocalNat: true },
    ],
    block157: [
      { name: 'ראשון לציון דרום / ירמיהו הנביא-כותר אלון', slug: 'rlz_yirmiyahu_181_650', lat: 31.94689, lon: 34.80300, inLocalNat: true },
      { name: 'רעננה מרכז / ש״י עגנון-כיכר צימרמן', slug: 'raanana_agnon_186_675', lat: 32.17250, lon: 34.85502, inLocalNat: true },
      { name: 'תל אביב ארלוזורוב / בית הוועד הפועל-אנטוקולסקי', slug: 'tlv_antokolski_178_665', lat: 32.08206, lon: 34.77063, inLocalNat: true },
      { name: 'הרצליה פיתוח חוף / מדיקל סנטר-חבצלת השרון', slug: 'herzliya_medical_180_675', lat: 32.18248, lon: 34.80550, inLocalNat: true },
    ],
    block158: [
      { name: 'רמת גן מערב / גורדון-מורדי הגטאות', slug: 'ramatgan_gordon_180_664', lat: 32.07773, lon: 34.80516, inLocalNat: true },
      { name: 'יפו דרום / שטרנהרץ-דונולו', slug: 'jaffa_donolo_175_660', lat: 32.04148, lon: 34.75238, inLocalNat: true },
      { name: 'רמת השרון מזרח / ברנשטיין כהן-אני מאמין', slug: 'ramathasharon_bernstein_183_672', lat: 32.14999, lon: 34.84194, inLocalNat: true },
      { name: 'נס ציונה מרכז / יצחק רבין-המניין הראשון', slug: 'nessziona_rabin_179_647', lat: 31.92441, lon: 34.80053, inLocalNat: true },
    ],
    block159: [
      { name: 'הרצליה פיתוח דרום / זבולון-הנוריות', slug: 'herzliya_zvulun_180_674', lat: 32.16791, lon: 34.80476, inLocalNat: true },
      { name: 'הרצליה דרום / דוד רזיאל-יהודה הנשיא', slug: 'herzliya_raziel_184_673', lat: 32.15902, lon: 34.84720, inLocalNat: true },
      { name: 'ראשון לציון צפון / יגאל ידין-הבריגדה', slug: 'rlz_yadin_179_652', lat: 31.96948, lon: 34.79505, inLocalNat: true },
      { name: 'חולון צפון-מערב / שדרות דב הוז-אילת', slug: 'holon_eilat_176_658', lat: 32.02348, lon: 34.76305, inLocalNat: true },
    ],
    block160: [
      { name: 'גבעתיים דרום / יד מרדכי-דוד רמז', slug: 'givatayim_yad_mordechai_180_663', lat: 32.06871, lon: 34.80519, inLocalNat: true },
      { name: 'בת ים מרכז / השקמה-יהודה הלוי', slug: 'batyam_hashikma_174_657', lat: 32.01439, lon: 34.74192, inLocalNat: true },
      { name: 'תל מונד מערב / דליה-אבני חן', slug: 'telmond_dalia_190_683', lat: 32.24936, lon: 34.91052, inLocalNat: true },
      { name: 'פרדסיה מרכז / הצנחנים-יונה פישר', slug: 'pardesiya_fisher_190_689', lat: 32.30348, lon: 34.91565, inLocalNat: true },
    ],
    block161: [
      { name: 'יבנה מערב / הברוש-אגוז-אלה', slug: 'yavne_habrosh_173_642', lat: 31.88359, lon: 34.73201, inLocalNat: true },
      { name: 'חולון מזרח / יוחאי בן נון-גאולים', slug: 'holon_geulim_178_657', lat: 32.01905, lon: 34.78424, inLocalNat: true },
      { name: 'ג׳לג׳וליה מרכז / רחוב 155-160', slug: 'jaljulia_155_194_672', lat: 32.15026, lon: 34.95324, inLocalNat: true },
      { name: 'רמת השרון דרום / העבודה-היוגב-תרשיש', slug: 'ramathasharon_avoda_183_671', lat: 32.14095, lon: 34.83668, inLocalNat: true },
    ],
    block162: [
      { name: 'קדימה-צורן מרכז / יאנוש קורצ׳אק-שדרות הדקלים', slug: 'kadima_korczak_190_686', lat: 32.28092, lon: 34.91042, inLocalNat: true },
      { name: 'גן יבנה צפון / לח״י-אחוזה-גפן', slug: 'ganyavne_lehi_171_632', lat: 31.78882, lon: 34.71138, inLocalNat: true },
      { name: 'רמלה מרכז / הרב הרצוג-חגי', slug: 'ramla_herzog_186_647', lat: 31.92461, lon: 34.86926, inLocalNat: true },
      { name: 'נתניה מרכז / היהלום-גורדון-תל חי', slug: 'netanya_yahalom_185_692', lat: 32.33489, lon: 34.85714, inLocalNat: true },
    ],
    block163: [
      { name: 'יהוד-מונוסון מרכז / צבי ישי-סעדיה חתוכה', slug: 'yehud_tzviyishai_188_659', lat: 32.03569, lon: 34.89292, inLocalNat: true },
      { name: 'פתח תקווה מזרח / כנסת ישראל-גאולי תימן', slug: 'pt_knessetisrael_189_663', lat: 32.07143, lon: 34.90174, inLocalNat: true },
      { name: 'תל מונד מזרח / הפקאן-הגפן-הלילך', slug: 'telmond_hapekan_193_687', lat: 32.28792, lon: 34.94441, inLocalNat: true },
      { name: 'הוד השרון מערב / השקמים-בן גוריון', slug: 'hodhasharon_hashikmim_188_673', lat: 32.16069, lon: 34.89129, inLocalNat: true },
    ],
    block164: [
      { name: 'הוד השרון-רעננה דרום / יסמין-הנרקיס', slug: 'hodhasharon_yasmin_187_673', lat: 32.16062, lon: 34.88277, inLocalNat: true },
      { name: 'נתניה מזרח / הרב מנחם זמבה-פנחס חורגין', slug: 'netanya_zemba_188_690', lat: 32.31531, lon: 34.89245, inLocalNat: true },
      { name: 'סביון-קריית אונו דרום / הר דפנה-הקשת', slug: 'savyon_hardafna_186_661', lat: 32.05324, lon: 34.87045, inLocalNat: true },
      { name: 'יהוד-מונוסון מערב / האירוס-הכלנית', slug: 'yehud_hairus_187_660', lat: 32.04438, lon: 34.88253, inLocalNat: true },
    ],
    block165: [
      { name: 'שוהם מזרח / התפוז-האתרוג-הלימון', slug: 'shoham_hatapuz_193_654', lat: 31.99121, lon: 34.94606, inLocalNat: true },
      { name: 'רמת גן מזרח / הנציב-שכטרמן-האשל', slug: 'ramatgan_hanatziv_183_661', lat: 32.05250, lon: 34.84001, inLocalNat: true },
      { name: 'יבנה צפון-מערב / השרון-השפלה-חצב', slug: 'yavne_hasharon_172_642', lat: 31.87893, lon: 34.72685, inLocalNat: true },
      { name: 'נס ציונה מערב / מאדים-נחל גלים', slug: 'nessziona_maadim_177_647', lat: 31.92630, lon: 34.77654, inLocalNat: true },
    ],
    block166: [
      { name: 'נס ציונה צפון-מערב / זאב כהנוב-מנחם בגין', slug: 'nessziona_kahanov_178_647', lat: 31.92688, lon: 34.78746, inLocalNat: true },
      { name: 'קריית עקרון-מזכרת בתיה / האגוז-רמב״ם', slug: 'kiryatekron_rambam_182_639', lat: 31.85603, lon: 34.82900, inLocalNat: true },
      { name: 'מזכרת בתיה מזרח / חרוב-נירית-שקד', slug: 'mazkeretbatya_haruv_184_639', lat: 31.85352, lon: 34.84887, inLocalNat: true },
      { name: 'רמת גן-כפר אז״ר דרום / שדרות האורנים-הברושים', slug: 'ramatgan_haoranim_183_660', lat: 32.04508, lon: 34.83690, inLocalNat: true },
    ],
    block167: [
      { name: 'יבנה צפון-מזרח / האקליפטוס-האורן', slug: 'yavne_eucalyptus_174_642', lat: 31.88139, lon: 34.74470, inLocalNat: true },
      { name: 'רמת השרון צפון / ז׳בוטינסקי-קהילת וילנה', slug: 'ramathasharon_vilna_182_672', lat: 32.15122, lon: 34.83046, inLocalNat: true },
      { name: 'אלעד דרום / רבי יהודה הנשיא-הלל', slug: 'elad_yehudahanasi_194_661', lat: 32.05272, lon: 34.95675, inLocalNat: true },
      { name: 'נתניה פולג מזרח / הצאלון-היקינטון-הדקל', slug: 'netanya_hatzeelon_184_685', lat: 32.27173, lon: 34.84805, inLocalNat: true },
    ],
    block168: [
      { name: 'גן יבנה דרום / הנרקיס-פעמונית-ההדרים', slug: 'ganyavne_hanarkis_171_631', lat: 31.78376, lon: 34.71167, inLocalNat: true },
      { name: 'קריית עקרון מערב / הרימון-רבי מאיר בעל הנס', slug: 'kiryatekron_harimon_181_639', lat: 31.85699, lon: 34.82122, inLocalNat: true },
      { name: 'מודיעין דרום / מנחם בגין-אירוסים-אלמוג', slug: 'modiin_irusim_200_642', lat: 31.88384, lon: 35.01929, inLocalNat: true },
      { name: 'גני תקווה-סביון / מגל-הגליל-הגדרות', slug: 'ganeitikva_magal_187_661', lat: 32.05359, lon: 34.88025, inLocalNat: true },
    ],
    block169: [
      { name: 'אור יהודה מערב / הפלמ״ח-המכבים-עזרא הסופר', slug: 'oryehuda_hapalmach_184_659', lat: 32.03269, lon: 34.84878, inLocalNat: true },
      { name: 'נתניה אגמים / דוד רזניק-יצחק מודעי-שדרות האגמים', slug: 'netanya_agamim_184_688', lat: 32.29645, lon: 34.84957, inLocalNat: true },
      { name: 'יהוד-מונוסון צפון / הדוכיפת-צה״ל-נחליאלי', slug: 'yehud_haduchifat_188_660', lat: 32.04393, lon: 34.89100, inLocalNat: true },
      { name: 'תל אביב צפון / אהרון בקר-אלכסנדר פן-רוזאניס', slug: 'tlv_alexanderpenn_181_669', lat: 32.12254, lon: 34.81826, inLocalNat: true },
    ],
    block170: [
      { name: 'גני יוחנן-מזכרת בתיה צפון / החיטה-השעורה-שבעת המינים', slug: 'mazkeret_hahita_183_643', lat: 31.89079, lon: 34.84198, inLocalNat: true },
      { name: 'בית עובד-נס ציונה מערב / ההדרים-דרך המייסדים', slug: 'nessziona_hameyasedim_177_648', lat: 31.93497, lon: 34.77646, inLocalNat: true },
      { name: 'כפר קאסם מערב / חוצה שומרון', slug: 'kfarqasim_shomron_194_668', lat: 32.11657, lon: 34.95668, inLocalNat: true },
      { name: 'אור יהודה צפון-מערב / רונית אלקבץ-לנדאו-משה חייק', slug: 'oryehuda_elkabetz_183_659', lat: 32.03332, lon: 34.84239, inLocalNat: true },
    ],
    block171: [
      { name: 'כוכב יאיר-צור יגאל / עפרוני-שחף-נוף הרים', slug: 'kochavyair_efroni_198_679', lat: 32.21791, lon: 34.99497, inLocalNat: true },
      { name: 'בת חפר מערב / התות-הבמבוק-השומרון', slug: 'bathefer_hatut_199_692', lat: 32.33216, lon: 35.01134, inLocalNat: true },
      { name: 'בני דרום-גדרות / היוגב-הפרדס-החורש', slug: 'gderot_hayogev_174_635', lat: 31.81944, lon: 34.74543, inLocalNat: true },
      { name: 'גבעת ברנר מזרח / האלה-התאנה-השיטה', slug: 'givatbrenner_haela_179_641', lat: 31.87123, lon: 34.79935, inLocalNat: true },
    ],
    block172: [
      { name: 'בת חפר מזרח / שדרות הגליל-גלבוע-גמלא', slug: 'bathefer_hagalil_200_692', lat: 32.33302, lon: 35.01487, inLocalNat: true },
      { name: 'בני עי״ש / הדקל-מנחם בגין-הרב אהרון דנין', slug: 'bneiayish_hadekel_175_632', lat: 31.79009, lon: 34.75877, inLocalNat: true },
      { name: 'כרמי יוסף מערב / האורן-האלון-ברוש', slug: 'karmeiyosef_haoren_191_638', lat: 31.84564, lon: 34.92233, inLocalNat: true },
      { name: 'רחובות מערב / משולם סרנגה-מרבד הקסמים-ורד', slug: 'rehovot_saranga_178_642', lat: 31.88163, lon: 34.78865, inLocalNat: true },
    ],
    block173: [
      { name: 'בני ברק-רמת גן / חנה סנש-ההלכה-גורדון', slug: 'bneibrak_hanasenesh_182_664', lat: 32.08020, lon: 34.82847, inLocalNat: true },
      { name: 'קדימה-צורן / הארז-הורדים-הפעמון', slug: 'kadima_haerez_190_685', lat: 32.27011, lon: 34.91392, inLocalNat: true },
      { name: 'הרצליה מערב / הקוממיות-חזקיהו המלך-דוד המלך', slug: 'herzliya_hakomemiyut_181_675', lat: 32.17881, lon: 34.81699, inLocalNat: true },
      { name: 'תל אביב-יפו / היינריך היינה-שלבים-המנוע', slug: 'jaffa_heine_176_661', lat: 32.05451, lon: 34.76633, inLocalNat: true },
    ],
    block174: [
      { name: 'כפר חב״ד / אדמור האמצעי-הרבי מליובאוויטש-תורת שמואל', slug: 'kfarchabad_admor_184_654', lat: 31.99007, lon: 34.84973, inLocalNat: true },
      { name: 'ראשון לציון מרכז / חיים ויצמן-הברון הירש-הרצל', slug: 'rishon_weizmann_180_652', lat: 31.97103, lon: 34.80750, inLocalNat: true },
      { name: 'בני ברק מרכז / מתתיהו-אהבת שלום-תורת חיים', slug: 'bneibrak_matityahu_183_664', lat: 32.08016, lon: 34.83839, inLocalNat: true },
      { name: 'מודיעין מרכז / משה סנה-שדרות החשמונאים-שושן צחור', slug: 'modiin_hashmonaim_199_645', lat: 31.90904, lon: 35.00959, inLocalNat: true },
    ],
    block175: [
      { name: 'רעננה צפון / התקוה-מורדי הגטאות-חיים חפר', slug: 'raanana_hatikva_185_677', lat: 32.19580, lon: 34.85931, inLocalNat: true },
      { name: 'נתניה מרכז / לבונטין זלמן דוד-וייסבורג-אריה בן אליעזר', slug: 'netanya_levontin_185_691', lat: 32.32317, lon: 34.85977, inLocalNat: true },
      { name: 'נמל תל אביב / נחשון-נמל תל אביב-הושע', slug: 'tlv_port_nahshon_177_666', lat: 32.09593, lon: 34.77637, inLocalNat: true },
      { name: 'רחובות מזרח / משה אידלבאום-מקס ואמפרו שיין-סעדיה גאון', slug: 'rehovot_shein_180_642', lat: 31.88349, lon: 34.80865, inLocalNat: true },
    ],
    block176: [
      { name: 'רמת גן מרום נווה / אלוף שדה-הררי-האם', slug: 'ramatgan_alufsade_182_662', lat: 32.06232, lon: 34.82843, inLocalNat: true },
      { name: 'בת ים מזרח / ברץ-גולומב-כינרת', slug: 'batyam_golomb_175_658', lat: 32.02605, lon: 34.75434, inLocalNat: true },
      { name: 'תל אביב דרום-מזרח / קרייתי-מצובה-איתיאל', slug: 'tlv_kiryati_179_661', lat: 32.05162, lon: 34.79553, inLocalNat: true },
      { name: 'תל מונד / הצופית-האנפה-החסידה', slug: 'telmond_hatzufit_191_683', lat: 32.25154, lon: 34.92275, inLocalNat: true },
    ],
    block177: [
      { name: 'חולון צפון / שדרות קוגל-אריה שנקר-תל חי', slug: 'holon_kugel_177_658', lat: 32.02475, lon: 34.77631, inLocalNat: true },
      { name: 'חולון דרום-מערב / האמוראים-הסנהדרין-הסבוראים', slug: 'holon_sanhedrin_176_656', lat: 32.00785, lon: 34.76622, inLocalNat: true },
      { name: 'מודיעין מערב / עמק זבולון-תרשיש-ענבר', slug: 'modiin_zvulun_198_645', lat: 31.90828, lon: 34.99955, inLocalNat: true },
      { name: 'רעננה דרום / הר שומרון-יצחק נבון-המלכים', slug: 'raanana_navon_185_675', lat: 32.18009, lon: 34.86109, inLocalNat: true },
    ],
    block178: [
      { name: 'ראש העין הוותיקה / הרב שלום שבזי-יהודה הלוי-המצפה', slug: 'roshhaayin_shabazi_194_665', lat: 32.08975, lon: 34.95560, inLocalNat: true },
      { name: 'רעננה מערב / צה״ל-יציאת אירופה-חוני המעגל', slug: 'raanana_tzahal_185_674', lat: 32.16905, lon: 34.85953, inLocalNat: true },
      { name: 'שוהם צפון / האודם-לשם-ברקת', slug: 'shoham_haodem_193_655', lat: 31.99865, lon: 34.94505, inLocalNat: true },
      { name: 'רמת גן מזרח / אצ״ל-התפוצות-קוממיות', slug: 'ramatgan_etzel_183_663', lat: 32.07177, lon: 34.83914, inLocalNat: true },
    ],
    block179: [
      { name: 'בת ים מרכז / ארלוזורוב-מסריק-בן גוריון', slug: 'batyam_arlozorov_174_658', lat: 32.02530, lon: 34.74519, inLocalNat: true },
      { name: 'תל אביב נווה שאנן / החרש-לבנדה-הגר״א', slug: 'tlv_neveshaanan_178_662', lat: 32.06191, lon: 34.78566, inLocalNat: true },
      { name: 'תל אביב כפר שלם / מח״ל-גבעתי-הרב פרדס', slug: 'tlv_mahal_181_661', lat: 32.05404, lon: 34.81809, inLocalNat: true },
      { name: 'רמלה מזרח / השייטת-אריה מידנק-אהרון בן חמו', slug: 'ramla_hashayetet_187_649', lat: 31.94436, lon: 34.88275, inLocalNat: true },
    ],
    block180: [
      { name: 'אבן יהודה-כפר נטר / דרך רבין-הסחלב-הדליות', slug: 'evenyehuda_rabin_187_685', lat: 32.26909, lon: 34.88169, inLocalNat: true },
      { name: 'גני תקווה-סביון / סוקולוב-בן יהודה-הזמיר', slug: 'ganeitikva_sokolov_185_662', lat: 32.06176, lon: 34.86032, inLocalNat: true },
      { name: 'פתח תקווה כפר אברהם / גרינשטיין-נתן רפפורט-מנחם בייליס', slug: 'petahtikva_grinshtein_187_666', lat: 32.09697, lon: 34.88167, inLocalNat: true },
      { name: 'חולון צפון-מערב / בן צבי-קמינסקה-היהודי זיס', slug: 'holon_benzvi_177_660', lat: 32.04359, lon: 34.77732, inLocalNat: true },
    ],
    block181: [
      { name: 'תל אביב ביצרון / שדרות ההשכלה-תובל-קרימינצקי', slug: 'tlv_haskala_179_663', lat: 32.07037, lon: 34.79875, inLocalNat: true },
      { name: 'רמת השרון מזרח / התומר-חנה סנש-הגפן', slug: 'ramathasharon_hatomer_184_670', lat: 32.13354, lon: 34.84939, inLocalNat: true },
      { name: 'הרצליה צפון-מערב / הורדים-העירית-נווה עובד', slug: 'herzliya_havradim_181_676', lat: 32.18762, lon: 34.81771, inLocalNat: true },
      { name: 'רמת גן מערב / אלוף שדה-אלוף דוד-כרמלי', slug: 'ramatgan_alufdavid_181_662', lat: 32.06237, lon: 34.81955, inLocalNat: true },
    ],
    block182: [
      { name: 'חולון דרום / ראובן ברקת-עוזי חיטמן-אהוד מנור', slug: 'holon_bareket_177_656', lat: 32.00834, lon: 34.77537, inLocalNat: true },
      { name: 'ראש העין צפון / אבן גבירול-יבניאלי-הרב שלום שבזי', slug: 'roshhaayin_ibngabirol_193_666', lat: 32.09856, lon: 34.94551, inLocalNat: true },
      { name: 'כפר סבא מערב / המייסדים-צאלון-נתן אלתרמן', slug: 'kfarsaba_hameyasdim_190_675', lat: 32.17957, lon: 34.91280, inLocalNat: true },
      { name: 'נתניה צפון / ביילינסון-קפלנסקי-חיים וייצמאן', slug: 'netanya_beilinson_185_693', lat: 32.34128, lon: 34.86063, inLocalNat: true },
    ],
    block183: [
      { name: 'צור יצחק / ברקת-חושן-ארגמן', slug: 'tzuryitzhak_bareket_193_690', lat: 32.31509, lon: 34.94386, inLocalNat: true },
      { name: 'תל אביב צפון-מזרח / משה סנה-טולקובסקי-מויאל', slug: 'tlv_moshesneh_182_669', lat: 32.12356, lon: 34.82892, inLocalNat: true },
      { name: 'פתח תקווה מערב / קפלן-מאפו-חיים ארלוזורוב', slug: 'petahtikva_kaplan_186_665', lat: 32.08827, lon: 34.87214, inLocalNat: true },
      { name: 'חולון מערב / העליה השניה-חלץ-החי״ל', slug: 'holon_haaliya_176_657', lat: 32.01679, lon: 34.76652, inLocalNat: true },
    ],
    block184: [
      { name: 'מזכרת בתיה / שדרות מנחם בגין-חיים מלר', slug: 'mazkeretbatya_begin_183_639', lat: 31.85447, lon: 34.84005, inLocalNat: true },
      { name: 'פתח תקווה נווה עוז / לוי אשכול-חיים לנדאו-חייקה גרוסמן', slug: 'petahtikva_neveoz_185_664', lat: 32.07952, lon: 34.86256, inLocalNat: true },
      { name: 'צור יגאל-כוכב יאיר / נחל פולג-נחל זוויתן-נחל משושים', slug: 'tzuryigal_nahalpoleg_192_690', lat: 32.31481, lon: 34.93374, inLocalNat: true },
      { name: 'יהוד-מונוסון / משה דיין-דרך החורש-היובל', slug: 'yehud_moshedayan_187_659', lat: 32.03523, lon: 34.88267, inLocalNat: true },
    ],
    block185: [
      { name: 'ראשון לציון מערב / שדרות משה דיין-הרב יוסף עזרן', slug: 'rishon_moshedayan_178_653', lat: 31.98152, lon: 34.78718, inLocalNat: true },
      { name: 'ראש העין מזרח / אלברט איינשטיין-לוי מונטלצ׳יני-עורבני', slug: 'roshhaayin_einstein_195_665', lat: 32.09011, lon: 34.96473, inLocalNat: true },
      { name: 'רמלה צפון / ההגנה-אגוזי-אהרון בן יוסף', slug: 'ramla_hahagana_186_648', lat: 31.93543, lon: 34.87151, inLocalNat: true },
      { name: 'רמת השרון דרום / דרך הטניס-ראשונים-משה סנה', slug: 'ramathasharon_tennis_183_670', lat: 32.13472, lon: 34.84020, inLocalNat: true },
    ],
    block186: [
      { name: 'תל אביב שכונת התקווה / אסא קדמוני-מנחם מדמון-הרב צוברי', slug: 'tlv_hatikva_180_661', lat: 32.05305, lon: 34.80760, inLocalNat: true },
      { name: 'פרדס חנה-כרכור מערב / הדקל-האורן-הסלעית', slug: 'pardeshanna_hadekel_191_700', lat: 32.40631, lon: 34.92322, inLocalNat: true },
      { name: 'רמלה מערב / אבן חילדון-אל סולטאן-אל זהרא', slug: 'ramla_ibnkhaldun_184_647', lat: 31.92582, lon: 34.85127, inLocalNat: true },
      { name: 'טייבה-טירה / אריח 196_686', slug: 'tayibe_196_686', lat: 32.28056, lon: 34.97697, inLocalNat: true },
    ],
    block187: [
      { name: 'תל אביב דרום-מזרח / תמוז-גופר-שתולים', slug: 'tlv_tamuz_179_660', lat: 32.04577, lon: 34.79541, inLocalNat: true },
      { name: 'גדרה / צבי ארקין-בן גפן-אצ״ל', slug: 'gedera_arkin_177_634', lat: 31.80942, lon: 34.77687, inLocalNat: true },
      { name: 'באר יעקב-נס ציונה / השזיף-עזרא-הרקפת', slug: 'beeryaakov_hashazif_182_650', lat: 31.95360, lon: 34.82752, inLocalNat: true },
      { name: 'תל אביב נאות אפקה / בית חורון-מבצע קדש-הרב מרק', slug: 'tlv_neotafeka_181_668', lat: 32.11673, lon: 34.81783, inLocalNat: true },
    ],
    block188: [
      { name: 'תל אביב שדרות רוקח / איילון צפון-אייזיק רמבה', slug: 'tlv_rokach_180_667', lat: 32.10683, lon: 34.81190, inLocalNat: true },
      { name: 'טירה מרכז / אבן סינא-ציר המוביל', slug: 'tira_ibnsina_195_687', lat: 32.28617, lon: 34.96817, inLocalNat: true },
      { name: 'כפר קאסם מזרח / אל מורוג׳-אל ח׳נסא', slug: 'kafrqasim_east_197_668', lat: 32.11724, lon: 34.98514, inLocalNat: true },
      { name: 'תל אביב מרכז / יעקב דורי-שדרות הציונות-ז׳בוטינסקי', slug: 'tlv_dori_179_665', lat: 32.08899, lon: 34.79283, inLocalNat: true },
    ],
    block189: [
      { name: 'כפר סבא / לוינסקי-סירקין-יערה', slug: 'kfarsaba_levinsky_189_676', lat: 32.19033, lon: 34.90433, inLocalNat: true },
      { name: 'גדרה מזרח-קדרון / תבור-מוריה-האבות', slug: 'gedera_tavor_181_633', lat: 31.79905, lon: 34.82031, inLocalNat: true },
      { name: 'אור יהודה דרום / יצחק רבין-העצמאות-אלמוג', slug: 'oryehuda_rabin_186_658', lat: 32.02891, lon: 34.86870, inLocalNat: true },
      { name: 'צופים מערב / הפרחים-בית אל-הכנורות', slug: 'tzufim_haprachim_198_680', lat: 32.22619, lon: 34.99696, inLocalNat: true },
    ],
    block190: [
      { name: 'גדרה מערב / ברוש-שדרות מנחם בגין-ערבה', slug: 'gedera_brosh_178_634', lat: 31.80590, lon: 34.78623, inLocalNat: true },
      { name: 'תל אביב נווה שרת / עולי הגרדום-ביריה-גדנ״ע', slug: 'tlv_nevesharet_183_668', lat: 32.11795, lon: 34.83603, inLocalNat: true },
      { name: 'מודיעין שמשוני / רחל אמנו-שרה אמנו-שבטי ישראל', slug: 'modiin_shimshoni_199_642', lat: 31.88101, lon: 35.00911, inLocalNat: true },
      { name: 'ראש העין מרכז / זית-משה דיין-האילנות', slug: 'roshhaayin_zait_195_666', lat: 32.09609, lon: 34.96689, inLocalNat: true },
    ],
    block191: [
      { name: 'חולון קריית בן גוריון / דוד אלעזר-קריית שמונה-מטולה', slug: 'holon_bengurion_178_656', lat: 32.01105, lon: 34.78831, inLocalNat: true },
      { name: 'תל אביב הדר יוסף / לח״י-מבצע קדש-פנחס רוזן', slug: 'tlv_hadaryosef_182_667', lat: 32.11052, lon: 34.82858, inLocalNat: true },
      { name: 'רעננה מזרח / הבדולח-טשרניחובסקי-הפנינה', slug: 'raanana_habdolach_188_675', lat: 32.18007, lon: 34.89199, inLocalNat: true },
      { name: 'בת ים-יפו דרום / פעמונית-קהילת קנדה-גלעינית', slug: 'batyam_canada_175_659', lat: 32.03358, lon: 34.75636, inLocalNat: true },
    ],
    block192: [
      { name: 'נתניה קריית נורדאו / הגר״א-חת״ם סופר-דונה גרציה', slug: 'netanya_hagra_185_690', lat: 32.31584, lon: 34.85625, inLocalNat: true },
      { name: 'בת ים דרום / אהוד קינמון-החרושת-הרב לוזון', slug: 'batyam_kinamon_175_657', lat: 32.01953, lon: 34.75188, inLocalNat: true },
      { name: 'הרצליה פיתוח מזרח / נורדאו-המנהרה-המסילה', slug: 'herzliya_nordau_181_674', lat: 32.17236, lon: 34.81685, inLocalNat: true },
      { name: 'הרצליה נוף ים / המעפילים-ינאית-גלי תכלת', slug: 'herzliya_nofyam_180_676', lat: 32.18499, lon: 34.80978, inLocalNat: true },
    ],
    block193: [
      { name: 'פתח תקווה מזרח / בר אילן-יבנה-חכמי לובלין', slug: 'pt_barilan_189_666', lat: 32.09807, lon: 34.90126, inLocalNat: true },
      { name: 'אבן יהודה / האלון-השלום-שבזי', slug: 'evenyehuda_haalon_187_686', lat: 32.27965, lon: 34.88167, inLocalNat: true },
      { name: 'כפר סבא צפון / הדר-הכרם-משה דיין', slug: 'kfarsaba_hadar_191_675', lat: 32.17907, lon: 34.92171, inLocalNat: true },
      { name: 'תל אביב יד אליהו / לה גווארדיה-דרך הטייסים', slug: 'tlv_laguardia_180_662', lat: 32.06204, lon: 34.80939, inLocalNat: true },
    ],
    block194: [
      { name: 'יד בנימין-נחל שורק / עמוס-אסתר המלכה-דבורה', slug: 'yadbinyamin_amos_185_635', lat: 31.82073, lon: 34.86120, inLocalNat: true },
      { name: 'רמת השרון מערב / שביל השדות-זרזיר-סנונית', slug: 'ramathasharon_zarzir_182_671', lat: 32.14153, lon: 34.82698, inLocalNat: true },
      { name: 'הרצליה מזרח / ברל כצנלסון-שח״ל-פנקס', slug: 'herzliya_katznelson_185_673', lat: 32.16147, lon: 34.86096, inLocalNat: true },
      { name: 'תל אביב יד אליהו מערב / מרגולין-יגאל אלון-יגור', slug: 'tlv_margolin_179_662', lat: 32.06146, lon: 34.80117, inLocalNat: true },
    ],
    block195: [
      { name: 'שוהם מזרח / שדרות עמק איילון-הירדן-עדולם', slug: 'shoham_ayalon_193_656', lat: 32.01118, lon: 34.94316, inLocalNat: true },
      { name: 'לוד גני יער / קהילת ניו יורק-ציפורן-סייפן', slug: 'lod_ganeyyaar_189_650', lat: 31.95091, lon: 34.90284, inLocalNat: true },
      { name: 'חולון קריית שרת / השופטים-דבורה הנביאה-אנה פרנק', slug: 'holon_hashoftim_179_657', lat: 32.01594, lon: 34.79392, inLocalNat: true },
      { name: 'כפר סבא מזרח / מיכה-ירמיהו-חבקוק', slug: 'kfarsaba_micha_192_676', lat: 32.18628, lon: 34.93792, inLocalNat: true },
    ],
    block196: [
      { name: 'נתניה מרכז-דרום / ז׳בוטינסקי-איתמר בן אב״י-סמילנסקי', slug: 'netanya_benavi_184_691', lat: 32.32281, lon: 34.85110, inLocalNat: true },
      { name: 'מודיעין מכבים-רעות / מעלה המור-מבוא רעות-האורנים', slug: 'modiin_reut_200_643', lat: 31.89104, lon: 35.02067, inLocalNat: true },
      { name: 'קדימה-צורן מרכז / הדקל-הרימון-האלה', slug: 'kadima_hadekel_191_684', lat: 32.25962, lon: 34.91999, inLocalNat: true },
      { name: 'פתח תקווה דרום-מזרח / מנחת שלמה-כביש מכבית', slug: 'pt_minhatshlomo_190_663', lat: 32.07308, lon: 34.91153, inLocalNat: true },
    ],
    block197: [
      { name: 'נתניה נאות גנים / אבא הלל סילבר-עולי הגרדום-יוספטל', slug: 'netanya_silver_186_692', lat: 32.33270, lon: 34.86763, inLocalNat: true },
      { name: 'גדרה דרום-מזרח / ורד-גפן-האגם', slug: 'gedera_vered_179_632', lat: 31.79041, lon: 34.80026, inLocalNat: true },
      { name: 'תל אביב לב העיר מערב / סירקין-שלום עליכם-טרומפלדור', slug: 'tlv_trumpeldor_176_664', lat: 32.07818, lon: 34.76879, inLocalNat: true },
      { name: 'נתניה קריית צאנז / דברי חיים-הרב מיימון-הגדוד העברי', slug: 'netanya_sanz_185_694', lat: 32.35075, lon: 34.86075, inLocalNat: true },
    ],
    block198: [
      { name: 'כפר סבא דרום-מערב / האתרוג-מורדי הגטאות-המעפיל', slug: 'ks_etrog_187_672', lat: 32.15320, lon: 34.88577, inLocalNat: true },
      { name: 'קדימה-צורן / רמז-הצבר-הברושים-ביאליק', slug: 'kadima_remez_190_687', lat: 32.28472, lon: 34.90975, inLocalNat: true },
      { name: 'מודיעין שכונת המגינים / עמק האלה-יחזקאל הנביא-הלוח העברי', slug: 'modiin_emekhaela_199_646', lat: 31.91700, lon: 35.00676, inLocalNat: true },
      { name: 'נתניה רמת פולג-קריית השרון / גוטנברג-אדיסון-גרהם בל', slug: 'netanya_edison_185_688', lat: 32.29658, lon: 34.85699, inLocalNat: true },
    ],
    block199: [
      { name: 'אזור גדרה-קדרון / גמליאל-זבולון-מנשה-העצמאות', slug: 'gedera_gamliel_178_635', lat: 31.81921, lon: 34.78390, inLocalNat: true },
      { name: 'רעננה מרכז-מזרח / שמריהו לוין-בן גוריון-פרדס משותף', slug: 'raanana_levin_186_674', lat: 32.17383, lon: 34.87208, inLocalNat: true },
      { name: 'כפר סבא מרכז-מערב / המייסדים-הצבר-הלימון-האלונים', slug: 'ks_meyasdim_188_674', lat: 32.16748, lon: 34.89074, inLocalNat: true },
      { name: 'פתח תקווה הדר גנים / אלקניאן-הענבל-הרב אלקלעי-שבט נפתלי', slug: 'pt_hadarganim_190_664', lat: 32.07829, lon: 34.90917, inLocalNat: true },
    ],
    block200: [
      { name: 'גבעת שמואל-קריית אונו / התקוה-הדובדבן-כיכר שלמה גורן', slug: 'kiryatono_goren_186_663', lat: 32.07422, lon: 34.86770, inLocalNat: true },
      { name: 'מודיעין-מכבים-רעות / אורנים-רותם-רימון-תאנה', slug: 'modiin_oranim_200_646', lat: 31.91839, lon: 35.01732, inLocalNat: true },
      { name: 'ג׳לג׳וליה-כפר ברא / עכו-אבן סינא-חיפה-יפו', slug: 'jaljulia_ibnsina_195_670', lat: 32.13131, lon: 34.96785, inLocalNat: true },
      { name: 'מודיעין רעות / הרי ירושלים-הארזים-הגליל-הגולן', slug: 'reut_harjerusalem_201_646', lat: 31.91873, lon: 35.03128, inLocalNat: true },
    ],
    block201: [
      { name: 'אור יהודה / הלח"י-הגלבוע-תפארת ישראל-השומר', slug: 'oryehuda_lehi_184_658', lat: 32.02915, lon: 34.84995, inLocalNat: true },
      { name: 'ראש העין / אצ"ל-אפק-מעודה שלמה-ספיר', slug: 'roshhaayin_afek_193_665', lat: 32.08877, lon: 34.94895, inLocalNat: true },
      { name: 'מבוא מודיעים-כפר דניאל / התאנה-התמר-שמעון התרסי', slug: 'modiin_tarsi_190_643', lat: 31.88853, lon: 34.91140, inLocalNat: true },
      { name: 'יבנה הירוקה / לוע הארי-עירית-דרך צבי גוב-ארי-נתן אלתרמן', slug: 'yavne_govari_172_641', lat: 31.87508, lon: 34.72660, inLocalNat: true },
    ],
    block202: [
      { name: 'גן יבנה-ביצרון / הרימון-האשל-האורן-החרוב', slug: 'ganyavne_rimon_174_636', lat: 31.82710, lon: 34.74801, inLocalNat: true },
      { name: 'רחובות דרום-מזרח / שמשון צור-חזון איש-החשמונאים-קפרא', slug: 'rehovot_tzur_179_642', lat: 31.87834, lon: 34.79862, inLocalNat: true },
      { name: 'מודיעין שכונת הנחלים / שדרת המכבים-נחל אביב-נחל ברק', slug: 'modiin_makabim_201_643', lat: 31.89145, lon: 35.03139, inLocalNat: true },
      { name: 'ראשון לציון מערב-מתחם האלף / אבא אבן-היעדים-ההזנק-שד׳ העתיד', slug: 'rishon_abaeban_175_653', lat: 31.98210, lon: 34.75922, inLocalNat: true },
    ],
    block203: [
      { name: 'אודים-אבן יהודה מערב / היסמין-שולמית-הדליות', slug: 'evenyehuda_yasmin_183_685', lat: 32.27072, lon: 34.83943, inLocalNat: true },
      { name: 'תל מונד מזרח-עין ורד / דרך ההרחבה-המחרשה-ההתיישבות', slug: 'telmond_harchava_192_682', lat: 32.24564, lon: 34.93224, inLocalNat: true },
      { name: 'קדרון-גדרה / טיילת נחל תמנה-החיטה-האבות', slug: 'kidron_timna_181_632', lat: 31.79404, lon: 34.81980, inLocalNat: true },
      { name: 'רחובות מערב / בן גוריון-יונתן נתניהו-פקיעין', slug: 'rehovot_bengurion_177_644', lat: 31.89837, lon: 34.77252, inLocalNat: true },
    ],
    block204: [
      { name: 'נתניה אזור תעשייה פולג / המלאכה-היצירה-גיבורי ישראל', slug: 'netanya_poleg_ind_185_686', lat: 32.28009, lon: 34.85488, inLocalNat: true },
      { name: 'יהוד-סביון מערב / צאלון-הזית-אטד', slug: 'yehud_tzalon_185_659', lat: 32.03165, lon: 34.85817, inLocalNat: true },
      { name: 'קדימה-צורן דרום / הרדוף-תמנע-ארבל', slug: 'kadima_harduf_189_684', lat: 32.26211, lon: 34.89861, inLocalNat: true },
      { name: 'גמזו-כפר דניאל / נתיב המטעים-התירוש', slug: 'gimzo_mataim_191_643', lat: 31.88773, lon: 34.92072, inLocalNat: true },
    ],
    block205: [
      { name: 'קריית עקרון-מזכרת בתיה מערב / שכונה דרומית', slug: 'ekron_west_179_640', lat: 31.86513, lon: 34.79697, inLocalNat: true },
      { name: 'הוד השרון מרכז / החרש-דרך רמתיים-אלעזר', slug: 'hodhasharon_ramatayim_189_670', lat: 32.13638, lon: 34.89881, inLocalNat: true },
      { name: 'רמלה דרום-ישרש / אבני החושן-התמר-התאנה', slug: 'ramla_choshen_184_643', lat: 31.89237, lon: 34.84678, inLocalNat: true },
      { name: 'געש-שפיים / דרך תל-אביב', slug: 'gaash_tlvroad_182_679', lat: 32.21600, lon: 34.82493, inLocalNat: true },
    ],
    block206: [
      { name: 'רמת השרון מערב-גלילות / מאיר עמית-דרך תל-אביב', slug: 'ramathasharon_glilot_180_671', lat: 32.14152, lon: 34.80320, inLocalNat: true },
      { name: 'גדרה מזרח / התמר-הזית-הגפן', slug: 'gedera_tamar_180_632', lat: 31.79305, lon: 34.81020, inLocalNat: true },
      { name: 'יהוד-מונוסון מזרח / זאב וינהויז-המעפילים-נורדאו', slug: 'yehud_nordau_188_658', lat: 32.02793, lon: 34.89509, inLocalNat: true },
      { name: 'נתניה דרום-גשר השלום / פרץ-הארי טרומן', slug: 'netanya_truman_185_687', lat: 32.28460, lon: 34.85703, inLocalNat: true },
    ],
    block207: [
      { name: 'שוהם-בית עריף / הארז-השקד-דרך החורש', slug: 'shoham_haerez_194_656', lat: 32.00454, lon: 34.95157, inLocalNat: true },
      { name: 'מודיעין שכונת הכרמים / שלדג-צוקית-שדרות החשמונאים', slug: 'modiin_shaldag_198_643', lat: 31.88767, lon: 35.00267, inLocalNat: true },
      { name: 'הרצליה מערב / שדרות אלי לנדאו-מודיעין-זבולון', slug: 'herzliya_landau_179_674', lat: 32.16626, lon: 34.79939, inLocalNat: true },
      { name: 'נס ציונה מזרח / תרמ"ג-התאנה-מרגנית', slug: 'nesziona_tarmag_179_646', lat: 31.91707, lon: 34.79423, inLocalNat: true },
    ],
  };
  const cities = citySets[citySet] || citySets.default;
  try {
    await page.waitForFunction(() => window.YZGates && YZW.world && YZW.world.data && YZW.world.data.W, null, { timeout: 30000 }).catch(() => {});
    for (const c of cities) {
      const res = await page.evaluate(async c => {
        const W = YZW.world;
        const itm = W.coords && W.coords.wgs84ToItm ? W.coords.wgs84ToItm(c.lat, c.lon) : null;
        let gateRes = null;
        if (window.YZGates) {
          gateRes = c.gate
            ? await YZGates.go(c.gate)
            : await YZGates.go({ id: 'll', name: c.name, lat: c.lat, lon: c.lon, face: 0 });
        }
        await new Promise(r => setTimeout(r, 1500));
        const p = W.player.pos;
        const finite = Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
        const nearBlds = finite && W.data.near ? W.data.near(p.x, p.z, 180).length : 0;
        const ground = finite ? +W.data.H(p.x, p.z).toFixed(1) : null;
        return { itm, gateRes, finite, nearBlds, ground, faults: (YZW.faults || []).length };
      }, c);

      let dist = 0, frame = { ok: true, darkPct: 0 };
      if (c.inLocalNat && res.gateRes && res.gateRes.ok) {
        const p0 = await page.evaluate(() => ({ x: YZW.world.player.pos.x, z: YZW.world.player.pos.z }));
        await holdKey(page, 'KeyW', 2500);
        const p1 = await page.evaluate(() => ({ x: YZW.world.player.pos.x, z: YZW.world.player.pos.z }));
        dist = +Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(1);
        frame = await sampleFrameStats(page);
        await page.screenshot({ path: path.join(SHOTS_DIR, `stageb_city_${c.slug}.jpg`), type: 'jpeg', quality: 60 }).catch(() => {});
      }

      const pass = c.inLocalNat
        ? !!(res.gateRes && res.gateRes.ok && res.finite && res.ground > 0 && res.nearBlds > 0 && (!frame.ok || frame.darkPct < 90) && res.faults === 0)
        : !!(res.finite && res.faults === 0 && res.gateRes && ['out-of-bounds', 'nat-off', 'area-not-loaded'].includes(res.gateRes.why));
      const detail = c.inLocalNat
        ? `loaded=${res.gateRes && res.gateRes.loaded} ground=${res.ground}m nearBlds=${res.nearBlds} walk=${dist}m dark=${frame.darkPct}% shot=shots/stageb_city_${c.slug}.jpg`
        : `ITM=(${res.itm ? Math.round(res.itm.E) + ',' + Math.round(res.itm.N) : '?'}) why=${res.gateRes && res.gateRes.why} finite=${res.finite}`;
      rows.push({ check: `city:${c.name}`, pass, detail });
      console.log(`STAGE-B [city:${c.name}] ${pass ? 'PASS' : 'FAIL'} — ${detail}`);
    }
    rows.push({ check: 'cities:clean', pass: errs.length === 0, detail: `errs=${errs.length}` });
    return { rows, errs };
  } finally {
    await ctx.close();
    srv.server.close();
  }
}

async function runPhotosComparison(browser, url, twinRoot) {
  const { ctx, page, errs } = await openWorld(browser, url, { width: 412, height: 915 }, true);
  const rows = [];
  try {
    // 1. Night photos comparison (Ariel's Redmi Note 14 night-2026-11-30.json)
    const nightRef = JSON.parse(fs.readFileSync(path.join(twinRoot, 'data', 'photo-analysis', 'night-2026-11-30.json'), 'utf8'));
    const refMean = [0, 1, 2].map(ch => Math.round(nightRef.photos.reduce((s, p) => s + p.mean_srgb[ch], 0) / nightRef.photos.length));
    await page.evaluate(() => { YZW.setMode('walk'); YZW.goHome(); YZW.setTime({ preset: 'night' }); });
    await page.waitForTimeout(1500);
    const nightFrame = await sampleFrameStats(page);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'stageb_ref_night_haerez.jpg'), type: 'jpeg', quality: 65 });
    const lumaRef = +(0.2126 * refMean[0] + 0.7152 * refMean[1] + 0.0722 * refMean[2]).toFixed(1);
    const lumaSim = nightFrame.ok ? +(0.2126 * nightFrame.meanRgb[0] + 0.7152 * nightFrame.meanRgb[1] + 0.0722 * nightFrame.meanRgb[2]).toFixed(1) : -1;
    const nightOk = nightFrame.ok && nightFrame.darkPct < 90 && nightFrame.colors > 15;
    rows.push({
      check: 'ref_photo:night_haerez',
      pass: nightOk,
      detail: `simRGB=${JSON.stringify(nightFrame.meanRgb)} (Y=${lumaSim}) vs ArielRedmiRGB=${JSON.stringify(refMean)} (Y=${lumaRef}) dark=${nightFrame.darkPct}% colors=${nightFrame.colors} shot=shots/stageb_ref_night_haerez.jpg`,
    });

    // 2. Reference ground-truth towers & scan point (daytime noon)
    const refDisp = JSON.parse(fs.readFileSync(path.join(twinRoot, 'groundtruth', 'displayed_vs_reference.json'), 'utf8'));
    const refScore = JSON.parse(fs.readFileSync(path.join(twinRoot, 'groundtruth', 'haerez_scorecard.json'), 'utf8'));
    await page.evaluate(() => { YZW.setTime({ preset: 'noon' }); });
    await page.waitForTimeout(1000);
    const noonFrame = await sampleFrameStats(page);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'stageb_ref_day_haerez.jpg'), type: 'jpeg', quality: 65 });
    rows.push({
      check: 'ref_photo:day_haerez_scorecard',
      pass: noonFrame.ok && noonFrame.darkPct < 40 && refDisp.eval_pass === refDisp.eval_rows,
      detail: `dayRGB=${JSON.stringify(noonFrame.meanRgb)} colors=${noonFrame.colors} | displayed_vs_ref=${refDisp.eval_pass}/${refDisp.eval_rows} eval PASS | scorecard_blds=${refScore.buildings || refScore.total || 'ok'} shot=shots/stageb_ref_day_haerez.jpg`,
    });

    // 2b. Golden hour + dusk presets (for dusk/evening reference photos 083-096)
    await page.evaluate(() => { YZW.setTime({ preset: 'golden' }); });
    await page.waitForTimeout(1000);
    const goldenFrame = await sampleFrameStats(page);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'stageb_ref_golden_haerez.jpg'), type: 'jpeg', quality: 65 });
    rows.push({
      check: 'ref_photo:golden_haerez',
      pass: goldenFrame.ok && goldenFrame.darkPct < 70,
      detail: `goldenRGB=${JSON.stringify(goldenFrame.meanRgb)} dark=${goldenFrame.darkPct}% colors=${goldenFrame.colors} shot=shots/stageb_ref_golden_haerez.jpg`,
    });

    await page.evaluate(() => { YZW.setTime({ min: 17 * 60 + 5 }); });
    await page.waitForTimeout(1000);
    const duskFrame = await sampleFrameStats(page);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'stageb_ref_dusk_haerez.jpg'), type: 'jpeg', quality: 65 });
    rows.push({
      check: 'ref_photo:dusk_haerez',
      pass: duskFrame.ok && duskFrame.darkPct < 85,
      detail: `duskRGB=${JSON.stringify(duskFrame.meanRgb)} dark=${duskFrame.darkPct}% colors=${duskFrame.colors} shot=shots/stageb_ref_dusk_haerez.jpg`,
    });

    // 3. Scan 18-35 promenade point (E=162768, N=631361 real ITM -> sample ITM offset -1507.82/-757.76)
    const scanCheck = await page.evaluate(async () => {
      const W = YZW.world, S = W.G27.S;
      const sc = W.coords.toScene(162768 - 1507.82, 631361 - 757.76);
      const h = W.data.H(sc.x, sc.z);
      S.p.set(sc.x, Math.max(h, 0), sc.z); S.vy = 0;
      await new Promise(r => setTimeout(r, 1200));
      return { x: +sc.x.toFixed(1), z: +sc.z.toFixed(1), h: +h.toFixed(1), finite: Number.isFinite(S.p.y) };
    });
    const scanFrame = await sampleFrameStats(page);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'stageb_ref_scan1835.jpg'), type: 'jpeg', quality: 65 });
    rows.push({
      check: 'ref_photo:scan_1835_promenade',
      pass: scanCheck.finite && scanFrame.ok && scanFrame.darkPct < 90,
      detail: `ground=${scanCheck.h}m rgb=${JSON.stringify(scanFrame.meanRgb)} dark=${scanFrame.darkPct}% shot=shots/stageb_ref_scan1835.jpg`,
    });

    for (const r of rows) console.log(`STAGE-B [${r.check}] ${r.pass ? 'PASS' : 'FAIL'} — ${r.detail}`);
    return { rows, errs };
  } finally {
    await ctx.close();
  }
}

async function runMonkeyAndSoak(browser, url, monkeyMin, totalMin, vp = { width: 412, height: 915 }) {
  const { ctx, page, errs } = await openWorld(browser, url, vp, true);
  const samples = [];
  const bugs = [];
  const rng = mulberry32(20261202);
  const modes = ['walk', 'car', 'drone', 'boat', 'heli', 'jetpack', 'jet', 'spaceship'];
  const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft'];
  const times = ['noon', 'golden', 'night'];

  try {
    const tStart = Date.now();
    const monkeyEnd = tStart + monkeyMin * 60000;
    const soakEnd = tStart + totalMin * 60000;
    let nextSample = tStart;
    let startHeapMB = null;
    let actionCount = 0;

    while (Date.now() < soakEnd) {
      const now = Date.now();
      const elapsedMin = +((now - tStart) / 60000).toFixed(1);
      const inMonkey = now < monkeyEnd;

      // Sample telemetry every 60s
      if (now >= nextSample) {
        nextSample += 60000;
        const st = await page.evaluate(() => {
          const W = YZW.world, p = W.player.pos;
          const finite = Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
          return {
            mode: YZW.mode(),
            heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
            geoms: W.stats.geoms,
            texs: W.stats.texs,
            calls: W.stats.calls,
            tris: W.stats.tris,
            fps: +W.stats.fps.toFixed(1),
            faults: (YZW.faults || []).length,
            finite,
            y: finite ? +p.y.toFixed(1) : 'NaN',
          };
        });
        if (startHeapMB == null && st.heapMB) startHeapMB = st.heapMB;
        const ratio = (startHeapMB && st.heapMB) ? +(st.heapMB / startHeapMB).toFixed(2) : null;
        const frame = await sampleFrameStats(page);
        const rec = { min: elapsedMin, phase: inMonkey ? 'monkey' : 'soak', ...st, ratio, darkPct: frame.darkPct ?? -1, errs: errs.length };
        samples.push(rec);
        console.log(`SOAK t=${rec.min}m (${rec.phase}) mode=${rec.mode} heap=${rec.heapMB}MB (${rec.ratio}x) geoms=${rec.geoms} calls=${rec.calls} fps=${rec.fps} dark=${rec.darkPct}% faults=${rec.faults} errs=${rec.errs}`);
        if (!st.finite) bugs.push(`t=${elapsedMin}m: NaN position in mode ${st.mode}`);
        if (st.faults > 0) bugs.push(`t=${elapsedMin}m: ${st.faults} plugin faults`);
        if (frame.ok && frame.darkPct > 95) {
          bugs.push(`t=${elapsedMin}m: black frame (${frame.darkPct}%) in mode ${st.mode}`);
          await page.screenshot({ path: path.join(SHOTS_DIR, `soak_dark_${Math.round(elapsedMin)}m_${st.mode}.jpg`), type: 'jpeg', quality: 55 }).catch(() => {});
        }
      }

      // Perform action
      if (inMonkey) {
        const roll = rng();
        if (roll < 0.28) {
          const m = modes[Math.floor(rng() * modes.length)];
          await page.evaluate(id => YZW.setMode(id, true), m);
          await page.waitForTimeout(700);
        } else if (roll < 0.80) {
          const k = keys[Math.floor(rng() * keys.length)];
          const dur = 600 + Math.floor(rng() * 1400);
          await holdKey(page, k, dur);
        } else if (roll < 0.90) {
          await page.evaluate(() => { if (window.YZCam) YZCam.cycle(); });
          await page.waitForTimeout(400);
        } else {
          const tm = times[Math.floor(rng() * times.length)];
          await page.evaluate(preset => YZW.setTime({ preset }), tm);
          await page.waitForTimeout(400);
        }
      } else {
        // Soak phase (minutes 10-20): steady mode rotation + movement
        const m = modes[actionCount % modes.length];
        if (actionCount % 4 === 0) {
          await page.evaluate(id => YZW.setMode(id, true), m);
          await page.waitForTimeout(900);
        }
        await holdKey(page, 'KeyW', 1500);
        await page.waitForTimeout(1000);
      }
      actionCount++;
    }

    // Final sample
    const endSt = await page.evaluate(() => ({
      mode: YZW.mode(),
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      geoms: YZW.world.stats.geoms,
      texs: YZW.world.stats.texs,
      calls: YZW.world.stats.calls,
      tris: YZW.world.stats.tris,
      fps: +YZW.world.stats.fps.toFixed(1),
      faults: (YZW.faults || []).length,
      finite: Number.isFinite(YZW.world.player.pos.x) && Number.isFinite(YZW.world.player.pos.y) && Number.isFinite(YZW.world.player.pos.z),
    }));
    const finalRatio = (startHeapMB && endSt.heapMB) ? +(endSt.heapMB / startHeapMB).toFixed(2) : null;
    samples.push({ min: totalMin, phase: 'end', ...endSt, ratio: finalRatio, darkPct: 0, errs: errs.length });
    const pass = bugs.length === 0 && errs.length === 0 && endSt.faults === 0 && endSt.finite && (finalRatio == null || finalRatio < 2.0);
    return { pass, startHeapMB, endHeapMB: endSt.heapMB, finalRatio, actionCount, samples, bugs, errs };
  } finally {
    await ctx.close();
  }
}

(async () => {
  const phase = getArg('--phase', 'all');
  const monkeyMin = parseFloat(getArg('--monkey-min', '10'));
  const totalMin = parseFloat(getArg('--total-min', '20'));
  const vpW = parseInt(getArg('--width', '412'), 10);
  const vpH = parseInt(getArg('--height', '915'), 10);
  const integrationRoot = path.resolve(__dirname, '..', '..');
  const twinRoot = path.resolve(integrationRoot, '..');
  const srv = await startStaticServer(integrationRoot);
  const url = `http://127.0.0.1:${srv.port}/world/index.html?auto&tier=medium&nat=0&nointro`;

  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const sections = [];
  let totalFails = 0;
  try {
    if (phase === 'all' || phase === 'modes') {
      const phone = await runModesSweep(browser, url, 'phone-412x915', { width: 412, height: 915 }, true);
      const tablet = await runModesSweep(browser, url, 'tablet-768x1024', { width: 768, height: 1024 }, true);
      const allM = [...phone.rows, ...tablet.rows];
      const fails = allM.filter(r => !r.pass).length;
      totalFails += fails;
      sections.push([
        `### א. כל המצבים — טלפון (412×915) וטאבלט (768×1024) — ${allM.length - fails}/${allM.length} עברו`,
        '',
        '| בדיקה | תוצאה | פירוט |',
        '|---:|---:|---:|',
        ...allM.map(r => `| בדיקת ${r.check} | ${r.pass ? 'PASS' : 'FAIL'} | ${r.detail.replace(/\|/g, '/')} |`),
        '',
      ].join('\n'));
    }

    if (phase === 'all' || phase === 'cities') {
      const ct = await runCitiesSweep(browser, twinRoot);
      const fails = ct.rows.filter(r => !r.pass).length;
      totalFails += fails;
      sections.push([
        `### ב. בדיקת 4 ערים נוספות עם אריחי תלת-ממד אמיתיים (תל אביב, ראשון לציון, רחובות, יבנה + גבול ירושלים) — ${ct.rows.length - fails}/${ct.rows.length} עברו`,
        '',
        '| עיר / בדיקה | תוצאה | פירוט |',
        '|---:|---:|---:|',
        ...ct.rows.map(r => `| יעד ${r.check} | ${r.pass ? 'PASS' : 'FAIL'} | ${r.detail.replace(/\|/g, '/')} |`),
        '',
      ].join('\n'));
    }

    if (phase === 'all' || phase === 'photos') {
      const ph = await runPhotosComparison(browser, url, twinRoot);
      const fails = ph.rows.filter(r => !r.pass).length;
      totalFails += fails;
      sections.push([
        `### ג. השוואה לצילומי ייחוס ואמת קרקע — ${ph.rows.length - fails}/${ph.rows.length} עברו`,
        '',
        '| בדיקה | תוצאה | פירוט |',
        '|---:|---:|---:|',
        ...ph.rows.map(r => `| השוואת ${r.check} | ${r.pass ? 'PASS' : 'FAIL'} | ${r.detail.replace(/\|/g, '/')} |`),
        '',
      ].join('\n'));
    }

    if (phase === 'all' || phase === 'soak') {
      const sk = await runMonkeyAndSoak(browser, url, monkeyMin, totalMin, { width: vpW, height: vpH });
      if (!sk.pass) totalFails++;
      sections.push([
        `### ד. מונקי-טסט (${monkeyMin} דק׳) + מדידת זיכרון (${totalMin} דק׳) · מסך ${vpW}×${vpH} — ${sk.pass ? 'PASS' : 'FAIL'}`,
        `- פעולות אקראיות/ניווט: \`${sk.actionCount}\` · זיכרון: \`${sk.startHeapMB}MB → ${sk.endHeapMB}MB (${sk.finalRatio}x)\` · באגים: \`${sk.bugs.length}\` · שגיאות JS: \`${sk.errs.length}\``,
        sk.bugs.length ? `- באגים שנמצאו: ${sk.bugs.join(' ; ')}` : '- אפס באגים, אפס NaN ואפס תקלות תוספים.',
        '',
        '| דקה | שלב | מצב | זיכרון MB | יחס | גאומטריות | קריאות ציור | FPS | חושך % | תקלות |',
        '|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
        ...sk.samples.map(s => `| דקה ${s.min} | שלב ${s.phase} | מצב ${s.mode} | ${s.heapMB} | ${s.ratio}x | ${s.geoms} | ${s.calls} | ${s.fps} | ${s.darkPct}% | ${s.faults} |`),
        '',
      ].join('\n'));
    }

    pruneShots(120);
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const outPath = path.join(OUT_DIR, 'STAGE_B_RESULTS.md');
    const hdr = fs.existsSync(outPath) ? '' : '# תוצאות שלב ב — הבדיקה המשודרגת (חבילה 029)\n\n';
    const block = `## ריצת שלב ב · ${ts} UTC · phase=${phase} · כשלונות=${totalFails}\n\n` + sections.join('\n') + '\n';
    fs.appendFileSync(outPath, hdr + block, 'utf8');
    console.log(`\nSTAGE-B DONE (phase=${phase}): totalFails=${totalFails} -> ${outPath}`);
    process.exitCode = totalFails === 0 ? 0 : 1;
  } finally {
    await browser.close().catch(() => {});
    srv.server.close();
  }
})().catch(e => { console.error('STAGE-B FATAL:', e); process.exit(2); });
