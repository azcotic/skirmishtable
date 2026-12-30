/**
 * Reglas de la Peña de Noblez (sin DOM). Textos en src/i18n/es.js (T.noblez); perfiles en src/data/teams/pena-noblez.js; efectos sobre
 * tiradas, ardides y acciones en src/ui/noblez.js.
 *
 * Con nuestras palabras («Noble» = agente de la peña que no es GROT):
 *  - Loz fuertez mandan: cada Noble puede Combatir dos veces por activación (Kortar y Machakar cuentan como Combatir). Cuando reúne dados de
 *    ataque o defensa, o va a sufrir daño, puede pasar de ocultarse a trabarse y ganar una ficha de Cabreado (op.cabreado, una como
 *    mucho). Con orden de trabarse la gasta para ignorar 1D6 de un daño (no el crítico ni el de Devastadora) o para hacer 1D3 más con un
 *    golpe. En una misma acción no se gana y se gasta: cada acción lleva su número (tray.accPN) y op.cabGana / op.cabGasta lo recuerdan.
 *  - Kanijo furriel: un Kanijo oculto y a cubierto no es blanco a más de 2″; un Noble a 3″ o menos de un Kanijo que lo ve puede Disparar dos
 *    veces, una al menos con un arma akribillador.
 *  - Machakado (Machakar): resta 1 a la LPA hasta el final de su siguiente activación, y su zona de control no estorba los movimientos de
 *    los amigos del Machaka (op.machakado = { act, de }).
 *  - Quemar (Kema): el área es el marcador de 40 mm y la franja entre él y la peana del Kema.
 */
import { ID_NOBLEZ } from '../data/teams/pena-noblez.js';
import { noEstorba } from '../engine/control.js';
import { danarVida, regla } from '../engine/dice.js';
import { aturdir } from '../engine/efectos.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { sightAnalysis } from '../engine/sight.js';
import { KINDS, OPS } from '../engine/world.js';
import { WPN } from '../config.js';

export const COMANDO = ID_NOBLEZ;
export const ARMA = { bidon: 'pn.bidon', bolsa: 'pn.bolsaBombas', quemar: 'pn.kemaQuemar', salva: 'pn.dakkaSalva', rociar: 'pn.dakkaRociar', prestada: 'pn.kombiAkribillador' };
export const ALCANCE = { bazta: 6, furriel: 3, kortar: 2, quemar: 6, mio: 6, probar: 3, pikon: 6, ganaz: 2 };
export const R_QUEMAR = 40 / 50.8;                   // marcador de 40 mm
const BRUTO = 1e-9;

export const esPN = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const clavePN = op => esPN(op) ? KINDS[op.kind].clave : null;
export const esKanijo = op => esPN(op) && (KINDS[op.kind].palabras || []).includes('grot');
export const esNoble = op => esPN(op) && !esKanijo(op);
export const enMesa = o => !!o && o.alive && o.deployed !== false;
export const ve = (a, b) => a.id === b.id || sightAnalysis({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a }, b).visible;

let tray = null;
export const conectarReglasPN = t => { tray = t; };
export const activoPN = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoPN = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const juegaPN = s => OPS.some(o => o.team === s && esPN(o));

/* ---------- Cabreado ---------- */
export const accionPN = () => (tray && tray.accPN) || 0;
export function nuevaAccionPN() { if (tray) tray.accPN = accionPN() + 1; }
// ¿Puede ganar una ficha ahora? (no tiene, y en esta misma acción no gastó la suya)
export const puedeCabrearse = op => esNoble(op) && op.alive && !op.cabreado && op.cabGasta !== accionPN();
export function cabrear(op) {
  if (!puedeCabrearse(op)) return false;
  op.cabreado = true; op.cabGana = accionPN();
  return true;
}
// ¿Puede gastarla? (con orden de trabarse, y sin haberla ganado en esta misma acción)
export const puedeGastar = op => esNoble(op) && !!op.cabreado && op.order === 'engage' && op.cabGana !== accionPN();
export function gastarCabreado(op) {
  if (!puedeGastar(op)) return false;
  delete op.cabreado; op.cabGasta = accionPN();
  return true;
}

/* ---------- Kanijo furriel ---------- */
// «arma akribillador»: arma a distancia (o perfil) con esa palabra en el nombre; el perfil «kobete» no la lleva
export const esAkribillador = w => !!w && w.type === 'R' && /akribillador/i.test(w.name);
export const kanijoCerca = (op, max = ALCANCE.furriel) => OPS.find(k => esKanijo(k) && enMesa(k) && k.team === op.team && opGap(op, k) <= max + BRUTO && ve(k, op)) || null;
export const nobleCerca = (k, max) => OPS.find(o => esNoble(o) && enMesa(o) && o.team === k.team && opGap(o, k) <= max + BRUTO && ve(o, k)) || null;

/* ---------- Machakar ---------- */
export const estaMachakado = op => !!op && !!op.machakado;
export function machacarA(op, enemigo) {
  enemigo.machakado = { act: enemigo.activaciones || 0, de: op.team };
  return aturdir(enemigo, ['Stun'], 1);              // 1 LPA menos hasta el final de su siguiente activación (no se acumula con estar aturdido)
}
// Al terminar una activación: ¿se le pasa? (true si se le quitó la marca)
export function finMachakado(op) {
  if (!op.machakado || op.reaccion || (op.activaciones || 0) <= op.machakado.act) return false;
  delete op.machakado;
  return true;
}
noEstorba.push((enemigo, op) => !!enemigo.machakado && !!op && enemigo.machakado.de === op.team && esPN(op));

/* ---------- Kortar ---------- */
export const alcanzaKortar = op => OPS.filter(o => enMesa(o) && !o.bajoTierra && o.id !== op.id && opGap(op, o) <= ALCANCE.kortar + BRUTO && ve(op, o));

/* ---------- Quemar ---------- */
// ¿Cabe ahí el marcador? Entero a 6″ o menos del Kema
export const cabeQuemar = (op, x, y) => dist(op.x, op.y, x, y) + R_QUEMAR <= opR(op) + ALCANCE.quemar + 1e-6;
const alSegmento = (px, py, ax, ay, bx, by) => {
  const L = (bx - ax) ** 2 + (by - ay) ** 2, t = L ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L)) : 0;
  return dist(px, py, ax + t * (bx - ax), ay + t * (by - ay));
};
// Quién arde si el marcador va en (x, y): cada agente visible que toque el área, del más cercano al más lejano (también los amigos)
export const queArde = (op, x, y) => OPS.filter(o => enMesa(o) && !o.bajoTierra && o.id !== op.id
  && alSegmento(o.x, o.y, op.x, op.y, x, y) <= R_QUEMAR + opR(o) && ve(op, o)).sort((a, b) => opGap(op, a) - opGap(op, b));

/* ---------- ¡Boom! (Jefe Kema y Kanijo Bombaz) ---------- */
export const armaBoom = op => clavePN(op) === 'kema' ? ARMA.bidon : clavePN(op) === 'bombaz' && !((op.usos || {})[ARMA.bolsa] > 0) ? ARMA.bolsa : null;
export const debeBoom = op => esPN(op) && !op.alive && op.deployed !== false && !op.bumHecho && !!armaBoom(op);
export const saleBoom = dados => dados.some(v => v >= 4);

/* ---------- Jefe Garra ---------- */
// Tránkaloz: el enemigo que va a Retroceder. -> { garra, dado, suma, ok } o null
export function trankaloz(op, tira) {
  const g = OPS.find(o => clavePN(o) === 'garra' && enMesa(o) && o.team !== op.team && enSuZona(o, op));
  if (!g) return null;
  const dado = tira(), suma = (op.maxW <= 8 ? 1 : 0) + ((op.garraDe || []).includes(g.id) ? 1 : 0);
  return { garra: g, dado, suma, ok: dado + suma >= 4 };
}
let enSuZona = () => false;
export const conectarZonaPN = f => { enSuZona = f; };
export const TOPE_ESTRUJAR = 6;
// Estrujar*: al terminar un combate con los dos en pie, tantos D6 como golpes críticos dio la Garra (se queda el más alto) contra 1D6 del rival;
// si gana, la diferencia en daño, y otra vez, hasta 6 en total, hasta que no gane o hasta que el rival caiga
export function estrujar(est, die) {
  for (const i of [0, 1]) {
    if (!regla(est.pools[i].w.rules, 'Squeeze*') || est.escapa || !est.vida[0].alive || !est.vida[1].alive) continue;
    const n = est.pasos.filter(p => p.quien === i && p.tipo === 'golpe' && p.con === 'crit').length;
    if (!n) continue;
    const tiradas = [];
    let total = 0;
    while (total < TOPE_ESTRUJAR && est.vida[1 - i].alive && tiradas.length < 20) {
      const mios = Array.from({ length: n }, () => die()), suyo = die(), gana = Math.max(...mios) - suyo, d = Math.max(0, Math.min(TOPE_ESTRUJAR - total, gana));
      tiradas.push({ mios, suyo, d });
      if (!d) break;
      total += d;
      danarVida(est, 1 - i, d, die);
    }
    est.pasos.push({ quien: i, tipo: 'estrujar', tiradas, dmg: total });
  }
}

/* ---------- equipo de facción y armas, al empezar la partida ---------- */
// Manoz de garraz: el Jefe Garra solo usa las armas de su tarjeta (ni granadas). El bidón del Kema solo estalla con ¡Boom!
export const armaVetadaPN = (op, k) => (clavePN(op) === 'garra' && !String(k).startsWith('pn.')) || k === ARMA.bidon;
export function repartirEquipoPN(ops) {
  for (const o of ops) if (clavePN(o) === 'garra') { o.weapons = o.weapons.filter(k => !armaVetadaPN(o, k)); delete o.granadas; }
}
// El Kanijo Bombaz lleva siempre frag y perforantes (sin gastar las del comando ni mejorar Impactar) hasta que usa su bolsa de bombas
export const sinBombazPalo = op => clavePN(op) === 'bombaz' && ((op.usos || {})[ARMA.bolsa] || 0) > 0;
export const armasDe = op => (op.weapons || []).map(k => WPN[k]).filter(Boolean);
