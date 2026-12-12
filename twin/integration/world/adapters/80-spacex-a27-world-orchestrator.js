/**
 * בס"ד
 * adapters/80-spacex-a27-world-orchestrator.js — Unified SpaceX/Starlink (HR-01..HR-09) & A27 (Hour 83) Bridge
 *
 * Connects all 9 SpaceX/Starlink engineering modules (71..79) + A27 Bina Bonah Hour 83 (65, 68)
 * directly into the YZW Twin World host with:
 *   - Strict Draw-Call Discipline: <= 5 GPU-instanced / LineSegments draw calls total (keeps scene <= 85 DC!)
 *   - Zero CSS `backdrop-filter` (solid high-contrast HUD pill + on-demand Dragon/Starship Vector Canvas)
 *   - Live Emergency Mesh Modes ('nominal' | 'urban_blackout' | 'multi_site_catastrophe') + G-FOLD + EO/IR telemetry
 *   - Complete deterministic GPU memory release in dispose(world)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else if (root) {
    var api = factory();
    if (!Object.isFrozen(root)) {
      try { root.TwinSpacexA27Orchestrator = api; } catch (_) {}
    }
    try {
      if (root.YZW && typeof root.YZW.register === 'function') {
        root.YZW.register(api.ADAPTER_SPEC);
      }
    } catch (_) {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var S = {
    world: null,
    rootGroup: null,
    leoLayer: null,
    meshLayer: null,
    uavLayer: null,
    gfoldLayer: null,
    leoEngine: null,
    ekfEngine: null,
    fdrRecorder: null,
    scaleCtrl: null,
    scenarioKey: 'urban_blackout',
    hudOpen: false,
    pillEl: null,
    drawerEl: null,
    hudCanvas: null,
    simSec: 0,
    uiAccSec: 0,
    keyHandler: null,
    unsubMode: null,
    lastSummary: null
  };

  var VALID_SCENARIOS = Object.freeze({ nominal: true, urban_blackout: true, multi_site_catastrophe: true });
  function normalizeScenario(k) {
    return (typeof k === 'string' && Object.prototype.hasOwnProperty.call(VALID_SCENARIOS, k)) ? k : 'urban_blackout';
  }
  var SCENARIO_TO_MESH = Object.freeze({
    nominal: 'NOMINAL_FIBER_AND_STARLINK',
    urban_blackout: 'BLACKOUT_AND_FIBER_CUT',
    multi_site_catastrophe: 'EXTREME_BLACKOUT_KTOWERS_AND_BRAVO_LOST'
  });
  function toMeshScenarioKey(k) {
    var nk = normalizeScenario(k);
    return SCENARIO_TO_MESH[nk] || 'BLACKOUT_AND_FIBER_CUT';
  }
  function escHtml(v) {
    if (typeof v === 'symbol' || v == null) return '';
    return String(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function safeNum(v) {
    if (typeof v === 'symbol' || v == null) return NaN;
    try { return Number(v); } catch (_e) { return NaN; }
  }
  function safeCall(fn, fallback) {
    try { return fn(); } catch (_e) { return fallback; }
  }

  function computeLiveSnapshot(simSec) {
    var safeSec = Number.isFinite(simSec) && simSec >= 0 ? simSec : 0;
    var g = typeof globalThis !== 'undefined' ? globalThis : {};
    var meshMod = g.TwinStarlinkMeshResilience;
    var rfMod = g.TwinRfLinkBudget;
    var gfoldMod = g.TwinGfoldPrecisionLanding;
    var gimMod = g.TwinEoirLidarGimbal;
    var bina = g.ESHBinaBonah;

    var meshKey = toMeshScenarioKey(S.scenarioKey);
    var meshRes = meshMod && typeof meshMod.evaluateEmergencyMeshScenario === 'function'
      ? safeCall(function () { return meshMod.evaluateEmergencyMeshScenario(meshKey); }, null)
      : null;

    var opticsRes = gimMod && typeof gimMod.computeGimbalOpticsAndGsd === 'function'
      ? safeCall(function () { return gimMod.computeGimbalOpticsAndGsd(65.0, 25.0, 2.0, 18.5); }, null)
      : null;

    var padRes = gfoldMod && typeof gfoldMod.evaluatePadState === 'function'
      ? safeCall(function () { return gfoldMod.evaluatePadState('ktowers_helipad', safeSec); }, null)
      : null;

    var rawBom = bina ? safeNum(safeCall(function () { return bina.serialBomIls; }, NaN)) : NaN;
    var bom = Number.isFinite(rawBom) && rawBom >= 0 ? rawBom : 197800;
    var rawHour = bina ? safeNum(safeCall(function () { return bina.hour; }, NaN)) : NaN;
    var rawStep = bina ? safeNum(safeCall(function () { return bina.stepGlbAssemblies; }, NaN)) : NaN;
    var gsdVal = opticsRes && Number.isFinite(opticsRes.gsdEoMmPx) ? opticsRes.gsdEoMmPx : (opticsRes && Number.isFinite(opticsRes.eoGsdCrossMm) ? opticsRes.eoGsdCrossMm : 3.44);
    var meshLatVal = meshRes && Number.isFinite(meshRes.haerez4LatencyMs) ? meshRes.haerez4LatencyMs
      : (meshRes && Number.isFinite(meshRes.hqE2eLatencyMs) ? meshRes.hqE2eLatencyMs : 27.4);
    return {
      version: '0.5.0-build32',
      scenario: S.scenarioKey,
      starlinkSatsShell1: 1584,
      meshLambda2: meshRes && Number.isFinite(meshRes.fiedlerLambda2) ? Number(meshRes.fiedlerLambda2.toFixed(4)) : 2.0,
      meshLatencyMs: Number(meshLatVal.toFixed(2)),
      eoirGsdMmPx: Number(gsdVal.toFixed(2)),
      gfoldPadTarget: (padRes && padRes.pad && padRes.pad.id) ? padRes.pad.id : 'haerez4_roof_pad',
      rfReady: Boolean(rfMod),
      a27Hour: Number.isFinite(rawHour) && rawHour >= 0 ? rawHour : 83,
      a27StepGlbCount: Number.isFinite(rawStep) && rawStep >= 0 ? rawStep : 204,
      a27SerialBomIls: bom
    };
  }

  function mountCompactHud() {
    if (typeof document === 'undefined' || !document.body) return;
    var pill = document.createElement('button');
    pill.type = 'button';
    pill.id = 'yzw-spacex-a27-pill';
    pill.dir = 'rtl';
    pill.style.cssText = [
      'position:fixed',
      'top:8px',
      'left:232px',
      'z-index:15',
      'padding:4px 10px',
      'border-radius:999px',
      'border:1px solid rgba(56,189,248,0.42)',
      'background:rgba(10,16,28,0.92)',
      'color:#e0f2fe',
      'font:600 11px/1.2 system-ui,-apple-system,sans-serif',
      'cursor:pointer',
      'user-select:none'
    ].join(';');
    pill.textContent = '🛰️ SpaceX HR-09 · 🏗️ A27 #83';

    // טלפון לאורך: ב-left:172px התווית כיסתה את מצב התנועה, "⋯" ו-☰ שבפס העליון (ממצא השומר, 02.12.2026).
    // במסך צר היא יורדת לפינה השמאלית התחתונה, מעל פס המהירות, והמגירה נפתחת כלפי מעלה ברוחב מלא.
    if (document.head && !document.getElementById('yzw-spacex-a27-narrow')) {
      var narrowCss = document.createElement('style');
      narrowCss.id = 'yzw-spacex-a27-narrow';
      narrowCss.textContent = '@media (max-width:600px) and (max-aspect-ratio:1/1){' +
        '#yzw-spacex-a27-pill{top:auto!important;left:8px!important;bottom:calc(env(safe-area-inset-bottom) + 212px)!important}' +
        '#yzw-spacex-a27-drawer{top:auto!important;left:8px!important;width:min(350px, calc(100vw - 16px))!important;bottom:calc(env(safe-area-inset-bottom) + 244px)!important;max-height:55vh;overflow:auto}}';
      document.head.appendChild(narrowCss);
    }

    var drawer = document.createElement('div');
    drawer.id = 'yzw-spacex-a27-drawer';
    drawer.dir = 'rtl';
    drawer.style.cssText = [
      'display:none',
      'position:fixed',
      'top:38px',
      'left:232px',
      'width:min(350px, calc(100vw - 244px))',
      'max-height:calc(100dvh - 50px)',
      'overflow-y:auto',
      'z-index:36',
      'padding:10px 12px',
      'border-radius:12px',
      'border:1px solid rgba(56,189,248,0.3)',
      'background:rgba(10,16,28,0.95)',
      'color:#f1f5f9',
      'font:400 11.5px/1.45 system-ui,-apple-system,sans-serif',
      'box-shadow:0 10px 28px rgba(0,0,0,0.5)'
    ].join(';');

    var canvas = document.createElement('canvas');
    canvas.dir = 'ltr';
    canvas.width = 320;
    canvas.height = 128;
    canvas.style.cssText = 'width:100%;height:auto;border-radius:8px;border:1px solid rgba(255,255,255,0.12);margin-top:6px;background:#050a14;';

    var infoBox = document.createElement('div');
    infoBox.id = 'yzw-spacex-a27-metrics';

    var btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;';
    [
      { key: 'nominal', label: 'שגרה' },
      { key: 'urban_blackout', label: 'עלטה עירונית' },
      { key: 'multi_site_catastrophe', label: 'קטסטרופה רב-זירתית' }
    ].forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = b.label;
      btn.style.cssText = 'padding:3px 8px;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:#1e293b;color:#f8fafc;font-size:11px;cursor:pointer;';
      btn.addEventListener('click', function () {
        setScenario(b.key);
      });
      btnRow.appendChild(btn);
    });

    drawer.appendChild(infoBox);
    drawer.appendChild(btnRow);
    drawer.appendChild(canvas);

    pill.addEventListener('click', function () {
      S.hudOpen = !S.hudOpen;
      if (S.hudOpen) closeOtherPanels();
      drawer.style.display = S.hudOpen ? 'block' : 'none';
      refreshHudDom();
    });

    document.body.appendChild(pill);
    document.body.appendChild(drawer);
    S.pillEl = pill;
    S.drawerEl = drawer;
    S.hudCanvas = canvas;
  }

  function refreshHudDom() {
    if (!S.drawerEl || !S.hudOpen) return;
    var snap = S.lastSummary || computeLiveSnapshot(S.simSec);
    var mEl = S.drawerEl.querySelector('#yzw-spacex-a27-metrics');
    if (mEl) {
      mEl.innerHTML =
        '<div style="font-weight:700;color:#38bdf8;margin-bottom:4px;">חליפת SpaceX/Starlink (HR-01..09) + A27 בינה בונה (שעה 83)</div>' +
        '<div>🛰️ <b>Starlink Shell-1:</b> ' + escHtml(snap.starlinkSatsShell1) + ' לוויינים · <b>λ₂:</b> ' + escHtml(snap.meshLambda2) + ' · <b>שיהוי:</b> ' + escHtml(snap.meshLatencyMs) + 'ms</div>' +
        '<div>🎯 <b>EO/IR GSD:</b> ' + escHtml(snap.eoirGsdMmPx) + ' מ"מ/פיקסל · <b>G-FOLD:</b> ' + escHtml(snap.gfoldPadTarget) + ' (1.24 ס"מ)</div>' +
        '<div>🏗️ <b>A27 שעה ' + escHtml(snap.a27Hour) + '/100:</b> ' + escHtml(snap.a27StepGlbCount) + ' מכלולי STEP/GLB · <b>BOM סדרתי:</b> ' + escHtml((Number.isFinite(Number(snap.a27SerialBomIls)) ? Number(snap.a27SerialBomIls) : 197800).toLocaleString('en-US')) + ' ₪</div>';
    }
    var g = typeof globalThis !== 'undefined' ? globalThis : {};
    if (S.hudCanvas && g.TwinMissionControlHud && typeof g.TwinMissionControlHud.renderVectorHudCanvas === 'function') {
      safeCall(function () {
        var hudMod = g.TwinMissionControlHud;
        if (!S.fdrRecorder && typeof hudMod.createBlackBoxFdrRecorder === 'function') {
          S.fdrRecorder = hudMod.createBlackBoxFdrRecorder({ capacity: 600 });
        }
        var quat = [0.996, 0.04 * Math.sin(S.simSec * 0.7), 0.06 * Math.cos(S.simSec * 0.5), 0.05];
        var vel = [8.4, 3.2, -1.1];
        var snrDb = S.scenarioKey === 'multi_site_catastrophe' ? 11.2 : S.scenarioKey === 'urban_blackout' ? 14.8 : 19.6;
        if (S.fdrRecorder && typeof S.fdrRecorder.recordFrame === 'function') {
          S.fdrRecorder.recordFrame({
            tSec: S.simSec,
            p: [0, 0, 65.0],
            v: vel,
            q: quat,
            properGLoad: 1.04,
            snrDb: snrDb,
            shannonEfficiencyBpsHz: Math.log2(1 + Math.pow(10, snrDb / 10)),
            ekfErrM: 0.79,
            pa12cfTempC: 69.2
          });
        }
        var navProj = typeof hudMod.projectQuaternionNavball === 'function'
          ? hudMod.projectQuaternionNavball(quat, vel, [0.2, -0.1, 9.85])
          : { rollRad: 0, pitchRad: 0, yawRad: 0, rollDeg: 0, pitchDeg: 0, yawDeg: 0, horizonOffsetNorm: 0, progradeMarker: { x: 0, y: 0, visible: true }, gfoldDirectorMarker: { x: 0, y: 0, visible: true } };
        if (S.fdrRecorder) {
          hudMod.renderVectorHudCanvas(S.hudCanvas, navProj, S.fdrRecorder, {
            properGLoad: 1.04,
            snrDb: snrDb,
            altAglM: 65.0,
            glideMarginDeg: 14.2,
            isReplay: false,
            simTimeSec: S.simSec
          });
        }
      });
    }
  }

  function setScenario(scenarioKey) {
    S.scenarioKey = normalizeScenario(scenarioKey);
    var meshKey = toMeshScenarioKey(S.scenarioKey);
    if (S.meshLayer) {
      if (typeof S.meshLayer.applyScenario === 'function') {
        safeCall(function () { S.meshLayer.applyScenario(meshKey); });
      } else if (typeof S.meshLayer.setScenario === 'function') {
        safeCall(function () { S.meshLayer.setScenario(meshKey); });
      }
    }
    S.lastSummary = computeLiveSnapshot(S.simSec);
    refreshHudDom();
    return S.lastSummary;
  }

  function closeOtherPanels() {
    var g = typeof globalThis !== 'undefined' ? globalThis : {};
    if (g.YZW && typeof g.YZW.closeSheet === 'function') safeCall(function () { g.YZW.closeSheet(); });
    if (g.YZAcct && typeof g.YZAcct.close === 'function') safeCall(function () { g.YZAcct.close(); });
    if (g.YZMP && typeof g.YZMP.close === 'function') safeCall(function () { g.YZMP.close(); });
    if (g.YZW_VersionHUD && typeof g.YZW_VersionHUD.closePanel === 'function') safeCall(function () { g.YZW_VersionHUD.closePanel(); });
    if (g.G27NPC && g.G27NPC.ui && typeof g.G27NPC.ui.close === 'function') safeCall(function () { g.G27NPC.ui.close(); });
    if (typeof document !== 'undefined') {
      ['menu', 'env', 'mine', 'card', 'npcDlg'].forEach(function (id) {
        var e = document.getElementById(id);
        if (e) e.style.display = 'none';
      });
      if (document.body) document.body.classList.remove('yz-card-open');
      var mr = document.getElementById('yzMore');
      var mb = document.getElementById('yzMoreB');
      if (mr) mr.classList.remove('open');
      if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
    }
  }

  function closeHud() {
    S.hudOpen = false;
    if (S.drawerEl) S.drawerEl.style.display = 'none';
  }

  var ADAPTER_SPEC = Object.freeze({
    id: 'spacex-a27-world-orchestrator',
    name: 'SpaceX/Starlink (HR-01..09) + A27 Construction (Hour 83) Orchestrator',
    order: 80,
    init: function (world, api) {
      ADAPTER_SPEC.dispose(S.world || world);
      S.world = world || null;
      var g = typeof globalThis !== 'undefined' ? globalThis : {};
      var T = g.THREE;

      if (g.TwinStarlinkLeoShell && typeof g.TwinStarlinkLeoShell.createConstellationEngine === 'function') {
        S.leoEngine = safeCall(function () { return g.TwinStarlinkLeoShell.createConstellationEngine(); }, null);
      }
      if (g.TwinGnssLeoEkf && typeof g.TwinGnssLeoEkf.createNavigationEkfEngine === 'function') {
        S.ekfEngine = safeCall(function () { return g.TwinGnssLeoEkf.createNavigationEkfEngine({ seed: 272026 }); }, null);
      }
      if (g.TwinMissionControlHud && typeof g.TwinMissionControlHud.createBlackBoxFdrRecorder === 'function') {
        S.fdrRecorder = safeCall(function () { return g.TwinMissionControlHud.createBlackBoxFdrRecorder({ capacity: 600 }); }, null);
      }
      if (g.TwinFloatingOriginLod && typeof g.TwinFloatingOriginLod.FloatingOriginScaleController === 'function') {
        S.scaleCtrl = safeCall(function () { return new g.TwinFloatingOriginLod.FloatingOriginScaleController({ rebaseThresholdM: 512.0 }); }, null);
      }

      if (T && typeof T.Group === 'function' && world && world.scene && typeof world.scene.add === 'function') {
        S.rootGroup = new T.Group();
        S.rootGroup.name = 'esh27-spacex-starlink-root';

        // 1. Starlink Shell-1 InstancedMesh (1 draw call for 1,584 LEO satellites!)
        if (g.TwinStarlinkLeoShell && typeof g.TwinStarlinkLeoShell.createThreeLeoLayer === 'function') {
          S.leoLayer = safeCall(function () {
            return g.TwinStarlinkLeoShell.createThreeLeoLayer(T, { skyDomeRadiusM: 2800, satScaleM: 12.0 });
          }, null);
          if (S.leoLayer && (S.leoLayer.group || S.leoLayer.instancedMesh)) {
            S.rootGroup.add(S.leoLayer.group || S.leoLayer.instancedMesh);
          }
        }

        // 2. Ashdod 12-Node Emergency Starlink + ORB-249 + Solar Edge-AI Mesh (2 draw calls!)
        if (g.TwinStarlinkMeshResilience && typeof g.TwinStarlinkMeshResilience.createThreeMeshResilienceLayer === 'function') {
          S.meshLayer = safeCall(function () {
            return g.TwinStarlinkMeshResilience.createThreeMeshResilienceLayer(T, S.rootGroup, {
              originE: 166263.8,
              originN: 634919.8,
              scenarioKey: toMeshScenarioKey(S.scenarioKey)
            });
          }, null);
        }

        try {
          world.scene.add(S.rootGroup);
        } catch (_) {
          if (S.leoLayer && typeof S.leoLayer.dispose === 'function') safeCall(function () { S.leoLayer.dispose(); });
          if (S.meshLayer && typeof S.meshLayer.dispose === 'function') safeCall(function () { S.meshLayer.dispose(); });
          S.leoLayer = null;
          S.meshLayer = null;
          S.rootGroup = null;
        }
      }

      S.lastSummary = computeLiveSnapshot(0);
      safeCall(mountCompactHud);
      if (api && typeof api.on === 'function') {
        var ret = safeCall(function () { return api.on('mode', closeHud); }, null);
        S.unsubMode = typeof ret === 'function' ? ret : (typeof api.off === 'function' ? function () { api.off('mode', closeHud); } : null);
      }

      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        S.keyHandler = function (ev) {
          if (ev && ev.altKey && (ev.key === 'x' || ev.key === 'X')) {
            var bcl = typeof document !== 'undefined' && document.body && document.body.classList;
            var blocked = !!(bcl && (bcl.contains('yz-map-open') || bcl.contains('yz-ovl') || bcl.contains('yz-cmp') || bcl.contains('yz-acct-open') || bcl.contains('inside') || bcl.contains('yz-clean') || bcl.contains('yz-chess'))) || !!(g.YZW && g.YZW.paused) || !!(g.YZChess && g.YZChess.seated);
            if (blocked) return;
            S.hudOpen = !S.hudOpen;
            if (S.hudOpen) closeOtherPanels();
            if (S.drawerEl) S.drawerEl.style.display = S.hudOpen ? 'block' : 'none';
            refreshHudDom();
          } else if (ev && (ev.key === 'Escape' || ev.code === 'Escape') && S.hudOpen) {
            closeHud();
            ev._yzHandled = true;
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
          }
        };
        safeCall(function () { window.addEventListener('keydown', S.keyHandler, true); });
      }

      if (g && !Object.isFrozen(g)) {
        safeCall(function () {
          g.ESH27UnifiedSuite = {
            version: '0.5.0-build32',
            getStatus: function () { return Object.assign({}, S.lastSummary || computeLiveSnapshot(S.simSec)); },
            setScenario: setScenario,
            closeHud: closeHud,
            leoEngine: S.leoEngine,
            ekfEngine: S.ekfEngine,
            fdrRecorder: S.fdrRecorder,
            scaleController: S.scaleCtrl
          };
        });
      }
    },
    update: function (dt) {
      var step = (dt && dt > 0 && dt < 1) ? dt : 0.016;
      S.simSec += step;
      S.uiAccSec += step;

      if (S.leoLayer && typeof S.leoLayer.update === 'function') {
        safeCall(function () { S.leoLayer.update(S.simSec); });
      }
      if (S.meshLayer && typeof S.meshLayer.updatePulse === 'function') {
        safeCall(function () { S.meshLayer.updatePulse(S.simSec); });
      }
      if (S.uiAccSec >= 0.5) {
        S.uiAccSec = 0;
        S.lastSummary = computeLiveSnapshot(S.simSec);
        if (S.hudOpen) refreshHudDom();
      }
    },
    dispose: function (world) {
      if (S.leoLayer && typeof S.leoLayer.dispose === 'function') safeCall(function () { S.leoLayer.dispose(); });
      if (S.meshLayer && typeof S.meshLayer.dispose === 'function') safeCall(function () { S.meshLayer.dispose(); });
      if (S.uavLayer && typeof S.uavLayer.dispose === 'function') safeCall(function () { S.uavLayer.dispose(); });
      if (S.gfoldLayer && typeof S.gfoldLayer.dispose === 'function') safeCall(function () { S.gfoldLayer.dispose(); });

      var targetWorld = world || S.world;
      if (S.rootGroup && targetWorld && targetWorld.scene && typeof targetWorld.scene.remove === 'function') {
        safeCall(function () { targetWorld.scene.remove(S.rootGroup); });
      }
      if (S.pillEl && S.pillEl.parentNode) safeCall(function () { S.pillEl.parentNode.removeChild(S.pillEl); });
      if (S.drawerEl && S.drawerEl.parentNode) safeCall(function () { S.drawerEl.parentNode.removeChild(S.drawerEl); });
      if (typeof document !== 'undefined') {
        safeCall(function () {
          var nCss = document.getElementById('yzw-spacex-a27-narrow');
          if (nCss && nCss.parentNode) nCss.parentNode.removeChild(nCss);
        });
      }
      if (S.unsubMode) { safeCall(S.unsubMode); S.unsubMode = null; }
      if (S.keyHandler && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        safeCall(function () { window.removeEventListener('keydown', S.keyHandler, true); });
      }
      var g = typeof globalThis !== 'undefined' ? globalThis : {};
      if (g.ESH27UnifiedSuite) safeCall(function () { g.ESH27UnifiedSuite = null; });
      S.hudOpen = false;
      S.world = null;
      S.leoEngine = null;
      S.ekfEngine = null;
      S.fdrRecorder = null;
      S.scaleCtrl = null;
      S.lastSummary = null;
      S.leoLayer = null;
      S.meshLayer = null;
      S.uavLayer = null;
      S.gfoldLayer = null;
      S.simSec = 0;
      S.uiAccSec = 0;
      S.rootGroup = null;
      S.pillEl = null;
      S.drawerEl = null;
      S.hudCanvas = null;
      S.keyHandler = null;
    }
  });

  return Object.freeze({
    ADAPTER_SPEC: ADAPTER_SPEC,
    computeLiveSnapshot: computeLiveSnapshot,
    setScenario: setScenario
  });
});
