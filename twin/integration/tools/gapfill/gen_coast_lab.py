# מחולל קבצי lab 100–104 (רצועת החוף ליד הנמל, צילומי 12.12) – כל קובץ עצמאי לפי מוסכמת lab
import json, random, math, os
OFF = (1507.82, 757.76)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'world', 'adapters', 'lab')
def real(sE, sN): return round(sE + OFF[0], 1), round(sN + OFF[1], 1)
TEMPLATE = r'''// %(title)s
// מקור: %(src)s. כל המידות, המיקומים והגוונים משוער (מצילומים, לא מדידה); מיקום ±10–20 מ' לפי GPS של הטלפון.
// ≤ 4 רשתות (InstancedMesh), בלי טקסטורות ובלי אורות – תקציב lab בטלפון.
(function () {
  'use strict';
  const E = %(E)s, N = %(N)s;   // ITM אמיתי (EPSG:2039) של עוגן הקבוצה
  const PARTS = %(parts)s;   // [שם, גאומטריה, [x,y,z,sx,sy,sz,צבע,סיבוב°]...] – x מזרח, z דרום (מסגרת הסצנה), y מעל הקרקע בעוגן
  let g = null;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function'); }
  function free(root) {
    if (!root) return;
    try { if (!root.userData) root.userData = {}; root.userData.__disposed = true; } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const seen = new Set();
    try { root.traverse(o => { if (!o) return; if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); try { o.geometry.dispose(); } catch (_) {} }
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []); for (const m of ms) if (m && !seen.has(m)) { seen.add(m); try { m.dispose(); } catch (_) {} }
      try { if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose(); } catch (_) {} }); } catch (_) {}
  }
  function geo(T, kind) {
    if (kind === 'rock' && typeof T.SphereGeometry === 'function') return new T.SphereGeometry(0.5, 6, 4);   // סלע: כדור דל-פאות, מתוח
    if (kind === 'pole' && typeof T.CylinderGeometry === 'function') return new T.CylinderGeometry(0.5, 0.5, 1, 8);
    return new T.BoxGeometry(1, 1, 1);
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try {
    YZW.register({ id: '%(id)s', order: %(order)s,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn(), hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        const T = THREE; g = new T.Group(); g.name = '%(id)s'; g.userData = { prov: 'משוער – %(prov)s' };
        const created = [];
        try {
          const m = new T.Matrix4(), ms = new T.Matrix4(), c = new T.Color();
          for (const [name, kind, rough, list] of PARTS) {
            const mesh = new T.InstancedMesh(geo(T, kind), new T.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: kind === 'pole' ? 0.4 : 0.0 }), list.length);
            created.push(mesh); mesh.name = name;
            list.forEach((b, i) => { m.makeRotationY((b[7] || 0) * Math.PI / 180); m.multiply(ms.makeScale(b[3], b[4], b[5])); m.setPosition(b[0], b[1], b[2]); mesh.setMatrixAt(i, m); if (mesh.setColorAt) mesh.setColorAt(i, c.setHex(b[6])); });
            if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
            mesh.castShadow = kind !== 'flat'; mesh.receiveShadow = true;
            // חיתוך לפי שדה ראייה: כדור תוחם של כל המופעים (three ≥ r151); בלי זה – תמיד מצויר (נמדד: +10 קריאות ציור בהארז, רחוק מהחוף)
            if (typeof mesh.computeBoundingSphere === 'function') { mesh.computeBoundingSphere(); mesh.frustumCulled = true; } else mesh.frustumCulled = false;
            g.add(mesh);
          }
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
        } catch (_) { free(g); g = null; for (const x of created) { try { x.dispose(); } catch (_2) {} } }
      },
      update() {},
      dispose() { free(g); g = null; } });
  } catch (_) {}
})();
'''
def emit(fn, order, ident, title, src, prov, anchor, parts):
    E, N = real(*anchor)
    txt = TEMPLATE % dict(title=title, src=src, prov=prov, E=E, N=N, id=ident, order=order, parts=json.dumps(parts, ensure_ascii=False))
    open(os.path.join(OUT, fn), 'w').write(txt); print(fn, E, N, [(p[0], len(p[3])) for p in parts])
r2 = lambda v: round(v, 2)
rnd = random.Random(1212)
# ---------------- 100: מדף כורכר + בריכות גאות + סלעים (מקו המים בעולם עד נקודת הצילום) ----------------
A = (164515, 635212)   # מרכז: בין קו הים של העולם (E≈164462) לנקודת הצילום (164575) – 30 מ' דרומית לגבול הנמל
slabs, pools, rocks = [], [], []
cols = [0x8d806a, 0x7e7462, 0x968a72, 0x6f6a5a, 0x857a63, 0x5f6b4e]   # כורכר כהה-חום + אצות ירקרקות (צילום 160914/160917)
for i in range(70):
    x = rnd.uniform(-58, 58); z = rnd.uniform(-28, 28)
    slabs.append([r2(x), r2(rnd.uniform(-0.15, 0.15)), r2(z), r2(rnd.uniform(2.5, 9)), r2(rnd.uniform(0.25, 0.6)), r2(rnd.uniform(2, 7)), rnd.choice(cols), r2(rnd.uniform(0, 180))])
for i in range(34):   # איטרציה 2: מדף רטוב – יותר בריכות וגדולות יותר (צילום 160914: מים בין כל הלוחות)
    x = rnd.uniform(-58, 55); z = rnd.uniform(-27, 27)
    pools.append([r2(x), 0.06, r2(z), r2(rnd.uniform(4, 12)), 0.04, r2(rnd.uniform(3, 8)), rnd.choice([0x9fb2bb, 0xa9b9c0, 0x8ea2ac]), r2(rnd.uniform(0, 180))])   # מים רדודים משקפים שמיים
for i in range(16):
    x = rnd.uniform(-50, 55); z = rnd.uniform(-25, 25); d = rnd.uniform(0.8, 2.2)
    rocks.append([r2(x), r2(d * 0.25), r2(z), r2(d * 1.4), r2(d * 0.7), r2(d), rnd.choice([0x8a7f6c, 0x9a8f78, 0x77705f]), r2(rnd.uniform(0, 180))])
emit('110-port-kurkar-shelf.js', 110, 'lab-port-kurkar-shelf', 'מדף סלע כורכר עם בריכות גאות ליד הנמל (צילום 12.12 16:09, 31.81525/34.640592) – לא חול',
     'twin/data/photos/scan-1212/phone_IMG_20261212_160914_blur.jpg, _160917 (בריכות, אצות, אנפות לבנות)', 'מדף כורכר ובריכות גאות, חוף הנמל',
     A, [['kurkar-slabs', 'box', 0.95, slabs], ['tide-pools', 'flat', 0.05, pools], ['kurkar-boulders', 'rock', 0.95, rocks]])
# ---------------- 101: חומת בטון בהירה בין החוף לנמל + שובר גלים מסלעים ----------------
B = (164510, 635252)   # לאורך גבול הנמל הדרומי (Overture "נמל אשדוד" N≈635242–635268), מהים מזרחה
wall = [[0, 3.5, 0, 260, 7.0, 2.6, 0xd9d5ca, 0]] + [[r2(-130 + 20 * k), 7.15, 0, 0.6, 0.3, 2.7, 0xc9c4b8, 0] for k in range(14)]
bw = []
for i in range(70):
    x = rnd.uniform(-150, 40); z = rnd.uniform(2.2, 7.5); d = rnd.uniform(1.2, 2.6)
    bw.append([r2(x), r2(d * 0.35), r2(z), r2(d * 1.3), r2(d * 0.9), r2(d * 1.1), rnd.choice([0x8d877a, 0x9a9384, 0x7c776c, 0xa8a090]), r2(rnd.uniform(0, 180))])
emit('111-port-south-wall.js', 111, 'lab-port-south-wall', 'חומת בטון בהירה רציפה (~7 מ\') בין חוף הנמל לנמל + שובר גלים מסלעים (צילום 12.12 16:09)',
     'twin/data/photos/scan-1212/phone_IMG_20261212_160914_blur.jpg (חומה בצד ימין, מנופי נמל מאחור); גבול הנמל מ-Overture land_use', 'חומת הנמל הדרומית ושובר גלים',
     B, [['port-wall', 'box', 0.85, wall], ['breakwater-rocks', 'rock', 0.95, bw]])
# ---------------- 102: תרני זרקורים גבוהים על החול + עמודי כדורעף ----------------
C = (164460, 635040)
fl = []
for k, (x, z) in enumerate([(5, -60), (8, -10), (4, 40), (-30, 15)]):
    fl += [[x, 8.0, z, 0.35, 16.0, 0.35, 0x9aa0a4, 0], [x, 16.3, z, 2.4, 0.9, 0.5, 0xe8e8e2, 90], [x, 15.6, z, 0.25, 0.9, 0.25, 0x8a9094, 0]]
for (x, z) in [(-20, -40), (-20, -30), (25, 60), (25, 70)]:
    fl.append([x, 1.25, z, 0.12, 2.5, 0.12, 0xd8dadb, 0])
fl += [[-20, 2.25, -35, 0.03, 0.9, 9.6, 0xf2f2f0, 0], [25, 2.25, 65, 0.03, 0.9, 9.6, 0xf2f2f0, 0]]
emit('112-beach-floodlights.js', 112, 'lab-beach-floodlights', 'תרני זרקורים גבוהים ועמודי כדורעף על רצועת החול ליד הנמל (סרטון 12.12 16:29, פנורמה)',
     'twin/data/photos/scan-1212/phone_VID_20261212_162937_f01–f06 (תרנים עם ראש זרקור, רצועת חול 80–120 מ\')', 'תרני זרקורים וכדורעף בחוף',
     C, [['floodlights-and-posts', 'box', 0.6, fl]])
# ---------------- 103: סוכות צל מעץ עם גג מחורר + שביל נגיש מהטיילת ----------------
D = (164417.7, 634808.8)
wood, roof = [], []
for k, (x, z) in enumerate([(-30, -9), (-30, 0), (-30, 9), (-42, -4.5), (-42, 4.5)]):
    for dx in (-2.6, 2.6):
        for dz in (-2.6, 2.6): wood.append([x + dx, 1.6, z + dz, 0.18, 3.2, 0.18, 0xd9cfbd, 0])
    wood += [[x, 3.2, z - 2.6, 5.6, 0.16, 0.16, 0xcfc4b0, 0], [x, 3.2, z + 2.6, 5.6, 0.16, 0.16, 0xcfc4b0, 0]]
    for sl in range(9): roof.append([x, 3.34, r2(z - 2.8 + sl * 0.7), 6.0, 0.05, 0.42, 0xe9e1d0, 0])   # גג מרווחים – "מחורר"
path = [[-30, 0.03, 18, 60, 0.05, 2.4, 0x7d8388, 0], [-30, 0.06, 16.8, 60, 0.02, 0.12, 0xf4f4f2, 0], [-30, 0.06, 19.2, 60, 0.02, 0.12, 0xf4f4f2, 0], [-6, 0.07, 18, 1.6, 0.02, 1.6, 0x2f6fb5, 0]]
emit('113-boardwalk-pergolas.js', 113, 'lab-boardwalk-pergolas', 'סוכות צל מעץ עם גג מחורר ושביל נגיש אפור עם קווים לבנים מהטיילת לחול (סרטון 12.12 16:34)',
     'twin/data/photos/scan-1212/phone_VID_20261212_163426_f02/f03, 163440_f03/f04 (גג מחורר, שביל כחול-אפור, סמל נגישות)', 'סוכות צל ושביל נגיש בחוף',
     D, [['pergola-wood', 'box', 0.85, wood], ['pergola-roof', 'box', 0.8, roof], ['access-path', 'flat', 0.9, path]])
# ---------------- 104: מבנה שירותים לבן, מבנה כתום-אדום בטיילת, מגדל מציל ממתכת ----------------
E0 = (164417.7, 634808.8)
bl = [[-6, 1.8, -26, 10, 3.6, 6, 0xf1f0ea, 0], [-6, 3.75, -26, 10.6, 0.3, 6.6, 0xd8d2c4, 0], [-1, 1.1, -22.9, 1.2, 2.2, 0.05, 0x4a6a8c, 0],   # איטרציה 2: 25 מ' מהמצלמה, לא 15
      [8, 3.5, -72, 22, 7.0, 12, 0xd2552f, 0], [8, 7.2, -72, 22.8, 0.4, 12.8, 0xb8452a, 0], [-3.3, 1.6, -72, 0.06, 2.4, 9, 0x2e3a40, 0],
      [-92, 1.5, -10, 0.2, 3.0, 0.2, 0x9fa6aa, 0], [-89, 1.5, -10, 0.2, 3.0, 0.2, 0x9fa6aa, 0], [-92, 1.5, -7, 0.2, 3.0, 0.2, 0x9fa6aa, 0], [-89, 1.5, -7, 0.2, 3.0, 0.2, 0x9fa6aa, 0],
      [-90.5, 4.1, -8.5, 3.4, 2.2, 3.4, 0xb9c1c6, 0], [-90.5, 5.35, -8.5, 4.0, 0.25, 4.0, 0x6f7a80, 0]]
emit('114-boardwalk-buildings.js', 114, 'lab-boardwalk-buildings', 'מבנה שירותים לבן, מבנה כתום-אדום בקו הטיילת ומגדל מציל ממתכת (סרטון 12.12 16:34)',
     'twin/data/photos/scan-1212/phone_VID_20261212_163426_f02 (מבנה לבן), 163440_f03/f04 (מבנה כתום-אדום, תאומים מאחור), ניתוח ANALYSIS-phone.json', 'מבני טיילת ומגדל מציל',
     E0, [['boardwalk-buildings', 'box', 0.8, bl]])
