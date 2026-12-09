/* מחלקת הדמויות · worker/llm-proxy.js — שלד בלבד, לא פרוס. Cloudflare Worker שמחזיר שורת דיאלוג קצרה בעברית לדמות.
   אבטחה: מקור מורשה בלבד, אורך מוגבל, הגבלת קצב לכל IP (בזיכרון – להחליף ב-Rate Limiting binding / Durable Object לפני פריסה),
   בלי לשמור שאלות, בלי נתונים אישיים. הלקוח (dialogue.js → LLMHook) מגביל גם הוא: 4 לדקה, 30 לסשן, זמן קצוב 7 שנ', ונופל לעץ הלא-מקוון.
   עלות (מחירון Workers AI, נבדק 23.11.2026): 10,000 Neurons ביום חינם, אחר כך $0.011 ל-1,000 Neurons.
   @cf/meta/llama-3.1-8b-instruct-fp8: $0.152 למיליון אסימוני קלט, $0.287 למיליון אסימוני פלט.
   תשובה טיפוסית ≈ 400 אסימוני קלט + 80 פלט ≈ $0.00008 → אלף תשובות ≈ 8 סנט. הערה: עברית של מודל 8B בינונית – לבדוק איכות לפני שמפעילים. */
const ROLES = Object.freeze({
  'קבלן ביצוע': 'אתה אבי, קבלן ביצוע באתר בנייה באשדוד. ענה בקצרה, בעברית יומיומית ובנימוס. אל תמסור מחירים מדויקים; הצע לפתוח הצעה בלוח היזם.',
  'דיירת בבניין': 'את רחל, דיירת ותיקה בבניין באשדוד שמתעניינת בהתחדשות עירונית. שאלי ושתפי בחשש ובסקרנות. אל תיתני ייעוץ משפטי; המליצי לבדוק עם עו"ד ועם העירייה.',
  'בעל החנות': 'אתה יוסי, בעל חנות שכונתית באשדוד. ענה בקצרה ובחום.',
  'מצילה': 'את נועה, מצילה בחוף באשדוד. ענייני בטיחות במים בלבד, בקצרה. לעולם אל תעודדי כניסה למים בלי הצלה.',
});
const ALLOWED = Object.freeze(['https://yazam.esh27.com', 'https://esh27.com', 'https://raw.githack.com']);
const MAX_BODY_BYTES = 8192;
const hits = new Map();   // זמני – לא משותף בין מופעים
export default {
  async fetch(req, env) {
    let headers, rawMethod;
    try {
      headers = req && req.headers;
      rawMethod = req && req.method;
    } catch (_) {
      return new Response('bad request', { status: 400, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    }
    if (!headers || typeof headers.get !== 'function') {
      return new Response('bad request', { status: 400, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    }
    let origin = '', rawIp = 'x', rawCl = '';
    try {
      const hO = headers.get('origin'), hI = headers.get('cf-connecting-ip'), hC = headers.get('content-length');
      origin = (hO != null && typeof hO !== 'symbol') ? String(hO) : '';
      rawIp = (hI != null && typeof hI !== 'symbol') ? String(hI) : 'x';
      rawCl = (hC != null && typeof hC !== 'symbol') ? String(hC) : '';
    } catch (e) {
      return new Response('bad request', { status: 400, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    }
    const okOrigin = ALLOWED.includes(origin);
    const cors = Object.assign(
      { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'vary': 'origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
      okOrigin ? { 'access-control-allow-origin': origin } : {}
    );
    const jsonHdr = Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors);
    const method = typeof rawMethod === 'string' ? rawMethod.toUpperCase() : '';
    if (method === 'OPTIONS') return new Response(null, { status: okOrigin ? 204 : 403, headers: cors });
    if (!okOrigin) return new Response('forbidden', { status: 403, headers: cors });
    if (method !== 'POST') return new Response('method not allowed', { status: 405, headers: cors });
    const cl = Number(rawCl || 0);
    if (Number.isFinite(cl) && cl < 0) return new Response('bad request', { status: 400, headers: cors });
    if (Number.isFinite(cl) && cl > MAX_BODY_BYTES) return new Response(JSON.stringify({ error: 'payload_too_large' }), { status: 413, headers: jsonHdr });
    const ip = rawIp.slice(0, 64), now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000);
    if (h.length >= 6) return new Response(JSON.stringify({ error: 'rate' }), { status: 429, headers: jsonHdr });
    h.push(now); hits.delete(ip); hits.set(ip, h);
    if (hits.size > 1000) {
      for (const [k, arr] of hits) { const alive = arr.filter(t => now - t < 60000); if (alive.length) hits.set(k, alive); else hits.delete(k); }
      while (hits.size >= 1000) { hits.delete(hits.keys().next().value); }
    }
    let body; try { body = await req.json(); } catch (e) { return new Response('bad json', { status: 400, headers: cors }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return new Response('bad request', { status: 400, headers: cors });
    let rawRole, rawQ;
    try { rawRole = body.role; rawQ = body.q; } catch (_) { return new Response('bad request', { status: 400, headers: cors }); }
    const sys = typeof rawRole === 'string' && Object.prototype.hasOwnProperty.call(ROLES, rawRole) ? ROLES[rawRole] : '';
    const q = typeof rawQ === 'string' ? rawQ.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 300).trim() : '';
    if (!sys || !q) return new Response('bad request', { status: 400, headers: cors });
    let ai = null;
    try { ai = env && env.AI; } catch (_) { ai = null; }
    if (!ai || typeof ai.run !== 'function') {
      return new Response(JSON.stringify({ error: 'ai_unavailable' }), { status: 503, headers: jsonHdr });
    }
    try {
      const r = await ai.run('@cf/meta/llama-3.1-8b-instruct-fp8', { max_tokens: 120, temperature: 0.6,
        messages: [{ role: 'system', content: sys + ' ענה בשני משפטים לכל היותר. זה משחק; אל תמציא עובדות על אנשים אמיתיים.' }, { role: 'user', content: q }] });
      const answer = (r && typeof r.response === 'string' ? r.response : '').slice(0, 600);
      return new Response(JSON.stringify({ answer }), { headers: jsonHdr });
    } catch (e) {
      return new Response(JSON.stringify({ error: 'ai_unavailable' }), { status: 503, headers: jsonHdr });
    }
  },
};
/* wrangler.toml (דוגמה, לא פרוס):
   name = "esh27-npc-llm"
   main = "worker/llm-proxy.js"
   compatibility_date = "2026-11-01"
   [ai]
   binding = "AI"
*/
