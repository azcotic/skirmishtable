/**
 * Granadas del equipo universal (sin DOM). Textos en src/i18n/es.js (T.equipo.granadas).
 *
 * - Granadas especiales (id 'granadasEspeciales'): hasta CANT usos para todo el comando, a elegir en cada
 *   uso entre humo y aturdidora. Cada una es una acción única de 1 PA (UNICAS en unicas.js).
 * - Granadas explosivas (id 'granadasExplosivas'): hasta CANT usos para todo el comando, a elegir en cada
 *   uso entre frag y perforante. Son armas a distancia que se añaden a todos los agentes del comando.
 *
 * El límite es del comando, no del agente: se cuenta sumando `op.usos` de todos sus agentes vivos o no
 * (así el deshacer, que guarda los agentes, también los devuelve).
 *
 * SUPUESTOS A CONFIRMAR CON EL LIBRO (no tengo los perfiles exactos):
 *  - Frag: 4 Ataques, 4+ a impactar, 2/4 de daño, Alcance 6″, Área 2″, Saturación.
 *  - Perforante: 4 Ataques, 4+, 4/5, Alcance 6″, Penetración 1.
 *  - Humo: el agente que la lanza queda a cubierto frente a disparos desde más de 2″ hasta el final de su
 *    siguiente activación (no hay terreno de humo en el motor).
 *  - Aturdidora: un enemigo visible a 6″ o menos queda aturdido (-1 LPA hasta el final de su siguiente
 *    activación), con la misma mecánica que la regla de arma Aturdidora.
 *  - La elección humo/aturdidora y frag/perforante se hace en cada uso, no al armar el comando.
 */
import { WPN } from '../config.js';

export const CANT = 2;
export const ARMAS = { frag: 'granada.frag', perf: 'granada.perf' };
export const ARMAS_GRANADA = Object.values(ARMAS);
export const ESPECIALES = ['granadaHumo', 'granadaAturdidora'];

WPN[ARMAS.frag] = { name: 'Granada frag', type: 'R', atk: 4, hit: 4, dmgN: 2, dmgC: 4, rules: ['Range 6"', 'Blast 2"', 'Saturate'] };
WPN[ARMAS.perf] = { name: 'Granada perforante', type: 'R', atk: 4, hit: 4, dmgN: 4, dmgC: 5, rules: ['Range 6"', 'Piercing 1'] };

const delBando = (ops, team) => ops.filter(o => o.team === team);
const suma = (ops, team, claves) => delBando(ops, team).reduce((s, o) => s + claves.reduce((t, k) => t + ((o.usos || {})[k] || 0), 0), 0);
// usos que le quedan al comando: tipo 'esp' (especiales) o 'exp' (explosivas)
export const quedan = (ops, team, tipo) => Math.max(0, CANT - suma(ops, team, tipo === 'esp' ? ESPECIALES : ARMAS_GRANADA));
export const esGranadaArma = k => ARMAS_GRANADA.includes(k);

// Al empezar la partida: da las granadas a los agentes de cada bando según su equipo universal
export function repartirGranadas(ops, universalPorBando) {
  for (const o of ops) {
    const u = (universalPorBando || [])[o.team] || [];
    if (u.includes('granadasEspeciales')) o.granadasEsp = true;
    if (u.includes('granadasExplosivas')) for (const k of ARMAS_GRANADA) if (!o.weapons.includes(k)) o.weapons.push(k);
  }
}
