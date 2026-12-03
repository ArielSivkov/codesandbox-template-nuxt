// בדיקת חפיפה לאדפטרי lab 84+: תיבות (AABB) של כל רשת/מופע בקואורדינטות העוגן; שני קבצים שונים עם אותו עוגן (E,N) לא חופפים ביותר מ-0.05 מ' בשלושת הצירים. המדרכה (103) והענן הסרוק (93-iriya) מוחרגים.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-overlap), נכתבה מחדש ע"י קלוד: THREE ו-scene לא היו בטווח, מופעים נספרו כאחד, עוגנים שונים הושוו כאילו זהים.
'use strict';
const fs = require('fs');
const path = require('path');
const { makeTHREE } = require('./lab-fake-three');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const SKIP = new Set(['93-iriya-scan-cloud.js', '103-haerez-sidewalk.js']);
const files = fs.readdirSync(dir).filter(f => /^\d+-.*\.js$/.test(f) && parseInt(f, 10) >= 84 && !SKIP.has(f)).sort();
const boxes = [];
let ok = 0;
function half(geo, rot) {
  const p = geo && geo.parameters; if (!p) return null;
  let h = null;
  if (p.width !== undefined && p.depth !== undefined) h = [p.width / 2, p.height / 2, p.depth / 2];
  else if (p.radiusTop !== undefined) { const r = Math.max(p.radiusTop, p.radiusBottom); h = [r, p.height / 2, r]; }
  if (h && rot && Math.abs(Math.abs(rot.x) - Math.PI / 2) < 1e-3) h = [h[0], h[2], h[1]];
  if (h && rot && Math.abs(Math.abs(rot.z) - Math.PI / 2) < 1e-3) h = [h[1], h[0], h[2]];
  return h;
}
for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  try {
    const THREE = makeTHREE([]);
    const defs = [];
    const YZW = { register(d) { defs.push(d); } };
    const window = { YZW_placeITM(g, E, N) {
      if (!Number.isFinite(E) || !Number.isFinite(N)) throw new Error(`E/N לא סופיים: ${E}, ${N}`);
      g.traverse(m => {
        if (!m.isMesh || m.geometry.offset) return;
        const h = half(m.geometry, m.rotation); if (!h) return;
        const ps = m.isInstancedMesh ? (m.instT || []) : [m.position];
        for (const t of ps) {
          if (!t || !Number.isFinite(t.x)) continue;
          boxes.push({ file, E, N, c: [(g.position.x || 0) + t.x, (g.position.y || 0) + t.y, (g.position.z || 0) + t.z], h: m.isInstancedMesh && t.sy ? [h[0], h[1] * t.sy, h[2]] : h });
        }
      });
      return g;
    } };
    new Function('THREE', 'YZW', 'window', src)(THREE, YZW, window);
    if (!defs.length) throw new Error('לא נרשם אדפטר');
    for (const d of defs) d.init({ scene: new THREE.Group() });
    ok++;
  } catch (e) { console.error('FAIL ' + file + ': ' + e.message); }
}
const conflicts = [];
for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
  const a = boxes[i], b = boxes[j];
  if (a.file === b.file || a.E !== b.E || a.N !== b.N) continue;
  const o = [0, 1, 2].map(k => a.h[k] + b.h[k] - Math.abs(a.c[k] - b.c[k]));
  if (o.every(v => v > 0.05)) conflicts.push(`${a.file} ↔ ${b.file}: ${o.map(v => v.toFixed(2)).join(',')} מ'`);
}
const uniq = [...new Set(conflicts)];
if (uniq.length) console.error(uniq.join('\n'));
console.log(`lab overlap: ${ok} files, ${boxes.length} boxes, ${uniq.length} overlaps`);
process.exit(!uniq.length && ok === files.length && ok > 0 ? 0 : 1);
