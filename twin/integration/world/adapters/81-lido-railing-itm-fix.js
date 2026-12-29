/**
 * ESH27 Twin World · Adapter 81 & 15 Drift Corrections (Build #31) — Classic Browser <script> + UMD
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    try { if (!Object.isFrozen(root)) root.YZW_LidoFix = api; } catch (_) {}
    try {
      if (root.YZW && typeof root.YZW.register === 'function' && !root.YZW.__yzLidoFixRegistered) {
        if (!Object.isFrozen(root.YZW)) root.YZW.__yzLidoFixRegistered = true;
        root.YZW.register(api.ADAPTER_SPEC);
      }
    } catch (_) {}
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var LIDO_RAILING_ANCHOR_ITM = Object.freeze({
    itmE: 165695.0,
    itmN: 635150.0,
    elevationM: 3.1,
    azimuthDeg: 9.2,
    lengthM: 180.0
  });

  var UNIFIED_STUDIO_BUDGETS = Object.freeze({
    SCENE_DRAW_CALL_BUDGET: 98,
    STUDIO_RELEASE_GATE_CAP: 120,
    SCENE_TRIANGLE_BUDGET: 250000,
    MOBILE_VRAM_BUDGET_MB: 40.0,
    CSS_BACKDROP_FILTER_BUDGET: 0
  });

  function safeRead(obj, key) {
    try { return obj ? obj[key] : undefined; } catch (_) { return undefined; }
  }

  function patchLidoRailingAndGovernor(registry) {
    registry = (registry && typeof registry === 'object') ? registry : {};
    var lido = safeRead(registry, 'lidoRailing');
    if (lido && typeof lido === 'object' && !Object.isFrozen(lido)) {
      try { lido.itmE = LIDO_RAILING_ANCHOR_ITM.itmE; } catch (_) {}
      try { lido.itmN = LIDO_RAILING_ANCHOR_ITM.itmN; } catch (_) {}
      try { lido.elevationM = LIDO_RAILING_ANCHOR_ITM.elevationM; } catch (_) {}
    }
    var gov = safeRead(registry, 'seaLodGovernor');
    if (gov && typeof gov === 'object' && !Object.isFrozen(gov)) {
      try {
        gov.SCENE_DRAW_CALL_BUDGET = UNIFIED_STUDIO_BUDGETS.STUDIO_RELEASE_GATE_CAP;
      } catch (_) {}
    }
    return UNIFIED_STUDIO_BUDGETS;
  }

  var savedMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var savedFallback = null;

  var ADAPTER_SPEC = Object.freeze({
    id: '81-lido-railing-itm-fix',
    order: 82,
    init: function (world) {
      if (!world || typeof world !== 'object') return;
      var hasEntry = savedMap ? savedMap.has(world) : (savedFallback && savedFallback.world === world);
      if (!hasEntry) {
        var lido = safeRead(world, 'lidoRailing');
        var gov = safeRead(world, 'seaLodGovernor');
        var entry = {
          world: world,
          lido: (lido && typeof lido === 'object') ? { itmE: safeRead(lido, 'itmE'), itmN: safeRead(lido, 'itmN'), elevationM: safeRead(lido, 'elevationM') } : null,
          govBudget: (gov && typeof gov === 'object') ? safeRead(gov, 'SCENE_DRAW_CALL_BUDGET') : undefined
        };
        if (savedMap) savedMap.set(world, entry);
        savedFallback = entry;
      }
      patchLidoRailingAndGovernor(world);
      var placeFn = typeof safeRead(world, 'placeITM') === 'function' ? safeRead(world, 'placeITM')
        : (typeof window !== 'undefined' && typeof safeRead(window, 'YZW_placeITM') === 'function' ? safeRead(window, 'YZW_placeITM') : null);
      var scene = safeRead(world, 'scene');
      if (placeFn && scene && typeof scene.traverse === 'function') {
        try {
          scene.traverse(function (n) {
            if (n && typeof n.name === 'string' && /lido[-_]?railing/i.test(n.name)) {
              try {
                placeFn(n, LIDO_RAILING_ANCHOR_ITM.itmE, LIDO_RAILING_ANCHOR_ITM.itmN, LIDO_RAILING_ANCHOR_ITM.elevationM);
              } catch (_) {}
            }
          });
        } catch (_) {}
      }
    },
    update: function () {},
    dispose: function (world) {
      var w = (world && typeof world === 'object') ? world : (savedFallback && savedFallback.world);
      if (!w || typeof w !== 'object') return;
      var entry = savedMap ? savedMap.get(w) : (savedFallback && savedFallback.world === w ? savedFallback : null);
      if (!entry) return;
      var lido = safeRead(w, 'lidoRailing');
      if (entry.lido && lido && typeof lido === 'object' && !Object.isFrozen(lido)) {
        try { lido.itmE = entry.lido.itmE; } catch (_) {}
        try { lido.itmN = entry.lido.itmN; } catch (_) {}
        try { lido.elevationM = entry.lido.elevationM; } catch (_) {}
      }
      var gov = safeRead(w, 'seaLodGovernor');
      if (entry.govBudget !== undefined && gov && typeof gov === 'object' && !Object.isFrozen(gov)) {
        try {
          gov.SCENE_DRAW_CALL_BUDGET = entry.govBudget;
        } catch (_) {}
      }
      if (savedMap) savedMap.delete(w);
      if (savedFallback && savedFallback.world === w) savedFallback = null;
    }
  });

  return Object.freeze({
    LIDO_RAILING_ANCHOR_ITM: LIDO_RAILING_ANCHOR_ITM,
    UNIFIED_STUDIO_BUDGETS: UNIFIED_STUDIO_BUDGETS,
    ADAPTER_SPEC: ADAPTER_SPEC,
    patchLidoRailingAndGovernor: patchLidoRailingAndGovernor
  });
});
