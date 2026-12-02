// בדיקת dispose לאדפטרי lab 84–99: init מוסיף לסצנה, dispose מנקה הכול ומשחרר כל גאומטריה וחומר.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-dispose), נכתב מחדש ע"י קלוד (נתיב שגוי, children משותף בפרוטוטייפ, בדיקת שחרור ריקה).
'use strict';
const fs = require('fs');
const path = require('path');

const { makeTHREE } = require('./lab-fake-three');

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^(8[4-9]|9\d|1\d\d)-.*\.js$/.test(f)).sort();
const ids = new Set();
let ok = 0;
for (const file of files) {
  try {
    const created = [];
    const THREE = makeTHREE(created);
    const defs = [];
    const YZW = { register(d) {
      if (typeof d.id !== 'string' || typeof d.order !== 'number') throw new Error('id/order חסרים');
      if (ids.has(d.id)) throw new Error('id כפול: ' + d.id);
      ids.add(d.id); defs.push(d);
    } };
    const window = {};
    new Function('THREE', 'YZW', 'window', fs.readFileSync(path.join(dir, file), 'utf8'))(THREE, YZW, window);
    if (!defs.length) throw new Error('לא נרשם אדפטר');
    for (const d of defs) {
      const scene = new THREE.Group();
      d.init({ scene });
      if (!scene.children.length) throw new Error('init לא הוסיף לסצנה');
      d.dispose({ scene });
      if (scene.children.length) throw new Error('dispose לא הסיר מהסצנה');
    }
    const leak = created.filter(c => c.name !== 'CanvasTexture' && !c.obj.disposed);
    if (leak.length) throw new Error('לא שוחררו: ' + leak.map(c => c.name).join(','));
    console.log('OK ' + file); ok++;
  } catch (e) { console.error('FAIL ' + file + ': ' + e.message); }
}
console.log(`lab dispose: ${ok}/${files.length}`);
process.exit(ok === files.length && files.length > 0 ? 0 : 1);
