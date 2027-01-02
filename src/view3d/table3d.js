/* global THREE */
/**
 * 3D table view (three.js r128 from the CDN, global THREE) — the default view. Scanned
 * meshes when the mesh pack is available, extruded footprints otherwise. Playable:
 * operatives are dragged on the table exactly as on the 2D map (same planner, same
 * rules); dragging empty table orbits the camera.
 */
import { state } from '../state.js';
import { CTRL, ENGAGE_COL, OBJ_R, ORDEN_COL, TEAMCOL, esquemaTelefono, TEAMCOL_LT, TEAMGREY, esAliado } from '../config.js';
import { BH, BW, DECOR, DROPZONES, MAP, OBJECTIVES, OPS, TERRAIN } from '../engine/world.js';
import { chopIncrements, frontSteps } from '../engine/movement.js';
import { LEVELS, floorAt, layerZ, onLayer, ptFree } from '../engine/grid.js';
import { alReiniciarGestos } from '../ui/gestos.js';
import { RULES, fmtIn } from '../rules/index.js';
import { sombraDesde } from '../ui/sombra.js';
import { CHARGE_SPEED, MARKER_R, SHOT_COL, dragLabelText, marcasAgente, marcasObjetivo, rangeRings, senales, shotEye, shotHit, TONO_SENAL } from '../ui/board.js';
import { controlDe } from '../engine/objetivos.js';
import { engagements } from '../engine/engage.js';
import { placeMarkerAt } from '../ui/ops.js';
import { TTS_OPS } from '../data/tts-ops.js';
import { esTactil, hint } from '../ui/dom.js';
import { T } from '../i18n/es.js';
import { tramosTunel } from '../ui/mantifex-mapa.js';
import { armDrag, clickOp, omitirRecolocar, opMenuAt, setBoardPicker, tocarDestino } from '../ui/input.js';
import { colocarEn, despliegueActivo } from '../ui/despliegue.js';
import { closeOpMenu } from '../ui/opmenu.js';
import { SHOT_KINDS, shotsFrom } from '../engine/shots.js';
import { coneShadows, sightCone, visibilityPolygon } from '../engine/sight.js';
import { opR } from '../engine/geometry.js';
import { tray } from '../ui/panels.js';
import { TIPOS } from '../game/marcadores.js';
import { ANCHO_MATRIZ, matrizDe } from '../game/canoptico.js';
import { addModels, ensureManifest, enUso3D, faltaDelMapa, hasModels, progress, retryFailed, setRedraw, steamRemembered, useSteamSource } from './models.js';
import { onMinisChange, unitObject } from './units.js';
import { animacionMiniaturas, onOptionChange, options } from '../ui/options.js';
import { calidadActual } from './calidad.js';
import { IDLE } from './idle.js';
import { lineasExposicion } from '../ui/expuesto.js';
import { THREAT_COL, dragThreat, threatCanvas, threatLabel, threatLevel } from '../ui/threat.js';
import { ACTIVE_STYLES, READY_STYLES, RING_T, animates, baseRing, classicBand, ringStyle, setRingStyle } from './rings.js';

/* ---------- 3D table view ----------
   The engine stays the rules authority; this view is fed by the same state and sends
   pointer input to the same drag planner as the 2D map. Terrain renders as the actual scanned TTS meshes (decimated, served
   as an artifact asset) when the map carries piece placements and the pack loads;
   otherwise every terrain rect is extruded by its height. */
// Mesh pack: public/meshpack.json locally (built by tools/meshpack.py); the Claude artifact
// build points this at the asset uploaded to the artifact (see .env.artifact).
const MESHPACK_URL = import.meta.env.VITE_MESHPACK_URL || "meshpack.json";
export let three = null, meshPack = null, meshPackTried = false, view3D = false;
const geomCache = {};
// Rendering is on demand (docs/PLAN-2.0.md, fase 1.1): nothing moves on its own, so a frame
// is drawn only after the camera, the scene or the overlay changes (at most one per animation
// frame), and never while the 2D map shows or the tab is hidden. The shadow map is redrawn
// only when something that casts a shadow changed (the sun never moves); how often, and
// whether there are shadows at all, comes from the quality level (calidad.js).
let frameQueued = false;
export function requestRender(shadows = false) {
  if (!three) return;
  if (shadows) three.renderer.shadowMap.needsUpdate = true;
  if (frameQueued || !view3D) return;
  frameQueued = true;
  requestAnimationFrame(() => {
    frameQueued = false;
    if (view3D && !document.hidden) three.renderer.render(three.scene, three.camera);
  });
}
// Moving things need a frame every tick: a loop runs while any is on the table in the 3D
// view, and stops on its own (it never redraws the shadow map). The charge-path markers
// (threatGhost) ride it at full speed; the selected operative's base ring (rings.js) and its
// idle motion (idle.js), only with the miniatures' animation on (⚙), at most 30 a second.
let animating = false, idling = false, animLoop = false, pathAnims = [], lastFrame = 0;
const FRAME_ANIM = 1000 / 30 - 2;   // a little slack, so a 60 Hz screen draws every other frame
const looping = () => animating || idling || pathAnims.length > 0;
function setAnimating(on, idle = idling) {
  animating = on; idling = idle;
  if (!looping() || animLoop || !view3D || !three || document.hidden) return;
  animLoop = true;
  const step = now => {
    if (!looping() || !view3D || !three || document.hidden) { animLoop = false; return; }
    for (const pa of pathAnims) tickPath(pa, now / 1000);
    if (pathAnims.length || now - lastFrame >= FRAME_ANIM) {
      lastFrame = now;
      RING_T.value = now / 1000;
      IDLE.t.value = now / 1000;
      requestRender();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// la pestaña vuelve a verse: el bucle (si hay algo que animar) y un cuadro, por si cambió algo mientras tanto
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.hidden || !three) return;
  setAnimating(animating);
  requestRender();
});
onOptionChange(k => {
  if (!three) return;
  if (k === "calidad") aplicarCalidad();
  if (k === "idle" || k === "calidad") sync3DOps();
});
// The quality level (calidad.js) on the renderer: pixel density, shadows and the shadow
// map's size. Antialiasing is fixed when the renderer is made (init3D): a change applies on reload.
let shadowKey = null;   // what the baked shadow map shows (sombras 'horneada')
function aplicarCalidad() {
  const n = calidadActual(), r = three.renderer, sun = three.sun, sombras = n.sombras !== "no";
  r.setPixelRatio(Math.min(n.dpr, window.devicePixelRatio || 1));
  const lado = n.sombras === "viva" ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== lado) {
    sun.shadow.mapSize.set(lado, lado);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  if (r.shadowMap.enabled !== sombras) {   // the materials compile with or without shadows
    r.shadowMap.enabled = sombras;
    three.scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }
  shadowKey = null;
  resize3D();
  requestRender(true);
}
// Geometries shared by every operative, marker and overlay piece (scaled per use), so a
// redraw never allocates GPU buffers. Keyed by their shape; clearGroup leaves them alone.
const sharedGeo = {};
function geo(key, make) {
  if (!sharedGeo[key]) { sharedGeo[key] = make(); sharedGeo[key].userData.shared = true; }
  return sharedGeo[key];
}
const torus = (r, tube, seg) => geo(`torus ${r} ${tube} ${seg}`, () => new THREE.TorusGeometry(r, tube, 8, seg));
// colours and canvas textures are sRGB; the renderer outputs sRGB, so convert on the way in
const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
const srgb = t => { t.encoding = THREE.sRGBEncoding; return t; };
function decodeB64(s, Type) {
  const bin = atob(s), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Type(bytes.buffer);
}
async function ensureMeshPack() {
  if (meshPack || meshPackTried) return;
  meshPackTried = true;
  if (!MESHPACK_URL || MESHPACK_URL.indexOf("__") === 0) return;
  try {
    const r = await fetch(MESHPACK_URL);
    if (r.ok) { meshPack = await r.json(); if (three) build3DScene(); }
  } catch (e) {}
}
function pieceGeometry(key) {
  if (geomCache[key]) return geomCache[key];
  const p = meshPack && meshPack[key];
  if (!p) return null;
  const v16 = decodeB64(p.v, Int16Array);
  const pos = new Float32Array(v16.length);
  for (let i = 0; i < v16.length; i++) pos[i] = v16[i] / 100;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(decodeB64(p.f, Uint16Array), 1));
  g.computeVertexNormals();
  geomCache[key] = g;
  return g;
}
// the operative's name over its model: one shared material per name
const labelMats = {};
function opLabelSprite(text) {
  if (!labelMats[text]) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 64;
    const x = c.getContext("2d");
    x.font = "700 44px 'Big Shoulders', 'Arial Narrow', sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillStyle = "#f5e9d8";
    x.fillText(text, 64, 34);
    labelMats[text] = new THREE.SpriteMaterial({map: srgb(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false});
    labelMats[text].userData.shared = true;
  }
  const s = new THREE.Sprite(labelMats[text]); s.scale.set(2.4, 1.2, 1);
  return s;
}
// marker token art from the mod's links (cylinder caps carry the image), shared per image
const markerMats = {};
function markerMat(url) {
  if (!markerMats[url]) {
    const tex = srgb(new THREE.TextureLoader().setCrossOrigin("anonymous").load(url, () => { if (three) sync3DOps(); }));
    const side = new THREE.MeshStandardMaterial({color: lin(0x2a241d), roughness: 0.9});
    const cap = new THREE.MeshStandardMaterial({map: tex, roughness: 0.85});
    side.userData.shared = true; cap.userData.shared = true;
    markerMats[url] = [side, cap, cap];
    markerMats[url].userData = {shared: true};
  }
  return markerMats[url];
}
// A wound counter: "w/max" on green, amber once injured, red when nearly down. Materials
// are cached per text and shared (sync3DOps rebuilds the ops on every render).
const woundMats = {};
function woundSprite(op) {
  const f = op.wounds / op.maxW, bg = f <= 0.25 ? "#c4402f" : op.wounds < op.maxW / 2 ? "#d3a04a" : "#3f9a55";
  const key = `${op.wounds}/${op.maxW}|${bg}`;
  if (!woundMats[key]) {
    const c = document.createElement("canvas"); c.width = 128; c.height = 40;
    const x = c.getContext("2d");
    x.fillStyle = "#14110e"; x.fillRect(0, 0, 128, 40);
    x.fillStyle = bg; x.fillRect(3, 3, Math.max(4, 122 * f), 34);
    x.font = "700 28px 'Big Shoulders', 'Arial Narrow', sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#f5e9d8";
    x.fillText(`${op.wounds}/${op.maxW}`, 64, 21);
    woundMats[key] = new THREE.SpriteMaterial({map: srgb(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false});
    woundMats[key].userData.shared = true;
  }
  const s = new THREE.Sprite(woundMats[key]); s.scale.set(1.25, 0.39, 1);
  return s;
}
// pointer -> normalised device coordinates for the canvas
function ndc(ev) {
  const r = three.renderer.domElement.getBoundingClientRect();
  return new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
}
function tokenAt(ev) {
  if (!three || !view3D) return null;
  three.raycaster.setFromCamera(ndc(ev), three.camera);
  const bodies = [];                 // each operative's pick cylinder, inside its own group
  three.opsGroup.traverse(o => { if (o.userData.oid) bodies.push(o); });
  const hit = three.raycaster.intersectObjects(bodies, false)[0];
  if (hit) return OPS.find(o => o.id === hit.object.userData.oid);
  // A fingertip is far bigger than a token on a phone: for touch and pen, take the
  // nearest live operative whose base centre is within a finger's reach on screen.
  if (ev.pointerType !== "touch" && ev.pointerType !== "pen") return null;
  const reach = ev.pointerType === "touch" ? 28 : 14;
  let best = null, bd = reach;
  for (const op of OPS) {
    if (!op.alive || op.bajoTierra) continue;
    const p = boardToScreen(op.x, op.y, (op.z || 0) + 0.35);
    const d = Math.hypot(p.x - ev.clientX, p.y - ev.clientY);
    if (d < bd) { bd = d; best = op; }
  }
  return best;
}
// screen -> board inches on the surface under the pointer: [x, y, layer], an upper floor
// (grid LEVELS, highest first) where the ray meets one with room for the moving base,
// else the table top (null when the ray misses the table plane)
function groundPick(ev) {
  three.raycaster.setFromCamera(ndc(ev), three.camera);
  const ray = three.raycaster.ray;
  if (Math.abs(ray.direction.y) < 1e-6) return null;
  const at = h => { const t = (h - ray.origin.y) / ray.direction.y; return t < 0 ? null : [ray.origin.x + ray.direction.x * t, ray.origin.z + ray.direction.z * t]; };
  for (const L of [...LEVELS].sort((a, b) => b.z - a.z)) {
    const p = at(L.z);
    if (p && floorAt(L, p[0], p[1]) && onLayer(L.l, () => ptFree(p[0], p[1]))) return [p[0], p[1], L.l];
  }
  const p = at(0);
  return p && [p[0], p[1], 0];
}
// board inches (and height) -> client pixels; used by the browser tests
export function boardToScreen(x, y, z = 0) {
  if (!three) return null;
  const v = new THREE.Vector3(x, z, y).project(three.camera), r = three.renderer.domElement.getBoundingClientRect();
  return {x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height};
}
// Coloca la cámara para que la mesa entera quepa en su caja. De pie se mira a lo largo, con el borde x = 0 abajo, igual que el mapa
// 2D (vista2d.js); acostado, de frente. arriba: vista cenital. Prueba distancias hasta que las esquinas (y algo de altura) entran.
let vistaCenital = false, encuadrada = false, deLado = null;   // encuadrada: el jugador aún no ha movido la cámara
const dePie = () => three.box.clientHeight > three.box.clientWidth * 1.05;
function encuadrar(arriba = vistaCenital) {
  if (!three) return;
  vistaCenital = arriba; deLado = dePie(); encuadrada = true;
  // de pie, la inclinación más tumbada que llene el alto de la caja (entre 52° y 64°, para que las miniaturas no se vean desde el techo); acostado, 40°
  let e = arriba ? 89.9 : deLado ? 52 : 40, alto = situar(e);
  while (!arriba && deLado && alto < 1.86 && e < 63) { e += 3; alto = situar(e); }
  requestRender();
}
function situar(e) {
  const { camera, controls } = three, a = e * Math.PI / 180, h = Math.cos(a), dir = deLado ? new THREE.Vector3(-h, Math.sin(a), 0) : new THREE.Vector3(0, Math.sin(a), h);
  const centro = new THREE.Vector3(BW / 2, 0, BH / 2), P = [];
  for (const x of [0, BW]) for (const z of [0, BH]) for (const y of [0, 2]) P.push(new THREE.Vector3(x, y, z));
  const medir = d => { camera.position.copy(centro).addScaledVector(dir, d); camera.lookAt(centro); camera.updateMatrixWorld(true); const q = P.map(p => p.clone().project(camera)); return { x: Math.max(...q.map(v => Math.abs(v.x))), y0: Math.min(...q.map(v => v.y)), y1: Math.max(...q.map(v => v.y)) }; };
  let cerca = 8, lejos = 88;
  const lado = deLado ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, -1);
  centro.set(BW / 2, 0, BH / 2);
  for (let i = 0; i < 26; i++) {
    const d = (cerca + lejos) / 2;
    // la perspectiva deja más aire arriba: se corre el punto de mira hasta centrar la mesa en alto
    for (let k = 0; k < 3; k++) { const m = medir(d); centro.addScaledVector(lado, (m.y0 + m.y1) / 2 * d * Math.tan(camera.fov * Math.PI / 360) * 0.8); }
    const m = medir(d);
    if (m.x <= 0.985 && m.y1 <= 0.97 && m.y0 >= -0.97) lejos = d; else cerca = d;
  }
  const m = medir(lejos);
  controls.target.copy(centro); controls.update();
  return m.y1 - m.y0;       // cuánto del alto de la caja ocupa (2: todo)
}
export function topDown(on) { encuadrar(!!on); }
function clearGroup(g) {
  while (g.children.length) {
    const o = g.children.pop();
    o.parent = null;
    if (o.userData.lift) clearGroup(o);   // an operative's group (sync3DOps); never the miniature clones in it
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material && o.material.map && !o.material.userData.shared) o.material.map.dispose();
    if (o.material && !o.material.userData.shared) o.material.dispose();
  }
}
// Overlay labels (the move label changes with every pointer move): painted once per text
// and style, kept for reuse while recent, so a drag back and forth paints no canvases.
const textCache = new Map();
function cachedText(text, fg, bg, height) {
  const k = `${text}|${fg}|${bg}|${height}`;
  let s = textCache.get(k);
  if (s) textCache.delete(k);           // most recently used goes last
  else {
    s = textSprite(text, fg, bg, height);
    s.material.userData.shared = true;
    if (textCache.size >= 64) {
      const [old, o] = textCache.entries().next().value;
      textCache.delete(old); o.material.map.dispose(); o.material.dispose();
    }
  }
  textCache.set(k, s);
  const c = new THREE.Sprite(s.material);
  c.scale.copy(s.scale); c.renderOrder = s.renderOrder;
  return c;
}
function textSprite(text, fg = "#f5e9d8", bg = null, height = 0.9) {
  const font = "600 40px 'JetBrains Mono', monospace";
  const c = document.createElement("canvas"), x = c.getContext("2d");
  x.font = font;
  const w = Math.ceil(x.measureText(text).width) + 28;
  c.width = w; c.height = 64;
  x.font = font; x.textAlign = "center"; x.textBaseline = "middle";
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect ? x.roundRect(2, 4, w - 4, 56, 12) : x.rect(2, 4, w - 4, 56); x.fill(); }
  x.fillStyle = fg; x.fillText(text, w / 2, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map: srgb(new THREE.CanvasTexture(c)), transparent: true, depthTest: false}));
  s.scale.set(height * w / 64, height, 1);
  s.renderOrder = 10;
  return s;
}
const basicMat = {};
function flatMat(hex, opacity = 1) {
  const k = hex + "/" + opacity;
  if (!basicMat[k]) { basicMat[k] = new THREE.MeshBasicMaterial({color: lin(hex), transparent: opacity < 1, opacity}); basicMat[k].userData.shared = true; }
  return basicMat[k];
}
// a flat ribbon on (or above) the table from (x1,y1,h1) to (x2,y2,h2)
function ribbon(g, x1, y1, h1, x2, y2, h2, width, hex, opacity = 1) {
  const L = Math.hypot(x2 - x1, y2 - y1, h2 - h1);
  if (L < 1e-6) return;
  const m = new THREE.Mesh(geo("box", () => new THREE.BoxGeometry(1, 1, 1)), flatMat(hex, opacity));
  m.scale.set(width, 0.04, L);
  m.position.set((x1 + x2) / 2, (h1 + h2) / 2, (y1 + y2) / 2);
  m.lookAt(x2, h2, y2);
  g.add(m);
}
function dot(g, x, y, h, r, hex) {
  const m = new THREE.Mesh(geo("sphere", () => new THREE.SphereGeometry(1, 12, 8)), flatMat(hex));
  m.scale.setScalar(r);
  m.position.set(x, h, y); g.add(m);
}
// The move preview, mirroring the 2D overlay: each increment as a ribbon, climbs as an
// amber arc over the terrain with their cost, the landing ghost, and the move label.
// What an operative can see, drawn on the table the same way as on the 2D map: shade over
// everything its eye point can't see, and every enemy marked with its shot judgement.
let matSombra = null;
// con pisos superiores: la penumbra según la altura de quien mira (la misma imagen que el mapa 2D)
function sombraEnMesa(eye) {
  const { canvas, n } = sombraDesde(eye.x, eye.y, eye.z || 0);
  if (!matSombra) {
    matSombra = new THREE.MeshBasicMaterial({color: 0x0b0806, transparent: true, opacity: 0.42, depthWrite: false});
    matSombra.userData.shared = true;
  }
  if (matSombra.userData.n !== n) {
    if (matSombra.map) matSombra.map.dispose();
    matSombra.map = new THREE.CanvasTexture(canvas); matSombra.needsUpdate = true; matSombra.userData.n = n;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), matSombra);
  m.rotation.x = -Math.PI / 2; m.position.set(BW / 2, 0, BH / 2);
  return m;
}
function sightShade(g, eye) {
  let shade;
  if (LEVELS.length) shade = sombraEnMesa(eye);
  else {
  const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(BW, 0), new THREE.Vector2(BW, -BH), new THREE.Vector2(0, -BH)]);
  shape.holes.push(new THREE.Path(visibilityPolygon(eye.x, eye.y).map(([x, y]) => new THREE.Vector2(x, -y))));
  shade = new THREE.Mesh(new THREE.ShapeGeometry(shape), flatMat(0x0b0806, 0.42));
  shade.material.depthWrite = false;
  shade.rotation.x = -Math.PI / 2;
  }
  shade.position.y = 0.03; shade.renderOrder = 2;
  g.add(shade);
  // every enemy, marked as on the 2D map: ring colour = the judgement (thick = valid
  // target, thin = not), the sight cone, where its deciding line crosses the cover, and a
  // tag. The chosen target's cone is drawn bolder by targetLines.
  const chosen = state.lastShot && !eye.landing ? state.target : null;
  for (const sh of shotsFrom(eye)) {
    const o = sh.target, hex = parseInt(SHOT_COL[sh.kind].slice(1), 16), valid = SHOT_KINDS[sh.kind].valid;
    const halo = new THREE.Mesh(torus(opR(o) + 0.22, valid ? 0.08 : 0.035, 40), flatMat(hex, valid ? 1 : 0.75));
    halo.rotation.x = Math.PI / 2; halo.position.set(o.x, (o.z || 0) + 0.08, o.y);
    g.add(halo);
    if (sh.line && o !== chosen) coneOnTable(g, sh.sight.from, o, hex, false);
    const hit = shotHit(sh);
    if (hit) dot(g, hit.at[0], hit.at[1], 0.6, 0.12, hex);
    const tag = shotTag(sh.kind);
    tag.position.set(o.x, (o.z || 0) + 3.0, o.y);
    g.add(tag);
  }
}
// the shot tags over each enemy: one shared material per judgement, so a drag doesn't
// paint a canvas per enemy per pointer move
const shotTagMat = {};
function shotTag(kind) {
  if (!shotTagMat[kind]) {
    const s = textSprite(T.disparo.etiqueta[kind], "#f5e9d8", SHOT_COL[kind], 0.6);
    s.material.userData.shared = true;
    shotTagMat[kind] = s;
  }
  const t = shotTagMat[kind], s = new THREE.Sprite(t.material);
  s.scale.copy(t.scale); s.renderOrder = 10;
  return s;
}
// the chosen target's sight cone, drawn bolder than the others (as on the 2D map)
function targetLines(g) {
  const s = state.lastShot.sight;
  if (s.visible) coneOnTable(g, s.from, state.target, parseInt(SHOT_COL[state.lastShot.kind].slice(1), 16), true);
}
// A sight cone laid on the table, as on the 2D map: a tinted fan from the shooter's chosen
// base point (from) to the whole of o's base, the slices terrain blocks shaded dark.
const coneMat = {};
function coneMesh(g, pts, hex, opacity, order) {
  const k = hex + "/" + opacity;
  if (!coneMat[k]) {
    coneMat[k] = new THREE.MeshBasicMaterial({color: lin(hex), transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false});
    coneMat[k].userData.shared = true;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const m = new THREE.Mesh(geo, coneMat[k]);
  m.renderOrder = order;
  g.add(m);
}
function coneOnTable(g, [ax, ay, az = 0], o, hex, strong) {
  const rays = sightCone(ax, ay, o, 32, az);
  if (!rays) return;
  const h = 0.6, fan = [], dark = [];
  for (let i = 0; i + 1 < rays.length; i++) {
    const r = rays[i], s = rays[i + 1];
    fan.push(ax, h, ay, ax + r.ux * r.far, h, ay + r.uy * r.far, ax + s.ux * s.far, h, ay + s.uy * s.far);
  }
  // each shadow polygon is its stop points, then its far points backwards: quads between
  for (const p of coneShadows(ax, ay, rays)) {
    const m = p.length / 2, v = q => dark.push(q[0], h + 0.01, q[1]);
    for (let k = 0; k + 1 < m; k++) {
      const a = p[k], b = p[k + 1], c = p[2 * m - 2 - k], d = p[2 * m - 1 - k];
      v(a); v(b); v(c); v(a); v(c); v(d);
    }
  }
  coneMesh(g, fan, hex, strong ? 0.35 : 0.2, 3);
  if (dark.length) coneMesh(g, dark, 0x0b0806, strong ? 0.55 : 0.4, 4);
  dot(g, ax, ay, h, strong ? 0.12 : 0.08, hex);
}
const ENGAGE_HEX = parseInt(ENGAGE_COL.slice(1), 16);
const TRAIL_HEX = 0xe8822e;   // faint orange: the base's path and its outline per increment
// the red ring round a model in (or about to be in) engagement range
function engageRing(g, x, y, R, z = 0) {
  const ring = new THREE.Mesh(torus(R + 0.34, 0.09, 40), flatMat(ENGAGE_HEX));
  ring.rotation.x = Math.PI / 2; ring.position.set(x, z + 0.1, y);
  ring.userData.engaged = true;
  g.add(ring);
}
// The threat zones (ui/threat.js) laid flat on the table: the same picture as the 2D map,
// one texture kept until the zones or the style change.
let threatTex = null;
function threatSheet(g, map) {
  const p = threatCanvas(map, state.threatStyle);
  if (!threatTex || threatTex.src !== p) {
    if (threatTex) { threatTex.mat.map.dispose(); threatTex.mat.dispose(); }
    const mat = new THREE.MeshBasicMaterial({map: srgb(new THREE.CanvasTexture(p.canvas)), transparent: true, depthWrite: false});
    mat.userData.shared = true;
    threatTex = {src: p, mat};
  }
  const sheet = new THREE.Mesh(geo(`sheet ${BW}x${BH}`, () => new THREE.PlaneGeometry(BW, BH)), threatTex.mat);
  sheet.rotation.x = -Math.PI / 2; sheet.position.set(BW / 2, 0.028, BH / 2); sheet.renderOrder = 2;
  g.add(sheet);
}
// the landing ghost under threat, as on the 2D map: a ring in the colour of the worst
// threat, a line from each enemy that could reach it, and who
// A charging enemy's route to the ghost, as on the 2D map: a faint track at its floor's
// height, an arrowhead cone where it ends, and (flow / comet) markers moving along it
// towards the ghost, advanced by the animation loop.
function chargePath3D(g, o, route, hex) {
  const lift = 0.1, pts = route.map(p => [p[0], p[1], layerZ(p[4] || 0) + lift]);
  const style = state.threatPaths, cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay, ah] = pts[i - 1], [bx, by, bh] = pts[i];
    cum.push(cum[i - 1] + Math.hypot(bx - ax, by - ay, bh - ah));
    ribbon(g, ax, ay, ah, bx, by, bh, style === "arrow" ? 0.1 : 0.05, hex, style === "arrow" ? 0.85 : 0.4);
  }
  const [ax, ay, ah] = pts[pts.length - 2], [bx, by, bh] = pts[pts.length - 1];
  const cone = new THREE.Mesh(geo("cone", () => new THREE.ConeGeometry(0.22, 0.5, 12)), flatMat(hex, 0.9));
  cone.position.set(bx, bh, by);
  cone.lookAt(bx + (bx - ax), bh, by + (by - ay)); cone.rotateX(Math.PI / 2);   // the cone's tip (+y) along the last leg
  g.add(cone);
  const end = new THREE.Mesh(geo(`range ${opR(o)}`, () => new THREE.RingGeometry(opR(o) - 0.035, opR(o) + 0.035, 96)), rangeMat(hex, 0.7));
  end.rotation.x = -Math.PI / 2; end.position.set(bx, bh - lift + 0.03, by);
  g.add(end);
  const len = cum[cum.length - 1];
  if (len < 1e-6 || (style !== "flow" && style !== "comet")) return;
  // flow: short dashes every 0.7" at 2"/s; comet: three shrinking beads at CHARGE_SPEED
  const marks = style === "flow"
    ? Array.from({length: Math.max(1, Math.floor(len / 0.7))}, (_, i) => ({off: i * 0.7, m: new THREE.Mesh(geo("box", () => new THREE.BoxGeometry(1, 1, 1)), flatMat(hex))}))
    : [[0.16, 0], [0.12, 0.25], [0.085, 0.5]].map(([r, off]) => {
      const m = new THREE.Mesh(geo("sphere", () => new THREE.SphereGeometry(1, 12, 8)), flatMat(hex)); m.scale.setScalar(r);
      return {off: -off, m};
    });
  for (const k of marks) { if (style === "flow") k.m.scale.set(0.11, 0.05, 0.32); g.add(k.m); }
  const pa = {pts, cum, len, marks, speed: style === "flow" ? 2 : CHARGE_SPEED, flow: style === "flow"};
  pathAnims.push(pa);
  tickPath(pa, performance.now() / 1000);
}
function tickPath(pa, t) {
  const {pts, cum, len, marks, speed, flow} = pa;
  for (const {off, m} of marks) {
    const span = flow ? Math.floor(len / 0.7) * 0.7 || len : len;   // dashes wrap on their own spacing
    let s = ((t * speed + off) % span + span) % span;
    let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const u = (s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]), [ax, ay, ah] = pts[i - 1], [bx, by, bh] = pts[i];
    m.position.set(ax + (bx - ax) * u, ah + (bh - ah) * u + 0.02, ay + (by - ay) * u);
    if (flow) m.lookAt(bx, bh + 0.02, by);
  }
}
function threatGhost(g, at, [gx, gy], R, gz, routes) {
  const lvl = threatLevel(at);
  if (!lvl) return;
  const hex = c => parseInt(c.slice(1), 16);
  for (const o of at.close) if (!at.charge.includes(o)) ribbon(g, o.x, o.y, (o.z || 0) + 0.5, gx, gy, gz + 0.5, 0.05, hex(THREAT_COL.close));
  for (const o of at.charge) {
    const route = routes && routes.get(o);
    if (route && route.length > 1) chargePath3D(g, o, route, hex(THREAT_COL.charge));
    else ribbon(g, o.x, o.y, (o.z || 0) + 0.5, gx, gy, gz + 0.5, 0.08, hex(THREAT_COL.charge));
  }
  const ring = new THREE.Mesh(torus(R + 0.22, 0.09, 40), flatMat(hex(THREAT_COL[lvl])));
  ring.rotation.x = Math.PI / 2; ring.position.set(gx, gz + 0.08, gy);
  g.add(ring);
  const lab = cachedText(threatLabel(at), "#14110e", THREAT_COL[lvl], 0.7);
  lab.position.set(gx, gz + 1.8, gy);
  g.add(lab);
}
// Un marcador de la mesa: cúpula translúcida para humo y nube, barra plana para los de segmento y disco plano
// para el resto. Geometría y material compartidos (clearGroup no los libera): no hay nada que soltar.
function dibujarMarcador3D(g, m) {
  const t = TIPOS[m.tipo];
  if (!t) return;
  const hex = parseInt(t.color.slice(1), 16);
  let obj;
  if (m.tipo === "nodo") {   // Nodo de obeliscos (Círculo Canóptico): peana del color del bando y un obelisco verde que brilla
    const pie = new THREE.Mesh(geo("disco", () => new THREE.CylinderGeometry(1, 1, 0.04, 32)), flatMat(parseInt(TEAMCOL[m.equipo === 1 ? 1 : 0].slice(1), 16), 0.95));
    pie.scale.set(m.r, 3, m.r); pie.position.set(m.x, 0.06, m.y);
    const ob = new THREE.Mesh(geo("obelisco", () => new THREE.OctahedronGeometry(1, 0)), flatMat(0x3ed860, 0.95));
    ob.scale.set(m.r * 0.45, m.r * 1.6, m.r * 0.45); ob.position.set(m.x, 0.12 + m.r * 1.6, m.y);
    g.add(pie); g.add(ob);
    return;
  }
  if (m.tipo === "tronoDE") {   // El Decreto del Rey (Caballeros del Delirio): disco del color del bando sobre el objetivo y una corona encima, a la vista
    const col = TEAMCOL[m.equipo === 1 ? 1 : 0], pie = new THREE.Mesh(geo("disco", () => new THREE.CylinderGeometry(1, 1, 0.04, 32)), flatMat(parseInt(col.slice(1), 16), 0.9));
    pie.scale.set(m.r, 3, m.r); pie.position.set(m.x, (m.z || 0) + 0.12, m.y);
    const corona = cachedText("♛", "#ffd24a", "#2a1408", 1.1);
    corona.position.set(m.x, (m.z || 0) + 1.3, m.y);
    g.add(pie); g.add(corona);
    return;
  }
  if (m.tipo === "humo" || m.tipo === "nube" || m.tipo === "tinieblas") {
    obj = new THREE.Mesh(geo("humo", () => new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), flatMat(hex, 0.5));
    obj.scale.setScalar(m.r); obj.position.set(m.x, 0.01, m.y);
  } else if (t.forma === "segmento") {
    // las barricadas son muros con volumen: la pesada alta y gruesa, la ligera y la portátil bajas (dan cobertura, ver sight.js);
    // escalera y alambre siguen siendo barras bajas
    const alto = m.tipo === "barricadaPesada" ? 1.4 : m.tipo === "barricadaLigera" || m.tipo === "barricadaPortatil" ? 0.7 : 0.12;
    const grueso = alto > 0.12 ? 0.35 : Math.max(0.2, m.r * 2);
    obj = new THREE.Mesh(geo("box", () => new THREE.BoxGeometry(1, 1, 1)), flatMat(hex, 0.95));
    obj.scale.set(m.largo, alto, grueso); obj.position.set(m.x, alto / 2 + 0.01, m.y); obj.rotation.y = -(m.rot || 0);
    if (alto > 0.12) {   // franja del color del bando en lo alto, para leer de quién es
      const col = m.equipo === 0 || m.equipo === 1 ? parseInt(TEAMCOL[m.equipo].slice(1), 16) : hex;
      const tapa = new THREE.Mesh(geo("box", () => new THREE.BoxGeometry(1, 1, 1)), flatMat(col, 1));
      tapa.scale.set(m.largo, 0.08, grueso + 0.06); tapa.position.set(m.x, alto + 0.05, m.y); tapa.rotation.y = -(m.rot || 0);
      g.add(tapa);
    }
  } else {
    obj = new THREE.Mesh(geo("disco", () => new THREE.CylinderGeometry(1, 1, 0.04, 32)), flatMat(hex, 0.7));
    obj.scale.set(m.r, 1, m.r); obj.position.set(m.x, 0.03, m.y);
  }
  g.add(obj);
}
export function sync3DOverlay() {
  if (!three) return;
  const g = three.overlayGroup;
  clearGroup(g);
  pathAnims = [];
  // marcadores de la mesa (tray.marcadores): se rehacen con el overlay en cada dibujo, así aparecen al colocarlos
  // y desaparecen al retirarse. Los objetivos del mapa se dibujan aparte.
  for (const m of tray.marcadores || []) if (m.tipo !== "objetivo" && !(m.tipo === "ficha" && m.datos && Number.isInteger(m.datos.k))) dibujarMarcador3D(g, m);
  // Matriz de nodos de obeliscos (Círculo Canóptico): franjas verdes de 20 mm entre los nodos unidos
  for (const s of [0, 1]) for (const [a, b] of matrizDe(tray.marcadores, s, OPS, tray.manipulador).enlaces) {
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-6) continue;
    const banda = new THREE.Mesh(geo("trailbox", () => new THREE.PlaneGeometry(1, 1)), flatMat(0x3ed860, 0.35));
    banda.scale.set(ANCHO_MATRIZ, L, 1);
    banda.rotation.set(-Math.PI / 2, Math.atan2(b.x - a.x, b.y - a.y), 0, "YXZ");
    banda.position.set((a.x + b.x) / 2, 0.045, (a.y + b.y) / 2);
    g.add(banda);
  }
  // el TÚNEL de los Mántifex: una franja de tierra oscura entre sus marcadores
  for (const t of tramosTunel()) {
    const L = Math.hypot(t.x2 - t.x1, t.y2 - t.y1);
    if (L < 1e-6) continue;
    for (const [ancho, hex, op, alto] of [[t.ancho, 0x1d0d17, 0.75, 0.035], [t.ancho * 0.55, 0x8a2560, 0.6, 0.042]]) {
      const banda = new THREE.Mesh(geo("trailbox", () => new THREE.PlaneGeometry(1, 1)), flatMat(hex, op));
      banda.scale.set(ancho, L, 1);
      banda.rotation.set(-Math.PI / 2, Math.atan2(t.x2 - t.x1, t.y2 - t.y1), 0, "YXZ");
      banda.position.set((t.x1 + t.x2) / 2, alto, (t.y1 + t.y2) / 2);
      g.add(banda);
    }
  }
  const d = state.drag, eye = shotEye();
  if (eye) sightShade(g, eye);
  const threat = dragThreat();
  if (threat && state.threatStyle !== "warn") threatSheet(g, threat.map);
  if (d && d.active && d.goal) {
    const lift = 0.07, BR = opR(d.op);
    if (d.path) {
      const colorOf = t => t === "dash" ? 0x8d5fa8 : t === "charge" ? ENGAGE_HEX : 0x2a4f9e;
      // the ground the base sweeps (as wide as the base) and a faint base outline at every
      // increment, as on the 2D map
      for (const t of lineasExposicion()) {      // desde dónde le dispararían ahí, como en el mapa 2D
        const hex = t.ahora ? 0xff5a3c : 0xffc23d, [x, y, z] = t.de;
        ribbon(g, x, y, z + 0.9, t.a[0], t.a[1], t.a[2] + 0.5, 0.09, hex);
        if (t.ahora) continue;
        ribbon(g, t.e.x, t.e.y, (t.e.z || 0) + 0.06, x, y, z + 0.06, 0.05, hex);
        dot(g, x, y, z + 0.12, 0.3, hex);
      }
      const steps = chopIncrements(d.path), R = BR;
      for (const st of steps) {
        if (!st.climb && !st.door) {
          const L = Math.hypot(st.x2 - st.x1, st.y2 - st.y1);
          if (L > 1e-6) {
            const band = new THREE.Mesh(geo("trailbox", () => new THREE.PlaneGeometry(1, 1)), rangeMat(TRAIL_HEX, 0.16));
            band.scale.set(2 * R, L, 1);
            band.rotation.set(-Math.PI / 2, Math.atan2(st.x2 - st.x1, st.y2 - st.y1), 0, "YXZ");   // lay flat, then turn along the leg
            band.position.set((st.x1 + st.x2) / 2, st.z1 + 0.025, (st.y1 + st.y2) / 2);
            g.add(band);
          }
        }
        const out = new THREE.Mesh(geo(`range ${R}`, () => new THREE.RingGeometry(R - 0.035, R + 0.035, 96)), rangeMat(TRAIL_HEX, 0.6));
        out.rotation.x = -Math.PI / 2; out.position.set(st.x2, st.z2 + 0.03, st.y2);
        g.add(out);
      }
      let inch = 0;
      for (const st of frontSteps(steps, R)) {     // the increments, traced by the front of the base
        inch += st.cost;
        const hex = inch <= d.primAllow + 1e-9 || !d.p2 ? colorOf(d.p1.type) : colorOf(d.p2.type);
        if (st.gap) ribbon(g, st.gap[0], st.gap[1], st.z1 + lift, st.x1, st.y1, st.z1 + lift, 0.12, hex);
        if (st.door) {    // terreno accesible: cruza la puerta de frente, con 1″ extra
          ribbon(g, st.x1, st.y1, st.z1 + lift, st.x2, st.y2, st.z2 + lift, 0.1, 0xd19a2e);
          dot(g, st.x2, st.y2, st.z2 + lift, 0.12, 0xd19a2e);
          const lab = cachedText(T.mover.tramoPuerta(st.cost - st.extra, st.cost), "#7a4a08", "#fbf6ea", 0.75);
          lab.position.set((st.x1 + st.x2) / 2, st.z1 + 2.2, (st.y1 + st.y2) / 2);
          g.add(lab);
        } else if (st.climb) {   // a climb or a drop: walk to the face, a vertical line up (or down) it, walk on
          const col = st.kind === "drop" ? 0x3f7bb5 : 0xb5731f, at = t => [st.x1 + (st.x2 - st.x1) * t, st.y1 + (st.y2 - st.y1) * t];
          const P = st.profile.map(([t, h]) => [...at(t), h + lift]);
          for (let i = 1; i < P.length; i++) {
            const [ax, ay, ah] = P[i - 1], [bx, by, bh] = P[i];
            if (Math.hypot(bx - ax, by - ay, bh - ah) > 1e-6) ribbon(g, ax, ay, ah, bx, by, bh, ah === bh ? 0.1 : 0.07, col);
          }
          const [fx, fy, fh] = st.kind === "drop" ? P[P.length - 2] : P[1];   // where it climbed from, or dropped to
          dot(g, fx, fy, fh, 0.12, col);
          const top = Math.max(...P.map(q => q[2]));
          const lab = cachedText(st.kind === "up" ? `▲${fmtIn(st.up)}″ = ${fmtIn(st.cost)}″`
            : st.salto ? `${T.mover.tramoSalta(st.down)} = ${fmtIn(st.cost)}″`
            : st.kind === "drop" ? `▼${fmtIn(st.climb)}″ (${fmtIn(st.down)}″) = ${fmtIn(st.cost)}″`
            : `▲${fmtIn(st.up)}″ ▼${fmtIn(st.down)}″ = ${fmtIn(st.cost)}″`,
            st.kind === "drop" ? "#24507a" : "#8a5414", "#fbf6ea", 0.75);
          lab.position.set(fx, top + 1.0, fy);
          g.add(lab);
        } else {
          ribbon(g, st.x1, st.y1, st.z1 + lift, st.x2, st.y2, st.z2 + lift, 0.12, hex);
          dot(g, st.x2, st.y2, st.z2 + lift, st.partial ? 0.13 : 0.09, st.partial ? 0xefe8d8 : hex);
        }
      }
    }
    const team = (TEAMCOL[d.op.team] || "#888888").replace("#", "0x");
    const gz = d.goalZ || 0;
    const ghost = new THREE.Mesh(geo(`ghost ${BR}`, () => new THREE.CylinderGeometry(BR, BR, 1.35, 24)), flatMat(parseInt(team, 16), 0.35));
    ghost.position.set(d.goal[0], gz + 0.675, d.goal[1]);
    g.add(ghost);
    const ring = new THREE.Mesh(torus(BR + 0.08, 0.05, 32), flatMat(d.valid && d.path ? 0xf5e9d8 : 0xcf4f37));
    ring.rotation.x = Math.PI / 2; ring.position.set(d.goal[0], gz + 0.06, d.goal[1]);
    g.add(ring);
    // the ghost's engagement range: lights up red, with a ring on every enemy inside it
    const foes = d.foes || [], hot = foes.length > 0, R = BR + CTRL;
    const er = new THREE.Mesh(geo(`range ${R}`, () => new THREE.RingGeometry(R - 0.035, R + 0.035, 96)), rangeMat(hot ? ENGAGE_HEX : 0xf5e9d8, hot ? 0.95 : 0.6));
    er.rotation.x = -Math.PI / 2; er.position.set(d.goal[0], gz + 0.035, d.goal[1]);
    g.add(er);
    if (hot) {
      engageRing(g, d.goal[0], d.goal[1], BR, gz);
      for (const f of foes) engageRing(g, f.x, f.y, opR(f), f.z);
    }
    const label = cachedText(d.path ? dragLabelText() : T.mover.bloqueado, d.valid && d.path ? "#f5e9d8" : "#ffb4a6", "rgba(20,17,14,0.82)", 0.8);
    label.position.set(d.goal[0], gz + 2.6, d.goal[1]);
    g.add(label);
    if (threat && d.path) threatGhost(g, threat.at, d.goal, BR, gz, threat.routes);
  }
  // the chosen target: its sight cone, and the terrain that gives it cover or obscures it
  if (state.sel && state.target && state.target.alive && state.lastShot) {
    const s = state.lastShot.sight;
    targetLines(g);
    for (const t of [s.coverBy, s.obscBy]) {
      if (!t) continue;
      const box = new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.2, 0.08, t.h + 0.2), flatMat(t === s.obscBy ? 0x8d5fa8 : 0xa06a10, 0.55));
      box.position.set(t.x + t.w / 2, 0.05, t.y + t.h / 2);
      g.add(box);
    }
  }
  setAnimating(animating);   // runs the loop while charge-path markers move
  requestRender();
}
function init3D() {
  const box = document.getElementById("board3d");
  const nivel = calidadActual();   // calidad.js: the rest of it is applied by aplicarCalidad, below
  const renderer = new THREE.WebGLRenderer({antialias: nivel.antialias});
  renderer.outputEncoding = THREE.sRGBEncoding;           // textures are sRGB, as in TTS
  renderer.shadowMap.enabled = nivel.sombras !== "no";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;                   // redrawn on requestRender(true)
  renderer.localClippingEnabled = true;                    // models.js trims the guide planes
  box.appendChild(renderer.domElement);
  // a click (not an orbit drag) on the table places a pending Ops-panel marker
  let down = null;
  renderer.domElement.addEventListener("pointerdown", ev => { down = [ev.clientX, ev.clientY]; });
  renderer.domElement.addEventListener("pointerup", ev => {
    const deploy = despliegueActivo();
    if ((state.mode !== "marker" && !deploy) || !down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) return;
    const p = groundPick(ev);
    if (!(p && p[0] >= 0 && p[1] >= 0 && p[0] <= BW && p[1] <= BH)) return;
    if (state.mode === "marker") placeMarkerAt(p[0], p[1]);
    else colocarEn(p[0], p[1]);   // despliegue: tocar la zona de descenso coloca al agente elegido (igual que en el mapa 2D)
  });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x22302f);          // el tono de la HUD, algo más claro que el canto negro de la mesa
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x3a332a, 0.55));
  scene.add(new THREE.AmbientLight(0xfff4e4, 0.25));
  const sun = new THREE.DirectionalLight(0xffffff, 0.95);
  sun.position.set(-14 + 15, 26, -10 + 11); // the 2D north-west sun, over the table centre
  sun.target.position.set(15, 0, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);   // 4096 at sombras 'viva' (aplicarCalidad)
  Object.assign(sun.shadow.camera, {left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80});
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun); scene.add(sun.target);
  // near plane at 1": the camera never gets closer than 6", and a far-out near plane keeps
  // depth precision for surfaces that lie on the mat (no flicker when orbiting)
  const camera = new THREE.PerspectiveCamera(48, 1, 1, 400);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 6; controls.maxDistance = 90;
  controls.addEventListener("change", () => requestRender());
  controls.addEventListener("start", () => { encuadrada = false; });
  const terrainGroup = new THREE.Group(), opsGroup = new THREE.Group(), overlayGroup = new THREE.Group();
  scene.add(terrainGroup); scene.add(opsGroup); scene.add(overlayGroup);
  three = {renderer, scene, camera, controls, terrainGroup, opsGroup, overlayGroup, box, sun, raycaster: new THREE.Raycaster()};
  // Grab a token to move it (capture phase, so OrbitControls never sees that press);
  // anywhere else orbits as usual.
  box.addEventListener("pointerdown", ev => {
    if (!ev.isPrimary || ev.button !== 0) return;
    const op = tokenAt(ev);
    if (op && armDrag(op, ev, true)) { controls.enabled = false; ev.preventDefault(); return; }
    // en modo Apuntar no se arrastra: un toque sobre un agente lo marca como blanco (en el mapa 2D
    // lo hace el clic; aquí no hay clic sobre las fichas, así que se detecta el toque)
    // con el dedo tampoco se arrastra (input.js, armDrag): un toque en una ficha la elige y un toque en la mesa es el destino del movimiento
    const dedo = ev.pointerType === "touch";
    tapFicha = op && (state.mode === "target" || dedo) ? { id: op.id, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, t: performance.now(), dedo }
             : !op && dedo ? { suelo: true, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, t: performance.now(), dedo } : null;
  }, true);
  let tapFicha = null;
  window.addEventListener("pointerup", ev => {
    const t = tapFicha;
    tapFicha = null;
    if (!t || ev.pointerId !== t.pid || (state.mode !== "target" && !t.dedo)) return;
    if (Math.hypot(ev.clientX - t.x, ev.clientY - t.y) > 10 || performance.now() - t.t > 700) return;   // fue un giro de cámara, no un toque
    if (t.suelo) { const p = view3D && three && groundPick(ev); if (p) tocarDestino(p[0], p[1], p[2]); return; }
    if (t.dedo) omitirRecolocar(t.id);   // movimiento libre pendiente: tocar otro agente lo omite
    clickOp(t.id);
  });
  window.addEventListener("pointercancel", () => { tapFicha = null; });
  // On touch, OrbitControls (r128) works from touch events, not pointer events. While a token
  // is being dragged, keep those touches from it, and from the page (no scroll or zoom).
  for (const type of ["touchstart", "touchmove"]) box.addEventListener(type, ev => {
    if (state.drag && state.drag.from3d) { ev.stopPropagation(); if (ev.cancelable) ev.preventDefault(); }
  }, {capture: true, passive: false});
  // right-click a model for its menu, unless the right button was dragging to pan
  // The contextmenu event can fire right at button-down (Mac, Linux), before any drag, so
  // movement is tracked until release: a drag past 5px closes a menu already opened. The state
  // lasts until the next press, so it holds whichever order contextmenu and the drag come in.
  let rdown = null;
  box.addEventListener("pointerdown", ev => { rdown = ev.button === 2 ? {x: ev.clientX, y: ev.clientY, panned: false} : null; }, true);
  window.addEventListener("pointermove", ev => {
    if (!rdown || rdown.panned || !(ev.buttons & 2)) return;
    if (Math.hypot(ev.clientX - rdown.x, ev.clientY - rdown.y) > 5) { rdown.panned = true; closeOpMenu(); }
  });
  box.addEventListener("contextmenu", ev => {
    const panned = rdown && rdown.panned;
    const op = panned ? null : tokenAt(ev);
    if (op) { ev.preventDefault(); opMenuAt(op, ev); }
  });
  window.addEventListener("pointerup", () => { controls.enabled = true; });
  window.addEventListener("pointercancel", () => { controls.enabled = true; });
  alReiniciarGestos(() => { controls.enabled = true; });   // la página perdió el foco con un dedo apoyado
  box.addEventListener("pointermove", ev => {
    if (!state.drag) renderer.domElement.style.cursor = tokenAt(ev) ? "grab" : "";
  });
  panKeys();
  aplicarCalidad();   // pixel density and shadows (and sizes the canvas)
  window.addEventListener("resize", resize3D);
  setRedraw(() => requestRender(true));   // models and textures arriving (cut-outs shape shadows too)
}
// WASD slides the camera and its target over the table, along the ground, relative to where
// the camera faces. Speed grows with zoom distance and the Options pan speed; the target
// stays over the board.
const PAN_KEYS = {KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0]};
function panKeys() {
  const held = new Set();
  let last = 0;
  const typing = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  const step = t => {
    if (!held.size || !view3D) { held.clear(); last = 0; return; }
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    const {camera, controls} = three;
    const fwd = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0);   // top-down
    fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    let f = 0, r = 0;
    for (const k of held) { f += PAN_KEYS[k][1]; r += PAN_KEYS[k][0]; }
    const move = fwd.multiplyScalar(f).add(right.multiplyScalar(r));
    if (move.lengthSq()) {
      move.normalize().multiplyScalar(camera.position.distanceTo(controls.target) * 0.6 * options.panSpeed * dt);
      const tx = Math.max(0, Math.min(BW, controls.target.x + move.x)) - controls.target.x;
      const tz = Math.max(0, Math.min(BH, controls.target.z + move.z)) - controls.target.z;
      controls.target.x += tx; controls.target.z += tz;
      camera.position.x += tx; camera.position.z += tz;
      controls.update();
    }
    requestAnimationFrame(step);
  };
  document.addEventListener("keydown", ev => {
    if (!PAN_KEYS[ev.code] || !view3D || ev.ctrlKey || ev.metaKey || ev.altKey || typing(ev.target) || document.querySelector("dialog[open]")) return;
    ev.preventDefault();
    if (!held.size) requestAnimationFrame(step);
    held.add(ev.code);
  });
  document.addEventListener("keyup", ev => held.delete(ev.code));
  window.addEventListener("blur", () => held.clear());
}
function resize3D() {
  if (!three) return;
  // el tablero ocupa la pantalla: la mesa 3D toma el alto de su caja (sin caja aún, la proporción de la mesa)
  const w = three.box.clientWidth || 800, h = three.box.clientHeight || Math.round(w * BH / BW);
  three.renderer.setSize(w, h);
  three.camera.aspect = w / h;
  three.camera.fov = 42;
  three.camera.updateProjectionMatrix();
  if (encuadrada || (deLado !== null && deLado !== dePie())) encuadrar();   // si el jugador la movió, se respeta, salvo al girar el teléfono
  requestRender();
}
const MAT3D = {};
function mat3d(key, opts) { return MAT3D[key] || (MAT3D[key] = new THREE.MeshStandardMaterial({...opts, color: lin(opts.color)})); }
let sceneGen = 0;
export function build3DScene() {
  if (!three) return;
  const g = three.terrainGroup;
  while (g.children.length) g.remove(g.children[0]);
  const gen = ++sceneGen;
  shadowKey = null;   // new terrain: the baked shadows must be redrawn
  requestRender(true);
  // The exact TTS models (mat, terrain, rubble, objectives, guides) when the model pack is
  // available; otherwise our own board with decimated scans or extruded footprints.
  if (hasModels(MAP)) {
    addModels(g, MAP, three.renderer, BW, BH, () => gen === sceneGen);
    if (MAP.ground3d) {   // the mat of some maps doesn't reach every edge of the play area: dark floor under it
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), mat3d("floor3d", {color: 0x20242b, roughness: 1}));
      floor.rotation.x = -Math.PI / 2; floor.position.set(BW / 2, -1.5, BH / 2);
      floor.receiveShadow = true;
      g.add(floor);
    }
    for (const dz of DROPZONES) {   // a light tint over the mat's own deployment art
      const zone = new THREE.Mesh(new THREE.PlaneGeometry(dz.w, dz.h),
        new THREE.MeshBasicMaterial({color: lin(dz.team === 0 ? 0xe0672f : 0x5b93a6), transparent: true, opacity: 0.08, depthWrite: false}));
      zone.rotation.x = -Math.PI / 2;
      zone.position.set(dz.x + dz.w/2, 0.015, dz.y + dz.h/2);
      g.add(zone);
    }
    finishScene();
    return;
  }
  // board, grid, drop zones, centreline
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), mat3d("ground", {color: 0xe9e1d1, roughness: 1}));
  ground.rotation.x = -Math.PI / 2; ground.position.set(BW/2, 0, BH/2);
  ground.receiveShadow = true;
  g.add(ground);
  const gridPts = [];
  for (let i = 1; i < BW; i++) gridPts.push(i, 0.01, 0, i, 0.01, BH);
  for (let j = 1; j < BH; j++) gridPts.push(0, 0.01, j, BW, 0.01, j);
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(gridPts), 3));
  g.add(new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({color: 0xd8cdb8, transparent: true, opacity: 0.55})));
  for (const dz of DROPZONES) {
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(dz.w, dz.h),
      new THREE.MeshBasicMaterial({color: lin(dz.team === 0 ? 0xe0672f : 0x5b93a6), transparent: true, opacity: 0.13}));
    zone.rotation.x = -Math.PI / 2;
    zone.position.set(dz.x + dz.w/2, 0.02, dz.y + dz.h/2);
    g.add(zone);
  }
  // objectives: drawn with the operatives (marcasMision3D), so a carried one follows its carrier
  // terrain: scanned meshes where we can, extruded rects elsewhere. Pieces are stored
  // in board coords with angle a; raw OBJ vertices rotated by a about y is exactly the
  // TTS placement (the OBJ X-flip and the z-flip cancel into a rotation) — no mirror.
  const meshMode = !!(meshPack && MAP.pieces && MAP.pieces.length);
  if (meshMode) {
    const stone = mat3d("stone", {color: 0x8e8577, roughness: 1, flatShading: true});
    for (const p of MAP.pieces) {
      const geo = pieceGeometry(p.k);
      if (!geo) continue;
      const m = new THREE.Mesh(geo, stone);
      m.scale.set(p.s, p.s, p.sz || p.s);
      m.rotation.y = p.a * Math.PI / 180;
      m.position.set(p.x, 0, p.y);
      g.add(m);
    }
  }
  const KC = {wall: 0x3a3833, heavy: 0x41584a, light: 0x7d9c81};
  for (const t of TERRAIN) {
    if (t.acc) {   // puerta (terreno accesible): una marca ámbar sobre el modelo, o la caja si no hay modelo
      const dz = Math.max(0.5, t.z || 1), conMalla = meshMode && t.m, e = conMalla ? 0.03 : 0;
      const marca = new THREE.Mesh(new THREE.BoxGeometry(t.w + e, dz + e, t.h + e),
        mat3d(conMalla ? "kpuertaM" : "kpuerta", {color: 0xe0a43a, roughness: 1, transparent: conMalla, opacity: conMalla ? 0.5 : 1}));
      marca.position.set(t.x + t.w/2, dz/2, t.y + t.h/2);
      g.add(marca);
      continue;
    }
    if (meshMode && t.m) continue; // the scanned mesh already shows this
    const zH = Math.max(0.5, t.z || 1);
    const box = new THREE.Mesh(new THREE.BoxGeometry(t.w, zH, t.h),
      mat3d("k" + t.kind, {color: KC[t.kind] || 0x555, roughness: 1}));
    box.position.set(t.x + t.w/2, zH/2, t.y + t.h/2);
    g.add(box);
  }
  for (const d of DECOR) {        // fire steps: low platforms
    if (meshMode && d.m) continue;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(d.w, 0.4, d.h),
      mat3d("step", {color: 0xd9b765, roughness: 1}));
    slab.position.set(d.x + d.w/2, 0.2, d.y + d.h/2);
    g.add(slab);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  finishScene();
}
function finishScene() {
  encuadrada = true; vistaCenital = false;
  resize3D();                   // también encuadra la mesa
  sync3DOps();
}
// operative bodies: one material per colour and state (the cylinder is only a pick target
// under a miniature, so that one draws nothing)
const bodyMats = {};
function bodyMat(hex, ready, hidden) {
  const k = `${hex}|${ready}|${hidden}`;
  if (!bodyMats[k]) {
    bodyMats[k] = new THREE.MeshStandardMaterial({color: lin(hex), roughness: 0.9, transparent: !ready, opacity: ready ? 1 : 0.6});
    bodyMats[k].visible = !hidden;
    bodyMats[k].userData.shared = true;
  }
  return bodyMats[k];
}
const rangeMats = {};
function rangeMat(hex, opacity) {
  const k = hex + "/" + opacity;
  if (!rangeMats[k]) {
    rangeMats[k] = new THREE.MeshBasicMaterial({color: lin(hex), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide});
    rangeMats[k].userData.shared = true;
  }
  return rangeMats[k];
}
// Los objetivos y la misión en la mesa 3D, como en el mapa 2D (board.js, marcasObjetivo de src/ui/misiones.js): el disco
// del objetivo (con los modelos de TTS, solo si se movió: Células de energía), un aro del color de quien lo controla, el
// aro dorado si está transmitiendo, las chapitas (asegurado, saqueado, orbe, datos, inerte…), los marcadores de misión
// sueltos y la guía de territorio de tu táctica. Todo con geometrías y materiales compartidos: nada que liberar.
const teamHex = s => parseInt(TEAMCOL[s].slice(1), 16);
const colMarca = f => f === "bando0" ? TEAMCOL[0] : f === "bando1" ? TEAMCOL[1] : f;
function senales3D(g) {      // lo que señala la campaña, igual que en el mapa 2D
  for (const s of senales()) {
    const hex = parseInt(TONO_SENAL[s.tono][0].slice(1), 16), op = s.tono === "nada" ? 0.5 : 0.95, c = s.circulo, r = s.rect;
    if (c) { const a = new THREE.Mesh(torus(c[2], 0.11, 40), flatMat(hex, op)); a.rotation.x = Math.PI / 2; a.position.set(c[0], 0.14, c[1]); g.add(a); }
    else { const [x, y, w, h] = r, q = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; q.forEach((p, i) => { const n = q[(i + 1) % 4]; ribbon(g, p[0], p[1], 0.1, n[0], n[1], 0.1, 0.16, hex, op); }); }
    if (!s.texto) continue;
    const t = cachedText(s.texto, s.tono === "hacer" ? "#1a1004" : "#ffffff", { hacer: "#ffd15c", meta: "#a81e10", tuyo: "#12672f", nada: "#3a4444" }[s.tono], 1);
    t.position.set(c ? c[0] : r[0] + r[2] / 2, 2.4, c ? c[1] : r[1] + r[3] / 2); g.add(t);
  }
}
function marcasMision3D(g) {
  const base = (MAP && MAP.objectives) || [], propios = !hasModels(MAP);
  for (const o of OBJECTIVES) {
    const orig = base.find(b => b.id === o.id);
    if (propios || !orig || Math.hypot(orig.x - o.x, orig.y - o.y) > 0.05) {
      const mt = mat3d("obj", {color: 0xcbbfa4, roughness: 1});
      mt.userData.shared = true;
      const d = new THREE.Mesh(geo(`obj ${OBJ_R}`, () => new THREE.CylinderGeometry(OBJ_R, OBJ_R, 0.08, 28)), mt);
      d.position.set(o.x, 0.04, o.y); d.receiveShadow = true;
      g.add(d);
    }
    const cd = controlDe(o, OPS), owner = cd.controla === 0 || cd.controla === 1 ? cd.controla : -1;
    const aro = new THREE.Mesh(torus(OBJ_R + 0.2, owner === -1 ? 0.035 : 0.07, 40), flatMat(owner === -1 ? 0x8a7c60 : teamHex(owner), owner === -1 ? 0.6 : 0.95));
    aro.rotation.x = Math.PI / 2; aro.position.set(o.x, 0.1, o.y);
    g.add(aro);
    const mk = marcasObjetivo.de(o.id);
    if (!mk) continue;
    if (mk.transmite) {
      const t = new THREE.Mesh(torus(OBJ_R + 0.55, 0.08, 40), flatMat(0xe2b23c, 0.9));
      t.rotation.x = Math.PI / 2; t.position.set(o.x, 0.16, o.y);
      g.add(t);
    }
    const ch = mk.chapas || [];
    ch.forEach((c, k) => {
      const s = cachedText(c.glifo, c.color || "#14110e", colMarca(c.fill), 0.95);
      s.position.set(o.x + (k - (ch.length - 1) / 2) * 1.1, 1.3, o.y);
      g.add(s);
    });
  }
  for (const k of marcasObjetivo.sueltos()) {   // estandarte, Inteligencia, Recuperación en la mesa: un rombo con su glifo
    const r = new THREE.Mesh(geo("rombo", () => new THREE.OctahedronGeometry(1, 0)), flatMat(parseInt(colMarca(k.fill).slice(1), 16), 0.95));
    r.scale.set(0.32, 0.42, 0.32); r.position.set(k.x, 0.45, k.y);
    g.add(r);
    const s = cachedText(k.glifo, k.color || "#14110e", colMarca(k.fill), 0.75);
    s.position.set(k.x, 1.15, k.y);
    g.add(s);
  }
  const gu = marcasObjetivo.guias();   // tu táctica: el territorio rival y la línea de los flancos
  if (gu) {
    const z = gu.zona, hex = teamHex(gu.bando);
    const p = new THREE.Mesh(geo("trailbox", () => new THREE.PlaneGeometry(1, 1)), flatMat(hex, 0.08));
    p.scale.set(z.w, z.h, 1); p.rotation.x = -Math.PI / 2; p.position.set(z.x + z.w / 2, 0.022, z.y + z.h / 2);
    g.add(p);
    if (gu.linea) ribbon(g, gu.linea[0], gu.linea[1], 0.05, gu.linea[2], gu.linea[3], 0.05, 0.08, hex, 0.8);
  }
}
// lo que lleva cada agente (marcadores cargados): id del agente -> [{ i, glifo, fill, color }]
function cargadosPorAgente() {
  const out = {};
  for (const k of marcasObjetivo.cargados()) (out[k.lleva] = out[k.lleva] || []).push(k);
  return out;
}
// The operatives are redrawn from scratch on every render, but out of shared geometries,
// materials and per-operative miniature clones: a redraw makes plain objects, no GPU work.
export function sync3DOps() {
  if (!three) return;
  const g = three.opsGroup;
  clearGroup(g);
  for (const m of tray.marcadores || []) {     // fichas del panel de operaciones: discos planos sobre la mesa
    const t = m.tipo === "ficha" && m.datos && Number.isInteger(m.datos.k) ? TTS_OPS.tokens[m.datos.k] : null;
    if (!t) continue;
    const disc = new THREE.Mesh(geo("marker", () => new THREE.CylinderGeometry(MARKER_R, MARKER_R, 0.06, 32)), markerMat(t.img));
    disc.position.set(m.x, 0.04, m.y);
    g.add(disc);
  }
  for (const [a, b] of engagements()) {   // engaged pairs: a red ring round both and a line between
    ribbon(g, a.x, a.y, (a.z || 0) + 0.1, b.x, b.y, (b.z || 0) + 0.1, 0.07, ENGAGE_HEX);
    engageRing(g, a.x, a.y, opR(a), a.z); engageRing(g, b.x, b.y, opR(b), b.z);
  }
  marcasMision3D(g);
  senales3D(g);
  const lleva = cargadosPorAgente();
  const animOn = animacionMiniaturas(), elegidoOp = op => !!(state.sel && state.sel.id === op.id);
  let anim = false, idle = false, clave = "";   // clave: where everything that casts a shadow stands
  for (const op of OPS) {
    if (!op.alive || op.bajoTierra) continue;
    const og = new THREE.Group();     // everything of this operative's, lifted onto the floor it stands on
    og.position.y = op.z || 0; og.userData.lift = true; og.userData.ficha = op.id;
    const des = desfase.get(op.id);      // va de camino (mover3D)
    if (des) { og.position.x = des[0]; og.position.z = des[1]; }
    g.add(og);
    const moved = op.used.some(u => u === "reposition" || u === "dash" || u === "charge");
    const colHex = parseInt((moved || !op.ready ? TEAMGREY : TEAMCOL)[op.team].replace("#", "0x"), 16);
    // the side's miniature, when it has picked a team: the cylinder stays as the pick target,
    // and a ring in the team colour (grey once spent) marks whose it is
    const mini = unitObject(op, three.renderer), BR = opR(op);
    const body = new THREE.Mesh(geo(`body ${BR}`, () => new THREE.CylinderGeometry(BR, BR, 1.35, 20)),
      bodyMat(colHex, op.ready, !!mini));
    body.position.set(op.x, 0.675, op.y);
    body.castShadow = !mini;
    body.userData.oid = op.id;        // picked by tokenAt()
    og.add(body);
    if (mini) {
      og.add(mini);
      const respira = animOn && elegidoOp(op) && !!mini.userData.idleOn;   // idle.js: only the selected one moves
      if (mini.userData.idleOn) mini.userData.idleOn.value = respira ? 1 : 0;
      idle = idle || respira;
    }
    clave += `${op.id}@${op.z || 0}:${Array.from(mini ? mini.matrix.elements : [op.x, op.y], v => v.toFixed(3)).join()};`;
    if (mini && classicBand()) {
      const band = new THREE.Mesh(torus(BR + 0.06, 0.05, 32), flatMat(colHex));
      band.rotation.x = Math.PI / 2; band.position.set(op.x, 0.04, op.y);
      og.add(band);
    }
    // the base ring: thin and see-through, out to control range and cut off by terrain;
    // active (selected, or mid-activation) operatives get the picked active style in full colour
    // (only the selected one's moves, with the miniatures' animation on: a quiet table draws nothing)
    const elegido = elegidoOp(op);
    const active = op.ready && (elegido || op.used.length > 0);
    const vivo = animOn && elegido && animates(op.ready, active);
    const ring = op.z ? null : baseRing(op, BR, lin(active ? parseInt(TEAMCOL[op.team].slice(1), 16) : colHex), op.ready, active, vivo);
    if (ring) { og.add(ring); anim = anim || vivo; }
    else if (op.z) {                  // up on a floor, the table-clipped ring doesn't apply: a plain band
      const band = new THREE.Mesh(torus(BR + 0.06, 0.05, 32), flatMat(colHex));
      band.rotation.x = Math.PI / 2; band.position.set(op.x, 0.04, op.y);
      og.add(band);
    }
    if (RULES.orders && !esquemaTelefono() && op.order === "engage") {
      const ring = new THREE.Mesh(torus(BR + 0.18, 0.07, 28), flatMat(0xff8c2e));
      ring.rotation.x = Math.PI / 2; ring.position.set(op.x, 0.08, op.y);
      og.add(ring);
    }
    if (RULES.orders && esquemaTelefono()) {               // teléfono: la orden, en su propio color: naranja = trabarse, azul = ocultarse (aparte del bando)
      const oc = ORDEN_COL[op.order === "engage" ? "engage" : "conceal"];
      const ring = new THREE.Mesh(torus(BR + 0.18, 0.07, 28), flatMat(oc.hex));
      ring.rotation.x = Math.PI / 2; ring.position.set(op.x, 0.08, op.y);
      ring.userData.orden = op.order === "engage" ? "engage" : "conceal";
      og.add(ring);
      const chapa = cachedText(op.order === "engage" ? "✸" : "◒", "#ffffff", oc.c, 0.62);
      chapa.position.set(op.x + BR * 0.9, 1.95, op.y - BR * 0.5);
      chapa.userData.orden = ring.userData.orden;
      og.add(chapa);
    }
    if (state.sel && state.sel.id === op.id) {
      // range rings, measured from the base edge as the rules do (as on the 2D map):
      // control range (shaded disc, white ring) and 2″ (red), each labelled
      const disc = new THREE.Mesh(geo(`disc ${BR + CTRL}`, () => new THREE.CircleGeometry(BR + CTRL, 96)), rangeMat(parseInt(TEAMCOL[op.team].slice(1), 16), 0.16));
      disc.rotation.x = -Math.PI / 2; disc.position.set(op.x, 0.02, op.y);
      og.add(disc);
      for (const [r, col] of rangeRings()) {
        const R = BR + r, hex = parseInt(col.slice(1), 16);
        // over the sight shade, with a dark edge so the white ring reads on pale ground too
        for (const [w, c, o, h] of [[0.09, 0x14110e, 0.55, 0.045], [0.045, hex, 1, 0.05]]) {
          const ring = new THREE.Mesh(geo(`range ${R} ${w}`, () => new THREE.RingGeometry(R - w, R + w, 128)), rangeMat(c, o));
          ring.rotation.x = -Math.PI / 2; ring.position.set(op.x, h, op.y); ring.renderOrder = 3;
          og.add(ring);
        }
        const tag = cachedText(fmtIn(r) + "″", col, "rgba(20,17,14,0.78)", 0.42);
        tag.position.set(op.x, 0.25, op.y - R);
        og.add(tag);
      }
    }
    const label = opLabelSprite((!esquemaTelefono() || esAliado(op.team) ? "" : "◆ ") + op.id);   // enemigo: rombo delante (no depende del color)
    label.position.set(op.x, 2.1, op.y);
    og.add(label);
    const wl = woundSprite(op);       // "12/15" over every model, as TTS wound counters show
    wl.position.set(op.x, 1.62, op.y);
    og.add(wl);
    marcasAgente.flatMap(f => f(op)).forEach((m, i) => {   // estados que ponen otras reglas (Mandrágoras): en fila sobre su nombre
      const s = cachedText(m.glifo, m.color, m.fill, 0.62);
      s.position.set(op.x - 0.75 + i * 0.62, 2.75, op.y);
      og.add(s);
    });
    for (const k of lleva[op.id] || []) {   // marcadores que lleva: una chapita sobre su nombre, como en el mapa 2D
      const s = cachedText(k.glifo, k.color || "#14110e", colMarca(k.fill), 0.85);
      s.position.set(op.x, 2.9 + k.i * 0.9, op.y);
      og.add(s);
    }
  }
  setAnimating(anim, idle);
  // the shadows: redrawn on every change ('viva'), or baked and redrawn only when something
  // that casts one moved ('horneada'; the terrain and models arriving redraw them on their own)
  const sombras = calidadActual().sombras, cambio = clave !== shadowKey;
  shadowKey = clave;
  requestRender(sombras === "viva" || (sombras === "horneada" && cambio));
}
// Un agente que ya está en su destino recorre su ruta (animar.js): su grupo va desplazado y se acerca a cero. pts: los puntos en
// pulgadas; tramos: la distancia hasta cada uno. Pide cuadros solo mientras dura y sobrevive a un redibujado (desfase).
const desfase = new Map();
export function mover3D(id, pts, tramos, ms) {
  if (!three) return;
  const fin = pts[pts.length - 1], largo = tramos[tramos.length - 1], t0 = performance.now(), va = [pts[0][0] - fin[0], pts[0][1] - fin[1]];
  desfase.set(id, va);
  const step = now => {
    if (desfase.get(id) !== va) return;              // empezó otro movimiento suyo
    const t = Math.min(1, Math.max(0, (now - t0) / ms)), d = largo * (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
    let i = 1;
    while (i < pts.length - 1 && tramos[i] < d) i++;
    const f = Math.min(1, (d - tramos[i - 1]) / (tramos[i] - tramos[i - 1] || 1));
    va[0] = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f - fin[0]; va[1] = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f - fin[1];
    if (t >= 1 || !view3D) { va[0] = va[1] = 0; desfase.delete(id); }
    const og = three.opsGroup.children.find(g => g.userData.ficha === id);
    if (og) { og.position.x = va[0]; og.position.z = va[1]; }
    requestRender();
    if (desfase.has(id)) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// "Where is it?": a glow that rises round an operative, breathes a few times and fades,
// with two rings rippling out along the table one after the other (picked from the board
// overlay); about two seconds in all.
let beamFade = null;
export function flashOp3D(op) {
  if (!three || !view3D) return;
  if (!beamFade) {           // brightest at the foot, gone by the top (alphaMap reads green)
    const c = document.createElement("canvas"); c.width = 1; c.height = 64;
    const x = c.getContext("2d"), gr = x.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, "#000"); gr.addColorStop(0.5, "#262626"); gr.addColorStop(1, "#d0d0d0");
    x.fillStyle = gr; x.fillRect(0, 0, 1, 64);
    beamFade = new THREE.CanvasTexture(c);
  }
  const BR = opR(op), col = lin(parseInt(TEAMCOL_LT[op.team].slice(1), 16)), H = 6.5;
  const glowMat = new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: 0, alphaMap: beamFade,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide});
  const g = new THREE.Group();
  g.position.set(op.x, op.z || 0, op.y);
  const glow = new THREE.Mesh(geo("beam outer", () => new THREE.CylinderGeometry(1, 1, 1, 32, 1, true)), glowMat);
  g.add(glow);
  const rings = [0, 0.28].map(delay => {
    const mat = new THREE.MeshBasicMaterial({color: col, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
    const ring = new THREE.Mesh(geo("beam ring", () => new THREE.RingGeometry(0.9, 1, 64)), mat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
    g.add(ring);
    return {ring, mat, delay};
  });
  three.scene.add(g);
  const t0 = performance.now(), T = 2100;
  const step = now => {
    const t = Math.min(1, (now - t0) / T);
    const rise = 1 - Math.pow(1 - Math.min(1, t / 0.3), 3);            // shoots up, then settles
    const breathe = 0.8 + 0.2 * Math.cos(t * Math.PI * 6);              // three gentle pulses
    const R = BR + 0.35 + 0.08 * Math.sin(t * Math.PI * 6);
    glow.scale.set(R, H * rise, R); glow.position.y = H * rise / 2;
    glowMat.opacity = 0.5 * Math.sin(Math.PI * t) * breathe;
    for (const k of rings) {
      const u = Math.min(1, Math.max(0, (t - k.delay) / 0.65)), r = BR + 0.3 + u * 2.4;
      k.ring.scale.set(r, r, 1); k.mat.opacity = 0.7 * Math.sin(Math.PI * u);
    }
    requestRender();
    if (t < 1 && three) return requestAnimationFrame(step);
    three.scene.remove(g); glowMat.dispose(); rings.forEach(k => k.mat.dispose());
    requestRender();
  };
  requestAnimationFrame(step);
}
// The TTS models aren't on this server (third-party assets): say so instead of silently
// showing block terrain, and offer to load them from Steam.
const NOTE3D = esTactil ? T.vista.nota3dToque : T.vista.nota3d;
function showModels(note) {
  const btn = document.getElementById("loadtts");
  btn.style.display = "none";
  progress.onChange = () => {
    const pct = progress.total ? Math.min(100, Math.round(100 * progress.loaded / progress.total)) : 100;
    if (pct < 100) note.textContent = T.vista.cargando(pct, (progress.total / 1e6).toFixed(0));
    else if (progress.failed) {
      // say so (blocks and cylinders stand in) rather than leave a bare table; the console has the cause
      note.textContent = T.vista.falloDescarga(progress.failed);
      btn.textContent = T.vista.reintentar; btn.style.display = "";
    } else note.textContent = NOTE3D;
  };
  build3DScene(); progress.onChange();
}
export function setView(to3d) {
  view3D = to3d;
  document.getElementById("board").style.display = to3d ? "none" : "block";
  document.getElementById("board3d").style.display = to3d ? "block" : "none";
  document.getElementById("view2d").classList.toggle("active", !to3d);
  document.getElementById("view3d").classList.toggle("active", to3d);
  document.getElementById("view3dtop").style.display = to3d ? "" : "none";
  document.getElementById("ringpick").style.display = to3d ? "" : "none";
  const note = document.getElementById("v3dnote");
  if (to3d) {
    if (!window.THREE || !THREE.OrbitControls) { note.textContent = T.vista.sin3d; setView(false); return; }
    if (!three) init3D();
    build3DScene();
    setAnimating(animating);   // what was moving when the 2D map took over moves again
    sync3DOverlay();   // los marcadores de la mesa (nodos, humo...) colocados mientras se veía el mapa 2D
    // the exact models when the pack is there (else the decimated scans), with progress
    // (or from Steam, when this viewer chose that before)
    ensureManifest().then(m => {
      if (!m && steamRemembered()) m = useSteamSource();
      if (m && view3D) showModels(note);
      else if (!m) {
        ensureMeshPack();
        // solo lo del mapa en pantalla, y lo que ya está en la caché del navegador no se vuelve a bajar:
        // si ya está todo, se carga solo; si no, el botón dice cuánto falta
        faltaDelMapa(MAP).then(falta => {
          if (!view3D) return;
          if (falta === 0) { useSteamSource(); showModels(note); return; }
          note.textContent = T.vista.sinModelos(Math.max(1, Math.round(falta / 1e6)));
          Object.assign(document.getElementById("loadtts"), { textContent: T.vista.descargarSteamMb(Math.max(1, Math.round(falta / 1e6))) }).style.display = "";
        });
      }
    });
    setBoardPicker(groundPick);
    note.textContent = NOTE3D;
  } else { setBoardPicker(null); note.textContent = ""; document.getElementById("loadtts").style.display = "none"; }
}

// Wiring: event listeners and button handlers (called once from main.js).
export function wireViewToggle() {
  enUso3D.es = () => !!three;
  onMinisChange(() => { if (view3D) sync3DOps(); });   // a team picked, or a model finished loading
  // the cached canvas labels may have been painted before the web fonts arrived: repaint
  if (document.fonts) document.fonts.addEventListener("loadingdone", () => {
    const old = [...Object.values(labelMats), ...Object.values(woundMats), ...Object.values(shotTagMat).map(s => s.material),
      ...[...textCache.values()].map(s => s.material)];
    for (const c of [labelMats, woundMats, shotTagMat]) for (const k in c) delete c[k];
    textCache.clear();
    if (three) { sync3DOps(); sync3DOverlay(); }
    for (const m of old) { m.map.dispose(); m.dispose(); }
  });
  document.getElementById("view2d").onclick = () => setView(false);
  document.getElementById("view3d").onclick = () => setView(true);
  document.getElementById("loadtts").onclick = () => { retryFailed(); useSteamSource(); showModels(document.getElementById("v3dnote")); };
  // base ring styles to try: ready operatives / the active one
  for (const [id, k, list] of [["ringready", "ready", READY_STYLES], ["ringactive", "active", ACTIVE_STYLES]]) {
    const sel = document.getElementById(id);
    sel.innerHTML = list.map(([v, label]) => `<option value="${v}"${ringStyle[k] === v ? " selected" : ""}>${label}</option>`).join("");
    sel.onchange = () => { setRingStyle(k, sel.value); if (three) sync3DOps(); };
  }
  let top = false;
  document.getElementById("view3dtop").onclick = ev => {
    top = !top; topDown(top);
    ev.currentTarget.classList.toggle("active", top);
  };
}
