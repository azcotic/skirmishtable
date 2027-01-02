/**
 * Reglas de la Marea Skaven (sin DOM), comando casero. Textos en src/i18n/es.js (T.skaven); perfiles en src/data/teams/skaven.js; tiradas, ventanas,
 * ardides y equipo en src/ui/skaven.js; lo que se ve en el mapa en src/ui/skaven-mapa.js; la computadora en src/ui/skaven-ia.js.
 *
 * Estado:
 *  - Lo que dura una activación guarda en cuál se hizo (op.activaciones): op.consumeSK, op.sobrecargaSK, op.estofadoSK. Lo que dura el punto de
 *    inflexión guarda su número: op.marchitaSK, op.ruinaSK. Solo durante un disparo o un combate: op.poderSK, op.venenoSK.
 *  - Por bando: tray.guardiaSK, tray.venenoUsadoSK, tray.enjambreSK y tray.estofadoUsadoSK (punto de inflexión en que se usó), tray.voluntadSK (ya
 *    gastó la gratis), tray.vueltasSK (cuántos Guerreros devolvió Marea Incesante), tray.cadenaSK = { team, tp }.
 *  - ¡Sálvese quien pueda!: op.huidoSK en el Equipo que se retira y op.extraSK en los Guerreros que entran.
 *
 * SUPUESTOS (el documento casero no lo dice; decididos con el usuario o por lo más sencillo):
 *  - Equipo de Arma Pesada: su peana ovalada se juega como redonda de 50 mm.
 *  - ¡Sálvese quien pueda!: el Equipo no cuenta como baja; los Guerreros que entran, sí cuentan cuando caen. La tabla de bajas sigue usando los
 *    agentes con que empezó el comando. Entran usados y con orden de ocultarse, fuera de zonas de control enemigas.
 *  - Marea Incesante: el que vuelve ya contó como baja y no se descuenta; si cae otra vez, no vuelve a contar (op.volvioSK). Entra apostado, oculto y fuera de zonas
 *    de control enemigas.
 *  - Activación en Grupo (2): un Guerrero encadena a otro, y ahí se acaba.
 *  - Guardaespaldas de Élite: una vez por punto de inflexión en todo el comando.
 *  - «Herido» es lesionado: menos de la mitad de sus heridas.
 *  - ¡Muerte a todos, sí-sí!: si el más cercano cae, lo que sobre va al siguiente. Solo hay daño si el blanco estaba en la zona de control de un amigo.
 *  - ¡Más-Más Poder! y Sobrecarga Skryre no se suman, y con Ráfaga solo cuentan los 1 de la tirada contra el blanco principal.
 *  - Ciencia-Brujería da Equilibrada a los demás, no al propio Archibrujo.
 *  - Estandarte: solo marcadores de objetivo, no los de misión.
 *  - Acrobacia: en los movimientos que pueden trepar, el terreno ligero no cuesta nada y cada subida cuesta 2″ menos. Al correr no trepa, como todos.
 *  - Ardides que hacen repetir dados o reaccionar a media tirada: solo fuera de línea, como en los demás comandos.
 */
import { ajustesArma, empeoraSalvacion, ignoraLesionMove, isInjured, reglasOp, sumaMove } from '../engine/dice.js';
import { ignoraAturdir } from '../engine/efectos.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { enControl } from '../engine/control.js';
import { C_HEAVY, C_WALL, G, GRES } from '../engine/grid.js';
import { acrobatas } from '../engine/movement.js';
import { ajusteAplTotal } from '../engine/objetivos.js';
import { SHOT_KINDS, ignoraAmigos, judgeShot, sinCoberturaLigera } from '../engine/shots.js';
import { sightAnalysis } from '../engine/sight.js';
import { KINDS, OPS } from '../engine/world.js';
import { OBJ_R, WPN } from '../config.js';
import { SKAVEN } from '../data/teams/skaven.js';
import { cargarOculto, ordenesVetadas } from './acciones.js';
import { sinAsistir } from './asistencias.js';
import { susurroBloquea } from './mandragoras.js';
import { vocogritoBloquea } from './nemesis.js';
import { unicasExtra, vetoUnica } from './unicas.js';

export const COMANDO = SKAVEN;
export const ARDID_SK = {
  corred: '¡Corred-Escabullíos!', liderar: 'Liderar desde Atrás', marea: 'Marea Incesante', frenesi: 'Frenesí de la Manada',
  rapido: '¡Demasiado Rápido para Pegar-Pegar!', voluntad: 'Voluntad de la Rata Cornuda', poder: '¡Más-Más Poder!', punalada: 'Puñalada por la Espalda',
};
const A = ARDID_SK;
export const DANO = 2, CERCA = 3, CORREDORES = 3;

export const esSK = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveSK = op => esSK(op) ? KINDS[op.kind].clave : null;
const es = palabra => op => esSK(op) && (KINDS[op.kind].palabras || []).includes(palabra);
export const esPesada = es('pesada'), esPsiquico = es('psiquico'), esLider = es('lider'), esEspecialista = es('especialista');
export const esGuerrero = op => claveSK(op) === 'guerrero';
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra && !o.reserva;
export const juegaSK = s => OPS.some(o => o.team === s && esSK(o));
export const suyos = s => OPS.filter(o => enMesa(o) && o.team === s && esSK(o));
export const rivales = s => OPS.filter(o => enMesa(o) && o.team !== s);
export const deClave = (s, k) => OPS.find(o => o.team === s && claveSK(o) === k && enMesa(o)) || null;
export const enemigosEn = op => OPS.filter(e => enMesa(e) && e.team !== op.team && enControl(op, e));

let tray = null;
export const conectarReglasSK = t => { tray = t; };
export const activoSK = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoSK = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const delBando = (k, s, v) => { tray[k] = [0, 1].map(i => i === s ? v : (tray[k] || [])[i] ?? null); };
// ¿Ya lo usó el bando en este punto de inflexión?
export const usadoPI = (k, s) => !!tray && (tray[k] || [])[s] === tray.tp;
export const ojo = o => ({ x: o.x, y: o.y, z: o.z || 0, team: o.team, op: o });
export const ve = (a, b) => a.id === b.id || sightAnalysis(ojo(a), b).visible;
export const act = op => op.activaciones || 0;
export const enSuActivacion = op => !!op && op.alive && op.ready && !op.reaccion;
export const sinActuar = op => enSuActivacion(op) && !(op.used || []).length && op.ap >= op.apl;
export const blancoValido = (op, e) => SHOT_KINDS[judgeShot(ojo(op), e).kind].valid;
const esteAct = (op, k) => op[k] !== undefined && op[k] === act(op) && !op.reaccion;

/* ---------- las armas ---------- */
const base = r => r.replace(/ \d+\+?$/, '');
const con = (w, r) => w.rules.some(x => base(x) === base(r)) ? w : { ...w, rules: [...w.rules, r] };
const conLetal = (w, n) => { const r = w.rules.find(x => /^Lethal /.test(x)); return r && parseInt(r.slice(7), 10) <= n ? w : { ...w, rules: [...w.rules.filter(x => x !== r), `Lethal ${n}+`] }; };
export const deArea = w => !!w && w.rules.some(r => /^(Blast|Torrent) /.test(r));
// Fuerza en el Número: ¿hay otro de los suyos, visible, a 3″, o pegado al mismo blanco?
export const enNumero = (a, b) => suyos(a.team).some(o => o.id !== a.id && ((opGap(o, a) <= CERCA + 1e-9 && ve(a, o)) || (!!b && enControl(o, b))));
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || !a) return w;
  let x = w;
  // Aura Pestilente: a los enemigos del Sacerdote, a 2″ o menos, un dado menos (2 como mínimo)
  if (w.type === 'M' && !esSK(a) && x.atk > 2 && suyos(1 - a.team).some(o => claveSK(o) === 'sacerdotePlaga' && opGap(o, a) <= 2 + 1e-9)) x = { ...x, atk: x.atk - 1 };
  if (!esSK(a)) return x;
  if (w.type === 'M') {
    if (w.name === WPN['sk.espadaDisforme'].name && isInjured(a)) x = { ...x, atk: x.atk + 1 };                    // Rata Acorralada
    if (esteAct(a, 'estofadoSK')) x = { ...x, atk: x.atk + 1 };
    if (a.venenoSK && modo === 'combate') x = conLetal(x, 5);
    if (modo === 'combate' && enSuActivacion(a) && activoSK(a.team, A.frenesi) && (a.used || []).includes('charge')) x = con(x, 'Rending');
  }
  if (w.type === 'R') {
    if (w.rules.includes('PSYCHIC') && esteAct(a, 'consumeSK')) x = con(x, 'Ceaseless');
    if (a.poderSK || (w.name === WPN['sk.guantelete'].name && esteAct(a, 'sobrecargaSK'))) x = con(x, 'Piercing 1');
    if (suyos(a.team).some(o => o.id !== a.id && claveSK(o) === 'archibrujo' && opGap(o, a) <= CERCA + 1e-9 && ve(o, a))) x = con(x, 'Balanced');      // Ciencia-Brujería
  }
  if (b && b.team !== a.team && (modo === 'disparo' || modo === 'combate') && enNumero(a, b)) x = con(x, 'Numbers*');
  return x;
});
// ¡Más-Más Poder! o Sobrecarga: ¿los 1 de este disparo le hacen daño a él?
export const quema = (a, w) => esSK(a) && (!!a.poderSK || (w.name === WPN['sk.guantelete'].name && esteAct(a, 'sobrecargaSK')));

/* ---------- ¡Muerte a todos, sí-sí! ---------- */
ignoraAmigos.push((a, b) => esSK(a) && !!b && a.team !== b.team && !!WPN[a.weapon] && WPN[a.weapon].type === 'R' && !deArea(WPN[a.weapon]));
// Los suyos pegados al blanco, del más cercano al más lejano (sin quien dispara)
export const pegados = (a, b) => suyos(a.team).filter(o => o.id !== a.id && enControl(o, b)).sort((x, y) => opGap(x, b) - opGap(y, b));

/* ---------- rasgos de cada agente ---------- */
const esOgro = op => claveSK(op) === 'rataOgro', esMaestro = op => claveSK(op) === 'maestroMuerte';
ignoraAturdir.push(esOgro);
reglasOp.push(op => esOgro(op) ? { sinChoque: true } : null);
sinCoberturaLigera.push(op => esOgro(op) && op.order === 'conceal');
ordenesVetadas.push((op, orden) => claveSK(op) === 'equipoPesado' && orden === 'conceal');
sinAsistir.push(op => claveSK(op) === 'equipoPesado');
cargarOculto.push(esMaestro);
acrobatas.push(esMaestro);
empeoraSalvacion.push(op => tray && op.marchitaSK === tray.tp ? 1 : 0);
sumaMove.push(op => tray && op.ruinaSK === tray.tp ? 1 : 0);
ignoraLesionMove.push(op => esSK(op) && equipoSK(op.team, 'talismanesSK'));
// Estandarte de la Rata Cornuda: 1 LPA más en los marcadores de objetivo a 6″ o menos que disputen los suyos
ajusteAplTotal.push((s, quienes, m) => {
  if (!m || m.tipo || !tray || !quienes.some(esSK)) return 0;
  const p = deClave(s, 'portaestandarte');
  return p && dist(p.x, p.y, m.x, m.y) - opR(p) - OBJ_R <= 6 + 1e-9 ? 1 : 0;
});

/* ---------- acciones únicas ---------- */
// Enjambre de Ratas: lo tiene quien no sea una pieza pesada, una vez por punto de inflexión en el comando
unicasExtra.push(op => esSK(op) && !esPesada(op) && equipoSK(op.team, 'enjambreSK') ? ['enjambreSK'] : []);
export const aEnjambre = op => rivales(op.team).filter(e => opGap(op, e) <= CERCA + 1e-9 && blancoValido(op, e));
vetoUnica.push((op, id) => {
  if (!esSK(op) || !tray) return null;
  if (id === 'enjambreSK') return usadoPI('enjambreSK', op.team) ? 'yaEsePI' : aEnjambre(op).length ? null : 'enjambreNadie';
  if (id === 'consumirSK') return op.wounds <= DANO ? 'consumirMuere' : null;
  return null;
});

/* ---------- Veneno de Piedra Bruja: a 1″ o menos de terreno Pesado ---------- */
export function juntoAPesado(op) {
  if (!G) return false;
  const z = op.z || 0, alcance = opR(op) + 1, r = Math.ceil(alcance / GRES) + 1, ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  for (let j = Math.max(0, cj - r); j <= Math.min(G.ny - 1, cj + r); j++)
    for (let i = Math.max(0, ci - r); i <= Math.min(G.nx - 1, ci + r); i++) {
      const k = j * G.nx + i, c = G.cls[k];
      if ((c !== C_WALL && c !== C_HEAVY) || (z > 0 && G.zq[k] / 2 <= z + 0.02)) continue;
      if (Math.hypot((i + 0.5) * GRES - op.x, (j + 0.5) * GRES - op.y) - GRES * 0.71 <= alcance) return true;
    }
  return false;
}

/* ---------- Guardaespaldas de Élite ---------- */
export const guardianesDe = b => !tray || !(esLider(b) || esEspecialista(b)) || usadoPI('guardiaSK', b.team) ? []
  : suyos(b.team).filter(o => claveSK(o) === 'alimana' && o.id !== b.id && opGap(o, b) <= 2 + 1e-9 && ve(b, o));

/* ---------- Liderar desde Atrás ---------- */
export const cubierto = b => (esLider(b) || esEspecialista(b)) && activoSK(b.team, A.liderar) && suyos(b.team).some(o => esGuerrero(o) && o.id !== b.id && opGap(o, b) <= CERCA + 1e-9);

/* ---------- Activación en Grupo (2) ---------- */
const quedaGuerrero = (s, menos = null) => OPS.some(o => o.team === s && o.id !== menos && esGuerrero(o) && enMesa(o) && o.ready && !o.interferidoRE && !susurroBloquea(o) && !vocogritoBloquea(o));      // (si al que queda no lo dejan activarse, no hay cadena que esperar)
export const cadenaSK = () => { const c = tray && tray.cadenaSK; return c && c.tp === tray.tp && quedaGuerrero(c.team) ? c : null; };
// Terminó la activación de `op`: true si ahora su bando tiene que activar a otro Guerrero (solo uno: el segundo ya no encadena)
export function encadenar(op) {
  const c = tray.cadenaSK;
  delete tray.cadenaSK;
  if (!esGuerrero(op) || (c && c.tp === tray.tp && c.team === op.team) || !quedaGuerrero(op.team, op.id)) return false;
  tray.cadenaSK = { team: op.team, tp: tray.tp };
  return true;
}

/* ---------- ¡Corred-Escabullíos! y ¡Demasiado Rápido para Pegar-Pegar! ---------- */
export const paraCorrer = s => suyos(s).filter(o => !esPesada(o) && o.order === 'conceal' && rivales(s).every(e => opGap(o, e) > CERCA + 1e-9));
export const acosados = op => OPS.filter(o => esSK(o) && !esPesada(o) && enMesa(o) && o.team !== op.team && o.ready && !o.reaccion && !(o.used || []).length && enControl(op, o));

/* ---------- Marea Incesante ---------- */
export const caidosSK = s => OPS.filter(o => o.team === s && esGuerrero(o) && !o.alive && !o.huidoSK && o.deployed !== false);

/* ---------- la operación de asesinato (src/ui/ops.js) ---------- */
// Agentes que no estaban al empezar, el que se retiró sin caer y los que cayeron y volvieron
export const llegoDespues = o => !!o.extraSK;
export const sinCaer = o => !!o.huidoSK;
export const vueltas = s => (tray && (tray.vueltasSK || [])[s]) || 0;
