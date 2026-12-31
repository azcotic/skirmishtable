/* global THREE */
/**
 * Retratos para las fichas 2D: la imagen de cada miniatura, sacada del modelo 3D que el navegador
 * ya descargó de Steam. Se renderiza una vez en un lienzo fuera de pantalla (fondo transparente) y
 * la imagen se guarda SOLO en la caché de este navegador (IndexedDB); nunca se sube al repo ni al
 * sitio. Sin modelo (o sin WebGL), la ficha vuelve a mostrar su número.
 *
 * El encuadre de cada miniatura (desde dónde se mira) lo elige una persona en la pantalla
 * #/encuadres (src/ui/encuadres.js, solo con el servidor de desarrollo) y se guarda como
 * coordenadas en src/data/retrato-encuadres.js, que se sube al repo: la posición de la cámara y el
 * punto al que mira, relativos a la figura (en alturas de la figura). Son solo números. Mientras
 * una miniatura no tenga encuadre guardado, se usa uno automático aproximado.
 */
import { ENCUADRES } from '../data/retrato-encuadres.js';
import { TTS_TEAMS } from '../data/tts-teams.js';
import { conColor } from '../data/capitulos.js';
import { FACCION_INSIGNIA, GIRO_INSIGNIA } from '../data/faccion-insignia.js';
import { nombreES } from '../i18n/nombres.js';
import { comandoPorId, modelosPara } from '../data/teams/index.js';
// units.js y models.js se importan aquí aunque ellos importen este archivo: solo se usan dentro de funciones, así que el ciclo es
// inofensivo; una importación dinámica (import()) no funciona en el build de un solo archivo (queda sin sustituir __VITE_PRELOAD__)
import { cargarModeloSolo, descargasEnPausa, soltarModeloSolo } from './units.js';
import { priorizar } from './models.js';
import { calma } from '../ui/gestos.js';
import { guardarMesa, leerMesa } from './mesa-guardada.js';

export const TAM = 192;                // px del retrato (se recorta en círculo al dibujarlo)
export const TAM_FICHA = 128;          // px de la ficha 2D guardada (WebP)
export const TAM_CUERPO = { w: 256, h: 384 };   // px del retrato de cuerpo entero (carrusel de facciones)
export const FOV = 20;                 // grados; el mismo en el editor, para que se vea igual
const BD = "skirmishtable.retratos3", TABLA = "retratos";
const PROD = !(import.meta.env && import.meta.env.DEV);   // sitio publicado: sin servidor que escriba el archivo
const CLAVE_LS = "kt-encuadres";
const sesion = {};                     // lo guardado en esta sesión del editor (el archivo se lee al cargar)

const memoria = new Map();             // clave del modelo + encuadre -> dataURL | null (no se pudo)
const pendientes = new Set();
const oyentes = [];
export const onRetrato = fn => oyentes.push(fn);

// clave corta (hash de una descripción), para la caché
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return "r" + (h >>> 0).toString(36) + s.length; };

/* ---------- encuadres guardados ---------- */
// Lo que dice el archivo AHORA (el editor lo pide al abrirse al servidor de desarrollo). Sin esto, la página usa la
// copia con que se cargó, que puede estar desactualizada.
let delArchivo = null;
export async function cargarEncuadresDelArchivo() {
  if (PROD) return true;   // en el sitio publicado los encuadres propios viven en este navegador
  try {
    const r = await fetch("/__encuadres", { cache: "no-store" });
    if (!r.ok) return false;
    delArchivo = await r.json();
    for (const c of Object.keys(sesion)) delete sesion[c];   // lo que había en memoria ya está en el archivo
    return true;
  } catch (e) { return false; }
}
if (PROD) { try { Object.assign(sesion, JSON.parse(localStorage.getItem(CLAVE_LS) || "{}")); } catch (e) {} }
// Todos los encuadres (los del proyecto y los de este navegador) como texto JSON, para pasarlos al proyecto
export function encuadresComoTexto() {
  const r = {};
  for (const c of new Set([...Object.keys(ENCUADRES), ...Object.keys(sesion)])) {
    const m = { ...(ENCUADRES[c] || {}) };
    for (const n of Object.keys(sesion[c] || {})) { if (sesion[c][n]) m[n] = sesion[c][n]; else delete m[n]; }
    r[c] = m;
  }
  return JSON.stringify(r, null, 1);
}
// La clave del encuadre de una figura del catálogo: su nombre y, si hay varias con el mismo nombre (dos escaneos
// del mismo agente), "nombre#2", "nombre#3"… para las siguientes. La primera conserva solo el nombre.
export function claveFigura(team, model) {
  const mismos = ((team && team.models) || []).filter(m => m.name === model.name), i = mismos.indexOf(model);
  return i > 0 ? `${model.name}#${i + 1}` : model.name;
}
// El encuadre guardado de un agente (el de esta sesión del editor si lo hay, si no el del archivo); o null
export function encuadreGuardado(comando, nombre) {
  const base = delArchivo || ENCUADRES;
  const e = (sesion[comando] || {})[nombre] !== undefined ? sesion[comando][nombre] : (base[comando] || {})[nombre];
  return e && Array.isArray(e.p) && Array.isArray(e.t) && e.p.length === 3 && e.t.length === 3 ? e : null;
}
// El frente de una miniatura en grados (0 = +z, que es lo que se supone si no se fijó): la mesa 3D la gira
// para que ese lado mire hacia donde apunta su línea de visión
export function frenteDe(comando, nombre) {
  const e = encuadreGuardado(comando, nombre);
  return e && Number.isFinite(e.g) ? e.g : 0;
}
// Guarda UN encuadre en memoria y en el archivo del proyecto (solo el servidor de desarrollo lo escribe, y lo
// combina con lo que el archivo tiene en ese momento). Devuelve una promesa: true si quedó escrito.
export function guardarEncuadre(comando, nombre, enc) {
  const e = { p: enc.p.map(redondear), t: enc.t.map(redondear), ...(Number.isFinite(enc.g) ? { g: redondear(enc.g) } : {}) };
  (sesion[comando] = sesion[comando] || {})[nombre] = e;
  return enviar(comando, nombre, e);
}
export function borrarEncuadre(comando, nombre) {
  (sesion[comando] = sesion[comando] || {})[nombre] = null;   // null: borrado en esta sesión
  return enviar(comando, nombre, null);
}
async function enviar(comando, nombre, enc) {
  if (PROD) { try { localStorage.setItem(CLAVE_LS, JSON.stringify(sesion)); return true; } catch (e) { return false; } }
  try {
    const r = await fetch("/__encuadres", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ comando, nombre, enc }) });
    return r.ok;
  } catch (e) { return false; }
}
const redondear = n => Math.round(n * 1000) / 1000;

/* ---------- caché del navegador ---------- */
let bd = null;
function abrir() {
  return bd || (bd = new Promise(ok => {
    try {
      const rq = indexedDB.open(BD, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore(TABLA);
      rq.onsuccess = () => ok(rq.result);
      rq.onerror = () => ok(null);
    } catch (e) { ok(null); }
  }));
}
async function leer(k) {
  const db = await abrir(); if (!db) return null;
  return new Promise(ok => { try { const r = db.transaction(TABLA).objectStore(TABLA).get(k); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); } catch (e) { ok(null); } });
}
async function guardar(k, v) {
  const db = await abrir(); if (!db) return;
  try { db.transaction(TABLA, "readwrite").objectStore(TABLA).put(v, k); } catch (e) {}
}

/* ---------- la escena de un retrato (la usan el render y el editor) ---------- */
// Caja de la figura: los vértices de todas las piezas, sin el 1 % más extremo de cada eje (piezas
// sueltas) y sin lo que queda por debajo de la base. mira: hacia dónde parece mirar (la mochila y
// la capa pesan por detrás); med: el centro, ajeno a las piezas sueltas.
function cajaRobusta(obj, base) {
  const xs = [], ys = [], zs = [], v = new THREE.Vector3();
  obj.traverse(m => {
    const p = m.isMesh && m.geometry && m.geometry.attributes.position;
    if (!p) return;
    const paso = Math.max(1, Math.floor(p.count / 6000));
    for (let i = 0; i < p.count; i += paso) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (v.y < base) continue;
      xs.push(v.x); ys.push(v.y); zs.push(v.z);
    }
  });
  if (xs.length < 20) return null;
  let y0 = Infinity, y1 = -Infinity; for (const y of ys) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const n = xs.length;
  let sx = 0, sz = 0, k = 0, ax = Infinity, bx = -Infinity, az = Infinity, bz = -Infinity;
  for (let i = 0; i < n; i++) {
    const h = (ys[i] - y0) / ((y1 - y0) || 1);
    if (h < 0.45 || h > 0.8) continue;
    sx += xs[i]; sz += zs[i]; k++;
    ax = Math.min(ax, xs[i]); bx = Math.max(bx, xs[i]); az = Math.min(az, zs[i]); bz = Math.max(bz, zs[i]);
  }
  let mira = [0, 1];
  if (k > 20) {
    const dx = sx / k - (ax + bx) / 2, dz = sz / k - (az + bz) / 2, L = Math.hypot(dx, dz), ancho = Math.max(bx - ax, bz - az) || 1;
    if (L > 0.03 * ancho) mira = [-dx / L, -dz / L];
  }
  const q = (a, f) => { a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.floor(a.length * f)))]; };
  const med = { x: q(xs, 0.5), z: q(zs, 0.5) };
  return { mira, med, min: { x: q(xs, 0.01), y: q(ys, 0.005), z: q(zs, 0.01) }, max: { x: q(xs, 0.99), y: q(ys, 0.995), z: q(zs, 0.99) } };
}
// por debajo de esta altura (sobre el fondo de la figura) está la peana
export const baseDe = plantilla => plantilla.userData && plantilla.userData.diameter
  ? plantilla.userData.bottom + plantilla.userData.diameter * 0.06 : -Infinity;
// ¿Ya llegaron todas las texturas del modelo? (se cargan después que la geometría)
export function texturasListas(obj) {
  let ok = true;
  obj.traverse(m => {
    if (!m.isMesh) return;
    for (const mat of [].concat(m.material)) if (mat && mat.map && !mat.map.image) ok = false;
  });
  return ok;
}
// La escena de una miniatura: su copia, con luces, y la medida de la figura. null si no se puede.
export function prepararEscena(plantilla) {
  const escena = new THREE.Scene(), obj = plantilla.clone();
  escena.add(obj);
  escena.add(new THREE.HemisphereLight(0xffffff, 0x666677, 1.15));
  const sol = new THREE.DirectionalLight(0xffffff, 0.85); sol.position.set(2, 4, 5); escena.add(sol);
  obj.updateMatrixWorld(true);
  const f = cajaRobusta(obj, baseDe(plantilla));
  if (!f) return null;
  const alto = f.max.y - f.min.y;
  // el origen de las coordenadas del encuadre: bajo la figura, en su centro
  return { escena, obj, f, alto, origen: new THREE.Vector3(f.med.x, f.min.y, f.med.z) };
}
// Hacia dónde parece mirar la figura, en grados (0 = +z): por dónde pesan la mochila y la capa
export function frenteAuto(esc) {
  const g = Math.round(Math.atan2(esc.f.mira[0], esc.f.mira[1]) * 180 / Math.PI);
  return (g + 360) % 360;
}
// Encuadre automático (cámara de frente a donde mira la figura, algo elevada, busto): { p, t }.
// g: el frente en grados, si se conoce; si no, el que parece tener.
export function encuadreAuto(esc, g) {
  const { f, alto, origen } = esc, ancho = Math.max(f.max.x - f.min.x, f.max.z - f.min.z);
  const mira = Number.isFinite(g) ? [Math.sin(g * Math.PI / 180), Math.cos(g * Math.PI / 180)] : f.mira;
  const foco = new THREE.Vector3(f.med.x, f.max.y - alto * 0.34, f.med.z);
  const radio = Math.max(alto * 0.4, ancho * 0.34), dist = radio / Math.sin(FOV * Math.PI / 360), el = 20 * Math.PI / 180;
  const pos = new THREE.Vector3(foco.x + mira[0] * Math.cos(el) * dist, foco.y + Math.sin(el) * dist, foco.z + mira[1] * Math.cos(el) * dist);
  return { p: pos.sub(origen).divideScalar(alto).toArray(), t: foco.sub(origen).divideScalar(alto).toArray() };
}
// Encuadre de cuerpo entero (carrusel de facciones): la figura completa, de frente a donde parece mirar, con la
// cámara apenas elevada y el centro de la figura en el centro del cuadro. { p, t } relativos a la figura, como los demás.
// g: el frente en grados, si se conoce; si no, el que parece tener.
export function encuadreCuerpo(esc, g) {
  const { f, alto, origen } = esc, ancho = Math.max(f.max.x - f.min.x, f.max.z - f.min.z);
  const mira = Number.isFinite(g) ? [Math.sin(g * Math.PI / 180), Math.cos(g * Math.PI / 180)] : f.mira;
  const foco = new THREE.Vector3(f.med.x, f.min.y + alto * 0.5, f.med.z);
  const el = 8 * Math.PI / 180, radio = Math.max(alto * 0.62, ancho * 0.62), dist = radio / Math.tan(FOV * Math.PI / 360);
  const pos = new THREE.Vector3(foco.x + mira[0] * Math.cos(el) * dist, foco.y + Math.sin(el) * dist, foco.z + mira[1] * Math.cos(el) * dist);
  return { p: pos.sub(origen).divideScalar(alto).toArray(), t: foco.sub(origen).divideScalar(alto).toArray() };
}
// Pone la cámara según el encuadre { p, t } (relativo a la figura)
export function ponerCamara(cam, esc, enc) {
  const p = new THREE.Vector3(...enc.p).multiplyScalar(esc.alto).add(esc.origen);
  const t = new THREE.Vector3(...enc.t).multiplyScalar(esc.alto).add(esc.origen);
  cam.position.copy(p);
  cam.near = esc.alto / 100; cam.far = esc.alto * 60; cam.updateProjectionMatrix();
  cam.lookAt(t);
  return t;
}
// El encuadre que tiene ahora una cámara que mira a `objetivo`
export function encuadreDeCamara(cam, objetivo, esc) {
  return {
    p: cam.position.clone().sub(esc.origen).divideScalar(esc.alto).toArray(),
    t: objetivo.clone().sub(esc.origen).divideScalar(esc.alto).toArray(),
  };
}

/* ---------- el render ---------- */
// enc: encuadre { p, t } o una función (escena) => encuadre; tam: { w, h } en px (por defecto el cuadrado del busto)
export function renderizar(plantilla, enc, tam) {
  return pintar(plantilla, enc, tam, cv => cv.toDataURL("image/png"));
}
// Pinta la miniatura en un lienzo fuera de pantalla y devuelve lo que saque `sacar(lienzo)` antes de soltar el contexto
// (toBlob copia la imagen en el momento de la llamada, así que también vale)
function pintar(plantilla, enc, tam, sacar) {
  if (!window.THREE) return null;
  let r;
  try {
    const esc = prepararEscena(plantilla);
    if (!esc) return null;
    const w = (tam && tam.w) || TAM, h = (tam && tam.h) || TAM;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.outputEncoding = THREE.sRGBEncoding;
    r.setSize(w, h, false); r.setClearColor(0x000000, 0);
    const cam = new THREE.PerspectiveCamera(FOV, w / h, 0.1, 100);
    ponerCamara(cam, esc, (typeof enc === "function" ? enc(esc) : enc) || encuadreAuto(esc));
    r.render(esc.escena, cam);
    const url = sacar(cv);
    r.dispose(); if (r.forceContextLoss) r.forceContextLoss();
    return url;
  } catch (e) {
    try { r && r.dispose(); } catch (e2) {}
    return null;
  }
}

// Fichas 2D (docs/PLAN-2.0.md, fase 1.3): la imagen de la miniatura se genera UNA vez desde su modelo 3D y se guarda en
// IndexedDB (mesa-guardada.js, tabla 'fichas') como WebP de 128 px; desde entonces la ficha ya no necesita el modelo.
// claveModelo: la del modelo del catálogo; donde: { comando, nombre } para buscar el encuadre guardado de ese agente.
const claveFicha = (claveModelo, donde) => {
  const enc = donde ? encuadreGuardado(donde.comando, donde.nombre) : null;
  return { enc, k: hash(claveModelo + (enc ? "|" + JSON.stringify(enc) : "")) + "|" + TAM_FICHA };
};
const fichas = new Map();     // k -> URL de la imagen, o null: consultado y no está guardada
const fallidas = new Set();   // no se pudo generar en esta sesión: no se reintenta
// varias fichas que llegan juntas (al abrir la partida) se avisan con un solo redibujo
let avisoPendiente = null;
export const avisarOyentes = () => { if (!avisoPendiente) avisoPendiente = setTimeout(() => { avisoPendiente = null; for (const fn of oyentes) fn(); }, 30); };
// La ficha guardada, sin tocar el modelo: la URL si ya está; undefined mientras se consulta IndexedDB (avisa a los
// oyentes al terminar); null si no está guardada.
export function fichaGuardada(claveModelo, donde) {
  const { k } = claveFicha(claveModelo, donde);
  if (fichas.has(k)) return fichas.get(k);
  if (!pendientes.has(k)) {
    pendientes.add(k);
    leerMesa("fichas", k).then(b => {
      pendientes.delete(k);
      if (fichas.has(k)) return;
      fichas.set(k, b ? URL.createObjectURL(b) : null);
      avisarOyentes();
    });
  }
  return undefined;
}
// La ficha de un modelo ya cargado: la URL si ya está; si no, null y se genera en segundo plano (avisa al terminar).
export function retratoDe(claveModelo, plantilla, donde) {
  const { enc, k } = claveFicha(claveModelo, donde);
  const f = fichaGuardada(claveModelo, donde);
  if (f || f === undefined || !plantilla || fallidas.has(k) || pendientes.has(k)) return f || null;
  pendientes.add(k);
  (async () => {
    // espera a las texturas (hasta 40 s); sin ellas el retrato saldría gris o vacío
    for (let i = 0; i < 100 && !texturasListas(plantilla); i++) await new Promise(r => setTimeout(r, 400));
    await calma();                         // pintarlo ocupa el hilo: no mientras mueves el mapa
    const blob = texturasListas(plantilla)
      ? await pintar(plantilla, enc, { w: TAM_FICHA, h: TAM_FICHA }, cv => new Promise(ok => cv.toBlob(ok, "image/webp", 0.9))) : null;
    if (!blob) throw new Error("no se pudo pintar la miniatura (sin texturas o sin WebGL)");
    guardarMesa("fichas", k, blob);
    fichas.set(k, URL.createObjectURL(blob));
  })().catch(e => { fallidas.add(k); console.warn("SkirmishTable: no se pudo generar la ficha 2D:", (e && e.message) || e); })
    .then(() => { pendientes.delete(k); if (fichas.get(k)) avisarOyentes(); });
  return null;
}

/* ---------- retrato de facción (carrusel, antes de elegir equipo) ---------- */
// El modelo "insignia" de un comando (src/data/faccion-insignia.js: solo su nombre): { equipo, modelo, clave } o null
export function modeloInsignia(idComando) {
  const nombre = FACCION_INSIGNIA[idComando], equipo = TTS_TEAMS.find(t => t.id === idComando);
  // el catálogo se traduce al español al arrancar (nombres.js, traducirCatalogo): vale el nombre original o el traducido
  const modelo = nombre && equipo && equipo.models.find(m => m.name === nombre || m.name === nombreES(nombre));
  return modelo ? { equipo, modelo, clave: claveFigura(equipo, modelo) } : null;
}
// ¿Conviene no bajar nada solo? Con ahorro de datos o una conexión 2g/3g, el retrato se pide con un botón.
export function conexionLenta() {
  try {
    const c = typeof navigator !== "undefined" && (navigator.connection || navigator.mozConnection || navigator.webkitConnection);
    return !!c && (c.saveData === true || /^(slow-2g|2g|3g)$/.test(c.effectiveType || ""));
  } catch (e) { return false; }
}
// Los enlaces de Steam de un modelo del catálogo (peana y piezas: malla, textura o bundle)
export const urlsDeModelo = modelo => [modelo.base, ...(modelo.parts || [])]
  .flatMap(x => x ? Object.values(x).filter(v => typeof v === "string" && /^https?:/.test(v)) : []);
const giroDe = (id, m) => (modeloInsignia(id) || {}).clave === m.clave ? GIRO_INSIGNIA[id] || 0 : 0;   // solo la insignia
// un modelo cambiado por otro y repintado (repintar.js) no reutiliza la imagen guardada del anterior
const marcaDe = m => { const e = m.modelo && [m.modelo.base, ...(m.modelo.parts || [])].find(x => x && /#\w+$/.test(x.tex || '')); const p = !e && m.modelo && (m.modelo.parts || []).find(x => x.pinta); return e ? '|' + (e.obj || '').slice(-9) + e.tex.split('#')[1] + 3 : p ? '|' + p.bundle.slice(-9) + p.pinta : ''; };
const claveCuerpo = (id, m) => hash(`faccion|${id}|${m.clave}|cuerpo3${giroDe(id, m) ? '|g' + giroDe(id, m) : ''}${marcaDe(m)}`);
const fallos = new Set();               // figuras cuyo modelo no se pudo bajar (no se reintenta solo)
let cola = Promise.resolve();           // un solo modelo a la vez: no se sostienen dos texturas grandes a la vez
// La figura de un agente del comando para su retrato de cuerpo entero: { equipo, modelo, clave } o null (sin modelo en
// el catálogo de Steam). El catálogo ya está en español: "Nombre" o "Nombre (arma)"; vale la primera variante.
export function figuraDeAgente(idComando, claveAgente) {
  const c = comandoPorId(idComando), a = c && c.agentes[claveAgente], equipo = TTS_TEAMS.find(t => t.id === idComando);
  if (!a || !equipo) return null;
  const modelo = equipo.models.find(m => m.name === a.nombre) || equipo.models.find(m => m.name.startsWith(a.nombre + ' ('));
  return modelo ? { equipo, modelo, clave: claveFigura(equipo, modelo) } : null;
}
// La figura de cada agente de una formación, con las mismas reglas que la mesa (modelosPara): los repetidos llevan escaneos distintos si los
// hay. agentes: [{ kind, weapons }] en orden; devuelve [{ equipo, modelo, clave, i } | null]
export function figurasDeFormacion(idComando, agentes, color = null) {
  const equipo = conColor(TTS_TEAMS.find(t => t.id === idComando), color);
  if (!equipo) return agentes.map(() => null);
  const picks = modelosPara(agentes.map((a, id) => ({ id, ...a })), equipo);
  return agentes.map((_, id) => { const i = picks[id]; return i === undefined ? null : { equipo, modelo: equipo.models[i], clave: claveFigura(equipo, equipo.models[i]), i }; });
}
export const modeloDeAgente = (idComando, claveAgente) => (figuraDeAgente(idComando, claveAgente) || {}).modelo || null;
// Lo que ya hay en la caché del navegador (sin tocar la red): dataURL o null
export async function cuerpoEnCache(idComando, m) {
  if (!m) return null;
  const k = claveCuerpo(idComando, m);
  if (memoria.has(k) && memoria.get(k)) return memoria.get(k);
  const g = await leer(k);
  if (g) memoria.set(k, g);
  return g;
}
// El retrato de cuerpo entero de una figura (m: { equipo, modelo, clave }): la imagen (dataURL), o null si no hay (sin
// WebGL, sin red, o con ahorro de datos y sin `forzar`: la interfaz muestra entonces su respaldo y un botón).
// Mira primero la caché; si no está, baja SOLO ese modelo (con prioridad sobre las descargas de fondo), lo renderiza
// fuera de pantalla, suelta sus texturas (para no sostener decenas de MB en memoria) y guarda la imagen en la caché.
// Un fallo no se reintenta salvo con `forzar`.
export function retratoCuerpo(idComando, m, { forzar = false } = {}) {
  if (!m) return Promise.resolve(null);
  const k = claveCuerpo(idComando, m);
  const hecho = cola.then(async () => {
    const enCache = await cuerpoEnCache(idComando, m);
    if (enCache) return enCache;
    if (typeof window === "undefined" || !window.THREE || (!forzar && (conexionLenta() || fallos.has(m.clave)))) return null;
    fallos.delete(m.clave);
    // con la partida ya empezada, las figuras que quedaran en cola no se adelantan a la mesa
    const soltar = descargasEnPausa() ? priorizar(urlsDeModelo(m.modelo)) : () => {};
    let url = null;
    try {
      const plantilla = await cargarModeloSolo(m.modelo);
      if (plantilla) {
        for (let i = 0; i < 100 && !texturasListas(plantilla); i++) await new Promise(r => setTimeout(r, 400));
        if (texturasListas(plantilla)) {
          const g = encuadreGuardado(idComando, m.clave) ? frenteDe(idComando, m.clave) : undefined;
          url = renderizar(plantilla, esc => encuadreCuerpo(esc, g === undefined ? (frenteAuto(esc) + giroDe(idComando, m)) % 360 : g), TAM_CUERPO);
        }
      }
    } catch (e) { url = null; }
    soltar();
    soltarModeloSolo(m.modelo);
    if (url) { guardar(k, url); memoria.set(k, url); } else fallos.add(m.clave);
    return url;
  }).catch(e => { console.warn("SkirmishTable: no se pudo generar la miniatura:", e); return null; });
  cola = hecho.then(() => {}, () => {});
  return hecho;
}
// Retrato de la facción (carrusel): el de su modelo insignia
// La figura entera de alguien que ya está en la mesa (el combate): la guardada al formar el equipo o, si no hay, pintada del modelo ya cargado
export async function cuerpoDeMesa(idComando, m, plantilla) {
  const hecha = await cuerpoEnCache(idComando, m);
  if (hecha || !plantilla || !texturasListas(plantilla)) return hecha || null;
  const k = claveCuerpo(idComando, m) + 'M';
  if (memoria.has(k)) return memoria.get(k);
  const g = encuadreGuardado(idComando, m.clave) ? frenteDe(idComando, m.clave) : undefined;
  // un poco más lejos y en cuadrado: caben las colas y las garras
  const url = renderizar(plantilla, esc => { const e = encuadreCuerpo(esc, g === undefined ? (frenteAuto(esc) + giroDe(idComando, m)) % 360 : g); return { t: e.t, p: e.p.map((v, i) => e.t[i] + (v - e.t[i]) * 1.12) }; }, { w: 360, h: 360 });
  memoria.set(k, url);
  return url;
}
export const retratoDeFaccionEnCache = idComando => cuerpoEnCache(idComando, modeloInsignia(idComando));
export const retratoDeFaccion = (idComando, opciones) => retratoCuerpo(idComando, modeloInsignia(idComando), opciones);
