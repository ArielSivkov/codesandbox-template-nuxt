/* זיהוי מכשיר: מחזיר low / medium / high לפי זיכרון, ליבות, כרטיס מסך וסוג המסך */
window.ESH=(function(){
  var c=document.createElement('canvas'),gl2=null,gl=null,gpu='';
  try{gl2=c.getContext('webgl2');gl=gl2||c.getContext('webgl');var x=gl&&gl.getExtension('WEBGL_debug_renderer_info');if(x)gpu=String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL))}catch(e){}
  var mem=navigator.deviceMemory||0,cores=navigator.hardwareConcurrency||4,phone=matchMedia('(pointer:coarse)').matches,save=!!(navigator.connection&&navigator.connection.saveData);
  var soft=/SwiftShader|llvmpipe|Basic Render/i.test(gpu),weakGpu=/Mali-[GT]?[0-5]\d\b|Adreno \(TM\) [3-5]\d\d|PowerVR/i.test(gpu);
  var strong=/NVIDIA|GeForce|RTX|Radeon RX|Apple M\d|Arc\(TM\)/i.test(gpu);
  var tier='medium';
  if(soft||save||weakGpu||(mem&&mem<=3)||cores<=2)tier='low';
  else if(!phone&&strong&&cores>=8&&(!mem||mem>=8))tier='high';
  return{tier:tier,gpu:gpu,mem:mem,cores:cores,phone:phone,webgl:!!gl,modern:!!gl2&&'DecompressionStream' in window,
         he:{low:'חסכונית',medium:'בינונית',high:'גבוהה'}};
})();
