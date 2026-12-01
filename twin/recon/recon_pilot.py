# Reconstruction pilot (Kaggle kernel). Stage 1: SfM (pycolmap). Stage 2: Gaussian splats (gsplat).
# Input here is a PUBLIC image set of one building (COLMAP "south-building"), so nothing private leaves esh27.
# Every number printed is measured in this run; nothing is georeferenced (scale/position: not verified).
import os, sys, json, time, glob, zipfile, subprocess, urllib.request

T0 = time.time()
S = {"stage": "start", "input": "colmap south-building (public)"}
W = "/kaggle/working" if os.path.isdir("/kaggle/working") else os.path.abspath("recon_work")
N_STEP = int(os.environ.get("RECON_STEP", "2"))        # take every Nth image
MAX_SIDE = int(os.environ.get("RECON_MAX_SIDE", "1600"))
SPLAT_STEPS = int(os.environ.get("RECON_SPLAT_STEPS", "3000"))


def sh(cmd, timeout=3600):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
    return r.returncode, (r.stdout + r.stderr)[-3000:]


def finish(code=0):
    S["wall_s"] = round(time.time() - T0, 1)
    print("SUMMARY_JSON:" + json.dumps(S, ensure_ascii=False), flush=True)
    sys.exit(code)


try:
    S["gpu"] = sh("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader")[1].strip()[:120]

    # ---- data
    os.makedirs(W, exist_ok=True)
    z = os.path.join(W, "sb.zip")
    urllib.request.urlretrieve("https://github.com/colmap/colmap/releases/download/3.11.1/south-building.zip", z)
    zipfile.ZipFile(z).extractall(os.path.join(W, "raw")); os.remove(z)
    src = sorted(glob.glob(os.path.join(W, "raw", "**", "images", "*.JPG"), recursive=True))
    S["images_available"] = len(src)
    from PIL import Image
    data = os.path.join(W, "data"); img_dir = os.path.join(data, "images"); os.makedirs(img_dir, exist_ok=True)
    for p in src[::N_STEP]:
        im = Image.open(p); im.thumbnail((MAX_SIDE, MAX_SIDE)); im.save(os.path.join(img_dir, os.path.basename(p)), quality=92)
    S["images_used"] = len(os.listdir(img_dir)); S["max_side_px"] = MAX_SIDE
    S["stage"] = "data_ok"

    # ---- stage 1: SfM
    c, out = sh(f"{sys.executable} -m pip -q install pycolmap")
    if c: S["pip_pycolmap"] = out[-400:]
    import pycolmap
    S["pycolmap"] = pycolmap.__version__
    db = os.path.join(W, "db.db"); sparse = os.path.join(data, "sparse"); os.makedirs(sparse, exist_ok=True)
    t = time.time()
    pycolmap.extract_features(db, img_dir, camera_mode=pycolmap.CameraMode.SINGLE)
    S["t_features_s"] = round(time.time() - t, 1); t = time.time()
    pycolmap.match_exhaustive(db)
    S["t_match_s"] = round(time.time() - t, 1); t = time.time()
    maps = pycolmap.incremental_mapping(db, img_dir, sparse)
    S["t_mapping_s"] = round(time.time() - t, 1)
    if not maps:
        S["stage"] = "sfm_failed_no_model"; finish(1)
    k = max(maps, key=lambda i: maps[i].num_reg_images()); rec = maps[k]
    S.update({"sfm_models": len(maps), "sfm_registered": rec.num_reg_images(),
              "sfm_points3d": rec.num_points3D(),
              "sfm_reproj_err_px": round(rec.compute_mean_reprojection_error(), 3),
              "sfm_mean_track_len": round(rec.compute_mean_track_length(), 2)})
    best = os.path.join(sparse, str(k))
    if k != 0:  # gsplat expects sparse/0
        os.rename(os.path.join(sparse, "0"), os.path.join(sparse, "_0")) if os.path.isdir(os.path.join(sparse, "0")) else None
        os.rename(best, os.path.join(sparse, "0"))
    rec.export_PLY(os.path.join(W, "sparse_points.ply"))
    S["sparse_ply_mb"] = round(os.path.getsize(os.path.join(W, "sparse_points.ply")) / 1e6, 2)
    S["stage"] = "sfm_ok"
except Exception as e:
    S["error"] = f"{type(e).__name__}: {e}"[:500]
    finish(1)

# ---- stage 2: splats (failure here must not lose stage 1)
try:
    t = time.time()
    c, out = sh(f"cd {W} && git clone -q --depth 1 https://github.com/nerfstudio-project/gsplat.git && "
                f"{sys.executable} -m pip -q install gsplat", timeout=900)
    if c:
        S["splat"] = "install_failed"; S["splat_log"] = out[-700:]; finish(0)
    # v1 lesson: one optional requirement (fused-bilagrid) failed to build and took the whole install down.
    # Install line by line and record what failed; the trainer decides whether it can live without it.
    failed = []
    for line in open(os.path.join(W, "gsplat/examples/requirements.txt")):
        line = line.split(" #")[0].strip()
        if not line or line.startswith("#"):
            continue
        if sh(f"{sys.executable} -m pip -q install '{line}'", timeout=900)[0]:
            failed.append(line[:80])
    S["splat_reqs_failed"] = failed
    S["t_splat_install_s"] = round(time.time() - t, 1)
    res = os.path.join(W, "splat"); t = time.time()
    c, out = sh(f"cd {W}/gsplat/examples && {sys.executable} simple_trainer.py default --data_dir {data} --data_factor 1 "
                f"--result_dir {res} --max_steps {SPLAT_STEPS} --eval_steps {SPLAT_STEPS} --save_steps {SPLAT_STEPS} "
                f"--disable_viewer", timeout=2700)
    S["t_splat_train_s"] = round(time.time() - t, 1); S["splat_steps"] = SPLAT_STEPS
    stats = sorted(glob.glob(os.path.join(res, "stats", "val_step*.json")))
    if c or not stats:
        S["splat"] = "train_failed"; S["splat_log"] = out[-700:]; finish(0)
    v = json.load(open(stats[-1]))
    S["splat"] = "ok"
    for key in ("psnr", "ssim", "lpips", "num_GS"):
        if key in v: S["splat_" + key] = round(v[key], 4) if isinstance(v[key], float) else v[key]
    S["stage"] = "splat_ok"
except Exception as e:
    S["splat"] = "error"; S["splat_log"] = f"{type(e).__name__}: {e}"[:500]
finish(0)
