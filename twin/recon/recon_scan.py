# שחזור מסריקה אמיתית (מחברת קגל): תמונות מדאטהסט פרטי → SfM (pycolmap) → ענן נקודות + מצלמות.
# קלט: כל קובצי התמונה תחת /kaggle/input. פלט: /kaggle/working/results/ (summary.json, points.npz, cameras.json, images/).
# כל מספר כאן נמדד בריצה. בלי קנה מידה ובלי ייחוס גיאוגרפי (לא אומת) – קנה המידה בא אחר כך מדף A4 (scale_a4.py).
import os, sys, json, time, glob, subprocess
T0 = time.time(); S = {"stage": "start"}
W = "/kaggle/working"; RES = os.path.join(W, "results"); IMG = os.path.join(RES, "images"); os.makedirs(IMG, exist_ok=True)
MAX_SIDE = int(os.environ.get("RECON_MAX_SIDE", "1600"))
MAX_IMAGES = int(os.environ.get("RECON_MAX_IMAGES", "80"))   # מעל זה דוגמים באופן שווה לאורך הסדרה (נרשם בסיכום – בלי חיתוך שקט)
EXHAUSTIVE_UPTO = 50   # עד 50 תמונות: כל זוג; מעל: התאמה לפי סדר הצילום (חפיפה 12), עם נפילה חזרה לכל זוג אם לא זמין
def save():
    S["wall_s"] = round(time.time() - T0, 1); json.dump(S, open(os.path.join(RES, "summary.json"), "w"), ensure_ascii=False, indent=1)
def run():
    subprocess.run([sys.executable, "-m", "pip", "-q", "install", "pycolmap", "pillow-heif"], check=False)
    from PIL import Image, ImageOps
    try:
        import pillow_heif; pillow_heif.register_heif_opener()
    except Exception as e: S["heif"] = "unavailable"
    # מקור חלופי: פריימים של סשן סורק דרך וורקר הייצוא (אסימון קצר לסשן אחד; לא נשמר בפלט)
    EX, TOK, SES = os.environ.get("RECON_EXPORT_URL"), os.environ.get("RECON_EXPORT_TOKEN"), os.environ.get("RECON_SESSION")
    if EX and TOK and SES:
        import urllib.request
        def get(path):
            return urllib.request.urlopen(urllib.request.Request(EX + path, headers={"X-Token": TOK, "User-Agent": "esh27-recon"}), timeout=60).read()
        fr = json.loads(get("/frames?session=" + SES))["frames"]; os.makedirs("/kaggle/working/in", exist_ok=True); bad = 0
        for i, f in enumerate(fr):
            try: open("/kaggle/working/in/%05d_%s" % (i, f["name"]), "wb").write(get("/frame?session=%s&name=%s" % (SES, f["name"])))
            except Exception: bad += 1
        json.dump([{k: f.get(k) for k in ("name", "created_at", "lat", "lon", "heading_deg", "mode", "byte_size")} for f in fr], open(os.path.join(RES, "frames_meta.json"), "w"))
        S["source"] = "scanner session " + SES; S["frames_listed"] = len(fr); S["frames_failed"] = bad
    src = sorted(p for p in glob.glob("/kaggle/input/**/*", recursive=True) + glob.glob("/kaggle/working/in/*") if p.lower().rsplit(".", 1)[-1] in ("jpg", "jpeg", "png", "heic", "heif", "webp"))
    S["images_found"] = len(src); S["input_dirs"] = sorted({os.path.dirname(p) for p in src})[:5]
    if len(src) < 3: S["stage"] = "too_few_images"; return
    if len(src) > MAX_IMAGES:
        step = len(src) / MAX_IMAGES; src = [src[int(i * step)] for i in range(MAX_IMAGES)]; S["images_sampled_down_to"] = MAX_IMAGES
    sizes = {}; n = 0
    for p in src:
        try:
            im = Image.open(p); ex = im.getexif(); im = ImageOps.exif_transpose(im).convert("RGB")
            if n == 0:
                S["first_image"] = {"w": im.width, "h": im.height, "make": str(ex.get(271, "")), "model": str(ex.get(272, ""))}
            im.thumbnail((MAX_SIDE, MAX_SIDE)); name = "f%04d.jpg" % n; im.save(os.path.join(IMG, name), quality=92)
            sizes[(im.width, im.height)] = sizes.get((im.width, im.height), 0) + 1; n += 1
        except Exception as e: S.setdefault("unreadable", []).append(os.path.basename(p)[:40])
    S["images_used"] = n; S["sizes"] = {f"{k[0]}x{k[1]}": v for k, v in sizes.items()}; S["max_side_px"] = MAX_SIDE; S["stage"] = "images_ok"; save()
    import pycolmap, numpy as np
    S["pycolmap"] = pycolmap.__version__
    db = os.path.join(W, "db.db"); sparse = os.path.join(W, "sparse"); os.makedirs(sparse, exist_ok=True)
    t = time.time(); pycolmap.extract_features(db, IMG, camera_mode=pycolmap.CameraMode.SINGLE if len(sizes) == 1 else pycolmap.CameraMode.AUTO)
    S["t_features_s"] = round(time.time() - t, 1); save(); t = time.time()
    S["matching"] = "exhaustive"
    if n > EXHAUSTIVE_UPTO:
        try:
            try: mo = pycolmap.SequentialPairingOptions(overlap=12)
            except Exception: mo = pycolmap.SequentialMatchingOptions(overlap=12)
            try: pycolmap.match_sequential(db, pairing_options=mo)
            except TypeError: pycolmap.match_sequential(db, matching_options=mo)
            S["matching"] = "sequential(overlap=12)"
        except Exception as e:
            S["sequential_unavailable"] = f"{type(e).__name__}: {e}"[:160]; pycolmap.match_exhaustive(db)
    else: pycolmap.match_exhaustive(db)
    S["t_match_s"] = round(time.time() - t, 1); save(); t = time.time()
    maps = pycolmap.incremental_mapping(db, IMG, sparse); S["t_mapping_s"] = round(time.time() - t, 1)
    if not maps: S["stage"] = "sfm_failed_no_model"; return
    k = max(maps, key=lambda i: maps[i].num_reg_images()); rec = maps[k]
    S.update({"sfm_models": len(maps), "sfm_registered": rec.num_reg_images(), "sfm_points3d": rec.num_points3D(),
              "sfm_reproj_err_px": round(rec.compute_mean_reprojection_error(), 3), "sfm_mean_track_len": round(rec.compute_mean_track_length(), 2)})
    try: rec.export_PLY(os.path.join(RES, "points.ply"))
    except Exception as e: S["ply_error"] = str(e)[:120]
    xyz = np.array([p.xyz for p in rec.points3D.values()], dtype=np.float32); rgb = np.array([p.color for p in rec.points3D.values()], dtype=np.uint8)
    np.savez_compressed(os.path.join(RES, "points.npz"), xyz=xyz, rgb=rgb)
    cams = []
    for im in rec.images.values():
        try:
            if hasattr(im, "has_pose") and not im.has_pose: continue
            cfw = im.cam_from_world; cfw = cfw() if callable(cfw) else cfw
            R = np.array(cfw.rotation.matrix()); tv = np.array(cfw.translation); cam = rec.cameras[im.camera_id]
            cams.append({"name": im.name, "R": R.round(6).tolist(), "t": tv.round(6).tolist(), "C": (-R.T @ tv).round(5).tolist(),
                         "model": str(cam.model).split(".")[-1], "params": [round(float(x), 4) for x in cam.params], "w": cam.width, "h": cam.height})
        except Exception as e: S["cam_export_error"] = f"{type(e).__name__}: {e}"[:200]
    json.dump(cams, open(os.path.join(RES, "cameras.json"), "w"))
    S["cameras_exported"] = len(cams); S["stage"] = "sfm_ok"
try: run()
except Exception as e: S["error"] = f"{type(e).__name__}: {e}"[:500]
save(); print("SUMMARY_JSON:" + json.dumps(S, ensure_ascii=False), flush=True)
