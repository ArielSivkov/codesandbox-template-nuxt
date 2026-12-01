// בדיקת dispose לאדפטרי lab 84–99: init מוסיף לסצנה, dispose מנקה הכול ומשחרר כל גאומטריה וחומר.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-test-dispose), נכתב מחדש ע"י קלוד (נתיב שגוי, children משותף בפרוטוטייפ, בדיקת שחרור ריקה).
'use strict';
const fs = require('fs');
const path = require('path');

function makeTHREE(created) {
  function Base() {
    this.children = []; this.parent = null;
    this.position = { set() {}, x: 0, y: 0, z: 0 }; this.rotation = { set() {}, x: 0, y: 0, z: 0 };
    this.scale = { set() {}, x: 1, y: 1, z: 1 };
  }
  Base.prototype.add = function (...c) { c.forEach(x => { x.parent = this; this.children.push(x); }); return this; };
  Base.prototype.remove = function (c) { this.children = this.children.filter(x => x !== c); c.parent = null; return this; };
  Base.prototype.traverse = function (f) { f(this); this.children.forEach(c => c.traverse && c.traverse(f)); };
  Base.prototype.dispose = function () { this.disposed = true; };
  Base.prototype.setMatrixAt = function () {}; Base.prototype.setColorAt = function () {};
  for (const k of ['rotateX', 'rotateY', 'rotateZ', 'translate', 'makeTranslation', 'makeRotationY', 'makeRotationX', 'makeScale',
    'multiply', 'compose', 'setPosition', 'copy', 'set', 'clone', 'computeVertexNormals', 'setHex', 'setHSL']) {
    Base.prototype[k] = function () { return this; };
  }
  const T = {};
  const geomOrMat = /Geometry$|Material$|Texture$/;
  for (const name of ['Group', 'Mesh', 'InstancedMesh', 'BoxGeometry', 'CylinderGeometry', 'SphereGeometry', 'PlaneGeometry',
    'TorusGeometry', 'ExtrudeGeometry', 'Shape', 'MeshStandardMaterial', 'MeshBasicMaterial', 'CanvasTexture', 'Matrix4',
    'Vector3', 'Color', 'Object3D', 'Quaternion', 'Euler']) {
    T[name] = function (a, b) {
      Base.call(this);
      if (name === 'Mesh' || name === 'InstancedMesh') { this.isMesh = true; this.geometry = a; this.material = b; }
      if (/Geometry$/.test(name)) this.scale = function () { return this; };
      if (geomOrMat.test(name)) created.push({ name, obj: this });
    };
    T[name].prototype = Object.create(Base.prototype);
  }
  T.DoubleSide = 2; T.FrontSide = 0;
  return T;
}

const dir = path.join(__dirname, '..', 'world', 'adapters', 'lab');
const files = fs.readdirSync(dir).filter(f => /^(8[4-9]|9\d)-.*\.js$/.test(f)).sort();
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
