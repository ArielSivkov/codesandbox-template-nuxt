#!/usr/bin/env node
/**
 * test-budget-gate.js — בדיקת דפדפן חיה לתג הגרסה + שער תקציב 250k משולשים / 120 קריאות ציור (משימה 6 בתור)
 *
 * הרצה:
 *   node twin/integration/tools/test-budget-gate.js [url] [--max-tris 250000] [--max-calls 120] [--canary]
 *
 * בודק בדפדפן אמיתי (360×800 מובייל):
 *   1. תג הגרסה #yzw-version-badge מוצג על המסך עם קומיט אמיתי של הענף (לא c0dec4f), הפאנל נפתח ו-<meta name="w27-ver"> מתעדכן.
 *   2. מדידה חיה של renderer.info.render.triangles ו-renderer.info.render.calls לאורך 5 פריימים מיוצבים — נכשל (קוד יציאה 1) מעל 250,000 משולשים או 120 קריאות ציור.
 *   3. עם --canary: מזריק בסצנה החיה (א) רשת חורגת של 260,000 משולשים, ו-(ב) 125 רשתות נפרדות — ומוודא שהשער *נכשל* על שתיהן ושתג הגרסה מדווח אזהרת תקציב.
 */
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { loadBudgetCaps, median, evaluateBudget, formatBudgetReport } = require('./budget-gate.js');
const { STALE_PLACEHOLDER_COMMIT } = require('./version-stamp.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2'
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = decodeURIComponent(cleanUrl).replace(/^\/+/, '');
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

function loadPlaywright() {
  const candidates = [
    process.env.PW_MODULE,
    'playwright',
    '/tmp/pw/node_modules/playwright',
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright-core'
  ].filter(Boolean);
  for (const m of candidates) {
    try { return require(m); } catch (_) { /* next */ }
  }
  throw new Error('playwright לא נמצא');
}

function findChrome() {
  const list = [
    process.env.PW_CHROME,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  ].filter(Boolean);
  for (const p of list) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function parseArgs(argv) {
  const out = { url: null, maxTris: null, maxCalls: null, canary: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--canary') out.canary = true;
    else if (a === '--max-tris' && argv[i + 1]) out.maxTris = Number(argv[++i]);
    else if (a === '--max-calls' && argv[i + 1]) out.maxCalls = Number(argv[++i]);
    else if (!a.startsWith('--') && !out.url) out.url = a;
  }
  return out;
}

(async () => {
  const args = parseArgs(process.argv.slice(2));
  const caps = loadBudgetCaps();
  if (Number.isFinite(args.maxTris) && args.maxTris > 0) caps.maxTris = args.maxTris;
  if (Number.isFinite(args.maxCalls) && args.maxCalls > 0) caps.maxCalls = args.maxCalls;

  let srv = null;
  let url = args.url;
  if (!url) {
    const integrationRoot = path.resolve(__dirname, '..');
    srv = await startStaticServer(integrationRoot);
    url = `http://127.0.0.1:${srv.port}/world/index.html?auto&nat=0&nointro&tier=low`;
  }

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({
    executablePath: findChrome(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });

  let fail = 0;
  const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) fail++; };

  try {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/favicon|GL Driver|ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED/.test(m.text())) {
        errs.push(m.text().slice(0, 200));
      }
    });

    await page.goto(url, { timeout: 120000 });
    await page.waitForFunction(() => window.YZW && YZW.world.stats.startMs && document.getElementById('yzw-version-badge'), null, { timeout: 120000 });
    await page.waitForTimeout(3500);

    const probe = await page.evaluate(async () => {
      const W = YZW.world;
      const samples = [];
      // "5 פריימים מיוצבים": מחכים שהסצנה תתייצב (10 פריימים רצופים בתוך ±1% משולשים, עד 240 פריימים).
      // בטעינה יש פריים מעבר שבו אריחי הבניינים הגולמיים עדיין מלאים לפני שתוסף הבניינים מחליף אותם (נמדד: עד ~258k) —
      // הוא מדווח כמידע (warmupPeak) ולא נבלע.
      // צוות אדום 13.12: יציבות גם בקריאות ציור, ולפחות 4 שניות המתנה (אריח מתעכב יכול להיראות "יציב" באמצע הטעינה)
      let warmupPeak = 0, stableRun = 0, prevT = -1, prevC = -1, warmFrames = 0;
      const tWarm0 = performance.now();
      for (; warmFrames < 400 && (stableRun < 10 || performance.now() - tWarm0 < 4000); warmFrames++) {
        await new Promise(r => requestAnimationFrame(() => r()));
        const ri0 = W.renderer && W.renderer.info && W.renderer.info.render;
        const t0 = (W.stats && W.stats.tris > 0) ? W.stats.tris : (ri0 ? ri0.triangles : 0);
        const c0 = (W.stats && W.stats.calls > 0) ? W.stats.calls : (ri0 ? ri0.calls : 0);
        warmupPeak = Math.max(warmupPeak, t0);
        stableRun = (prevT > 0 && Math.abs(t0 - prevT) <= prevT * 0.01 && Math.abs(c0 - prevC) <= Math.max(1, prevC * 0.01)) ? stableRun + 1 : 0;
        prevT = t0; prevC = c0;
      }
      for (let i = 0; i < 5; i++) {
        await new Promise(r => requestAnimationFrame(() => r()));
        const ri = W.renderer && W.renderer.info && W.renderer.info.render;
        const calls = (W.stats && W.stats.calls > 0) ? W.stats.calls : (ri ? ri.calls : 0);
        const tris = (W.stats && W.stats.tris > 0) ? W.stats.tris : (ri ? ri.triangles : 0);
        samples.push({ calls, tris });
      }

      const badge = document.getElementById('yzw-version-badge');
      const rect = badge ? badge.getBoundingClientRect() : null;
      const badgeStyle = badge ? getComputedStyle(badge) : null;
      const vInfo = window.YZW_VersionHUD ? window.YZW_VersionHUD.getVersionInfo() : null;

      // פתיחת פאנל הגרסה לבדיקת תוכן
      if (badge) badge.click();
      await new Promise(r => setTimeout(r, 100));
      const panel = document.getElementById('yzw-version-panel');
      const panelVisible = panel ? getComputedStyle(panel).display !== 'none' : false;
      const panelText = panel ? panel.textContent : '';
      if (badge) badge.click();

      const metaVer = (document.querySelector('meta[name="w27-ver"]') || {}).content || '';

      // פירוט קבוצות מובילות לצורך אבחון במקרה של חריגה
      const groups = [];
      for (const ch of W.scene.children) {
        let t = 0, d = 0;
        ch.traverse(n => {
          if (!n.visible) return;
          let p2 = n.parent; while (p2) { if (!p2.visible) return; p2 = p2.parent; }
          if ((n.isMesh || n.isInstancedMesh) && n.geometry) {
            const g = n.geometry;
            const c = g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
            t += c * (n.isInstancedMesh ? (n.count || 0) : 1);
            d += Array.isArray(n.material) ? n.material.length : 1;
          }
        });
        if (t > 0 || d > 0) groups.push({ name: ch.name || ch.type, tris: Math.round(t), draws: d });
      }
      groups.sort((a, b) => b.tris - a.tris);

      return {
        tier: W.quality.tier,
        samples, warmupPeak, warmFrames, stable: stableRun >= 10,
        badge: badge ? {
          text: badge.textContent,
          commitAttr: badge.getAttribute('data-commit'),
          branchAttr: badge.getAttribute('data-branch'),
          sourceAttr: badge.getAttribute('data-source'),
          visible: badgeStyle && badgeStyle.display !== 'none' && rect && rect.width > 20 && rect.height > 12
        } : null,
        vInfo,
        panelVisible,
        panelText,
        metaVer,
        topGroups: groups.slice(0, 6)
      };
    });

    // 1. אימות תג הגרסה על המסך
    ok(Boolean(probe.badge && probe.badge.visible), `תג הגרסה #yzw-version-badge מוצג על המסך (${probe.badge && probe.badge.text})`);
    ok(Boolean(probe.badge && /v\d+\.\d+\.\d+/.test(probe.badge.text)), `פורמט SemVer תקין בתג: ${probe.badge && probe.badge.text}`);
    const liveCommit = probe.vInfo && probe.vInfo.commit;
    ok(Boolean(liveCommit && /^[0-9a-f]{7}$/i.test(liveCommit) && liveCommit !== STALE_PLACEHOLDER_COMMIT),
      `קומיט אמיתי (לא ${STALE_PLACEHOLDER_COMMIT}): ${liveCommit} · ענף ${probe.vInfo && probe.vInfo.branch}`);
    ok(Boolean(probe.badge && probe.badge.text.includes(liveCommit) && probe.badge.commitAttr === liveCommit),
      `התג על המסך מציג את הקומיט האמיתי (${liveCommit})`);
    ok(Boolean(probe.panelVisible && probe.panelText.includes(liveCommit) && probe.panelText.includes('משולשים')),
      'לחיצה על התג פותחת פאנל עם קומיט ומדדי תקציב');
    ok(Boolean(probe.metaVer && probe.metaVer.includes(liveCommit)),
      `תג <meta name="w27-ver"> מעודכן בקומיט האמיתי (${probe.metaVer})`);

    // 2. אימות שער התקציב החי (250k משולשים / 120 קריאות ציור)
    console.log(`מידע: פריימי התייצבות ${probe.warmFrames} (${probe.stable ? 'יציב' : 'לא התייצב – נמדד בכל זאת'}) · שיא משולשים בזמן הטעינה ${probe.warmupPeak.toLocaleString('en-US')}`);
    const medTris = Math.round(median(probe.samples.map(s => s.tris)));
    const medCalls = Math.round(median(probe.samples.map(s => s.calls)));
    const maxTrisSeen = Math.max(...probe.samples.map(s => s.tris));
    const maxCallsSeen = Math.max(...probe.samples.map(s => s.calls));

    const medEval = evaluateBudget({ tris: medTris, calls: medCalls }, caps);
    const peakEval = evaluateBudget({ tris: maxTrisSeen, calls: maxCallsSeen }, caps);
    console.log(formatBudgetReport(medEval, `חציון 5 פריימים · tier=${probe.tier}`));
    if (!medEval.ok) fail++;
    if (!peakEval.ok) {
      console.log(formatBudgetReport(peakEval, `שיא 5 פריימים · tier=${probe.tier}`));
      fail++;
    }
    if (!medEval.ok || !peakEval.ok) {
      console.log('קבוצות מובילות:', JSON.stringify(probe.topGroups));
    }

    // 3. קנריות חיות (שבירה מכוונת בדפדפן): השער חייב להיכשל מעל 250k משולשים או מעל 120 קריאות ציור
    if (args.canary) {
      const canaryRes = await page.evaluate(async () => {
        const W = YZW.world, T = W.THREE, R = W.renderer;
        const measureOnce = () => {
          R.info.reset();
          R.render(W.scene, W.camera);
          return { calls: R.info.render.calls, tris: R.info.render.triangles };
        };

        // קנרית א: הזרקת 260,000 משולשים
        const triCount = 260000;
        const gTri = new T.BufferGeometry();
        gTri.setAttribute('position', new T.BufferAttribute(new Float32Array(triCount * 9), 3));
        const mTriMat = new T.MeshBasicMaterial({ color: 0xff0000 });
        const mTri = new T.Mesh(gTri, mTriMat);
        mTri.name = 'yzw_canary_over_tris';
        mTri.frustumCulled = false;
        mTri.userData = { noCoalesce: true, dynamic: true };
        W.scene.add(mTri);
        const overTris = measureOnce();
        const healthTris = window.YZW_VersionHUD ? window.YZW_VersionHUD.evaluateTelemetryHealth({ fps: 60, triangles: overTris.tris, drawCalls: overTris.calls }) : null;
        W.scene.remove(mTri);
        gTri.dispose();
        mTriMat.dispose();

        // קנרית ב: הזרקת 125 קריאות ציור נפרדות
        const dcGroup = new T.Group();
        dcGroup.name = 'yzw_canary_over_calls';
        dcGroup.userData = { noCoalesce: true, dynamic: true };
        const boxGeo = new T.BoxGeometry(0.1, 0.1, 0.1);
        const mats = [];
        for (let i = 0; i < 125; i++) {
          const mat = new T.MeshBasicMaterial({ color: i * 1000 });
          mats.push(mat);
          const mesh = new T.Mesh(boxGeo, mat);
          mesh.frustumCulled = false;
          mesh.userData = { noCoalesce: true, dynamic: true };
          dcGroup.add(mesh);
        }
        W.scene.add(dcGroup);
        const overCalls = measureOnce();
        const healthCalls = window.YZW_VersionHUD ? window.YZW_VersionHUD.evaluateTelemetryHealth({ fps: 60, triangles: overCalls.tris, drawCalls: overCalls.calls }) : null;
        W.scene.remove(dcGroup);
        boxGeo.dispose();
        mats.forEach(m => m.dispose());

        return { overTris, healthTris, overCalls, healthCalls };
      });

      const evalTris = evaluateBudget(canaryRes.overTris, caps);
      const evalCalls = evaluateBudget(canaryRes.overCalls, caps);

      ok(!evalTris.ok && evalTris.violations.some(v => v.metric === 'triangles'),
        `קנרית משולשים נתפסה בדפדפן חי (${canaryRes.overTris.tris.toLocaleString('en-US')} > ${caps.maxTris.toLocaleString('en-US')} → השער נכשל כמצופה)`);
      ok(Boolean(canaryRes.healthTris && canaryRes.healthTris.warnings.some(w => /משולשים/.test(w))),
        'תג הגרסה מתריע על חריגת משולשים');
      ok(!evalCalls.ok && evalCalls.violations.some(v => v.metric === 'drawCalls'),
        `קנרית קריאות ציור נתפסה בדפדפן חי (${canaryRes.overCalls.calls} > ${caps.maxCalls} → השער נכשל כמצופה)`);
      ok(Boolean(canaryRes.healthCalls && canaryRes.healthCalls.warnings.some(w => /קריאות ציור/.test(w))),
        'תג הגרסה מתריע על חריגת קריאות ציור');
    }

    ok(errs.length === 0, 'אין שגיאות JS' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  } finally {
    await browser.close();
    if (srv) srv.server.close();
  }

  console.log(fail ? `שער תקציב + גרסה נכשל (${fail} כשלים)` : 'שער תקציב + גרסה עבר');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
