// בדיקת מתאם "סרוק כאן" של העולם: node twin/scan/test-scan-here.mjs
import fs from 'node:fs';
import vm from 'node:vm';
let fail = 0; const check = (ok, m) => { console.log((ok ? '✅ ' : '❌ ') + m); if (!ok) fail++; };
const src = fs.readFileSync(new URL('../integration/world/adapters/48-scan-here.js', import.meta.url), 'utf8');
function run({ touch = true, search = '' } = {}) {
  const opened = []; const registered = []; const appended = [];
  const mkBtn = () => { const b = { style: {}, listeners: {}, setAttribute() {}, addEventListener(t, f) { b.listeners[t] = f; }, removeEventListener() {}, remove() { b.removed = true; } }; return b; };
  const win = { matchMedia: () => ({ matches: touch }), open: (u) => opened.push(u) };
  const ctx = { window: win, document: { createElement: mkBtn, body: { appendChild: (b) => appended.push(b) } }, navigator: { maxTouchPoints: touch ? 5 : 0 }, location: { search, href: '' }, YZW: { register: (d) => registered.push(d) } };
  win.window = win; Object.assign(win, ctx);
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, win, opened, registered, appended };
}
// עולם מדומה: x = מזרח, z = דרום (z גדל = N קטן); הדגימה מזיזה ב-offset
const world = (h) => ({ coords: { sampleOffset: { dE: 1507.82, dN: 757.76 }, toITM: (x, z) => ({ E: 170000 + x, N: 600000 - z }) }, player: { pos: { x: 100, y: 0, z: 50 } }, G27: { S: { mode: 'walk', heading: h } } });
{
  const r = run(); const d = r.registered[0];
  check(r.registered.length === 1 && d.id === 'scan-here', 'נרשם כתוסף');
  d.init(world(Math.PI / 2)); // sin(h)=1 → x+ → מזרח
  check(r.appended.length === 1 && r.appended[0].textContent === '📷 סרוק כאן', 'במכשיר מגע: כפתור "📷 סרוק כאן"');
  r.appended[0].listeners.click();
  check(r.opened.length === 1 && r.opened[0] === 'https://scan.esh27.com/?at=171608,600708&hd=90', 'קישור: ITM אמיתי (+offset) וכיוון 90° (מזרח): ' + r.opened[0]);
  r.registered[0].init(world(0)); r.appended[1].listeners.click(); // h=0 → z+ → דרום
  check(/hd=180$/.test(r.opened[1]), 'כיוון דרום = 180°');
  d.dispose(); check(r.appended[0].removed === true, 'dispose מסיר את הכפתור');
}
{ const r = run({ touch: false }); r.registered[0].init(world(0)); check(r.appended.length === 0, 'בלי מגע: אין כפתור'); }
{ const r = run({ search: '?scanhere=0' }); check(r.registered.length === 0, '?scanhere=0 מכבה'); }
{ const r = run(); r.registered[0].init({}); r.appended[0].listeners.click(); check(r.opened[0] === 'https://scan.esh27.com/', 'בלי עולם טעון: פותח בלי רמז, בלי קריסה'); }
check(!/world\.js|52-procgen|01-version-hud/.test(src.replace(/^\/\*[\s\S]*?\*\//, '')), 'לא נוגע בקבצים האסורים');
process.exit(fail ? 1 : 0);
