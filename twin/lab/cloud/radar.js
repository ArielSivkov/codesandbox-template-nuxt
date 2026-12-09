// 📡 רדאר קוד פתוח — פעם ביום: מה חדש ב-HF וב-GitHub שרלוונטי ל"לוח היזם"
// בלי טוקנים של קלוד: שליפה חינמית + סיכום במודל הענן החינמי (gpt-oss-120b)
const HF_TAGS = Object.freeze(['depth-estimation', 'image-to-3d', 'text-to-3d', 'image-segmentation', 'text-to-speech', 'text-to-audio', 'mask-generation', 'keypoint-detection']);
const GH_TOPICS = Object.freeze(['gaussian-splatting', 'threejs', 'webgpu', '3d-reconstruction', 'photogrammetry', 'procedural-generation', 'openstreetmap', 'game-engine', 'slam']);
const UA = Object.freeze({ 'user-agent': 'esh27-radar', accept: 'application/json' });
const day = () => new Date().toISOString().slice(0, 10);

const safeParse = (s, fb) => { if (!s) return fb; try { const v = JSON.parse(s); return v == null ? fb : v; } catch (e) { return fb; } };
const prop = (o, k) => { if (!o || typeof o !== 'object') return undefined; try { return o[k]; } catch (_) { return undefined; } };

async function hf(tag) {
  try {
    const r = await fetch(`https://huggingface.co/api/models?pipeline_tag=${tag}&sort=trendingScore&limit=8`, { headers: UA });
    if (!r.ok) return [];
    const list = await r.json();
    return (Array.isArray(list) ? list : []).filter(m => m && typeof m === 'object').map(m => {
      const id = typeof m.id === 'string' ? m.id : (typeof m.modelId === 'string' ? m.modelId : '');
      return { src: 'hf', id, tag, likes: Number.isFinite(m.likes) ? m.likes : 0, dl: Number.isFinite(m.downloads) ? m.downloads : 0, url: id ? 'https://huggingface.co/' + id : '' };
    }).filter(m => m.id);
  } catch (e) { return []; }
}
async function gh(topic, since) {
  try {
    const q = encodeURIComponent(`topic:${topic} pushed:>${since} stars:>30`);
    const r = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=6`, { headers: UA });
    if (!r.ok) return [];
    const data = await r.json();
    return ((data && Array.isArray(data.items) && data.items) || []).filter(x => x && typeof x === 'object').map(x => ({
      src: 'gh',
      id: typeof x.full_name === 'string' ? x.full_name : '',
      tag: topic,
      stars: Number.isFinite(x.stargazers_count) ? x.stargazers_count : 0,
      lic: x.license && typeof x.license.spdx_id === 'string' ? x.license.spdx_id : undefined,
      desc: typeof x.description === 'string' ? x.description.slice(0, 160) : '',
      url: typeof x.html_url === 'string' ? x.html_url : '',
    })).filter(x => x.id);
  } catch (e) { return []; }
}

export async function radar(env, model, force) {
  const kv = prop(env, 'KV');
  if (!kv) return null;
  const d = day();
  try {
    if (!force && (await kv.get('radar:last')) === d) return null;
    if (!force && new Date().getUTCHours() < 1) return null;       // מחכים שהמכסה היומית תתחדש
    const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const all = (await Promise.all([...HF_TAGS.map(hf), ...GH_TOPICS.map(t => gh(t, since))])).flat();
    if (!all.length) return null;
    await kv.put('radar:last', d);
    const seenRaw = safeParse(await kv.get('radar:seen'), []);
    const seen = new Set(Array.isArray(seenRaw) ? seenRaw : []);
    const fresh = all.filter(x => x.id && !seen.has(x.src + ':' + x.id));
    fresh.forEach(x => seen.add(x.src + ':' + x.id));
    await kv.put('radar:seen', JSON.stringify([...seen].slice(-4000)));
    const rep = { date: d, scanned: all.length, fresh: fresh.length, summary: '', items: fresh.slice(0, 80) };
    await kv.put('radar:latest', JSON.stringify(rep));     // קודם שומרים את הנתונים הגולמיים
    return rep;
  } catch (e) { return null; }
}

// סיכום בעברית — רק כשיש מכסה חינמית (לא בזמן השהיה), עד 3 ניסיונות ליום
export async function radarSummary(env, model) {
  const kv = prop(env, 'KV');
  if (!kv) return;
  try {
    const stRaw = safeParse(await kv.get('status'), {});
    const st = (stRaw && typeof stRaw === 'object' && !Array.isArray(stRaw)) ? stRaw : {};
    if (st.pause_until && Date.now() < Date.parse(st.pause_until)) return;
    const rep = safeParse(await kv.get('radar:latest'), null);
    if (!rep || typeof rep !== 'object' || Array.isArray(rep)) return;
    const tries = (typeof rep.tries === 'number' && Number.isFinite(rep.tries) && rep.tries >= 0) ? Math.floor(rep.tries) : 0;
    if (rep.summary || !rep.fresh || tries >= 3) return;
    rep.tries = tries + 1;
    await kv.put('radar:latest', JSON.stringify(rep));
    if (typeof model !== 'string' || !model) return;
    const prompt = `אתה סורק טכנולוגיה עבור "לוח היזם": תאום תלת-ממדי של ישראל בדפדפן (three.js), סורק טלפון שמודד בניינים, מודלי ענן חינמיים.
מתוך הרשימה, בחר עד 8 פריטים שהכי יקדמו את המשחק (עומק/גובה בניינים, שחזור תלת-ממד, דמויות, קול עברי, ביצועים בדפדפן).
לכל פריט שורה אחת בעברית: אמוג'י, שם, מה זה נותן לנו, רישיון אם ידוע, וציון 1-5. אל תמציא נתונים שלא ברשימה.
${JSON.stringify(Array.isArray(rep.items) ? rep.items : [])}`;
    try {
      const ai = prop(env, 'AI');
      const out = ai && typeof ai.run === 'function' ? await ai.run(model, { input: prompt, reasoning: { effort: 'low' } }) : null;
      const ot = prop(out, 'output_text');
      const oa = prop(out, 'output');
      const orsp = prop(out, 'response');
      const rawSum = (typeof ot === 'string' && ot) ||
        (Array.isArray(oa) ? oa.flatMap(o => (o && Array.isArray(o.content) ? o.content : [])).map(c => (c && typeof c.text === 'string' ? c.text : '')).join('') : '') ||
        (typeof orsp === 'string' ? orsp : '');
      rep.summary = typeof rawSum === 'string' ? rawSum : '';
    } catch (e) { rep.err = String(e && e.message || e).slice(0, 200); }
    await kv.put('radar:latest', JSON.stringify(rep));
    if (typeof rep.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rep.date)) {
      await kv.put('radar:' + rep.date, JSON.stringify(rep), { expirationTtl: 60 * 86400 });
    }
  } catch (e) { /* */ }
}
