// smoke_world.js – בדיקת עשן לעולם בדפדפן ללא ראש: המטען מגיע ל"מוכן", אין שגיאות קונסול, ושכבות 54-data-overlays נטענו.
// node smoke_world.js [--out DIR] [--shots 1] [--zones coast,alef,industry,city]   (דורש שרת: (cd twin && python3 -m http.server 8944 --bind 127.0.0.1))
// --shots 1: צילומי לפני/אחרי של מילוי הפערים (gapfill=0 מול 1) ממבט אלכסוני מעל האריח עם הכי הרבה מילוי.
const fs = require('fs'), path = require('path');
const { PW, CHROME } = require('./lib/world_page');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; };
const OUT = opt('out', process.env.PM_OUT || path.join(__dirname, 'out')), BASE = process.env.PM_BASE || 'http://127.0.0.1:8944/integration/world/index.html';
const SAMPLE = { dE: 1507.82, dN: 757.76 };
const IGNORE = /favicon|GL Driver|ERR_FAILED|ERR_BLOCKED|net::|blockedbyclient|Failed to load resource/;

async function boot(browser, q, w = 1280, h = 720) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = [], warns = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' && !IGNORE.test(t)) errors.push('console: ' + t.slice(0, 300)); if (m.type() === 'warning' && /gapfill|photoloop/.test(t)) warns.push(t.slice(0, 200)); });
  await page.route('**/*', r => { const u = r.request().url(); if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(u) || /^(data|blob):/.test(u)) return r.continue(); return r.abort('blockedbyclient'); });
  const t0 = Date.now(); await page.goto(BASE + '?' + q);
  await page.waitForFunction(() => { const m = document.getElementById('lmsg') || [...document.querySelectorAll('*')].find(e => e.children.length === 0 && e.textContent === 'מוכן'); return m && /מוכן/.test(m.textContent); }, null, { timeout: 240000 });
  return { ctx, page, errors, warns, readyS: (Date.now() - t0) / 1000 };
}

async function main() {
  if (!PW) throw new Error('playwright not found');
  const browser = await PW.chromium.launch({ executablePath: CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const res = { base: BASE, runs: {} };
  try {
    for (const [name, q] of [['default', 'nointro'], ['gapfill_off', 'nointro&gapfill=0&photoloop=0']]) {
      const b = await boot(browser, q);
      await b.page.waitForTimeout(1500);
      const st = await b.page.evaluate(() => { const W = window.YZW && YZW.world, D = W && W.data, all = D ? [...D.tiles.values()].flatMap(t => t.blds || []) : [];
        return { overlays: window.YZ_DATA_OVERLAYS ? { fill: YZ_DATA_OVERLAYS.fill, photoloop: { ...YZ_DATA_OVERLAYS.photoloop, skipped: YZ_DATA_OVERLAYS.photoloop.skipped.length } } : null,
          tiles_loaded: D ? [...D.tiles.values()].filter(t => t.blds).length : null, buildings_loaded: all.length, fill_loaded: all.filter(b => /^(ovt|proc):/.test(b.id)).length,
          fill_src: all.filter(b => /^(ovt|proc):/.test(b.id)).reduce((m, b) => (m[b.src] = (m[b.src] || 0) + 1, m), {}), faults: window.YZW && YZW.faults ? YZW.faults.length : null,
          card: (() => { const fb = all.find(b => /^ovt:/.test(b.id)); if (!fb || !window.G27 || !G27.showCard) return null; G27.showCard(fb); const el = document.getElementById('card'), t = el ? el.innerText : '';
            const r = { id: fb.id, shows_estimated: /משוער/.test(t), shows_source_note: /מילוי פערים/.test(t), shows_overture: /Overture/.test(t) }; const x = document.getElementById('cClose'); if (x) x.click(); return r; })() }; });
      res.runs[name] = { ready_s: b.readyS, console_errors: b.errors, warnings: b.warns, ...st };
      console.log(name, JSON.stringify(res.runs[name]));
      await b.ctx.close();
    }
    if (opt('shots', '0') === '1') res.shots = await shots(browser);
  } finally { await browser.close(); }
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'smoke.json'), JSON.stringify(res, null, 1));
  const bad = Object.values(res.runs).some(r => r.console_errors.length);
  console.log(bad ? 'FAIL: console errors' : 'OK: ready, no console errors'); process.exit(bad ? 1 : 0);
}

// צילומי לפני/אחרי: מצלמת המשחק (render.js renderJob, מצב הליכה, 1.6 מ') 90 מ' מהמקום שבו המילוי הכי צפוף, מבט אליו
async function shots(browser) {
  const zlib = require('zlib'); const { renderJob } = require('./render');
  const { openWorld } = require('./lib/world_page');
  const fill = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../../world/data/gapfill/ashdod-fill-v1.json.gz'))));
  const pts = [];
  for (const [key, recs] of Object.entries(fill.tiles)) { const [tx, ty] = key.split('_').map(Number);
    for (const r of recs) { let x = tx * 1000, y = ty * 1000, cx = 0, cy = 0; const rr = r.r[0]; for (let i = 0; i < rr.length; i += 2) { x += rr[i] / 10; y += rr[i + 1] / 10; cx += x; cy += y; } pts.push([cx / (rr.length / 2), cy / (rr.length / 2)]); } }
  const cell = new Map(), spotZone = {}; for (const p of pts) { const k = Math.floor(p[0] / 120) + ',' + Math.floor(p[1] / 120); cell.set(k, (cell.get(k) || 0) + 1); }
  const spots = [...cell.entries()].sort((a, b) => b[1] - a[1]).filter((e, i, arr) => arr.findIndex(f => { const [a1, b1] = e[0].split(',').map(Number), [a2, b2] = f[0].split(',').map(Number); return Math.abs(a1 - a2) + Math.abs(b1 - b2) < 6; }) === i).slice(0, 2);
  // --zones: נקודה אחת לכל אזור מיקוד – התא הצפוף ביותר במילוי שמרכזו בתוך האזור (zones.py)
  if (opt('zones')) { const { execFileSync } = require('child_process'); const cand = [...cell.entries()].sort((a, b) => b[1] - a[1]).slice(0, 400);
    const ll = JSON.parse(execFileSync('node', ['-e', `const I=require(${JSON.stringify(path.join(__dirname, '../../world/js/itm.js'))});console.log(JSON.stringify(${JSON.stringify(cand.map(([k]) => k.split(',').map(Number)))}.map(([gx,gy])=>{const r=I.itmToWgs84(gx*120+60+${SAMPLE.dE},gy*120+60+${SAMPLE.dN});return [r.lat,r.lon,gx*120+60,gy*120+60]})))`]).toString());
    const zs = JSON.parse(execFileSync('python3', ['-I', '-c', `import sys,json;sys.path.insert(0,${JSON.stringify(__dirname)});import zones as Z;print(json.dumps([Z.zone_of(a,o,(e,n)) for a,o,e,n in json.loads(sys.stdin.read())]))`], { input: JSON.stringify(ll) }).toString());
    spots.length = 0; for (const z of opt('zones').split(',')) { const i = zs.findIndex(q => q.includes(z)); if (i >= 0) { spots.push(cand[i]); spotZone[cand[i][0]] = z; } } }
  const out = [];
  for (const [k, n] of spots) {
    const [gx, gy] = k.split(',').map(Number), E = gx * 120 + 60, N = gy * 120 + 60, camS = { E: E - 64, N: N - 64 };
    const job = { id: 'gapfill', date: '2026-06-21', time_il: '11:00', weather: { cloud: 0.1 }, pose: { itm_real: { E: camS.E + SAMPLE.dE, N: camS.N + SAMPLE.dN }, heading_true_deg: 45, pitch_deg: -6, cam_height_m: 1.6 } };
    for (const [tag, q] of [['before', 'gapfill=0'], ['after', 'gapfill=1']]) {
      const ow = await openWorld({ browser, width: 1280, height: 720, date: job.date, time: job.time_il, atReal: job.pose.itm_real, extra: q });
      try {
        await ow.page.addStyleTag({ content: 'body > *:not(#cv){visibility:hidden!important}' });
        await renderJob(ow.page, job, { cam: 'game' });
        const png = path.join(OUT, 'gapfill', `${spotZone[k] ? 'zone-' + spotZone[k] : 'spot-' + gx + '_' + gy}-${tag}.png`); fs.mkdirSync(path.dirname(png), { recursive: true }); await ow.page.screenshot({ path: png });
        out.push({ spot: k, zone: spotZone[k], fill_in_cell: n, tag, png, cam_sample: camS, errors: ow.errors }); console.log('shot', png, ow.errors.length ? ow.errors : '');
      } finally { await ow.ctx.close(); }
    }
  }
  return out;
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
