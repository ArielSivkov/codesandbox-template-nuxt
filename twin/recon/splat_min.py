"""splat_min.py – מאמן Gaussian splats מינימלי לשלב 2 של פיילוט השחזור (אחרי SfM של pycolmap).

צריך רק: torch, gsplat, numpy, pillow, pycolmap. בלי examples/requirements של gsplat, בלי fused-ssim, בלי fused-bilagrid
(שני אלה הפילו את ריצות v1 ו-v2 – ראו runs/).

מה נקרא לפני הכתיבה (02.12.2026) – לא מהזיכרון:
  * PyPI: https://pypi.org/pypi/gsplat/json → הגרסה האחרונה ב-PyPI היא 1.5.3 (הועלתה 2025-07-04), קובץ יחיד
    gsplat-1.5.3-py3-none-any.whl, requires_python ">=3.7", תלויות: ninja, numpy, jaxtyping, rich>=12, torch.
    הגלגל הוא py3-none-any: אין בו בינארי CUDA מוכן. README: "it will build the CUDA code on the first run (JIT)".
    הקוד שמקמפל: gsplat/cuda/_backend.py (בתוך הגלגל) – דורש nvcc (ערכת CUDA), ninja, ו-`packaging`; 28 קבצי
    ‎.cu/.cpp ב-O3. ההודעה במקור: "This may take a few minutes the first time". כמה זמן זה לוקח בקגל – לא נמדד.
  * המקור: https://github.com/nerfstudio-project/gsplat  (main בקומיט 512d366, 19.09.2026, version.py = "1.6.0",
    "not yet on PyPI"; ה-README שם אומר ש-1.6.0 דורש PyTorch 2.7+). כאן נועלים את 1.5.3 מ-PyPI ולא את main.
  * החתימות נקראו מתוך הגלגל 1.5.3 עצמו:
      gsplat/rendering.py   rasterization(means[N,3], quats[N,4] (wxyz, לא חייב מנורמל), scales[N,3], opacities[N],
                            colors[N,K,3] כשנותנים sh_degree, viewmats[C,4,4] ("world-to-cam"), Ks[C,3,3], width, height,
                            ..., packed=True, absgrad=False, ...) -> (render_colors[C,H,W,X], render_alphas[C,H,W,1], meta)
      gsplat/strategy/default.py  DefaultStrategy(prune_opa=0.005, grow_grad2d=0.0002, grow_scale3d=0.01,
                            refine_start_iter=500, refine_stop_iter=15000, reset_every=3000, refine_every=100, ...)
                            check_sanity(params, optimizers) · initialize_state(scene_scale) ·
                            step_pre_backward(params, optimizers, state, step, info) ·
                            step_post_backward(params, optimizers, state, step, info, packed=False)
                            ודורש ב-info: width, height, n_cameras, radii, gaussian_ids, means2d.
                            הערה מקריאת המקור: תנאי איפוס האטימות שם הוא `step % self.reset_every == 0 & step > 0`;
                            בגלל קדימות האופרטורים הוא תמיד False (נבדק בפייתון), כלומר ב-1.5.3 אין איפוס אטימות תקופתי.
      gsplat/exporter.py    סדר השדות ב-PLY (x y z, f_dc_*, f_rest_*, opacity, scale_*, rot_*) – write_splat_ply כאן זהה.
      gsplat/cuda/csrc/RasterizeToPixels3DGSFwd.cu   מרכז פיקסל = אינדקס + 0.5 (כמו COLMAP).
  * היפר-פרמטרים (קצבי למידה, אתחול, ‎λ של SSIM = 0.2, הוצאת כל תמונה שמינית לבדיקה) הועתקו מ-examples/simple_trainer.py
    ומ-examples/datasets/colmap.py באותו קומיט.
  * רישיון gsplat: קובץ LICENSE במאגר – "Apache License, Version 2.0, January 2004"; בראש הקבצים:
    "SPDX-License-Identifier: Apache-2.0". (שדה license ב-PyPI ריק.)
  * docs.gsplat.studio (התיעוד וגם אינדקס הגלגלים המקומפלים docs.gsplat.studio/whl) – חסום ברשת של הסשן, לא נקרא.
    לכן: האם יש שם גלגל מקומפל ל-Python 3.13 + ה-torch של קגל – לא אומת.

לא אומת עד ריצת GPU: שהקימפול מצליח בקגל (nvcc, גרסת torch), זמן הקימפול, קצב האימון, צריכת הזיכרון, וה-PSNR.
מה נבדק על CPU: twin/recon/tests/test_recon.py.

שימוש (שלושה שלבים, כל אחד תהליך נפרד כדי שאפשר יהיה להרוג אותו בזמן קצוב):
    python splat_min.py compile                      # קימפול JIT של gsplat + רינדור עשן קטן
    python splat_min.py undistort --sparse S --images I --out U
    python splat_min.py train --sparse S --images I --out O
"""
import argparse, json, math, os, struct, sys, time

import numpy as np

GSPLAT_PIN = "gsplat==1.5.3"
SH_C0 = 0.28209479177387814


def env_f(name, default):
    return float(os.environ.get(name, default))


# ---------------------------------------------------------------- מצלמות (numpy בלבד, נבדק על CPU)

def viewmat_from_colmap(R, t):
    """מטריצת עולם→מצלמה 4×4 מ-cam_from_world של COLMAP (x_cam = R·x_world + t).
    COLMAP ו-gsplat משתמשים באותה מערכת מצלמה (x ימינה, y למטה, z קדימה), ולכן אין היפוך צירים."""
    m = np.eye(4, dtype=np.float64)
    m[:3, :3] = np.asarray(R, dtype=np.float64).reshape(3, 3)
    m[:3, 3] = np.asarray(t, dtype=np.float64).reshape(3)
    return m


def intrinsics_from_colmap(model, params):
    """(K 3×3, מקדמי עיוות) ממודל מצלמה של COLMAP. מקדמי העיוות: dict עם k1,k2,p1,p2 (אפסים אם אין)."""
    p = [float(x) for x in params]
    d = {"k1": 0.0, "k2": 0.0, "p1": 0.0, "p2": 0.0}
    if model == "SIMPLE_PINHOLE":
        fx = fy = p[0]; cx, cy = p[1], p[2]
    elif model == "PINHOLE":
        fx, fy, cx, cy = p[:4]
    elif model == "SIMPLE_RADIAL":
        fx = fy = p[0]; cx, cy = p[1], p[2]; d["k1"] = p[3]
    elif model == "RADIAL":
        fx = fy = p[0]; cx, cy = p[1], p[2]; d["k1"], d["k2"] = p[3], p[4]
    elif model == "OPENCV":
        fx, fy, cx, cy = p[:4]; d["k1"], d["k2"], d["p1"], d["p2"] = p[4:8]
    else:
        raise ValueError(f"מודל מצלמה לא נתמך: {model}")
    K = np.array([[fx, 0, cx], [0, fy, cy], [0, 0, 1]], dtype=np.float64)
    return K, d


def scale_K(K, sx, sy):
    """K לתמונה שהוקטנה פי sx,sy. נכון כי מרכז הפיקסל הוא אינדקס+0.5 גם ב-COLMAP וגם ב-gsplat."""
    K = np.array(K, dtype=np.float64)
    K[0, 0] *= sx; K[0, 2] *= sx
    K[1, 1] *= sy; K[1, 2] *= sy
    return K


def has_distortion(d, eps=1e-12):
    return any(abs(v) > eps for v in d.values())


def project(K, viewmat, xyz, dist=None):
    """הטלת נקודות עולם [N,3] לפיקסלים [N,2] + עומק [N]. dist=None → חור-סיכה טהור (מה ש-gsplat מרנדר)."""
    X = np.asarray(xyz, dtype=np.float64).reshape(-1, 3)
    c = X @ viewmat[:3, :3].T + viewmat[:3, 3]
    z = c[:, 2]
    x, y = c[:, 0] / z, c[:, 1] / z
    if dist is not None and has_distortion(dist):
        r2 = x * x + y * y
        rad = 1 + dist["k1"] * r2 + dist["k2"] * r2 * r2
        dx = 2 * dist["p1"] * x * y + dist["p2"] * (r2 + 2 * x * x)
        dy = dist["p1"] * (r2 + 2 * y * y) + 2 * dist["p2"] * x * y
        x, y = x * rad + dx, y * rad + dy
    return np.stack([K[0, 0] * x + K[0, 2], K[1, 1] * y + K[1, 2]], 1), z


def split_holdout(names, every=8):
    """ממיין לפי שם; כל תמונה שהאינדקס שלה מתחלק ב-every הולכת לבדיקה (כמו test_every=8 ב-gsplat)."""
    order = sorted(range(len(names)), key=lambda i: names[i])
    ev = [i for k, i in enumerate(order) if k % every == 0]
    tr = [i for k, i in enumerate(order) if k % every != 0]
    return tr, ev


def scene_scale_from_centers(centers):
    """המרחק הגדול ביותר של מרכז מצלמה מממוצע המרכזים (כמו ב-examples/datasets/colmap.py)."""
    c = np.asarray(centers, dtype=np.float64)
    return float(np.max(np.linalg.norm(c - c.mean(0), axis=1)))


# ---------------------------------------------------------------- מדדים

def psnr(a, b, peak=1.0):
    """PSNR בדציבלים. עובד על numpy ועל torch. תמונות זהות → inf."""
    mse = float(((a - b) ** 2).mean())
    return float("inf") if mse == 0 else 10.0 * math.log10(peak * peak / mse)


def _gauss_1d(size=11, sigma=1.5):
    x = np.arange(size, dtype=np.float64) - (size - 1) / 2
    g = np.exp(-x * x / (2 * sigma * sigma))
    return g / g.sum()


def ssim(a, b, size=11, sigma=1.5, peak=1.0):
    """SSIM ב-torch טהור (Wang 2004: חלון גאוסי 11, σ=1.5, K1=0.01, K2=0.03), בלי ריפוד ("valid").
    a,b: [B,C,H,W] בטווח 0..peak. מחזיר סקלר (ממוצע על הכול), גזיר."""
    import torch
    import torch.nn.functional as F
    C = a.shape[1]
    g = torch.as_tensor(_gauss_1d(size, sigma), dtype=a.dtype, device=a.device)
    kh = g.view(1, 1, size, 1).repeat(C, 1, 1, 1)
    kw = g.view(1, 1, 1, size).repeat(C, 1, 1, 1)
    blur = lambda x: F.conv2d(F.conv2d(x, kh, groups=C), kw, groups=C)
    mu_a, mu_b = blur(a), blur(b)
    va = blur(a * a) - mu_a * mu_a
    vb = blur(b * b) - mu_b * mu_b
    cov = blur(a * b) - mu_a * mu_b
    c1, c2 = (0.01 * peak) ** 2, (0.03 * peak) ** 2
    s = ((2 * mu_a * mu_b + c1) * (2 * cov + c2)) / ((mu_a * mu_a + mu_b * mu_b + c1) * (va + vb + c2))
    return s.mean()


# ---------------------------------------------------------------- קבצים

def atomic_write(path, data):
    """כותב לקובץ זמני ומחליף – קובץ חלקי לעולם לא נשאר במקום קובץ טוב."""
    tmp = path + ".tmp"
    with open(tmp, "wb" if isinstance(data, bytes) else "w") as f:
        f.write(data)
    os.replace(tmp, path)


def write_json(path, d):
    atomic_write(path, json.dumps(d, ensure_ascii=False, indent=1))


def write_splat_ply(path, means, scales_log, quats, opacities_logit, sh0, shN):
    """PLY של splats באותו סדר שדות כמו gsplat.exporter.splat2ply_bytes (ערכים גולמיים: log לגודל, logit לאטימות).
    means[N,3] scales_log[N,3] quats[N,4] opacities_logit[N] sh0[N,1,3] shN[N,K,3] – מערכי numpy."""
    n = means.shape[0]
    assert means.shape == (n, 3) and scales_log.shape == (n, 3) and quats.shape == (n, 4)
    assert opacities_logit.shape == (n,) and sh0.shape == (n, 1, 3) and shN.ndim == 3 and shN.shape[0] == n
    dc = sh0.reshape(n, 3)
    rest = np.transpose(shN, (0, 2, 1)).reshape(n, -1)
    names = ["x", "y", "z"] + [f"f_dc_{i}" for i in range(3)] + [f"f_rest_{i}" for i in range(rest.shape[1])]
    names += ["opacity"] + [f"scale_{i}" for i in range(3)] + [f"rot_{i}" for i in range(4)]
    head = "ply\nformat binary_little_endian 1.0\n" + f"element vertex {n}\n"
    head += "".join(f"property float {x}\n" for x in names) + "end_header\n"
    body = np.concatenate([means, dc, rest, opacities_logit[:, None], scales_log, quats], 1).astype("<f4")
    atomic_write(path, head.encode() + body.tobytes())
    return len(names)


def read_splat_ply(path):
    """קורא חזרה PLY שנכתב כאן → (שמות השדות, מערך [N,F]). לבדיקות ולביקורת."""
    raw = open(path, "rb").read()
    end = raw.index(b"end_header\n") + len(b"end_header\n")
    lines = raw[:end].decode().splitlines()
    n = int([l for l in lines if l.startswith("element vertex")][0].split()[-1])
    names = [l.split()[-1] for l in lines if l.startswith("property float")]
    return names, np.frombuffer(raw[end:], dtype="<f4").reshape(n, len(names))


# ---------------------------------------------------------------- טעינת השחזור של pycolmap

def _cam_from_world(im):
    cfw = im.cam_from_world          # מתודה ב-pycolmap 4.x, תכונה בגרסאות ישנות
    cfw = cfw() if callable(cfw) else cfw
    m = np.asarray(cfw.matrix(), dtype=np.float64)   # 3×4
    return m[:, :3], m[:, 3]


def load_colmap(sparse_dir, image_dir, holdout=8):
    """טוען מצלמות, תנוחות ונקודות דלילות. לא טוען פיקסלים (זה load_images).
    מחזיר dict: views (רשימה), points[N,3] float32, colors[N,3] uint8, scene_scale, pose_check_px, distorted."""
    import pycolmap
    rec = pycolmap.Reconstruction(str(sparse_dir))
    views = []
    for iid in sorted(rec.images.keys()):
        im = rec.images[iid]
        hp = im.has_pose
        if not (hp() if callable(hp) else hp):
            continue
        cam = im.camera
        model = cam.model.name if hasattr(cam.model, "name") else str(cam.model_name)
        K, dist = intrinsics_from_colmap(model, cam.params)
        R, t = _cam_from_world(im)
        vm = viewmat_from_colmap(R, t)
        views.append({"id": int(iid), "name": im.name, "path": os.path.join(str(image_dir), im.name),
                      "K": K, "dist": dist, "viewmat": vm, "w": int(cam.width), "h": int(cam.height),
                      "center": -R.T @ t})
    if not views:
        raise RuntimeError("אין תמונות רשומות בשחזור")
    ids = sorted(rec.points3D.keys())
    pts = np.array([rec.points3D[i].xyz for i in ids], dtype=np.float32).reshape(-1, 3)
    col = np.array([rec.points3D[i].color for i in ids], dtype=np.uint8).reshape(-1, 3)
    # בדיקה עצמית של ההמרה, על הנתונים האמיתיים: שגיאת ההטלה החוזרת שמחושבת עם המטריצות *שלנו*
    # חייבת לצאת קרובה לזו של COLMAP. אם ההמרה הפוכה/מוזזת – המספר הזה מתפוצץ, עוד לפני שנוגעים ב-GPU.
    errs, by_id = [], {v["id"]: v for v in views}
    for iid, v in by_id.items():
        im = rec.images[iid]
        obs = [(p.xy, p.point3D_id) for p in im.points2D if p.has_point3D()][:400]
        if not obs:
            continue
        X = np.array([rec.points3D[j].xyz for _, j in obs])
        uv, _ = project(v["K"], v["viewmat"], X, v["dist"])
        errs.append(np.linalg.norm(uv - np.array([xy for xy, _ in obs]), axis=1))
    tr, ev = split_holdout([v["name"] for v in views], holdout)
    return {"views": views, "train_idx": tr, "eval_idx": ev, "points": pts, "colors": col,
            "scene_scale": scene_scale_from_centers([v["center"] for v in views]),
            "pose_check_px": float(np.concatenate(errs).mean()) if errs else None,
            "distorted": any(has_distortion(v["dist"]) for v in views)}


def load_images(views, downscale=1.0, deadline=None):
    """טוען את התמונות ל-uint8 [H,W,3], מקטין פי downscale ומעדכן K לפי הגודל שנטען בפועל."""
    from PIL import Image
    for v in views:
        if deadline and time.time() > deadline:
            raise TimeoutError("טעינת התמונות חרגה מהזמן")
        im = Image.open(v["path"]).convert("RGB")
        w0, h0 = im.size
        w, h = max(1, round(w0 / downscale)), max(1, round(h0 / downscale))
        if (w, h) != (w0, h0):
            im = im.resize((w, h), Image.LANCZOS)
        v["img"] = np.array(im, dtype=np.uint8)
        v["K_px"] = scale_K(v["K"], w / v["w"], h / v["h"])   # גם אם הקובץ עצמו אינו בגודל שבמודל המצלמה
        v["W"], v["H"] = w, h
    return views


def undistort(sparse_dir, image_dir, out_dir):
    """מסיר עיוות עדשה עם pycolmap (כמו image_undistorter של COLMAP): out/images + out/sparse עם מצלמות PINHOLE."""
    import pycolmap
    os.makedirs(out_dir, exist_ok=True)
    pycolmap.undistort_images(str(out_dir), str(sparse_dir), str(image_dir))
    sp = os.path.join(out_dir, "sparse")
    if os.path.isdir(os.path.join(sp, "0")) and not os.path.exists(os.path.join(sp, "cameras.bin")):
        sp = os.path.join(sp, "0")
    return {"images": os.path.join(out_dir, "images"), "sparse": sp}


# ---------------------------------------------------------------- אימון

def knn_mean_dist(points, k=3, chunk=1024):
    """ממוצע ריבועי של המרחק ל-k השכנים הקרובים, לכל נקודה (torch, בנתחים – בלי sklearn)."""
    import torch
    out = []
    for i in range(0, points.shape[0], chunk):
        d = torch.cdist(points[i:i + chunk], points)
        out.append((d.topk(min(k + 1, points.shape[0]), largest=False).values[:, 1:] ** 2).mean(-1).sqrt())
    return torch.cat(out)


def init_splats(points, colors_u8, scene_scale, sh_degree, device, seed=0):
    """פרמטרים ואופטימייזרים כמו create_splats_with_optimizers ב-simple_trainer (אתחול מנקודות ה-SfM)."""
    import torch
    torch.manual_seed(seed)
    pts = torch.as_tensor(points, dtype=torch.float32, device=device)
    n = pts.shape[0]
    dist = knn_mean_dist(pts).clamp_min(1e-7)
    rgb = torch.as_tensor(colors_u8, dtype=torch.float32, device=device) / 255.0
    K = (sh_degree + 1) ** 2
    vals = {"means": (pts, 1.6e-4 * scene_scale),
            "scales": (torch.log(dist)[:, None].repeat(1, 3), 5e-3),
            "quats": (torch.rand(n, 4, device=device), 1e-3),
            "opacities": (torch.logit(torch.full((n,), 0.1, device=device)), 5e-2),
            "sh0": (((rgb - 0.5) / SH_C0)[:, None, :], 2.5e-3),
            "shN": (torch.zeros(n, K - 1, 3, device=device), 2.5e-3 / 20)}
    params = torch.nn.ParameterDict({k: torch.nn.Parameter(v) for k, (v, _) in vals.items()})
    opts = {k: torch.optim.Adam([{"params": params[k], "lr": lr, "name": k}], eps=1e-15) for k, (_, lr) in vals.items()}
    return params, opts


def render(params, view_t, sh_degree, rasterize, **kw):
    """רינדור מבט אחד. מחזיר (תמונה [1,H,W,3], info)."""
    import torch
    img, _alpha, info = rasterize(
        means=params["means"], quats=params["quats"], scales=torch.exp(params["scales"]),
        opacities=torch.sigmoid(params["opacities"]), colors=torch.cat([params["sh0"], params["shN"]], 1),
        viewmats=view_t["viewmat"][None], Ks=view_t["K"][None], width=view_t["W"], height=view_t["H"],
        sh_degree=sh_degree, packed=False, **kw)
    return img, info


def save_ply(params, path):
    g = lambda k: params[k].detach().cpu().numpy()
    write_splat_ply(path, g("means"), g("scales"), g("quats"), g("opacities"), g("sh0"), g("shN"))
    return round(os.path.getsize(path) / 1e6, 2)


def default_cfg():
    """הכול ניתן לשינוי במשתני סביבה. ברירות המחדל הן בחירות, לא מדידות."""
    return {"budget_s": env_f("RECON_SPLAT_BUDGET_S", 1200),        # תקציב אימון קשיח: 20 דקות
            "max_steps": int(env_f("RECON_SPLAT_STEPS", 7000)),
            "downscale": env_f("RECON_SPLAT_DOWNSCALE", 2),          # 1600 → 800 פיקסלים (משוער שזה מה שנכנס ב-20 דקות על T4)
            "sh_degree": int(env_f("RECON_SPLAT_SH", 3)),
            "ssim_lambda": env_f("RECON_SPLAT_SSIM", 0.2),           # 0 → L1 בלבד
            "max_gaussians": int(env_f("RECON_SPLAT_MAX_GS", 2_000_000)),   # מעל זה מפסיקים לצופף (משוער ל-15GB)
            "holdout": int(env_f("RECON_SPLAT_HOLDOUT", 8)),
            "ckpt_every_s": env_f("RECON_SPLAT_CKPT_S", 240),
            "progress_every": int(env_f("RECON_SPLAT_PROGRESS", 100)),
            "load_timeout_s": env_f("RECON_SPLAT_LOAD_S", 300),
            "strategy_kw": {},       # דריסת פרמטרים של gsplat.DefaultStrategy (ברירת מחדל: שלו, עם עצירת ציפוף בחצי הדרך)
            "seed": 0}


def train(data, out_dir, cfg=None, rasterize=None, strategy="default", device=None, log=print):
    """מאמן, שומר תוצאות חלקיות תוך כדי, מעריך על התמונות שהוצאו בצד. מחזיר dict תוצאה (וגם כותב result.json).

    rasterize – פונקציה בחתימת gsplat.rasterization (ברירת מחדל: זו של gsplat). בבדיקות CPU מוזרק רסטרייזר דמה.
    strategy  – "default" = gsplat.DefaultStrategy · None = בלי ציפוף.
    """
    import torch
    cfg = {**default_cfg(), **(cfg or {})}
    os.makedirs(out_dir, exist_ok=True)
    t_all = time.time()
    R = {"status": "started", "gsplat_pin": GSPLAT_PIN, "torch": torch.__version__, "cfg": cfg}
    prog = os.path.join(out_dir, "progress.json")
    write_json(prog, R)
    if rasterize is None:
        import gsplat
        rasterize = gsplat.rasterization
        R["gsplat"] = gsplat.__version__
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")

    views = load_images(data["views"], cfg["downscale"], deadline=time.time() + cfg["load_timeout_s"])
    for v in views:
        v["viewmat_t"] = torch.as_tensor(v["viewmat"], dtype=torch.float32, device=device)
        v["K_t"] = torch.as_tensor(v["K_px"], dtype=torch.float32, device=device)
    vt = lambda v: {"viewmat": v["viewmat_t"], "K": v["K_t"], "W": v["W"], "H": v["H"]}
    gt = lambda v: torch.as_tensor(v["img"], device=device).float().div(255.0)[None]      # [1,H,W,3]
    tr, ev = data["train_idx"], data["eval_idx"]
    R.update({"n_train": len(tr), "n_eval": len(ev), "image_wh": [views[0]["W"], views[0]["H"]],
              "n_init_points": int(data["points"].shape[0]), "scene_scale": round(data["scene_scale"] * 1.1, 4),
              "pose_check_px": data.get("pose_check_px"), "distortion_ignored": bool(data.get("distorted"))})
    if not tr or not ev:
        raise RuntimeError(f"צריך גם תמונות אימון וגם בדיקה (יש {len(tr)} ו-{len(ev)})")

    scene_scale = data["scene_scale"] * 1.1
    params, opts = init_splats(data["points"], data["colors"], scene_scale, cfg["sh_degree"], device, cfg["seed"])
    max_steps = cfg["max_steps"]
    sched = torch.optim.lr_scheduler.ExponentialLR(opts["means"], gamma=0.01 ** (1.0 / max_steps))
    strat = state = None
    if strategy == "default":
        from gsplat import DefaultStrategy
        strat = DefaultStrategy(**{"refine_stop_iter": max(600, max_steps // 2), "verbose": False, **cfg["strategy_kw"]})
        strat.check_sanity(params, opts)
        state = strat.initialize_state(scene_scale=scene_scale)

    gen = torch.Generator().manual_seed(cfg["seed"])
    order, loss_v, step, stop = [], float("nan"), 0, "max_steps"
    t0 = last_ckpt = time.time()
    try:
        for step in range(max_steps):
            if time.time() - t0 > cfg["budget_s"]:
                stop = "time_budget"; break
            if not order:
                order = [tr[i] for i in torch.randperm(len(tr), generator=gen).tolist()]
            v = views[order.pop()]
            img, info = render(params, vt(v), min(step // 1000, cfg["sh_degree"]), rasterize)
            target = gt(v)
            loss = (img - target).abs().mean()
            if cfg["ssim_lambda"] > 0:
                s = ssim(img.permute(0, 3, 1, 2), target.permute(0, 3, 1, 2))
                loss = torch.lerp(loss, 1.0 - s, cfg["ssim_lambda"])
            if not torch.isfinite(loss):
                stop = "nan_loss"; break
            grow = strat is not None and params["means"].shape[0] < cfg["max_gaussians"]
            if grow:
                strat.step_pre_backward(params, opts, state, step, info)
            loss.backward()
            if grow:
                strat.step_post_backward(params, opts, state, step, info, packed=False)
            for o in opts.values():
                o.step(); o.zero_grad(set_to_none=True)
            sched.step()
            if step % cfg["progress_every"] == 0:
                loss_v = float(loss.detach())
                R.update({"status": "training", "step": step, "loss": round(loss_v, 5),
                          "n_gaussians": int(params["means"].shape[0]), "train_s": round(time.time() - t0, 1)})
                write_json(prog, R)
                log(f"splat step {step} loss {loss_v:.4f} gs {R['n_gaussians']} t {R['train_s']}s", flush=True)
            if time.time() - last_ckpt > cfg["ckpt_every_s"]:
                R["partial_ply_mb"] = save_ply(params, os.path.join(out_dir, "splats_partial.ply"))
                R["partial_ply_step"] = step
                write_json(prog, R); last_ckpt = time.time()
        else:
            step = max_steps
    except Exception as e:      # למשל חוסר זיכרון באמצע: ממשיכים להערכה ולשמירה עם מה שיש
        stop = f"error: {type(e).__name__}: {e}"[:300]
        for o in opts.values():
            o.zero_grad(set_to_none=True)
        if device == "cuda":
            torch.cuda.empty_cache()
    if device == "cuda":
        torch.cuda.synchronize()
        R["gpu_peak_mem_mb"] = round(torch.cuda.max_memory_allocated() / 1e6)
    train_s = time.time() - t0
    R.update({"status": "trained", "stop_reason": stop, "steps": step, "train_s": round(train_s, 1),
              "it_per_s": round(step / train_s, 2) if train_s > 0 else None,
              "n_gaussians": int(params["means"].shape[0])})
    R["ply"] = "splats.ply"
    R["ply_mb"] = save_ply(params, os.path.join(out_dir, R["ply"]))
    write_json(prog, R)

    # ---- הערכה על התמונות שלא נראו באימון
    from PIL import Image
    t1 = time.time()
    ps, ss, pngs = [], [], []
    pick = set(ev[i] for i in sorted({0, len(ev) // 2, len(ev) - 1}))
    with torch.no_grad():
        for i in ev:
            v = views[i]
            img, _ = render(params, vt(v), cfg["sh_degree"], rasterize)
            img = img.clamp(0, 1); target = gt(v)
            ps.append(psnr(img, target))
            if min(v["W"], v["H"]) >= 11:
                ss.append(float(ssim(img.permute(0, 3, 1, 2), target.permute(0, 3, 1, 2))))
            if i in pick:
                both = torch.cat([target[0], img[0]], 1).mul(255).round().byte().cpu().numpy()   # אמיתי | מרונדר
                name = f"compare_{len(pngs)}_{os.path.splitext(os.path.basename(v['name']))[0]}.png"
                Image.fromarray(both).save(os.path.join(out_dir, name)); pngs.append(name)
            R.update({"eval_done": len(ps), "psnr_holdout_mean": round(float(np.mean(ps)), 3)})
            write_json(prog, R)
    R.update({"status": "ok", "psnr_holdout": [round(p, 3) for p in ps],
              "psnr_holdout_mean": round(float(np.mean(ps)), 3),
              "ssim_holdout_mean": round(float(np.mean(ss)), 4) if ss else None,
              "eval_names": [views[i]["name"] for i in ev], "compare_png": pngs,
              "eval_s": round(time.time() - t1, 1), "total_s": round(time.time() - t_all, 1)})
    write_json(prog, R)
    write_json(os.path.join(out_dir, "result.json"), R)
    return R


# ---------------------------------------------------------------- שורת פקודה

def cmd_compile(_a):
    """מפעיל את קימפול ה-JIT של gsplat ומוודא ברינדור זעיר + גרדיאנט שהוא באמת עובד על ה-GPU."""
    import torch
    out = {"torch": torch.__version__, "cuda": torch.cuda.is_available()}
    if not out["cuda"]:
        out["error"] = "אין CUDA"; print("COMPILE_JSON:" + json.dumps(out, ensure_ascii=False)); return 2
    out["gpu"] = torch.cuda.get_device_name(0)
    t = time.time()
    import gsplat
    from gsplat.cuda._backend import _C
    out.update({"gsplat": gsplat.__version__, "backend_s": round(time.time() - t, 1), "backend_loaded": _C is not None})
    if _C is None:
        out["error"] = "gsplat לא נטען (אין ערכת CUDA / nvcc?)"
        print("COMPILE_JSON:" + json.dumps(out, ensure_ascii=False)); return 3
    d = "cuda"
    means = torch.randn(64, 3, device=d) * 0.3 + torch.tensor([0, 0, 4.0], device=d)
    cols = torch.rand(64, 3, device=d, requires_grad=True)
    K = torch.tensor([[60.0, 0, 32], [0, 60.0, 24], [0, 0, 1]], device=d)
    img, alpha, meta = gsplat.rasterization(means, torch.rand(64, 4, device=d), torch.full((64, 3), 0.1, device=d),
                                            torch.full((64,), 0.8, device=d), cols, torch.eye(4, device=d)[None], K[None], 64, 48,
                                            packed=False)
    img.sum().backward()
    out.update({"smoke_shape": list(img.shape), "smoke_alpha_mean": round(float(alpha.mean()), 4),
                "smoke_grad_nonzero": bool(cols.grad.abs().sum() > 0),
                "meta_has": sorted(k for k in ("width", "height", "n_cameras", "radii", "gaussian_ids", "means2d") if k in meta),
                "radii_shape": list(meta["radii"].shape)})
    print("COMPILE_JSON:" + json.dumps(out, ensure_ascii=False), flush=True)
    return 0 if out["smoke_grad_nonzero"] and float(alpha.mean()) > 0 else 4


def cmd_undistort(a):
    print("UNDISTORT_JSON:" + json.dumps(undistort(a.sparse, a.images, a.out)), flush=True)
    return 0


def cmd_train(a):
    cfg = default_cfg()
    data = load_colmap(a.sparse, a.images, cfg["holdout"])
    R = train(data, a.out, cfg)
    print("SPLAT_JSON:" + json.dumps({k: v for k, v in R.items() if k != "cfg"}, ensure_ascii=False), flush=True)
    return 0


def main(argv=None):
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("compile")
    for name in ("undistort", "train"):
        s = sub.add_parser(name)
        s.add_argument("--sparse", required=True); s.add_argument("--images", required=True); s.add_argument("--out", required=True)
    a = p.parse_args(argv)
    return {"compile": cmd_compile, "undistort": cmd_undistort, "train": cmd_train}[a.cmd](a)


if __name__ == "__main__":
    rc = main()
    sys.stdout.flush(); sys.stderr.flush()
    os._exit(rc)     # יציאה מיידית: בלי להמתין לחוטים/מנקים של CUDA שעלולים להיתקע
