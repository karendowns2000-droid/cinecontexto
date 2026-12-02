'use strict';
function createARViewer({status, openSheet}) {
  const el = id => document.getElementById(id);
  const viewer = el('ar-model'), fallback = el('model-fallback');
  const native = el('native-launch'), apple = el('apple-launch'), again = el('model-retry');
  const info = el('model-instructions');
  const audio=el('character-audio'), audioPanel=el('character-audio-panel'), audioStatus=el('character-audio-status');
  const characters={
    'lo-que-el-viento':{title:"Scarlett O’Hara",file:"assets/ar/scarlett",poster:"assets/ar/scarlett.webp",desc:"Explora el modelo original de Scarlett O’Hara desde todos los ángulos. Sin narración ni animación corporal añadida."},
    joker:{title:'Arthur Fleck · Joker',file:'assets/ar/personajes/joker',poster:'assets/poster-joker.webp',desc:'Escucha a Arthur Fleck y reflexiona sobre la exclusión social, la mirada de Gotham y la responsabilidad individual. ¿Cómo construye la película nuestra identificación con el personaje?'},
    'naranja-mecanica':{title:'Alex DeLarge',file:'assets/ar/personajes/alex',poster:'assets/poster-naranja.webp',desc:'Escucha a Alex y analiza la violencia, el tratamiento Ludovico y el libre albedrío. ¿Puede considerarse moral una conducta que no se elige?'},
  };
  let character=null;
  const hasVoice=()=>Boolean(character && character.file!=="assets/ar/scarlett");
  const panel=el("ar-model-panel"), tools=el("mobile-viewer-tools");
  function closeFull(){panel.classList.remove("mobile-full");tools.hidden=true;document.body.classList.remove("viewer-full-open");}
  function openFull(){if(!character)return;panel.classList.add("mobile-full");tools.hidden=false;el("mobile-audio").hidden=!hasVoice();document.body.classList.add("viewer-full-open");}
  el("character-fullscreen").addEventListener("click",openFull);
  el("mobile-exit").addEventListener("click",closeFull);
  el("mobile-camera").addEventListener("click",()=>cameraButton.click());
  el("mobile-audio").addEventListener("click",()=>{if(!hasVoice())return;if(audio.paused)playButton.click();else audio.pause();});
  el("mobile-reset").addEventListener("click",()=>reset());
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeFull();});
  const animationSelect=el('character-animation'), motionButton=el('character-motion'), playButton=el('character-play');
  const cameraButton=el('character-camera-btn'), cameraVideo=el('character-camera'), cameraNote=el('character-camera-note');
  let cameraStream=null, cameraEpoch=0;
  const animationLabels={dance_03:'Baile 3',dance_01:'Baile 1',dance_05:'Baile 5',angry_01:'Enojo',frustrated_01:'Frustración',fold_arms:'Cruzar los brazos'};
  function stopCharacterCamera(){++cameraEpoch;cameraStream?.getTracks().forEach(t=>t.stop());cameraStream=null;cameraVideo.pause();cameraVideo.srcObject=null;cameraVideo.hidden=true;cameraNote.hidden=true;cameraButton.textContent='Abrir cámara en el navegador';el('mobile-camera').textContent='Cámara';el('ar-model-panel').classList.remove('character-camera-on');}
  function pauseAudio(){audio.pause();stopCharacterCamera();}
  function playMotion(){if(character && viewer.loaded && viewer.availableAnimations?.length){viewer.play();motionButton.textContent='Pausar movimiento';}}
  function pauseMotion(){if(character && viewer.loaded){viewer.pause();motionButton.textContent='Reanudar movimiento';}}
  function setupAnimations(){
    animationSelect.replaceChildren();
    const clips=viewer.availableAnimations||[];
    for(const name of clips){const o=document.createElement('option');o.value=name;o.textContent=animationLabels[name]||(name.startsWith('Haz aue')?'Interpretación / diálogo':name);animationSelect.append(o);}
    const selected=clips.find(n=>n.startsWith('Haz aue'))||clips[0];
    animationSelect.disabled=!selected;motionButton.disabled=!selected;playButton.disabled=!hasVoice();cameraButton.disabled=false;animationSelect.hidden=!selected;el("character-animation-label").hidden=!selected;motionButton.hidden=!selected;
    if(selected){animationSelect.value=selected;viewer.animationName=selected;viewer.currentTime=0;playMotion();}
  }
  animationSelect.addEventListener('change',()=>{if(!character||!viewer.loaded)return;viewer.animationName=animationSelect.value;viewer.currentTime=0;playMotion();});
  motionButton.addEventListener('click',()=>{if(viewer.paused)playMotion();else pauseMotion();});
  playButton.addEventListener('click',()=>{if(!hasVoice())return;playMotion();audio.play().catch(()=>audioStatus.textContent='Pulsa reproducir en el control de audio.');});
  audio.addEventListener('play',()=>{playMotion();playButton.textContent='Voz y movimiento en reproducción';});
  audio.addEventListener('pause',()=>{if(character){playButton.textContent='Reproducir voz y movimiento';pauseMotion();}});
  audio.addEventListener('ended',()=>{pauseMotion();playButton.textContent='Reproducir voz y movimiento';});
  cameraButton.addEventListener('click',async()=>{
    if(!character||!viewer.loaded)return;
    if(cameraStream){stopCharacterCamera();return;}
    if(!navigator.mediaDevices?.getUserMedia){status('La cámara necesita HTTPS y un navegador compatible. Puedes continuar en el visor 3D.');return;}
    const token=++cameraEpoch;cameraButton.disabled=true;
    try{let stream;try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:960},height:{ideal:540}},audio:false});}catch(e){if(!['NotFoundError','OverconstrainedError'].includes(e.name))throw e;stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});}
      if(token!==cameraEpoch||!active||!character){stream.getTracks().forEach(t=>t.stop());return;}
      cameraStream=stream;cameraVideo.srcObject=stream;cameraVideo.hidden=false;cameraNote.hidden=false;el('ar-model-panel').classList.add('character-camera-on');cameraButton.textContent='Cerrar cámara';el('mobile-camera').textContent='Cerrar cámara';await cameraVideo.play();playMotion();status(hasVoice()?'Cámara activa. Reproduce la voz con el control del personaje.':'Cámara activa. Gira el modelo con el dedo.');
    }catch(e){if(token===cameraEpoch){stopCharacterCamera();status(e.name==='NotAllowedError'?'Permite la cámara en Safari o Chrome y vuelve a pulsar Cámara.':'No se pudo abrir la cámara ('+e.name+'). Abre el enlace HTTPS en Safari o Chrome; el visor 3D sigue disponible.');}}
    finally{if(active&&character)cameraButton.disabled=false;}
  });
  function configureAudio(){
    stopCharacterCamera();animationSelect.replaceChildren();animationSelect.disabled=true;motionButton.disabled=true;playButton.disabled=true;cameraButton.disabled=true;playButton.textContent="Reproducir voz y movimiento";audio.pause();audio.removeAttribute('src');audio.load();audioPanel.hidden=!character;audioStatus.textContent='';const voiced=hasVoice();for(const id of ['character-voice-intro','character-audio','character-play','character-restart','character-audio-status'])el(id).hidden=!voiced;el('mobile-audio').hidden=!voiced;
    if(hasVoice()){audio.src=character.file+'.mp3';audio.load();audio.setAttribute('aria-label','Monólogo de '+character.title);playButton.disabled=false;}
  }
  el('character-restart').addEventListener('click',()=>{if(!hasVoice())return;audio.currentTime=0;audio.play().catch(()=>audioStatus.textContent='Pulsa reproducir en el control de audio.');});
  audio.addEventListener('error',()=>{if(hasVoice())audioStatus.textContent='No se pudo cargar la grabación. Recarga la página.';});
  let registered = null, filename = '', key = '', isMap = false, generation = 0, active = false;
  const turntable=createTurntable();
  const android=el('android-launch');
  let fallbackActive=false, canRender, appleAR = false;
  function graphicsAvailable() {
    if(canRender===undefined){
      try {
        const c=document.createElement('canvas'), gl=c.getContext('webgl2',{antialias:true});
        canRender=Boolean(gl); // Do not deliberately lose a WebGL context on mobile.
      }catch{canRender=false;}
    }
    return canRender;
  }
  const isAndroid = /Android/i.test(navigator.userAgent);
  function configureAndroid(){
    const address=new URL(filename+'.glb',document.baseURI);
    const returnUrl=new URL(location.href);
    returnUrl.searchParams.set('ra','alternativa');
    if(isMap)returnUrl.searchParams.set('mapa',key);
    returnUrl.hash=isMap?'mapa-ar':key==='joker'?'joker-3d':key==='naranja-mecanica'?'alex-3d':'scarlett';
    android.href='intent://arvr.google.com/scene-viewer/1.0?file='+encodeURIComponent(address.href)+
      '&mode=ar_preferred#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url='+
      encodeURIComponent(returnUrl.href)+';end;';
  }
  try { appleAR = document.createElement('a').relList.supports('ar'); } catch {}
  const gestureHelp = 'Arrastra para girar. Usa dos dedos o la rueda para acercarte.';

  function syncCapabilities() {
    if (!active) return;
    apple.hidden = !appleAR || hasVoice();
    native.hidden = fallbackActive || (appleAR && !hasVoice()) || !viewer.loaded || !viewer.canActivateAR;
    native.textContent=character? (appleAR ? "Abrir visor RA de iPhone (modelo sin voz ni animación garantizada)" : "Ver en mi espacio (RA)") : "Ver en mi espacio";
    android.hidden = !isAndroid || !native.hidden || appleAR;
    android.textContent=character?'Abrir visor 3D/RA de Android':'Ver en mi espacio';
    if(fallbackActive) {
      info.textContent='Arrastra o usa los botones para girar. Puedes ajustar el tamaño con el control de zoom.'+
        (appleAR||isAndroid?' Para usar la cámara, toca «Ver en mi espacio».':' Para colocarlo en tu espacio, abre esta página en un teléfono compatible.');
      return;
    }
    if(character){info.textContent=gestureHelp+(hasVoice()?' Para conservar voz y animaciones, usa el visor móvil y activa la cámara dentro de la web. El visor nativo puede mostrar solo una animación o una vista estática.':' Usa el visor móvil o Ver en mi espacio para colocar a Scarlett, sin voz.');return;}
    if (!apple.hidden || !native.hidden)
      info.textContent = 'Toca «Ver en mi espacio», mueve el teléfono despacio y apunta a una superficie plana e iluminada.';
    else info.textContent = gestureHelp + ' Para colocarlo en tu espacio, abre esta página en Safari de iPhone o Chrome de un Android compatible.';
  }
  function failed() {
    closeFull();
    if (!active) return;
    fallbackActive=true;viewer.hidden=true;fallback.hidden=false;again.hidden=!graphicsAvailable();
    el('model-progress-fill').style.width='0';
    if(!character)turntable.show(isMap);syncCapabilities();
    status(character?'El modelo 3D no pudo cargarse. Puedes escuchar el monólogo y volver a intentar.':isMap?'Mapa de mesa listo. Puedes girarlo y acercarte.':'Vista de 360° de Scarlett O’Hara. Arrastra para girarla.');
  }
  function ready() {
    if (!active || fallbackActive || viewer.getAttribute('src') !== filename + '.glb' || !viewer.loaded) return;
    fallback.hidden=true;again.hidden=true;
    if(character)setupAnimations();viewer.dismissPoster?.();
    el('model-progress-fill').style.width='0';
    status(isMap?'Mapa de mesa cargado. Arrastra para cambiar el ángulo.':character?character.title+' listo. Gira el modelo'+(hasVoice()?' y reproduce su voz.':'.'):'Scarlett O’Hara está lista. Arrastra para verla desde otro ángulo.');
    syncCapabilities();
  }
  function reset() {
    if(fallbackActive){if(!character)turntable.reset();return;}
    viewer.cameraOrbit=isMap?'0deg 22deg auto':'0deg 81deg auto';
    viewer.cameraTarget='auto auto auto';
    viewer.fieldOfView='30deg';
    viewer.jumpCameraToGoal?.();
  }
  async function open(movie, table, force=false) {
    active=true;isMap=table;key=movie;fallbackActive=false;turntable.hide();viewer.hidden=false;
    const token=++generation;
    character=table?null:characters[key]||null;
    configureAudio();
    viewer.removeAttribute('animation-name');viewer.removeAttribute('autoplay');
    if(character)viewer.setAttribute('autoplay','');
    filename = table ? 'assets/ar/mapas/' + key : character?character.file:'assets/ar/scarlett';
    const poster = character?character.poster:filename+'.webp';
    const title = table ? 'Mapa de mesa' : character?character.title:'Scarlett O’Hara';
    const alt = table ? 'Mapa con tres lugares de ' + MOVIES_META[key].title : character?'Modelo 3D de '+character.title:'Scarlett O’Hara con vestido rojo y guantes, figura de medio cuerpo';
    el('model-title').textContent=title;
    el('model-film').textContent=MOVIES_META[key].title + ' · ' + MOVIES_META[key].year;
    el('model-description').textContent = table ?
      'Coloca este mapa sobre una mesa para recorrer los tres lugares de la película. En el mapa interactivo puedes seleccionar cada punto y cambiar las capas.' :
      character?character.desc:'Explora el vestido rojo, los guantes y el peinado de Scarlett desde todos los ángulos. ¿Qué te sugiere el vestuario sobre el lugar que ocupa en la historia?';
    el('return-map').hidden=!table;
    fallback.src=poster;fallback.alt=alt;fallback.hidden=false;
    viewer.setAttribute('alt',alt);viewer.setAttribute('poster',poster);
    viewer.setAttribute('camera-orbit',table?'0deg 22deg auto':'0deg 81deg auto');
    if(character && key!=='lo-que-el-viento'){viewer.removeAttribute('ios-src');apple.removeAttribute('href');}else{viewer.setAttribute('ios-src',filename+'.usdz');apple.href=filename+'.usdz';}
    configureAndroid();android.hidden=true;apple.hidden=!appleAR||hasVoice();native.hidden=true;again.hidden=true;
    el('model-progress-fill').style.width='0';
    info.textContent=gestureHelp;
    status('Cargando ' + title + '…');
    try {
      if(!graphicsAvailable()){failed();return;}
      if (!registered) registered=import('./vendor/model-viewer.min.js').catch(err=>{registered=null;throw err;});
      await registered;
      if (!active || token!==generation) return;
      if (force) {
        viewer.removeAttribute('src');await new Promise(resolve=>setTimeout(resolve,50));
        if (!active || token!==generation) return;
      }
      viewer.setAttribute('src',filename+'.glb');
      if (viewer.loaded && viewer.dataset.lastSource===filename) ready();
      viewer.dataset.lastSource=filename;
      reset();syncCapabilities();
    } catch { if (active && generation===token) failed(); }
  }
  viewer.addEventListener('load',ready);
  viewer.addEventListener('error',failed);
  viewer.addEventListener('progress', e=>{
    if (!active) return;
    const value=e.detail.totalProgress;
    el('model-progress-fill').style.width=value<1 ? (value*100)+'%' : '0';
  });
  viewer.addEventListener('ar-status', e=>{
    if (!active) return;
    if(e.detail.status==='failed') status('No se pudo iniciar la RA. Revisa el permiso de cámara o continúa con la vista 3D.');
    if(e.detail.status==='object-placed') status('Objeto colocado. Puedes moverte a su alrededor.');
    if(e.detail.status==='not-presenting') syncCapabilities();
  });
  native.addEventListener('click', async()=>{
    try {if(character)playMotion();await viewer.activateAR();}
    catch {status('No se pudo abrir la RA. Revisa el permiso de cámara y vuelve a intentarlo.');}
  });
  el('model-sheet').addEventListener('click',()=>openSheet(key));
  again.addEventListener('click',()=>open(key,isMap,true));
  return {open,reset,pauseAudio,close(){closeFull();active=false;generation++;pauseAudio();if(viewer.loaded)viewer.pause?.();turntable.hide();}};
}
