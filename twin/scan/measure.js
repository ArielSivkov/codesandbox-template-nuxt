
// ===== מודול מדידה: מישור משבצות (הומוגרפיה) + גובה מצלמה/אופק, עם סטיית תקן מחושבת וכיול עצמי =====
(function(){
'use strict';
var $=function(id){return typeof document!=='undefined'&&document&&typeof document.getElementById==='function'?document.getElementById(id):null;};
var isFin=function(v){return typeof v==='number'&&isFinite(v);};
var getIdx=function(o,k){if(!o||typeof o!=='object')return undefined;try{return o[k];}catch(_){return undefined;}};
var LOGF='13A1TiHDNsDw5nZTgVupR9qvYBxJXZaTG';
var M={img:null,iw:0,ih:0,f35:26,fSrc:'ברירת מחדל',pts:[],mode:'plane',file:null,res:null};
var cal=loadCal();

// ---------- מתמטיקה ----------
function gauss(){var u=0,v=0;while(!u)u=Math.random();while(!v)v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);}
function solve(A,b){if(!Array.isArray(A)||!Array.isArray(b)||!b.length||A.length<b.length)return null;var n=b.length,i,j,k;for(i=0;i<n;i++){if(!Array.isArray(A[i])||A[i].length<n||!isFin(b[i]))return null;for(j=0;j<n;j++)if(!isFin(A[i][j]))return null;}for(i=0;i<n;i++){var p=i;for(j=i+1;j<n;j++)if(Math.abs(A[j][i])>Math.abs(A[p][i]))p=j;
  var t=A[i];A[i]=A[p];A[p]=t;t=b[i];b[i]=b[p];b[p]=t;if(!isFin(A[i][i])||Math.abs(A[i][i])<1e-12)return null;
  for(j=i+1;j<n;j++){var f=A[j][i]/A[i][i];for(k=i;k<n;k++)A[j][k]-=f*A[i][k];b[j]-=f*b[i];}}
  var x=new Array(n);for(i=n-1;i>=0;i--){var s=b[i];for(k=i+1;k<n;k++)s-=A[i][k]*x[k];x[i]=s/A[i][i];if(!isFin(x[i]))return null;}return x;}
function homog(src,dst){if(!Array.isArray(src)||!Array.isArray(dst)||src.length<4||dst.length<4)return null;var A=[],b=[];for(var i=0;i<4;i++){var si=getIdx(src,i),di=getIdx(dst,i);if(!si||!di)return null;var x=getIdx(si,0),y=getIdx(si,1),X=getIdx(di,0),Y=getIdx(di,1);if(!isFin(x)||!isFin(y)||!isFin(X)||!isFin(Y))return null;
  A.push([x,y,1,0,0,0,-x*X,-y*X]);b.push(X);A.push([0,0,0,x,y,1,-x*Y,-y*Y]);b.push(Y);}
  var h=solve(A,b);return h?h.concat(1):null;}
function apply(H,p){if(!H||!p)return null;var px=getIdx(p,0),py=getIdx(p,1);if(!isFin(px)||!isFin(py))return null;var h0=getIdx(H,0),h1=getIdx(H,1),h2=getIdx(H,2),h3=getIdx(H,3),h4=getIdx(H,4),h5=getIdx(H,5),h6=getIdx(H,6),h7=getIdx(H,7);if(!isFin(h0)||!isFin(h1)||!isFin(h2)||!isFin(h3)||!isFin(h4)||!isFin(h5)||!isFin(h6)||!isFin(h7))return null;var w=h6*px+h7*py+1;if(!isFin(w)||Math.abs(w)<1e-9)return null;return[(h0*px+h1*py+h2)/w,(h3*px+h4*py+h5)/w];}
function stats(a){if(!Array.isArray(a)||!a.length)return{m:0,s:0};var v=[],i;for(i=0;i<a.length;i++)if(isFin(a[i]))v.push(a[i]);var n=v.length;if(!n)return{m:0,s:0};var m=0,s=0;for(i=0;i<n;i++)m+=v[i];m/=n;if(n<2)return{m:m,s:0};for(i=0;i<n;i++)s+=(v[i]-m)*(v[i]-m);return{m:m,s:Math.sqrt(s/(n-1))};}
function fpx(){return M.f35*Math.hypot(M.iw,M.ih)/43.27;}   // מוקד בפיקסלים מאורך מוקד שקול 35 מ"מ (אלכסון 43.27 מ"מ)

// מונטה-קרלו: מרעיד כל נקודה בסטיית ההקשה, ואת הערכים הידועים בסטיית התקן שלהם
function mc(fn,N){var out=[],i;for(i=0;i<(N||400);i++){var r=fn(function(p){if(!p||!isFin(p[0])||!isFin(p[1]))return null;var s=sigPx();return[p[0]+gauss()*s,p[1]+gauss()*s];});if(r!=null&&isFin(r))out.push(r);}
  return out.length>20?stats(out):null;}
function sigPx(){var el=$('mSigTap'),cv=$('mCv');return (+(el&&el.value)||2)*M.iw/Math.max(1,(cv&&cv.clientWidth)||1);}   // שגיאת הקשה במסך → פיקסלים בתמונה
function num(id){var el=$(id);return el?+el.value:0;}

function computePlane(){
  var P=Array.isArray(M.pts)?M.pts.filter(function(p){return Array.isArray(p)&&isFin(p[0])&&isFin(p[1]);}):[];
  if(P.length<4)return null;var W=num('mW')/100,H=num('mH')/100,sW=num('mWs')/100,sH=num('mHs')/100;
  if(!(W>0)||!(H>0))return null;
  var ref=P.slice(0,4),meas=P.slice(4,16),rows=[],i,j;
  function Hm(jit,w,h){var s=ref.map(jit);return homog(s,[[0,0],[w,0],[w,h],[0,h]]);}
  for(i=0;i<meas.length;i++)for(j=i+1;j<meas.length;j++)(function(a,b){
    var st=mc(function(jit){var w=W+gauss()*sW,h=H+gauss()*sH,Hh=Hm(jit,w,h);if(!Hh)return null;var A=apply(Hh,jit(a)),B=apply(Hh,jit(b));if(!A||!B)return null;return Math.hypot(A[0]-B[0],A[1]-B[1]);});
    rows.push({a:i+1,b:j+1,st:st});})(meas[i],meas[j]);
  // בדיקת עקביות: המלבן הייחוס עצמו
  return{type:'plane',rows:rows,n:meas.length};
}
function computeHeight(){
  var P=Array.isArray(M.pts)?M.pts.filter(function(p){return Array.isArray(p)&&isFin(p[0])&&isFin(p[1]);}):[];
  if(P.length<3)return null;var hz=P[0],h=num('mCam'),sh=num('mCams'),f0=fpx(),sf=f0*(num('mFs')/100),cy=M.ih/2,rows=[],k;
  if(!(f0>1e-6)||!(h>0))return null;
  for(k=1;k+1<P.length;k+=2)(function(base,top,idx){
    function geo(jit){var f=f0+gauss()*sf;if(!(f>1e-6))return null;var hc=h+gauss()*sh,z=jit(hz),b=jit(base),t=jit(top);if(!z||!b||!t)return null;
      var pitch=Math.atan((cy-z[1])/f);   // זווית המצלמה מתחת/מעל לאופק
      var aB=Math.atan((b[1]-cy)/f)+pitch;if(aB<=0.001||aB>=1.56)return null;var d=hc/Math.tan(aB);
      var aT=Math.atan((cy-t[1])/f)-pitch;if(Math.abs(aT)>=1.56)return null;var Hval=hc+d*Math.tan(aT);if(!isFin(Hval)||Hval<=0)return null;return{d:d,H:Hval};}
    var sd=mc(function(j){var g=geo(j);return g&&g.d;}),sH=mc(function(j){var g=geo(j);return g&&g.H;});
    rows.push({i:idx,d:sd,H:sH});})(P[k],P[k+1],(k+1)/2);
  return{type:'height',rows:rows};
}
// ---------- כיול עצמי ----------
function loadCal(){try{var o=JSON.parse(localStorage.getItem('esh27cal')||'{}');return{plane:o&&Array.isArray(o.plane)?o.plane:[],height:o&&Array.isArray(o.height)?o.height:[]};}catch(e){return{plane:[],height:[]};}}
function saveCal(){try{localStorage.setItem('esh27cal',JSON.stringify(cal));}catch(e){}}
function calStat(t){var a=(t==='plane'||t==='height')&&Object.prototype.hasOwnProperty.call(cal,t)&&Array.isArray(cal[t])?cal[t]:[];if(a.length<2)return{b:0,s:0,n:a.length};var st=stats(a.map(function(x){return x&&isFinite(x.err)?x.err:NaN;}));return{b:st.m,s:st.s,n:a.length};}
function corr(t,st){if(!st)return null;var c=calStat(t),m=st.m/Math.max(0.1,1+c.b),s=Math.sqrt(st.s*st.s+Math.pow(c.s*m,2));return{m:m,s:s};}
function fmt(st,u){if(!st||!isFinite(st.m)||!isFinite(st.s))return'—';var cm=u==='cm';var m=cm?st.m*100:st.m,s=cm?st.s*100:st.s;var d=s<0.1?3:s<1?2:s<10?1:0;return m.toFixed(d)+' ± '+s.toFixed(d)+(cm?' ס"מ':' מ\'');}

// ---------- ציור ----------
function draw(){var cv=$('mCv');if(!M.img||!cv)return;var W=cv.clientWidth;if(!(W>0)||!(M.iw>0)||!(M.ih>0))return;var sc=W/M.iw;cv.width=W*devicePixelRatio;cv.height=M.ih*sc*devicePixelRatio;cv.style.height=(M.ih*sc)+'px';
  var g=cv.getContext&&cv.getContext('2d');if(!g)return;g.setTransform(devicePixelRatio*sc,0,0,devicePixelRatio*sc,0,0);g.drawImage(M.img,0,0);
  var r=6/sc;g.lineWidth=2/sc;
  if(M.mode==='plane'&&M.pts.length>=2){g.strokeStyle='#ff8a3d';g.beginPath();M.pts.slice(0,4).forEach(function(p,i){i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]);});if(M.pts.length>=4)g.closePath();g.stroke();}
  if(M.mode==='height'&&M.pts[0]){g.strokeStyle='#3ecf8e';g.setLineDash([10/sc,8/sc]);g.beginPath();g.moveTo(0,M.pts[0][1]);g.lineTo(M.iw,M.pts[0][1]);g.stroke();g.setLineDash([]);
    for(var k=1;k+1<M.pts.length;k+=2){g.strokeStyle='#5ab0ff';g.beginPath();g.moveTo(M.pts[k][0],M.pts[k][1]);g.lineTo(M.pts[k+1][0],M.pts[k+1][1]);g.stroke();}}
  M.pts.forEach(function(p,i){var ref=M.mode==='plane'?i<4:i===0;g.fillStyle=ref?'#ff8a3d':'#5ab0ff';g.beginPath();g.arc(p[0],p[1],r,0,7);g.fill();
    g.fillStyle='#fff';g.font=(14/sc)+'px sans-serif';g.fillText(label(i),p[0]+r*1.4,p[1]-r*1.4);});
  hint();}
function label(i){if(M.mode==='plane')return i<4?('ר'+(i+1)):String(i-3);if(i===0)return'אופק';var o=Math.ceil(i/2);return(i%2?'בסיס ':'ראש ')+o;}
function hint(){var n=M.pts.length,t;
  if(M.mode==='plane')t=n<4?('הקש פינה '+(n+1)+' מתוך 4 של מלבן ידוע (משבצת/מרצפת), לפי הסדר מסביב.'):'עכשיו הקש נקודות למדידה. כל זוג נמדד – מקבלים מטריצת מרחקים.';
  else t=n<1?'הקש על קו האופק (או נקודה בגובה העיניים שלך רחוק).':((n%2)?'הקש על בסיס העצם (איפה שהוא נוגע בקרקע).':'הקש על ראש העצם.');
  var mh=$('mHint');if(mh)mh.textContent=t;}
function loupe(p){var L=$('mLoupe'),g=L&&L.getContext&&L.getContext('2d'),cv=$('mCv');if(!L||!g||!cv||!(cv.clientWidth>0)||!M.img)return;var z=4,R=L.width/2;g.clearRect(0,0,L.width,L.height);g.save();g.beginPath();g.arc(R,R,R,0,7);g.clip();
  var sw=140/z*(M.iw/cv.clientWidth);
  g.drawImage(M.img,p[0]-sw/2,p[1]-sw/2,sw,sw,0,0,L.width,L.height);g.restore();g.strokeStyle='#ff8a3d';g.beginPath();g.moveTo(R-10,R);g.lineTo(R+10,R);g.moveTo(R,R-10);g.lineTo(R,R+10);g.stroke();L.style.display='block';}

// ---------- קלט ----------
function evPt(e){if(!e)return null;var cv=$('mCv');if(!cv)return null;var r=cv.getBoundingClientRect(),t=e.touches?(e.touches.length?e.touches[0]:null):e;if(!t||!isFin(t.clientX)||!isFin(t.clientY)||!(r.width>0)||!(M.iw>0))return null;var sc=M.iw/r.width;return[(t.clientX-r.left)*sc,(t.clientY-r.top)*sc];}
var drag=-1;
function near(p){var cv=$('mCv'),cw=cv?cv.clientWidth:0;if(!(cw>0))return-1;var best=-1,bd=18*M.iw/cw;M.pts.forEach(function(q,i){var d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<bd){bd=d;best=i;}});return best;}
function down(e){if(!M.img||!e)return;if(typeof e.preventDefault==='function')e.preventDefault();var p=evPt(e);if(!p)return;drag=near(p);if(drag<0){M.pts.push(p);drag=M.pts.length-1;}loupe(M.pts[drag]);draw();}
function move(e){if(drag<0||!e)return;if(typeof e.preventDefault==='function')e.preventDefault();var p=evPt(e);if(!p)return;M.pts[drag]=p;loupe(M.pts[drag]);draw();}
function up(){if(drag<0)return;drag=-1;var L=$('mLoupe');if(L)L.style.display='none';calc();}

function exifF(buf){try{var v=new DataView(buf),o=2;if(v.byteLength<4||v.getUint16(0)!==0xFFD8)return null;
  while(o+4<=v.byteLength){var mk=v.getUint16(o),segLen=v.getUint16(o+2);if(segLen<2)break;if(mk===0xFFE1){var t=o+10,le=v.getUint16(t)===0x4949;var u16=function(p){return v.getUint16(p,le);},u32=function(p){return v.getUint32(p,le);};
    var find=function(p,tag){var n=Math.min(256,u16(p));for(var i=0;i<n;i++){var e=p+2+i*12;if(u16(e)===tag)return e;}return-1;};
    var ifd0=t+u32(t+4),ex=find(ifd0,0x8769);if(ex<0)return null;var sub=t+u32(ex+8);
    var e35=find(sub,0xA405);if(e35>=0)return{f35:u16(e35+8),src:'EXIF (שקול 35 מ"מ)'};
    return null;}o+=2+segLen;}}catch(e){}return null;}

var loadGen=0;
function load(file){if(!file)return;var g=++loadGen;M.file=file;M.pts=[];M.res=null;var fr=new FileReader();fr.onload=function(){if(g!==loadGen)return;var f=exifF(fr.result);if(f&&f.f35){M.f35=f.f35;M.fSrc=f.src;}else{M.f35=+$('mF').value||26;M.fSrc='ברירת מחדל – תקן לפי הטלפון';}
    $('mF').value=M.f35;$('mFsrc').textContent=M.fSrc;};fr.readAsArrayBuffer(file);
  createImageBitmap(file,{imageOrientation:'from-image'}).catch(function(){return createImageBitmap(file);}).then(function(bm){if(g!==loadGen){if(bm&&typeof bm.close==='function')try{bm.close();}catch(e){}return;}if(M.img&&typeof M.img.close==='function')try{M.img.close();}catch(e){}M.img=bm;M.iw=bm.width;M.ih=bm.height;$('mOut').innerHTML='';draw();},function(){});}

function calc(){M.f35=+$('mF').value||M.f35;var r=M.mode==='plane'?computePlane():computeHeight();M.res=r;var o=$('mOut');if(!r){o.innerHTML='';return;}
  var c=calStat(M.mode),h='';
  if(r.type==='plane'){if(!r.rows.length){o.textContent='הוסף לפחות 2 נקודות מדידה.';return;}
    h='<table><tr><th>זוג</th><th>מרחק (מתוקן)</th><th>בדיקה</th></tr>'+r.rows.map(function(x,i){return'<tr><td>'+x.a+'↔'+x.b+'</td><td>'+fmt(corr('plane',x.st),x.st&&x.st.m<2?'cm':'m')+'</td><td><button class="sm" data-k="'+i+'">ערך ידוע</button></td></tr>';}).join('')+'</table>';}
  else{h='<table><tr><th>עצם</th><th>מרחק (עומק)</th><th>גובה</th><th>בדיקה</th></tr>'+r.rows.map(function(x,i){return'<tr><td>'+x.i+'</td><td>'+fmt(corr('height',x.d))+'</td><td>'+fmt(corr('height',x.H))+'</td><td><button class="sm" data-k="'+i+'">גובה ידוע</button></td></tr>';}).join('')+'</table>';}
  h+='<div class="msg">כיול עצמי: '+c.n+' בדיקות'+(c.n>=2?(' · הטיה '+(c.b*100).toFixed(1)+'% · פיזור '+(c.s*100).toFixed(1)+'%'):' · עוד אין מספיק בדיקות – סטיית התקן היא מההקשות והייחוס בלבד')+'</div>';
  o.innerHTML=h;
  Array.prototype.forEach.call(o.querySelectorAll('button[data-k]'),function(b){b.onclick=function(){var x=r.rows[+b.dataset.k],st=r.type==='plane'?x.st:x.H;if(!st)return;
    var v=prompt('מה הערך האמיתי? ('+(r.type==='plane'?'ס"מ':'מטרים')+')');if(!v)return;var tv=+v/(r.type==='plane'?100:1);if(!(tv>0))return;
    cal[M.mode].push({err:(st.m-tv)/tv,t:Date.now()});saveCal();calc();};});}

function save(){if(!M.res||!M.file||!window.__esh27drive){if($('mSave'))$('mSave').textContent='אין חיבור לדרייב';return;}var d=new Date(),ts=d.toISOString().replace(/[:.]/g,'-');
  var rec={when:d.toISOString(),mode:M.mode,image:{w:M.iw,h:M.ih,f35:M.f35,fSrc:M.fSrc},points:M.pts,inputs:{W_cm:num('mW'),H_cm:num('mH'),sW_cm:num('mWs'),sH_cm:num('mHs'),cam_m:num('mCam'),scam_m:num('mCams'),f_sigma_pct:num('mFs'),tap_px:num('mSigTap')},
    result:M.res,calibration:calStat(M.mode),note:$('mNote').value,method:'מונטה-קרלו 400 דגימות; מישור: הומוגרפיה מ-4 פינות; גובה: גובה מצלמה + קו אופק + מוקד'};
  var mcp=window.__esh27drive,b='';var u8=new TextEncoder().encode(JSON.stringify(rec,null,1));for(var i=0;i<u8.length;i++)b+=String.fromCharCode(u8[i]);
  $('mSave').textContent='שומר…';
  mcp.callTool('Google Drive','create_file',{title:'מדידה_'+ts+'.json',parentId:LOGF,contentMimeType:'application/json',base64Content:btoa(b),disableConversionToGoogleType:true})
   .then(function(){var fr=new FileReader();fr.onload=function(){mcp.callTool('Google Drive','create_file',{title:'מדידה_'+ts+'.jpg',parentId:LOGF,contentMimeType:'image/jpeg',base64Content:String(fr.result).split(',')[1],disableConversionToGoogleType:true})
     .then(function(){$('mSave').textContent='✓ נשמר בדרייב';},function(){$('mSave').textContent='התמונה לא עלתה';});};fr.readAsDataURL(M.file);},function(){$('mSave').textContent='השמירה נכשלה';});}

// ---------- בניית הממשק ----------
var apiExport=Object.freeze({homog:homog,apply:apply,M:M,computePlane:computePlane,computeHeight:computeHeight});
if(typeof document==='undefined'||!document||typeof document.createElement!=='function'){try{window.__esh27measure=apiExport;}catch(e){}return;}
var css=document.createElement('style');css.textContent='#mWrap table{width:100%;border-collapse:collapse;font-size:14px;margin-top:8px}#mWrap td,#mWrap th{border-bottom:1px solid var(--line);padding:5px;text-align:right}'+
 '#mCv{width:100%;touch-action:none;border-radius:10px;background:#000;display:block}#mLoupe{position:fixed;top:70px;left:12px;width:140px;height:140px;border-radius:50%;border:2px solid #ff8a3d;display:none;z-index:9;background:#000}'+
 '.tabs{display:flex;gap:8px;margin-bottom:12px}.tabs button{flex:1;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--text);font-weight:700}.tabs button.on{background:var(--acc);color:#1b0d03}'+
 '.g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.g2 input,.g1 input{width:100%;background:#0f1214;color:var(--text);border:1px solid var(--line);border-radius:8px;padding:8px}';
if(document.head&&typeof document.head.appendChild==='function')document.head.appendChild(css);
var main=typeof document.querySelector==='function'?document.querySelector('main'):null;
if(!main||!main.parentNode){try{window.__esh27measure=apiExport;}catch(e){}return;}
var tabs=document.createElement('div');tabs.className='tabs';
tabs.innerHTML='<button id="tShot" class="on">📷 צילום</button><button id="tMeas">📏 מדידה</button>';main.parentNode.insertBefore(tabs,main);
var w=document.createElement('div');w.id='mWrap';w.hidden=true;w.style.cssText='padding:0 12px 90px;max-width:640px;margin:0 auto';
w.innerHTML='<div class="tip">📏 <b>קטן וקרוב</b> (משבצת, עובי, מדרכה): מצב "מישור" – מסמנים מלבן ידוע ומודדים כל דבר על אותו משטח.<br>🏢 <b>גדול ורחוק</b> (עמוד, עץ, בניין): מצב "גובה" – מחזיקים את הטלפון בגובה ידוע, מסמנים אופק, בסיס וראש.<br>כל תוצאה מגיעה עם ± מחושב. "ערך ידוע" מלמד את הסורק לתקן את עצמו.</div>'+
 '<div class="tabs"><button id="mmP" class="on">מישור משבצות</button><button id="mmH">גובה ומרחק</button></div>'+
 '<label class="shot">📷 צלם או בחר תמונה למדידה<input id="mFile" type="file" accept="image/*" capture="environment"></label>'+
 '<div class="card" style="margin-top:10px"><div id="mHint" class="msg"></div><canvas id="mCv"></canvas><div class="bar"><button class="sm" id="mUndo">↩ בטל נקודה</button><button class="sm" id="mClear">נקה</button></div></div>'+
 '<div class="card" id="mPlaneIn"><div class="g2"><label class="f">רוחב ייחוס (ס"מ)<input id="mW" type="number" value="30"></label><label class="f">± (ס"מ)<input id="mWs" type="number" value="0.2" step="0.1"></label>'+
 '<label class="f">גובה ייחוס (ס"מ)<input id="mH" type="number" value="30"></label><label class="f">± (ס"מ)<input id="mHs" type="number" value="0.2" step="0.1"></label></div></div>'+
 '<div class="card" id="mHgtIn" hidden><div class="g2"><label class="f">גובה המצלמה מהקרקע (מ\')<input id="mCam" type="number" value="1.5" step="0.01"></label><label class="f">± (מ\')<input id="mCams" type="number" value="0.05" step="0.01"></label>'+
 '<label class="f">מוקד שקול 35 מ"מ<input id="mF" type="number" value="26"></label><label class="f">± (%)<input id="mFs" type="number" value="3"></label></div><div class="msg" id="mFsrc"></div></div>'+
 '<div class="card"><div class="g2"><label class="f">דיוק הקשה (פיקסלי מסך)<input id="mSigTap" type="number" value="2" step="0.5"></label><label class="f">הערה<input id="mNote" type="text" placeholder="מה מדדת ואיפה"></label></div></div>'+
 '<div class="card"><div id="mOut"></div><button class="sm" id="mSave" style="margin-top:8px">💾 שמור לדרייב</button></div><canvas id="mLoupe" width="280" height="280"></canvas>';
main.parentNode.insertBefore(w,main.nextSibling);
function tab(m){$('tShot').className=m?'':'on';$('tMeas').className=m?'on':'';main.hidden=!!m;w.hidden=!m;if(m)draw();}
$('tShot').onclick=function(){tab(0);};$('tMeas').onclick=function(){tab(1);};
function mode(m){M.mode=m;M.pts=[];$('mmP').className=m==='plane'?'on':'';$('mmH').className=m==='height'?'on':'';$('mPlaneIn').hidden=m!=='plane';$('mHgtIn').hidden=m!=='height';$('mOut').innerHTML='';draw();hint();}
$('mmP').onclick=function(){mode('plane');};$('mmH').onclick=function(){mode('height');};
$('mFile').onchange=function(){if(this.files&&this.files[0])load(this.files[0]);this.value='';};
$('mUndo').onclick=function(){M.pts.pop();draw();calc();};$('mClear').onclick=function(){M.pts=[];draw();calc();};$('mSave').onclick=save;
['mW','mH','mWs','mHs','mCam','mCams','mF','mFs','mSigTap'].forEach(function(id){$(id).oninput=calc;});
var cv=$('mCv');cv.addEventListener('touchstart',down,{passive:false});cv.addEventListener('touchmove',move,{passive:false});cv.addEventListener('touchend',up);
cv.addEventListener('mousedown',down);window.addEventListener('mousemove',function(e){if(drag>=0)move(e);});window.addEventListener('mouseup',up);
window.addEventListener('resize',draw);
window.addEventListener('pagehide',function(){if(M.img&&typeof M.img.close==='function')try{M.img.close();}catch(e){}M.img=null;});
hint();
// חשיפה לבדיקות
try{window.__esh27measure=apiExport;}catch(e){}
})();
