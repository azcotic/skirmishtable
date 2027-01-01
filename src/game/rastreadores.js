/**
 * Reglas de los Rastreadores (sin DOM). Textos en src/i18n/es.js (T.rastreadores); perfiles en src/data/teams/rastreadores.js; tiradas,
 * ventanas, ardides y equipo en src/ui/rastreadores.js; lo que se ve en el mapa en src/ui/rastreadores-mapa.js; la computadora en
 * src/ui/rastreadores-ia.js.
 *
 * Con nuestras palabras:
 *  - Fichas de marcador telemétrico: op.marcasRA (0 a 5) en el agente MARCADO; siempre son del bando contrario al suyo. Lo que da cada número
 *    (marcasPara) lo leen ajustesArma (Saturación y Equilibrada, +1 a Impactar hasta 3+), noOfuscable (el juez del disparo) y buscadoraExtra.
 *    Solo con armas de la ficha: ni granadas ni la fundidora. El enemigo pierde una la primera vez que se mueve en cada activación.
 *  - Marcar y disparar en la misma activación: contra el mismo enemigo (op.marcoA y op.disparoA), salvo el MB3 y al reaccionar.
 *  - Arte de la guerra: tray.arteRA[s] = { tp, que: 'montka' | 'kauyon' } y tray.arteUsadaRA[s] = [los que ya gastó en la batalla]. El Aguerrido
 *    puede ir al revés en su activación (op.veteranoRA).
 *  - Activación en grupo: tray.cadenaRA = { team, tp } mientras le toca activar a otro Shas'la.
 *  - Pilotaje remoto: op.pilotoRA = { de, prev, n } en el dron mientras hace su acción libre; los dos comparten `grupo` (como Control canóptico).
 *
 * SUPUESTOS:
 *  - Kauyon da la acción libre a quien tenga Marcador telemétrico en su ficha (los demás no saben hacerla).
 *  - El Inhibidor de gravedad mira la línea recta del movimiento, como la Repulsión criptogravítica: si entra a 6″ del MV33 y este la ve, cuesta 2″
 *    más. Una puerta cruzada en ese movimiento devuelve su 1″. Los que vuelan también la pagan.
 *  - El disco de arriba no cuenta como la cabeza de los drones: todos los agentes miran desde la misma altura.
 *  - ¡Sanitario! se usa solo, como Reanimar: casi siempre conviene.
 *  - Veterano se elige antes de la primera acción del Aguerrido y dura toda su activación.
 *  - Fuego de supresión: «el blanco válido más cercano» se mide con el arma en la mano; un empate de distancia cuenta como el más cercano.
 */
import { WPN } from '../config.js';
import { ajustesArma, mejoraConCobertura, sumaMove } from '../engine/dice.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { enControl } from '../engine/control.js';
import { aplExtraObjetivo } from '../engine/objetivos.js';
import { SHOT_KINDS, firmaBlancos, ignoraAmigos, judgeShot, noOfuscable } from '../engine/shots.js';
import { sightAnalysis } from '../engine/sight.js';
import { BH, BW, DROPZONES, KINDS, OPS } from '../engine/world.js';
import { RASTREADORES } from '../data/teams/rastreadores.js';
import { ajustesCoste, blancoValidoCon, buscadoraExtra } from './acciones.js';
import { efectoEn, paExtraUnica } from './unicas.js';
import { geometria } from './misiones.js';

export const COMANDO = RASTREADORES;
export const MAX_MARCAS = 5, ALCANCE_ESCOLTA = 3, ALCANCE_GRAVEDAD = 6, EXTRA_GRAVEDAD = 2, ALCANCE_BUSCADORA = 8, FRANJA = 6, ALCANCE_APOYO = 6;
export const ARDID_RA = {
  barrido: 'Barrido de reconocimiento', supresion: 'Fuego de supresión', vinculo: 'Vínculo', cubierto: '¡A cubierto!',
  causa: 'Una causa valiosa', apoyo: 'Fuego de apoyo', salvamento: 'Protocolos de salvamento', bocajarro: 'Descarga a bocajarro',
};
const A = ARDID_RA;

export const esRA = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveRA = op => esRA(op) ? KINDS[op.kind].clave : null;
export const esDronRA = op => esRA(op) && (KINDS[op.kind].palabras || []).includes('dron');
export const raNoDron = op => esRA(op) && !esDronRA(op);
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra;
export const juegaRA = s => OPS.some(o => o.team === s && esRA(o));
export const suyos = s => OPS.filter(o => enMesa(o) && o.team === s && esRA(o));
export const rivales = s => OPS.filter(o => enMesa(o) && o.team !== s);
export const deClave = (s, k) => OPS.find(o => o.team === s && claveRA(o) === k && enMesa(o)) || null;
export const sabeMarcar = op => esRA(op) && (KINDS[op.kind].unicas || []).includes('marcadorRA');

let tray = null;
export const conectarReglasRA = t => { tray = t; };
export const activoRA = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoRA = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
// Cuántas veces usó el bando una regla en este punto de inflexión: tray[k][s] = { tp, n }
export const usosPI = (k, s) => { const u = tray && (tray[k] || [])[s]; return u && u.tp === tray.tp ? u.n : 0; };
export const gastarPI = (k, s) => { const n = usosPI(k, s) + 1; tray[k] = [0, 1].map(i => i === s ? { tp: tray.tp, n } : (tray[k] || [])[i] ?? null); };
export const ojo = o => ({ x: o.x, y: o.y, z: o.z || 0, team: o.team, op: o });
export const ve = (a, b) => a.id === b.id || sightAnalysis(ojo(a), b).visible;

/* ---------- fichas de marcador telemétrico ---------- */
// Las que tiene `e` para el bando `s` (una ficha siempre es del rival de quien la lleva)
export const marcasDe = (s, e) => e && e.marcasRA && e.team !== s && juegaRA(s) ? Math.min(MAX_MARCAS, e.marcasRA) : 0;
// Las que cuentan en un disparo de `a`: con el Visor de análisis, una más contra el blanco elegido
export const marcasPara = (a, b) => { const n = esRA(a) ? marcasDe(a.team, b) : 0; return n && a.visorRA === b.id ? Math.min(MAX_MARCAS, n + 1) : n; };
export function darMarcas(e, n) { const antes = e.marcasRA || 0; e.marcasRA = Math.min(MAX_MARCAS, antes + n); return e.marcasRA - antes; }
export const FUNDIDORA = 'Granada fundidora';
export const deFicha = w => !!w && w.type === 'R' && !w.granada && w.name !== FUNDIDORA;
// Cuántas da esta acción de Marcador telemétrico, sin el equipo: el MV7, dos
export const fichasDe = op => claveRA(op) === 'telemetrico' ? 2 : 1;
// Analizar (MB3): los demás enemigos que ve a 3″ o menos del elegido
export const analizados = (op, e) => claveRA(op) !== 'reconocimiento' ? [] : rivales(op.team).filter(o => o.id !== e.id && opGap(o, e) <= 3 + 1e-9 && ve(op, o));
// En la misma activación, marcar y disparar van contra el mismo (no el MB3, ni al reaccionar, ni con Pilotaje remoto)
const atado = op => esRA(op) && claveRA(op) !== 'reconocimiento' && !op.reaccion && !op.pilotoRA;
export const puedeMarcarA = (op, e) => !atado(op) || !op.disparoA || op.disparoA === e.id;
export const vedadoRA = (a, b) => !!b && atado(a) && !!a.marcoA && a.marcoA !== b.id;
// Al moverse en su activación (no al reaccionar) pierde una; una sola vez por activación
export function quitarMarca(op) {
  if (!op.marcasRA || op.reaccion || op.marcaFuera === (op.activaciones || 0)) return false;
  op.marcasRA -= 1; op.marcaFuera = op.activaciones || 0;
  return true;
}
const armaDe = op => WPN[op.weapon];
noOfuscable.push((a, b) => esRA(a) && a.team !== b.team && (claveRA(a) === 'interferidor' || (marcasPara(a, b) >= 3 && deFicha(armaDe(a)))));
// Buscadora: con 4 fichas, solo tras terreno ligero; con 5, tras cualquiera si está a 8″ o menos
buscadoraExtra.push((w, sh) => {
  const a = sh.tirador;
  if (!esRA(a) || !deFicha(w) || sh.target.team === a.team) return false;
  const n = marcasPara(a, sh.target);
  return (n >= 5 && sh.range <= ALCANCE_BUSCADORA + 1e-9) || (n >= 4 && !sh.sight.hardCover);
});
firmaBlancos.push(() => OPS.some(o => o.marcasRA) ? 'ra' + OPS.map(o => (o.marcasRA || 0) + (o.visorRA || '') + (esRA(o) ? o.weapon : '')).join() : '');

/* ---------- Arte de la guerra ---------- */
export const arteDe = op => {
  const t = tray && op && (tray.arteRA || [])[op.team];
  if (!t || t.tp !== tray.tp || !esRA(op)) return null;
  return claveRA(op) === 'aguerrido' && op.ready && op.veteranoRA === (op.activaciones || 0) ? (t.que === 'montka' ? 'kauyon' : 'montka') : t.que;
};
sumaMove.push(op => arteDe(op) === 'montka' ? 1 : 0);
export const arteLibre = (s, que) => !((tray && tray.arteUsadaRA || [])[s] || []).includes(que);
export const marcaLibre = op => arteDe(op) === 'kauyon' && op.order === 'conceal' && !op.reaccion && op.ready;
paExtraUnica.push((op, id) => id === 'marcadorRA' && marcaLibre(op) ? -1 : 0);

/* ---------- las armas ---------- */
const base = r => r.replace(/ \d+\+?$/, '');
const con = (w, r) => w.rules.some(x => base(x) === base(r)) ? w : { ...w, rules: [...w.rules, r] };
const conLetal = (w, n) => { const r = w.rules.find(x => /^Lethal /.test(x)); return r && parseInt(r.slice(7), 10) <= n ? w : { ...w, rules: [...w.rules.filter(x => x !== r), `Lethal ${n}+`] }; };
export const junto = op => raNoDron(op) && OPS.some(o => o.id !== op.id && o.team === op.team && raNoDron(o) && enMesa(o) && opGap(o, op) <= ALCANCE_ESCOLTA + 1e-9);
// El MV31 con su acción en marcha, a 3″ o menos de quien dispara (otro agente)
export const acelerando = d => claveRA(d) === 'acelerador' && enMesa(d) && !!efectoEn(d, 'induccionRA', OPS);
export const acelerado = a => esRA(a) && OPS.some(d => d.id !== a.id && d.team === a.team && acelerando(d) && opGap(d, a) <= ALCANCE_ESCOLTA + 1e-9);
// Inhibidor de gravedad: el MV33 rival que tiene a `op` a 6″ o menos y lo ve
export const frenado = op => OPS.find(d => d.team !== op.team && claveRA(d) === 'antigravedad' && enMesa(d) && opGap(d, op) <= ALCANCE_GRAVEDAD + 1e-9 && ve(d, op)) || null;
const sinPenetracion = w => w.rules.some(r => /^Piercing/.test(r)) ? { ...w, rules: w.rules.filter(r => !/^Piercing/.test(r)) } : w;
const REPITEN = ['Balanced', 'Ceaseless', 'Relentless'];
// Fuego de supresión: `b` no es el blanco válido más cercano de `a` (los Rastreadores ocultos u ofuscados no cuentan).
// principal: en Área y Ráfaga manda el blanco principal (lo fija panels.js mientras dura el disparo)
let principal = null;
export const fijarPrincipal = (a, b) => { principal = a && b ? { a: a.id, b: b.id } : null; };
export function suprimido(a, b0) {
  if (!a || !b0 || a.team === b0.team || !activoRA(1 - a.team, A.supresion)) return false;
  const b = (principal && principal.a === a.id && OPS.find(o => o.id === principal.b)) || b0, w = armaDe(a), g = opGap(a, b), yo = { ...ojo(a), op: { ...a, order: 'engage' } };
  return OPS.some(e => {
    if (!enMesa(e) || e.team === a.team || e.id === b.id || opGap(a, e) >= g - 1e-9 || (esRA(e) && e.order === 'conceal')) return false;
    const j = judgeShot(yo, e);
    return SHOT_KINDS[j.kind].valid && (!w || w.type !== 'R' || blancoValidoCon(w, j)) && !(esRA(e) && j.obscured);
  });
}
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || !a || !b) return w;
  let x = w;
  const contra = a.team !== b.team;
  if (esRA(a) && contra && modo === 'disparo' && w.type === 'R') {
    const n = deFicha(w) ? marcasPara(a, b) : 0;
    if (n >= 1) x = con(con(x, 'Saturate'), 'Balanced');
    if (n >= 2 && x.hit > 3) x = { ...x, hit: x.hit - 1 };
    if ((n >= 3 || claveRA(a) === 'interferidor') && !x.sinOfuscar) x = { ...x, sinOfuscar: true };
    if (w.induccion && acelerado(a)) x = con(conLetal(x, 5), 'Severe');
  }
  if (raNoDron(a) && contra && activoRA(a.team, A.vinculo) && (modo === 'disparo' ? w.type === 'R' : modo === 'contraataque' && !!w.bocajarro) && junto(a)) x = con(x, 'Accurate 1');
  if (claveRA(b) === 'defensa' && contra && modo === 'disparo') x = sinPenetracion(x);          // Generador de escudos (MV4)
  if (!esRA(a) && contra && modo === 'disparo' && x.rules.some(r => REPITEN.includes(r)) && suprimido(a, b)) x = { ...x, rules: x.rules.filter(r => !REPITEN.includes(r)) };
  if (w.type === 'M' && modo !== 'disparo' && x.hit < 6 && frenado(a)) x = { ...x, hit: x.hit + 1 };   // Inhibidor de gravedad (MV33): se suma a estar lesionado
  return x;
});
// ¡A cubierto!: si guarda una salvación por cobertura, su Salvación mejora 1
mejoraConCobertura.push(b => esRA(b) && activoRA(b.team, A.cubierto) ? 1 : 0);

/* ---------- Descarga a bocajarro: un arma a distancia como arma de combate ---------- */
// La versión de combate de un arma a distancia (sin Devastadora, Penetración ni Ráfaga); se registra una sola vez. null si no puede
export function armaBocajarro(k) {
  const w = WPN[k];
  if (!w || w.type !== 'R' || w.granada || /granada/i.test(w.name)) return null;
  const clave = k + '#boca';
  if (!WPN[clave]) WPN[clave] = { ...w, type: 'M', bocajarro: k, rules: w.rules.filter(r => !/Devastating|^Piercing|^Torrent|^Range|^Heavy|^Silent$|^Hot$|^Limited/.test(r)) };
  return clave;
}
export const bocajarros = op => op.weapons.map(armaBocajarro).filter(Boolean);
// ¿Estaba `b` libre de enemigos al empezar la activación de `a`? `a` se movió hasta él, y nadie más lo tiene en su zona de control
export const estabaLibre = (a, b) => !OPS.some(e => e.id !== a.id && enMesa(e) && e.team !== b.team && enControl(e, b))
  && (!enControl(a, b) || (a.used || []).some(u => ['charge', 'reposition', 'dash', 'fallBack', 'unica:excavar'].includes(u)));

/* ---------- drones ---------- */
aplExtraObjetivo.push(op => esDronRA(op) ? -1 : 0);
sumaMove.push(op => esDronRA(op) && deClave(op.team, 'controlador') ? 2 : 0);
export const quitarGranadasRA = (ops, esGranada) => {   // no usa armas que no estén en su ficha
  for (const o of ops) if (esDronRA(o)) { o.weapons = o.weapons.filter(k => !esGranada(k)); if (!o.weapons.includes(o.weapon)) o.weapon = o.weapons[0]; delete o.granadas; }
};
// Protocolos de salvamento: los drones a 3″ o menos que ve `b`
export const escoltas = b => suyos(b.team).filter(d => esDronRA(d) && opGap(d, b) <= ALCANCE_ESCOLTA + 1e-9 && ve(b, d));
// El Inhibidor de gravedad en un movimiento en línea recta hasta (x, y): las pulgadas de más que cuesta (no al Correr)
export function extraGravedad(op, x, y, z = op.z || 0) {
  const d = OPS.filter(o => o.team !== op.team && claveRA(o) === 'antigravedad' && enMesa(o));
  if (!d.length) return 0;
  const n = Math.max(1, Math.ceil(dist(op.x, op.y, x, y) / 0.5));
  for (let i = 1; i <= n; i++) {
    const p = { ...op, x: op.x + (x - op.x) * i / n, y: op.y + (y - op.y) * i / n, z };
    if (d.some(o => opGap(o, p) <= ALCANCE_GRAVEDAD + 1e-9 && ve(o, p))) return EXTRA_GRAVEDAD;
  }
  return 0;
}

/* ---------- Shas'la ---------- */
ajustesCoste.push((op, accion, coste) => accion === 'fallBack' && claveRA(op) === 'shasla' ? coste - 1 : undefined);
export const cadenaRA = () => { const c = tray && tray.cadenaRA; return c && c.tp === tray.tp && OPS.some(o => o.team === c.team && claveRA(o) === 'shasla' && enMesa(o) && o.ready && !o.interferidoRE) ? c : null; };
// Terminó la activación de `op`: true si ahora su bando tiene que activar a otro Shas'la
export function encadenar(op) {
  const c = tray.cadenaRA;
  delete tray.cadenaRA;
  if (claveRA(op) !== 'shasla' || (c && c.tp === tray.tp && c.team === op.team)) return false;
  if (!OPS.some(o => o.id !== op.id && o.team === op.team && claveRA(o) === 'shasla' && enMesa(o) && o.ready && !o.interferidoRE)) return false;
  tray.cadenaRA = { team: op.team, tp: tray.tp };
  return true;
}

/* ---------- ¡Sanitario! ---------- */
// Quién lo tiene: { ampara(caído), es(sanitario) }. Otro comando con la misma regla añade su entrada (src/game/sucesores.js)
export const SANITARIOS = [{ ampara: raNoDron, es: o => claveRA(o) === 'sanitario' }];
// El sanitario que puede salvar a `b`, que iba a quedar incapacitado. blancos: ids de los blancos del disparo en marcha
export function sanitarioPara(b, blancos = []) {
  const regla = SANITARIOS.find(r => r.ampara(b));
  if (!tray || !regla || usosPI('sanitarioRA', b.team)) return null;
  const libre = o => !OPS.some(e => enMesa(e) && e.team !== o.team && enControl(o, e));
  const s = OPS.find(o => o.team === b.team && o.id !== b.id && regla.es(o) && enMesa(o) && !blancos.includes(o.id) && opGap(o, b) <= ALCANCE_ESCOLTA + 1e-9);
  return s && libre(s) && libre(b) && ve(s, b) ? s : null;
}

/* ---------- Barrido de reconocimiento ---------- */
// Los bordes de la mesa que no son el suyo: [{ id: 'rival' | 'izq' | 'der', d(x, y): a cuánto está }]. Izquierda y derecha, mirando desde su borde
export function bordesRA(s) {
  if (DROPZONES.length < 2) return [];
  const g = geometria(BW, BH, DROPZONES), bajo = (s === 0) === g.bajo0;
  const B = { x0: x => x, x1: x => BW - x, y0: (x, y) => y, y1: (x, y) => BH - y };
  const [rival, izq, der] = g.eje === 'x' ? (bajo ? ['x1', 'y0', 'y1'] : ['x0', 'y1', 'y0']) : (bajo ? ['y1', 'x1', 'x0'] : ['y0', 'x0', 'x1']);
  return [{ id: 'rival', d: B[rival] }, { id: 'izq', d: B[izq] }, { id: 'der', d: B[der] }];
}
export const juntoABorde = (s, borde) => suyos(s).filter(o => borde.d(o.x, o.y) - opR(o) <= FRANJA + 1e-9 && !OPS.some(e => enMesa(e) && e.team !== s && enControl(o, e)));
export const acabaEnBorde = (s, op, x, y) => bordesRA(s).some(b => b.d(x, y) + opR(op) <= FRANJA + 1e-9);

/* ---------- Fuego de apoyo ---------- */
// Mientras vale (a.apoyoRA = el id del blanco), los amigos en la zona de control de ese enemigo no le impiden dispararle
ignoraAmigos.push((a, b) => esRA(a) && a.apoyoRA === b.id);
firmaBlancos.push(() => { const a = OPS.find(o => o.apoyoRA); return a ? 'ap' + a.id + a.apoyoRA : ''; });
// El disparo juzgado como si no hubiera amigos trabados con el blanco, o null si no es por eso o está a más de 6″
export function conApoyo(a, sh) {
  if (!esRA(a) || !sh || sh.kind !== 'engaged' || sh.range > ALCANCE_APOYO + 1e-9) return null;
  return judgeShot({ ...ojo(a), op: { ...a, apoyoRA: sh.target.id } }, sh.target);
}
