/* present/data.js — קורא את חוזה הנתונים של pipeline (v1, EPSG:2039, אריחי 1 ק"מ) ומחזיר "עולם" פשוט:
 * בניינים כמנסרות בקואורדינטות מקומיות (x מזרח, y צפון, מ') סביב מקור שלם, קרקע לדגימת גובה, כבישים.
 * ממשק העולם (אפשר לממש אותו גם מעל המנוע/המשחק):
 *   world.origin {E,N}; world.buildings[] {id, ring[[x,y]], base, height, sigma, floors, floorsRange, conf, area, cx, cy}
 *   world.byId Map; world.ground(x,y) → גובה קרקע (מ'); world.roads[] {name, cls, pts[[x,y]]}; world.terrain[] אריחי קרקע גולמיים
 *   world.near(x, y, r) → בניינים שמרכזם בטווח; world.sea[] פוליגוני ים (טבעת חיצונית + חורים). בדגימה: קו חוף סינתטי!
 */
(function (root) {
  'use strict';
  const SEA = -32768, OUT = -32767;
  async function fetchBuf(url) {
    if (typeof url !== 'string' || !url) throw new Error('invalid url');
    if (typeof fetch !== 'function') throw new Error('fetch unavailable');
    const r = await fetch(url); if (!r || !r.ok) throw new Error('HTTP ' + (r ? r.status : 0) + ' ' + url);
    let buf = await r.arrayBuffer();
    if (buf.byteLength >= 2) {
      const u = new Uint8Array(buf, 0, 2);
      if (u[0] === 0x1f && u[1] === 0x8b && typeof DecompressionStream === 'function') buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }
    return buf;
  }
  const td = new TextDecoder();
  const fetchJSON = async url => JSON.parse(td.decode(await fetchBuf(url)));
  function decodeRing(r, ox, oy) { if (!Array.isArray(r) || r.length < 2) return []; const a = []; let x = Number.isFinite(ox) ? ox : 0, y = Number.isFinite(oy) ? oy : 0; for (let i = 0; i + 1 < r.length; i += 2) { x += r[i] / 10; y += r[i + 1] / 10; a.push([x, y]); } return a; }
  const CONF = ['מאומת', 'גבוה', 'בינוני', 'נמוך'];
  const _m2f = x => Math.max(1, Math.round((x - 1.0) / ((x - 1.0) / 3.0 >= 15 ? 3.45 : 3.0)));
  const _sf = (x, st) => Math.max(1, Math.round((x - 1.0) / st));
  const _RES_TY = /^(house|detached|semidetached_house|bungalow|roof|garages?|shed|kiosk|hut|greenhouse|cowshed|carport|apartments|residential|dormitory|terrace)$/;
  const _PUB_TY = /^(commercial|retail|school|kindergarten|university|college|public|civic|synagogue|townhall|hospital|office|train_station|transportation|church|mosque|sports_hall|sports_centre|hotel)$/;
  const _IND_TY = /^(industrial|warehouse|manufacture|hangar)$/;
  function resolveOverrides(opts) {
    if (opts && opts.overrides !== undefined) {
      return (opts.overrides && typeof opts.overrides === 'object' && !Array.isArray(opts.overrides)) ? opts.overrides : null;
    }
    try {
      if (root && root.YZ_BOVR && typeof root.YZ_BOVR === 'object' && !Array.isArray(root.YZ_BOVR)) return root.YZ_BOVR;
    } catch (_) {}
    try {
      const par = root && root.parent;
      if (par && par !== root && par.YZ_BOVR && typeof par.YZ_BOVR === 'object' && !Array.isArray(par.YZ_BOVR)) return par.YZ_BOVR;
    } catch (_) {}
    return null;
  }

  /** opts: { base:'data/', city:'ashdod', center:{E,N} | siteId, radius_m (ברירת מחדל 1100), overrides } */
  async function loadWorld(opts) {
    opts = (opts && typeof opts === 'object') ? opts : {};
    const overrides = resolveOverrides(opts);
    const G = root && root.PGEO;
    if (!G || typeof G.centroid !== 'function' || typeof G.dedupe !== 'function') throw new Error('PGEO unavailable');
    const base = typeof opts.base === 'string' && opts.base ? opts.base : 'data/';
    const city = typeof opts.city === 'string' && opts.city ? opts.city : 'ashdod';
    const manifest = await fetchJSON(base + 'cities/' + city + '/manifest.json');
    if (!manifest || !Array.isArray(manifest.tiles)) throw new Error('invalid manifest');
    const tiles = manifest.tiles.filter(k => typeof k === 'string');
    let center = (opts.center && Number.isFinite(opts.center.E) && Number.isFinite(opts.center.N)) ? opts.center : null;
    const raw = new Map();
    async function getTile(k) { if (!raw.has(k)) raw.set(k, Promise.all([fetchJSON(base + 'tiles/v/' + k + '.json.gz'), fetchBuf(base + 'tiles/t/' + k + '.bin.gz').catch(() => null)])); return raw.get(k); }
    if (!center && typeof opts.siteTile === 'string' && opts.siteTile) {
      try {
        const [v] = await getTile(opts.siteTile);
        const b = v && Array.isArray(v.b) && v.b.find(b => b && b.i === opts.siteId);
        if (b && Array.isArray(b.r) && b.r[0] && Array.isArray(v.o)) { const ring = decodeRing(b.r[0], v.o[0], v.o[1]); const c = G.centroid(ring); if (c && Number.isFinite(c[0]) && Number.isFinite(c[1])) center = { E: c[0], N: c[1] }; }
      } catch (_) {}
    }
    if (!center) { const bb = Array.isArray(manifest.bbox_itm) && manifest.bbox_itm.length >= 4 ? manifest.bbox_itm : [0, 0, 0, 0]; const [x0, y0, x1, y1] = bb; center = { E: (Number(x0) + Number(x1)) / 2 || 0, N: (Number(y0) + Number(y1)) / 2 || 0 }; }
    const R = (Number.isFinite(opts.radius_m) && opts.radius_m > 0) ? Math.min(opts.radius_m, 20000) : 1100;
    const want = tiles.filter(k => { const [tx, ty] = k.split('_').map(Number); if (!Number.isFinite(tx) || !Number.isFinite(ty)) return false; const dx = Math.max(tx * 1000 - center.E, 0, center.E - (tx + 1) * 1000), dy = Math.max(ty * 1000 - center.N, 0, center.N - (ty + 1) * 1000); return Math.hypot(dx, dy) < R; });
    const loaded = await Promise.all(want.map(k => getTile(k).then(r => [k, r]).catch(e => { console.warn('tile', k, e); return null; })));
    const O = { E: Math.round(center.E), N: Math.round(center.N) };
    const world = { origin: O, manifest, buildings: [], byId: new Map(), roads: [], sea: [], terrain: [], attribution: manifest.attribution || 'OSM (ODbL), SRTM' };
    for (const it of loaded) {
      if (!it) continue; const [k, [v, t]] = it;
      if (v && typeof v === 'object') {
        const ox = Array.isArray(v.o) ? v.o[0] : 0, oy = Array.isArray(v.o) ? v.o[1] : 0;
        for (const b of Array.isArray(v.b) ? v.b : []) {
          if (!b || b.i == null || world.byId.has(b.i) || !Array.isArray(b.r) || !Array.isArray(b.r[0])) continue;
          const ov = (overrides && Object.prototype.hasOwnProperty.call(overrides, b.i) && overrides[b.i] && typeof overrides[b.i] === 'object') ? overrides[b.i] : null;
          if (ov && ov.hide) continue;
          const ring = G.dedupe(decodeRing(b.r[0], ox, oy).map(p => [p[0] - O.E, p[1] - O.N])); if (ring.length < 3) continue;
          const c = G.centroid(ring);
          const hasOvH = !!(ov && Number.isFinite(ov.h) && ov.h > 0);
          const height = hasOvH ? ov.h : (Number(b.h) || 0) / 10;
          const os = (hasOvH && Number.isFinite(ov.s) && ov.s > 0) ? ov.s : 0;
          const hasOvF = !!(ov && Number.isFinite(ov.f) && ov.f > 0);
          const floors = hasOvF ? ov.f : b.f;
          const sigma = os || ((Number(b.s) || 0) / 10);
          let floorsRange;
          if (os) {
            const ty = typeof b.t === 'string' ? b.t : '';
            const g = _RES_TY.test(ty) ? 'r' : _PUB_TY.test(ty) ? 'p' : _IND_TY.test(ty) ? 'i' : 'u';
            const lo = Math.max(2.5, height - os), hi = height + os;
            const sfl = g === 'r' ? _m2f(lo) : _sf(lo, g === 'i' ? 5.0 : 4.0);
            const sfh = g === 'p' ? _sf(hi, 4.0) : g === 'i' ? _sf(hi, 5.0) : _m2f(hi);
            const foNum = Number.isFinite(floors) ? floors : sfl;
            floorsRange = [Math.min(foNum, sfl), Math.max(foNum, sfh)];
          } else if (hasOvF) {
            floorsRange = [Math.min(floors, Number.isFinite(b.fl) ? b.fl : floors), Math.max(floors, Number.isFinite(b.fh) ? b.fh : floors)];
          } else {
            floorsRange = [b.fl, b.fh];
          }
          const confIdx = (os && Number.isInteger(ov.c) && ov.c >= 0 && ov.c < CONF.length) ? ov.c : b.c;
          const confLbl = (Number.isInteger(confIdx) && confIdx >= 0 && confIdx < CONF.length) ? CONF[confIdx] : '?';
          const src = (os && typeof ov.src === 'string' && ov.src) ? ov.src : b.src;
          const B = { id: b.i, ring: G.ccw(ring), base: (Number(b.z) || 0) / 10, height, sigma, floors, floorsRange, conf: confLbl, confIdx, src,
            type: b.t, name: b.n, area: b.a || G.area(ring), cx: c[0], cy: c[1], tile: k, ovr: (ov && typeof ov.note === 'string') ? ov.note : undefined };
          B.bb = G.bbox(B.ring); world.buildings.push(B); world.byId.set(B.id, B);
        }
        for (const poly of Array.isArray(v.sea) ? v.sea : []) if (Array.isArray(poly)) world.sea.push(poly.map(r => decodeRing(r, ox, oy).map(p => [p[0] - O.E, p[1] - O.N])));
        for (const r of Array.isArray(v.rd) ? v.rd : []) if (r && Array.isArray(r.r)) world.roads.push({ name: r.n, cls: r.c, pts: decodeRing(r.r, ox, oy).map(p => [p[0] - O.E, p[1] - O.N]) });
      }
      if (t && t.byteLength >= 20) {
        const dv = new DataView(t), tx = dv.getInt32(6, true), ty = dv.getInt32(10, true), nt = dv.getUint16(14, true), step = dv.getUint16(18, true);
        if (nt >= 2 && nt <= 4096 && step > 0 && t.byteLength >= 20 + nt * nt * 2) {
          world.terrain.push({ key: k, x0: tx * 1000 - O.E, y1: (ty + 1) * 1000 - O.N, nt, step, z: new Int16Array(t.slice(20, 20 + nt * nt * 2)) });
        }
      }
    }
    // דגימת קרקע בי-לינארית (גובה במטרים; ים/מחוץ לאזור → null)
    world.ground = function (x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      for (const T of world.terrain) {
        if (!T || !(T.step > 0) || !Number.isInteger(T.nt) || T.nt < 2 || !T.z || T.z.length < T.nt * T.nt) continue;
        const k = (x - T.x0) / T.step, r = (T.y1 - y) / T.step; if (k < 0 || r < 0 || k > T.nt - 1 || r > T.nt - 1) continue;
        const k0 = Math.min(T.nt - 2, Math.floor(k)), r0 = Math.min(T.nt - 2, Math.floor(r)), fk = k - k0, fr = r - r0;
        const g = (rr, kk) => T.z[rr * T.nt + kk]; const a = g(r0, k0), b = g(r0, k0 + 1), c = g(r0 + 1, k0), d = g(r0 + 1, k0 + 1);
        if ([a, b, c, d].some(v => v === SEA || v === OUT)) { const ok = [a, b, c, d].filter(v => v !== SEA && v !== OUT); return ok.length ? ok.reduce((s, v) => s + v, 0) / ok.length / 10 : null; }
        return ((a * (1 - fk) + b * fk) * (1 - fr) + (c * (1 - fk) + d * fk) * fr) / 10;
      }
      return null;
    };
    world.near = (x, y, r) => (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r) && r >= 0) ? world.buildings.filter(b => Math.hypot(b.cx - x, b.cy - y) <= r) : [];
    world.SEA = SEA; world.OUT = OUT;
    return world;
  }
  try { if (root) root.PDATA = { loadWorld, fetchBuf, fetchJSON }; } catch (_) {}
})(typeof self !== 'undefined' ? self : this);
