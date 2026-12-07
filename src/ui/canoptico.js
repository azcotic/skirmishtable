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
 *   la matriz, tienen 1 menos en sus dos Daños (mínimo 2). SUPUESTO: se mira dónde está al combatir.
 * - Repulsión criptogravítica: PENDIENTE (el movimiento aún no cobra 1″ extra al entrar en la matriz).
 * Ardides de tiroteo:
 * - Estallido de escudos (recibirDano): ignora el daño de un dado normal contra un agente del Círculo en la matriz (o con la
 *   matriz interpuesta).
 * - Animar nodos de obeliscos: en lugar de activar a un agente, mueve los nodos hasta 6″ entre todos (se redondea cada
 *   movimiento a la pulgada); luego activa el rival. Con Nodos de obeliscos despiertos, 1D3 usos sin coste.
 * - Respuesta nodal y Esclavo para el sacrificio: PENDIENTES.
 * Equipo de facción: Ataúd de nanoescarabajos (1D3 heridas al activarse; panels.js), Cambiafases (una vez por punto de
 * inflexión, Penetración 1 menos al disparar al Geomante), Nodos de obeliscos despiertos. Manipulador de matriz: PENDIENTE.
 * Reglas de ficha: Firmeza, Constructo prescindible, Defensa agresiva, Destierro dimensional. Pendientes: Reanimar, Escabullirse
 * incesantemente, Centinela armado, Control de nodo de obeliscos.
 */
import { ajustesArma, repiteDefensaValor } from '../engine/dice.js';
import { aplExtraObjetivo, controlForzado } from '../engine/objetivos.js';
import { BH, BW, DROPZONES, OPS } from '../engine/world.js';
import { distanciaAZona } from '../engine/deploy.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { aturdir, danarAgente } from '../engine/efectos.js';
import { registrarDisparador } from '../game/disparadores.js';
import { marcadoresDe, nuevoMarcador } from '../game/marcadores.js';
import { alternativasUnica } from '../game/unicas.js';
import { darApoyo } from '../game/kommandos.js';
import { comandoPorId } from '../data/teams/index.js';
import * as C from '../game/canoptico.js';
import { T } from '../i18n/es.js';
import { elegirOpcion } from './tirada.js';
import { state } from '../state.js';
import { TEAMNAME } from '../config.js';

export const COSTE_ARDID_CC = 1;   // confirmar costo: las cartas no lo muestran
export const ARDID_C = {
  hiper: 'Hiperescudos', ampl: 'Amplificación transdinámica', repulsion: 'Repulsión criptogravítica', drena: 'Drenaalmas',
  estallido: 'Estallido de escudos', animar: 'Animar nodos de obeliscos', respuesta: 'Respuesta nodal', esclavo: 'Esclavo para el sacrificio',
};
export const PENDIENTES_C = [ARDID_C.repulsion, ARDID_C.respuesta, ARDID_C.esclavo];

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
    if (C.enMatriz(a, mat(s)) || (b && b.team === s && C.esCC(b) && C.enMatriz(b, mat(s)))) {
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
repiteDefensaValor.push((b, dados, save, what) => {
  if (!tray || !C.esCC(b) || !activo(b.team, ARDID_C.hiper)) return null;
  const a = what && OPS.find(o => o.id === what.by);
  if (!protegido(a, b)) return null;
  const cuenta = {};
  for (const v of dados) if (v === 1 || (v < save && v !== 6)) cuenta[v] = (cuenta[v] || 0) + 1;
  const mejor = Object.entries(cuenta).sort((p, q) => q[1] - p[1] || p[0] - q[0])[0];
  return mejor ? +mejor[0] : null;
});

/* ---------- control de marcadores: nodos y Firmeza ---------- */
controlForzado.push((obj, apl) => tray ? C.controlNodos(obj, apl, tray.marcadores) : undefined);
aplExtraObjetivo.push(m => C.esCC(m) && C.claveDe(m) === 'trepatumbas' ? 3 - (m.apl || 0) : 0);   // Firmeza: cuenta LPA 3

/* ---------- acciones únicas: la alternativa de la matriz ---------- */
// "Si este agente está en tu matriz, puedes elegir a otro agente que también lo esté" (sin alcance ni vista)
alternativasUnica.push((op, o) => C.esCC(op) && enSuMatriz(op) && C.enMatriz(o, mat(op.team)));

/* ---------- ardides de tiroteo ---------- */
registrarDisparador({
  id: 'estallido', ardid: ARDID_C.estallido, momento: 'recibirDano', coste: () => COSTE_ARDID_CC,
  quien: ctx => ctx.b.team,
  condicion: ctx => protegido(ctx.a, ctx.b) && (ctx.normales || 0) > 0 && ctx.w.dmgN > 0 && ctx.r.dmg > 0,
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
function esperarToque(texto, valida) {
  return new Promise(resolve => {
    toque = { valida, resolve };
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
// Gambito de estrategia. 1.er punto de inflexión: colocar los 3 nodos en su territorio. Después: mover cada uno hasta 3″.
export async function gambitoNodos(s) {
  if (!juegaCC(s) || !tray) return;
  if (tray.tp <= 1 && !faltanNodos(s)) return;   // en el 1.er punto de inflexión solo se colocan
  if (faltanNodos(s)) {
    while (faltanNodos(s)) {
      const n = nodosDeBando(s).length + 1, r = 0.5;
      const p = await esperarToque(CN().colocaNodo(n, C.NODOS), (x, y) =>
        !enMesa(x, y, r) ? CN().fueraMesa : !C.enTerritorio(x, y, s, DROPZONES, distanciaAZona) ? CN().fueraTerritorio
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
      : C.muroEntre(m, { x, y }) ? CN().atraviesaMuro : null);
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
// La parte de las acciones del Círculo que no es "elegir un agente" (panels.js hace el resto). deps: { snapshot, rollFor, rolled,
// fairNote, ven }. Devuelve true si la acción se hizo.
export async function perturbacion(op, deps) {
  const p = await esperarToque(CN().perturbacionPista, (x, y) => dist(op.x, op.y, x, y) - opR(op) > 8 + 1e-9 ? CN().perturbacionLejos : null);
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
export const ataudPendiente = op => !!tray && C.esCC(op) && equipo(op.team, 'ataud') && op.alive && op.ready && !op.reaccion
  && op.ataudTP !== tray.tp && ((op.used && op.used.length) || op.ap < op.apl);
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
