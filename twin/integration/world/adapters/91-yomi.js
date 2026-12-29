/* 91-yomi.js: the daily work of the village residents (AI agents) and the list "מה חדש בעולם".
 * Reads data/yomi/places.json and the packs near the visitor. A pack is a data file, never code. Contract: tools/YOMI.md
 * Something missing or broken = nothing is shown: no notice, nothing thrown. The reasons are in YZYomi.report().errors
 * Address: ?yomi=0 off (host.js) | ?yomi=1 opens the list | ?yomi=<id> flies there, also when the pack is off | ?yomi=-<id> without this pack
 * ?pres=1: no button, no list, only packs with "pres": true. ?pres=1&yomi=1 brings all back, ?pres=1&yomi=<id> adds one pack.
 * Part 1 knows no window and no three.js: tools/yomi_check.mjs counts and checks with the same functions in node.
 */
(function (root) {
  'use strict';
  const NODE = typeof module === 'object' && !!module && !!module.exports;

  // ------------------------------------------------ part 1: what a pack may hold, and its triangles
  // Measured 27.12.2026 at ten places, phone tier, 360x800: up to 217,272 triangles and 155 draw calls (ceiling 250,000 and 120). So one call a pack.
  const LIM = { parts: 400, tris: 12000, calls: 1, bytes: 40960, r: 150, top: 12, days: 14, near: 500, far: 700 };
  const ID = /^(?!.*(orbital|occ-?1|sean-))[a-z][a-z0-9-]{2,30}$/;   // the Worker answers 404 to names with these three words
  const HOW = ['osm', 'photo', 'text'], TREES = ['round', 'palm', 'cypress'];
  const XZ = { x: [-150, 150], z: [-150, 150] };
  const PART = {   // field: [smallest, largest, default]. No default = must be there. pts: fewest points. All have also t, c (colour), b (basis)
    box: { ...XZ, y: [0, 12, 0], w: [0.02, 12], h: [0.02, 12], d: [0.02, 12], rot: [-360, 360, 0] },
    cyl: { ...XZ, y: [0, 12, 0], r: [0.01, 6], r2: [0, 6, null], h: [0.02, 12] },
    ball: { ...XZ, y: [0, 12, 0], r: [0.02, 6], h: [0.02, 12, null] },
    tree: { ...XZ, kind: TREES, h: [1, 12] },
    slab: { pts: 3, y: [0, 3, 0], h: [0.01, 1] },
    path: { pts: 2, y: [0.05, 0.5, 0.05], w: [0.3, 12] },
  };
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const sample = p => (NODE ? require('../js/itm.js') : root.ITM).itmToSample(p.E, p.N);   // real ITM -> frame of the ground tiles

  /** What is wrong with a pack, as "code: text". Empty = it can be drawn. */
  function checkPack(p) {
    const out = [], no = (code, text) => out.push(code + ': ' + text);
    if (!p || typeof p !== 'object' || Array.isArray(p)) return ['shape: not an object'];
    for (const k of Object.keys(p)) if (!['v', 'id', 'name', 'E', 'N', 'r', 'parts'].includes(k)) no('shape', 'unknown field ' + k);
    if (p.v !== 1) no('shape', 'v must be 1');
    if (typeof p.id !== 'string' || !ID.test(p.id)) no('id', 'small letters, digits and -, 3 to 31, not a blocked word');
    if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 45) no('name', '1 to 45 characters');
    if (!num(p.E) || !num(p.N)) no('place', 'E and N must be numbers, real ITM');
    if (!num(p.r) || p.r < 1 || p.r > LIM.r) no('r', '1 to ' + LIM.r);
    if (!Array.isArray(p.parts) || !p.parts.length || p.parts.length > LIM.parts) { no('parts', '1 to ' + LIM.parts); return out; }
    p.parts.forEach((q, i) => {
      const me = 'part ' + i + ', ', F = q && typeof q.t === 'string' && has(PART, q.t) && PART[q.t];
      if (!F) return no('type', me + 'must be ' + Object.keys(PART).join(', '));
      for (const k of Object.keys(q)) if (!has(F, k) && !['t', 'c', 'b'].includes(k)) no('field', me + 'unknown field ' + k);
      for (const k of Object.keys(F)) {
        const f = F[k], v = q[k];
        if (k === 'kind') { if (!f.includes(v)) no('kind', me + f.join(', ')); }
        else if (k === 'pts') {
          if (!Array.isArray(v) || v.length < f || v.length > 60 || !v.every(a => Array.isArray(a) && a.length === 2 && a.every(num))) no('pts', me + f + ' to 60 points [x, z]');
          else if (q.t === 'slab' && !ears(v)) no('pts', me + 'the outline crosses itself');
        } else if (has(q, k) ? !num(v) || v < f[0] || v > f[1] : f[2] === undefined) no('number', me + k + ' from ' + f[0] + ' to ' + f[1]);
      }
      if (typeof q.c !== 'string' || !/^#[0-9a-f]{6}$/i.test(q.c)) no('colour', me + 'c like #9a7650');
      if (!HOW.includes(q.b)) no('basis', me + 'b must be ' + HOW.join(', '));
      const wide = { box: () => Math.hypot(q.w, q.d) / 2, cyl: () => Math.max(q.r, q.r2 || 0), ball: () => q.r, tree: () => q.h * 0.32, slab: () => 0, path: () => q.w / 2 }[q.t]();
      const far = Math.max(...points(q).map(a => Math.hypot(a[0], a[1]))) + wide, top = (q.y || 0) + (q.t === 'path' ? 0 : q.t === 'ball' ? q.h || 2 * q.r : q.h);
      if (far > p.r + 0.01) no('outside', me + far.toFixed(1) + ' m from the centre, r is ' + p.r);
      if (top > LIM.top + 0.001) no('height', me + top.toFixed(1) + ' m, the limit is ' + LIM.top);
    });
    if (!out.length) { const n = build(p).tris; if (n > LIM.tris) no('tris', n + ' triangles, the limit is ' + LIM.tris); }
    return out;
  }
  const points = q => (Array.isArray(q.pts) ? q.pts.filter(Array.isArray) : [[q.x, q.z]]);
  /** Keys of the ground tiles under a pack. The loader waits for them, the checker wants them to exist. */
  function tiles(p) {
    const s = sample(p), out = new Set();
    for (const q of p.parts) {
      const a = points(q), X = a.map(v => v[0]), Z = a.map(v => v[1]);
      for (const x of [Math.min(...X), Math.max(...X)]) for (const z of [Math.min(...Z), Math.max(...Z)]) out.add(Math.floor((s.E + x) / 1000) + '_' + Math.floor((s.N - z) / 1000));
    }
    return [...out];
  }
  /** Cuts a simple outline into triangles. null = it crosses itself. */
  function ears(pts) {
    const X = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const v = up(pts), out = [], whole = Math.abs(area(pts)); let got = 0;
    while (v.length >= 3) {
      const n = v.length, i = v.findIndex((b, j) => { const a = v[(j + n - 1) % n], c = v[(j + 1) % n], s = X(a, b, c);
        return Math.abs(s) < 1e-9 || (s < 0 && !v.some(q => q !== a && q !== b && q !== c && X(a, b, q) <= 0 && X(b, c, q) <= 0 && X(c, a, q) <= 0)); });
      if (i < 0) return null;
      const t = [v[(i + n - 1) % n], v[i], v[(i + 1) % n]], s = Math.abs(X(...t)) / 2; if (s >= 1e-9) { out.push(t); got += s; }
      v.splice(i, 1);
    }
    return out.length && Math.abs(got - whole) < 1e-6 * whole + 1e-6 ? out : null;
  }
  const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  const up = p => (area(p) > 0 ? p.slice().reverse() : p.slice());   // this order of points looks up when x is east and z is south

  /** The triangles of a pack, metres from its centre. H(x, z) = height of the ground there. Every ball, tree and slab ends up in one mesh. */
  function build(p, H = () => 0) {
    const pos = [], nor = [], col = [], s = sample(p), STEP = 5, rest = v => ((v % STEP) + STEP) % STEP, gx = rest(s.E), gz = rest(-s.N);
    // a corner = [x, y, z, normal, brightness]; without a normal the triangle is flat
    const tri = (a, b, c, k) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(n[0], n[1], n[2]);
      if (!(L > 1e-7)) return;
      for (const q of [a, b, c]) { const m = q[3] || [n[0] / L, n[1] / L, n[2] / L], f = q[4] || 1; pos.push(q[0], q[1], q[2]); nor.push(m[0], m[1], m[2]); col.push(k[0] * f, k[1] * f, k[2] * f); }
    };
    const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
    // turns a profile [[radius, height], ...], bottom to top, around the upright axis
    const lathe = (x, y, z, prof, seg, k, o = {}) => {
      const slope = (a, b) => { const r = b[0] - a[0], h = b[1] - a[1], L = Math.hypot(r, h) || 1; return [h / L, -r / L]; };
      const at = (i, j, e) => {
        const t = j / seg * 2 * Math.PI + (o.turn || 0), r = prof[i][0] * (1 + (o.wave || 0) * Math.sin(3 * t + i));
        const n = o.smooth ? slope(prof[Math.max(i - 1, 0)], prof[Math.min(i + 1, prof.length - 1)]) : slope(prof[Math.min(i, e)], prof[Math.max(i, e)]);
        return [x + r * Math.cos(t), y + prof[i][1], z + r * Math.sin(t), [n[0] * Math.cos(t), n[1], n[0] * Math.sin(t)], o.dark ? o.dark + (1 - o.dark) * i / (prof.length - 1) : 1];
      };
      for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) quad(at(i, j, i + 1), at(i + 1, j, i), at(i + 1, j + 1, i), at(i, j + 1, i + 1), k);
    };
    const oval = (r, h, n) => Array.from({ length: n + 1 }, (_, i) => [r * Math.sin(Math.PI * i / n), h / 2 * (1 - Math.cos(Math.PI * i / n))]);

    // paving: cut on a 5 m grid and on the diagonals of its cells. The ground of the world bends only on such lines, so nothing sinks or floats
    const family = [q => (q[0] + gx) / STEP, q => (q[1] + gz) / STEP, q => (q[0] + gx + q[1] + gz) / STEP];
    const cut = (poly, k, out) => {
      if (k > 2) return void out.push(poly);
      const f = poly.map(family[k]), line = Math.floor(Math.min(...f) + 1e-6) + 1; if (line >= Math.max(...f) - 1e-6) return cut(poly, k + 1, out);
      const A = [], B = [];
      poly.forEach((q, i) => { const j = (i + 1) % poly.length, a = f[i] - line, b = f[j] - line, w = poly[j];
        if (a <= 0) A.push(q); if (a >= 0) B.push(q);
        if (a * b < 0) { const t = a / (a - b), m = [q[0] + (w[0] - q[0]) * t, q[1] + (w[1] - q[1]) * t]; A.push(m); B.push(m); } });
      cut(A, k + 1, out); cut(B, k, out);
    };
    const lay = (poly, y, k, under) => { const out = []; cut(up(poly), 0, out);
      for (const q of out) for (let i = 1; i < q.length - 1; i++) { const v = [q[0], q[i], q[i + 1]].map(a => [a[0], H(a[0], a[1]) + y, a[1]]); if (under) tri(v[0], v[2], v[1], k); else tri(v[0], v[1], v[2], k); } };
    const side = (a, b, y0, y1, k) => {
      const t = [0, 1]; for (const f of family) { const m = f(a), n = f(b); for (let l = Math.floor(Math.min(m, n)) + 1; l < Math.max(m, n); l++) t.push((l - m) / (n - m)); }
      const q = t.sort((m, n) => m - n).map(l => [a[0] + (b[0] - a[0]) * l, a[1] + (b[1] - a[1]) * l]), at = (v, y) => [v[0], H(v[0], v[1]) + y, v[1]];
      for (let i = 0; i < q.length - 1; i++) quad(at(q[i + 1], y0), at(q[i + 1], y1), at(q[i], y1), at(q[i], y0), k);
    };

    for (const q of p.parts) {
      const k = [1, 3, 5].map(i => { const v = parseInt(q.c.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });   // sRGB -> linear, as THREE.Color does
      if (q.t === 'slab') {
        const y = q.y || 0, y1 = Math.max(0.05, y + q.h), v = up(q.pts), high = y > 0.3;
        for (const e of ears(q.pts) || []) { lay(e, y1, k); if (high) lay(e, y, k, true); }
        v.forEach((a, i) => side(a, v[(i + 1) % v.length], high ? y : -0.1, y1, k));
        continue;
      }
      if (q.t === 'path') {
        const y = q.y || 0.05, w = q.w / 2, a = q.pts, e = a[a.length - 1];
        for (let i = 0; i < a.length - 1; i++) { const dx = a[i + 1][0] - a[i][0], dz = a[i + 1][1] - a[i][1], L = Math.hypot(dx, dz); if (L < 0.01) continue; const m = -dz / L * w, n = dx / L * w;
          lay([[a[i][0] + m, a[i][1] + n], [a[i + 1][0] + m, a[i + 1][1] + n], [a[i + 1][0] - m, a[i + 1][1] - n], [a[i][0] - m, a[i][1] - n]], y, k); }
        const bends = a.slice(1, -1); if (a.length > 2 && a[0][0] === e[0] && a[0][1] === e[1]) bends.push(e);
        for (const b of bends) lay(Array.from({ length: 8 }, (_, i) => [b[0] + w * Math.cos(i * Math.PI / 4), b[1] + w * Math.sin(i * Math.PI / 4)]), y, k);
        continue;
      }
      const g = H(q.x, q.z), y = g + (q.y || 0), foot = q.y ? 0 : 0.2;   // what stands on the ground goes 20 cm into it, so a slope shows no gap
      if (q.t === 'box') {
        const a = (q.rot || 0) * Math.PI / 180, C = Math.cos(a), S = Math.sin(a), at = (i, j, h) => [q.x + i * q.w / 2 * C - j * q.d / 2 * S, h, q.z + i * q.w / 2 * S + j * q.d / 2 * C];
        const R = [[-1, -1], [1, -1], [1, 1], [-1, 1]], y0 = y - foot, y1 = y + q.h;
        R.forEach((m, i) => { const n = R[(i + 1) % 4]; quad(at(...m, y0), at(...m, y1), at(...n, y1), at(...n, y0), k); });
        quad(at(-1, 1, y1), at(1, 1, y1), at(1, -1, y1), at(-1, -1, y1), k); quad(at(-1, -1, y0), at(1, -1, y0), at(1, 1, y0), at(-1, 1, y0), k);
      } else if (q.t === 'cyl') { const r2 = num(q.r2) ? q.r2 : q.r; lathe(q.x, y, q.z, [[0, -foot], [q.r, -foot], [r2, q.h], [0, q.h]], 10, k); }
      else if (q.t === 'ball') lathe(q.x, y, q.z, oval(q.r, q.h || 2 * q.r, 6), 8, k, { smooth: true });
      else {   // tree: h = its full height. The place decides how it is turned, so two trees are not twins
        const h = q.h, turn = Math.abs(q.x * 7.3 + q.z * 13.7) % 6.28, wood = q.kind === 'palm' ? [0.25, 0.19, 0.12] : [0.15, 0.09, 0.06];
        if (q.kind === 'palm') {
          const R = Math.min(2.6, 0.32 * h), top = 0.86 * h; lathe(q.x, g, q.z, [[0.022 * h, -0.2], [0.016 * h, h / 2], [0.016 * h, top]], 6, wood, { smooth: true });
          for (let i = 0; i < 16; i++) { const t = turn + i * 2.4, C = Math.cos(t), S = Math.sin(t), rise = i % 2 ? 0.14 * h : 0.05 * h, drop = i % 2 ? 0.02 * h : -0.16 * h, n = [C * 0.6, 0.8, S * 0.6], f = i % 2 ? 1 : 0.75;
            const at = (r, w, y1) => [q.x + C * r - S * w, g + top + y1, q.z + S * r + C * w, n, f], a = at(0, -0.06, 0), b = at(0, 0.06, 0), c = at(0.55 * R, 0.17 * R, rise), d = at(0.55 * R, -0.17 * R, rise), e = at(R, 0, drop);
            quad(a, b, c, d, k); tri(d, c, e, k); quad(d, c, b, a, k); tri(e, c, d, k); }
        } else if (q.kind === 'cypress') {
          lathe(q.x, g, q.z, [[0.015 * h, -0.2], [0.015 * h, 0.1 * h]], 6, wood); lathe(q.x, g, q.z, [[0, 0.05 * h], [0.07 * h, 0.1 * h], [0.095 * h, 0.35 * h], [0.07 * h, 0.7 * h], [0, h]], 8, k, { smooth: true, dark: 0.6, turn, wave: 0.06 });
        } else {
          lathe(q.x, g, q.z, [[0.03 * h, -0.2], [0.022 * h, 0.5 * h]], 6, wood); const o = { smooth: true, dark: 0.55, turn, wave: 0.09 };
          lathe(q.x, g + 0.32 * h, q.z, oval(0.27 * h, 0.58 * h, 6), 8, k, o); lathe(q.x + 0.1 * h * Math.cos(turn), g + 0.58 * h, q.z + 0.1 * h * Math.sin(turn), oval(0.19 * h, 0.42 * h, 4), 6, k, o);
        }
      }
    }
    return { pos, nor, col, tris: pos.length / 9 };
  }
  /** Rows that a visitor still sees: not older than 14 days, "until" not passed. today = 2026-12-28 */
  const fresh = (rows, today) => (Array.isArray(rows) ? rows : []).filter(r => r && typeof r.title === 'string' && r.title && (Date.parse(today) - Date.parse(r.date)) / 864e5 <= LIM.days && (!r.until || r.until >= today));

  if (NODE) { module.exports = { LIM, ID, PART, checkPack, build, ears, tiles, fresh }; return; }

  // ------------------------------------------------ part 2: in the browser
  if (!root.YZW || typeof root.YZW.register !== 'function') return;
  const ASK = (() => { try { return new URLSearchParams(root.location.search).get('yomi'); } catch (_) { return null; } })();
  const PRES = () => !!root.YZ_PRES && ASK !== '1';
  const S = { w: null, api: null, group: null, mat: null, data: null, live: new Map(), bad: new Set(), force: {}, ui: null, pins: null, t: 0, run: 0, errors: [] };
  const note = e => { if (S.errors.length < 20) S.errors.push(String((e && e.message) || e)); };
  const quiet = f => (...a) => { try { return f(...a); } catch (e) { note(e); } };   // whatever is thrown here, host.js would show to the visitor

  const get = (name, last) => fetch('data/yomi/' + name, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); })
    .catch(e => { if (last) throw e; return new Promise(ok => setTimeout(ok, 5000)).then(() => get(name, true)); });
  const scene = p => { const s = sample(p); return root.W27.toScene(s.E, s.N); };
  const shown = p => { const f = S.force[p.id]; return typeof f === 'boolean' ? f : ASK === p.id || (p.on === true && ASK !== '-' + p.id && (!PRES() || p.pres === true)); };

  function start() {
    const run = S.run;
    get('places.json').then(d => {
      if (run !== S.run || !d || d.v !== 1) return;
      const packs = (Array.isArray(d.packs) ? d.packs : []).filter(p => p && ID.test(p.id) && num(p.E) && num(p.N)).map(p => ({ ...p, ...scene(p) }));
      S.data = { packs, rows: Array.isArray(d.rows) ? d.rows : [] };
      button(); if (ASK === '1') open(); else if (packs.some(p => p.id === ASK)) fly(ASK);
    }).catch(note);
  }
  /** Once a second: the nearest packs come (under 500 m), the far ones go (over 700 m). One pack on a weak phone, else two. */
  function step() {
    const P = S.w.player.pos, live = p => S.live.has(p.id), far = p => Math.hypot(p.x - P.x, p.z - P.z);
    const rank = p => far(p) - (live(p) ? 100 : 0) - (S.force[p.id] || ASK === p.id ? 1000 : 0);   // asked for by name first, and no flicker between two packs
    const near = S.data.packs.filter(p => shown(p) && !S.bad.has(p.id) && far(p) < (live(p) ? LIM.far : LIM.near)).sort((a, b) => rank(a) - rank(b)).slice(0, S.w.quality.tier === 'low' ? 1 : 2);
    for (const id of [...S.live.keys()]) if (!near.some(p => p.id === id)) drop(id);
    for (const p of near) { const o = S.live.get(p.id); if (!o) bring(p.id); else if (o.pack && !o.mesh && o.tiles.every(k => (root.W27.tiles.get(k) || {}).hgt)) draw(o); }
    if (S.ui && S.ui.on) pins();
  }
  function bring(id) {
    const o = { id, pack: null, mesh: null }; S.live.set(id, o);
    get('packs/' + id + '.json').then(d => { const e = checkPack(d); if (d.id !== id) e.push('id: the file holds another pack'); if (e.length) throw new Error(e[0]); o.tiles = tiles(d); o.pack = d; })
      .catch(e => { note(id + ': ' + e.message); S.bad.add(id); if (S.live.get(id) === o) S.live.delete(id); });
  }
  function draw(o) {
    const T = S.w.THREE, at = scene(o.pack), b = build(o.pack, (x, z) => root.W27.H(at.x + x, at.z + z)), g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3)); g.computeBoundingSphere();
    if (!S.mat) S.mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -1 });   // over the ground, under roads and pavements
    if (!S.group) { S.group = S.api.group(); S.group.userData.noCoalesce = true; }   // else adapter 14 bakes the pack into its own mesh and it stays after removal
    const m = o.mesh = new T.Mesh(g, S.mat); m.name = 'yomi:' + o.id; m.userData = { noCoalesce: true, prov: 'estimate: ' + o.pack.name }; m.castShadow = m.receiveShadow = true;
    m.position.set(at.x, 0, at.z); m.updateMatrix(); m.matrixAutoUpdate = false; o.x = at.x; o.z = at.z; o.tris = b.tris; S.group.add(m);
  }
  function drop(id) { const o = S.live.get(id); S.live.delete(id); if (o && o.mesh) { S.group.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh = null; } }

  /** For the guard. road and building must be repaired, tree is a warning: the world has its own tree there. */
  function report() {
    const on = [...S.live.values()].filter(o => o.mesh), out = { loaded: on.map(o => o.id), tris: on.reduce((n, o) => n + o.tris, 0), calls: on.length, conflicts: [], errors: S.errors.slice() }, W = root.W27, V = root.YZVeg && root.YZVeg.veg;
    for (const o of on) o.pack.parts.forEach((q, i) => {
      if (q.pts || (q.y || 0) >= 2.5) return;
      let r = q.t === 'tree' ? 0.2 : q.r, at = [[q.x, q.z]];
      if (q.t === 'box') { const a = (q.rot || 0) * Math.PI / 180 + (q.d > q.w ? Math.PI / 2 : 0), L = Math.abs(q.w - q.d) / 2; r = Math.min(q.w, q.d) / 2; at = [-1, 0, 1].map(n => [q.x + n * L * Math.cos(a), q.z + n * L * Math.sin(a)]); }
      const hit = f => at.some(a => f(o.x + a[0], o.z + a[1]));
      const why = hit((x, z) => !W.roadClear(x, z, r)) ? 'road' : hit((x, z) => !!W.buildingAt(x, z, r)) ? 'building' : V && hit((x, z) => V.plantsNear(x, z, r + 0.5).length > 0) ? 'tree' : null;
      if (why) out.conflicts.push({ pack: o.id, i, why });
    });
    return out;
  }
  /** Flies to a pack (its id) or to a row with a place, in the city view, as in 47-intel.js. */
  function fly(what) {
    const p = typeof what === 'string' ? S.data.packs.find(a => a.id === what) : what; if (!p || !num(p.E) || !num(p.N)) return false;
    const q = scene(p), B = S.w.data && S.w.data.bounds, D = () => root.YZDev && root.YZDev.D; if (B && (q.x < B.minx || q.x > B.maxx || q.z < B.minz || q.z > B.maxz)) return false;
    if (!(D() && D().on)) root.YZW.setMode('dev', false, { x: q.x, y: Math.max(0, root.W27.H(q.x, q.z)), z: q.z });
    const d = D(); if (!d || !d.on) return false;
    d.fly = { a: { x: d.tx, z: d.tz, d: num(d.dist) ? d.dist : 900 }, b: { x: q.x, z: q.z, d: p.r ? Math.max(60, Math.min(240, 2 * p.r)) : 380 }, t: 0 }; return true;
  }

  // ---- the list "מה חדש בעולם". Text only through textContent, links only https
  const KIND = { place: '🌳 מקום בעולם', open: '🟢 נפתח', close: '⛔ נסגר', build: '🏗 בבנייה', road: '🚧 עבודות בכביש', event: '🎪 אירוע', plan: '📐 תכנון' };
  const STATUS = { checked: 'נבדק', source: 'לפי המקור, לא נבדק', estimate: 'משוער, לא נמדד' };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const day = iso => (/^\d{4}-\d\d-\d\d$/.test(iso) ? iso.split('-').reverse().map(Number).join('.') : '');
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  const rows = () => fresh(S.data && S.data.rows, today()).filter(r => !r.pack || S.data.packs.some(p => p.id === r.pack && shown(p)));
  const CSS = `#yzYomiP{position:fixed;z-index:31;left:0;right:0;bottom:0;max-height:min(62vh,calc(100vh - 200px));max-height:min(62dvh,calc(100dvh - 200px));display:none;flex-direction:column;direction:rtl;text-align:right;background:rgba(14,18,26,.96);color:#eef2f7;border-top:2px solid #6fcf97;border-radius:14px 14px 0 0;font:15px/1.45 system-ui,sans-serif;padding-bottom:env(safe-area-inset-bottom)}
#yzYomiP.on{display:flex}#yzYomiP.min{max-height:34vh}#yzYomiP .hd{flex:none;display:flex;align-items:center;padding:6px 12px 2px;cursor:pointer}#yzYomiP .hd b{flex:1;font-size:16px}#yzYomiP .x{background:none;border:0;color:#fff;font-size:22px;min-width:44px;min-height:44px}
#yzYomiP .list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:2px 12px 8px}#yzYomiP .card{background:#161c27;border:1px solid #263041;border-radius:10px;padding:8px 10px;margin:6px 0}#yzYomiP .card h3{margin:2px 0;font-size:15px}#yzYomiP .card p{margin:4px 0}
#yzYomiP small{display:block;color:#a9b8cc;font-size:12.5px}#yzYomiP .how{color:#ffcf70}#yzYomiP .go{min-height:44px;padding:4px 16px;margin-top:4px;border:0;border-radius:10px;background:#6fcf97;color:#10151d;font:700 14px system-ui,sans-serif}#yzYomiP a{color:#7cc4ff;display:inline-block;padding:4px 0;margin-inline-end:10px}#yzYomiP .foot{flex:none;font-size:11.5px;color:#a9b8cc;padding:4px 12px 8px}
body.yz-ovl #yzYomiP,body.yz-map-open #yzYomiP,body.yz-cmp #yzYomiP,body.yz-acct-open #yzYomiP,body.yz-chess #yzYomiP,body.yz-clean #yzYomiP,body.inside #yzYomiP,body[data-yz-mode=region] #yzYomiP,body[data-yz-mode=globe] #yzYomiP{display:none!important}`;

  function button() {   // adapter 63 moves it into the ⋯ drawer and writes data-name next to it
    const top = document.getElementById('top'); if (!top || S.ui || PRES() || !rows().length) return;
    const b = el('button', 'btn', '📅'), p = el('div'), css = el('style', '', CSS), hd = el('div', 'hd'), x = el('button', 'x', '✕'), list = el('div', 'list');
    b.id = 'yzYomiB'; b.dataset.name = 'מה חדש בעולם'; b.setAttribute('aria-label', 'מה חדש בעולם'); b.onclick = quiet(() => (S.ui.on ? close() : open()));
    p.id = 'yzYomiP'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'מה חדש בעולם'); x.setAttribute('aria-label', 'סגירה');
    x.onclick = quiet(e => { e.stopPropagation(); close(); }); hd.onclick = () => p.classList.toggle('min'); hd.append(el('b', '', '📅 מה חדש בעולם'), x);
    p.append(hd, list, el('div', 'foot', 'נאסף ונבנה בידי תושבי כפר הסוכנים (בינה מלאכותית) ממקורות פתוחים. ייתכנו טעויות. נתוני מפה: © OpenStreetMap contributors, ODbL'));
    const away = quiet(e => { if (S.ui.on && e.target.closest && e.target.closest('#bMenu,#yzMoreB,#mode,#yzIntelB')) close(); });   // one sheet at a time
    document.head.appendChild(css); document.body.appendChild(p); top.appendChild(b); document.addEventListener('click', away, true); S.ui = { b, p, css, list, away, on: false };
  }
  function card(r) {
    const c = el('div', 'card'), when = [day(r.event_date) && 'מתאריך ' + day(r.event_date), /^(event|road)$/.test(r.kind) && day(r.until) && 'עד ' + day(r.until), 'נוסף ' + day(r.date)].filter(Boolean).join(' · ');
    c.append(el('small', '', KIND[r.kind] || KIND.place), el('h3', '', r.title)); if (typeof r.text === 'string') c.append(el('p', '', r.text));
    c.append(el('small', 'how', STATUS[r.status] || STATUS.source), el('small', '', when + (r.loc === 'street' ? ' · ≈ המקום לפי הרחוב' : '')));
    const pack = r.pack && S.data.packs.find(p => p.id === r.pack), to = pack || (r.loc !== 'none' && num(r.E) && num(r.N) ? { E: r.E, N: r.N } : null);
    if (to) { const go = el('button', 'go', '✈ טוס לשם'); go.onclick = quiet(() => { if (fly(to)) { S.ui.p.classList.add('min'); c.scrollIntoView({ block: 'start' }); } }); c.append(go); }
    const src = el('small', '', ''); for (const s of Array.isArray(r.src) ? r.src : []) if (s && /^https:\/\/[^\s"'<>]+$/.test(s.u)) { const a = el('a', '', (s.n || '') + ' (\u2066' + new URL(s.u).hostname.replace(/^www\./, '') + '\u2069)'); a.href = s.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; src.append(a); }
    if (src.childNodes.length) { src.prepend('מקור: '); c.append(src); } return c;
  }
  function open() {
    button(); if (!S.ui) return;
    try { root.YZW.closeSheet && root.YZW.closeSheet(); root.YZIntel && root.YZIntel.close(); } catch (_) {}
    const m = document.getElementById('menu'); if (m) m.style.display = 'none';
    S.ui.list.replaceChildren(...rows().map(card)); S.ui.on = true; S.ui.p.classList.add('on'); S.ui.p.classList.remove('min'); pins();
  }
  function close() { if (S.ui) { S.ui.on = false; S.ui.p.classList.remove('on', 'min'); } unpin(); }
  /** While the list is open: a pin over every row that has a place. Two draw calls for all of them. */
  function pins() {
    const T = S.w.THREE, at = [], line = [];
    for (const r of rows()) { if (r.loc === 'none' || !num(r.E) || !num(r.N)) continue; const p = scene(r), y = Math.max(0, root.W27.H(p.x, p.z)); at.push(p.x, y + 18, p.z); line.push(p.x, y, p.z, p.x, y + 18, p.z); }
    const key = at.join(); if (S.pins && S.pins.key === key) return; unpin(); if (!at.length) return;
    const cv = el('canvas'), g = cv.getContext('2d'); cv.width = cv.height = 64; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fillStyle = '#6fcf97'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.font = '30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('📅', 32, 34);
    const geo = a => new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(a, 3)), look = { transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }, map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace;
    const dots = new T.Points(geo(at), new T.PointsMaterial({ ...look, map, size: 34, sizeAttenuation: false })), stems = new T.LineSegments(geo(line), new T.LineBasicMaterial({ ...look, color: 0xffffff, opacity: 0.75 }));
    dots.renderOrder = 1000; stems.renderOrder = 998; const G = new T.Group(); G.name = 'yomi-pins'; G.userData = { noCoalesce: true, aerialKeep: true }; G.add(stems, dots); S.w.scene.add(G); S.pins = { key, G };
  }
  function unpin() { const P = S.pins; S.pins = null; if (P) { P.G.removeFromParent(); for (const o of P.G.children) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } } }

  root.YZYomi = {
    report: quiet(report), open: quiet(open), close: quiet(close), fly: quiet(fly), LIM,
    /** For tests and picture pairs: true shows a pack, false hides it, null = as in places.json */
    set: quiet((id, on) => { S.force[id] = on; S.bad.delete(id); S.t = 0; }),
  };
  root.YZW.register({
    id: 'yomi', name: 'מה חדש בעולם', dept: 'integration', order: 91, deferBoot: true,
    init(world, api) { S.w = world; S.api = api; S.t = 0; S.asked = false; },
    update: quiet(() => { const n = performance.now(); if (n - S.t < 1000 && S.t) return; S.t = n; if (!S.asked) { S.asked = true; start(); } else if (S.data) step(); }),
    dispose: quiet(() => {
      S.run++; close(); for (const id of [...S.live.keys()]) drop(id); if (S.mat) S.mat.dispose(); S.mat = null; S.group = null; S.data = null; S.bad.clear();
      if (S.ui) { document.removeEventListener('click', S.ui.away, true); S.ui.b.remove(); S.ui.p.remove(); S.ui.css.remove(); S.ui = null; }
    }),
  });
})(typeof window !== 'undefined' ? window : globalThis);
