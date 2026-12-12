# משימה ל-Antigravity: שאיבת נתונים פתוחים לאשדוד (ענף ag/ashdod-intel)

אריאל, 12.12.2026: "תיכנס לכל ה-GIS שיש, תראה איך זה מסורטט ואיזה שכבות יש."
השיחה בענן (claude/ashdod-100) חסומה מ-OSM, ויקיפדיה, אתר העירייה, GovMap ו-iplan, ולכן המשימה עוברת למחשב של אריאל.

## כללים
- עובדים בענף חדש `ag/ashdod-intel` בלבד. לא דוחפים ל-main, twin-world או deploy/*. לא פורסים Worker.
- נתונים להטמעה: רק ממקורות פתוחים (OSM ODbL, ויקיפדיה/ויקינתונים, data.gov.il). GovMap/MAPI/iplan/אתר העירייה: רק לעיון, צילומי מסך וקישורים.
- לכל שורה: מקור (URL) ותאריך שאיבה. אין מספרים מומצאים.

## משימות
1. **OSM / Overpass:** bbox של אשדוד `31.74,34.60,31.86,34.72`. לשמור:
   - `building` עם כל התגיות: `name`, `building:levels`, `height`, `start_date`, `addr:*`
   - `highway` עם `name`
   - `landuse=construction`, `building=construction`
   - `amenity`, `tourism`, `historic`, `leisure`
   - קבצים: `twin/research/ashdod-intel/osm/*.geojson`
2. **data.gov.il:**
   - מאגר מתחמי התחדשות עירונית (הרשות להתחדשות עירונית)
   - מכרזי רמ"י
   - היתרי בנייה, אם קיימים
   - לסנן לאשדוד ולשמור CSV/JSON
3. **סקר GIS (לעיון):** לכל מקור לשמור צילום מסך ורשימת שכבות. איך מסורטט: צבעים, קנה מידה, מקרא.
   - GovMap: שכבות גושים/חלקות, תב"ע, התחדשות עירונית
   - iplan/מבא"ת: תוכניות באשדוד
   - GIS עירוני של אשדוד, אם קיים (Chrome של אריאל מחובר)
4. **התאמה:** לקחת את `twin/research/ashdod-intel/*.json` (ממצאי השיחה בענן) ולהשלים קואורדינטות מ-OSM לכל פריט שבו `lat` הוא null.

## דיווח
שורה ב-`twin/BRANCH-MESSAGES.md` ודוח בעברית: `twin/research/ashdod-intel/AG-REPORT.md`.
