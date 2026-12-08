// adapters/65-bina-bonah-assets.js — A27 Construction: Bina Bonah (Hour 83/100 · Rev 8.3) Game Assets Plugin
(function () {
  if (typeof window === "undefined" || !window.YZW || typeof window.YZW.register !== "function") return;
  var SAMPLE_OFFSET = { dE: 1507.82, dN: 757.76 };
  var CATALOG = [
  {
    "id": "BL-01",
    "category": "robot",
    "name": "חליפת הצל",
    "title": "BL-01 · רמה 1 – חליפת הצל ומשקף AR/EMI (פוד V83 לאינטרפרומטריית שלוחת גשר 96 מ' וטומוגרפיית כבלים)",
    "role": "סקאוט טלמטריה ואימון סוכנים",
    "massKg": 10.5,
    "payloadKg": 0,
    "bomIls": 24800,
    "series5Ils": 9450,
    "raasExVat": 5800,
    "raasInclVat": 6844,
    "sf": 2.1961,
    "buildBoost": 0.25,
    "gameplay": "חליפת שחקן/פועל מומחה שמקליטה תנועות עבודה בחי וממירה אותן למסלולי VLA לאימון שאר הרובוטים שלך במגרש, פלוס הקרנת דיוק אינטרפרומטרי של ±0.007 מ״מ.",
    "engineering": "שעה 83/100: הקרנת קממבר אינטרפרומטרית בלייזר 520nm/638nm וטלמטריית מתיחות כבלים מגנטו-אלסטית ב-AR (פוד V83 במסה 21.870g, IP69K) להארכת שלוחת גשר HR-109 ל-96.0 מ' (סחיפה <=±0.060 מ\"מ) והיגוי 1,240 מ' במנהרת ה-MUT HR-114, והשלמת 555,000 מסלולי VLA | SF_min=2.1961 | BOM סדרתי (Mass-1000): 9,450 ₪.",
    "colorPrimary": 440020,
    "colorAccent": 16096779
  },
  {
    "id": "BL-02",
    "category": "robot",
    "name": "הפרד החכם",
    "title": "BL-02 · רמה 2 – עגלת משא וטבור כבל קוולאר (הפרד החכם – מחזור 3,400 טון כריית MTBM ושינוע ל-250 דירות)",
    "role": "שינוע חומרים אוטונומי 300 ק״ג",
    "massKg": 83.5,
    "payloadKg": 300,
    "bomIls": 34500,
    "series5Ils": 13350,
    "raasExVat": 4200,
    "raasInclVat": 4956,
    "sf": 2.8422,
    "buildBoost": 0.45,
    "gameplay": "עגלת לוגיסטיקה אוטונומית שנוסעת בין מחסן המגרש, המשאית והמעלית, מזינה בלוקים וטיט ליומנואידים בלי לעצור, ושואבת אבק סיליקה מסוכן מהקומה.",
    "engineering": "שעה 83/100: שינוע אוטונומי ב-16 עגלות 8x8 לאורך 1,240 מ' במנהרת ה-MUT וב-8 מתחמי המגורים, השבת 99.5% בנטוניט וגריסת 3,400 טון דולומיט מכריית המנהרה לאגרגט בטון גיאופולימרי B-60 באתר (19,200 טון מצטבר, 0 משאיות למטמנה) | SF_min=2.8422 | BOM סדרתי (Mass-1000): 13,350 ₪.",
    "colorPrimary": 16096779,
    "colorAccent": 3718648
  },
  {
    "id": "BL-03",
    "category": "robot",
    "name": "זרוע על גלגלים",
    "title": "BL-03 · רמה 3 – זרוע סיתות והברגת M36 במכפיל 8:1 (דריכת 32 כבלי גשר HR-109 ו-2,560 ברגי M36 במנהרת MUT)",
    "role": "קידוחי תקרה, מופות ועיגון סייסמי",
    "massKg": 72,
    "payloadKg": 18,
    "bomIls": 68900,
    "series5Ils": 22050,
    "raasExVat": 7500,
    "raasInclVat": 8850,
    "sf": 2.8562,
    "buildBoost": 0.55,
    "gameplay": "יחידת עבודות גובה פנימיות: מרימה תורן טלסקופי עד 3.2 מ׳ לקידוח תקרות ספרינקלרים, הידוק מופות ברזל B2 בקומות 7–9 וסימון לייזר מדויק ללא סולם.",
    "engineering": "שעה 83/100: דריכה איזו-טנסיונית רב-גדילית (אחידות <=±0.065%) של 32 כבלי עיגון על פילוני +58.0 מ' בגשר HR-109, והידוק רובוטי עם אימות PAUT של 2,560 ברגי M36 Grade 10.9 לאורך 1,240 מ' במנהרת ה-MUT וב-4 צווארוני הגזירה הסיסמיים T-1..T-4 | SF_min=2.8562 | BOM סדרתי (Mass-1000): 22,050 ₪.",
    "colorPrimary": 15381256,
    "colorAccent": 1096065
  },
  {
    "id": "BL-04",
    "category": "robot",
    "name": "הסנטאור הבונה",
    "title": "BL-04 · רמה 4 – טורסו דו-זרועי ומתלה עגורן Zero-Gravity (פילוני +58 מ', שלוחת 96 מ' ואימות אובדן כבל פתאומי)",
    "role": "בניית בלוקים ושזירת כלובי ממ״ד",
    "massKg": 78,
    "payloadKg": 25,
    "bomIls": 84200,
    "series5Ils": 26400,
    "raasExVat": 11500,
    "raasInclVat": 13570,
    "sf": 2.8728,
    "buildBoost": 0.8,
    "gameplay": "סוס העבודה המרכזי לשלד ומחיצות: טורסו דו-זרועי ברוחב 66 ס״מ שמניח בלוקים על טיט, שוזר סיכות הדף לממ״דים בשתי ידיים מתואמות ומורח שפכטל.",
    "engineering": "שעה 83/100: יישום הסתייגות שעה 82 – השלמת פסגת פילוני גשר HR-109 בגובה +58.0 מ', הארכת שלוחת הסיפון מ-48.0 מ' ל-96.0 מ' (8 מקטעי 18.5 טון, 80% מהמפתח) ואימות עמידות דינמית באובדן כבל פתאומי (Sudden Cable-Loss לפי PTI DC45.1 / EN 1993-1-11 ב-DAF=2.0: שקיעה מרבית 19.4 מ\"מ <= 300 מ\"מ, מאמץ בכבל סמוך 58.2% GUTS), לצד הפעלת 6 חופות Sky-Factory במתחמים A–F | SF_min=2.8728 | BOM סדרתי (Mass-1000): 26,400 ₪.",
    "colorPrimary": 16347926,
    "colorAccent": 440020
  },
  {
    "id": "BL-05",
    "category": "robot",
    "name": "פורץ הקומות",
    "title": "BL-05 · רמה 5 – שינוע אנכי ומעקות ת\"י 1142 (מעליות פילון ל-+58 מ', פירי מילוט T-1..T-4 ו-2,600 מ' מעקות)",
    "role": "טיפוס מדרגות שלד, טפסנות ומעקות",
    "massKg": 64,
    "payloadKg": 25,
    "bomIls": 46500,
    "series5Ils": 16350,
    "raasExVat": 14500,
    "raasInclVat": 17110,
    "sf": 2.4314,
    "buildBoost": 0.9,
    "gameplay": "פותח גישה לקומות שלד לפני שיש מעלית בבניין: מדלג על פסולת ומטפס מדרגות עם 4 גפיים היברידיות, מציב תבניות מנהרה ופורס מעקה גג הלכתי.",
    "engineering": "שעה 83/100: הארכת 2 מעליות הפילון המשופעות לפסגת +58.0 מ' בגשר HR-109 (ת\"י 2481), הקמת 4 פירי מילוט ומעליות שירות מדוחסים בצמתי המעבר T-1..T-4 בין מנהרת ה-MUT (-14.5 מ') למתחמים 1–4, והתקנת 2,600 מ' מעקות בטיחות ת\"י 1142 בקומות 1–4 | SF_min=2.4314 | BOM סדרתי (Mass-1000): 16,350 ₪.",
    "colorPrimary": 1096065,
    "colorAccent": 16096779
  },
  {
    "id": "BL-06",
    "category": "robot",
    "name": "בונה השלד",
    "title": "BL-06 · רמה 6 – יציקות B-50/B-60, מערך π-FBG וגמר Q4 (1,240 מ' מנהרת MUT, תפרי גזירה סיסמיים ו-250 שלדי דירות)",
    "role": "יומנואיד שלד, יציקת B-50 וחיישני FBG",
    "massKg": 68,
    "payloadKg": 30,
    "bomIls": 43200,
    "series5Ils": 15000,
    "raasExVat": 16800,
    "raasInclVat": 19824,
    "sf": 2.1643,
    "buildBoost": 1.15,
    "gameplay": "יומנואיד דו-רגלי מלא בגובה אדם (172 ס״מ) שמבצע יציקות בטון B-50/B-60 רציפות, קושר ברזל זיון ומטמיע סיבים אופטיים שמונעים ליקויי שלד במשחק.",
    "engineering": "שעה 83/100: יישום הסתייגות שעה 82 – אימות 4 צווארוני גזירה סיסמיים דו-מפוחיים ת\"י 413 (מהלך תלת-צירי ±75 מ\"מ ואיטום בהקפאה/דיוס Silica-Sol ב-2.8 bar עם 0.00 מ\"מ חדירה) בין מנהרת ה-MUT (1,240 מ' / 827 טבעות B-60 גיאופולימרי ו-720 חיישני π-FBG) למרתפי מתחמים 1–4, ויציקת שלד קומות 1–4 (250 דירות ו-250 ממ\"דים) בכל 8 המתחמים | SF_min=2.1643 | BOM סדרתי (Mass-1000): 15,000 ₪.",
    "colorPrimary": 3900150,
    "colorAccent": 16498468
  },
  {
    "id": "BL-07",
    "category": "robot",
    "name": "איש המערכות MEP",
    "title": "BL-07 · רמה 7 – מערכות Tier-IV, מיקרו-גריד ועורק תשתיות MUT (חיבור 4 תתי-תחנות רובעיות ב-1,240 מ' מנהרת MUT)",
    "role": "חשמל 2N UPS, אינסטלציה, VRF ואב״כ",
    "massKg": 70,
    "payloadKg": 30,
    "bomIls": 72600,
    "series5Ils": 24250,
    "raasExVat": 19500,
    "raasInclVat": 23010,
    "sf": 2.3531,
    "buildBoost": 1.25,
    "gameplay": "מומחה התשתיות הפנימיות: מחווט לוחות חשמל ומערכי גיבוי 2N UPS, מתקין צנרת מיזוג VRF וספרינקלרים, ומשלים מערכות סינון אב״כ לטופס 4.",
    "engineering": "שעה 83/100: הארכת עורק התשתיות המבודד EI-180 לאורך 1,240 מ' במנהרת ה-MUT (מעגל 22kV, צנרת קירור והשבת חום 1,200 מ\"מ מאולם ה-32MW ואשפה פניאומטית 70 קמ\"ש), וחישמול 4 תתי-תחנות תת-קרקעיות ראשונות (מתחמים 1–4, 6.25MWp / 17.5MWh) עם שסתומי ניתוק סיסמיים אוטומטיים ב-15ms בצמתי T-1..T-4 | SF_min=2.3531 | BOM סדרתי (Mass-1000): 24,250 ₪.",
    "colorPrimary": 959977,
    "colorAccent": 16347926
  },
  {
    "id": "BL-08",
    "category": "robot",
    "name": "המאסטר השיפוצניק",
    "title": "BL-08 · רמה 8 – חיפוי אבן ירושלמית ופיתוח חוץ (8,400 מ\"ר חיפוי אבן/UHPC בקומות 1–4 וחיפוי פילוני +58 מ')",
    "role": "שיפוץ קומפלט, שפכטל Q4 וריצוף לייזר",
    "massKg": 70,
    "payloadKg": 32,
    "bomIls": 49800,
    "series5Ils": 17250,
    "raasExVat": 21500,
    "raasInclVat": 25370,
    "sf": 2.3465,
    "buildBoost": 1.4,
    "gameplay": "קבלן גמר אוטונומי מלא בפקודה קולית: מבצע פירוק, שפכטל אמריקאי Q4, ריצוף בשיפוע מדויק ובדיקת על-לחץ לממ״ד שמעלה את שווי הדירה במכירה.",
    "engineering": "שעה 83/100: התקנה רובוטית של 8,400 מ\"ר פאנלי חיפוי מאווררים מאבן ירושלמית ו-UHPC (ת\"י 2378) בקומות 1–4 של מתחמים 1–8, השלמת חיפוי אווירודינמי מלא לפילוני גשר HR-109 עד פסגת +58.0 מ', והקמת 4,600 מ\"ר קירות אקוסטיים פוטו-קטליטיים (34dB) ושדרות R11 | SF_min=2.3465 | BOM סדרתי (Mass-1000): 17,250 ₪.",
    "colorPrimary": 16317180,
    "colorAccent": 16096779
  },
  {
    "id": "BL-09",
    "category": "robot",
    "name": "נחיל הקומה",
    "title": "BL-09 · רמה 9 – תא ייצור D&A ועץ מוצר BOM (קו ייצור סדרתי Rev 8.3 והוזלת BOM ל-197,800 ₪)",
    "role": "יחידת-על קומתית מסונכרנת + רכש אוטומטי",
    "massKg": 377,
    "payloadKg": 690,
    "bomIls": 92000,
    "series5Ils": 31750,
    "raasExVat": 58000,
    "raasInclVat": 68440,
    "sf": 2.363,
    "buildBoost": 2.6,
    "gameplay": "יחידת הקצה של יזמי נדל״ן במשחק: 3 יומנואידים + 2 פרדים חכמים + תיבת פיקוד שמקימים קומה שלמה במקביל ומזמינים חומרים מספקים ב-Auto-RFQ.",
    "engineering": "שעה 83/100: שדרוג תא הייצור האוטונומי D&A (OEE=98.68%, Rev 8.3) לייצור סדרתי של טבעות התפשטות לצווארוני גזירה סיסמיים ת\"י 413 (Inconel-718 / אלקטרופורמינג Cu-Ni + EPDM) ומנעולי מפתח-סגירה (Closure-Key Jacks) לגשר HR-109, עדכון 204 מכלולי STEP AP214 / GLB ל-world.esh27.com והוזלת ה-BOM הסדרתי ב-1,700 ₪ ל-197,800 ₪ (53,850 ₪ ליחידת ליבה) | SF_min=2.363 | BOM סדרתי (Mass-1000): 31,750 ₪.",
    "colorPrimary": 11032055,
    "colorAccent": 16096779
  },
  {
    "id": "BL-10",
    "category": "robot",
    "name": "אדריכל השטח",
    "title": "BL-10 · רמה 10 – מפקד נחיל Edge-AI ומועצת הנחיל (סינכרון 120 רובוטים ב-11 זירות ומוכנות לסגירת גשר ומנהרה)",
    "role": "מיפוי אווירי, מיקרו-גריד סולארי ובניית קיצון",
    "massKg": 74,
    "payloadKg": 35,
    "bomIls": 64500,
    "series5Ils": 21950,
    "raasExVat": 28000,
    "raasInclVat": 33040,
    "sf": 2.3584,
    "buildBoost": 1.65,
    "gameplay": "פותח מגרשים חדשים בכל הארץ: משגר רחפן ORB-249 לסריקת שטח וחישוב צל/היזק ראייה, מקים מיקרו-גריד סולארי ב-0 ליטר סולר ומעתיק עצי פרי בשלמותם.",
    "engineering": "שעה 83/100: ניצוח על 120 רובוטים ב-11 זירות הרובע במקביל (1,240 מ' מנהרת MUT, פילוני גשר HR-109 ב-+58.0 מ' ושלוחת 96.0 מ', 250 שלדי דירות וממ\"דים ב-8 מתחמים ואולם 32MW) תחת הצפנת ML-KEM-768 (שיהוי 0.328ms) וזיכרון Sleep-Replay בשימור 99.986% | SF_min=2.3584 | BOM סדרתי (Mass-1000): 21,950 ₪.",
    "colorPrimary": 1357990,
    "colorAccent": 16436245
  },
  {
    "id": "E27-01",
    "category": "seed",
    "name": "שפכטל-בוט 680",
    "title": "E27-01 · שפכטל-בוט 680 (Compact Plaster & Laser Screed)",
    "role": "כלי גמר והחלקת לייזר לדירות",
    "massKg": 42,
    "payloadKg": 15,
    "bomIls": 16490,
    "series5Ils": 16200,
    "raasExVat": 3200,
    "raasInclVat": 3776,
    "pilotPriceIls": 54000,
    "sf": 2.2953,
    "buildBoost": 0.4,
    "gameplay": "נכס ציוד לקבלני שיפוצים במשחק: מכפיל פי 3 את מהירות השפכטל והצבע בדירות ומרתך עצרי מים כפולים במרתפים באפס ליקויי רטיבות בבדק בית.",
    "engineering": "BOM סדרתי 16,200–16,490 ₪ לפני מע״מ, מחיר פיילוט 54,000 ₪; ריתוך 3,400 מ׳ עצרי מים BS 8102 Grade 3 והחלקת לייזר דו-דיסקית FF >= 84.86.",
    "colorPrimary": 3718648,
    "colorAccent": 16096779
  },
  {
    "id": "E27-02",
    "category": "seed",
    "name": "מבט-בניין AR",
    "title": "E27-02 · מבט-בניין AR (X-Ray BIM & Thermal Visor)",
    "role": "משקפי X-Ray לשחקן לתשתיות וחום בטון",
    "massKg": 0.48,
    "payloadKg": 0,
    "bomIls": 2710,
    "series5Ils": 2650,
    "raasExVat": 850,
    "raasInclVat": 1003,
    "pilotPriceIls": 9800,
    "sf": 2.0127,
    "buildBoost": 0.2,
    "gameplay": "שדרוג HUD ישיר לשחקן בעולם התאום: בלחיצת כפתור חושף מתחת לאספלט ולרצפה צנרת מים, כבלי 22kV, כלונסאות אנרגיה ומבודדים סייסמיים לפני חפירה!",
    "engineering": "פוד חיישנים 24.12g, טומוגרפיית תת-קרקע 3D GPR + MASW לעומק 15.65 מ׳ ובקרת חום הידרציה ΔT <= 16.22°C ב-6,400 מ״ק רפסודות B-50; BOM 2,710 ₪.",
    "colorPrimary": 440020,
    "colorAccent": 2282478
  },
  {
    "id": "E27-03",
    "category": "seed",
    "name": "שרטט-שטח 27",
    "title": "E27-03 · שרטט-שטח 27 (1064nm Floor Laser Plotter)",
    "role": "רובוט סימון קווי מחיצות וכלונסאות מרצפה",
    "massKg": 14.5,
    "payloadKg": 2,
    "bomIls": 5990,
    "series5Ils": 5870,
    "raasExVat": 1650,
    "raasInclVat": 1947,
    "pilotPriceIls": 24000,
    "sf": 1.9168,
    "buildBoost": 0.3,
    "gameplay": "ממיר מיד קובץ אדריכלי/DXF מלוח היזם לקווי לייזר ירוקים זוהרים על רצפת המגרש בעולם התלת-ממדי, ומונע טעויות מיקום מחיצות וכלונסאות.",
    "engineering": "סימון לייזר 1064nm ל-320 צירי כלונסאות ו-48 מבודדים סייסמיים בדיוק ±0.451 מ״מ + מודל בגרות בטון ASTM C1074; BOM סדרתי 5,870–5,990 ₪.",
    "colorPrimary": 1096065,
    "colorAccent": 4906624
  },
  {
    "id": "E27-04",
    "category": "seed",
    "name": "מגן-קצה LoRa",
    "title": "E27-04 · מגן-קצה LoRa (Smart Halachic & Safety Guardrail)",
    "role": "נכס מעקה בטיחות והלכה חכם לגגות וחפירות",
    "massKg": 8.2,
    "payloadKg": 0,
    "bomIls": 270,
    "series5Ils": 256,
    "raasExVat": 95,
    "raasInclVat": 112,
    "pilotPriceIls": 890,
    "sf": 2.0628,
    "buildBoost": 0.15,
    "gameplay": "נכס בטיחות חובה בכל אתר בנייה במשחק: סוגר את שער הבטיחות (ת״י 1139) ומצוות מעקה (חו״מ תכ״ז), ומתריע מיד לנייד אם קטע מעקה הוסר בקומה.",
    "engineering": "גובה >= 1.198–1.215 מ׳, עמידות >= 2.088 kN/m, חיישן הטיה ופתיחה אלחוטי LoRa, משולב 620 מ׳ מדרכי תפר סייסמי IP67; BOM יחידה 256–270 ₪.",
    "colorPrimary": 16436245,
    "colorAccent": 15680580
  },
  {
    "id": "E27-05",
    "category": "seed",
    "name": "חריץ-נקי 27",
    "title": "E27-05 · חריץ-נקי 27 (Sealed Dust-Free Wall Chaser)",
    "role": "חריצת קירות אטומה לחשמל ואינסטלציה",
    "massKg": 6.8,
    "payloadKg": 0,
    "bomIls": 565,
    "series5Ils": 540,
    "raasExVat": 220,
    "raasInclVat": 260,
    "pilotPriceIls": 2150,
    "sf": 1.9006,
    "buildBoost": 0.2,
    "gameplay": "כלי עזר לרובוטי ה-MEP ולקבלנים במשחק: חורץ תעלות חשמל ומים בקירות בלוקים ובטון באפס ענני אבק ובדיוק שמונע פגיעה בברזל זיון.",
    "engineering": "אטימת שאיבה PTFE ביעילות >99.5%, משולב עם 16 תאי סעפת גיאותרמיים Tichelmann ו-64 לולאות MEP סייסמיות ±454 מ״מ; BOM 540–565 ₪.",
    "colorPrimary": 165063,
    "colorAccent": 16096779
  },
  {
    "id": "E27-06",
    "category": "seed",
    "name": "בדק-שטח 27",
    "title": "E27-06 · בדק-שטח 27 (ORB-249 Thermal & Rebar Pod)",
    "role": "פוד רחפן לבקרת ברזל זיון ונזילות תרמיות",
    "massKg": 0.239,
    "payloadKg": 0.025,
    "bomIls": 2140,
    "series5Ils": 2065,
    "raasExVat": 790,
    "raasInclVat": 932,
    "pilotPriceIls": 8900,
    "sf": 2.0726,
    "buildBoost": 0.35,
    "gameplay": "מתחבר ישירות למצב הרחפן בעולם התאום! מאפשר לטוס מעל גגות וחזיתות באשדוד, לאתר נזילות מים לשמאות ביטוח (GUTS הראל) ולספור ברזל לפני יציקה.",
    "engineering": "פוד 1.25g על רחפן ORB-249 במשקל כולל 238.63g (<250g תקנות רת״א), RTK-LiDAR בדיוק ±0.044 מ״מ ומאזן עפר 42,500 מ״ק באפס פינוי; BOM 2,065 ₪.",
    "colorPrimary": 1096065,
    "colorAccent": 440020
  },
  {
    "id": "E27-07",
    "category": "seed",
    "name": "בשלות-בטון LoRa",
    "title": "E27-07 · בשלות-בטון LoRa (Wireless Concrete Maturity IoT)",
    "role": "חיישן חוזק בטון אלחוטי לקיצור זמני טפסנות",
    "massKg": 0.19,
    "payloadKg": 0,
    "bomIls": 120,
    "series5Ils": 110,
    "raasExVat": 60,
    "raasInclVat": 71,
    "pilotPriceIls": 490,
    "sf": 1.8722,
    "buildBoost": 0.25,
    "gameplay": "מאיץ בנייה חוקי במשחק: משדר חוזק לחיצה חי מתוך היציקה (MPa) ומאפשר לפרק תבניות ולהתקדם לקומה הבאה תוך 14–18 שעות במקום לחכות ימים.",
    "engineering": "מדידת בגרות Nurse-Saul/Arrhenius לפי ASTM C1074 (חוזק 14 שעות >= 43.03 MPa בבטון B-50), שידור LoRa מוטמע; BOM סדרתי 110–120 ₪ בלבד.",
    "colorPrimary": 6514417,
    "colorAccent": 2282478
  },
  {
    "id": "E27-08",
    "category": "seed",
    "name": "מגדלור-שטח 27",
    "title": "E27-08 · מגדלור-שטח 27 (Solar-LFP Security & LoRa Mast)",
    "role": "תורן תאורה, אבטחה היקפית ורשת LoRa סולארית",
    "massKg": 95,
    "payloadKg": 0,
    "bomIls": 4410,
    "series5Ils": 4310,
    "raasExVat": 1290,
    "raasInclVat": 1522,
    "pilotPriceIls": 15900,
    "sf": 2.0726,
    "buildBoost": 0.25,
    "gameplay": "מאיר את אתר הבנייה בלילה בעולם התאום ב-0 ליטר סולר, מספק רשת תקשורת לכל הרובוטים ומונע גניבת ציוד וחומרי גלם מהמגרש בשעות החשיכה.",
    "engineering": "מערך סולארי + אגירת LFP, שער LoRa רב-ערוצי ומצלמות אבטחה Edge-AI בפרטיות מלאה (טשטוש פנים ולוחיות מובנה); BOM סדרתי 4,310–4,410 ₪.",
    "colorPrimary": 16096779,
    "colorAccent": 3900150
  },
  {
    "id": "E27-09",
    "category": "seed",
    "name": "עוגן-רום 27",
    "title": "E27-09 · עוגן-רום 27 (Ceiling & Jerusalem Stone Rig)",
    "role": "מתקן קידוח תקרה ועיגון חיפוי אבן ירושלמית",
    "massKg": 28,
    "payloadKg": 18,
    "bomIls": 5035,
    "series5Ils": 4910,
    "raasExVat": 1450,
    "raasInclVat": 1711,
    "pilotPriceIls": 18900,
    "sf": 1.8688,
    "buildBoost": 0.3,
    "gameplay": "פותח את יכולת חיפוי האבן הירושלמית (ת״י 2378 שליפה >= 2.5 kN) בירושלים ובמגדלים, ומבצע קידוחי תקרה מדויקים למערכות מיזוג וספרינקלרים.",
    "engineering": "תורן אלומיניום תעופתי 7075-T6, בקרת כוח קידוח אוטומטית המונעת פגיעה בכבלי דריכה וברזל ראשי; BOM סדרתי 4,910–5,035 ₪.",
    "colorPrimary": 14251782,
    "colorAccent": 14870768
  },
  {
    "id": "E27-10",
    "category": "seed",
    "name": "פרד-שלד 300",
    "title": "E27-10 · פרד-שלד 300 (Autonomous 300kg Site Carrier)",
    "role": "פלטפורמת שינוע כבדה למשטחי בלוקים, קרמיקה וטיט",
    "massKg": 67.1,
    "payloadKg": 300,
    "bomIls": 9450,
    "series5Ils": 9300,
    "raasExVat": 2400,
    "raasInclVat": 2832,
    "pilotPriceIls": 26500,
    "sf": 2.2271,
    "buildBoost": 0.4,
    "gameplay": "יחידת תובלה קרקעית שניתן לרכוש או לשכור בלוח היזם: מובילה משטחי ריצוף, שקי מלט ומבודדים סייסמיים בשיטת Dual-Mule Tandem בין זירות.",
    "engineering": "שלדת פלדה/אלומיניום 66.5–67.1 ק״ג, כושר נשיאה 300 ק״ג, סוללת 48V SELV וחיישני ToF היקפיים לעצירת חירום מיידית; BOM סדרתי 9,300–9,450 ₪.",
    "colorPrimary": 15381256,
    "colorAccent": 988970
  },
  {
    "id": "SITE-01",
    "category": "site",
    "name": "מגדל 64 דירות",
    "title": "זירה 1 · מגדל מגורים 64 דירות (+43.60 מ׳)",
    "role": "מבנה Prefab להתחדשות עירונית (16 רובוטי RaaS)",
    "massKg": 0,
    "payloadKg": 64,
    "contractInclVat": 64000000,
    "advance25Ils": 16000000,
    "floors": 14,
    "heightM": 43.6,
    "cobieCount": 4800,
    "sf": 2.0239,
    "gameplay": "מגדל פינוי-בינוי חי שניתן להציב על מגרשי התחדשות עירונית באשדוד (כמו הנביאים/הרצל): כולל 3 מרתפי חניה, מפוחי סילון וגג +43.6 מ׳ עם קו חיים.",
    "engineering": "אוכלס ונמסר במסירת כפפה לבנה (0.00% ליקויים) עם 18 מפוחי דחף F400/120, התנגדות הארקת יסוד 0.816 אוהם ו-16 רובוטי RaaS בתחזוקה שוטפת.",
    "colorPrimary": 6583435,
    "colorAccent": 3718648
  },
  {
    "id": "SITE-02",
    "category": "site",
    "name": "וילה ענתבי",
    "title": "זירה 2 · וילה ענתבי (חוזה דו-מסלולי 1,021,000 ₪)",
    "role": "נכס וילת יוקרה לבנייה ושיפוץ (34 רובוטים בדור ה׳)",
    "massKg": 0,
    "payloadKg": 1,
    "contractInclVat": 1021000,
    "advance25Ils": 255250,
    "floors": 2,
    "heightM": 8.8,
    "cobieCount": 1420,
    "sf": 2.0628,
    "gameplay": "משימת הדגל לקבלן-יזם פרטי במשחק: הקמת שלד ב-437K ₪ וגמר מפתח ב-584K ₪ (סה״כ 1,021K ₪ כולל מע״מ), כולל גג סולארי 15kWp ובריכת אינפיניטי.",
    "engineering": "18 כלונסאות Ø50 ס״מ, 4 ימי משאבת בטון B-30, חוק מיזוג 41K קשיח / 19K מותנה, 15kWp PV שמייצר 11,880 ₪/שנה ו-412 ישויות BIM LOD-400.",
    "colorPrimary": 14251782,
    "colorAccent": 440020
  },
  {
    "id": "SITE-03",
    "category": "site",
    "name": "מרים הנביאה 28",
    "title": "זירה 3 · מרים הנביאה 28, בית שמש (680,000 ₪)",
    "role": "פרויקט הרחבה, ממ״ד ופיגום חוץ עירוני",
    "massKg": 0,
    "payloadKg": 8,
    "contractInclVat": 680000,
    "advance25Ils": 170000,
    "floors": 4,
    "heightM": 14.2,
    "cobieCount": 980,
    "sf": 1.9818,
    "gameplay": "תרחיש הרחבת דירות ותוספת ממ״דים בבניין מאוכלס: דורש הצבת פיגום חוץ עצמאי ת״י 1139, קבלן רשום ג1 וביטוח צד ג׳ של 2,000,000 ₪ לפני תחילת עבודה.",
    "engineering": "10 מיקרו-כלונסאות Ø40 ס״מ × 12 מ׳, ניכוי 1.2 טון ברזל קירות עין כרמל, תריסים וחלונות ממ״ד דור חדש ת״י 4422 ובדיקת שליפת אבן ת״י 2378.",
    "colorPrimary": 15381256,
    "colorAccent": 1096065
  },
  {
    "id": "SITE-04",
    "category": "site",
    "name": "תכשיטי קורשון + קליניקות",
    "title": "זירה 4 · תכשיטי קורשון ו-18 קליניקות (390,000 ₪)",
    "role": "נכס מסחר, גלריית בוטיק ומרפאות בשדרה",
    "massKg": 0,
    "payloadKg": 19,
    "contractInclVat": 390000,
    "advance25Ils": 97500,
    "floors": 3,
    "heightM": 11.5,
    "cobieCount": 1150,
    "sf": 2.1148,
    "gameplay": "נכס מסחרי מניב בקומת הקרקע של הרחובות המסחריים (כמו רוגוזין): שילוב ויטרינת מיגון, גלריית פלדה, נגרות אומן מעכבת בעירה ו-18 חדרי קליניקה אקוסטיים.",
    "engineering": "ויטרינת זיגוג ממוגן 1,600 Pa (ת״י 1099), קומת גלריה מפלדה 3.5 טון (ת״י 1225), תקרה אקוסטית NRC 0.80 (<= 30 dBA) וחיפוי עץ ת״י 755.",
    "colorPrimary": 9133302,
    "colorAccent": 16498468
  },
  {
    "id": "SITE-05",
    "category": "site",
    "name": "חוות שרתי Edge-AI",
    "title": "זירה 5 · חוות שרתי Edge-AI Tier-IV (4.0 MW 2N)",
    "role": "מתקן תשתית מחשוב ריבוני ואנרגיה במשחק (32 רובוטים)",
    "massKg": 0,
    "payloadKg": 32,
    "contractInclVat": 48000000,
    "advance25Ils": 12000000,
    "floors": 2,
    "heightM": 12,
    "cobieCount": 5400,
    "sf": 1.9763,
    "gameplay": "מבנה תשתית-על במשחק שמספק כוח חישוב לסוכני ה-AI של השחקן-היזם ומונע השבתות בזכות גיבוי 2N UPS, אגירת 3,200 kWh וכלוב פאראדיי.",
    "engineering": "רפסודה מבודדת סייסמית EN 15129, 16×500 kVA Static UPS (4.0 MW במיתוג 0.000 ms) + 3,200 kWh LiFePO4 BESS, 16 מסדרונות כליאה ומיגון EMP >= 94.33 dB.",
    "colorPrimary": 440020,
    "colorAccent": 3900150
  },
  {
    "id": "SITE-06",
    "category": "site",
    "name": "מפעל D&A רובוטיקה",
    "title": "זירה 6 · מפעל D&A Aerospace & Robotics (72 תאים)",
    "role": "מפעל ייצור רחפנים ורובוטים במשחק (24 רובוטים)",
    "massKg": 0,
    "payloadKg": 72,
    "contractInclVat": 36000000,
    "advance25Ils": 9000000,
    "floors": 2,
    "heightM": 13.5,
    "cobieCount": 4650,
    "sf": 2.0512,
    "gameplay": "מפעל הייצור של השחקן בעולם התאום: מאפשר לייצר רובוטים חדשים, מנועי 38cc היברידיים ודאוני ORB בעלות BOM פנימית במקום לשלם מחיר שוק מלא.",
    "engineering": "מפתח פלדה 28.0 מ׳ עם עגורן גשר 20t וגג 320 kWp סולארי, רצפת אינרציה VC-E <= 0.00775 µm/s, 24 תאי 5-Axis CNC, 16 סוללות אלקטרופורמינג ו-32 תאי PA12-CF.",
    "colorPrimary": 1096065,
    "colorAccent": 16096779
  },
  {
    "id": "SITE-07",
    "category": "site",
    "name": "רובע 120 יח״ד מדורג",
    "title": "זירה 7 · רובע המגורים המדורג 120 יח״ד (+31.50 מ׳)",
    "role": "פרויקט דגל קהילתי-הלכתי ברמת שכונה (32 רובוטים)",
    "massKg": 0,
    "payloadKg": 120,
    "contractInclVat": 142000000,
    "advance25Ils": 35500000,
    "floors": 9,
    "heightM": 31.5,
    "cobieCount": 6400,
    "sf": 1.9467,
    "gameplay": "יהלום הכתר של לוח היזם והעולם התאום: 120 דירות מדורגות (קומות 1–9) שבהן 100% מהמרפסות פרטיות לסוכה וללא היזק ראייה, לצד בוסתן של 94 עצי פרי שמורים.",
    "engineering": "נעילת שעה 57/100: 120/120 ממ״דים מוסמכים (דעיכה >= 122.15s), חסימת 1,200,000 קרני היזק ראייה (100%), 608 kWp BIPV + 1,680 kWh Solar-LFP ו-160 כלונסאות אנרגיה.",
    "colorPrimary": 16096779,
    "colorAccent": 1096065
  },
  {
    "id": "SITE-08",
    "category": "site",
    "name": "גשר מעוגן-כבלים HR-109",
    "title": "זירה 8 · גשר HR-109 (פילוני +58.0 מ׳ ושלוחת 96.0 מ׳ – 80% מפתח)",
    "role": "גשר רובעי מעוגן-כבלים באימות אובדן כבל פתאומי PTI DC45.1",
    "massKg": 0,
    "payloadKg": 32,
    "contractInclVat": 94000000,
    "advance25Ils": 23500000,
    "floors": 19,
    "heightM": 58.0,
    "cobieCount": 3200,
    "sf": 2.8728,
    "gameplay": "גשר הדגל של A27 Construction בעולם התאום: פילונים בגובה +58.0 מ׳, 32 כבלי עיגון עם מרסני D&A MR-Viscous ושלוחת סיפון של 96.0 מ׳ לקראת סגירת מפתח 120 מ׳.",
    "engineering": "נעילת שעה 83/100 (BB-RES-247): עמידות דינמית באובדן כבל פתאומי (DAF=2.0, שקיעה 19.4 מ״מ <= 300 מ״מ, מאמץ כבל סמוך 58.2% GUTS) ומעליות פילון ת״י 2481.",
    "colorPrimary": 3718648,
    "colorAccent": 16096779
  },
  {
    "id": "SITE-09",
    "category": "site",
    "name": "מנהרת תשתיות MUT HR-114",
    "title": "זירה 9 · מנהרת התשתיות האל-חפירה MUT HR-114 (1,240 מ׳ ו-4 צווארוני גזירה)",
    "role": "עורק תת-קרקעי מאוחד 22kV, קירור 32MW ואשפה פניאומטית בעומק -14.5 מ׳",
    "massKg": 0,
    "payloadKg": 827,
    "contractInclVat": 118000000,
    "advance25Ils": 29500000,
    "floors": 2,
    "heightM": 6.4,
    "cobieCount": 5800,
    "sf": 2.1643,
    "gameplay": "תשתית תת-קרקעית אל-חפירה מתחת לאשדוד: מחברת את חוות השרתים ל-8 מתחמי המגורים ללא פתיחת כבישים וממחזרת 19,200 טון דולומיט לבטון B-60 באתר.",
    "engineering": "שעה 83/100 (BB-VETO-HR83): 1,240 מ׳ דיפון B-60 גיאופולימרי (827 טבעות, 720 חיישני π-FBG) + 4 צווארוני גזירה סיסמיים ת״י 413 (±75 מ״מ ב-2.8 bar, 0.00 מ״מ חדירה).",
    "colorPrimary": 1096065,
    "colorAccent": 3718648
  },
  {
    "id": "SITE-10",
    "category": "site",
    "name": "רובע 500 יח״ד (קומות 1–4)",
    "title": "זירה 10 · 8 מתחמי מגורים מבודדי LRB (250 שלדי דירות ו-250 ממ״דים)",
    "role": "הקמה רובוטית במקביל תחת 6 חופות Sky-Factory וחיפוי אבן/UHPC",
    "massKg": 0,
    "payloadKg": 250,
    "contractInclVat": 580000000,
    "advance25Ils": 145000000,
    "floors": 12,
    "heightM": 42.0,
    "cobieCount": 9600,
    "sf": 2.3465,
    "gameplay": "הרחבת רובע המגורים ל-500 יח״ד ב-8 מתחמים: 100% רפסודות מבודדות סיסמית, 250 דירות וממ״דים יצוקים בקומות 1–4 ו-4 תתי-תחנות רובעיות מחושמלות (6.25MWp).",
    "engineering": "שעה 83/100: 8,400 מ״ר חיפוי מאוורר אבן ירושלמית ו-UHPC (ת״י 2378 שליפה SF=3.51), 2,600 מ״א מעקות ת״י 1142 ו-4,600 מ״ר קירות אקוסטיים פוטו-קטליטיים (34 dB).",
    "colorPrimary": 14251782,
    "colorAccent": 1096065
  },
  {
    "id": "SITE-11",
    "category": "site",
    "name": "תא ייצור D&A Rev 8.3 (204 STEP/GLB)",
    "title": "זירה 11 · תא הייצור האוטונומי D&A Rev 8.3 (204 מכלולי STEP AP214 / GLB)",
    "role": "קו סדרתי ב-OEE 98.68% שהוריד את ה-BOM הסדרתי ל-197,800 ₪",
    "massKg": 0,
    "payloadKg": 204,
    "contractInclVat": 42000000,
    "advance25Ils": 10500000,
    "floors": 2,
    "heightM": 14.0,
    "cobieCount": 5120,
    "sf": 2.363,
    "gameplay": "מייצר בעולם התאום את כל 204 מכלולי ה-GLB/STEP של הרובוטים, טבעות הגזירה הסיסמיות Inconel-718/Cu-Ni ומנעולי מפתח-הסגירה לגשר בעלות סדרתית של 53,850 ₪ ליחידת ליבה.",
    "engineering": "שעה 83/100 (BB-RES-248): OEE = 98.68%, 204 מכלולי STEP AP214 / GLB מסונכרנים לעולם התאום, הוזלת BOM סדרתי ב-1,700 ₪ נוספים ל-197,800 ₪ לסולם 10 הרמות המלא.",
    "colorPrimary": 16096779,
    "colorAccent": 3718648
  }
];
  CATALOG = Object.freeze(CATALOG.map(function (entry) { return Object.freeze(entry); }));
  var spawned = [];
  var active = false;

  function buildLowPolyUnit(THREE, item) {
    if (!item) item = CATALOG[0];
    var g = new THREE.Group();
    var matP = new THREE.MeshStandardMaterial({ color: item.colorPrimary || 0xf59e0b, roughness: 0.4, metalness: 0.4 });
    if (item.category === "site") {
      var hRaw = Number.isFinite(item.heightM) && item.heightM > 0 ? item.heightM : 10;
      var h = Math.max(2.5, Math.min(18, hRaw * 0.25));
      var b = new THREE.Mesh(new THREE.BoxGeometry(4.0, h, 3.2), matP);
      b.position.y = h * 0.5;
      g.add(b);
    } else {
      var matD = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
      var base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.9, 0.45), matD);
      base.position.y = 0.45;
      var top = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.65, 0.36), matP);
      top.position.y = 1.25;
      g.add(base); g.add(top);
    }
    try {
      if (!g.userData && !Object.isFrozen(g)) g.userData = {};
      if (g.userData && !Object.isFrozen(g.userData)) g.userData.binaAsset = item;
    } catch (_) {}
    return g;
  }

  var initWorld = null;
  function clearSpawned(world) {
    var seenG = new Set(), seenM = new Set();
    spawned.forEach(function (m) {
      try {
        if (m && typeof m.traverse === "function") {
          m.traverse(function (node) {
            if (!node) return;
            try { if (node.geometry && !seenG.has(node.geometry) && typeof node.geometry.dispose === "function") { seenG.add(node.geometry); node.geometry.dispose(); } } catch (_) {}
            try { if (node.isInstancedMesh && typeof node.dispose === "function") node.dispose(); } catch (_) {}
            if (node.material) {
              var ms = Array.isArray(node.material) ? node.material : [node.material];
              ms.forEach(function (mt) { try { if (mt && !seenM.has(mt) && typeof mt.dispose === "function") { seenM.add(mt); mt.dispose(); } } catch (_) {} });
            }
          });
        } else if (m && Array.isArray(m.children)) {
          m.children.forEach(function (node) {
            if (!node) return;
            try { if (node.geometry && !seenG.has(node.geometry) && typeof node.geometry.dispose === "function") { seenG.add(node.geometry); node.geometry.dispose(); } } catch (_) {}
            try { if (node.material && !seenM.has(node.material) && typeof node.material.dispose === "function") { seenM.add(node.material); node.material.dispose(); } } catch (_) {}
          });
        }
      } catch (_) {}
      try {
        if (m && m.parent && typeof m.parent.remove === "function") m.parent.remove(m);
        else if (world && world.scene && typeof world.scene.remove === "function") world.scene.remove(m);
        else if (initWorld && initWorld.scene && typeof initWorld.scene.remove === "function") initWorld.scene.remove(m);
      } catch (_) {}
    });
    spawned.length = 0;
  }

  function clampCoord(v) { return Math.max(-1e7, Math.min(1e7, v)); }
  function hasFullThree(T) {
    return !!(T && typeof T.Group === "function" && typeof T.Mesh === "function" && typeof T.BoxGeometry === "function" && typeof T.MeshStandardMaterial === "function");
  }

  function getAssetById(id) {
    var found = CATALOG.find(function (a) { return a.id === id; });
    return found ? Object.assign({}, found) : undefined;
  }

  function disposeSingleUnit(m) {
    if (!m) return;
    var seenG = new Set(), seenM = new Set();
    try {
      if (typeof m.traverse === "function") {
        m.traverse(function (node) {
          if (!node) return;
          try { if (node.geometry && !seenG.has(node.geometry) && typeof node.geometry.dispose === "function") { seenG.add(node.geometry); node.geometry.dispose(); } } catch (_) {}
          try { if (node.isInstancedMesh && typeof node.dispose === "function") node.dispose(); } catch (_) {}
          if (node.material) {
            var ms = Array.isArray(node.material) ? node.material : [node.material];
            ms.forEach(function (mt) { try { if (mt && !seenM.has(mt) && typeof mt.dispose === "function") { seenM.add(mt); mt.dispose(); } } catch (_) {} });
          }
        });
      }
    } catch (_) {}
  }

  try {
    window.YZW.register({
      id: "bina-bonah-assets",
      name: "A27 בינה בונה – 31 נכסי רובוטיקה, תשתיות ומבנים (שעה 83/100 · Rev 8.3)",
      dept: "bina-bonah",
      order: 65,
      init: function (world) {
        clearSpawned(world);
        initWorld = world || null;
        active = true;
        var api = Object.freeze({
          version: "1.2.0-hour83", hour: 83, globalSfMin: 2.1643, serialBomIls: 197800, coreUnitSerialIls: 53850, stepGlbAssemblies: 204,
          catalog: CATALOG,
          getAsset: getAssetById,
          spawnInScene: function (id, x, y, z) {
            var item = getAssetById(id) || Object.assign({}, CATALOG[0]);
            if (!active || !hasFullThree(window.THREE) || !world || !world.scene || typeof world.scene.add !== "function") return item;
            if (spawned.length >= 200) return item;
            var mesh;
            try { mesh = buildLowPolyUnit(window.THREE, item); } catch (_) { return item; }
            if (mesh && mesh.position && typeof mesh.position.set === "function") {
              try {
                mesh.position.set(
                  Number.isFinite(x) ? clampCoord(x) : 0,
                  Number.isFinite(y) ? clampCoord(y) : 0,
                  Number.isFinite(z) ? clampCoord(z) : 0
                );
              } catch (_) {}
            }
            try {
              world.scene.add(mesh);
              spawned.push(mesh);
            } catch (_) {
              disposeSingleUnit(mesh);
              return item;
            }
            return mesh;
          }
        });
        if (!Object.isFrozen(window)) { try { window.ESHBinaBonah = api; } catch (_) {} }
      },
      dispose: function (world) {
        active = false;
        clearSpawned(world);
        initWorld = null;
        if (typeof window !== "undefined" && !Object.isFrozen(window)) { try { window.ESHBinaBonah = null; } catch (_) {} }
      }
    });
  } catch (_) {}
})();
