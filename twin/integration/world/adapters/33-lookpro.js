/* מקום מוכן ל-look-pro של מחלקת הרינדור (swarm/shaders/look-pro.js) — כבוי עד שהמחלקה מדווחת שהוא מוכן. הפעלה: ?look-pro=1 או לוח המודולים.
 * הסקריפט נטען רק כשמפעילים (לא עולה כלום כשהוא כבוי). רישום ידני (LOOKPRO_MANUAL) כדי לשלוט בסדר ובברירת המחדל.
 * בלעדי מול מחלקת האווירה (שניהם מחליפים את ה-render): כשהוא עולה — האווירה מושבתת זמנית, וחוזרת כשהוא כבה.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  let yzwObj = null;
  try { yzwObj = window.YZW; } catch (_) { return; }
  if (!yzwObj || typeof yzwObj.register !== 'function') return;
  try { window.LOOKPRO_MANUAL = true; } catch (_) { /* frozen window */ }
  const safeEnableAtmo = on => {
    try {
      const y = window.YZW;
      if (y && typeof y.enable === 'function') { y.enable('atmosphere', on, true); return true; }
    } catch (_) { /* */ }
    return false;
  };
  const getLP = () => {
    try { return window.LookPro || (window.ESH27 && window.ESH27.LookPro) || null; } catch (_) { return null; }
  };
  const self = { id: 'look-pro', name: 'מראה מקצועי (look-pro, מחלקת הרינדור)', dept: 'shaders', order: 33, defaultOff: true, timeoutMs: 45000, _gen: 0, _world: null,
    scripts: ['mods/shaders/look-pro.js'], requires: () => !!getLP(),
    async init(world, api) {
      if (!world) return;
      if (self._restoreT) { try { clearTimeout(self._restoreT); } catch (_) {} self._restoreT = 0; }
      if (self._dispose) {
        const prev = self._dispose;
        self.update = null; self.render = null; self.settings = null; self._dispose = null;
        try { prev(world); } catch (e) { /* */ }
      }
      const myGen = ++self._gen;
      self._world = world;
      const LP = getLP();
      if (!LP || typeof LP.plugin !== 'function') return;
      let def = null;
      try { def = LP.plugin({ order: 33 }); } catch (_) { return; }
      if (!def || typeof def.init !== 'function') return;
      let plist = null;
      try { plist = window.YZW && typeof window.YZW.plugins === 'function' ? window.YZW.plugins() : null; } catch (_) { plist = null; }
      if (Array.isArray(plist) && plist.find(p => p && p.id === 'atmosphere' && p.state === 'on')) {
        if (safeEnableAtmo(false)) self._atmoWasOn = true;
      }
      let res;
      try {
        res = await def.init(world, api);
      } catch (e) {
        if (def.dispose) try { def.dispose(world); } catch (_) { /* */ }
        if (self._atmoWasOn && self._gen === myGen) { self._atmoWasOn = false; safeEnableAtmo(true); }
        if (self._gen !== myGen) return;
        throw e;
      }
      if (myGen !== self._gen) {
        if (def.dispose) try { def.dispose(world); } catch (e) { /* */ }
        if (self._atmoWasOn && !self._dispose) { self._atmoWasOn = false; safeEnableAtmo(true); }
        return;
      }
      try {
        self.update = def.update; self.render = def.render; self.settings = def.settings; self._dispose = def.dispose;
      } catch (e) {
        self.update = null; self.render = null; self.settings = null; self._dispose = null;
        try { if (def.dispose) def.dispose(world); } catch (_) { /* */ }
        if (self._atmoWasOn && self._gen === myGen) { self._atmoWasOn = false; safeEnableAtmo(true); }
        throw e;
      }
      return res;
    },
    dispose(world) {
      const dispGen = ++self._gen;
      const targetWorld = world || self._world;
      self._world = null;
      const prev = self._dispose;
      self.update = null; self.render = null; self.settings = null; self._dispose = null;
      if (prev) try { prev(targetWorld); } catch (e) { /* */ }
      if (self._restoreT) { try { clearTimeout(self._restoreT); } catch (_) {} self._restoreT = 0; }
      if (self._atmoWasOn) {
        self._atmoWasOn = false;
        let scheduled = false;
        if (typeof setTimeout === 'function') {
          try {
            self._restoreT = setTimeout(() => { self._restoreT = 0; if (dispGen === self._gen && !self._dispose) safeEnableAtmo(true); }, 0);
            scheduled = true;
          } catch (_) { self._restoreT = 0; }
        }
        if (!scheduled) safeEnableAtmo(true);
      }
    },
  };
  try { yzwObj.register(self); } catch (_) { /* */ }
})();
