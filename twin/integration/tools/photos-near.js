// photos-near – cloud draft (qwen2.5-coder, t:code-photo-near-20261209b), reviewed by Claude 09.12.2026.
// node photos-near.js <catalog.json> <E> <N> <radius_m>  → photos within radius, sorted by distance (ITM metres).
'use strict';
const fs = require('fs');

function coords(r) {
  const e = parseFloat(r.itm_e != null ? r.itm_e : r.easting);
  const n = parseFloat(r.itm_n != null ? r.itm_n : r.northing);
  return isFinite(e) && isFinite(n) ? { e, n } : null;
}

function near(catalog, E, N, radius) {
  const items = Array.isArray(catalog) ? catalog : (catalog.items || catalog.observations || []);
  let missing = 0;
  const out = [];
  for (const r of items) {
    const c = coords(r);
    if (!c) { missing++; continue; }
    const d = Math.hypot(c.e - E, c.n - N);
    if (d <= radius) out.push({ id: r.photo_index != null ? r.photo_index : r.id, E: c.e, N: c.n, dist_m: Math.round(d * 10) / 10, location_he: r.location_he || null });
  }
  out.sort((a, b) => a.dist_m - b.dist_m);
  return { out, missing };
}

module.exports = { near };

if (require.main === module) {
  const [f, E, N, R] = process.argv.slice(2);
  if (!f || [E, N, R].some((x) => !isFinite(parseFloat(x)))) {
    console.error('Usage: node photos-near.js <catalog.json> <E> <N> <radius_m>');
    process.exit(1);
  }
  const { out, missing } = near(JSON.parse(fs.readFileSync(f, 'utf8')), +E, +N, +R);
  console.log(JSON.stringify(out, null, 2));
  process.stderr.write(`records without coordinates: ${missing}\n`);
}
