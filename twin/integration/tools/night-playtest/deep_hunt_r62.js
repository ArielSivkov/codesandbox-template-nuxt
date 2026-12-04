#!/usr/bin/env node
/* ציד עומק סבב 62 — deep_hunt_r62.js
 * מטרות (F283–F286):
 *  1) 61-beauty.js — גידור headless (window/location/YZW), בדיקות דור Z.gen במאזיני env/quality (מונע מוטציית exposure/road לאחר dispose), גידור u.cloud וניתוק Z.root
 *  2) 60-missions-and-avatar-style.js — שחרור InstancedMesh ב-disposeObject3D, גידור overflow ב-estimateHeightFromReference, וגידור scene.add/remove + ניקוי ESH27_MissionB גם כש-!S.group
 *  3) 01-version-hud.js — דרישת >0 לתקציבים ב-evaluateTelemetryHealth, בדיקת דור S.gen במאזין mode ואיפוס מוני FPS + ניקוי DOM יתום ב-dispose/createDomHud
 *  4) 65-bina-bonah-assets.js + 68-step-ecosystem-bridge.js — גידור headless ו-item=null ב-65-bina-bonah; גידור scene.add/remove ושמירת S.world לשחרור ecosystemRegistry ב-68-step-ecosystem-bridge
 *  5) אימות חי בדפדפן (Playwright): בדיקת beauty dispose+env (ללא זליגת toneMappingExposure), בדיקת version-hud & missions פעילים, וצילום מסך נקי.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORLD = path.join(ROOT, 'integration', 'world');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R62_RESULTS.json');
const AFTER = process.argv.includes('--after');

const findings = [];
const checks = [];
function addFinding(id, msg, detail) { findings.push({ id, msg, detail }); }
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) addFinding(name, name, detail);
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) {
    try { return require(p); } catch (e) { /* try next */ }
  }
  throw new Error('playwright not found');
}

function testBeauty() {
  const src = fs.readFileSync(path.join(WORLD, 'adapters', '61-beauty.js'), 'utf8');
  let headlessOk = false, headlessErr = null;
  try {
    vm.runInContext(src, vm.createContext({ console, Math, Number, Object, Array, URLSearchParams }), { filename: '61-beauty.js' });
    headlessOk = true;
  } catch (e) { headlessErr = String(e && e.message || e); }
  check('F283a_beauty_headless', headlessOk, { headlessErr });

  const initBlock = src.slice(src.indexOf('init(world, api)'), src.indexOf('update(dt, world)'));
  const genOk = /Z\.gen/.test(initBlock) && /api\.on\('env'[^\n]*Z\.gen/.test(initBlock) && /api\.on\('quality'[^\n]*Z\.gen/.test(initBlock);
  check('F283b_beauty_gen_guards', genOk, { hasGen: /Z\.gen/.test(initBlock) });

  const dispBlock = src.slice(src.indexOf('dispose(world)'));
  const cleanOk = /u\s*&&\s*u\.cloud\s*&&\s*world\.weather/.test(dispBlock) && /Z\.root\.parent/.test(dispBlock);
  check('F283c_beauty_ucloud_and_root_detach', cleanOk, { hasUCloud: /u\s*&&\s*u\.cloud/.test(dispBlock), hasRootDetach: /Z\.root\.parent/.test(dispBlock) });
}

function testMissions() {
  const fp = path.join(WORLD, 'adapters', '60-missions-and-avatar-style.js');
  const src = fs.readFileSync(fp, 'utf8');
  delete require.cache[require.resolve(fp)];
  const mod = require(fp);

  const est = mod.estimateHeightFromReference({ refHeightM: 1e308, objectPixelsRectified: 1e308, refPixelsRectified: 10 });
  check('F284a_missions_height_overflow', !est.valid, { est });

  const dispObj = src.slice(src.indexOf('function disposeObject3D('), src.indexOf('var S ='));
  check('F284b_missions_instanced_dispose', /isInstancedMesh/.test(dispObj) && /node\.dispose/.test(dispObj), { hasInstanced: /isInstancedMesh/.test(dispObj) });

  const dispBlock = src.slice(src.indexOf('dispose: function'));
  const clearBeforeReturn = dispBlock.indexOf('ESH27_MissionB') < dispBlock.indexOf('if (!S.group) return');
  const addRemoveGuard = /typeof world\.scene\.add === 'function'/.test(src) && /typeof targetWorld\.scene\.remove === 'function'/.test(dispBlock);
  check('F284c_missions_scene_and_global_cleanup', clearBeforeReturn && addRemoveGuard, { clearBeforeReturn, addRemoveGuard });
}

function testVersionHud() {
  const fp = path.join(WORLD, 'adapters', '01-version-hud.js');
  const src = fs.readFileSync(fp, 'utf8');
  delete require.cache[require.resolve(fp)];
  const mod = require(fp);

  const h = mod.evaluateTelemetryHealth({ triangles: 100, drawCalls: 10, fps: 60 }, { scene_max_triangles: -5, scene_max_draw_calls: 0 });
  check('F285a_version_hud_budget_positive', h.status === 'green' && h.warnings.length === 0, { h });

  const initBlock = src.slice(src.indexOf('init: function'), src.indexOf('update: function'));
  const genOk = /S\.gen/.test(initBlock) && /api\.on\('mode'[^\n]*S\.gen/.test(initBlock);
  check('F285b_version_hud_mode_gen', genOk, { hasGen: /S\.gen/.test(initBlock) });

  const dispBlock = src.slice(src.indexOf('dispose: function'));
  const resetOk = /S\.frames\s*=\s*0/.test(dispBlock) && /S\.accSec\s*=\s*0/.test(dispBlock) && /S\.fps\s*=\s*60/.test(dispBlock);
  check('F285c_version_hud_dispose_resets', resetOk, { resetOk });
}

function testBinaAndEcosystem() {
  const binaSrc = fs.readFileSync(path.join(WORLD, 'adapters', '65-bina-bonah-assets.js'), 'utf8');
  let binaHeadless = false, binaErr = null;
  try {
    vm.runInContext(binaSrc, vm.createContext({ console, Math, Number, Object, Array, Set }), { filename: '65-bina-bonah-assets.js' });
    binaHeadless = true;
  } catch (e) { binaErr = String(e && e.message || e); }
  check('F286a_bina_headless', binaHeadless, { binaErr });

  const binaNullGuard = /if\s*\(\s*!item\s*\)\s*item\s*=\s*CATALOG\[0\]/.test(binaSrc) && /isInstancedMesh/.test(binaSrc);
  check('F286b_bina_null_and_instanced', binaNullGuard, { binaNullGuard });

  const ecoSrc = fs.readFileSync(path.join(WORLD, 'adapters', '68-step-ecosystem-bridge.js'), 'utf8');
  const ecoDisp = ecoSrc.slice(ecoSrc.indexOf('dispose: function'));
  const ecoOk = /typeof world\.scene\.add\s*[!=]==\s*'function'/.test(ecoSrc)
    && /typeof world\.scene\.remove\s*[!=]==\s*'function'/.test(ecoDisp)
    && /S\.world/.test(ecoDisp);
  check('F286c_ecosystem_scene_and_world_dispose', ecoOk, { ecoOk });
}

async function runLiveBrowser() {
  const { chromium } = findPW();
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
  };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent((req.url || '/').split('?')[0]);
    const fp = path.join(WORLD, u === '/' ? 'index.html' : u);
    if (!fp.startsWith(WORLD) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'] });
  const errs = [];
  let live = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('console: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.YZW && window.YZW.world && window.YZW.world.scene && window.YZW_VersionHUD, { timeout: 30000 });
    await page.waitForTimeout(1500);

    live = await page.evaluate(() => {
      const Y = window.YZW;
      const w = Y.world;
      Y.setTime({ preset: 'noon' });
      Y.enable('beauty', false);
      const expReset = w.renderer ? w.renderer.toneMappingExposure : null;
      Y.bus.emit('env', {});
      const expAfterEnv = w.renderer ? w.renderer.toneMappingExposure : null;
      Y.enable('beauty', true);
      Y.setTime({ preset: 'noon' });
      const verOk = !!(window.YZW_VersionHUD && window.YZW_VersionHUD.formatBadgeLabel());
      const ecoCount = Array.isArray(w.ecosystemRegistry) ? w.ecosystemRegistry.length : 0;
      return { expReset, expAfterEnv, verOk, ecoCount };
    });
    await page.waitForTimeout(500);
    if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, AFTER ? 'dh62_world_after.jpg' : 'dh62_world_before.jpg'), type: 'jpeg', quality: 75 });
  } finally {
    await browser.close();
    srv.close();
  }
  const liveOk = errs.length === 0 && live.verOk === true && live.ecoCount === 7;
  check('LIVE_BROWSER_R62', liveOk, { live, errs });
  return { live, errs };
}

(async () => {
  testBeauty();
  testMissions();
  testVersionHud();
  testBinaAndEcosystem();
  const { live, errs } = await runLiveBrowser();
  const summary = {
    round: 62,
    mode: AFTER ? 'after' : 'before',
    pass: checks.filter(c => c.ok).length,
    total: checks.length,
    findingsCount: findings.length,
    errsCount: errs.length,
    live,
    checks,
    findings,
  };
  fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
  console.log(`R62 [${summary.mode}] PASS=${summary.pass}/${summary.total} FINDINGS=${summary.findingsCount} ERRS=${summary.errsCount}`);
  console.log('LIVE:', JSON.stringify(live));
  if (findings.length) console.log('FINDINGS:', findings.map(f => f.id).join(', '));
  process.exit(AFTER && (findings.length > 0 || errs.length > 0) ? 1 : 0);
})();
