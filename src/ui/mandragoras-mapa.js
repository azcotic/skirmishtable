/**
 * Las Mandrágoras sobre el mapa (reglas en src/game/mandragoras.js, ventanas y tiradas en src/ui/mandragoras.js).
 *
 * - Paso sombrío: botón de la barra; se toca dónde reaparece (lo verde vale) y se confirma con Colocar. Cuenta como Reposicionarse. Lo
 *   verde se calcula por trozos, sin parar la pantalla: mirar si algún enemigo la tendría a tiro es lo caro.
 * - Portal sombrío: cuando quien da el Paso es la Tejesombras, se proponen los dos marcadores (donde estaba y donde llega).
 * - Tejer las tinieblas: su marcador de humo, que no se va al cambiar el punto de inflexión.
 * - Sombreado de dónde quedaría ensombrecida la Mandrágora elegida, y las marcas de las fichas (sombra, fuego, oubliex…).
 *
 * SUPUESTOS: los marcadores de portal miden 20 mm. El Paso no se puede dar al reaccionar (tendría que acabar a 2″). Con los portales, un
 * Paso que acaba junto al otro portal no gasta el del comando. Un marcador de Tejer las tinieblas sobre un piso vale si se ve ese punto
 * del piso o el del suelo.
 */
import { puntoEnControl } from '../engine/control.js';
import { CTRL, OBJ_R } from '../config.js';
import { T } from '../i18n/es.js';
import { BH, BW, MAP, OPS } from '../engine/world.js';
import { dist, opR, px } from '../engine/geometry.js';
import { G, GRES, LEVELS, floorAt, layerZ, onLayer, ptFree } from '../engine/grid.js';
import { nearestFree, placeBlocked, useBase } from '../engine/movement.js';
import { foesNear } from '../engine/engage.js';
import { SHOT_KINDS, judgeShot } from '../engine/shots.js';
import { controlDeTodos } from '../engine/objetivos.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { alMover, puede } from '../game/acciones.js';
import { puedeUnica } from '../game/unicas.js';
import { claveMD, ensombrecido, esMD, firmaSombra, marcarPI, modosPaso, pasaPorPortal } from '../game/mandragoras.js';
import { costeAtravesar, estadosMD, h, puedeAtravesar, trayMD } from './mandragoras.js';
import { proponer } from './colocar.js';
import { ven } from './ardides.js';
import { vista } from './vista.js';
import { state } from '../state.js';
import { porQueNoActua } from './turno.js';
import { esDeLaIA } from './control.js';
import { mayControl } from '../net/sync.js';
import { sonar } from './sonido.js';

const N = () => T.mandragoras;
const vivo = o => o.alive && o.deployed !== false;
const mia = op => !!op && esMD(op) && vivo(op) && op.ready && mayControl(op) && !esDeLaIA(op.team) && !porQueNoActua(op);

const puedeMoverse = op => ['reposition', 'dash', 'fallBack', 'charge'].some(a => puede(op, a, OPS).ok);

/* ---------- Paso sombrío ---------- */
export const puedePasoSombrio = op => mia(op) && !!modosPaso(op) && puede(op, 'reposition', OPS).ok;
let quien = null;                                        // la que está eligiendo dónde reaparecer
const opPaso = () => OPS.find(o => o.id === quien) || null;
export function empezarPaso(op) {
  if (!puedePasoSombrio(op)) return;
  quien = op.id; state.mode = 'pasoSombrio'; state.drag = null; state.target = null;
  h.hint(N().pasoPista(op.name));
  vista.aMapa2D(); h.redibujar(); calcularZona();
}
// ¿Tendría algún enemigo a tiro a `aqui`?
const aTiro = aqui => OPS.some(e => vivo(e) && e.team !== aqui.team && SHOT_KINDS[judgeShot({ x: e.x, y: e.y, z: e.z || 0, team: e.team, op: e }, aqui).kind].valid);
// Por qué no puede reaparecer ahí (código de T.mandragoras.pasoNo) o null. modos: con qué da el Paso
function motivoEn(op, x, y, capa, modos) {
  const aqui = { ...op, x, y, z: layerZ(capa) };
  if (placeBlocked(x, y, op.id, capa)) return 'sitio';
  if (foesNear(x, y, op.team, op.id, opR(op), aqui.z).length) return 'zona';
  if (!ensombrecido(aqui)) return 'sombra';
  if (!modos.normal && !pasaPorPortal(modos, aqui, op.team)) return 'portal';
  return aTiro(aqui) ? 'blanco' : null;
}
// El sitio para un toque: el suelo o el piso que pase por ahí, el primero que valga. { x, y, capa, no }
function sitioPaso(op, x, y) {
  const modos = modosPaso(op);
  if (!modos) return { x, y, capa: 0, no: 'nada' };
  useBase(opR(op));
  let peor = null;
  for (const capa of [0, ...LEVELS.filter(L => floorAt(L, x, y)).map(L => L.l)]) {
    const p = nearestFree(x, y, op.id, capa, 0.6);
    const no = p ? motivoEn(op, p[0], p[1], capa, modos) : 'sitio', s = { x: p ? p[0] : x, y: p ? p[1] : y, capa, no };
    if (!no) return s;
    if (!peor || (peor.no === 'sitio' && no !== 'sitio')) peor = s;
  }
  return peor;
}
// Lo verde: cuadrados de medio paso, calculados en ratos de unos milisegundos y guardados mientras no cambie la mesa
const PASO_ZONA = 0.5;
let zona = { clave: '', rects: [], reloj: 0 };
const claveZona = op => [op.id, op.order, firmaSombra(), op.pasoTP, OPS.map(o => `${o.id}${o.alive ? '' : 'x'}${o.x.toFixed(2)},${o.y.toFixed(2)},${o.z || 0},${o.order}`).join(';')].join('|');
function calcularZona() {
  const op = opPaso(), modos = op && modosPaso(op);
  if (!op || !modos) return;
  const clave = claveZona(op);
  if (zona.clave === clave) return;
  clearTimeout(zona.reloj);
  zona = { clave, rects: [], reloj: 0 };
  const esta = zona, puntos = [];
  for (let y = PASO_ZONA / 2; y < BH; y += PASO_ZONA) for (let x = PASO_ZONA / 2; x < BW; x += PASO_ZONA) puntos.push([x, y]);
  puntos.sort((a, b) => dist(a[0], a[1], op.x, op.y) - dist(b[0], b[1], op.x, op.y));
  let i = 0;
  const rato = () => {
    if (zona !== esta || state.mode !== 'pasoSombrio') { if (zona === esta && i < puntos.length) zona.clave = ''; return; }
    const t0 = performance.now(), antes = esta.rects.length;
    useBase(opR(op));
    while (i < puntos.length && performance.now() - t0 < 14) {
      const [x, y] = puntos[i++];
      for (const capa of [0, ...LEVELS.filter(L => floorAt(L, x, y)).map(L => L.l)])
        if (!motivoEn(op, x, y, capa, modos)) { esta.rects.push([x - PASO_ZONA / 2, y - PASO_ZONA / 2, PASO_ZONA, PASO_ZONA]); break; }
    }
    if (esta.rects.length !== antes && !(i % 7 && i < puntos.length)) h.redibujar();
    if (i < puntos.length) esta.reloj = setTimeout(rato, 16); else h.redibujar();
  };
  rato();
}
// Da el Paso: sin moverse por la mesa, cuenta como Reposicionarse. Devuelve de dónde salió
function darPaso(op, s) {
  const modos = modosPaso(op), aqui = { ...op, x: s.x, y: s.y, z: layerZ(s.capa) }, portal = pasaPorPortal(modos, aqui, op.team), desde = { x: op.x, y: op.y, z: op.z || 0 };
  const primera = !(op.used || []).length, tray = trayMD();
  h.snapshot(); h.registrarMovimiento(op, ['reposition']);
  op.x = s.x; op.y = s.y; op.z = aqui.z;
  op.ap -= 1; op.used.push('reposition');
  op.pasoTP = tray.tp;
  if (!portal) marcarPI('pasoSombrio', op.team);
  sonar('ardid');
  h.registro(N().logPaso(op.name, portal), true, true);
  for (const f of alMover) f(op, ['reposition'], primera);
  return desde;
}
export const colocacionPaso = {
  tipo: 'ficha', nombre: () => N().paso, coste: () => T.colocar.pa(1),
  forma: () => { const op = opPaso(); return op ? { r: opR(op) } : {}; },
  ajusta: (x, y) => { const op = opPaso(), s = op && sitioPaso(op, x, y); return s ? [s.x, s.y] : [x, y]; },
  valida: (x, y) => { const op = opPaso(), s = op && sitioPaso(op, x, y); return !s ? ' ' : s.no ? N().pasoNo[s.no] : null; },
  zonas: () => zona.rects,
  volver: () => { quien = null; state.mode = null; h.hint(T.ayuda.inicio); },
  hacer: (x, y) => {
    const op = opPaso(), s = op && sitioPaso(op, x, y);
    quien = null; state.mode = null;
    if (!op || !s || s.no) return;
    const desde = darPaso(op, s);
    h.hint(T.ayuda.inicio);
    if (claveMD(op) === 'tejesombras') empezarPortales(op, desde);
  },
};

/* ---------- Portal sombrío (Tejesombras) ---------- */
const R_PORTAL = 0.394;
let portal = null;                                       // { equipo, fase: 0 | 1, bases: [salida, llegada], puesto }
const enPortal = (b, x, y) => x - R_PORTAL >= 0 && y - R_PORTAL >= 0 && x + R_PORTAL <= BW && y + R_PORTAL <= BH && puntoEnControl({ x: b.x, y: b.y, base: b.r * 50.8 }, { x, y }, R_PORTAL);
function juntoA(b) {                                     // un punto libre pegado a esa peana
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8 + 0.4, x = b.x + Math.cos(a) * (b.r + R_PORTAL + 0.06), y = b.y + Math.sin(a) * (b.r + R_PORTAL + 0.06);
    if (enPortal(b, x, y) && !OPS.some(o => vivo(o) && dist(o.x, o.y, x, y) < opR(o) + R_PORTAL) && (b.z || onLayer(0, () => G && G.cls[Math.floor(y / GRES) * G.nx + Math.floor(x / GRES)] === 0))) return [x, y];
  }
  return [b.x, b.y];
}
function empezarPortales(op, desde) {
  portal = { equipo: op.team, dueno: op.id, nombre: op.name, fase: 0, bases: [{ ...desde, r: opR(op) }, { x: op.x, y: op.y, z: op.z || 0, r: opR(op) }], puesto: [] };
  state.mode = 'portalSombrio';
  proponer('portalSombrio', ...juntoA(portal.bases[0]));
}
function ponerPortales(p) {
  const tray = trayMD();
  let lista = (tray.marcadores || []).filter(m => !(m.tipo === 'portalSombrio' && m.equipo === p.equipo));
  p.puesto.forEach(([x, y], i) => { const m = nuevoMarcador('portalSombrio', x, y, { equipo: p.equipo, dueno: p.dueno, z: p.bases[i].z || 0 }, lista); if (m) lista = [...lista, m]; });
  tray.marcadores = lista;
  h.registro(N().logPortales(p.nombre), true, true);
}
export const colocacionPortal = {
  tipo: 'portalSombrio', nombre: () => (portal && portal.fase ? N().portalLlegada : N().portalSalida),
  alcance: () => { const b = portal && portal.bases[portal.fase]; return b && { x: b.x, y: b.y, r: b.r + CTRL + R_PORTAL }; },
  valida: (x, y) => (portal && enPortal(portal.bases[portal.fase], x, y) ? null : N().portalLejos),
  volver: () => { portal = null; state.mode = null; },
  hacer: (x, y) => {
    portal.puesto.push([x, y]);
    if (portal.fase === 0) { portal.fase = 1; proponer('portalSombrio', ...juntoA(portal.bases[1])); return; }
    const p = portal; portal = null; state.mode = null;
    ponerPortales(p);
  },
};

/* ---------- Tejer las tinieblas ---------- */
let teje = null;
const tejedora = () => OPS.find(o => o.id === teje) || null;
export function empezarTinieblas(op) { teje = op.id; state.mode = 'tinieblas'; h.hint(N().tinieblasPista); vista.aMapa2D(); h.redibujar(); }
// a la altura de qué se ve ese punto: 0 el suelo, la de un piso, o null si no lo ve
function alturaVisible(op, x, y) {
  const punto = z => ({ x, y, z, base: 25, team: -1, id: 'tinieblas' });
  if (ven(op, punto(0))) return 0;
  const L = LEVELS.find(l => floorAt(l, x, y) && ven(op, punto(l.z)));
  return L ? L.z : null;
}
export const colocacionTinieblas = {
  tipo: 'tinieblas', nombre: () => T.unicas.tejerTinieblas.nombre, coste: () => T.colocar.pa(1),
  valida: (x, y) => { const op = tejedora(); return !op ? ' ' : x < 0 || y < 0 || x > BW || y > BH ? T.colocar.fuera : alturaVisible(op, x, y) === null ? T.granadas.humoNoVisible : null; },
  volver: () => { teje = null; state.mode = null; },
  hacer: (x, y) => {
    const op = tejedora(), tray = trayMD();
    teje = null; state.mode = null;
    if (!op || !puedeUnica(op, 'tejerTinieblas', OPS, tray).ok) return;
    const z = alturaVisible(op, x, y);
    h.snapshot();
    op.ap -= 1; op.used.push('unica:tejerTinieblas');
    const lista = (tray.marcadores || []).filter(m => !(m.tipo === 'tinieblas' && m.equipo === op.team)), m = nuevoMarcador('tinieblas', x, y, { equipo: op.team, dueno: op.id, z: z || 0 }, lista);
    tray.marcadores = m ? [...lista, m] : lista;
    h.registro(N().logTinieblas(op.name), true, true);
  },
};
// Si la Tejesombras cae, su marcador se retira (antes de cada pintado)
export function limpiarTinieblas() {
  const tray = trayMD();
  for (const m of ((tray && tray.marcadores) || []).filter(x => x.tipo === 'tinieblas')) {
    const d = OPS.find(o => o.id === m.dueno);
    if (d && d.alive) continue;
    tray.marcadores = tray.marcadores.filter(x => x !== m);
    h.registro(N().tinieblasSeVan);
  }
}

/* ---------- la computadora y el Paso sombrío ---------- */
// Si a su agente no le sale nada mejor que avanzar o esconderse y puede dar el Paso junto a un objetivo que su bando no controla (lejos de
// donde llega caminando), va por ahí. Devuelve { x, y, capa } o null
export function pasoIA(op) {
  const modos = modosPaso(op);
  if (!modos || !puede(op, 'reposition', OPS).ok) return null;
  const oculta = { ...op, order: 'conceal' }, metas = controlDeTodos().filter(c => c.controla !== op.team).map(c => c.obj)
    .filter(o => dist(o.x, o.y, op.x, op.y) > op.move + 1 && !OPS.some(a => vivo(a) && a.team === op.team && dist(a.x, a.y, o.x, o.y) < OBJ_R + opR(a) + CTRL));
  useBase(opR(op));
  for (const o of metas.sort((a, b) => dist(b.x, b.y, op.x, op.y) - dist(a.x, a.y, op.x, op.y)))
    for (const d of [OBJ_R, OBJ_R + opR(op) + 0.6]) for (let k = 0; k < 10; k++) {
      const p = nearestFree(o.x + Math.cos(k * Math.PI / 5) * d, o.y + Math.sin(k * Math.PI / 5) * d, op.id, 0, 0.4);
      if (p && puntoEnControl({ ...op, x: p[0], y: p[1], z: 0 }, o, OBJ_R) && !motivoEn(oculta, p[0], p[1], 0, modos)) return { x: p[0], y: p[1], capa: 0 };
    }
  return null;
}
export function darPasoIA(op, s) {
  const desde = darPaso(op, s);
  if (claveMD(op) === 'tejesombras') {
    const bases = [{ ...desde, r: opR(op) }, { x: op.x, y: op.y, z: op.z || 0, r: opR(op) }];
    ponerPortales({ equipo: op.team, dueno: op.id, nombre: op.name, bases, puesto: bases.map(juntoA) });
  }
}

/* ---------- el sombreado: dónde quedaría ensombrecida ---------- */
// Trazos (px del mapa) de los sitios del suelo donde cabe y quedaría ensombrecida; solo con una Mandrágora tuya que puede moverse
const CELDA = 0.2;
let sombreado = { clave: '', g: null, d: '' };
function trazoSombra(op) {
  const clave = `${firmaSombra()}|${opR(op)}`;
  if (sombreado.g === G && sombreado.clave === clave) return sombreado.d;
  const partes = [], u = px(CELDA);
  useBase(opR(op));
  onLayer(0, () => {
    for (let j = 0; j * CELDA < BH; j++) {
      const y = (j + 0.5) * CELDA;
      let desde = -1;
      for (let i = 0; i <= Math.ceil(BW / CELDA); i++) {
        const x = (i + 0.5) * CELDA, si = x < BW && ptFree(x, y) && ensombrecido({ ...op, x, y, z: 0 });
        if (si && desde < 0) desde = i;
        else if (!si && desde >= 0) { partes.push(`M${(desde * u).toFixed(1)} ${(j * u).toFixed(1)}h${((i - desde) * u).toFixed(1)}v${u.toFixed(1)}h${(-(i - desde) * u).toFixed(1)}z`); desde = -1; }
      }
    }
  });
  sombreado = { clave, g: G, d: partes.join('') };
  return sombreado.d;
}
// Lo que board.js dibuja bajo los movimientos: [{ d, fill, opacidad }] y el círculo de «No hay donde esconderse»
export function capasMD() {
  const op = state.sel;
  if (!MAP || !mia(op) || (state.mode && state.mode !== 'move') || !puedeMoverse(op)) return [];
  const out = [{ d: trazoSombra(op), fill: '#7a5cff', opacidad: 0.15, nombre: 'sombra' }];
  if (state.atraviesa === op.id && puedeAtravesar(op) && !(state.drag && state.drag.active)) {
    const r = px(state.moveType === 'dash' ? 3 : op.move), x = px(op.x), y = px(op.y);
    out.push({ d: `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, fill: '#3fd6c4', opacidad: 0.12, borde: '#3fd6c4', nombre: 'atraviesa' });
  }
  return out;
}
// Texto para la barra que confirma un movimiento (src/ui/destino.js): ¿acabará ensombrecida?
export const notaDestinoMD = d => (d && d.op && esMD(d.op) && d.goal && ensombrecido({ ...d.op, x: d.goal[0], y: d.goal[1], z: d.goalZ || 0 }) ? N().quedaSombra : '');

/* ---------- las marcas de las fichas ---------- */
// dibujos propios en una rejilla de 24 × 24, y la letra con que salen en la mesa 3D
const MARCA = {
  sombra: ['#5b4b9a', '#e9e4ff', 'M15.5 3.2A9 9 0 1 0 20.8 16 7.4 7.4 0 0 1 15.5 3.2z', '☾'],
  paso: ['#2a2350', '#b9a9ff', 'M4 13h11l-4-4 2-2 7 7-7 7-2-2 4-4H4z', '»'],
  oubliex: ['#1c6f68', '#d6fff8', 'M12 2l7 6v8l-7 6-7-6V8zM12 7l-3 3v4l3 3 3-3v-4z', '◈'],
  cosecha: ['#1c6f68', '#ffffff', null, '✦'],
  lpa: ['#1c6f68', '#d6fff8', 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z', '+'],
  glifo: ['#3b3163', '#9ff0e6', 'M12 2l2.5 7H21l-5.4 4 2.2 7L12 16l-5.8 4 2.2-7L3 9h6.5z', '✶'],
  fuego: ['#0f5a54', '#7dffe9', 'M12.5 2c1 4 5.5 6 5.5 12a6 6 0 0 1-12 0c0-3 1.5-4.5 2.5-6 .5 1.5 1.2 2 2 2 .4-3 .5-5 2-8z', '♦'],
  proyeccion: ['#4a2f6e', '#ffffff', 'M2 12c3-5 6.5-7 10-7s7 2 10 7c-3 5-6.5 7-10 7S5 17 2 12zm10-4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', '◉'],
  persec: ['#7a2340', '#ffffff', 'M12 2v5M12 17v5M2 12h5M17 12h5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', '⌖'],
  susurro: ['#333333', '#ffffff', 'M3 4h18v12h-9l-5 5v-5H3z', '…'],
};
// [{ lado: 'izq' | 'der', fill, color, d, texto, glifo, titulo }]: la de la sombra a la izquierda; las demás, en columna a la derecha
export const marcasMD = op => estadosMD(op).map(e => ({ lado: e.id === 'sombra' ? 'izq' : 'der', fill: MARCA[e.id][0], color: MARCA[e.id][1], d: MARCA[e.id][2], texto: e.n ? String(e.n) : '', glifo: MARCA[e.id][3] + (e.n || ''), titulo: e.titulo }));
const dibujo = id => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" d="${MARCA[id][2] || 'M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.6 5.5 21l2-7.5L2 9h7z'}"/></svg>`;
// para la franja del agente elegido (src/ui/agentesel.js): sus estados, como iconos que se explican al tocarlos
export const iconosMD = op => estadosMD(op).map(e => ({ k: 'md:' + e.id, ico: dibujo(e.id), cls: 'enuso', titulo: e.titulo + (e.n ? ` · ${e.n}` : ''), texto: e.texto }));

/* ---------- los botones de la barra (src/ui/acciones.js, accionesHooks.extra) ---------- */
export function botonesMD(op) {
  if (!mia(op)) return [];
  const out = [];
  if (puedePasoSombrio(op)) out.push({ id: 'pasoSombrio', ico: 'sombra', corto: N().pasoCorto, title: N().pasoTitulo, pa: 1, hacer: () => empezarPaso(op) });
  if (puedeAtravesar(op) && puedeMoverse(op)) out.push({ id: 'atraviesa', ico: 'etereo', corto: N().atraviesaCorto, sub: costeAtravesar(op) ? T.acciones.ardidPM(costeAtravesar(op)) : '', explica: true, title: N().atraviesaTitulo, activo: state.atraviesa === op.id,
    hacer: () => { state.atraviesa = state.atraviesa === op.id ? null : op.id; state.drag = null; h.hint(state.atraviesa ? N().atraviesaPista(costeAtravesar(op)) : N().atraviesaNo); h.redibujar(); } });
  return out;
}
