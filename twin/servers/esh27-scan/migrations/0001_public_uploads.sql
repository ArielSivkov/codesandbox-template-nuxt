-- הגירה: העלאה ציבורית אנונימית (esh27-scan). אידמפוטנטית: אפשר להריץ שוב ושוב.
-- הוורקר מריץ אותן הצהרות בעצמו בהעלאה הציבורית הראשונה (ensurePublicTables); הקובץ הזה בשביל הרצה מפורשת:
--   wrangler d1 execute <DB> --file twin/servers/esh27-scan/migrations/0001_public_uploads.sql --remote
-- לא נוגע ב-scan_frames. תמונות אנונימיות נשארות כאן עד אישור ידני.
CREATE TABLE IF NOT EXISTS public_frames (id TEXT PRIMARY KEY, session TEXT, name TEXT, created_at TEXT, content_type TEXT, byte_size INTEGER, lat REAL, lon REAL, heading_deg REAL, mode TEXT, meta_json TEXT, image_blob BLOB, status TEXT NOT NULL DEFAULT 'pending', needs_blur INTEGER NOT NULL DEFAULT 1, ip_hash TEXT, reviewed_at TEXT);
CREATE INDEX IF NOT EXISTS public_frames_status ON public_frames (status, created_at);
CREATE TABLE IF NOT EXISTS public_rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp TEXT NOT NULL);
