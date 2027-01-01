/**
 * Los Señores Dragoneros Exoditas sobre el mapa (reglas en src/game/exoditas.js; ventanas y tiradas en src/ui/exoditas.js).
 *
 * - Esprintar, Girar, Salto y Entrar en la mesa: lo verde son los sitios donde puede acabar. Un toque enseña la carrera (por dónde va y hacia
 *   dónde queda mirando), «Orientar» cambia el frente si hay más de uno, y nada se gasta hasta «Colocar».
 * - Con un jinete elegido, tocar el mapa ya propone la carrera (o por dónde entra, si está en reserva).
 * - El frente de cada jinete (una flecha en su ficha), su Velocidad y los botones de la barra.
 */
import { G, T, pulg } from '../i18n/es.js';
import { OPS } from '../engine/world.js';
import { dist, opR, px } from '../engine/geometry.js';
import * as E from '../game/exoditas.js';
import { ardidLibreEX, contar, estadosEX, ganchosEX, h, hacerCarrera, pagarPM, predestinar, puedeEspiritu, puedePredestinar, sembrables, sembrar, terminarCarrera, usarEspiritu } from './exoditas.js';
import { registrarColocacion, proponer } from './colocar.js';
import { elegirOpcion } from './tirada.js';
import { alcanceHooks } from './alcance.js';
import { vista } from './vista.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { mayControl } from '../net/sync.js';
import { porQueNoActua } from './turno.js';
import { sonar } from './sonido.js';

const A = E.ARDID_EX, N = () => T.exoditas;
const mio = op => !!op && E.esEX(op) && op.alive && op.ready && mayControl(op) && !esDeLaIA(op.team) && !porQueNoActua(op);

/* =========================================== lo que se está colocando =========================================== */
// { op: id, modo, max? (carrera de una regla), canto?, fin? } y las opciones del último toque: k es la que se enseña
let pone = null, ops = [], k = 0, mantiene = false;
const quien = () => (pone && OPS.find(o => o.id === pone.op && o.alive)) || null;
const empezar = (op, modo, pista, mas = {}) => {
  pone = { op: op.id, modo, ...mas }; ops = []; k = 0;
  state.sel = op; state.mode = modo; state.drag = null; state.target = null; state.propuesta = null;
  h.hint(pista); vista.aMapa2D(); h.redibujar();
};
const cerrar = hecho => { const p = pone; pone = null; ops = []; state.mode = null; h.hint(T.ayuda.inicio); if (p && p.fin) p.fin(hecho); };
const cuadro = ([x, y]) => [x - 0.125, y - 0.125, 0.25, 0.25];
const marcar = l => { const v = new Map(); for (const [x, y] of l) { const a = Math.round(x * 4) / 4, b = Math.round(y * 4) / 4; v.set(a + ',' + b, [a, b]); } return [...v.values()].map(cuadro); };
const forma = () => { const op = quien(), s = ops[k]; return op ? { r: opR(op), ...(s ? { rumbo: s.rumbo, pts: s.pts } : {}) } : {}; };
const comun = modo => ({
  tipo: 'ficha', forma, volver: () => cerrar(false),
  puedeGirar: () => ops.length > 1, girar: () => { k = (k + 1) % ops.length; },
  repite: () => { const s = ops[k]; mantiene = true; try { proponer(modo, s.x, s.y); } finally { mantiene = false; } },
});
// elige entre las opciones de ese punto: [x, y] de la primera, o el punto tocado si no hay
const elegir = (l, x, y) => { if (!mantiene) { ops = l; k = 0; } return ops.length ? [ops[k].x, ops[k].y] : [x, y]; };

/* ---------- Esprintar ---------- */
// max: las pulgadas de una regla (Fantasma esquivo); canto: las que quedan de Canto letal, sin girar. fin(hecho): al colocar o volver
export function empezarCarrera(op, { max = null, canto = null, fin = null, titulo = null } = {}) {
  const no = max === null && canto === null ? E.motivoEsprintar(op) : null;
  if (no) { h.hint(N().no[no]); if (fin) fin(false); return; }
  empezar(op, 'carreraEX', max !== null ? N().esquivaPista(op.name) : canto !== null ? N().cantoPista(op.name, pulg(canto)) : N().carreraPista(op.name), { max, canto, fin, titulo });
}
const listaCarreras = op => E.carreras(op, { canto: pone.canto }).filter(s => pone.max === null || s.coste <= pone.max + 1e-9);
const colocacionCarrera = {
  ...comun('carreraEX'), nombre: () => pone && pone.titulo ? pone.titulo : N().esprintar,
  detalle: () => { const s = ops[k], op = quien(); return !s || !op ? null : pone.max !== null ? N().detalle(pulg(s.dist), N().vel(E.nivelVel(op)), s.dir < 0) : N().detalle(pulg(s.dist), N().vel(E.velDe(s.dist + E.movidoEX(op), s.dir > 0)), s.dir < 0); },
  ajusta: (x, y) => { const op = quien(); return op ? elegir(E.carrerasHacia(op, x, y, listaCarreras(op).filter(s => E.carreraVale(op, s))), x, y) : [x, y]; },
  valida: (x, y) => { const op = quien(); return ops.length ? null : op && listaCarreras(op).some(s => dist(s.x, s.y, x, y) < 0.8) ? N().no.oculto : N().no.lejos; },
  zonas: () => { const op = quien(); if (op && pone.canto !== null) return listaCarreras(op).filter(s => E.carreraVale(op, s)).map(s => [s.x - 0.3, s.y - 0.3, 0.6, 0.6]);      // es una línea: más ancha, para que se vea
    return op && op.alive ? marcar(listaCarreras(op).filter(s => E.carreraVale(op, s)).map(s => [s.x, s.y])) : []; },
  hacer: () => {
    const op = quien(), s = ops[k], p = pone;
    pone = null; state.mode = null; h.hint(T.ayuda.inicio);
    if (!op || !s) { if (p && p.fin) p.fin(false); return; }
    const hecho = p.max !== null ? esquivar(op, s) : hacerCarrera(op, s, { canto: p.canto !== null });
    hecho.then(() => { if (p.fin) p.fin(true); }).catch(e => { console.error('Señores Dragoneros:', e); if (p.fin) p.fin(true); });
  },
};
// Un movimiento que no es la carrera de la activación: no cambia la Velocidad (Fantasma esquivo)
export async function esquivar(op, s) {
  h.snapshot(); h.animar(op, s.pts);
  const vel = op.velEX, antes = op.carreraEX, primera = true;
  delete op.carreraEX;
  E.correr(op, s, { cerrar: false });
  op.velEX = vel; if (antes) op.carreraEX = antes; else delete op.carreraEX;
  contar(N().logEsquiva(op.name, pulg(s.dist)), false);
  h.trasMover(op, s.pts, s.dist, E.enemigosEn(op).length ? 'charge' : 'reposition', primera);
  h.redibujar(); await h.asentado();
}
// Con un jinete elegido, tocar el mapa ya propone la carrera. true si el toque se usó
export function tocarJinete(op, x, y) {
  if (!E.esMontado(op)) return false;
  const no = porQueNoActua(op), m = op.reserva ? E.motivoEntrar(op) : E.motivoEsprintar(op);
  if (!mayControl(op) || no || m) { h.hint(no || N().no[m] || N().no.usado); return true; }
  if (op.reserva) { empezarEntrada(op); proponer('entradaEX', x, y); }
  else { empezarCarrera(op); proponer('carreraEX', x, y); }
  return true;
}

/* ---------- Girar ---------- */
const GIRO_FINO = Math.PI / 12;
export function empezarGiro(op, { fin = null, libre = false } = {}) {
  const no = libre ? null : E.motivoGirar(op);
  if (no) { h.hint(N().no[no]); if (fin) fin(false); return; }
  empezar(op, 'giroEX', N().giroPista(op.name), { fin, libre });
}
export function girar(op, rumbo, libre = false) {
  h.snapshot();
  op.rumboEX = E.normal(rumbo);
  if (!libre) {
    const primera = !(op.used || []).length, tipo = E.enemigosEn(op).length ? 'charge' : 'dash';
    op.ap -= 1; op.giroEX = E.act(op); op.used = [...(op.used || []), tipo];
    h.trasMover(op, [[op.x, op.y]], 0, tipo, primera);
  }
  h.registro(N().logGira(op.name), true); sonar('paso'); h.redibujar();
}
const colocacionGiro = {
  ...comun('giroEX'), nombre: () => N().girar, coste: () => pone && pone.libre ? '' : T.colocar.pa(1),
  // mira hacia donde se toca: 45° como mucho a cada lado
  ajusta: (x, y) => {
    const op = quien(); if (!op) return [x, y];
    if (!mantiene) { const r0 = E.rumboDe(op), d = Math.max(-E.CUARTO, Math.min(E.CUARTO, E.entre(r0, Math.atan2(y - op.y, x - op.x)))), g = Math.round(d / GIRO_FINO) * GIRO_FINO || (d < 0 ? -GIRO_FINO : GIRO_FINO);
      const l = []; for (let a = -3; a <= 3; a++) if (a) l.push(a * GIRO_FINO);
      ops = l.map(a => ({ x: op.x, y: op.y, rumbo: E.normal(r0 + a) })); k = Math.max(0, l.findIndex(a => Math.abs(a - g) < 1e-6)); }
    return [op.x, op.y];
  },
  valida: () => null, puedeGirar: () => true,
  hacer: () => { const op = quien(), s = ops[k], p = pone; pone = null; state.mode = null; h.hint(T.ayuda.inicio); if (op && s) girar(op, s.rumbo, p.libre); if (p.fin) p.fin(true); },
};

/* ---------- Salto ---------- */
const OCHO = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8);
export const puedeSaltar = op => E.esMontado(op) && E.enMesa(op) && ardidLibreEX(op.team, A.salto) && !E.motivoSalto(op);
export function empezarSalto(op) { if (puedeSaltar(op)) empezar(op, 'saltoEX', N().saltoPista(op.name)); }
const vetado = (op, x, y) => op.order === 'conceal' && E.enemigosEn({ ...op, x, y }).length > 0;
const colocacionSalto = {
  ...comun('saltoEX'), nombre: () => A.salto, coste: () => T.acciones.ardidPM(1),
  ajusta: (x, y) => {
    const op = quien(); if (!op) return [x, y];
    const s = E.sitiosSalto(op).filter(p => !vetado(op, ...p)).map(p => [p, dist(p[0], p[1], x, y)]).sort((a, b) => a[1] - b[1])[0];
    const r0 = E.rumboDe(op);
    return elegir(s && s[1] <= 1.6 ? OCHO.map(a => ({ x: s[0][0], y: s[0][1], rumbo: E.normal(r0 + a), pts: [[op.x, op.y], s[0]] })) : [], x, y);
  },
  valida: () => ops.length ? null : N().no.lejos,
  zonas: () => { const op = quien(); return op ? marcar(E.sitiosSalto(op).filter(p => !vetado(op, ...p))) : []; },
  hacer: () => { const op = quien(), s = ops[k]; cerrar(true); if (op && s) saltar(op, s).catch(e => console.error('Señores Dragoneros:', e)); },
};
export async function saltar(op, s) {
  if (!puedeSaltar(op)) return false;
  h.snapshot();
  if (!pagarPM(op.team, A.salto)) return false;
  const primera = !(op.used || []).length, pts = [[op.x, op.y], [s.x, s.y]];
  h.animar(op, pts);
  E.saltar(op, s.x, s.y, s.rumbo);
  const tipo = E.enemigosEn(op).length ? 'charge' : 'reposition';
  op.used = [...(op.used || []), tipo];
  contar(N().logSalto(op.name), false);
  h.trasMover(op, [[s.x, s.y]], dist(...pts[0], ...pts[1]), tipo, primera);
  h.redibujar(); await h.asentado();
  return true;
}

/* ---------- entrar en la mesa ---------- */
const ABANICO = [0, 22.5, 45, 67.5, -67.5, -45, -22.5].map(g => g * Math.PI / 180);
export function empezarEntrada(op) {
  const no = E.motivoEntrar(op);
  if (no) { h.hint(N().no[no]); return; }
  empezar(op, 'entradaEX', N().entradaPista(op.name));
}
const colocacionEntrada = {
  ...comun('entradaEX'), nombre: () => { const op = quien(); return op ? op.name : ''; }, coste: () => T.colocar.pa(1),
  ajusta: (x, y) => {
    const op = quien(); if (!op) return [x, y];
    const s = E.sitiosEntrada(op).map(p => [p, dist(p[0], p[1], x, y)]).sort((a, b) => a[1] - b[1])[0], r0 = E.bordeDe(op.team).dentro;
    return elegir(s ? ABANICO.map(a => ({ x: s[0][0], y: s[0][1], rumbo: E.normal(r0 + a) })) : [], x, y);
  },
  valida: () => ops.length ? null : N().no.sinSitio,
  zonas: () => { const op = quien(), b = op && E.bordeDe(op.team), R = op ? opR(op) : 1; return op ? E.sitiosEntrada(op).map(([x, y]) => b.eje === 'x' ? [x - R, y - 0.125, 2 * R, 0.25] : [x - 0.125, y - R, 0.25, 2 * R]) : []; },
  hacer: () => { const op = quien(), s = ops[k]; cerrar(true); if (op && s) pedirYEntrar(op, s).catch(e => console.error('Señores Dragoneros:', e)); },
};
let preguntando = false;
async function pedirYEntrar(op, s) {
  if (preguntando || E.motivoEntrar(op)) return;
  preguntando = true;
  try {
    const junto = E.enemigosEn({ ...op, x: s.x, y: s.y, z: 0, bajoTierra: false }).length > 0, P = T.legion.pide;
    const orden = junto ? 'engage' : await elegirOpcion({ titulo: P.orden, quien: op.name, texto: N().entraTexto, porDefecto: 'no', opciones: [
      { id: 'engage', etiqueta: G.trabarse.es, detalle: N().entraTrabado }, { id: 'conceal', etiqueta: G.ocultarse.es, detalle: N().entraOculto }, { id: 'no', etiqueta: T.vespid.volver }] });
    if (orden === 'no' || E.motivoEntrar(op)) return;
    h.snapshot();
    entrar(op, s.x, s.y, s.rumbo, orden);
  } finally { preguntando = false; h.redibujar(); }
}
// El jinete aparece por su borde (también el de la computadora)
export function entrar(op, x, y, rumbo, orden) {
  E.entrar(op, x, y, rumbo, orden);
  if (!esDeLaIA(op.team)) state.sel = op;
  state.target = null; state.lastShot = null;
  contar(N().logEntra(op.name, orden === 'engage'), false); sonar('ardid'); h.redibujar();
}

/* ---------- movimientos que da una regla ---------- */
ganchosEX.canto = op => new Promise(fin => esDeLaIA(op.team) ? ganchosEX.cantoIA(op).then(fin, fin) : empezarCarrera(op, { canto: cantoQueda(op), titulo: 'Canto letal', fin }));
const cantoQueda = op => { const c = E.carreraDe(op); return c ? Math.max(0, Math.min(E.ADELANTE - c.hecho, E.POR_PUNTO - (op.movPIEX || 0))) : 0; };
ganchosEX.esquivo = async op => {
  if (esDeLaIA(op.team)) return ganchosEX.esquivoIA(op);
  // una carrera de 3″ como mucho con lo que le quede de movimiento, o un giro: los dos gratis
  const antes = op.carreraEX; delete op.carreraEX;
  const corre = E.restante(op, 1, 3) >= 1;
  const que = corre ? await elegirOpcion({ titulo: 'Fantasma esquivo', quien: op.name, texto: N().esquivaTexto, porDefecto: 'no', opciones: [{ id: 'correr', etiqueta: N().esprintar, detalle: N().esquivaCorre }, { id: 'girar', etiqueta: N().girar, detalle: N().esquivaGira }, { id: 'no', etiqueta: N().nada }] }) : 'girar';
  if (que === 'correr') await new Promise(fin => empezarCarrera(op, { max: 3, titulo: 'Fantasma esquivo', fin }));
  else if (que === 'girar') await new Promise(fin => empezarGiro(op, { libre: true, fin }));
  if (antes && !op.carreraEX) op.carreraEX = antes;
};
// Antes de cada pintado: si otra cosa cerró lo que se estaba colocando (quitar la selección), quien espera a que termine sigue adelante
export function soltarColocacionEX() { if (pone && state.mode !== pone.modo) { const p = pone; pone = null; ops = []; if (p.fin) p.fin(false); } }
export function registrarColocacionesEX() {
  registrarColocacion('carreraEX', colocacionCarrera); registrarColocacion('giroEX', colocacionGiro); registrarColocacion('saltoEX', colocacionSalto); registrarColocacion('entradaEX', colocacionEntrada);
  // el alcance sombreado de un jinete es el de su carrera
  alcanceHooks.propio = op => {
    if (!E.esMontado(op)) return undefined;
    if (!E.enMesa(op) || E.motivoEsprintar(op)) return null;
    const g = px(0.25);
    return { uno: marcar(E.carreras(op).filter(s => E.carreraVale(op, s)).map(s => [s.x, s.y])).map(([x, y]) => `M${px(x).toFixed(1)} ${px(y).toFixed(1)}h${g}v${g}h${-g}z`).join(''), dos: '' };
  };
}

/* =========================================== el dibujo =========================================== */
// Una punta de flecha en el borde de la ficha, hacia el frente
function flecha(r, x, y, a, largo) {
  const c = Math.cos(a), s = Math.sin(a), p = (d, l) => `${(x + c * d - s * l).toFixed(1)} ${(y + s * d + c * l).toFixed(1)}`;
  return `M${p(r + largo, 0)}L${p(r - 3, largo * 0.95)}L${p(r + 1, 0)}L${p(r - 3, -largo * 0.95)}Z`;
}
export function dibujarRumbo({ el, g, px: P }, op) {
  if (!E.esMontado(op)) return;
  el('path', { d: flecha(P(opR(op)), P(op.x), P(op.y), E.rumboDe(op), 15), fill: '#ffe6a3', stroke: '#14110e', 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'pointer-events': 'none', 'data-rumbo': op.id, opacity: op.ready ? 1 : 0.6 }, g);
}
// Lo que se está proponiendo: por dónde va y hacia dónde queda mirando
export function dibujarPropuesta({ el, g, px: P }, m) {
  if (m.rumbo === undefined) return;
  const col = m.no ? '#ff5a48' : '#ffe6a3';
  if (m.pts && m.pts.length > 1) {
    const d = 'M' + m.pts.map(([x, y]) => `${P(x).toFixed(1)} ${P(y).toFixed(1)}`).join('L');
    el('path', { d, fill: 'none', stroke: '#14110e', 'stroke-width': 9, 'stroke-linejoin': 'round', 'stroke-opacity': 0.55, 'pointer-events': 'none' }, g);
    el('path', { d, fill: 'none', stroke: col, 'stroke-width': 4, 'stroke-dasharray': '10 6', 'stroke-linejoin': 'round', 'pointer-events': 'none', 'data-carrera': 1 }, g);
  }
  el('path', { d: flecha(P(m.r), P(m.x), P(m.y), m.rumbo, 20), fill: col, stroke: '#14110e', 'stroke-width': 2, 'stroke-linejoin': 'round', 'pointer-events': 'none', 'data-rumbo-nuevo': m.rumbo }, g);
}
const RAYO = 'M13 1L5 13h6l-2 10 10-13h-6z';
const DIBUJO = { vel: RAYO, lamento: 'M12 2a6 6 0 0 1 6 6c0 3-2 4-2 6h-8c0-2-2-3-2-6a6 6 0 0 1 6-6zM8 16h8v2H8zM9 20h6v2H9z', viento: 'M2 9h12a3 3 0 1 0-3-3h2a1 1 0 1 1 1 1H2zM2 13h16a3 3 0 1 1-3 3h2a1 1 0 1 0 1-1H2zM2 17h9v2H2z',
  guardia: 'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z', espiritu: 'M12 21C5 15 2 11 2 7.500A5 5 0 0 1 12 6a5 5 0 0 1 10 1.500C22 11 19 15 12 21z', pred: 'M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z',
  semilla: 'M12 22V12C7 12 4 9 4 3c5 0 8 3 8 8 0-4 3-7 8-7 0 6-3 9-8 9z', mov: 'M4 4l8 8-8 8zM12 4l8 8-8 8z', reserva: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 4v6l4 3-1.200 1.600L11 13V6z' };
const FONDO = { lamento: ['#5a3d7a', '#f0e0ff'], viento: ['#2f6b6b', '#d8fff4'], guardia: ['#7a2d16', '#ffe0c0'], semilla: ['#3f6b22', '#e6ffd0'] };
// En la mesa, siempre a la vista: la Velocidad (a la izquierda) y lo que cambia cómo se le juega. Lo demás, en la franja del agente
export const marcasEX = op => estadosEX(op).filter(e => e.id === 'vel' || FONDO[e.id]).map(e => e.id === 'vel'
  ? { lado: 'izq', fill: e.n === 7 ? '#c9521a' : '#8a6a1c', color: '#fff4d8', d: null, texto: String(e.n), glifo: '»' + e.n, titulo: e.titulo }
  : { lado: 'der', fill: FONDO[e.id][0], color: FONDO[e.id][1], d: DIBUJO[e.id], texto: '', glifo: '◆', titulo: e.titulo });
export const iconosEX = op => estadosEX(op).map(e => ({ k: 'ex:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" d="${DIBUJO[e.id]}"/></svg>`, ini: e.n ?? '', cls: 'enuso', titulo: e.titulo, texto: e.texto }));

/* =========================================== los botones de la barra (accionesHooks.extra) =========================================== */
export function botonesEX(op) {
  if (!mio(op) || !E.esMontado(op)) return [];
  const out = [], S = N().boton, pon = (id, ico, sub, hacer, mas = {}) => out.push({ id: 'ex-' + id, ico, corto: S[id][0], sub, title: S[id][1], hacer, ...mas });
  if (op.reserva) { if (!E.motivoEntrar(op)) pon('entrar', 'emerger', '', () => empezarEntrada(op), { pa: 1, activo: true, primero: true }); return out; }
  const c = E.carreraDe(op);
  if (ardidLibreEX(op.team, A.salto) && puedeSaltar(op)) pon('salto', 'volar', T.acciones.ardidPM(1), () => empezarSalto(op));
  if (!E.motivoGirar(op)) pon('girar', 'girar', '', () => empezarGiro(op), { pa: 1 });
  if (!E.motivoEsprintar(op)) pon(c ? 'seguir' : 'esprintar', 'mover', N().quedan(pulg(E.restante(op, c ? c.dir : 1))), () => empezarCarrera(op), { primero: true, activo: !!c });
  if (E.enPausa(op)) pon('terminar', 'ok', N().gratis, () => { terminarCarrera(op).catch(e => console.error('Señores Dragoneros:', e)); }, { primero: true });
  if (puedePredestinar(op)) pon('predestinar', 'apuntar', N().gratis, () => { predestinar(op); }, { activo: !!op.predEX });
  if (sembrables(op).length) pon('sembrar', 'mision', N().gratis, () => { sembrar(op); });
  if (puedeEspiritu(op)) pon('espiritu', 'habCurar', T.acciones.ardidPM(1), () => usarEspiritu(op));
  return out;
}
