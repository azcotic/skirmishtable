/**
 * Reglas de la Bandaestirpe Acechante (sin DOM). Textos en src/i18n/es.js (T.bandaestirpe); perfiles en src/data/teams/bandaestirpe.js; tiradas,
 * ventanas, ardides y equipo en src/ui/bandaestirpe.js; lo que se ve en el mapa en src/ui/bandaestirpe-mapa.js; la computadora en
 * src/ui/bandaestirpe-ia.js.
 *
 * Con nuestras palabras:
 *  - Presa marcada (Negociamuertes): tray.presaBA[s] = { tp, id }. Contra ella, las armas de todos tienen Equilibrada. Cuando cae se puede marcar a
 *    otro enemigo y dar Chillido de victoria (op.victoriaBA: Equilibrada hasta el final de la batalla).
 *  - Vengar la Bandaestirpe: tray.vengarBA[s] = id del enemigo; Implacable contra él hasta el final de la batalla.
 *  - Balas: a.balaBA = 'perforanteBA' | 'toxinasBA' solo mientras dura esa acción de Disparar. Los usos de cada objeto, por punto de inflexión,
 *    en tray[id][s]; los del Combatiente (Listo para cualquier cosa), aparte, en tray.listoBA.
 *  - Marcador de Pech'ra: marcador 'pechra' de la mesa, con su Rastreador como dueño; se retira cuando él empieza su siguiente activación o cae.
 *  - Acechante: en la Preparación, cambiar la orden de hasta tres trabados (tray.ordenBA); al tocarle reaccionar, cambiar la de uno libre.
 *
 * SUPUESTOS:
 *  - Listo para cualquier cosa vale aunque el comando no lleve ese objeto: la ficha del Combatiente lo da por sí sola.
 *  - Si el Negociamuertes ya no está en la mesa, su presa sigue marcada, pero no se elige otra.
 *  - Robusto se usa solo: recibir el daño normal en vez del crítico nunca es peor.
 *  - Brincar ahorra 2″ en la primera subida del movimiento que lo aproveche. Al reaccionar no: no es una activación.
 */
import { WPN } from '../config.js';
import { ajustesArma, ignoraSaturacion, isInjured } from '../engine/dice.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { enControl, puntoEnControl } from '../engine/control.js';
import { hurtaControl } from '../engine/objetivos.js';
import { C_HEAVY, C_LIGHT, C_WALL, G, GRES, LEVELS, floorAt } from '../engine/grid.js';
import { brincoGratis } from '../engine/movement.js';
import { SHOT_KINDS, firmaBlancos, judgeShot, noOfuscable } from '../engine/shots.js';
import { sightAnalysis } from '../engine/sight.js';
import { KINDS, OPS } from '../engine/world.js';
import { BANDAESTIRPE } from '../data/teams/bandaestirpe.js';
import { blancoValidoCon, buscadoraExtra, cargarOculto, reaccionAlterna } from './acciones.js';
import { efectoEn, vigente } from './unicas.js';

export const COMANDO = BANDAESTIRPE;
export const ALCANCE_VICTORIA = 6, ALCANCE_MASTIN = 3, MAX_ORDENES = 3;
export const PISTOLAS = 'ba.pistolasC';
export const ARDID_BA = {
  degolladores: 'Degolladores', picaro: 'Pícaro', presa: 'Tomar como presa', brincar: 'Brincar',
  emboscada: 'Emboscada salvaje', escabullirse: 'Escabullirse', hurtar: 'Hurtar', vengar: 'Vengar la Bandaestirpe',
};
const A = ARDID_BA;

export const esBA = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveBA = op => esBA(op) ? KINDS[op.kind].clave : null;
export const esMastin = op => claveBA(op) === 'mastin';
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra && !o.reserva;
export const juegaBA = s => OPS.some(o => o.team === s && esBA(o));
export const suyos = s => OPS.filter(o => enMesa(o) && o.team === s && esBA(o));
export const rivales = s => OPS.filter(o => enMesa(o) && o.team !== s);
export const deClave = (s, k) => OPS.find(o => o.team === s && claveBA(o) === k && enMesa(o)) || null;
export const enemigosEn = op => OPS.filter(e => enMesa(e) && e.team !== op.team && enControl(op, e));

let tray = null;
export const conectarReglasBA = t => { tray = t; };
export const activoBA = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoBA = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
// Cuántas veces usó el bando una regla en este punto de inflexión: tray[k][s] = { tp, n }
export const usosPI = (k, s) => { const u = tray && (tray[k] || [])[s]; return u && u.tp === tray.tp ? u.n : 0; };
export const gastarPI = (k, s) => { const n = usosPI(k, s) + 1; tray[k] = [0, 1].map(i => i === s ? { tp: tray.tp, n } : (tray[k] || [])[i] ?? null); };
export const ojo = o => ({ x: o.x, y: o.y, z: o.z || 0, team: o.team, op: o });
export const ve = (a, b) => a.id === b.id || sightAnalysis(ojo(a), b).visible;
export const act = op => op.activaciones || 0;
// ¿Está en su propia activación? (no reaccionando ni interrumpiendo a otro)
export const enSuActivacion = op => !!op && op.ready && !op.reaccion && !op.rapidoBA;

/* ---------- presa marcada, Chillido de victoria y venganza ---------- */
const delBando = (k, s, v) => { tray[k] = [0, 1].map(i => i === s ? v : (tray[k] || [])[i] ?? null); };
export const presaDe = s => { const p = tray && (tray.presaBA || [])[s]; return p && p.tp === tray.tp ? OPS.find(o => o.id === p.id) || null : null; };
export const ponerPresa = (s, id) => delBando('presaBA', s, id ? { tp: tray.tp, id } : null);
export const vengarA = s => { const id = tray && (tray.vengarBA || [])[s], o = id && OPS.find(x => x.id === id); return o && o.alive ? o : null; };
export const ponerVenganza = (s, id) => delBando('vengarBA', s, id);
// A quién puede animar el Chillido de victoria
export const paraVictoria = s => { const n = deClave(s, 'negociamuertes'); return n ? suyos(s).filter(o => !o.victoriaBA && opGap(o, n) <= ALCANCE_VICTORIA + 1e-9) : []; };

/* ---------- las armas ---------- */
const base = r => r.replace(/ \d+\+?$/, '');
const con = (w, r) => w.rules.some(x => base(x) === base(r)) ? w : { ...w, rules: [...w.rules, r] };
const conLetal = (w, n) => { const r = w.rules.find(x => /^Lethal /.test(x)); return r && parseInt(r.slice(7), 10) <= n ? w : { ...w, rules: [...w.rules.filter(x => x !== r), `Lethal ${n}+`] }; };
const CAZA = /^Rifle de caza/;
// Con qué armas valen las balas especiales
export const admiteBala = w => !!w && /^(Rifle Kroot|Trabuco Kroot|Pistolas Kroot dobles \(concentradas\))/.test(w.name);
export const esArco = w => !!w && /^Arco acelerador/.test(w.name);
export const esCazaQuieto = w => !!w && /^Rifle de caza.*\((oculto|inmóvil)\)/.test(w.name);
export const energizado = op => !!tray && op.energiaBA === tray.tp;
export const conLargaVista = op => !!efectoEn(op, 'largaVistaBA', OPS);
// Tomar como presa: disparando en su activación, sin haber cargado, retrocedido ni haberse reposicionado (correr sí puede)
const plantado = a => enSuActivacion(a) && !(a.used || []).some(u => ['charge', 'fallBack', 'reposition'].includes(u));
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || !a || !b || (!esBA(a) && !esBA(b))) return w;
  let x = w;
  const contra = a.team !== b.team;
  if (esBA(a)) {
    if (w.type === 'M' && activoBA(a.team, A.degolladores) && x.atk < 5) x = { ...x, atk: x.atk + 1 };
    if (contra) {
      const presa = presaDe(a.team), v = vengarA(a.team);
      if (a.victoriaBA || (presa && presa.id === b.id)) x = con(x, 'Balanced');
      if (v && v.id === b.id) x = con(x, 'Relentless');
      if (claveBA(a) === 'sangrefria' && b.wounds < b.maxW) { x = conLetal(x, 5); if (isInjured(b)) x = con(x, 'Rending'); }
    }
    if (esArco(w) && energizado(a)) x = conLetal(x, 5);
    if (esCazaQuieto(w) && conLargaVista(a)) x = conLetal(x, 5);
    if (modo === 'disparo' && w.type === 'R') {
      if (a.balaBA === 'perforanteBA' && admiteBala(w)) x = con(x, 'Piercing 1');
      if (a.balaBA === 'toxinasBA' && admiteBala(w)) x = { ...con(conLetal(x, 5), 'Stun'), dmgN: Math.max(0, x.dmgN - 1), dmgC: Math.max(0, x.dmgC - 1) };
      if (contra && activoBA(a.team, A.presa) && plantado(a)) {
        x = x.rules.includes('Balanced') ? con({ ...x, rules: x.rules.filter(r => r !== 'Balanced') }, 'Ceaseless') : con(x, 'Balanced');
        x = con(x, 'Severe');
      }
    }
  }
  if (claveBA(b) === 'sangrefria' && contra && x.dmgC > x.dmgN) x = { ...x, dmgC: x.dmgN, robusto: true };      // Robusto
  return x;
});
// Incesante y Equilibrada a la vez (los filos del Cortapieles contra la presa): las dos, con dados distintos
export const equilibradaBA = (op, regla, w) => esBA(op) && regla === 'Ceaseless' && w.rules.includes('Balanced');
noOfuscable.push((a, b) => esBA(a) && a.team !== b.team && CAZA.test((WPN[a.weapon] || {}).name || '') && conLargaVista(a));
firmaBlancos.push(() => OPS.some(esBA) ? 'ba' + OPS.filter(esBA).map(o => o.weapon + (conLargaVista(o) ? 'v' : '')).join() + marcadoresPechra().map(m => `${m.x},${m.y},${m.z || 0}`).join(';') : '');

/* ---------- Pícaro ---------- */
export const conPicaro = b => esBA(b) && activoBA(b.team, A.picaro);
ignoraSaturacion.push(conPicaro);

/* ---------- equipo ---------- */
// Listo para cualquier cosa: el Combatiente, en su activación, usa Carne o una bala sin gastar las del comando
export const listoBA = op => claveBA(op) === 'combatiente' && enSuActivacion(op) && !usosPI('listoBA', op.team);
export const puedeObjeto = (op, id) => esBA(op) && (listoBA(op) || (equipoBA(op.team, id) && !usosPI(id, op.team)));
export const gastarObjeto = (op, id) => gastarPI(listoBA(op) ? 'listoBA' : id, op.team);
export const sinActuar = op => !(op.used || []).length && op.ap >= op.apl;
export const puedeCarne = op => esBA(op) && !esMastin(op) && enMesa(op) && enSuActivacion(op) && sinActuar(op) && op.wounds < op.maxW && !enemigosEn(op).length && puedeObjeto(op, 'carneBA');
export const puedeTrofeo = op => esBA(op) && !esMastin(op) && enMesa(op) && enSuActivacion(op) && equipoBA(op.team, 'trofeoBA') && !(tray.trofeoBA || [])[op.team] && !enemigosEn(op).length;

/* ---------- terreno ---------- */
// ¿Hay terreno Ligero o Pesado a 1″ o menos? (también una barricada del equipo)
export function juntoATerreno(op) {
  if (!G) return false;
  const z = op.z || 0, alcance = opR(op) + 1, r = Math.ceil(alcance / GRES) + 1, ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  for (let j = Math.max(0, cj - r); j <= Math.min(G.ny - 1, cj + r); j++)
    for (let i = Math.max(0, ci - r); i <= Math.min(G.nx - 1, ci + r); i++) {
      const k = j * G.nx + i, c = G.cls[k];
      if ((c !== C_WALL && c !== C_HEAVY && c !== C_LIGHT) || (z > 0 && G.zq[k] / 2 <= z + 0.02)) continue;
      if (Math.hypot((i + 0.5) * GRES - op.x, (j + 0.5) * GRES - op.y) - GRES * 0.71 <= alcance) return true;
    }
  return z === 0 && ((tray && tray.marcadores) || []).some(m => {
    if (!/^barricada/.test(m.tipo)) return false;
    const h = (m.largo || 0) / 2, c = Math.cos(m.rot || 0), s = Math.sin(m.rot || 0), t = Math.max(-h, Math.min(h, (op.x - m.x) * c + (op.y - m.y) * s));
    return dist(op.x, op.y, m.x + c * t, m.y + s * t) - m.r <= alcance + 1e-9;
  });
}

/* ---------- marcador de Pech'ra ---------- */
export const marcadoresPechra = (s = null) => ((tray && tray.marcadores) || []).filter(m => m.tipo === 'pechra' && (s === null || m.equipo === s));
export const pechraSobre = (s, e) => !!e && marcadoresPechra(s).some(m => puntoEnControl(e, m, m.r));
buscadoraExtra.push((w, sh) => esBA(sh.tirador) && !!sh.target && sh.target.team !== sh.tirador.team && !sh.sight.hardCover && w.type === 'R' && pechraSobre(sh.tirador.team, sh.target));
// El que ya no vale: su dueño cayó o empezó su siguiente activación
export const pechraCaduca = m => !vigente({ de: m.dueno, act: (m.datos || {}).act | 0 }, OPS);
const puntoVisible = (op, x, y, z) => sightAnalysis(ojo(op), { id: 'pechra', x, y, z, base: 20, team: 1 - op.team }).visible;
// La altura del piso más alto que pasa por ese punto (0: la mesa)
export const pisoEn = (x, y) => LEVELS.filter(L => floorAt(L, x, y)).reduce((m, L) => Math.max(m, L.z), 0);
// ¿Puede ponerlo ahí? Visible para él, o en el terreno aventajado de un elemento que vea (se mira su centro y sus esquinas)
export function sitioPechra(op, x, y, z) {
  if (puntoVisible(op, x, y, z)) return true;
  const L = z ? LEVELS.find(l => Math.abs(l.z - z) < 0.01 && floorAt(l, x, y)) : null;
  return !!L && [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]].some(([fx, fy]) => puntoVisible(op, (L.i0 + fx * L.w) * GRES, (L.j0 + fy * L.h) * GRES, z));
}

/* ---------- Desenfundado rápido ---------- */
// El disparo de las pistolas concentradas de `p` contra `a`, o null si no es un blanco válido
export function tiroRapido(p, a) {
  const sh = judgeShot({ ...ojo(p), op: { ...p, order: 'engage', weapon: PISTOLAS } }, a);
  return SHOT_KINDS[sh.kind].valid && blancoValidoCon(WPN[PISTOLAS], sh) ? sh : null;
}
// El Pistolero que puede contestar: apostado, libre, y blanco del disparo (en Área, también secundario). alcanzados: ids
export const pistoleroPara = (a, alcanzados) => OPS.find(p => claveBA(p) === 'pistolero' && enMesa(p) && p.team !== a.team && p.ready && p.rapidoTP !== tray.tp && alcanzados.includes(p.id) && !enemigosEn(p).length && !!tiroRapido(p, a)) || null;

/* ---------- Acechante ---------- */
// Al tocarle reaccionar, en su lugar cambia la orden de uno que no esté trabado (ya usado: si no, no tocaría reaccionar)
export const puedeAcechar = o => esBA(o) && enMesa(o) && !o.ready && !enemigosEn(o).length;
reaccionAlterna.push(puedeAcechar);
// En la Preparación: los que están trabados con un enemigo
export const trabados = s => suyos(s).filter(o => enemigosEn(o).length);
export const ordenesDe = s => { const o = tray && (tray.ordenBA || [])[s]; return o && o.tp === tray.tp ? o.ids : []; };
export function alternarOrdenPI(s, op) {
  const ids = ordenesDe(s), ya = ids.includes(op.id);
  if (!ya && ids.length >= MAX_ORDENES) return false;
  op.order = op.order === 'engage' ? 'conceal' : 'engage';
  delBando('ordenBA', s, { tp: tray.tp, ids: ya ? ids.filter(x => x !== op.id) : [...ids, op.id] });
  return true;
}

/* ---------- movimientos ---------- */
cargarOculto.push(op => claveBA(op) === 'acechador');
// Brincar: una vez en cada activación
brincoGratis.push(op => esBA(op) && activoBA(op.team, A.brincar) && enSuActivacion(op) && op.brincoBA !== act(op));
// Hurtar: en esta activación le basta con disputar el marcador
hurtaControl.push(op => esBA(op) && op.ready && op.hurtaBA === act(op));

/* ---------- Cortapieles ---------- */
// Duelista feroz: el rival sufre 1 por cada dado de ataque suyo que descarta como fallo. [{ quien, dmg }]; una sola vez por combate
export function fallosDuelista(est) {
  if (!est || est.duelistaBA) return [];
  est.duelistaBA = true;
  return [0, 1].filter(i => claveBA(est.ops[i]) === 'cortapieles').map(i => {
    const roll = i ? est.ra : est.rb;
    return { quien: i, dmg: Math.max(0, roll.dice.length - roll.crit - Math.max(0, roll.norm)) };
  }).filter(p => p.dmg > 0);
}
