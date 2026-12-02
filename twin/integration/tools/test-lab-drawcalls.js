// lab 84–99: לכל אדפטר לכל היותר 4 רשתות (תקציב קריאות ציור בטלפון).
// טיוטת qwen2.5-coder (מודל ענן), נסקרה ע"י פס הייצור ב – 01.12.2026.
const fs = require('fs');
const path = require('path');
const { makeTHREE } = require('./lab-fake-three');
const THREE = makeTHREE([]);
const MAX = 4;
const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^(8[4-9]|9\d|1\d\d)-.*\.js$/.test(f)).sort();
let ok = 0, fail = 0;
for (const file of files) {
  const src = fs.readFileSync(path.join(dir, file), 'utf8');
  const defs = [];
  new Function('THREE', 'YZW', 'window', src)(THREE, { register(d) { defs.push(d); } }, {});
  const scene = new THREE.Group();
  defs.forEach(d => d.init({ scene }));
  let n = 0;
  scene.traverse(o => { if (o.isMesh === true) n++; });
  if (!defs.length) { console.log(`FAIL ${file}: לא נרשם אדפטר`); fail++; }
  else if (n > MAX) { console.log(`FAIL ${file}: ${n} meshes`); fail++; }
  else { console.log(`OK ${file} ${n}`); ok++; }
}
console.log(`lab drawcalls: ${ok}/${ok + fail}`);
if (fail || !files.length) process.exit(1);
