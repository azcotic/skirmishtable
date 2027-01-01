/**
 * Los Mántifex sobre el mapa (reglas en src/game/mantifex.js; ventanas y tiradas en src/ui/mantifex.js).
 *
 * - Marcadores de Túnel: el 0 al acabar el despliegue (pegado al borde de su zona) y, como gambito de los cuatro primeros puntos de
 *   inflexión, el siguiente a 5″ o menos del anterior. Siempre con Colocar / Volver; lo verde es donde cabe.
 * - Excavar para salir: lo verde son los sitios del TÚNEL donde cabe la peana (también junto a enemigos); se toca uno y se confirma.
 * - El dibujo del TÚNEL, por debajo de marcadores y fichas, y las caras de los que están bajo tierra junto al marcador 0 (se tocan
 *   para elegirlos; también salen en la barra de abajo cuando no hay nadie elegido).
 */
import { TEAMCOL, TEAMNAME } from '../config.js';
import { T } from '../i18n/es.js';
import { BH, BW, KINDS, MAP, OPS, OBJECTIVES } from '../engine/world.js';
import { dist, opR, px } from '../engine/geometry.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { paUnica, puedeUnica } from '../game/unicas.js';
import * as M from '../game/mantifex.js';
import { h, salirDelTunel, trayMX } from './mantifex.js';
import { proponer } from './colocar.js';
import { vista } from './vista.js';
import { state } from '../state.js';
import { retrato } from '../view3d/units.js';
import { esDeLaIA } from './control.js';
import { mayControl } from '../net/sync.js';
import { porQueNoActua } from './turno.js';
import { sonar } from './sonido.js';

const N = () => T.mantifex;
const propio = s => mayControl({ team: s }) && !esDeLaIA(s);

/* =========================================== salir del TÚNEL =========================================== */
let quien = null;
const opSalida = () => OPS.find(o => o.id === quien) || null;
export function empezarSalida(op) {
  quien = op.id; state.mode = 'salidaMX'; state.drag = null; state.target = null; state.propuesta = null;
  h.hint(N().salidaPista(op.name));
  vista.aMapa2D(); h.redibujar();
}
export const colocacionSalida = {
  tipo: 'ficha', nombre: () => N().salidaNombre,
  coste: () => { const op = opSalida(), n = op ? paUnica(op, 'excavar') : 1; return n ? T.colocar.pa(n) : ''; },
  forma: () => { const op = opSalida(); return op ? { r: opR(op) } : {}; },
  ajusta: (x, y) => { const op = opSalida(); return (op && M.salidaCercana(op, x, y, 1.6)) || [x, y]; },
  valida: (x, y) => { const op = opSalida(); return !op ? ' ' : M.aTunel(x, y, op.team) > opR(op) + 1e-6 ? N().salidaFuera : M.cabeEn(op, x, y) ? null : N().salidaNoCabe; },
  zonas: () => { const op = opSalida(); return op ? M.sitiosSalida(op).map(([x, y]) => [x - 0.125, y - 0.125, 0.25, 0.25]) : []; },
  volver: () => { quien = null; state.mode = null; h.hint(T.ayuda.inicio); },
  hacer: (x, y) => {
    const op = opSalida();
    quien = null; state.mode = null; h.hint(T.ayuda.inicio);
    if (op && puedeUnica(op, 'excavar', OPS, trayMX()).ok) { salirDelTunel(op, x, y); sonar('ardid'); }
  },
};
// Con un agente bajo tierra elegido, tocar el mapa ya propone por dónde sale. true si el toque se usó
export function tocarBajoTierra(op, x, y) {
  if (!op || !op.bajoTierra) return false;
  const no = porQueNoActua(op), p = puedeUnica(op, 'excavar', OPS, trayMX());
  if (!mayControl(op) || no || !p.ok) { h.hint(no || T.unicas.motivo[p.motivo] || N().tagBajo); return true; }
  empezarSalida(op); proponer('salidaMX', x, y);
  return true;
}

/* =========================================== los marcadores =========================================== */
let tunel = null;                                       // { s, fin }: quién está colocando y qué hacer al acabar
const ponerMarca = (s, x, y) => {
  const t = trayMX(), n = M.siguienteTunel(s), m = n === null ? null : nuevoMarcador('tunel', x, y, { equipo: s, datos: { n } }, t.marcadores || []);
  if (!m) return false;
  t.marcadores = [...(t.marcadores || []), m];
  if (n > 0) t.tunelTP = [0, 1].map(i => i === s ? t.tp : (t.tunelTP || [])[i] ?? null);
  h.registro(N().logTunel(TEAMNAME[s], n), true, true);
  return true;
};
export const faltaTunel0 = () => [0, 1].filter(s => M.juegaMX(s) && M.siguienteTunel(s) === 0);
// ¿Puede colocar este punto de inflexión el siguiente? (gambito, en los cuatro primeros)
export const tieneTunel = s => !!trayMX() && M.juegaMX(s) && trayMX().tp <= 4 && (M.siguienteTunel(s) !== null || tunelUsado(s));
export const tunelUsado = s => (trayMX().tunelTP || [])[s] === trayMX().tp;
let sitios = { clave: '', l: [] };
function sitiosTunel(s) {
  const m = M.marcasTunel(s), ult = m[m.length - 1], clave = [MAP && MAP.name, s, m.length, ult && ult.x, ult && ult.y].join();
  if (sitios.clave === clave) return sitios.l;
  let l = [];
  if (!ult) l = M.sitiosTunel0(s);
  else for (let y = ult.y - 5; y <= ult.y + 5; y += 0.25) for (let x = ult.x - 5; x <= ult.x + 5; x += 0.25) if (!M.motivoTunel(s, x, y)) l.push([x, y]);
  sitios = { clave, l };
  return l;
}
// Pide el siguiente marcador en el mapa. fin(true | false): colocado o no (el 0 no se puede dejar para luego)
export function pedirTunel(s) {
  return new Promise(resolve => {
    const n = M.siguienteTunel(s);
    if (n === null) { resolve(false); return; }
    tunel = { s, fin: resolve };
    state.sel = null; state.target = null; state.mode = 'tunelMX';
    h.hint(n ? N().tunelPista(n) : N().tunel0Pista);
    vista.aMapa2D();
    if (n) h.redibujar(); else proponer('tunelMX', ...centro0(s));
  });
}
function centro0(s) {
  const l = M.sitiosTunel0(s);
  return l[Math.floor(l.length / 2)] || M.ajustaTunel(s, BW / 2, BH / 2);
}
const cerrarTunel = ok => { const t = tunel; tunel = null; state.mode = null; h.hint(T.ayuda.inicio); if (t) t.fin(ok); };
export const colocacionTunel = {
  tipo: 'tunel', nombre: () => tunel ? N().tunelNombre(M.siguienteTunel(tunel.s)) : '',
  ajusta: (x, y) => {
    if (!tunel) return [x, y];
    const p = M.ajustaTunel(tunel.s, x, y);
    if (!M.motivoTunel(tunel.s, ...p)) return p;
    let mejor = p, dm = 1.5;                              // el sitio libre más cercano
    for (const q of sitiosTunel(tunel.s)) { const d = dist(q[0], q[1], p[0], p[1]); if (d < dm) { dm = d; mejor = q; } }
    return mejor;
  },
  valida: (x, y) => { const m = tunel && M.motivoTunel(tunel.s, x, y); return m ? N().tunelNo[m] : null; },
  alcance: () => { const m = tunel && M.marcasTunel(tunel.s), u = m && m[m.length - 1]; return u ? { x: u.x, y: u.y, r: M.PASO_TUNEL + M.R_TUNEL } : null; },
  zonas: () => tunel ? sitiosTunel(tunel.s).map(([x, y]) => [x - 0.125, y - 0.125, 0.25, 0.25]) : [],
  hacer: (x, y) => { if (!tunel) return; h.snapshot(); const ok = ponerMarca(tunel.s, x, y); if (ok) sonar('ardid'); cerrarTunel(ok); },
  volver: () => {
    if (tunel && M.siguienteTunel(tunel.s) === 0) { h.hint(N().tunel0Obligatorio); setTimeout(() => tunel && proponer('tunelMX', ...centro0(tunel.s)), 0); return; }   // el 0 es obligatorio
    cerrarTunel(false);
  },
};
// El marcador 0 de cada bando de Mántifex, al acabar el despliegue: lo pide a quien juega aquí; el de la computadora, solo
export async function colocarTunel0() {
  for (const s of faltaTunel0()) if (propio(s) && !h.enLinea()) await pedirTunel(s); else tunelSolo(s);
  h.redibujar();
}
// La computadora (o quien se olvidó): el 0, hacia el centro de la mesa; los demás, hacia donde hay más que cazar
export function tunelSolo(s) {
  const n = M.siguienteTunel(s);
  if (n === null) return false;
  const rivales = OPS.filter(o => M.enMesa(o) && o.team !== s);
  let l = sitiosTunel(s);
  if (!l.length) return false;
  const marcas = M.marcasTunel(s), ult = marcas[marcas.length - 1];
  const vale = ([x, y]) => {
    let v = 0;
    for (const o of rivales) { const d = dist(x, y, o.x, o.y); v += Math.max(0, 9 - d) * (o.ready ? 1 : 0.8) + (d < 3 ? 3 : 0); }
    for (const o of OBJECTIVES) v += Math.max(0, 6 - dist(x, y, o.x, o.y)) * 0.8;
    if (ult) v += dist(x, y, ult.x, ult.y) * 0.8;          // cuanto más largo, mejor
    return v - Math.hypot(x - BW / 2, y - BH / 2) * 0.25;
  };
  l = l.map(p => [p, vale(p)]).sort((a, b) => b[1] - a[1]);
  return ponerMarca(s, ...l[0][0]);
}

/* =========================================== el dibujo =========================================== */
const TIERRA = '#1d0d17', CARNE = '#8a2560', HUESO = '#e6d2a6';
const azar = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
// Los tramos y marcadores de cada bando, con el que se está colocando
function tuneles() {
  const p = state.propuesta && state.propuesta.modo === 'tunelMX' && tunel ? state.propuesta : null;
  return [0, 1].map(s => { const m = M.marcasTunel(s); return { s, m: p && tunel.s === s ? [...m, { x: p.x, y: p.y, nuevo: true, datos: { n: m.length } }] : m }; }).filter(t => t.m.length);
}
// board.js, bajo los marcadores y las fichas
export function dibujarTunel({ el, g, px: P, derecho }) {
  if (!trayMX()) return;
  for (const { s, m } of tuneles()) {
    const capa = el('g', { 'pointer-events': 'none', 'data-tunel': s }, g), R = P(M.R_TUNEL);
    for (let i = 1; i < m.length; i++) {
      const a = m[i - 1], b = m[i], l = { x1: P(a.x), y1: P(a.y), x2: P(b.x), y2: P(b.y), 'stroke-linecap': 'round' }, op = b.nuevo ? 0.55 : 1;
      el('line', { ...l, stroke: TEAMCOL[s], 'stroke-width': 2 * R + 5, opacity: 0.75 * op }, capa);
      el('line', { ...l, stroke: TIERRA, 'stroke-width': 2 * R + 1, opacity: 0.8 * op }, capa);
      el('line', { ...l, stroke: CARNE, 'stroke-width': R * 1.15, opacity: 0.6 * op }, capa);
      // tierra removida: bultos a los lados, siempre los mismos
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      for (let k = 0; k < L * 2.4; k++) {
        const t = 0.55 + azar(i * 50 + k) * (L - 1.1), lado = k % 2 ? 1 : -1, f = M.R_TUNEL * (0.35 + azar(i * 90 + k) * 0.5) * lado;
        el('circle', { cx: P(a.x + ux * t - uy * f), cy: P(a.y + uy * t + ux * f), r: P(0.05 + azar(i * 31 + k) * 0.08), fill: k % 3 ? '#3d2032' : '#b0628f', opacity: 0.85 * op }, capa);
      }
    }
    for (const k of m) {
      const x = P(k.x), y = P(k.y), g2 = derecho(el('g', { 'data-tunel-n': (k.datos || {}).n }, capa), x, y);
      el('circle', { cx: x, cy: y, r: R + 2.5, fill: TIERRA, stroke: TEAMCOL[s], 'stroke-width': 2.5 }, g2);
      el('circle', { cx: x, cy: y, r: R * 0.82, fill: '#0b0508', stroke: CARNE, 'stroke-width': 2, 'stroke-dasharray': `${(R * 0.5).toFixed(1)} 2` }, g2);
      const tx = el('text', { x, y: y + R * 0.42, 'text-anchor': 'middle', fill: HUESO, 'font-family': "'Big Shoulders',sans-serif", 'font-size': Math.max(11, R * 1.25), 'font-weight': 800, transform: 'rotate(0)' }, g2);
      tx.textContent = (k.datos || {}).n;
    }
  }
}
// Dónde van las caras de los que están bajo tierra: en fila a los lados del marcador 0, a lo largo del borde
const RC = 0.52;
export function carasBajoTierra() {
  const out = [];
  for (const s of [0, 1]) {
    const l = M.enterrados(s), m0 = M.marcasTunel(s)[0];
    if (!l.length || !m0) continue;
    const b = M.bordeTunel(s), largo = b.eje === 'y', lejos = b.v > (largo ? BH : BW) / 2, centro = largo ? m0.x : m0.y, max = largo ? BW : BH, fijo = b.dentro ? b.v + M.R_TUNEL + RC + 0.1 : lejos ? (largo ? BH : BW) - RC - 0.05 : RC + 0.05;
    const huecos = [];
    for (let k = 1; huecos.length < l.length && k < 40; k++) for (const lado of [1, -1]) {
      const v = centro + lado * (M.R_TUNEL + RC + 0.12 + (k - 1) * (2 * RC + 0.14));
      if (v >= RC && v <= max - RC && huecos.length < l.length) huecos.push(v);
    }
    l.forEach((op, i) => { const v = huecos[i] ?? centro; out.push({ op, x: largo ? v : fijo, y: largo ? fijo : v, r: RC }); });
  }
  return out;
}
export function dibujarEnterrados({ el, g: padre, px: P, derecho }) {
  if (!trayMX()) return;
  for (const { op, x, y, r } of carasBajoTierra()) {
    const g = el('g', { 'data-oid': op.id, 'data-bajo': op.id, cursor: 'pointer', style: 'touch-action:none' }, padre), X = P(x), Y = P(y), Rr = P(r), sel = state.sel && state.sel.id === op.id;
    el('circle', { cx: X, cy: Y, r: Rr + 6, fill: 'rgba(0,0,0,0)' }, g);
    el('circle', { cx: X, cy: Y, r: Rr, fill: TIERRA, stroke: sel ? '#f5e9d8' : TEAMCOL[op.team], 'stroke-width': sel ? 3.5 : 2.5, 'stroke-dasharray': sel ? 'none' : '5 3' }, g);
    const img = retrato(op), op2 = op.ready ? 0.85 : 0.4;
    if (img) {
      const id = `bajo-${op.id}`;
      el('circle', { cx: X, cy: Y, r: Rr - 2 }, el('clipPath', { id }, g));
      const im = el('image', { x: X - Rr, y: Y - Rr, width: 2 * Rr, height: 2 * Rr, 'clip-path': `url(#${id})`, opacity: op2, 'pointer-events': 'none' }, g);
      im.setAttribute('href', img); derecho(im, X, Y);
    }
    const t = derecho(el('g', { 'pointer-events': 'none' }, g), X, Y);
    if (!img) el('text', { x: X, y: Y + 4, 'text-anchor': 'middle', fill: HUESO, opacity: op2, 'font-family': "'Big Shoulders',sans-serif", 'font-size': 13, 'font-weight': 800, transform: 'rotate(0)' }, t).textContent = op.id;
    // la flecha que sube: está ahí debajo (dorada si aún puede activarse)
    el('path', { d: `M${X + Rr * 0.7} ${Y - Rr * 1.05}l6 7h-3.6v5h-4.8v-5h-3.6z`, fill: op.ready ? '#f0c060' : '#8a7c60', stroke: '#14110e', 'stroke-width': 1.2 }, t);
  }
}
// La ficha de Veneno de los Mántifex sobre quien la tiene (board.js, renderOps): una gota
export function dibujarVenenoMX({ el, g: padre, px: P, derecho }, op) {
  if (op.venenoMX !== 0 && op.venenoMX !== 1) return;
  const x = P(op.x - opR(op) * 0.82), y = P(op.y - opR(op) * 0.82), g = derecho(el('g', { 'pointer-events': 'none', 'data-veneno-mx': op.id }, padre), P(op.x), P(op.y));
  el('circle', { cx: x, cy: y, r: 8.5, fill: '#4a1236', stroke: '#14110e', 'stroke-width': 1.4 }, g);
  el('path', { d: `M${x} ${y - 6.2}c1 3.2 4 4.8 4 7.4a4 4 0 0 1-8 0c0-2.6 3-4.2 4-7.4z`, fill: '#b7f04a' }, g);
}
// Los tramos para la mesa 3D (table3d.js): [{ x1, y1, x2, y2, ancho }]
export const tramosTunel = () => trayMX() ? tuneles().flatMap(({ s, m }) => m.slice(1).map((b, i) => ({ s, x1: m[i].x, y1: m[i].y, x2: b.x, y2: b.y, ancho: 2 * M.R_TUNEL }))) : [];

/* =========================================== los botones =========================================== */
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Sin nadie elegido, la barra enseña a los tuyos que están bajo tierra (acciones.js)
export const barraBajoTierra = {
  html: () => trayMX() ? [0, 1].filter(propio).flatMap(s => M.enterrados(s)).map(o => {
    const r = retrato(o), n = (KINDS[o.kind] || {}).nombre || o.name;
    return `<button class="accion bajo-carta${o.ready ? '' : ' usado'}" data-bajo="${o.id}" style="--eq:${TEAMCOL[o.team]}" title="${esc((o.reserva ? T.legion : N()).elegirBajo(n))}" aria-label="${esc((o.reserva ? T.legion : N()).elegirBajo(n))}">` +
      `<span class="ac-ico">${r ? `<img src="${esc(r)}" alt="" draggable="false">` : `<b>${esc(o.id)}</b>`}</span><span class="ac-txt">${esc(n.split(' ')[0])}</span></button>`;
  }).join('') : '',
};
// El botón de Excavar en la barra del agente (accionesHooks.extra)
export function botonesMX(op) {
  if (!M.esMX(op) || !op.ready || !propio(op.team) || porQueNoActua(op)) return [];
  const p = puedeUnica(op, 'excavar', OPS, trayMX());
  if (!p.ok) return [];
  return [{ id: 'excavar', ico: op.bajoTierra ? 'emerger' : 'excavar', corto: op.bajoTierra ? N().salirCorto : N().bajarCorto, title: op.bajoTierra ? N().salirTitulo : N().bajarTitulo,
    pa: paUnica(op, 'excavar') || undefined, activo: !!op.bajoTierra, hacer: () => h.usarUnica(op, 'excavar') }];
}
