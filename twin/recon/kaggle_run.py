"""Run one Python script as a private Kaggle notebook and record the result for labrun.

    python kaggle_run.py ping                        # read-only API check (lists 1 kernel)
    python kaggle_run.py run --slug NAME --script FILE [--attach FILE ...] [--gpu] [--internet] [--timeout S]
    python kaggle_run.py collect --slug NAME [--download DIR]   # לוג + סיכום של מחברת שכבר רצה, בלי להריץ שוב

The Kaggle credential is injected by the session's network proxy; it is never read or written here.
The script runs as the notebook's last code cell (after `pip uninstall -y torchao`, which clashes with peft).
A line `SUMMARY_JSON: {...}` printed by the script is lifted into $LAB_RUN_OUT/summary.json,
together with the kernel status, wall time and the tail of the log.

שינויים מ-02.12.2026 (אחרי ש-v2 נחסם ב-HTTP 429):
  * תשאול כל 120 ש' (במקום 30). על 429: מחכים לפי Retry-After אם השרת שלח, אחרת נסיגה מעריכית (עד 15 דקות).
    תשובה שאינה 200 כבר *לא* נקראת כסטטוס: בקוד הישן גוף שגיאה בלי שדה status התפרש כ-"QUEUED" והלולאה המשיכה עד הסוף.
  * בתום --timeout: מפסיקים לתשאל, כותבים status="poll_timeout" וקוד יציאה 2. המחברת עצמה ממשיכה לרוץ בקגל – אוספים אחר כך עם collect.
  * --attach: קבצים נוספים שנכתבים ליד המחברת (למשל splat_min.py) בתא נפרד לפני הסקריפט.
  * --download: שמות השדות נקראו מקוד הלקוח הרשמי kagglesdk 0.1.38 (PyPI), kernels/types/kernels_api_service.py:
      ApiListKernelSessionOutputRequest  → userName, kernelSlug, pageSize, pageToken
      ApiListKernelSessionOutputResponse → files[{url, fileName}], log, nextPageToken
      ApiGetKernelSessionStatusResponse  → status (QUEUED|RUNNING|COMPLETE|ERROR|CANCEL_REQUESTED|CANCEL_ACKNOWLEDGED|NEW_SCRIPT), failureMessage
    והלקוח הרשמי מוריד כל קובץ ב-GET פשוט ל-url (kaggle 2.2.5, kaggle_api_extended.py: requests.get(item.url)).
    לא אומת מול השרת החי: שהשדה files באמת מגיע בנתיב הזה, ושהפרוקסי של הסשן מתיר את שרת הקבצים. הלוגים השמורים ב-runs/
    מכילים רק את טקסט הלוג, לא את התשובה הגולמית.
"""
import argparse, base64, json, os, sys, time, urllib.request, urllib.error

API = "https://api.kaggle.com/v1/kernels.KernelsApiService/"
USER = os.environ.get("KAGGLE_USER", "arielsivkov")
OUT = os.environ.get("LAB_RUN_OUT", ".")
POLL_S = 120
BACKOFF_MAX_S = 900
ACTIVE = ("QUEUED", "RUNNING", "NEW_SCRIPT", "CANCEL_REQUESTED")
MAX_ERRORS = 6          # שגיאות רצופות שאינן 429 לפני שמוותרים


def call(method, body, timeout=120):
    """POST ל-API. מחזיר (קוד HTTP, dict). בשגיאת HTTP ה-dict מכיל error ו-retry_after (שניות, אם השרת שלח).
    שגיאת רשת → קוד 0."""
    req = urllib.request.Request(API + method, data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        return e.code, {"error": e.read().decode()[:500], "retry_after": parse_retry_after(e.headers.get("Retry-After"))}
    except (urllib.error.URLError, OSError, ValueError) as e:
        return 0, {"error": f"{type(e).__name__}: {e}"[:300]}


def parse_retry_after(v, now=None):
    """Retry-After: שניות או תאריך HTTP. מחזיר שניות (>=0) או None."""
    if not v:
        return None
    try:
        return max(0.0, float(v))
    except ValueError:
        pass
    try:
        from email.utils import parsedate_to_datetime
        return max(0.0, parsedate_to_datetime(v).timestamp() - (now if now is not None else time.time()))
    except Exception:
        return None


def write_summary(d):
    os.makedirs(OUT, exist_ok=True)
    json.dump(d, open(os.path.join(OUT, "summary.json"), "w"), indent=1, ensure_ascii=False)
    print(json.dumps(d, ensure_ascii=False)[:2000])


def ping():
    t = time.time()
    code, d = call("ListKernels", {"user": USER, "pageSize": 1})
    write_summary({"http": code, "kernels_listed": len(d.get("kernels", [])),
                   "latency_s": round(time.time() - t, 2), "api_ok": code == 200 and "kernels" in d})


def build_notebook(script, attach=()):
    """מחברת: תא ניקוי, תא שכותב את הקבצים המצורפים (base64 – בלי תלות בקסמי IPython), ואז הסקריפט."""
    cells = ["!pip -q uninstall -y torchao 2>/dev/null; echo setup-done"]
    if attach:
        files = {os.path.basename(p): base64.b64encode(open(p, "rb").read()).decode() for p in attach}
        cells.append("import base64\nfor _n, _b in " + json.dumps(files) + ".items():\n"
                     "    open(_n, 'wb').write(base64.b64decode(_b))\nprint('attached', " + json.dumps(sorted(files)) + ")")
    cells.append(script)
    return {"cells": [{"cell_type": "code", "metadata": {}, "source": c, "outputs": [], "execution_count": None} for c in cells],
            "metadata": {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"}},
            "nbformat": 4, "nbformat_minor": 4}


def poll(get_status, timeout, interval=POLL_S, first=20, sleep=time.sleep, now=time.time, log=print):
    """מתשאל עד מצב סופי או עד timeout. get_status() → (קוד HTTP, dict).
    מחזיר dict: status (הסטטוס הסופי, או "poll_timeout" / "poll_failed"), last_status, polls, http_429, waited_s.

    כללים: מחכים first שניות לתשאול הראשון ואז interval בין תשאולים. מצב סופי נחשב רק אחרי שראינו את המחברת
    פעילה (אחרת הסטטוס של הגרסה הקודמת היה מסיים מיד). 429 → Retry-After או נסיגה מעריכית, ולא נספר כשגיאה.
    לעולם לא ישנים מעבר ל-timeout.
    """
    t0 = now()
    r = {"status": "poll_timeout", "last_status": None, "polls": 0, "http_429": 0, "errors": 0}
    seen_active, n429, nerr, wait = False, 0, 0, first
    while True:
        left = timeout - (now() - t0)
        if left <= 0:
            break
        sleep(min(wait, left))
        if now() - t0 >= timeout:
            break
        code, s = get_status()
        r["polls"] += 1
        if code == 200:
            n429 = nerr = 0
            st = s.get("status", "QUEUED")   # proto3 JSON omits the default enum value: an empty 200 answer means QUEUED
            r["last_status"] = st
            log(time.strftime("%H:%M:%S"), st, flush=True)
            if st in ACTIVE:
                seen_active = True
            elif seen_active:
                r["status"] = st
                if s.get("failureMessage"): r["failure_message"] = str(s["failureMessage"])[:300]
                break
            wait = interval
        elif code == 429:
            n429 += 1; r["http_429"] += 1
            ra = s.get("retry_after")
            wait = ra if ra is not None else min(BACKOFF_MAX_S, interval * 2 ** n429)
            wait = max(wait, interval)
            log(time.strftime("%H:%M:%S"), f"HTTP 429 – מחכים {int(wait)} ש'", flush=True)
        else:
            nerr += 1; r["errors"] += 1
            log(time.strftime("%H:%M:%S"), f"HTTP {code}: {str(s.get('error'))[:120]}", flush=True)
            if nerr >= MAX_ERRORS:
                r["status"] = "poll_failed"; r["last_http"] = code
                break
            wait = min(BACKOFF_MAX_S, interval * 2 ** (nerr - 1))
    r["waited_s"] = round(now() - t0, 1)
    return r


def parse_log(raw):
    try:
        return "".join(x.get("data", "") for x in json.loads(raw or "[]"))
    except Exception:
        return str(raw or "")


def safe_name(name):
    """שם קובץ מהשרת → נתיב יחסי בטוח, או None (מוחלט / עם '..')."""
    name = str(name or "").replace("\\", "/")
    parts = [p for p in name.split("/") if p not in ("", ".")]
    if not parts or name.startswith("/") or ".." in parts:
        return None
    return os.path.join(*parts)


def fetch_url(url, dest, timeout=300):
    with urllib.request.urlopen(url, timeout=timeout) as r, open(dest + ".part", "wb") as f:
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
    os.replace(dest + ".part", dest)
    return os.path.getsize(dest)


def collect(slug, download=None, max_pages=20, fetch=fetch_url):
    """לוג + רשימת קובצי הפלט של הריצה האחרונה (בלי להריץ כלום). מחזיר (log, dict)."""
    info = {"output_files": [], "downloaded": [], "download_errors": []}
    log, token, files = "", None, []
    for _ in range(max_pages):
        body = {"userName": USER, "kernelSlug": slug}
        if token: body["pageToken"] = token
        code, o = call("ListKernelSessionOutput", body, timeout=180)
        if code != 200:
            info["output_http"] = code; info["output_error"] = str(o.get("error"))[:200]
            break
        if not log:
            log = parse_log(o.get("log"))
        files += [f for f in o.get("files") or [] if isinstance(f, dict)]
        token = o.get("nextPageToken")
        if not token:
            break
    info["output_files"] = [f.get("fileName") for f in files][:500]
    if download:
        for f in files:
            rel = safe_name(f.get("fileName"))
            if not rel or not f.get("url"):
                info["download_errors"].append({"file": f.get("fileName"), "error": "שם לא בטוח או בלי כתובת"}); continue
            dest = os.path.join(download, rel)
            os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
            try:
                info["downloaded"].append({"file": rel, "bytes": fetch(f["url"], dest)})
            except Exception as e:
                info["download_errors"].append({"file": rel, "error": f"{type(e).__name__}: {e}"[:200]})
    return log, info


def summarize(slug, status, log, extra):
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, "kernel_log.txt"), "w").write(log)
    summ = {"kernel": f"{USER}/{slug}", "status": status, **extra,
            "never_started": not log.strip() and status == "QUEUED"}
    for line in log.splitlines():
        if line.startswith("SUMMARY_JSON:"):
            try: summ.update(json.loads(line[len("SUMMARY_JSON:"):]))
            except Exception as e: summ["summary_parse_error"] = str(e)
    summ["kernel_status"] = status        # הסקריפט עצמו עלול לדרוס מפתחות; הסטטוס של קגל נשמר בנפרד
    summ["log_tail"] = log.strip().splitlines()[-15:]
    write_summary(summ)
    return summ


def run(a):
    nb = build_notebook(open(a.script).read(), a.attach or ())
    body = {"slug": f"{USER}/{a.slug}", "newTitle": a.slug, "text": json.dumps(nb), "language": "python",
            "kernelType": "notebook", "isPrivate": True, "enableGpu": a.gpu, "enableInternet": a.internet}
    t0 = time.time()
    code, d = call("SaveKernel", body)
    print("SaveKernel", code, json.dumps(d)[:300], flush=True)
    if code != 200 or d.get("error"):
        write_summary({"status": "push_failed", "http": code, "detail": str(d)[:300]}); return 1
    p = poll(lambda: call("GetKernelSessionStatus", {"userName": USER, "kernelSlug": a.slug}), a.timeout)
    status = p.pop("status")
    extra = {"wall_s": round(time.time() - t0, 1), "version": d.get("versionNumber"), "poll": p}
    if status in ("poll_timeout", "poll_failed"):
        # לא נוגעים יותר ב-API. המחברת ממשיכה בקגל; התוצאה תיאסף ב-collect.
        extra["note"] = (f"התשאול הופסק ({status}) אחרי {p['waited_s']} ש'; סטטוס אחרון: {p['last_status']}. "
                         f"לאיסוף מאוחר: python kaggle_run.py collect --slug {a.slug}")
        summarize(a.slug, status, "", extra)
        return 2
    log, info = collect(a.slug, a.download)
    summarize(a.slug, status, log, {**extra, **info})
    return 0 if status == "COMPLETE" else 1


def collect_cmd(a):
    code, s = call("GetKernelSessionStatus", {"userName": USER, "kernelSlug": a.slug})
    if code != 200:
        write_summary({"kernel": f"{USER}/{a.slug}", "status": "status_failed", "http": code,
                       "retry_after_s": s.get("retry_after"), "detail": str(s.get("error"))[:300]})
        return 3
    status = s.get("status", "QUEUED")
    log, info = collect(a.slug, a.download)
    extra = dict(info)
    if s.get("failureMessage"): extra["failure_message"] = str(s["failureMessage"])[:300]
    summarize(a.slug, status, log, extra)
    return 0 if status == "COMPLETE" else (2 if status in ACTIVE else 1)


def main(argv=None):
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("ping")
    r = sub.add_parser("run")
    r.add_argument("--slug", required=True); r.add_argument("--script", required=True)
    r.add_argument("--attach", action="append", help="קובץ שנכתב ליד המחברת (אפשר כמה)")
    r.add_argument("--gpu", action="store_true"); r.add_argument("--internet", action="store_true")
    r.add_argument("--timeout", type=int, default=5400)
    r.add_argument("--download", help="תיקייה להורדת קובצי הפלט בסיום")
    c = sub.add_parser("collect")
    c.add_argument("--slug", required=True); c.add_argument("--download", help="תיקייה להורדת קובצי הפלט")
    a = p.parse_args(argv)
    if a.cmd == "ping":
        ping(); return 0
    return run(a) if a.cmd == "run" else collect_cmd(a)


if __name__ == "__main__":
    sys.exit(main())
