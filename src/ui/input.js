/**
 * Pointer input: drag-to-move planner, clicks, targeting and order toggles. The 2D
 * board and the 3D table share it: each view turns pointer positions into board
 * inches (setBoardPicker) and hands token presses to armDrag / clickOp.
 */
import { enControl, estorba } from '../engine/control.js';
import { state } from '../state.js';
import { CTRL, S } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { Z_PUERTA, climbDown, climbUp, escaladaExcede, chopIncrements, clampPath, nearestFree, opLayer, placeBlocked, planRoute, useBase } from '../engine/movement.js';
import { COSTE_ACCESIBLE, C_WALL, G, GRES, LEVELS, floorAt, layerZ, onLayer, ptFree } from '../engine/grid.js';
import { foesNear } from '../engine/engage.js';
import { BH, BW, MAP, OPS } from '../engine/world.js';
import { RULES, fmtIn, moveSpec } from '../rules/index.js';
import { renderAll, renderOverlay } from './board.js';
import { animarMovimiento } from './animar.js';
import { vibrar } from './tacto.js';
import { HINT0, aviso, hint, logLine, svg } from './dom.js';
import { nombreTerreno, pulg, T } from '../i18n/es.js';
import { lienzo } from './dom.js';
import { colocarEn, despliegueActivo, objetoEn } from './despliegue.js';
import { porQueNoActua } from './turno.js';
import { esDeLaIA } from './control.js';
import { cancelarToque, pasarPorMatriz, repulsionPara } from './canoptico.js';
import { cancelMode, defaultMoveType, refreshSight, registrarMovimiento, snapshot } from './panels.js';
import { mayControl } from '../net/sync.js';
import { cancelMarker, placeMarkerAt } from './ops.js';
import { openOpMenu } from './opmenu.js';
import { effMove } from '../engine/dice.js';
import { tieneEfecto } from '../data/teams/index.js';
import { alMover, cargarOculto, cortesMovimiento, costeAccion, puede, vetosRetroceder } from '../game/acciones.js';
import { motivoCargaTormenta, revisarMina } from './lobos.js';
import { accionesHooks, renderAcciones } from './acciones.js';
import { ganchos } from './saurios-plan.js';
import { guardianTrasCarga } from './saurios-combate.js';
import { colocando, tocarColocacion, volverColocacion } from './colocar.js';
import { pisarMina } from './objetos.js';
import { alReiniciarGestos } from './gestos.js';
import { pagarPaso, puedePaso } from './caballeros.js';
import { h as ayudasMD, motivoCargaOculta, pagarAtravesar, puedeAtravesar } from './mandragoras.js';
import { decisionAbierta } from './tirada.js';   // con una decisión de tirada a la espera, la mesa solo se mira
import { alcanceHooks } from './alcance.js';
import { barraBajoTierra, botonesMX, tocarBajoTierra } from './mantifex-mapa.js';
import { botonesLC, tocarReserva } from './legion-mapa.js';
import { maxFormas, pagarFormas, puedeFormas } from './legion.js';
import { trasMoverEnemigo } from './mantifex.js';
import { pagarPropulsores } from './xv26.js';
import { usarBrinco } from './bandaestirpe.js';
import { tocarJinete } from './exoditas-mapa.js';
import { esMontado } from '../game/exoditas.js';
import { usarAnclaje } from './sucesores.js';
import { extraGravedad } from '../game/rastreadores.js';
import { esMX } from '../game/mantifex.js';
import { alcanceVuelo, anotarCarga, cobrar, conectarMuros, esAlado, formasDePago, pagoCarga, trasMover } from './vespid.js';

/* ---------- Recolocación libre (Formaciones Eterna y Acechadora de los Saurios de Lustria) ----------
 * state.recolocar = { id, max, lejos }: el agente se arrastra hasta max pulgadas, sin gastar PA ni contar como
 * acción, y si lejos, debe quedar a más de esas pulgadas de los enemigos. Se gasta al soltarlo; Esc la omite. */
// valida(aqui, op) -> código de motivo | null; alTerminar(): al soltarlo o cancelar; texto y log: los de quien lo pide
// cargar: es una carga (Sin parar del Lobo Fenrisiano): la ruta puede entrar en zonas de control y debe terminar en la de un enemigo;
// atraviesa: la ruta puede cruzar zonas de control enemigas (no terminar en ellas); trepa: puede escalar en todo el recorrido;
// vuelo: en línea recta y sin mirar el terreno (Asalto con antorcha celeste; antorcha: { x0, y0 }, de donde sale la franja; confirmar: el botón);
// rotulo: [nombre, coste] que enseña la barra en lugar de «Reposicionarse»;
// alAterrizar(op, ruta): al soltarlo, tras moverlo (antes de alTerminar)
ganchos.recolocar = ({ op, max, lejos, valida = null, alTerminar = null, texto = null, log = null, cargar = false, atraviesa = false, trepa = false, alAterrizar = null, vuelo = false, antorcha = null, confirmar = null, rotulo = null, enZonas = false }) => {
  state.recolocar = { id: op.id, max, lejos, valida, alTerminar, log, cargar, atraviesa, trepa, alAterrizar, vuelo, antorcha, confirmar, rotulo, enZonas };      // enZonas: puede acabar en la zona de control de un rival suyo
  state.sel = op; state.target = null;
  hint(texto || T.saurios.pista(op.name, max, lejos));
  renderAll();
};
function planLibre(d, gx, gy, gl) {
  const op = d.op, R = opR(op), rc = state.recolocar;
  d.libre = true;
  if (rc.vuelo) {
    enLineaRecta(d, gx, gy, gl, rc.max);
    Object.assign(d, { p1: {type: "reposition", allow: rc.max, climb: false}, p2: null, primAllow: rc.max, secondary: null, secAllow: 0, autoCharge: false, vuelo: true });
    d.why = d.total > rc.max + 1e-6 ? "vueloLejos" : placeBlocked(d.goal[0], d.goal[1], op.id, gl) ? "occupied" : cruzaMuro(op.x, op.y, d.goal[0], d.goal[1]) ? "vueloMuro" : d.foes.length ? "libreEnZona"
      : rc.lejos && OPS.some(o => o.alive && o.team !== op.team && o.deployed !== false && opGap({...op, x: d.goal[0], y: d.goal[1]}, o) <= rc.lejos + 1e-9) ? "libreCerca" : null;      // Marcha del Festín
    d.valid = !d.why;
    renderOverlay(); return;
  }
  const raw = planRoute(op, gx, gy, 0, rc.trepa ? rc.max : -1, rc.max, !!rc.cargar, gl, !!rc.atraviesa);
  if (!raw) { d.path = null; d.goal = [gx, gy]; d.total = 0; d.valid = false; d.why = "blocked"; d.foes = []; renderOverlay(); return; }
  const c = clampPath(raw, rc.max), end = c.path[c.path.length - 1];
  d.path = c.path; d.total = c.total; d.goal = [end[0], end[1]]; d.clamped = c.clamped; d.partial = !!raw.partial;
  d.goalLayer = end[4] || 0; d.goalZ = layerZ(d.goalLayer);
  d.p1 = {type: "reposition", allow: rc.max, climb: false}; d.p2 = null;
  d.primAllow = rc.max; d.secondary = null; d.secAllow = 0; d.autoCharge = false;
  d.foes = foesNear(end[0], end[1], op.team, op.id, R, d.goalZ);
  const aqui = {...op, x: end[0], y: end[1]};
  d.why = placeBlocked(end[0], end[1], op.id, d.goalLayer) ? "occupied"
    : rc.cargar ? (d.foes.length ? (rc.valida ? rc.valida(aqui, op) : null) : "chargeNoFoe")
    : !rc.enZonas && estorban(d).length ? "libreEnZona"
    : rc.lejos && OPS.some(o => o.alive && o.team !== op.team && o.deployed !== false && opGap(aqui, o) <= rc.lejos + 1e-9) ? "libreCerca"
    : rc.valida ? rc.valida(aqui, op, d.goalZ) : null;
  d.valid = !d.why;
  renderOverlay();
}
// Cargar con orden de ocultarse: dónde tiene que acabar (Filo en la oscuridad de las Mandrágoras, Tormenta de los Exploradores Lobo)
const cargaOculta = (op, aqui) => motivoCargaOculta(op, aqui) || motivoCargaTormenta(op, aqui);
// Mina de disrupción (Exploradores Lobo): el movimiento se queda donde la mina entra en su zona de control (volando, solo cuenta donde cae)
function cortarRuta(d) {
  if (d.vuelo || d.brecha || d.atraviesa || !d.path) return;
  const c = cortesMovimiento.map(f => f(d.op, d.path)).find(Boolean);
  if (!c) return;
  const capa = d.path[c.i][4] || 0;
  useBase(opR(d.op));
  const sitio = nearestFree(c.x, c.y, d.op.id, capa, 1);
  if (!sitio) return;                    // no cabe ahí: acaba el movimiento y estalla igual
  const r = clampPath([...d.path.slice(0, c.i), [sitio[0], sitio[1], d.path[c.i][2] || 0, d.path[c.i][3] || 0, capa]], Infinity);
  if (r.total >= d.total - 1e-9) return;
  d.path = r.path; d.total = r.total; d.goal = sitio; d.goalLayer = capa; d.goalZ = layerZ(capa);
}
function aterrizarLibre(d) {
  cortarRuta(d);
  snapshot();
  animarMovimiento(d.op, d.path || [d.goal]);
  if (!d.directo) vibrar(12);
  d.op.x = d.goal[0]; d.op.y = d.goal[1]; d.op.z = d.goalZ || 0;
  const rc = state.recolocar;
  state.recolocar = null;
  if (d.path && d.path.brinco) logLine(usarBrinco(d.op), true);
  if (d.path && d.path.anclaje) logLine(usarAnclaje(d.op, d.path.anclaje), true);
  pisarMina(d.op, d.vuelo ? d.path.slice(-1) : d.path);
  trasMover(d.op, !!d.vuelo, d.path, null);
  if (d.op.ready && ((d.op.used || []).length || d.op.ap < d.op.apl)) d.op.movido = (d.op.movido || 0) + (d.total || 0);
  if (d.path) pasarPorMatriz(d.op, d.vuelo ? d.path.slice(-1) : d.path);
  logLine(rc && rc.log ? rc.log(d.op.name, d.total) : T.saurios.recoloca(d.op.name, d.total));
  hint(HINT0);
  revisarMina(d.op);
  if (rc && rc.alAterrizar) rc.alAterrizar(d.op, d.path || []);
  renderAll();
  if (rc && rc.alTerminar) rc.alTerminar();
}
// Se acaba la recolocación sin hacerla (otra selección o Esc): quien la pidió sigue donde estaba
// Con el dedo no hay Esc: tocar otro agente omite el movimiento libre pendiente (mapa 2D y mesa 3D)
export function volverRecolocar() { if (!state.recolocar) return; state.drag = null; cancelarRecolocar(); hint(HINT0); renderAll(); }
export function omitirRecolocar(oid) { if (state.recolocar && state.recolocar.id !== oid) { cancelarRecolocar(); state.drag = null; } }
function cancelarRecolocar() { const rc = state.recolocar; state.recolocar = null; if (rc && rc.alTerminar) rc.alTerminar(); }

/* ---------- Vuelo inmaterial (don de Tzeentch) ----------
 * Una vez por punto de inflexión, al Reposicionarse o Cargar, el agente puede volar: en vez de
 * caminar, se levanta y se coloca en línea recta a no más de su Movimiento (también al Cargar:
 * sin las 2″ extra), sin importar el terreno. Tiene que caber donde aterriza y, salvo que cargue,
 * no puede terminar en la zona de control de un enemigo. En Gallowdark (combate en espacios
 * cerrados) no puede volar a través de muros.
 * state.volar = id del agente que va a volar en su próximo arrastre (botón 🪽).
 */
// Paso disforme (Interceptor de los Caballeros Grises, 1 PPC): el mismo movimiento en línea recta, al Reposicionarse o Retroceder
const conVuelo = op => !op.volo && tieneEfecto(op, "vuelo") && (puede(op, "reposition", OPS).ok || puede(op, "charge", OPS).ok);
const conPaso = op => !tieneEfecto(op, "vuelo") && puedePaso(op) && (puede(op, "reposition", OPS).ok || puede(op, "fallBack", OPS).ok);
// Volar de los Aguijones Alados Véspid: en cada movimiento (también Correr y Retroceder) y activado por defecto; state.aPie = id del que va a pie
const conAlas = op => esAlado(op) && !op.brecha && ["reposition", "dash", "charge", "fallBack"].some(t => puede(op, t, OPS).ok);
export const puedeVolar = op => !!op && op.alive && op.ready && mayControl(op) && !porQueNoActua(op) && (conAlas(op) || conVuelo(op) || conPaso(op));
const vaVolando = op => esAlado(op) ? state.aPie !== op.id : state.volar === op.id;
accionesHooks.volar = () => puedeVolar(state.sel);
accionesHooks.volando = () => !!state.sel && vaVolando(state.sel);
accionesHooks.volarTitulo = () => state.sel && esAlado(state.sel) ? (vaVolando(state.sel) ? T.vespid.volarTitulo : T.vespid.aPieTitulo) : null;
alcanceHooks.vuelo = (op, tipo) => conAlas(op) && vaVolando(op) ? { max: alcanceVuelo(op, tipo), muro: cruzaMuro } : null;   // el alcance sombreado es un círculo
conectarMuros(cruzaMuro);
// El plan de un vuelo hasta (gx, gy) a max″ como mucho: si está más lejos, el sitio libre más lejano en esa dirección
function enLineaRecta(d, gx, gy, gl, max) {
  const op = d.op, lejos = dist(op.x, op.y, gx, gy);
  let ex = gx, ey = gy;
  if (lejos > max) for (let k = max; k > 0; k -= 0.2) {
    ex = op.x + (gx - op.x) * k / lejos; ey = op.y + (gy - op.y) * k / lejos;
    if (!placeBlocked(ex, ey, op.id, gl)) break;
  }
  d.path = [[op.x, op.y, 0, 0, opLayer(op)], [ex, ey, 0, 0, gl]];
  d.total = dist(op.x, op.y, ex, ey); d.goal = [ex, ey]; d.clamped = lejos > max; d.partial = false;
  d.goalLayer = gl; d.goalZ = layerZ(gl);
  d.foes = foesNear(ex, ey, op.team, op.id, opR(op), d.goalZ);
}
// ¿Cruza la línea recta algún muro? Solo en mapas de espacios cerrados (Gallowdark)
function cruzaMuro(x1, y1, x2, y2) {
  if (!G || !MAP || MAP.group !== "Gallowdark") return false;
  const n = Math.ceil(dist(x1, y1, x2, y2) / (GRES / 2));
  for (let s = 1; s < n; s++) {
    const x = x1 + (x2 - x1) * s / n, y = y1 + (y2 - y1) * s / n;
    const i = Math.floor(x / GRES), j = Math.floor(y / GRES);
    if (i >= 0 && j >= 0 && i < G.nx && j < G.ny && G.cls[j * G.nx + i] === C_WALL) return true;
  }
  return false;
}
/* ---------- Brecha molecular (Círculo Canóptico) ----------
 * La siguiente acción de movimiento del agente (op.brecha): en vez de moverse, se retira y se vuelve a colocar en línea recta a
 * su Movimiento o menos (3″ si es Correr; al Cargar, sin las 2″ extra), en horizontal y también a través de muros. Tiene que
 * caber y, salvo que cargue, no puede terminar en la zona de control de un enemigo. */
function planBrecha(d, gx, gy, gl, charging, retroceso) {
  const op = d.op, R = opR(op);
  const tipo = retroceso ? "fallBack" : charging ? "charge" : state.moveType === "dash" ? "dash" : "reposition";
  let max = tipo === "dash" ? 3 : effMove(op);
  if (op.reaccion || op.controlCanoptico) max = Math.min(2, max);
  let ex = gx, ey = gy;
  const lejos = dist(op.x, op.y, ex, ey);
  if (lejos > max) {
    ex = op.x + (ex - op.x) * max / lejos; ey = op.y + (ey - op.y) * max / lejos;
    const s = nearestFree(ex, ey, op.id, gl);
    if (s) [ex, ey] = s;
  }
  const total = dist(op.x, op.y, ex, ey);
  d.path = [[op.x, op.y, 0, 0, opLayer(op)], [ex, ey, 0, 0, gl]];
  d.total = total; d.goal = [ex, ey]; d.clamped = lejos > max; d.partial = false;
  d.goalLayer = gl; d.goalZ = layerZ(gl);
  d.p1 = { type: tipo, allow: max, climb: false }; d.p2 = null;
  d.primAllow = max; d.secondary = null; d.secAllow = 0; d.autoCharge = false; d.brecha = true;
  d.foes = foesNear(ex, ey, op.team, op.id, R, d.goalZ);
  d.why = !puede(op, tipo, OPS).ok ? "brechaNoPuede"
    : total > max + 1e-6 ? "brechaLejos"
    : placeBlocked(ex, ey, op.id, gl) ? "occupied"
    : charging && !d.foes.length ? "chargeNoFoe"
    : !charging && d.foes.length ? "brechaEnZona"
    : null;
  d.valid = !d.why;
  renderOverlay();
}
/* ---------- No hay donde esconderse (Mandrágoras) ----------
 * El agente atraviesa el terreno como si no estuviera (state.atraviesa = su id): en línea recta hasta lo que le permite la acción (al
 * Cargar, solo su Movimiento). Subir a un piso o bajar de él cuenta como siempre (SUPUESTO). Tiene que caber donde acaba, y sin cargar no
 * puede pasar por la zona de control de un enemigo ni terminar en ella. */
function planAtraviesa(d, gx, gy, gl, charging, retroceso) {
  const op = d.op, R = opR(op), tipo = retroceso ? "fallBack" : charging ? "charge" : state.moveType === "dash" ? "dash" : "reposition";
  const dz = layerZ(gl) - (op.z || 0), alto = Math.ceil(dz > 0 ? climbUp(dz) : dz < 0 ? climbDown(-dz) : 0), max = puedeFormas(op) ? maxFormas(op, tipo) : tipo === "dash" ? 3 : effMove(op), llano = Math.max(0, max - alto);      // Formas espectrales: 2″ menos
  let ex = gx, ey = gy;
  const lejos = dist(op.x, op.y, ex, ey);
  if (lejos > llano) {
    ex = op.x + (ex - op.x) * llano / lejos; ey = op.y + (ey - op.y) * llano / lejos;
    const s = nearestFree(ex, ey, op.id, gl);
    if (s) [ex, ey] = s;
  }
  const largo = dist(op.x, op.y, ex, ey), total = largo + alto;
  d.path = [[op.x, op.y, 0, 0, opLayer(op)], [ex, ey, 0, 0, gl]];
  d.total = total; d.goal = [ex, ey]; d.clamped = lejos > llano; d.partial = false;
  d.goalLayer = gl; d.goalZ = layerZ(gl);
  d.p1 = { type: tipo, allow: max, climb: false }; d.p2 = null;
  d.primAllow = max; d.secondary = null; d.secAllow = 0; d.atraviesa = true;
  d.foes = foesNear(ex, ey, op.team, op.id, R, d.goalZ);
  const roza = () => { for (let s = 1, n = Math.ceil(largo / 0.25); s < n; s++) if (foesNear(op.x + (ex - op.x) * s / n, op.y + (ey - op.y) * s / n, op.team, op.id, R, op.z || 0).length) return true; return false; };
  d.why = !puede(op, tipo, OPS).ok ? "brechaNoPuede"
    : total > max + 1e-6 || (tipo === "dash" && dz > 0) ? "brechaLejos"
    : placeBlocked(ex, ey, op.id, gl) ? "occupied"
    : charging && !d.foes.length ? "chargeNoFoe"
    : !charging && d.foes.length ? "brechaEnZona"
    : !charging && !retroceso && roza() ? "atraviesaEnemigo"
    : charging ? cargaOculta(op, { ...op, x: ex, y: ey, z: d.goalZ }) : null;
  d.valid = !d.why;
  renderOverlay();
}
let gravedadActual = 0;    // Inhibidor de gravedad (MV33 de los Rastreadores): las pulgadas de más del arrastre actual
let repulsionActual = 0;   // Repulsión criptogravítica: 1 si el arrastre actual entra en una matriz enemiga
function planVuelo(d, gx, gy, gl, charging, retroceso = false) {
  if (esAlado(d.op)) {               // Aguijones Alados Véspid: cualquier movimiento
    const tipo = charging ? "charge" : retroceso ? "fallBack" : state.moveType === "dash" ? "dash" : "reposition", max = Math.max(0, alcanceVuelo(d.op, tipo) - gravedadActual);
    enLineaRecta(d, gx, gy, gl, max);
    Object.assign(d, { p1: { type: tipo, allow: max, climb: false }, p2: null, primAllow: max, secondary: null, secAllow: 0, autoCharge: charging && state.moveType !== "charge", vuelo: true, paso: false });
    const r = puede(d.op, tipo, OPS), [ex, ey] = d.goal;
    d.why = !r.ok && !(tipo === "charge" && r.motivo === "ocultarse") ? "vueloNoPuede" : placeBlocked(ex, ey, d.op.id, gl) ? "occupied" : cruzaMuro(d.op.x, d.op.y, ex, ey) ? "vueloMuro"
      : charging && !d.foes.length ? "chargeNoFoe" : !charging && d.foes.length ? "vueloEnZona" : null;
    d.valid = !d.why;
    renderOverlay(); return;
  }
  const op = d.op, R = opR(op), max = Math.max(0, (op.reaccion ? Math.min(2, effMove(op)) : effMove(op)) - gravedadActual);
  const tipo = charging ? "charge" : retroceso ? "fallBack" : "reposition";
  let ex = gx, ey = gy;
  const lejos = dist(op.x, op.y, ex, ey);
  if (lejos > max) {                                // más lejos que su Movimiento: hasta donde llega
    ex = op.x + (ex - op.x) * max / lejos; ey = op.y + (ey - op.y) * max / lejos;
    const s = nearestFree(ex, ey, op.id, gl);
    if (s) [ex, ey] = s;
  }
  const total = dist(op.x, op.y, ex, ey);
  d.path = [[op.x, op.y, 0, 0, opLayer(op)], [ex, ey, 0, 0, gl]];
  d.total = total; d.goal = [ex, ey]; d.clamped = lejos > max; d.partial = false;
  d.goalLayer = gl; d.goalZ = layerZ(gl);
  d.p1 = { type: tipo, allow: max, climb: false }; d.p2 = null;
  d.primAllow = max; d.secondary = null; d.secAllow = 0; d.autoCharge = false; d.vuelo = true; d.paso = !tieneEfecto(op, "vuelo");
  d.foes = foesNear(ex, ey, op.team, op.id, R, d.goalZ);
  d.why = !puede(op, tipo, OPS).ok ? "vueloNoPuede"
    : total > max + 1e-6 ? "vueloLejos"
    : placeBlocked(ex, ey, op.id, gl) ? "occupied"
    : cruzaMuro(op.x, op.y, ex, ey) ? "vueloMuro"
    : charging && d.paso ? "pasoCarga"
    : charging && !d.foes.length ? "chargeNoFoe"
    : !charging && d.foes.length ? "vueloEnZona"
    : null;
  d.valid = !d.why;
  renderOverlay();
}
export function wireVuelo() {
  const b = document.getElementById("volarsel");
  if (!b) return;
  b.onclick = () => {
    if (!puedeVolar(state.sel)) return;
    if (esAlado(state.sel)) {        // activado por defecto: el botón lo apaga (a pie) o lo vuelve a encender, y rehace la ruta a la vista
      state.aPie = state.aPie === state.sel.id ? null : state.sel.id;
      hint(state.aPie ? T.vespid.aPiePista : T.vespid.volarPista(alcanceVuelo(state.sel, state.moveType)));
      if (state.drag && state.drag.toque && state.drag.replan) state.drag.replan();
      renderAll(); return;
    }
    state.volar = state.volar === state.sel.id ? null : state.sel.id;
    const paso = !tieneEfecto(state.sel, "vuelo");
    hint(state.volar ? (paso ? T.mover.pasoPista : T.mover.vueloPista)(effMove(state.sel)) : paso ? T.mover.pasoCancelado : T.mover.vueloCancelado);
    renderAll();
  };
}

export function svgPoint(ev) {
  const pt = new DOMPoint(ev.clientX, ev.clientY);
  const p = pt.matrixTransform((lienzo.g || svg).getScreenCTM().inverse());   // con el giro y el zoom del mapa 2D
  return [p.x / S, p.y / S];
}
// screen -> board inches for the active view (null = off the board)
let pickBoard = svgPoint;
export function setBoardPicker(fn) { pickBoard = fn || svgPoint; }

// los enemigos en cuya zona de control acabaría y que sí estorban (un machakado, no)
const estorban = d => d.foes.filter(f => estorba(f, d.op));
const measuring = () => T.mover.medida(RULES.increment);

// pointerdown on a token: arm a drag (it activates once the pointer moves a little)
export function armDrag(op, ev, from3d = false) {
  if (decisionAbierta() || state.mirando) return false;
  if (!op || !op.alive || op.bajoTierra || esMontado(op) || state.mode === "ruler" || state.mode === "target" || state.mode === "canoptico" || despliegueActivo()) return false;   // canoptico: tocar la mesa (nodos), aunque sea sobre un agente
  if (ev.pointerType === "touch") return false;   // con el dedo no se arrastra: se toca la ficha y luego el destino (tocarDestino)
  if (state.recolocar && state.recolocar.id !== op.id) cancelarRecolocar();
  state.drag = {op, sx: op.x, sy: op.y, cx0: ev.clientX, cy0: ev.clientY, pid: ev.pointerId, from3d,
                goal: null, path: null, total: 0, valid: false, active: false};
  return true;
}

// Candidate plans: the available move actions in either order. A climb is only legal
// while the inches being spent belong to a move the ruleset lets climb, wherever that
// move sits in the plan — so if a climb won't fit with the main move first, the planner
// tries the secondary move first and saves the main move for the climb (arriving at
// the wall early burns the spare inches as "wait").
function plansFor(op, type = state.moveType) {
  const M = RULES.moves, used = t => op.used.includes(t);
  // reaccionando, no mueve más de 2″ (Reglas breves)
  const corta = op.reaccion || op.controlCanoptico || op.pilotoRA, frena = type => type !== "dash" && state.drag && state.drag.op === op ? gravedadActual : 0;
  const phase = (type, spec) => ({type, allow: Math.max(0, (corta ? Math.min(2, spec.allow(op)) : type === "charge" && op.gratisCargar ? Math.min(op.cargaResto ?? 3, spec.allow(op)) : spec.allow(op)) - frena(type)), climb: spec.climb});   // Predisposición homicida: el Cargar libre, 3″ como mucho
  const prim = phase("reposition", M.primary), sec = phase("dash", M.secondary);
  const plan = (p1, p2) => {
    // Repulsión criptogravítica (Círculo Canóptico): moverse dentro de la matriz enemiga cuesta 1″ más, una vez por acción
    const cap = p1.allow + (p2 ? p2.allow : 0) - (state.drag && state.drag.op === op ? repulsionActual : 0);
    let lo = 0, hi = -1;                              // the climbing window, in inches from the start
    if (p1.climb && (!p2 || p2.climb)) hi = cap;
    else if (p1.climb) hi = p1.allow;
    else if (p2 && p2.climb) { lo = p1.allow; hi = cap; }
    return {p1, p2, lo, hi, cap};
  };
  // reaccionando (o con la acción libre de Control canóptico): una sola acción, sin encadenar un segundo movimiento
  if (corta) {
    const spec = type === "dash" ? M.secondary : type === "charge" && M.charge ? M.charge : M.primary;
    return [plan(phase(type === "fallBack" ? "reposition" : type, spec), null)];
  }
  const primAvail = !used("reposition") && !used("charge"), secAvail = !used("dash");
  if (type === "charge" && M.charge) return [plan(phase("charge", M.charge), null)];
  // Retroceder: el movimiento del agente (2 PA); puede salir de la zona de control donde empieza
  if (type === "fallBack") return [plan(phase("fallBack", M.primary), null)];
  if (type === "dash") return primAvail ? [plan(sec, prim)] : [plan(sec, null)];
  return secAvail ? [plan(prim, sec), plan(sec, prim)] : [plan(prim, null)];
}

alcanceHooks.planes = plansFor;   // el alcance sombreado (alcance.js) usa la misma cuenta

// A Charge can't share an activation with another move (and isn't repeated).
const mayCharge = op => !!RULES.moves.charge && (!!op.gratisCargar || !["reposition", "dash", "charge"].some(t => op.used.includes(t)));

// Which layer a drag at (gx, gy) is aiming for: `hint` when the view knows (the 3D table
// picks the surface under the pointer: an upper floor or the table), else the layer the
// operative stands on if its base fits there, else the highest that fits. up (Shift on
// the 2D map, where a floor hides the ground under it) = the highest that fits.
function goalLayer(op, gx, gy, hint, up) {
  if (hint !== undefined && hint !== null) return hint;
  const fits = [0, ...LEVELS.map(L => L.l)].filter(l => onLayer(l, () => ptFree(gx, gy)));
  const here = opLayer(op), top = fits.reduce((a, l) => layerZ(l) > layerZ(a) ? l : a, fits[0] ?? here);
  return up ? top : fits.includes(here) ? here : top;
}
// re-plan the active drag towards board point (x, y) (on layer hint, if the view says)
function planDrag(x, y, hint, up) {
  planear(x, y, hint, up);
  if (state.drag && anotarCarga(state.drag)) renderOverlay();   // Comunión: cargar contra uno que no es el más cercano cuesta un punto
}
function planear(x, y, hint, up) {
  const d = state.drag, R = opR(d.op);
  d.vuelo = d.paso = d.brecha = false;               // al rehacer el plan puede cambiar de volar a caminar
  useBase(R);                                       // route, fit and collide this operative's own base
  let gx = Math.min(BW - R, Math.max(R, x));
  let gy = Math.min(BH - R, Math.max(R, y));
  const gl = goalLayer(d.op, gx, gy, hint, up);
  // pointing into terrain or another base: land pressed up against it instead
  const snap = nearestFree(gx, gy, d.op.id, gl), free = !!snap;
  if (snap) [gx, gy] = snap;
  // Engagement range: a normal move can't go within control range of an enemy (planRoute
  // routes round it), so dragging there turns the move into a Charge (Move + 2″, 1AP) when
  // one is allowed. A Charge may enter one enemy's control range, then has to stay in it.
  const intoFoes = foesNear(gx, gy, d.op.team, d.op.id, R, layerZ(gl)).some(f => estorba(f, d.op));
  const retroceso = state.moveType === "fallBack";
  const charging = !retroceso && (state.moveType === "charge" || (intoFoes && mayCharge(d.op)));
  d.autoCharge = charging && state.moveType !== "charge";
  repulsionActual = 0; gravedadActual = d.gravedad = 0;
  if (state.recolocar && state.recolocar.id === d.op.id) return planLibre(d, gx, gy, gl);   // Formación de los Saurios
  if (d.op.brecha) return planBrecha(d, gx, gy, gl, charging, retroceso);   // Brecha molecular (Círculo Canóptico)
  if (state.atraviesa === d.op.id && (puedeAtravesar(d.op) || puedeFormas(d.op))) return planAtraviesa(d, gx, gy, gl, charging, retroceso);
  repulsionActual = repulsionPara(d.op, gx, gy);
  if (charging || state.moveType !== "dash") gravedadActual = d.gravedad = extraGravedad(d.op, gx, gy, layerZ(gl));
  // Vuelo inmaterial: en línea recta, sin rodear el terreno (Reposicionarse o Cargar); Paso disforme: Reposicionarse o Retroceder
  const paso = !tieneEfecto(d.op, "vuelo");
  if (state.volar === d.op.id && puedeVolar(d.op) && (!retroceso || paso) && (charging || state.moveType !== "dash")) {
    return planVuelo(d, gx, gy, gl, charging, retroceso);
  }
  // Aguijones Alados Véspid: vuelan por defecto. Si volando no llega (una carga más larga, un muro), se prueba a pie y se dice en la barra
  let volado = null;
  if (esAlado(d.op) && vaVolando(d.op) && puedeVolar(d.op)) {
    planVuelo(d, gx, gy, gl, charging, retroceso);
    if ((d.valid && !(charging && d.clamped)) || d.why === "vueloNoPuede") return;
    volado = { ...d }; d.vuelo = false;
  }
  let plans = plansFor(d.op, charging ? "charge" : state.moveType);
  let bestPlan = null;
  const probar = () => { if (free) for (const pl of plans) {
    const raw = planRoute(d.op, gx, gy, pl.lo, pl.hi, pl.cap, pl.p1.type === "charge", gl);
    if (!raw) continue;
    if (pl.p2) raw.split = pl.p1.allow;             // each move action gets its own free drop
    const c = clampPath(raw, pl.cap);
    const end = c.path[c.path.length - 1];
    const reach = !c.clamped && !raw.partial;
    const gapd = dist(end[0], end[1], gx, gy);
    if (!bestPlan
        || (reach && !bestPlan.reach)
        || (reach === bestPlan.reach && (reach ? c.total < bestPlan.c.total - 1e-9 : gapd < bestPlan.gapd - 1e-9)))
      bestPlan = {pl, c, reach, gapd, partial: !!raw.partial};
  } };
  probar();
  // frenado por el MV33: la pulgada de una puerta no se suma a las 2″ de la gravedad. Si solo llega así, se acepta
  if (gravedadActual > COSTE_ACCESIBLE && !(bestPlan && bestPlan.reach)) {
    const antes = bestPlan, planes = plans;
    gravedadActual -= COSTE_ACCESIBLE; bestPlan = null; plans = plansFor(d.op, charging ? "charge" : state.moveType); probar();
    if (!(bestPlan && bestPlan.reach && bestPlan.c.path.some(p => p[2] === Z_PUERTA))) { bestPlan = antes; plans = planes; gravedadActual += COSTE_ACCESIBLE; }
  }
  if (bestPlan) {
    const {pl, c, partial} = bestPlan;
    const end = c.path[c.path.length - 1];
    d.path = c.path; d.total = c.total; d.goal = [end[0], end[1]]; d.clamped = c.clamped; d.partial = partial;
    d.goalLayer = end[4] || 0; d.goalZ = layerZ(d.goalLayer);
    d.p1 = pl.p1; d.p2 = pl.p2;
    d.primAllow = pl.p1.allow;
    d.secondary = pl.p2 ? pl.p2.type : null;
    d.secAllow = pl.p2 ? pl.p2.allow : 0;
    d.foes = foesNear(end[0], end[1], d.op.team, d.op.id, R, d.goalZ);
    d.why = placeBlocked(end[0], end[1], d.op.id, d.goalLayer) ? "occupied"
      : escaladaExcede(d.op, c.path) ? "escaladaMax"      // Inmenso (Kroxigor): no escala más de 2″
      : charging && !d.foes.length ? "chargeNoFoe"
      : charging && cargaOculta(d.op, { ...d.op, x: end[0], y: end[1], z: d.goalZ }) ? cargaOculta(d.op, { ...d.op, x: end[0], y: end[1], z: d.goalZ })
      : retroceso && (estorban(d).length || intoFoes) ? "fallBackEnZona"
      : !charging && (estorban(d).length || intoFoes) && RULES.moves.charge ? "engagedAfterMove"
      : null;
    d.valid = !d.why;
  } else {
    d.path = null; d.goal = [gx, gy]; d.total = 0; d.clamped = false; d.valid = false; d.partial = false;
    d.goalLayer = gl; d.goalZ = layerZ(gl);
    d.foes = []; d.why = "blocked";
    d.p1 = plans[0].p1; d.p2 = plans[0].p2;
    d.primAllow = plans[0].p1.allow; d.secondary = null; d.secAllow = 0;
  }
  if (d.op.pilotoRA && (d.op.pilotoRA.hechas || []).includes(d.p1.type)) { d.valid = false; d.why = "pilotajeRepetida"; }      // Pilotaje remoto: no la misma acción dos veces
  if (volado && !(d.valid && !d.clamped && !d.partial && !(d.p2 && d.total > d.primAllow + 1e-9))) Object.assign(d, volado);
  renderOverlay();
}

// Mover un agente sin arrastrarlo (la IA): planifica la ruta a (x, y) como un arrastre y la
// aplica igual (PA, registro, deshacer). tipo: reposition, dash o charge. true si se movió.
// capa: la planta de destino (0 = la mesa, l = LEVELS[l - 1]).
export function moverA(op, x, y, tipo, capa = 0) {
  state.sel = op; state.moveType = tipo;
  state.drag = { op, directo: true, sx: op.x, sy: op.y, cx0: 0, cy0: 0, pid: -1, from3d: false,
                 goal: null, path: null, total: 0, valid: false, active: true };
  planDrag(x, y, capa, false);
  const d = state.drag;
  state.drag = null;
  if (!d || !d.valid || !d.path) { renderAll(); return false; }
  landDrag(d);
  return true;
}

// La planta de un destino de la computadora: la suya si cabe ahí; si no, la que quepa
const capaEn = (op, x, y) => { const l = [opLayer(op), 0, ...LEVELS.map(L => L.l)]; useBase(opR(op)); return l.find(c => { const p = nearestFree(x, y, op.id, c); return p && dist(p[0], p[1], x, y) <= 0.3; }) ?? opLayer(op); };
// Un movimiento libre de la computadora (Horror reptante): como el de state.recolocar, sin preguntar. true si se movió
ayudasMD.moverLibre = ganchos.moverLibre = (op, x, y, max, log, valida, trepa = false, cargar = false) => {
  state.recolocar = { id: op.id, max, lejos: null, valida, log, trepa, cargar };
  const ok = moverA(op, x, y, "dash", cargar || trepa ? capaEn(op, x, y) : opLayer(op));
  state.recolocar = null; state.sel = null;
  return ok;
};

// Mover con toques (pantallas táctiles): con un agente propio elegido y Mover/Correr/Cargar activo en la barra, tocar un
// punto de la mesa dibuja la ruta (vista previa, state.drag con `toque`); volver a tocar el mismo punto confirma y
// tocar otro la cambia. Elegir otro agente, otro tipo de movimiento (replan) o Escape la deshace.
// `capa`: la planta que apunta la vista 3D (null/undefined en el mapa 2D). true si el toque se usó.
export function tocarDestino(x, y, capa) {
  if (decisionAbierta() || state.mirando) return true;   // el toque se consume: la mesa solo se mira hasta decidir
  if (state.recolocar && !state.mode && !despliegueActivo()) return tocarRecolocar(x, y, capa);
  const op = state.sel;
  if (!op || !op.alive || state.mode || despliegueActivo() || state.recolocar) return false;
  if (esMontado(op)) return tocarJinete(op, x, y);       // Señores Dragoneros: su carrera, o por dónde entra
  if (op.reserva) return tocarReserva(op, x, y);         // Legión de los Condenados: dónde aparece
  if (op.bajoTierra) return tocarBajoTierra(op, x, y);   // Mántifex bajo tierra: por dónde sale
  const prev = state.drag && state.drag.toque ? state.drag : null;
  if (prev && prev.op === op && dist(x, y, prev.lx, prev.ly) <= 1.0) {   // segundo toque en el mismo sitio: confirma
    if (confirmarDestino()) { state.suppressClick = true; setTimeout(() => { state.suppressClick = false; }, 400); }
    return true;
  }
  if (!moveSpec(state.moveType) && state.moveType !== "fallBack") { hint(T.mover.tocaElige); return false; }   // Retroceder no está en la tabla de movimientos, pero también se toca
  if (!mayControl(op)) { hint(T.mover.deOtro(op.name)); return true; }
  const noActua = porQueNoActua(op);
  if (noActua) { hint(noActua); return true; }
  const d = { op, sx: op.x, sy: op.y, cx0: 0, cy0: 0, pid: -1, from3d: false, toque: true, lx: x, ly: y,
              goal: null, path: null, total: 0, valid: false, active: true };
  d.replan = () => { state.drag = d; planDrag(d.lx, d.ly, d.capa, false); renderAcciones(); };   // al cambiar Mover/Correr o de piso
  // con un piso encima del punto tocado: se apunta al piso, que es lo que se ve; si no llega, al suelo. La barra deja cambiarlo
  d.capas = capasEn(op, x, y);
  d.capa = capa;
  if ((capa === undefined || capa === null) && d.capas.some(l => l)) {
    const orden = [...d.capas].sort((a, b) => layerZ(b) - layerZ(a)), llega = l => { d.capa = l; state.drag = d; planDrag(x, y, l, false); return d.valid && !d.clamped && !d.partial && (d.goalLayer || 0) === l; };
    if (!orden.some(llega)) d.capa = orden[0];
  }
  d.replan();
  return true;
}
// en qué alturas cabe la peana al tocar (x, y): 0 = la mesa, l = un piso superior que pasa por ahí
function capasEn(op, x, y) {
  useBase(opR(op));
  return [0, ...LEVELS.filter(L => floorAt(L, x, y)).map(L => L.l)].filter(l => { const p = nearestFree(x, y, op.id, l); return p && dist(p[0], p[1], x, y) <= 0.8; });
}
// los botones de la barra mientras hay una ruta a la vista (destino.js)
export function elegirCapa(l) { const d = state.drag; if (d && d.toque && d.replan) { d.capa = l; d.replan(); } }
export function cancelarDestino() { if (state.drag && state.drag.toque) { state.drag = null; hint(T.mover.cancelado); renderAll(); } }
// aplica la ruta a la vista. true si el agente se movió
export function confirmarDestino() {
  const d = state.drag;
  if (!d || !d.toque) return false;
  const noSube = d.capa && (d.goalLayer || 0) !== d.capa;   // pidió el piso y la ruta se queda abajo: no se mueve a otro sitio
  if (d.valid && d.path && !noSube) { state.drag = null; landDrag(d); return true; }
  hint(noSube ? T.mover.destino.noSube : T.mover.tocaNoLlega(d.why && d.why !== "blocked" && d.why !== "occupied" ? T.mover.motivo[d.why] : ""));
  return false;
}
function proponerLibre(d) {
  const p = {...d, toque: true, active: true, pid: -1, from3d: false, lx: d.goal[0], ly: d.goal[1], ...(d.libre ? {} : { capa: d.goalLayer || 0 })};
  p.replan = () => { state.drag = p; planDrag(p.lx, p.ly, p.capa, false); renderAcciones(); };
  state.drag = p; renderAll();
}
// Movimiento libre pendiente (state.recolocar: Reanimar, Formaciones de los Saurios...) en pantalla táctil: el primer toque
// traza la ruta y el segundo en el mismo sitio la confirma, igual que tocarDestino; tocar otro agente lo omite (clickOp).
function tocarRecolocar(x, y, capa) {
  const op = OPS.find(o => o.id === state.recolocar.id);
  if (!op || !op.alive) { cancelarRecolocar(); renderAll(); return true; }
  const prev = state.drag && state.drag.toque && state.drag.op === op ? state.drag : null;
  if (prev && dist(x, y, prev.lx, prev.ly) <= 1.0) {
    state.drag = null;
    if (prev.valid && prev.path) landDrag(prev);
    else { hint(T.mover.tocaNoLlega(prev.why && prev.why !== "blocked" && prev.why !== "occupied" ? T.mover.motivo[prev.why] : "")); renderAll(); }   // sigue pendiente
    state.suppressClick = true; setTimeout(() => { state.suppressClick = false; }, 400);
    return true;
  }
  const d = { op, sx: op.x, sy: op.y, cx0: 0, cy0: 0, pid: -1, from3d: false, toque: true, lx: x, ly: y,
              goal: null, path: null, total: 0, valid: false, active: true };
  state.drag = d;
  if (state.recolocar.vuelo) {       // volando puede caer en un piso: se apunta al más alto y la barra deja cambiarlo
    d.replan = () => { state.drag = d; planDrag(d.lx, d.ly, d.capa, false); renderAcciones(); };
    d.capas = capasEn(op, x, y); d.capa = capa ?? [...d.capas].sort((a, b) => layerZ(b) - layerZ(a))[0];
    capa = d.capa;
  }
  planDrag(x, y, capa, false); renderAcciones();
  hint(d.valid ? T.mover.tocaLibre(op.name, measuring())
    : T.mover.tocaNoLlega(d.why && d.why !== "blocked" && d.why !== "occupied" ? T.mover.motivo[d.why] : ""));
  return true;
}
// pointerup after an active drag: land the operative and log the move
function landDrag(d) {
  // el movimiento de un ardid o una habilidad se confirma en la barra también si se arrastró: soltar solo lo propone
  if (d.libre && !d.toque && !d.directo && d.valid && d.path && d.goal) { proponerLibre(d); return; }
  if (!d.valid || !d.path || !d.goal) {
    hint(d.why && d.why !== "blocked" && d.why !== "occupied"
      ? T.mover.sinLlegada(T.mover.motivo[d.why])
      : T.mover.sinLlegadaBloqueado);
    renderAll(); return;
  }
  if (d.libre) return aterrizarLibre(d);
  if (d.comunion && !d.pago) {       // Comunión: nunca se gasta sin confirmar
    if (!d.toque && !d.directo) { proponerLibre(d); return; }      // con ratón, soltar solo lo propone y la barra lo confirma
    const formas = formasDePago(d.op);
    if (d.directo || formas.length === 1) d.pago = formas[0];
    else { pagoCarga(d).then(f => { if (f) { d.pago = f; landDrag(d); } else renderAll(); }); return; }
  }
  if (d.p1.type === "fallBack" && vetosRetroceder.some(f => f(d.op))) { renderAll(); return; }   // Cepo de cadena: no se gastan PA
  cortarRuta(d);
  const primera = !d.op.used.length;   // ¿es la primera acción de su activación?
  const chained = d.total > d.primAllow + 1e-9 && d.p2;
  const repeat = d.op.used.includes(d.p1.type) || (chained && d.op.used.includes(d.p2.type));
  const vert = chopIncrements(d.path).filter(st => st.climb || st.door);
  snapshot();
  if (d.pago) cobrar(d.op, d.pago);
  registrarMovimiento(d.op, chained ? [d.p1.type, d.p2.type] : [d.p1.type]);
  const costeRetroceder = costeAccion(d.op, "fallBack");   // antes de moverlo: A latigazos mira quién tenía cerca
  animarMovimiento(d.op, d.path);
  if (!d.directo) vibrar(12);              // lo confirmaste tú
  d.op.x = d.goal[0]; d.op.y = d.goal[1]; d.op.z = d.goalZ || 0;
  const charged = d.p1.type === "charge";
  if (charged && RULES.orders && d.op.order === "conceal" && !cargarOculto.some(f => f(d.op))) {   // only an operative on Engage may charge
    d.op.order = "engage";
    logLine(T.orden.pasaATrabarse(d.op.name));
  }
  const libre = (d.p1.type === "dash" && d.op.gratisCorrer && !chained) || (d.p1.type === "charge" && d.op.gratisCargar && !chained);   // Plan caprichoso, Predisposición homicida
  if (libre) { if (d.p1.type === "dash") delete d.op.gratisCorrer; else { delete d.op.gratisCargar; delete d.op.cargaResto; } } else d.op.ap -= d.p1.type === "fallBack" ? costeRetroceder : chained ? 2 : 1;   // Retroceder cuesta 2 PA (Evasión serpenteante de los Mántifex: 1; con un Domador cerca: 3)
  if (d.vuelo && d.paso) { state.volar = null; logLine(pagarPaso(d.op)); }   // Paso disforme: 1 PPC
  else if (d.vuelo && esAlado(d.op)) logLine(T.vespid.vuela(d.op.name));
  else if (d.vuelo) { d.op.volo = true; state.volar = null; logLine(T.mover.vuela(d.op.name)); }
  if (d.atraviesa) { const t = puedeFormas(d.op) ? pagarFormas(d.op) : pagarAtravesar(d.op); if (t) logLine(t, true, true); }   // No hay donde esconderse: 1 PM la primera vez
  if (d.path.propulsores) logLine(pagarPropulsores(d.op), true, true);   // Propulsores al máximo (XV26): 1 PM
  if (d.path.brinco) logLine(usarBrinco(d.op), true);   // Brincar (Bandaestirpe Acechante)
  if (d.path.anclaje) logLine(usarAnclaje(d.op, d.path.anclaje), true);   // Anclajes (Sucesores Recuperadores)
  if (d.brecha) { delete d.op.brecha; logLine(T.canoptico.logBrechaHecha(d.op.name)); }
  if (repulsionActual && !d.brecha && !d.vuelo) logLine(T.canoptico.logRepulsion(d.op.name));
  if (d.gravedad) logLine(T.rastreadores.logGravedad(d.op.name, pulg(d.gravedad)), true);
  if (state.aPie === d.op.id) state.aPie = null;
  d.op.movido = (d.op.movido || 0) + d.total;      // Lentos y mortíferos: lo recorrido en esta activación
  pasarPorMatriz(d.op, d.vuelo || d.brecha ? d.path.slice(-1) : d.path);   // Drenaalmas
  trasMover(d.op, !!d.vuelo || !!d.brecha, d.path, d.p1.type);   // Aguijones Alados Véspid: Carga de neutrones, Depredadores, Lluvia de neutrones
  d.op.used.push(d.p1.type);
  if (chained) d.op.used.push(d.p2.type);
  const TM = T.mover;
  const climbNote = vert.length ? TM.incluye(vert.map(st => st.door ? TM.trepaPuerta(st.cost) : st.kind === "up"
      ? TM.trepaSube(st.climb, nombreTerreno(st.level.name), st.up)
      : st.salto ? TM.trepaSalta(nombreTerreno(st.level.name), st.down)
      : st.kind === "drop" ? TM.trepaBaja(st.climb, nombreTerreno(st.level.name), st.down)
      : TM.trepaCruza(st.climb, st.up, st.down))) : "";
  const notas = climbNote + (repeat && !libre ? TM.repetida : "");
  logLine(chained
    ? TM.logDoble(d.op.name, d.p1.type, d.primAllow, d.p2.type, d.total - d.primAllow, notas)
    : TM.log(d.op.name, d.p1.type, d.total, d.primAllow, notas));
  const enemies = OPS.filter(o => o.alive && o.team !== d.op.team && enControl(d.op, o));
  if (enemies.length) logLine(TM.enZona(d.op.name, enemies.map(e => e.name)));
  // auto-advance to the other movement of the activation: main move ①, then secondary ②
  const M = RULES.moves;
  const slot1Used = d.op.used.includes("reposition") || d.op.used.includes("charge");
  if (charged) {
    state.moveType = "reposition";
    hint(TM.cargo(d.op.name, enemies.map(e => e.name)));
  } else if (state.moveType !== "dash" && !d.op.used.includes("dash")) {
    state.moveType = "dash";
    hint(TM.quedaMov2(d.op.name, M.secondary.allow(d.op)));
  } else if (state.moveType === "dash" && !slot1Used) {
    state.moveType = "reposition";
    hint(TM.quedaMov1(d.op.name, M.primary.allow(d.op)));
  } else {
    hint(TM.ambosUsados(d.op.name));
  }
  renderAll();
  pisarMina(d.op, d.vuelo && esAlado(d.op) ? d.path.slice(-1) : d.path);   // Minas del equipo universal (volando, solo donde cae)
  for (const f of alMover) f(d.op, chained ? [d.p1.type, d.p2.type] : [d.p1.type], primera, d);   // Venimos a por vosotros
  if (!d.vuelo && !d.brecha) trasMoverEnemigo(d.op, chained ? d.total - d.primAllow : d.total);   // Emboscada subterránea de la Guadaña trémula (Mántifex)
  if (charged) guardianTrasCarga(d.op);      // Guardián inquebrantable (Saurios de Lustria): reacción de un amigo cercano
}

// Lo que pasa al acabar un movimiento que no planea este archivo (las carreras de los jinetes exoditas, src/ui/exoditas.js): lo mismo que en landDrag
ganchos.trasCarrera = (op, pts, largo, tipo, primera) => {
  op.movido = (op.movido || 0) + largo;
  pasarPorMatriz(op, pts); trasMover(op, false, pts, tipo);
  const enemies = OPS.filter(o => o.alive && o.team !== op.team && enControl(op, o));
  if (enemies.length) logLine(T.mover.enZona(op.name, enemies.map(e => e.name)));
  pisarMina(op, pts); revisarMina(op);
  for (const f of alMover) f(op, [tipo], primera);
  trasMoverEnemigo(op, largo);
  if (tipo === "charge") guardianTrasCarga(op);
};

// a click (or tap) on a token: targeting, or selection. La orden solo se cambia con su botón (toggleOrder).
export function clickOp(oid) {
  if (decisionAbierta() && !state.mirando) return;      // mirando el mapa se puede tocar a cualquiera para ver sus datos
  const o = OPS.find(z => z.id === oid);
  if (!o || !o.alive) return;
  if (state.drag && state.drag.toque) { state.drag = null; renderAll(); }   // la vista previa del movimiento por toque se descarta
  // tocar a un rival lo marca como blanco solo si el elegido es tuyo y puede actuar: con un agente de la computadora (o sin
  // turno) elegido, se elige al que tocas
  if (!state.mirando && state.sel && o.team !== state.sel.team && mayControl(state.sel) && !esDeLaIA(state.sel.team) && !porQueNoActua(state.sel)
      && (state.mode === "target" || state.mode === null) && !o.bajoTierra) {
    state.target = o; refreshSight(); renderAll();
    if (state.mode === "target") hint(T.seleccion.evaluado);
    return;
  }
  state.sel = o; state.target = null; state.lastShot = null; state.moveType = defaultMoveType(o); cancelMode();
  hint(T.seleccion.elegido(o.name, !!RULES.orders));
  renderAll();
}

accionesHooks.extra.push(botonesMX, botonesLC);
accionesHooks.elegir = id => clickOp(id);

// Open an operative's right-click menu. A long press arms a drag first: drop it.
export function opMenuAt(op, ev) {
  if (!op || state.mirando) return;
  if (state.drag && !state.drag.active) state.drag = null;
  openOpMenu(op, ev.clientX, ev.clientY);
}

// Wiring: event listeners and button handlers (called once from main.js).
export function wireInput() {
  svg.addEventListener("pointermove", ev => {
    if (state.mode === "ruler" && state.rulerPts.length === 1) renderOverlay(svgPoint(ev));
  });
  /* drag to move — Pointer Events, so mouse, touch and pen all work: pointerdown on a
     token arms a drag; moving past a small threshold activates it; the path auto-routes
     around terrain; pointerup lands the operative. Token groups set touch-action:none
     so the browser doesn't turn the gesture into a page scroll. */
  svg.addEventListener("pointerdown", ev => {
    if (!ev.isPrimary || ev.button !== 0 || colocando()) return;   // al colocar algo, tocar una ficha también cuenta como tocar ese punto
    const gEl = ev.target.closest && ev.target.closest("[data-oid]");
    if (!gEl) return;
    if (armDrag(OPS.find(o => o.id === gEl.getAttribute("data-oid")), ev)) ev.preventDefault();
  });
  // Chrome ignores touch-action on SVG shapes, so a finger on a token would scroll the page
  // (and cancel the drag). Once a token has armed a drag, stop the touch from panning.
  for (const type of ["touchstart", "touchmove"]) svg.addEventListener(type, ev => {
    if (state.drag && !state.drag.from3d && !state.drag.toque && ev.cancelable) ev.preventDefault();
  }, {passive: false});
  window.addEventListener("pointermove", ev => {
    const d = state.drag;
    if (!d || ev.pointerId !== d.pid) return;
    if (!d.active) {
      if (Math.hypot(ev.clientX - d.cx0, ev.clientY - d.cy0) < 6) return;
      if (!mayControl(d.op)) {     // online: not yours to move; letting go still counts as a tap
        hint(T.mover.deOtro(d.op.name)); return;
      }
      const noActua = state.recolocar && state.recolocar.id === d.op.id ? null : porQueNoActua(d.op);   // activaciones alternas: no es su turno, u otro está activándose
      if (noActua) { hint(noActua); return; }
      d.active = true;
      if (state.sel !== d.op) { state.sel = d.op; state.target = null; state.lastShot = null; state.moveType = defaultMoveType(d.op); }
      hint(T.mover.soltar(d.op.name, moveSpec(state.moveType) ? state.moveType : "reposition", measuring(), RULES.moves.charge ? CTRL : 0, LEVELS.length && !d.from3d));
      renderAll();
    }
    const p = pickBoard(ev);
    if (p) planDrag(p[0], p[1], p[2], ev.shiftKey);
  });
  window.addEventListener("pointerup", ev => {
    const d = state.drag;
    if (!d || ev.pointerId !== d.pid) return;
    state.drag = null;
    if (!d.active) {
      // un toque. Con ratón, el clic del mapa 2D se encarga. En pantallas táctiles (y con lápiz) el
      // navegador no manda el clic: arriba se cancela touchstart para que la página no se desplace
      // mientras arrastras, y eso también lo anula. Así que el toque se resuelve aquí, y si el clic
      // llega de todos modos se ignora para no contarlo dos veces.
      // Con ratón también: si la ficha se redibuja entre apretar y soltar, el clic llega sin saber cuál era y no selecciona.
      if (d.from3d) clickOp(d.op.id);
      else {
        clickOp(d.op.id);
        state.suppressClick = true; setTimeout(() => { state.suppressClick = false; }, 400);
      }
      return;
    }
    state.suppressClick = true; setTimeout(() => { state.suppressClick = false; }, 0);
    landDrag(d);
  });
  // la página pierde el foco o se oculta: se abandona el arrastre armado (gestos.js)
  alReiniciarGestos(() => { if (!state.drag) return; const activo = state.drag.active; state.drag = null; if (activo) { hint(T.mover.cancelado); renderAll(); } });
  // a cancelled touch (system gesture, notification shade) abandons the move cleanly
  window.addEventListener("pointercancel", ev => {
    if (!state.drag || ev.pointerId !== state.drag.pid) return;
    const wasActive = state.drag.active;
    state.drag = null;
    if (wasActive) { hint(T.mover.cancelado); renderAll(); }
  });
  svg.addEventListener("click", ev => {
    if (state.suppressClick || (decisionAbierta() && !state.mirando)) return;
    const [x, y] = svgPoint(ev);
    if (state.mode === "marker" && placeMarkerAt(x, y)) return;
    if (tocarColocacion(x, y)) return;   // humo, nube, minas, nodos, tormenta…: se propone el sitio y se confirma en la barra (colocar.js)
    if (state.mode === "ruler") {
      if (state.rulerPts.length >= 2) state.rulerPts = [];
      state.rulerPts.push([x, y]);
      renderOverlay([x, y]); renderAcciones();
      return;
    }
    const oid = ev.target.closest && ev.target.closest("[data-oid]") ? ev.target.closest("[data-oid]").getAttribute("data-oid") : null;
    if (!oid && despliegueActivo() && colocarEn(x, y)) return;   // despliegue: tocar la zona coloca un agente
    if (!oid && (ev.pointerType === "touch" || (esMontado(state.sel) && !state.mode && !esDeLaIA(state.sel.team))) && tocarDestino(x, y)) return;   // táctil: tocar el destino del movimiento
    if (oid && ev.pointerType === "touch") omitirRecolocar(oid);   // táctil: tocar otro agente omite el movimiento libre
    if (oid) clickOp(oid);
    else if (!state.sel && !state.mode && !despliegueActivo()) {   // sin agente elegido, tocar un objeto dice qué es
      const o = objetoEn(x, y);
      if (o) aviso(`<span><b>${o[0]}.</b> ${o[1]}</span>`, false, { siempre: true, ms: 6000, clave: "explica" });
    }
  });
  // right-click (or long-press) a token: its menu (opmenu.js)
  svg.addEventListener("contextmenu", ev => {
    const gEl = ev.target.closest && ev.target.closest("[data-oid]");
    if (!gEl) return;
    ev.preventDefault();
    opMenuAt(OPS.find(o => o.id === gEl.getAttribute("data-oid")), ev);
  });
  document.addEventListener("keydown", ev => {
    if (ev.key === "Escape") { if (volverColocacion()) return; if (state.drag && state.drag.toque) state.drag = null; cancelarRecolocar(); cancelMarker(); cancelMode(); renderAll(); }
  });
}
