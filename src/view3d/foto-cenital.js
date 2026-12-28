/* global THREE */
/**
 * El mapa 2D con la textura de la mesa: una foto cenital de la escenografía 3D (sin agentes), hecha una sola vez en el
 * navegador del jugador y guardada en su IndexedDB (mesa-guardada.js, tabla 'fichas'). Es contenido de terceros: nunca sale
 * de este navegador ni se sube al repo.
 *
 * Solo se hace cuando la escenografía ya está en el navegador (o el jugador aceptó bajarla): se monta en un lienzo aparte,
 * se fotografía con cámara ortográfica y se suelta todo. Mientras no hay foto, el mapa 2D sigue con su dibujo de siempre.
 */
import { BH, BW, MAP } from '../engine/world.js';
import { addModels, ensureManifest, faltaDelMapa, soltarEscenografia, steamRemembered, terrenoListo, useSteamSource } from './models.js';
import { guardarMesa, leerMesa } from './mesa-guardada.js';
import { texturasListas } from './retratos.js';
import { calma } from '../ui/gestos.js';
import { options } from '../ui/options.js';

const VERSION = 1, PPP = 72;            // píxeles por pulgada de la foto
const clave = map => `foto|v${VERSION}|${map.name}`;
const listas = new Map();               // nombre del mapa -> URL (blob:) de la foto, o null si no hay
const oyentes = [];
export const alTenerFoto = fn => oyentes.push(fn);

// La foto del mapa si ya está a mano (null si no). La primera vez la busca de fondo y avisa con alTenerFoto.
export function fotoDe(map = MAP) {
  if (!map || !map.models3d) return null;
  if (!listas.has(map.name)) {
    listas.set(map.name, null);
    leerMesa("fichas", clave(map)).then(b => (b instanceof Blob ? publicar(map, b) : options.texturaMapa !== "no" && intentar(map, { permitirDescarga: options.texturaMapa === "si" })))
      .catch(e => console.warn("SkirmishTable: foto del mapa:", e));
  }
  return listas.get(map.name);
}
// La foto en pequeño y de pie, para la pantalla de elegir mapa: solo si ya está hecha
const claveMini = map => `mini|v${VERSION}|${map.name}`;
export async function leerMini(map) {
  const b = await leerMesa("fichas", claveMini(map));
  if (b instanceof Blob) return b;
  const foto = await leerMesa("fichas", clave(map));       // hecha antes de que hubiera miniaturas
  if (!(foto instanceof Blob)) return null;
  const im = await createImageBitmap(foto); await guardarMini(map, im); im.close();
  return leerMesa("fichas", claveMini(map));
}
async function guardarMini(map, lienzo) {
  const c = document.createElement("canvas"), k = 12; c.width = map.h * k; c.height = map.w * k;
  const g = c.getContext("2d"); g.translate(0, c.height); g.rotate(-Math.PI / 2); g.imageSmoothingQuality = "high"; g.drawImage(lienzo, 0, 0, c.height, c.width);
  const b = await new Promise(ok => c.toBlob(ok, "image/webp", 0.8));
  if (b) await guardarMesa("fichas", claveMini(map), b);
}
function publicar(map, blob) { listas.set(map.name, URL.createObjectURL(blob)); for (const fn of oyentes) fn(map); }

// ¿Se puede hacer sin gastar datos? (la escenografía ya está bajada, o el jugador ya aceptó bajarla)
let haciendo = Promise.resolve();       // de una en una: si se cambia de mapa a mitad, la del nuevo espera su turno
const enCola = new Map();
export function intentar(map = MAP, { permitirDescarga = false } = {}) {
  if (!map || !map.models3d || !window.THREE || listas.get(map.name)) return Promise.resolve(false);
  if (enCola.has(map.name)) return enCola.get(map.name);
  const p = haciendo.then(async () => {
    if (map !== MAP && !permitirDescarga) { listas.delete(map.name); return false; }      // ya se cambió de mapa: se hará cuando se juegue
    if (!permitirDescarga && !steamRemembered() && await faltaDelMapa(map) > 0) return false;
    const m = await ensureManifest();
    if (!m) useSteamSource();
    const blob = await fotografiar(map);
    if (!blob) return false;
    await guardarMesa("fichas", clave(map), blob);
    publicar(map, blob);
    return true;
  }).catch(e => { console.warn("SkirmishTable: no se pudo hacer la foto del mapa:", e); return false; }).finally(() => { enCola.delete(map.name); });
  enCola.set(map.name, p); haciendo = p;
  return p;
}

async function fotografiar(map) {
  await terrenoListo(map);              // la descarga y el procesado, antes de ocupar la tarjeta gráfica
  await calma();
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  try {
    const tope = Math.min(4096, r.capabilities.maxTextureSize || 4096), ppp = Math.min(PPP, tope / Math.max(BW, BH));
    r.setPixelRatio(1); r.setSize(Math.round(BW * ppp), Math.round(BH * ppp), false);
    r.outputEncoding = THREE.sRGBEncoding; r.localClippingEnabled = true;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const escena = new THREE.Scene(), g = new THREE.Group();
    escena.background = new THREE.Color(0x14110e);
    escena.add(new THREE.HemisphereLight(0xfff6ea, 0x3a332a, 0.6), new THREE.AmbientLight(0xfff4e4, 0.35), g);
    // sol bajo desde arriba a la izquierda: los muros proyectan sombra y se lee la altura
    const sol = new THREE.DirectionalLight(0xfff2dc, 1);
    sol.position.set(BW / 2 - 17, 24, BH / 2 - 13); sol.target.position.set(BW / 2, 0, BH / 2); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 });
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    escena.add(sol, sol.target);
    addModels(g, map, r, BW, BH, () => true, { sinGuias: true });
    for (let i = 0; i < 150 && !(g.children.length && texturasListas(g)); i++) await new Promise(ok => setTimeout(ok, 200));
    await new Promise(ok => setTimeout(ok, 300));
    if (!g.children.length) return null;
    const cam = new THREE.OrthographicCamera(-BW / 2, BW / 2, BH / 2, -BH / 2, 1, 100);
    cam.position.set(BW / 2, 60, BH / 2); cam.up.set(0, 0, -1); cam.lookAt(BW / 2, 0, BH / 2);
    await calma();
    r.render(escena, cam);
    await guardarMini(map, r.domElement).catch(() => {});
    return await new Promise(ok => r.domElement.toBlob(ok, "image/webp", 0.86));
  } finally {
    r.dispose(); if (r.forceContextLoss) r.forceContextLoss();
    soltarEscenografia(map);
  }
}
