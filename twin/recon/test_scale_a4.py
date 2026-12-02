# -*- coding: utf-8 -*-
"""בדיקות ל-scale_a4.py על סצנות סינתטיות עם אמת ידועה.

הרצה:   python3 -m pytest twin/recon/test_scale_a4.py -q        (או:  python3 test_scale_a4.py)
        python3 test_scale_a4.py --mutations   → שבירות מכוונות: מוודא שכל בדיקה *נכשלת* כשהקוד שבור
        python3 test_scale_a4.py --report      → מדפיס את כל המספרים שנמדדו (JSON)

הרנדרר כאן עצמאי (היטל משלו, לא של המודול הנבדק), כדי שהאמת לא תהיה תלויה בקוד שנבדק.
כל המספרים שהבדיקות מודדות הם על תמונות סינתטיות: קיר מישורי, עדשה אידיאלית או רדיאלית פשוטה,
טשטוש גאוסי ורעש גאוסי. צילום אמיתי – לא אומת.
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "scale_a4.py")


def _load(source=None, name="scale_a4_under_test"):
    spec = importlib.util.spec_from_file_location(name, SRC)
    mod = importlib.util.module_from_spec(spec)
    if source is None:
        spec.loader.exec_module(mod)
    else:
        exec(compile(source, SRC, "exec"), mod.__dict__)
    return mod


S = _load()          # המודול הנבדק; מריץ השבירות מחליף אותו
REPORT = {}          # מספרים שנמדדו בריצה

A4 = (0.210, 0.297)
LETTER = (0.2159, 0.2794)


# ───────────────────────────── רנדרר סינתטי עצמאי ─────────────────────────────
# עולם: קיר במישור Z=0, X ימינה, Y למטה. מצלמה: x_cam = R·X + t, מביטה ל-+Z, פיקסל ראשון מכסה [0,1]×[0,1].

def t_look_at(C, target):
    z = np.asarray(target, float) - np.asarray(C, float)
    z /= np.linalg.norm(z)
    x = np.cross([0.0, 1.0, 0.0], z)
    x /= np.linalg.norm(x)
    R = np.stack([x, np.cross(z, x), z])
    return R, -R @ np.asarray(C, float)


def t_project(f, cx, cy, k, R, t, X):
    Xc = np.asarray(X, float) @ R.T + t
    x, y = Xc[..., 0] / Xc[..., 2], Xc[..., 1] / Xc[..., 2]
    d = 1 + k * (x * x + y * y)
    return np.stack([f * x * d + cx, f * y * d + cy], -1)


def rect_corners(cx, cy, w, h, rot_deg=0.0):
    """פינות מלבן על הקיר, עם כיוון השעון כפי שנראה מהמצלמה (Y למטה)."""
    a = math.radians(rot_deg)
    c, s = math.cos(a), math.sin(a)
    loc = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])
    return np.stack([cx + loc[:, 0] * c - loc[:, 1] * s, cy + loc[:, 0] * s + loc[:, 1] * c, np.zeros(4)], 1)


_NOISE_TAB = np.random.default_rng(12345).random((256, 256)).astype(np.float32)


def _in_rect(u, v, cx, cy, w, h, rot_deg):
    a = math.radians(rot_deg)
    c, s = math.cos(a), math.sin(a)
    du, dv = u - cx, v - cy
    lu, lv = du * c + dv * s, -du * s + dv * c
    return (np.abs(lu) <= w / 2) & (np.abs(lv) <= h / 2), lu, lv


def render(f, cx, cy, k, R, t, objects, size=(640, 480), light="sun", blur=0.8, noise=0.01, ss=2, seed=0,
           wall=0.45):
    """מרנדר את הקיר והעצמים שעליו. objects: רשימת dict(kind, cx, cy, w, h, rot, val)."""
    w, h = size
    sub = (np.arange(ss) + 0.5) / ss
    xs = (np.arange(w)[:, None] + sub[None]).ravel()
    ys = (np.arange(h)[:, None] + sub[None]).ravel()
    X, Y = np.meshgrid(xs.astype(np.float32), ys.astype(np.float32))
    xd, yd = (X - np.float32(cx)) / np.float32(f), (Y - np.float32(cy)) / np.float32(f)
    x, y = xd.copy(), yd.copy()
    if k != 0:
        for _ in range(12):
            d = 1 + k * (x * x + y * y)
            x, y = xd / d, yd / d
    C = -R.T @ t
    R = R.astype(np.float32)
    dx = R[0, 0] * x + R[1, 0] * y + R[2, 0]
    dy = R[0, 1] * x + R[1, 1] * y + R[2, 1]
    dz = R[0, 2] * x + R[1, 2] * y + R[2, 2]
    lam = np.float32(-C[2]) / dz
    u, v = np.float32(C[0]) + lam * dx, np.float32(C[1]) + lam * dy
    img = np.float32(wall) * (1 + np.float32(0.08) * np.sin(3 * u + 1) * np.sin(np.float32(2.3) * v))
    img = img + 0.05 * (_NOISE_TAB[np.floor(u / 0.02).astype(int) & 255, np.floor(v / 0.02).astype(int) & 255] - 0.5)
    img = np.where((np.mod(v, 0.25) < 0.012) | (np.mod(u + 0.1, 0.5) < 0.012), img - 0.1, img)
    for o in objects:
        m, lu, lv = _in_rect(u, v, o["cx"], o["cy"], o["w"], o["h"], o.get("rot", 0.0))
        kind = o.get("kind", "rect")
        if kind == "rect":
            img = np.where(m, o["val"], img)
        elif kind == "ellipse":
            img = np.where((lu / (o["w"] / 2)) ** 2 + (lv / (o["h"] / 2)) ** 2 <= 1, o["val"], img)
        elif kind == "window":                           # זכוכית כהה + מסגרת בהירה + חוצץ
            fr = 0.06
            glass = (np.abs(lu) <= o["w"] / 2 - fr) & (np.abs(lv) <= o["h"] / 2 - fr) & (np.abs(lu) > fr / 2)
            img = np.where(m, np.where(glass, 0.15 + 0.1 * (lv / o["h"]), 0.85), img)
        elif kind == "written":                          # דף עם שורות כתב
            lines = (np.mod(lv + o["h"] / 2, 0.012) < 0.005) & (np.abs(lu) < o["w"] * 0.42) & (np.abs(lv) < o["h"] * 0.44)
            img = np.where(m, np.where(lines, 0.25, o["val"]), img)
        elif kind == "target":                           # הדף המודפס: דף לבן, מסגרת שחורה, מלבן לבן פנימי
            img = np.where(m, o["val"], img)
            band = (np.abs(lu) <= 0.105 - 0.010) & (np.abs(lv) <= 0.1485 - 0.010)
            inner = (np.abs(lu) <= 0.075) & (lv >= 0.033 - 0.1485) & (lv <= 0.273 - 0.1485)
            img = np.where(m & band & ~inner, 0.05, img)
    if light == "shade":
        img = img * 0.45
    elif light == "gradient":
        img = img * (0.6 + 0.4 / (1 + np.exp(np.clip(-u / 0.8, -50, 50))))
    elif light == "shadow_edge":                         # קו צל חד שחוצה את הדף
        img = img * (0.45 + 0.55 / (1 + np.exp(np.clip(-(u - 0.02) / 0.004, -50, 50))))
    img = img.reshape(h, ss, w, ss).mean((1, 3))
    if blur > 0:
        r = int(math.ceil(3 * blur))
        g = np.exp(-0.5 * (np.arange(-r, r + 1) / blur) ** 2)
        g /= g.sum()
        P = np.pad(img, r, mode="edge")
        img = sum(g[i] * P[i:i + h, r:-r] for i in range(2 * r + 1))
        P = np.pad(img, ((0, 0), (r, r)), mode="edge")
        img = sum(g[i] * P[:, i:i + w] for i in range(2 * r + 1))
    img = img + np.random.default_rng(seed).normal(0, noise, img.shape)
    return np.clip(np.round(img * 255), 0, 255).astype(np.uint8)


F, CX, CY = 1600.0 / 3, 320.0, 240.0     # מצלמת הבדיקה: 640×480, שדה ראייה אופקי ~62°
SIZE = (640, 480)


def dist_for(px):
    """המרחק שבו הצלע הארוכה של A4 היא px פיקסלים במבט ישר."""
    return F * 0.297 / px
DISTRACTORS = [dict(kind="rect", cx=1.55, cy=0.35, w=0.8, h=2.0, val=0.9),            # דלת לבנה
               dict(kind="window", cx=-1.5, cy=-0.3, w=1.0, h=1.2, val=0.85),          # חלון
               dict(kind="rect", cx=-0.2, cy=-1.1, w=1.0, h=0.83, val=0.93),           # חלון בהיר וחלק, יחס 1.2
               dict(kind="ellipse", cx=0.3, cy=1.4, w=1.8, h=0.6, val=0.93)]           # "מכונית" לבנה


def cam_at(dist, az_deg, el_deg=5.0, aim=(0.0, 0.0), k=0.0):
    a, e = math.radians(az_deg), math.radians(el_deg)
    C = np.array([dist * math.sin(a) * math.cos(e), -dist * math.sin(e), -dist * math.cos(a) * math.cos(e)])
    R, t = t_look_at(C, [aim[0], aim[1], 0.0])
    return R, t


def scam(k=0.0):
    return S.Camera("SIMPLE_RADIAL", [F, CX, CY, k], *SIZE) if k else S.Camera("SIMPLE_PINHOLE", [F, CX, CY], *SIZE)


def match_err(det_corners, truth_px):
    """שגיאת הפינות מול האמת, אחרי ההזזה המחזורית הטובה ביותר (לדף חלק אין פינה ראשונה מוגדרת)."""
    best = None
    for sh in range(4):
        e = np.roll(det_corners, -sh, 0) - truth_px
        if best is None or np.abs(e).max() < np.abs(best).max():
            best = e
    return best


def scene(dist, az, light="sun", obj="a4", seed=0, k=0.0, distract=True, rot=None, wall=0.45, aim=None, blur=0.8,
          noise=0.01, jpeg=0):
    """סצנה אחת: (תמונה, R, t, פינות אמת בפיקסלים או None). jpeg>0 = דחיסת JPEG באיכות הזו (כמו פריים מהטלפון)."""
    rng = np.random.default_rng(1000 + seed)
    rot_ = float(rng.choice([0, 90]) + rng.uniform(-12, 12)) if rot is None else rot
    aim_ = tuple(rng.uniform(-0.12, 0.12, 2) * dist) if aim is None else aim
    R, t = cam_at(dist, az, aim=aim_, k=k)
    objs = list(DISTRACTORS) if distract else []
    truth = None
    dims = dict(a4=A4, letter=LETTER).get(obj)
    if obj in ("a4", "letter"):
        objs.append(dict(kind="rect", cx=0, cy=0, w=dims[0], h=dims[1], rot=rot_, val=0.92))
        truth = t_project(F, CX, CY, k, R, t, rect_corners(0, 0, dims[0], dims[1], rot_))
    elif obj == "written":
        objs.append(dict(kind="written", cx=0, cy=0, w=A4[0], h=A4[1], rot=rot_, val=0.92))
    elif obj == "target":
        objs.append(dict(kind="target", cx=0, cy=0, w=A4[0], h=A4[1], rot=rot_, val=0.92))
        a = math.radians(rot_)
        # מרכז המלבן הפנימי: 4.5 מ"מ מתחת למרכז הדף
        ctr = np.array([-0.0045 * math.sin(a), 0.0045 * math.cos(a)])
        truth = t_project(F, CX, CY, k, R, t, rect_corners(ctr[0], ctr[1], 0.150, 0.240, rot_))
    img = render(F, CX, CY, k, R, t, objs, light=light, seed=seed, wall=wall, blur=blur, noise=noise)
    if jpeg:
        import io
        from PIL import Image
        buf = io.BytesIO()
        Image.fromarray(img, "L").save(buf, "JPEG", quality=jpeg)
        img = np.asarray(Image.open(io.BytesIO(buf.getvalue())))
    return img, R, t, truth


def _job(kw):
    kw = dict(kw)
    mode = kw.pop("mode", "auto")
    with_cam = kw.pop("with_cam", True)
    unv = kw.pop("allow_unverified", False)
    img, R, t, truth = scene(**kw)
    det = S.detect_a4(img, scam(kw.get("k", 0.0)) if with_cam else None, mode=mode, allow_unverified=unv)
    return det, R, t, truth


def run_scenes(jobs):
    """מרנדר ומזהה במקביל (fork – התהליכים יורשים את המודול הנבדק הנוכחי, גם כשהוא שבור בכוונה)."""
    import multiprocessing as mp
    n = min(4, os.cpu_count() or 1, len(jobs))
    if n <= 1:
        return [_job(j) for j in jobs]
    pool = mp.get_context("fork").Pool(n)
    try:
        return pool.map(_job, jobs, chunksize=1)
    finally:
        pool.close()                                     # סגירה מסודרת (לא terminate) – בלי SIGTERM לילדים
        pool.join()


def long_px(truth):
    return float(np.hypot(*(np.roll(truth, -1, 0) - truth).T).max())


# ───────────────────────────── מוסכמות ─────────────────────────────

def test_convention_hand_computed():
    """היטל שחושב ביד. שבירה שנתפסת: היפוך מוסכמת התנוחה (world_from_cam במקום cam_from_world)."""
    # R = סיבוב 90° סביב Z:  x_cam = (−Y, X, Z) + t.   X=(1,2,10), t=(0.5,0,0) → x_cam=(−1.5, 1, 10)
    R = np.array([[0.0, -1, 0], [1, 0, 0], [0, 0, 1]])
    t = np.array([0.5, 0, 0])
    X = np.array([1.0, 2, 10])
    cam = S.Camera("SIMPLE_PINHOLE", [1000, 640, 480])
    assert np.allclose(S.project(cam, R, t, X), [490.0, 580.0])              # 640−150, 480+100
    assert np.allclose(S.camera_center(R, t), [0, 0.5, 0])                    # −Rᵀt
    # SIMPLE_RADIAL k=0.1: r²=0.0325, מקדם 1.00325 → (640−150.4875, 480+100.325)
    camr = S.Camera("SIMPLE_RADIAL", [1000, 640, 480, 0.1])
    px = S.project(camr, R, t, X)
    assert np.allclose(px, [489.5125, 580.325])
    assert np.allclose(camr.to_normalized(px), [-0.15, 0.1], atol=1e-10)
    # קווטרניון: 90° סביב Z = (x,y,z,w)=(0,0,√½,√½)
    h = math.sqrt(0.5)
    assert np.allclose(S.rot_from_quat_xyzw([0, 0, h, h]), R)
    assert np.allclose(S.rot_from_quat_wxyz([h, 0, 0, h]), R)


def test_convention_against_pycolmap():
    """מול pycolmap האמיתי (מדלג אם לא מותקן). שבירה שנתפסת: סדר קווטרניון wxyz במקום xyzw, נוסחת עיוות שגויה."""
    try:
        import pycolmap
    except ImportError:
        # כסקריפט (ci.sh) – מחזירים "skip". עד 02.12 קראנו ל-pytest.skip גם כסקריפט כשהיה pytest מותקן (כמו ב-CI),
        # והחריגה Skipped (BaseException) הפילה את כל הסקריפט: twin-tests אדום בריצות f9dc820 ו-69fee8d.
        if __name__ == "__main__":
            return "skip"
        import pytest
        pytest.skip("pycolmap לא מותקן")
    rng = np.random.default_rng(3)
    worst = 0.0
    for model, params in (("SIMPLE_PINHOLE", [900, 640, 480]), ("PINHOLE", [900, 950, 640, 480]),
                          ("SIMPLE_RADIAL", [900, 640, 480, -0.08]), ("RADIAL", [900, 640, 480, -0.08, 0.02]),
                          ("OPENCV", [900, 950, 640, 480, -0.08, 0.02, 0.001, -0.002])):
        pc = pycolmap.Camera(model=model, width=1280, height=960, params=params)
        cam = S.camera_from_pycolmap(pc)
        for _ in range(20):
            q = rng.normal(size=4)
            q /= np.linalg.norm(q)
            tt = rng.normal(size=3)
            rig = pycolmap.Rigid3d(pycolmap.Rotation3d(q), tt)
            R = S.rot_from_quat_xyzw(pycolmap.Rotation3d(q).quat)
            assert np.allclose(R, rig.rotation.matrix(), atol=1e-12)
            Xc = np.array([rng.uniform(-0.4, 0.4), rng.uniform(-0.3, 0.3), 1.0]) * rng.uniform(2, 20)
            X = R.T @ (Xc - tt)                                           # נקודה שנופלת בתוך שדה הראייה
            ref = pc.img_from_cam(rig * X)
            mine = S.project(cam, R, tt, X)
            worst = max(worst, float(np.abs(mine - ref).max()))
            back = cam.to_normalized(mine)
            assert np.allclose(back, Xc[:2] / Xc[2], atol=1e-7)

            class Img:                                                    # pose_from_pycolmap על שתי צורות ה-API
                cam_from_world = rig
            R2, t2 = S.pose_from_pycolmap(Img)
            assert np.allclose(R2, R, atol=1e-12) and np.allclose(t2, tt)
    REPORT["pycolmap_max_diff_px"] = worst
    assert worst < 1e-6, worst
    # אובייקט Image אמיתי מתוך Reconstruction (ב-4.2.1 cam_from_world היא מתודה): התנוחה, ההיטל ומרכז המצלמה
    rec = pycolmap.Reconstruction()
    pc = pycolmap.Camera(model="SIMPLE_RADIAL", width=1600, height=1200, params=[1200, 800, 600, -0.05], camera_id=1)
    rec.add_camera(pc)
    rig = pycolmap.Rig(rig_id=1)
    rig.add_ref_sensor(pc.sensor_id)
    rec.add_rig(rig)
    T = pycolmap.Rigid3d(pycolmap.Rotation3d(np.array([0.1, 0.2, 0.3, 0.9273618495495703])), np.array([0.5, -0.2, 2.0]))
    fr = pycolmap.Frame(frame_id=1, rig_id=1)
    fr.rig_from_world = T
    im = pycolmap.Image(name="a.jpg", camera_id=1, image_id=1)
    im.frame_id = 1
    fr.add_data_id(im.data_id)
    rec.add_frame(fr)
    rec.add_image(im)
    im = rec.images[1]
    R, t = S.pose_from_pycolmap(im)
    X = np.array([0.3, 0.1, 4.0])
    assert np.allclose(S.project(S.camera_from_pycolmap(rec.cameras[1]), R, t, X), im.project_point(X), atol=1e-9)
    assert np.allclose(S.camera_center(R, t), im.projection_center(), atol=1e-12)
    REPORT["pycolmap_reconstruction_image_checked"] = pycolmap.__version__


# ───────────────────────────── שילוש וקנה מידה (גיאומטריה נקייה) ─────────────────────────────

def geo_views(n=4, dist=3.0, parallax=40.0, k_units=2.5, sheet=A4, rot=20.0, f=3000.0, rng=None, noise_px=0.0,
              rot_sig_deg=0.0, pos_sig=0.0, lift=0.0, k=0.0, center_az=0.0):
    """תצפיות גיאומטריות (בלי רינדור). העולם ביחידות שחזור = מטרים / k_units, כלומר קנה המידה האמיתי הוא k_units.
    רעש התנוחה מוחל על התנוחות ש*נמסרות* למשערך (האמיתיות יצרו את הפיקסלים)."""
    rng = rng or np.random.default_rng(0)
    cam = S.Camera("SIMPLE_RADIAL", [f, 2000, 1500, k], 4000, 3000) if k else S.Camera("SIMPLE_PINHOLE", [f, 2000, 1500], 4000, 3000)
    X = rect_corners(0.1, -0.05, sheet[0], sheet[1], rot)
    X[3, 2] -= lift                                                       # פינה אחת מורמת מהקיר
    views = []
    for az in np.linspace(-parallax / 2, parallax / 2, n) + center_az:
        a = math.radians(az)
        C = np.array([dist * math.sin(a), -0.3, -dist * math.cos(a)])
        R, t = t_look_at(C, [0.1 + rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0])
        px = t_project(f, 2000, 1500, k, R, t, X) + rng.normal(0, noise_px, (4, 2)) if noise_px else t_project(f, 2000, 1500, k, R, t, X)
        if rot_sig_deg or pos_sig:
            om = rng.normal(0, math.radians(rot_sig_deg), 3)
            th = np.linalg.norm(om)
            K = np.array([[0, -om[2], om[1]], [om[2], 0, -om[0]], [-om[1], om[0], 0]])
            dR = np.eye(3) + (math.sin(th) / th) * K + ((1 - math.cos(th)) / th ** 2) * K @ K if th > 0 else np.eye(3)
            R = dR @ R
            C = C + rng.normal(0, pos_sig, 3)
            t = -R @ C
        views.append(dict(camera=cam, R=R, t=t / k_units, corners=px))    # C_recon = C/k → t_recon = t/k
    return views


def test_scale_exact_noise_free():
    """בלי רעש קנה המידה חוזר מדויק. שבירות שנתפסות: 0.210 לשתי הצלעות; C=+Rᵀt; C=−R·t; קרניים מסובבות ב-R במקום Rᵀ."""
    for k_units, rot, kd in ((2.5, 20.0, 0.0), (0.37, 95.0, 0.0), (11.0, -40.0, -0.06)):
        r = S.scale_from_views(geo_views(k_units=k_units, rot=rot, k=kd), paper_tol_mm=0.0)
        assert r["ok"], r.get("reason")
        assert abs(r["scale_m_per_unit"] / k_units - 1) < 1e-6, r["scale_m_per_unit"]
        assert r["checks"]["reproj_rms_px"] < 1e-4 and r["checks"]["coplanarity"] < 1e-6
        assert abs(r["checks"]["aspect"] - 297 / 210) < 1e-6
        assert np.allclose(np.sort(S._sheet_lengths(r["corners_3d_m"])[:4]), [0.21, 0.21, 0.297, 0.297], atol=1e-6)
    # סדר פינות שונה בכל תמונה (סימטריית הדף) – חייב להיפתר לבד
    v = geo_views()
    v[1]["corners"] = np.roll(v[1]["corners"], 2, 0)
    v[2]["corners"] = np.roll(v[2]["corners"], 1, 0)
    r = S.scale_from_views(v, paper_tol_mm=0.0)
    assert r["ok"] and abs(r["scale_m_per_unit"] / 2.5 - 1) < 1e-6


def test_sigma_units():
    """σ יחסי ↔ ס"מ על 10 מ', ותרומת סובלנות הנייר. שבירה שנתפסת: מקדם ההמרה לס"מ; התעלמות מסובלנות הנייר."""
    r = S.scale_from_views(geo_views(noise_px=0.0), paper_tol_mm=2.0)
    assert abs(r["sigma_cm_on_10m"] - 1000 * r["sigma_rel"]) < 1e-9          # 10 מ' = 1000 ס"מ
    assert abs(r["sigma_rel_paper"] - (0.002 / math.sqrt(3)) / math.hypot(0.21, 0.297)) < 1e-12
    assert abs(r["sigma_rel"] - math.hypot(r["sigma_rel_geom"], r["sigma_rel_paper"])) < 1e-12
    assert abs(r["sigma_scale"] - r["sigma_rel"] * r["scale_m_per_unit"]) < 1e-12
    assert S.scale_from_views(geo_views(), paper_tol_mm=0.0)["sigma_rel_paper"] == 0.0


def test_rejects_noncoplanar_mismatch_letter():
    """דחיות. שבירות שנתפסות: ביטול שער המישוריות / שער ההיטל החוזר / שער יחס הצלעות / שער הבסיס."""
    ok = S.scale_from_views(geo_views(noise_px=0.2, rng=np.random.default_rng(1)))
    assert ok["ok"], ok.get("reason")
    # פינה אחת מורמת 3 ס"מ מהקיר (דף מקופל)
    assert S.scale_from_views(geo_views(lift=0.003))["ok"]                # 3 מ"מ – בתוך הסובלנות
    r = S.scale_from_views(geo_views(lift=0.03))
    assert not r["ok"] and ("מישור" in r["reason"] or "מלבן" in r["reason"]), r.get("reason")
    assert "scale_m_per_unit" not in r
    # שתי פינות מוחלפות בתמונה אחת (לא הזזה מחזורית)
    v = geo_views()
    v[1]["corners"] = v[1]["corners"][[1, 0, 2, 3]]
    r = S.scale_from_views(v)
    assert not r["ok"], "התאמה שגויה התקבלה"
    # בתמונה אחת ה"דף" הוא עצם אחר (מלבן אחר על הקיר, 40 ס"מ הצידה)
    v = geo_views()
    other = rect_corners(0.5, -0.05, 0.21, 0.297, 20.0)
    v[2]["corners"] = t_project(3000.0, 2000, 1500, 0.0, v[2]["R"], v[2]["t"] * 2.5, other)
    r = S.scale_from_views(v)
    assert not r["ok"], "עצם אחר התקבל"
    # אותו דבר כשסדר הפינות ידוע מראש (הדף המודפס): אין חיפוש הזזה, המלבן המשולש כמעט לא מתעוות (4 הפינות זזו יחד),
    # ולכן רק שער ההיטל החוזר תופס את זה
    for vw in v:
        vw["orientation_known"] = True
    r = S.scale_from_views(v)
    assert not r["ok"] and "היטל חוזר" in r["reason"], r.get("reason", "עצם אחר התקבל (סדר ידוע)")
    # מלבן בהיר ביחס 1.2 (חלון 0.83×1.0 מ') – מה שתמונה אחת קטנה/אלכסונית לא פוסלת – נדחה בשילוש
    r = S.scale_from_views(geo_views(sheet=(0.83, 1.0), dist=8.0, noise_px=0.2))
    assert not r["ok"] and "יחס צלעות" in r["reason"], r.get("reason")
    # נייר Letter משולש היטב → נדחה עם רמז
    r = S.scale_from_views(geo_views(sheet=LETTER, noise_px=0.2))
    assert not r["ok"] and "Letter" in r["reason"], r.get("reason")
    # בסיס קטן מדי
    r = S.scale_from_views(geo_views(parallax=2.0))
    assert not r["ok"] and ("בסיס" in r["reason"] or "דו-משמעית" in r["reason"]), r.get("reason")
    # תמונה אחת בלבד
    assert not S.scale_from_views(geo_views()[:1])["ok"]


REF_F = 800.0 / math.tan(math.radians(34.0))     # המצלמה שהפרוטוקול מניח: 1600 פיקסל רוחב, שדה ראייה ~68° (משוער)


def _noisy(px, n, parallax, rng, noise=0.3, sheet=A4, center_az=0.0, **kw):
    """תצפיות רועשות במצלמת הפרוטוקול, במרחק שבו הצלע הארוכה היא px פיקסלים. מחולל הבדיקות, לא של המודול."""
    return geo_views(n=n, dist=REF_F * 0.297 / px, parallax=parallax, f=REF_F, rng=rng, noise_px=noise, sheet=sheet,
                     center_az=center_az, rot=float(rng.uniform(-10, 10)), **kw)


def test_flat_sheet_not_refused_under_noise():
    """דף שטוח לגמרי + רעש פינות 0.3 פיקסל (ההנחה של הקוד עצמו) לא נדחה כ"מקופל" – גם כשהדף קטן והבסיס צר.
    לפני התיקון: סף מישוריות קבוע (1.25% מהצלע = 2.6 מ"מ) דחה 13% ב-100 פיקסל/4 תמונות/20° ו-41% ב-60 פיקסל.
    שבירות שנתפסות: הסף לא מתרחב עם σ החזוי; תקרת σ יחס הצלעות מבוטלת (אז Letter עלול לעבור בגיאומטריה חלשה)."""
    rng = np.random.default_rng(42)
    rep = {}
    for px, n, par in ((100, 4, 20.0), (60, 4, 20.0), (60, 2, 10.0), (176, 6, 64.0)):
        acc, folded, errs = 0, 0, []
        for _ in range(200):
            r = S.scale_from_views(_noisy(px, n, par, rng), n_mc=150)
            acc += bool(r["ok"])
            folded += (not r["ok"]) and "מקופל" in r["reason"]
            if r["ok"]:
                errs.append((r["scale_m_per_unit"] / 2.5 - 1) / r["sigma_rel_geom"])
        rep["%dpx/%d/%g°" % (px, n, par)] = dict(accepted="%d/200" % acc, refused_as_folded=folded,
                                                  within_2sigma_geom=float(np.mean(np.abs(errs) <= 2)))
        assert acc >= 194, (px, n, par, rep)
        assert folded <= 2, (px, n, par, rep)
    REPORT["flat_sheet_under_noise"] = rep
    # בגיאומטריה טובה השער נשאר חד: פינה מורמת 1.5 ס"מ נדחית
    r = S.scale_from_views(_noisy(176, 6, 64.0, rng, lift=0.015))
    assert not r["ok"] and "מישור" in r["reason"], r.get("reason")
    # Letter תחת רעש בגיאומטריה בינונית: לא מתקבל
    let = sum(bool(S.scale_from_views(_noisy(60, 4, 20.0, rng, sheet=LETTER), n_mc=150)["ok"]) for _ in range(150))
    REPORT["letter_accepted_60px_4views_20deg"] = "%d/150" % let
    assert let == 0, let
    # גיאומטריה שבה יחס הצלעות לא ניתן לאימות (דף אלכסוני 55°, בסיס 10°): סירוב עם הסיבה הנכונה, לא "מקופל"
    r = S.scale_from_views(_noisy(100, 4, 10.0, rng, center_az=55.0))
    assert not r["ok"] and r.get("shape_unverifiable") and "מקופל" in r["reason"] and "לא טענה" in r["reason"], r.get("reason")


def _fake_det(corners, mode="plain", sheet=A4):
    e = np.hypot(*(np.roll(corners, -1, 0) - corners).T)
    return dict(found=True, corners=np.asarray(corners, float), mode=mode, sheet_m=sheet, sigma_px=0.3,
                letter_ambiguous=False, orientation_known=False, long_side_px=float(e.max()))


def _two_object_scene(rng, box_views=(0,), extra_box_only=0, both=False, noise=0.3):
    """דף A4 ב-(0,0) ומכסה ארון לבן 0.50×0.70 מ' 2.2 מ' ימינה, 6 תמונות מ-2 מ' (‎±32°). בתמונות box_views
    ה"זיהוי" הוא הארון במקום הדף. extra_box_only = תמונות נוספות שרואות רק את הארון. both = שני מועמדים בכל תמונה."""
    f, ku = REF_F, 2.5
    cam = S.Camera("SIMPLE_PINHOLE", [f, 800, 450], 1600, 900)
    sheet = rect_corners(0.0, 0.0, A4[0], A4[1], 3.0)
    box = rect_corners(2.2, 0.3, 0.50, 0.70, 0.0)
    items = []
    azs = [(-32, 0.0), (-20, 0.0), (-7, 0.0), (7, 0.0), (20, 0.0), (32, 0.0)] + [(a, 2.2) for a in (-25, 0, 25)][:extra_box_only]
    for i, (az, aimx) in enumerate(azs):
        a = math.radians(az)
        dist = 2.0 if aimx == 0.0 else 3.0
        C = np.array([aimx + dist * math.sin(a), -0.2, -dist * math.cos(a)])
        R, t = t_look_at(C, [aimx + 0.3 * (i in box_views and aimx == 0.0), 0.0, 0.0])
        pr = lambda X: t_project(f, 800, 450, 0.0, R, t, X) + rng.normal(0, noise, (4, 2))
        if both:
            det = [_fake_det(pr(sheet)), _fake_det(pr(box))]
        elif aimx != 0.0 or i in box_views:
            det = _fake_det(pr(box))
        else:
            det = _fake_det(pr(sheet))
        items.append((det, cam, R, t / ku))
    return items, ku


def test_outlier_view_and_two_objects():
    """זיהוי שגוי בתמונה אחת (מכסה ארון לבן במקום הדף) לא מפיל את קנה המידה: התמונה נזרקת ומדווחת.
    לפני התיקון: ok=False עם הסיבה השגויה "התאמת הפינות דו-משמעית".
    כששני עצמים עוברים כל אחד כדף (הארון נראה בכמה תמונות) – סירוב מפורש עם שתי האפשרויות, לא בחירה שרירותית.
    שבירות שנתפסות: אין השערות מזוגות (חזרה להתנהגות הישנה); בדיקת העצם השני מבוטלת."""
    rng = np.random.default_rng(3)
    for bv in ((0,), (3,)):
        items, ku = _two_object_scene(rng, box_views=bv)
        r = S.scale_from_detections(items)
        assert r["ok"], (bv, r.get("reason"))
        assert r["views_used"] == [i for i in range(6) if i not in bv], r["views_used"]
        assert [x["view"] for x in r["views_rejected"]] == list(bv), r["views_rejected"]
        assert abs(r["scale_m_per_unit"] / ku - 1) < 3 * r["sigma_rel"], r["scale_m_per_unit"]
    # הארון נראה גם ב-3 תמונות נוספות → שני עצמים עקביים, קנה מידה שונה פי 0.5/0.21
    for kw in (dict(box_views=(0, 5)), dict(box_views=(0,), extra_box_only=3), dict(both=True)):
        items, ku = _two_object_scene(rng, **kw)
        r = S.scale_from_detections(items)
        assert not r["ok"] and r.get("ambiguous_objects"), (kw, r.get("reason"), r.get("ok"))
        assert "scale_m_per_unit" not in r
        sc = sorted(a["scale_m_per_unit"] for a in r["alternatives"])
        assert abs(sc[1] / ku - 1) < 0.02 and abs(sc[1] / sc[0] / (0.50 / 0.21) - 1) < 0.03, sc
        # הדרך החוצה שמתועדת: להריץ רק על התמונות של אחת האפשרויות
        if not kw.get("both"):
            mine = max(r["alternatives"], key=lambda a: a["scale_m_per_unit"])["views"]
            r2 = S.scale_from_detections([items[i] for i in mine])
            assert r2["ok"] and abs(r2["scale_m_per_unit"] / ku - 1) < 3 * r2["sigma_rel"]
    # דף מודפס (ראיית זהות: המסגרת) ב-3 תמונות + מכסה ארון לבן חלק בכל 6: הדף המודפס מנצח, בלי "דו-משמעות".
    # שבירה שנתפסת: ההעדפה של השערת הדף המודפס מבוטלת (הארון, שנראה ביותר תמונות, נבחר או שיוצא סירוב).
    f, ku = REF_F, 2.5
    cam = S.Camera("SIMPLE_PINHOLE", [f, 800, 450], 1600, 900)
    tgt, box = rect_corners(0.0, 0.0, 0.150, 0.240, 2.0), rect_corners(1.2, 0.3, 0.50, 0.70, 0.0)
    items = []
    for i, az in enumerate((-30, -18, -6, 6, 18, 30)):
        a = math.radians(az)
        C = np.array([0.6 + 3.0 * math.sin(a), -0.2, -3.0 * math.cos(a)])
        R, t = t_look_at(C, [0.6, 0.1, 0.0])
        pr = lambda X: t_project(f, 800, 450, 0.0, R, t, X) + rng.normal(0, 0.3, (4, 2))
        det = [_fake_det(pr(box))] + ([_fake_det(pr(tgt), "target", (0.150, 0.240))] if i < 3 else [])
        items.append((det, cam, R, t / ku))
    r = S.scale_from_detections(items)
    assert r["ok"] and r["views_used"] == [0, 1, 2] and abs(r["scale_m_per_unit"] / ku - 1) < 3 * r["sigma_rel"], \
        (r.get("reason"), r.get("views_used"), r.get("scale_m_per_unit"))
    # פחות משתי תמונות עם אותו עצם → סירוב
    items, ku = _two_object_scene(rng, box_views=(0, 1, 2, 3, 4))
    assert not S.scale_from_detections(items[4:6])["ok"]


def test_unverified_until_confirmed():
    """מלבן בהיר 0.50×0.70 מ' (יחס 1.4) עובר את כל השערים הגיאומטריים עם σ קטן ושגיאה של ‎−58% – אי אפשר למנוע
    את זה גיאומטרית. לכן כל תוצאה מסומנת "לא אומת" עד מדידת ביקורת; מדידת הביקורת תופסת את הטעות.
    לפני התיקון: לא היה שום סימון בתוצאה. שבירות שנתפסות: התוצאה מסומנת מאומתת מראש; confirm_scale מאשר הכול."""
    rng = np.random.default_rng(5)
    ku = 2.5
    door_units = 0.80 / ku                                               # רוחב דלת 0.80 מ' כפי שנמדד בשחזור
    for sheet, is_a4 in ((A4, True), ((0.50, 0.70), False), ((1.0, 1.4), False)):
        v = geo_views(n=6, dist=4.0 if not is_a4 else 2.0, parallax=60.0, f=REF_F, rng=rng, noise_px=0.3, sheet=sheet)
        r = S.scale_from_views(v)
        assert r["ok"], r.get("reason")                                  # הגבול המתועד: גם מה שאינו דף מתקבל
        assert r["verified"] is False and r["status"] == "לא אומת" and "ביקורת" in r["unverified_why"], r
        assert "זהות" in r["sigma_excludes"]
        err = r["scale_m_per_unit"] / ku - 1
        assert (abs(err) < 0.01) == is_a4, err
        c = S.confirm_scale(r, control=(door_units, 0.80, 0.01))
        g = S.confirm_scale(r, gps=dict(ok=True, scale_gps=ku * 1.03, sigma_rel=0.04))
        if is_a4:
            assert c["ok"] and c["verified"] is True and c["status"] == S.VERIFIED and "unverified_why" not in c
            assert g["ok"] and g["verified"] is False and g["status"] == S.VERIFIED_COARSE
        else:
            assert not c["ok"] and c["verified"] is False and "ביקורת" in c["reason"], c
            assert not g["ok"] and "GPS" in g["reason"], g
        assert r["verified"] is False and r["status"] == "לא אומת"       # המקור לא שונה
        # GPS רועש מדי לא מאשר ולא פוסל
        n = S.confirm_scale(r, gps=dict(ok=True, scale_gps=ku, sigma_rel=0.2))
        assert n["ok"] and n["status"] == "לא אומת" and n["confirmation"]["conclusive"] is False
    # 2 תמונות → אזהרה מפורשת שרעש הפינות לא נבדק; 4 תמונות → בלי
    w2 = S.scale_from_views(geo_views(n=2, f=REF_F, dist=2.0, rng=rng, noise_px=0.3))["warnings"]
    w4 = S.scale_from_views(geo_views(n=4, f=REF_F, dist=2.0, rng=rng, noise_px=0.3))["warnings"]
    assert any("רק 2 תמונות" in w for w in w2) and not any("רק 2 תמונות" in w for w in w4), (w2, w4)
    # זיהוי בתמונה אחת: shape_verified אינו אימות זהות
    img, R, t, truth = scene(dist_for(160), 10.0, seed=1)
    d = S.detect_a4(img, scam())
    assert d["found"] and d["shape_verified"] and d["identity_verified"] is False
    # הדף המודפס: ה-σ של מידת הייחוס הוא קריאת הסרגל (±1 מ"מ על 150), לא סובלנות חיתוך של A4
    tv = geo_views(n=4, f=REF_F, dist=2.0, rng=rng, noise_px=0.3, sheet=(0.150, 0.240))
    r = S.scale_from_detections([(_fake_det(x["corners"], "target", (0.150, 0.240)), x["camera"], x["R"], x["t"]) for x in tv])
    assert r["ok"] and abs(r["sigma_rel_paper"] - 1.0 / math.sqrt(3) / 150.0) < 1e-12 and "מדפסת" in r["assumptions"], r.get("reason")


def test_table_matches_protocol_camera():
    """הטבלה והפרוטוקול מדברים על אותה מצלמה (1600 פיקסל, ~68° → f≈1186), וה-σ שבטבלה תואם ניסוי רועש עצמאי.
    לפני התיקון: הטבלה חושבה ב-f=3000 ונתנה 1.0 ס"מ על 10 מ' ב-160 פיקסל/4 תמונות/20°, כשלמצלמה הזו יוצא ~1.6.
    שבירה שנתפסת: f של מצלמת הייחוס חוזר ל-3000."""
    assert abs(S.REF_F - REF_F) < 1e-9 and S.REF_SIZE == (1600, 900)
    rng = np.random.default_rng(9)
    rep = {}
    for px, n, par in ((160, 4, 20.0), (60, 4, 20.0), (176, 6, 64.0)):
        pred = S.sensitivity(px, par, n)["sigma_rel_geom"]
        errs = []
        for _ in range(300):
            v = _noisy(px, n, par, rng, rot_sig_deg=math.degrees(0.3 / REF_F), pos_sig=0.3 / REF_F * REF_F * 0.297 / px)
            r = S.scale_from_views(v, n_mc=100)
            if r["ok"]:
                errs.append(r["scale_m_per_unit"] / 2.5 - 1)
        rms = float(np.sqrt(np.mean(np.square(errs))))
        rep["%dpx/%d/%g°" % (px, n, par)] = dict(table_cm_on_10m=1000 * pred, measured_rms_cm_on_10m=1000 * rms, accepted="%d/300" % len(errs))
        assert len(errs) >= 290 and 0.8 < rms / pred < 1.2, rep
    REPORT["table_vs_noisy_trial"] = rep
    a = S.acceptance(160, 20.0, 4, trials=100)
    assert a["accept"] >= 0.97 and 0.75 < a["rms_err"] / S.sensitivity(160, 20.0, 4)["sigma_rel_geom"] < 1.25, a


def _coverage(trials, seed, sigma_px, rot_sig_deg, pos_sig_m):
    """חלק הניסויים שבהם השגיאה האמיתית בתוך 2σ המדווח."""
    rng = np.random.default_rng(seed)
    zs, rej = [], 0
    for i in range(trials):
        n = int(rng.choice([2, 3, 4, 6]))
        k_units = float(rng.uniform(0.5, 8))
        v = geo_views(n=n, dist=rng.uniform(2, 5), parallax=rng.uniform(15, 70), k_units=k_units,
                      rot=rng.uniform(0, 180), rng=rng, noise_px=sigma_px, rot_sig_deg=rot_sig_deg, pos_sig=pos_sig_m,
                      center_az=rng.uniform(-30, 30))
        r = S.scale_from_views(v, sigma_px=sigma_px, pose_sigma_rot_deg=rot_sig_deg, pose_sigma_pos=pos_sig_m / k_units,
                               paper_tol_mm=0.0, n_mc=300, seed=i)
        if not r["ok"]:
            rej += 1
            continue
        zs.append((r["scale_m_per_unit"] / k_units - 1) / r["sigma_rel"])
    zs = np.array(zs)
    return dict(trials=trials, rejected=rej, within_1sigma=float(np.mean(np.abs(zs) <= 1)),
                within_2sigma=float(np.mean(np.abs(zs) <= 2)), z_mean=float(zs.mean()), z_std=float(zs.std()))


def test_sigma_calibrated_corner_noise():
    """ה-σ המדווח מכויל כשהרעש הוא במיקום הפינות: השגיאה האמיתית בתוך 2σ ב~95% מהניסויים.
    שבירה שנתפסת: רעש הפינות במונטה-קרלו מוקטן פי 3 (σ אופטימי מדי)."""
    c = _coverage(400, 7, 0.3, 0.0, 0.0)
    REPORT["calibration_corner_noise"] = c
    assert 0.92 <= c["within_2sigma"] <= 0.99, c
    assert abs(c["z_mean"]) < 0.25 and 0.75 < c["z_std"] < 1.15, c


def test_sigma_calibrated_pose_noise():
    """כנ"ל כשהרעש השולט הוא בתנוחות: פעם רק סיבוב (0.02° לכל ציר), פעם רק מיקום (2 מ"מ); פינות 0.1 פיקסל.
    שבירות שנתפסות: רעש הסיבוב לא מופץ; רעש המיקום לא מופץ."""
    for name, rot, pos in (("rotation_only", 0.02, 0.0), ("position_only", 0.0, 0.002)):
        c = _coverage(300, 8, 0.1, rot, pos)
        REPORT["calibration_pose_noise_" + name] = c
        assert 0.92 <= c["within_2sigma"] <= 0.99, (name, c)
        assert 0.75 < c["z_std"] < 1.15, (name, c)


def test_sensitivity_trend():
    """האי-ודאות יורדת כשהדף גדול יותר בתמונה וכשיש יותר תמונות, ועולה כשהבסיס מתכווץ.
    שבירה שנתפסת: אותו רעש פינות בכל התמונות (מתואם לגמרי) – ואז יותר תמונות "לא עוזרות"."""
    s = lambda p, a, n=4: S.sensitivity(p, a, n, n_mc=1500)["sigma_rel_geom"]
    assert s(40, 40) > 1.8 * s(100, 40) > 1.8 * 1.8 * s(400, 40) * 0.5
    assert s(100, 3) > 1.5 * s(100, 40)
    assert s(100, 40, 2) > 1.2 * s(100, 40, 8)
    # חוק הסקלה בקירוב: σ_rel · (גודל בפיקסלים) כמעט קבוע בין 40 ל-100 פיקסלים כשהבסיס טוב
    assert 0.6 < (s(40, 40) * 40) / (s(100, 40) * 100) < 1.6


def test_apply_scale():
    """החלת קנה המידה שומרת על ההיטל ומכפילה מרחקים. שבירה שנתפסת: t לא מוכפל ב-s."""
    v = geo_views()
    r = S.scale_from_views(v, paper_tol_mm=0.0)
    s = r["scale_m_per_unit"]
    T = r["transform"]
    assert np.allclose(T, np.diag([s, s, s, 1.0]))
    X = np.array([0.3, -0.2, 0.9])                                        # נקודה כלשהי ביחידות שחזור
    Xm = (T @ np.r_[X, 1])[:3]
    for vw in v:
        R2, t2 = S.scale_pose(vw["R"], vw["t"], s)
        assert np.allclose(S.project(vw["camera"], vw["R"], vw["t"], X), S.project(vw["camera"], R2, t2, Xm), atol=1e-6)
        assert np.allclose(S.camera_center(R2, t2), s * S.camera_center(vw["R"], vw["t"]))
    assert abs(np.linalg.norm(r["corners_3d_m"][1] - r["corners_3d_m"][0]) - 0.210) < 1e-6


def test_gps_size_check():
    """A3/A5 במקום A4 מתגלים רק מול GPS (גס). שבירה שנתפסת: בלי הורדת תרומת רעש ה-GPS מהפיזור."""
    rng = np.random.default_rng(5)
    got = []
    for trial in range(20):
        ang = np.linspace(0, 1.6 * math.pi, 60)
        true_xy = np.stack([14 * np.cos(ang), 14 * np.sin(ang)], 1)
        k_units = 3.0
        centers = np.stack([true_xy[:, 0], rng.normal(0, 0.05, 60), true_xy[:, 1]], 1) / k_units
        gps = S.gps_scale_check(centers, true_xy + rng.normal(0, 4.0, true_xy.shape), gps_sigma_m=4.0)
        assert gps["ok"]
        got.append(gps["scale_gps"] / k_units)
        assert S.classify_sheet_size(k_units, gps) == "A4"
        assert S.classify_sheet_size(k_units / math.sqrt(2), gps) == "A3"     # דף A3 שהונח שהוא A4
        assert S.classify_sheet_size(k_units * math.sqrt(2), gps) == "A5"
    REPORT["gps_scale_ratio_mean_std"] = [float(np.mean(got)), float(np.std(got))]
    assert abs(np.mean(got) - 1) < 0.03, np.mean(got)
    # מסלול קצר מול הרעש → לא מכריעים
    short = np.stack([np.linspace(0, 3, 10), np.zeros(10), np.zeros(10)], 1)
    g = S.gps_scale_check(short, short[:, [0, 2]] + rng.normal(0, 4.0, (10, 2)), gps_sigma_m=4.0)
    assert S.classify_sheet_size(1.0, g) in ("לא ידוע", "לא ניתן להכריע (GPS רועש מדי)")


# ───────────────────────────── זיהוי בתמונות מרונדרות ─────────────────────────────

GRID_PX = (160, 100, 60, 40, 30)              # הצלע הארוכה של הדף בפיקסלים במבט ישר (המרחק נגזר מזה)
GRID_AZ = (0.0, 25.0, 50.0, 65.0)             # זווית מהניצב לקיר
GRID_LIGHT = ("sun", "shade", "gradient")
QUALITY = dict(good=dict(blur=0.8, noise=0.01), bad=dict(blur=1.6, noise=0.02, jpeg=75))


def test_detection_grid():
    """Recall / precision על רשת גודל × זווית × תאורה × איכות, עם מסיחים (דלת, חלונות, מכונית) בכל סצנה.
    שתי רמות: "מאומת" (ברירת המחדל: יחס הצלעות אומת מהתמונה לבדה) ו"מועמד" (allow_unverified – לשילוש בלבד).
    שבירות שנתפסות: היסט חצי פיקסל במוסכמת מרכז הפיקסל (שגיאת פינה); ביטול שער יחס הצלעות (זיהויי שווא)."""
    pos = [dict(dist=dist_for(px), az=az, light=li, obj="a4", seed=i, allow_unverified=True, **QUALITY[q])
           for px in GRID_PX for az in GRID_AZ for li in GRID_LIGHT for i, q in enumerate(("good", "bad"))]
    neg = [dict(dist=dist_for(px), az=az, light=li, obj="none", seed=0, allow_unverified=True,
                **QUALITY[("good", "bad")[(i + n) % 2]])
           for px in (160, 60, 30) for n, az in enumerate(GRID_AZ) for i, li in enumerate(GRID_LIGHT)]
    res = run_scenes(pos + neg)
    ver, cand, ver50, errs, misses = {}, {}, {}, {"good": [], "bad": []}, []
    wrong_ver = wrong_cand = 0
    wrong_info = []
    for j, (det, R, t, truth) in zip(pos, res):
        q = "bad" if "jpeg" in j else "good"
        px0 = int(round(F * 0.297 / j["dist"]))
        hit = False
        if det["found"]:
            e = match_err(det["corners"], truth)
            if np.abs(e).max() < 2.0:
                hit = True
                errs[q].append(e)
            elif det["shape_verified"]:
                wrong_ver += 1
                wrong_info.append((px0, j["az"], j["light"], q, round(det["aspect"], 2), round(det["aspect_sigma_ln"], 3),
                                   round(det["long_side_px"]), round(det["sigma_px"], 2)))
            else:
                wrong_cand += 1
        hv = hit and det["shape_verified"]                     # מה שברירת המחדל (המחמירה) הייתה מחזירה
        if not hv:
            misses.append((px0, j["az"], j["light"], q, "מועמד לא מאומת" if hit else det.get("reason", "מיקום שגוי")[:60]))
        ver.setdefault((px0, q), []).append(hv)
        cand.setdefault((px0, q), []).append(hit)
        if j["az"] <= 50:
            ver50.setdefault(px0, []).append(hv)
    negres = [det for det, _, _, _ in res[len(pos):]]
    neg_ver = sum(bool(d["found"] and d["shape_verified"]) for d in negres)
    neg_cand = sum(bool(d["found"] and not d["shape_verified"]) for d in negres)
    rms = {q: float(np.sqrt(np.mean(np.square(e)))) for q, e in errs.items()}
    allerr = np.concatenate([np.array(errs["good"]), np.array(errs["bad"])])
    tab = lambda d: {"%d px / %s" % k: "%d/%d" % (sum(v), len(v)) for k, v in sorted(d.items(), reverse=True)}
    tv = sum(sum(v) for v in ver.values())
    g = dict(positives=len(pos), negatives=len(neg),
             verified=dict(true_pos=tv, wrong_location=wrong_ver, false_pos_on_negatives=neg_ver,
                           precision=tv / max(1, tv + wrong_ver + neg_ver), recall=tab(ver),
                           recall_upto_50deg={"%d px" % k: "%d/%d" % (sum(v), len(v)) for k, v in sorted(ver50.items(), reverse=True)}),
             with_unverified_candidates=dict(true_pos=sum(sum(v) for v in cand.values()), wrong_location=wrong_ver + wrong_cand,
                                             false_pos_on_negatives=neg_ver + neg_cand, recall=tab(cand)),
             corner_err_rms_px=rms, corner_err_bias_px=np.mean(allerr, axis=(0, 1)).tolist(),
             corner_err_max_px=float(np.abs(allerr).max()), wrong_verified=wrong_info, misses_verified=misses)
    REPORT["detection_grid"] = g
    assert wrong_ver == 0 and neg_ver == 0, g                            # ברמה המאומתת: עדיף "לא נמצא" מניחוש
    big = ver50[160]                                                     # צלע ארוכה 160 פיקסלים, עד 50° מהניצב
    g["verified_recall_160px_upto50deg"] = float(np.mean(big))
    assert g["verified_recall_160px_upto50deg"] >= 0.95, g
    c60 = [h for (px, q), v in cand.items() if px >= 60 for h in v]      # מועמדים (לשילוש): ≥ 60 פיקסלים, כל הזוויות
    g["candidate_recall_ge60px"] = float(np.mean(c60))
    assert g["candidate_recall_ge60px"] >= 0.9, g
    assert rms["good"] < 0.15 and rms["bad"] < S.SIGMA_PX_DEFAULT, g     # ברירת המחדל של σ לא אופטימית מהנמדד
    assert max(abs(b) for b in g["corner_err_bias_px"]) < 0.08, g        # היסט שיטתי (למשל חצי פיקסל) נתפס כאן


def test_letter_rejected_or_flagged():
    """נייר Letter: נדחה, או (רק עם allow_unverified) מוחזר כמועמד לא-מאומת עם הדגל letter_ambiguous.
    לעולם לא "A4 מאומת", ובברירת המחדל המחמירה – תמיד "לא נמצא".
    שבירה שנתפסת: הדגל letter_ambiguous תמיד כבוי."""
    jobs = [dict(dist=dist_for(px), az=az, obj="letter", seed=s_, allow_unverified=True)
            for s_, px in enumerate((240, 160, 100, 60, 40, 30)) for az in (0.0, 25.0, 50.0)]
    out = dict(rejected=0, flagged=0, flagged_unverified=0, accepted_unflagged=0, by_long_px=[])
    for j, (det, R, t, truth) in zip(jobs, run_scenes(jobs)):
        kind = "rejected" if not det["found"] else ("accepted_unflagged" if not det["letter_ambiguous"] else
                                                    ("flagged" if det["shape_verified"] else "flagged_unverified"))
        out[kind] += 1
        out["by_long_px"].append((round(long_px(truth)), j["az"], kind))
    out["by_long_px"].sort(reverse=True)
    REPORT["letter_single_view"] = out
    assert out["accepted_unflagged"] == 0 and out["flagged"] == 0, out   # "מאומת" ⇒ Letter נשלל; לכן Letter לעולם לא מאומת
    assert out["rejected"] >= 6 and out["flagged_unverified"] >= 1, out
    # ולהפך: A4 גדול וקרוב לא מסומן כדו-משמעי (אחרת הדגל חסר ערך)
    amb = [d[0].get("letter_ambiguous") for d in run_scenes([dict(dist=dist_for(240), az=az, obj="a4") for az in (25.0, 50.0)])]
    REPORT["a4_close_flagged_ambiguous"] = amb
    assert amb == [False, False], amb
    # בלי אינטרינזיקה (camera=None): אורך המוקד משוער, והדגל intrinsics_assumed דולק
    d0, d25 = [x[0] for x in run_scenes([dict(dist=dist_for(160), az=az, obj="a4", with_cam=False) for az in (0.0, 25.0)])]
    assert d0["found"] and d0["intrinsics_assumed"], d0                 # מבט ישר: אורך המוקד כמעט לא משנה
    REPORT["no_intrinsics_25deg"] = "נמצא" if d25["found"] else "לא נמצא (לא ניתן לאמת צורה בלי אורך מוקד)"


def test_lookalikes_and_limits():
    """דומים: דף עם כתב נדחה (לא "חלק"); דף חלק (0.92) על קיר 0.90 לא נמצא – סצנה אחת, לא גבול כללי (בבדיקה
    חיצונית דף 0.93 על קיר 0.86 נמצא ב-5/6); הדף המודפס כן נמצא על קיר לבן.
    שבירות שנתפסות: ביטול שער המרקם; ביטול זיהוי המסגרת של הדף המודפס."""
    tj = [dict(dist=dist_for(px), az=az, obj="target", distract=False, wall=wall, seed=i, **QUALITY[("good", "bad")[(i + n) % 2]])
          for px in (240, 160, 100, 60) for n, az in enumerate((0.0, 30.0, 50.0)) for i, wall in enumerate((0.9, 0.45))]
    d0 = dist_for(160)
    special = [dict(dist=d0, az=15.0, obj="written", distract=False),
               dict(dist=d0, az=15.0, obj="a4", distract=False, wall=0.9),
               dict(dist=d0, az=0.0, obj="a4", mode="target"),
               dict(dist=d0, az=15.0, obj="a4", distract=False, light="shadow_edge")]
    out = run_scenes(special + tj)
    res = dict(written_page_found=bool(out[0][0]["found"]), plain_on_white_wall_found=bool(out[1][0]["found"]))
    assert not res["written_page_found"]
    assert not res["plain_on_white_wall_found"]
    assert not out[2][0]["found"]                                        # mode="target" מסרב לדף חלק
    det, _, _, truth = out[3]                                            # קו צל חד על הדף: רק מתעדים (הפרוטוקול אוסר)
    res["shadow_edge_on_sheet"] = ("נמצא, שגיאה מקס' %.2f פיקסל" % np.abs(match_err(det["corners"], truth)).max()
                                   if det["found"] else "לא נמצא")
    hits = orient = near_hits = near = 0
    miss = []
    for j, (det, R, t, truth) in zip(tj, out[len(special):]):
        ok = det["found"] and det["mode"] == "target" and np.abs(match_err(det["corners"], truth)).max() < 1.5
        big = F * 0.297 / j["dist"] >= 99
        near += big
        if ok:
            hits += 1
            near_hits += big
            assert det["sheet_m"] == (0.150, 0.240)
            if det["orientation_known"]:
                orient += 1
                # פינה 0 = שמאל-עליון של המלבן הפנימי (ליד הפס העבה), בלי חיפוש הזזה
                assert np.abs(det["corners"] - truth).max() < 1.5, (j, det["corners"], truth)
        else:
            miss.append((round(F * 0.297 / j["dist"]), j["az"], j["wall"], "bad" if "jpeg" in j else "good",
                         det.get("mode") or det.get("reason", "")))
    res.update(target_found="%d/%d" % (hits, len(tj)), target_found_page_ge100px="%d/%d" % (near_hits, near),
               target_orientation_known="%d/%d" % (orient, hits), target_misses=miss)
    REPORT["lookalikes"] = res
    assert near_hits == near, res                                        # דף ≥100 פיקסלים ↔ מלבן פנימי ≥ ~80
    assert orient >= 0.6 * hits, res


def test_end_to_end_rendered():
    """רינדור → זיהוי → שילוש → קנה מידה, מול האמת. כולל עדשה עם עיוות רדיאלי ופריימים באיכות גרועה.
    שבירות שנתפסות: 0.210 לשתי הצלעות; התעלמות מעיוות העדשה."""
    k_units = 3.2
    cases = (("קרוב 160px", dist_for(160), 0.0, (-30, -10, 12, 32), "good"),
             ("בינוני 100px", dist_for(100), 0.0, (-35, -12, 10, 30), "good"),
             ("עיוות רדיאלי 160px", dist_for(160), -0.12, (-30, -8, 15, 35), "good"),
             ("רחוק 60px", dist_for(60), 0.0, (-30, -10, 10, 30), "good"),
             ("60px, איכות גרועה, 6 תמונות", dist_for(60), 0.0, (-40, -20, -5, 10, 25, 40), "bad"),
             ("דף מודפס על קיר לבן 130px", dist_for(130), 0.0, (-30, -10, 12, 32), "target"))
    jobs = []
    for name, dist, k, azs, q in cases:
        for i, az in enumerate(azs):
            kw = dict(QUALITY["bad"]) if q == "bad" else {}
            if q == "target":
                kw.update(obj="target", wall=0.9, distract=False)
            jobs.append(dict(dist=dist, az=az, k=k, rot=17.0, aim=(0.1 * i - 0.15, 0.05 * i), seed=i,
                             allow_unverified=True, **kw))
    res = run_scenes(jobs)
    out, pos = [], 0
    for name, dist, k, azs, q in cases:
        part = res[pos:pos + len(azs)]
        pos += len(azs)
        cam = scam(k)
        nf = sum(bool(det["found"]) for det, R, t, truth in part)
        assert nf >= len(part) - 1, (name, [det.get("reason") for det, R, t, truth in part])
        cerr = [match_err(det["corners"], truth) for det, R, t, truth in part if det["found"]]
        r = S.scale_from_detections([(det, cam, R, t / k_units) for det, R, t, truth in part], paper_tol_mm=0.0)
        assert r["ok"], (name, r.get("reason"))
        err = r["scale_m_per_unit"] / k_units - 1
        out.append(dict(case=name, views_found="%d/%d" % (nf, len(part)), long_side_px=round(r["sheet_long_side_px"]), scale_err_pct=100 * err,
                        sigma_pct=100 * r["sigma_rel"], z=err / r["sigma_rel"],
                        corner_rms_px=float(np.sqrt(np.mean(np.square(cerr)))), reproj_rms_px=r["checks"]["reproj_rms_px"]))
        assert abs(err) < 3 * r["sigma_rel"], out[-1]
        assert abs(err) < 0.02, out[-1]
        if k:                                                            # אותן פינות, אבל מצלמה בלי עיוות: רק מתעדים כמה זה עולה
            r0 = S.scale_from_detections([(det, scam(0.0), R, t / k_units) for det, R, t, truth in part], paper_tol_mm=0.0)
            REPORT["ignoring_distortion_k=%g" % k] = ("נדחה: " + r0["reason"]) if not r0["ok"] else \
                "שגיאת קנה מידה %.2f%%" % (100 * (r0["scale_m_per_unit"] / k_units - 1))
    REPORT["end_to_end"] = out


# ───────────────────────────── תמונה אחת: מדידה על מישור ─────────────────────────────

def test_plane_measure():
    """רוחב דלת (0.80 מ') על אותו קיר, מתמונה אחת, מול האמת; וסירוב בלי הצהרת מישור.
    שבירות שנתפסות: ביטול הסירוב; 0.210 לשתי הצלעות."""
    cam = scam()
    det, R, t, truth = run_scenes([dict(dist=1.5, az=20.0, rot=5.0, aim=(0.6, 0.2))])[0]
    assert det["found"], det.get("reason")
    pm = S.PlaneMeasure(det["corners"], det["sheet_m"], camera=cam, sigma_px=det["sigma_px"], paper_tol_mm=0.0)
    door = rect_corners(1.55, 0.35, 0.8, 2.0)
    p = t_project(F, CX, CY, 0.0, R, t, door)
    for bad in (False, "כן", 1):                                         # רק True מפורש מתקבל
        try:
            pm.measure(p[0], p[1], on_sheet_plane=bad)
            raise RuntimeError("לא סירב")
        except S.PlaneAssertionError:
            pass
    m = pm.measure(p[0], p[1], on_sheet_plane=True, sigma_click_px=0.5)
    REPORT["plane_measure_door_0.80m"] = dict(measured_m=m["distance_m"], sigma_m=m["sigma_m"],
                                              extrapolation=m["extrapolation"], sheet_long_px=det["long_side_px"])
    assert abs(m["distance_m"] - 0.8) < 3 * m["sigma_m"] + 1e-9, m
    assert abs(m["distance_m"] - 0.8) < 0.06, m
    # על הדף עצמו: האלכסון
    m2 = pm.measure(det["corners"][0], det["corners"][2], on_sheet_plane=True, sigma_click_px=0.3)
    assert abs(m2["distance_m"] - math.hypot(0.21, 0.297)) < 1e-9
    # כיול ה-σ (גיאומטרי): 300 ניסויים עם רעש פינות 0.3 ורעש סימון 0.5; מדידה סמוכה לדף (40 ס"מ, עד ~1.5 אלכסונים)
    rng = np.random.default_rng(11)
    zs = []
    true_px = t_project(F, CX, CY, 0.0, R, t, rect_corners(0, 0, 0.21, 0.297, 5.0))
    seg = t_project(F, CX, CY, 0.0, R, t, np.array([[0.2, -0.2, 0.0], [0.6, -0.2, 0.0]]))
    for i in range(300):
        q = S.PlaneMeasure(true_px + rng.normal(0, 0.3, (4, 2)), A4, camera=cam, sigma_px=0.3, paper_tol_mm=0.0)
        mm = q.measure(seg[0] + rng.normal(0, 0.5, 2), seg[1] + rng.normal(0, 0.5, 2), on_sheet_plane=True,
                       sigma_click_px=0.5, n_mc=300, seed=i)
        zs.append((mm["distance_m"] - 0.4) / mm["sigma_m"])
    cov = float(np.mean(np.abs(zs) <= 2))
    REPORT["plane_measure_within_2sigma"] = cov
    REPORT["plane_measure_near_sigma_rel"] = float(mm["sigma_rel"])
    assert 0.9 <= cov <= 0.995, cov
    # רחוק מהדף האי-ודאות גדלה, והדגל reliable נכבה כשהיא מעל 5%
    far = t_project(F, CX, CY, 0.0, R, t, np.array([[3.0, 0.0, 0.0], [3.8, 0.0, 0.0]]))
    mf = pm.measure(far[0], far[1], on_sheet_plane=True)
    assert mf["sigma_rel"] > m["sigma_rel"] and mf["extrapolation"] > m["extrapolation"] and not mf["reliable"]
    REPORT["plane_measure_far_sigma_rel"] = mf["sigma_rel"]


def test_target_file_geometry():
    """קובץ ההדפסה: A4 ב-300dpi, מלבן לבן פנימי 150×240 מ"מ. שבירה שנתפסת: מידות המלבן הפנימי בקובץ ≠ הקבועים."""
    a = S.make_target()
    k = 300 / 25.4
    assert a.shape == (round(297 * k), round(210 * k))
    row = a[a.shape[0] // 2]
    col = a[:, a.shape[1] // 2]
    runs = lambda x: np.flatnonzero(np.diff(x.astype(int)) != 0) + 1
    rx, ry = runs(row), runs(col)
    assert len(rx) == 4 and len(ry) == 4                                   # לבן | שחור | לבן | שחור | לבן
    assert abs((rx[2] - rx[1]) / k - 1000 * S.TARGET_INNER_M[0]) < 0.2
    assert abs((ry[2] - ry[1]) / k - 1000 * S.TARGET_INNER_M[1]) < 0.2
    assert abs(rx[0] / k - 10) < 0.2 and abs((ry[1] - ry[0]) / k - 23) < 0.2 and abs((ry[3] - ry[2]) / k - 14) < 0.2
    for ext in ("png", "pdf"):
        assert os.path.getsize(os.path.join(HERE, "a4_target." + ext)) > 500


TESTS = [test_convention_hand_computed, test_convention_against_pycolmap, test_scale_exact_noise_free,
         test_sigma_units, test_rejects_noncoplanar_mismatch_letter, test_sigma_calibrated_corner_noise,
         test_sigma_calibrated_pose_noise, test_flat_sheet_not_refused_under_noise,
         test_outlier_view_and_two_objects, test_unverified_until_confirmed, test_table_matches_protocol_camera,
         test_sensitivity_trend, test_apply_scale, test_gps_size_check,
         test_detection_grid, test_letter_rejected_or_flagged, test_lookalikes_and_limits,
         test_end_to_end_rendered, test_plane_measure, test_target_file_geometry]

# שבירות מכוונות: (שם, הבדיקה שחייבת להיכשל, טקסט מקורי, טקסט שבור)
MUTATIONS = [
    ("היפוך מוסכמת התנוחה בהיטל (Rᵀ במקום R)", "test_convention_hand_computed",
     "Xc = np.asarray(X, float) @ np.asarray(R, float).T + np.asarray(t, float)",
     "Xc = np.asarray(X, float) @ np.asarray(R, float) + np.asarray(t, float)"),
    ("קווטרניון wxyz נקרא כ-xyzw", "test_convention_against_pycolmap",
     "x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)", "w, x, y, z = np.asarray(q, float) / np.linalg.norm(q)"),
    ("עיוות רדיאלי בסימן הפוך", "test_convention_against_pycolmap",
     "k = 1 + d[0] * r2\n            return x * k, y * k", "k = 1 - d[0] * r2\n            return x * k, y * k"),
    ("0.210 לשתי הצלעות", "test_scale_exact_noise_free", "A4_M = (0.210, 0.297)", "A4_M = (0.210, 0.210)"),
    ("מרכז מצלמה +Rᵀt במקום −Rᵀt", "test_scale_exact_noise_free",
     'Cs = -np.einsum("vji,vj->vi", Rs, ts)', 'Cs = np.einsum("vji,vj->vi", Rs, ts)'),
    ("מרכז מצלמה −R·t (מוסכמה הפוכה)", "test_scale_exact_noise_free",
     'Cs = -np.einsum("vji,vj->vi", Rs, ts)', 'Cs = -np.einsum("vij,vj->vi", Rs, ts)'),
    ("קרניים מסובבות ב-R במקום Rᵀ", "test_scale_exact_noise_free",
     'return np.einsum("vji,vkj->vki", Rs_, rc)', 'return np.einsum("vij,vkj->vki", Rs_, rc)'),
    ("מקדם ס\"מ על 10 מ' שגוי", "test_sigma_units", "sigma_cm_on_10m=1000.0 * stot", "sigma_cm_on_10m=100.0 * stot"),
    ("סובלנות הנייר לא נכללת", "test_sigma_units", "stot = math.hypot(sg, sp)", "stot = sg"),
    ("שער המישוריות והמלבן מבוטל", "test_rejects_noncoplanar_mismatch_letter",
     'if plan > gate["coplanar"]:', 'if False:'),
    ("שער ההיטל החוזר מבוטל", "test_rejects_noncoplanar_mismatch_letter",
     "if rms > max(4 * sig_eff, 1.5):", "if False:"),
    ("שער יחס הצלעות מבוטל (Letter עובר)", "test_rejects_noncoplanar_mismatch_letter",
     'if abs(asp_dev) > gate["aspect"]:', 'if False:'),
    ("שער הבסיס המינימלי ובדיקת הדו-משמעות מבוטלים", "test_rejects_noncoplanar_mismatch_letter",
     'if parallax < T["min_parallax_deg"]:', 'if False:'),
    ("ספי הצורה לא מתרחבים עם σ החזוי (דף שטוח נדחה כמקופל)", "test_flat_sheet_not_refused_under_noise",
     "k = T[\"gate_k\"]\n", "k = 0.0\n"),
    ("תקרת σ יחס הצלעות מבוטלת", "test_flat_sheet_not_refused_under_noise",
     "aspect_sigma_max=0.02)", "aspect_sigma_max=1e9)"),
    ("אין קונצנזוס בין תמונות (זיהוי שגוי אחד מפיל הכול)", "test_outlier_view_and_two_objects",
     "for j in others[:8]:", "for j in others[:0]:"),
    ("בדיקת עצם שני שעובר כדף מבוטלת", "test_outlier_view_and_two_objects",
     "                alt = (r2, g2f)", "                alt = None"),
    ("השערת הדף המודפס לא מועדפת על מלבן בהיר חלק", "test_outlier_view_and_two_objects",
     'if any(cands[h[2][0]][1]["mode"] == "target" for h in hyps):', 'if False:'),
    ("תוצאה מסומנת מאומתת בלי מדידת ביקורת", "test_unverified_until_confirmed",
     "verified=False, status=UNVERIFIED, unverified_why=UNVERIFIED_WHY,", "verified=True, status=VERIFIED, unverified_why=UNVERIFIED_WHY,"),
    ("confirm_scale מאשר כל מדידת ביקורת", "test_unverified_until_confirmed",
     "good = abs(math.log(ratio)) <= k * sig", "good = True"),
    ("confirm_scale מאשר כל GPS", "test_unverified_until_confirmed",
     "good = abs(math.log(ratio)) <= max(k * gps[\"sigma_rel\"], 0.05)", "good = True"),
    ("identity_verified דולק בזיהוי", "test_unverified_until_confirmed",
     "shape_verified=bool(verified), identity_verified=False,", "shape_verified=bool(verified), identity_verified=True,"),
    ("אזהרת 2 תמונות מבוטלת", "test_unverified_until_confirmed", "    if V < 3:\n        warnings", "    if False:\n        warnings"),
    ("σ הדף המודפס = סובלנות חיתוך של A4", "test_unverified_until_confirmed",
     'if d0["mode"] == "target" and "paper_tol_mm" not in user_kw:', 'if False:'),
    ("מצלמת הייחוס של הטבלה f=3000", "test_table_matches_protocol_camera",
     "REF_F, REF_SIZE = 800.0 / math.tan(math.radians(34.0)), (1600, 900)", "REF_F, REF_SIZE = 3000.0, (1600, 900)"),
    ("רעש הפינות במונטה-קרלו קטן פי 3", "test_sigma_calibrated_corner_noise",
     "* (sig_used / fm)[None, :, None, None]", "* (sig_used / fm / 3.0)[None, :, None, None]"),
    ("רעש סיבוב התנוחה לא מופץ", "test_sigma_calibrated_pose_noise",
     "om = rng.normal(0, rot_sig, (S, V, 1, 3))", "om = rng.normal(0, 1e-12, (S, V, 1, 3))"),
    ("רעש מיקום המצלמה לא מופץ", "test_sigma_calibrated_pose_noise",
     "rng.normal(0, pos_sig, (S, V, 1, 3))", "rng.normal(0, 1e-12, (S, V, 1, 3))"),
    ("רעש הפינות במונטה-קרלו זהה בכל התמונות", "test_sensitivity_trend",
     "xs = xn[None] + rng.normal(0, 1, (S, V, 4, 2))", "xs = xn[None] + rng.normal(0, 1, (S, 1, 4, 2))"),
    ("t לא מוכפל בקנה המידה", "test_apply_scale", "return np.asarray(R, float), s * np.asarray(t, float)",
     "return np.asarray(R, float), np.asarray(t, float)"),
    ("רעש ה-GPS לא מופחת מהפיזור", "test_gps_size_check", "- 2 * gps_sigma_m ** 2   # מורידים", "- 0   # מורידים"),
    ("היסט חצי פיקסל במוסכמת מרכז הפיקסל", "test_detection_grid",
     "xf = np.clip(np.asarray(x, float) - 0.5, 0, w - 1.001)", "xf = np.clip(np.asarray(x, float) - 0.0, 0, w - 1.001)"),
    ("שער יחס הצלעות בתמונה אחת מבוטל", "test_detection_grid", "    if abs(dev) > tol:", "    if False:"),
    ("הדגל letter_ambiguous תמיד כבוי", "test_letter_rejected_or_flagged",
     "letter_amb = (not is_target) and abs(dev_letter) <= tol", "letter_amb = False"),
    ("שער המרקם מבוטל", "test_lookalikes_and_limits", "if tex > 0.3 * step + 0.02:", "if False:"),
    ("זיהוי המסגרת של הדף המודפס מבוטל", "test_lookalikes_and_limits",
     "ring, orient = _target_ring(G, q, inside)", "ring, orient = \"no\", None"),
    ("0.210 לשתי הצלעות (קצה לקצה)", "test_end_to_end_rendered", "A4_M = (0.210, 0.297)", "A4_M = (0.210, 0.210)"),
    ("to_normalized מתעלם מעיוות העדשה", "test_end_to_end_rendered",
     "            x, y = x + (xd - dx), y + (yd - dy)", "            x, y = xd, yd"),
    ("הסירוב בלי הצהרת מישור מבוטל", "test_plane_measure", "if on_sheet_plane is not True:", "if False:"),
    ("0.210 לשתי הצלעות (מדידת מישור)", "test_plane_measure", "A4_M = (0.210, 0.297)", "A4_M = (0.210, 0.210)"),
    ("המלבן הפנימי בקובץ ההדפסה ≠ הקבוע", "test_target_file_geometry",
     "TARGET_INNER_MM = (30.0, 33.0, 180.0, 273.0)", "TARGET_INNER_MM = (30.0, 33.0, 175.0, 273.0)"),
]


def run_mutations():
    global S
    src = open(SRC, encoding="utf8").read()
    by_name = {t.__name__: t for t in TESTS}
    caught = 0
    for name, test, old, new in MUTATIONS:
        assert src.count(old) == 1, "טקסט השבירה לא נמצא בדיוק פעם אחת: %r (%d)" % (old, src.count(old))
        S = _load(src.replace(old, new))
        try:
            res = by_name[test]()
            status = "לא נבדק (דילוג)" if res == "skip" else "לא נתפס ‼"
        except Exception as e:                                           # כל כישלון = השבירה נתפסה
            status = "נתפס (%s)" % type(e).__name__
            caught += 1
        print("  %-48s → %-40s %s" % (name, test, status), flush=True)
    S = _load()
    print("שבירות שנתפסו: %d/%d" % (caught, len(MUTATIONS)))
    return caught == len(MUTATIONS)


if __name__ == "__main__":
    if "--mutations" in sys.argv:
        sys.exit(0 if run_mutations() else 1)
    import time
    bad = 0
    for tfn in TESTS:
        t0 = time.time()
        try:
            r = tfn()
            print("%-45s %s (%.1f ש')" % (tfn.__name__, "דילוג" if r == "skip" else "עבר", time.time() - t0), flush=True)
        except Exception as e:
            bad += 1
            print("%-45s נכשל: %s: %s" % (tfn.__name__, type(e).__name__, str(e)[:1500]), flush=True)
    print("test_scale_a4: %d/%d" % (len(TESTS) - bad, len(TESTS)))
    if "--report" in sys.argv:
        print(json.dumps(REPORT, ensure_ascii=False, indent=1, default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o)))
    sys.exit(1 if bad else 0)
