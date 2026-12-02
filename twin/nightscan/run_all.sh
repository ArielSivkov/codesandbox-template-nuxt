#!/usr/bin/env bash
# עיבוד נסיעה שלמה בלי עבודה של קלוד: כל הקריאה, הרישום והתמונות נעשים ב-Gemini; קלוד רק קורא את findings.json.
#   SESSION=<שם סשן> SCAN_EXPORT_KEY_FILE=<קובץ מפתח> bash twin/nightscan/run_all.sh <ns_dir>   (שלב 0 מוריד את הפריימים; בלי קלוד)
#   bash twin/nightscan/run_all.sh <ns_dir>      (בלי SESSION: ב-<ns_dir> כבר frames/*.jpg + meta.json = [[name, meta_json], ...])
# סשן hq_ או כל סשן בלי GPS: רק קריאה (extract) וסיכום עובדות – אין ציור/רישום/הצלבה (אין נקודה בעולם).
# דרוש: שרת על twin/integration בפורט 8940, playwright, מפתח Gemini (מוזרק בפרוקסי). GEN="0085 0013" = אילו פריימים לתמונות ג'נרטיביות.
set -eu; D="$1"; T="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$D"
[ -n "${SESSION:-}" ] && python3 "$T/fetch_frames.py" "$SESSION" "$D"
GEO=$(python3 -c "import json;m=json.load(open('$D/meta.json'));print(sum(1 for n,x in m if x.get('gps') and x.get('headingDeg') is not None))")
if [ "$GEO" = 0 ]; then
  for w in 0 1 2 3; do python3 "$T/extract.py" "$D/frames" "$D/meta.json" "$D/facts_$w.jsonl" --only "$(python3 -c "print(','.join(str(i) for i in range(1,2000) if i%4==$w))")" > "$D/extract_$w.log" 2>&1 & done; wait
  cat "$D"/facts_?.jsonl | sort -u > "$D/facts_all.jsonl"; python3 "$T/aggregate.py" "$D" "$D/findings.json"; echo "מוכן (בלי GPS, עובדות בלבד): $D/findings.json"; exit 0
fi
python3 -c "import json;m=json.load(open('$D/meta.json'));json.dump([{'name':n,'lat':x['gps']['lat'],'lon':x['gps']['lon'],'h':x['headingDeg'],'time':x['time']} for n,x in m],open('$D/poses.json','w'))"
FAN=-45,-30,-15,0,15,30,45 node "$T/render.js" "$D/poses.json" "$D/render" &
for w in 0 1 2 3; do python3 "$T/extract.py" "$D/frames" "$D/meta.json" "$D/facts_$w.jsonl" --only "$(python3 -c "print(','.join(str(i) for i in range(1,2000) if i%4==$w))")" > "$D/extract_$w.log" 2>&1 & done; wait
cat "$D"/facts_?.jsonl | sort -u > "$D/facts_all.jsonl"
for w in 0 1 2 3; do PART=$w python3 "$T/register.py" "$D/frames" "$D/render" "$D/facts_all.jsonl" "$D/reg_$w.jsonl" > "$D/reg_$w.log" 2>&1 & done; wait
cat "$D"/reg_?.jsonl > "$D/reg_all.jsonl"
python3 -c "import json;m=dict(json.load(open('$D/meta.json')));r={json.loads(l)['name']:json.loads(l) for l in open('$D/reg_all.jsonl')};json.dump([{'name':n+'@'+str((r.get(n) or {}).get('offset') or 0),'lat':x['gps']['lat'],'lon':x['gps']['lon'],'h':(x['headingDeg']+((r.get(n) or {}).get('offset') or 0))%360,'hfov':38} for n,x in sorted(m.items())],open('$D/views.json','w'))"
node "$T/probe.js" "$D/views.json" "$D/probe.json"
python3 "$T/aggregate.py" "$D" "$D/findings.json"
for n in ${GEN:-}; do h=$(python3 -c "import json;[print('%03d'%x['heading']) for x in map(json.loads,open('$D/reg_all.jsonl')) if x['name']=='frame_$n.jpg' and x.get('heading') is not None]"); [ -n "$h" ] && python3 "$T/gen.py" "$D/frames/frame_$n.jpg" "$D/render/frame_${n}_h$h.jpg" "$D/gen/f$n"; done
echo "מוכן: $D/findings.json"
