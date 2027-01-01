/* global THREE */
/**
 * Miniatures for the operatives on the 3D table: each side picks a Kill Team from the
 * Steam Workshop team mods (src/data/tts-teams.js) and a model per operative. Models load
 * from the Steam CDN when picked (the site hosts none) and replace the cylinders; the
 * cylinder stays as the invisible pick target, so dragging works exactly as before.
 * Each model's base is measured when it loads and becomes its operative's base size.
 */
import { TTS_TEAMS } from '../data/tts-teams.js';
import { colorValido, conColor } from '../data/capitulos.js';
import { TTS_PVE } from '../pve/modelos.js';
import { snapBase } from '../config.js';
import { opR } from '../engine/geometry.js';
import { BH, BW, KINDS, MAP, OPS } from '../engine/world.js';
import { noteFailure, olvidarTextura, prepararMesa, soltarPrioridades, steamMaterial, steamParts } from './models.js';
import { idleClone, idleFields, idleGeometry, idlePhase } from './idle.js';
import { avisarOyentes, claveFigura, cuerpoDeMesa, fichaGuardada, frenteDe, retratoDe } from './retratos.js';
import { state } from '../state.js';

const PREF = "skirmishtable.minis";
// per side: the team mod's id (or null for plain tokens) and the model index per operative
let retratos2DPausados = false;   // ver pausarRetratos2D
export const minis = { sides: [{ team: null, picks: {} }, { team: null, picks: {} }] };
let saved = null;
try { saved = JSON.parse(localStorage.getItem(PREF)); } catch (e) {}
// a saved value is used only if it has the shape of `minis`; anything else counts as unsaved
const validSide = x => x && typeof x === "object" && (x.team === null || typeof x.team === "string")
  && x.picks && typeof x.picks === "object" && !Array.isArray(x.picks);
const validSaved = v => v && Array.isArray(v.sides) && v.sides.length === 2 && v.sides.every(validSide);
if (validSaved(saved)) Object.assign(minis, saved);
else if (TTS_TEAMS.length > 1 && !(typeof navigator !== "undefined" && navigator.webdriver)) {
  // first visit: two different random teams, so the table shows miniatures straight away
  // (not under test automation, where the operatives' bases must stay predictable)
  const a = Math.floor(Math.random() * TTS_TEAMS.length);
  const b = (a + 1 + Math.floor(Math.random() * (TTS_TEAMS.length - 1))) % TTS_TEAMS.length;
  minis.sides = [{ team: TTS_TEAMS[a].id, picks: {} }, { team: TTS_TEAMS[b].id, picks: {} }];
  // keep the draw, or every reload would deal two new teams (and re-measure the bases) until a team is picked by hand
  try { localStorage.setItem(PREF, JSON.stringify(minis)); } catch (e) {}
}
const listeners = [];
export const onMinisChange = fn => listeners.push(fn);
function changed() {
  try { localStorage.setItem(PREF, JSON.stringify(minis)); } catch (e) {}
  notify();
}
function notify() { const bases = syncBases(); for (const fn of listeners) fn(bases); }   // bases: an operative's base size changed
export const teamOf = side => { const id = minis.sides[side].team; return conColor(TTS_TEAMS.find(t => t.id === id), minis.sides[side].color) || TTS_PVE.find(t => t.id === id) || null; };
// color: el de capítulo (src/data/capitulos.js), o nada
export function setTeam(side, id, color = null) { const c = colorValido(id, color); minis.sides[side] = { team: id || null, picks: {}, ...(c ? { color: c } : {}) }; changed(); }
export function setPick(side, opId, index) { minis.sides[side].picks[opId] = index; changed(); }
// online: the host's picks for both sides (not saved as this browser's own choice)
export function setMinisSides(sides) { minis.sides = sides; notify(); }
// the model an operative shows: its pick, else the team's models dealt out in order
export function modelIndex(op, n) {
  const p = minis.sides[op.team].picks[op.id];
  return Number.isInteger(p) && p < n ? p : (parseInt(op.id.slice(1), 10) - 1) % n;
}

// Unity (TTS) local transform: T · Ry·Rx·Rz · S, as models.js places the terrain
function unityMatrix(p, r, s) {
  const d = Math.PI / 180;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * d, r[1] * d, r[2] * d, "YXZ"));
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(...s));
}
// The base: the largest flat, round mesh lying at the bottom of the model. Mods put it in
// different places (the parent object, or one part of a Unity bundle), and some have only
// a placeholder; then there's no base and the model keeps the mod's own size.
function findBase(meshes, all) {
  let best = null;
  const overall = all.getSize(new THREE.Vector3());
  for (const m of meshes) {
    const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
    const w = Math.max(s.x, s.z), round = Math.min(s.x, s.z) / (w || 1);
    if (s.y < 0.25 * w && round > 0.8 && w > 0.4 * Math.max(overall.x, overall.z) && b.min.y - all.min.y < 0.1 * overall.y
        && (!best || w > best.w)) best = { w, b, m };
  }
  return best;
}
// Una peana ovalada (75 × 42 mm de los jinetes exoditas): la primera pieza, plana y en el suelo. No da diámetro (el modelo conserva el tamaño del mod,
// que es el real), pero la miniatura se centra en ella y no en la cola que le sobresale
function peanaOvalada(meshes, all) {
  const m = meshes[0];
  if (!m || meshes.length < 2) return null;
  const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3()), w = Math.max(s.x, s.z);
  return w && s.y < 0.15 * w && Math.min(s.x, s.z) / w > 0.45 && Math.min(s.x, s.z) / w <= 0.8 && b.min.y - all.min.y < 0.1 * (all.max.y - all.min.y) ? { b, m } : null;
}
// One model as a template group in table space, base centred on the origin, +z mirrored
// (TTS is left-handed) and the base's diameter in `userData.diameter` (null: no base found).
// Null when none of the miniature itself arrived: the operative keeps its cylinder.
const templates = {};
function template(model) {
  const key = JSON.stringify([model.base, model.parts]);
  if (templates[key]) return templates[key];
  const entries = [model.base, ...model.parts];
  let failed = false;
  const forget = () => { delete templates[key]; delete ready[key]; };
  return templates[key] = Promise.all(entries.map(e => steamParts(e).catch(err => {
    if (err.download && !failed) noteFailure(e.obj || e.bundle, err, 0, forget);   // once per model: Retry rebuilds it whole
    failed = failed || !!err.download;
    return [];
  }))).then(lists => {
    if (!lists.some((l, i) => l.length && (i || entries.length === 1))) return null;   // some mods put the model on the base
    const root = new THREE.Group(), inner = new THREE.Group();
    inner.matrixAutoUpdate = false;
    inner.matrix.makeScale(1, 1, -1).multiply(new THREE.Matrix4().makeScale(...model.s));
    lists.forEach((list, i) => {
      const e = entries[i], local = i ? unityMatrix(e.p, e.r, e.s) : new THREE.Matrix4();
      for (const p of list) {
        // TTS tints don't reach a bundle's own textured materials (mods tint those objects
        // black for the base underneath); untextured parts take the tint, else read grey
        const color = e.bundle && p.tex ? null : e.color || (p.tex ? null : [0.62, 0.62, 0.62]);
        // los paquetes de Unity de las miniaturas traen los triángulos al revés para esta mesa (con el modelo
        // espejado, las caras que miran hacia fuera quedan como traseras y se ve el interior): se les da la vuelta
        const mesh = new THREE.Mesh(e.bundle ? caraAfuera(p.geometry) : p.geometry, steamMaterial(p, color, e.material, renderer));
        mesh.matrixAutoUpdate = false; mesh.matrix.copy(local);
        mesh.castShadow = true; mesh.receiveShadow = true;
        inner.add(mesh);
      }
    });
    root.add(inner);
    root.updateMatrixWorld(true);
    const all = new THREE.Box3().setFromObject(inner), base = findBase(inner.children, all);
    const oval = base ? null : peanaOvalada(inner.children, all), pie = base || oval;
    const foot = pie ? pie.b : all;
    // idle motion (idle.js): every part but the base gets its displacement fields
    const fc = foot.getCenter(new THREE.Vector3()), feet = pie ? pie.b.max.y : all.min.y;
    const frame = { x: fc.x, z: fc.z, foot: feet, H: all.max.y - feet };
    for (const m of inner.children) {
      if ((pie && m === pie.m) || !m.isMesh || !m.geometry || !m.geometry.attributes.position) continue;
      const f = idleFields(m.geometry.attributes.position.array, m.matrixWorld.elements, frame);
      if (f) m.geometry = idleGeometry(m.geometry, f);
    }
    // TTS units are inches: the base's diameter in mm, snapped to a real base size
    const mm = base ? snapBase(base.w * 25.4) : null;
    recordarPeana(key, mm);
    root.userData = { diameter: base ? base.w : null, mm, centre: foot.getCenter(new THREE.Vector3()), bottom: all.min.y };
    return root;
  });
}

// Una copia de la geometría con el orden de los triángulos invertido (una vez por geometría)
const invertidas = new WeakMap();
function caraAfuera(g) {
  if (invertidas.has(g)) return invertidas.get(g);
  const c = g.clone(), ix = c.index;
  if (ix) { const a = ix.array.slice(); for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } c.setIndex(new THREE.BufferAttribute(a, 1)); }
  invertidas.set(g, c);
  return c;
}

// La peana medida de cada modelo, recordada en este navegador: el mapa 2D la usa sin volver a cargar el modelo 3D
// (clave corta del modelo -> mm, o 0 si no tiene peana reconocible)
const PEANAS = "skirmishtable.peanas";
let peanas = {};
try { peanas = JSON.parse(localStorage.getItem(PEANAS)) || {}; if (typeof peanas !== "object" || Array.isArray(peanas)) peanas = {}; } catch (e) { peanas = {}; }
const claveCorta = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length; };
function recordarPeana(key, mm) {
  const k = claveCorta(key), v = mm || 0;
  if (peanas[k] === v) return;
  peanas[k] = v;
  try { localStorage.setItem(PEANAS, JSON.stringify(peanas)); } catch (e) { /* ventana privada: se vuelve a medir */ }
}
const peanaRecordada = key => peanas[claveCorta(key)];

let renderer = null;
const ready = {}, loading = new Set();   // template key -> group, once loaded
const clones = {};                       // operative id -> its miniature
const modelOf = op => { const team = teamOf(op.team); return team && team.models.length ? team.models[modelIndex(op, team.models.length)] : null; };
const keyOf = model => JSON.stringify([model.base, model.parts]);
// cuántas miniaturas se están descargando o preparando (solo lectura, para el banco de rendimiento)
export const miniaturasPendientes = () => loading.size;
function load(model) {
  // one redraw per model when it lands (redraws call back in here: never pile up waiters)
  const key = keyOf(model);
  if (key in ready || loading.has(key)) return;   // ready[key] null: it didn't download
  loading.add(key);
  template(model).then(t => { ready[key] = t; loading.delete(key); notify(); });
}
// Each operative's base (op.base, mm) is its miniature's, once the model has loaded and
// a base was found on it; plain tokens (no team) use the ruleset's. True if any changed.
export function syncBases() {
  if (!window.THREE) return false;
  let any = false;
  for (const op of OPS) {
    const model = modelOf(op), fija = KINDS[op.kind] && KINDS[op.kind].peana;   // la peana que da la ficha del agente manda sobre la medida, y no espera al modelo
    let mm;
    if (model && !fija) {
      const key = keyOf(model);
      if (!(key in ready)) {
        const recordada = peanaRecordada(key);
        if (recordada === undefined) { if (!retratos2DPausados) load(model); continue; }   // keep the base it has until this one is measured
        mm = recordada || undefined;   // ya medida antes: sin cargar el modelo (la mesa 3D lo carga cuando lo dibuja)
      } else mm = (ready[key] && ready[key].userData.mm) || undefined;
    }
    if (fija) mm = fija;
    if (op.base !== mm) { if (mm) op.base = mm; else delete op.base; any = true; }
  }
  return any;
}
// La plantilla 3D de un modelo del catálogo (para el editor de encuadres): undefined mientras carga,
// null si no se pudo descargar. Pide la carga si hace falta.
export function plantillaDe(model) {
  const key = keyOf(model);
  if (!(key in ready)) { load(model); return undefined; }
  return ready[key];
}
// Carga UN modelo del catálogo sin mesa ni agente (para el retrato de una facción antes de jugar): la plantilla 3D,
// o null si no se pudo bajar. Los archivos quedan en la caché del navegador, así que la partida no los vuelve a bajar.
export const cargarModeloSolo = model => template(model);
// Suelta lo que ocupa ese modelo (geometrías, materiales y texturas decodificadas: un JPEG de 4096² son ~64 MB) si la
// mesa no lo está usando. La próxima vez se rehace desde la caché del navegador.
export function soltarModeloSolo(model) {
  const key = keyOf(model);
  if (key in ready || loading.has(key)) return;   // la mesa lo usa o lo está cargando
  const p = templates[key];
  delete templates[key];
  if (!p) return;
  p.then(root => {
    if (!root || key in ready || loading.has(key)) return;
    root.traverse(m => {
      if (!m.isMesh) return;
      if (m.geometry) m.geometry.dispose();
      for (const mat of [].concat(m.material)) {
        if (!mat) continue;
        if (mat.map) olvidarTextura(mat.map);
        mat.dispose();
      }
    });
  }, () => {});
}
// La imagen de la miniatura de un agente para su ficha 2D (dataURL), o null mientras carga el
// modelo o si no hay (la ficha muestra entonces su número). Ver retratos.js.
// Mientras están abiertas las pantallas de inicio, las fichas 2D de la partida de fondo (que nadie ve) no bajan modelos:
// las descargas son para las miniaturas que se están eligiendo. pausarRetratos2D(false) las reanuda.

export function pausarRetratos2D(si) { retratos2DPausados = !!si; if (!si) { soltarPrioridades(); notify(); } }
export const descargasEnPausa = () => retratos2DPausados;
// La misma URL si su imagen ya se puede pintar; si no, null: se pide y, al llegar, se avisa para repintar. La que falla no se
// vuelve a pedir en esta sesión.
const imagenes = new Map();   // url -> true (llegó) | false (pendiente o falló)
function imagenLista(url) {
  if (!url || typeof Image === "undefined") return url;
  if (!imagenes.has(url)) {
    imagenes.set(url, false);
    const im = new Image();
    im.onload = () => { imagenes.set(url, true); avisarOyentes(); };
    im.src = url;
  }
  return imagenes.get(url) ? url : null;
}
// Orden: la ficha generada desde el modelo 3D y guardada (fase 1.3: no necesita el modelo); si aún no existe, la imagen
// del agente en battlekit (src/data/teams) y, sin ella, null (la ficha muestra su letra). El modelo se carga para
// generarla solo cuando ya se sabe que no está guardada.
// Solo devuelve imágenes que ya llegaron: un enlace que tarda o que no carga dejaba el círculo vacío, sin imagen ni letra.
export function retrato(op) {
  const perfil = KINDS[op.kind], propia = imagenLista((!minis.sides[op.team].color && perfil && perfil.imagen) || null);      // la foto es azul: con otro color de capítulo no vale
  const model = modelOf(op);
  if (!model) return propia;
  const key = keyOf(model), donde = { comando: minis.sides[op.team].team, nombre: claveFigura(teamOf(op.team), model) };
  const guardada = fichaGuardada(key, donde);
  if (guardada) return imagenLista(guardada) || propia;
  if (guardada === null) {
    if (ready[key]) return imagenLista(retratoDe(key, ready[key], donde)) || propia;
    if (!(key in ready) && !retratos2DPausados) load(model);
  }
  return propia;
}
// Su figura de cuerpo entero (promesa), o null si no se puede tener sin bajar nada
export function cuerpoDe(op) {
  const modelo = modelOf(op), equipo = teamOf(op.team);
  return modelo && equipo ? cuerpoDeMesa(equipo.id, { equipo, modelo, clave: claveFigura(equipo, modelo) }, ready[keyOf(modelo)]).catch(() => null) : Promise.resolve(null);
}
// Deja lista de fondo la mesa 3D de la partida (models.js, prepararMesa): primero las miniaturas de los dos comandos,
// luego la escenografía del mapa. No crea nada en pantalla ni hace esperar a la partida.
export function prepararMesaDeFondo() {
  const entradas = new Map();
  for (const op of OPS) {
    const model = modelOf(op);
    if (model) for (const e of [model.base, ...model.parts]) if (e && (e.obj || e.bundle)) entradas.set((e.obj || e.bundle) + (e.tex || ''), e);
  }
  return prepararMesa([...entradas.values()], MAP);
}
// The miniature for an operative, or null while it loads / when its side has no team.
// Expended operatives' miniatures lose most of their colour. Every part gets its own material
// (the idle-moving ones already have one) with a shader tweak, switched by one uniform per
// operative, so marking one expended or ready again recompiles nothing.
const SPENT_GLSL = `#include <map_fragment>
  float spL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(spL) * 0.8, uSpent * 0.8);`;
function spentClone(obj) {
  const u = { value: 0 };
  obj.traverse(m => {
    if (!m.isMesh) return;
    const idle = !!m.geometry.userData.idle, list = Array.isArray(m.material) ? m.material : [m.material];
    const out = list.map(src => {
      const prev = idle ? src.onBeforeCompile : null;
      const mat = idle ? src : src.clone();   // idleClone already gave this one its own
      mat.onBeforeCompile = function (shader, r) {
        if (prev) prev.call(this, shader, r);
        shader.uniforms.uSpent = u;
        shader.fragmentShader = "uniform float uSpent;\n" + shader.fragmentShader.replace("#include <map_fragment>", SPENT_GLSL);
      };
      mat.customProgramCacheKey = () => idle ? "idle+spent" : "spent";   // the two patches compile apart
      return mat;
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
  return u;
}
export function unitObject(op, r) {
  renderer = r;
  const model = modelOf(op);
  if (!model) return null;
  const key = keyOf(model);
  if (!(key in ready)) { load(model); return null; }
  const t = ready[key];
  if (!t) return null;                   // didn't download: the cylinder stands in
  // each operative keeps its clone (the table redraws on every change): only the matrix moves
  let obj = clones[op.id];
  if (!obj || obj.userData.src !== t) {
    obj = clones[op.id] = t.clone(); obj.userData = { ...t.userData, key, src: t };
    obj.userData.idleOn = idleClone(obj, idlePhase(op.team + op.id));   // breathes in its own time (table3d turns it on)
    obj.userData.spent = spentClone(obj);
  }
  obj.userData.spent.value = op.ready ? 0 : 1;    // greyed out once expended
  // fit the model's base to the operative's base (no base: the mod's inches), stand it on
  // the table, face the centre
  const k = t.userData.diameter ? 2 * opR(op) / t.userData.diameter : 1;
  // hacia dónde mira: el blanco, si es el agente seleccionado y tiene uno; si no, el centro de la mesa. El frente
  // de cada modelo (su `g`, fijado en #/encuadres) se hace coincidir con esa dirección: los escaneos no miran todos a +z
  // (un jinete exodita mira hacia su frente, que es por donde corre: rumboEX)
  const mira = op.rumboEX !== undefined ? { x: op.x + Math.cos(op.rumboEX), y: op.y + Math.sin(op.rumboEX) } : state.sel === op && state.target && state.target.alive ? state.target : { x: BW / 2, y: BH / 2 };
  const yaw = Math.atan2(mira.x - op.x, mira.y - op.y) - frenteDe(minis.sides[op.team].team, claveFigura(teamOf(op.team), model)) * Math.PI / 180;
  obj.matrixAutoUpdate = false;
  obj.matrix.makeTranslation(op.x, 0, op.y)
    .multiply(new THREE.Matrix4().makeRotationY(yaw))
    .multiply(new THREE.Matrix4().makeScale(k, k, k))
    .multiply(new THREE.Matrix4().makeTranslation(-t.userData.centre.x, -t.userData.bottom, -t.userData.centre.z));
  return obj;
}
