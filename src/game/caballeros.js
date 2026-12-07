/**
 * Reglas de los Caballeros Grises (comando casero v3.1, src/data/teams/caballeros-grises.js), sin DOM.
 * Efectos sobre las tiradas y las acciones en src/ui/caballeros.js; textos en src/i18n/es.js (T.caballeros, T.unicas).
 *
 * Psíquico Colectivo: al fijar la iniciativa de cada punto de inflexión, el comando pierde los puntos psíquicos colectivos
 * (PPC) que le quedaban y gana la mitad de sus agentes en la zona de aniquilación (redondeando hacia abajo), más 1 si el
 * Justicar está en ella (Canalizar psíquico colectivo). Don del Emperador (equipo): tira 3D6; con un 6, el jugador elige
 * 1 PPC o 1 PM (darDon); con dos o más, los dos. Cada poder colectivo (0 PA, 1 PPC) se usa una vez por punto de inflexión en todo el comando;
 * las acciones psíquicas de los agentes cuestan 1 PPC además de sus PA.
 */
import { d6 } from '../engine/dice.js';
import { KINDS } from '../engine/world.js';

export const COMANDO = '2591533422';
export const esCG = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDe = op => (KINDS[op.kind] || {}).clave;
// los cuatro poderes colectivos (los tienen todos los agentes) y las acciones psíquicas que cuestan PPC
export const COLECTIVOS = ['resguardo', 'manoMartillo', 'resurgir', 'tortura'];
export const CON_PPC = [...COLECTIVOS, 'llamaPurificadora', 'premonicionCG', 'punteriaAstral', 'pasoDisforme', 'maestriaNemesis'];
// reglas de arma que puede ganar el arma a distancia con Puntería astral
export const PUNTERIA = ['Lethal 5+', 'Rending', 'Saturate', 'Severe'];

const enZona = (ops, s) => ops.filter(o => o.team === s && o.alive && o.deployed !== false && esCG(o));
export const hayCG = (ops, s) => ops.some(o => o.team === s && esCG(o));
export const puntosPPC = (tray, s) => (tray && tray.ppc && tray.ppc[s]) || 0;

// Al fijar la iniciativa: los PPC de cada bando con Caballeros Grises. Devuelve [[bando, ppc, pmDelDon, eligeDon], …]
// (eligeDon: sacó un solo 6 en el Don del Emperador: falta elegir PPC o PM con darDon)
export function prepararPPC(tray, ops, die = d6) {
  tray.ppc = [0, 0]; tray.poderesPI = [[], []];
  const out = [];
  for (const s of [0, 1]) {
    if (!hayCG(ops, s)) continue;
    const aqui = enZona(ops, s);
    let n = Math.floor(aqui.length / 2) + (aqui.some(o => claveDe(o) === 'justicar') ? 1 : 0), pm = 0, elige = false;
    if (((tray.equipoFaccion || [])[s] || []).includes('donEmperador')) {
      const seises = [die(), die(), die()].filter(v => v === 6).length;
      if (seises === 1) elige = true;
      if (seises >= 2) { n += 1; pm = 1; tray.cp[s] += 1; }
    }
    tray.ppc[s] = n;
    out.push([s, n, pm, elige]);
  }
  return out;
}

// Don del Emperador con un solo 6: 'ppc' o 'pm'
export function darDon(tray, s, que) { if (que === 'pm') tray.cp[s] += 1; else tray.ppc[s] = puntosPPC(tray, s) + 1; }

// ¿Puede pagar la acción `id`? código de motivo (T.unicas.motivo) o null
export function vetoPPC(op, id, tray) {
  if (!CON_PPC.includes(id)) return null;
  if (id === 'maestriaNemesis' && op.maestriaTP === tray.tp) return 'yaEsePI';
  if (COLECTIVOS.includes(id) && ((tray.poderesPI || [[], []])[op.team] || []).includes(id)) return 'yaEsePI';
  if (COLECTIVOS.includes(id) && bendicionLibre(op, tray)) return null;
  return puntosPPC(tray, op.team) < 1 ? 'sinPPC' : null;
}
// Bendición sanctica (equipo): una vez por batalla, un poder colectivo sin gastar PPC
export const bendicionLibre = (op, tray) => ((tray.equipoFaccion || [])[op.team] || []).includes('bendicionSanctica')
  && !(tray.bendicionUsada || [])[op.team];

// Paga la acción: 1 PPC, o la Bendición sanctica si es un poder colectivo y `bendicion` es true (o no quedan PPC).
// true si usó la Bendición.
export function pagarPPC(op, id, tray, conBendicion = false) {
  let bendicion = false;
  if (COLECTIVOS.includes(id)) {
    tray.poderesPI = tray.poderesPI || [[], []];
    tray.poderesPI[op.team] = [...(tray.poderesPI[op.team] || []), id];
    if ((conBendicion || puntosPPC(tray, op.team) < 1) && bendicionLibre(op, tray)) {
      tray.bendicionUsada = tray.bendicionUsada || [false, false]; tray.bendicionUsada[op.team] = true; bendicion = true;
    }
  }
  if (!bendicion) tray.ppc[op.team] = Math.max(0, puntosPPC(tray, op.team) - 1);
  return bendicion;
}

// Llama purificadora: 5D6 contra un blanco; cada 4 o 5 hace 1 de daño y cada 6, 1D3. -> { dados, extra, dano }
export function llamaPurificadora(die = d6) {
  const dados = Array.from({ length: 5 }, () => die()), extra = [];
  let dano = 0;
  for (const v of dados) {
    if (v === 6) { const x = Math.ceil(die() / 2); extra.push(x); dano += x; }
    else if (v >= 4) dano += 1;
  }
  return { dados, extra, dano };
}
