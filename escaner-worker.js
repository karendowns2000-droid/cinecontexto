'use strict';
// El paquete de descriptores publica su API en window, también dentro del worker.
self.window = self;
importScripts('vendor/jsfeat.min.js', 'reconocimiento.js');
const references = fetch('carteles.json').then(r => {
  if (!r.ok) throw new Error('No se pudieron cargar las referencias.');
  return r.json();
}).then(rows => Carteles.decode(rows));
references.then(() => self.postMessage({ready:true})).catch(() => self.postMessage({error:true}));
self.onmessage = async ({data}) => {
  try {
    const {width, height, rgba, id} = data;
    const gray = new Uint8Array(width * height);
    for (let i=0, j=0; i<gray.length; i++, j+=4) gray[i]=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;
    self.postMessage({id, result: Carteles.recognize(gray, width, height, await references)});
  } catch { self.postMessage({id:data.id,error:true}); }
};
