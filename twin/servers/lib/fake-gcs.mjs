// עזר לבדיקות: חשבון שירות מקומי + fetch מזויף שמחקה את GCS ואת oauth2 (בלי רשת).
import { generateKeyPairSync } from 'node:crypto';
export function fakeGoogle() {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sa = { client_email: 'w@p.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const store = new Map(), log = []; let failPut = false;
  const fetchFn = async (url, init = {}) => {
    url = String(url); log.push((init.method || 'GET') + ' ' + url.split('?')[0]);
    if (url.startsWith('https://oauth2.googleapis.com/token')) return Response.json({ access_token: 't', expires_in: 3600 });
    if (!url.startsWith('https://storage.googleapis.com/')) throw new Error('unexpected host ' + url);
    if (init.method === 'POST') { if (failPut) return new Response('x', { status: 503 }); const n = decodeURIComponent(/name=([^&]+)/.exec(url)[1]); store.set(n, new Uint8Array(init.body)); return Response.json({ name: n }); }
    const o = store.get(decodeURIComponent(/\/o\/([^?]+)/.exec(url)[1])); return o ? new Response(o) : new Response('', { status: 404 });
  };
  return { sa, saJson: JSON.stringify(sa), store, log, fetchFn, setFail: (v) => { failPut = v; } };
}
