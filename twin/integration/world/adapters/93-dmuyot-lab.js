/* 93-dmuyot-lab.js: מעבדת הדמויות באי (כפר אש, האי הדמיוני שבים). לא קיים באשדוד.
 * The place where a new character is tried before it enters the city: a row of body and outfit variants on plinths with name tags,
 * a row with every animation clip, a walking loop where figures walk past the visitor, and a height gauge with a 1.70 m reference figure.
 * Nothing is drawn and nothing is asked for until the island is open. The figures are drawn by the crowd of the characters department
 * (mods/npc/js/crowd.js: Quaternius UBC bodies + UAL clips, CC0), through window.YZCrowdExtra, so they are exactly what the city will get.
 * Address: ?lab=dmuyot opens the island and stands the visitor at the lab | ?dmuyotlab=0 off (nothing registered) | ?pres=1 nothing at all.
 * On foot: from the arrival point of the village walk east (about 40 m); the gate with the sign is the entrance.
 */
(function (root) {
  'use strict';
  if (!root || !root.YZW || typeof root.YZW.register !== 'function') return;
  const Q = (() => { try { return new URLSearchParams(root.location.search); } catch (_) { return new URLSearchParams(''); } })();
  if (Q.get('dmuyotlab') === '0' || root.YZ_PRES || Q.get('pres') === '1') return;

  // ---- the plan. Metres from the centre of the island: x east, z south. The whole lab lies in one flat 25 m cell of the island's ground (x 25..50, z 0..25)
  const PAD = { x0: 27.2, x1: 49, z0: 0.3, z1: 24.6 }, TRACK = { x: 36.5, z: 11.5, a: 5.5, r: 3, w: 2 }, PL = { r: 0.55, h: 0.3 };
  const VIEW = { x: 31.3, z: 11.5, yaw: Math.PI / 2, pitch: 0.3 }, GATE = { x: 27.6, z0: 8.5, z1: 14.5 }, REF = { x: 44.2, z: 1.5, h: 1.7 };
  const SEE = 40;   // from farther than this from the middle of the lab its figures are not drawn: the village keeps its own budget
  const SK = [0.85, 0.65, 0.5], base = o => Object.assign({ body: 0, height: 1.74, width: 1, skin: SK, hair: [0.18, 0.12, 0.08], top: [0.2, 0.35, 0.62], bottom: [0.12, 0.14, 0.2], hairStyle: 0, beard: false,
    longSleeve: false, longBottom: true, dress: false, kippa: false, cap: false, sunhat: false, scarf: false, hardhat: false, vest: false, umbrella: false }, o);
  const LOOKS = [
    ['גבר · בסיס', base({})],
    ['אישה · בסיס', base({ body: 1, height: 1.64, top: [0.75, 0.4, 0.45], bottom: [0.2, 0.28, 0.45], hair: [0.32, 0.21, 0.12] })],
    ['גבר · כיפה וזקן', base({ kippa: true, beard: true, longSleeve: true, top: [0.95, 0.95, 0.93], bottom: [0.08, 0.08, 0.09], skin: [0.92, 0.74, 0.6] })],
    ['אישה · כיסוי ראש', base({ body: 1, height: 1.62, scarf: true, longSleeve: true, dress: true, top: [0.35, 0.3, 0.5], bottom: [0.35, 0.22, 0.3], skin: [0.76, 0.56, 0.42] })],
    ['אישה · שמלה', base({ body: 1, height: 1.66, dress: true, top: [0.85, 0.65, 0.3], hairStyle: 1, hair: [0.08, 0.06, 0.05], skin: [0.62, 0.44, 0.32] })],
    ['אישה · כובע שמש', base({ body: 1, height: 1.6, sunhat: true, top: [0.92, 0.86, 0.72], bottom: [0.62, 0.58, 0.5], longBottom: false, hair: [0.7, 0.55, 0.32], skin: [0.96, 0.8, 0.69] })],
    ['פועל בניין · קסדה ואפוד', base({ height: 1.8, hardhat: true, vest: true, longSleeve: true, bottom: [0.2, 0.28, 0.45], width: 1.08, skin: [0.48, 0.33, 0.24] })],
    ['גבר · כובע ומכנסיים קצרים', base({ cap: true, longBottom: false, top: [0.22, 0.45, 0.3], bottom: [0.45, 0.38, 0.28], hairStyle: 1, skin: [0.89, 0.71, 0.58] })],
    ['ילד', base({ height: 1.22, top: [0.55, 0.12, 0.15], bottom: [0.2, 0.28, 0.45], longBottom: false, hair: [0.5, 0.35, 0.2], skin: [0.92, 0.74, 0.6] })],
    ['גמלאית · מטרייה', base({ body: 1, height: 1.58, umbrella: true, longSleeve: true, hair: [0.8, 0.79, 0.76], top: [0.3, 0.55, 0.65], bottom: [0.3, 0.3, 0.32], width: 1.1 })],
  ];
  const CLIPS = [['idle', 'עמידה'], ['walk', 'הליכה'], ['run', 'ריצה'], ['talk', 'שיחה'], ['sit', 'ישיבה'], ['sittalk', 'ישיבה ושיחה'], ['arms', 'ידיים שלובות'], ['kneel', 'כריעה'], ['carry', 'נשיאה']];
  const WALKERS = [[0, 'walk', 0, 0.3], [1, 'walk', 0.13, 0.5], [2, 'carry', 0.27, 0.2], [3, 'walk', 0.4, 0.6], [7, 'run', 0.5, -0.6], [4, 'walk', 0.62, 0.4], [8, 'walk', 0.74, 0.55], [1, 'run', 0.9, -0.6]];   // [look, clip, place on the loop 0..1, lane offset m]
  const T = { title: 'מעבדת הדמויות', sub: 'כאן נבדקות דמויות לפני שהן נכנסות לעיר', looks: 'גופים ולבוש', clips: 'תנועות', ref: 'דמות מידה · 1.70 מ׳', arrive: 'מעבדת הדמויות: כאן נבדקות דמויות לפני שהן נכנסות לעיר.', noIsland: 'האי לא נפתח, ולכן גם המעבדה לא' };
  const rowA = i => ({ x: 44.5, z: 3.6 + i * 2 }), rowB = i => ({ x: 27.9 + i * 1.85, z: 23 });

  const S = { w: null, g: null, out: [], items: [], walkers: [], t: 0, reg: null, ask: Q.get('lab') === 'dmuyot', errors: [], Y: 4.2, C: null };
  const note = e => { if (S.errors.length < 20) S.errors.push(String((e && e.stack) || e).slice(0, 300)); };
  const island = () => root.YZKfar2 || null;

  /** A point of the loop: u 0..1 along it, d metres out of the centre line. Returns [x, z]. */
  function loop(u, d) {
    const a = TRACK.a, r = TRACK.r + (d || 0), L = 4 * a + 2 * Math.PI * r; let s = ((u % 1) + 1) % 1 * L;
    if (s < 2 * a) return [TRACK.x + r, TRACK.z + a - s]; s -= 2 * a;
    if (s < Math.PI * r) { const t = s / r; return [TRACK.x + r * Math.cos(t), TRACK.z - a - r * Math.sin(t)]; } s -= Math.PI * r;
    if (s < 2 * a) return [TRACK.x - r, TRACK.z - a + s]; s -= 2 * a;
    const t = s / r; return [TRACK.x - r * Math.cos(t), TRACK.z + a + r * Math.sin(t)];
  }
  const loopLen = d => 4 * TRACK.a + 2 * Math.PI * (TRACK.r + (d || 0));

  // ---- shapes: one bag of triangles with a colour per vertex
  function Bag() { return { pos: [], col: [] }; }
  function tri(B, a, b, c, k) { B.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i++) B.col.push(k.r, k.g, k.b); }
  function quad(B, a, b, c, d, k) { tri(B, a, b, c, k); tri(B, a, c, d, k); }
  function box(B, x, y, z, w, h, d, k) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    quad(B, [x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], k); quad(B, [x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], k);
    quad(B, [x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], k); quad(B, [x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], k);
    quad(B, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], k);
  }
  function drum(B, x, y, z, r, h, n, side, top) {
    for (let i = 0; i < n; i++) { const a0 = i / n * 2 * Math.PI, a1 = (i + 1) / n * 2 * Math.PI, p = a => [x + r * Math.sin(a), z + r * Math.cos(a)], q0 = p(a0), q1 = p(a1);
      quad(B, [q0[0], y, q0[1]], [q1[0], y, q1[1]], [q1[0], y + h, q1[1]], [q0[0], y + h, q0[1]], side); tri(B, [x, y + h, z], [q0[0], y + h, q0[1]], [q1[0], y + h, q1[1]], top); }
  }

  function build() {
    tear(); const X = S.w.THREE || root.THREE, K = island(), C = K.centre, Y = S.Y, col = h => new X.Color(h), G = Bag();
    // the floor: a pale slab, the loop on it in the red of a running track with a white middle line, and a mark where the visitor stands
    const slab = col('#d6d0c2'), lane = col('#b9674b'), white = col('#f4f1ea'), stone = col('#ece8df'), dark = col('#39424d'), wood = col('#8a6b4a'), red = col('#d2352b');
    quad(G, [PAD.x0, Y + 0.05, PAD.z1], [PAD.x1, Y + 0.05, PAD.z1], [PAD.x1, Y + 0.05, PAD.z0], [PAD.x0, Y + 0.05, PAD.z0], slab);
    const N = 72, hw = TRACK.w / 2; for (let i = 0; i < N; i++) { const u0 = i / N, u1 = (i + 1) / N, a = loop(u0, -hw), b = loop(u0, hw), c = loop(u1, hw), d = loop(u1, -hw);
      quad(G, [a[0], Y + 0.075, a[1]], [b[0], Y + 0.075, b[1]], [c[0], Y + 0.075, c[1]], [d[0], Y + 0.075, d[1]], lane);
      if (i % 2 === 0) { const e = loop(u0, -0.04), f = loop(u0, 0.04), g = loop(u1, 0.04), h = loop(u1, -0.04); quad(G, [e[0], Y + 0.09, e[1]], [f[0], Y + 0.09, f[1]], [g[0], Y + 0.09, g[1]], [h[0], Y + 0.09, h[1]], white); } }
    box(G, VIEW.x, Y + 0.05, VIEW.z, 0.9, 0.035, 0.9, white);
    // plinths, the gate and the height gauge
    for (let i = 0; i < LOOKS.length; i++) { const p = rowA(i); drum(G, p.x, Y, p.z, PL.r, PL.h, 14, stone, white); }
    for (let i = 0; i < CLIPS.length; i++) { const p = rowB(i); drum(G, p.x, Y, p.z, PL.r, PL.h, 14, stone, white); }
    for (const z of [GATE.z0, GATE.z1]) box(G, GATE.x, Y, z, 0.16, 3.9, 0.16, wood); box(G, GATE.x + 0.06, Y + 2.62, (GATE.z0 + GATE.z1) / 2, 0.08, 1.3, GATE.z1 - GATE.z0, dark);
    box(G, 46.34, Y, 12.6, 0.1, 3, 0.1, wood); box(G, 46.26, Y + 2.3, 12.6, 0.06, 0.72, 3.6, dark); box(G, 35.2, Y, 24.54, 0.1, 3, 0.1, wood); box(G, 35.2, Y + 2.3, 24.46, 3.6, 0.72, 0.06, dark);
    const gx = REF.x + 0.75; box(G, gx, Y, REF.z, 0.06, 2.2, 1.1, white);                                  // the gauge: a white board behind the reference figure, a dark bar every half metre, a red one at 1.70 m
    for (const [h, k, t] of [[0.5, dark, 0.02], [1, dark, 0.03], [1.5, dark, 0.02], [1.7, red, 0.035], [2, dark, 0.03]]) box(G, gx - 0.035, Y + h - t / 2, REF.z, 0.02, t, 1.1, k);
    const geo = new X.BufferGeometry(); geo.setAttribute('position', new X.Float32BufferAttribute(G.pos, 3)); geo.setAttribute('color', new X.Float32BufferAttribute(G.col, 3)); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const mesh = new X.Mesh(geo, new X.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })); mesh.receiveShadow = true; mesh.castShadow = true;

    // ---- signs: one picture, one mesh. Tags lean back in front of each plinth; the boards hang on posts
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const g = cv.getContext('2d'); g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const F = (b, s) => { g.font = `${b} ${s}px system-ui,"Noto Sans Hebrew",sans-serif`; }, pos = [], uv = [];
    const plate = (x, y, w, h, bg, line) => { g.fillStyle = bg; g.beginPath(); if (g.roundRect) g.roundRect(x + 3, y + 3, w - 6, h - 6, 14); else g.rect(x + 3, y + 3, w - 6, h - 6); g.fill(); if (line) { g.lineWidth = 4; g.strokeStyle = line; g.stroke(); } };
    /** A flat sign: centre c, r = the direction of reading (to the reader's right... the picture's left to right), up u, size w x h; the part (x, y, a, b) of the picture. */
    const put = (c, r, u, w, h, x, y, a, b) => { const P = (i, j) => [c[0] + r[0] * i * w / 2 + u[0] * j * h / 2, c[1] + r[1] * i * w / 2 + u[1] * j * h / 2, c[2] + r[2] * i * w / 2 + u[2] * j * h / 2];
      const u0 = x / 1024, u1 = (x + a) / 1024, v1 = 1 - y / 1024, v0 = 1 - (y + b) / 1024; pos.push(...P(-1, -1), ...P(1, -1), ...P(1, 1), ...P(-1, -1), ...P(1, 1), ...P(-1, 1)); uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); };
    const tag = (k, text, small) => { const x = (k % 3) * 341, y = Math.floor(k / 3) * 80; plate(x, y, 341, 80, 'rgba(18,26,36,.96)', '#ffb35c'); g.fillStyle = '#fff'; F(700, small ? 27 : 34); g.fillText(text, x + 170, y + (small ? 28 : 42), 320); if (small) { g.fillStyle = '#ffd9a8'; F(400, 22); g.fillText(small, x + 170, y + 58, 320); } return [x, y, 341, 80]; };
    const lean = 0.5, c = Math.cos(lean), s = Math.sin(lean);
    LOOKS.forEach((L, i) => { const p = rowA(i), q = tag(i, L[0]); put([p.x - 0.85, Y + 0.3, p.z], [0, 0, 1], [s, c, 0], 1.32, 0.31, ...q); });                       // read from the west
    CLIPS.forEach((L, i) => { const p = rowB(i), q = tag(10 + i, L[1], L[0]); put([p.x, Y + 0.3, p.z - 0.85], [-1, 0, 0], [0, c, s], 1.32, 0.31, ...q); });   // read from the north
    { const q = tag(19, T.ref); put([REF.x - 0.6, Y + 0.3, REF.z], [0, 0, 1], [s, c, 0], 1.32, 0.31, ...q); }
    plate(0, 560, 1024, 190, '#21303b', '#ffb35c'); g.fillStyle = '#ffd27a'; F(700, 92); g.fillText(T.title, 512, 628, 960); g.fillStyle = '#fff'; F(400, 44); g.fillText(T.sub, 512, 708, 960);
    put([GATE.x - 0.01, Y + 3.27, (GATE.z0 + GATE.z1) / 2], [0, 0, 1], [0, 1, 0], GATE.z1 - GATE.z0 - 0.2, 1.1, 0, 560, 1024, 190);
    plate(0, 752, 512, 100, '#21303b', '#ffb35c'); g.fillStyle = '#ffd27a'; F(700, 64); g.fillText(T.looks, 256, 806, 480); put([46.2, Y + 2.66, 12.6], [0, 0, 1], [0, 1, 0], 3.4, 0.66, 0, 752, 512, 100);
    plate(512, 752, 512, 100, '#21303b', '#ffb35c'); g.fillStyle = '#ffd27a'; F(700, 64); g.fillText(T.clips, 768, 806, 480); put([35.2, Y + 2.66, 24.4], [-1, 0, 0], [0, 1, 0], 3.4, 0.66, 512, 752, 512, 100);
    g.direction = 'ltr'; [['0.5', 0.5], ['1.0', 1], ['1.5', 1.5], ['1.70', 1.7], ['2.0', 2]].forEach(([t, h], i) => { const x = i * 128, y = 856; g.fillStyle = '#f4f1ea'; g.fillRect(x, y, 128, 56); g.fillStyle = h === 1.7 ? '#d2352b' : '#27313c'; F(700, 40); g.fillText(t, x + 64, y + 30, 120); put([gx - 0.05, Y + h + 0.11, REF.z + 0.38], [0, 0, 1], [0, 1, 0], 0.32, 0.14, x, y, 128, 56); });
    const map = new X.CanvasTexture(cv); map.colorSpace = X.SRGBColorSpace; map.anisotropy = 4;
    const sg = new X.BufferGeometry(); sg.setAttribute('position', new X.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new X.Float32BufferAttribute(uv, 2)); sg.computeVertexNormals(); sg.computeBoundingSphere();
    const signs = new X.Mesh(sg, new X.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.35, roughness: 1, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 })); signs.renderOrder = 2;
    const grp = new X.Group(); grp.name = 'dmuyot-lab'; grp.userData.noCoalesce = true; grp.position.set(C.x, 0, C.z); mesh.name = 'dmuyot-lab:things'; signs.name = 'dmuyot-lab:signs';
    for (const m of [mesh, signs]) { m.userData.noCoalesce = true; m.userData.prov = 'invented place'; grp.add(m); } S.w.scene.add(grp);

    // ---- the figures: plain items for the crowd. World coordinates
    S.items.length = 0; S.walkers.length = 0; S.C = { x: C.x, z: C.z };
    const item = (x, y, z, heading, anim, look, seed) => { const it = { x: C.x + x, y, z: C.z + z, heading, anim, speed: 0, look, seed, lab: true }; S.items.push(it); return it; };
    LOOKS.forEach((L, i) => { const p = rowA(i); item(p.x, Y + PL.h, p.z, -Math.PI / 2, i === 6 ? 'arms' : 'idle', L[1], 1000 + i * 37); });
    CLIPS.forEach((L, i) => { const p = rowB(i); item(p.x, Y + PL.h, p.z, Math.PI, L[0], LOOKS[i % 2 ? 1 : 0][1], 2000 + i * 53); });
    item(REF.x, Y, REF.z, -Math.PI / 2, 'idle', base({ height: REF.h, top: [0.3, 0.55, 0.65] }), 3001);
    WALKERS.forEach((w, i) => { const it = item(0, Y + 0.08, 0, 0, w[1], LOOKS[w[0]][1], 4000 + i * 71); S.walkers.push({ it, u: w[2], d: w[3], v: w[1] === 'run' ? 2.9 : w[1] === 'carry' ? 1.05 : 1.2 + (i % 3) * 0.12 }); });
    S.g = { grp, mesh, signs, map }; step(0); root.YZCrowdNearMin = S.items.length + 4;
  }
  function tear() {
    const o = S.g; S.g = null; S.items.length = 0; S.walkers.length = 0; S.out.length = 0; if (!o) return; try { if (root.YZCrowdNearMin) delete root.YZCrowdNearMin; } catch (_) { root.YZCrowdNearMin = 0; }
    o.grp.removeFromParent(); o.mesh.geometry.dispose(); o.mesh.material.dispose(); o.signs.geometry.dispose(); o.signs.material.dispose(); o.map.dispose();
  }
  function step(dt) {
    const C = S.C; for (const w of S.walkers) { w.u = (w.u + w.v * dt / loopLen(w.d)) % 1; const p = loop(w.u, w.d), q = loop(w.u + 0.004, w.d); w.it.x = C.x + p[0]; w.it.z = C.z + p[1]; w.it.heading = Math.atan2(q[0] - p[0], q[1] - p[1]); w.it.speed = w.v; }
  }
  /** Opens the island if it is closed and stands the visitor at the lab, looking east over the loop at the plinths. */
  async function open() {
    const K = island(); if (!K || !S.w) { try { root.YZW.notice(T.noIsland, { kind: 'info', ms: 3500 }); } catch (_) {} return false; }
    if (!K.inside) await K.enter(); if (!K.inside) { try { root.YZW.notice(T.noIsland, { kind: 'info', ms: 3500 }); } catch (_) {} return false; }
    const G = S.w.G27.S, x = K.centre.x + VIEW.x, z = K.centre.z + VIEW.z; G.p.set(x, S.Y, z); G.vy = 0; G.grounded = true; G.heading = VIEW.yaw; G.cam.yaw = VIEW.yaw; G.cam.pitch = VIEW.pitch; Object.assign(S.w.player.pos, { x, y: S.Y, z });
    try { root.YZW.notice(T.arrive, { kind: 'info', ms: 5000 }); } catch (_) {} return true;
  }

  root.YZDmuyotLab = { open, loop, VIEW, PAD, TRACK, REF, GATE, rowA, rowB, LOOKS, CLIPS, get built() { return !!S.g; }, get items() { return S.items; }, get errors() { return S.errors.slice(); } };
  root.YZW.register({
    id: 'dmuyot-lab', name: 'מעבדת הדמויות (באי)', dept: 'world-lab', order: 93, deferBoot: true,
    init(world) { S.w = world; if (!S.reg) { S.reg = () => { if (!S.g || !S.w || !S.C) return null; const p = S.w.camera.position; return Math.hypot(p.x - S.C.x - 38, p.z - S.C.z - 12.5) < SEE ? S.items : null; }; if (!Array.isArray(root.YZCrowdExtra)) root.YZCrowdExtra = []; root.YZCrowdExtra.push(S.reg); } },
    update(dt) {
      try {
        if (!S.w) return; const K = island(), on = !!(K && K.inside && K.state && K.state.g);
        if (S.ask && S.w.stats && S.w.stats.startMs && K && K.state && K.state.w && !K.state.busy) { S.ask = false; open().catch(note); }
        if (on && !S.g && !S.failed) build(); else if (!on && S.g) tear();
        if (S.g) step(Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0);
      } catch (e) { note(e); S.failed = true; if (S.g) { try { tear(); } catch (_) {} } }
    },
    dispose() { try { tear(); } catch (e) { note(e); } if (S.reg && Array.isArray(root.YZCrowdExtra)) { const i = root.YZCrowdExtra.indexOf(S.reg); if (i >= 0) root.YZCrowdExtra.splice(i, 1); } S.reg = null; S.w = null; },
  });
})(typeof window !== 'undefined' ? window : globalThis);
