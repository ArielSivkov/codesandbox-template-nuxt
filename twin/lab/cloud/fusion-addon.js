// ---- הצלבה: אילו בניינים בתמונה (מיקום+מצפן+אריחים) → ספירת קומות לכל בניין → איחוד תצפיות לכל בניין
const IL_BASE = 'https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/cedaa5b8cbec3a1c1488e30f5241f9b770e3015a/il/tiles/v/';
const ASH_BASE = 'https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/integration/world/data/tiles/v/';
async function gzJSON(url) { try { const r = await fetch(url, { cf: { cacheTtl: 86400 } }); if (!r.ok || !r.body) return null;
  const ds = r.body.pipeThrough(new DecompressionStream('gzip')); return JSON.parse(await new Response(ds).text()); } catch (e) { return null; } }
async function ashKeys(env) {
  if (!env || !env.KV) return new Set();
  try { let k = await env.KV.get('ashkeys'); if (k) { const parsed = JSON.parse(k); if (Array.isArray(parsed)) return new Set(parsed); } } catch (e) {}
  try {
    const r = await fetch('https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/integration/world/data/cities/ashdod/manifest.json'); if (!r.ok) return new Set();
    const m = await r.json(); const tiles = Array.isArray(m && m.tiles) ? m.tiles : []; await env.KV.put('ashkeys', JSON.stringify(tiles), { expirationTtl: 86400 }); return new Set(tiles);
  } catch (e) { return new Set(); }
}
const _prop = (o, k) => { if (!o || typeof o !== 'object') return undefined; try { return o[k]; } catch (_) { return undefined; } };
const _num = (v, fb) => { if (typeof v === 'symbol') return fb; const n = Number(v); return Number.isFinite(n) ? n : fb; };
async function inView(env, sensors) {
  const pos = _prop(sensors, 'pos') || _prop(sensors, 'gps'), head = _prop(sensors, 'heading');
  const lat = _prop(pos, 'lat'), lon = _prop(pos, 'lon');
  if (!pos || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(head)) return null;
  const vid = _prop(sensors, 'video'), vwRaw = _prop(vid, 'width'), vhRaw = _prop(vid, 'height');
  const vw = typeof vwRaw === 'number' && Number.isFinite(vwRaw) && vwRaw > 0 ? vwRaw : 2160;
  const vh = typeof vhRaw === 'number' && Number.isFinite(vhRaw) && vhRaw > 0 ? vhRaw : 3840;
  const headNorm = ((head % 360) + 360) % 360;
  const it = wgs84ToItm(lat, lon), cam = { E: it.E - OFFSET[0], N: it.N - OFFSET[1], heading: headNorm, hfov: hfovDeg(vw, vh) };
  const tx = Math.floor(cam.E / 1000), ty = Math.floor(cam.N / 1000), ak = await ashKeys(env), tiles = new Map();
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = (tx + dx) + '_' + (ty + dy); const t = await gzJSON((ak.has(k) ? ASH_BASE : IL_BASE) + k + '.json.gz'); if (t) tiles.set(k, t); }
  return { cam: { E: +cam.E.toFixed(1), N: +cam.N.toFixed(1), heading: headNorm, hfov: +cam.hfov.toFixed(1), acc: _prop(pos, 'acc') }, buildings: visible(tiles, cam).slice(0, 8) };
}
function viewPrompt(v) {
  const blds = _prop(v, 'buildings');
  const list = Array.isArray(blds) ? blds.filter(b => b && typeof b === 'object' && typeof _prop(b, 'id') === 'string') : [];
  if (!list.length) return '';
  return '\n\nThe map says these buildings should be in the photo, listed left to right with their horizontal position as % of image width:\n' +
    list.map(b => `- ${b.id}: from ${b.from_pct}% to ${b.to_pct}%, about ${Math.round(Number.isFinite(b.dist_m) ? b.dist_m : 0)} m away`).join('\n') +
    '\nAdd to the JSON a field "buildings": [{"id":"<id from the list>","floors_counted":<integer or null if you cannot see it>,"roof_visible":true|false,"ground_visible":true|false,"confidence":0..1}]. Count only floors you can actually see; do not guess from the map.';
}
async function fuse(env, photoId, v, parsed) {
  const kv = _prop(env, 'KV');
  const vBlds = _prop(v, 'buildings'), pBlds = _prop(parsed, 'buildings');
  if (!kv || !Array.isArray(vBlds) || !Array.isArray(pBlds)) return 0; let n = 0;
  for (const o of pBlds) {
    const oid = _prop(o, 'id');
    if (!o || typeof o !== 'object' || typeof oid !== 'string' || !oid || oid.length > 120 || /\.\.|[\/\\]/.test(oid)) continue;
    const ref = vBlds.find(b => b && _prop(b, 'id') === oid);
    const rawFc = _prop(o, 'floors_counted');
    const f = typeof rawFc === 'symbol' ? NaN : parseInt(rawFc, 10);
    if (!ref || !(f >= 1 && f <= 80)) continue;
    let rec; try { rec = JSON.parse(await kv.get('bld:' + oid) || '{"obs":[]}'); } catch (e) { rec = { obs: [] }; }
    if (!rec || !Array.isArray(rec.obs)) rec = { obs: [] };
    const rawConf = _num(_prop(o, 'confidence'), 0.5);
    const conf = Math.max(0.05, Math.min(1, rawConf));
    const dist = Math.max(0, _num(_prop(ref, 'dist_m'), 0));
    rec.obs = rec.obs.filter(x => x && x.photo !== photoId).concat([{ photo: photoId, floors: f, roof: !!_prop(o, 'roof_visible'), ground: !!_prop(o, 'ground_visible'), conf, dist, map_floors: _prop(ref, 'map_floors'), t: new Date().toISOString() }]).slice(-30);
    // משקל: גג וקרקע בתמונה, ביטחון המודל, מרחק קצר. סטיית תקן לתצפית: 0.8 קומה אם רואים גג וקרקע, אחרת 2.
    let sw = 0, sx = 0, sxx = 0; for (const x of rec.obs) { const xc = Math.max(0, _num(x.conf, 0)), xd = Math.max(0, _num(x.dist, 0)), xf = _num(x.floors, NaN); if (!(xc > 0) || !Number.isFinite(xf)) continue; const sg = x.roof && x.ground ? 0.8 : 2, w = xc / (sg * sg) / (1 + xd / 300); sw += w; sx += w * xf; sxx += w * xf * xf; }
    if (!(sw > 0)) continue;
    const mean = sx / sw, sd = Math.sqrt(Math.max(0, sxx / sw - mean * mean)), se = Math.sqrt(1 / sw);
    rec.est = { floors: +mean.toFixed(1), sigma_floors: +Math.max(sd / Math.sqrt(rec.obs.length), Math.min(se, 2)).toFixed(2), n: rec.obs.length, height_m: +(mean * 3.0 + 1.0).toFixed(1), height_sigma_m: +(Math.max(sd / Math.sqrt(rec.obs.length), Math.min(se, 2)) * 3.0 + 0.5).toFixed(1), map_floors: _prop(ref, 'map_floors'), note: 'גובה = קומות×3 מ\' + 1 מ\' (משוער)' };
    try { await kv.put('bld:' + oid, JSON.stringify(rec)); n++; } catch (e) {}
  }
  return n;
}
