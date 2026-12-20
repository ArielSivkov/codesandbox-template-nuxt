#!/usr/bin/env bash
# בדיקה אוטומטית אחת לעולם התאום (משימה 3 בתור). אותו סקריפט רץ מקומית וב-GitHub Actions.
#   bash twin/integration/tools/ci.sh unit     → בדיקות בלי דפדפן (pytest, test-sim, פיזיקה, ITM, סנכרון עותקים, שחמט)
#   bash twin/integration/tools/ci.sh browser  → בדיקות עשן ופיזיקה בדפדפן ב-360×800 (game + integration)
#   bash twin/integration/tools/ci.sh canary   → שבירה מכוונת: מוודא שהבדיקות *נכשלות* כשהקוד שבור (יוצא 0 רק אם השער תפס את השבירה)
# קוד יציאה ≠ 0 = נכשל.
set -u
SELF="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
cd "$(dirname "$0")/../.."   # twin/
export PYTHONDONTWRITEBYTECODE=1   # סבב 30 בענן: קבצי __pycache__ במאגר השתנו בכל הרצה ולכלכו את git status
FAIL=0
run() { local name="$1"; shift; echo "::group::$name"; "$@"; local rc=$?; echo "::endgroup::"; if [ $rc -ne 0 ]; then echo "נכשל: $name (קוד $rc)"; FAIL=1; else echo "עבר: $name"; fi; }

unit() {
  run "pytest צינור + מודיעין" python3 -m pytest pipeline/tests imint -q
  run "סימולציה (שמש מול NREL SPA, רחפן, רוח)" node game/tools/test-sim.js
  run "פיזיקה קנונית (שמש מול SPA)" bash -c 'cd physics && node --test'
  run "רשת ישראל ITM" python3 game/tools/test-itm.py
  run "קנה מידה מדף A4 לשחזור (זיהוי, שילוש, כיול σ, מוסכמות pycolmap; סינתטי, ~2 דק')" python3 recon/test_scale_a4.py
  run "שמיים: dist עדכני מול src" node sky/tools/build.mjs --check
  run "שמיים (ירח וכוכבי לכת מול Skyfield, זמני היום, לוח עברי, תוסף)" bash -c 'cd sky && node --test test/*.test.mjs'
  run "סקריפטי .sh נשמרים עם LF (CRLF שובר bash בלינוקס)" node integration/tools/test-sh-lf.js
  run "שומרי סבב 4 (ITM זהב, NFC לחדר, גבולות מוקדי כוח, קו רוחב)" node integration/tools/test-guards-r4.js
  run "שומרי סבב 4ב (מארח מקומי, פנסים ברצועת תפר האריחים)" node integration/tools/test-guards-r4b.js
  run "תיקוני לילה (2,412 בדיקות; לא היה ב-CI – 8 נכשלו בלינוקס עד סבב 26 בענן)" node integration/tools/test-night-fixes.js
  run "שומרי סבב 5 בענן (קרקע רחוקה, שקלול GPS, FSPL, מקור צף, מאחד קריאות ציור, לידו)" node integration/tools/test-guards-r5.js
  run "שומרי סבב 6 בענן (מאחד הציור אופה אביזרי lab סטטיים; three.min.js אמיתי)" node integration/tools/test-guards-r6.js
  run "מודול הצמחייה (פנולוגיה, תקציב טלפון, כרטיס רחוק אחד לכל המינים; לא היה ב-CI עד סבב 78 בענן)" bash -c 'cd vegetation && node --test test/vegetation.test.mjs'
  run "שומרי סבב 7 בענן (כבידה וצובר זמן, היסט MAPI, תקציב מושל הים, IDW, צעד EKF)" node integration/tools/test-guards-r7.js
  run "סנכרון עותקים (0 הבדלים)" node integration/tools/sync-copies.js --check
  run "גבהי שון מול המקור המדוד" node integration/tools/test-sean-heights.js
  run "עקיפת גובה נושאת σ, קומות ומקור משלה (כרטיס הבניין)" node integration/tools/test-override-sigma.js
  run "17 מגדלי אשדוד באריחי integration מול הטבלה (AGL, σ, מקור, עקביות 4 עותקים)" node integration/tools/test-ashdod-17-towers.js
  run "כניסת הצגה (?pres=1)" node integration/tools/test-pres.js
  run "מרובה משתתפים: לוגיקת הלקוח + שרת החדר עם שקעים מדומים (החלקה, ניקוי, קצב, הצפה, התחזות, חדר מלא)" node integration/tools/test-mp.js
  run "מרובה משתתפים: WebSocket אמיתי מול worker.js דרך הממסר המקומי (לחיצת יד, מגבלות, ניתוקים, שגיאת מיקום)" node integration/tools/test-mp-relay.js
  run "מרובה משתתפים בלי שרת (P2P): בחירת מארח, הצפנה מהשם, ממסר איתות מקומי" node integration/tools/test-mp-p2p.js
  run "אורות לילה: בלי גבול חד (דעיכת פנסים בקצה, קרקע 70→90 מ')" node integration/tools/test-night-fade.js
  run "אורות לילה: בלי ספירה כפולה (פנס בשיידר → כתם מוחלש, דעיכה בקצה K)" node integration/tools/test-night-double.js
  run "אורות לילה: זוהר ראש הפנס מול צילומי אריאל (ΔE ≤ 3)" node integration/tools/test-night-color.js
  run "מראה שכונת הארז ומועדון השחמט מול צילומי אריאל (חבילה 033)" node integration/tools/test-haerez-look.js
  run "lab 84–99: dispose משחרר הכול (בדיקת ענן מתוקנת)" node integration/tools/test-lab-dispose.js
  run "lab 84–99: לכל היותר 4 רשתות לאדפטר (בדיקת ענן)" node integration/tools/test-lab-drawcalls.js
  run "lab: גבולות הארז, מזהים, InstancedMesh מלא, בלי גלובלים, placeITM, תגי script (6 בדיקות ענן מאוחדות)" node integration/tools/test-lab-checks.js
  run "נעילת GPS בכניסה: קריאה גסה/ישנה לא נכנסת, לא ננעלים על קריאה אחת, הדיוק המוצג = הקריאה הטובה" node integration/tools/test-gpslock.js
  run "שערי כניסה (ירושלים): מזהים, כינויים, קישור, כיוון מבט, יציאה מבניין, בתוך הכיסוי הארצי" node integration/tools/test-gates.js
  run "סצנת הכותל: 28 נדבכים (7+4+17) שסכומם גובה הקיר, אבנים בלי תפר, הפאה המערבית מהטביעה האמיתית, מעטפת, מקור לכל עובדה" node integration/tools/test-kotel.js
  run "שחמט: המנוע מול perft (פתיחה, Kiwipete, ep, הכתרות) + SAN" node integration/tools/test-chess-engine.js
  run "שחמט: המנטור (סיווג, כלי תלוי, מט שהוחמץ, רמז בשני שלבים, סיכום, בלי רשת ובלי מספר דירוג)" node integration/tools/test-chess-mentor.js
  run "שחמט: כל פתרונות מסלול האימון מאומתים ע\"י המנוע" node integration/tools/test-chess-lessons.js
  run "השוואה למציאות – תנוחה: מצפן+כובד → כיוון/עלרוד/גלגול (לאורך, לרוחב, מעבר 0/360, מבט למעלה/למטה), מסנן מעגלי, שדה ראייה" node integration/tools/test-compare-pose.js
  run "השוואה למציאות – כיסוי: טבעת כיוונים, חזיתות (גב/הסתרה/מרחק/זווית), ספי 'נסרק טוב', צילום אוטומטי, הבדל 3×3, zip מול פייתון" node integration/tools/test-compare-cov.js
  run "שמע (צעדים רגועים, מנועים, אווירה; העותקים בעולם זהים למקור)" bash -c 'cd audio && node --test test/audio.test.mjs && for f in audio.js audio-core.js; do cmp -s $f ../integration/world/mods/audio/$f && cmp -s $f ../preview/world/mods/audio/$f || { echo "‼ עותק שמע שונה: $f"; exit 1; }; done'
  run "שפיות העולם: פנסים לא על הכביש, רוחב לכל סוג דרך (בקשת אריאל 02.12)" node integration/tools/test-sanity.js
  run "שחזור תלת־ממד, שלב 2 על CPU (מצלמות, PSNR, PLY, תשאול קגל עם נסיגה, ניקוי תהליכים; torch/pycolmap – רק אם מותקנים)" python3 -m pytest recon/tests -q -rs -p no:cacheprovider
  run "סורק וידאו קצר וחופף (Q13: חדות, חפיפה, בחירת פריימים)" node scan/test-video-clip.js --unit
  run "שער סשן סריקה ווידאו (Q13)" python3 recon/session_gate.py
  run "100 מוקדי הכוח: נתונים, צבעים, כרטיס, מצב עיר, בלי אתרים ביטחוניים" node integration/tools/test-power-centers.js
  run "תג גרסה אמיתי + שער תקציב 250k/120 (משימה 6)" node integration/tools/test-version-budget.js
  run "שרתי בדיקת הדפדפן נסגרים (בלי תקיעה בצינור)" servers_selftest
}

start_servers() {
  # שרתים ישירות ברקע (בלי "(cd X && ... &)": שם תת-מעטפת יתומה מחזיקה את stdout/stderr של הסקריפט,
  # וכל "ci.sh browser | tail" נתקע לנצח אחרי שהבדיקות כבר עברו). נסגרים ביציאה מהסקריפט.
  if curl -sf -o /dev/null "http://localhost:$G/" || curl -sf -o /dev/null "http://localhost:$I/"; then
    echo "‼ הפורט $G או $I כבר תפוס – שרת ישן היה מגיש תיקייה אחרת"; return 1; fi
  python3 -m http.server $G --directory game </dev/null >/dev/null 2>&1 & SRV_PIDS="$!"
  python3 -m http.server $I --directory integration </dev/null >/dev/null 2>&1 & SRV_PIDS="$SRV_PIDS $!"
  trap 'kill $SRV_PIDS 2>/dev/null' EXIT
  for i in $(seq 1 30); do curl -sf -o /dev/null http://localhost:$G/index.html && curl -sf -o /dev/null http://localhost:$I/world/index.html && return 0; sleep 0.5; done
  echo "‼ השרתים לא עלו"; return 1
}

servers_selftest() {
  # בדיקה בלי דפדפן: הסקריפט חייב להסתיים גם כשהפלט שלו בצינור, ולא להשאיר שרתים
  local G=8951 I=8952 t0=$SECONDS
  # הצינור חייב להיסגר תוך 10 ש' מסוף הסקריפט; אחרת תהליך יתום מחזיק אותו (כמו התקיעה מ-24.11)
  timeout 30 bash "$SELF" _servers_only "$G" "$I" | timeout 40 cat >/dev/null; local rc=${PIPESTATUS[0]} rcp=${PIPESTATUS[1]}
  if [ "$rcp" -eq 124 ]; then echo "‼ הצינור לא נסגר – תהליך יתום מחזיק את הפלט"; pkill -f "http.server $G" 2>/dev/null; pkill -f "http.server $I" 2>/dev/null; return 1; fi
  if [ "$rc" -ne 0 ]; then echo "‼ הפעלת השרתים נכשלה (קוד $rc)"; return 1; fi
  sleep 0.3
  if curl -sf -o /dev/null "http://localhost:$G/" || curl -sf -o /dev/null "http://localhost:$I/"; then echo "‼ נשאר שרת יתום אחרי היציאה"; return 1; fi
  echo "שרתי הבדיקה: עלו, נסגרו ביציאה, הצינור נסגר ($((SECONDS-t0)) ש')"
}

browser() {
  local G=8931 I=8940
  start_servers || { FAIL=1; return; }
  # nat=0: בלי אריחי כל הארץ מ-githack – הבדיקה תלויה רק בקבצים שבענף
  run "עשן game" node game/tools/smoke.js "http://localhost:$G/index.html?auto&nat=0"
  run "פיזיקה בדפדפן (הליכה, רכב)" node game/tools/test-phys.js "http://localhost:$G/index.html?auto&nat=0"
  run "יכולות רחוב" node game/tools/test-features.js "http://localhost:$G/index.html?auto&nat=0"
  run "GPS" node game/tools/test-gps.js "http://localhost:$G/index.html?nat=0"
  run "עשן integration (העולם החי)" node integration/tools/smoke.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "נעילת GPS בעולם החי (GPS מדומה: ננעל ונכנס במיקום, מחוץ לאזור, בלי הרשאה)" node integration/tools/test-gps-world.js "http://localhost:$I/world/index.html?nat=0"
  run "שפיות העולם בדפדפן: בלי צמחים/רמזורים על הכביש, עצי חצר לא בבית, רכב לא בתוך רכב/בניין" node integration/tools/test-sanity-browser.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "כפתורי המסך לא מכוסים בטלפון (360×800 ו-412×915; תווית SpaceX לא על מצב התנועה/⋯/☰; ממצא השומר)" node integration/tools/test-hud-overlap.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "תווית הגובה ב-HUD אומרת אמת בכל מצב (מעל הקרקע/הים מול המספר; רחפן וסילון הציגו גובה מעל הקרקע כ\"מעל הים\")" node integration/tools/test-hud-alt.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "נגישות בסיסית (בלי מזהים כפולים, לכל כפתור/שדה שם נגיש, במסך ובכל הגיליונות)" node integration/tools/test-a11y.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "עמדת השחמט (לשבת, מהלך, תשובת מנוע, מנטור, לקום – העולם חוזר בדיוק)" node integration/tools/test-chess-browser.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "מצב השוואה למציאות (מצלמה, GPS ומצפן מדומים: שני חצאים חיים, העולם עוקב אחרי המצפן, זוג נשמר עם מטא־דאטה, טבעת כיסוי, יציאה מחזירה הכול)" node integration/tools/test-compare-world.js "http://localhost:$I/world/index.html?nat=0"
  run "באג משחק: שער יפו כשאריחי היעד לא נטענים → חוזרים למקום עם הודעה, לא עולם ריק" node integration/tools/test-gates-fail-browser.js "http://localhost:$I/world/index.html?auto"
  run "באג משחק: שולחן השחמט – משחק גמור מהשמירה → משחק חדש; משחק באמצע → להמשיך/חדש" node integration/tools/test-chess-resume-browser.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "באג משחק: מצלמה לא נכנסת לבניינים (רכב ורחפן, שלושת המבטים, צמוד לקיר)" node integration/tools/test-camera-walls-browser.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "באג משחק: רכב מוצב על הכביש הקרוב · שורות HUD מקופלות לא נחתכות" node integration/tools/test-playtest-browser.js "http://localhost:$I/world/index.html?auto&nat=0"
  run "תג גרסה + שער תקציב בדפדפן (<=250k משולשים / <=120 קריאות ציור + קנרית חריגה)" node integration/tools/test-budget-gate.js "http://localhost:$I/world/index.html?auto&nat=0&nointro&tier=low" --canary
  run "tier=medium: קריאות ציור ≤172 (תקציב medium של host.js 150 × סף ההתראה 1.15; סבב 98 בענן – היה 160 לפני סבב 90)" node integration/tools/drawcall-survey.js "auto&nat=0&nointro&tier=medium" --max-calls 172
  run "שבירה מכוונת בדפדפן: עולם שמפסיק לצייר אחרי כשל תוסף נתפס" fault_canary
}

fault_canary() {
  # עותק זמני של integration שבו סצנת העולם לא מצוירת יותר אחרי כשל תוסף (הלולאה ואפיות לא-למסך ממשיכות).
  # הבדיקה הישנה (renderer.info.render.frame) יכלה לעבור על השבירה הזו; החדשה חייבת להיכשל עליה עם 0 ציורים.
  local P=8953 pid rc up=0 H
  if curl -sf -o /dev/null "http://localhost:$P/"; then echo "‼ הפורט $P כבר תפוס – שרת ישן היה מגיש עותק אחר"; return 1; fi
  CANARY_T=$(mktemp -d); cp -r integration "$CANARY_T"/
  H="$CANARY_T/integration/world/host/host.js"
  sed -i 's#const r = G.renderer, orig = r.render.bind(r);#const r = G.renderer, orig0 = r.render.bind(r), orig = (s, c) => { if (faults.length \&\& s === G.scene) return; return orig0(s, c); };#' "$H"
  if cmp -s "$H" integration/world/host/host.js; then echo "‼ השבירה המכוונת לא הוחלה (host.js השתנה?)"; rm -rf "$CANARY_T"; return 1; fi
  python3 -m http.server $P --directory "$CANARY_T/integration" </dev/null >/dev/null 2>&1 & pid=$!
  SRV_PIDS="${SRV_PIDS:-} $pid"; trap 'kill $SRV_PIDS 2>/dev/null; rm -rf "${CANARY_T:-/nonexistent}"' EXIT
  for i in $(seq 1 30); do if curl -sf -o /dev/null "http://localhost:$P/world/index.html"; then up=1; break; fi; sleep 0.5; done
  if [ $up -ne 1 ] || ! kill -0 $pid 2>/dev/null; then echo "‼ הקנרית עצמה נשברה: שרת העותק השבור לא עלה"; kill $pid 2>/dev/null; rm -rf "$CANARY_T"; return 1; fi
  SMOKE_ONLY=fault node integration/tools/smoke.js "http://localhost:$P/world/index.html?auto&nat=0" > "$CANARY_T/out.txt" 2>&1; rc=$?
  kill $pid 2>/dev/null; wait $pid 2>/dev/null
  grep -E "ממשיך לצייר|הושבת לבד|הספיק רק" "$CANARY_T/out.txt" | sed 's/^/  [קנרית – עותק שבור בכוונה] /'
  if [ $rc -ne 0 ] && grep -q "^FAIL העולם ממשיך לצייר אחרי הכשל (0 ציורי סצנה ב-10 פריימים" "$CANARY_T/out.txt" && grep -q "^ok   תוסף שבור בכוונה הושבת לבד" "$CANARY_T/out.txt"; then
    echo "✓ עולם שהפסיק לצייר נתפס (הבדיקה נכשלה כמצופה)"; rm -rf "$CANARY_T"; return 0; fi
  if ! grep -q "ממשיך לצייר" "$CANARY_T/out.txt"; then echo "‼ הקנרית עצמה נשברה: הבדיקה לא הגיעה לשלב הציור (קוד $rc)"; else echo "‼ השער לא תפס עולם שהפסיק לצייר אחרי כשל תוסף (קוד $rc)"; fi
  tail -5 "$CANARY_T/out.txt"; rm -rf "$CANARY_T"; return 1
}

canary() {
  # עובד על עותק זמני של הקבצים – לא משנה את הענף
  local T; T=$(mktemp -d); cp -r VERSION.json game integration preview physics aviation weather sky vegetation "$T"/ 2>/dev/null; cd "$T"
  local caught=0
  # בקרה: בעותק הזמני, לפני השבירה, הכול חייב לעבור (אחרת "נתפס" היה שקר – למשל קובץ חסר)
  if ! node game/tools/test-sim.js >/dev/null 2>&1 || ! node integration/tools/sync-copies.js --check >/dev/null 2>&1 || ! node sky/tools/build.mjs --check >/dev/null 2>&1; then
    echo "‼ בקרה נכשלה: העותק הזמני לא עובר לפני השבירה"; cd - >/dev/null; rm -rf "$T"; FAIL=1; return; fi
  echo "✓ בקרה: לפני השבירה test-sim, sync --check ו-build --check של השמיים עוברים"
  # 1) שבירה פיזיקלית: שבירת אור באופק מוקטנת פי 10, מסונכרנת לכל העותקים → test-sim חייב להיכשל
  sed -i 's#-20.774 / Math.tan#-2.0774 / Math.tan#' integration/world/js/sim.js
  node integration/tools/sync-copies.js >/dev/null
  if node game/tools/test-sim.js >/dev/null 2>&1; then echo "‼ השער לא תפס שבירה פיזיקלית בשמש"; else echo "✓ שבירה פיזיקלית נתפסה (test-sim נכשל כמצופה)"; caught=$((caught+1)); fi
  # 2) סטיית עותק: שינוי ידני בעותק preview בלבד → sync --check חייב להיכשל
  echo "// שבירה מכוונת" >> preview/world/js/itm.js
  if node integration/tools/sync-copies.js --check >/dev/null 2>&1; then echo "‼ השער לא תפס סטיית עותק"; else echo "✓ סטיית עותק נתפסה (sync --check נכשל כמצופה)"; caught=$((caught+1)); fi
  # 3) שמיים: שינוי ב-src בלי לבנות מחדש את dist → build.mjs --check חייב להיכשל
  sed -i 's#export const D2R = Math.PI / 180;#export const D2R = Math.PI / 180.0001;#' sky/src/time.js
  if node sky/tools/build.mjs --check >/dev/null 2>&1; then echo "‼ השער לא תפס dist ישן של השמיים"; else echo "✓ dist ישן של השמיים נתפס (build --check נכשל כמצופה)"; caught=$((caught+1)); fi
  # 4) שרתים יתומים: החזרת הדפוס הישן "(cd X && python3 -m http.server &)" → בדיקת השרתים חייבת להיכשל (תקיעה בצינור)
  sed -i 's#^  python3 -m http.server $G --directory game </dev/null >/dev/null 2>&1 & SRV_PIDS="$!"#  (cd game \&\& python3 -m http.server $G >/dev/null 2>\&1 \&); SRV_PIDS=""#' integration/tools/ci.sh
  if bash integration/tools/ci.sh _selftest >/dev/null 2>&1; then echo "‼ השער לא תפס שרת יתום שתוקע את הצינור"; else echo "✓ שרת יתום נתפס (בדיקת השרתים נכשלה כמצופה)"; caught=$((caught+1)); fi
  pkill -f "http.server 8951" 2>/dev/null
  # 5) מצב השוואה: כיוון המצלמה בלי תיקון זווית המסך (טלפון לרוחב) → test-compare-pose חייב להיכשל
  if ! node integration/tools/test-compare-pose.js >/dev/null 2>&1 || ! node integration/tools/test-compare-cov.js >/dev/null 2>&1; then echo "‼ בקרה נכשלה: בדיקות מצב ההשוואה לא עוברות לפני השבירה"; else
    sed -i 's#const t = (norm360(Math.round((screenAngle || 0) / 90) \* 90)) \* D2R#const t = 0#' integration/world/js/comparepose.js
    if cmp -s integration/world/js/comparepose.js "$OLDPWD/integration/world/js/comparepose.js"; then echo "‼ השבירה המכוונת בתנוחה לא הוחלה (comparepose.js השתנה?)";
    elif node integration/tools/test-compare-pose.js >/dev/null 2>&1; then echo "‼ השער לא תפס תנוחה בלי תיקון זווית המסך"; else echo "✓ תנוחה בלי תיקון זווית המסך נתפסה (test-compare-pose נכשל כמצופה)"; caught=$((caught+1)); fi
    # 6) מצב השוואה: חזית מוסתרת מאחורי בניין אחר נספרת כ"נסרקה" → test-compare-cov חייב להיכשל
    sed -i 's#if (core.blocked(cam.x, cam.z, px, pz, blds, { id: b.id, i: e.i })) continue;##' integration/world/js/comparecov.js
    if cmp -s integration/world/js/comparecov.js "$OLDPWD/integration/world/js/comparecov.js"; then echo "‼ השבירה המכוונת בכיסוי לא הוחלה (comparecov.js השתנה?)";
    elif node integration/tools/test-compare-cov.js >/dev/null 2>&1; then echo "‼ השער לא תפס חזית מוסתרת שנספרת"; else echo "✓ חזית מוסתרת שנספרת נתפסה (test-compare-cov נכשל כמצופה)"; caught=$((caught+1)); fi
  fi
  # 7–8) משימה 6: תג גרסה עם קומיט ישן (c0dec4f) והרחבת תקציב מעל 250k → test-version-budget חייב להיכשל
  if ! node integration/tools/test-version-budget.js >/dev/null 2>&1; then echo "‼ בקרה נכשלה: test-version-budget לא עובר לפני השבירה"; else
    cp integration/world/js/version-meta.js "$T/version-meta.bak"
    sed -i 's#"commit": "[^"]*"#"commit": "c0dec4f"#' integration/world/js/version-meta.js
    if node integration/tools/test-version-budget.js >/dev/null 2>&1; then echo "‼ השער לא תפס חזרה לקומיט ישן c0dec4f"; else echo "✓ חזרה לקומיט ישן c0dec4f נתפסה (test-version-budget נכשל כמצופה)"; caught=$((caught+1)); fi
    mv "$T/version-meta.bak" integration/world/js/version-meta.js
    sed -i 's#"scene_max_triangles": 250000#"scene_max_triangles": 300000#' VERSION.json
    if node integration/tools/test-version-budget.js >/dev/null 2>&1; then echo "‼ השער לא תפס פריצת תקרת 250k משולשים"; else echo "✓ פריצת תקרת 250k משולשים נתפסה (test-version-budget נכשל כמצופה)"; caught=$((caught+1)); fi
  fi
  cd - >/dev/null; rm -rf "$T"
  [ $caught -eq 8 ] || FAIL=1
}

case "${1:-unit}" in
  _servers_only) G=$2; I=$3; start_servers; exit $? ;;
  _selftest) servers_selftest; exit $? ;;
  _fault_canary) fault_canary; exit $? ;;
  unit) unit ;; browser) browser ;; canary) canary ;;
  all) unit; browser; canary ;;
  *) echo "שימוש: ci.sh unit|browser|canary|all"; exit 2 ;;
esac
[ $FAIL -eq 0 ] && echo "הכול עבר" || echo "יש כישלונות"
exit $FAIL
