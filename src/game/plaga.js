/**
 * Reglas de los Marines de Plaga (sin DOM). Textos en src/i18n/es.js; perfiles en src/data/teams/marines-plaga.js.
 *
 * Ficha de Veneno (regla de facción): `op.venenoPlaga` = bando (0 o 1) que la puso; un agente solo puede tener una.
 *  - Regla de arma Veneno ("Poison"): si el arma hace algún daño al resolver los dados, el agente contra el que
 *    se usó (salvo del propio bando) recibe una ficha si no tiene ya. Siempre que un agente con ficha se activa,
 *    sufre 1 de daño. No hay forma de retirarla: se queda hasta que el agente queda incapacitado. Si la recibe a mitad de su propia
 *    activación (op.venenoAct), no le hace daño hasta la siguiente vez que se active.
 *  - Regla de arma Tóxica ("Toxic"): si el blanco tenía ficha de ese bando antes de la acción, +1 a ambos Daños.
 *  - Bendición del Abuelo (Campeón): cuando un enemigo con ficha de este bando pierde heridas a 7″ o menos del
 *    Campeón, este recupera esas heridas (máximo 3 por punto de inflexión; no si está incapacitado).
 *    SUPUESTO: en partidas en línea aún no se aplica (cambiaría heridas del otro bando fuera de una tirada compartida).
 *  - Asquerosamente resistentes: cada dado de ataque que inflige 3 o más de daño a un Marine de Plaga tira 1D6;
 *    con 4+ el daño de ese dado baja en 1 (src/engine/dice.js, rasgos().asqueroso).
 *  - Fortaleza repugnante (Combatiente): al dispararle, los 5+ de sus dados de defensa son éxitos críticos.
 */
import { KINDS } from '../engine/world.js';
import { opGap } from '../engine/geometry.js';
import { regla } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { aplExtraObjetivo } from '../engine/objetivos.js';

export const COMANDO = '3466172522';
export const ALCANCE_BENDICION = 7, MAX_BENDICION = 3;
export const esPlaga = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op && op.kind] || {}).clave;
export const tieneVeneno = op => !!op && (op.venenoPlaga === 0 || op.venenoPlaga === 1);
// Portador del icono (Portaicono): su LPA cuenta 1 más para controlar marcadores (como el Portaicono de la Garra Némesis)
aplExtraObjetivo.push(op => esPlaga(op) && claveDe(op) === 'portaicono' ? 1 : 0);
export const venenoDe = (op, bando) => !!op && op.venenoPlaga === bando;

// Pone la ficha (si no tiene ya) a `b`. true si la recibe ahora.
export function darVeneno(a, b) {
  if (!b || !b.alive || tieneVeneno(b)) return false;
  b.venenoPlaga = a.team;
  if (b.ready && !b.reaccion && ((b.used || []).length || b.ap < b.apl)) b.venenoAct = b.activaciones || 0;
  return true;
}
// Regla de arma Veneno tras un disparo/golpe que hizo daño. true si el blanco la recibe ahora.
export function venenoDeArma(a, b, rules, hizoDano) {
  if (!regla(rules, 'Poison') || !hizoDano || !b || b.team === a.team) return false;
  return darVeneno(a, b);
}
// En un combate: ¿algún golpe de ese bando (0 atacante, 1 defensor) hizo daño?
export const danoCombate = (pasos, quien) => (pasos || []).some(p => p.quien === quien && p.tipo === 'golpe' && p.dmg > 0);

// Tóxica: +1 a ambos Daños contra quien ya tenía ficha de ese bando
export function aplicarToxica(w, a, b) {
  if (!w || !a || !b || !regla(w.rules, 'Toxic') || b.team === a.team || !venenoDe(b, a.team)) return w;
  return { ...w, dmgN: w.dmgN + 1, dmgC: w.dmgC + 1 };
}

// Bendición del Abuelo: `b` pierde `perdidas` heridas; los Campeones amigos de quien le puso la ficha, a 7″ o menos, las
// recuperan. Llamar ANTES de poner una ficha nueva. Devuelve [{ op, curadas }].
export function bendicion(ops, b, perdidas, tp) {
  if (!b || !tieneVeneno(b) || !(perdidas > 0)) return [];
  const out = [];
  for (const c of ops) {
    if (!c.alive || c.team !== b.venenoPlaga || claveDe(c) !== 'campeon' || !esPlaga(c) || opGap(c, b) > ALCANCE_BENDICION + 1e-9) continue;
    const usadas = c.abueloTP === tp ? (c.abueloN || 0) : 0;
    const cura = Math.min(perdidas, MAX_BENDICION - usadas, c.maxW - c.wounds);
    if (cura <= 0) continue;
    c.wounds += cura; c.abueloTP = tp; c.abueloN = usadas + cura;
    out.push({ op: c, curadas: cura });
  }
  return out;
}

// Al activarse un agente con ficha: 1 de daño (con Ventilación de veneno cerca, 1D3). Un agente sin ficha, con Ventilación de
// veneno cerca, tira 1D3 y con un 3 la recibe del bando `de`. Devuelve { tipo: 'dano' | 'ficha' | 'nada', valor }.
export function alActivarVeneno(op, vent, de, die) {
  if (tieneVeneno(op)) { const d = vent ? Math.ceil(die() / 2) : 1; danarAgente(op, d, die); return { tipo: 'dano', valor: d }; }
  if (!vent) return { tipo: 'nada', valor: 0 };
  const d = Math.ceil(die() / 2);
  if (d === 3) { op.venenoPlaga = de; return { tipo: 'ficha', valor: d }; }
  return { tipo: 'nada', valor: d };
}

// Mayal giratorio (Luchador): 1D3+2 a cada otro agente a 2″ o menos y visible. `ven(a, b)`: visibilidad;
// d3(): 1D3. Si es enemigo y el D3 sale 3, ficha de Veneno. Devuelve [{ op, d3, dano, ficha }]
export const ALCANCE_MAYAL = 2;
export function mayalGiratorio(op, ops, ven, d3, die = null) {
  const out = [];
  for (const o of ops) {
    if (!o.alive || o.deployed === false || o.id === op.id || opGap(op, o) > ALCANCE_MAYAL + 1e-9 || !ven(op, o)) continue;
    const d = d3(), dano = d + 2;
    danarAgente(o, dano, die);
    const ficha = o.team !== op.team && d === 3 && darVeneno(op, o);
    out.push({ op: o, d3: d, dano, ficha });
  }
  return out;
}

// Lentos y mortíferos: ¿se movió más de 3″ en esta activación? op.movido suma lo recorrido (también trepar y cruzar terreno
// accesible); lo lleva src/ui/input.js y se borra al terminar la activación.
export const MAX_LENTOS = 3;
export const lento = op => (op.movido || 0) <= MAX_LENTOS + 1e-6;

// Vitalidad pútrida: 2D6; con suma 7 recupera 7 heridas, si no tantas como el dado más alto
export const vitalidad = (d1, d2) => d1 + d2 === 7 ? 7 : Math.max(d1, d2);
