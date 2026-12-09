const V = '1.0.0', CHUNK_MAX = 1000000, NAME_RE = /^[a-zA-Z0-9._-]{1,128}$/;
const safeName = s => typeof s === 'string' && NAME_RE.test(s) && s !== '.' && s !== '..' && !/\.\./.test(s);
const J = Object.freeze({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: J });
function eq(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const readyDbs = new WeakSet();
async function init(db) {
  if (readyDbs.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS hq_photos (session TEXT NOT NULL, name TEXT NOT NULL, bytes INTEGER, w INTEGER, h INTEGER, nchunks INTEGER, done INTEGER DEFAULT 0, created_at TEXT, meta_json TEXT, PRIMARY KEY(session, name))').run();
  await db.prepare('CREATE TABLE IF NOT EXISTS hq_chunks (session TEXT NOT NULL, name TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB, PRIMARY KEY(session, name, idx))').run();
  readyDbs.add(db);
}
export default {
  async fetch(req, env) {
    try {
      if (!req || typeof req.url !== 'string' || !req.headers || typeof req.headers.get !== 'function') return json({ ok: false, error: 'bad request' }, 400);
      let u;
      try { u = new URL(req.url); } catch (_) { return json({ ok: false, error: 'bad request' }, 400); }
      const p = u.pathname;
      const method = typeof req.method === 'string' ? req.method.toUpperCase() : '';
      if (p === '/') {
        if (method !== 'GET' && method !== 'HEAD') return json({ ok: false, error: 'method' }, 405);
        return new Response(method === 'HEAD' ? null : PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'", 'Permissions-Policy': 'geolocation=(), microphone=()' } });
      }
      if (p === '/health') {
        if (method !== 'GET' && method !== 'HEAD') return json({ ok: false, error: 'method' }, 405);
        return json({ ok: true, service: 'esh27-scan-hq', v: V });
      }
      if (!env || typeof env.HQ_KEY !== 'string' || env.HQ_KEY.length < 32 || !env.DB) return json({ ok: false, error: 'not configured' }, 503);
      if (!eq(req.headers.get('X-Key') || '', env.HQ_KEY)) return json({ ok: false, error: 'Unauthorized' }, 401);
      const session = u.searchParams.get('session') || '', name = u.searchParams.get('name') || '';
      if (!safeName(session)) return json({ ok: false, error: 'session' }, 400);
      await init(env.DB);
      if (p === '/api/status') {
        if (method !== 'GET' && method !== 'HEAD') return json({ ok: false, error: 'method' }, 405);
        const r = await env.DB.prepare('SELECT COUNT(*) n, SUM(bytes) bytes FROM hq_photos WHERE session = ?1 AND done = 1').bind(session).first();
        return json({ ok: true, session, photos: (r && r.n) || 0, bytes: (r && r.bytes) || 0 });
      }
      if (p === '/api/chunk') {
        if (method !== 'POST') return json({ ok: false, error: 'method' }, 405);
        if (!safeName(name)) return json({ ok: false, error: 'name' }, 400);
        const rawIdx = u.searchParams.get('idx') || '', rawTotal = u.searchParams.get('total') || '';
        if (!/^\d+$/.test(rawIdx) || !/^\d+$/.test(rawTotal)) return json({ ok: false, error: 'idx/total' }, 400);
        const idx = Number(rawIdx), total = Number(rawTotal);
        if (!(total >= 1 && total <= 40 && idx >= 0 && idx < total)) return json({ ok: false, error: 'idx/total' }, 400);
        const cl = Number(req.headers.get('Content-Length') || '0');
        if (Number.isFinite(cl) && (cl < 0 || cl > CHUNK_MAX)) return json({ ok: false, error: 'chunk size' }, 413);
        const body = await req.arrayBuffer();
        if (!body || !body.byteLength || body.byteLength > CHUNK_MAX) return json({ ok: false, error: 'chunk size' }, 413);
        await env.DB.prepare('INSERT OR REPLACE INTO hq_chunks VALUES (?1, ?2, ?3, ?4)').bind(session, name, idx, body).run();
        if (idx === total - 1) {
          const c = await env.DB.prepare('SELECT COUNT(*) n, SUM(LENGTH(data)) bytes FROM hq_chunks WHERE session = ?1 AND name = ?2 AND idx < ?3').bind(session, name, total).first();
          if (!c || c.n !== total) return json({ ok: false, error: 'missing chunks', have: c ? c.n : 0, total }, 409);
          if (!(Number.isInteger(c.bytes) && c.bytes > 0 && c.bytes <= total * CHUNK_MAX)) return json({ ok: false, error: 'invalid chunk bytes' }, 500);
          const rawW = u.searchParams.get('w') || '', rawH = u.searchParams.get('h') || '';
          const rw = /^\d+$/.test(rawW) ? Number(rawW) : NaN, rh = /^\d+$/.test(rawH) ? Number(rawH) : NaN;
          const w = Number.isInteger(rw) && rw > 0 && rw <= 20000 ? rw : null;
          const h = Number.isInteger(rh) && rh > 0 && rh <= 20000 ? rh : null;
          let meta = '{}';
          try {
            const parsed = JSON.parse(decodeURIComponent((req.headers.get('X-Meta') || '').slice(0, 2000)));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) meta = JSON.stringify(parsed);
          } catch (e) { meta = '{}'; }
          await env.DB.prepare('INSERT OR REPLACE INTO hq_photos VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?8)').bind(session, name, c.bytes, w, h, total, new Date().toISOString(), meta).run();
          return json({ ok: true, done: true, bytes: c.bytes });
        }
        return json({ ok: true, done: false });
      }
      return json({ ok: false, error: 'not found' }, 404);
    } catch (e) { return json({ ok: false, error: 'guarded' }, 500); }
  },
};
const PAGE = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ESH27 scan HQ</title>
<style>body{font:17px/1.5 system-ui,sans-serif;margin:0;padding:18px;background:#101614;color:#e7eeea}h1{font-size:22px;margin:0 0 4px}p{margin:6px 0;color:#9aa9a2}
label.btn,button{display:block;width:100%;box-sizing:border-box;font:600 19px system-ui;padding:16px;margin:12px 0;border-radius:12px;border:0;background:#56c7ad;color:#06241d;text-align:center}
label.alt{background:#22302b;color:#e7eeea;border:1px solid #3a4a44}input[type=file]{display:none}input[type=text]{width:100%;box-sizing:border-box;font:17px system-ui;padding:12px;border-radius:10px;border:1px solid #3a4a44;background:#18211e;color:#e7eeea}
#bar{height:14px;background:#22302b;border-radius:7px;overflow:hidden;margin:14px 0}#fill{height:100%;width:0;background:#56c7ad}#st{font-size:18px;color:#e7eeea}#log{font-size:14px;color:#9aa9a2;white-space:pre-wrap}.bad{color:#ffb4a1}</style></head><body>
<h1>&#128247; &#1505;&#1493;&#1512;&#1511; &#1502;&#1492;&#1497;&#1512; &#183; &#1488;&#1497;&#1499;&#1493;&#1514; &#1502;&#1500;&#1488;&#1492;</h1>
<p id="sub"></p>
<input type="text" id="label" maxlength="24" autocomplete="off">
<label class="btn" id="lCam"><input type="file" id="cam" accept="image/*" capture="environment"><span id="tCam"></span></label>
<label class="btn alt" id="lGal"><input type="file" id="gal" accept="image/*" multiple><span id="tGal"></span></label>
<div id="bar"><div id="fill"></div></div><div id="st"></div><div id="log"></div>
<script>
(function(){
var T={sub:'\\u05d4\\u05ea\\u05de\\u05d5\\u05e0\\u05d5\\u05ea \\u05e2\\u05d5\\u05dc\\u05d5\\u05ea \\u05e8\\u05e7 \\u05dc\\u05de\\u05e1\\u05d3 \\u05e9\\u05dc esh27. \\u05d1\\u05dc\\u05d9 \\u05e4\\u05e8\\u05e6\\u05d5\\u05e4\\u05d9\\u05dd \\u05d5\\u05dc\\u05d5\\u05d7\\u05d9\\u05d5\\u05ea \\u05e8\\u05d9\\u05e9\\u05d5\\u05d9 \\u05db\\u05db\\u05dc \\u05d4\\u05d0\\u05e4\\u05e9\\u05e8.',
ph:'\\u05e9\\u05dd \\u05d4\\u05de\\u05e7\\u05d5\\u05dd (\\u05d1\\u05d0\\u05e0\\u05d2\\u05dc\\u05d9\\u05ea, \\u05dc\\u05de\\u05e9\\u05dc monart)',cam:'\\ud83d\\udcf7 \\u05e6\\u05dc\\u05dd \\u05ea\\u05de\\u05d5\\u05e0\\u05d4',gal:'\\ud83d\\uddbc \\u05d1\\u05d7\\u05e8 \\u05ea\\u05de\\u05d5\\u05e0\\u05d5\\u05ea \\u05de\\u05d4\\u05d2\\u05dc\\u05e8\\u05d9\\u05d4',
nokey:'\\u05d7\\u05e1\\u05e8 \\u05de\\u05e4\\u05ea\\u05d7. \\u05e4\\u05ea\\u05d7 \\u05d0\\u05ea \\u05d4\\u05e7\\u05d9\\u05e9\\u05d5\\u05e8 \\u05d4\\u05de\\u05dc\\u05d0 \\u05e9\\u05e7\\u05d9\\u05d1\\u05dc\\u05ea.',up:'\\u05e2\\u05dc\\u05d5',of:'\\u05de\\u05ea\\u05d5\\u05da',fail:'\\u05e0\\u05db\\u05e9\\u05dc\\u05d5',done:'\\u2705 \\u05d1\\u05de\\u05e1\\u05d3',ses:'\\u05e1\\u05e9\\u05df'};
var $=function(i){return document.getElementById(i)};$('sub').textContent=T.sub;$('label').placeholder=T.ph;$('tCam').textContent=T.cam;$('tGal').textContent=T.gal;
var key='';try{var m=/[#&]k=([0-9a-f]{64})/.exec(location.hash);if(m){localStorage.setItem('hqk',m[1]);history.replaceState(null,'',location.pathname);}key=localStorage.getItem('hqk')||'';}catch(e){}
if(!key){$('st').textContent=T.nokey;$('st').className='bad';}
var d=new Date(),pad=function(n){return String(n).padStart(2,'0')},stamp=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+'-'+pad(d.getMinutes());
try{$('label').value=localStorage.getItem('hql')||'';}catch(e){}
function session(){var l=($('label').value||'scan').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'scan';try{localStorage.setItem('hql',$('label').value);}catch(e){}return 'hq_'+l+'_'+stamp;}
var q=[],busy=false,ok=0,bad=0,total=0,seq=0;
function show(){$('fill').style.width=(total?Math.round(100*(ok+bad)/total):0)+'%';$('st').textContent=T.up+' '+ok+' '+T.of+' '+total+(bad?' \\u00b7 '+T.fail+' '+bad:'')+(ok&&!q.length&&!busy?'  '+T.done:'');$('st').className=bad?'bad':'';$('log').textContent=T.ses+': '+session();}
function prep(f){return new Promise(function(res){
  if(f.size<=1800000&&/jpe?g$/i.test(f.type)){res({blob:f,w:0,h:0,src:'original'});return;}
  var img=new Image(),url=URL.createObjectURL(f);img.onload=function(){var maxDim=Math.max(img.naturalWidth,img.naturalHeight);if(!(maxDim>0)){URL.revokeObjectURL(url);res({blob:f,w:0,h:0,src:'original-empty'});return;}var M=3200,s=Math.min(1,M/maxDim),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));
    var ctx2=c.getContext('2d');if(!ctx2){URL.revokeObjectURL(url);res({blob:f,w:0,h:0,src:'original-noctx'});return;}ctx2.drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);c.toBlob(function(b){res(b?{blob:b,w:c.width,h:c.height,src:'canvas3200q90'}:{blob:f,w:0,h:0,src:'original-fallback'});},'image/jpeg',0.9);};
  img.onerror=function(){URL.revokeObjectURL(url);res({blob:f,w:0,h:0,src:'original-undecoded'});};img.src=url;});}
async function send(f){var p=await prep(f),name='p'+String(++seq).padStart(4,'0')+'_'+Date.now()+'.jpg',C=900000,n=Math.max(1,Math.ceil(p.blob.size/C));
  if(n>40)throw new Error('too big');
  for(var i=0;i<n;i++){var okc=false;for(var a=0;a<4&&!okc;a++){try{var r=await fetch('/api/chunk?session='+session()+'&name='+name+'&idx='+i+'&total='+n+'&w='+p.w+'&h='+p.h,{method:'POST',headers:{'X-Key':key,'X-Meta':encodeURIComponent(JSON.stringify({orig:f.name.slice(0,60),origBytes:f.size,lastModified:f.lastModified,src:p.src,v:'hq1.0.0'}))},body:p.blob.slice(i*C,(i+1)*C)});
      if(r.status===401)throw new Error('401');okc=r.ok;}catch(e){if(String(e).indexOf('401')>=0)throw e;}if(!okc)await new Promise(function(z){setTimeout(z,1500*(a+1))});}
    if(!okc)throw new Error('chunk');}}
async function pump(){if(busy)return;busy=true;while(q.length){var f=q.shift();try{await send(f);ok++;}catch(e){bad++;if(String(e).indexOf('401')>=0){$('log').textContent=T.nokey;}}show();}busy=false;show();}
function add(files){if(!key)return;for(var i=0;i<files.length;i++){q.push(files[i]);total++;}show();pump();}
$('cam').addEventListener('change',function(){add(this.files);this.value='';});$('gal').addEventListener('change',function(){add(this.files);this.value='';});
window.addEventListener('beforeunload',function(e){if(busy||q.length){e.preventDefault();e.returnValue='';}});show();
})();
</script></body></html>`;
