/* 92-kfar.js: כפר אש, גרסה 2. אי דמיוני בים הפתוח, ובו סוכני המחשב שמוסיפים לעולם. לא קיים באשדוד.
 * One button in the street. Before the press: nothing in the scene, no request. What stands in the village is DATA (data/yomi/kfar.json, field "things"),
 * so a resident can add or change something without a new release. Contract: tools/yomi_kfar.contract.json, written only by tools/yomi_kfar.py.
 * Address: ?kfar2=0 or ?kfar=0 off | ?kfar=1 opens the village | ?pres=1 nothing at all | ?dofek=0 the village without its pulse (no heart, no beam, no ring, residents stand still).
 * The pulse never flashes: old work is a dim heart alone, and the warm beat is one soft wave a second that is weaker near the board (shine()).
 * The old village (432-kfar-island.js, put in by the Worker) is switched off when both are on the page. With ?kfar2=0 it is left alone.
 * Part 1 knows no window and no three.js: the tools count and check with the same functions in node.
 */
(function (root) {
  'use strict';
  const NODE = typeof module === 'object' && !!module && !!module.exports;

  // ------------------------------------------------ part 1: words, places and shapes. Metres from the centre: x east, z south, y above the ground
  const PLACE = { E: 162150, N: 634450, key: '162_634', tx: 162, ty: 634, Y: 4.2 };   // frame of the ground tiles. Real ITM 163658 / 635208
  const ARRIVE = { x: 0, z: 32, yaw: Math.PI, pitch: 0.24 };
  const WHO = [
    { key: 'city', icon: '🔭', name: 'משקפת', role: 'איסוף מהעיר', about: 'חיפוש ידיעות על אשדוד במקורות שפתוחים לכולם.', c: '#4a90c2', x: -3.6, z: 17 },
    { key: 'place', icon: '💡', name: 'זרקור', role: 'איסוף על מקום', about: 'חיפוש עובדות על מקום אחד בעיר: מה יש בו ואיך הוא נראה.', c: '#2f9e8f', x: 3.6, z: 17 },
    { key: 'check', icon: '⚖️', name: 'מאזניים', role: 'בדיקה', about: 'בדיקה של כל ידיעה מול המקור שלה, לפני שבונים.', c: '#8a6fc0', x: -3.5, z: 13.4 },
    { key: 'build', icon: '🔨', name: 'פטיש', role: 'בנייה', about: 'בנייה של מקום אחד בלילה, מחלקים פשוטים ולפי מה שנבדק.', c: '#e08a3c', x: 3.5, z: 13.4 },
    { key: 'guard', icon: '🔒', name: 'מנעול', role: 'שמירה', about: 'השוואה של העולם לפני ואחרי. מה שלא עובר בדיקה לא נוסף.', c: '#c2504a', x: -3.2, z: 9.6 },
    { key: 'diary', icon: '✏️', name: 'עיפרון', role: 'יומן', about: 'רישום קצר של מה שנוסף ושל מה שחדש בעיר, עם המקור.', c: '#d9b53a', x: 3.2, z: 9.6 },
    { key: null, icon: '🔧', name: 'בודק העולם', role: 'בדיקות', about: 'חיפוש תקלות בעולם הזה.', c: '#5d9c4a', x: -2.9, z: 5.6 },
    { key: null, icon: '👣', name: 'קו', role: 'הולכי הרחוב', about: 'הדמויות שהולכות ברחובות העולם.', c: '#c98fb0', x: 2.9, z: 5.6 },
  ];
  const NAME_Y = [1.72, 2.2, 2.8, 3.45], nameY = i => NAME_Y[Math.floor(i / 2)];   // the name signs climb with the distance, so that all eight can be read from the arrival
  const T = {
    title: 'כפר אש · מי מוסיף לעולם', foot: 'אי דמיוני · לא קיים באשדוד', agent: 'סוכן מחשב, לא אדם', none: 'עוד לא התחיל', apart: 'לא חלק מהעדכון הלילי.', aim: 'המטרה: מקום אחד חדש בכל לילה עבודה', sample: 'נתונים לדוגמה',
    arrival: 'כפר אש: אי דמיוני בים. סוכני המחשב שכאן מוסיפים לעולם מקומות לפי מידע פתוח.', first: 'כפר אש: אי דמיוני בים. סוכני המחשב שכאן יוסיפו לעולם מקומות לפי מידע פתוח.', in: ['🔥 כפר אש', 'סוכני המחשב של העולם'], out: ['↩ חזרה לעיר', 'אי דמיוני'], go: 'קח אותי לשם', nextGo: 'איפה המקום הבא?', nextHere: 'עוד לא נוסף כאן דבר. הבא בתור: ', list: 'מה חדש בעולם', close: 'סגירה',
    noVillage: 'הכפר לא נפתח כרגע', noData: 'הנתונים לא נטענו', noPlace: 'המקום לא נטען כרגע', post: 'אשדוד · 1.8 ק״מ',
  };
  const TOWER = { places: 'מקומות בעולם', nights: 'לילות עבודה', checked: 'ידיעות שאומתו', news: 'ידיעות על העיר', built: 'דברים שנבנו בכפר' };
  const STATUS = { checked: 'נבדק', source: 'לפי המקור, לא נבדק', estimate: 'משוער מתמונות וממפות, לא נמדד' };
  const num = v => typeof v === 'number' && Number.isFinite(v), isDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  const day = d => d.split('-').reverse().map(Number).join('.'), dm = d => day(d).split('.').slice(0, 2).join('.');

  /** The lines of the board, each with its kind: [kind, text]. d null = the file did not come. */
  function rows(d) {
    if (!d) return [['none', T.noData]]; const out = [], P = d.place, g = d.did && d.did.guard;
    if (d.sample) out.push(['sample', T.sample]);
    out.push(['night', d.night ? 'הלילה האחרון: ' + day(d.night) : d.began ? 'עוד לא נוסף מקום' : 'הלילה הראשון עוד לפנינו']);
    if (d.night) out.push(['what', P ? (P.night === d.night ? 'נוסף: ' + P.name : 'נוסף לאחרונה: ' + P.name + ' (' + dm(P.night) + ')') : g && g.place === 'NO' ? 'המקום שנבנה לא עבר בדיקה ולא נוסף' : 'עוד לא נוסף מקום']);
    if (!d.night && !d.places) out.push(['aim', T.aim]);
    if (d.places) out.push(['count', d.places === 1 ? 'מקום אחד בעולם עד עכשיו' : d.places + ' מקומות בעולם עד עכשיו']);
    if (d.next) out.push(['next', 'הבא בתור: ' + d.next]); return out;
  }
  const board = d => rows(d).map(r => r[1]);
  /** What a resident did in the night that is told: { head, line, small }. Only what the file proves. */
  function deed(d, w) {
    if (!w.key) return { line: T.apart }; if (!d) return { line: T.noData };
    const q = d.did && d.did[w.key], n = (d.nights && d.nights[w.key]) || 0, guard = d.did && d.did.guard;
    if (!d.began || (!q && !n)) return { line: T.none }; if (!d.night) return { line: 'העבודה התחילה, ועוד אין מה להראות.' };
    const src = q && (q.src === 0 ? '.' : q.src === 1 ? '. מקור אחד נקרא במלואו.' : '. ' + q.src + ' מקורות נקראו במלואם.');   // two sentences: a claim may also come from a source that was not read in full
    const say = {
      city: () => (q.n === 0 ? 'נעשה חיפוש, ולא נמצאה ידיעה חדשה.' : (q.n === 1 ? 'נאספה ידיעה אחת על העיר' : 'נאספו ' + q.n + ' ידיעות על העיר') + src),
      place: () => (q.n === 0 ? 'נעשה חיפוש, ולא נמצאה עובדה חדשה.' : (q.n === 1 ? 'נאספה עובדה אחת על המקום' : 'נאספו ' + q.n + ' עובדות על המקום') + src),
      check: () => (q.n === 0 ? 'לא הייתה ידיעה לבדוק.' : q.n === 1 ? 'נבדקה ידיעה אחת, והיא ' + (q.ok ? '' : 'לא ') + 'אומתה.' : 'נבדקו ' + q.n + ' ידיעות. ' + (q.ok === 0 ? 'אף אחת לא אומתה.' : q.ok === 1 ? 'אחת אומתה.' : q.ok + ' אומתו.')),
      build: () => 'נבנה מקום אחד מ־' + q.n + ' חלקים.',
      guard: () => (q.pairs === 0 ? '' : q.pairs === 1 ? 'הושוו שתי תמונות, לפני ואחרי. ' : 'הושוו ' + q.pairs + ' זוגות תמונות, לפני ואחרי. ') + ({ GO: 'המקום נוסף לעולם.', NO: 'המקום לא עבר בדיקה ולא נוסף.' }[q.place] || 'לא היה מקום חדש לבדוק.'),
      diary: () => (q.rows === 0 ? 'לא נכתבו שורות חדשות.' : q.rows === 1 ? 'נכתבה שורה אחת על מה שחדש.' : 'נכתבו ' + q.rows + ' שורות על מה שחדש.'),
    };
    const line = q ? say[w.key]() : w.key === 'build' && guard && guard.place === 'NO' ? 'נבנה מקום אחד, והוא לא עבר בדיקה.' : 'בעדכון הזה לא הייתה עבודה.';
    return { head: 'בעדכון של ' + day(d.night), line, small: n ? (n === 1 ? 'לילה אחד של עבודה עד אז' : n + ' לילות עבודה עד אז') : '' };
  }
  const sign = t => TOWER[t.m] + ': ' + t.now + ' מתוך ' + t.goal;
  const lit = t => Math.max(0, Math.min(t.floors, Math.floor(t.now / t.goal * t.floors)));
  const towerCard = t => ['היעד: ' + t.goal + '. עכשיו: ' + t.now + '.', t.now >= t.goal ? 'היעד הושג.' : t.goal === t.floors ? 'קומה מוארת לכל אחד.' : 'קומה מוארת לכל ' + t.goal / t.floors + '.'];

  // ---- the pulse: when the residents last worked, by the file and by the visitor's clock. Nothing is invented: no file or no work = no light, old work = a faint glow
  const PULSE = { head: 'דופק · ', last: 'עבדו לאחרונה: ', never: 'עוד לא עבדו כאן', began: 'העבודה התחילה, ועוד אין מה להראות', days: ['היום', 'אתמול', 'שלשום'], tonight: 'הלילה', of: 'בעדכון של ', untold: ['מה יצא מהעבודה של ', ' עוד לא כתוב כאן.'], go: 'נבנה מקום ונוסף לעולם.', no: 'נבנה מקום ולא עבר בדיקה.', none: 'לא היה מקום חדש בלילה הזה.', badge: 'הלב על החזה: עבודה בעדכון של ' };
  const AT = /^(20\d\d-\d\d-\d\d)T(\d\d):(\d\d)([+-])(\d\d):(\d\d)$/, part = h => (h < 3 || h > 21 ? 'בלילה' : h < 6 ? 'לפנות בוקר' : h < 12 ? 'בבוקר' : h < 17 ? 'בצהריים' : 'בערב');
  /** The date of now where the residents work. off = minutes from UTC as the file wrote them; without it, the date in Israel. */
  function today(now, off) {
    if (num(off)) return new Date(now + off * 6e4).toISOString().slice(0, 10);
    try { const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)); if (isDay(s)) return s; } catch (_) {}
    return new Date(now + 72e5).toISOString().slice(0, 10);
  }
  /** The last work that the file proves: { day, ms, hour, off } from worked_at, else { day } of the night that is told, else null. */
  function lastWork(d) {
    if (!d || !d.began) return null; const m = typeof d.worked_at === 'string' && AT.exec(d.worked_at), ms = m ? Date.parse(d.worked_at) : NaN;
    if (m && num(ms) && (!d.night || m[1] >= d.night)) return { day: m[1], ms, hour: +m[2], off: (m[4] === '-' ? -1 : 1) * (+m[5] * 60 + +m[6]) };
    return isDay(d.night) ? { day: d.night } : null;
  }
  /** The strength of the light of the village: 2 = worked in the last day (30 hours; without an hour in the file: today), 1 = up to three days, 0 = longer ago, or the time is not known, -1 = no file or never worked: no light.
   *  crew = the same for the night that is told: the small hearts follow it, also when worked_at is newer. head, untold and came are the sentences of the board.
   *  A clock of the visitor that stands before the work (odd) proves nothing: the faint glow and the date alone, without "today". */
  function pulse(d, now) {
    if (!d) return { level: -1, crew: -1, head: '', untold: '', came: '' }; const w = lastWork(d), g = d.did && d.did.guard, P = d.place;
    if (!w) return { level: d.began ? 0 : -1, crew: -1, head: d.began ? PULSE.began : PULSE.never, untold: '', came: '' };
    const t0 = Date.parse(today(now, w.off)), ago = x => Math.round((t0 - Date.parse(x)) / 864e5), byDay = n => (n < 0 ? 0 : n === 0 ? 2 : n <= 3 ? 1 : 0), hours = num(w.ms) ? (now - w.ms) / 36e5 : null, odd = hours !== null ? hours < -1 : ago(w.day) < 0, dd = Math.max(0, ago(w.day));
    const level = odd ? 0 : hours !== null ? (hours <= 30 ? 2 : hours <= 78 ? 1 : 0) : byDay(dd), told = isDay(d.night), crew = !told ? -1 : odd ? 0 : w.day === d.night ? level : byDay(ago(d.night));
    const hr = num(w.hour) ? part(w.hour) : '', am = num(w.off) && new Date(now + w.off * 6e4).getUTCHours() < 12;   // "tonight" is said only until noon of that day, by the clock of the residents; after it the night is over: "today"
    const head = PULSE.last + (odd ? dm(w.day) : (dd < 3 ? (dd === 0 && hr === 'בלילה' ? (am ? PULSE.tonight : PULSE.days[0]) : PULSE.days[dd] + (hr ? ' ' + hr : '')) : 'לפני ' + dd + ' ימים') + ' (' + dm(w.day) + ')');
    const what = !told || !g ? '' : P && P.night === d.night ? 'נוסף לעולם: ' + P.name : g.place === 'GO' ? PULSE.go : g.place === 'NO' ? PULSE.no : PULSE.none, newer = w.day !== d.night;
    return { level, crew, day: w.day, head, untold: newer ? PULSE.untold[0] + dm(w.day) + PULSE.untold[1] : '', came: what && newer ? PULSE.of + dm(d.night) + ': ' + what : what };
  }
  /** The board with its pulse: the first lines say when the residents last worked and what came of it, and the lines of board() that would say it twice are left out.
   *  max = the lines that fit on the board in the square: the count of places goes first, then an older place. The pulse, what came of it and the place that is next always stay. */
  function luach(d, now, max) {
    if (!d) return board(d); const p = pulse(d, now), P = d.place, old = !!(P && P.night !== d.night), r = rows(d).filter(([k]) => !p.day || (k !== 'night' && (k !== 'what' || old))), at = r.length && r[0][0] === 'sample' ? 1 : 0;
    r.splice(at, 0, ['pulse', PULSE.head + p.head], ...(p.untold ? [['untold', p.untold]] : []), ...(p.came ? [['came', p.came]] : []));
    for (const k of ['count', 'what', 'aim']) if (max && r.length > max) { const i = r.findIndex(q => q[0] === k); if (i >= 0) r.splice(i, 1); }
    return (max ? r.slice(0, max) : r).map(q => q[1]);
  }
  // ---- how the pulse looks. Numbers only, so that node can check them: old work must be clearly fainter than amber, and nothing may flash
  const BEAT = [{ c: '#8f93a3', k: 0.14, T: 7 }, { c: '#f09a4c', k: 0.62, T: 2 }, { c: '#ff4a32', k: 1, T: 1 }], PALE = '#ffe3d6', NEAR = { close: 10, far: 20 }, peak = x => (x < 0 ? 0 : Math.min(1, x / 0.035) * Math.exp(-x * 6));
  /** The beat at second t for a level: 0 to 1. Level 2 = one soft wave in a second (never a jump), 1 = one beat in two seconds, 0 = a slow rise and fall. */
  const beatAt = (lv, t) => { if (lv < 0) return 0; const T = BEAT[lv].T, ph = (((t % T) + T) % T) / T; return lv === 2 ? 0.5 - 0.5 * Math.cos(ph * 2 * Math.PI) : lv === 1 ? 0.8 * peak(ph) : 0.5 + 0.5 * Math.sin(ph * 2 * Math.PI); };
  /** How near the eye is to the square: 0 from the entrance, 1 within ten metres of the middle. */
  const nearOf = dist => Math.max(0, Math.min(1, (NEAR.far - dist) / (NEAR.far - NEAR.close)));
  /** The colour of the light that lies on the paving, 0 to 1 as written: at the warm level it is pale, a large red area would glare. */
  const tint = lv => mix(hex(BEAT[Math.max(0, lv)].c), hex(PALE), lv === 2 ? 0.6 : 0);
  /** The strength of every light of the pulse for level lv, beat b (0 to 1) and near (0 to 1), written into o:
   *  [0] the heart itself, [1] the glow around it, [2] the light on the square, [3] the ring on the paving, [4] the beam, [5] the ring in the sky, [6] how much the heart swells.
   *  Level 0 (old work, or a clock that proves nothing): a dim heart and nothing in the sky. The light on the square never follows the whole beat, and near the board it is weaker still. */
  function shine(lv, b, near, o) {
    o = o || [0, 0, 0, 0, 0, 0, 0]; if (lv < 0) { for (let i = 0; i < 7; i++) o[i] = 0; return o; } const k = BEAT[lv].k, s = 1 - 0.6 * Math.max(0, Math.min(1, near || 0));
    o[0] = k * (0.28 + 0.85 * b);
    if (lv === 0) { o[1] = k * (0.3 + 0.5 * b); o[2] = k * 0.12; o[3] = o[4] = o[5] = 0; o[6] = 0.03 * b; return o; }
    o[1] = k * (lv === 2 ? (0.3 + 0.6 * b) * (0.6 + 0.4 * s) : 0.3 + 1.3 * b); o[2] = k * (0.12 + (lv === 2 ? 0.14 : 0.25) * b) * s; o[3] = k * (lv === 2 ? 0.3 : 0.7) * s; o[4] = k * (0.32 + 0.9 * b); o[5] = k * 0.9; o[6] = (lv === 2 ? 0.2 : 0.14) * b; return o;
  }
  /** Did this resident work in the night that is told? The same rule as deed(). */
  const workedIn = (d, w) => !!(d && d.began && d.night && w.key && d.did && (d.did[w.key] || (w.key === 'build' && d.did.guard && d.did.guard.place === 'NO')));

  // ---- shapes. A bag holds flat triangles: pos, nor, col (0 to 1, as written in #rrggbb; the browser turns them into light)
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), WHITE = [1, 1, 1];
  const Bag = () => ({ pos: [], nor: [], col: [] }), count = b => b.pos.length / 9;
  function tri(B, a, b, c, k, k2, k3) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n);
    if (!(L > 1e-9)) return; [[a, k], [b, k2 || k], [c, k3 || k]].forEach(([p, q]) => { B.pos.push(...p); B.nor.push(n[0] / L, n[1] / L, n[2] / L); B.col.push(...q); });
  }
  const quad = (B, a, b, c, d, k, top) => { tri(B, a, b, c, k, k, top || k); tri(B, a, c, d, k, top || k, top || k); };
  /** A place to build at: moved to x, z and turned rot degrees clockwise, seen from above. At 0 the front (+z) looks south. */
  const spot = (x, y, z, rot) => { const a = -(rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return (u, h, v) => [x + u * c + v * s, y + h, z - u * s + v * c]; };
  function box(B, at, u, y, v, w, h, d, k, k2, thin) {   // thin: something on a wall, without the back and the underside
    const p = (a, b, c) => at(u + a * w / 2, y + b * h, v + c * d / 2), t = k2 || k;
    quad(B, p(-1, 0, 1), p(1, 0, 1), p(1, 1, 1), p(-1, 1, 1), k, t); if (!thin) quad(B, p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), k, t); quad(B, p(1, 0, 1), p(1, 0, -1), p(1, 1, -1), p(1, 1, 1), k, t);
    quad(B, p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), k, t); quad(B, p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), t); if (!thin) quad(B, p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1), k);
  }
  /** Turns a profile [[radius, height], ...], bottom to top, around the upright axis. k2 = colour at the top. */
  function lathe(B, at, prof, seg, k, k2, wob) {
    const H = prof[prof.length - 1][1] - prof[0][1] || 1, kk = i => (k2 ? mix(k, k2, (prof[i][1] - prof[0][1]) / H) : k);
    const p = (i, j) => { const a = (j % seg) / seg * 2 * Math.PI, r = prof[i][0] * (wob ? 1 + wob * Math.sin(j % seg * 2.4 + i * 1.7) : 1); return at(r * Math.sin(a), prof[i][1], r * Math.cos(a)); };
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = p(i, j), b = p(i, j + 1), c = p(i + 1, j + 1), d = p(i + 1, j); if (prof[i][0] > 1e-6) tri(B, a, b, c, kk(i), kk(i), kk(i + 1)); if (prof[i + 1][0] > 1e-6) tri(B, a, c, d, kk(i), kk(i + 1), kk(i + 1)); }
  }
  const oval = (r, y, h, n) => Array.from({ length: n + 1 }, (_, i) => [i % n ? r * Math.sin(Math.PI * i / n) : 0, y + h / 2 * (1 - Math.cos(Math.PI * i / n))]);
  const rod = (r, r2, y, h) => [[0, y], [r, y], [r2, y + h], [0, y + h]];
  const WOOD = hex('#8b6a45'), STONE = hex('#d8cbb0'), GLOW = hex('#ffd27a'), IRON = hex('#55606b');

  /** One thing of the list. P = what stands, L = what gives light in the evening. */
  function thing(P, L, t) {
    const at = spot(t.x, PLACE.Y + (t.y || 0), t.z, t.rot), c = t.c ? hex(t.c) : WHITE, B = t.lit ? L : P;
    if (t.t === 'house') {
      const c2 = hex(t.c2), pale = mix(c, WHITE, 0.6), low = mix(c, [0.4, 0.3, 0.2], 0.18), f = t.d / 2, rnd = t.roof === 'cone' || t.roof === 'dome', r = t.w / 2, front = u => (rnd ? Math.sqrt(Math.max(0.1, r * r - u * u)) - 0.12 : f);
      const win = u => { box(P, at, u, 1, front(u) + 0.02, 1.02, 0.96, 0.14, pale, pale, true); box(L, at, u, 1.1, front(u) + 0.06, 0.78, 0.74, 0.14, GLOW, GLOW, true); box(P, at, u, 0.78, front(u) + 0.2, 1.06, 0.22, 0.3, mix(c2, [0.2, 0.5, 0.2], 0.45), c2, true); };   // a frame, a lit pane, a flower box
      if (rnd) { lathe(P, at, [[r + 0.12, 0], [r + 0.12, 0.25], [r, 0.25]], 14, STONE); lathe(P, at, [[r, 0.25], [r, t.roof === 'dome' ? 1.9 : t.h]], 14, low, c); }
      else { box(P, at, 0, 0, 0, t.w + 0.2, 0.25, t.d + 0.2, STONE); box(P, at, 0, 0.25, 0, t.w, t.h - 0.25, t.d, low, c); }
      if (t.roof === 'gable') {   // a real ridge, with eaves
        const w = t.w / 2 + 0.35, d = f + 0.55, y = t.h, h = Math.min(2, t.w * 0.4), a = [[-w, d], [w, d], [w, -d], [-w, -d]].map(q => at(q[0], y - 0.12, q[1])), s = at(0, y + h, d), n = at(0, y + h, -d), dk = mix(c2, [0, 0, 0], 0.22);
        quad(P, a[1], a[2], n, s, dk, c2); quad(P, a[3], a[0], s, n, dk, c2); tri(P, a[0], a[1], s, c, c, pale); tri(P, a[2], a[3], n, c, c, pale); quad(P, a[3], a[2], a[1], a[0], dk); box(P, at, -t.w * 0.28, y + 0.5, -f * 0.45, 0.55, h - 0.1, 0.55, STONE);
      }
      if (t.roof === 'cone') lathe(P, at, [[0, t.h - 0.1], [r + 0.55, t.h - 0.1], [0, t.h + 2.4]], 14, mix(c2, [0, 0, 0], 0.22), c2);
      if (t.roof === 'dome') lathe(P, at, [[r + 0.12, 1.9], [r + 0.02, 2.2], [r * 0.82, 1.9 + r * 0.62], [r * 0.45, 1.9 + r * 0.92], [0, 1.9 + r * 1.02]], 14, c2, mix(c2, WHITE, 0.35));
      if (t.roof === 'two') { box(P, at, 0, t.h, 0, t.w + 0.4, 0.22, t.d + 0.4, c2); box(P, at, 0, t.h + 0.22, -t.d * 0.18, t.w * 0.6, 1.9, t.d * 0.5, low, c); box(P, at, 0, t.h + 2.12, -t.d * 0.18, t.w * 0.6 + 0.5, 0.2, t.d * 0.5 + 0.5, c2); box(L, at, 0, t.h + 0.75, t.d * 0.07 + 0.02, t.w * 0.34, 0.8, 0.08, GLOW); }
      box(P, at, 0, 0.1, front(0) + 0.05, 1.24, 2.1, 0.16, pale, pale, true); box(P, at, 0, 0.1, front(0) + 0.1, 0.94, 1.95, 0.16, mix(c2, [0.25, 0.15, 0.1], 0.45), mix(c2, [0.25, 0.15, 0.1], 0.2), true); win(t.w * 0.31); win(-t.w * 0.31);
    } else if (t.t === 'tower') {   // a floor is lit when that part of the goal is done
      const turn = (u, h, v) => at((u + v) * 0.7071, h, (v - u) * 0.7071), on = lit(t), pale = mix(c, [0.86, 0.89, 0.92], 0.72);
      box(P, at, 0, 0, 0, t.w + 1, 0.5, t.w + 1, STONE);
      for (let i = 0; i < t.floors; i++) { lathe(i < on ? L : P, turn, [[t.w * 0.7071, 0.5 + i * 1.15], [t.w * 0.7071, 1.45 + i * 1.15]], 4, i < on ? c : pale); box(P, at, 0, 1.45 + i * 1.15, 0, t.w + 0.3, 0.2, t.w + 0.3, mix(c, WHITE, i < on ? 0.2 : 0.55)); }
      lathe(P, turn, [[0, 0.5 + t.floors * 1.15], [t.w * 0.8, 0.5 + t.floors * 1.15], [0, 1.8 + t.floors * 1.15]], 4, c);
    } else if (t.t === 'tree') {
      const dk = mix(c, [0.05, 0.16, 0.05], 0.45), hi = mix(c, [0.95, 0.95, 0.5], 0.25);
      if (t.kind === 'cypress') { lathe(P, at, [[0.16, 0], [0.12, 0.7]], 5, WOOD); lathe(P, at, [[0, 0.45], [t.h * 0.15, t.h * 0.22], [t.h * 0.13, t.h * 0.55], [0, t.h]], 8, dk, hi, 0.06); }
      else if (t.kind === 'palm') {
        lathe(P, at, [[0.24, 0], [0.13, t.h - 0.3]], 6, mix(WOOD, [0, 0, 0], 0.15), WOOD);
        for (let i = 0; i < 9; i++) { const a = i * 0.698, y = t.h - 0.3, up = i % 2 ? 0.55 : 0.15, q = (r, h, s) => at(r * Math.sin(a) + s * Math.cos(a), y + h, r * Math.cos(a) - s * Math.sin(a)), m1 = q(1.1, up, 0.3), m2 = q(1.1, up, -0.3), o = q(0, 0, 0), e = q(2.3, up - 1.05, 0); for (const [x, y1, z, k] of [[o, m1, m2, dk], [m2, m1, e, hi]]) { tri(P, x, y1, z, k, c, c); tri(P, x, z, y1, k, c, c); } }
      } else { lathe(P, at, [[t.h * 0.05, 0], [t.h * 0.03, t.h * 0.45]], 6, WOOD); lathe(P, at, oval(t.h * 0.32, t.h * 0.34, t.h * 0.66, 5), 9, dk, hi, 0.09); }
    } else if (t.t === 'lamp') { lathe(P, at, [[0.12, 0], [0.05, 0.3], [0.04, t.h]], 5, IRON); lathe(L, at, oval(0.2, t.h - 0.02, 0.42, 3), 6, GLOW); }
    else if (t.t === 'bench') { box(P, at, 0, 0.38, 0, 1.8, 0.08, 0.5, WOOD); box(P, at, 0, 0.55, -0.24, 1.8, 0.35, 0.06, WOOD); box(P, at, -0.7, 0, 0, 0.08, 0.38, 0.42, IRON); box(P, at, 0.7, 0, 0, 0.08, 0.38, 0.42, IRON); }
    else if (t.t === 'box') box(B, at, 0, 0, 0, t.w, t.h, t.d, c);
    else if (t.t === 'cyl') lathe(B, at, rod(t.r, t.r2, 0, t.h), 10, c);
    else if (t.t === 'ball') lathe(B, at, oval(t.r, 0, 2 * t.r, 4), 8, mix(c, [0, 0, 0], t.lit ? 0 : 0.15), mix(c, WHITE, 0.12));
    else if (t.t === 'path') { const dx = t.x2 - t.x, dz = t.z2 - t.z, n = Math.hypot(dx, dz) || 1, a = spot(0, PLACE.Y, 0, 0), u = -dz / n * t.w / 2, v = dx / n * t.w / 2, y = 0.05 + (n % 0.02), p = (e, s) => a((e ? t.x2 : t.x) + s * u, y, (e ? t.z2 : t.z) + s * v); quad(P, p(0, 1), p(1, 1), p(1, -1), p(0, -1), c); }
  }
  /** Triangles of one thing. The one place where they are counted. */
  const tris = t => { const P = Bag(), L = Bag(); thing(P, L, t); return count(P) + count(L); };
  const NEED = { house: ['w', 'd', 'h', 'c', 'c2'], tower: ['w', 'c', 'goal', 'floors', 'now'], tree: ['h', 'c'], lamp: ['h'], bench: [], box: ['w', 'h', 'd', 'c'], cyl: ['r', 'r2', 'h', 'c'], ball: ['r', 'c'], path: ['x2', 'z2', 'w', 'c'] };
  /** The page trusts no file: what is not whole is left out, and never more than 100 things or 5,000 triangles. */
  function usable(a) {
    let sum = 0; return (Array.isArray(a) ? a : []).slice(0, 100).filter(t => {
      if (!t || !Object.prototype.hasOwnProperty.call(NEED, t.t) || !num(t.x) || !num(t.z) || Math.hypot(t.x, t.z) > 56) return false;
      if (!NEED[t.t].every(k => (k === 'c' || k === 'c2' ? /^#[0-9a-f]{6}$/.test(t[k]) : num(t[k]) && Math.abs(t[k]) <= 999))) return false;
      if (t.t === 'tower' && (!TOWER[t.m] || !(t.goal > 0) || !(t.floors >= 1 && t.floors <= 10))) return false;
      if (['w', 'd', 'h', 'r', 'r2', 'y'].some(k => k in t && !(num(t[k]) && t[k] >= 0 && t[k] <= 20))) return false; sum += tris(t); return sum <= 5000;
    });
  }
  /** What a visitor cannot walk through: circles, and boxes that may be turned. */
  function solids(a) {
    const out = WHO.map(w => ({ x: w.x, z: w.z, r: 0.5 })); out.push({ x: 0, z: -3, w: 5.8, d: 0.4, a: 0 });
    for (const t of a) {
      if ((t.y || 0) > 1.6) continue; const turn = -(t.rot || 0) * Math.PI / 180;
      if (t.t === 'house') out.push(t.roof === 'cone' || t.roof === 'dome' ? { x: t.x, z: t.z, r: t.w / 2 + 0.1 } : { x: t.x, z: t.z, w: t.w + 0.2, d: t.d + 0.2, a: turn });
      else if (t.t === 'tower') out.push({ x: t.x, z: t.z, w: t.w + 1, d: t.w + 1, a: turn }); else if (t.t === 'tree') out.push({ x: t.x, z: t.z, r: 0.25 });
      else if (t.t === 'box' && (t.y || 0) + t.h > 0.5) out.push({ x: t.x, z: t.z, w: t.w, d: t.d, a: turn }); else if (t.t === 'cyl' && (t.y || 0) + t.h > 0.5) out.push({ x: t.x, z: t.z, r: Math.max(t.r, t.r2) }); else if (t.t === 'ball' && 2 * t.r > 0.8) out.push({ x: t.x, z: t.z, r: t.r });
    } return out;
  }
  function pushOut(x, z, list, me = 0.35) {
    for (let k = 0; k < 2; k++) for (const s of list) {
      let dx = x - s.x, dz = z - s.z;
      if (s.r) { const d = Math.hypot(dx, dz), R = s.r + me; if (d < R) { if (d < 1e-6) { dx = 0; dz = 1; } const m = d < 1e-6 ? R : R / d; x = s.x + dx * m; z = s.z + dz * m; } continue; }
      const c = Math.cos(s.a), n = Math.sin(s.a); let u = dx * c - dz * n, v = dx * n + dz * c; const U = s.w / 2 + me, V = s.d / 2 + me; if (Math.abs(u) >= U || Math.abs(v) >= V) continue;
      if (U - Math.abs(u) < V - Math.abs(v)) u = u < 0 ? -U : U; else v = v < 0 ? -V : V; x = s.x + u * c + v * n; z = s.z - u * n + v * c;
    } return { x, z };
  }
  if (NODE) { module.exports = { PLACE, ARRIVE, WHO, T, TOWER, PULSE, BEAT, NEAR, beatAt, nearOf, tint, shine, board, deed, pulse, luach, lastWork, workedIn, sign, lit, towerCard, tris, usable, solids, pushOut, thing, Bag, count }; return; }

  // ------------------------------------------------ part 2: in the browser
  if (!root.YZW || typeof root.YZW.register !== 'function') return;
  const Q = (() => { try { return new URLSearchParams(root.location.search); } catch (_) { return new URLSearchParams(''); } })();
  if (Q.get('kfar2') === '0') return;                              // the old page exactly as it was, with the old village if the Worker put it there
  const old = () => {                                              // the old village: nothing drawn, no badge, no request, no timer. Not written to the visitor's storage
    const O = root.YZKfarIsland; if (!O || !O.def || O.__off) return; O.__off = true; try { O.def.dispose(); } catch (_) {}
    O.def.init = () => 'off:הוחלף בכפר החדש'; O.def.update = () => {}; const L = document.getElementById('yzKfar'), B = document.getElementById('yzKfarBadge'); if (L) L.remove(); if (B) B.remove();
  };
  old();
  if (root.YZ_PRES || Q.get('pres') === '1' || Q.get('kfar') === '0') return;

  const YZW = root.YZW, W27 = () => S.w.G27.W, S = { w: null, api: null, ui: null, g: null, in: false, busy: false, back: null, hold: null, data: null, run: 0, errors: [] }, C = { x: 0, z: 0 };
  const note = e => { if (S.errors.length < 20) S.errors.push(String((e && e.stack) || e).slice(0, 300)); };
  const quiet = f => (...a) => { try { return f(...a); } catch (e) { note(e); } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }, $ = id => document.getElementById(id);
  let MQ = null; const calm = () => { try { return (MQ || (MQ = root.matchMedia('(prefers-reduced-motion: reduce)'))).matches; } catch (_) { return false; } }, wait = ms => new Promise(ok => setTimeout(ok, ms));
  const inUrl = () => /[?&]kfar=1(&|$)/.test(root.location.search), DOFEK = Q.get('dofek') !== '0';
  /** The address. Going in adds one step to the history, so that the back button of the phone leads to the city and not out of the site. */
  const url = on => { try {
    const u = new URL(root.location.href), H = root.history; if (on === inUrl()) { if (!on) S.own = false; return; } if (on) { u.searchParams.set('kfar', '1'); H.pushState(null, '', u.toString()); S.own = true; return; }
    u.searchParams.delete('kfar'); H.replaceState(null, '', u.toString()); if (S.own) { S.own = false; H.back(); }
  } catch (_) {} };
  const onPop = () => { if (!S.w) return; if (S.in && !inUrl()) { S.own = false; leave().catch(note); } else if (!S.in && !S.busy && inUrl()) { S.own = true; enter().catch(note); } };

  const hide = (id, m) => `body.yz-ovl ${id},body.yz-map-open ${id},body.yz-cmp ${id},body.yz-acct-open ${id},body.yz-chess ${id},body.yz-clean ${id},body.inside ${id},body[data-yz-mode=region] ${id},body[data-yz-mode=globe] ${id}${m || ''}{display:none!important}`;
  const CSS = `#yzKf2B{position:fixed;right:8px;top:calc(env(safe-area-inset-top) + 220px);z-index:12;direction:rtl;text-align:center;min-height:48px;min-width:105px;padding:5px 11px;border-radius:14px;border:1px solid #ffb35c;background:rgba(14,18,26,.9);color:#fff;font:700 15px/1.25 system-ui,sans-serif;cursor:pointer}
@media (max-width:480px) and (orientation:portrait){#yzKf2B{top:calc(env(safe-area-inset-top) + 246px)}}
#yzKf2B small{display:block;font-weight:400;font-size:12px;color:#ffdcae}#yzKf2F{position:fixed;inset:0;z-index:30;background:#0e2733;opacity:0;pointer-events:none;transition:opacity .25s}#yzKf2F.on{opacity:1;pointer-events:auto}
#yzKf2P{position:fixed;z-index:31;left:0;right:0;bottom:0;margin:0 auto;max-width:520px;box-sizing:border-box;max-height:46vh;max-height:46dvh;overflow:auto;display:none;direction:rtl;text-align:right;background:rgba(14,18,26,.96);color:#eef2f7;border-top:3px solid var(--c,#ffb35c);border-radius:16px 16px 0 0;font:15px/1.45 system-ui,sans-serif;padding:4px 14px calc(12px + env(safe-area-inset-bottom))}#yzKf2P.on{display:block}
#yzKf2P .hd{display:flex;align-items:center}#yzKf2P .hd b{flex:1;font-size:18px}#yzKf2P button{min-height:44px;min-width:44px;font:700 15px system-ui,sans-serif;cursor:pointer}#yzKf2P .x{background:none;border:0;color:#fff;font-size:22px}#yzKf2P small{display:block;color:#a9b8cc;font-size:13px}#yzKf2P p{margin:5px 0}
#yzKf2P .go{padding:4px 18px;margin:6px 0 0 8px;border:0;border-radius:10px;background:#ffb35c;color:#10151d}#yzKf2P .who{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}#yzKf2P .who button{border:1px solid #35425a;border-radius:10px;background:#161c27;color:#fff;font-weight:400}
body:not([data-yz-mode=walk]):not([data-yz-mode=dev]) #yzKf2B{display:none!important}body.yz-kfar #yzHUDp,body.yz-kfar #yzPcLayer,body.yz-kfar #yzPcLegend,body.yz-kfar #yzIntelB,body.yz-kfar #yzWanted,body.yz-kfar #yzw-spacex-a27-pill{display:none!important}
${hide('#yzKf2B')}${hide('#yzKf2P')}`;

  function button() {
    if (S.ui) return; const css = el('style', '', CSS), b = el('button'), f = el('div'), p = el('div'); b.id = 'yzKf2B'; b.type = 'button'; f.id = 'yzKf2F'; p.id = 'yzKf2P'; p.setAttribute('role', 'dialog');
    b.onclick = quiet(() => { if (!S.busy) (S.in ? leave() : enter()).catch(note); }); document.head.append(css); document.body.append(b, f, p); S.ui = { css, b, f, p }; label();
  }
  function label() { const b = S.ui && S.ui.b; if (!b) return; if (S.in) { b.replaceChildren(T.out[0], el('small', '', T.out[1])); b.setAttribute('aria-label', 'חזרה לעיר מהאי הדמיוני'); } else { b.replaceChildren(T.in[0], el('small', '', T.in[1])); b.setAttribute('aria-label', 'כפר אש, סוכני המחשב של העולם'); } }
  const fade = on => { if (S.ui) S.ui.f.classList.toggle('on', on); };

  function closeAll() {   // the same list as in 69-gates.js
    if (YZW.intro) { YZW.intro.on = false; YZW.intro.arc = null; } const t = f => { try { f(); } catch (_) {} };
    t(() => root.YZMap && root.YZMap.open && root.YZMap.close()); t(() => YZW.closeSheet()); t(() => root.YZChess && root.YZChess.seated && root.YZChess.leave()); t(() => root.YZAcct && root.YZAcct.close()); t(() => root.YZMP && root.YZMP.close()); t(() => root.YZYomi && root.YZYomi.close()); t(() => root.YZIntel && root.YZIntel.close());
    t(() => root.YZW_VersionHUD && root.YZW_VersionHUD.closePanel()); t(() => root.ESH27UnifiedSuite && root.ESH27UnifiedSuite.closeHud()); t(() => root.G27NPC && root.G27NPC.ui.close());
    for (const id of ['menu', 'env', 'mine', 'card', 'npcDlg']) { const e = $(id); if (e) e.style.display = 'none'; } document.body.classList.remove('yz-card-open');
    const mr = $('yzMore'), mb = $('yzMoreB'); if (mr) mr.classList.remove('open'); if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
  }
  const load = () => fetch('data/yomi/kfar.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('kfar.json ' + r.status); return r.json(); }).then(d => { if (!d || d.v !== 1) throw new Error('kfar.json: shape'); return d; });

  // ---- the ground: one tile of our own in the engine's list. Feet, camera and the rule of the sea use it at once, and the drawn ground is cut on the same lines
  const NT = 41;
  function ground(on) {
    const t = W27().tiles;
    if (on) {
      const h = new Float32Array(NT * NT); for (let r = 0; r < NT; r++) for (let k = 0; k < NT; k++) { const d = Math.hypot(PLACE.tx * 1000 + k * 25 - PLACE.E, (PLACE.ty + 1) * 1000 - r * 25 - PLACE.N); h[r * NT + k] = d <= 56 ? PLACE.Y : d <= 71 ? 0.3 : -2.5; }
      S.was = t.get(PLACE.key); S.tile = { key: PLACE.key, tx: PLACE.tx, ty: PLACE.ty, grp: new S.w.THREE.Group(), empty: true, hgt: h, wild: new Uint8Array(NT * NT).fill(1), roads: [], blds: [] }; t.set(PLACE.key, S.tile);
    } else { if (t.get(PLACE.key) === S.tile) { if (S.was) t.set(PLACE.key, S.was); else t.delete(PLACE.key); } S.was = S.tile = null; }
  }
  const canvas = (w, h) => { const c = el('canvas'); c.width = w; c.height = h; return c; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** The picture on the ground (150 x 150 m) and the light that lamps throw on it in the evening. */
  function paint(list) {
    const N = 1024, c = canvas(N, N), g = c.getContext('2d'), n = canvas(512, 512), l = n.getContext('2d'), px = v => (v + 75) / 150; seed = 7;
    g.fillStyle = '#e3cf9d'; g.fillRect(0, 0, N, N); for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,244,214,.35)' : 'rgba(178,150,98,.25)'; g.fillRect(rnd() * N, rnd() * N, 2 + rnd() * 5, 2 + rnd() * 3); }
    const lawn = (R, a) => { g.beginPath(); for (let i = 0; i <= 90; i++) { const t = i / 90 * 2 * Math.PI, r = (R + 1.5 * Math.sin(3 * t) + 1.1 * Math.sin(7 * t + 1) + 0.5 * Math.sin(17 * t)) / 150 * N; g.lineTo(N / 2 + r * Math.cos(t), N / 2 + r * Math.sin(t)); } g.fillStyle = a; g.fill(); };
    lawn(55, '#b9b96f'); lawn(53.6, '#93ab58'); lawn(52, '#7fa04b'); g.save(); g.beginPath(); g.arc(N / 2, N / 2, 50.5 / 150 * N, 0, 7); g.clip();
    for (let i = 0; i < 70; i++) { const x = rnd() * N, y = rnd() * N, r = 20 + rnd() * 60, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rnd() < 0.5 ? 'rgba(160,190,90,.30)' : 'rgba(70,115,50,.26)'); q.addColorStop(1, 'rgba(120,150,70,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = ['rgba(62,104,42,.35)', 'rgba(176,200,104,.35)', 'rgba(96,136,58,.4)'][i % 3]; g.fillRect(rnd() * N, rnd() * N, 1.5, 3); }
    for (let i = 0; i < 520; i++) { g.fillStyle = ['#fff6e0', '#ffd34d', '#f08bb0', '#ff8f5a'][i % 4]; const a = rnd() * 7, r = (14 + rnd() * 36) / 150 * N; g.fillRect(N / 2 + r * Math.cos(a), N / 2 + r * Math.sin(a), 2, 2); } g.restore();
    const at = (x, z, r, k) => { g.beginPath(); g.arc(px(x) * N, px(z) * N, r / 150 * N, 0, 7); g.fillStyle = k; g.fill(); };
    for (const t of list) { if (t.t === 'house') at(t.x, t.z, t.w * 0.78, 'rgba(196,178,132,.75)'); if (t.t === 'tower') at(t.x, t.z, t.w * 0.95, 'rgba(206,194,160,.8)'); if (t.t === 'tree') at(t.x, t.z, t.kind === 'round' ? t.h * 0.3 : 0.9, 'rgba(48,78,34,.35)'); }
    g.fillStyle = '#cfc6b4'; g.fillRect(px(-1.9) * N, px(0) * N, 3.8 / 150 * N, 39 / 150 * N); at(0, 0, 9.4, '#cfc6b4');   // under the paving: the joints
    l.fillStyle = '#000'; l.fillRect(0, 0, 512, 512); l.globalCompositeOperation = 'lighter'; const glow = (x, z, r, a) => { const X = px(x) * 512, Z = px(z) * 512, R = r / 150 * 512, q = l.createRadialGradient(X, Z, 0, X, Z, R); q.addColorStop(0, `rgba(255,190,105,${a})`); q.addColorStop(0.4, `rgba(200,130,60,${a * 0.4})`); q.addColorStop(1, 'rgba(0,0,0,0)'); l.fillStyle = q; l.fillRect(X - R, Z - R, 2 * R, 2 * R); };
    for (const t of list) { if (t.t === 'lamp') glow(t.x, t.z, 6.5, 0.8); else if (t.lit && (t.y || 0) < 3) glow(t.x, t.z, 7, 0.5); else if (t.t === 'house') { const f = spot(t.x, 0, t.z, t.rot)(0, 0, t.d / 2 + 1); glow(f[0], f[2], 4, 0.4); } }
    const tex = k => { const m = new S.w.THREE.CanvasTexture(k); m.colorSpace = S.w.THREE.SRGBColorSpace; m.anisotropy = 4; return m; }; return { day: tex(c), night: tex(n) };
  }
  function lawn(B) {   // the engine's 25 m triangles, each cell cut in 3 x 3 on the same lines: the same surface
    const H = (x, z) => W27().H(C.x + x, C.z + z), D = 25 / 3, p = (i, j) => { const x = i * D, z = j * D; return [x, H(x - Math.sign(x) * 1e-3, z - Math.sign(z) * 1e-3), z]; };
    for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) { const a = p(i, j), b = p(i, j + 1), c = p(i + 1, j), d = p(i + 1, j + 1); tri(B, a, b, c, WHITE); tri(B, c, b, d, WHITE); }
    const y = PLACE.Y, st = [hex('#fff3da'), hex('#f4e6c8'), hex('#ffffee'), hex('#ecdcbd')]; seed = 11;
    for (let r = 0; r < 31; r++) for (let k = 0; k < 3; k++) { const x0 = -1.6 + k * 1.067, z0 = 37.4 - r * 0.95, s = 0.03; quad(B, [x0 + s, y + 0.06, z0 - s], [x0 + 1.067 - s, y + 0.06, z0 - s], [x0 + 1.067 - s, y + 0.06, z0 - 0.95 + s], [x0 + s, y + 0.06, z0 - 0.95 + s], st[Math.floor(rnd() * 4)]); }
    for (let r = 0; r < 4; r++) for (let j = 0; j < 24; j++) { const q = (R, k) => [R * Math.sin(k / 12 * Math.PI), y + 0.07, R * Math.cos(k / 12 * Math.PI)], k = r === 2 ? hex(j % 2 ? '#f0a878' : '#ffc896') : st[Math.floor(rnd() * 4)]; if (r) quad(B, q(r * 2.25, j), q(r * 2.25 + 2.2, j), q(r * 2.25 + 2.2, j + 1), q(r * 2.25, j + 1), k); else tri(B, q(0, 0), q(2.2, j), q(2.2, j + 1), k); }
  }
  function figure() {   // clearly a small machine: no skin, no hair, no clothes
    const B = Bag(), F = Bag(), at = spot(0, 0, 0, 0), dk = hex('#4b5560'), w = WHITE, soft = hex('#dfe5ea');
    lathe(B, at, [[0.2, 0], [0.33, 0.05], [0.3, 0.14]], 10, dk); lathe(B, at, [[0.27, 0.14], [0.34, 0.3], [0.33, 0.6], [0.2, 0.78]], 12, soft, w); lathe(B, at, [[0.1, 0.76], [0.1, 0.84]], 6, dk);
    box(B, at, 0, 0.84, 0, 0.7, 0.46, 0.46, soft, w); box(B, at, -0.385, 0.97, 0, 0.07, 0.2, 0.2, dk); box(B, at, 0.385, 0.97, 0, 0.07, 0.2, 0.2, dk); for (const s of [-1, 1]) box(B, at, s * 0.42, 0.34, 0.06, 0.1, 0.36, 0.14, dk, soft); lathe(B, at, [[0.018, 1.3], [0.018, 1.46]], 4, dk);
    box(F, at, 0, 0.9, 0.235, 0.58, 0.34, 0.02, hex('#10202c')); const e = hex('#9af4ff'); for (const s of [-1, 1]) box(F, at, s * 0.14, 1.04, 0.25, 0.09, 0.12, 0.02, e); box(F, at, 0, 0.955, 0.25, 0.16, 0.03, 0.02, e); for (const s of [-1, 1]) box(F, at, s * 0.095, 0.975, 0.25, 0.035, 0.035, 0.02, e);   // a small smile
    lathe(F, at, oval(0.06, 1.44, 0.12, 3), 6, hex('#ffb35c')); lathe(F, at, [[0.075, 0.5], [0, 0.5]].map(q => q), 3, e); return { B, F };
  }

  // ---- signs: one picture and one mesh for all names, the board, the towers and the signpost
  function signs(things) {
    const X = S.w.THREE, towers = things.filter(t => t.t === 'tower').slice(0, 4), n = WHO.length + 3 + towers.length, cv = canvas(1024, 1280), g = cv.getContext('2d'), F = (b, s) => { g.font = `${b} ${s}px system-ui,"Noto Color Emoji",sans-serif`; };
    g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle'; const pill = (x, y, w, h, line) => { g.fillStyle = 'rgba(14,22,30,.94)'; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, 34); else g.rect(x, y, w, h); g.fill(); if (line) { g.lineWidth = 7; g.strokeStyle = line; g.stroke(); } };
    const pos = new Float32Array(n * 18), uv = new Float32Array(n * 12), nor = new Float32Array(n * 18).map((_, i) => (i % 3 === 2 ? 1 : 0)), q = (i, a) => pos.set(a, i * 18), U = (i, x, y, w, h) => { const u0 = x / 1024, u1 = (x + w) / 1024, v1 = 1 - y / 1280, v0 = 1 - (y + h) / 1280; uv.set([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], i * 12); };
    const flat = (i, x, y, z, w, h) => q(i, [x - w / 2, y, z, x + w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y + h, z]);
    const wide = WHO.map((w, i) => { const x = (i % 2) * 512 + 256, y = Math.floor(i / 2) * 128; F(700, 74); const text = w.icon + ' ' + w.name, m = Math.min(500, g.measureText(text).width + 56); pill(x - m / 2, y + 8, m, 112, w.c); g.fillStyle = '#fff'; g.fillText(text, x, y + 68, 460); U(i, x - m / 2 - 4, y + 2, m + 8, 124); return (m + 8) / 512; });
    const d = S.data, B = WHO.length; g.fillStyle = '#21303b'; g.fillRect(0, 512, 1024, 512); g.strokeStyle = '#ffb35c'; g.lineWidth = 10; g.strokeRect(10, 522, 1004, 492); g.fillStyle = '#ffd27a'; F(700, 74); g.fillText(T.title, 512, 582, 960); const lines = DOFEK ? luach(d, Date.now(), 5) : board(d).slice(0, 4), big = lines.length < 3, five = lines.length > 4, size = big ? 72 : five ? 50 : 58, step = big ? 100 : five ? 61 : 74, top = big ? 700 : five ? 664 : 674, beat = DOFEK && d ? lines.findIndex(t => t.startsWith(PULSE.head)) : -1;
    lines.forEach((t, i) => { F(i === beat ? 700 : 400, size); g.fillStyle = i === beat ? '#ffb199' : '#fff'; g.fillText(t, 512, top + i * step, 960); }); g.fillStyle = '#9fd8ff'; F(400, 50); g.fillText(T.foot, 512, 972, 960);
    U(B, 0, 512, 1024, 512); flat(B, 0, PLACE.Y + 1.5, -2.92, 5.8, 2.9);
    const small = (i, k, text, c) => { const x = (k % 2) * 512, y = 1024 + Math.floor(k / 2) * 85; pill(x + 6, y + 6, 500, 73, c); g.fillStyle = '#fff'; F(700, 44); g.fillText(text, x + 256, y + 45, 470); U(i, x + 1, y + 1, 510, 83); };
    towers.forEach((t, i) => { small(B + 1 + i, i, sign(t), t.c); flat(B + 1 + i, t.x, PLACE.Y + (t.y || 0) + 2.2 + t.floors * 1.15, t.z, 11, 1.79); }); small(n - 2, 4, T.post + ' ⬅', '#ffb35c'); flat(n - 2, 13, PLACE.Y + 1.7, 30, 3.2, 0.52);
    U(n - 1, 0, 512, 1024, 140); q(n - 1, [2.9, PLACE.Y + 2.7, -3.16, -2.9, PLACE.Y + 2.7, -3.16, -2.9, PLACE.Y + 3.49, -3.16, 2.9, PLACE.Y + 2.7, -3.16, -2.9, PLACE.Y + 3.49, -3.16, 2.9, PLACE.Y + 3.49, -3.16]); for (let i = (n - 1) * 18 + 2; i < n * 18; i += 3) nor[i] = -1;   // the title on the back of the board
    const map = new X.CanvasTexture(cv); map.colorSpace = X.SRGBColorSpace; map.anisotropy = 4; const geo = new X.BufferGeometry(); geo.setAttribute('position', new X.BufferAttribute(pos, 3)); geo.setAttribute('uv', new X.BufferAttribute(uv, 2)); geo.setAttribute('normal', new X.BufferAttribute(nor, 3));
    const m = new X.Mesh(geo, new X.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.35, roughness: 1, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.4 })); m.frustumCulled = false; m.renderOrder = 2;
    return { m, towers, turn() { const p = S.w.camera.position; for (let i = 0; i < WHO.length; i++) { const w = WHO[i], a = Math.atan2(p.x - C.x - w.x, p.z - C.z - w.z), k = i > 5 ? 1.35 : 1, h = wide[i] * 0.9 * k, u = Math.cos(a) * h, v = -Math.sin(a) * h, y = PLACE.Y + nameY(i), t = y + 0.45 * k, o = i * 18; pos[o] = pos[o + 9] = pos[o + 15] = w.x - u; pos[o + 2] = pos[o + 11] = pos[o + 17] = w.z - v; pos[o + 3] = pos[o + 6] = pos[o + 12] = w.x + u; pos[o + 5] = pos[o + 8] = pos[o + 14] = w.z + v; pos[o + 1] = pos[o + 4] = pos[o + 10] = y; pos[o + 7] = pos[o + 13] = pos[o + 16] = t; } geo.attributes.position.needsUpdate = true; } };
  }

  function build() {
    tear(); const X = S.w.THREE, list = usable(S.data && S.data.things), G = Bag(), P = Bag(), L = Bag(), at = spot(0, PLACE.Y, 0, 0), lin = b => { const c = new X.Color(), a = b.col; for (let i = 0; i < a.length; i += 3) { c.setRGB(a[i], a[i + 1], a[i + 2], X.SRGBColorSpace); a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } return b; };
    lawn(G); for (const t of list) thing(P, L, t);
    for (const s of [-2.75, 2.75]) { lathe(P, at2(s, -3.05), rod(0.11, 0.09, 0, 4.7), 7, WOOD); } box(P, at, 0, 1.38, -3.05, 6, 3.14, 0.14, WOOD); box(P, at, 0, 4.52, -3.05, 6.5, 0.14, 0.6, hex('#b5563f')); lathe(P, at2(13, 29.9), rod(0.07, 0.06, 0, 2.3), 6, WOOD);
    WHO.forEach((w, i) => { if (i > 1) lathe(P, at2(w.x + Math.sign(w.x) * 0.1, w.z - 0.42), rod(0.035, 0.03, 0, nameY(i) + 0.05), 4, IRON); });   // a post behind the resident carries a high sign
    function at2(x, z) { return spot(x, PLACE.Y, z, 0); }
    const mesh = (b, mat, n) => { lin(b); const g = new X.BufferGeometry(); for (const [k, a] of [['position', b.pos], ['normal', b.nor], ['color', b.col]]) g.setAttribute(k, new X.Float32BufferAttribute(a, 3)); g.computeBoundingSphere(); return n ? new X.InstancedMesh(g, mat, n) : new X.Mesh(g, mat); }, std = o => new X.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, ...o }), dusk = { value: 0 };
    const soft = m => { m.onBeforeCompile = q => { q.uniforms.kfDusk = dusk; q.fragmentShader = 'uniform float kfDusk;\n' + q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * kfDusk * vec3(1.0, 0.82, 0.62);'); }; m.customProgramCacheKey = () => 'kfar2-dusk'; return m; };   // in the evening the lamps of the village light it a little
    const own = (m, v) => { m.onBeforeCompile = q => { q.uniforms.kfGlow = v; q.fragmentShader = 'uniform float kfGlow;\n' + q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * kfGlow;'); }; m.customProgramCacheKey = () => 'kfar2-glow'; return m; };   // a face shines in its own colours: the eyes stay visible at night
    const tex = paint(list), mG = mesh(G, std({ map: tex.day, emissive: 0xffffff, emissiveMap: tex.night, emissiveIntensity: 0 })), uv = []; for (let i = 0; i < G.pos.length; i += 3) uv.push((G.pos[i] + 75) / 150, 1 - (G.pos[i + 2] + 75) / 150); mG.geometry.setAttribute('uv', new X.Float32BufferAttribute(uv, 2));
    const mP = mesh(P, soft(std())), mL = mesh(L.pos.length ? L : (tri(L, [0, 0, 0], [0.01, 0, 0], [0, 0, 0.01], WHITE), L), std({ emissive: 0xffb65c, emissiveIntensity: 0.1 })), f = figure(), body = mesh(f.B, soft(std({ roughness: 0.55 })), WHO.length), glow = { value: 0.4 }, face = mesh(f.F, own(std(), glow), WHO.length);
    const M = new X.Matrix4(); WHO.forEach((w, i) => { w.a = w.a0 = Math.atan2(-w.x, 32 - w.z); M.makeRotationY(w.a).setPosition(w.x, PLACE.Y, w.z); body.setMatrixAt(i, M); face.setMatrixAt(i, M); body.setColorAt(i, new X.Color(w.c)); }); body.computeBoundingSphere(); face.computeBoundingSphere();
    mG.receiveShadow = mP.receiveShadow = mP.castShadow = body.castShadow = true; const sg = signs(list), g = new X.Group(); g.name = 'kfar2'; g.userData.noCoalesce = true; g.position.set(C.x, 0, C.z); [mG, mP, mL, body, face, sg.m].forEach((m, i) => { m.name = 'kfar2:' + ['ground', 'things', 'light', 'bodies', 'faces', 'signs'][i]; m.userData.noCoalesce = true; m.userData.prov = 'invented place'; g.add(m); });
    S.w.scene.add(g); S.g = { g, mG, mP, mL, body, face, sg, list, dusk, glow, solids: solids(list), tex, sun: null, life: null }; if (DOFEK) { S.g.life = alive(g, mesh, std, face); life(); } sg.turn(); light();
  }

  // ---- the pulse in the scene. One mesh of hearts: a heart under the board, and a small one on the chest of each resident who worked in the night that is told.
  // One mesh of soft light: around the heart, on the square, a ring on the paving, and far behind the tower of the nights of work a beam with a ring that opens in the sky.
  // The beam stands behind every sign (seen from the street), so it covers no word. Two draw calls, no light source, no timer
  // How strong and how fast: BEAT, beatAt and shine() of part 1. Old work (level 0) has the heart and a little glow only: no beam, no ring
  const HEART = { x: 0, y: 0.72, z: -2.5, s: 0.9 }, BEAM = { x: 0, z: -33.5, w: 1.7, h: 27, ring: 15.5 };
  function heart() {   // a pillow in the shape of a heart, about 1 m high, 44 triangles
    const B = Bag(), n = 22, p = i => { const t = i / n * 2 * Math.PI, s = Math.sin(t); return [16 * s * s * s / 30, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) / 30, 0]; };
    for (let i = 0; i < n; i++) { tri(B, [0, 0, 0.17], p(i + 1), p(i), WHITE); tri(B, [0, 0, -0.17], p(i), p(i + 1), WHITE); } return B;
  }
  function alive(g, mesh, std, face) {
    const X = S.w.THREE, d = S.data, p = pulse(d, Date.now()), who = WHO.map((w, i) => (workedIn(d, w) ? i : -1)).filter(i => i >= 0), on = p.level >= 0, st = BEAT[Math.max(0, p.level)], cst = BEAT[Math.max(0, p.crew)], grey = '#6b6f78', col = new X.Color(on ? st.c : grey), ccol = new X.Color(p.crew >= 0 ? cst.c : grey), tn = tint(p.level), floor = new X.Color().setRGB(tn[0], tn[1], tn[2], X.SRGBColorSpace), hv = { value: new X.Vector2(0, 0) };
    // the big heart shines by hv.x and the small ones by hv.y: the shader knows a small heart by its size
    const mat = std({ roughness: 0.45 }); mat.onBeforeCompile = q => { q.uniforms.kfGlow2 = hv; q.vertexShader = 'varying float kfBig;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n kfBig = step(0.5, length(instanceMatrix[0].xyz));'); q.fragmentShader = 'uniform vec2 kfGlow2;\nvarying float kfBig;\n' + q.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * mix(kfGlow2.y, kfGlow2.x, kfBig);'); }; mat.customProgramCacheKey = () => 'kfar2-heart';
    const hearts = mesh(heart(), mat, 1 + who.length); hearts.setColorAt(0, col); for (let i = 1; i <= who.length; i++) hearts.setColorAt(i, ccol); hearts.name = 'kfar2:hearts'; hearts.frustumCulled = false;
    for (let i = 0; i < WHO.length; i++) face.setColorAt(i, new X.Color(1, 1, 1));   // the screen of a face can blink
    const slot = WHO.map((_, i) => who.indexOf(i)), o = { p, who, slot, st, cst, col, ccol, floor, sh: [0, 0, 0, 0, 0, 0, 0], hv, hearts, soft: null, shut: WHO.map(() => false), text: d ? luach(d, Date.now(), 5).join('|') : '', next: performance.now() + 60000, b: 0, b2: 0, H: new X.Matrix4(), V: new X.Vector3(), K: new X.Color() }; hearts.userData.noCoalesce = true; hearts.userData.prov = 'invented place'; g.add(hearts);
    if (on) {   // soft light. One small picture: a glow, a ring, a beam
      const n = 5 + who.length, cv = canvas(192, 64), c = cv.getContext('2d'), grad = (x, stops) => { const q = c.createRadialGradient(x, 32, 0, x, 32, 32); stops.forEach(([a, v]) => q.addColorStop(a, `rgb(${v},${v},${v})`)); c.fillStyle = q; c.fillRect(x - 32, 0, 64, 64); };
      c.fillStyle = '#000'; c.fillRect(0, 0, 192, 64); grad(32, [[0, 255], [0.25, 120], [0.6, 30], [1, 0]]); grad(96, [[0, 0], [0.55, 0], [0.74, 230], [0.86, 90], [1, 0]]);
      const across = c.createLinearGradient(130, 0, 190, 0); [[0, 0], [0.25, 120], [0.5, 255], [0.75, 120], [1, 0]].forEach(([a, v]) => across.addColorStop(a, `rgb(${v},${v},${v})`)); c.fillStyle = across; c.fillRect(130, 0, 60, 64);
      const up = c.createLinearGradient(0, 0, 0, 64); [[0, 0], [0.3, 170], [0.65, 255], [1, 255]].forEach(([a, v]) => up.addColorStop(a, `rgb(${v},${v},${v})`)); c.globalCompositeOperation = 'multiply'; c.fillStyle = up; c.fillRect(128, 0, 64, 64); c.globalCompositeOperation = 'source-over';   // the beam fades towards the sky
      const map = new X.CanvasTexture(cv); map.colorSpace = X.SRGBColorSpace; const geo = new X.BufferGeometry(), pos = new Float32Array(n * 18), rgb = new Float32Array(n * 18), uv = new Float32Array(n * 12);
      for (let i = 0; i < n; i++) { const u = (i === 2 || i === 4 ? 1 : i === 3 ? 2 : 0) / 3, w = u + 1 / 3; uv.set([u, 0, w, 0, w, 1, u, 0, w, 1, u, 1], i * 12); }
      geo.setAttribute('position', new X.BufferAttribute(pos, 3)); geo.setAttribute('color', new X.BufferAttribute(rgb, 3)); geo.setAttribute('uv', new X.BufferAttribute(uv, 2));
      const m = new X.Mesh(geo, new X.MeshBasicMaterial({ map, vertexColors: true, transparent: true, blending: X.AdditiveBlending, depthWrite: false, fog: false }));   // only its own light, in the colour of each corner: the cheapest shader there is
      m.name = 'kfar2:pulse'; m.frustumCulled = false; m.renderOrder = 3; m.userData.noCoalesce = true; m.userData.prov = 'invented place'; g.add(m); o.soft = { m, pos, rgb, n };
    }
    return o;
  }
  /** One quad of soft light: middle (x, y, z), half sides A and B, colour c times k. Writes into the two arrays, makes nothing new. */
  function put4(q, i, x, y, z, ax, ay, az, bx, by, bz, c, k) {
    const p = q.pos, o = i * 18, r = c.r * k, g = c.g * k, b = c.b * k;
    p[o] = p[o + 9] = x - ax - bx; p[o + 1] = p[o + 10] = y - ay - by; p[o + 2] = p[o + 11] = z - az - bz; p[o + 3] = x + ax - bx; p[o + 4] = y + ay - by; p[o + 5] = z + az - bz;
    p[o + 6] = p[o + 12] = x + ax + bx; p[o + 7] = p[o + 13] = y + ay + by; p[o + 8] = p[o + 14] = z + az + bz; p[o + 15] = x - ax + bx; p[o + 16] = y - ay + by; p[o + 17] = z - az + bz;
    for (let j = o; j < o + 18; j += 3) { q.rgb[j] = r; q.rgb[j + 1] = g; q.rgb[j + 2] = b; }
  }
  /** One step of life: the beat of the heart, the breath and the blink of the residents. The rhythm is the one that the file earned. Nothing new is made in a frame. */
  function life(x, z) {
    const o = S.g, L = o.life, now = performance.now(), still = calm(), t = num(S.clock) ? S.clock : now / 1000, st = L.st, lv = L.p.level, cl = L.p.crew, on = lv >= 0, M = S.M || (S.M = new S.w.THREE.Matrix4()), V = L.V, H = L.H, fix = num(S.fix);
    if (now > L.next) { L.next = now + 60000; const d = S.data, p = d && pulse(d, Date.now()); if (d && (luach(d, Date.now(), 5).join('|') !== L.text || p.level !== lv || p.crew !== cl)) { build(); return; } }   // a new day: the words and the rhythm follow
    const b = fix ? (on ? S.fix : 0) : still ? (on ? 0.5 : 0) : beatAt(lv, t), b2 = cl < 0 ? 0 : cl === lv ? b : fix ? S.fix : still ? 0.5 : beatAt(cl, t); L.b = b; L.b2 = b2;
    const e = S.w.camera.matrixWorld.elements, sh = shine(lv, b, nearOf(Math.hypot(e[12] - C.x, e[14] - C.z)), L.sh);   // the eye near the square: the light on it is weaker
    L.hv.value.set(sh[0], cl >= 0 ? L.cst.k * (0.28 + 0.85 * b2) : 0); const hs = HEART.s * (1 + sh[6]); H.makeRotationY(still ? 0 : 0.35 * Math.sin(t * 0.5)).scale(V.set(hs, hs, hs)).setPosition(HEART.x, PLACE.Y + HEART.y, HEART.z); L.hearts.setMatrixAt(0, H);
    const sp = [0.45, 0.7, 1][Math.max(0, lv)], far = !num(x); let col = false;
    for (let i = 0; i < WHO.length; i++) {
      const w = WHO[i];
      if (!far) { const near = Math.hypot(x - w.x, z - w.z) <= 8, a = near ? Math.atan2(x - w.x, z - w.z) : still ? w.a : w.a0 + 0.3 * Math.sin(t * 0.23 * sp + i * 2.1), d = Math.atan2(Math.sin(a - w.a), Math.cos(a - w.a)); if (Math.abs(d) >= 0.004) w.a += d * (near ? 0.15 : 0.05); }
      const br = still ? 0 : Math.sin(t * 1.9 * sp + i * 1.7); M.makeRotationY(w.a).scale(V.set(1 + 0.008 * br, 1 + 0.022 * br, 1 + 0.008 * br)).setPosition(w.x, PLACE.Y, w.z); o.body.setMatrixAt(i, M); o.face.setMatrixAt(i, M);
      const k = L.slot[i]; if (k >= 0) { const s = 0.2 * (1 + 0.3 * b2); H.makeScale(s, s, s).setPosition(0, 0.5, 0.375).premultiply(M); L.hearts.setMatrixAt(1 + k, H); }
      const shut = !still && (t * sp + i * 1.37) % (3.1 + (i % 3) * 0.9) < 0.14; if (shut !== L.shut[i]) { L.shut[i] = shut; const v = shut ? 0.1 : 1; o.face.setColorAt(i, L.K.setRGB(v, v, v)); col = true; }
    }
    o.body.instanceMatrix.needsUpdate = o.face.instanceMatrix.needsUpdate = L.hearts.instanceMatrix.needsUpdate = true; if (col) o.face.instanceColor.needsUpdate = true;
    const q = L.soft; if (!q) return; const c = L.col, y0 = PLACE.Y, T = st.T, ph = (t % T) / T, slow = still || lv === 0 || fix, wave = slow ? 0.45 : ph, out = slow ? 0.6 * b : (1 - wave) * (1 - wave);
    let r = 0.7 + 0.3 * b; put4(q, 0, HEART.x + e[8] * 0.3, y0 + HEART.y + e[9] * 0.3, HEART.z + e[10] * 0.3, e[0] * r, e[1] * r, e[2] * r, e[4] * r, e[5] * r, e[6] * r, c, sh[1]);   // around the heart, towards the eye
    put4(q, 1, 0, y0 + 0.1, 0, 9, 0, 0, 0, 0, -9, L.floor, sh[2]); r = 2.5 + 7 * wave; put4(q, 2, 0, y0 + 0.11, 0, r, 0, 0, 0, 0, -r, L.floor, sh[3] * out);   // the square, and the ring that runs out on it: pale and low, never a flash
    const hx = Math.hypot(e[0], e[2]) || 1, rx = e[0] / hx, rz = e[2] / hx, seen = Math.max(0, Math.min(1, (e[14] - C.z + 28) / 6)), w = BEAM.w * (1 + 0.25 * b);   // from behind the towers the beam would stand before the back of the board: there it is not drawn
    put4(q, 3, BEAM.x, y0 + BEAM.h / 2, BEAM.z, rx * w, 0, rz * w, 0, BEAM.h / 2, 0, c, seen * sh[4]); r = 1.2 + 3.6 * wave; put4(q, 4, BEAM.x, y0 + BEAM.ring, BEAM.z, rx * r, 0, rz * r, 0, r, 0, c, seen * sh[5] * out);   // upright, turned to the eye around its own axis
    const cc = L.ccol, ck = L.cst.k * (0.25 + 0.6 * b2); r = 0.34 + 0.1 * b2;
    for (let j = 0; j < L.who.length; j++) { const w2 = WHO[L.who[j]], px = w2.x + Math.sin(w2.a) * 0.4 + e[8] * 0.3, py = y0 + 0.5 + e[9] * 0.3, pz = w2.z + Math.cos(w2.a) * 0.4 + e[10] * 0.3; put4(q, 5 + j, px, py, pz, e[0] * r, e[1] * r, e[2] * r, e[4] * r, e[5] * r, e[6] * r, cc, ck); }
    q.m.geometry.attributes.position.needsUpdate = q.m.geometry.attributes.color.needsUpdate = true;
  }
  function tear() { const o = S.g; S.g = null; if (!o) return; o.g.removeFromParent(); o.g.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); if (m.material) { if (m.material.map) m.material.map.dispose(); if (m.material.emissiveMap) m.material.emissiveMap.dispose(); m.material.dispose(); } }); }
  function light() { const e = S.w.sun && num(S.w.sun.elevation) ? S.w.sun.elevation : 30, k = Math.max(0, Math.min(1, (5 - e) / 9)); if (S.g.sun === k) return; S.g.sun = k; S.g.dusk.value = 0.2 * k; S.g.mG.material.emissiveIntensity = 1.3 * k; S.g.mL.material.emissiveIntensity = 0.1 + 2 * k; S.g.glow.value = 0.4 + 0.6 * k; S.g.sg.m.material.emissiveIntensity = 0.4 + 0.2 * k; }

  // ---- in and out
  const put = (x, z, y, yaw, pitch) => { const G = S.w.G27.S; G.p.set(x, y, z); G.vy = 0; G.grounded = true; G.heading = yaw; G.cam.yaw = yaw; if (num(pitch)) G.cam.pitch = pitch; Object.assign(S.w.player.pos, { x, y, z }); };
  async function enter(boot) {
    const run = ++S.run, w = S.w; if (!w || !w.stats.startMs) return; S.busy = true;
    try {
      closeAll(); const G = w.G27; if (G.S.inside) G.exitInterior(); const mode = YZW.mode(), D = root.YZDev && root.YZDev.D, s = G.S, far = Math.hypot(s.p.x - C.x, s.p.z - C.z) > 400;
      S.back = { mode, x: s.p.x, y: s.p.y, z: s.p.z, yaw: s.cam.yaw, pitch: s.cam.pitch, heading: s.heading, dist: s.cam.dist, car: { ...s.car }, dev: mode === 'dev' && D ? { tx: D.tx, tz: D.tz, dist: D.dist } : null, home: !far || (boot === true && mode === 'walk' && W27().isSea(s.p.x, s.p.z)) };   // home: there is no place in the city to go back to
      const got = load().then(d => { S.data = d; return d; }), first = got.catch(e => { note(e); S.data = null; }); S.data = null; fade(true); await Promise.all([wait(260), Promise.race([first, wait(1500)])]); if (run !== S.run) return;
      ground(true); const had = !!S.data; S.moving = true; if (mode !== 'walk') YZW.setMode('walk', true, { x: C.x + ARRIVE.x, y: PLACE.Y, z: C.z + ARRIVE.z }); Object.assign(s.car, S.back.car); S.moving = false;
      build(); S.in = true; S.hold = null; put(C.x + ARRIVE.x, C.z + ARRIVE.z, PLACE.Y, ARRIVE.yaw, ARRIVE.pitch); document.body.classList.add('yz-kfar'); label(); url(true);
      if (YZW.intro) YZW.intro.on = false; if (!calm()) { const V = w.THREE.Vector3; YZW.flyCam(new V(C.x + 26, PLACE.Y + 34, C.z + 62), new V(C.x, PLACE.Y + 2.8, C.z + 36.5), new V(C.x, PLACE.Y + 1.8, C.z + 8), 2); }
      YZW.notice(S.data && !S.data.began ? T.first : T.arrival, { kind: 'info', ms: 5000 }); if (!had) got.then(() => { if (S.in && run === S.run) build(); }).catch(() => {});
    } catch (e) { note(e); if (run === S.run) { S.moving = false; const b = S.back; clear(); if (b) hold(b); YZW.notice(T.noVillage, { kind: 'info', ms: 3500 }); } } finally { if (run === S.run) { S.busy = false; fade(false); } }
  }
  /** Takes the village away. The visitor is not moved. */
  function clear() { S.in = false; card(null); tear(); if (S.tile) ground(false); document.body.classList.remove('yz-kfar'); label(); url(false); S.data = null; }
  /** Holds the visitor at a place of the city until its ground has come. Resolves when it stands there. */
  function hold(b) { return new Promise(ok => { S.hold = { ...b, t: performance.now(), ok }; put(b.x, b.z, b.y, b.yaw, b.pitch); S.w.G27.S.heading = b.heading; Object.assign(S.w.G27.S.car, b.car); }); }
  /** After a jump to a place whose ground is not there yet (the world's own goHome does not wait and would leave the visitor under the street). */
  async function settle(home) {
    const s = S.w.G27.S; await Promise.race([hold({ x: s.p.x, y: Math.max(0, s.p.y), z: s.p.z, yaw: s.cam.yaw, heading: s.heading, car: {} }), wait(12500)]); if (S.in) return;
    if (home) { YZW.goHome(); return; } const W = W27(), h = W.H(s.p.x, s.p.z); if (h > -0.5 && s.p.y < h) put(s.p.x, s.p.z, W.floorAt(s.p.x, s.p.z, h + 1), s.cam.yaw);
  }
  async function leave(mode) {
    const b = S.back, run = ++S.run; S.busy = true;
    try {
      fade(true); await wait(260); if (run !== S.run) return; if (YZW.intro) YZW.intro.on = false; S.moving = true; if (YZW.mode() !== 'walk') YZW.setMode('walk', true, { x: b.x, y: b.y, z: b.z }); clear();
      if (b.home) { S.moving = false; YZW.goHome(); await settle(true); return; } const to = mode || b.mode;
      if (to === 'dev') { put(b.x, b.z, b.y, b.yaw, b.pitch); Object.assign(S.w.G27.S.car, b.car); city(b); return; }
      await Promise.race([hold(b), wait(12500)]); if (mode && run === S.run) YZW.setMode(mode, true, { x: b.x, y: b.y, z: b.z });
    } finally { S.moving = false; if (run === S.run) { S.busy = false; fade(false); } }
  }
  function city(b) { const d = b.dev || { tx: b.x, tz: b.z, dist: 260 }; YZW.setMode('dev', true, { x: d.tx, y: Math.max(0, W27().H(d.tx, d.tz)), z: d.tz }); const D = root.YZDev && root.YZDev.D; if (D && D.on) { D.tx = d.tx; D.tz = d.tz; D.dist = d.dist; } }
  /** The visitor chose another way to move (city view, drone, car): the same, from the place in the city where the visitor came from. */
  const onMode = quiet(e => {
    if (!S.in || S.moving || !e || e.id === 'walk') return; const id = e.id, b = S.back; setTimeout(quiet(() => {
      if (!S.in) return; if (id === 'dev') { ++S.run; clear(); const D = root.YZDev && root.YZDev.D, d = b.dev || { tx: b.x, tz: b.z, dist: 260 }; put(b.x, b.z, b.y, b.yaw, b.pitch); Object.assign(S.w.G27.S.car, b.car); if (D && D.on) { D.fly = null; D.tx = d.tx; D.tz = d.tz; D.dist = d.dist; } S.busy = false; }
      else leave(id).catch(note); }), 0);
  });
  function visit(to) { const P = to || (S.data && S.data.place && S.data.place.id), Y = root.YZYomi; if (!P || !Y || !Y.fly) return false; const b = S.back; let ok = false; ++S.run; S.moving = true; if (Y.fly(P)) { ok = true; clear(); put(b.x, b.z, b.y, b.yaw, b.pitch); Object.assign(S.w.G27.S.car, b.car); } else YZW.notice(T.noPlace, { kind: 'info', ms: 3000 }); S.moving = false; return ok; }

  /** The place that comes next: only to look at it as it is now. */
  function visitNext() { const a = S.data && S.data.next_at, n = S.data && S.data.next; if (!a || !n) return; if (visit({ E: a.E, N: a.N, r: a.r })) YZW.notice(T.nextHere + n, { kind: 'info', ms: 5000 }); }

  // ---- the card. Text only through textContent
  function card(o) {
    const p = S.ui && S.ui.p; if (!p) return; if (!o) { p.classList.remove('on'); return; } const d = S.data, hd = el('div', 'hd'), x = el('button', 'x', '✕'); x.setAttribute('aria-label', T.close); x.onclick = () => card(null);
    const go = () => { const b = el('button', 'go', T.go); b.onclick = quiet(() => visit()); return b; }, can = d && d.place && root.YZYomi && root.YZYomi.fly, out = []; let title = '';
    if (o.who) { const w = o.who, q = deed(d, w); title = w.icon + ' ' + w.name + ' · ' + w.role; out.push(el('small', '', T.agent), el('p', '', w.about)); if (q.head) out.push(el('small', '', q.head)); out.push(el('p', '', q.line)); if (q.small) out.push(el('small', '', q.small)); if (DOFEK && workedIn(d, w)) out.push(el('small', '', PULSE.badge + dm(d.night) + '.')); if (w.key === 'build' && d && d.place) { out.push(el('p', '', d.place.name + ': ' + d.place.text + ' (' + (STATUS[d.place.status] || STATUS.source) + ')')); if (can) out.push(go()); } }
    else if (o.board) { title = T.title; for (const l of DOFEK ? luach(d, Date.now()) : board(d)) out.push(el('p', '', l)); if (d && d.place) out.push(el('small', '', d.place.text + ' (' + (STATUS[d.place.status] || STATUS.source) + ')')); if (can) out.push(go()); if (d && d.next && d.next_at && root.YZYomi && root.YZYomi.fly) { const b = el('button', 'go', T.nextGo); b.onclick = quiet(visitNext); out.push(b); } if (root.YZYomi && root.YZYomi.open && $('yzYomiB')) { const b = el('button', 'go', T.list); b.onclick = quiet(() => { card(null); root.YZYomi.open(); }); out.push(b); } const g = el('div', 'who'); for (const w of WHO) { const b = el('button', '', w.icon + ' ' + w.name); b.onclick = quiet(() => card({ who: w })); g.append(b); } out.push(g, el('small', '', T.foot)); }
    else { const t = o.thing, by = WHO.find(w => w.key && w.key === t.by); if (t.t === 'tower') { title = 'מגדל חזון · ' + TOWER[t.m]; for (const l of towerCard(t)) out.push(el('p', '', l)); } else title = t.name; out.push(el('p', '', by && isDay(t.since) ? 'בנייה: ' + by.name + ', ' + day(t.since) : 'עמד כאן מיום הפתיחה.'), el('small', '', 'חלק מאי דמיוני. לא קיים באשדוד.')); }
    if (d && d.sample) out.unshift(el('small', '', T.sample)); hd.append(el('b', '', title), x); p.setAttribute('aria-label', title); p.style.setProperty('--c', o.who ? o.who.c : (o.thing && o.thing.c) || '#ffb35c'); p.replaceChildren(hd, ...out); p.scrollTop = 0; p.classList.add('on');
  }
  /** What lies under the finger: a resident first (exact, then the nearest within 32 px), then a tower or a thing with a name, then the board. */
  function pick(px, py) {
    const X = S.w.THREE, cam = S.w.camera, r = S.w.renderer.domElement.getBoundingClientRect(), v = new X.Vector3(), R = new X.Raycaster(), o = S.g; R.setFromCamera(new X.Vector2((px - r.left) / r.width * 2 - 1, 1 - (py - r.top) / r.height * 2), cam); o.g.updateMatrixWorld(true);
    const hit = m => R.intersectObject(m, false)[0], b = hit(o.body) || hit(o.face), wall = hit(o.mP); if (b && !(wall && wall.distance < b.distance - 0.3)) return { who: WHO[b.instanceId] };
    let best = null, bd = 32; for (const w of WHO) for (const h of [0.7, nameY(WHO.indexOf(w)) + 0.22]) { v.set(C.x + w.x, PLACE.Y + h, C.z + w.z); const dist = v.distanceTo(cam.position); v.project(cam); if (v.z > 1 || (wall && wall.distance < dist - 1)) continue; const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - px, (1 - v.y) / 2 * r.height + r.top - py); if (d < bd) { bd = d; best = w; } } if (best) return { who: best };
    const l = hit(o.mL), q = [wall, l].filter(Boolean).sort((a, c) => a.distance - c.distance)[0], s = R.intersectObject(o.sg.m, false)[0];
    if (s) { const k = Math.floor(s.faceIndex / 2) - WHO.length; if (k === 0 || k === o.sg.towers.length + 2) return { board: true }; if (k > 0 && o.sg.towers[k - 1]) return { thing: o.sg.towers[k - 1] }; }
    if (!q) return null; const x = q.point.x - C.x, z = q.point.z - C.z; if (Math.abs(x) < 3.3 && Math.abs(z + 3.05) < 0.5) return { board: true };
    const near = o.list.filter(t => t.t === 'tower' || t.name).map(t => [t, Math.hypot(t.x - x, t.z - z) - (t.w ? t.w * 0.75 : t.r || 1)]).filter(a => a[1] < 0.6).sort((a, c) => a[1] - c[1])[0]; return near ? { thing: near[0] } : null;
  }
  const onKey = e => { const p = S.ui && S.ui.p; if (e && e.code === 'Escape' && p && p.classList.contains('on')) { card(null); e._yzHandled = true; e.stopImmediatePropagation(); } };
  let down = null; const onDown = e => { down = S.in && S.g && e.target === S.w.renderer.domElement ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; };
  const onUp = quiet(e => { const d = down; down = null; if (!d || !S.g || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 350) return; const o = pick(d.x, d.y); if (o) card(o); else card(null); });

  function frame() {
    const s = S.w.G27.S, h = S.hold;
    if (h) {   // back in the city: stand still until the ground is there
      const t = W27(); s.p.x = h.x; s.p.z = h.z; s.p.y = h.y; s.vy = 0; s.grounded = true; const k = Math.floor((h.x + t.OX) / 1000) + '_' + Math.floor((t.OY - h.z) / 1000), g = t.tiles.get(k); if ((g && (g.hgt || g.bad)) || performance.now() - h.t > 12000) { S.hold = null; h.ok(); }
      return;
    }
    if (!S.in || !S.g || S.moving) return; const x = s.p.x - C.x, z = s.p.z - C.z; if (Math.hypot(x, z) > 150 && !S.busy) {   // a jump on the map, a gate, the home button
      const home = !!(YZW.intro && YZW.intro.on && Math.hypot(s.car.x - S.back.car.x, s.car.z - S.back.car.z) > 1), run = ++S.run; clear(); if (home) { S.busy = true; fade(true); settle(true).catch(note).finally(() => { if (run === S.run) { S.busy = false; fade(false); } }); } else settle(false).catch(note); return;
    }
    if (YZW.mode() !== 'walk') return; if (s.p.y < PLACE.Y + 2.5) { const q = pushOut(x, z, S.g.solids); if (q.x !== x || q.z !== z) { s.p.x = C.x + q.x; s.p.z = C.z + q.z; } }
    S.g.sg.turn(); light(); if (S.g.life) { life(x, z); return; } let moved = false; const M = S.M || (S.M = new S.w.THREE.Matrix4()); WHO.forEach((w, i) => { if (Math.hypot(x - w.x, z - w.z) > 6) return; const a = Math.atan2(x - w.x, z - w.z), d = Math.atan2(Math.sin(a - w.a), Math.cos(a - w.a)); if (Math.abs(d) < 0.02) return; w.a += d * 0.15; M.makeRotationY(w.a).setPosition(w.x, PLACE.Y, w.z); S.g.body.setMatrixAt(i, M); S.g.face.setMatrixAt(i, M); moved = true; }); if (moved) S.g.body.instanceMatrix.needsUpdate = S.g.face.instanceMatrix.needsUpdate = true;
  }

  root.YZKfar2 = { enter: () => (S.in ? Promise.resolve() : enter()), leave: () => (S.in ? leave() : Promise.resolve()), pick: quiet(pick), card: quiet(card), WHO, get errors() { return S.errors.slice(); }, get inside() { return S.in; }, get state() { return S; }, centre: C, beat: v => { S.fix = num(v) ? v : null; }, clock: t => { S.clock = num(t) ? t : null; } };   // beat and clock hold the pulse still for a picture or a test; a visitor never calls them
  YZW.register({
    id: 'kfar2', name: 'כפר אש', dept: 'integration', order: 92, deferBoot: true,
    init(world, api) { old(); S.w = world; S.api = api; const p = world.G27.W.toScene(PLACE.E, PLACE.N); C.x = p.x; C.z = p.z; button(); root.addEventListener('popstate', onPop); root.addEventListener('keydown', onKey, true); root.addEventListener('pointerdown', onDown, true); root.addEventListener('pointerup', onUp, true); api.on('mode', onMode); S.ask = Q.get('kfar') === '1'; },
    update: quiet(() => { if (!S.w) return; if (S.ask && S.w.stats.startMs) { S.ask = false; enter(true).catch(note); } if (S.in || S.hold) frame(); }),
    dispose: quiet(() => { ++S.run; const b = S.back, was = S.in; if (S.in || S.tile) clear(); if (was && b && !b.home) hold(b); S.hold = null; S.busy = false; root.removeEventListener('popstate', onPop); root.removeEventListener('keydown', onKey, true); root.removeEventListener('pointerdown', onDown, true); root.removeEventListener('pointerup', onUp, true); if (S.ui) { for (const k of ['css', 'b', 'f', 'p']) S.ui[k].remove(); S.ui = null; } }),
  });
})(typeof window !== 'undefined' ? window : globalThis);
