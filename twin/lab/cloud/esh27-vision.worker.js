import { radar, radarSummary } from './radar.js';
// esh27-vision – תור משימות למודלי הענן של אש 27 (Workers AI)
// סוגי משימות: photo (ניתוח תמונה), code (טיוטת קוד), texture (טקסטורה), text (טקסט כללי)
// כל תוצאה נבדקת על ידי קלוד/בדיקות לפני שהיא נכנסת למשחק. דוגמאות שאושרו/נדחו נשמרות ב-ex:<type> ומשמשות כדוגמאות בפרומפט (למידה מדוגמאות).
// ⚠ זה העתק של הקוד החי (נפרס 30.11.2026 09:57 UTC). פריסה: worker.js=הקובץ הזה, radar.js, frustum.js, itm.js (מ-preview/world). לא לפרוס גרסה ישנה – היא שרפה את מכסת קריאות ה-KV.
import { Buffer } from 'node:buffer';
import './itm.js';
import { visible, wgs84ToItm, OFFSET, hfovDeg } from './frustum.js';
const REPO = 'ArielSivkov/codesandbox-template-nuxt', BR = 'twin-world', PHOTO_DIR = 'twin/data/photos';
const M = {
  vision: '@cf/meta/llama-4-scout-17b-16e-instruct',
  code: '@cf/qwen/qwen2.5-coder-32b-instruct',
  text: '@cf/openai/gpt-oss-120b',
  texture: '@cf/black-forest-labs/flux-1-schnell'
};
const PHOTO_PROMPT = `You analyze a street/landscape photo from Ashdod, Israel, to rebuild it in a 3D game with measured accuracy.
Return ONLY JSON:
{"scene":"","time_of_day":"","sky":{"colors_hex":[],"sun_or_moon":"none|sun|moon","sun_moon_position":"left|center|right + low|mid|high"},
"objects":[{"name":"","count":0,"colors_hex":[],"material":"","pattern":"","distance":"near|mid|far","position":"left|center|right"}],
"reference_objects":[{"name":"floor tile|paving stone|curb|lane marking|door|stair step|car|person|other","why_useful":"known standard size helps measure scale"}],
"ground":{"type":"","colors_hex":[]},"vegetation":[{"type":"","count":0}],"lighting":"","people_visible":0,"vehicles_visible":0,
"buildable_assets":[""],"confidence":0.0}
Do NOT guess heights in meters; heights come from measurement, not from you.`;
const CODE_SYS = `You write browser JavaScript for a three.js game (global THREE, plugin host YZW.register({id,order,init(world),update(dt,world),dispose()})).
world.scene is a THREE.Scene. Coordinates: x east, z south, y up, meters. Output ONLY the complete file content, no markdown fences, no explanations.`;

const json = (o, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' } });
const SAFE_HOSTS = Object.freeze(['raw.githubusercontent.com', 'api.github.com', 'raw.githack.com', 'esh27.com']);
function isSafeRemoteUrl(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 2048) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return SAFE_HOSTS.includes(h) || h.endsWith('.esh27.com');
  } catch (e) { return false; }
}
const now = () => new Date().toISOString();
async function getJ(kv, k, d) { const v = await kv.get(k); if (!v) return d; try { const p = JSON.parse(v); return p == null ? d : p; } catch (e) { return d; } }
// סטטוס המשימה נשמר ב-metadata של המפתח: list מחזיר אותו בחינם, בלי get לכל משימה (חיסכון במכסת הקריאות)
const tmeta = t => ({ s: t.status, p: t.prio || 5, r: t.reviewed === true ? 1 : 0, ty: t.type });
const putT = (env, t, key) => env.KV.put(key || 't:' + t.id, JSON.stringify(t), { metadata: tmeta(t) });
async function listT(env) { const keys = []; let cursor; do { const l = await env.KV.list({ prefix: 't:', cursor }); keys.push(...l.keys); cursor = l.list_complete ? null : l.cursor; } while (cursor); return keys; }

async function examples(env, type) {
  const ex = await getJ(env.KV, 'ex:' + type, []);
  return ex.slice(-3).map(e => `Example (${e.verdict}): ${e.note}`).join('\n');
}

async function runPhoto(env, t) {
  if (!t || !t.input || typeof t.input !== 'object') throw new Error('missing input');
  if (!env || !env.AI) throw new Error('ai unavailable');
  let buf;
  if (t.input.kv) { if (!env.SCAN) throw new Error('scan missing'); buf = await env.SCAN.get(t.input.kv, 'arrayBuffer'); if (!buf) throw new Error('kv missing'); }
  else {
    if (!isSafeRemoteUrl(t.input.url)) throw new Error('disallowed url');
    const r = await fetch(t.input.url, { headers: { 'user-agent': 'esh27-vision' } }); if (!r.ok) throw new Error('fetch ' + r.status); buf = await r.arrayBuffer();
  }
  if (buf.byteLength > 9e6) throw new Error('too big');
  const uri = 'data:image/jpeg;base64,' + Buffer.from(buf).toString('base64');
  const ex = await examples(env, 'photo');
  let view = null; try { view = await inView(env, t.input.sensors); } catch (e) { view = { error: String(e).slice(0, 200) }; }
  const s = await env.AI.run(M.vision, { messages: [{ role: 'user', content: [{ type: 'text', text: PHOTO_PROMPT + (view && view.buildings ? viewPrompt(view) : '') + (ex ? '\nLessons from review:\n' + ex : '') }, { type: 'image_url', image_url: { url: uri } }] }], max_tokens: 1600 });
  let parsed = null, txt = '';
  if (s.response && typeof s.response === 'object') parsed = s.response;   // לפעמים המודל מחזיר אובייקט מוכן
  else { txt = String(s.response || '').replace(/^```(json)?|```$/gm, '').trim(); try { parsed = JSON.parse(txt); } catch (e) { } }
  const fused = view && view.buildings ? await fuse(env, t.id, view, parsed) : 0;
  return { model: M.vision, parsed, raw: parsed ? undefined : txt, view, fused };
}
async function runCode(env, t) {
  if (!t || !t.input || typeof t.input !== 'object') throw new Error('missing input');
  if (!env || !env.AI) throw new Error('ai unavailable');
  let ctx = '';
  const urls = Array.isArray(t.input.context_urls) ? t.input.context_urls : [];
  for (const u of urls.slice(0, 3)) { if (!isSafeRemoteUrl(u)) continue; const r = await fetch(u); if (r.ok) ctx += `\n// ---- ${u.split('/').pop()} ----\n` + (await r.text()).slice(0, 6000); }
  const ex = await examples(env, 'code');
  const out = await env.AI.run(M.code, { messages: [{ role: 'system', content: CODE_SYS + (ex ? '\nLessons from review:\n' + ex : '') }, { role: 'user', content: String(t.input.spec || '') + (ctx ? '\nReference code:' + ctx : '') }], max_tokens: 3500, temperature: 0.2 });
  return { model: M.code, file: t.input.file, content: (out.response || '').replace(/^```[a-z]*\n?|```\s*$/gm, '') };
}
async function runText(env, t) {
  if (!t || !t.input || !env || !env.AI) throw new Error('missing input or ai');
  const out = await env.AI.run(M.text, { input: t.input.prompt, reasoning: { effort: 'low' } });
  const text = out.output_text || (out.output || []).flatMap(o => o.content || []).map(c => c.text || '').join('') || out.response || JSON.stringify(out).slice(0, 4000);
  return { model: M.text, text };
}
async function runTexture(env, t) {
  if (!t || !t.input || !env || !env.AI) throw new Error('missing input or ai');
  const out = await env.AI.run(M.texture, { prompt: t.input.prompt, steps: 6 });
  await env.KV.put('img:' + t.id, out.image);   // base64 jpeg
  return { model: M.texture, image_key: 'img:' + t.id };
}
const IL_BASE = 'https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/cedaa5b8cbec3a1c1488e30f5241f9b770e3015a/il/tiles/v/';
const ASH_BASE = 'https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/integration/world/data/tiles/v/';
async function gzJSON(url) { try { const r = await fetch(url, { cf: { cacheTtl: 86400 } }); if (!r.ok || !r.body) return null; const ds = r.body.pipeThrough(new DecompressionStream('gzip')); return JSON.parse(await new Response(ds).text()); } catch (e) { return null; } }
async function ashKeys(env) {
  try { let k = await env.KV.get('ashkeys'); if (k) { const parsed = JSON.parse(k); if (Array.isArray(parsed)) return new Set(parsed); } } catch (e) {}
  try {
    const r = await fetch('https://raw.githubusercontent.com/ArielSivkov/codesandbox-template-nuxt/twin-world/twin/integration/world/data/cities/ashdod/manifest.json');
    if (!r.ok) return new Set();
    const m = await r.json(); const tiles = Array.isArray(m && m.tiles) ? m.tiles : [];
    await env.KV.put('ashkeys', JSON.stringify(tiles), { expirationTtl: 86400 });
    return new Set(tiles);
  } catch (e) { return new Set(); }
}
async function inView(env, sensors) {
  const pos = sensors && (sensors.pos || sensors.gps), head = sensors && sensors.heading;
  if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lon) || !Number.isFinite(head)) return null;
  const it = wgs84ToItm(pos.lat, pos.lon), cam = { E: it.E - OFFSET[0], N: it.N - OFFSET[1], heading: head, hfov: hfovDeg((sensors.video && sensors.video.width) || 2160, (sensors.video && sensors.video.height) || 3840) };
  const tx = Math.floor(cam.E / 1000), ty = Math.floor(cam.N / 1000), ak = await ashKeys(env), tiles = new Map();
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const k = (tx + dx) + '_' + (ty + dy); const t = await gzJSON((ak.has(k) ? ASH_BASE : IL_BASE) + k + '.json.gz'); if (t) tiles.set(k, t); }
  return { cam: { E: +cam.E.toFixed(1), N: +cam.N.toFixed(1), heading: head, hfov: +cam.hfov.toFixed(1), acc: pos.acc }, buildings: visible(tiles, cam).slice(0, 8) };
}
function viewPrompt(v) {
  if (!v || !Array.isArray(v.buildings) || !v.buildings.length) return '';
  return '\n\nThe map says these buildings should be in the photo, listed left to right with their horizontal position as % of image width:\n' + v.buildings.filter(b => b && typeof b === 'object').map(b => `- ${b.id}: from ${b.from_pct}% to ${b.to_pct}%, about ${Math.round(Number.isFinite(b.dist_m) ? b.dist_m : 0)} m away`).join('\n') + '\nAdd to the JSON a field "buildings": [{"id":"<id from the list>","floors_counted":<integer or null if you cannot see it>,"roof_visible":true|false,"ground_visible":true|false,"confidence":0..1}]. Count only floors you can actually see; do not guess from the map.';
}
async function fuse(env, photoId, v, parsed) {
  if (!env || !env.KV || !v || !Array.isArray(v.buildings) || !parsed || !Array.isArray(parsed.buildings)) return 0; let n = 0;
  for (const o of parsed.buildings) {
    if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !o.id) continue;
    const ref = v.buildings.find(b => b && b.id === o.id);
    const f = typeof o.floors_counted === 'symbol' ? NaN : parseInt(o.floors_counted, 10);
    if (!ref || !(f >= 1 && f <= 80)) continue;
    let rec; try { rec = JSON.parse(await env.KV.get('bld:' + o.id) || '{"obs":[]}'); } catch (e) { rec = { obs: [] }; }
    if (!rec || !Array.isArray(rec.obs)) rec = { obs: [] };
    const rawConf = typeof o.confidence !== 'symbol' && Number.isFinite(+o.confidence) ? +o.confidence : 0.5;
    const conf = Math.max(0.05, Math.min(1, rawConf));
    const dist = Math.max(0, typeof ref.dist_m !== 'symbol' && Number.isFinite(+ref.dist_m) ? +ref.dist_m : 0);
    rec.obs = rec.obs.filter(x => x && x.photo !== photoId).concat([{ photo: photoId, floors: f, roof: !!o.roof_visible, ground: !!o.ground_visible, conf, dist, map_floors: ref.map_floors, t: new Date().toISOString() }]).slice(-30);
    let sw = 0, sx = 0, sxx = 0; for (const x of rec.obs) { const xc = typeof x.conf !== 'symbol' && Number.isFinite(+x.conf) ? Math.max(0, +x.conf) : 0, xd = Math.max(0, typeof x.dist !== 'symbol' && Number.isFinite(+x.dist) ? +x.dist : 0), xf = typeof x.floors !== 'symbol' ? +x.floors : NaN; if (!(xc > 0) || !Number.isFinite(xf)) continue; const sg = x.roof && x.ground ? 0.8 : 2, w = xc / (sg * sg) / (1 + xd / 300); sw += w; sx += w * xf; sxx += w * xf * xf; }
    if (!(sw > 0)) continue;
    const mean = sx / sw, sd = Math.sqrt(Math.max(0, sxx / sw - mean * mean)), se = Math.sqrt(1 / sw), sig = Math.max(sd / Math.sqrt(rec.obs.length), Math.min(se, 2));
    rec.est = { floors: +mean.toFixed(1), sigma_floors: +sig.toFixed(2), n: rec.obs.length, height_m: +(mean * 3.0 + 1.0).toFixed(1), height_sigma_m: +(sig * 3.0 + 0.5).toFixed(1), map_floors: ref.map_floors, note: 'height = floors*3m + 1m (estimate)' };
    try { await env.KV.put('bld:' + o.id, JSON.stringify(rec)); n++; } catch (e) {}
  }
  return n;
}

const RUN = { photo: runPhoto, code: runCode, text: runText, texture: runTexture };

async function syncPhotos(env, have) {   // כל תמונה חדשה בתיקיית הריפו נכנסת לתור אוטומטית
  const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${PHOTO_DIR}?ref=${BR}`, { headers: { 'user-agent': 'esh27-vision', accept: 'application/vnd.github+json' } });
  if (!r.ok) return 'gh ' + r.status;
  const files = await r.json();
  if (!Array.isArray(files)) return 0;
  let n = 0;
  for (const f of files) {
    if (!f || typeof f.name !== 'string' || typeof f.sha !== 'string' || !/\.(jpe?g)$/i.test(f.name)) continue;
    const id = 'photo-' + f.name.replace(/\.[^.]+$/, '') + '-' + f.sha.slice(0, 7);
    if (have.has('t:' + id)) continue;
    await putT(env, ({ id, type: 'photo', status: 'pending', prio: 5, created: now(), input: { name: f.name, url: f.download_url } }));
    n++;
  }
  return n;
}

async function syncScan(env, have) {   // תמונות מהסורק באתר scan.esh27.com נכנסות לתור לבד
  if (!env.SCAN) return 'no scan';
  let n = 0, cursor;
  do {
    const l = await env.SCAN.list({ prefix: 'img/', cursor }); cursor = l.list_complete ? null : l.cursor;
    for (const k of l.keys) {
      if (!/\.jpe?g$/i.test(k.name)) continue;
      const id = 'scan-' + k.name.slice(4).replace(/[^\w.-]/g, '_');
      if (have.has('t:' + id)) continue;
      const meta = await env.SCAN.get('meta/' + k.name.slice(4) + '.json');
      let sensors = null; if (meta) { try { sensors = JSON.parse(meta); } catch (e) { sensors = null; } }
      await putT(env, ({ id, type: 'photo', status: 'pending', prio: 2, created: now(), input: { name: k.name, kv: k.name, sensors } }));
      n++;
    }
  } while (cursor && n < 50);
  return n;
}

async function tick(env) {
  const st = await getJ(env.KV, 'status', { runs: 0 });
  st.runs++; st.t = now();
  // מכסה יומית חינמית (10,000 נוירונים) נגמרה → מחכים לחצות UTC בלי לשרוף ניסיונות
  if (st.pause_until && Date.now() < Date.parse(st.pause_until)) { await env.KV.put('status', JSON.stringify(st)); return; }
  const keys = await listT(env), have = new Set(keys.map(k => k.name));
  // מפתחות בלי metadata (ישנים, או שנכתבו מבחוץ דרך ה-API): קוראים פעם אחת ומשלימים, עד 25 בריצה
  let mig = 0;
  for (const k of keys) { if (k.metadata && k.metadata.s) continue; if (mig >= 25) break; const t = await getJ(env.KV, k.name, null); mig++; if (t) { await putT(env, t, k.name); k.metadata = tmeta(t); } }
  st.migrated = mig;
  if (st.runs % 2 === 1) st.sync = await syncPhotos(env, have);   // כל 10 דקות
  if (st.runs % 2 === 0) st.scan = await syncScan(env, have);
  const cand = keys.filter(k => k.metadata && k.metadata.s === 'pending').sort((a, b) => a.metadata.p - b.metadata.p).slice(0, 2);
  const tasks = [];
  for (const k of cand) { const t = await getJ(env.KV, k.name, null); if (t && t.status === 'pending') tasks.push(t); }
  let done = 0;
  for (const t of tasks.slice(0, 2)) {
    const t0 = Date.now();
    try { if (!Object.prototype.hasOwnProperty.call(RUN, t.type)) throw new Error('unknown task type: ' + t.type); t.result = await RUN[t.type](env, t); t.status = 'done'; }
    catch (e) { const msg = String(e);
      if (/4006|daily free allocation/.test(msg)) { st.pause_until = new Date(Date.now() + 30 * 60e3).toISOString(); st.pause_hits = (st.pause_hits || 0) + 1; st.pause_reason = 'מכסה יומית חינמית נגמרה'; t.status = 'pending'; t.error = 'ממתין למכסה'; await putT(env, t); break; }
      t.tries = (t.tries || 0) + 1; t.error = msg.slice(0, 300); t.status = t.tries >= 3 ? 'failed' : 'pending'; }
    t.ms = Date.now() - t0; t.finished = now();
    await putT(env, t); done++;
  }
  st.last_done = done;
  await env.KV.put('status', JSON.stringify(st));
}

export default {
  async scheduled(ev, env, ctx) {
    try {
      if (!env || !env.KV) return;
      try { await radar(env, M.text); await radarSummary(env, M.text); } catch (e) {}
      await tick(env);
    } catch (e) {}
  },
  async fetch(req, env) {
    try {   // לקריאה בלבד: מצב התור ותוצאות
      if (!req || typeof req.url !== 'string') return json({ error: 'bad request' }, 400);
      if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method not allowed' }, 405);
      let u;
      try { u = new URL(req.url); } catch (e) { return json({ error: 'bad request' }, 400); }
      if (!env || !env.KV) return json({ error: 'storage unavailable' }, 503);
      if (u.pathname === '/status') {
        const list = await env.KV.list({ prefix: 't:' }); const c = Object.create(null);
        for (const k of list.keys) { const x = String((k.metadata && k.metadata.s) || 'לא מסומן'); c[x] = (c[x] || 0) + 1; }
        return json({ status: await getJ(env.KV, 'status', {}), counts: c });
      }
      if (u.pathname === '/task') { const id = u.searchParams.get('id') || ''; if (!id || id.length > 200 || /\.\./.test(id) || /^scan-/.test(id)) return json({ error: 'not found' }, 404); return json(await getJ(env.KV, 't:' + id, { error: 'not found' })); }
      if (u.pathname === '/radar') { const d = u.searchParams.get('d') || 'latest'; if (!/^(latest|\d{4}-\d{2}-\d{2})$/.test(d)) return json({ error: 'bad date' }, 400); return new Response((await env.KV.get('radar:' + d)) || '{"error":"not yet"}', { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' } }); }
      if (u.pathname === '/img') { const id = u.searchParams.get('id') || ''; if (!id || id.length > 200 || /\.\./.test(id)) return json({ error: 'not found' }, 404); const b = await env.KV.get('img:' + id); return b ? new Response(Buffer.from(b, 'base64'), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } }) : json({ error: 'not found' }, 404); }
      return json({ name: 'esh27-vision', endpoints: ['/status', '/task?id=', '/img?id='] });
    } catch (e) { return json({ error: 'server error' }, 500); }
  }
};
