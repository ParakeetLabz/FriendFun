// Loads the three.js bundle (split into parts for upload size limits) and re-exports it.
const parts = 8, base = new URL('../three/', import.meta.url);
const src = (await Promise.all(Array.from({ length: parts }, (_, i) => fetch(new URL('p' + i + '.txt?v=1', base)).then(r => { if (!r.ok) throw new Error('three part ' + i); return r.text(); })))).join('');
const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
export const T = await import(url);
