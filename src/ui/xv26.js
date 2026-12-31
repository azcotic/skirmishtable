/**
 * Las Exoarmaduras XV26 Sigilo en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y dados a la vista. Las reglas puras (Campos de
 * sigilo, Kauyon, marcadores telemétricos, drones) están en src/game/xv26.js; lo que se toca y se dibuja en el mapa, en src/ui/xv26-mapa.js;
 * la computadora, en src/ui/xv26-ia.js. Textos en src/i18n/es.js (T.xv26, T.ardidDesc, T.equipo, T.unicas).
 *
 * Ardides de estrategia: Cazadores pacientes y Contramedidas de oleada holográfica (cambian el arma), Vínculos de unidad (al activarse) y
 *   Preparar emboscada (inicio.js coloca el marcador; se ofrece al disparar a quien esté al lado y solo así sea blanco válido).
 * De tiroteo: Retropropulsores vectorizados (al cargar un enemigo), Camuflaje fantasmal (al acabar la activación), Propulsores al máximo (botón
 *   de la barra; el PM se paga al confirmar el movimiento) y Protocolos de salvamento (al elegir blanco).
 * Equipo: Multiapuntadores (al elegir blanco), Interferidores de redes (gambito), Filtros solnegro (cambian el arma) y Selectores (reaccionar oculto).
 * Fichas: Controlador de Dron (gambito), Marcador telemétrico concentrado, Protocolos de encubrimiento, Granadero (src/game/granadas.js), Lanzador de
 *   electrobengalas, Baliza, Pack de sensores, Interferir sistemas, Lanzador de granada de fotones y Dron.
 * Lo que pide decisiones a mitad de una tirada o en el turno del rival solo ocurre fuera de línea, como en los demás comandos.
 */
import { OPS, OBJECTIVES } from '../engine/world.js';
import { TEAMNAME, WPN } from '../config.js';
import { d6, distanciaRegla, isInjured } from '../engine/dice.js';
import { aturdir } from '../engine/efectos.js';
import { opGap, opR } from '../engine/geometry.js';
import { enControl } from '../engine/control.js';
import { foesNear } from '../engine/engage.js';
import { clampPath, nearestFree, opLayer, planRoute, useBase, verticalGratis } from '../engine/movement.js';
import { SHOT_KINDS } from '../engine/shots.js';
import { RULES } from '../rules/index.js';
import { ajustesCoste, alMover, blancoConArdid, blancoValidoCon, buscadoraAplica, enZonaDeControl, puede, reaccionaOculto, vetoAccion } from '../game/acciones.js';
import { MOMENTOS, activar, candidatos, registrarDisparador } from '../game/disparadores.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { UNICAS, alcanceUnica, objetivosUnica, paExtraUnica, paUnica, vetoUnica } from '../game/unicas.js';
import * as X from '../game/xv26.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { ganchos } from './saurios-plan.js';
import { elegirOpcion, ensenarDado } from './tirada.js';
import { sonar } from './sonido.js';

const A = X.ARDID_XV, N = () => T.xv26;
const { esXV, claveXV, esDronXV, xvNoDron, enMesa, activoXV, equipoXV, usadoPI, marcarPI } = X;
export const COSTE_XV = 1;

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, enLinea: () => false, controla: () => true, ventana: async () => [], asentado: async () => {},
  revisar: () => {}, secundarios: () => [], misionLibre: () => false, mision: () => null };
export function conectarXV(t, ayudas) { tray = t; Object.assign(h, ayudas); X.conectarReglasXV(t); }
export const trayXV = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreXV = (s, n) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= COSTE_XV;
const volver = () => ({ id: 'no', etiqueta: T.vespid.volver });
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` });
// lo que se pagó y al final no se hizo
function devolver(s, n) { tray.ardidesT[s] = tray.ardidesT[s].filter(x => x !== n); tray.cp[s] += COSTE_XV; h.registro(T.estrategia.logDevuelto(TEAMNAME[s], n)); }

/* =========================================== lo que puede y no puede cada uno =========================================== */
ajustesCoste.push((op, accion, coste) => accion === 'fallBack' && X.enSigilo(op) ? coste - 1 : undefined);            // Campos de sigilo
const encubierto = op => claveXV(op) === 'infiltrador' && op.order === 'conceal' && !!op.reaccion;
vetoAccion.push(op => op.selectorXV ? null : encubierto(op) ? 'encubrimientoXV' : null);
vetoAccion.push((op, accion) => op.selectorXV && accion !== 'shoot' ? 'selectorXV' : null);
vetoUnica.push((op, id) => {
  if (!esXV(op) || !UNICAS[id]) return null;
  if (op.selectorXV) return 'selectorXV';
  if (esDronXV(op) && !X.libreXV(op) && id !== 'fotonesXV') return 'dronXV';
  if (encubierto(op) && !UNICAS[id].mision) return 'encubrimientoXV';
  if (id === 'fotonesXV' && esDronXV(op) && claveXV(op) !== 'dronCombate') return 'dronXV';
  return null;
});
paExtraUnica.push((op, id) => id === 'interferirXV' && op.order === 'conceal' ? 1 : 0);

/* =========================================== reaccionar =========================================== */
const encubreMision = op => claveXV(op) === 'infiltrador' && op.order === 'conceal' && h.misionLibre(op);             // Protocolos de encubrimiento
reaccionaOculto.push(op => X.enSigilo(op) && !h.enLinea() && (X.conSelectores(op) || encubreMision(op)));
export const textoReaccionXV = op => !X.enSigilo(op) ? null : X.conSelectores(op) ? N().reaccionaDispara : N().reaccionaMision;
// Al empezar a reaccionar oculto (reaccion.js): con Selectores pasa a trabarse y solo dispara; el Infiltrador también puede quedarse oculto
export async function alReaccionarXV(op) {
  if (!X.enSigilo(op)) return;
  const tira = X.conSelectores(op), mision = encubreMision({ ...op, reaccion: false });
  let id = tira ? 'tira' : 'mision';
  if (tira && mision && !esDeLaIA(op.team)) id = await elegirOpcion({ titulo: N().reaccionTitulo, quien: op.name, texto: N().reaccionTexto, porDefecto: 'tira',
    opciones: [{ id: 'tira', etiqueta: T.equipo.nombre.selectoresXV, detalle: N().reaccionaDispara }, { id: 'mision', etiqueta: N().encubrimiento, detalle: N().reaccionaMision }] });
  if (id !== 'tira') return;
  op.order = 'engage'; op.selectorXV = true;
  h.registro(N().logSelector(op.name), true);
  h.redibujar();
}

/* =========================================== al elegir blanco =========================================== */
MOMENTOS.push('cargaXV');
const barrido = a => (WPN[a.weapon] || {}).name === X.ARMA_BARRIDO;
const contraXV = ctx => !ctx.combate && ctx.a.team !== ctx.b.team && esXV(ctx.b);
// Marcador telemétrico concentrado: gasta la marca y mejora 1 el Impactar en esta acción
registrarDisparador({
  id: 'telemetriaXV', ardid: 'Marcador telemétrico concentrado', momento: 'elegirBlanco', gratis: true, deFicha: true,
  quien: ctx => ctx.a.team, condicion: ctx => !ctx.combate && esXV(ctx.a) && X.telemetriaDe(ctx.a.team, ctx.b) && !(WPN[ctx.a.weapon] || {}).granada, ia: () => true,
  efecto: ctx => { delete ctx.b.telemetriaXV; ctx.a.telemetriaAhora = true; h.registro(N().logTelemetriaUsa(ctx.a.name, ctx.b.name), true); },
});
// Multiapuntadores: Ráfaga 2″, o 3″ contra un solo blanco secundario
const conSecundarios = (ctx, d) => h.secundarios(ctx.a, ctx.b, X.conRafaga(WPN[ctx.a.weapon], d), ctx.shot || {});
registrarDisparador({
  id: 'multiXV', ardid: 'Multiapuntadores XV26', momento: 'elegirBlanco', gratis: true, deFicha: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && esXV(ctx.a) && equipoXV(ctx.a.team, 'multiapuntadoresXV') && !usadoPI('multiTP', ctx.a.team) && barrido(ctx.a) && conSecundarios(ctx, 3).length > conSecundarios(ctx, 1).length,
  ia: () => true,
  efecto: async ctx => {
    const dos = conSecundarios(ctx, 2), tres = conSecundarios(ctx, 3), nombre = l => l.map(s => OPS.find(o => o.id === s.id)).map(o => `${o.id} ${o.name}`);
    let id = dos.length >= 2 || dos.length >= tres.length ? '2' : tres.find(s => !dos.some(q => q.id === s.id)).id;
    if (!esDeLaIA(ctx.a.team)) id = await elegirOpcion({ titulo: T.equipo.nombre.multiapuntadoresXV, quien: ctx.a.name, texto: N().multiTexto, porDefecto: '2',
      opciones: [{ id: '2', etiqueta: N().multiDos, detalle: dos.length ? nombre(dos).join(', ') : N().multiNadie }, ...tres.map(s => ({ id: s.id, etiqueta: N().multiTres, detalle: nombre([s])[0] }))] });
    marcarPI('multiTP', ctx.a.team);
    const d = id === '2' ? 2 : 3;
    ctx.arma = w => X.conRafaga(w, d);
    if (d === 3) ctx.solo = id;
    h.registro(N().logMulti(ctx.a.name, d), true);
  },
});
// Lanzador de electrobengalas: el Faro Celeste ofusca a los suyos cercanos mientras dure esa acción de Disparar
registrarDisparador({
  id: 'bengalaXV', ardid: 'Lanzador de electrobengalas', momento: 'elegirBlanco', gratis: true, deFicha: true,
  quien: ctx => ctx.b.team,
  condicion: ctx => {
    if (!contraXV(ctx) || esDronXV(ctx.b) || usadoPI('bengalaTP', ctx.b.team)) return false;
    const f = X.deClave(ctx.b.team, 'faro');
    if (!f || enZonaDeControl(f, OPS).length || opGap(f, ctx.b) > X.ALCANCE_BENGALA + 1e-9 || opGap(ctx.a, ctx.b) <= 2 + 1e-9 || !X.ve(f, ctx.b)) return false;
    return !(ctx.shot && ctx.shot.obscured) || (WPN[ctx.a.weapon] || { rules: [] }).rules.some(r => /^Piercing/.test(r));       // que sirva de algo
  },
  ia: () => true,
  efecto: ctx => {
    const f = X.deClave(ctx.b.team, 'faro');
    marcarPI('bengalaTP', ctx.b.team);
    tray.bengalaXV = { faro: f.id, a: ctx.a.id };
    ctx.reevaluar = true; ctx.primero = true;
    contar(N().logBengala(f.name, ctx.b.name));
  },
});
// Protocolos de salvamento: un dron cercano pasa a ser el blanco, con la cobertura y el ofuscado del original
const escudos = b => X.suyos(b.team).filter(d => esDronXV(d) && opGap(d, b) <= 3 + 1e-9 && X.ve(b, d));
registrarDisparador({
  id: 'salvamentoXV', ardid: A.salvamento, momento: 'elegirBlanco',
  quien: ctx => ctx.b.team,
  condicion: ctx => contraXV(ctx) && xvNoDron(ctx.b) && escudos(ctx.b).length > 0 && !distanciaRegla((WPN[ctx.a.weapon] || { rules: [] }).rules, 'Blast') && !distanciaRegla((WPN[ctx.a.weapon] || { rules: [] }).rules, 'Torrent'),
  ia: ctx => { const w = WPN[ctx.a.weapon]; return !!w && ctx.b.wounds <= (claveXV(ctx.b) === 'shasvre' ? 3 : 2) * Math.max(w.dmgN, w.dmgC); },
  efecto: async ctx => {
    const c = escudos(ctx.b).sort((x, y) => (claveXV(x) === 'telemetrico' ? 1 : 0) - (claveXV(y) === 'telemetrico' ? 1 : 0) || y.wounds - x.wounds);
    let d = c[0];
    if (c.length > 1 && !esDeLaIA(ctx.b.team)) { const id = await elegirOpcion({ titulo: A.salvamento, quien: ctx.b.name, texto: N().salvamentoElige, porDefecto: d.id, opciones: c.map(etiqueta) }); d = c.find(o => o.id === id) || d; }
    ctx.sustituto = d; ctx.primero = true;
    contar(N().logSalvamento(d.name, ctx.b.name));
  },
});
// Preparar emboscada: contra un oculto a cubierto junto al marcador, el disparo gana Buscadora y el marcador se retira al acabar
const conBuscadora = w => ({ ...w, rules: [...w.rules.filter(r => !/^Seek/.test(r)), 'Seek'] });
export const emboscadaVale = (a, w, shot) => esXV(a) && !!w && w.type === 'R' && !!shot && !!shot.target && shot.target.team !== a.team && X.juntoAEmboscada(a.team, shot.target)
  && !SHOT_KINDS[shot.kind].valid && !buscadoraAplica(w, shot) && blancoValidoCon(conBuscadora(w), shot);
export const armaConEmboscada = (a, w, shot) => emboscadaVale(a, w, shot) ? conBuscadora(w) : w;
blancoConArdid.push((op, w, shot) => emboscadaVale(op, w, shot));
export async function usarEmboscada(a, w, shot) {
  if (!emboscadaVale(a, w, shot)) return w;
  if (!esDeLaIA(a.team)) {
    const id = await elegirOpcion({ titulo: A.emboscada, quien: a.name, texto: N().emboscadaTexto(shot.target.name), porDefecto: 'no', opciones: [{ id: 'si', etiqueta: N().emboscadaSi, detalle: N().emboscadaDet }, volver()] });
    if (id !== 'si') return null;
  }
  a.emboscadaAhora = true;
  h.registro(N().logEmboscadaUsa(a.name), true);
  return conBuscadora(w);
}
export function quitarEmboscada(s) { tray.marcadores = (tray.marcadores || []).filter(m => !(m.tipo === 'emboscadaXV' && m.equipo === s)); }
// Se acaba la acción de Disparar (también si al final no se tiró)
export function finDisparoXV(a) {
  if (!tray || !a) return;
  delete a.telemetriaAhora;
  if (tray.bengalaXV) delete tray.bengalaXV;
  if (a.emboscadaAhora) { delete a.emboscadaAhora; quitarEmboscada(a.team); h.registro(N().logEmboscadaFin); }
}

/* =========================================== al activarse alguien =========================================== */
// Vínculos de unidad: solo si está lesionado o con la LPA cambiada; no gasta nada, así que pregunta directamente qué ignora
registrarDisparador({
  id: 'vinculosXV', ardid: A.vinculos, momento: 'inicioActivacion', gratis: true, deFicha: true, directo: true,
  quien: ctx => ctx.op.team,
  condicion: ctx => !ctx.op.reaccion && (isInjured(ctx.op) || !!ctx.op.aturdido) && !(ctx.op.vinculoXV && ctx.op.vinculoXV.act === (ctx.op.activaciones || 0)) && X.conVinculo(ctx.op),
  ia: () => true,
  efecto: async ctx => {
    const op = ctx.op;
    let que = esDeLaIA(op.team) && !X.tieneTiro(op) ? 'mover' : 'impactar';
    if (isInjured(op) && !esDeLaIA(op.team)) que = await elegirOpcion({ titulo: A.vinculos, quien: op.name, texto: N().vinculosTexto, porDefecto: 'impactar',
      opciones: [{ id: 'impactar', etiqueta: N().vinculosImpactar }, { id: 'mover', etiqueta: N().vinculosMover }] }) || 'impactar';
    const lpa = !!op.aturdido;
    op.vinculoXV = { act: op.activaciones || 0, que };
    if (lpa) op.ap += 1;
    contar(N().logVinculos(op.name, isInjured(op) ? que : null, lpa), false);
  },
});
// Pack de sensores multiespectro: el rival va a activar a alguien cerca del Neutralizador. Cada amigo cercano corre o cambia de orden
const cubiertosPack = n => { const d = alcanceUnica(n, 'packXV'); return X.suyos(n.team).filter(o => opGap(n, o) <= d + 1e-9); };
const puedeCorrer = o => !foesNear(o.x, o.y, o.team, o.id, opR(o), o.z || 0).length;
const amenazado = o => X.rivales(o.team).some(e => opGap(o, e) <= 12 && X.ve(e, { ...o, order: 'engage' }));
registrarDisparador({
  id: 'packXV', ardid: 'Pack de sensores multiespectro', momento: 'inicioActivacion', gratis: true, deFicha: true,
  quien: ctx => 1 - ctx.op.team,
  condicion: ctx => { const n = X.deClave(1 - ctx.op.team, 'neutralizador'); return !!n && enMesa(ctx.op) && !ctx.op.reaccion && !usadoPI('packTP', n.team) && opGap(n, ctx.op) <= X.ALCANCE_PACK + 1e-9; },
  ia: ctx => { const n = X.deClave(1 - ctx.op.team, 'neutralizador'); return cubiertosPack(n).some(o => o.order === 'engage' && !o.ready && amenazado(o)); },
  efecto: async ctx => {
    const n = X.deClave(1 - ctx.op.team, 'neutralizador'), quedan = new Set(cubiertosPack(n).map(o => o.id));
    marcarPI('packTP', n.team);
    contar(N().logPack(n.name));
    if (esDeLaIA(n.team)) {
      for (const id of quedan) { const o = OPS.find(q => q.id === id); if (o.order === 'engage' && !o.ready && amenazado(o)) { o.order = 'conceal'; h.registro(T.orden.log(o.name, o.order)); } }
      h.redibujar(); return;
    }
    const antes = state.sel;
    while (quedan.size) {
      const l = [...quedan].map(id => OPS.find(o => o.id === id)).filter(enMesa);
      const id = await elegirOpcion({ titulo: N().pack, quien: n.name, texto: N().packTexto, porDefecto: 'no', opciones: [...l.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: T.ordenColor[o.order + 'Corto'] })), { id: 'no', etiqueta: N().packFin }] });
      const o = l.find(q => q.id === id);
      if (!o) break;
      const que = await elegirOpcion({ titulo: N().pack, quien: o.name, texto: N().packQue, porDefecto: 'no', opciones: [...(puedeCorrer(o) ? [{ id: 'correr', etiqueta: T.mover.nombre.dash, detalle: N().packCorrer }] : []),
        { id: 'orden', etiqueta: o.order === 'engage' ? N().packOcultar : N().packTrabar }, volver()] });
      if (que === 'orden') { o.order = o.order === 'engage' ? 'conceal' : 'engage'; quedan.delete(o.id); h.registro(T.orden.log(o.name, o.order)); h.redibujar(); }
      if (que === 'correr' && await mover(o, { max: RULES.moves.secondary.allow(o), lejos: 3, texto: N().packPista(o.name), log: N().logPackCorre })) quedan.delete(o.id);
    }
    state.sel = antes && antes.alive ? antes : null; state.target = null;
    h.redibujar();
  },
});
// Un movimiento libre que hace el jugador en el mapa. true si se movió (si lo deja, no gasta nada)
export async function mover(op, { max, lejos = null, trepa = false, texto, log }) {
  if (!ganchos.recolocar) return false;
  let hecho = false;
  await new Promise(fin => ganchos.recolocar({ op, max, lejos, trepa, texto, log: (n, d) => log(n, d), alAterrizar: () => { hecho = true; }, alTerminar: fin }));
  await h.asentado();
  return hecho;
}

/* =========================================== Retropropulsores vectorizados =========================================== */
// Un enemigo acaba de Cargar: quien mueve (la computadora) espera a que se resuelva. La promesa vale true si lo dejaron plantado
let flujo = null;
export const esperarXV = () => flujo || Promise.resolve(null);
const cargados = op => OPS.filter(o => xvNoDron(o) && enMesa(o) && o.team !== op.team && enControl(op, o));
// Los sitios a `max`″ o menos donde puede terminar `op`, fuera de zonas de control enemigas (la computadora, y saber si hay alguno)
export function sitiosLibres(op, max, trepa = false, uno = false) {
  const R = opR(op), capa = opLayer(op), out = [];
  useBase(R);
  for (const d of [max - 0.05, max * 0.65]) for (let k = 0; k < 20; k++) {
    const a = 2 * Math.PI * k / 20, p = nearestFree(op.x + Math.cos(a) * d, op.y + Math.sin(a) * d, op.id, capa, 0.5);
    if (!p || foesNear(p[0], p[1], op.team, op.id, R, op.z || 0).length) continue;
    const r = planRoute(op, p[0], p[1], 0, trepa ? max : -1, max, false, capa);
    if (!r || r.partial || clampPath(r, max).clamped) continue;
    out.push(p);
    if (uno) return out;
  }
  return out;
}
alMover.push((op, tipos) => {
  if (!tray || h.enLinea() || tray.ini === null || flujo || !tipos.includes('charge') || !op.alive || !cargados(op).length) return;
  if (!candidatos(tray, 'cargaXV', { op }).length) return;
  const resto = Math.max(0, RULES.moves.charge.allow(op) - (op.movido || 0)), ctx = { op, resto, escapo: null };
  flujo = (async () => {
    if (!esDeLaIA(1 - op.team)) await h.asentado();
    if (!op.alive || !cargados(op).length) return null;
    await h.ventana('cargaXV', ctx);
    return ctx.escapo ? ctx : null;
  })().catch(e => { console.error('XV26 Sigilo:', e); return null; }).finally(() => { flujo = null; });
});
registrarDisparador({
  id: 'retroXV', ardid: A.retro, momento: 'cargaXV',
  quien: ctx => 1 - ctx.op.team,
  condicion: ctx => cargados(ctx.op).some(o => sitiosLibres(o, 3, true, true).length > 0),
  ia: () => true,
  efecto: async ctx => {
    const op = ctx.op, s = 1 - op.team, c = cargados(op).filter(o => sitiosLibres(o, 3, true, true).length), ia = esDeLaIA(s);
    let o = [...c].sort((a, b) => a.wounds - b.wounds)[0];
    if (c.length > 1 && !ia) { const id = await elegirOpcion({ titulo: A.retro, quien: op.name, texto: N().retroElige, porDefecto: o.id, opciones: c.map(etiqueta) }); o = c.find(q => q.id === id) || o; }
    let hecho;
    if (ia) {
      const lejos = p => Math.min(...X.rivales(s).map(e => Math.hypot(e.x - p[0], e.y - p[1])));
      const p = sitiosLibres(o, 3, true).sort((a, b) => lejos(b) - lejos(a))[0];
      hecho = !!p && ganchos.moverLibre(o, p[0], p[1], 3, N().logRetro, null, true);
      await h.asentado();
    } else hecho = await mover(o, { max: 3, trepa: true, texto: N().retroPista(o.name), log: N().logRetro });
    if (!hecho) { devolver(s, A.retro); state.sel = esDeLaIA(op.team) ? null : op; h.redibujar(); return; }
    ctx.escapo = o;
    state.sel = esDeLaIA(op.team) ? null : op; state.target = null;
    // el que cargó puede reposicionarse con lo que le quedaba (la computadora: ia.js, plantadoXVIA)
    if (!esDeLaIA(op.team) && op.alive && h.controla(op) && ctx.resto >= 0.5 && !enZonaDeControl(op, OPS).length)
      await mover(op, { max: ctx.resto, trepa: true, texto: N().retroSigue(op.name), log: N().logRetroSigue });
    state.sel = esDeLaIA(op.team) ? null : op;
    h.redibujar();
  },
});

/* =========================================== al acabar la activación =========================================== */
export const puedeFantasmal = op => esXV(op) && enMesa(op) && op.order === 'engage' && !op.fantasmal && !op.reaccion;
export function hacerFantasmal(op) { op.order = 'conceal'; op.fantasmal = true; contar(N().logFantasmal(op.name), false); }
registrarDisparador({
  id: 'fantasmalXV', ardid: A.fantasmal, momento: 'finActivacion',
  quien: ctx => ctx.op.team, condicion: ctx => puedeFantasmal(ctx.op), efecto: ctx => hacerFantasmal(ctx.op),
});
// Lo que se acaba al terminar cualquier activación o reacción (terminarActivacion, panels.js; antes de contar la activación)
export function finActivacionXV(op) {
  finDisparoXV(op);
  delete op.selectorXV; delete op.vinculoXV;
  if (!op.reaccion && X.conFotones(op)) { delete op.fotonesXV; h.registro(N().logFotonesFin(op.name)); }
  if (state.propulsores === op.id) state.propulsores = null;
}

/* =========================================== Propulsores al máximo =========================================== */
export const puedePropulsores = op => !!tray && xvNoDron(op) && enMesa(op) && op.ready && ardidLibreXV(op.team, A.propulsores);
verticalGratis.push(op => state.propulsores === op.id && puedePropulsores(op));
const seMueve = op => ['reposition', 'dash', 'fallBack', 'charge'].some(a => puede(op, a, OPS).ok);
export const propulsoresAhora = op => puedePropulsores(op) && seMueve(op);
export function alternarPropulsores(op) {
  state.propulsores = state.propulsores === op.id ? null : op.id; state.drag = null;
  h.hint(state.propulsores ? N().propulsoresPista : N().propulsoresNo); h.redibujar();
}
// Se confirmó un movimiento que los aprovecha (input.js)
export function pagarPropulsores(op) { activar(tray, op.team, A.propulsores, false, COSTE_XV); state.propulsores = null; return N().logPropulsores(op.name); }
// Pantalla de ardides de tiroteo (inicio.js): null si no es de este comando; el motivo por el que ahora no, o '' si se puede
export function motivoArdidXV(lado, nombre) {
  if (![A.retro, A.fantasmal, A.propulsores, A.salvamento].includes(nombre) || !X.juegaXV(lado)) return null;
  if (!ardidLibreXV(lado, nombre)) return T.legion.sinArdid;
  const op = state.sel;
  return nombre === A.propulsores && op && op.team === lado && propulsoresAhora(op) ? '' : N().cuando[nombre];
}
export const ardidDesdePantallaXV = () => { if (state.sel && state.propulsores !== state.sel.id) alternarPropulsores(state.sel); };

/* =========================================== acciones únicas =========================================== */
const pagar = (op, id) => { op.ap -= paUnica(op, id); op.used.push('unica:' + id); };
export const objetivosXV = (op, id) => objetivosUnica(op, id, OPS, X.ve);
// t: el objetivo ya elegido (la computadora)
export async function usarUnicaXV(op, id, t = null) {
  const c = objetivosXV(op, id), U = T.unicas[id];
  if (!c.length) { h.hint(T.unicas.sinObjetivos); return false; }
  if (!t) {
    const k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(o => ({ ...etiqueta(o), detalle: `${o.wounds}/${o.maxW} H · ${T.ficha.stat.lpa} ${o.apl}` })), volver()] });
    t = c.find(o => o.id === k);
  }
  if (!t) return false;
  h.snapshot();
  pagar(op, id);
  if (id === 'telemetriaXV') { t.telemetriaXV = { tp: tray.tp, team: op.team }; contar(N().logTelemetria(op.name, t.name), false); sonar('ardid'); }
  if (id === 'interferirXV') { contar(aturdir(t, ['Stun'], 1) ? N().logInterferir(op.name, t.name) : N().logInterferirNada(t.name)); sonar('ardid'); }
  if (id === 'fotonesXV') {
    const v = d6(), ok = v >= 3;
    if (ok) t.fotonesXV = t.activaciones || 0;
    h.registro(N().logFotones(op.name, t.name, v, ok), ok);
    h.redibujar();
    await ensenarDado({ titulo: U.nombre, quien: `${op.name} → ${t.name}`, dados: [v], exito: () => ok, ok, texto: ok ? N().fotonesSi : N().fotonesNo });
  }
  h.redibujar();
  return true;
}

/* =========================================== fase de estrategia =========================================== */
// Controlador de Dron: un dron hace, hasta el final de su siguiente activación, lo que cualquier otro agente
export const dronesDe = s => X.suyos(s).filter(o => esDronXV(o));
export const tieneControlador = s => X.juegaXV(s) && !!X.deClave(s, 'shasvre') && dronesDe(s).length > 0;
export const controladorUsado = s => usadoPI('controladorTP', s);
export async function controlador(s, d = null) {
  const c = dronesDe(s);
  if (!d) {
    const id = await elegirOpcion({ titulo: N().controlador, quien: X.deClave(s, 'shasvre').name, texto: N().controladorElige, porDefecto: 'no', opciones: [...c.map(etiqueta), volver()] });
    d = c.find(o => o.id === id);
  }
  if (!d) return false;
  h.snapshot();
  for (const o of c) delete o.libreXV;
  d.libreXV = d.activaciones || 0; marcarPI('controladorTP', s);
  contar(N().logControlador(d.name), false); sonar('ardid');
  return true;
}
// Interferidores de redes: un objetivo o marcador de misión
export const tieneInterferidores = s => X.juegaXV(s) && equipoXV(s, 'interferidoresXV');
export async function interferidores(s, id = null) {
  const cargas = ((h.mision() || {}).cargas || []).filter(c => c.tipo !== 'obj' && !(c.tipo === 'baliza' && c.lleva));
  if (!id) id = await elegirOpcion({ titulo: T.equipo.nombre.interferidoresXV, quien: TEAMNAME[s], texto: N().interferidoresElige, porDefecto: 'no',
    opciones: [...OBJECTIVES.map(o => ({ id: o.id, etiqueta: h.nombreObjetivo(o.id) })), ...cargas.map(c => ({ id: c.id, etiqueta: T.mision.carga[c.tipo] })), volver()] });
  const obj = OBJECTIVES.find(o => o.id === id), c = cargas.find(k => k.id === id);
  if (!obj && !c) return false;
  h.snapshot();
  tray.interferidorXV = [0, 1].map(i => i === s ? { tp: tray.tp, id } : (tray.interferidorXV || [])[i] ?? null);
  contar(N().logInterferidores(TEAMNAME[s], obj ? h.nombreObjetivo(id) : T.mision.carga[c.tipo]), false); sonar('ardid');
  return true;
}
// La baliza: la lleva el Faro Celeste desde el principio (inicio.js, con la misión ya preparada)
export function repartirBalizas(m) {
  if (!m) return;
  m.cargas = (m.cargas || []).filter(c => c.tipo !== 'baliza');
  for (const s of [0, 1]) {
    const f = OPS.find(o => o.team === s && claveXV(o) === 'faro');
    if (f) { m.sig = (m.sig | 0) + 1; m.cargas.push({ id: 'c' + m.sig, tipo: 'baliza', dueno: s, obj: null, x: f.x, y: f.y, lleva: f.id }); }
  }
}
// Al ganar los PM de cada punto de inflexión: con la baliza en la mesa, 1D6 y 1 más por objetivo a 6″; con 5+, 1 PM
export const tiradaBaliza = s => { const t = tray && (tray.balizaXV || [])[s]; return t && t.tp === tray.tp ? t : null; };
export function tirarBaliza(s) {
  const c = X.balizaDe(h.mision(), s);
  if (!tray || !c || c.lleva || tiradaBaliza(s)) return;
  const dado = d6(), mas = X.objetivosCerca(c), pm = dado + mas >= 5 ? 1 : 0;
  tray.balizaXV = [0, 1].map(i => i === s ? { tp: tray.tp, dado, mas, pm } : (tray.balizaXV || [])[i] ?? null);
  tray.cp[s] += pm;
  h.registro(N().logBaliza(TEAMNAME[s], dado, mas, pm), !!pm, esDeLaIA(s));
}
export function colocarEmboscada(s, x, y) {
  const m = nuevoMarcador('emboscadaXV', x, y, { equipo: s }, tray.marcadores || []);
  if (!m) return false;
  tray.marcadores = [...(tray.marcadores || []), m];
  h.registro(N().logEmboscada(TEAMNAME[s]), true, true);
  return true;
}

/* =========================================== lo demás =========================================== */
// Antes de cada pintado: si cae quien lleva la baliza, la suelta (también en la campaña, donde no se cuentan las bajas de la misión)
export function vigilarXV() {
  for (const c of ((h.mision() || {}).cargas || [])) if (c.tipo === 'baliza' && c.lleva) { const o = OPS.find(q => q.id === c.lleva); if (o && !o.alive && o.deployed !== false) Object.assign(c, { lleva: null, x: o.x, y: o.y, z: o.z || 0 }); }
}
// Al empezar una partida
export function prepararXV(esGranada) {
  for (const k of ['multiTP', 'bengalaTP', 'packTP', 'controladorTP', 'interferidorXV', 'balizaXV']) tray[k] = [null, null];
  delete tray.bengalaXV; state.propulsores = null; flujo = null;
  X.quitarGranadas(OPS, esGranada);
}

// Lo que se ve de cada agente, suyo o enemigo: [{ id, n?, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosXV(op) {
  if (!tray || !enMesa(op)) return [];
  const E = N().estado, out = [], s = 1 - op.team;
  if (X.enSigilo(op)) out.push({ id: 'sigilo', titulo: E.sigilo[0], texto: E.sigilo[1] });
  if (X.libreXV(op)) out.push({ id: 'libre', titulo: E.libre[0], texto: E.libre[1] });
  if (X.conFotones(op)) out.push({ id: 'fotones', titulo: E.fotones[0], texto: E.fotones[1] });
  if (op.vinculoXV && op.ready && op.vinculoXV.act === (op.activaciones || 0) && isInjured(op)) out.push({ id: 'vinculo', titulo: A.vinculos, texto: op.vinculoXV.que === 'mover' ? N().vinculosMover : N().vinculosImpactar });
  if (X.juegaXV(s)) {
    if (X.telemetriaDe(s, op)) out.push({ id: 'telemetria', titulo: E.telemetria[0], texto: E.telemetria[1] });
    else if (X.marcadoPor(s, op)) out.push({ id: 'marcado', titulo: E.marcado[0], texto: E.marcado[1] });
    const k = X.kauyon(s, op);
    if (k) out.push({ id: 'kauyon', n: k, titulo: E.kauyon(k), texto: E.kauyonTexto[k - 1] });
  }
  return out;
}
export const etiquetasXV = op => estadosXV(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');
