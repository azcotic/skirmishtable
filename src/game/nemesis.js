/**
 * Reglas de la Garra Némesis (sin DOM). Textos en src/i18n/es.js (T.reglasFaccion, T.ardidDesc, T.equipo, T.nemesis);
 * las ventanas y los ganchos de la partida (disparadores, movimiento) están en src/ui/nemesis.js.
 *
 * Ataviados de medianoche (regla de facción), con nuestras palabras: cuando un enemigo dispara a un agente de la Garra
 * Némesis, este cuenta como ofuscado si se cumplen las dos cosas:
 *  - está a más de 8″ de todos los agentes enemigos que lo ven (incluido quien dispara);
 *  - está a 1″ o menos de terreno pesado que no esté por debajo de él, o parte de su peana está bajo terreno aventajado.
 * Simplificaciones: el terreno pesado se busca en el suelo (los muros y el terreno pesado de la mesa); "bajo terreno
 * aventajado" = en el suelo, debajo de un piso superior.
 *
 * Equipo de facción (tray.equipoFaccion[bando]):
 *  - Piel desollada: un enemigo a 2″ o menos de un agente de la Garra Némesis no repite sus dados de ataque que sacaron 1.
 *  - Trofeo atroz: una vez por batalla, el agente que incapacita a un enemigo a 2″ o menos gana la ficha (op.trofeo);
 *    los enemigos a 2″ o menos que lo ven restan 1 al Ataque de sus armas, ataquen a quien ataquen.
 *  - Inhibidores de comunicaciones: un enemigo a 3″ o menos de un agente de la Garra Némesis no puede aumentar su LPA.
 *  - Cepo de cadena: al Retroceder un enemigo que está en la zona de control de un agente de la Garra Némesis (y no hay
 *    más enemigos en ella), tira 2D6 (1D6 si tiene más Heridas); con algún 4+ no puede Retroceder. Una vez por PI.
 *    Supuesto: si la tirada falla, el cepo no se gasta.
 */
import { ofuscado } from '../engine/shots.js';
import { ajustesArma, critDesde, d6, isInjured, sinRepetirTodo, sinRepetirUnos } from '../engine/dice.js';
import { aplExtraObjetivo, controlDe, enRangoDe, excluidoDeObjetivos } from '../engine/objetivos.js';
import { marcadoresDe } from './marcadores.js';
import { canSee } from '../engine/sight.js';
import { opGap, opR } from '../engine/geometry.js';
import { C_HEAVY, C_WALL, G, GRES, LEVELS, floorAt } from '../engine/grid.js';
import { KINDS, OBJECTIVES, OPS } from '../engine/world.js';
import { enControl } from '../engine/control.js';

export const COMANDO_GN = '3352828814';
export const esGarraNemesis = op => !!(op && KINDS[op.kind] && KINDS[op.kind].comando === COMANDO_GN);
// IMPERIUM y ADEPTUS ASTARTES: Ángeles de la Muerte, Caballeros Grises y Exploradores Lobo (también el Lobo Fenrisiano)
const IMPERIUM = ['2272196183', '2591533422', '3604255424'];
export const esImperium = op => !!(op && KINDS[op.kind] && IMPERIUM.includes(KINDS[op.kind].comando));

// La clave de agente (visionario, aullador...) si es de la Garra Némesis; si no, null
const claveGN = op => (op && KINDS[op.kind] && KINDS[op.kind].comando === COMANDO_GN) ? KINDS[op.kind].clave : null;
export const esAgenteGN = (op, clave) => claveGN(op) === clave;
// la mesa de la partida (para leer el equipo de cada bando y el punto de inflexión)
let tray = null;
export const conectarReglasNemesis = t => { tray = t; };
export const equipoGN = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
const cerca = (a, b, d) => opGap(a, b) <= d + 1e-9;
const vivo = o => !!o && o.alive && o.deployed !== false;

/* ---------- Ataviados de medianoche ---------- */
// ¿Hay terreno pesado (o muro) a 1″ o menos del borde de su peana? Solo en el suelo: lo de un piso de arriba está "por
// encima", y lo que pisa un agente en un piso superior está por debajo de él.
export function cercaDeTerrenoPesado(op, rango = 1) {
  if (!G || (op.z || 0) > 0) return false;
  const alcance = opR(op) + rango, r = Math.ceil(alcance / GRES) + 1, ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  for (let j = Math.max(0, cj - r); j <= Math.min(G.ny - 1, cj + r); j++)
    for (let i = Math.max(0, ci - r); i <= Math.min(G.nx - 1, ci + r); i++) {
      const c = G.cls[j * G.nx + i];
      if (c !== C_WALL && c !== C_HEAVY) continue;
      if (Math.hypot((i + 0.5) * GRES - op.x, (j + 0.5) * GRES - op.y) - GRES * 0.71 <= alcance) return true;
    }
  return false;
}
// ¿Está en el suelo, con la peana (su centro o su borde) debajo de un piso superior?
export function bajoAventajado(op) {
  if ((op.z || 0) > 0 || !LEVELS.length) return false;
  const R = opR(op), puntos = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]];
  return LEVELS.some(L => puntos.some(([dx, dy]) => floorAt(L, op.x + dx, op.y + dy)));
}
// Ataviados de medianoche: ¿cuenta como ofuscado `op` ante un disparo a `distancia`″?
export function ataviados(op, distancia) {
  if (!esGarraNemesis(op) || !(distancia > 8)) return false;
  const visto = OPS.some(e => e.alive && e.deployed !== false && e.team !== op.team && opGap(e, op) <= 8 + 1e-9 && canSee(e, op));
  if (visto) return false;
  return cercaDeTerrenoPesado(op) || bajoAventajado(op);
}
ofuscado.push((ojo, blanco, gap) => ataviados(blanco, gap));

/* ---------- repeticiones de dados de ataque ---------- */
// Piel desollada: (atacante, rival) => true si el atacante no puede repetir sus dados que sacaron 1
sinRepetirUnos.push((atacante, rival) => esGarraNemesis(rival) && equipoGN(rival.team, 'pielDesollada') && cerca(atacante, rival, 2));
// Los índices de dados que no se pueden repetir por esa regla
export const unosFijos = (op, rival, dice) =>
  new Set(sinRepetirTodo.some(f => f(op, rival)) ? dice.map((v, i) => i)   // Aullador: ninguno se repite
    : sinRepetirUnos.some(f => f(op, rival)) ? dice.map((v, i) => v === 1 ? i : -1).filter(i => i >= 0) : []);
// Repite todos los dados fallados (los de `fijos` no); devuelve cuántos repitió. Es lo que hace la regla de arma Implacable.
export function repetirFallos(dice, hit, rules, die, fijos = new Set()) {
  const cd = critDesde(rules);
  let n = 0;
  for (let i = 0; i < dice.length; i++) {
    const v = dice[i];
    if (fijos.has(i) || (v !== 1 && (v >= cd || v >= hit))) continue;
    dice[i] = die(); n++;
  }
  return n;
}
// Los dados fallados que se pueden repetir: [{ i, v }]
export const fallos = (dice, hit, rules, fijos = new Set()) => {
  const cd = critDesde(rules);
  return dice.map((v, i) => ({ i, v })).filter(({ i, v }) => !fijos.has(i) && !(v !== 1 && (v >= cd || v >= hit)));
};

/* ---------- Vocogrito ---------- */
// Cuántas activaciones lleva el bando (la suma de las de sus agentes): el Vocogrito dura hasta que active a otro agente
export const activacionesDe = team => OPS.filter(o => o.team === team).reduce((a, o) => a + (o.activaciones || 0), 0);
// ¿Tiene `op` un Vocogrito encima? No puede activarse hasta que su bando active a otro agente (en este mismo PI)
export const vocogritoBloquea = op => !!tray && !!op && !!op.vocogrito && op.vocogrito.tp === tray.tp && op.vocogrito.n === activacionesDe(op.team);

/* ---------- Habilidades de los agentes ---------- */
// Aullador: un enemigo a 3″ o menos de un Aullador no puede repetir sus dados de ataque (al disparar, combatir o contraatacar)
sinRepetirTodo.push(atacante => OPS.some(g => vivo(g) && g.team !== atacante.team && esAgenteGN(g, 'aullador') && cerca(g, atacante, 3)));
// Portaicono (Ventrilokar): su LPA cuenta 1 más para controlar marcadores
aplExtraObjetivo.push(op => esAgenteGN(op, 'ventrilokar') ? 1 : 0);
// Arrancadle la piel (Robapieles): el agente elegido no controla marcadores hasta el siguiente punto de inflexión
excluidoDeObjetivos.push(op => !!tray && op.sinMarcadoresTP === tray.tp);
// Letal n+ para un arma: baja el umbral si ya tiene uno más alto, o lo añade
const conLetal = (w, n) => {
  const actual = (w.rules || []).find(r => /^Lethal \d\+$/.test(r)), v = actual ? parseInt(actual.slice(7), 10) : 7;
  if (v <= n) return w;
  return { ...w, rules: [...(w.rules || []).filter(r => r !== actual), `Lethal ${n}+`] };
};
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a || !b) return w;
  const melee = modo !== 'disparo';
  // Apetito por la crueldad (Aullador): al combatir (no al contraatacar) contra un enemigo herido, sus garras tienen Letal 4+
  if (modo === 'combate' && esAgenteGN(a, 'aullador') && b.wounds < b.maxW) w = conLetal(w, 4);
  // Atormentador cruel (Combatiente): contra un enemigo lesionado o con 7 Heridas o menos, sus armas tienen Letal 5+
  if (esAgenteGN(a, 'combatiente') && (isInjured(b) || b.maxW <= 7)) w = conLetal(w, 5);
  // Tirano de los pozos de desollado (Robapieles): al combatir o contraatacar, el daño de 3 o más que recibe baja en 1
  if (melee && esAgenteGN(b, 'robapieles') && (w.dmgN >= 3 || w.dmgC >= 3)) w = { ...w, dmgN: w.dmgN >= 3 ? w.dmgN - 1 : w.dmgN, dmgC: w.dmgC >= 3 ? w.dmgC - 1 : w.dmgC };
  return w;
});

/* ---------- Visionario: puntos de Clarividencia ---------- */
export const hayVisionario = team => OPS.some(o => vivo(o) && o.team === team && esAgenteGN(o, 'visionario'));
export const puntosClarividencia = team => (tray && tray.clarividencia && hayVisionario(team) ? tray.clarividencia[team] : 0) || 0;
// Al preparar cada fase de estrategia: 1D3 puntos para cada bando con un Visionario en pie. Devuelve [[bando, puntos]]
export function prepararClarividencia(die = d6) {
  if (!tray) return [];
  tray.clarividencia = [0, 0]; tray.usoTP = {};
  const out = [];
  for (const s of [0, 1]) if (hayVisionario(s)) { const n = Math.ceil(die() / 2); tray.clarividencia[s] = n; out.push([s, n]); }
  return out;
}
export function gastarClarividencia(team) {
  if (puntosClarividencia(team) < 1) return false;
  tray.clarividencia[team] -= 1;
  return true;
}
// Las reglas que se pueden usar una vez por punto de inflexión (Corazonada, Portento): ¿ya se usó este PI?
export const usadaEsePI = (regla, team) => !!tray && !!tray.usoTP && tray.usoTP[regla + team] === tray.tp;
export function marcarUsadaEsePI(regla, team) { tray.usoTP = tray.usoTP || {}; tray.usoTP[regla + team] = tray.tp; }

/* ---------- Siembramiedos: Envenenar objetivo ---------- */
export const objetivoEnvenenado = (idObjetivo, team) => !!tray && marcadoresDe('envenenado', tray.marcadores).some(m => m.equipo === team && m.datos && m.datos.objetivo === idObjetivo);
// Los marcadores de objetivo que `op` controla, sin enemigos disputándolos ni una ficha suya ya puesta
export const objetivosEnvenenables = op => OBJECTIVES.filter(o => enRangoDe(op, o) && controlDe(o).controla === op.team
  && !objetivoEnvenenado(o.id, op.team) && !OPS.some(e => vivo(e) && e.team !== op.team && enRangoDe(e, o)));

/* ---------- Trofeo atroz ---------- */
// Al incapacitar `killer` a `victim`: ¿gana la ficha? (una vez por batalla y bando) true si la gana
export function ganaTrofeo(killer, victim) {
  if (!tray || !esGarraNemesis(killer) || !killer.alive || killer.trofeo || !equipoGN(killer.team, 'trofeoAtroz')) return false;
  if (tray.trofeoUsado && tray.trofeoUsado[killer.team]) return false;
  if (!cerca(killer, victim, 2)) return false;
  killer.trofeo = true;
  tray.trofeoUsado = tray.trofeoUsado || [false, false];
  tray.trofeoUsado[killer.team] = true;
  return true;
}
// -1 al Ataque de las armas de un enemigo a 2″ o menos de un agente con la ficha y que lo ve, ataque a quien ataque
ajustesArma.push((w, a) => {
  if (!w || !a || !OPS.some(g => vivo(g) && g.trofeo && g.team !== a.team && esGarraNemesis(g) && cerca(a, g, 2) && canSee(a, g))) return w;
  return { ...w, atk: Math.max(1, w.atk - 1) };
});

/* ---------- Inhibidores de comunicaciones ---------- */
// ¿Está `op` a 3″ o menos de un agente de la Garra Némesis con los inhibidores? Entonces no puede aumentar su LPA.
export const lpaBloqueado = op => !!tray && !!op && OPS.some(g => vivo(g) && g.team !== op.team && esGarraNemesis(g) && equipoGN(g.team, 'inhibidores') && cerca(g, op, 3));

/* ---------- Cepo de cadena ---------- */
// `op` (enemigo) va a Retroceder: devuelve null si el cepo no se puede usar, o { g, dados, ok } con lo que salió
export function cepoDeCadena(op, die = d6) {
  if (!tray || !vivo(op)) return null;
  const g = OPS.find(o => vivo(o) && o.team !== op.team && esGarraNemesis(o) && equipoGN(o.team, 'cepoCadena') && enControl(o, op)
    && !OPS.some(x => vivo(x) && x.team === op.team && x.id !== op.id && enControl(o, x)));
  if (!g || (tray.cepoTP && tray.cepoTP[g.team] === tray.tp)) return null;
  const dados = op.maxW > g.maxW ? [die()] : [die(), die()];
  const ok = dados.some(v => v >= 4);
  if (ok) { tray.cepoTP = tray.cepoTP || [null, null]; tray.cepoTP[g.team] = tray.tp; }
  return { g, dados, ok };
}
