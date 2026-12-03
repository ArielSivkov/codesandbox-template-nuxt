// בדיקת מידות לאדפטרי lab 84+ (הטווח הורחב מ-100 לפי משימת ענן t:lab-test-sizes-84; טיוטת הענן נדחתה, השינוי נעשה ידנית): כל פרמטר גיאומטריה קיים (width/height/depth/radius/radiusTop/radiusBottom) מספר סופי בין 0.002 ל-120 (משבצות השחמט ב-93 בעובי 4 מ"מ) מ' (הטווח 40 מהמפרט נדחה: מדרכת הארז 103 באורך 60 מ'),
// וכל InstancedMesh עם count שלם 1..500.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-sizes), תוקנה ע"י קלוד: checkSizes החזירה undefined לגיאומטריה בלי פרמטרים (נספר ככישלון), בדיקת קרקע כפולה הוסרה.
'use strict';
const fs = require('fs');
const path = require('path');
const { makeTHREE } = require('./lab-fake-three');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^\d+-.*\.js$/.test(f) && parseInt(f, 10) >= 84).sort();
let skipped = 0;
const KEYS = ['width', 'height', 'depth', 'radius', 'radiusTop', 'radiusBottom'];
let ok = 0;
for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  // ענן נקודות (Points) – אין רשתות, מחוץ לבדיקה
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
      let meshes = 0;
      scene.traverse(o => {
        if (!o.isMesh) return; meshes++;
        const p = (o.geometry && o.geometry.parameters) || {};
        for (const k of KEYS) if (k in p) {
          const v = p[k];
          if (typeof v !== 'number' || !Number.isFinite(v) || v < 0.002 || v > 120) bad.push(`${k}=${v}`);
        }
        if (o.isInstancedMesh) {
          const c = o.count;
          if (!Number.isInteger(c) || c < 1 || c > 500) bad.push(`count=${c}`);
        }
      });
      if (!meshes) throw new Error('אין רשתות בסצנה');
    }
    if (bad.length) throw new Error('מידה מחוץ לטווח: ' + bad.slice(0, 5).join(', ') + (bad.length > 5 ? ` (+${bad.length - 5})` : ''));
    console.log('OK ' + file); ok++;
  } catch (e) { console.error('FAIL ' + file + ': ' + e.message); }
}
console.log(`lab sizes: ${ok}/${files.length - skipped}` + (skipped ? ` (דילוג: ${skipped})` : ''));
process.exit(ok === files.length - skipped && ok > 0 ? 0 : 1);
