"""Run one Python script as a private Kaggle notebook and record the result for labrun.

    python kaggle_run.py ping                        # read-only API check (lists 1 kernel)
    python kaggle_run.py run --slug NAME --script FILE [--gpu] [--internet] [--timeout S]

The Kaggle credential is injected by the session's network proxy; it is never read or written here.
The script runs as the notebook's only code cell (after `pip uninstall -y torchao`, which clashes with peft).
A line `SUMMARY_JSON: {...}` printed by the script is lifted into $LAB_RUN_OUT/summary.json,
together with the kernel status, wall time and the tail of the log.
"""
import argparse, json, os, sys, time, urllib.request, urllib.error

API = "https://api.kaggle.com/v1/kernels.KernelsApiService/"
USER = os.environ.get("KAGGLE_USER", "arielsivkov")
OUT = os.environ.get("LAB_RUN_OUT", ".")


def call(method, body, timeout=120):
    req = urllib.request.Request(API + method, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode()[:500]}


def write_summary(d):
    os.makedirs(OUT, exist_ok=True)
    json.dump(d, open(os.path.join(OUT, "summary.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(d, ensure_ascii=False)[:2000])


def ping():
    t = time.time()
    code, d = call("ListKernels", {"user": USER, "pageSize": 1})
    write_summary({"http": code, "kernels_listed": len(d.get("kernels", [])),
                   "latency_s": round(time.time() - t, 2), "api_ok": code == 200 and "kernels" in d})


def run(a):
    script = open(a.script).read()
    cells = ["!pip -q uninstall -y torchao 2>/dev/null; echo setup-done", script]
    nb = {"cells": [{"cell_type": "code", "metadata": {}, "source": c, "outputs": [], "execution_count": None} for c in cells],
          "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"}},
          "nbformat": 4, "nbformat_minor": 4}
    body = {"slug": f"{USER}/{a.slug}", "newTitle": a.slug, "text": json.dumps(nb), "language": "python",
            "kernelType": "notebook", "isPrivate": True, "enableGpu": a.gpu, "enableInternet": a.internet}
    t0 = time.time()
    code, d = call("SaveKernel", body)
    print("SaveKernel", code, json.dumps(d)[:300], flush=True)
    if code != 200 or d.get("error"):
        write_summary({"status": "push_failed", "http": code, "detail": str(d)[:300]}); sys.exit(1)
    status, seen_running = "?", False
    while time.time() - t0 < a.timeout:
        time.sleep(30)
        _, s = call("GetKernelSessionStatus", {"userName": USER, "kernelSlug": a.slug})
        status = s.get("status", "QUEUED")  # proto3 JSON omits the default enum value: an empty answer means QUEUED
        seen_running |= status in ("RUNNING", "QUEUED")
        print(time.strftime("%H:%M:%S"), status, flush=True)
        if status not in ("RUNNING", "QUEUED", "?") and seen_running:
            break
    wall = round(time.time() - t0, 1)
    _, o = call("ListKernelSessionOutput", {"userName": USER, "kernelSlug": a.slug}, timeout=180)
    try:
        log = "".join(x.get("data", "") for x in json.loads(o.get("log", "[]")))
    except Exception:
        log = str(o.get("log", ""))
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, "kernel_log.txt"), "w").write(log)
    summ = {"kernel": f"{USER}/{a.slug}", "status": status, "wall_s": wall, "version": d.get("versionNumber"),
            "never_started": not log.strip() and status == "QUEUED"}
    for line in log.splitlines():
        if line.startswith("SUMMARY_JSON:"):
            try: summ.update(json.loads(line[len("SUMMARY_JSON:"):]))
            except Exception as e: summ["summary_parse_error"] = str(e)
    summ["log_tail"] = log.strip().splitlines()[-15:]
    write_summary(summ)
    sys.exit(0 if status == "COMPLETE" else 1)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("ping")
    r = sub.add_parser("run")
    r.add_argument("--slug", required=True); r.add_argument("--script", required=True)
    r.add_argument("--gpu", action="store_true"); r.add_argument("--internet", action="store_true")
    r.add_argument("--timeout", type=int, default=3600)
    a = p.parse_args()
    ping() if a.cmd == "ping" else run(a)
