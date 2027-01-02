/**
 * Reglas de Los Caballeros del Delirio (sin DOM). Textos en src/i18n/es.js (T.delirio); perfiles en src/data/teams/delirio.js; tiradas, ventanas,
 * ardides y acciones en src/ui/delirio.js; lo que se ve en el mapa en src/ui/delirio-mapa.js; la computadora en src/ui/delirio-ia.js.
 *
 * Con nuestras palabras:
 *  - El Decreto del Rey: tray.decretoDE[s] = { tp, id }, con id 'obj:<objetivo>' (el Trono) o el de un enemigo (la Bestia). Quien disputa el Trono, o
 *    cargó contra la Bestia (op.bestiaDE = el punto de inflexión en que lo hizo), pasa un éxito normal a crítico.
 *  - Frenesí Alimenticio: 2 heridas al incapacitar Combatiendo (4 el Carnicero). Armadura de la Ilusión: sin penalizaciones por estar lesionado, y 1
 *    dado de ataque más en combate mientras lo esté.
 *  - Regeneración y Sangre de Reyes: 2 heridas al activarse (op.curaDE = el punto de inflexión en que ya las recuperó).
 *
 * SUPUESTOS (fáciles de cambiar):
 *  - El Decreto vale en cada tirada de combate y de defensa. Contra la Bestia, solo cuando el rival es ella; en el Trono, contra cualquiera. Pasar un
 *    normal a crítico nunca empeora nada, así que se aplica solo.
 *  - Ungüento de Sangre Real da Penetración 1 en el documento, pero al Combatir no hay dados de defensa: mientras el usuario decide, da Brutal (UNGUENTO).
 *  - Manto de Espejismo: Salvación 1 mejor contra disparos a más de 6″, nunca mejor que 2+, y solo si no guarda una salvación por cobertura.
 *  - Reliquia del Santo Rey: la primera vez que uno de los tuyos vaya a caer, sola. Se sabe gastada porque alguno del bando tiene op.semillaUsada.
 *  - Señor de la Cacería y Carga Imparable no se acumulan: el Rey no puede usar el ardid.
 *  - Estandarte del Delirio: la distancia va del borde de la peana del Portador al borde del marcador. El Portador no tiene que disputarlo.
 *  - Ejemplo Noble vale para los demás, no para el propio Cortesano Acechador.
 */
import { ajustesArma, ajustesDefensa, bonoCarga, ignoraLesion, isInjured, renaceDe, renaceUmbral } from '../engine/dice.js';
import { dist, gap3, opGap, opR } from '../engine/geometry.js';
import { enControl } from '../engine/control.js';
import { pisaLigero } from '../engine/movement.js';
import { ajusteAplTotal, enRangoDe } from '../engine/objetivos.js';
import { sightAnalysis } from '../engine/sight.js';
import { KINDS, OBJECTIVES, OPS } from '../engine/world.js';
import { OBJ_R, WPN } from '../config.js';
import { DELIRIO } from '../data/teams/delirio.js';
import { combatirDoble } from './acciones.js';
import { previstos } from './mandragoras.js';

export const COMANDO = DELIRIO;
export const ARDID_DE = {
  marcha: 'Marcha del Festín', juramento: 'Juramento del Caballo', ecos: 'Ecos de la Corte', sed: 'Sed de Sangre Real',
  dolor: 'Desprecio por el Dolor', grito: 'Grito de Locura', imparable: 'Carga Imparable', banquete: 'Banquete Oportuno',
};
const A = ARDID_DE;
export const CURA = { regenera: 2, frenesi: 2, golpeGracia: 4, banquete: 2, caliz: 2 }, UNGUENTO = 'Brutal', DANO_DESCENSO = 2, RELIQUIA = 3;
export const ALCANCE = { ecos: 2, ejemplo: 3, estandarte: 6, manto: 6, marcha: 3, marchaLejos: 3 }, MAX_MARCHA = 3;

export const esDE = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveDE = op => esDE(op) ? KINDS[op.kind].clave : null;
const es = (op, palabra) => esDE(op) && KINDS[op.kind].palabras.includes(palabra);
export const vuelaDE = op => es(op, 'vuela');
export const regenera = op => es(op, 'regenera');
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra && !o.reserva;
export const juegaDE = s => OPS.some(o => o.team === s && esDE(o));
export const suyos = s => OPS.filter(o => enMesa(o) && o.team === s && esDE(o));
export const rivales = s => OPS.filter(o => enMesa(o) && o.team !== s);
export const enemigosEn = op => OPS.filter(e => enMesa(e) && e.team !== op.team && enControl(op, e));
export const ve = (a, b) => a.id === b.id || sightAnalysis({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a }, b).visible;
export const act = op => op.activaciones || 0;
export const enSuActivacion = op => !!op && op.alive && op.ready && !op.reaccion;

let tray = null;
export const conectarReglasDE = t => { tray = t; };
export const activoDE = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoDE = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const delBando = (k, s, v) => { tray[k] = [0, 1].map(i => i === s ? v : (tray[k] || [])[i] ?? null); };
export const usadoPI = (k, s) => !!tray && (tray[k] || [])[s] === tray.tp;

/* ---------- El Decreto del Rey ---------- */
const idObj = o => 'obj:' + o.id;
// El decreto que vale ahora: { id, obj } (el Trono), { id, op } (la Bestia, en pie) o null
export function decretoDe(s) {
  const d = tray && (tray.decretoDE || [])[s];
  if (!d || d.tp !== tray.tp) return null;
  const obj = OBJECTIVES.find(o => idObj(o) === d.id);
  if (obj) return { id: d.id, obj };
  const op = OPS.find(o => o.id === d.id && o.team !== s);
  return op && op.alive ? { id: d.id, op } : null;
}
// El de Ecos de la Corte: el agente que amplía el Decreto, si sigue en pie
export const ecoDe = s => { const e = tray && activoDE(s, A.ecos) && (tray.ecosDE || [])[s]; return e && e.tp === tray.tp ? OPS.find(o => o.id === e.id && enMesa(o)) || null : null; };
// ¿Le vale a `op` en una tirada contra `rival`?
export function decretoVale(op, rival) {
  if (!tray || !esDE(op) || !enMesa(op)) return false;
  const d = decretoDe(op.team);
  if (!d) return false;
  const eco = ecoDe(op.team);
  if (eco && (eco.id === op.id || opGap(eco, op) <= ALCANCE.ecos + 1e-9)) return true;
  return d.obj ? enRangoDe(op, d.obj) : !!rival && rival.id === d.id && op.bestiaDE === tray.tp;
}
export const opcionesDecreto = s => [...OBJECTIVES.map(o => ({ id: idObj(o), x: o.x, y: o.y, r: OBJ_R, obj: o })), ...rivales(s).map(o => ({ id: o.id, x: o.x, y: o.y, r: opR(o), op: o }))];

/* ---------- las armas ---------- */
const con = (w, r) => w.rules.some(x => x === r || x.startsWith(r + ' ')) ? w : { ...w, rules: [...w.rules, r] };
const conLetal5 = w => { const r = w.rules.find(x => /^Lethal /.test(x)); return !r ? con(w, 'Lethal 5+') : parseInt(r.slice(7), 10) <= 5 ? w : { ...w, rules: w.rules.map(x => x === r ? 'Lethal 5+' : x) }; };
export const conEjemplo = a => OPS.some(o => claveDE(o) === 'acechador' && o.team === a.team && o.id !== a.id && enMesa(o) && opGap(o, a) <= ALCANCE.ejemplo + 1e-9 && ve(o, a));
export const conFrenesi = op => !!tray && op.frenesiRealDE === tray.tp;
export const conManto = (a, b) => esDE(b) && !!a && a.team !== b.team && equipoDE(b.team, 'mantoDE') && opGap(a, b) > ALCANCE.manto + 1e-9;
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray) return w;
  let x = w;
  if (esDE(a)) {
    const contra = !!b && b.team !== a.team;
    if (w.type === 'M' && modo !== 'disparo') {
      if (isInjured(a)) x = { ...x, atk: x.atk + 1 };                                            // Armadura de la Ilusión
      if (conFrenesi(a)) x = con(x, 'Ceaseless');
      if (conEjemplo(a) || (contra && isInjured(b) && activoDE(a.team, A.sed))) x = con(x, 'Balanced');
      if (contra && claveDE(a) === 'carnicero' && isInjured(b)) x = conLetal5(x);                // Olor a Sangre
      if (a.unguentoDE) x = con(x, UNGUENTO);
      if (contra && decretoVale(a, b)) x = con(x, 'Royal Decree*');
    }
    if (a.gritoDE && a.gritoDE.act === act(a) && enSuActivacion(a) && (WPN[a.gritoDE.w] || {}).name === w.name) x = con(x, 'Stun');
  }
  if (modo === 'disparo' && w.type === 'R' && conManto(a, b)) x = { ...x, mantoSalva: 1 };
  return x;
});
// Incesante y Equilibrada a la vez (Frenesí Real junto al Cortesano Acechador): las dos, con dados distintos
export const equilibradaDE = (op, regla, w) => esDE(op) && regla === 'Ceaseless' && w.rules.includes('Balanced');
previstos.push((a, b) => esDE(a) || esDE(b));
ignoraLesion.push(esDE);

/* ---------- al defenderse ---------- */
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!esDE(b) || !ctx || !ctx.what || !(dfn.norm > 0)) return null;
  const a = OPS.find(o => o.id === ctx.what.by);
  return a && a.team !== b.team && decretoVale(b, a) ? { norm: dfn.norm - 1, crit: dfn.crit + 1, nota: 'decretoDef' } : null;
});
// Reliquia del Santo Rey: una vez por batalla para el comando, con 3+ en 1D6 se queda con 1 herida
export const conReliquia = op => esDE(op) && equipoDE(op.team, 'reliquiaDE') && !OPS.some(o => o.team === op.team && esDE(o) && o.semillaUsada);
renaceDe.push(conReliquia);
renaceUmbral.push(op => esDE(op) ? RELIQUIA : null);

/* ---------- movimiento, combate y objetivos ---------- */
pisaLigero.push(op => claveDE(op) === 'rey');                                       // Paso Sobrenatural
bonoCarga.push(op => esDE(op) && activoDE(op.team, A.juramento) ? 1 : 0);
combatirDoble.push(op => claveDE(op) === 'rey');                                    // Señor de la Cacería
export const portadorCerca = (s, m) => OPS.some(o => o.team === s && claveDE(o) === 'portador' && enMesa(o) && gap3(dist(o.x, o.y, m.x, m.y) - opR(o) - OBJ_R, Math.abs((o.z || 0) - (m.z || 0))) <= ALCANCE.estandarte + 1e-9);
ajusteAplTotal.push((s, quienes, m) => m && !m.tipo && quienes.some(esDE) && portadorCerca(s, m) ? 1 : 0);

/* ---------- curas ---------- */
export function curar(op, n) { const antes = op.wounds; op.wounds = Math.min(op.maxW, op.wounds + n); return op.wounds - antes; }
// Regeneración o Sangre de Reyes: null si no toca; si toca, lo que recupera (0 si estaba entero). Queda anotada en este punto de inflexión
export const tocaRegenerar = op => regenera(op) && enSuActivacion(op) && !!tray && op.curaDE !== tray.tp;
export function regenerar(op) { if (!tocaRegenerar(op)) return null; op.curaDE = tray.tp; return curar(op, CURA.regenera); }

// Frenesí Alimenticio, Golpe de Gracia y Banquete Oportuno tras un combate de `a` contra `b`: [{ op, n, queda, banquete? }] con lo que recuperó cada uno y cómo queda
export function comer(a, b) {
  const out = [];
  for (const [k, r] of [[a, b], [b, a]]) {
    if (!esDE(k) || !k.alive || r.alive || k.team === r.team) continue;
    out.push({ op: k, n: curar(k, claveDE(k) === 'carnicero' ? CURA.golpeGracia : CURA.frenesi), queda: k.wounds });
    if (k === a && a.banqueteDE) out.push({ op: k, n: curar(k, CURA.banquete), queda: k.wounds, banquete: true });
  }
  delete a.banqueteDE;
  return out.filter(x => x.n > 0);
}

/* ---------- Carga Imparable y Marcha del Festín ---------- */
export const puedeImparable = op => esDE(op) && claveDE(op) !== 'rey' && enMesa(op) && enSuActivacion(op) && op.cargoDE === act(op) && (op.used || []).includes('charge') && op.imparableDE !== act(op) && enemigosEn(op).length > 0;
const lejosDe = (o, d) => !rivales(o.team).some(e => opGap(o, e) <= d + 1e-9);
export const puedeMarchar = o => enMesa(o) && o.order === 'conceal' && lejosDe(o, ALCANCE.marchaLejos);
