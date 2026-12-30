/**
 * La Legión de los Condenados sobre el mapa (reglas en src/game/legion.js; ventanas y tiradas en src/ui/legion.js).
 *
 * - Marcadores de Manifestación: gambito de los tres primeros puntos de inflexión, dos cada vez. Con Colocar / Volver; lo verde es el
 *   alcance de manifestación.
 * - Materializarse: con un agente de la reserva elegido (sus caras salen en la barra cuando no hay nadie elegido), lo verde son los sitios
 *   donde puede aparecer. Al confirmar se piden, si hace falta, la orden, la Venganza llameante y el marcador que se retira; hasta
 *   responderlo todo no se gasta nada.
 * - El dibujo de los marcadores, la marca del nivel de Piromortis en cada ficha y los botones de la barra.
 */
import { TEAMCOL, TEAMNAME } from '../config.js';
import { G, T, pulg } from '../i18n/es.js';
import { BH, BW, MAP, OBJECTIVES, OPS } from '../engine/world.js';
import { dist, opR, px } from '../engine/geometry.js';
import { nuevoMarcador } from '../game/marcadores.js';
import * as L from '../game/legion.js';
import { alternarFormas, contar, estadosLC, formasAhora, h, maxFormas, puedeFormas, puedeVexila, trayLC, usarVexila } from './legion.js';
import { proponer } from './colocar.js';
import { elegirOpcion } from './tirada.js';
import { vista } from './vista.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { mayControl } from '../net/sync.js';
import { porQueNoActua } from './turno.js';
import { sonar } from './sonido.js';
import { vibrar } from './tacto.js';

const N = () => T.legion;
const mio = op => !!op && L.esLC(op) && op.alive && op.ready && mayControl(op) && !esDeLaIA(op.team) && !porQueNoActua(op);

/* =========================================== materializarse =========================================== */
let quien = null;
const llega = () => OPS.find(o => o.id === quien) || null;
export function empezarLlegada(op) {
  const no = L.motivoMaterializar(op);
  if (no) { h.hint(N().no[no]); return; }
  quien = op.id; state.mode = 'llegadaLC'; state.drag = null; state.target = null; state.propuesta = null;
  h.hint(N().llegadaPista(op.name));
  vista.aMapa2D(); h.redibujar();
}
export const colocacionLlegada = {
  tipo: 'ficha', nombre: () => { const op = llega(); return op ? op.name : ''; }, coste: () => T.colocar.pa(1),
  forma: () => { const op = llega(); return op ? { r: opR(op) } : {}; },
  ajusta: (x, y) => { const op = llega(); return (op && L.llegadaCercana(op, x, y, 1.6)) || [x, y]; },
  valida: (x, y) => { const op = llega(), m = op && L.motivoLlegada(op, x, y); return !op ? ' ' : m ? N().sitioNo[m] : null; },
  zonas: () => { const op = llega(); return op ? L.sitiosLlegada(op).map(([x, y]) => [x - 0.125, y - 0.125, 0.25, 0.25]) : []; },
  volver: () => { quien = null; state.mode = null; h.hint(T.ayuda.inicio); },
  hacer: (x, y) => {
    const op = llega();
    quien = null; state.mode = null; h.hint(T.ayuda.inicio);
    if (op && !L.motivoMaterializar(op)) pedirYLlegar(op, x, y).catch(e => console.error('Legión de los Condenados:', e));
  },
};
let preguntando = false;
async function pedirYLlegar(op, x, y) {
  if (preguntando) return;
  preguntando = true;
  const volver = { id: 'no', etiqueta: T.vespid.volver }, P = N().pide, d = { orden: 'engage', marca: null, espectro: null };
  try {
    if (L.eligeOrden(op, x, y)) {
      d.orden = await elegirOpcion({ titulo: P.orden, quien: op.name, texto: P.ordenTexto, porDefecto: 'no', opciones: [
        { id: 'engage', etiqueta: G.trabarse.es, detalle: P.trabarse }, { id: 'conceal', etiqueta: G.ocultarse.es, detalle: P.ocultarse }, volver] });
      if (d.orden === 'no') return;
    }
    if (L.claveLC(op) === 'espectro') {
      const v = await elegirOpcion({ titulo: P.venganza, quien: op.name, texto: P.venganzaTexto, porDefecto: 'no', opciones: [
        ...(L.puedeSubir(op) ? [{ id: 'nivel', etiqueta: P.nivel(L.nivel(op) + 1), detalle: P.nivelDet(L.nivel(op) + 1) }] : []),
        { id: 'correr', etiqueta: P.correr, detalle: P.correrDet }, { id: 'nada', etiqueta: P.nada, detalle: P.nadaDet }, volver] });
      if (v === 'no') return;
      d.espectro = v === 'nada' ? null : v;
    }
    const cerca = L.marcasEn(op, x, y), marcas = L.enSuZona(op, x, y) ? L.marcasManif(op.team) : cerca;
    if (marcas.length > 1) {
      const v = await elegirOpcion({ titulo: P.marca, quien: op.name, texto: P.marcaTexto, porDefecto: 'no',
        opciones: [...marcas.map(m => ({ id: m.id, etiqueta: P.marcaN(numero(m)), detalle: P.marcaA(pulg(+dist(x, y, m.x, m.y).toFixed(1))) })), volver] });
      if (v === 'no') return;
      d.marca = v;
    }
    if (!op.alive || L.motivoMaterializar(op) || L.motivoLlegada(op, x, y)) return;
    h.snapshot();
    await llegar(op, x, y, d);
  } finally { preguntando = false; h.redibujar(); }
}
// El agente aparece (también el de la computadora: src/ui/legion-ia.js). Después, la Vexila Mortis
export async function llegar(op, x, y, d) {
  const r = L.materializar(op, x, y, d);
  if (!esDeLaIA(op.team)) { state.sel = op; state.moveType = op.used.includes('dash') ? 'reposition' : 'dash'; }
  state.target = null; state.lastShot = null;
  contar(N().logLlega(op.name, L.enSuZona(op, op.x, op.y), op.order === 'engage', op.used.includes('dash')));
  if (r.usados.length) h.registro(N().logUsados(r.usados.length), false);
  sonar('ardid'); vibrar([20, 40, 60]);
  h.redibujar(); destello(op);
  if (!h.enLinea()) await h.ventana('materializa', { op });
  h.redibujar();
}
// Unas llamas donde apareció
function destello(op) {
  const g = document.querySelector(`#board [data-oid="${op.id}"]`);
  if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const [k, v] of Object.entries({ cx: px(op.x), cy: px(op.y), r: px(opR(op)) + 4, fill: 'none', stroke: '#ff7a2a', 'stroke-width': 7, class: 'lc-destello', 'pointer-events': 'none' })) c.setAttribute(k, v);
  g.appendChild(c); setTimeout(() => c.remove(), 900);
}
// Con uno de la reserva elegido, tocar el mapa ya propone dónde aparece. true si el toque se usó
export function tocarReserva(op, x, y) {
  if (!op || !op.reserva) return false;
  const no = porQueNoActua(op), m = L.motivoMaterializar(op);
  if (!mayControl(op) || no || m) { h.hint(no || (m && N().no[m]) || N().estado.reserva[1]); return true; }
  empezarLlegada(op); proponer('llegadaLC', x, y);
  return true;
}

/* =========================================== los marcadores =========================================== */
let pide = null;                                        // { s, fin }: quién coloca y qué hacer al acabar
const numero = m => L.marcasManif(m.equipo).findIndex(k => k.id === m.id) + 1;
function poner(s, x, y) {
  const t = trayLC(), m = nuevoMarcador('manifestacion', x, y, { equipo: s }, t.marcadores || []);
  if (!m) return false;
  t.marcadores = [...(t.marcadores || []), m];
  L.anotar('manifLC', s, L.cuenta('manifLC', s) + 1);
  h.registro(N().logManif(TEAMNAME[s], L.cuenta('manifLC', s)), true, true);
  return true;
}
// Pide en el mapa los que falten de este punto de inflexión, uno tras otro. fin(): al acabar o al volver atrás
export async function pedirManifestacion(s) {
  while (L.faltanMarcas(s) > 0) {
    if (!L.sitiosManif(s).length) { h.hint(N().manifSinSitio); return; }
    const ok = await new Promise(fin => {
      pide = { s, fin };
      state.sel = null; state.target = null; state.mode = 'manifLC';
      h.hint(N().manifPista(L.cuenta('manifLC', s) + 1, pulg(L.alcanceManif())));
      vista.aMapa2D(); h.redibujar();
    });
    if (!ok) return;
  }
}
const cerrar = ok => { const p = pide; pide = null; state.mode = null; h.hint(T.ayuda.inicio); if (p) p.fin(ok); };
export const colocacionManif = {
  tipo: 'manifestacion', nombre: () => pide ? N().manifNombre(L.cuenta('manifLC', pide.s) + 1) : '',
  ajusta: (x, y) => {
    if (!pide || !L.motivoManif(pide.s, x, y)) return [x, y];
    let mejor = [x, y], dm = 1.6;
    for (const q of L.sitiosManif(pide.s)) { const d = dist(q[0], q[1], x, y); if (d < dm) { dm = d; mejor = q; } }
    return mejor;
  },
  valida: (x, y) => { const m = pide && L.motivoManif(pide.s, x, y); return m ? N().manifNo[m] : null; },
  zonas: () => pide ? L.sitiosManif(pide.s).map(([x, y]) => [x - 0.125, y - 0.125, 0.25, 0.25]) : [],
  hacer: (x, y) => { if (!pide) return; h.snapshot(); const ok = poner(pide.s, x, y); if (ok) sonar('ardid'); cerrar(ok); },
  volver: () => cerrar(false),
};
// La computadora: cerca de los objetivos que puede disputar al aparecer y hacia el enemigo; los dos separados
export function manifestacionSola(s) {
  while (L.faltanMarcas(s) > 0) {
    const l = L.sitiosManif(s);
    if (!l.length) return;
    const ya = L.marcasManif(s), rivales = OPS.filter(o => L.enMesa(o) && o.team !== s);
    const vale = ([x, y]) => {
      let v = Math.random() * 0.4;
      for (const o of OBJECTIVES) { const d = dist(x, y, o.x, o.y); v += Math.max(0, 7 - d) * 0.7 + (d > 1 && d < 2.6 ? 2 : 0); }
      for (const e of rivales) { const d = dist(x, y, e.x, e.y); v += Math.max(0, 14 - d) * 0.12 - (d < 3 ? 1.5 : 0); }
      for (const m of ya) v -= Math.max(0, 6 - dist(x, y, m.x, m.y)) * 1.1;
      return v - Math.hypot(x - BW / 2, y - BH / 2) * 0.12;
    };
    const mejor = l.map(p => [p, vale(p)]).sort((a, b) => b[1] - a[1])[0][0];
    if (!poner(s, ...mejor)) return;
  }
}

/* =========================================== el dibujo =========================================== */
const LLAMA = 'M12.6 1.5c.8 4.2 5.9 6.6 5.9 12.6a6.5 6.5 0 0 1-13 0c0-3.3 1.7-4.9 2.8-6.7.5 1.7 1.3 2.3 2.1 2.4.5-3.2.7-5.6 2.2-8.3z';
// Un marcador de Manifestación (board.js): brasa con una llama y su número
export function dibujarManifestacion({ el, g: padre, px: P, derecho }, m) {
  const x = P(m.x), y = P(m.y), r = P(m.r), g = derecho(el('g', { 'pointer-events': 'none', 'data-manif': m.id || 'nuevo' }, padre), x, y), n = m.id ? numero(m) : 0;
  el('circle', { cx: x, cy: y, r: r + 3, fill: '#120806', stroke: TEAMCOL[m.equipo] || '#ff7a2a', 'stroke-width': 2.5 }, g);
  el('circle', { cx: x, cy: y, r: r, fill: '#3a0f06' }, g);
  const k = r * 1.9 / 24;
  el('path', { d: LLAMA, fill: '#ff7a2a', transform: `translate(${(x - 12 * k).toFixed(1)} ${(y - 12.4 * k).toFixed(1)}) scale(${k.toFixed(3)})` }, g);
  if (n) el('text', { x, y: y + r * 0.62, 'text-anchor': 'middle', fill: '#fff4e0', stroke: '#120806', 'stroke-width': 2.4, 'paint-order': 'stroke', 'font-family': "'Big Shoulders',sans-serif", 'font-size': Math.max(11, r * 1.15), 'font-weight': 800, transform: 'rotate(0)' }, g).textContent = n;
}
// Marcas de las fichas del mapa (marcasAgente de board.js): el nivel de Piromortis, siempre; la Vexila, mientras dure
const COLOR = ['#5a4a3c', '#8a4a1c', '#b5541a', '#d8641a', '#ff3d1f'];
export const marcasLC = op => estadosLC(op).filter(e => e.id === 'nivel' || e.id === 'vexila').map(e => e.id === 'nivel'
  ? { lado: 'izq', fill: COLOR[e.n], color: '#fff4e0', d: null, texto: String(e.n), glifo: '♨' + e.n, titulo: e.titulo }
  : { lado: 'der', fill: '#2b2320', color: '#ffb04a', d: 'M6 2h2v20H6zM8 3h10l-2.5 4L18 11H8z', texto: '', glifo: '⚑', titulo: e.titulo });
const ICO = { nivel: LLAMA, reserva: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 4v6l4 3-1.2 1.6L11 13V6z', vexila: 'M6 2h2v20H6zM8 3h10l-2.5 4L18 11H8z', rencor: 'M12 2l2.6 6.6L21 7l-3.4 5.6L22 17l-6.6.4L12 23l-3.4-5.6L2 17l4.4-4.4L3 7l6.4 1.6z' };
// Para la franja del agente elegido (agentesel.js): los mismos estados, como iconos que se explican al tocarlos
export const iconosLC = op => estadosLC(op).map(e => ({ k: 'lc:' + e.id, ico: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path class="r" fill="currentColor" d="${ICO[e.id]}"/></svg>${e.n ? `<i class="as-ini lc-n" aria-hidden="true">${e.n}</i>` : ''}`, cls: 'enuso', titulo: e.titulo, texto: e.texto }));
// Formas espectrales preparada: hasta dónde llega (capasMapa de board.js)
export function capasLC() {
  const op = state.sel;
  if (!MAP || !op || state.atraviesa !== op.id || !L.esLC(op) || !puedeFormas(op) || (state.drag && state.drag.active)) return [];
  const r = px(maxFormas(op, state.moveType)), x = px(op.x), y = px(op.y);
  return [{ d: `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, fill: '#ff7a2a', opacidad: 0.12, borde: '#ff9a4a', nombre: 'formas' }];
}

/* =========================================== los botones de la barra (accionesHooks.extra) =========================================== */
export function botonesLC(op) {
  if (!mio(op)) return [];
  if (op.reserva) return L.motivoMaterializar(op) ? [] : [{ id: 'llegar', ico: 'emerger', corto: N().llegarCorto, title: N().llegarTitulo, pa: 1, activo: true, primero: true, hacer: () => empezarLlegada(op) }];
  const out = [];
  if (puedeVexila(op)) out.push({ id: 'vexila', ico: 'habilidad', corto: N().vexilaCorto, title: N().vexilaTitulo(L.nivel(op) + 1), hacer: () => usarVexila(op) });
  if (formasAhora(op)) out.push({ id: 'formas', ico: 'etereo', corto: N().formasCorto, title: N().formasTitulo, activo: state.atraviesa === op.id, hacer: () => alternarFormas(op) });
  return out;
}
