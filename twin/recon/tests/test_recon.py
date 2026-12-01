"""בדיקות CPU לפיילוט השחזור (שלב 2): המרת מצלמות, מדדים, PLY, לולאת האימון, המריץ של קגל, ניקוי תהליכים.

    python3 -m pytest recon/tests -q -rs          (מתוך twin/)

מה רץ איפה:
  * תמיד (numpy + pillow בלבד, רץ ב-ci.sh unit): מצלמות, PSNR, PLY, תשאול/נסיגה מול שכבת HTTP מזויפת, ניקוי תהליכים, שלב 2 של הפיילוט.
  * רק אם pycolmap מותקן: טעינה והסרת עיוות על שחזור סינתטי.
  * רק אם torch (ו-gsplat) מותקנים: SSIM, שכנים קרובים, ההטלה של gsplat עצמו, ולולאת האימון מקצה לקצה עם רסטרייזר דמה.
    (pip install torch gsplat==1.5.3 pycolmap – בלי GPU; gsplat נטען אבל לא מרנדר.)
שום דבר כאן לא מריץ את הרסטרייזר האמיתי של gsplat: הוא דורש CUDA. זה נשאר לא אומת עד ריצת GPU.
"""
import importlib, io, json, math, os, signal, sys, time, urllib.error

import numpy as np
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import splat_min as S
import kaggle_run as KR
import recon_pilot as RP

try:        # בארגז החול (וב-CI) ריבוי חוטים של torch על 4 ליבות מאט קונבולוציות קטנות פי מאות
    import torch as _torch
    _torch.set_num_threads(1)
except ImportError:
    pass

# מקרה מחושב ביד: מצלמה ב-C=(1,2,3) שמסתכלת לכיוון ‎+x של העולם.
#   R (עולם→מצלמה) = [[0,0,-1],[0,1,0],[1,0,0]],  t = -R·C
#   נקודה X=(6,2.5,2): X-C=(5,0.5,-1) → במצלמה (1, 0.5, 5) → u = 50+100·1/5 = 70, v = 40+100·0.5/5 = 50, עומק 5.
R_HAND = np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], dtype=float)
C_HAND = np.array([1.0, 2.0, 3.0])
T_HAND = -R_HAND @ C_HAND
K_HAND = np.array([[100.0, 0, 50], [0, 100.0, 40], [0, 0, 1]])
X_HAND = np.array([6.0, 2.5, 2.0])


# ------------------------------------------------------------------ מצלמות

def test_projection_hand_computed():
    vm = S.viewmat_from_colmap(R_HAND, T_HAND)
    uv, z = S.project(K_HAND, vm, X_HAND)
    assert np.allclose(uv, [[70.0, 50.0]], atol=1e-9) and np.allclose(z, [5.0])
    assert vm.shape == (4, 4) and np.allclose(vm[3], [0, 0, 0, 1])
    assert np.allclose(-vm[:3, :3].T @ vm[:3, 3], C_HAND)       # מרכז המצלמה חוזר


def test_intrinsics_models_and_scale():
    K, d = S.intrinsics_from_colmap("SIMPLE_RADIAL", [200, 80, 60, 0.05])
    assert K[0, 0] == K[1, 1] == 200 and (K[0, 2], K[1, 2]) == (80, 60) and d["k1"] == 0.05 and S.has_distortion(d)
    K, d = S.intrinsics_from_colmap("PINHOLE", [210, 220, 81, 61])
    assert (K[0, 0], K[1, 1], K[0, 2], K[1, 2]) == (210, 220, 81, 61) and not S.has_distortion(d)
    K, d = S.intrinsics_from_colmap("OPENCV", [1, 2, 3, 4, .1, .2, .3, .4])
    assert (d["k1"], d["k2"], d["p1"], d["p2"]) == (.1, .2, .3, .4)
    with pytest.raises(ValueError):
        S.intrinsics_from_colmap("FULL_OPENCV", [0] * 12)
    # תמונה בחצי רזולוציה: אותה נקודה נופלת בדיוק בחצי הקואורדינטות
    vm = S.viewmat_from_colmap(R_HAND, T_HAND)
    uv, _ = S.project(S.scale_K(K_HAND, 0.5, 0.5), vm, X_HAND)
    assert np.allclose(uv, [[35.0, 25.0]])


def test_radial_distortion_hand_computed():
    # x=0.2, y=0.1 → r²=0.05, k1=0.1 → מקדם 1.005 → u = 50+100·0.201 = 70.1, v = 40+100·0.1005 = 50.05
    uv, _ = S.project(K_HAND, np.eye(4), [[0.2 * 5, 0.1 * 5, 5.0]], {"k1": 0.1, "k2": 0, "p1": 0, "p2": 0})
    assert np.allclose(uv, [[70.1, 50.05]], atol=1e-9)


def test_holdout_every_8th_sorted():
    names = [f"P{i:04d}.JPG" for i in range(64)]
    shuffled = names[::-1]
    tr, ev = S.split_holdout(shuffled, 8)
    assert len(ev) == 8 and len(tr) == 56 and not set(tr) & set(ev)
    assert sorted(shuffled[i] for i in ev) == names[::8]


def test_scene_scale():
    assert S.scene_scale_from_centers([[0, 0, 0], [2, 0, 0], [1, 3, 0], [1, -3, 0]]) == pytest.approx(3.0)


# ------------------------------------------------------------------ מדדים וקבצים

def test_psnr_known_values():
    a = np.zeros((4, 4, 3)); b = np.full((4, 4, 3), 0.1)
    assert S.psnr(a, b) == pytest.approx(20.0, abs=1e-9)        # MSE=0.01 → 10·log10(1/0.01)
    assert S.psnr(a, np.full((4, 4, 3), 1.0)) == pytest.approx(0.0, abs=1e-9)
    assert S.psnr(a, a) == float("inf")
    assert S.psnr(a * 255, b * 255, peak=255.0) == pytest.approx(20.0, abs=1e-9)


def test_ply_roundtrip_matches_gsplat_layout(tmp_path):
    n, k = 5, 3
    rng = np.random.default_rng(0)
    means = rng.normal(size=(n, 3)); sc = rng.normal(size=(n, 3)); q = rng.normal(size=(n, 4)); op = rng.normal(size=n)
    sh0 = rng.normal(size=(n, 1, 3)); shN = rng.normal(size=(n, k, 3))
    p = str(tmp_path / "s.ply")
    nf = S.write_splat_ply(p, means, sc, q, op, sh0, shN)
    names, arr = S.read_splat_ply(p)
    assert nf == len(names) == 3 + 3 + 3 * k + 1 + 3 + 4 and arr.shape == (n, nf)
    assert names[:6] == ["x", "y", "z", "f_dc_0", "f_dc_1", "f_dc_2"] and names[-8:] == ["opacity", "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3"]
    assert np.allclose(arr[:, :3], means, atol=1e-6) and np.allclose(arr[:, 3:6], sh0[:, 0], atol=1e-6)
    # f_rest: קודם כל המקדמים של ערוץ R, אחר כך G, אחר כך B (כמו shN.permute(0,2,1) ב-gsplat.exporter)
    assert np.allclose(arr[:, 6:6 + k], shN[:, :, 0], atol=1e-6) and np.allclose(arr[:, 6 + 2 * k:6 + 3 * k], shN[:, :, 2], atol=1e-6)
    i = names.index("opacity")
    assert np.allclose(arr[:, i], op, atol=1e-6) and np.allclose(arr[:, i + 1:i + 4], sc, atol=1e-6) and np.allclose(arr[:, i + 4:], q, atol=1e-6)
    assert open(p, "rb").read().startswith(b"ply\nformat binary_little_endian 1.0\nelement vertex 5\n")
    assert not os.path.exists(p + ".tmp")


# ------------------------------------------------------------------ המריץ של קגל: תשאול ונסיגה (שעון ו-HTTP מזויפים)

class Clock:
    def __init__(self): self.t = 1000.0; self.sleeps = []
    def now(self): return self.t
    def sleep(self, s):
        assert s >= 0
        self.sleeps.append(s); self.t += s


def seq(items):
    it = iter(items); calls = []
    def get():
        calls.append(1)
        try: return next(it)
        except StopIteration: return items[-1]
    get.calls = calls
    return get


def run_poll(items, timeout=6000, **kw):
    c = Clock(); g = seq(items)
    r = KR.poll(g, timeout, sleep=c.sleep, now=c.now, log=lambda *a, **k: None, **kw)
    return r, c, g


def test_poll_normal_run_uses_120s():
    r, c, g = run_poll([(200, {}), (200, {"status": "RUNNING"}), (200, {"status": "RUNNING"}), (200, {"status": "COMPLETE"})])
    assert r["status"] == "COMPLETE" and c.sleeps == [20, 120, 120, 120] and len(g.calls) == 4
    assert KR.POLL_S == 120


def test_poll_stale_terminal_status_is_not_final():
    # מיד אחרי SaveKernel קגל עוד מחזיר את COMPLETE של הגרסה הקודמת
    r, c, g = run_poll([(200, {"status": "COMPLETE"}), (200, {"status": "RUNNING"}), (200, {"status": "ERROR", "failureMessage": "boom"})])
    assert r["status"] == "ERROR" and r["failure_message"] == "boom" and len(g.calls) == 3


def test_poll_429_honours_retry_after_and_backs_off():
    r, c, g = run_poll([(200, {"status": "RUNNING"}), (429, {"error": "x", "retry_after": 300.0}),
                        (429, {"error": "x", "retry_after": None}), (429, {"error": "x", "retry_after": None}),
                        (200, {"status": "RUNNING"}), (200, {"status": "COMPLETE"})])
    assert r["status"] == "COMPLETE" and r["http_429"] == 3
    #         ראשון, רגיל, Retry-After, נסיגה ×4 (שני 429 ברצף), ×8, חזרה לרגיל
    assert c.sleeps == [20, 120, 300, 480, 900, 120]
    # Retry-After קצר מהמרווח לא מקצר אותו
    r, c, g = run_poll([(200, {"status": "RUNNING"}), (429, {"retry_after": 5.0}), (200, {"status": "COMPLETE"})])
    assert c.sleeps == [20, 120, 120]


def test_poll_429_is_never_read_as_queued_and_stops_at_timeout():
    # הבאג של v2: גוף שגיאה בלי status נקרא "QUEUED" והתשאול נמשך כל 30 ש'. עכשיו: נסיגה, ועצירה בזמן.
    r, c, g = run_poll([(200, {"status": "RUNNING"})] + [(429, {"error": "Too Many Requests", "retry_after": None})] * 500, timeout=6000)
    assert r["status"] == "poll_timeout" and r["last_status"] == "RUNNING"
    assert sum(c.sleeps) == 6000 and r["waited_s"] == 6000        # לא ישנים מעבר לזמן
    assert len(g.calls) <= 9                                      # הקוד הישן: 200 קריאות ב-100 דקות
    assert r["http_429"] == len(g.calls) - 1


def test_poll_timeout_while_running_is_clean():
    r, c, g = run_poll([(200, {"status": "RUNNING"})], timeout=500)
    assert r["status"] == "poll_timeout" and r["last_status"] == "RUNNING"
    assert sum(c.sleeps) == 500 and max(c.sleeps) <= 120 and len(g.calls) == 4     # 20, 140, 260, 380; ב-500 עוצרים בלי קריאה


def test_poll_gives_up_after_repeated_errors():
    r, c, g = run_poll([(200, {"status": "RUNNING"})] + [(500, {"error": "x"})] * 50)
    assert r["status"] == "poll_failed" and len(g.calls) == 1 + KR.MAX_ERRORS and r["last_http"] == 500
    r, c, g = run_poll([(0, {"error": "net"}), (200, {"status": "RUNNING"}), (200, {"status": "COMPLETE"})])
    assert r["status"] == "COMPLETE" and r["errors"] == 1


def test_parse_retry_after():
    assert KR.parse_retry_after("120") == 120.0 and KR.parse_retry_after(None) is None and KR.parse_retry_after("soon") is None
    assert KR.parse_retry_after("Wed, 21 Oct 2015 07:28:00 GMT", now=1445412480.0 - 90) == pytest.approx(90.0)
    assert KR.parse_retry_after("Wed, 21 Oct 2015 07:28:00 GMT", now=2e9) == 0.0


def test_call_surfaces_retry_after_header(monkeypatch):
    import email.message
    h = email.message.Message(); h["Retry-After"] = "77"
    def boom(req, timeout=0):
        raise urllib.error.HTTPError(req.full_url, 429, "Too Many Requests", h, io.BytesIO(b"slow down"))
    monkeypatch.setattr(KR.urllib.request, "urlopen", boom)
    code, d = KR.call("GetKernelSessionStatus", {})
    assert code == 429 and d["retry_after"] == 77.0 and "slow down" in d["error"]
    def net(req, timeout=0):
        raise urllib.error.URLError("no route")
    monkeypatch.setattr(KR.urllib.request, "urlopen", net)
    assert KR.call("X", {})[0] == 0


def test_notebook_attaches_files_verbatim(tmp_path, monkeypatch):
    src = tmp_path / "src"; src.mkdir()
    payload = "# קובץ\n%%not_magic\nprint('$HOME {x}')\n".encode()
    (src / "extra.py").write_bytes(payload)
    nb = KR.build_notebook("print('main')", [str(src / "extra.py")])
    cells = [c["source"] for c in nb["cells"]]
    assert len(cells) == 3 and cells[-1] == "print('main')" and "torchao" in cells[0]
    work = tmp_path / "work"; work.mkdir(); monkeypatch.chdir(work)
    exec(cells[1], {})
    assert (work / "extra.py").read_bytes() == payload
    assert len(KR.build_notebook("x")["cells"]) == 2
    json.dumps(nb)


def fake_api(monkeypatch, tmp_path, status="COMPLETE"):
    calls = []
    def call(method, body, timeout=120):
        calls.append((method, dict(body)))
        if method == "SaveKernel":
            return 200, {"versionNumber": 7}
        if method == "GetKernelSessionStatus":
            return 200, {"status": status}
        if method == "ListKernelSessionOutput":
            if not body.get("pageToken"):
                return 200, {"log": json.dumps([{"data": "hello\n"}, {"data": 'SUMMARY_JSON:{"stage": "splat_ok", "status": "from-script"}\n'}]),
                             "files": [{"url": "https://files.example/a", "fileName": "recon_out/splat/splats.ply"},
                                       {"url": "https://files.example/evil", "fileName": "../../evil.sh"}],
                             "nextPageToken": "p2"}
            assert body["pageToken"] == "p2"
            return 200, {"files": [{"url": "https://files.example/b", "fileName": "recon_out/summary.json"}]}
        raise AssertionError(method)
    monkeypatch.setattr(KR, "call", call)
    monkeypatch.setattr(KR, "OUT", str(tmp_path / "out"))
    return calls


def test_collect_reads_log_pages_and_downloads_safely(tmp_path, monkeypatch):
    calls = fake_api(monkeypatch, tmp_path)
    got = []
    def fetch(url, dest, timeout=300):
        got.append(url); open(dest, "wb").write(b"12345"); return 5
    log, info = KR.collect("slug", str(tmp_path / "dl"), fetch=fetch)
    assert "hello" in log and info["output_files"] == ["recon_out/splat/splats.ply", "../../evil.sh", "recon_out/summary.json"]
    assert got == ["https://files.example/a", "https://files.example/b"]             # הקובץ עם ".." לא הורד
    assert [d["file"] for d in info["downloaded"]] == [os.path.join("recon_out", "splat", "splats.ply"), os.path.join("recon_out", "summary.json")]
    assert len(info["download_errors"]) == 1 and not os.path.exists(tmp_path / "evil.sh")
    assert os.path.isfile(tmp_path / "dl" / "recon_out" / "splat" / "splats.ply")
    assert KR.safe_name("/etc/passwd") is None and KR.safe_name("a/../b") is None and KR.safe_name("a/b.png") == os.path.join("a", "b.png")


def test_collect_command_never_reruns_kernel(tmp_path, monkeypatch, capsys):
    calls = fake_api(monkeypatch, tmp_path)
    rc = KR.main(["collect", "--slug", "esh27-recon-pilot-v3"])
    assert rc == 0 and "SaveKernel" not in [m for m, _ in calls]
    s = json.load(open(tmp_path / "out" / "summary.json"))
    assert s["stage"] == "splat_ok" and s["kernel_status"] == "COMPLETE" and s["status"] == "from-script"
    assert "hello" in open(tmp_path / "out" / "kernel_log.txt").read()
    # מחברת שעדיין רצה: קוד 2, בלי להעמיד פנים שהסתיימה
    fake_api(monkeypatch, tmp_path, status="RUNNING")
    assert KR.main(["collect", "--slug", "x"]) == 2


def test_run_stops_touching_api_at_timeout(tmp_path, monkeypatch, capsys):
    calls = fake_api(monkeypatch, tmp_path, status="RUNNING")
    monkeypatch.setattr(KR, "poll", lambda get, timeout, **kw: {"status": "poll_timeout", "last_status": "RUNNING", "polls": 3, "http_429": 0, "errors": 0, "waited_s": timeout})
    script = tmp_path / "s.py"; script.write_text("print(1)")
    rc = KR.main(["run", "--slug", "k", "--script", str(script), "--timeout", "600"])
    assert rc == 2 and [m for m, _ in calls] == ["SaveKernel"]            # אחרי הזמן: אף קריאה נוספת
    s = json.load(open(tmp_path / "out" / "summary.json"))
    assert s["status"] == "poll_timeout" and "collect --slug k" in s["note"] and s["poll"]["last_status"] == "RUNNING"


# ------------------------------------------------------------------ הפיילוט: תהליכים ושלב 2

def procs_with(marker):
    out = []
    for d in os.listdir("/proc"):
        if d.isdigit():
            try:
                if marker in open(f"/proc/{d}/cmdline", "rb").read().decode("utf-8", "replace"):
                    out.append(int(d))
            except OSError:
                pass
    return out


def test_sh_timeout_kills_grandchildren_and_does_not_hang(tmp_path, monkeypatch):
    # v2: בתום הזמן נהרג רק ה-shell; pip והקומפיילר שלו נשארו. כאן הנכד מחזיק גם את צינור הפלט.
    monkeypatch.setattr(RP, "W", str(tmp_path))
    marker = f"97{os.getpid()}.5"
    t = time.time()
    rc, out = RP.sh(f"echo started; (sleep {marker} &) ; sleep {marker}", timeout=1)
    assert rc == 124 and "started" in out and time.time() - t < 15
    time.sleep(0.3)
    assert procs_with(f"sleep\x00{marker}") == []
    assert RP.sh("echo ok; exit 3", timeout=20)[0] == 3 and not os.listdir(tmp_path)


def test_cleanup_kills_leftover_children(tmp_path):
    import subprocess
    marker = f"96{os.getpid()}.5"
    p = subprocess.Popen(["sleep", marker])
    assert p.pid in RP.descendants() and p.pid not in RP._PRE
    assert RP.cleanup() >= 1
    assert p.wait(timeout=5) == -signal.SIGKILL


def test_in_notebook_detection(monkeypatch):
    assert RP.in_notebook() is False
    class FakeIPython:
        @staticmethod
        def get_ipython(): return object()
    monkeypatch.setitem(sys.modules, "IPython", FakeIPython)
    assert RP.in_notebook() is True


def pilot_env(tmp_path, monkeypatch):
    monkeypatch.setattr(RP, "W", str(tmp_path / "w")); monkeypatch.setattr(RP, "OUT", str(tmp_path / "out"))
    stage1 = {"stage": "sfm_ok", "sfm_registered": 64, "sfm_points3d": 40722, "sfm_reproj_err_px": 0.292}
    monkeypatch.setattr(RP, "S", dict(stage1))
    (tmp_path / "splat_min.py").write_text("")
    monkeypatch.chdir(tmp_path)
    return stage1, os.path.join(str(tmp_path / "out"), "splat")


def test_stage2_failure_keeps_stage1(tmp_path, monkeypatch):
    stage1, res = pilot_env(tmp_path, monkeypatch)
    cmds = []
    def run(cmd, timeout=0, env=None):
        cmds.append((cmd, timeout))
        return (124, "…still compiling") if " compile" in cmd else (0, "")
    assert RP.stage2("/s", "/i", run=run) is False
    assert RP.S["splat"] == "compile_timeout" and len(cmds) == 2 and "gsplat==1.5.3" in cmds[0][0]
    assert {k: RP.S[k] for k in stage1} == stage1                  # שלב 1 לא נגעו בו
    assert "requirements" not in " ".join(c for c, _ in cmds) and "fused" not in " ".join(c for c, _ in cmds)


def test_stage2_partial_results_survive_a_killed_trainer(tmp_path, monkeypatch):
    stage1, res = pilot_env(tmp_path, monkeypatch)
    def run(cmd, timeout=0, env=None):
        if " compile" in cmd:
            return 0, 'x\nCOMPILE_JSON:{"backend_s": 412.0}\n'
        if " undistort" in cmd:
            return 0, 'UNDISTORT_JSON:{"sparse": "/u/sparse", "images": "/u/images"}\n'
        if " train" in cmd:
            assert "--sparse /u/sparse --images /u/images" in cmd and timeout == int(RP.SPLAT_BUDGET + RP.T_TRAIN_MARGIN)
            json.dump({"status": "training", "step": 2300, "n_gaussians": 150000, "partial_ply_step": 2100}, open(os.path.join(res, "progress.json"), "w"))
            open(os.path.join(res, "splats_partial.ply"), "w").write("x")
            return 124, "killed"
        return 0, ""
    assert RP.stage2("/s", "/i", run=run) is False
    assert RP.S["splat"] == "train_timeout_partial" and RP.S["splat_step"] == 2300 and RP.S["splat_partial_ply_step"] == 2100
    assert RP.S["splat_compile"] == {"backend_s": 412.0} and RP.S["splat_undistorted"] is True
    assert "splats_partial.ply" in RP.S["splat_files"] and RP.S["stage"] == "sfm_ok" and "splat_psnr_holdout_mean" not in RP.S


def test_stage2_success_and_undistort_fallback(tmp_path, monkeypatch):
    stage1, res = pilot_env(tmp_path, monkeypatch)
    def run(cmd, timeout=0, env=None):
        if " undistort" in cmd:
            return 1, "undistort crashed"
        if " train" in cmd:
            assert "--sparse /s --images /i" in cmd          # נופלים למקור כשהסרת העיוות נכשלת
            json.dump({"status": "ok", "psnr_holdout_mean": 21.5, "n_gaussians": 9, "steps": 7000, "train_s": 800.0,
                       "stop_reason": "max_steps", "distortion_ignored": True, "cfg": {"downscale": 2}}, open(os.path.join(res, "result.json"), "w"))
        return 0, ""
    assert RP.stage2("/s", "/i", run=run) is True
    assert RP.S["splat"] == "ok" and RP.S["stage"] == "splat_ok" and RP.S["splat_psnr_holdout_mean"] == 21.5
    assert RP.S["splat_undistorted"] is False and RP.S["splat_distortion_ignored"] is True and RP.S["splat_cfg"] == {"downscale": 2}
    RP.emit()
    assert json.load(open(os.path.join(RP.OUT, "summary.json")))["splat_n_gaussians"] == 9


def test_stage2_without_splat_min(tmp_path, monkeypatch):
    pilot_env(tmp_path, monkeypatch); os.remove(tmp_path / "splat_min.py")
    monkeypatch.setattr(RP, "find_splat_min", lambda: None)
    assert RP.stage2("/s", "/i", run=lambda *a, **k: (0, "")) is False and RP.S["splat"] == "no_splat_min"


# ------------------------------------------------------------------ pycolmap: שחזור סינתטי

def synth(tmp, frames=17, w=96, h=72):
    pycolmap = pytest.importorskip("pycolmap")
    o = pycolmap.SyntheticDatasetOptions()
    o.num_rigs = 1; o.num_frames_per_rig = frames; o.num_points3D = 300
    o.camera_width = w; o.camera_height = h; o.camera_params = [120, w / 2, h / 2, 0.05]      # SIMPLE_RADIAL עם עיוות
    rec = pycolmap.synthesize_dataset(o)
    sp, im = os.path.join(tmp, "sparse"), os.path.join(tmp, "images")
    os.makedirs(sp); os.makedirs(im); rec.write(sp)
    pycolmap.synthesize_images(pycolmap.SyntheticImageOptions(), rec, im)
    return rec, sp, im


def test_loader_matches_pycolmap_observations(tmp_path):
    rec, sp, im = synth(str(tmp_path))
    D = S.load_colmap(sp, im)
    assert len(D["views"]) == 17 and D["points"].shape == (300, 3) and D["colors"].dtype == np.uint8
    assert D["distorted"] is True and D["pose_check_px"] < 1e-6        # המטריצות שלנו מטילות בדיוק על התצפיות של COLMAP
    assert len(D["eval_idx"]) == 3 and len(D["train_idx"]) == 14
    v = D["views"][5]; img = rec.images[v["id"]]
    assert np.allclose(v["center"], img.projection_center(), atol=1e-9)
    # שבירה מכוונת של המוסכמה (R משוחלף) חייבת להתפוצץ בבדיקה העצמית
    uv_ok, _ = S.project(v["K"], v["viewmat"], D["points"][:50], v["dist"])
    bad = S.viewmat_from_colmap(v["viewmat"][:3, :3].T, v["viewmat"][:3, 3])
    uv_bad, _ = S.project(v["K"], bad, D["points"][:50], v["dist"])
    assert np.abs(uv_ok - uv_bad).mean() > 5


def test_hand_case_through_pycolmap_types():
    pycolmap = pytest.importorskip("pycolmap")
    rig = pycolmap.Rigid3d(pycolmap.Rotation3d(R_HAND), T_HAND)
    m = np.asarray(rig.matrix())
    uv, z = S.project(K_HAND, S.viewmat_from_colmap(m[:, :3], m[:, 3]), X_HAND)
    assert np.allclose(uv, [[70, 50]], atol=1e-9) and np.allclose(rig * X_HAND, [1, 0.5, 5])
    cam = pycolmap.Camera(model="PINHOLE", width=100, height=80, params=[100, 100, 50, 40])
    assert np.allclose(cam.img_from_cam(np.array(rig * X_HAND)), [70, 50])


def test_undistort_gives_pinhole_and_same_geometry(tmp_path):
    rec, sp, im = synth(str(tmp_path), frames=9)
    u = S.undistort(sp, im, str(tmp_path / "und"))
    D = S.load_colmap(u["sparse"], u["images"])
    assert D["distorted"] is False and D["pose_check_px"] < 1e-6 and len(D["views"]) == 9
    S.load_images(D["views"][:2], downscale=1)
    v = D["views"][0]
    assert v["img"].shape == (v["h"], v["w"], 3) and np.allclose(v["K_px"], v["K"])
    S.load_images(D["views"][:1], downscale=2)
    assert v["W"] == round(v["w"] / 2) and v["K_px"][0, 0] == pytest.approx(v["K"][0, 0] * v["W"] / v["w"])


# ------------------------------------------------------------------ torch

def test_ssim_known_values():
    torch = pytest.importorskip("torch")
    torch.manual_seed(0)
    a = torch.rand(1, 3, 24, 30, dtype=torch.float64)
    assert float(S.ssim(a, a)) == pytest.approx(1.0, abs=1e-12)
    # תמונות קבועות x=0.2, y=0.6: σ=0 → SSIM = (2xy+C1)/(x²+y²+C1) = 0.2401/0.4001
    x = torch.full((1, 3, 16, 16), 0.2, dtype=torch.float64); y = torch.full_like(x, 0.6)
    assert float(S.ssim(x, y)) == pytest.approx(0.2401 / 0.4001, abs=1e-9)
    # מול מימוש עצמאי (חלון דו-ממדי מפורש עם scipy)
    from scipy.signal import correlate2d
    b = (a + 0.2 * torch.rand_like(a)).clamp(0, 1)
    g = S._gauss_1d(); win = np.outer(g, g)
    f = lambda z: correlate2d(z, win, mode="valid")
    vals = []
    for c in range(3):
        A, B = a[0, c].numpy(), b[0, c].numpy()
        ma, mb = f(A), f(B); va, vb, cov = f(A * A) - ma * ma, f(B * B) - mb * mb, f(A * B) - ma * mb
        vals.append(((2 * ma * mb + 1e-4) * (2 * cov + 9e-4)) / ((ma * ma + mb * mb + 1e-4) * (va + vb + 9e-4)))
    assert float(S.ssim(a, b)) == pytest.approx(float(np.mean(vals)), abs=1e-10)
    assert 0 < float(S.ssim(a, b)) < 1
    b.requires_grad_(True); S.ssim(a, b).backward()
    assert float(b.grad.abs().sum()) > 0
    assert S.psnr(torch.zeros(2, 2), torch.full((2, 2), 0.1)) == pytest.approx(20.0, abs=1e-5)


def test_knn_mean_dist_bruteforce():
    torch = pytest.importorskip("torch")
    torch.manual_seed(1)
    p = torch.rand(57, 3)
    d = torch.cdist(p, p).numpy(); d.sort(1)
    ref = np.sqrt((d[:, 1:4] ** 2).mean(1))
    assert np.allclose(S.knn_mean_dist(p, k=3, chunk=10).numpy(), ref, atol=1e-5)


def test_gsplat_own_projection_agrees():
    """ההטלה של gsplat עצמו (המימוש הייחוסי ב-torch שבתוך החבילה) על ה-viewmat/K שלנו נותנת את הערך שחושב ביד."""
    torch = pytest.importorskip("torch"); pytest.importorskip("gsplat")
    from gsplat.cuda._torch_impl import _fully_fused_projection
    vm = torch.tensor(S.viewmat_from_colmap(R_HAND, T_HAND), dtype=torch.float32)[None]
    K = torch.tensor(K_HAND, dtype=torch.float32)[None]
    cov = (torch.eye(3) * 1e-4)[None]
    radii, means2d, depths, conics, _ = _fully_fused_projection(torch.tensor(X_HAND, dtype=torch.float32)[None], cov, vm, K, 100, 80)
    assert torch.allclose(means2d[0, 0], torch.tensor([70.0, 50.0]), atol=1e-4) and float(depths[0, 0]) == pytest.approx(5.0, abs=1e-5)
    assert bool((radii[0, 0] > 0).all())


def fake_rasterization(means, quats, scales, opacities, colors, viewmats, Ks, width, height, sh_degree=None, packed=False, **kw):
    """רסטרייזר דמה גזיר ל-CPU באותה חתימה ואותם מפתחות meta כמו gsplat.rasterization (packed=False).
    לא 3DGS אמיתי: כתם גאוסי איזוטרופי לכל נקודה, ערבוב מנורמל."""
    import torch
    assert viewmats.shape == (1, 4, 4) and Ks.shape == (1, 3, 3) and not packed
    assert colors.ndim == 3 and colors.shape[1] == 16 and quats.shape[1] == 4 and float(scales.detach().min()) > 0
    cam = means @ viewmats[0, :3, :3].T + viewmats[0, :3, 3]
    z = cam[:, 2].clamp_min(1e-3)
    means2d = torch.stack([Ks[0, 0, 0] * cam[:, 0] / z + Ks[0, 0, 2], Ks[0, 1, 1] * cam[:, 1] / z + Ks[0, 1, 2]], -1)[None]
    sig = (scales.mean(-1) * Ks[0, 0, 0] / z).clamp(1.0, 20.0)
    ys, xs = torch.meshgrid(torch.arange(height) + 0.5, torch.arange(width) + 0.5, indexing="ij")
    d2 = (xs[None] - means2d[0, :, 0, None, None]) ** 2 + (ys[None] - means2d[0, :, 1, None, None]) ** 2
    w = opacities[:, None, None] * torch.exp(-d2 / (2 * sig[:, None, None] ** 2)) * (cam[:, 2] > 0.01)[:, None, None]
    rgb = colors[:, 0, :] * S.SH_C0 + 0.5
    tot = w.sum(0)
    img = (w[..., None] * rgb[:, None, None, :]).sum(0) / (tot[..., None] + 0.05)
    inside = (cam[:, 2] > 0.01) & (means2d[0, :, 0] > 0) & (means2d[0, :, 0] < width) & (means2d[0, :, 1] > 0) & (means2d[0, :, 1] < height)
    radii = (torch.ceil(3 * sig).int() * inside.int())[None, :, None].repeat(1, 1, 2)
    meta = {"means2d": means2d, "radii": radii, "gaussian_ids": None, "width": width, "height": height, "n_cameras": 1}
    return img[None], (tot / (tot + 0.05))[None, ..., None], meta


@pytest.fixture(scope="module")
def synth_data(tmp_path_factory):
    pytest.importorskip("torch"); pytest.importorskip("pycolmap")
    tmp = str(tmp_path_factory.mktemp("synth"))
    rec, sp, im = synth(tmp, frames=17, w=64, h=48)
    u = S.undistort(sp, im, os.path.join(tmp, "und"))
    return u


CFG = {"downscale": 1, "progress_every": 20, "ckpt_every_s": 1e9, "budget_s": 600, "load_timeout_s": 60}


def test_train_end_to_end_cpu_with_gsplat_strategy(synth_data, tmp_path):
    """הלולאה כולה על CPU: אתחול מהנקודות, L1+SSIM, DefaultStrategy האמיתי של gsplat, שמירה, הערכה, PNG.
    מה שמזויף: רק הרסטרייזר."""
    pytest.importorskip("gsplat")
    D = S.load_colmap(synth_data["sparse"], synth_data["images"])
    out0 = str(tmp_path / "zero")
    R0 = S.train(D, out0, {**CFG, "max_steps": 160, "budget_s": 0.0}, rasterize=fake_rasterization, strategy="default", device="cpu", log=lambda *a, **k: None)
    assert R0["stop_reason"] == "time_budget" and R0["steps"] == 0 and R0["status"] == "ok"      # תקציב 0: עדיין שומר ומעריך
    out = str(tmp_path / "run")
    D = S.load_colmap(synth_data["sparse"], synth_data["images"])
    kw = {"refine_start_iter": 20, "refine_every": 20, "refine_stop_iter": 100, "grow_grad2d": 1e-7}
    R = S.train(D, out, {**CFG, "max_steps": 160, "strategy_kw": kw, "max_gaussians": 500}, rasterize=fake_rasterization, strategy="default", device="cpu", log=lambda *a, **k: None)
    assert R["status"] == "ok" and R["stop_reason"] == "max_steps" and R["steps"] == 160
    assert R["n_train"] == 14 and R["n_eval"] == 3 and len(R["psnr_holdout"]) == 3 and R["image_wh"] == [D["views"][0]["W"], D["views"][0]["H"]]
    assert math.isfinite(R["psnr_holdout_mean"]) and R["psnr_holdout_mean"] > R0["psnr_holdout_mean"] + 1.0     # האימון באמת שיפר תמונות שלא נראו
    assert R["n_init_points"] < R["n_gaussians"] <= 1000              # ה-DefaultStrategy של gsplat ציפף; התקרה (500) עצרה אותו אחרי הכפלה אחת לכל היותר
    names, arr = S.read_splat_ply(os.path.join(out, "splats.ply"))
    assert arr.shape == (R["n_gaussians"], 3 + 48 + 1 + 3 + 4) and np.isfinite(arr).all()
    from PIL import Image
    assert len(R["compare_png"]) == 3
    for p in R["compare_png"]:
        assert Image.open(os.path.join(out, p)).size == (2 * R["image_wh"][0], R["image_wh"][1])
    assert json.load(open(os.path.join(out, "result.json")))["psnr_holdout_mean"] == R["psnr_holdout_mean"]
    assert R["pose_check_px"] < 1e-6 and R["distortion_ignored"] is False


def test_train_writes_partial_results_and_survives_midrun_error(synth_data, tmp_path):
    D = S.load_colmap(synth_data["sparse"], synth_data["images"])
    out = str(tmp_path / "crash")
    n = {"i": 0}
    def flaky(*a, **k):
        n["i"] += 1
        if n["i"] == 31:
            raise RuntimeError("CUDA out of memory (מזויף)")
        return fake_rasterization(*a, **k)
    R = S.train(D, out, {**CFG, "max_steps": 200, "ckpt_every_s": 0.0, "progress_every": 10}, rasterize=flaky, strategy=None, device="cpu", log=lambda *a, **k: None)
    assert R["stop_reason"].startswith("error: RuntimeError") and R["steps"] == 30 and R["status"] == "ok"
    assert R["partial_ply_step"] >= 28 and os.path.isfile(os.path.join(out, "splats_partial.ply")) and os.path.isfile(os.path.join(out, "splats.ply"))
    assert len(R["psnr_holdout"]) == 3 and R["n_gaussians"] == R["n_init_points"]
    # תהליך שנהרג באמצע: progress.json כבר על הדיסק עם הצעד האחרון
    out2 = str(tmp_path / "killed")
    class Killed(BaseException): pass
    def dies(*a, **k):
        n["i"] += 1
        if n["i"] > 31 + 3 + 25:
            raise Killed()
        return fake_rasterization(*a, **k)
    D = S.load_colmap(synth_data["sparse"], synth_data["images"])
    with pytest.raises(Killed):
        S.train(D, out2, {**CFG, "max_steps": 200, "ckpt_every_s": 0.0, "progress_every": 10}, rasterize=dies, strategy=None, device="cpu", log=lambda *a, **k: None)
    P = json.load(open(os.path.join(out2, "progress.json")))
    assert P["status"] == "training" and P["step"] == 20 and P["partial_ply_step"] >= 20
    assert S.read_splat_ply(os.path.join(out2, "splats_partial.ply"))[1].shape[0] == P["n_gaussians"]
    assert not os.path.exists(os.path.join(out2, "result.json"))


def test_cli_parsers():
    with pytest.raises(SystemExit):
        S.main(["train"])
    assert S.default_cfg()["budget_s"] == 1200 and S.default_cfg()["holdout"] == 8 and S.GSPLAT_PIN == RP.GSPLAT_PIN
