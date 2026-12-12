/* נתוני "רחוב חי ביום" ומראה שכונת הארז (63-livestreet) — מכויל לצילומי אריאל night-2026-11-30-{1..4}.jpg + קטלוג 001–065.
 * קובץ נתונים בלבד (בלי לוגיקה). כל רשומה: מזהה OSM, מה משתנה, מקור תמונה, ודרגת אמינות.
 * אין כאן גבהים מומצאים: כל שינוי גובה/קומות הוא רק ממקור תצפית קיים (055/061/063); שאר הגבהים נשארים מהאריחים ומ-19-sean-heights.
 * m (חומר חזית): plaster | stone | concrete | glass | club_plaster (טיח שמנת מחוספס) | grey_render (טיח אפור כהה, וילה מודרנית)
 *               | beige_block (בלוק/בית בז׳ חם) | stone_stripe (אבן בהירה עם פס חום אנכי, מגדלי הדקל)
 */
(function (root) {
  'use strict';
  function deepFreeze(obj, seen = new WeakSet()) {
    if (!obj || typeof obj !== 'object' || seen.has(obj)) return obj;
    seen.add(obj);
    Object.freeze(obj);
    for (const k of Object.keys(obj)) deepFreeze(obj[k], seen);
    return obj;
  }
  const data = deepFreeze({
    version: '2026-12-02-haerez-look',
    center: { E: 164750, N: 634161, r: 125 },          // אזור הארז / מועדון השחמט / גאולים / השיטה (מסגרת האריחים)
    // פלטת משטחים מדודה ונגזרת מ-twin/integration/tools/haerez-look/measured_params.json (night-2026-11-30-1..4.jpg)
    palette: {
      paverRed: '#C48872',          // מרצפות אבן משתלבת חומות־אדמדמות (night-3 red_paver_sidewalk: #413026, קטלוג 045)
      paverRed2: '#B67B66',         // גיוון מרצפות חומות־אדמדמות (night-3)
      paverStripe: '#E8E3D9',       // פס שתי שורות בהיר ליד אבן השפה (055/062)
      kerb: '#B9B4AA',              // אבן שפה אפורה (045/055)
      kerbTop: '#CFCBC2',           // פאה עליונה של אבן שפה
      asphaltLot: '#857A6D',        // אספלט חניית המועדון השחוק והמואר (night-4 parking_asphalt_lit: #786140, נגזר ליום #CAB48F)
      lotLine: '#D5D2CA',           // סימון תאי חניה לבן שחוק (061/063)
      gardenWalls: ['#CFC0A7', '#D6CBB8', '#C3B49A', '#DDD4C3'], // חומות גינה מטויחות בז׳ (night-1/2/3)
      gardenCap: '#B8AE9E',         // קופינג בטון לראש חומה
      stoneWall: '#8D806F',         // קיר תמך אבן טבעית (night-2 stone_retaining_wall: #302A23)
      darkSlat: '#23272D',          // גדר שלבים ושער חניה כהה (night-2/3 modern_villa_black_gate: #1F1D1C)
      gateFrame: '#B8B1A6',         // מסגרת בטון סביב שער החניה הרחב (night-3 modern_villa_gate_frame: #42382D)
      elecCabinet: '#C2B9A8',       // ארון חשמל אפור־בז׳ במדרכה המזרחית (night-1 elec_cabinet_grey: #695137)
      hydrantRed: '#9E2F2B',        // ברז כיבוי אדום ליד עמוד תאורה (night-3)
      binGreen: '#355C3B',          // פחי אשפה ומכלי 1100 ל׳ ירוקים (night-4 dumpster_green_1100l: #2D3121)
      binLid: '#26432B',            // מכסה כהה למכלי אשפה (night-4)
      schoolBlue: '#295476',        // גדר ושער מתכת כחול־טורקיז של בית ספר גאולים (night-4 school_blue_fence: #1A1F22)
      schoolBarrier: '#7A352A',     // מעקה חסימת הולכי רגל אדום־חום לפני שער בית הספר (night-4)
      pergolaWood: '#6E5540',       // פרגולת חצר ממול (night-2)
      pergolaLed: '#C4E5EB',        // תאורת לד לבן־קר בפרגולה (night-2 pergola_cool_led: #C4E5EB, Lab [88.8, -9.5, -6.5])
      acUnit: '#ECEEEB',            // יחידת מזגן חיצונית לבנה (night-2 gabled_house_ac_unit: #AAB5B8)
      source: 'twin/integration/tools/haerez-look/measured_params.json',
    },
    // התפלגות רכבים חונים מדודה/נגזרת (night-3 + קטלוג 001/003/055/061/063; 12 רכבים)
    carsDist: {
      colors: [[42, '#e9ebec'], [18, '#b4b8bc'], [12, '#8d9298'], [14, '#282b30'], [8, '#464a50'], [6, '#223a63']],
      types: ['hatch', 'suv', 'sedan', 'suv', 'hatch', 'mini', 'sedan', 'hatch'],
      clubCols: ['#e9ebec', '#464a50', '#b4b8bc', '#e9ebec', '#282b30', '#8d9298', '#223a63', '#e9ebec'],
      clubTypes: ['hatch', 'suv', 'sedan', 'suv', 'hatch', 'mini', 'sedan', 'hatch'],
      prov: 'נגזר מתצפיות (night-3 + קטלוג 001–063)',
    },
    buildings: {
      // כבוי כברירת מחדל (?ls_b902=1): נכשל בשער היום בעבר
      w543568902: { hide: true, optIn: 'b902', tag: 'מתצפית שטח', photos: ['062', '063'],
        reason: 'מאחורי מועדון השחמט רואים בתמונות גוש עצים גבוה (פיקוס/אקליפטוס), לא בניין 4 קומות. הבניין הכללי מוסתר ובמקומו עצים.',
        replace: [{ sp: 'FMIC', dE: -4, dN: 2, h: 13, crown: 12 }, { sp: 'EUCA', dE: 5, dN: -3, h: 17, crown: 10 }, { sp: 'FMIC', dE: 9, dN: 5, h: 11, crown: 10 }] },
      w543568895: { m: 'club_plaster', ty: 'public', shop: 0, tag: 'מתצפית שטח', photos: ['night-4', '061', '063'],
        reason: 'מועדון שחמט אשדוד — טיח שמנת־לבן מחוספס (הדגם המפורט ב-62-beautyday).' },
      w543568893: { m: 'grey_render', ty: 'block', shop: 0, tag: 'מתצפית שטח', photos: ['night-3', '062', '064'],
        reason: 'מערב הארז: וילות מודרניות בגג שטוח ובטיח אפור כהה עם שערי שלבים שחורים וללא חזית חנויות (גובה נשאר מהמקור הקיים).' },
      w543568901: { m: 'beige_block', ty: 'block', shop: 0, tag: 'מתצפית שטח', photos: ['night-1', 'night-2'],
        reason: 'מזרח הארז מול המועדון: מבנה מגורים בטיח בז׳־חם ללא חלונות חנות בקומת הקרקע (גובה נשאר מהמקור הקיים).' },
      w543568900: { ty: 'block', floors: 3, h: 10.2, m: 'beige_block', shop: 0, tag: 'מתצפית שטח', photos: ['055'],
        reason: 'הבניין הראשון מימין ב-055: 3 קומות עם מרפסות, טיח בהיר/בז׳.' },
      w101969909: { ty: 'public', m: 'concrete', shop: 0, tag: 'מתצפית שטח', photos: ['night-4', '003'],
        reason: 'בית ספר גאולים מאחורי השער הכחול — חזית בטון מוסדית אפורה־בז׳, ללא תאורת דירות בלילה.' },
    },
    // נקודות שבהן עמד הצלם (תמונות יום 055/062 ולילה 006/008/015/032) — שם לא חונה רכב ולא עומד עמוד
    freeSpots: [[164744, 634138], [164748, 634150], [164761.9, 634188.8], [164765.1, 634196.1], [164655, 634174], [164765, 634043]],
    // עצים מתצפית (בנוסף לשתילה הפרוצדורלית בחצרות; כולם רחוקים מכביש ומקירות בניין)
    trees: [
      { sp: 'FMIC', E: 164791, N: 634194, h: 12, crown: 11, tag: 'מתצפית שטח', photos: ['061'], reason: 'עץ רחב-נוף גדול מימין למועדון (061).' },
      { sp: 'OLEA', E: 164778.5, N: 634180.5, h: 5.5, crown: 4.2, tag: 'מתצפית שטח', photos: ['night-2'], reason: 'עץ רחב-נוף בחצר/קצה החניה מול מועדון השחמט (night-2, מיקום משוער).' },
      { sp: 'WASH', E: 164781.5, N: 634176.5, h: 7.5, crown: 3.6, tag: 'מתצפית שטח', photos: ['night-2'], reason: 'דקל מניפה בחצר שמול מועדון השחמט (night-2, מיקום משוער).' },
    ],
    // מיפוי חומר לפי טיפולוגיה — רק בתוך רדיוס typR סביב המרכז (משוער)
    typology: { r: 450, block: ['beige_block', 'grey_render', 'beige_block', 'plaster'], tower: ['stone_stripe'], villa: ['plaster', 'grey_render', 'plaster'], tag: 'משוער' },
  });
  if (root) { try { root.YZ_LIVESTREET = data; } catch (_) {} }
  if (typeof module === 'object' && module && module.exports) { try { module.exports = data; } catch (_) {} }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
