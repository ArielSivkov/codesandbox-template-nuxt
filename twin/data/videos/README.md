# סרטונים ללולאת הצילומים (photoloop)

כאן שמים סרטונים קצרים מהשטח. כל סרטון צריך **קובץ צד** עם אותו שם:

```
twin/data/videos/
  givat-yona-pan.mp4          ← mp4 / mov / m4v / webm / mkv
  givat-yona-pan.pose.json    ← חובה: בלי תנוחה אין השוואה (הסרטון מדולג ונרשם בדו"ח)
```

`<שם>.pose.json`:

```json
{
  "date": "2026-11-23",
  "time_il": "17:09:30",
  "fov_h_deg": 72.1, "fov_v_deg": 57.3,
  "sigma": { "position_m": 20, "heading_deg": 5, "pitch_deg": 3 },
  "keyframes": [
    { "t": 0.0, "E": 166650, "N": 635830, "heading_true_deg": 99,  "pitch_deg": 8 },
    { "t": 6.0, "E": 166650, "N": 635830, "heading_true_deg": 129, "pitch_deg": 5 }
  ]
}
```

- `time_il` – שעת הפריים הראשון (שעון ישראל). `t` – שניות מתחילת הסרטון.
- `E`,`N` – ITM אמיתי (EPSG:2039). `heading_true_deg` – אזימוט אמיתי (צפון גאוגרפי).
- בין keyframes: מיקום והטיה ליניאריים, כיוון בקשת הקצרה. מספיקים שני keyframes לסיבוב במקום.
- `fov_*` אופציונלי (ברירת מחדל: כיול הטלפון מ-calib.json, נוף 4:3). לסרטון לאורך – לציין.

הרצה: `node twin/integration/tools/photoloop.mjs` (מחלץ פריים כל שנייה עם ffmpeg; `--every 0.5` לצפוף יותר).
פרטיות: לא להעלות סרטונים עם פנים או לוחיות רישוי מזוהות.
