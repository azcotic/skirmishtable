/**
 * Efectos del Círculo Canóptico en la partida (reglas puras en src/game/canoptico.js; perfiles en
 * src/data/teams/circulo-canoptico.js). Se conecta a los mismos ganchos que src/ui/plaga.js y src/ui/kommandos.js.
 * Textos en src/i18n/es.js (T.canoptico, T.ardidDesc, T.equipo, T.unicas).
 *
 * Regla de facción (Matriz de nodos de obeliscos): los nodos son marcadores 'nodo' de tray.marcadores. Gambito de la fase
 * de estrategia (pantalla de ardides de ese bando): en el 1.er punto de inflexión se colocan los 3 en su territorio; en los
 * siguientes, cada uno se puede mover hasta 3″. Si nadie los colocó (o juega la computadora), se colocan solos al pasar
 * al tiroteo. La matriz da Certera 1 y +1 LPA (sincronizarLPA, en cada dibujo) y los nodos controlan marcadores de objetivo.
 *
 * Ardides de estrategia (tray.ardides[bando], todo el punto de inflexión):
 * - Hiperescudos: al dispararle a un agente del Círculo en la matriz (o con la matriz interpuesta), se repiten los dados de
 *   defensa de un mismo resultado. SUPUESTO: la app elige sola el resultado fallado que más se repite.
 * - Amplificación transdinámica: al disparar un agente del Círculo con la matriz interpuesta o al blanco en la matriz: Incesante.
 * - Drenaalmas: las armas de combate de un enemigo en la matriz, o que combate o contraataca contra un agente del Círculo en
 *   la matriz, tienen 1 menos en sus dos Daños (mínimo 2). Si pasó por la matriz al moverse, lo conserva hasta el final de su
 *   activación o reacción (op.drenado, pasarPorMatriz).
 * - Repulsión criptogravítica: el primer movimiento de un enemigo dentro de la matriz en cada acción cuesta 1″ más.
 * Ardides de tiroteo:
 * - Estallido de escudos (recibirDano): ignora el daño de un dado normal contra un agente del Círculo en la matriz (o con la
 *   matriz interpuesta).
 * - Animar nodos de obeliscos: en lugar de activar a un agente, mueve los nodos hasta 6″ entre todos (se redondea cada
 *   movimiento a la pulgada); luego activa el rival. Con Nodos de obeliscos despiertos, 1D3 usos sin coste.
 * - Respuesta nodal y Esclavo para el sacrificio: más abajo.
 * Equipo de facción: Ataúd de nanoescarabajos (1D3 heridas al activarse; panels.js), Cambiafases (una vez por punto de
 * inflexión, Penetración 1 menos al disparar al Geomante), Nodos de obeliscos despiertos, Manipulador de matriz.
 * Reglas de ficha: Firmeza, Constructo prescindible, Defensa agresiva, Destierro dimensional, Reanimar, Escabullirse
 * incesantemente, Centinela armado, Control de nodo de obeliscos.
 */
import { ajustesArma, repiteDefensaValor } from '../engine/dice.js';
import { aplExtraObjetivo, controlForzado, enRangoMision } from '../engine/objetivos.js';
import { BH, BW, DROPZONES, KINDS, OBJECTIVES, OPS } from '../engine/world.js';
import { distanciaAZona } from '../engine/deploy.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { aturdir, danarAgente } from '../engine/efectos.js';
import { registrarDisparador } from '../game/disparadores.js';
import { marcadoresDe, nuevoMarcador } from '../game/marcadores.js';
import { UNICAS, alternativasUnica, unicasExtra } from '../game/unicas.js';
import { enZonaDeControl } from '../game/acciones.js';
import { validoEnCoberturaLigera } from '../engine/shots.js';
import { nearestFree, useBase } from '../engine/movement.js';
import { ven } from './ardides.js';
import { ganchos } from './saurios-plan.js';
import { darApoyo, terrenoEn } from '../game/kommandos.js';
import { comandoPorId } from '../data/teams/index.js';
import * as C from '../game/canoptico.js';
import { T } from '../i18n/es.js';
import { elegirOpcion } from './tirada.js';
import { state } from '../state.js';
import { puntoEnControl } from '../engine/control.js';
import { OBJ_R, TEAMNAME, WPN } from '../config.js';
import { esDeLaIA } from './control.js';

export const COSTE_ARDID_CC = 1;   // todo ardid cuesta 1 PM salvo que diga otra cosa (Reglas básicas)
export const ARDID_C = {
  hiper: 'Hiperescudos', ampl: 'Amplificación transdinámica', repulsion: 'Repulsión criptogravítica', drena: 'Drenaalmas',
  estallido: 'Estallido de escudos', animar: 'Animar nodos de obeliscos', respuesta: 'Respuesta nodal', esclavo: 'Esclavo para el sacrificio',
};
export const PENDIENTES_C = [];

let tray = null, registro = () => {}, redibujar = () => {}, pista = () => {}, aMapa2D = () => {};
export const conectarCanoptico = (t, log, render, hint, vista2D) => {
  tray = t; if (log) registro = log; if (render) redibujar = render; if (hint) pista = hint; if (vista2D) aMapa2D = vista2D;
};
const activo = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
const equipo = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const mat = s => C.matrizDe(tray ? tray.marcadores : [], s, OPS, tray && tray.manipulador);
const tiene = (w, r) => w.rules.some(x => x === r || x.startsWith(r + ' '));
const enSuMatriz = op => C.esCC(op) && C.enMatriz(op, mat(op.team));
// ¿protege la matriz a `b` frente a `a`? (b en su matriz, o la matriz interpuesta entre los dos)
const protegido = (a, b) => C.esCC(b) && (C.enMatriz(b, mat(b.team)) || (!!a && C.interpuesta(mat(b.team), a, b)));
// ¿Juega este bando el Círculo Canóptico? (alguno de sus agentes lo es)
export const juegaCC = s => OPS.some(o => o.team === s && C.esCC(o));

/* ---------- matriz: Certera 1; ardides que cambian las armas; Cambiafases ---------- */
const armasDeFicha = new Set(Object.values((comandoPorId(C.COMANDO) || { armas: {} }).armas).map(w => w.name));
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a || !tray) return w;
  let x = w;
  const copia = () => x === w ? (x = { ...w, rules: [...w.rules] }) : x;
  if (C.esCC(a)) {
    if (armasDeFicha.has(w.name) && !tiene(x, 'Accurate') && enSuMatriz(a)) copia().rules.push('Accurate 1');
    if (modo === 'disparo' && w.type === 'R' && activo(a.team, ARDID_C.ampl) && b && !tiene(x, 'Ceaseless')
      && (C.interpuesta(mat(a.team), a, b) || C.enMatriz(b, mat(a.team)))) copia().rules.push('Ceaseless');
  }
  // Drenaalmas: el enemigo que combate desde la matriz, o contra un agente del Círculo que está en ella
  if (w.type === 'M') for (const s of [0, 1]) {
    if (a.team === s || !activo(s, ARDID_C.drena)) continue;
    if ((a.drenado || []).includes(s) || C.enMatriz(a, mat(s)) || (b && b.team === s && C.esCC(b) && C.enMatriz(b, mat(s)))) {
      const baja = v => v > 2 ? v - 1 : v;
      copia(); x.dmgN = baja(x.dmgN); x.dmgC = baja(x.dmgC);
      break;
    }
  }
  // Cambiafases: una vez por punto de inflexión, Penetración 1 peor al dispararle al Geomante
  if (modo === 'disparo' && b && C.esGeomante(b) && equipo(b.team, 'cambiafases') && !cambiafasesUsado(b.team)) {
    const i = x.rules.findIndex(r => /^Piercing \d+$/.test(r));
    if (i >= 0) { const n = +x.rules[i].split(' ')[1] - 1; copia(); if (n > 0) x.rules[i] = 'Piercing ' + n; else x.rules.splice(i, 1); x.cambiafases = true; }
  }
  return x;
});
const cambiafasesUsado = s => !!(tray.cambiafases && tray.cambiafases[s] === tray.tp);

/* ---------- Hiperescudos ---------- */
repiteDefensaValor.push((b, dados, save, what, exito = v => v === 6 || (v !== 1 && v >= save)) => {
  if (!tray || !C.esCC(b) || !activo(b.team, ARDID_C.hiper)) return null;
  const a = what && OPS.find(o => o.id === what.by);
  if (!protegido(a, b)) return null;
  const cuenta = {};
  for (const v of dados) if (!exito(v)) cuenta[v] = (cuenta[v] || 0) + 1;
  const mejor = Object.entries(cuenta).sort((p, q) => q[1] - p[1] || p[0] - q[0])[0];
  return mejor ? +mejor[0] : null;
});

/* ---------- control de marcadores: nodos y Firmeza ---------- */
controlForzado.push((obj, apl) => tray ? C.controlNodos(obj, apl, tray.marcadores) : undefined);
aplExtraObjetivo.push(m => C.esCC(m) && C.claveDe(m) === 'trepatumbas' ? 3 - (m.apl || 0) : 0);   // Firmeza: cuenta LPA 3

/* ---------- acciones únicas: la alternativa de la matriz ---------- */
// "Si este agente está en tu matriz, puedes elegir a otro agente que también lo esté" (sin alcance ni vista). Control canóptico y
// Brecha molecular piden otra cosa: que el elegido esté en la matriz y el Geomante lo vea, aunque él esté fuera.
const CON_VISTA = ['controlCanoptico', 'brechaMolecular'];
alternativasUnica.push((op, o, id) => !!UNICAS[id].matriz && C.esCC(op) && C.enMatriz(o, mat(op.team)) && (CON_VISTA.includes(id) ? ven(op, o) : enSuMatriz(op)));

/* ---------- ardides de tiroteo ---------- */
registrarDisparador({
  id: 'estallido', ardid: ARDID_C.estallido, momento: 'recibirDano', coste: () => COSTE_ARDID_CC,
  quien: ctx => ctx.b.team,
  condicion: ctx => protegido(ctx.a, ctx.b) && (ctx.normales || 0) > 0 && ctx.w.dmgN > 0 && ctx.r.dmg > 0,
  ia: ctx => ctx.r.dmg >= ctx.b.wounds || tray.cp[ctx.b.team] >= 2,   // la computadora: si lo salva, o si le sobran PM
  efecto: ctx => {
    ctx.r.dmg = Math.max(0, ctx.r.dmg - ctx.w.dmgN); ctx.r.notes.push('estallido');
    registro(T.canoptico.logEstallido(ctx.b.name));
  },
});
// Animar nodos de obeliscos: cuánto cuesta (0 mientras queden usos de Nodos de obeliscos despiertos)
export const costeAnimar = s => (tray && tray.nodosDespiertos && tray.nodosDespiertos[s] > 0) ? 0 : COSTE_ARDID_CC;
export function gastarAnimar(s) { if (tray && tray.nodosDespiertos && tray.nodosDespiertos[s] > 0) tray.nodosDespiertos[s] -= 1; }
// Nodos de obeliscos despiertos: al empezar la partida, 1D3 usos de Animar sin coste
export function prepararNodosDespiertos(d3) {
  tray.nodosDespiertos = [0, 1].map(s => equipo(s, 'nodosDespiertos') ? d3() : 0);
  for (const s of [0, 1]) if (tray.nodosDespiertos[s]) registro(T.canoptico.logDespiertos(tray.nodosDespiertos[s]));
}

/* ---------- tocar la mesa ---------- */
let toque = null;   // { valida(x, y) -> null | motivo, resolve }
export const esperandoToque = () => !!toque;
export const colocacionNodo = { tipo: () => toque ? toque.tipo : 'nodo', nombre: () => toque ? toque.nombre : '', valida: (x, y) => toque ? toque.valida(x, y) : null,
  alcance: () => toque && toque.alcance, hacer: (x, y) => toqueCanoptico(x, y), volver: () => cancelarToque(), coste: () => toque && toque.tipo !== 'nodo' ? T.colocar.pa(1) : '' };
function esperarToque(texto, valida, nombre = T.marcadores.nodo, tipo = 'nodo', alcance = null) {
  return new Promise(resolve => {
    toque = { valida, resolve, nombre, tipo, alcance };
    state.mode = 'canoptico'; pista(texto);
    aMapa2D(); redibujar();
  });
}
// Lo llama input.js al tocar el mapa 2D con state.mode === 'canoptico'. true: el toque era para esto.
export function toqueCanoptico(x, y) {
  if (!toque) return false;
  const malo = toque.valida(x, y);
  if (malo) { pista(malo); return true; }
  const { resolve } = toque; toque = null; state.mode = null;
  resolve({ x, y });
  return true;
}
export function cancelarToque() { if (toque) { const { resolve } = toque; toque = null; if (state.mode === 'canoptico') state.mode = null; resolve(null); } }

/* ---------- nodos: colocar y mover ---------- */
const CN = () => T.canoptico;
export const nodosDeBando = s => marcadoresDe('nodo', tray && tray.marcadores).filter(m => m.equipo === s);
const enMesa = (x, y, r) => x - r >= 0 && y - r >= 0 && x + r <= BW && y + r <= BH;
const choca = (x, y, r, sin = null) => nodosDeBando(0).concat(nodosDeBando(1)).some(n => n.id !== sin && dist(x, y, n.x, n.y) < n.r + r - 1e-9);
function ponerNodo(s, x, y) {
  const m = nuevoMarcador('nodo', x, y, { equipo: s }, tray.marcadores || []);
  if (m) tray.marcadores = [...(tray.marcadores || []), m];
  return m;
}
// ¿Falta colocar nodos? (bando del Círculo sin sus 3 nodos)
export const faltanNodos = s => juegaCC(s) && nodosDeBando(s).length < C.NODOS;
// Coloca solos los nodos que falten (la computadora, o quien pasó al tiroteo sin colocarlos)
export function colocarNodosSolos(s) {
  if (!faltanNodos(s)) return false;
  const r = 0.5;
  for (const p of C.puntosAutomaticos(s, DROPZONES, BW, BH)) {
    if (nodosDeBando(s).length >= C.NODOS) break;
    let q = p, k = 0;
    while ((choca(q.x, q.y, r) || !enMesa(q.x, q.y, r)) && k++ < 12) q = { x: p.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2), y: p.y };
    ponerNodo(s, q.x, q.y);
  }
  registro(CN().logSolos(s + 1));
  return true;
}
// el nodo tiene que quedar completamente dentro de su territorio (vale tocar la línea central)
const enteroEnTerritorio = (x, y, r, s) => [[x, y], [x - r, y], [x + r, y], [x, y - r], [x, y + r]].every(([a, b]) => C.enTerritorio(a, b, s, DROPZONES, distanciaAZona));
// Gambito de estrategia. 1.er punto de inflexión: colocar los 3 nodos en su territorio. Después: mover cada uno hasta 3″.
export async function gambitoNodos(s) {
  if (!juegaCC(s) || !tray) return;
  if (tray.tp <= 1 && !faltanNodos(s)) return;   // en el 1.er punto de inflexión solo se colocan
  if (faltanNodos(s)) {
    while (faltanNodos(s)) {
      const n = nodosDeBando(s).length + 1, r = 0.5;
      const p = await esperarToque(CN().colocaNodo(n, C.NODOS), (x, y) =>
        !enMesa(x, y, r) ? CN().fueraMesa : !enteroEnTerritorio(x, y, r, s) ? CN().fueraTerritorio
          : choca(x, y, r) ? CN().encima : null);
      if (!p) break;
      ponerNodo(s, p.x, p.y); registro(CN().logColoca(n)); redibujar();
    }
    pista(T.ayuda.inicio);
    return;
  }
  // mover: cada nodo, una vez por punto de inflexión, hasta 3″
  tray.nodosMovidos = tray.nodosMovidos && tray.nodosMovidos.tp === tray.tp ? tray.nodosMovidos : { tp: tray.tp, ids: [] };
  const movidos = { has: id => tray.nodosMovidos.ids.includes(id), add: id => tray.nodosMovidos.ids.push(id) };
  for (;;) {
    const libres = nodosDeBando(s).filter(m => !movidos.has(m.id));
    if (!libres.length) break;
    const id = await elegirOpcion({ titulo: CN().gambitoTitulo, quien: TEAMNAME[s], texto: CN().moverTexto(C.MOVER_GAMBITO), porDefecto: 'listo',
      opciones: [...libres.map((m, i) => ({ id: m.id, etiqueta: CN().nodo(nodosDeBando(s).indexOf(m) + 1) })), { id: 'listo', etiqueta: CN().listo }] });
    const m = libres.find(x => x.id === id);
    if (!m) break;
    const p = await moverNodoA(m, C.MOVER_GAMBITO);
    if (p) movidos.add(m.id);
  }
  pista(T.ayuda.inicio);
}
// Espera el toque y mueve el nodo `m` hasta `max`″ (en horizontal). Devuelve la distancia o null.
async function moverNodoA(m, max, redondear = false) {
  const r = m.r, medida = (x, y) => { const d = dist(m.x, m.y, x, y); return redondear ? Math.round(d) : d; };
  const p = await esperarToque(CN().mueveNodo(max), (x, y) =>
    !enMesa(x, y, r) ? CN().fueraMesa : medida(x, y) > max + 1e-9 ? CN().demasiadoLejos(max) : choca(x, y, r, m.id) ? CN().encima
      : C.muroEntre(m, { x, y }) ? CN().atraviesaMuro : null, T.marcadores.nodo, 'nodo', { x: m.x, y: m.y, r: max });
  if (!p) return null;
  const d = medida(p.x, p.y);
  tray.marcadores = tray.marcadores.map(x => x.id === m.id ? { ...x, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 } : x);
  registro(CN().logMueve(+d.toFixed(1)));
  redibujar();
  return d;
}
// Animar nodos de obeliscos: mover los nodos hasta 6″ entre todos (cada movimiento redondeado a la pulgada)
export async function animarNodos(s) {
  let queda = C.ANIMAR_TOTAL;
  while (queda > 0) {
    const nodos = nodosDeBando(s);
    const id = await elegirOpcion({ titulo: ARDID_C.animar, quien: TEAMNAME[s], texto: CN().animarTexto(queda), porDefecto: 'listo',
      opciones: [...nodos.map((m, i) => ({ id: m.id, etiqueta: CN().nodo(i + 1) })), { id: 'listo', etiqueta: CN().listo }] });
    const m = nodos.find(x => x.id === id);
    if (!m) break;
    const d = await moverNodoA(m, queda, true);
    if (d != null) queda -= d;
  }
  pista(T.ayuda.inicio);
  registro(CN().logAnimar);
}

/* ---------- acciones únicas ---------- */
// Perturbación geomántica: el punto tiene que ser de un elemento de terreno a 8″ o menos y verse (su cara que mira al Geomante)
function motivoPerturbacion(op, x, y) {
  if (dist(op.x, op.y, x, y) - opR(op) > 8 + 1e-9) return CN().perturbacionLejos;
  const t = terrenoEn(x, y);
  if (!t) return CN().perturbacionSinTerreno;
  const d = dist(op.x, op.y, t.x, t.y) || 1;
  return ven(op, { x: t.x + (op.x - t.x) / d * 0.3, y: t.y + (op.y - t.y) / d * 0.3, z: 0, base: 25, team: -1, id: 'perturbacion' }) ? null : CN().perturbacionNoVisible;
}
// La parte de las acciones del Círculo que no es "elegir un agente" (panels.js hace el resto). deps: { snapshot, rollFor, rolled,
// fairNote, ven }. Devuelve true si la acción se hizo.
export async function perturbacion(op, deps) {
  const p = await esperarToque(CN().perturbacionPista, (x, y) => motivoPerturbacion(op, x, y), T.unicas.perturbacionGeomantica.nombre, 'brecha', { x: op.x, y: op.y, r: opR(op) + 8 });
  if (!p) { pista(T.ayuda.inicio); return false; }
  deps.snapshot();
  const what = { k: 'perturbacion', by: op.id, tp: tray.tp, n: op.activaciones || 0, x: p.x, y: p.y };
  return new Promise(resolve => {
    const why = deps.rollFor(what, (die, done, n) => {
      op.ap -= 1; op.used.push('unica:perturbacionGeomantica');
      const partes = [];
      for (const o of OPS) {
        if (!o.alive || o.deployed === false || dist(o.x, o.y, p.x, p.y) - opR(o) > 2 + 1e-9) continue;
        const d1 = die(), d2 = die(), dano = Math.max(0, d1 + d2 - o.wounds);
        if (dano) danarAgente(o, dano, die);
        partes.push(CN().perturbacionUno(o.name, d1 + d2, dano) + (o.alive ? '' : T.heridas.incapacitado));
      }
      registro(CN().perturbacion(op.name) + ' ' + (partes.length ? partes.join(' ') : CN().perturbacionNadie) + deps.fairNote(n), true, true);
      deps.rolled(n, done);
      pista(T.ayuda.inicio);
      resolve(true);
    });
    if (why) { pista(why); resolve(false); }
  });
}
// Sobrecarga, Sobrecarga craneal y Haz de nanoescarabajos sobre el objetivo `t` ya elegido. gastar(): PA y acción usada.
export function unicaConObjetivo(op, id, t, gastar, deps) {
  if (id === 'sobrecarga') {
    const ok = darApoyo(t);
    gastar(); registro(CN().logSobrecarga(op.name, t.name) + (ok ? '' : CN().sinEfecto));
    return true;
  }
  if (id === 'sobrecargaCraneal') {
    const ok = aturdir(t, ['Stun'], 1);
    gastar(); registro(CN().logCraneal(op.name, t.name) + (ok ? '' : CN().sinEfecto));
    return true;
  }
  if (id === 'hazNanoescarabajos') {
    if (t.reanimadoTP === tray.tp) { pista(CN().hazReanimado(t.name)); return true; }
    const what = { k: 'haz', by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = deps.rollFor(what, (die, done, n) => {
      const ds = [die(), die(), die()].map(v => Math.ceil(v / 2)), total = ds.reduce((a, b) => a + b, 0), antes = t.wounds;
      t.wounds = Math.min(t.maxW, t.wounds + total); gastar(); op.hazTP = tray.tp;
      registro(CN().logHaz(op.name, t.name, total, t.wounds - antes) + deps.fairNote(n), true, true);
      deps.rolled(n, done);
    });
    if (why) pista(why);
    return true;
  }
  return false;
}

/* ---------- equipo: Ataúd de nanoescarabajos ---------- */
export const ataudPendiente = (op, yaTermina = false) => !!tray && C.esCC(op) && equipo(op.team, 'ataud') && op.alive && op.ready && !op.reaccion
  && op.ataudTP !== tray.tp && (yaTermina || (op.used && op.used.length) || op.ap < op.apl);
export function curarAtaud(op, die) {
  op.ataudTP = tray.tp;
  if (op.wounds >= op.maxW) return null;
  const d = Math.ceil(die() / 2), antes = op.wounds;
  op.wounds = Math.min(op.maxW, op.wounds + d);
  return CN().logAtaud(op.name, d, op.wounds - antes);
}

/* ---------- tras disparar o combatir ---------- */
// Destierro dimensional (Aislador transdimensional), Defensa agresiva (Combatiente) y Cambiafases gastado. Devuelve el texto.
export function trasDisparoCC(a, b, r, die) {
  let txt = '';
  if (b && C.esGeomante(b) && equipo(b.team, 'cambiafases') && !cambiafasesUsado(b.team) && r.w && r.w.cambiafases) {
    tray.cambiafases = { ...(tray.cambiafases || {}), [b.team]: tray.tp }; txt += CN().cambiafases(b.name);
  }
  if (r.w && (r.w.rules || []).includes('Banishment*') && b.alive && (r.dmg > 0 || (r.atkC || 0) > 0)) {
    const d1 = die(), d2 = die();
    if (d1 + d2 > b.wounds) { b.wounds = 0; b.alive = false; txt += CN().destierro(b.name, d1 + d2, true); }
    else txt += CN().destierro(b.name, d1 + d2, false);
  }
  txt += defensaAgresiva(b, a, die);
  return txt;
}
export function trasCombateCC(a, b, die) { return defensaAgresiva(b, a, die) + defensaAgresiva(a, b, die); }
// Defensa agresiva: un Combatiente incapacitado por un enemigo a 2″ o menos: 1D3, con 2+ le hace 1 de daño
function defensaAgresiva(caido, autor, die) {
  if (!caido || caido.alive || !C.esCC(caido) || C.claveDe(caido) !== 'combatiente' || caido.defensaHecha || !autor || !autor.alive
    || autor.team === caido.team || opGap(caido, autor) > 2 + 1e-9) return '';
  caido.defensaHecha = true;
  const d3 = Math.ceil(die() / 2);
  if (d3 < 2) return CN().defensaNada(caido.name, d3);
  danarAgente(autor, 1, die);
  return CN().defensa(caido.name, autor.name, d3) + (autor.alive ? '' : T.heridas.incapacitado);
}

/* =====================================================================================================================
 * Reglas que antes estaban pendientes
 * ===================================================================================================================== */
const enZonaEnemiga = op => enZonaDeControl(op, OPS).length > 0;

/* ---------- Centinela armado (Trepatumbas) ---------- */
validoEnCoberturaLigera.push(op => C.esCC(op) && C.claveDe(op) === 'trepatumbas');

/* ---------- Repulsión criptogravítica ---------- */
// 1 si mover a `op` hasta (gx, gy) en línea recta lo mete (o lo mueve) dentro de la matriz de un rival con el ardid activo.
// SUPUESTO: se mira la línea recta desde donde está hasta el destino (la ruta real puede rodear terreno).
export function repulsionPara(op, gx, gy) {
  if (!tray || !op) return 0;
  for (const s of [0, 1]) {
    if (s === op.team || !activo(s, ARDID_C.repulsion)) continue;
    const m = mat(s), R = opR(op), n = Math.max(2, Math.ceil(dist(op.x, op.y, gx, gy) / 0.25));
    for (let i = 0; i <= n; i++) if (C.tocaMatriz(m, op.x + (gx - op.x) * i / n, op.y + (gy - op.y) * i / n, R)) return 1;
  }
  return 0;
}

/* ---------- Drenaalmas: pasar por la matriz ---------- */
// Lo llama input.js al terminar un movimiento: si el enemigo pasó por la matriz de un bando con Drenaalmas, sus armas de combate
// siguen con 1 menos de Daño hasta el final de su activación o reacción. ruta: [[x, y, ...], ...]
export function pasarPorMatriz(op, ruta) {
  if (!tray || !op || !ruta || !ruta.length) return;
  for (const s of [0, 1]) {
    if (s === op.team || !activo(s, ARDID_C.drena) || (op.drenado || []).includes(s)) continue;
    const m = mat(s), R = opR(op);
    const toca = ruta.some((p, i) => {
      const a = ruta[i - 1] || p, n = Math.max(1, Math.ceil(dist(a[0], a[1], p[0], p[1]) / 0.25));
      for (let k = 0; k <= n; k++) if (C.tocaMatriz(m, a[0] + (p[0] - a[0]) * k / n, a[1] + (p[1] - a[1]) * k / n, R)) return true;
      return false;
    });
    if (toca) { op.drenado = [...(op.drenado || []), s]; registro(CN().logDrenado(op.name)); }
  }
}

/* ---------- Manipulador de matriz ---------- */
const geomanteDe = s => OPS.find(o => o.team === s && o.alive && o.deployed !== false && C.esGeomante(o));
unicasExtra.push(op => C.esCC(op) && tray && equipo(op.team, 'manipulador') && !(tray.manipuladorUsado || [])[op.team] && geomanteDe(op.team)
  ? ['manipuladorMatriz'] : []);
export function usarManipulador(op) {
  const g = geomanteDe(op.team);
  if (!g) return false;
  tray.manipulador = { equipo: op.team, op: g.id, de: op.id };
  tray.manipuladorUsado = [0, 1].map(s => s === op.team || !!(tray.manipuladorUsado || [])[s]);
  registro(CN().logManipulador(op.name, g.name));
  return true;
}

/* ---------- al terminar una activación ---------- */
// Manipulador de matriz y Control canóptico acaban; el −1 LPA de Reanimar se recupera al terminar la siguiente activación.
export function finActivacionCC(op) {
  if (!tray || !op) return;
  if (tray.manipulador && tray.manipulador.de === op.id) { tray.manipulador = null; registro(CN().manipuladorFin); }
  C.cerrarControles(OPS, op.id);
  if (!op.reaccion && op.reanimarAPL) { delete op.reanimarAPL; op.apl += 1; }
}

/* ---------- Control canóptico y Brecha molecular ---------- */
export function controlCanoptico(op, t) {
  C.empezarControl(op, t);
  state.sel = t; state.target = null;
  registro(CN().logControl(op.name, t.name));
  pista(CN().controlPista(t.name));
}
export function brechaMolecular(op, t) {
  t.brecha = true;
  registro(CN().logBrecha(op.name, t.name));
}

/* ---------- Reanimar (Reanimador) ----------
 * Un agente del Círculo iba a quedar incapacitado por un disparo: si un Reanimador amigo distinto está a 6″ o menos y lo ve (o
 * los dos están en la matriz), ninguno está en la zona de control de un enemigo, el Reanimador no era blanco de ese disparo y
 * su bando no lo usó en este punto de inflexión, se queda con 1 herida. SUPUESTO: se usa sola (casi siempre conviene); solo
 * con disparos, porque al combatir siempre hay un enemigo en su zona de control. objetivos: ids de los blancos del disparo. */
export function reanimarCC(b, objetivos = []) {
  if (!tray || !C.esCC(b) || b.wounds > 0 || (tray.reanimarTP || [])[b.team] === tray.tp || enZonaEnemiga(b)) return null;
  const m = mat(b.team);
  const r = OPS.find(o => o.team === b.team && o.alive && o.id !== b.id && C.esCC(o) && C.claveDe(o) === 'reanimador'
    && !objetivos.includes(o.id) && !enZonaEnemiga(o)
    && ((opGap(o, b) <= 6 + 1e-9 && ven(o, b)) || (C.enMatriz(o, m) && C.enMatriz(b, m))));
  if (!r) return null;
  b.wounds = 1; b.reanimadoTP = tray.tp;
  tray.reanimarTP = [0, 1].map(s => s === b.team ? tray.tp : (tray.reanimarTP || [])[s] ?? null);
  for (const o of [r, b]) if (!o.reanimarAPL) {
    o.reanimarAPL = true; o.apl = Math.max(1, o.apl - 1);
    if (o.ready && !(o.used || []).length && o.ap > o.apl) o.ap = o.apl;
  }
  return r;
}
// Después de la acción: Correr libre (3″) que debe acabar en la zona de control del Reanimador o en la matriz. Si se usó en la
// activación del propio agente, esa activación termina (deps.terminar). La computadora no hace el Correr.
export function correrReanimado(b, r, deps) {
  const enSuActivacion = b.ready && (b.used || []).length > 0 && !b.controlCanoptico;
  const fin = () => { if (enSuActivacion && b.alive && b.ready) deps.terminar(b); };
  if (!ganchos.recolocar || deps.esIA(b.team)) { fin(); return; }
  ganchos.recolocar({ op: b, max: 3, lejos: null,
    valida: aqui => opGap(aqui, r) <= 1 + 1e-9 || C.enMatriz(aqui, mat(b.team)) ? null : 'reanimarSitio',
    alTerminar: fin, texto: CN().reanimarPista(b.name, r.name), log: (n, d) => CN().logReanimarCorre(n, +d.toFixed(1)) });
}

/* ---------- Esclavo para el sacrificio ---------- */
const sustitutos = b => OPS.filter(o => o.team === b.team && o.alive && o.deployed !== false && o.id !== b.id && C.esCanoptico(o)
  && opGap(b, o) <= 3 + 1e-9 && ven(b, o));
const conAreaORafaga = a => { const w = a && WPN[a.weapon]; return !!w && w.rules.some(r => /^(Blast|Torrent) /.test(r)); };
registrarDisparador({
  id: 'esclavo', ardid: ARDID_C.esclavo, momento: 'elegirBlanco', coste: () => COSTE_ARDID_CC,
  quien: ctx => ctx.b.team,
  condicion: ctx => C.esGeomante(ctx.b) && !!ctx.a && ctx.a.team !== ctx.b.team && sustitutos(ctx.b).length > 0 && (ctx.combate || !conAreaORafaga(ctx.a)),
  ia: () => true,   // la computadora siempre protege a su Geomante
  efecto: async ctx => {
    const lista = sustitutos(ctx.b);
    if (esDeLaIA(ctx.b.team)) {   // el constructo con más heridas
      ctx.sustituto = [...lista].sort((x, y) => y.wounds - x.wounds)[0];
      registro(CN().logEsclavo(ctx.sustituto.name, ctx.b.name)); return;
    }
    const id = await elegirOpcion({ titulo: ARDID_C.esclavo, quien: TEAMNAME[ctx.b.team], texto: CN().esclavoTexto(ctx.b.name), porDefecto: lista[0].id,
      opciones: lista.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
    ctx.sustituto = lista.find(o => o.id === id) || lista[0];
    registro(CN().logEsclavo(ctx.sustituto.name, ctx.b.name));
  },
});

/* ---------- Escabullirse incesantemente (Combatientes) ---------- */
const combatientes = s => OPS.filter(o => o.team === s && C.esCC(o) && C.claveDe(o) === 'combatiente');
export const puedeEscabullirse = s => !!tray && tray.tp >= 2 && juegaCC(s) && (tray.escabullirseTP || [])[s] !== tray.tp
  && combatientes(s).filter(o => o.alive).length < 3 && combatientes(s).some(o => !o.alive);
// Al volver, elige sus armas como al armar el comando; lo demás que lleve (granadas) se queda
async function elegirArmasCombatiente(s, o) {
  const c = comandoPorId(C.COMANDO), e = c.elecciones.find(q => q.id === 'armasCombatienteCC'), k = x => `${c.prefijo}.${x}`;
  const id = await elegirOpcion({ titulo: CN().escabullirseNombre, quien: TEAMNAME[s], texto: CN().escabullirseArmas, porDefecto: e.opciones[0].id,
    opciones: e.opciones.map(q => ({ id: q.id, etiqueta: q.nombre })) });
  const op = e.opciones.find(q => q.id === id) || e.opciones[0], propias = new Set(e.opciones.flatMap(q => q.equipo.map(k)));
  o.weapons = [...op.equipo.map(k), ...o.weapons.filter(w => !propias.has(w))];
  o.weapon = o.weapons[0];
}
function desplegarCombatiente(s, x, y) {
  const o = combatientes(s).find(c => !c.alive);
  if (!o) return null;
  const apl = (KINDS[o.kind] || {}).apl || o.apl;
  Object.assign(o, { alive: true, wounds: o.maxW, ready: true, apl, ap: apl, used: [], order: 'conceal', x, y, z: 0, disparadas: [] });
  for (const k of ['defensaHecha', 'reanimadoTP', 'reanimarAPL', 'lpaMatriz', 'brecha', 'aturdido', 'fx', 'grupo', 'controlCanoptico', 'semillaUsada', 'apoyo'])
    delete o[k];
  tray.escabullirseTP = [0, 1].map(i => i === s ? tray.tp : (tray.escabullirseTP || [])[i] ?? null);
  registro(CN().logEscabullirse(o.name));
  return o;
}
function sitioEnZona(s, x, y, R) {
  const dz = DROPZONES[s];
  if (!dz || x - R < dz.x - 1e-9 || y - R < dz.y - 1e-9 || x + R > dz.x + dz.w + 1e-9 || y + R > dz.y + dz.h + 1e-9) return null;
  useBase(R);
  return nearestFree(x, y, null, 0, 0.6);
}
export async function escabullirse(s) {
  if (!puedeEscabullirse(s)) return false;
  const o = combatientes(s).find(c => !c.alive), R = opR(o);
  const p = await esperarToque(CN().escabullirsePista, (x, y) => sitioEnZona(s, x, y, R) ? null : CN().escabullirseFuera);
  pista(T.ayuda.inicio);
  if (!p) return false;
  const q = sitioEnZona(s, p.x, p.y, R);
  if (!q) return false;
  await elegirArmasCombatiente(s, o);
  desplegarCombatiente(s, q[0], q[1]);
  redibujar();
  return true;
}
// La computadora: en el centro de su zona de descenso (o lo más cerca que quepa)
export function escabullirseSolo(s) {
  if (!puedeEscabullirse(s)) return false;
  const o = combatientes(s).find(c => !c.alive), dz = DROPZONES[s];
  if (!dz) return false;
  useBase(opR(o));
  const q = nearestFree(dz.x + dz.w / 2, dz.y + dz.h / 2, null, 0, Math.max(dz.w, dz.h));
  return !!(q && desplegarCombatiente(s, q[0], q[1]));
}

/* ---------- Respuesta nodal ----------
 * Durante la activación de un agente del Círculo: usar ahora un ardid de estrategia (paga su coste) o cambiar uno ya usado en
 * este punto de inflexión por otro (todos cuestan 1 PM: sin coste extra). Devuelve true si cambió algo. */
export async function respuestaNodal(s, coste = COSTE_ARDID_CC) {
  const c = comandoPorId(C.COMANDO), todos = c.ardides.estrategia, usados = (tray.ardides && tray.ardides[s]) || [];
  const libres = todos.filter(n => !usados.includes(n));
  if (!libres.length) { registro(CN().respuestaNada); return false; }
  const nuevo = await elegirOpcion({ titulo: ARDID_C.respuesta, quien: TEAMNAME[s], texto: CN().respuestaElige, porDefecto: libres[0],
    opciones: libres.map(n => ({ id: n, etiqueta: n, detalle: (T.ardidDesc[n] || '').slice(0, 90) })) });
  if (!nuevo || !libres.includes(nuevo)) return false;
  let quitar = null;
  if (usados.length) {
    const r = await elegirOpcion({ titulo: ARDID_C.respuesta, quien: TEAMNAME[s], texto: CN().respuestaComo(nuevo), porDefecto: 'usar',
      opciones: [{ id: 'usar', etiqueta: CN().respuestaUsar(coste), detalle: tray.cp[s] < coste ? CN().sinPM : '' },
        ...usados.filter(n => todos.includes(n)).map(n => ({ id: n, etiqueta: CN().respuestaCambiar(n) }))] });
    if (r && r !== 'usar') quitar = r;
  }
  if (!quitar) {
    if (tray.cp[s] < coste) { pista(CN().sinPM); return false; }
    tray.cp[s] -= coste;
  }
  tray.ardides = tray.ardides || [[], []];
  tray.ardides[s] = [...usados.filter(n => n !== quitar), nuevo];
  registro(quitar ? CN().logRespuestaCambia(quitar, nuevo) : CN().logRespuestaUsa(nuevo));
  return true;
}

/* ---------- La computadora con el Círculo Canóptico ---------- */
// Gambito de los nodos: cada nodo va hasta 3″ hacia un marcador de objetivo (uno por nodo, los pares más cercanos primero), sin atravesar
// muros ni chocar con otros nodos. Si ya está a 1″ o menos del suyo, se queda.
export function moverNodosSolos(s) {
  if (!juegaCC(s) || !tray || tray.tp <= 1) return 0;
  tray.nodosMovidos = tray.nodosMovidos && tray.nodosMovidos.tp === tray.tp ? tray.nodosMovidos : { tp: tray.tp, ids: [] };
  // reparto: primero el par nodo-objetivo más cercano de todos, luego el siguiente, sin repetir ninguno
  const pares = nodosDeBando(s).flatMap(m => OBJECTIVES.map(o => ({ m, o, d: dist(m.x, m.y, o.x, o.y) }))).sort((a, b) => a.d - b.d);
  const conNodo = new Set(), conObj = new Set(), reparto = [];
  for (const q of pares) if (!conNodo.has(q.m.id) && !conObj.has(q.o)) { conNodo.add(q.m.id); conObj.add(q.o); reparto.push(q); }
  let n = 0;
  for (const { m, o: obj } of reparto) {
    if (tray.nodosMovidos.ids.includes(m.id)) continue;
    const d = dist(m.x, m.y, obj.x, obj.y), falta = d - m.r - OBJ_R - 0.5;   // acabar a medio dedo de su borde
    if (falta <= 0.25) continue;
    for (let k = Math.min(C.MOVER_GAMBITO, falta); k > 0.25; k -= 0.5) {
      const x = m.x + (obj.x - m.x) * k / d, y = m.y + (obj.y - m.y) * k / d;
      if (!enMesa(x, y, m.r) || choca(x, y, m.r, m.id) || C.muroEntre(m, { x, y })) continue;
      tray.marcadores = tray.marcadores.map(q => q.id === m.id ? { ...q, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 } : q);
      tray.nodosMovidos.ids.push(m.id);
      registro(CN().logMueve(+k.toFixed(1)));
      n++;
      break;
    }
  }
  if (n) redibujar();
  return n;
}
// Fase de estrategia de la computadora: mueve los nodos y usa Hiperescudos (1 PM) y, si aún tiene 2 PM, Amplificación
// transdinámica, guardando al menos 1 PM para Esclavo para el sacrificio o Estallido de escudos.
export function estrategiaIA(s) {
  if (!juegaCC(s) || !tray || !esDeLaIA(s)) return;
  moverNodosSolos(s);
  tray.ardides = tray.ardides || [[], []];
  for (const [n, minimo] of [[ARDID_C.hiper, COSTE_ARDID_CC], [ARDID_C.ampl, COSTE_ARDID_CC + 1]]) {
    if (tray.ardides[s].includes(n) || tray.cp[s] < minimo) continue;
    tray.cp[s] -= COSTE_ARDID_CC;
    tray.ardides[s] = [...tray.ardides[s], n];
    registro(CN().logIAArdid(TEAMNAME[s], n, COSTE_ARDID_CC));
  }
}

/* ---------- Control de nodo de obeliscos (Geomante) ---------- */
// En las acciones de misión que piden controlar un marcador, el Geomante puede medir desde uno de sus nodos: cuenta como si tuviera
// el objetivo en su zona de control cuando está a 1″ o menos del borde de un nodo (el objetivo lo tiene que controlar su bando).
// Las de la app (Asegurar, Saquear, Transmitir) lo piden todas; Recoger marcador y Recuperar, que quedan fuera, aún no existen.
// Operar portillo con una escotilla junto a un nodo: aún no hay esa acción.
enRangoMision.push((op, obj) => C.esGeomante(op) && nodosDeBando(op.team).some(n => puntoEnControl({ x: n.x, y: n.y, base: n.r * 50.8 }, obj, OBJ_R)));
