/* מחלקת הדמויות · bridge-game.js — חיבור למשחק הקיים (twin/game) בלי לשנות את קבצי המשחק.
   שילוב (צוות המשחק מחליט): אחרי <script src="js/game.js"> להוסיף:
     <script src="../npc/js/life.js"></script><script src="../npc/js/dialogue.js"></script>
     <script src="../npc/js/crowd.js"></script><script src="../npc/js/npc.js"></script><script src="../npc/js/bridge-game.js"></script>
   הגשר: מחכה ל-G27.S.started, יוצר את האנשים סביב השחקן, מעדכן בכל פריים (requestAnimationFrame משלו, אחרי הציור של המשחק לא נדרש – הסצנה משותפת),
   ותופס הקשות על דמויות לפני שהמשחק מפרש אותן כהקשה על בניין. */
(function () {
'use strict';
if (typeof window === 'undefined' || typeof document === 'undefined') return;
const NPC_BASE = (document.currentScript && typeof document.currentScript.src === 'string' && document.currentScript.src.replace(/js\/bridge-game\.js.*$/, '')) || '../npc/';
let bootTimer = 0, rafId = 0, disposed = false, activeNpc = null, detachCv = null;
function cleanup() {
  disposed = true;
  if (bootTimer) { clearTimeout(bootTimer); bootTimer = 0; }
  if (rafId && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(rafId); rafId = 0; }
  if (detachCv) { try { detachCv(); } catch {} detachCv = null; }
  const npc = activeNpc; activeNpc = null;
  if (npc && typeof npc.dispose === 'function') { try { npc.dispose(); } catch {} }
  try { if (window.G27NPC === npc) delete window.G27NPC; } catch { try { window.G27NPC = null; } catch {} }
  try { if (typeof window.removeEventListener === 'function') window.removeEventListener('pagehide', cleanup); } catch {}
}
if (typeof window.addEventListener === 'function') window.addEventListener('pagehide', cleanup);
async function boot() {
  if (disposed) return;
  const G = window.G27, W = window.W27, N = window.NPC;
  if (!G || !G.S || !G.S.started || !W || !W.ready || (W.pending && W.pending() > 0) || !N || typeof N.create !== 'function') {
    bootTimer = setTimeout(boot, 500); return;
  }
  const S = G.S;
  const posOf = () => {
    if (S.mode === 'car' && S.car) return { x: S.car.x || 0, z: S.car.z || 0, vx: Math.sin(S.car.h || 0) * (S.car.v || 0), vz: Math.cos(S.car.h || 0) * (S.car.v || 0), speed: Math.abs(S.car.v || 0) };
    if (S.mode === 'heli' && S.heli) return { x: S.heli.x || 0, z: S.heli.z || 0, vx: 0, vz: 0, speed: Math.abs(S.heli.v || 0) };
    const p0 = S.p || { x: 0, z: 0 };
    return { x: p0.x || 0, z: p0.z || 0, vx: 0, vz: 0, speed: S.speed || 0 };
  };
  let npc = null;
  try {
    npc = await N.create({ scene: G.scene, camera: G.camera, renderer: G.renderer, W, assets: 'assets/', vendor: 'vendor/', data: NPC_BASE + 'data/dialogues.json',
      player: () => Object.assign(posOf(), { mode: S.mode === 'car' ? 'car' : S.mode === 'foot' ? 'foot' : 'air' }),
      clock: () => new Date(), weather: () => ({ rain: (window.SIM && window.SIM.weather && window.SIM.weather.rain) || 0 }) });
  } catch (e) { console.warn('[bridge-game] NPC.create failed', e); return; }
  if (disposed || !npc) { if (npc && typeof npc.dispose === 'function') { try { npc.dispose(); } catch {} } return; }
  activeNpc = npc;
  const p = posOf();
  try { if (typeof npc.spawnAround === 'function') npc.spawnAround(p.x, p.z); } catch {}
  try { if (typeof npc.warmup === 'function') npc.warmup(30, 5); } catch {}
  try { window.G27NPC = npc; } catch {}
  // הקשה על דמות קודמת להקשה על בניין
  const cv = G.renderer && G.renderer.domElement;
  if (cv && typeof cv.addEventListener === 'function') {
    let down = null;
    const onPD = e => { if (e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) down = { x: e.clientX, y: e.clientY }; };
    const onPC = () => { down = null; };
    const onPU = e => {
      const d0 = down; down = null;
      if (!e || !d0 || S.inside || (document.body && document.body.classList && document.body.classList.contains('yz-chess')) ||
          !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY) || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8) return;
      if (typeof npc.tap === 'function' && npc.tap(e.clientX, e.clientY)) {
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
        if (typeof e.preventDefault === 'function') e.preventDefault();
      }
    };
    cv.addEventListener('pointerdown', onPD, true);
    cv.addEventListener('pointercancel', onPC, true);
    cv.addEventListener('pointerup', onPU, true);
    detachCv = () => {
      if (typeof cv.removeEventListener === 'function') {
        cv.removeEventListener('pointerdown', onPD, true);
        cv.removeEventListener('pointercancel', onPC, true);
        cv.removeEventListener('pointerup', onPU, true);
      }
    };
  }
  let last = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (typeof requestAnimationFrame === 'function') {
    (function tick(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);
      const dt = Math.max(0, Math.min(0.05, ((Number.isFinite(now) ? now : last) - last) / 1000));
      last = Number.isFinite(now) ? now : last;
      if (!S.inside && typeof npc.update === 'function') { try { npc.update(dt); } catch {} }
    })(last);
  }
}
boot();
})();
