'use strict';
function createPosterScanner({status, updateMovie, openSheet, currentMovie, stopCamera}) {
  const el = id => document.getElementById(id);
  const photo = el('scan-photo'), video = el('ar-camera-video'), track = el('scan-track');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const posterFiles = {'lo-que-el-viento':'viento','nacimiento-nacion':'nacion','joker':'joker',
    'haz-lo-correcto':'haz','naranja-mecanica':'naranja','apocalipsis-ahora':'apocalipsis'};
  let worker = null, generation = 0, nextId = 0, pending = null, timer = 0;
  let live = false, active = false, photoURL = '', lastHit = 0, shownKey = '';

  function refreshReference() {
    const url = 'assets/poster-' + posterFiles[currentMovie()] + '.webp';
    el('scan-example').src = url;
    el('scan-reference').href = url;
  }

  function explain(key, source) {
    const movie = MOVIES_META[key];
    shownKey = key;
    el('scan-source').textContent = source;
    el('scan-film-title').textContent = movie.title + ' (' + movie.year + ')';
    el('scan-summary').textContent = movie.holoSummary;
    el('holo-card-output').hidden = false;
  }

  function clearOutline() {
    track.setAttribute('hidden','');
    el('scan-caption').hidden = true;
  }

  function clearFrame() {
    clearTimeout(timer);
    generation++;
    pending = null;
    lastHit = 0;
    clearOutline();
  }

  function clearPhoto() {
    photo.hidden = true;
    photo.removeAttribute('src');
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoURL = '';
  }

  function nextFrame() {
    clearTimeout(timer);
    if (active && live) timer = setTimeout(() => readFrame(video, true), 240);
  }

  function setLive(value) {
    live = value;
    clearFrame();
    if (value) {
      clearPhoto();
      el('holo-card-output').hidden = true;
      shownKey = '';
    }
    el('scan-idle').hidden = live || !photo.hidden;
    if (value) nextFrame();
  }

  function onResult(e) {
    const msg = e.data;
    if (msg.ready) return;
    if (msg.error && !msg.id) { workerFailed(); return; }
    if (!pending || pending.id !== msg.id || !active) return;
    const job = pending;
    pending = null;
    if (job.generation !== generation) { nextFrame(); return; }
    if (msg.error) { workerFailed(); return; }
    if (msg.result) {
      const match = msg.result;
      updateMovie(match.key);
      refreshReference();
      if (shownKey !== match.key || el('holo-card-output').hidden)
        explain(match.key, 'Cartel reconocido');
      else el('scan-source').textContent = 'Cartel reconocido';
      const title = MOVIES_META[match.key].title;
      const message = 'Cartel reconocido · ' + title;
      status(message);
      track.setAttribute('viewBox', '0 0 ' + job.width + ' ' + job.height);
      track.querySelector('polygon').setAttribute('points', match.corners.map(p =>
        (p[0]*job.width).toFixed(1) + ',' + (p[1]*job.height).toFixed(1)).join(' '));
      track.removeAttribute('hidden');
      el('scan-caption').textContent = title;
      el('scan-caption').hidden = false;
      lastHit = performance.now();
    } else if (!job.live || performance.now() - lastHit > 1100) {
      clearOutline();
      if (job.live) status('Buscando un cartel. Acércate y mantenlo completo dentro de la cámara.');
      else {
        el('holo-card-output').hidden = true;
        status('No encontré uno de los seis carteles. Prueba una foto más nítida o consulta la película seleccionada.');
      }
    }
    nextFrame();
  }

  function workerFailed() {
    if (worker) worker.terminate();
    worker = null;
    clearFrame();
    live = false;
    status('El reconocimiento no pudo iniciarse. Vuelve a elegir una foto o consulta la película seleccionada.');
  }

  function readFrame(source, isLive) {
    if (!active || pending || (isLive && !live)) return;
    const w = isLive ? source.videoWidth : source.naturalWidth;
    const h = isLive ? source.videoHeight : source.naturalHeight;
    if (!w || !h || (isLive && source.readyState < 2)) { nextFrame(); return; }
    const scale = Math.min(1, 560 / Math.max(w,h));
    const width = Math.max(1, Math.round(w * scale)), height = Math.max(1, Math.round(h * scale));
    try {
      canvas.width=width; canvas.height=height;
      ctx.drawImage(source,0,0,width,height);
      const rgba = ctx.getImageData(0,0,width,height).data;
      if (!worker) {
        worker = new Worker('assets/ar/escaner-worker.js');
        worker.onmessage = onResult;
        worker.onerror = workerFailed;
      }
      const id = ++nextId;
      pending = {id,width,height,generation,live:isLive};
      worker.postMessage({id,width,height,rgba}, [rgba.buffer]);
    } catch { workerFailed(); }
  }

  el('scan-demo').addEventListener('click',()=>{
    if (!active) return;
    stopCamera();clearFrame();clearPhoto();
    const token=generation;
    shownKey='';el('holo-card-output').hidden=true;
    photo.onload=()=>{
      if(!active || token!==generation)return;
      photo.hidden=false;el('scan-idle').hidden=true;
      status('Reconociendo el cartel de ejemplo…');readFrame(photo,false);
    };
    photo.onerror=()=>{if(token===generation)status('No se pudo cargar el cartel de ejemplo. Elige una foto.');};
    photo.src=el('scan-example').src;
  });
  el('scan-choose').addEventListener('click', () => el('scan-file').click());
  el('scan-file').addEventListener('change', () => {
    const file = el('scan-file').files[0];
    el('scan-file').value = '';
    if (!file || !active) return;
    stopCamera();
    clearFrame(); clearPhoto();
    shownKey = ''; el('holo-card-output').hidden = true;
    photoURL = URL.createObjectURL(file);
    const token = generation;
    photo.onload = () => {
      if (!active || token !== generation) return;
      photo.hidden = false; el('scan-idle').hidden = true;
      status('Reconociendo el cartel de la fotografía…'); readFrame(photo, false);
    };
    photo.onerror = () => {
      if (token !== generation) return;
      clearPhoto(); el('scan-idle').hidden = false;
      status('No se pudo leer la foto. Elige una imagen JPEG, PNG o WebP.');
    };
    photo.src = photoURL;
  });

  function manual() {
    if (live || !photo.hidden) stopCamera();
    live = false; clearFrame(); clearPhoto(); el('scan-idle').hidden = false;
    refreshReference();
    explain(currentMovie(),'Selección manual');
    status('Consulta manual · ' + MOVIES_META[currentMovie()].title);
  }
  el('scan-manual').addEventListener('click', manual);
  el('scan-sheet').addEventListener('click', () => {if (shownKey) openSheet(shownKey);});
  el('scan-read').addEventListener('click', () => {
    if (shownKey) speakText(MOVIES_META[shownKey].title + '. ' + MOVIES_META[shownKey].holoSummary);
  });
  function open() {
    active=true;refreshReference();el('scan-idle').hidden=false;
    el('holo-card-output').hidden = true;shownKey = '';
    status('Activa la cámara o elige una foto de uno de los seis carteles.');
  }
  function close() {
    active = live = false; clearFrame(); clearPhoto();
    if (worker) worker.terminate();
    worker=null;
  }
  return {open,close,setLive,manual,refreshReference};
}
