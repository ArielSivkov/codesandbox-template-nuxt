/* מחלקות שעדיין לא מסרו מודול עם ממשק לעולם — רשומות כ"בעבודה" כדי שיופיעו בלוח המודולים ובתפריט המצבים.
 * כשמחלקה מוסרת: מוחקים את השורה שלה מכאן ומוסיפים מתאם adapters/NN-<מחלקה>.js. (מתעדכן ע"י tools/sync.py + יד)
 */
(function () {
  'use strict';
  const P = Object.freeze([
    Object.freeze(['transport', 'תחבורה: נתיבים, צמתים, תמרורים, רמזורים', 'transport', 'צינור נתונים בבנייה; גרסת גישור "life-lite" פעילה', Object.freeze([])]),
    Object.freeze(['engine-b6', 'מנוע אריחים לנייד (גדוד 6, window.YZ.engine)', 'b6/map', 'אפליקציה עם רנדרר וממשק משלה; תכונות היזם הועברו למצב יזם, המנוע עצמו ממתין לגרסת ספרייה', Object.freeze([])]),
  ]);
  if (typeof YZW === 'undefined' || !YZW) return;
  let regFn = null;
  try { regFn = YZW.register; } catch (_) { return; }
  if (typeof regFn !== 'function') return;
  try { if (YZW.__yzPendingRegistered) return; } catch (_) {}
  try { if (!Object.isFrozen(YZW)) YZW.__yzPendingRegistered = true; } catch (_) {}
  const noop = function () {};
  for (const [id, name, dept, why, provides] of P) {
    try {
      regFn.call(YZW, Object.freeze({ id, name, dept, pending: why, provides, order: 95, init: noop, update: noop, dispose: noop }));
    } catch (_) {}
  }
})();
