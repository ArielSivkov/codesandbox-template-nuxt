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
async function inView(env, sensors) {
  const pos = sensors && (sensors.pos || sensors.gps), head = sensors && sensors.heading;
  if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lon) || !Number.isFinite(head)) return null;
  const vw = sensors.video && typeof sensors.video.width === 'number' && Number.isFinite(sensors.video.width) && sensors.video.width > 0 ? sensors.video.width : 2160;
  const vh = sensors.video && typeof sensors.video.height === 'number' && Number.isFinite(sensors.video.height) && sensors.video.height > 0 ? sensors.video.height : 3840;
  const it = wgs84ToItm(pos.lat, pos.lon), cam = { E: it.E - OFFSET[0], N: it.N - OFFSET[1], heading: head, hfov: hfovDeg(vw, vh) };
  const tx = Math.floor(cam.E / 1000), ty = Math.floor(cam.N / 1000), ak = await ashKeys(env), tiles = new Map();
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = (tx + dx) + '_' + (ty + dy); const t = await gzJSON((ak.has(k) ? ASH_BASE : IL_BASE) + k + '.json.gz'); if (t) tiles.set(k, t); }
  return { cam: { E: +cam.E.toFixed(1), N: +cam.N.toFixed(1), heading: head, hfov: +cam.hfov.toFixed(1), acc: pos.acc }, buildings: visible(tiles, cam).slice(0, 8) };
}
function viewPrompt(v) {
  const list = (v && Array.isArray(v.buildings)) ? v.buildings.filter(b => b && typeof b === 'object' && typeof b.id === 'string') : [];
  if (!list.length) return '';
  return '\n\nThe map says these buildings should be in the photo, listed left to right with their horizontal position as % of image width:\n' +
    list.map(b => `- ${b.id}: from ${b.from_pct}% to ${b.to_pct}%, about ${Math.round(Number.isFinite(b.dist_m) ? b.dist_m : 0)} m away`).join('\n') +
    '\nAdd to the JSON a field "buildings": [{"id":"<id from the list>","floors_counted":<integer or null if you cannot see it>,"roof_visible":true|false,"ground_visible":true|false,"confidence":0..1}]. Count only floors you can actually see; do not guess from the map.';
}
async function fuse(env, photoId, v, parsed) {
  if (!env || !env.KV || !v || !Array.isArray(v.buildings) || !parsed || !Array.isArray(parsed.buildings)) return 0; let n = 0;
  for (const o of parsed.buildings) {
    if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !o.id || o.id.length > 120 || /\.\.|[\/\\]/.test(o.id)) continue;
    const ref = v.buildings.find(b => b && b.id === o.id); const f = parseInt(o.floors_counted, 10);
    if (!ref || !(f >= 1 && f <= 80)) continue;
    let rec; try { rec = JSON.parse(await env.KV.get('bld:' + o.id) || '{"obs":[]}'); } catch (e) { rec = { obs: [] }; }
    if (!rec || !Array.isArray(rec.obs)) rec = { obs: [] };
    const rawConf = Number.isFinite(+o.confidence) ? +o.confidence : 0.5;
    const conf = Math.max(0.05, Math.min(1, rawConf));
    const dist = Math.max(0, Number.isFinite(+ref.dist_m) ? +ref.dist_m : 0);
    rec.obs = rec.obs.filter(x => x && x.photo !== photoId).concat([{ photo: photoId, floors: f, roof: !!o.roof_visible, ground: !!o.ground_visible, conf, dist, map_floors: ref.map_floors, t: new Date().toISOString() }]).slice(-30);
    // משקל: גג וקרקע בתמונה, ביטחון המודל, מרחק קצר. סטיית תקן לתצפית: 0.8 קומה אם רואים גג וקרקע, אחרת 2.
    let sw = 0, sx = 0, sxx = 0; for (const x of rec.obs) { const xc = Number.isFinite(+x.conf) ? Math.max(0, +x.conf) : 0, xd = Math.max(0, Number.isFinite(+x.dist) ? +x.dist : 0); if (!(xc > 0) || !Number.isFinite(+x.floors)) continue; const sg = x.roof && x.ground ? 0.8 : 2, w = xc / (sg * sg) / (1 + xd / 300); sw += w; sx += w * x.floors; sxx += w * x.floors * x.floors; }
    if (!(sw > 0)) continue;
    const mean = sx / sw, sd = Math.sqrt(Math.max(0, sxx / sw - mean * mean)), se = Math.sqrt(1 / sw);
    rec.est = { floors: +mean.toFixed(1), sigma_floors: +Math.max(sd / Math.sqrt(rec.obs.length), Math.min(se, 2)).toFixed(2), n: rec.obs.length, height_m: +(mean * 3.0 + 1.0).toFixed(1), height_sigma_m: +(Math.max(sd / Math.sqrt(rec.obs.length), Math.min(se, 2)) * 3.0 + 0.5).toFixed(1), map_floors: ref.map_floors, note: 'גובה = קומות×3 מ\' + 1 מ\' (משוער)' };
    await env.KV.put('bld:' + o.id, JSON.stringify(rec)); n++;
  }
  return n;
}
