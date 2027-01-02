/**
 * Granadas del equipo universal (sin DOM). Textos en src/i18n/es.js (T.equipo, T.unicas, T.granadas).
 *
 * Al armar el comando se reparten dos granadas especiales (humo / aturdidora) y dos explosivas (frag /
 * perforante), en cualquier combinación. Cada tipo se puede usar tantas veces como se eligió:
 *  - Especiales: acciones únicas de 1 PA (UNICAS en unicas.js): 'granadaHumo' y 'granadaAturdidora'.
 *  - Explosivas: armas a distancia 'granada.frag' y 'granada.perf', añadidas a los agentes del comando.
 * El límite es del comando: se cuenta sumando `op.usos` de sus agentes (el deshacer guarda los agentes, así
 * también devuelve los usos). Lo elegido se guarda en `op.granadas` ({ clave: usos permitidos }).
 *
 * Reglas (con nuestras palabras):
 *  - Aturdidora: enemigo visible a 6″ o menos; ese agente y los que estén a 1″ o menos de él tiran un D6 y con 3 o más (2 o más si
 *    son un blanco válido para quien la lanza: errata de noviembre de 2026) pierden 1 de LPA hasta el final de su siguiente
 *    activación (misma mecánica que Aturdidora).
 *  - Humo: un marcador a 6″ o menos del agente, visible para él, con un área de 1″ de radio. Quien esté
 *    entero dentro cuenta como ofuscado para los agentes a más de 2″ (y al revés); al disparar a un enemigo
 *    entero dentro desde más de 2″, Penetración 2 baja a 1 y Críticos de penetración 2 baja a 1. Al empezar el siguiente
 *    punto de inflexión se tira 1D3: el humo se retira al completarse esas activaciones o al acabar ese punto
 *    de inflexión; si no, al acabar el punto de inflexión en que se tiró.
 *
 * Granadero Intercesor de Asalto (Ángeles de la Muerte) y Bombardero (Marines de Plaga: granada de plaga y perforante): tiene siempre
 * disponibles la granada frag y la perforante, aunque el comando no haya elegido Granadas explosivas, sin
 * límite de usos y sin gastar los usos del comando, y con +1 a Impactar con ellas (el arma lleva `granada: true`).
 *
 * SIMPLIFICACIONES: el marcador solo se puede colocar donde el agente lo ve (no se admite todavía el terreno
 * aventajado ni el elemento de terreno visible); el humo no tapa por altura (los humos son marcadores de
 * `tray.marcadores`); el 1D3 usa Math.random también en línea.
 */
import { WPN } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { aturdir } from '../engine/efectos.js';
import { KINDS } from '../engine/world.js';
import { alNuevoPI, nuevoMarcador, trasActivacion } from './marcadores.js';
import { ID_NOBLEZ } from '../data/teams/pena-noblez.js';
import { XV26_SIGILO } from '../data/teams/xv26-sigilo.js';
import { RASTREADORES } from '../data/teams/rastreadores.js';
import { SUCESORES } from '../data/teams/sucesores.js';
import { SKAVEN } from '../data/teams/skaven.js';

export const ARMAS = { frag: 'granada.frag', perf: 'granada.perf' };
// Granada de plaga (equipo de facción de los Marines de Plaga): 2 usos para todo el comando; el Bombardero no los gasta
export const ARMA_PLAGA = 'granada.plaga';
export const USOS_PLAGA = 2;
export const ARMAS_GRANADA = Object.values(ARMAS);
export const ESPECIALES = ['granadaHumo', 'granadaAturdidora'];
export const CANT = 2;                  // granadas de cada familia que trae la opción
export const ALCANCE_HUMO = 6, RADIO_HUMO = 1, ALCANCE_ATURDIDORA = 6, RADIO_ATURDIDORA = 1;

WPN[ARMAS.frag] = { name: 'Granada frag', granada: true, type: 'R', atk: 4, hit: 4, dmgN: 2, dmgC: 4, rules: ['Range 6"', 'Blast 2"', 'Saturate'] };
WPN[ARMA_PLAGA] = { name: 'Granada de plaga', granada: true, type: 'R', atk: 4, hit: 4, dmgN: 2, dmgC: 4, rules: ['Range 6"', 'Blast 2"', 'Saturate', 'Severe', 'Poison'] };
WPN[ARMAS.perf] = { name: 'Granada perforante', granada: true, type: 'R', atk: 4, hit: 4, dmgN: 4, dmgC: 5, rules: ['Range 6"', 'Piercing 1', 'Saturate'] };

// usos que le quedan al comando de ese tipo (clave: 'granadaHumo', 'granadaAturdidora', 'granada.frag', 'granada.perf')
export const esGranadero = op => !!op && (((KINDS[op.kind] || {}).comando === '2272196183' && (KINDS[op.kind] || {}).clave === 'granaderoAsalto')
  || ((KINDS[op.kind] || {}).comando === '3466172522' && (KINDS[op.kind] || {}).clave === 'bombardero') || conBombazPalo(op) || esLiberador(op) || esGranaderoRA(op) || esAcolitoSK(op));   // Granadero de asalto de los Rastreadores, Granadero Intercesor de Asalto, Bombardero y Kanijo Bombaz
// Kanijo Bombaz (Peña de Noblez): frag y perforantes propias, pero sin mejorar Impactar (src/ui/unicas.js)
export const conBombazPalo = op => !!op && (KINDS[op.kind] || {}).comando === ID_NOBLEZ && KINDS[op.kind].clave === 'bombaz';
// Liberador (Exoarmaduras XV26 Sigilo): frag, perforantes, de humo y aturdidoras propias, sin límite y sin gastar las del comando
// (y el Granadero de los Sucesores Recuperadores)
export const esLiberador = op => !!op && (((KINDS[op.kind] || {}).comando === XV26_SIGILO && KINDS[op.kind].clave === 'liberador')
  || ((KINDS[op.kind] || {}).comando === SUCESORES && KINDS[op.kind].clave === 'granadero'));
// Granadero de asalto (Rastreadores): frag y perforantes propias, sin límite, impactando 1 mejor
export const esGranaderoRA = op => !!op && (KINDS[op.kind] || {}).comando === RASTREADORES && KINDS[op.kind].clave === 'granadero';
// Acólito del Viento Envenenado (Marea Skaven): frag y perforantes propias, sin gastar las del comando. No mejora Impactar
export const esAcolitoSK = op => !!op && (KINDS[op.kind] || {}).comando === SKAVEN && KINDS[op.kind].clave === 'acolito';
export function quedan(ops, team, clave) {
  const del = ops.filter(o => o.team === team && !esGranadero(o));   // el Granadero no gasta los usos del comando
  const max = del.reduce((m, o) => Math.max(m, (o.granadas || {})[clave] || 0), 0);
  return Math.max(0, max - del.reduce((s, o) => s + ((o.usos || {})[clave] || 0), 0));
}
export const esGranadaArma = k => ARMAS_GRANADA.includes(k) || k === ARMA_PLAGA;

// reparto = { esp: cuántas de las 2 especiales son de humo, exp: cuántas de las 2 explosivas son frag }
export const REPARTO_INICIAL = { esp: 1, exp: 1 };
export const usosElegidos = (reparto = REPARTO_INICIAL) => ({
  granadaHumo: reparto.esp, granadaAturdidora: CANT - reparto.esp, [ARMAS.frag]: reparto.exp, [ARMAS.perf]: CANT - reparto.exp,
});

// Al empezar la partida: da las granadas a los agentes de cada bando según su equipo universal y su reparto
// faccionPorBando: el equipo de facción elegido (tray.equipoFaccion): 'granadasPlaga' da la granada de plaga a los Marines de Plaga
export function repartirGranadas(ops, universalPorBando, repartoPorBando, faccionPorBando = []) {
  for (const o of ops) {
    const u = (universalPorBando || [])[o.team] || [], uso = usosElegidos(((repartoPorBando || [])[o.team]) || REPARTO_INICIAL);
    const g = {};
    o.weapons = o.weapons.filter(k => !esGranadaArma(k));
    const plaga = (KINDS[o.kind] || {}).comando === '3466172522', conPlaga = plaga && ((faccionPorBando || [])[o.team] || []).includes('granadasPlaga');
    if (plaga && esGranadero(o)) {    // Bombardero: la perforante y la de plaga siempre, aunque el comando no las lleve, sin límite
      o.weapons.push(ARMAS.perf, ARMA_PLAGA);
      continue;
    }
    if (esGranadero(o)) { for (const k of ARMAS_GRANADA) o.weapons.push(k); continue; }   // sin límite y sin elegirlas
    if (conPlaga) { o.weapons.push(ARMA_PLAGA); g[ARMA_PLAGA] = USOS_PLAGA; }
    if (u.includes('granadasEspeciales')) for (const k of ESPECIALES) g[k] = uso[k];
    if (u.includes('granadasExplosivas')) for (const k of ARMAS_GRANADA) {
      g[k] = uso[k];
      if (uso[k] > 0 && !o.weapons.includes(k)) o.weapons.push(k);
    }
    if (Object.keys(g).length) o.granadas = g;
  }
}

// Aturdidora: el blanco y los agentes a 1″ o menos de él tiran un D6; con 3 o más quedan aturdidos (con 2 o más si son un
// blanco válido para quien la lanza: `valido(o)`, lo presta la interfaz). Devuelve [{ op, dado, min, aturdido }]
export function chequeoAturdimiento(blanco, ops, die, valido = () => false) {
  const cerca = ops.filter(o => o.alive && o.deployed !== false && o.id !== blanco.id && opGap(o, blanco) <= RADIO_ATURDIDORA + 1e-9);
  return [blanco, ...cerca].map(o => {
    const dado = die(), min = valido(o) ? 2 : 3;
    return { op: o, dado, min, aturdido: dado >= min && aturdir(o, ['Stun'], 1) };
  });
}

/* ---------- humo ---------- */
// Los humos son marcadores de tipo 'humo' (src/game/marcadores.js, tray.marcadores); estos alias se conservan.
// ¿Está el agente entero dentro de alguno de los humos (o nubes)? Usa el radio del marcador (1″ por defecto).
// (una peana de 50 mm o más no queda entera dentro: los jinetes exoditas, según sus preguntas y respuestas)
export const dentroDeHumo = (op, humos) => !((op.base || 0) >= 50) && (humos || []).some(h => dist(op.x, op.y, h.x, h.y) + opR(op) <= (h.r ?? RADIO_HUMO) + 1e-9);
// ¿Se puede colocar un marcador en (x, y)? Solo a 6″ o menos (desde la peana) del agente
export const alcanzaHumo = (op, x, y) => dist(op.x, op.y, x, y) - opR(op) <= ALCANCE_HUMO + 1e-9;
// Crea el marcador de humo (sin añadirlo a la lista): equipo del agente, `tp` en datos
export const nuevoHumo = (op, x, y, tp, id) => nuevoMarcador('humo', x, y, { id, equipo: op.team, datos: { tp } });
// Al empezar un nuevo punto de inflexión: los humos que ya tenían duración se retiran y a los nuevos se les tira 1D3
export const humosAlNuevoPI = (humos, d3) => alNuevoPI(humos, d3);
// Se completó una activación: los humos con duración cuentan una más y se retiran al llegar a ella
export const humosTrasActivacion = humos => trasActivacion(humos);
// Penetración 2 -> 1 y Críticos de penetración 2 -> 1 contra quien está dentro del humo
export const rebajarPenetracion = rules => rules.map(r => r === 'Piercing 2' ? 'Piercing 1' : r === 'Piercing Crits 2' ? 'Piercing Crits 1' : r);
