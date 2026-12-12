// שש בדיקות סטטיות/ריצה לאדפטרי lab – טיוטות qwen2.5-coder (מודל ענן, t:lab-test-bounds/ids/instances/no-globals/placeitm/script-tags),
// אוחדו ונכתבו מחדש ע"י קלוד: בכל הטיוטות הנתיב שגוי (__dirname/twin/...), ב-instances רשימת קבצים מומצאת, ב-placeitm ‏world.YZW לא קיים,
// ב-bounds ספירה אסינכרונית שלא מדפיסה סיכום, ב-script-tags אין כישלון (exit 0 תמיד).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeTHREE } = require('./lab-fake-three');

const W = path.join(__dirname, '..', 'world');
const LAB = path.join(W, 'adapters', 'lab');
const labAll = fs.readdirSync(LAB).filter(f => f.endsWith('.js')).sort();
const labNew = labAll.filter(f => /^(8[4-9]|9\d|1\d\d)-.*\.js$/.test(f));
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
let failed = 0;
const fail = (t, m) => { failed++; console.error(`FAIL ${t}: ${m}`); };

// 1) גבולות ITM של רחוב הארז + סימון "משוער"
{
  const files = labNew.filter(f => /-haerez-/.test(f));
  let ok = 0;
  for (const f of files) {
    const s = read(LAB, f);
    const m = s.match(/const\s+E\s*=\s*(-?[\d.]+)\s*,\s*N\s*=\s*(-?[\d.]+)/);
    if (!m) { fail('bounds', f + ': אין const E, N'); continue; }
    const E = +m[1], N = +m[2];
    if (!(E >= 167500 && E <= 168800 && N >= 632100 && N <= 633300)) { fail('bounds', `${f}: E=${E} N=${N} מחוץ לאזור הארז`); continue; }
    if (!s.includes('משוער')) { fail('bounds', f + ': חסר הסימון "משוער"'); continue; }
    ok++;
  }
  console.log(`lab bounds: ${ok}/${files.length}`);
}

// 2) מזהי אדפטרים ייחודיים ו-order סופי (רק id מילולי)
{
  const seen = new Map();
  for (const d of [path.join(W, 'adapters'), LAB]) {
    for (const f of fs.readdirSync(d).filter(x => x.endsWith('.js'))) {
      const s = read(d, f);
      const re = /YZW\.register\(\s*\{\s*id\s*:\s*['"]([^'"]+)['"]([^]{0,200})/g;
      let m;
      while ((m = re.exec(s))) {
        const o = m[2].match(/\border\s*:\s*([^,}\s]+)/);
        if (o && !Number.isFinite(Number(o[1]))) fail('ids', `${f}: order לא מספרי (${o[1]}) ל-${m[1]}`);
        if (seen.has(m[1])) fail('ids', `id כפול "${m[1]}": ${seen.get(m[1])} ו-${f}`); else seen.set(m[1], f);
      }
    }
  }
  console.log(`adapter ids: ${seen.size} unique`);
}

// הרצת אדפטר עם THREE מזויף
function load(file, window) {
  const THREE = makeTHREE([]);
  const defs = [];
  new Function('THREE', 'YZW', 'window', read(LAB, file))(THREE, { register(d) { defs.push(d); } }, window);
  return { THREE, defs };
}

// 3) כל אינדקס של InstancedMesh הוגדר (אינדקס לא מוגדר מצויר בראשית)
{
  let ok = 0;
  for (const f of labNew) {
    try {
      const { THREE, defs } = load(f, {});
      const scene = new THREE.Group();
      const bad = [];
      let k = 0;
      for (const d of defs) {
        d.init({ scene });
        scene.traverse(o => {
          if (!o.isInstancedMesh) return;
          k++;
          const set = new Set(o.setIdx || []);
          const out = [...set].filter(i => !(i >= 0 && i < o.count));
          const miss = [];
          for (let i = 0; i < o.count; i++) if (!set.has(i)) miss.push(i);
          if (out.length || miss.length) bad.push(`mesh ${k} count ${o.count}` + (miss.length ? ` חסרים ${miss.slice(0, 8)}` : '') + (out.length ? ` מחוץ לטווח ${out}` : ''));
        });
        d.dispose({ scene });
      }
      if (bad.length) fail('instances', f + ': ' + bad.join('; ')); else ok++;
    } catch (e) { fail('instances', f + ': ' + e.message); }
  }
  console.log(`lab instances: ${ok}/${labNew.length}`);
}

// 4) בלי משתנים גלובליים שדולפים
{
  // ייצוא UMD מכוון (root.X = api) – מותר; כל שם אחר הוא דליפה
  const UMD_EXPORTS = new Set(['ESH27SeanOrbitalAdapter']);
  let ok = 0;
  const fakeTHREE = new Proxy({}, { get: () => function () { return this; } });
  for (const f of labAll) {
    const ctx = vm.createContext({ THREE: fakeTHREE, YZW: { register() {} }, window: {}, console, URLSearchParams, location: { search: '', hash: '', href: '' } });
    const before = new Set(Object.keys(ctx));
    try { vm.runInContext(read(LAB, f), ctx); } catch (e) { fail('globals', f + ': ' + e.message); continue; }
    const leak = Object.keys(ctx).filter(k => !before.has(k) && !UMD_EXPORTS.has(k));
    if (leak.length) fail('globals', f + ': דולפים ' + leak.join(',')); else ok++;
  }
  console.log(`lab globals: ${ok}/${labAll.length}`);
}

// 5) placeITM: בלעדיו – לסצנה; איתו – קריאה אחת עם E,N סופיים והסצנה ריקה
{
  let ok = 0;
  for (const f of labNew) {
    try {
      const a = load(f, {});
      const sa = new a.THREE.Group();
      a.defs.forEach(d => d.init({ scene: sa }));
      if (!sa.children.length) throw new Error('בלי placeITM הסצנה לא גדלה');
      a.defs.forEach(d => d.dispose({ scene: sa }));
      const calls = [];
      const b = load(f, { YZW_placeITM: (g, E, N) => calls.push([g, E, N]) });
      const sb = new b.THREE.Group();
      b.defs.forEach(d => d.init({ scene: sb }));
      if (sb.children.length) throw new Error('עם placeITM נוסף ישירות לסצנה');
      if (calls.length !== 1 || !Number.isFinite(calls[0][1]) || !Number.isFinite(calls[0][2])) throw new Error(`placeITM נקרא ${calls.length} פעמים / E,N לא סופיים`);
      b.defs.forEach(d => d.dispose({ scene: sb }));
      ok++;
    } catch (e) { fail('placeitm', f + ': ' + e.message); }
  }
  console.log(`lab placeITM: ${ok}/${labNew.length}`);
}

// 6) תגי script ב-index.html מול הקבצים
{
  const html = fs.readFileSync(path.join(W, 'index.html'), 'utf8');
  const tags = [...html.matchAll(/<script[^>]*\ssrc="([^"]*adapters\/lab\/[^"?#]+)[^"]*"/g)].map(m => m[1]);
  const names = new Set(tags.map(t => path.basename(t)));
  const noTag = labAll.filter(f => !names.has(f));
  const noFile = tags.filter(t => !fs.existsSync(path.join(W, t)));
  if (noTag.length) fail('script-tags', 'קבצי lab בלי תג: ' + noTag.join(','));
  if (noFile.length) fail('script-tags', 'תגים לקובץ שלא קיים: ' + noFile.join(','));
  console.log(`lab script tags: ${labAll.length - noTag.length} ok`);
}

// 7) חומרים אסורים ב-84–99 (טיוטת ענן t:lab-test-materials, אוחדה ע"י קלוד)
{
  const bad = ['MeshBasicMaterial', 'TextureLoader', 'PointLight', 'SpotLight'];
  let ok = 0;
  for (const f of labNew) { const s = read(LAB, f); const w = bad.find(b => s.includes(b)); if (w) fail('materials', `${f}: ${w}`); else ok++; }
  console.log(`lab materials: ${ok}/${labNew.length}`);
}

// 8) order תואם למספר בשם הקובץ ב-84–99 (טיוטת ענן t:lab-test-order – במקור בדקה את כל התיקייה ונכשלה על 19/59/69)
{
  let ok = 0;
  for (const f of labNew) {
    const o = read(LAB, f).match(/\border\s*:\s*(\d+)/);
    if (!o || +o[1] !== +f.split('-')[0]) fail('order', `${f}: order ${o ? o[1] : 'חסר'}`); else ok++;
  }
  console.log(`lab order: ${ok}/${labNew.length}`);
}

// 9) כל קובץ 84–99 בכמה שורות עם הערה עברית ו"משוער" (טיוטת ענן t:lab-test-provenance; שורה אחת = הערת // משביתה קוד)
{
  let ok = 0;
  for (const f of labNew) {
    const s = read(LAB, f), lines = s.split('\n');
    if (lines.length < 5) fail('provenance', f + ': קובץ בשורה אחת');
    else if (!/^\/\/.*[\u0590-\u05FF]/.test(lines[0])) fail('provenance', f + ': אין הערה עברית בראש');
    else if (!s.includes('משוער')) fail('provenance', f + ': חסר "משוער"');
    else ok++;
  }
  console.log(`lab provenance: ${ok}/${labNew.length}`);
}

process.exit(failed ? 1 : 0);
