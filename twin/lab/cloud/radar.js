// 📡 רדאר קוד פתוח — פעם ביום: מה חדש ב-HF וב-GitHub שרלוונטי ל"לוח היזם"
// בלי טוקנים של קלוד: שליפה חינמית + סיכום במודל הענן החינמי (gpt-oss-120b)
const HF_TAGS = Object.freeze(['depth-estimation', 'image-to-3d', 'text-to-3d', 'image-segmentation', 'text-to-speech', 'text-to-audio', 'mask-generation', 'keypoint-detection']);
const GH_TOPICS = Object.freeze(['gaussian-splatting', 'threejs', 'webgpu', '3d-reconstruction', 'photogrammetry', 'procedural-generation', 'openstreetmap', 'game-engine', 'slam']);
const UA = Object.freeze({ 'user-agent': 'esh27-radar', accept: 'application/json' });
const day = () => new Date().toISOString().slice(0, 10);

const safeParse = (s, fb) => { if (!s) return fb; try { const v = JSON.parse(s); return v == null ? fb : v; } catch (e) { return fb; } };

async function hf(tag) {
  try {
    const r = await fetch(`https://huggingface.co/api/models?pipeline_tag=${tag}&sort=trendingScore&limit=8`, { headers: UA });
    if (!r.ok) return [];
    const list = await r.json();
    return (Array.isArray(list) ? list : []).filter(m => m && typeof m === 'object').map(m => ({ src: 'hf', id: m.id || m.modelId, tag, likes: m.likes || 0, dl: m.downloads || 0, url: 'https://huggingface.co/' + (m.id || m.modelId) }));
  } catch (e) { return []; }
}
async function gh(topic, since) {
  try {
    const q = encodeURIComponent(`topic:${topic} pushed:>${since} stars:>30`);
    const r = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=6`, { headers: UA });
    if (!r.ok) return [];
    const data = await r.json();
    return ((data && Array.isArray(data.items) && data.items) || []).filter(x => x && typeof x === 'object').map(x => ({ src: 'gh', id: x.full_name, tag: topic, stars: x.stargazers_count, lic: x.license && x.license.spdx_id, desc: (x.description || '').slice(0, 160), url: x.html_url }));
  } catch (e) { return []; }
}

export async function radar(env, model, force) {
  if (!env || !env.KV) return null;
  const d = day();
  try {
    if (!force && (await env.KV.get('radar:last')) === d) return null;
    if (!force && new Date().getUTCHours() < 1) return null;       // מחכים שהמכסה היומית תתחדש
    await env.KV.put('radar:last', d);
    const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const all = (await Promise.all([...HF_TAGS.map(hf), ...GH_TOPICS.map(t => gh(t, since))])).flat();
    const seenRaw = safeParse(await env.KV.get('radar:seen'), []);
    const seen = new Set(Array.isArray(seenRaw) ? seenRaw : []);
    const fresh = all.filter(x => x.id && !seen.has(x.src + ':' + x.id));
    fresh.forEach(x => seen.add(x.src + ':' + x.id));
    await env.KV.put('radar:seen', JSON.stringify([...seen].slice(-4000)));
    const rep = { date: d, scanned: all.length, fresh: fresh.length, summary: '', items: fresh.slice(0, 80) };
    await env.KV.put('radar:latest', JSON.stringify(rep));     // קודם שומרים את הנתונים הגולמיים
    return rep;
  } catch (e) { return null; }
}

// סיכום בעברית — רק כשיש מכסה חינמית (לא בזמן השהיה), עד 3 ניסיונות ליום
export async function radarSummary(env, model) {
  if (!env || !env.KV) return;
  try {
    const stRaw = safeParse(await env.KV.get('status'), {});
    const st = (stRaw && typeof stRaw === 'object' && !Array.isArray(stRaw)) ? stRaw : {};
    if (st.pause_until && Date.now() < Date.parse(st.pause_until)) return;
    const rep = safeParse(await env.KV.get('radar:latest'), null);
    if (!rep || typeof rep !== 'object' || Array.isArray(rep)) return;
    const tries = (typeof rep.tries === 'number' && Number.isFinite(rep.tries) && rep.tries >= 0) ? Math.floor(rep.tries) : 0;
    if (rep.summary || !rep.fresh || tries >= 3) return;
    rep.tries = tries + 1;
    await env.KV.put('radar:latest', JSON.stringify(rep));
    if (typeof model !== 'string' || !model) return;
    const prompt = `אתה סורק טכנולוגיה עבור "לוח היזם": תאום תלת-ממדי של ישראל בדפדפן (three.js), סורק טלפון שמודד בניינים, מודלי ענן חינמיים.
מתוך הרשימה, בחר עד 8 פריטים שהכי יקדמו את המשחק (עומק/גובה בניינים, שחזור תלת-ממד, דמויות, קול עברי, ביצועים בדפדפן).
לכל פריט שורה אחת בעברית: אמוג'י, שם, מה זה נותן לנו, רישיון אם ידוע, וציון 1-5. אל תמציא נתונים שלא ברשימה.
${JSON.stringify(Array.isArray(rep.items) ? rep.items : [])}`;
    try {
      const out = env.AI ? await env.AI.run(model, { input: prompt, reasoning: { effort: 'low' } }) : null;
      rep.summary = (out && (out.output_text || (Array.isArray(out.output) ? out.output : []).flatMap(o => (o && o.content) || []).map(c => (c && c.text) || '').join('') || out.response)) || '';
    } catch (e) { rep.err = String(e && e.message || e).slice(0, 200); }
    await env.KV.put('radar:latest', JSON.stringify(rep));
    if (typeof rep.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rep.date)) {
      await env.KV.put('radar:' + rep.date, JSON.stringify(rep), { expirationTtl: 60 * 86400 });
    }
  } catch (e) { /* */ }
}
