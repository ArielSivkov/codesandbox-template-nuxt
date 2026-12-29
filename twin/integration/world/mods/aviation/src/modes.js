/* ESH27 aviation — modes.js : plug-in modes for the game (jet fighter, spaceship) + the world adapter.
 *
 *   import { makeWorld, createJetMode, createShipMode } from '…/aviation/src/modes.js';
 *   const world = makeWorld({ frame, far, city: W27 (optional), runway });
 *   const jet = createJetMode({ THREE, scene, world, frame, controls, hud });
 *   jet.enter({ x, y, z, heading, speed, onGround, throttle });   // heading: grid degrees (0 = −z = north)
 *   each frame:  jet.update(dt, input?)  → physics (fixed 1/120 s inside); input defaults to controls.poll(dt)
 *                jet.updateCamera(dt, camera)  → writes camera.position/quaternion (float64 local frame)
 *                jet.hudData()  → plain object (speed kt/km/h, alt, heading, G, AoA, stall …)  — hud.update() is called for you
 *   jet.exit();  jet.sim is the JetSim, jet.object the THREE.Group, jet.rig the CameraRig.
 * The ship mode has the same shape. Both never touch the game's own DOM. */
import { JetSim, FIGHTER } from './jet.js';
import { ShipSim, SHIP } from './spaceship.js';
import { makeJet, makeShip } from './models.js';
import { CameraRig } from './camera.js';

/** World for the sims. city: the game's W27 (W.H, W.collide, W.bounds) or null. runway: {x, z, len, wid, heading (grid deg), y}. */
export function makeWorld(opts = {}) {
  const { frame, far = null, city = null, runway = null } = (opts && typeof opts === 'object') ? opts : {};
  const fr = frame && Number.isFinite(frame.R) && frame.center ? frame : { R: 6371000, center: { x: 0, y: -6371000, z: 0 }, gamma: 0 };
  const R = fr.R, center = fr.center;
  const rwy = runway && Number.isFinite(runway.x) && Number.isFinite(runway.z) && Number.isFinite(runway.len) && Number.isFinite(runway.wid) && Number.isFinite(runway.y)
    ? { ...runway, c: Math.cos((Number.isFinite(runway.heading) ? runway.heading : 0) * Math.PI / 180), s: Math.sin((Number.isFinite(runway.heading) ? runway.heading : 0) * Math.PI / 180) }
    : null;
  const inCity = (x, z) => city && city.ready && city.bounds && x > city.bounds.minx && x < city.bounds.maxx && z > city.bounds.minz && z < city.bounds.maxz;
  return {
    center, R, frame: fr,
    surface(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return { y: 0, type: 'water' };
      if (rwy) { const dx = x - rwy.x, dz = z - rwy.z, a = dx * rwy.s - dz * rwy.c, b = dx * rwy.c + dz * rwy.s; // along / across
        if (Math.abs(a) < rwy.len / 2 + 60 && Math.abs(b) < rwy.wid / 2 + 20) return { y: rwy.y, type: Math.abs(a) < rwy.len / 2 && Math.abs(b) < rwy.wid / 2 ? 'runway' : 'ground' }; }
      if (inCity(x, z) && typeof city.H === 'function') { try { const h = city.H(x, z); if (Number.isFinite(h)) return { y: Math.max(h, 0), type: h < -0.5 ? 'water' : 'ground' }; } catch (_) {} }
      if (far && typeof far.surface === 'function') { try { const s = far.surface(x, z); if (s && Number.isFinite(s.y)) return s; } catch (_) {} }
      return { y: 0, type: 'water' };
    },
    collide(x, y, z) { if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !inCity(x, z) || typeof city.collide !== 'function' || y > 400) return false; try { const c = city.collide(x, z, 3, y - 1.2, y + 1.2); return !!(c && c.hit); } catch (_) { return false; } },
  };
}

function bodyUp(sim) { return sim._up ? sim._up(sim.pos, {}) : sim.up(sim.pos, {}); }
function disposeObject(scene, obj) {
  if (!obj || obj._yzwDisposed) return;
  obj._yzwDisposed = true;
  try {
    if (scene && typeof scene.remove === 'function' && obj.parent === scene) scene.remove(obj);
    else if (obj.parent && typeof obj.parent.remove === 'function') obj.parent.remove(obj);
  } catch (_) {}
  const geos = new Set(), mats = new Set(), texs = new Set();
  if (typeof obj.traverse === 'function') {
    try {
      obj.traverse(o => {
        if (!o) return;
        if (o.geometry) geos.add(o.geometry);
        if (o.material) {
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of ms) { if (!m) continue; mats.add(m); if (m.map) texs.add(m.map); }
        }
      });
    } catch (_) {}
  }
  texs.forEach(t => { try { t && t.dispose && t.dispose(); } catch (_) {} });
  geos.forEach(g => { try { g && g.dispose && g.dispose(); } catch (_) {} });
  mats.forEach(m => { try { m && m.dispose && m.dispose(); } catch (_) {} });
}

export function createJetMode(opts) {
  if (!opts || typeof opts !== 'object' || !opts.THREE) return null;
  const { THREE: T, scene, world, frame, controls = null, hud = null, params = FIGHTER, onEvent = null } = opts;
  const sim = new JetSim(params, world), obj = makeJet(T), rig = new CameraRig(T);
  if (!obj) return null;
  obj.visible = false;
  if (scene && typeof scene.add === 'function') {
    try { scene.add(obj); } catch (_) { disposeObject(null, obj); return null; }
  }
  let start = null, pose = null, lastInp = {}, disposed = false;
  const api = {
    name: 'jet', sim, object: obj, rig,
    enter(o = {}) { if (disposed) return api; o = o && typeof o === 'object' ? o : {}; start = { ...o }; sim.reset(o); obj.visible = true; rig.ok = false; if (controls) { controls.setMode('jet'); controls.setThrottle(o.throttle != null ? o.throttle : sim.thr); } return api; },
    exit() { obj.visible = false; },
    update(dt, input) {
      if (disposed) return api;
      if (!Number.isFinite(dt) || dt < 0) dt = 0;
      const inp = (input && typeof input === 'object' ? input : null) || (controls ? controls.poll(dt) : {}); lastInp = inp;
      const e = (inp.edges && typeof inp.edges.has === 'function') ? inp.edges : new Set();
      if (e.has('view')) rig.toggle(); if (e.has('fbw')) sim.fbw = !sim.fbw; if (e.has('reset') && start) api.enter(start);
      if (inp.look && Number.isFinite(inp.look.dx) && Number.isFinite(inp.look.dy)) { rig.look.yaw -= inp.look.dx * 0.006; rig.look.pitch = Math.max(-1.2, Math.min(1.2, rig.look.pitch + inp.look.dy * 0.004)); }
      if ((!inp.look || (!inp.look.dx && !inp.look.dy)) && dt > 0) { rig.look.yaw *= Math.exp(-dt * 0.8); rig.look.pitch *= Math.exp(-dt * 0.8); }
      sim.update(dt, inp);
      for (const ev of sim.events) { if (typeof onEvent === 'function') { try { onEvent(ev, api); } catch (_) {} } } sim.events.length = 0;
      pose = sim.renderPose(pose || undefined);
      obj.position.set(pose.pos.x, pose.pos.y, pose.pos.z); obj.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
      const u = obj.userData, ab = sim.ab, en = sim.eng; u.flame.visible = en > 0.55 || ab > 0.05; u.flame.scale.set(0.7 + 0.5 * ab, 0.7 + 0.5 * ab, 0.25 + 0.4 * en + 1.1 * ab * (0.9 + Math.random() * 0.2));
      u.flameOuter.material.opacity = 0.15 + 0.5 * ab; u.gear.visible = sim.gear; obj.visible = rig.view !== 'cockpit';
      if (controls) controls.sync({ gear: sim.gear, fbw: sim.fbw, view: rig.view });
      return api;
    },
    updateCamera(dt, camera) { if (disposed) return rig.pos; if (!Number.isFinite(dt) || dt < 0) dt = 0; if (!pose) pose = sim.renderPose(); const up = bodyUp(sim), s = sim.world.surface(pose.pos.x, pose.pos.z);
      rig.update(dt, pose, up, { dist: 26, height: 6.5, eye: obj.userData.eye, ahead: 10, stiff: 4, minY: (s && Number.isFinite(s.y) ? s.y : 0) + 1.5 }); if (camera) rig.apply(camera); return rig.pos; },
    hudData(extra = {}) { const d = sim.hud(frame ? frame.gamma : 0); d.mode = 'jet'; d.view = rig.view;
      const v = sim.vel, q = new T.Quaternion(sim.q.x, sim.q.y, sim.q.z, sim.q.w).invert(), vb = new T.Vector3(v.x, v.y, v.z).applyQuaternion(q);
      if (-vb.z > 1) d.fpm = { x: Math.atan2(vb.x, -vb.z) * 57.2958, y: Math.atan2(vb.y, -vb.z) * 57.2958 };
      if (extra && typeof extra === 'object') Object.assign(d, extra); if (hud && typeof hud.update === 'function') { try { hud.update(d); } catch (_) {} } return d; },
    dispose() { if (disposed) return; disposed = true; disposeObject(scene, obj); },
  };
  return api;
}

export function createShipMode(opts) {
  if (!opts || typeof opts !== 'object' || !opts.THREE) return null;
  const { THREE: T, scene, world, frame, controls = null, hud = null, params = SHIP, onEvent = null } = opts;
  const sim = new ShipSim(params, world), obj = makeShip(T), rig = new CameraRig(T);
  if (!obj) return null;
  obj.visible = false;
  if (scene && typeof scene.add === 'function') {
    try { scene.add(obj); } catch (_) { disposeObject(null, obj); return null; }
  }
  let start = null, pose = null, disposed = false; const WARPS = [1, 10, 100, 1000];
  const api = {
    name: 'ship', sim, object: obj, rig,
    enter(o = {}) { if (disposed) return api; o = o && typeof o === 'object' ? o : {}; start = { ...o }; sim.reset(o); if (o.vel && Number.isFinite(o.vel.x) && Number.isFinite(o.vel.y) && Number.isFinite(o.vel.z)) sim.vel = { x: o.vel.x, y: o.vel.y, z: o.vel.z }; sim.warp = 1; obj.visible = true; rig.ok = false; if (controls) controls.setMode('ship'); return api; },
    exit() { obj.visible = false; },
    update(dt, input) {
      if (disposed) return api;
      if (!Number.isFinite(dt) || dt < 0) dt = 0;
      const inp = (input && typeof input === 'object' ? input : null) || (controls ? controls.poll(dt) : {});
      const e = (inp.edges && typeof inp.edges.has === 'function') ? inp.edges : new Set();
      if (e.has('view')) rig.toggle(); if (e.has('reset') && start) api.enter(start);
      if (e.has('warp')) { sim.warp = WARPS[(WARPS.indexOf(sim.warp) + 1) % WARPS.length]; if (!sim.newtonian) sim.warp = 1; }
      if (inp.look && Number.isFinite(inp.look.dx) && Number.isFinite(inp.look.dy)) { rig.look.yaw -= inp.look.dx * 0.006; rig.look.pitch = Math.max(-1.3, Math.min(1.3, rig.look.pitch + inp.look.dy * 0.004)); }
      sim.update(dt, inp); if (!sim.newtonian) sim.warp = 1;
      for (const ev of sim.events) { if (typeof onEvent === 'function') { try { onEvent(ev, api); } catch (_) {} } } sim.events.length = 0;
      pose = sim.renderPose(pose || undefined);
      obj.position.set(pose.pos.x, pose.pos.y, pose.pos.z); obj.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
      const u = obj.userData, th = Math.max(sim.thrustOn, inp.thrust > 0 ? 0.3 : 0); for (const c of u.thrusters) { c.visible = th > 0.02; c.scale.set(1, 0.3 + th * 1.6 * (0.9 + Math.random() * 0.2), 1); }
      const hf = Math.min(1, sim.heat / 1.5e6), fl = 0.85 + Math.random() * 0.15; u.plasma.userData.mats[0].opacity = hf * 0.45 * fl; u.plasma.userData.mats[1].opacity = hf * 0.8 * fl; u.plasma.visible = hf > 0.02; obj.visible = rig.view !== 'cockpit';
      if (controls) controls.sync({ dampers: sim.dampers, newtonian: sim.newtonian, warp: sim.warp, view: rig.view });
      return api;
    },
    updateCamera(dt, camera) { if (disposed) return rig.pos; if (!Number.isFinite(dt) || dt < 0) dt = 0; if (!pose) pose = sim.renderPose(); const up = sim.up(sim.pos, {});
      const alt = sim.altitude(), s = alt < 30000 ? sim.world.surface(pose.pos.x, pose.pos.z) : null;
      const sp = Math.min(1, Math.max(0, (alt - 30000) / 70000));   // in space: higher, further back, looking past the ship
      rig.update(dt, pose, up, { dist: 34 + 26 * sp, height: 9 + 13 * sp, eye: obj.userData.eye, ahead: 14 + 90 * sp, stiff: 3, minY: s && Number.isFinite(s.y) ? s.y + 2 : undefined }); if (camera) rig.apply(camera); return rig.pos; },
    hudData(extra = {}) { const d = sim.hud(frame ? frame.gamma : 0); d.mode = 'ship'; d.view = rig.view; if (extra && typeof extra === 'object') Object.assign(d, extra); if (hud && typeof hud.update === 'function') { try { hud.update(d); } catch (_) {} } return d; },
    dispose() { if (disposed) return; disposed = true; disposeObject(scene, obj); },
  };
  return api;
}
