/* מחלקת הדמויות · bridge-game.js — חיבור למשחק הקיים (twin/game) בלי לשנות את קבצי המשחק.
   שילוב (צוות המשחק מחליט): אחרי <script src="js/game.js"> להוסיף:
     <script src="../npc/js/life.js"></script><script src="../npc/js/dialogue.js"></script>
     <script src="../npc/js/crowd.js"></script><script src="../npc/js/npc.js"></script><script src="../npc/js/bridge-game.js"></script>
   הגשר: מחכה ל-G27.S.started, יוצר את האנשים סביב השחקן, מעדכן בכל פריים (requestAnimationFrame משלו, אחרי הציור של המשחק לא נדרש – הסצנה משותפת),
   ותופס הקשות על דמויות לפני שהמשחק מפרש אותן כהקשה על בניין. */
(function () {
'use strict';
const NPC_BASE = (document.currentScript && document.currentScript.src.replace(/js\/bridge-game\.js.*$/, '')) || '../npc/';
let bootTimer = 0, rafId = 0, disposed = false;
function cleanup() {
  disposed = true;
  if (bootTimer) { clearTimeout(bootTimer); bootTimer = 0; }
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
}
window.addEventListener('pagehide', cleanup);
async function boot() {
  if (disposed) return;
  const G = window.G27, W = window.W27;
  if (!G || !G.S || !G.S.started || !W || !W.ready || (W.pending && W.pending() > 0)) { bootTimer = setTimeout(boot, 500); return; }
  const S = G.S;
  const posOf = () => {
    if (S.mode === 'car' && S.car) return { x: S.car.x || 0, z: S.car.z || 0, vx: Math.sin(S.car.h || 0) * (S.car.v || 0), vz: Math.cos(S.car.h || 0) * (S.car.v || 0), speed: Math.abs(S.car.v || 0) };
    if (S.mode === 'heli' && S.heli) return { x: S.heli.x || 0, z: S.heli.z || 0, vx: 0, vz: 0, speed: Math.abs(S.heli.v || 0) };
    const p0 = S.p || { x: 0, z: 0 };
    return { x: p0.x || 0, z: p0.z || 0, vx: 0, vz: 0, speed: S.speed || 0 };
  };
  const npc = await NPC.create({ scene: G.scene, camera: G.camera, renderer: G.renderer, W, assets: 'assets/', vendor: 'vendor/', data: NPC_BASE + 'data/dialogues.json',
    player: () => Object.assign(posOf(), { mode: S.mode === 'car' ? 'car' : S.mode === 'foot' ? 'foot' : 'air' }),
    clock: () => new Date(), weather: () => ({ rain: (window.SIM && SIM.weather.rain) || 0 }) });
  if (disposed || !npc) { if (npc && npc.dispose) npc.dispose(); return; }
  const p = posOf(); npc.spawnAround(p.x, p.z); npc.warmup(30, 5);
  window.G27NPC = npc;
  // הקשה על דמות קודמת להקשה על בניין
  const cv = G.renderer.domElement; let down = null;
  const onPD = e => { down = { x: e.clientX, y: e.clientY }; };
  const onPC = () => { down = null; };
  const onPU = e => {
    const d0 = down; down = null;
    if (!d0 || S.inside || document.body.classList.contains('yz-chess') || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8) return;
    if (npc.tap(e.clientX, e.clientY)) { e.stopImmediatePropagation(); e.preventDefault(); }
  };
  cv.addEventListener('pointerdown', onPD, true);
  cv.addEventListener('pointercancel', onPC, true);
  cv.addEventListener('pointerup', onPU, true);
  window.addEventListener('pagehide', () => {
    cv.removeEventListener('pointerdown', onPD, true);
    cv.removeEventListener('pointercancel', onPC, true);
    cv.removeEventListener('pointerup', onPU, true);
    if (npc && npc.dispose) npc.dispose();
  });
  let last = performance.now();
  (function tick(now) { if (disposed) return; rafId = requestAnimationFrame(tick); const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; if (!S.inside) npc.update(dt); })(last);
}
boot();
})();
