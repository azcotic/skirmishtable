/**
 * La mesa 3D guardada en ESTE navegador (IndexedDB 'skirmishtable-mesa'; docs/PLAN-2.0.md, fases 1.2 y 1.3): cada modelo
 * de Steam ya leído y reducido (buffers listos para crear la geometría), cada textura reducida y comprimida, y la ficha
 * 2D (WebP de 128 px) de cada miniatura. Es contenido de terceros: se queda solo en el navegador del jugador.
 *
 * Tablas: 'modelos' y 'texturas' (la clave lleva la versión del procesado y el nivel de calidad) y 'fichas'.
 * Todo falla con suavidad: sin IndexedDB (ventana privada en algunos navegadores) se lee null y no se guarda, con un
 * console.warn para que no pase en silencio.
 */
const BD = "skirmishtable-mesa", TABLAS = ["modelos", "texturas", "fichas"];
// Súbelo al cambiar la forma de lo guardado o cómo se reduce: lo anterior se borra al abrir
export const VERSION_PROCESADO = 1;
const PREFIJO = `v${VERSION_PROCESADO}|`;
export const claveMesa = (nivel, ...partes) => PREFIJO + nivel + "|" + partes.join("|");

let bd = null;
const avisar = (que, e) => console.warn(`SkirmishTable: mesa guardada (${que}):`, (e && e.message) || e);
function abrir() {
  return bd || (bd = new Promise(ok => {
    try {
      if (typeof indexedDB === "undefined") return ok(null);
      const rq = indexedDB.open(BD, 1);
      rq.onupgradeneeded = () => { for (const t of TABLAS) if (!rq.result.objectStoreNames.contains(t)) rq.result.createObjectStore(t); };
      rq.onsuccess = () => { ok(rq.result); purgarViejos(rq.result); };
      rq.onerror = () => { avisar("abrir", rq.error); ok(null); };
      rq.onblocked = () => avisar("abrir", "bloqueada por otra pestaña");
    } catch (e) { avisar("abrir", e); ok(null); }
  }));
}
// Lo guardado con otra versión del procesado ya no sirve: fuera (las fichas no dependen de la versión)
function purgarViejos(db) {
  try {
    const tx = db.transaction(["modelos", "texturas"], "readwrite");
    for (const t of ["modelos", "texturas"]) {
      tx.objectStore(t).openKeyCursor().onsuccess = ev => {
        const c = ev.target.result;
        if (!c) return;
        if (typeof c.key === "string" && !c.key.startsWith(PREFIJO)) tx.objectStore(t).delete(c.key);
        c.continue();
      };
    }
  } catch (e) { avisar("purgar", e); }
}
export async function leerMesa(tabla, clave) {
  const db = await abrir();
  if (!db) return null;
  return new Promise(ok => {
    try {
      const r = db.transaction(tabla).objectStore(tabla).get(clave);
      r.onsuccess = () => ok(r.result || null);
      r.onerror = () => { avisar("leer", r.error); ok(null); };
    } catch (e) { avisar("leer", e); ok(null); }
  });
}
// ¿Está guardado? (sin leer el valor)
export async function hayEnMesa(tabla, clave) {
  const db = await abrir();
  if (!db) return false;
  return new Promise(ok => {
    try {
      const r = db.transaction(tabla).objectStore(tabla).count(clave);
      r.onsuccess = () => ok(r.result > 0);
      r.onerror = () => ok(false);
    } catch (e) { ok(false); }
  });
}
export async function guardarMesa(tabla, clave, valor) {
  const db = await abrir();
  if (!db) return false;
  return new Promise(ok => {
    try {
      const tx = db.transaction(tabla, "readwrite");
      tx.objectStore(tabla).put(valor, clave);
      tx.oncomplete = () => ok(true);
      tx.onerror = tx.onabort = () => { avisar("guardar", tx.error); ok(false); };   // p. ej. sin espacio
    } catch (e) { avisar("guardar", e); ok(false); }
  });
}
// Bytes de un valor guardado (buffers, Blobs y lo que contengan)
function medir(v, vistos = new Set()) {
  if (!v || typeof v !== "object" || vistos.has(v)) return 0;
  vistos.add(v);
  if (typeof Blob !== "undefined" && v instanceof Blob) return v.size;
  if (ArrayBuffer.isView(v)) return v.byteLength;
  if (v instanceof ArrayBuffer) return v.byteLength;
  let n = 0;
  for (const k of Object.keys(v)) n += medir(v[k], vistos);
  return n;
}
// Cuánto ocupa: { modelos, texturas, fichas } en bytes
export async function tamanoMesa() {
  const db = await abrir(), r = { modelos: 0, texturas: 0, fichas: 0 };
  if (!db) return r;
  await Promise.all(TABLAS.map(t => new Promise(ok => {
    try {
      const rq = db.transaction(t).objectStore(t).openCursor();
      rq.onsuccess = ev => { const c = ev.target.result; if (!c) return ok(); r[t] += medir(c.value); c.continue(); };
      rq.onerror = () => ok();
    } catch (e) { ok(); }
  })));
  return r;
}
// Borra los modelos y texturas procesados (las fichas 2D se quedan: son pequeñas y ya no necesitan el 3D)
export async function borrarMesa() {
  const db = await abrir();
  if (!db) return;
  await new Promise(ok => {
    try {
      const tx = db.transaction(["modelos", "texturas"], "readwrite");
      for (const t of ["modelos", "texturas"]) tx.objectStore(t).clear();
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => { avisar("borrar", tx.error); ok(); };
    } catch (e) { avisar("borrar", e); ok(); }
  });
}
