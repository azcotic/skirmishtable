/**
 * Reglas de los Orkomandos (sin DOM). Textos en src/i18n/es.js; perfiles en src/data/teams/kommandos.js; efectos sobre
 * tiradas y ardides en src/ui/kommandos.js.
 *
 * Con nuestras palabras:
 *  - Degolladorez (regla de facción): los Orkomandos (salvo el Garrapato Bomba) pueden Cargar con orden de ocultarse y
 *    conservan esa orden (por eso Aztutoz pero brutoz tiene sentido).
 *  - La hora de laz tortaz (Noble): dos acciones de Combatir en su activación.
 *  - Apoyo (¡Manoz a la obra! del Noble y Ezkuchadme del Teleko): un Orkomando amigo distinto (salvo Garrapato Bomba) a 6″
 *    o menos y visible suma 1 a su LPA hasta el final de su siguiente activación.
 *  - Ezkurridizo (Kanijo): sin orden de trabarse; tras cobertura no es blanco válido (salvo a 2″ o menos).
 *  - Eztúpido (Garrapato Bomba): sin orden de ocultarse; solo Cargar, Combatir, Correr, Disparar y Reposicionarse.
 *  - Prescindible (Garrapato Bomba): no cuenta en la operación de bajas.
 *  - Ez lo mejor ke zabez hazer? (Rajador): tras combatir o contraatacar, si sigue en pie, 1D3 de daño al enemigo.
 *  - Posición oculta (Francotiradork): su arma "oculto" solo se puede usar en el primer Disparar de la batalla.
 *  - Equipo de facción: Rebanadoraz, Dinamita (1 vez por batalla, comando), Arpón (1 vez por punto de inflexión, comando),
 *    Culata plegable (la Piztola y la Piztola kalambrazo pierden Alcance). Se reparten con repartirEquipo().
 */
import { CTRL, WPN } from '../config.js';
import { KINDS } from '../engine/world.js';
import { opGap } from '../engine/geometry.js';
import { danarVida, regla } from '../engine/dice.js';

export const COMANDO = '3348911404';
export const ALCANCE_APOYO = 6;
export const ARMA_DINAMITA = 'ok.dinamita', ARMA_ARPON = 'ok.arpon', ARMA_REBANADORA = 'ok.rebanadoraEquipo';

export const esOrko = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
export const esGarrapato = op => esOrko(op) && claveDe(op) === 'garrapatoBomba';
export const esGrot = op => esOrko(op) && claveDe(op) === 'kanijo';
// "ORKOMANDO (salvo GARRAPATO BOMBA)": Degolladorez, Apoyo, ardides de estrategia
export const orkoNoGarrapato = op => esOrko(op) && !esGarrapato(op);
// "ORKOMANDO (salvo GARRAPATO BOMBA o GROT)": equipo de facción y ardid Zolo ez un razguño
export const orkoGrande = op => esOrko(op) && !esGarrapato(op) && !esGrot(op);
export const prescindible = esGarrapato;

/* ---------- Apoyo (+1 LPA) ---------- */
// ¿Puede recibir Apoyo `t` de `op`? (otro Orkomando amigo, no Garrapato Bomba, a 6″ o menos; visible lo comprueba la interfaz)
export const puedeRecibirApoyo = (op, t) => !!t && t.alive && t.id !== op.id && t.team === op.team && orkoNoGarrapato(t) && opGap(op, t) <= ALCANCE_APOYO + 1e-9;
// Suma 1 al LPA. `noParez`: la tiene activa (No te parez): ignora cualquier cambio de LPA. true si lo recibe.
export function darApoyo(t, noParez = false) {
  if (!t || !t.alive || t.apoyo || noParez) return false;
  t.apoyo = true; t.apl += 1;
  if (t.ready && !(t.used || []).length && t.ap === t.apl - 1) t.ap += 1;   // aún no activó
  return true;
}
// Al terminar su activación se acaba el Apoyo. true si lo tenía.
export function quitarApoyo(t) {
  if (!t || !t.apoyo) return false;
  t.apoyo = false; t.apl = Math.max(1, t.apl - 1);
  return true;
}

/* ---------- Rajador ---------- */
// Tras combatir o contraatacar: si el Rajador sigue en pie, 1D3 de daño al otro. `d3()` da 1D3. Devuelve el paso o null.
export function rajadorTrasCombate(est, die) {
  const pasos = [];
  [0, 1].forEach(i => {
    const yo = est.ops[i], otro = est.ops[1 - i];
    if (claveDe(yo) !== 'rajador' || !esOrko(yo) || !est.vida[i].alive || !est.vida[1 - i].alive) return;
    const dado = die(), dmg = Math.ceil(dado / 2);
    const semilla = danarVida(est, 1 - i, dmg, die);
    pasos.push({ quien: i, tipo: 'rajador', dado, dmg, ...(semilla ? { semilla } : {}) });
  });
  return pasos;
}

/* ---------- Francotiradork: Posición oculta ---------- */
// El arma "oculto" solo vale la primera vez que el agente realiza Disparar en la batalla
export const posicionOculta = (op, k) => !!op && !!WPN[k] && !!regla(WPN[k].rules, 'Hidden*') && (op.disparosBatalla || 0) > 0;

/* ---------- Dinamita y Arpón ---------- */
// ¿Alguien del comando ya usó esa arma? (Dinamita: una vez por batalla; Arpón: se borra al empezar cada punto de inflexión)
export const usadaPorComando = (ops, team, k) => ops.some(o => o.team === team && ((o.usos || {})[k] || 0) > 0);
export const agotadaKommandos = (ops) => (op, k) => {
  const base = String(k).split('~')[0];
  if (posicionOculta(op, k)) return true;
  if ((base === ARMA_DINAMITA || base === ARMA_ARPON) && esOrko(op)) return usadaPorComando(ops, op.team, base);
  return false;
};
// Al empezar un punto de inflexión el Arpón vuelve a estar disponible
export function reiniciarArpon(ops) { for (const o of ops) if (o.usos && o.usos[ARMA_ARPON]) delete o.usos[ARMA_ARPON]; }

/* ---------- reparto del equipo de facción ---------- */
export const EQUIPO = ['rebanadoraz', 'dinamita', 'arpon', 'culata'];
const CULATA = { 'ok.piztola': 'ok.piztolaCulata', 'ok.piztolaKalambrazo': 'ok.piztolaKalambrazoCulata' };
// Al empezar la partida (tras cargar el mapa): da a cada agente las armas de su equipo de facción.
// faccionPorBando: tray.equipoFaccion. Además el Garrapato Bomba empieza con orden de trabarse (no puede ocultarse).
export function repartirEquipo(ops, faccionPorBando = []) {
  for (const o of ops) {
    if (!esOrko(o)) continue;
    const eq = (faccionPorBando || [])[o.team] || [];
    const quita = k => k === ARMA_DINAMITA || k === ARMA_ARPON || k === ARMA_REBANADORA;
    o.weapons = o.weapons.filter(k => !quita(k));
    if (esGarrapato(o)) { o.order = 'engage'; continue; }
    if (!orkoGrande(o)) continue;
    if (eq.includes('rebanadoraz') && !o.weapons.includes('ok.rebanadora')) o.weapons.push(ARMA_REBANADORA);   // el Orkorraso ya tiene una mejor
    if (eq.includes('dinamita')) o.weapons.push(ARMA_DINAMITA);
    if (eq.includes('arpon')) o.weapons.push(ARMA_ARPON);
    if (eq.includes('culata')) {
      o.weapons = o.weapons.map(k => CULATA[k] || k);
      if (CULATA[o.weapon]) o.weapon = CULATA[o.weapon];
    }
  }
}

/* ---------- Garrapato Bomba: Explosiva* y ¡Bum! ---------- */
// Explosiva*: puede Disparar con el arma aunque esté en la zona de control de un enemigo; no elige blanco: él mismo es el
// blanco principal (sin cobertura ni ofuscado) y el Área alcanza a los que estén cerca de él.
export const ARMA_EXPLOZIVOZ = 'ok.explozivoz';
export const esExplosiva = w => !!w && (w.rules || []).includes('Explosive*');
// ¡Bum!: incapacitado sin haber usado sus Explozivoz (Limitada 1) -> tira dados; con algún 4+ hace un Disparar libre con ellas
// (centrado en él) antes de retirarlo. SUPUESTO: se tiran siempre 2D6 (la regla deja elegir 1D6 o 2D6 y la app no ve
// motivo para tirar menos).
export const DADOS_BUM = 2;
export const debeBum = op => esGarrapato(op) && !op.alive && op.deployed !== false && !op.bumHecho
  && (op.weapons || []).includes(ARMA_EXPLOZIVOZ) && !((op.usos || {})[ARMA_EXPLOZIVOZ] > 0);
export const exitoBum = dados => (dados || []).some(v => v >= 4);

/* ---------- Kachivachez táktikoz (Orkorraso) ---------- */
// Una vez por punto de inflexión cada una, un Orkorraso amigo puede hacer la Granada de humo y uno la Granada aturdidora sin
// gastar las granadas del comando (aunque no las haya elegido). Se apunta en tray.kachivache[bando][granada] = punto de inflexión.
export const KACHIVACHEZ = ['granadaHumo', 'granadaAturdidora'];
export const esOrkorraso = op => esOrko(op) && claveDe(op) === 'orkorraso';
export const kachivacheLibre = (op, id, tray) => esOrkorraso(op) && KACHIVACHEZ.includes(id)
  && !(tray && tray.kachivache && tray.kachivache[op.team] && tray.kachivache[op.team][id] === tray.tp);
export function gastarKachivache(op, id, tray) {
  tray.kachivache = tray.kachivache || [{}, {}];
  tray.kachivache[op.team] = { ...(tray.kachivache[op.team] || {}), [id]: tray.tp };
}

/* ---------- ¡Sssshhhh! (ardid de estrategia) ---------- */
// Los Orkomandos del bando que pueden hacer el Correr libre: los que ningún enemigo tiene como blanco válido, o los que tienen
// orden de ocultarse y están a más de 6″ de todo enemigo. `esBlancoValido(enemigo, op)` lo presta la interfaz (shots.js).
export const DISTANCIA_SSSHHHH = 6;
export function candidatosSsshhhh(ops, bando, esBlancoValido) {
  const enemigos = ops.filter(o => o.alive && o.deployed !== false && o.team !== bando);
  return ops.filter(o => o.alive && o.deployed !== false && o.team === bando && esOrko(o) && !enemigos.some(e => opGap(o, e) <= CTRL + 1e-9)
    && (!enemigos.some(e => esBlancoValido(e, o))
      || (o.order === 'conceal' && enemigos.every(e => opGap(o, e) > DISTANCIA_SSSHHHH + 1e-9))));
}
