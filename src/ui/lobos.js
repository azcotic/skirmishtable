/**
 * Efectos de los Exploradores Lobo sobre las tiradas, las acciones y los ardides (reglas sin DOM en src/game/lobos.js; perfiles en
 * src/data/teams/exploradores-lobo.js). Se conecta a los mismos ganchos que src/ui/kommandos.js y src/ui/ardides.js.
 * Textos en src/i18n/es.js (T.lobos, T.ardidDesc, T.equipo, T.unicas).
 *
 * Reglas de facción: Tormenta elemental (el bando coloca su marcador de Tormenta como gambito en la fase de estrategia, desde la
 * pantalla de ardides; Cargar con orden de ocultarse dentro de la Tormenta) y Astartes a la caza (regla Astartes, con el plasma).
 * Reglas de ficha: Rudo veterano, Cirugía espiritual, Temperamento fiero, Furia de la tempestad, Depredador instintivo, Mina de
 * disrupción y Mina de proximidad, Lanzar las runas. Acciones únicas: Bálsamos curativos, Sentidos de cazador, Llamar a la
 * tormenta, Colocar y Recoger la mina (usarUnicaLobos).
 * Ardides de estrategia (tray.ardides[bando]): Mordisco de la tormenta, Luchadores salvajes, Ocultos en la tormenta, Ira tempestuosa.
 * Ardides de tiroteo (src/game/disparadores.js): Tocado por Lokyar, Fisiología transhumana y Sentidos aguzados.
 * Equipo de facción (tray.equipoFaccion[bando]): Armas gélidas, Colgantes rúnicos, Collares de dientes de lobo, Trofeos y talismanes.
 *
 * SUPUESTOS (ver docs/PENDIENTE.md): Ocultos en la tormenta repite el dado de defensa fallado más bajo; Tocado por Lokyar repite todos
 * los fallos; Colgantes rúnicos se ofrece (gratis) antes de la defensa; la Mina usa dados locales (fuera de línea) y, si el Trampero cae
 * llevándola, la app la deja en el sitio permitido más cercano a un enemigo.
 * Armas gélidas: Letal 5+ solo para el filopuñal, como el PDF inglés vigente; la carta en español dice 4+ (sus propias erratas, 5+).
 */
import { enControl, puntoEnControl } from '../engine/control.js';
import { CTRL, WPN } from '../config.js';
import { ajustesArma, ajustesDefensa, clasificarDefensa, danarVida, ignoraLesion, reglasOp, renaceSeguro, trasCombate } from '../engine/dice.js';
import { opGap, opR } from '../engine/geometry.js';
import { avisoRudo, danarAgente, ignoraAturdir } from '../engine/efectos.js';
import { ofuscado } from '../engine/shots.js';
import { BH, BW, OPS } from '../engine/world.js';
import { accionesVetadas, alMover, alcanceArma, blancoConArdid, blancoValidoCon, cargarOculto, cortesMovimiento, ordenAlReaccionar, vetoAccion } from '../game/acciones.js';
import { activar, registrarDisparador } from '../game/disparadores.js';
import { puedeUsarArdid } from '../game/fases.js';
import { ACCIONES_SIN_PARAR, accionesSinParar, aplicarSinParar, cruceMina, danoMina, enTormenta, esFenrisiano, esLobo, claveDe, finSinParar, lanzarRunas, loboNoFenrisiano, minaDe,
  objetivosBalsamos, ponerTormenta, puedeDejarMina, puedeSinParar, quienActivaMina, sitioMinaCaida, tormentaDe, totalMina, COMANDO } from '../game/lobos.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { UNICAS, efectoEn, ponerEfecto, vetoUnica } from '../game/unicas.js';
import { RULES } from '../rules/index.js';
import { sellosExtra } from './ardides.js';
import { ganchos } from './saurios-plan.js';
import { elegirOpcion } from './tirada.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';

export const COSTE_ARDID_LOBOS = 1;   // los ardides de los Exploradores Lobo cuestan 1 PM
export const ARDID_L = {
  mordisco: 'Mordisco de la tormenta', luchadores: 'Luchadores salvajes', ocultos: 'Ocultos en la tormenta', ira: 'Ira tempestuosa',
  lokyar: 'Tocado por Lokyar', fisiologia: 'Fisiología transhumana', aguzados: 'Sentidos aguzados', devolver: 'Devolver el ataque',
};
export const PENDIENTES_L = [];

// ayudas de la interfaz que presta panels.js (sin importarlo: evita ciclos)
let tray = null, h = { registro: () => {}, redibujar: () => {}, hint: () => {}, aMapa2D: () => {}, snapshot: () => {}, ven: () => true, enLinea: () => false, esIA: () => false };
export const conectarLobos = (t, ayudas) => { tray = t; Object.assign(h, ayudas || {}); };
const M = () => (tray && tray.marcadores) || [];
const activo = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
const equipo = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
const dentro = op => esLobo(op) && enTormenta(op, op.team, M());
const tiene = (w, r) => w.rules.some(x => x === r || x.startsWith(r + ' '));
const conRegla = (w, r) => tiene(w, r.split(' ')[0]) ? w : { ...w, rules: [...w.rules, r] };
const conAguzados = w => ({ ...conRegla({ ...w, rules: [...w.rules.filter(r => !/^Range /.test(r)), `Range ${Math.min(6, alcanceArma(w))}"`] }, 'Seek Light'), sinOfuscar: true });
const d3 = () => 1 + Math.floor(Math.random() * 3);
const d6 = () => 1 + Math.floor(Math.random() * 6);
// ¿El comando incluye un Portacolmillos? (Cirugía espiritual: vale aunque esté incapacitado)
const hayPortacolmillos = s => OPS.some(o => o.team === s && esLobo(o) && claveDe(o) === 'portacolmillos');

/* ---------- reglas de facción y de ficha ---------- */
cargarOculto.push(op => esFenrisiano(op) || (esLobo(op) && !!tormentaDe(op.team, M())));   // Depredador instintivo; Tormenta elemental
// Tormenta elemental: esa carga tiene que terminar completamente dentro de la Tormenta (la usa input.js al trazar la ruta): null o el motivo
export const motivoCargaTormenta = (op, aqui) => esLobo(op) && !esFenrisiano(op) && op.order === 'conceal' && !enTormenta(aqui, op.team, M()) ? 'cargaTormenta' : null;
ordenAlReaccionar.push(op => esLobo(op) && dentro(op));                                 // Astartes a la caza: al reaccionar dentro de la Tormenta
const psiquica = k => !!WPN[k] && WPN[k].type === 'R' && WPN[k].rules.includes('PSYCHIC');
vetoAccion.push((op, accion) => accion === 'shoot' && esLobo(op) && psiquica(op.weapon) && (op.disparadas || []).some(psiquica) ? 'dosPsiquicas' : null);
accionesVetadas.push((op, accion) => esFenrisiano(op) && accion === 'shoot');           // Depredador instintivo: sin Disparar
ignoraLesion.push(op => loboNoFenrisiano(op) && hayPortacolmillos(op.team));            // Cirugía espiritual
renaceSeguro.push(op => esLobo(op) && claveDe(op) === 'jefeManada');                     // Rudo veterano (una vez: op.semillaUsada)
vetoUnica.push((op, id) => {
  if (esFenrisiano(op)) return 'depredador';                                            // Depredador instintivo: sin acciones únicas
  if (!esLobo(op) || !UNICAS[id] || !UNICAS[id].lobos) return null;
  if (id === 'balsamosCurativos') {
    if (tray && op.balsamosTP === tray.tp) return 'yaEsePI';
    if (!objetivosBalsamos(op, OPS).length) return 'sinHeridos';
  }
  const mina = minaDe(op.team, M());
  if (id === 'colocarMina' && (mina || op.minaUsada)) return 'minaColocada';
  if (id === 'recogerMina' && (!mina || !puntoEnControl(op, { x: mina.x, y: mina.y, z: op.z }))) return 'sinMina';
  return null;
});

// Armas que cambian según la Tormenta, las fichas, los ardides y el equipo
ajustesArma.push((w, a, b, modo) => {
  if (!w) return w;
  if (esLobo(a)) {
    const k = claveDe(a);
    if (k === 'cazador' && dentro(a)) w = conRegla(w, 'Severe');                                              // Temperamento fiero
    if (k === 'tirador' && dentro(a) && /^Rifle de plasma/.test(w.name)) {                                    // Furia de la tempestad
      w = conRegla(w, 'Punishing');
      if (tiene(w, 'Hot')) w = { ...w, rules: w.rules.filter(r => r !== 'Hot') };
    }
    const sc = k === 'ojogelido' && w.name === 'Carabina bólter instigador' && efectoEn(a, 'sentidosCazador', OPS);
    if (sc && sc.opcion === 'severa') w = conRegla(w, 'Severe');                                              // Sentidos de cazador
    if (sc && sc.opcion === 'saturacion') w = { ...conRegla(w, 'Saturate'), sinOfuscar: true };
    if (w.type === 'M' && activo(a.team, ARDID_L.ira) && (dentro(a) || (a.tormentaInicio && !a.reaccion))) w = conRegla(w, 'Balanced');               // Ira tempestuosa
    if (w.name === 'Filopuñal' && equipo(a.team, 'armasGelidas') && dentro(a))                                // Armas gélidas
      w = { ...w, rules: [...w.rules.filter(r => !/^Lethal /.test(r)), 'Lethal 5+'] };
    if (w.type === 'R' && aguzadoVale(a, b)) w = conAguzados(w);                                              // Sentidos aguzados
  }
  // Mordisco de la tormenta: cuando un Explorador Lobo combate, el enemigo dentro de la Tormenta contraataca con 1 Ataque menos (mínimo 3)
  if (modo === 'contraataque' && b && esLobo(b) && a && a.team !== b.team && w.type === 'M' && w.atk > 3 && activo(b.team, ARDID_L.mordisco) && enTormenta(a, b.team, M()))
    w = { ...w, atk: w.atk - 1 };
  return w;
});

// Llamar a la tormenta (alternativa): el amigo elegido, dentro de la Tormenta, está ofuscado frente a quien esté a más de 3″
ofuscado.push((ojo, blanco, gap) => gap > 3 && esLobo(blanco) && dentro(blanco) && !!efectoEn(blanco, 'llamarTormenta', OPS));

// Ocultos en la tormenta: al dispararle dentro de la Tormenta, repite un dado de defensa (el fallado más bajo; queda guardado en
// `what` para que la misma tirada dé lo mismo si se vuelve a resolver). Fisiología transhumana: un normal pasa a crítico.
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!ctx || !w || w.type !== 'R' || !esLobo(b) || !activo(b.team, ARDID_L.ocultos) || !dentro(b) || !ctx.die) return null;
  const dice = [...(dfn.dice || [])], what = ctx.what || {};
  const falla = v => v !== 6 && (v === 1 || v < ctx.save);
  let r = what.ocultos;
  if (!r || dice[r.i] !== r.antes) {
    const i = dice.map((v, k) => [v, k]).filter(([v]) => falla(v)).sort((x, y) => x[0] - y[0]).map(([, k]) => k)[0];
    if (i === undefined) return null;
    r = what.ocultos = { i, antes: dice[i], v: ctx.die() };
  }
  dice[r.i] = r.v;
  return { ...clasificarDefensa(dice, ctx.save, dfn.cover), dice, nota: 'ocultos' };
});
ajustesDefensa.push((dfn, b, w, ctx) => ctx && ctx.what && ctx.what.fisiologiaLobo && loboNoFenrisiano(b) && dfn.norm > 0
  ? { norm: dfn.norm - 1, crit: dfn.crit + 1, nota: 'fisiologia' } : null);

// Luchadores salvajes: al terminar de contraatacar un Explorador Lobo que sigue en pie y en la zona de control del enemigo, 1D3+1
trasCombate.push((est, die) => {
  const lobo = est.ops && est.ops[1], rival = est.ops && est.ops[0];
  if (est.rudo && est.rudo[1]) return;   // Rudo veterano: al final de esa acción no hay Luchadores salvajes
  if (!esLobo(lobo) || !activo(lobo.team, ARDID_L.luchadores) || !est.vida[1].alive || !est.vida[0].alive) return;
  if (!enControl(lobo, rival)) return;
  const dado = die(), dmg = Math.ceil(dado / 2) + 1;
  const semilla = danarVida(est, 0, dmg, die);
  est.pasos.push({ quien: 1, tipo: 'luchadores', dado, dmg, ...(semilla ? { semilla } : {}) });
});
export const textoPasosL = (pasos, a, b) => (pasos || []).filter(p => p.tipo === 'luchadores')
  .map(p => ' ' + T.lobos.luchadores((p.quien === 0 ? a : b).name, (p.quien === 0 ? b : a).name, Math.ceil(p.dado / 2), p.dmg)).join('');

// Collares de dientes de lobo: como los Sellos de pureza (src/ui/ardides.js, aplicarSellos)
sellosExtra.push((op, eq) => loboNoFenrisiano(op) && eq(op.team, 'collares') ? T.lobos.collares(op.name) : null);

/* ---------- ardides de tiroteo y equipo con ventana ---------- */
registrarDisparador({
  id: 'fisiologiaLobo', ardid: ARDID_L.fisiologia, momento: 'trasDefensa', coste: () => COSTE_ARDID_LOBOS,
  quien: ctx => ctx.b.team,
  condicion: ctx => loboNoFenrisiano(ctx.b) && ctx.w.type === 'R' && ctx.r.dfn.norm > 0,
  efecto: ctx => { ctx.what.fisiologiaLobo = true; h.registro(T.lobos.logFisiologia(ctx.b.name)); },
});
// Sentidos aguzados: al elegir blanco a 6″ o menos, sus armas a distancia tienen Alcance 6″ y Buscadora (Ligero) y el blanco no está
// ofuscado, hasta el final de esa acción de Disparar (finAguzados, desde doShoot de panels.js)
export const finAguzados = op => { if (op) delete op.aguzado; };
const aguzadoVale = (a, b) => !!a && !!a.aguzado && !!tray && a.aguzado.tp === tray.tp && a.aguzado.act === (a.activaciones || 0)
  && (!b || opGap(a, b) <= 6 + 1e-9);
registrarDisparador({
  id: 'aguzados', ardid: ARDID_L.aguzados, momento: 'elegirBlanco', coste: () => COSTE_ARDID_LOBOS,
  quien: ctx => ctx.a.team,
  condicion: ctx => esLobo(ctx.a) && opGap(ctx.a, ctx.b) <= 6 + 1e-9 && !aguzadoVale(ctx.a),
  efecto: ctx => aguzar(ctx.a),
});
function aguzar(op) { op.aguzado = { tp: tray.tp, act: op.activaciones || 0 }; h.registro(T.lobos.logAguzados(op.name)); }
// El arma con Sentidos aguzados si eso hace válido un blanco (oculto tras terreno ligero) que sin el ardid no lo sería
export function armaConAguzados(op, w, shot) {
  if (!tray || !op || !w || !shot || w.type !== 'R' || !esLobo(op) || h.enLinea() || h.esIA(op.team) || blancoValidoCon(w, shot)) return w;
  if (!aguzadoVale(op) && !puedeUsarArdid(tray.cp, tray.ardidesT || [[], []], op.team, ARDID_L.aguzados, COSTE_ARDID_LOBOS)) return w;
  const w2 = conAguzados(w);
  return blancoValidoCon(w2, shot) ? w2 : w;
}
blancoConArdid.push((op, w, shot) => armaConAguzados(op, w, shot) !== w);
// Lo mismo al disparar: pregunta antes de gastar el PM. Devuelve el arma, o null si el jugador dijo que no
export async function usarAguzados(op, w, shot) {
  const w2 = armaConAguzados(op, w, shot);
  if (w2 === w || aguzadoVale(op)) return w2;
  const V = T.ventanaArdid, id = await elegirOpcion({ titulo: ARDID_L.aguzados, quien: op.name, texto: T.lobos.aguzadosTexto(op.name), porDefecto: 'no',
    opciones: [{ id: 'si', etiqueta: V.activar(COSTE_ARDID_LOBOS, tray.cp[op.team]) }, { id: 'no', etiqueta: V.noActivar }] });
  if (id !== 'si' || !activar(tray, op.team, ARDID_L.aguzados, false, COSTE_ARDID_LOBOS)) return null;
  aguzar(op);
  return w2;
}
// Tocado por Lokyar: al combatir (no al contraatacar) a más de 5″ de todo otro amigo, repite sus dados de ataque fallados
registrarDisparador({
  id: 'lokyar', ardid: ARDID_L.lokyar, momento: 'trasAtaqueCombate', coste: () => COSTE_ARDID_LOBOS,
  quien: ctx => ctx.angel.team,
  condicion: ctx => ctx.k === 0 && loboNoFenrisiano(ctx.angel)
    && !OPS.some(o => o.alive && o.deployed !== false && o.team === ctx.angel.team && o.id !== ctx.angel.id && opGap(o, ctx.angel) <= 5 + 1e-9)
    && ctx.lados[0][2].dice.some(v => v === 1 || v < ctx.lados[0][3]),
  efecto: ctx => {
    const [, , roll, hit, w] = ctx.lados[0], die = ctx.est.die || d6, fijos = (ctx.fijos || [])[0];
    roll.dice = roll.dice.map((v, i) => (v !== 1 && v >= hit) || (fijos && fijos.has(i)) ? v : die());
    ctx.reclasificar(0, roll, hit, w);
    h.registro(T.lobos.logLokyar(ctx.angel.name));
  },
});
// Colgantes rúnicos (una vez por punto de inflexión): al dispararle dentro de la Tormenta, la Penetración baja 1 (como el Sello del Caos)
registrarDisparador({
  id: 'colgantes', ardid: 'Colgantes rúnicos', momento: 'antesDefensa', gratis: true,
  quien: ctx => ctx.b.team,
  condicion: ctx => loboNoFenrisiano(ctx.b) && equipo(ctx.b.team, 'colgantes') && dentro(ctx.b) && tiene(ctx.w, 'Piercing')
    && !(tray.colgantes && tray.colgantes[ctx.b.team] === tray.tp),
  efecto: ctx => {
    tray.colgantes = tray.colgantes || [null, null]; tray.colgantes[ctx.b.team] = tray.tp;
    ctx.what.sello = true; h.registro(T.lobos.logColgantes(ctx.b.name));
  },
});
// Trofeos y talismanes: al combatir o contraatacar dentro de la Tormenta, el primer éxito normal que le hace daño hace 1 menos.
// Se apoya en el Asterismo Quetzl del motor (rasgos de combate: quetzl), que hace lo mismo.
export const trofeosVale = op => loboNoFenrisiano(op) && equipo(op.team, 'trofeos') && dentro(op);
reglasOp.push(op => trofeosVale(op) ? { quetzl: true } : null);

/* ---------- Tormenta: colocar o mover el marcador ---------- */
let tormentaPend = null, alColocar = () => {}, desde = null, alVolver = () => {};
export const colocacionTormenta = { tipo: 'tormenta', nombre: () => T.marcadores.tormenta, coste: () => desde ? T.colocar.pa(UNICAS.llamarTormenta.pa) : '', valida: () => null,
  hacer: (x, y) => colocarTormenta(x, y), volver: () => { cancelarTormenta(); state.mode = null; h.hint(T.ayuda.inicio); alVolver(); } };
export const colocacionMina = { tipo: 'minaDisrupcion', nombre: () => T.unicas.colocarMina.nombre, coste: () => T.colocar.pa(UNICAS.colocarMina.pa),
  valida: (x, y) => { const op = OPS.find(o => o.id === minaPend); return op && puedeDejarMina(op, x, y, OPS) ? null : T.lobos.minaLejos; },
  alcance: () => { const op = OPS.find(o => o.id === minaPend); return op && { x: op.x, y: op.y, r: opR(op) + CTRL }; },
  hacer: (x, y) => colocarMinaEn(x, y), volver: () => { minaPend = null; state.mode = null; h.hint(T.ayuda.inicio); } };
// Pide un toque en el mapa para colocar la Tormenta de `lado`. `op`: el Sacerdote que la mueve con Llamar a la tormenta (gasta PA)
export function pedirTormenta(lado, alTerminar, op = null, alCancelar = null) {
  alVolver = alCancelar || (() => {});
  tormentaPend = lado; alColocar = alTerminar || (() => {}); desde = op ? op.id : null;
  state.mode = 'tormenta'; h.hint(T.lobos.colocaTormenta);
  h.aMapa2D();
}
export function colocarTormenta(x, y) {
  if (tormentaPend == null) return false;
  const lista = ponerTormenta(tormentaPend, x, y, M());
  if (!lista) return true;
  h.snapshot();
  marcarInicioLobos();
  const op = desde && OPS.find(o => o.id === desde);
  if (op) { op.ap -= UNICAS.llamarTormenta.pa; op.used.push('unica:llamarTormenta'); op.psiPI = [...(op.psiPI || []), 'u:llamarTormenta']; }
  tray.marcadores = lista;
  const lado = tormentaPend; tormentaPend = null; desde = null; state.mode = null; h.hint(T.ayuda.inicio);
  h.registro(op ? T.lobos.logLlamar(op.name) : T.lobos.logTormenta(lado));
  revisarMina(); h.redibujar(); alColocar();
  return true;
}
export const hayTormentaPendiente = () => tormentaPend != null;
export const cancelarTormenta = () => { tormentaPend = null; desde = null; };
// ¿El bando juega con Exploradores Lobo? (para ofrecer el gambito en la pantalla de ardides)
export const bandoLobos = lado => OPS.some(o => o.team === lado && esLobo(o));

// Ira tempestuosa: quién está dentro de su Tormenta cuando nadie está a mitad de una activación (es decir, al empezar la siguiente).
// Se llama en cada pintado sin activación en curso (panels.js)
export function marcarInicioLobos() { for (const o of OPS) if (esLobo(o)) o.tormentaInicio = o.alive && dentro(o); }

/* ---------- Mina de disrupción ---------- */
let minaPend = null;
export function colocarMinaEn(x, y) {
  const op = minaPend && OPS.find(o => o.id === minaPend);
  if (!op) { minaPend = null; return false; }
  if (!puedeDejarMina(op, x, y, OPS)) { h.hint(T.lobos.minaLejos); return true; }
  h.snapshot();
  const m = nuevoMarcador('minaDisrupcion', x, y, { equipo: op.team, dueno: op.id, datos: { trampero: op.id } }, M());
  if (!m) return true;
  tray.marcadores = [...M(), m];
  op.ap -= UNICAS.colocarMina.pa; op.used.push('unica:colocarMina');
  minaPend = null; state.mode = null; h.hint(T.ayuda.inicio);
  h.registro(T.lobos.logMina(op.name));
  revisarMina(); h.redibujar();
  return true;
}
// Un movimiento que mete la mina en su zona de control se corta ahí (input.js, landDrag)
cortesMovimiento.push((op, ruta) => tray ? cruceMina(op, ruta, M()) : null);
// El Trampero que cae llevando la mina la deja a su lado; si no cabe en ningún sitio permitido, se retira con él
export function soltarMinaCaidos() {
  if (!tray) return;
  for (const o of OPS) {
    if (o.alive || o.deployed === false || o.minaUsada || !esLobo(o) || claveDe(o) !== 'maestroTrampero' || minaDe(o.team, M())) continue;
    const s = sitioMinaCaida(o, OPS, BW, BH);
    const m = s && nuevoMarcador('minaDisrupcion', s[0], s[1], { equipo: o.team, dueno: o.id, datos: { trampero: o.id } }, M());
    if (m) tray.marcadores = [...M(), m]; else o.minaUsada = true;
    h.registro(m ? T.lobos.logMinaCae(o.name) : T.lobos.logMinaPierde(o.name));
  }
}
// La primera vez que la mina queda en la zona de control de otro agente: se retira, −1 LPA y 2D3+3 de daño (1D3+6 cerca de la Tormenta).
// `movido`: quien acaba de moverse; si es él y aguanta, su acción termina ahí
export function revisarMina(movido = null) {
  if (!tray) return;
  for (const mina of M().filter(m => m.tipo === 'minaDisrupcion')) {
    const quien = quienActivaMina(mina, OPS);
    if (!quien) continue;
    tray.marcadores = M().filter(m => m !== mina);
    const tr = OPS.find(o => o.id === (mina.datos || {}).trampero);
    if (tr) tr.minaUsada = true;
    const tirada = danoMina(mina, M(), d3), total = totalMina(tirada);
    if (quien.minaLPA == null && !ignoraAturdir.some(f => f(quien))) {      // (hay reglas que ignoran los cambios de LPA)
      const activo = quien.ready && ((quien.used || []).length > 0 || quien.ap < quien.apl);
      quien.minaLPA = (quien.activaciones || 0) + (activo ? 1 : 0);
      quien.apl = Math.max(1, quien.apl - 1); quien.ap = Math.min(quien.ap, quien.apl);
    }
    danarAgente(quien, total, d6);
    h.registro(T.lobos.logMinaExplota(quien.name, tirada.dados, total, tirada.cerca) + (!quien.alive ? T.heridas.incapacitado : quien === movido ? T.lobos.minaTermina : ''));
    h.redibujar();
    if (!quien.alive) h.revisar();
  }
}
alMover.push(op => revisarMina(op));
avisoRudo.push(op => { if (OPS.includes(op)) h.registro(T.lobos.rudo(op.name)); });
// Al terminar la activación de un agente: la Mina le quita el −1 LPA al acabar su siguiente activación
export function trasActivacionLobos(op) {
  if (op && op.minaLPA != null && (op.activaciones || 0) > op.minaLPA) { op.apl += 1; delete op.minaLPA; }
  if (finSinParar(op)) h.registro(T.lobos.finSinParar(op.name));   // Sin parar: el −1 LPA acaba con su siguiente activación
}

/* ---------- Sin parar (gambito estratégico del Lobo Fenrisiano, desde la pantalla de ardides) ----------
 * El movimiento libre usa la recolocación libre de src/ui/input.js (arrastrar; Esc o tocar otro agente lo omite y no gasta el
 * gambito). Cargar: hasta Movimiento + 2″ y debe acabar en la zona de control de un enemigo; Reposicionarse y Retroceder: hasta
 * su Movimiento, fuera de las zonas de control enemigas. SIMPLIFICACIÓN: no usa las restricciones de ruta de cada acción más allá
 * de las de la carga. En línea, el −1 LPA no viaja (solo fuera de línea). */
accionesVetadas.push((op, accion) => !!op.sinParar && ACCIONES_SIN_PARAR.includes(accion));   // ninguna de las tres hasta acabar
export const fenrisianoSinParar = lado => OPS.find(o => o.team === lado && puedeSinParar(o)) || null;
export async function pedirSinParar(lado, alTerminar) {
  const op = fenrisianoSinParar(lado), fin = () => { if (alTerminar) alTerminar(); };
  if (!op || !ganchos.recolocar) { fin(); return; }
  const L = T.lobos;
  const accion = await elegirOpcion({ titulo: L.sinPararNombre, quien: op.name, texto: L.sinPararDesc, porDefecto: null,
    opciones: accionesSinParar(op, OPS).map(a => ({ id: a, etiqueta: L.sinPararAccion[a] })) });
  if (!accion) { fin(); return; }
  const max = accion === 'charge' ? RULES.moves.charge.allow(op) : RULES.moves.primary.allow(op);
  ganchos.recolocar({ op, max, lejos: null, cargar: accion === 'charge', alTerminar: fin,
    texto: L.sinPararPista(op.name, L.sinPararAccion[accion], max),
    // se llama solo al soltarlo (después del deshacer): ahí se gasta el gambito
    log: (n, d) => { aplicarSinParar(op, accion); return L.logSinParar(n, L.sinPararAccion[accion], d); } });
}

/* ---------- Devolver el ataque (ardid de tiroteo) ----------
 * Al final de la activación de un enemigo, o después de que un enemigo haga Combatir, un Explorador Lobo tuyo en su zona de
 * control hace un Combatir libre contra él. Solo fuera de línea. SUPUESTO: al final de la activación solo se ofrece cuando la
 * termina un jugador (contra la computadora, solo después de su Combatir). */
let luchar = null;   // doFight de src/ui/panels.js (lo presta al cargar: así no hay ciclo de módulos)
export const conectarLucharL = f => { luchar = f; };
const lobosContra = e => !e || !e.alive ? [] : OPS.filter(o => o.alive && o.deployed !== false && o.team !== e.team && esLobo(o)
  && enControl(o, e) && (o.weapons || []).some(k => WPN[k] && WPN[k].type === 'M'));
for (const momento of ['finActivacion', 'trasCombatir']) registrarDisparador({
  id: 'devolver-' + momento, ardid: ARDID_L.devolver, momento, coste: () => COSTE_ARDID_LOBOS,
  quien: ctx => 1 - ctx.op.team,
  condicion: ctx => !!luchar && lobosContra(ctx.op).length > 0 && !(ctx.rudo || []).includes(1 - ctx.op.team),   // Rudo veterano: no al final de esa acción
  efecto: async ctx => {
    const e = ctx.op, cands = lobosContra(e);
    let op = cands[0];
    if (!op) return;
    if (cands.length > 1) {
      const id = await elegirOpcion({ titulo: ARDID_L.devolver, quien: T.lobos.devolverQuien, texto: T.lobos.devolverElige(e.name), porDefecto: op.id,
        opciones: cands.map(o => ({ id: o.id, etiqueta: o.name, detalle: `${o.wounds}/${o.maxW}` })) });
      op = cands.find(o => o.id === id) || op;
    }
    h.registro(T.lobos.logDevolver(op.name, e.name));
    await luchar({ by: op.id, at: e.id, gratis: true });
  },
});

/* ---------- Lanzar las runas (antes de la batalla) ---------- */
export function lanzarRunasInicio(nombres) {
  if (!tray) return;
  tray.runas = [null, null]; tray.runasUsadas = [{}, {}];
  for (const s of [0, 1]) {
    if (!OPS.some(o => o.team === s && esLobo(o) && claveDe(o) === 'sacerdoteRunico')) continue;
    const r = lanzarRunas([d6(), d6(), d6()]);
    tray.runas[s] = r; tray.cp[s] += r.pm;
    h.registro(T.lobos.logRunas(nombres[s], r.dados, r.pm, r.gratis));
  }
}
// Repeticiones de mando gratis que le quedan al bando en este punto de inflexión (Lanzar las runas)
export function repeticionesGratis(s) {
  const r = tray && tray.runas && tray.runas[s];
  if (!r) return 0;
  return (r.gratis[tray.tp] || 0) - ((tray.runasUsadas[s] || {})[tray.tp] || 0);
}
export function gastarRepeticionGratis(s) {
  if (repeticionesGratis(s) <= 0) return false;
  const u = tray.runasUsadas[s] = tray.runasUsadas[s] || {};
  u[tray.tp] = (u[tray.tp] || 0) + 1;
  return true;
}

/* ---------- acciones únicas (las llama usarUnica de panels.js) ---------- */
// ayudas: { rollFor, fairNote, rolled, renderAll, logLine }
export async function usarUnicaLobos(op, id, ayudas) {
  const U = T.unicas, L = T.lobos, gastar = () => { op.ap -= UNICAS[id].pa; op.used.push('unica:' + id); };
  if (id === 'balsamosCurativos') {
    const objetivos = objetivosBalsamos(op, OPS);
    const elegido = await elegirOpcion({ titulo: U[id].nombre, quien: op.name, texto: U[id].desc, porDefecto: null,
      opciones: objetivos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
    const t = objetivos.find(o => o.id === elegido);
    if (!t) return;
    h.snapshot();
    const what = { k: 'balsamos', by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = ayudas.rollFor(what, (die, done, n) => {
      const d = Math.ceil(die() / 2), total = d + 3, antes = t.wounds;
      t.wounds = Math.min(t.maxW, t.wounds + total); gastar(); op.balsamosTP = tray.tp;
      ayudas.logLine(L.logBalsamos(op.name, t.name, d, t.wounds - antes) + ayudas.fairNote(n), true, true);
      ayudas.rolled(n, done);
    });
    if (why) h.hint(why);
    return;
  }
  if (id === 'sentidosCazador') {
    const opcion = await elegirOpcion({ titulo: U[id].nombre, quien: op.name, texto: U[id].desc, porDefecto: null,
      opciones: [{ id: 'severa', etiqueta: L.sentidosSevera }, { id: 'saturacion', etiqueta: L.sentidosSaturacion }] });
    if (!opcion) return;
    h.snapshot(); gastar();
    ponerEfecto(op, id, op, OPS);
    op.fx[op.fx.length - 1].opcion = opcion;
    ayudas.logLine(L.logSentidos(op.name, opcion));
    ayudas.renderAll();
    return;
  }
  if (id === 'llamarTormenta') {
    const amigos = OPS.filter(o => o.alive && o.deployed !== false && o.team === op.team && esLobo(o) && o.id !== op.id);
    const modo = await elegirOpcion({ titulo: U[id].nombre, quien: op.name, texto: U[id].desc, porDefecto: null,
      opciones: [{ id: 'mover', etiqueta: L.llamarMover }, ...(amigos.length ? [{ id: 'ofuscar', etiqueta: L.llamarOfuscar }] : [])] });
    if (modo === 'mover') { pedirTormenta(op.team, () => ayudas.renderAll(), op); return; }
    if (modo !== 'ofuscar') return;
    const elegido = await elegirOpcion({ titulo: U[id].nombre, quien: op.name, texto: L.llamarElige, porDefecto: null,
      opciones: amigos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: dentro(o) ? L.dentro : L.fuera })) });
    const t = amigos.find(o => o.id === elegido);
    if (!t) return;
    h.snapshot(); gastar(); op.psiPI = [...(op.psiPI || []), 'u:' + id];
    ponerEfecto(op, id, t, OPS);
    ayudas.logLine(L.logVelo(op.name, t.name));
    ayudas.renderAll();
    return;
  }
  if (id === 'colocarMina') { minaPend = op.id; state.mode = 'mina'; h.hint(L.colocaMina); h.aMapa2D(); return; }
  if (id === 'recogerMina') {
    h.snapshot(); gastar();
    tray.marcadores = M().filter(m => !(m.tipo === 'minaDisrupcion' && m.equipo === op.team));
    ayudas.logLine(L.logRecoger(op.name));
    ayudas.renderAll();
  }
}

export { COMANDO as COMANDO_LOBOS };
