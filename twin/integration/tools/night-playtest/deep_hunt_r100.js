'use strict';
// Deep Hunt Round 100 (HISTORIC ROUND 100! F435-F438):
// F435: twin/integration/world/adapters/63-hud-clean.js (+ preview mirror)
// F436: twin/integration/world/adapters/69-gates.js
// F437: twin/integration/world/adapters/60-account.js (+ preview mirror)
// F438: twin/integration/world/adapters/60-missions-and-avatar-style.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SHOTS = path.join(__dirname, 'shots');
const OUT = path.join(__dirname, 'DEEP_HUNT_R100_RESULTS.json');
const AFTER = process.argv.includes('--after');

const checks = [];
const findings = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail: String(detail || '') });
  if (!ok) findings.push({ id: name, msg: name, detail: String(detail || '') });
}

function findPW() {
  for (const p of [
    'C:/27Devs/spectra-graph-core/frontend/node_modules/playwright',
    'C:/27Devs/_work/pw/node_modules/playwright',
    'playwright',
  ]) { try { return require(p); } catch (e) {} }
  throw new Error('playwright not found');
}

function serveStatic(rootDir) {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.gz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      const fp = path.join(rootDir, decodeURIComponent(u === '/' ? '/integration/world/index.html' : u));
      if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

function makeFakeDom() {
  const els = {};
  const makeEl = (tag, id) => {
    const cls = new Set();
    const attrs = {};
    const listeners = {};
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: id || '',
      style: {},
      dataset: {},
      children: [],
      parentNode: null,
      hidden: false,
      textContent: '',
      innerHTML: '',
      className: '',
      classList: {
        add: (...a) => a.forEach(x => cls.add(x)),
        remove: (...a) => a.forEach(x => cls.delete(x)),
        contains: x => cls.has(x),
        toggle: (x, f) => { const on = f !== undefined ? !!f : !cls.has(x); if (on) cls.add(x); else cls.delete(x); return on; },
      },
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: k => attrs[k],
      appendChild(c) { c.parentNode = el; el.children.push(c); if (c.id) els[c.id] = c; return c; },
      insertBefore(c) { return el.appendChild(c); },
      remove() { if (el.id && els[el.id] === el) delete els[el.id]; },
      querySelector: () => null,
      contains: x => x === el,
      addEventListener: (ev, fn) => { listeners[ev] = fn; },
      removeEventListener: () => {},
      _listeners: listeners,
    };
    if (id) els[id] = el;
    return el;
  };
  const head = makeEl('HEAD', 'head');
  const body = makeEl('BODY', 'body');
  const top = makeEl('DIV', 'top');
  const bMenu = makeEl('BUTTON', 'bMenu');
  top.appendChild(bMenu);
  body.appendChild(top);
  const docListeners = {};
  const doc = {
    head, body,
    getElementById: id => els[id] || null,
    createElement: tag => makeEl(tag, ''),
    addEventListener: (ev, fn) => { docListeners[ev] = fn; },
    removeEventListener: () => {},
    _els: els, _listeners: docListeners,
  };
  return doc;
}

async function runStatic() {
  // === F435: 63-hud-clean.js ===
  const p63 = path.join(ROOT, 'integration', 'world', 'adapters', '63-hud-clean.js');
  const s63 = fs.readFileSync(p63, 'utf8');

  // F435a: idempotent boot (no duplicate intervals) & catches throwing location.search
  let f435a = false;
  try {
    let ivCount = 0;
    const doc = makeFakeDom();
    const ctx = {
      window: {},
      location: { search: '' },
      document: doc,
      URLSearchParams, Set, Object, Array,
      setInterval: () => ++ivCount, clearInterval: () => {},
      setTimeout: () => 1, clearTimeout: () => {},
      addEventListener: () => {}, removeEventListener: () => {},
    };
    ctx.window = ctx;
    vm.runInNewContext(s63, ctx);
    vm.runInNewContext(s63, ctx); // second run must be no-op!
    vm.runInNewContext(s63, {
      window: {},
      location: { get search() { throw new Error('loc boom'); } },
      document: makeFakeDom(),
      URLSearchParams, Set, Object, Array,
      setInterval: () => 1, clearInterval: () => {},
      setTimeout: () => 1, clearTimeout: () => {},
    });
    f435a = ivCount === 1;
  } catch (e) { f435a = false; }
  check('F435a_hud63_idempotent_and_location_throw_guard', f435a, '63-hud-clean prevents duplicate intervals on reload and catches throwing location.search');

  // F435b: b.onclick isolates throwing panel closers & null event
  let f435b = false;
  try {
    let tickFn = null;
    const doc = makeFakeDom();
    const ctx = {
      location: { search: '' },
      document: doc,
      URLSearchParams, Set, Object, Array,
      setInterval: fn => { tickFn = fn; return 1; }, clearInterval: () => {},
      setTimeout: () => 1, clearTimeout: () => {},
      addEventListener: () => {}, removeEventListener: () => {},
      YZW: { closeSheet() { throw new Error('sheet boom'); } },
      G27NPC: { ui: { close() { throw new Error('npc boom'); } } },
    };
    ctx.window = ctx;
    vm.runInNewContext(s63, ctx);
    tickFn();
    const moreB = doc.getElementById('yzMoreB');
    const more = doc.getElementById('yzMore');
    moreB.onclick(null);
    f435b = more.classList.contains('open') && moreB.getAttribute('aria-expanded') === 'true';
  } catch (e) { f435b = false; }
  check('F435b_hud63_onclick_isolates_throwing_closers', f435b, '63-hud-clean drawer toggle isolates throwing panel closers and null events');

  // F435c: onKey/onDown tolerate null event & missing stopImmediatePropagation + preview mirror synced
  let f435c = false;
  try {
    let tickFn = null, kdFn = null;
    const doc = makeFakeDom();
    const ctx = {
      location: { search: '' },
      document: doc,
      URLSearchParams, Set, Object, Array,
      setInterval: fn => { tickFn = fn; return 1; }, clearInterval: () => {},
      setTimeout: () => 1, clearTimeout: () => {},
      addEventListener: (ev, fn) => { if (ev === 'keydown') kdFn = fn; }, removeEventListener: () => {},
    };
    ctx.window = ctx;
    vm.runInNewContext(s63, ctx);
    tickFn();
    const more = doc.getElementById('yzMore');
    more.classList.add('open');
    kdFn(null);
    kdFn({ code: 'Escape' }); // no stopImmediatePropagation!
    doc._listeners.pointerdown(null);
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '63-hud-clean.js'), 'utf8');
    f435c = !more.classList.contains('open') && s63 === pPrev;
  } catch (e) { f435c = false; }
  check('F435c_hud63_null_events_and_preview_sync', f435c, '63-hud-clean onKey/onDown handle null events safely and stay synced with preview');

  // === F436: 69-gates.js ===
  const p69 = path.join(ROOT, 'integration', 'world', 'adapters', '69-gates.js');
  const s69 = fs.readFileSync(p69, 'utf8');
  delete require.cache[require.resolve(p69)];
  const G69 = require(p69);

  // F436a: GATES (+ entries) and ALIAS are frozen
  let f436a = Object.isFrozen(G69.GATES) && Object.isFrozen(G69.GATES[0]) && Object.isFrozen(G69.ALIAS);
  check('F436a_gates69_frozen_registry', f436a, '69-gates deeply freezes GATES entries and ALIAS table');

  // F436b: Symbol-safe parse() and label()
  let f436b = false;
  try {
    const pSym = G69.parse(Symbol('s'));
    const lSym = G69.label({ city: 'jerusalem', name: Symbol('n') });
    f436b = pSym === null && typeof lSym === 'string';
  } catch (e) { f436b = false; }
  check('F436b_gates69_symbol_safe_parse_and_label', f436b, '69-gates handles Symbol inputs in parse() and label() without TypeError');

  // F436c: browser boot guards non-function YZW.register & throwing location.search, and go() isolates throwing closers
  let f436c = false;
  try {
    vm.runInNewContext(s69, { window: { YZW: {}, document: {} }, location: { search: '' }, Math, Number, Object, URLSearchParams, console });
    vm.runInNewContext(s69, { window: { YZW: { register() {} }, document: {}, location: { get search() { throw new Error('loc boom'); } } }, Math, Number, Object, URLSearchParams, console });
    f436c = /typeof root\.YZW\.register\s*!==\s*'function'/.test(s69) && /try\s*\{\s*if \(root\.YZMap/.test(s69);
  } catch (e) { f436c = false; }
  check('F436c_gates69_register_location_and_closer_guards', f436c, '69-gates guards non-function YZW.register, throwing location.search, and panel closers');

  // === F437: 60-account.js ===
  const p60a = path.join(ROOT, 'integration', 'world', 'adapters', '60-account.js');
  const s60a = fs.readFileSync(p60a, 'utf8');

  // F437a: guards non-function YZW.register & throwing location.search
  let f437a = false;
  try {
    vm.runInNewContext(s60a, { window: {}, document: {}, location: { search: '', hostname: 'localhost' }, YZW: {}, URLSearchParams, Set, Object, console });
    vm.runInNewContext(s60a, { window: {}, document: {}, location: { get search() { throw new Error('loc boom'); }, hostname: 'localhost' }, YZW: { register() {} }, URLSearchParams, Set, Object, console });
    f437a = true;
  } catch (e) { f437a = false; }
  check('F437a_account60_register_and_location_guard', f437a, '60-account guards non-function YZW.register and throwing location.search');

  // F437b: Symbol-safe HEX / esc / avatar height (no TypeError on Symbol guest fields)
  let f437b = false;
  try {
    let reg = null, applied = null;
    const doc = makeFakeDom();
    const ctx = {
      location: { search: '', hostname: 'localhost' },
      document: doc,
      YZW: { register: p => { reg = p; } },
      G27: { applyAvatar: a => { applied = a; return true; } },
      localStorage: { getItem: () => '{}', setItem() {} },
      fetch: () => Promise.reject(new Error('offline')),
      URLSearchParams, Set, Object, Array, String, Number, Math, Uint8Array, Promise, JSON,
      setInterval: () => 1, clearInterval: () => {},
      addEventListener: () => {}, removeEventListener: () => {},
    };
    ctx.window = ctx;
    vm.runInNewContext(s60a, ctx);
    reg.init({}, {});
    ctx.window.YZAcct.edit = { skin: Symbol('c'), height: Symbol('h') };
    ctx.window.YZAcct.el.hidden = false;
    // trigger click set -> runs avatar() + apply() + render()
    const setEvt = { target: { closest: () => ({ dataset: { a: 'set', k: 'base', v: 'm' } }) } };
    ctx.window.YZAcct.el._listeners.click(setEvt);
    reg.dispose();
    f437b = !!(applied && applied.skin === '#808080' && applied.height === 1.75);
  } catch (e) { f437b = false; }
  check('F437b_account60_symbol_safe_avatar_and_hex', f437b, '60-account handles Symbol color/height fields safely in HEX() and avatar()');

  // F437c: b.onclick isolates throwing panel closers, keyFn guards null event + preview mirror synced
  let f437c = false;
  try {
    let reg = null, kdFn = null;
    const doc = makeFakeDom();
    const ctx = {
      location: { search: '', hostname: 'localhost' },
      document: doc,
      YZW: { register: p => { reg = p; }, closeSheet() { throw new Error('sheet boom'); } },
      G27NPC: { ui: { close() { throw new Error('npc boom'); } } },
      localStorage: { getItem: () => '{}', setItem() {} },
      fetch: () => Promise.reject(new Error('offline')),
      URLSearchParams, Set, Object, Array, String, Number, Math, Uint8Array, Promise, JSON,
      setInterval: () => 1, clearInterval: () => {},
      addEventListener: (ev, fn) => { if (ev === 'keydown') kdFn = fn; }, removeEventListener: () => {},
    };
    ctx.window = ctx;
    vm.runInNewContext(s60a, ctx);
    reg.init({}, {});
    const btn = doc.getElementById('yzAcct');
    btn.onclick();
    const opened = ctx.window.YZAcct.el.hidden === false;
    kdFn(null);
    kdFn({ code: 'Escape' }); // no stopImmediatePropagation!
    const closed = ctx.window.YZAcct.el.hidden === true;
    reg.dispose();
    const pPrev = fs.readFileSync(path.join(ROOT, 'preview', 'world', 'adapters', '60-account.js'), 'utf8');
    f437c = opened && closed && s60a === pPrev;
  } catch (e) { f437c = false; }
  check('F437c_account60_closers_null_key_and_preview_sync', f437c, '60-account isolates throwing closers, guards null key event, and stays synced with preview');

  // === F438: 60-missions-and-avatar-style.js ===
  const p60m = path.join(ROOT, 'integration', 'world', 'adapters', '60-missions-and-avatar-style.js');
  delete require.cache[require.resolve(p60m)];
  const M60 = require(p60m);

  // F438a: AVATAR_STYLE_PROFILES (+ nested) and ASHDOD_YAZAM_MISSIONS (+ entries) frozen
  const f438a = Object.isFrozen(M60.AVATAR_STYLE_PROFILES)
    && Object.isFrozen(M60.AVATAR_STYLE_PROFILES.realistic)
    && Object.isFrozen(M60.AVATAR_STYLE_PROFILES.realistic.materials)
    && Object.isFrozen(M60.AVATAR_STYLE_PROFILES.realistic.lodDistancesM)
    && Object.isFrozen(M60.ASHDOD_YAZAM_MISSIONS)
    && Object.isFrozen(M60.ASHDOD_YAZAM_MISSIONS[0]);
  check('F438a_missions60_frozen_profiles_and_missions', f438a, '60-missions-and-avatar-style deeply freezes AVATAR_STYLE_PROFILES and ASHDOD_YAZAM_MISSIONS');

  // F438b: Symbol-safe evaluateMissionStep() and estimateHeightFromReference()
  let f438b = false;
  try {
    const r1 = M60.evaluateMissionStep('M01', { e: Symbol('e'), n: 635078.2 });
    const r2 = M60.estimateHeightFromReference({ refHeightM: Symbol('h'), objectPixelsRectified: 100, refPixelsRectified: 50 });
    f438b = r1.ok === false && r1.reason === 'invalid_coordinates' && r2.valid === false;
  } catch (e) { f438b = false; }
  check('F438b_missions60_symbol_safe_evaluators', f438b, '60-missions-and-avatar-style handles Symbol inputs safely in mission/height evaluators');

  // F438c: partial THREE guard in buildProceduralStyleAvatar() and ADAPTER_SPEC.init()
  let f438c = false;
  try {
    const partialThree = { Group: function () { this.position = { x: 0, y: 0, z: 0, set() {} }; this.add = () => {}; } };
    const av = M60.buildProceduralStyleAvatar(partialThree, 'realistic', true);
    M60.ADAPTER_SPEC.init({ THREE: partialThree, scene: { add() {}, remove() {} } });
    M60.ADAPTER_SPEC.dispose();
    f438c = av === null;
  } catch (e) { f438c = false; }
  check('F438c_missions60_partial_three_guard', f438c, '60-missions-and-avatar-style guards partial THREE constructors in builder and init()');
}

async function runBrowser() {
  const { chromium } = findPW();
  const { srv, port } = await serveStatic(ROOT);
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errs = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) {
        errs.push('CONSOLE: ' + m.text());
      }
    });
    await page.goto(`http://127.0.0.1:${port}/integration/world/index.html?nointro=1&auto=1&nat=0`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => !!(window.YZW && YZW.world && YZW.world.player && YZW.world.scene && window.YZGates && window.YZAcct && document.getElementById('yzMoreB')), null, { timeout: 35000 });
    await page.waitForTimeout(1500);
    const diag = await page.evaluate(() => ({
      faults: (YZW.faults || []).length,
      gates: !!(window.YZGates && Array.isArray(YZGates.GATES) && YZGates.GATES.length >= 8),
      acct: !!window.YZAcct,
      moreB: !!document.getElementById('yzMoreB'),
    }));
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, 'dh100_world_after.jpg'), type: 'jpeg', quality: 65 });
    check('LIVE_world_clean', errs.length === 0 && diag.faults === 0 && diag.gates && diag.acct && diag.moreB, JSON.stringify({ errs, diag }));
    await ctx.close();
  } finally {
    await browser.close();
    srv.close();
  }
  return errs;
}

(async () => {
  await runStatic();
  const errs = AFTER ? await runBrowser() : [];
  const pass = checks.filter(c => c.ok).length;
  const res = { round: 100, mode: AFTER ? 'after' : 'before', pass, total: checks.length, findingsCount: findings.length, errsCount: errs.length, checks, findings, errs };
  fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
  console.log(`DEEP_HUNT_R100 (${res.mode}): PASS=${pass}/${checks.length} FINDINGS=${findings.length} ERRS=${errs.length}`);
  if (findings.length) console.log(findings.map(f => '  - ' + f.id).join('\n'));
  process.exit(AFTER && findings.length ? 1 : 0);
})();
