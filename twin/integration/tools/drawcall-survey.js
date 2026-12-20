#!/usr/bin/env node
/* drawcall-survey.js — סקר קריאות ציור וצביעה (ריצת הענן 20.12.2026, סבבים 51+).
 * מריץ את integration/world בדפדפן 360×800, ומדפיס: זמני צביעה (FCP/LCP), זמן עד startMs, חציון קריאות ציור/משולשים,
 * ופירוט לכל רשת שמצוירת (שם, שרשרת הורים עליונה, סוג, מספר חומרים, משולשים) – ממוין לפי קריאות.
 *   node twin/integration/tools/drawcall-survey.js [query] [--json out.json] [--max-calls N]
 * query ברירת מחדל: auto&nat=0&nointro&tier=low (זהה לשער התקציב ב-ci.sh). */
'use strict';
const path = require('path'), http = require('http'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.webp': 'image/webp', '.ktx2': 'application/octet-stream', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream' };
const args = process.argv.slice(2);
const q = args.find((a, i) => !a.startsWith('--') && !['--json', '--max-calls'].includes(args[i - 1])) || 'auto&nat=0&nointro&tier=low';
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const maxCalls = args.includes('--max-calls') ? +args[args.indexOf('--max-calls') + 1] : null;   // סבב 98: סף (קוד יציאה 1 מעליו)

const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(ROOT, u.endsWith('/') ? u + 'index.html' : u);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
});
srv.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${srv.address().port}/world/index.html?${q}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let rc = 0;
  try {
    const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => {
      window.__paint = {};
      try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__paint[e.name] = e.startTime; }).observe({ type: 'paint', buffered: true }); } catch (_) {}
      try { new PerformanceObserver(l => { const es = l.getEntries(); const e = es[es.length - 1]; if (e) window.__paint.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (_) {}
    });
    const t0 = Date.now();
    await p.goto(url, { timeout: 120000 });
    await p.waitForFunction(() => window.YZW && YZW.world && YZW.world.stats && YZW.world.stats.startMs, null, { timeout: 180000 });
    const wallStart = Date.now() - t0;
    await p.waitForTimeout(3500);
    const r = await p.evaluate(async () => {
      const W = YZW.world, R = W.renderer;
      const s = [];
      for (let i = 0; i < 7; i++) {
        await new Promise(res => requestAnimationFrame(() => res()));
        const ri = R.info.render; s.push({ calls: (W.stats && W.stats.calls > 0) ? W.stats.calls : ri.calls, tris: (W.stats && W.stats.tris > 0) ? W.stats.tris : ri.triangles });
      }
      const med = k => s.map(x => x[k]).sort((a, b) => a - b)[3];
      const cam = W.camera; const T = W.THREE;
      const fr = new T.Frustum(); fr.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const rows = [];
      W.scene.traverseVisible(n => {
        if (!(n.isMesh || n.isInstancedMesh || n.isPoints || n.isLine || n.isSprite)) return;
        const g = n.geometry; if (!g) return;
        let inF = true;
        if (n.frustumCulled !== false && !n.isInstancedMesh) { try { if (!g.boundingSphere) g.computeBoundingSphere(); const sp = g.boundingSphere.clone().applyMatrix4(n.matrixWorld); inF = fr.intersectsSphere(sp); } catch (_) {} }
        if (!inF) return;
        const top = []; let c = n; while (c && c !== W.scene) { top.unshift(c.name || c.type); c = c.parent; }
        const nm = Array.isArray(n.material) ? n.material.length : 1;
        const t = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
        rows.push({ path: top.slice(0, 3).join('/'), name: n.name || n.type, type: n.type, calls: nm, tris: Math.round(t * (n.isInstancedMesh ? (n.count || 0) : 1)), transparent: !!(Array.isArray(n.material) ? n.material.some(m => m.transparent) : n.material && n.material.transparent) });
      });
      const byTop = {};
      for (const x of rows) { const k = x.path.split('/').slice(0, 2).join('/'); const o = byTop[k] || (byTop[k] = { calls: 0, tris: 0, n: 0 }); o.calls += x.calls; o.tris += x.tris; o.n++; }
      return { calls: med('calls'), tris: med('tris'), peakTris: Math.max(...s.map(x => x.tris)), samples: s, startMs: W.stats.startMs, paint: window.__paint, rows: rows.sort((a, b) => b.calls - a.calls || b.tris - a.tris), byTop, mode: W.player && W.player.mode, tier: W.tier || (W.quality && W.quality.tier) };
    });
    r.wallToStartMs = wallStart; r.errors = errs; r.url = url;
    console.log(`URL ${url}`);
    console.log(`צביעה: FCP ${Math.round(r.paint['first-contentful-paint'] || -1)} ms · LCP ${Math.round(r.paint.lcp || -1)} ms · startMs ${Math.round(r.startMs)} · עד start (קיר) ${wallStart} ms`);
    console.log(`קריאות ציור (חציון 7) ${r.calls} · משולשים ${r.tris} · שיא משולשים ${r.peakTris} · מצב ${r.mode} · שגיאות JS ${errs.length}`);
    const tops = Object.entries(r.byTop).sort((a, b) => b[1].calls - a[1].calls);
    console.log('לפי קבוצה (בתוך שדה הראייה):'); for (const [k, v] of tops.slice(0, 25)) console.log(`  ${String(v.calls).padStart(4)} קריאות ${String(v.tris).padStart(8)} מש׳  ${String(v.n).padStart(3)} רשתות  ${k}`);
    if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(r, null, 1));
    if (errs.length) { console.log('FAIL שגיאות JS: ' + errs.slice(0, 3).join(' | ')); rc = 1; }
    if (Number.isFinite(maxCalls)) { const okC = r.calls <= maxCalls; console.log(`${okC ? 'ok  ' : 'FAIL'} קריאות ציור ${r.calls} ≤ ${maxCalls}`); if (!okC) rc = 1; }
  } catch (e) { console.error('נכשל:', e.message); rc = 1; }
  await b.close(); srv.close(); process.exit(rc);
});
