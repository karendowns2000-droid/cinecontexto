'use strict';
function createTurntable() {
  const el=id=>document.getElementById(id);
  const panel=el('ar-model-panel'), photo=el('model-fallback'), canvas=el('model-turntable');
  const controls=el('turntable-controls'), ctx=canvas.getContext('2d');
  let atlas, frame=0, zoom=1, dragging=null, active=false, map=false;
  function paint() {
    if(!active)return;
    if(map){
      photo.style.transform='perspective(950px) rotateX(23deg) rotateZ('+frame*15+'deg) scale('+zoom+')';
    }else if(atlas?.complete && atlas.naturalWidth && ctx){
      const w=atlas.naturalWidth/6,h=atlas.naturalHeight/4;
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(atlas,(frame%6)*w,Math.floor(frame/6)*h,w,h,
        (1-zoom)*canvas.width/2,(1-zoom)*canvas.height/2,canvas.width*zoom,canvas.height*zoom);
      canvas.hidden=false;photo.hidden=true;
    }
  }
  function move(n){frame=(n%24+24)%24;paint();}
  function reset(){frame=0;zoom=1;el('turn-zoom').value=1;paint();}
  el('turn-left').addEventListener('click',()=>move(frame-1));
  el('turn-right').addEventListener('click',()=>move(frame+1));
  el('turn-zoom').addEventListener('input',e=>{zoom=Number(e.target.value);paint();});
  panel.addEventListener('pointerdown',e=>{
    if(!active || e.button!==0 || !e.isPrimary)return;
    dragging={id:e.pointerId,x:e.clientX,start:frame};
    panel.setPointerCapture(e.pointerId);
  });
  panel.addEventListener('pointermove',e=>{
    if(dragging?.id===e.pointerId)move(dragging.start-Math.round((e.clientX-dragging.x)/12));
  });
  ['pointercancel','pointerup','lostpointercapture'].forEach(type=>panel.addEventListener(type,()=>{dragging=null;}));
  function keydown(e) {
    if(!active || !['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();move(frame+(e.key==='ArrowLeft'?-1:1));
  }
  panel.addEventListener('keydown',keydown);
  function show(isMap) {
    active=true;map=isMap;reset();
    controls.hidden=false;panel.classList.add('turntable-mode');panel.tabIndex=0;panel.setAttribute('role','group');
    panel.setAttribute('aria-label',isMap?'Mapa de mesa. Usa las flechas para girar.':'Vista de 360 grados de Scarlett O’Hara. Usa las flechas para girar.');
    if(!map && !atlas){
      atlas=new Image();atlas.onload=paint;
      atlas.onerror=()=>{atlas=null;controls.hidden=true;};
      atlas.src='assets/ar/scarlett-360.webp';
    }
    paint();
  }
  function hide() {
    active=false;dragging=null;controls.hidden=true;canvas.hidden=true;photo.style.transform='';
    panel.classList.remove('turntable-mode');panel.removeAttribute('tabindex');panel.removeAttribute('role');panel.removeAttribute('aria-label');
  }
  return {show,hide,reset};
}
