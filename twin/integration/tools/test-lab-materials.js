// בדיקת חומרים לאדפטרי lab 84+: לכל רשת חומר (אובייקט או מערך לא ריק); roughness/metalness – מספר סופי 0..1; color מספרי – שלם 0..0xffffff.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-materials2), תוקנה ע"י קלוד: THREE שימש לפני הגדרתו, ספירת חומרים תקינים שגויה.
'use strict';
const fs = require('fs');
const path = require('path');
const { makeTHREE } = require('./lab-fake-three');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^\d+-.*\.js$/.test(f) && parseInt(f, 10) >= 84).sort();
let ok = 0, skipped = 0, total = 0, good = 0;
const in01 = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  if (/\.Points\b/.test(src) && !/Mesh\(/.test(src)) { console.log('SKIP ' + file + ' (ענן נקודות)'); skipped++; continue; }
  try {
    const THREE = makeTHREE([]);
    const Orig = THREE.MeshStandardMaterial;
    const opts = [];
    THREE.MeshStandardMaterial = function (o) { opts.push(o); return new Orig(o); };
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
      scene.traverse(o => {
        if (!o.isMesh) return;
        if (!o.material || (Array.isArray(o.material) && !o.material.length)) bad.push('רשת בלי חומר');
      });
    }
    for (const o of opts) {
      total++;
      const b0 = bad.length;
      if (o) {
        if (o.roughness != null && !in01(o.roughness)) bad.push('roughness=' + o.roughness);
        if (o.metalness != null && !in01(o.metalness)) bad.push('metalness=' + o.metalness);
        if (typeof o.color === 'number' && (!Number.isInteger(o.color) || o.color < 0 || o.color > 0xffffff)) bad.push('color=' + o.color);
      }
      if (bad.length === b0) good++;
    }
    if (bad.length) throw new Error(bad.slice(0, 5).join(', ') + (bad.length > 5 ? ` (+${bad.length - 5})` : ''));
    console.log('OK ' + file); ok++;
  } catch (e) { console.error('FAIL ' + file + ': ' + e.message); }
}
console.log(`lab materials: ${good}/${total} חומרים · ${ok}/${files.length - skipped} קבצים` + (skipped ? ` (דילוג: ${skipped})` : ''));
process.exit(ok === files.length - skipped && ok > 0 ? 0 : 1);
