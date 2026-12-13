"""הרצת recon_scan.py על דאטהסט פרטי בקגל והורדת התוצאות.
  python3 kaggle_scan.py run --dataset SLUG --out runs/NAME [--kernel esh27-recon-scan]
  python3 kaggle_scan.py collect --out runs/NAME [--kernel ...]     # רק איסוף תוצאות של ריצה שהסתיימה
המפתח מוזרק ע"י הפרוקסי של הסשן. דגימה כל 60 ש' עם המתנה על 429 (לקח מ-01.12: דגימה כל 30 ש' חסמה את החשבון)."""
import argparse, json, os, sys, time, urllib.request, urllib.error
API = "https://api.kaggle.com/v1/kernels.KernelsApiService/"; USER = os.environ.get("KAGGLE_USER", "arielsivkov")
def call(m, b, timeout=180):
    for attempt in range(6):
        try:
            r = urllib.request.Request(API + m, data=json.dumps(b).encode(), headers={"Content-Type": "application/json"}, method="POST")
            return 200, json.loads(urllib.request.urlopen(r, timeout=timeout).read().decode() or "{}")
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(min(300, int(e.headers.get("Retry-After") or 120) + 5)); continue
            return e.code, {"error": e.read().decode()[:500]}
    return 429, {"error": "rate limited"}
def collect(kernel, out):
    os.makedirs(out, exist_ok=True); files, tok, log = [], None, ""
    for _ in range(40):
        b = {"userName": USER, "kernelSlug": kernel}
        if tok: b["pageToken"] = tok
        c, o = call("ListKernelSessionOutput", b)
        if c != 200: print("output", c, o); break
        files += o.get("files") or []; log = log or o.get("log", ""); tok = o.get("nextPageToken")
        if not tok: break
    got = []
    for f in files:
        n = f.get("fileName", "")
        if not n.startswith("results/") or n.startswith("results/images/"): continue
        dst = os.path.join(out, os.path.basename(n))
        try: urllib.request.urlretrieve(f["url"], dst); got.append(os.path.basename(n))
        except Exception as e: print("download failed", n, e)
    try: txt = "".join(x.get("data", "") for x in json.loads(log or "[]"))
    except Exception: txt = str(log)
    open(os.path.join(out, "kernel_log_tail.txt"), "w").write(txt[-6000:])
    print("files listed:", len(files), "| downloaded:", got); return got
if __name__ == "__main__":
    p = argparse.ArgumentParser(); p.add_argument("cmd", choices=["run", "collect"]); p.add_argument("--dataset"); p.add_argument("--out", required=True)
    p.add_argument("--kernel", default="esh27-recon-scan"); p.add_argument("--timeout", type=int, default=3600); p.add_argument("--env", action="append"); p.add_argument("--owner"); p.add_argument("--scan-session"); a = p.parse_args()
    if a.cmd == "run":
        here = os.path.dirname(os.path.abspath(__file__))
        script = open(os.path.join(here, "recon_scan.py"), encoding="utf-8").read()
        if a.scan_session:   # אסימון לשעתיים לסשן אחד; המפתח הראשי נשאר במכונה הזו ולא נכנס למחברת
            key = open(os.environ.get("SCAN_EXPORT_KEY_FILE", "")).read().strip(); EX = "https://esh27-scan-export.ariel-sivkov.workers.dev"
            tok = json.loads(urllib.request.urlopen(urllib.request.Request(f"{EX}/mint?session={a.scan_session}&ttl=7200", headers={"X-Key": key, "User-Agent": "esh27-recon"}), timeout=60).read())["token"]
            a.env = (a.env or []) + [f"RECON_EXPORT_URL={EX}", f"RECON_EXPORT_TOKEN={tok}", f"RECON_SESSION={a.scan_session}"]
        if a.env: script = "import os\n" + "".join(f"os.environ[{k!r}] = {v!r}\n" for k, v in (kv.split("=", 1) for kv in a.env)) + script
        cells = []
        vi_path = os.path.join(here, "video_ingest.py")
        if os.path.isfile(vi_path):
            import base64
            b64 = base64.b64encode(open(vi_path, "rb").read()).decode("ascii")
            cells.append({"cell_type": "code", "metadata": {}, "source": f"import base64\nopen('video_ingest.py', 'wb').write(base64.b64decode({b64!r}))\n", "outputs": [], "execution_count": None})
        cells.append({"cell_type": "code", "metadata": {}, "source": script, "outputs": [], "execution_count": None})
        nb = {"cells": cells,
              "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"}}, "nbformat": 4, "nbformat_minor": 4}
        c, d = call("SaveKernel", {"slug": f"{USER}/{a.kernel}", "newTitle": a.kernel, "text": json.dumps(nb), "language": "python", "kernelType": "notebook",
                                   "isPrivate": True, "enableGpu": False, "enableInternet": True, "datasetDataSources": [f"{a.owner or USER}/{a.dataset}"] if a.dataset else []})
        print("SaveKernel", c, json.dumps(d)[:300], flush=True)
        if c != 200 or d.get("error"): sys.exit(1)
        t0 = time.time(); st = "?"; seen = False
        while time.time() - t0 < a.timeout:
            time.sleep(60); _, s = call("GetKernelSessionStatus", {"userName": USER, "kernelSlug": a.kernel}); st = s.get("status", "QUEUED")
            seen |= st in ("RUNNING", "QUEUED"); print(time.strftime("%H:%M:%S"), st, flush=True)
            if st not in ("RUNNING", "QUEUED", "?") and seen: break
        print("status", st, "wall", round(time.time() - t0))
    collect(a.kernel, a.out)
