#!/usr/bin/env bash
# השומר – משמרת מקומית: מגיש את העולם מהעותק שבתיקייה הזאת, עם אריחי ירושלים מקומיים, מריץ סיור וכותב דוח.
# מיועד לסשן ענן שאין לו גישה לרשת הפתוחה (githack חסום שם), וגם להרצה ידנית.
#   bash twin/integration/tools/shomer/night.sh [out-dir]
# משתני סביבה: IL_DIR = תיקיית il קיימת (nat.json + tiles/v + tiles/t) → מדלגים על המשיכה מהענף israel-data.
#               PORT (ברירת מחדל 8942) · NODE_PATH (ברירת מחדל /opt/npm-tools/node_modules)
# קוד יציאה: 0 = הסיור רץ (גם אם יש ממצאים – קוראים את הדוח) · 2 = הסיור עצמו לא הצליח לרוץ.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"; TWIN="$(cd "$HERE/../../.." && pwd)"; REPO="$(cd "$TWIN/.." && pwd)"
OUT="${1:-/tmp/shomer/out}"; PORT="${PORT:-8942}"; WORK=/tmp/shomer
mkdir -p "$OUT" "$WORK/serve"
if [ -z "${IL_DIR:-}" ]; then
  IL_SRC="$WORK/il-src"
  if [ ! -f "$IL_SRC/il/nat.json" ]; then
    rm -rf "$IL_SRC"
    git clone -q --depth 1 --filter=blob:none --no-checkout --branch israel-data "$(git -C "$REPO" config --get remote.origin.url)" "$IL_SRC" || { echo "‼ משיכת הענף israel-data נכשלה"; exit 2; }
    git -C "$IL_SRC" sparse-checkout init --no-cone
    # רק אזור ירושלים (מסגרת הדגימה: מזרח 208–232 ק"מ, צפון 620–649 ק"מ) – כ-11MB במקום כל הארץ
    printf '%s\n' '/il/nat.json' '/il/tiles/*/20[89]_6[2-4]*' '/il/tiles/*/21[0-9]_6[2-4]*' '/il/tiles/*/22[0-9]_6[2-4]*' '/il/tiles/*/23[0-2]_6[2-4]*' > "$IL_SRC/.git/info/sparse-checkout"   # נתיב מלא: rev-parse --git-path מחזיר נתיב יחסי לתיקיית המאגר, לא לתיקייה שממנה רצים
    git -C "$IL_SRC" checkout -q israel-data || { echo "‼ הוצאת האריחים נכשלה"; exit 2; }
  fi
  IL_DIR="$IL_SRC/il"
fi
[ -f "$IL_DIR/nat.json" ] || { echo "‼ אין nat.json ב-$IL_DIR"; exit 2; }
ln -sfn "$TWIN/integration/world" "$WORK/serve/world"; ln -sfn "$IL_DIR" "$WORK/serve/il"
if curl -sf -o /dev/null "http://127.0.0.1:$PORT/"; then echo "‼ הפורט $PORT תפוס – שרת אחר היה מגיש תיקייה אחרת"; exit 2; fi
# שרת ישירות ברקע ונסגר ביציאה (אותה שיטה כמו ב-ci.sh; בלי תת-מעטפת יתומה שמחזיקה את הפלט)
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$WORK/serve" </dev/null >/dev/null 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
UP=0; for i in $(seq 1 30); do curl -sf -o /dev/null "http://127.0.0.1:$PORT/world/index.html" && { UP=1; break; }; sleep 0.5; done
[ "$UP" = 1 ] || { echo "‼ השרת המקומי לא עלה"; exit 2; }
NODE_PATH="${NODE_PATH:-/opt/npm-tools/node_modules}" timeout 900 node "$HERE/patrol.js" "http://127.0.0.1:$PORT/world/index.html?globe=0&natbase=/il/" "$OUT" --local-tiles > "$OUT/patrol.log" 2>&1
RC=$?; tail -n 2 "$OUT/patrol.log"
[ "$RC" -le 1 ] && exit 0; echo "‼ הסיור לא רץ עד הסוף (קוד $RC) – ראה $OUT/patrol.log"; exit 2
