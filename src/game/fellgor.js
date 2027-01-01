/**
 * Reglas de los Expoliagores Impíos (sin DOM). Textos en src/i18n/es.js (T.fellgor); perfiles en src/data/teams/fellgor.js;
 * efectos sobre las tiradas, ardides y equipo en src/ui/fellgor.js.
 *
 * Furia asesina (regla de facción), con nuestras palabras:
 *  - op.furia = true cuando el agente tiene una ficha de Furia asesina de su bando; op.furiaGolpes cuenta los golpes
 *    normales que ha recibido con la ficha (el segundo lo incapacita, aunque sean de acciones de Combatir distintas).
 *  - Sin ficha, el daño que lo incapacitaría no lo hace: le deja 1 herida (SUPUESTO: el texto no dice cuántas), gana la
 *    ficha, se descartan los dados de ataque que queden y una orden de ocultarse pasa a trabarse.
 *  - Con ficha: está lesionado (el Combatiente no puede estarlo), no puede tener orden de ocultarse, no puede recoger
 *    marcadores, hacer acciones únicas (salvo Golpe circular) ni de misión (salvo Abrir brecha y Operar portillo) y para
 *    controlar marcadores su LPA cuenta 1 (aplExtraMarcadores). Solo queda incapacitado si termina su activación o
 *    reacción, o por los golpes y disparos descritos (src/engine/dice.js: resolverDisparo, danarVida).
 * Los números del motor viven en src/engine/dice.js y efectos.js; aquí van las reglas que no dependen de una tirada.
 */
import { KINDS } from '../engine/world.js';
import { enControl } from '../engine/control.js';
import { CTRL } from '../config.js';
import { opGap, opR } from '../engine/geometry.js';
import { danarAgente } from '../engine/efectos.js';

export const COMANDO = '3464059773';
export const esFellgor = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
export const tieneFuria = op => !!op && !!op.furia;

// El agente gana la ficha (ya tiene 1 herida como mínimo): una orden de ocultarse pasa a trabarse. true si cambió la orden.
export function ganarFuria(op) {
  op.furia = true; op.furiaGolpes = 0;
  if (op.order === 'conceal') { op.order = 'engage'; return true; }
  return false;
}
// Tras una tirada: si el agente tiene la ficha no puede estar oculto. true si cambió la orden.
export function sincronizarFuria(op) {
  if (op && op.furia && op.alive && op.order === 'conceal') { op.order = 'engage'; return true; }
  return false;
}
// Al terminar su activación o reacción con la ficha, queda incapacitado. true si cae ahora.
export function caeAlTerminar(op) {
  if (!op || !op.alive || !op.furia) return false;
  op.wounds = 0; op.alive = false;
  return true;
}
// Los que cuentan como incapacitados para el rival en la operación de asesinato (src/ui/ops.js, caidos): también con ficha
// de Furia asesina. Un agente aún sin desplegar está fuera de la mesa (alive: false), pero no es una baja: sin esto la partida empezaba 5-5
export const cuentaComoBaja = op => !!op && op.deployed !== false && (!op.alive || !!op.esfuerzoRE || (esFellgor(op) && !!op.furia));      // esfuerzoRE: cae, pero hace su última acción (Sucesores Recuperadores)

// ¿Puede hacer esta acción única con la ficha de Furia asesina? Solo el Golpe circular (SUPUESTO: en la hoja del Vándalo
// la acción se llama Golpe circular y en la regla de facción, "Golpe de barrido")
export const unicaConFuria = id => id === 'golpeCircular';

/* ---------- acciones únicas ---------- */
// Golpe circular (Vándalo): 1D3+1 de daño a cada otro agente a 2″ o menos y visible
export const ALCANCE_GOLPE = 2;
// `ven(a, b)`: visibilidad; d3(): 1D3. Devuelve [{ op, d3, dano }]
export function golpeCircular(op, ops, ven, d3, die = null) {
  const out = [];
  for (const o of ops) {
    if (!o.alive || o.deployed === false || o.id === op.id || opGap(op, o) > ALCANCE_GOLPE + 1e-9 || !ven(op, o)) continue;
    const v = d3(), dano = v + 1;
    danarAgente(o, dano, die);
    out.push({ op: o, d3: v, dano });
  }
  return out;
}
// Rejuvenecimiento apoplético (Chamán): 2D3 heridas, o 6 si el agente ha incapacitado a un enemigo luchando
export const ALCANCE_REJUVENECIMIENTO = 6;
export const rejuvenecimiento = (op, d1, d2) => op.mataCombate ? 6 : Math.ceil(d1 / 2) + Math.ceil(d2 / 2);
// A latigazos (Domador): alcance de su efecto
export const ALCANCE_LATIGAZOS = 3;

// Capa de oscuridad (Chamán): los Expoliagores amigos a 3″ o menos de él y visibles para él, con orden de ocultarse y a cubierto,
// no son blanco válido mientras dure el efecto (src/ui/fellgor.js, gancho sinBlancoEnCobertura de src/engine/shots.js).
// SUPUESTO: el propio Chamán también cuenta (la regla no dice "otro").
export const ALCANCE_CAPA = 3;

// Torbellino de cuchillas (Flujogrey): Reposicionarse libre con 2″ más, atravesando zonas de control enemigas.
export const EXTRA_TORBELLINO = 2;
// Los enemigos cuya zona de control toca el recorrido (`path`: puntos [x, y, ...] del centro de la peana). SUPUESTO: también
// cuenta la del enemigo en cuya zona empezaba.
export function zonasAtravesadas(op, path, ops) {
  const R = opR(op), out = [];
  const distSeg = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy;
    const t = q > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / q)) : 0;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  // en algún punto del tramo está de verdad en su zona de control (un muro en medio lo impide)
  const ve = (e, a, b) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
    for (let k = 0; k <= n; k++) if (enControl({ ...op, x: a[0] + (b[0] - a[0]) * k / n, y: a[1] + (b[1] - a[1]) * k / n, z: e.z || 0 }, e)) return true;
    return false;
  };
  for (const e of ops) {
    if (!e.alive || e.deployed === false || e.team === op.team) continue;
    const r = R + opR(e) + CTRL + 1e-9;
    let toca = false;
    for (let i = 0; i < path.length && !toca; i++) {
      const a = path[i], b = path[i + 1] || a;
      toca = distSeg(e.x, e.y, a[0], a[1], b[0], b[1]) <= r && ve(e, a, b);
    }
    if (toca) out.push(e);
  }
  return out;
}
// 1D3+1 de daño a cada uno; d3(): 1D3. Devuelve [{ op, d3, dano }]
export function danoTorbellino(enemigos, d3, die = null) {
  return enemigos.map(o => { const v = d3(), dano = v + 1; danarAgente(o, dano, die); return { op: o, d3: v, dano }; });
}

// Bomba de viruelas (Putrecuerno): usa granadas aturdidoras sin gastar los usos del comando (aunque el comando no las haya
// elegido: SUPUESTO); un enemigo que en el chequeo de aturdimiento de su granada saca 3+ sufre la mitad del dado, hacia arriba.
export const bombaViruelas = (op, id = 'granadaAturdidora') => id === 'granadaAturdidora' && esFellgor(op) && claveDe(op) === 'putrecuerno';
export const danoViruelas = dado => dado >= 3 ? Math.ceil(dado / 2) : 0;

// ¡Al ataque! (gambito del Cuernoférreo sin ficha): un Expoliagor amigo a 6″ o menos y visible (SUPUESTO: puede ser el propio
// Cuernoférreo), y él y cada otro Expoliagor amigo a 2″ o menos de ese y visible para él hacen un Correr libre.
export const ALCANCE_AL_ATAQUE = 6, RADIO_AL_ATAQUE = 2;
const vivoEnMesa = o => o.alive && o.deployed !== false;
export const cuernoferreoDe = (team, ops) => ops.find(o => vivoEnMesa(o) && o.team === team && esFellgor(o) && claveDe(o) === 'cuernoferreo') || null;
export function elegiblesAlAtaque(cuerno, ops, ven) {
  if (!cuerno || cuerno.furia) return [];
  return ops.filter(o => vivoEnMesa(o) && o.team === cuerno.team && esFellgor(o)
    && (o.id === cuerno.id || (opGap(cuerno, o) <= ALCANCE_AL_ATAQUE + 1e-9 && ven(cuerno, o))));
}
export const grupoAlAtaque = (elegido, ops, ven) => [elegido, ...ops.filter(o => vivoEnMesa(o) && o.team === elegido.team && o.id !== elegido.id
  && esFellgor(o) && opGap(elegido, o) <= RADIO_AL_ATAQUE + 1e-9 && ven(elegido, o))];

// Impulso sangriento: otro Expoliagor amigo apostado a 3″ o menos del enemigo caído y visible para él
export const ALCANCE_IMPULSO = 3;
export const candidatosImpulso = (asesino, caido, ops, ven) => ops.filter(o => vivoEnMesa(o) && o.ready && o.team === asesino.team && o.id !== asesino.id
  && esFellgor(o) && opGap(o, caido) <= ALCANCE_IMPULSO + 1e-9 && ven(o, caido));

// Asalto despiadado: Cargar libre de 3″ como mucho (como el Cargar libre de Predisposición homicida)
// Marcadores: con ficha de Furia asesina la LPA cuenta 1 para controlarlos, salvo el Pena de Muerte (Portaicono), que además
// cuenta 1 más. Devuelve lo que hay que sumar a su LPA.
export function aplExtraMarcadores(op) {
  if (!esFellgor(op)) return 0;
  if (claveDe(op) === 'penaDeMuerte') return 1;
  return op.furia ? 1 - (op.apl || 0) : 0;
}
// Berserker (Triturador): Recoger marcador y las acciones de misión (salvo Abrir brecha y Operar portillo) cuestan 1 PA más
export const paExtraBerserker = (op, esMision, id) => esMision && esFellgor(op) && claveDe(op) === 'triturador'
  && !['abrirBrecha', 'operarPortillo'].includes(id) ? 1 : 0;
