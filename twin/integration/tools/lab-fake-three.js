// THREE מזויף משותף לבדיקות lab (dispose, instances, placeITM). Node בלבד.
'use strict';
function makeTHREE(created) {
  function Base() {
    this.children = []; this.parent = null;
    this.position = { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, x: 0, y: 0, z: 0 }; this.rotation = { set() {}, x: 0, y: 0, z: 0 };
    this.scale = { set() {}, x: 1, y: 1, z: 1 };
  }
  Base.prototype.add = function (...c) { c.forEach(x => { x.parent = this; this.children.push(x); }); return this; };
  Base.prototype.remove = function (c) { this.children = this.children.filter(x => x !== c); c.parent = null; return this; };
  Base.prototype.traverse = function (f) { f(this); this.children.forEach(c => c.traverse && c.traverse(f)); };
  Base.prototype.dispose = function () { this.disposed = true; };
  Base.prototype.setMatrixAt = function (i, m) { (this.setIdx = this.setIdx || []).push(i); (this.instT = this.instT || []).push(Object.assign({}, m && m.t)); }; Base.prototype.setColorAt = function () {};
  for (const k of ['rotateX', 'rotateY', 'rotateZ', 'makeRotationY', 'makeRotationX', 'makeScale',
    'multiply', 'setPosition', 'copy', 'clone', 'computeVertexNormals', 'setHex', 'setHSL']) {
    Base.prototype[k] = function () { return this; };
  }
  // הזזות נשמרות כדי שבדיקות יוכלו לוודא שחפצים עומדים על הקרקע (טיוטת qwen, t:lab-test-ground2, תוקנה)
  Base.prototype.translate = function (x, y, z) { const o = this.offset = this.offset || { x: 0, y: 0, z: 0 }; o.x += x; o.y += y; o.z += z; return this; };
  Base.prototype.makeTranslation = function (x, y, z) { this.t = { x, y, z }; return this; };
  // set שומר x,y,z מספריים, ו-compose שומר הזזה וקנה מידה אנכי (sy) – כדי שבדיקת הקרקע תראה תיבות 1×1×1 מוקטנות (עמדת השחמט, 93)
  Base.prototype.set = function (x, y, z) { if (typeof x === 'number' && typeof y === 'number') { this.x = x; this.y = y; if (typeof z === 'number') this.z = z; } return this; };
  Base.prototype.compose = function (p, q, sc) { this.t = { x: (p && p.x) || 0, y: (p && p.y) || 0, z: (p && p.z) || 0, sy: sc && typeof sc.y === 'number' ? sc.y : 1 }; return this; };
  const PARAMS = { BoxGeometry: ['width', 'height', 'depth'], CylinderGeometry: ['radiusTop', 'radiusBottom', 'height'],
    SphereGeometry: ['radius'], PlaneGeometry: ['width', 'height'] };
  const T = {};
  const geomOrMat = /Geometry$|Material$|Texture$/;
  for (const name of ['Group', 'Mesh', 'InstancedMesh', 'BoxGeometry', 'CylinderGeometry', 'SphereGeometry', 'PlaneGeometry',
    'TorusGeometry', 'ExtrudeGeometry', 'Shape', 'MeshStandardMaterial', 'MeshBasicMaterial', 'CanvasTexture', 'Matrix4',
    'Vector3', 'Color', 'Object3D', 'Quaternion', 'Euler']) {
    T[name] = function (a, b) {
      Base.call(this);
      if (name === 'Mesh' || name === 'InstancedMesh') { this.isMesh = true; this.geometry = a; this.material = b; }
      if (name === 'InstancedMesh') { this.isInstancedMesh = true; this.count = arguments[2]; }
      if (/Geometry$/.test(name)) {
        this.scale = function () { return this; };
        if (PARAMS[name]) { const a = arguments; this.parameters = {}; PARAMS[name].forEach((k, i) => { this.parameters[k] = a[i]; }); }
      }
      if (geomOrMat.test(name)) created.push({ name, obj: this });
    };
    T[name].prototype = Object.create(Base.prototype);
  }
  // Shape: שיטות הנתיב של three האמיתי (moveTo/lineTo/עקומות) מחזירות this – לטיוטות שבונות צורה (405)
  for (const k of ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'absarc', 'closePath']) T.Shape.prototype[k] = function () { return this; };
  T.DoubleSide = 2; T.FrontSide = 0;
  return T;
}
module.exports = { makeTHREE };
