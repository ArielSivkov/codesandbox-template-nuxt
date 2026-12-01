# Reconstruction pilot (Kaggle kernel). Stage 1: SfM (pycolmap). Stage 2: Gaussian splats (splat_min.py + gsplat).
# Input here is a PUBLIC image set of one building (COLMAP "south-building"), so nothing private leaves esh27.
# Every number printed is measured in this run; nothing is georeferenced (scale/position: not verified).
#
# שלב 2 (מ-02.12.2026): splat_min.py – רק torch + gsplat מ-PyPI, בלי examples/requirements (שהפילו את v1 ו-v2).
# הקובץ splat_min.py חייב להיות ליד המחברת: kaggle_run.py run ... --attach splat_min.py
#
# למה המחברת נשארה RUNNING כשעה אחרי הסיכום ב-v2 – הסיבה לא הוכחה. מה שנמצא בקוד הישן ותוקן כאן:
#   1. sh() הרג בתום הזמן רק את ה-shell; pip ותהליכי הקימפול שלו (fused-ssim) נשארו יתומים והמשיכו לרוץ.
#      עכשיו כל פקודה רצה בקבוצת תהליכים משלה, וכל הקבוצה נהרגת; בסוף הורגים גם כל צאצא שנשאר.
#   2. sys.exit() בתוך תא מחברת רק מרים SystemExit ש-IPython בולע (האזהרה "To exit: use 'exit'" בלוג) – הוא לא מסיים כלום.
#      עכשיו בתוך מחברת פשוט חוזרים מ-main(); sys.exit רק כשמריצים כסקריפט.
#   3. כל קובצי העבודה (128 תמונות מקור, מסד הנתונים, שיבוט git של gsplat) נכתבו ל-/kaggle/working, שקגל שומר כפלט
#      בסוף הריצה. עכשיו העבודה ב-/tmp, ורק התוצרים ב-/kaggle/working/recon_out.
#   (ובצד המריץ: תשובת 429 נקראה כ-"QUEUED" – ראו kaggle_run.py.)
import os, sys, json, time, glob, signal, zipfile, subprocess, urllib.request

ON_KAGGLE = os.path.isdir("/kaggle/working")
OUT = "/kaggle/working/recon_out" if ON_KAGGLE else os.path.abspath("recon_out")     # תוצרים בלבד
W = os.environ.get("RECON_WORK", "/tmp/recon_work" if ON_KAGGLE else os.path.abspath("recon_work"))   # קובצי עבודה
N_STEP = int(os.environ.get("RECON_STEP", "2"))        # take every Nth image
MAX_SIDE = int(os.environ.get("RECON_MAX_SIDE", "1600"))
T_PIP = int(os.environ.get("RECON_PIP_S", "600"))
T_COMPILE = int(os.environ.get("RECON_SPLAT_COMPILE_S", "1500"))      # קימפול ה-JIT של gsplat: הזמן בקגל לא נמדד
T_UNDISTORT = int(os.environ.get("RECON_UNDISTORT_S", "600"))
T_TRAIN_MARGIN = int(os.environ.get("RECON_SPLAT_MARGIN_S", "900"))   # טעינה + הערכה + שמירה מעבר לתקציב האימון
SPLAT_BUDGET = float(os.environ.get("RECON_SPLAT_BUDGET_S", "1200"))
GSPLAT_PIN = "gsplat==1.5.3"

T0 = time.time()
S = {"stage": "start", "input": "colmap south-building (public)"}
_GROUPS = set()     # קבוצות תהליכים שפתחנו


def kill_group(pgid, grace=3.0, reap=None):
    """SIGTERM לכל הקבוצה, ואחרי grace שניות SIGKILL. מחזיר True אם הקבוצה נעלמה.
    reap – פונקציה שאוספת את ראש הקבוצה (Popen.poll); בלי זה ראש קבוצה מת נשאר זומבי והקבוצה נראית חיה."""
    for sig in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.killpg(pgid, sig)
        except (ProcessLookupError, PermissionError):
            return True
        t = time.time()
        while time.time() - t < grace:
            if reap: reap()
            try:
                os.killpg(pgid, 0)
            except (ProcessLookupError, PermissionError):
                return True
            time.sleep(0.1)
    return False


def sh(cmd, timeout=3600, env=None):
    """מריץ פקודת shell בקבוצת תהליכים משלה. בתום הזמן הורג את *כל* הקבוצה (גם נכדים), ולא נתקע על צינור פתוח.
    מחזיר (קוד, זנב הפלט). קוד 124 = נהרג בתום הזמן."""
    os.makedirs(W, exist_ok=True)
    logp = os.path.join(W, f"cmd_{os.getpid()}_{time.time_ns()}.log")
    with open(logp, "wb") as lf:
        p = subprocess.Popen(cmd, shell=True, stdout=lf, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                             start_new_session=True, env=env)
        _GROUPS.add(p.pid)
        try:
            rc = p.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            rc = 124
        kill_group(p.pid, reap=p.poll)       # גם אחרי סיום תקין: לא משאירים ילדים ברקע
        try:
            p.wait(timeout=5)
        except subprocess.TimeoutExpired:
            pass
        _GROUPS.discard(p.pid)
    out = open(logp, "rb").read().decode("utf-8", "replace")[-3000:]
    try:
        os.remove(logp)
    except OSError:
        pass
    return rc, out


def descendants(root=None):
    """כל הצאצאים של התהליך הזה לפי /proc (בלי psutil)."""
    root = root or os.getpid()
    kids = {}
    for d in os.listdir("/proc"):
        if d.isdigit():
            try:
                stat = open(f"/proc/{d}/stat").read()
                ppid = int(stat[stat.rindex(")") + 2:].split()[1])
                kids.setdefault(ppid, []).append(int(d))
            except (OSError, ValueError):
                pass
    out, todo = [], [root]
    while todo:
        for c in kids.get(todo.pop(), []):
            out.append(c); todo.append(c)
    return out


_PRE = set(descendants())    # צאצאים שהיו לפני שהתחלנו (של ליבת המחברת, לא שלנו) – בהם לא נוגעים


def cleanup():
    """הורג כל מה שנשאר מאיתנו: קבוצות שפתחנו וצאצאים שנולדו מאז ההתחלה. מחזיר כמה נהרגו."""
    n = 0
    for g in list(_GROUPS):
        kill_group(g, grace=1.0); _GROUPS.discard(g); n += 1
    for pid in descendants():
        if pid in _PRE:
            continue
        try:
            os.kill(pid, signal.SIGKILL); n += 1
        except (ProcessLookupError, PermissionError):
            pass
    return n


def in_notebook():
    ip = sys.modules.get("IPython")
    try:
        return bool(ip and ip.get_ipython() is not None)
    except Exception:
        return False


def emit():
    """מדפיס את הסיכום וכותב אותו גם לקובץ פלט – נקרא אחרי כל שלב, כך שגם ריצה שנקטעת משאירה את מה שנמדד."""
    S["wall_s"] = round(time.time() - T0, 1)
    try:
        os.makedirs(OUT, exist_ok=True)
        json.dump(S, open(os.path.join(OUT, "summary.json"), "w"), ensure_ascii=False, indent=1)
    except OSError:
        pass
    print("SUMMARY_JSON:" + json.dumps(S, ensure_ascii=False), flush=True)


def stage1():
    """SfM. מחזיר True אם יש מודל. (לא שונה מ-v1/v2 חוץ ממיקום קובצי העבודה ומגבלת זמן על ההורדה.)"""
    S["gpu"] = sh("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader", timeout=60)[1].strip()[:120]

    # ---- data
    os.makedirs(W, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    z = os.path.join(W, "sb.zip")
    c, out = sh(f"curl -sSL --fail --max-time 600 -o '{z}' "
                "https://github.com/colmap/colmap/releases/download/3.11.1/south-building.zip", timeout=660)
    if c:       # אין curl? נופלים להורדה של פייתון (בלי מגבלת זמן כוללת)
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
    c, out = sh(f"{sys.executable} -m pip -q install pycolmap", timeout=T_PIP)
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
        S["stage"] = "sfm_failed_no_model"; return False
    k = max(maps, key=lambda i: maps[i].num_reg_images()); rec = maps[k]
    S.update({"sfm_models": len(maps), "sfm_registered": rec.num_reg_images(),
              "sfm_points3d": rec.num_points3D(),
              "sfm_reproj_err_px": round(rec.compute_mean_reprojection_error(), 3),
              "sfm_mean_track_len": round(rec.compute_mean_track_length(), 2)})
    S["_sparse"] = os.path.join(sparse, str(k)); S["_images"] = img_dir
    rec.export_PLY(os.path.join(OUT, "sparse_points.ply"))
    S["sparse_ply_mb"] = round(os.path.getsize(os.path.join(OUT, "sparse_points.ply")) / 1e6, 2)
    S["stage"] = "sfm_ok"
    return True


def find_splat_min():
    here = [os.getcwd(), "/kaggle/working"]
    if "__file__" in globals():
        here.insert(0, os.path.dirname(os.path.abspath(__file__)))
    for d in here:
        p = os.path.join(d, "splat_min.py")
        if os.path.isfile(p):
            return p
    return None


def last_json(text, tag):
    for line in reversed(text.splitlines()):
        if line.startswith(tag):
            try:
                return json.loads(line[len(tag):])
            except ValueError:
                return None
    return None


def stage2(sparse, images, run=sh):
    """Gaussian splats. כל צעד בתהליך נפרד עם מגבלת זמן; כישלון כאן לא נוגע בתוצאות שלב 1.
    כותב ל-S רק מפתחות splat_*. מחזיר True אם יש PSNR מדוד."""
    sm = find_splat_min()
    if not sm:
        S["splat"] = "no_splat_min"; S["splat_log"] = "splat_min.py לא נמצא ליד המחברת (kaggle_run.py --attach)"; return False
    py = sys.executable
    res = os.path.join(OUT, "splat"); os.makedirs(res, exist_ok=True)

    t = time.time()
    c, out = run(f"{py} -m pip -q install {GSPLAT_PIN}", timeout=T_PIP)
    S["t_splat_install_s"] = round(time.time() - t, 1)
    if c:
        S["splat"] = "install_timeout" if c == 124 else "install_failed"; S["splat_log"] = out[-700:]; return False

    t = time.time()
    c, out = run(f"{py} {sm} compile", timeout=T_COMPILE)
    S["t_splat_compile_s"] = round(time.time() - t, 1)
    j = last_json(out, "COMPILE_JSON:")
    if j: S["splat_compile"] = j
    if c:
        S["splat"] = "compile_timeout" if c == 124 else "compile_failed"; S["splat_log"] = out[-700:]; return False

    und = os.path.join(W, "undistorted")
    t = time.time()
    c, out = run(f"{py} {sm} undistort --sparse {sparse} --images {images} --out {und}", timeout=T_UNDISTORT)
    S["t_undistort_s"] = round(time.time() - t, 1)
    j = last_json(out, "UNDISTORT_JSON:")
    if c == 0 and j:
        sparse, images = j["sparse"], j["images"]; S["splat_undistorted"] = True
    else:   # ממשיכים עם התמונות המקוריות; המאמן ירשום distortion_ignored
        S["splat_undistorted"] = False; S["splat_undistort_log"] = out[-300:]

    t = time.time()
    c, out = run(f"{py} {sm} train --sparse {sparse} --images {images} --out {res}", timeout=int(SPLAT_BUDGET + T_TRAIN_MARGIN))
    S["t_splat_total_s"] = round(time.time() - t, 1)
    # התוצאה נקראת מהדיסק: result.json אם הסתיים, אחרת progress.json (מה שהספיק עד שנהרג/קרס)
    r, src = None, None
    for name in ("result.json", "progress.json"):
        try:
            r = json.load(open(os.path.join(res, name))); src = name; break
        except (OSError, ValueError):
            pass
    if r:
        for key in ("status", "stop_reason", "steps", "step", "train_s", "it_per_s", "n_gaussians", "n_train", "n_eval",
                    "image_wh", "psnr_holdout_mean", "psnr_holdout", "ssim_holdout_mean", "eval_done", "ply_mb",
                    "partial_ply_step", "gpu_peak_mem_mb", "pose_check_px", "distortion_ignored", "loss", "gsplat", "torch",
                    "compare_png", "n_init_points"):
            if key in r: S["splat_" + key] = r[key]
        S["splat_cfg"] = r.get("cfg")
    S["splat_files"] = sorted(os.listdir(res))
    if c == 0 and src == "result.json" and r.get("status") == "ok":
        S["splat"] = "ok"; S["stage"] = "splat_ok"; return True
    S["splat"] = "train_timeout" if c == 124 else "train_failed"
    if src: S["splat"] += "_partial"     # יש תוצאות חלקיות על הדיסק
    S["splat_log"] = out[-700:]
    return False


def main():
    code = 0
    try:
        ok = stage1()
    except Exception as e:
        S["error"] = f"{type(e).__name__}: {e}"[:500]; ok = False
    sparse, images = S.pop("_sparse", None), S.pop("_images", None)
    emit()                                  # סיכום שלב 1 יוצא ללוג ולדיסק לפני שמתחילים את שלב 2
    if not ok:
        code = 1
    else:
        try:
            stage2(sparse, images)
        except Exception as e:
            S["splat"] = "error"; S["splat_log"] = f"{type(e).__name__}: {e}"[:500]
    S["killed_leftovers"] = cleanup()
    emit()
    return code


if __name__ == "__main__":
    _code = main()
    sys.stdout.flush()
    if not in_notebook():       # בתוך מחברת sys.exit לא מסיים כלום (ראו למעלה) – פשוט מגיעים לסוף התא
        sys.exit(_code)
