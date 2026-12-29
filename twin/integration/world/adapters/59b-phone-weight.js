/* 59b-phone-weight.js — רק באיכות נמוכה (טלפון): לא לצייר מה שלא רואים. כיבוי: ?phonelite=0
 *
 * 1. ריהוט קטן (מעבדות הרחוב, הרחוב החי, שוברי גלים, סירות, שמשיות) שכולו מעבר לסוף הערפל – ממילא צבוע כולו בצבע הערפל.
 *    מנופים, מכולות, אוניות, המגדלור ומגדלי המים נשארים במבט מהרחוב: הצללית שלהם נראית באופק. במבט מלמעלה גם הם יורדים מעבר לערפל,
 *    וריהוט רחוב (ספסלים, גדרות, שיחים) יורד כבר מ-1,000 מ'.
 * 2. דמויות של 58-npc במבט מלמעלה (מעל 90 מ'): גובהן שם כמה פיקסלים, והן נשארו בפירוט המלא כי הוא נקבע לפי הדמות ולא לפי המצלמה.
 * ההסתרה היא דרך layers (לא visible), כדי לא להתנגש במי שמדליק ומכבה את אותם אובייקטים. לא משנה שום מיקום, צורה או נתון.
 * המרחקים (1,000 מ', 45 מ', 90 מ') משוערים: נבחרו לפי מדידת משולשים וקריאות ציור ב-360x800, לא לפי תמונה. מקור: סוף הערפל של הסצנה עצמה.
 */
(function () {
  'use strict';
  const WIN = typeof window !== 'undefined' ? window : globalThis;
  if (typeof YZW === 'undefined' || !YZW.register) return;
  let ON = true; try { ON = !/[?&]phonelite=0(?![^&])/.test(String((WIN.location && WIN.location.search) || '')); } catch (_) { /* */ }
  const HIDE = 30, TOP = 45, PEOPLE = 90, SMALL = 1000, TALL = /^(lab-lighthouse|lab-water-towers)/;
  const SEA_LOW = /^(breakwaters|moored|umbrellas|swimmers|loungers|lifeguard|kiosk)/, SEA_TALL = /^(cranes|containers|ships|tanks|warehouses)/;
  const S = { items: [], people: [], off: new Set(), scanT: 0, t: 0, stats: {} };
  const set = (o, hide) => { if (hide === S.off.has(o)) return; if (hide) { S.off.add(o); o.layers.set(HIDE); } else { S.off.delete(o); o.layers.set(0); } };
  const free = () => { for (const o of S.off) o.layers.set(0); S.off.clear(); S.items.length = 0; S.people.length = 0; };
  const fogged = o => { const M = Array.isArray(o.material) ? o.material : [o.material]; return M.every(m => m && m.fog === true); };   // חומר בלי ערפל נראה גם מרחוק
  const plain = o => o.layers.mask === 1 || S.off.has(o);
  function sphere(o) {
    const inst = o.isInstancedMesh || o.isBatchedMesh, g = o.geometry; let b = null;
    if (inst) { o.computeBoundingSphere(); b = o.boundingSphere; } else { if (!g.boundingSphere) g.computeBoundingSphere(); b = g.boundingSphere; }
    if (!b || !(b.radius >= 0) || !Number.isFinite(b.radius)) return null; o.updateWorldMatrix(true, false); return b.clone().applyMatrix4(o.matrixWorld);
  }
  function scan(world) {
    const items = [], people = [], add = (o, tall, small) => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || !plain(o) || !fogged(o)) return; try { const s = sphere(o); if (s) items.push({ o, s, tall, small }); } catch (_) { /* */ } };
    for (const r of world.scene.children) { const n = r.name || '';
      if (/^lab-/.test(n)) r.traverse(o => add(o, TALL.test(n), !TALL.test(n)));
      else if (n === 'yz:livestreet') r.traverse(o => { if (!o.isBatchedMesh) add(o, false, true); });   // הצי נע; הוא חותך את עצמו לפי מרחק
      else if (n === 'yz:maritime') r.traverse(o => { if (SEA_LOW.test(o.name || '')) add(o, false); else if (SEA_TALL.test(o.name || '')) add(o, true); });
      else if (n === 'yz:npc') r.traverse(o => { if ((o.isMesh || o.isSprite) && plain(o)) people.push(o); }); }
    const now = new Set([...items.map(i => i.o), ...people]); for (const o of [...S.off]) if (!now.has(o)) set(o, false);
    S.items = items; S.people = people;
  }
  YZW.register({
    id: 'phone-weight', name: 'טלפון: בלי ציור של מה שמעבר לערפל', dept: 'integration', order: 66, late: true,   // אחרי מצב המצלמה
    init() { S.scanT = 0; S.t = 0; },
    update(dt, world) {
      if (!ON || !world.scene || !world.camera || !world.data || !world.stats || !world.stats.startMs) return;
      if (!world.quality || world.quality.tier !== 'low') { if (S.off.size) free(); S.scanT = 0; return; }
      S.scanT -= dt; S.t -= dt; if (S.scanT <= 0) { S.scanT = 3; scan(world); S.t = 0; } if (S.t > 0) return; S.t = 0.15;
      const c = world.camera.position, f = world.scene.fog, far = f && Number.isFinite(f.far) ? Math.max(600, f.far) : Infinity, alt = c.y - Math.max(0, world.data.H(c.x, c.z)), top = alt > TOP;
      for (const i of S.items) set(i.o, (top || !i.tall) && i.s.center.distanceTo(c) - i.s.radius > (top && i.small ? Math.min(far, SMALL) : far));
      for (const o of S.people) set(o, alt > PEOPLE);
      S.stats = { hidden: S.off.size, of: S.items.length + S.people.length, far, alt: Math.round(alt) };
    },
    dispose() { free(); S.scanT = 0; },
  });
  WIN.YZPhoneWeight = { S, stats: () => S.stats, free };
})();
