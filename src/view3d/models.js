/* global THREE */
/**
 * The exact Tabletop Simulator models on the 3D table: full-resolution meshes with their
 * original textures (built by tools/model_pack.py), each placed with the full TTS
 * transform — position, Unity Euler rotation and non-uniform scale — so the table looks
 * the way the mod models and textures it: scans, rubble bundles, the mat, objective
 * markers and the deployment guide planes.
 */

import { repintar, repintarPixeles } from './repintar.js';
import { TTS_SOURCES } from '../data/tts-sources.js';
import { parseOBJ } from '../import/obj.js';
import { readBundle } from '../import/unity.js';
import UnityWorker from '../import/unity-worker.js?worker&inline';
import { calidadActual, nombreCalidad } from './calidad.js';
import { borrarMesa, claveMesa, guardarMesa, hayEnMesa, leerMesa, tamanoMesa } from './mesa-guardada.js';

// The manifest lists every model and texture. Locally it's public/models/manifest.json;
// the Claude artifact build points at a manifest whose "urls" map each file to its
// uploaded asset (see .env.artifact and tools/upload notes in README).
const MANIFEST_URL = import.meta.env.VITE_MODELS_MANIFEST || "models/manifest.json";
let manifest = null, manifestBase = "", manifestTried = null, fromSteam = false;
const modelCache = {}, texCache = {};
export const progress = { loaded: 0, total: 0, failed: 0, onChange: null };
// the table draws on demand: told whenever a model or texture lands
let redraw = () => {};
export const setRedraw = fn => { redraw = fn; };

// Where the public site gets the models: it hosts none, so the viewer's browser loads the
// OBJ scans, textures and Unity asset bundles (rubble, some fire steps) straight from the
// Steam CDN on request (src/data/tts-sources.js), keeps them in the Cache API for the next
// visit, and remembers the choice. A bundle that fails to read is drawn as a block.
const STEAM_CACHE = "skirmishtable-tts-v1", STEAM_PREF = "skirmishtable.ttsFromSteam";
const steamTex = {};   // textures are shared between models: count each once
for (const e of Object.values(TTS_SOURCES)) if (e.tex) steamTex[e.tex] = e.texBytes || 0;
export const steamBytes = Object.values(TTS_SOURCES).reduce((a, e) => a + (e.bytes || 0), 0)
  + Object.values(steamTex).reduce((a, b) => a + b, 0);
export function steamRemembered() {
  try { return localStorage.getItem(STEAM_PREF) === "1"; } catch (e) { return false; }
}
export function useSteamSource() {
  if (fromSteam) return manifest;
  try { localStorage.setItem(STEAM_PREF, "1"); } catch (e) {}
  fromSteam = true; manifestBase = "";
  manifest = { models: {}, textures: steamTex };
  for (const [k, e] of Object.entries(TTS_SOURCES)) manifest.models[k] = { ...e, bytes: e.bytes || 0 };
  // el total crece con lo que pide la mesa en pantalla (addModels): solo se baja el terreno del mapa actual
  progress.loaded = 0; progress.total = 0;
  return manifest;
}
// Precarga en la caché del navegador, sin montar la mesa: el mapa elegido y las miniaturas de los equipos se bajan de
// fondo mientras se arma el equipo, y al empezar la partida la mesa 3D los toma de la caché. Con prioridad baja: los
// retratos que se están viendo pasan delante (priorizar). precarga: { total, hecho, fallos, listo } en archivos.
export const precarga = { total: 0, hecho: 0, fallos: 0, listo: true, alCambiar: null };
const precargadas = new Set();
let colaPrecarga = [], activas = 0;
const avisarPrecarga = () => { precarga.listo = precarga.hecho + precarga.fallos >= precarga.total; if (precarga.alCambiar) precarga.alCambiar(precarga); };
function siguientePrecarga() {
  while (activas < 3 && colaPrecarga.length) {
    const url = colaPrecarga.shift();
    activas++;
    cachedFetch(url).then(r => { precarga.hecho++; return r; }, () => { precarga.fallos++; precargadas.delete(url); })
      .finally(() => { activas--; avisarPrecarga(); siguientePrecarga(); });
  }
}
export function precargar(urls) {
  if (typeof caches === "undefined") return;
  for (const u of urls) if (u && !precargadas.has(u)) { precargadas.add(u); colaPrecarga.push(u); precarga.total++; }
  avisarPrecarga(); siguientePrecarga();
}
export const precargarMapa = map => precargar(recursosDeMapa(map).map(r => r.url));
// Vuelve a pedir lo que falló (botón Reintentar de la pantalla de carga)
export function reintentarPrecarga() {
  const fallidas = precarga.fallos; precarga.fallos = 0; precarga.total -= fallidas;
  avisarPrecarga();
  return fallidas;
}
// Lo que necesita el mapa en pantalla: [{ url, bytes }] sin repetir (modelos y texturas)
function recursosDeMapa(map) {
  const por = new Map();
  for (const m of (map && map.models3d) || []) {
    const e = TTS_SOURCES[m.k];
    if (!e) continue;
    por.set(e.obj || e.bundle, e.bytes || 0);
    if (e.tex) por.set(e.tex, e.texBytes || 0);
  }
  return [...por].map(([url, bytes]) => ({ url, bytes }));
}
// Cuántos bytes del mapa en pantalla faltan por descargar: lo que ya está en la caché del
// navegador (Cache API) no cuenta, y si no queda nada no hace falta botón.
export async function faltaDelMapa(map) {
  const todo = recursosDeMapa(map);
  let cache = null;
  try { cache = await caches.open(STEAM_CACHE); } catch (e) {}
  let falta = 0;
  for (const r of todo) {
    let esta = false;
    try { esta = !!(cache && await cache.match(r.url)); } catch (e) {}
    if (!esta) falta += r.bytes;
  }
  return falta;
}
// a fetch that didn't arrive (network, CORS, HTTP error), told apart from a file we can't read
async function download(url) {
  let r;
  try { r = await fetch(url); } catch (e) { throw Object.assign(e, { download: true }); }
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { download: true });
  return r;
}
// Descargas con prioridad: los retratos de las pantallas de inicio se ven al momento, mientras que el mapa se baja de
// fondo. Mientras haya archivos prioritarios pendientes, las demás descargas que aún no empezaron esperan su turno
// (como mucho 30 s, para no quedarse colgadas). priorizar(urls) devuelve la función que las suelta.
const prioritarias = new Map();          // url -> nº de peticiones prioritarias que la esperan
let enEspera = [];
export function priorizar(urls) {
  const lista = urls.filter(Boolean);
  for (const u of lista) prioritarias.set(u, (prioritarias.get(u) || 0) + 1);
  let hecho = false;
  return () => {
    if (hecho) return;
    hecho = true;
    for (const u of lista) { const n = (prioritarias.get(u) || 1) - 1; if (n > 0) prioritarias.set(u, n); else prioritarias.delete(u); }
    if (!prioritarias.size) despertar();
  };
}
function despertar() { const l = enEspera; enEspera = []; for (const f of l) f(); }
// Al empezar la partida los retratos de las pantallas de inicio dejan de pasar delante: lo que esperaba turno sigue ya
export function soltarPrioridades() { prioritarias.clear(); despertar(); }
const esperarTurno = url => prioritarias.size && !prioritarias.has(url)
  ? new Promise(r => { enEspera.push(r); setTimeout(r, 30000); }) : null;
// Cada archivo se baja UNA vez aunque lo pidan varios a la vez (la peana que comparten diez miniaturas, la precarga, la
// preparación de fondo y la mesa): sin esto, un comando bajaba diez veces la misma peana de 6,7 MB y, con la red de un
// teléfono, la mesa 3D no acababa de cargar.
const bajando = new Map();               // url -> promesa del Blob
export async function cachedFetch(url) {
  let cache = null;
  try { cache = await caches.open(STEAM_CACHE); const hit = await cache.match(url); if (hit) return hit; } catch (e) {}
  if (!bajando.has(url)) {
    const p = bajar(url, cache), fuera = () => bajando.delete(url);
    bajando.set(url, p);
    p.then(fuera, fuera);
  }
  return new Response(await bajando.get(url));
}
async function bajar(url, cache) {
  const turno = esperarTurno(url);
  if (turno) await turno;
  const r = await download(url);
  let blob;
  try { blob = await r.blob(); } catch (e) { throw Object.assign(e, { download: true }); }   // se cortó a mitad de la descarga
  if (cache) try { await cache.put(url, new Response(blob, { headers: { "content-type": blob.type || "application/octet-stream", "content-length": String(blob.size) } })); } catch (e) {}
  return blob;
}
// Downloads that failed (Steam unreachable, blocked, an error): each keeps the bytes it
// counted as done and how to forget it, so Retry can fetch it again. Logged with the cause.
const failures = [];
export function noteFailure(url, err, bytes, forget) {
  console.warn(`SkirmishTable: couldn't load ${url}:`, (err && err.message) || err);
  failures.push({ bytes, forget });
  progress.failed = failures.length;
  if (progress.onChange) progress.onChange();
}
export function retryFailed() {
  for (const f of failures.splice(0)) { progress.loaded -= f.bytes; f.forget(); }
  progress.failed = 0;
}
// a Unity bundle we can't read (or a model that didn't download): a block filling its bounds,
// in its own local space
function blockPart(info) {
  const [lo, hi] = info.bounds;
  const g = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  g.translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  return [{ geometry: g, tex: null, color: /fire step/i.test(info.name) ? 0xd9b765 : 0x8e8577 }];
}
function geometryOf(o) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(o.pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(o.nrm, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(o.uv, 2));
  g.setIndex(new THREE.BufferAttribute(o.idx, 1));
  g.computeBoundingSphere();
  return g;
}
// Bundles and OBJ scans are read in a few workers (big bundles take seconds each, a big OBJ
// a few hundred ms, and a team has a dozen); straight here if workers fail.
let workers = null, jobs = 0;
const pending = new Map();
const objParts = buf => workerJob(buf, "obj", () => ({ parts: [parseOBJ(new TextDecoder().decode(buf))] })).then(d => d.parts);
const bundleParts = buf => workerJob(buf, "bundle", () => ({ parts: readBundle(buf) })).then(d => d.parts);
// extra: más campos del mensaje (procesar, blob, lado). Sin workers: `here`, o un error si no hay camino aquí.
function workerJob(buf, kind, here, extra) {
  if (workers === null) {
    try {
      workers = [];
      for (let i = 0; i < Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)); i++) {
        const w = new UnityWorker();
        w.busy = 0;
        w.onmessage = ({ data }) => {
          const job = pending.get(data.id); pending.delete(data.id); w.busy--;
          if (data.error) job.reject(new Error(data.error)); else job.resolve(data);
        };
        // si el worker no arranca o revienta no contesta: sus trabajos fallan (y se usa el respaldo) en vez de esperar siempre
        w.onerror = ev => { for (const [id, job] of pending) if (job.w === w) { pending.delete(id); w.busy--; job.reject(new Error((ev && ev.message) || "worker")); } };
        workers.push(w);
      }
    } catch (e) { workers = false; }
  }
  if (!workers) return here ? Promise.resolve().then(here) : Promise.reject(new Error("sin workers"));
  const w = workers.reduce((a, b) => b.busy < a.busy ? b : a);
  return new Promise((resolve, reject) => {
    const id = ++jobs;
    pending.set(id, { resolve, reject, w }); w.busy++;
    w.postMessage({ id, buf, kind, ...extra }, buf ? [buf] : []);
  });
}
// decoded bundle textures, by content key: the rubble bundles all carry the same one
const bundleTex = {}, partsCache = {};
// One Steam-hosted drawable — an OBJ with its texture, or a Unity bundle — as parts
// [{geometry, tex, png}]. Shared by the terrain and the operatives (src/view3d/units.js).
// tipo: "mini" (miniatura) o "terreno" (escenografía, con más presupuesto de triángulos: se ve más grande)
export function steamParts(e, tipo = "mini") {
  const key = (e.obj || e.bundle) + "|" + (e.tex || "") + (e.pinta || "");
  if (partsCache[key]) return partsCache[key];
  // primero el modelo ya procesado (IndexedDB, o se procesa y se guarda); si eso falla, el camino de siempre
  const parts = modeloProcesado(e, tipo).then(reg => reg ? partesDe(reg.parts, e) : partesCrudas(e), err => {
    if (err.download) throw err;
    console.warn(`SkirmishTable: no se pudo usar el modelo procesado de ${e.obj || e.bundle}; se lee sin procesar:`, (err && err.message) || err);
    return partesCrudas(e);
  });
  // a failed download isn't kept: the next call (Retry) fetches it again
  return partsCache[key] = parts.catch(err => { if (err.download) delete partsCache[key]; throw err; });
}
// La lista de piezas del worker (procesadas o no) como piezas de la mesa
function partesDe(list, e) {
  if (e.bundle) return list.map(p => {
    const tex = p.tex ? "bundle:" + p.tex.key + (e.pinta ? "#" + e.pinta : "") : null;      // pinta: el color de capítulo (src/data/capitulos.js)
    if (tex && !bundleTex[tex]) bundleTex[tex] = e.pinta ? { ...p.tex, pinta: e.pinta } : p.tex;
    return { geometry: geometryOf(p), tex };
  });
  const o = list[0];
  // a damaged file that lost most of its texture coordinates can't take its texture
  const sinUV = o.sinUV !== undefined ? o.sinUV : o.missingUV > o.pos.length / 12;
  return [{ geometry: geometryOf(o), tex: sinUV ? null : e.tex || null, png: !!e.png }];
}
const partesCrudas = e => cachedFetch(e.obj || e.bundle).then(r => r.arrayBuffer()).then(e.bundle ? bundleParts : objParts).then(l => partesDe(l, e));

/* ---------- modelos y texturas procesados una vez (docs/PLAN-2.0.md, fase 1.2) ---------- */
// Cada modelo se descarga, se lee y se reduce UNA vez (en un worker) al presupuesto de la calidad elegida, y se guarda en
// IndexedDB (mesa-guardada.js); las visitas siguientes crean la geometría directamente de esos buffers. Las texturas, igual:
// reducidas al lado de la calidad y comprimidas (WebP). Las claves llevan la versión del procesado y el nivel de calidad.
const presupuestoDe = tipo => { const t = calidadActual().triangulos; return tipo === "terreno" ? t * 4 : t; };
const enCurso = new Map();   // clave -> promesa (lo comparten la mesa y la preparación de fondo)
function compartido(clave, hacer) {
  if (enCurso.has(clave)) return enCurso.get(clave);
  const p = hacer();
  enCurso.set(clave, p);
  const fuera = () => enCurso.delete(clave);
  p.then(fuera, fuera);
  return p;
}
export const estadisticasMesa = { modelos: 0, desdeGuardado: 0, triangulosAntes: 0, triangulosDespues: 0 };
// El registro { parts, info } del modelo: de IndexedDB o recién procesado (y guardado). null si no se pudo procesar
// (el que llama usa el camino de siempre). Un fallo de descarga se propaga, como antes.
function modeloProcesado(e, tipo) {
  const url = e.obj || e.bundle, clave = claveMesa(nombreCalidad(), tipo, url);
  return compartido(clave, async () => {
    const guardado = await leerMesa("modelos", clave);
    if (guardado && Array.isArray(guardado.parts)) { estadisticasMesa.desdeGuardado++; return guardado; }
    const buf = await cachedFetch(url).then(r => r.arrayBuffer());
    let r;
    try {
      r = await workerJob(buf, e.bundle ? "bundle" : "obj", null, { procesar: { presupuesto: presupuestoDe(tipo), lado: calidadActual().textura } });
    } catch (err) {
      console.warn(`SkirmishTable: no se pudo procesar ${url}:`, (err && err.message) || err);
      return null;
    }
    if (r.avisos && r.avisos.length) console.warn(`SkirmishTable: procesado incompleto de ${url}:`, r.avisos.join("; "));
    const reg = { parts: r.parts, info: r.info };
    if (r.info) {
      estadisticasMesa.modelos++; estadisticasMesa.triangulosAntes += r.info.antes; estadisticasMesa.triangulosDespues += r.info.despues;
    }
    guardarMesa("modelos", clave, reg);
    return reg;
  });
}
// La textura de foto de `url`, reducida y comprimida: { blob() } como una respuesta de fetch. Si no se puede procesar,
// la original (con un aviso). Un fallo de descarga se propaga.
function texturaProcesada(url) {
  const clave = claveMesa(nombreCalidad(), "tex", url);
  return compartido(clave, async () => {
    const guardada = await leerMesa("texturas", clave);
    if (guardada) return guardada;
    const blob = await cachedFetch(url).then(r => r.blob());
    try {
      const r = await workerJob(null, "tex", null, { blob, lado: calidadActual().textura });
      const listo = await repintar(r.tex.blob, url);
      guardarMesa("texturas", clave, listo);
      return listo;
    } catch (err) {
      console.warn(`SkirmishTable: no se pudo reducir la textura ${url}; se usa la original:`, (err && err.message) || err);
      return blob;
    }
  }).then(b => ({ blob: async () => b }));
}
// Deja procesados y guardados, de fondo y sin crear nada en la mesa, los modelos de la partida: primero las miniaturas
// de los dos comandos (entradas { obj|bundle, tex }) y después la escenografía del mapa. La escenografía solo si el
// jugador ya aceptó bajar de Steam o si ya está toda en la caché del navegador. Devuelve una promesa que no falla.
let preparando = null, ultimaPreparacion = "";
export function prepararMesa(minis, map) {
  const firma = JSON.stringify([minis.map(e => e.obj || e.bundle), map && map.name]);
  if (firma === ultimaPreparacion && preparando) return preparando;
  ultimaPreparacion = firma;
  const anterior = preparando || Promise.resolve();
  return preparando = anterior.then(async () => {
    const una = async (e, tipo) => {
      try {
        const clave = claveMesa(nombreCalidad(), tipo, e.obj || e.bundle);
        if (!(await hayEnMesa("modelos", clave))) await modeloProcesado(e, tipo);
        if (e.tex && !(await hayEnMesa("texturas", claveMesa(nombreCalidad(), "tex", e.tex)))) await texturaProcesada(e.tex);
      } catch (err) { console.warn(`SkirmishTable: no se pudo preparar ${e.obj || e.bundle} para la mesa 3D:`, (err && err.message) || err); }
    };
    // de dos en dos: el worker tiene varios hilos, pero no hace falta ahogar la red ni la CPU de un teléfono
    const tanda = async (lista, tipo) => { for (let i = 0; i < lista.length; i += 2) await Promise.all(lista.slice(i, i + 2).map(e => una(e, tipo))); };
    await tanda(minis, "mini");
    const terreno = [...new Map(((map && map.models3d) || []).map(m => TTS_SOURCES[m.k]).filter(Boolean).map(e => [e.obj || e.bundle, e])).values()];
    if (terreno.length && (steamRemembered() || await faltaDelMapa(map) === 0)) await tanda(terreno, "terreno");
  }).catch(err => console.warn("SkirmishTable: preparación de la mesa 3D:", err));
}
// Lo que ocupa la mesa guardada: { procesada (IndexedDB: modelos y texturas), fichas, steam (Cache API) } en bytes
export async function espacioMesa() {
  // rápido: el desglose del navegador (Chrome) sin leer lo guardado; si no lo da, se mide recorriendo todo (lento)
  try {
    const d = navigator.storage && navigator.storage.estimate && (await navigator.storage.estimate()).usageDetails;
    if (d && (d.indexedDB !== undefined || d.caches !== undefined)) return { procesada: d.indexedDB || 0, fichas: 0, steam: d.caches || 0 };
  } catch (e) { /* abajo */ }
  const t = await tamanoMesa();
  let steam = 0;
  try {
    if (typeof caches !== "undefined" && await caches.has(STEAM_CACHE)) {
      const c = await caches.open(STEAM_CACHE);
      for (const rq of await c.keys()) {
        const r = await c.match(rq), n = r && +r.headers.get("content-length");
        steam += n > 0 ? n : r ? (await r.blob()).size : 0;
      }
    }
  } catch (e) { console.warn("SkirmishTable: no se pudo medir la caché de Steam:", e); }
  return { procesada: t.modelos + t.texturas, fichas: t.fichas, steam };
}
// «Liberar espacio»: borra los modelos y texturas procesados y las descargas de Steam (la partida en curso sigue con lo
// que ya tiene en memoria; lo demás se vuelve a bajar cuando haga falta)
export async function liberarEspacioMesa() {
  await borrarMesa();
  try { if (typeof caches !== "undefined") await caches.delete(STEAM_CACHE); } catch (e) { console.warn("SkirmishTable: no se pudo borrar la caché de Steam:", e); }
  precargadas.clear();
}
function steamModel(key, info) {
  return steamParts(info, "terreno").then(parts => {
    bump(info.bytes);
    return parts.length ? parts : blockPart(info);
  }, err => {
    // a block in its place (not nothing); one that didn't download is retried, and its
    // texture won't come either
    if (err.download) noteFailure(info.obj || info.bundle, err, info.bytes, () => { delete modelCache[key]; });
    bump(info.bytes); if (info.tex) texDone(info.tex);
    return blockPart(info);
  });
}
// RGBA rows bottom-up, as Unity stores them: GL's own order, so no flip
function bundleTexture(key) {
  const d = bundleTex[key];
  if (d.blob) {   // ya procesada (WebP o JPEG): filas de abajo arriba como el RGBA original, sin voltear
    const t = imageTexture(() => Promise.resolve({ blob: async () => d.pinta ? repintar(d.blob, "#" + d.pinta) : d.blob }), key, false);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const t = new THREE.DataTexture(d.pinta ? repintarPixeles(d.rgba, d.pinta) : d.rgba, d.width, d.height, THREE.RGBAFormat);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
// Photo textures: decoded off the main thread into an ImageBitmap where the browser does that
// well (a 4096² JPEG takes ~150 ms to decode; on the main thread, at upload, that froze the
// first frames for over a second), else through an <img>. Phones and tablets get them at
// most 2048² (a 4096² texture is 90 MB of GPU memory with its mipmaps).
const BITMAPS = typeof createImageBitmap === "function" && !/^((?!chrome|android).)*safari/i.test(navigator.userAgent);
const TEX_CAP = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? 2048 : 16384;
async function decodeImage(blob, voltear = true) {
  if (BITMAPS) try {
    // flipped here: GL's UNPACK_FLIP_Y and premultiply don't apply to ImageBitmaps
    const opts = { imageOrientation: voltear ? "flipY" : "none", premultiplyAlpha: "none" };
    const bmp = await createImageBitmap(blob, opts);
    const k = TEX_CAP / Math.max(bmp.width, bmp.height);
    if (k >= 1) return bmp;
    const small = await createImageBitmap(bmp, { ...opts, imageOrientation: "none",
      resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: "high" });
    bmp.close();
    return small;
  } catch (e) {}   // an older browser without these options: the <img> way
  const img = new Image(), src = URL.createObjectURL(blob);
  img.src = src;
  await img.decode();
  URL.revokeObjectURL(src);
  const k = TEX_CAP / Math.max(img.width, img.height);
  if (k >= 1) return img;
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}
// each texture's bytes count once toward the progress, whichever model asked for it first
const texCounted = new Set();
function texDone(key) {
  if (texCounted.has(key)) return;
  texCounted.add(key);
  bump((manifest && manifest.textures && manifest.textures[key]) || 0);
}
// a texture that didn't download: plain grey (an empty one samples black), refetched on Retry
function greyImage() {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d"); x.fillStyle = "#8e8577"; x.fillRect(0, 0, 1, 1);
  return c;
}
// voltear: las fotos se voltean al subirlas a la GPU; las texturas de los paquetes de Unity ya vienen al derecho
function imageTexture(fetchIt, key, voltear = true) {
  const t = new THREE.Texture();
  const fill = () => fetchIt().then(r => r.blob()).then(b => decodeImage(b, voltear)).then(img => {
    t.image = img;
    t.flipY = voltear && !(typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap);
    t.needsUpdate = true;
    texDone(key);
  }).catch(err => {
    t.image = greyImage(); t.flipY = true; t.needsUpdate = true;
    if (err.download) noteFailure(key, err, 0, () => { fill(); });
    texDone(key); redraw();
  });
  fill();
  return t;
}
const steamTexture = url => imageTexture(() => texturaProcesada(url), url);

// TTS material types: 0 plastic, 1 wood, 2 metal, 3 cardboard. Kept matte: the scans are
// photos with their lighting baked in, and a glossy finish throws mirror-like glare on floors
const SURFACE = [{ roughness: 0.88, metalness: 0 }, { roughness: 0.9, metalness: 0 },
                 { roughness: 0.7, metalness: 0.2 }, { roughness: 0.95, metalness: 0 }];

export function ensureManifest() {
  if (!manifestTried) manifestTried = (async () => {
    try {
      const url = new URL(MANIFEST_URL, document.baseURI);
      const r = await fetch(url);
      if (!r.ok) return null;
      manifest = await r.json();
      manifestBase = url.href;
      progress.total = Object.values(manifest.models).reduce((a, m) => a + m.bytes, 0)
        + Object.values(manifest.textures || {}).reduce((a, b) => a + b, 0);
    } catch (e) { manifest = null; }
    return manifest;
  })();
  return manifestTried;
}
export const hasModels = map => !!(manifest && map && map.models3d && map.models3d.some(m => manifest.models[m.k]));
const urlOf = path => (manifest.urls && manifest.urls[path]) || new URL(path, manifestBase).href;
const bump = n => { progress.loaded += n; if (progress.onChange) progress.onChange(); redraw(); };

function loadModel(key) {
  if (modelCache[key]) return modelCache[key];
  const info = manifest.models[key];
  if (fromSteam) return modelCache[key] = steamModel(key, info);
  return modelCache[key] = fetch(urlOf(info.file)).then(r => r.arrayBuffer()).then(buf => {
    bump(info.bytes);
    const hlen = new DataView(buf).getUint32(0, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hlen)));
    const base = 4 + hlen;
    return header.parts.map(p => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(buf, base + p.pos, p.count * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(buf, base + p.nrm, p.count * 3), 3));
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(buf, base + p.uv, p.count * 2), 2));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, base + p.idx, p.icount), 1));
      g.computeBoundingSphere();
      return { geometry: g, tex: p.tex };
    });
  });
}
function texture(path, renderer, steam = fromSteam) {
  if (texCache[path]) return texCache[path];
  const t = bundleTex[path] ? bundleTexture(path) : steam ? steamTexture(path)
    : imageTexture(() => download(urlOf(path)), path);
  t.encoding = THREE.sRGBEncoding;
  if (renderer) t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());   // más no se nota en la mesa y cuesta   // none yet: measuring bases from the 2D map
  return texCache[path] = t;
}
// Suelta una textura de la caché de texturas y libera su memoria (GPU y, si es un ImageBitmap, la de la imagen):
// se usa con los modelos que solo se bajaron para un retrato. Si algo vuelve a pedirla, se rehace desde la caché de red.
export function olvidarTextura(t) {
  for (const k of Object.keys(texCache)) if (texCache[k] === t) delete texCache[k];
  try { t.dispose(); if (t.image && typeof t.image.close === "function") t.image.close(); } catch (e) {}
}
// material for a steamParts() part: textures always come from Steam; `color` is a TTS tint
export function steamMaterial(p, color, material, renderer) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(...(color || [1, 1, 1])).convertSRGBToLinear(),
    map: p.tex ? texture(p.tex, renderer, true) : null,
    alphaTest: p.png ? 0.5 : 0,
    ...SURFACE[material] || SURFACE[0],
  });
}

// TTS world -> table. TTS (Unity) is left-handed, y up; the board is (x, -z) turned by the
// layout's frame angle and centred; the table top (the mat's upper face) sits at height 0.
// Object matrix = T(pos) · Ry·Rx·Rz (Unity's Z-X-Y Euler order) · S, applied to geometry
// already stored in Unity local space.
export function placementMatrix(m, frameDeg, top, BW, BH) {
  const a = frameDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const L = new THREE.Matrix4().set(c, 0, -s, BW / 2, 0, 1, 0, -top, -s, 0, -c, BH / 2, 0, 0, 0, 1);
  const d = Math.PI / 180;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(m.r[0] * d, m.r[1] * d, m.r[2] * d, "YXZ"));
  const U = new THREE.Matrix4().compose(new THREE.Vector3(...m.p), q, new THREE.Vector3(...m.s));
  return L.multiply(U);
}

const MAT_KEY = "06EC984208223D38", GUIDE_KEY = "9C8BD76749A0A723";
// the same mat mesh can carry another map's art under its own catalogue key (MAT_KEY + "-GD")
const isMat = k => k.startsWith(MAT_KEY);
// The mat is a thin box textured all over: its sides smear the art's edge pixels. Keep the
// art on the upward faces (material 0) and draw the rest plain black (material 1).
let matSides = null, aboveTable = null;   // made on first use: THREE comes from a CDN
function splitTopFaces(g) {
  if (g.userData.topSplit) return;
  const idx = g.index.array, nrm = g.attributes.normal.array, top = [], rest = [];
  for (let t = 0; t < idx.length; t += 3) {
    const up = (nrm[idx[t] * 3 + 1] + nrm[idx[t + 1] * 3 + 1] + nrm[idx[t + 2] * 3 + 1]) / 3 > 0.5;
    (up ? top : rest).push(idx[t], idx[t + 1], idx[t + 2]);
  }
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(top.concat(rest)), 1));
  g.clearGroups(); g.addGroup(0, top.length, 0); g.addGroup(top.length, rest.length, 1);
  g.userData.topSplit = true;
}

// height of the table top in TTS coordinates: the mat surface's upper face
function tableTop(map) {
  const surf = map.models3d.find(m => isMat(m.k) && manifest.models[m.k]);
  if (surf) return surf.p[1] + manifest.models[surf.k].bounds[1][1] * surf.s[1];
  const ys = map.models3d.map(m => m.p[1]).sort((x, y) => x - y);
  return ys[ys.length >> 1] || 0;
}

// Para la foto cenital (foto-cenital.js): la escenografía de `map` bajada y leída, y soltarla después si la mesa 3D no la usa
export const terrenoListo = map => Promise.all([...new Set((map.models3d || []).map(m => m.k))].filter(k => manifest && manifest.models[k]).map(k => loadModel(k).catch(() => null)));
export const enUso3D = { es: () => false };   // table3d.js: ¿está montada la mesa 3D?
export function soltarEscenografia(map) {
  if (enUso3D.es()) return;
  for (const k of new Set((map.models3d || []).map(m => m.k))) {
    const p = modelCache[k]; if (!p) continue;
    delete modelCache[k];
    p.then(partes => { for (const x of partes) { x.geometry.dispose(); if (x.tex && texCache[x.tex]) olvidarTextura(texCache[x.tex]); } }).catch(() => {});
  }
}
// Add every model of the map to `group` as it arrives. `isCurrent()` says whether the
// group still belongs to the scene being built (the map may change mid-download).
const contados = new Set();   // recursos de Steam ya sumados al total de la descarga
export function addModels(group, map, renderer, BW, BH, isCurrent, { sinGuias = false } = {}) {
  if (fromSteam) for (const r of recursosDeMapa(map)) if (!contados.has(r.url)) { contados.add(r.url); progress.total += r.bytes; }
  const top = tableTop(map);
  for (const m of map.models3d) {
    const info = manifest.models[m.k];
    if (!info || (sinGuias && m.k === GUIDE_KEY)) continue;
    const M = placementMatrix(m, map.frame || 0, top, BW, BH);
    loadModel(m.k).then(parts => {
      if (!isCurrent()) return;
      for (const p of parts) {
        const tint = m.tint || [1, 1, 1, 1];
        const color = new THREE.Color(tint[0], tint[1], tint[2]).convertSRGBToLinear();
        if (p.color) color.multiply(new THREE.Color(p.color).convertSRGBToLinear());   // stand-in blocks
        const mat = new THREE.MeshStandardMaterial({
          color,
          map: p.tex ? texture(p.tex, renderer) : null,
          transparent: tint[3] < 1, opacity: tint[3], depthWrite: tint[3] >= 1,
          alphaTest: p.png || (p.tex && /\.png$/i.test(p.tex)) ? 0.5 : 0,   // cut-out textures (objective markers)
          ...SURFACE[info.material] || SURFACE[0],
        });
        // deployment guide planes reach below the table top: cut them off at the surface
        if (m.k === GUIDE_KEY) mat.clippingPlanes = aboveTable || (aboveTable = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)]);
        if (isMat(m.k)) {
          // ruin floors, rubble and bases sit exactly on the mat: push it back in depth so
          // they always win instead of flickering
          Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
          splitTopFaces(p.geometry);
          matSides = matSides || new THREE.MeshBasicMaterial({ color: 0x000000 });   // flat black, unlit
        }
        const mesh = new THREE.Mesh(p.geometry, isMat(m.k) ? [mat, matSides] : mat);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(M);
        mesh.castShadow = tint[3] >= 1; mesh.receiveShadow = true;
        mesh.userData.model = m.k;
        group.add(mesh);
      }
      if (progress.onChange) progress.onChange();
      redraw();
    }).catch(() => {});
  }
}
