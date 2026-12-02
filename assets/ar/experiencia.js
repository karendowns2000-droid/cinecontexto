'use strict';
document.addEventListener('DOMContentLoaded', () => {
  const el=id=>document.getElementById(id);
  const workspace=el('ar-workspace'), video=el('ar-camera-video'), camButton=el('ar-camera-btn');
  const gyroButton=el('ar-gyro-btn'), mapPlane=el('ar-map-plane');
  const status=message=>{
    if (el('ar-status-msg').textContent!==message) el('ar-status-msg').textContent=message;
  };
  let mode='',stream=null,cameraToken=0,askingCamera=false;
  let gyro=false,gyroReceived=false,gyroTimer=0,gyroToken=0;
  let frame=null;
  function openSheet(key) {
    document.querySelector('.movie-card[data-movie="'+key+'"] [data-sheet]')?.click();
  }
  function setMovie(key) {
    if (!Object.hasOwn(AR_DATA,key)) return;
    if (currentARMovie!==key) currentARPinIdx=0;
    currentARMovie=key;el('ar-movie-select').value=key;
    if (mode==='map') renderARMap();
  }
  const scanner=createPosterScanner({status,updateMovie:setMovie,openSheet,currentMovie:()=>currentARMovie,stopCamera:()=>stopCamera()});
  const viewer=createARViewer({status,openSheet});

  function stopCamera() {
    cameraToken++;askingCamera=false;
    const last=stream;stream=null;
    if(last) last.getTracks().forEach(t=>t.stop());
    video.pause();video.srcObject=null;video.hidden=true;delete workspace.dataset.camera;
    camButton.disabled=false;camButton.setAttribute('aria-pressed','false');camButton.textContent='Activar cámara';
    if (mode==='scanner') scanner.setLive(false);
  }
  function cameraError(error) {
    switch(error?.name) {
      case 'NotAllowedError': case 'SecurityError':
        return 'La cámara está bloqueada. Permítela en los ajustes de este sitio o usa una foto en el escáner.';
      case 'NotFoundError': case 'OverconstrainedError':
        return 'No se encontró una cámara. Puedes elegir una foto en el escáner o explorar el mapa en pantalla.';
      case 'NotReadableError': case 'AbortError':
        return 'La cámara está ocupada. Cierra la otra aplicación y vuelve a activarla.';
      default:return 'No se pudo iniciar la cámara. Vuelve a intentarlo o abre el sitio directamente en tu navegador.';
    }
  }
  async function toggleCamera() {
    if (stream || askingCamera) {stopCamera();status('Cámara apagada.');return;}
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      status('Para usar la cámara, abre el enlace HTTPS en Safari o Chrome. También puedes elegir una foto en el escáner.');return;
    }
    const token=++cameraToken;
    askingCamera=true;camButton.textContent='Cancelar solicitud';status('Permite el uso de la cámara para continuar.');
    let capture;
    try {
      try {
        capture=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
      } catch(e) {
        if(token!==cameraToken || !['OverconstrainedError','NotFoundError'].includes(e.name)) throw e;
        capture=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
      }
      if(token!==cameraToken){capture.getTracks().forEach(t=>t.stop());return;}
      stream=capture;video.muted=true;video.srcObject=stream;
      await video.play();
      if(token!==cameraToken)return;
      askingCamera=false;video.hidden=false;workspace.dataset.camera='on';
      camButton.setAttribute('aria-pressed','true');camButton.textContent='Apagar cámara';
      stream.getVideoTracks()[0]?.addEventListener('ended',()=>{
        if (capture===stream) {stopCamera();status('La cámara se desconectó. Puedes volver a activarla.');}
      },{once:true});
      if(mode==='scanner'){scanner.setLive(true);status('Encuadra uno de los seis carteles del catálogo.');}
      else status('Cámara activa. El mapa se superpone a la imagen. Para fijarlo en una superficie, abre el mapa de mesa.');
    }catch(e){if(token===cameraToken){stopCamera();status(cameraError(e));}}
  }

  function endGyro() {
    ++gyroToken;clearTimeout(gyroTimer);window.removeEventListener('deviceorientation',onOrientation);
    gyro=false;gyroReceived=false;gyroButton.disabled=false;
    gyroButton.textContent='Usar giroscopio';gyroButton.setAttribute('aria-pressed','false');
  }
  function onOrientation(e) {
    if(!gyro || mode!=='map' || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma))return;
    if(!gyroReceived){gyroReceived=true;clearTimeout(gyroTimer);gyroButton.textContent='Apagar giroscopio';gyroButton.setAttribute('aria-pressed','true');status('Giroscopio activo. Inclina el teléfono para mover el mapa.');}
    const angle=(window.screen?.orientation?.angle ?? window.orientation ?? 0)*Math.PI/180;
    el('rng-tilt').value=Math.max(0,Math.min(60,Math.round(e.beta*Math.cos(angle)-e.gamma*Math.sin(angle)-12)));
    el('rng-rot').value=Math.max(-160,Math.min(160,Math.round(1.6*(e.gamma*Math.cos(angle)+e.beta*Math.sin(angle)))));
    applyARTransform();
  }
  async function toggleGyro() {
    if(gyro){endGyro();status('Giroscopio apagado. Puedes girar el mapa con el dedo.');return;}
    const sensor=window.DeviceOrientationEvent;
    if(!sensor || !window.isSecureContext){status('Este navegador no ofrece giroscopio. Puedes girar el mapa arrastrándolo.');return;}
    const token=++gyroToken;
    gyroButton.disabled=true;
    try {
      if(typeof sensor.requestPermission==='function' && await sensor.requestPermission()!=='granted'){
        if(token===gyroToken){endGyro();status('Permiso de movimiento denegado. Puedes usar los controles del mapa.');}return;
      }
      if(token!==gyroToken || mode!=='map')return;
      gyro=true;gyroButton.disabled=false;gyroButton.textContent='Cancelar giroscopio';
      status('Inclina el teléfono para detectar el sensor de movimiento.');
      window.addEventListener('deviceorientation',onOrientation);
      gyroTimer=setTimeout(()=>{if(!gyroReceived){endGyro();status('No se recibió movimiento del dispositivo. Arrastra el mapa para girarlo.');}},4000);
    }catch{if(token===gyroToken){endGyro();status('El navegador bloqueó el giroscopio. Puedes arrastrar el mapa.');}}
  }

  function selectMode(next, updateHash=false) {
    const goingMap=next==='map', scanning=next==='scanner', table=next==='surface', modelling=['scarlett','joker','alex'].includes(next)||table;
    if(!goingMap && !scanning && !modelling)return;
    stopCamera();endGyro();scanner.close();viewer.close();frame=null;
    mode=next;workspace.dataset.mode=next;
    for(const button of document.querySelectorAll('[data-ar-mode]')){
      const selected=button.dataset.arMode===(table?'map':next);
      button.setAttribute('aria-pressed',String(selected));button.className='btn '+(selected?'btn-cyan':'btn-outline-neon');
    }
    const visibility={
      'ar-camera-btn':goingMap||scanning,'ar-gyro-btn':goingMap,'ar-center':!scanning,
      'ar-map-head':goingMap,'ar-map-plane':goingMap,'ar-legend':goingMap,'ar-laser-floor':goingMap,'ar-reticle-ring':goingMap,
      'ar-map-controls-group':goingMap,'ar-pin-detail':goingMap,'ar-movie-field':!['scarlett','joker','alex'].includes(next),
      'ar-scanner-overlay':scanning,'scan-controls':scanning,'ar-model-panel':modelling,'ar-model-details':modelling
    };
    for(const [id,show] of Object.entries(visibility))el(id).hidden=!show;
    if(goingMap){renderARMap();applyARTransform();status('Arrastra el mapa para girarlo o elige un lugar para leer su contexto.');}
    if(scanning)scanner.open();
    if(modelling)viewer.open(table?currentARMovie:({scarlett:'lo-que-el-viento',joker:'joker',alex:'naranja-mecanica'})[next],table);
    if(updateHash){
      const hash=({scarlett:'#scarlett',joker:'#joker-3d',alex:'#alex-3d',scanner:'#escaner'})[next]||'#mapa-ar';
      if(location.hash!==hash)history.replaceState(history.state,'',hash);
    }
  }
  window.openARWithMovie = key=>{
    setMovie(key);selectMode('map',true);
    el('mapa-ar').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  };
  function switchFromHash(){
    if(location.hash==='#scarlett')selectMode('scarlett');
    else if(location.hash==='#joker-3d')selectMode('joker');
    else if(location.hash==='#alex-3d')selectMode('alex');
    else if(location.hash==='#escaner')selectMode('scanner');
    else if(location.hash==='#mapa-ar')selectMode('map');
  }
  document.querySelectorAll('[data-ar-mode]').forEach(b=>b.addEventListener('click',()=>{
    if(mode!==b.dataset.arMode)selectMode(b.dataset.arMode,true);
  }));
  el('ar-table-map').addEventListener('click',()=>selectMode('surface'));
  el('return-map').addEventListener('click',()=>selectMode('map'));
  el('ar-movie-select').addEventListener('change',e=>{
    setMovie(e.target.value);
    if(mode==='surface')viewer.open(currentARMovie,true);
    if(mode==='scanner')scanner.manual();
  });
  camButton.addEventListener('click',toggleCamera);
  gyroButton.addEventListener('click',toggleGyro);
  el('ar-center').addEventListener('click',()=>{
    if(mode==='map'){
      endGyro();el('rng-rot').value=0;el('rng-tilt').value=32;el('rng-scale').value=1;
      applyARTransform();status('Vista del mapa centrada.');
    } else {viewer.reset();status('Vista 3D centrada.');}
  });
  ['chk-confed','chk-union','chk-jimcrow'].forEach(id=>el(id).addEventListener('change',renderARMap));
  ['rng-rot','rng-tilt','rng-scale'].forEach(id=>el(id).addEventListener('input',applyARTransform));
  el('ar-pin-detail').addEventListener('click',e=>{
    if(!e.target.closest('[data-read-pin]'))return;
    const pin=AR_DATA[currentARMovie].pins[currentARPinIdx];
    speakText(pin.name+'. En la película. '+pin.filmView+' Contexto histórico. '+pin.histView);
  });
  mapPlane.addEventListener('pointerdown',e=>{
    if(mode!=='map' || !e.isPrimary || e.button!==0 || e.target.closest('g,button'))return;
    frame={id:e.pointerId,x:e.clientX,rot:Number(el('rng-rot').value)};
    mapPlane.setPointerCapture(e.pointerId);
  });
  mapPlane.addEventListener('pointermove',e=>{
    if(!frame || frame.id!==e.pointerId)return;
    el('rng-rot').value=Math.max(-180,Math.min(180,Math.round(frame.rot+(e.clientX-frame.x)*.5)));
    applyARTransform();
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(t=>mapPlane.addEventListener(t,()=>{frame=null;}));
  function release(){
    if(stream||askingCamera){stopCamera();status('Cámara en pausa. Puedes volver a activarla.');}
    if(gyro||gyroButton.disabled)endGyro();
    viewer.pauseAudio();
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  window.addEventListener('pagehide',release);
  window.addEventListener('hashchange',()=>{
    if(['#mapa-ar','#scarlett','#escaner','#joker-3d','#alex-3d'].includes(location.hash))switchFromHash();
    else release();
  });
  if(['#scarlett','#escaner','#joker-3d','#alex-3d'].includes(location.hash))switchFromHash();
  else selectMode('map');
  const entry=new URL(location.href);
  if(entry.searchParams.get('ra')==='alternativa'){
    const movie=entry.searchParams.get('mapa');
    if(movie && Object.hasOwn(AR_DATA,movie)){setMovie(movie);selectMode('surface');}
    status('El visor de RA no está disponible en este teléfono. Puedes explorar la pieza en pantalla.');
    entry.searchParams.delete('ra');entry.searchParams.delete('mapa');history.replaceState(history.state,'',entry);
  }
});
