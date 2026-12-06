/* ESH27 aviation — camera.js : chase + cockpit cameras for the jet and the ship (three.js objects injected).
 * The rig works in float64 local coordinates (rig.pos is a THREE.Vector3 whose numbers are JS doubles);
 * the far field is drawn camera-relative from it, the near scene uses it directly. */
export class CameraRig {
  constructor(T) {
    this.T = T || null; this.view = 'chase'; this.ok = false; this.look = { yaw: 0, pitch: 0 };
    this.valid = !!(T && typeof T.Vector3 === 'function' && typeof T.Quaternion === 'function' && typeof T.Matrix4 === 'function');
    if (!this.valid) { this.pos = { x: 0, y: 0, z: 0 }; this.q = { x: 0, y: 0, z: 0, w: 1 }; return; }
    this.pos = new T.Vector3(); this.q = new T.Quaternion(); this._sq = new T.Quaternion();
    this._m = new T.Matrix4(); this._v = new T.Vector3(); this._u = new T.Vector3(); this._t = new T.Vector3(); this._e = new T.Vector3();
  }
  toggle() { this.view = this.view === 'chase' ? 'cockpit' : 'chase'; this.ok = false; return this.view; }
  /** pose: {pos:{x,y,z}, q:{x,y,z,w}} (render-interpolated); up: local radial up {x,y,z}; o: {dist, height, eye: Vector3, ahead} */
  update(dt, pose, up, o = {}) {
    if (!this.valid) return this;
    o = o && typeof o === 'object' ? o : {};
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (!pose || !pose.pos || !pose.q ||
        !Number.isFinite(pose.pos.x) || !Number.isFinite(pose.pos.y) || !Number.isFinite(pose.pos.z) ||
        !Number.isFinite(pose.q.x) || !Number.isFinite(pose.q.y) || !Number.isFinite(pose.q.z) || !Number.isFinite(pose.q.w)) return this;
    const T = this.T, bq = this._bq || (this._bq = new T.Quaternion());
    const qLenSq = pose.q.x * pose.q.x + pose.q.y * pose.q.y + pose.q.z * pose.q.z + pose.q.w * pose.q.w;
    if (!(qLenSq > 1e-12)) bq.set(0, 0, 0, 1);
    else { const inv = 1 / Math.sqrt(qLenSq); bq.set(pose.q.x * inv, pose.q.y * inv, pose.q.z * inv, pose.q.w * inv); }
    const lookYaw = this.look && Number.isFinite(this.look.yaw) ? this.look.yaw : 0;
    const lookPitch = this.look && Number.isFinite(this.look.pitch) ? Math.max(-1.5, Math.min(1.5, this.look.pitch)) : 0;
    if (this.view === 'cockpit') {
      const rawEye = o.eye && Number.isFinite(o.eye.x) && Number.isFinite(o.eye.y) && Number.isFinite(o.eye.z) ? o.eye : new T.Vector3(0, 1, -4);
      const e = this._e.copy(rawEye).applyQuaternion(bq); this.pos.set(pose.pos.x + e.x, pose.pos.y + e.y, pose.pos.z + e.z);
      this.q.copy(bq); if ((lookYaw || lookPitch) && typeof T.Euler === 'function') { const lq = new T.Quaternion().setFromEuler(new T.Euler(lookPitch, lookYaw, 0, 'YXZ')); this.q.multiply(lq); }
      this.ok = true; return this;
    }
    // chase: smoothed body orientation (lazy roll), up blended toward the local vertical
    const stiff = Number.isFinite(o.stiff) && o.stiff > 0 ? Math.min(o.stiff, 1e4) : 5;
    if (!this.ok) this._sq.copy(bq); else if (dt > 0) this._sq.slerp(bq, 1 - Math.exp(-Math.min(dt, 10) * stiff));
    const dist = Number.isFinite(o.dist) && o.dist > 0 ? Math.min(o.dist, 1e7) : 24;
    const h = Number.isFinite(o.height) ? Math.max(-1e6, Math.min(1e6, o.height)) : 5;
    const back = this._v.set(0, 0, 1).applyQuaternion(this._sq), bu = this._u.set(0, 1, 0).applyQuaternion(this._sq);
    const ux = up && Number.isFinite(up.x) ? up.x : 0, uy = up && Number.isFinite(up.y) ? up.y : 1, uz = up && Number.isFinite(up.z) ? up.z : 0;
    const U = this._t.set(ux, uy, uz); bu.lerp(U, 0.55);
    if (bu.lengthSq() < 1e-8) bu.set(0, 1, 0); else bu.normalize();
    // orbit the camera around the vehicle when the user drags (look.yaw / look.pitch)
    if (lookYaw || lookPitch) {
      const ax = new T.Vector3().crossVectors(bu, back);
      if (ax.lengthSq() < 1e-8) ax.set(1, 0, 0); else ax.normalize();
      back.applyAxisAngle(bu, lookYaw).applyAxisAngle(ax, -lookPitch);
    }
    this.pos.set(pose.pos.x + back.x * dist + bu.x * h, pose.pos.y + back.y * dist + bu.y * h, pose.pos.z + back.z * dist + bu.z * h);
    const ah = Number.isFinite(o.ahead) ? Math.max(-1e6, Math.min(1e6, o.ahead)) : 8, fwd = new T.Vector3(0, 0, -1).applyQuaternion(this._sq);
    const target = new T.Vector3(pose.pos.x + fwd.x * ah + bu.x * h * 0.25, pose.pos.y + fwd.y * ah + bu.y * h * 0.25, pose.pos.z + fwd.z * ah + bu.z * h * 0.25);
    if (Number.isFinite(o.minY) && this.pos.y < o.minY) this.pos.y = o.minY;
    // orientation from (target − pos) with up = bu (float64 subtraction first)
    const z = new T.Vector3(this.pos.x - target.x, this.pos.y - target.y, this.pos.z - target.z);
    if (z.lengthSq() < 1e-8) z.set(0, 0, 1); else z.normalize();
    const x = new T.Vector3().crossVectors(bu, z);
    if (x.lengthSq() < 1e-8) x.crossVectors(Math.abs(z.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0), z);
    x.normalize();
    const y = new T.Vector3().crossVectors(z, x);
    this._m.makeBasis(x, y, z); this.q.setFromRotationMatrix(this._m); this.ok = true; return this;
  }
  apply(camera) {
    if (!this.valid || !camera || !camera.position || !camera.quaternion) return;
    if (typeof camera.position.copy !== 'function' || typeof camera.quaternion.copy !== 'function') return;
    if (!Number.isFinite(this.pos.x) || !Number.isFinite(this.pos.y) || !Number.isFinite(this.pos.z)) return;
    if (!Number.isFinite(this.q.x) || !Number.isFinite(this.q.y) || !Number.isFinite(this.q.z) || !Number.isFinite(this.q.w)) return;
    camera.position.copy(this.pos); camera.quaternion.copy(this.q); if (typeof camera.updateMatrixWorld === 'function') camera.updateMatrixWorld();
  }
}
