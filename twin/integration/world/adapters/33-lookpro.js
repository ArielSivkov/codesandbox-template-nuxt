/* מקום מוכן ל-look-pro של מחלקת הרינדור (swarm/shaders/look-pro.js) — כבוי עד שהמחלקה מדווחת שהוא מוכן. הפעלה: ?look-pro=1 או לוח המודולים.
 * הסקריפט נטען רק כשמפעילים (לא עולה כלום כשהוא כבוי). רישום ידני (LOOKPRO_MANUAL) כדי לשלוט בסדר ובברירת המחדל.
 * בלעדי מול מחלקת האווירה (שניהם מחליפים את ה-render): כשהוא עולה — האווירה מושבתת זמנית, וחוזרת כשהוא כבה.
 */
(function () {
  'use strict';
  window.LOOKPRO_MANUAL = true;
  const self = { id: 'look-pro', name: 'מראה מקצועי (look-pro, מחלקת הרינדור)', dept: 'shaders', order: 33, defaultOff: true, timeoutMs: 45000, _gen: 0,
    scripts: ['mods/shaders/look-pro.js'], requires: () => !!(window.LookPro || (window.ESH27 && window.ESH27.LookPro)),
    async init(world, api) {
      if (self._restoreT) { clearTimeout(self._restoreT); self._restoreT = 0; }
      const myGen = ++self._gen;
      const LP = window.LookPro || window.ESH27.LookPro, def = LP.plugin({ order: 33 });
      if (YZW.plugins().find(p => p.id === 'atmosphere' && p.state === 'on')) { YZW.enable('atmosphere', false, true); self._atmoWasOn = true; }
      self.update = def.update; self.render = def.render; self.settings = def.settings; self._dispose = def.dispose;
      const res = await def.init(world, api);
      if (myGen !== self._gen) {
        if (def.dispose) try { def.dispose(world); } catch (e) { /* */ }
        return;
      }
      return res;
    },
    dispose(world) {
      self._gen++;
      if (self._dispose) try { self._dispose(world); } catch (e) { /* */ }
      self.update = null; self.render = null; self.settings = null; self._dispose = null;
      if (self._restoreT) { clearTimeout(self._restoreT); self._restoreT = 0; }
      if (self._atmoWasOn) { self._atmoWasOn = false; self._restoreT = setTimeout(() => { self._restoreT = 0; if (!self._dispose) YZW.enable('atmosphere', true, true); }, 0); }
    },
  };
  YZW.register(self);
})();
