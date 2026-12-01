"""בונה דף צפייה בענן נקודות משחזור (לפרסום כ-Artifact פרטי): python3 make_viewer.py RUN_DIR OUT_DIR "שם המקום"
קורא RUN_DIR/points.npz, cameras.json, summary.json → כותב OUT_DIR/index.html + OUT_DIR/cloud.json.
הענן מיושר כך ש"למעלה" = ממוצע כיוון ה"למעלה" של המצלמות (משוער), ממורכז ומנורמל. בלי קנה מידה ובלי ייחוס – כך גם כתוב בדף."""
import sys, os, json, base64
import numpy as np


def build(run, out, name):
    os.makedirs(out, exist_ok=True)
    S = json.load(open(os.path.join(run, "summary.json")))
    z = np.load(os.path.join(run, "points.npz")); xyz = z["xyz"].astype(np.float64); rgb = z["rgb"].astype(np.uint8)
    cams = json.load(open(os.path.join(run, "cameras.json"))) if os.path.exists(os.path.join(run, "cameras.json")) else []
    C = np.array([c["C"] for c in cams], dtype=np.float64) if cams else np.zeros((0, 3))
    # "למעלה": במצלמת COLMAP ציר y פונה מטה, לכן למעלה בעולם ≈ ממוצע של R^T·(0,-1,0)
    up = np.array([0.0, 1.0, 0.0])
    if cams:
        u = np.mean([np.array(c["R"]).T @ np.array([0.0, -1.0, 0.0]) for c in cams], axis=0)
        if np.linalg.norm(u) > 1e-6: up = u / np.linalg.norm(u)
    a = np.cross(up, [0.0, 1.0, 0.0]); s = np.linalg.norm(a); c = float(up @ [0.0, 1.0, 0.0])
    if s < 1e-8: Rm = np.eye(3) if c > 0 else np.diag([1.0, -1.0, -1.0])
    else:
        k = a / s; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); Rm = np.eye(3) + s * K + (1 - c) * (K @ K)
    xyz = xyz @ Rm.T; C = C @ Rm.T if len(C) else C
    ctr = np.median(xyz, axis=0); r = np.linalg.norm(xyz - ctr, axis=1); r90 = float(np.percentile(r, 90)) or 1.0
    keep = r <= 3 * r90; dropped = int((~keep).sum()); xyz, rgb = xyz[keep], rgb[keep]
    q = lambda p: np.clip(np.round((p - ctr) / (3 * r90) * 32767), -32767, 32767).astype("<i2")
    data = {"n": int(len(xyz)), "xyz": base64.b64encode(q(xyz).tobytes()).decode(), "rgb": base64.b64encode(rgb.tobytes()).decode(),
            "nc": int(len(C)), "cams": base64.b64encode(q(C).tobytes()).decode() if len(C) else ""}
    json.dump(data, open(os.path.join(out, "cloud.json"), "w"))
    facts = [("תמונות שנרשמו", f'{S.get("sfm_registered", "?")} מתוך {S.get("images_used", "?")}'), ("נקודות תלת־ממד", f'{S.get("sfm_points3d", 0):,}'),
             ("שגיאת הטלה ממוצעת", f'{S.get("sfm_reproj_err_px", "?")} פיקסל'), ("זמן ריצה בקגל", f'{round(S.get("wall_s", 0) / 60, 1)} דקות')]
    if dropped: facts.append(("נקודות רחוקות שלא מוצגות", f"{dropped:,}"))
    rows = "".join(f"<div class=\"fact\"><dt>{k}</dt><dd>{v}</dd></div>" for k, v in facts)
    html = TEMPLATE.replace("{{NAME}}", name).replace("{{FACTS}}", rows)
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(html)
    print("viewer:", os.path.join(out, "index.html"), "| points", data["n"], "| cams", data["nc"], "| cloud.json", round(os.path.getsize(os.path.join(out, "cloud.json")) / 1e6, 2), "MB")


TEMPLATE = r"""<title>ענן נקודות · {{NAME}}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
/* פריסה: כותרת קצרה, חלון תלת-ממד אחד גדול, מתחתיו שורת מדידות ושורת "מה עוד לא ידוע". */
:root { --bg:#f3f5f4; --panel:#ffffff; --fg:#17211d; --muted:#5d6b65; --line:#d5dcd8; --accent:#0f6e5c; --warn:#8a5a00; --stage:#0d1512;
  --font:"Heebo","Segoe UI",system-ui,sans-serif; --mono:"IBM Plex Mono",ui-monospace,monospace; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#101614; --panel:#18211e; --fg:#e7eeea; --muted:#9aa9a2; --line:#2a3632; --accent:#56c7ad; --warn:#e0b25a; --stage:#070b0a; color-scheme: dark } }
:root[data-theme="dark"] { --bg:#101614; --panel:#18211e; --fg:#e7eeea; --muted:#9aa9a2; --line:#2a3632; --accent:#56c7ad; --warn:#e0b25a; --stage:#070b0a; color-scheme: dark }
body { background:var(--bg); color:var(--fg); font-family:var(--font); font-size:16px; line-height:1.5; direction:rtl;
  padding-block:20px; padding-left:max(16px, env(safe-area-inset-left, 0px)); padding-right:max(16px, env(safe-area-inset-right, 0px)); }
.wrap { max-width:980px; margin-inline:auto; display:flex; flex-direction:column; gap:16px; }
h1 { font-size:1.5rem; font-weight:700; margin:0; text-wrap:balance; }
.sub { color:var(--muted); margin:0; }
.stage { position:relative; background:var(--stage); border-radius:10px; overflow:hidden; aspect-ratio:4/3; max-width:100%; max-height:72vh; touch-action:none; }
canvas { display:block; width:100%; height:100%; cursor:grab; }
canvas:active { cursor:grabbing; }
.hint { position:absolute; inset:auto 0 10px 0; text-align:center; font-size:.8rem; color:#b9c6c0; pointer-events:none; }
.bar { position:absolute; top:10px; inset-inline-start:10px; display:flex; gap:8px; }
.bar button { font:500 .85rem var(--font); color:#e7eeea; background:rgba(255,255,255,.12); border:1px solid rgba(255,255,255,.25); border-radius:6px; padding:6px 10px; cursor:pointer; }
.bar button[aria-pressed="true"] { background:rgba(86,199,173,.28); border-color:#56c7ad; }
.bar button:focus-visible { outline:2px solid #56c7ad; outline-offset:2px; }
.status { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#b9c6c0; font-size:.95rem; padding:16px; text-align:center; }
dl.facts { display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px 18px; margin:0; background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:14px 16px; }
.fact dt { font-size:.8rem; color:var(--muted); }
.fact dd { margin:0; font-family:var(--mono); font-size:1.05rem; font-variant-numeric:tabular-nums; direction:ltr; text-align:right; }
.unknown { border-inline-start:3px solid var(--warn); padding-inline-start:12px; color:var(--fg); }
.unknown h2 { font-size:1rem; margin:0 0 4px; color:var(--warn); }
.unknown ul { margin:0; padding-inline-start:18px; }
</style>
<div class="wrap">
  <header>
    <h1>{{NAME}}</h1>
    <p class="sub">ענן נקודות משחזור תמונות. כל נקודה היא מקום שנראה בכמה תמונות; הנקודות הכתומות הן המקומות שמהם צולם.</p>
  </header>
  <div class="stage" id="stage">
    <canvas id="gl" aria-label="ענן נקודות תלת־ממדי. גרירה מסובבת, גלגלת או צביטה מקרבות."></canvas>
    <div class="bar"><button id="bCam" type="button" aria-pressed="true">מצלמות</button><button id="bSpin" type="button" aria-pressed="true">סיבוב</button></div>
    <div class="status" id="status">טוען את הענן…</div>
    <div class="hint" id="hint" hidden>גרירה לסיבוב · צביטה או גלגלת לקירוב</div>
  </div>
  <dl class="facts">{{FACTS}}</dl>
  <section class="unknown">
    <h2>מה עוד לא ידוע</h2>
    <ul>
      <li>אין קנה מידה: אי אפשר עדיין למדוד כאן מטרים. הוא יבוא מדף ה-A4 שבתמונות.</li>
      <li>אין מיקום על המפה, והכיוון "למעלה" משוער לפי אחיזת הטלפון.</li>
      <li>זה ענן דליל, לא מודל מלא. משטחים חלקים (קיר לבן, שמיים, זכוכית) כמעט לא מקבלים נקודות.</li>
    </ul>
  </section>
</div>
<script>
(function () {
  var cv = document.getElementById('gl'), st = document.getElementById('status'), hint = document.getElementById('hint');
  var gl = cv.getContext('webgl', { antialias: true });
  if (!gl) { st.textContent = 'הדפדפן הזה לא מציג תלת־ממד (WebGL כבוי).'; return; }
  function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
  var pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec3 c;uniform mat4 m;uniform float s;varying vec3 v;void main(){v=c;gl_Position=m*vec4(p,1.0);gl_PointSize=s/gl_Position.w;}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(v,1.0);}'));
  gl.linkProgram(pr); gl.useProgram(pr);
  var aP = gl.getAttribLocation(pr, 'p'), aC = gl.getAttribLocation(pr, 'c'), uM = gl.getUniformLocation(pr, 'm'), uS = gl.getUniformLocation(pr, 's');
  var sets = [], yaw = 0.6, pitch = 0.35, dist = 1.9, showCam = true, spin = !window.matchMedia('(prefers-reduced-motion: reduce)').matches, dirty = true;
  document.getElementById('bSpin').setAttribute('aria-pressed', String(spin));
  function b64(s, T) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); }
  function mk(pos, col, size) { var bp = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    var bc = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bc); gl.bufferData(gl.ARRAY_BUFFER, col, gl.STATIC_DRAW); return { bp: bp, bc: bc, n: pos.length / 3, size: size }; }
  fetch('cloud.json').then(function (r) { return r.json(); }).then(function (d) {
    var q = b64(d.xyz, Int16Array), pos = new Float32Array(q.length); for (var i = 0; i < q.length; i++) pos[i] = q[i] / 32767;
    var rgb = b64(d.rgb, Uint8Array), col = new Float32Array(rgb.length); for (i = 0; i < rgb.length; i++) col[i] = rgb[i] / 255;
    sets.push(mk(pos, col, 3.2));
    if (d.nc) { var cq = b64(d.cams, Int16Array), cp = new Float32Array(cq.length), cc = new Float32Array(cq.length);
      for (i = 0; i < cq.length; i++) { cp[i] = cq[i] / 32767; cc[i] = [1.0, 0.58, 0.16][i % 3]; } sets.push(mk(cp, cc, 9)); }
    st.hidden = true; hint.hidden = false; dirty = true;
  }).catch(function () { st.textContent = 'הענן לא נטען. נסה לרענן את הדף.'; });
  function mat() { var w = cv.width, h = cv.height, f = 1 / Math.tan(0.4), a = w / h, n = 0.05, fa = 20, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // view = T(0,0,-dist) · Rx(pitch) · Ry(yaw), עמודות
    var v = [cy, sp * sy, -cp * sy, 0, 0, cp, sp, 0, sy, -sp * cy, cp * cy, 0, 0, 0, -dist, 1];
    var p = [f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0], o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) { var s = 0; for (var k = 0; k < 4; k++) s += p[k * 4 + r] * v[c * 4 + k]; o[c * 4 + r] = s; } return o; }
  function draw() {
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; dirty = true; }
    if (spin) { yaw += 0.0025; dirty = true; }
    if (dirty && sets.length) { dirty = false; gl.viewport(0, 0, w, h); gl.clearColor(0.05, 0.08, 0.07, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(uM, false, mat());
      for (var i = 0; i < sets.length; i++) { if (i === 1 && !showCam) continue; var s = sets[i]; gl.uniform1f(uS, s.size * dpr);
        gl.bindBuffer(gl.ARRAY_BUFFER, s.bp); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, s.bc); gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, s.n); } }
    requestAnimationFrame(draw); }
  var pts = {}, pd = 0;
  function stopSpin() { if (spin) { spin = false; document.getElementById('bSpin').setAttribute('aria-pressed', 'false'); } }
  cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pts[e.pointerId] = [e.clientX, e.clientY]; stopSpin(); hint.hidden = true; });
  cv.addEventListener('pointermove', function (e) { var p = pts[e.pointerId]; if (!p) return; var ids = Object.keys(pts);
    if (ids.length === 1) { yaw += (e.clientX - p[0]) * 0.008; pitch = Math.max(-1.5, Math.min(1.5, pitch + (e.clientY - p[1]) * 0.008)); }
    pts[e.pointerId] = [e.clientX, e.clientY];
    if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) dist = Math.max(0.15, Math.min(6, dist * pd / d)); pd = d; }
    dirty = true; });
  function up(e) { delete pts[e.pointerId]; pd = 0; } cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', function (e) { e.preventDefault(); dist = Math.max(0.15, Math.min(6, dist * Math.exp(e.deltaY * 0.001))); stopSpin(); dirty = true; }, { passive: false });
  document.getElementById('bCam').addEventListener('click', function () { showCam = !showCam; this.setAttribute('aria-pressed', String(showCam)); dirty = true; });
  document.getElementById('bSpin').addEventListener('click', function () { spin = !spin; this.setAttribute('aria-pressed', String(spin)); });
  draw();
})();
</script>
"""

if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "סריקה")
