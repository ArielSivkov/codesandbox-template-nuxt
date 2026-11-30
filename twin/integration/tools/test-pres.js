// בדיקת כניסת ההצגה (adapters/00-pres.js): בלי ?pres – אין שום שינוי; עם ?pres=1 – מעבדה כבויה, מבט על העיר, קרדיט למקורות.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../world/adapters/00-pres.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../world/index.html'), 'utf8');
function run(search) {
  let url = null, styles = 0; const w = {};
  const location = { search, pathname: '/w/index.html', hash: '' };
  const document = { readyState: 'complete', head: { appendChild: () => styles++ }, createElement: () => ({}), getElementById: () => null, addEventListener() {} };
  vm.runInNewContext(src, { window: w, location, URLSearchParams, history: { replaceState: (a, b, u) => { url = u; } }, document, setInterval: () => 0, clearInterval() {} });
  return { url, styles, pres: w.YZ_PRES };
}
const a = run('');
assert.deepStrictEqual([a.url, a.styles, a.pres], [null, 0, undefined], 'בלי ?pres – שום שינוי');
const b = run('?pres=1');
const q = new URLSearchParams(b.url.split('?')[1]);
for (const k of ['agents', 'kav', 'spacex-a27-world-orchestrator']) assert.strictEqual(q.get(k), '0', k + ' כבוי');
assert.strictEqual(q.get('view'), 'eye'); assert.ok(q.has('nointro')); assert.strictEqual(b.styles, 1); assert.strictEqual(b.pres, true);
assert.strictEqual(run('?pres=1&view=char').url.includes('view=char'), true, 'בחירה מפורשת נשמרת');
assert.strictEqual(run('?pres=0').url, null);
// נטען לפני host.js והמתאמים (אחרת הכיבוי דרך הכתובת מגיע מאוחר מדי)
const i = html.indexOf('adapters/00-pres.js'), j = html.indexOf('host/host.js'), k = html.indexOf('adapters/lab/59-agents.js');
assert.ok(i > 0 && i < j && i < k, 'סדר טעינה');
assert.ok(/GIS עיריית אשדוד/.test(src) && /OpenStreetMap/.test(src), 'קרדיט למקורות');
console.log('כניסת הצגה: בלי ?pres ללא שינוי; עם ?pres – סוכנים/קַו/SpaceX כבויים, מבט על העיר, קרדיט מקורות. עבר.');
