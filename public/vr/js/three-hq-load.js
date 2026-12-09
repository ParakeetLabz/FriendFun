// Loads the FULL three.js r187 bundle + addons (post-processing, Sky, Water, RoomEnvironment, noise, BufferGeometryUtils)
// split into 12 parts for the upload size limit. Superset of three-load.js's subset — same class names.
const parts = 12, base = new URL('../three-hq/', import.meta.url);
const src = (await Promise.all(Array.from({ length: parts }, (_, i) => fetch(new URL('p' + i + '.txt?v=1', base)).then(r => { if (!r.ok) throw new Error('three-hq part ' + i); return r.text(); })))).join('');
const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
export const T = await import(url);
