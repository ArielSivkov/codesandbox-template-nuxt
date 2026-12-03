// בדיקת קרקע לאדפטרי lab 84+: שום רשת לא יורדת מתחת לקרקע המקומית (y<-0.02 מ').
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-ground), נכתב מחדש ע"י קלוד (scene לא מוגדר, האדפטרים קוראים window.YZW_placeITM, הורים לא נספרו).
// הרחבה ל-84 ומעלה: טיוטת ענן t:lab-test-ground-all (qwen2.5-coder), נבדקה ע"י קלוד.
// מגבלה: סיבובים לא נספרים (THREE מזויף); PlaneGeometry נחשב שטוח על הקרקע.
'use strict';
const fs = require('fs');
const path = require('path');
const { makeTHREE } = require('./lab-fake-three');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^\d+-.*\.js$/.test(f) && parseInt(f, 10) >= 84).sort();
const TOL = -0.02;
function halfH(g) {
  const p = g && g.parameters; if (!p) return 0;
  if (p.radius != null && p.height == null) return p.radius;
  if (p.height != null && p.radiusTop == null && p.width != null && p.depth == null) return 0; // Plane
  return p.height != null ? p.height / 2 : 0;
}
let ok = 0;
let skipped = 0;
for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  // ענן נקודות (Points) נטען אסינכרונית ואין לו רשתות – מחוץ לבדיקה הזו (93-iriya-scan-cloud)
  if (/\.Points\b/.test(src) && !/Mesh\(/.test(src)) { console.log('SKIP ' + file + ' (ענן נקודות)'); skipped++; continue; }
  try {
    const THREE = makeTHREE([]);
    const defs = [];
    const YZW = { register(d) { defs.push(d); } };
    let cur = null;
    const window = { YZW_placeITM(g) { cur.add(g); return g; } };
    new Function('THREE', 'YZW', 'window', src)(THREE, YZW, window);
    if (!defs.length) throw new Error('לא נרשם אדפטר');
    const bad = [];
    for (const d of defs) {
      const scene = new THREE.Group(); cur = scene;
      d.init({ scene });
      let meshes = 0; scene.traverse(o => { if (o.isMesh) meshes++; });
      if (!meshes) throw new Error('אין רשתות בסצנה');
      scene.traverse(o => {
        if (!o.isMesh) return;
        let y = 0; for (let n = o; n && n !== scene; n = n.parent) y += (n.position && n.position.y) || 0;
        const off = (o.geometry && o.geometry.offset && o.geometry.offset.y) || 0, hh = halfH(o.geometry);
        const ys = o.isInstancedMesh && o.instT ? o.instT.map(t => [t.y || 0, t.sy == null ? 1 : t.sy]) : [[0, 1]];
        for (const [iy, sy] of ys) { const low = y + iy + (off - hh) * sy; if (low < TOL) bad.push(low.toFixed(3)); }
      });
    }
    if (bad.length) throw new Error('מתחת לקרקע: ' + bad.slice(0, 5).join(', ') + (bad.length > 5 ? ` (+${bad.length - 5})` : ''));
    console.log('OK ' + file); ok++;
  } catch (e) { console.error('FAIL ' + file + ': ' + e.message); }
}
console.log(`lab ground: ${ok}/${files.length - skipped}` + (skipped ? ` (דילוג: ${skipped})` : ''));
process.exit(ok === files.length - skipped && ok > 0 ? 0 : 1);
