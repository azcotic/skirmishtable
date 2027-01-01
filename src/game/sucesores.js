/**
 * Reglas de los Sucesores Recuperadores (sin DOM). Textos en src/i18n/es.js (T.sucesores); perfiles en src/data/teams/sucesores.js; tiradas,
 * ventanas, ardides y equipo en src/ui/sucesores.js; lo que se ve en el mapa en src/ui/sucesores-mapa.js; la computadora en
 * src/ui/sucesores-ia.js.
 *
 * Con nuestras palabras:
 *  - Agravio: op.agravioRE = fichas en el agente ENEMIGO (siempre del bando contrario al suyo); duran toda la batalla. Por cada una, en cada tirada
 *    contra él un éxito normal se guarda como crítico: las armas salen con la regla «Grudge n» (src/engine/dice.js).
 *  - La necesidad mantiene y El trabajo obtiene: tray.necesidadRE[s] / tray.obtieneRE[s] = { tp, id } con el marcador elegido ('obj:…' o 'carga:…').
 *  - Interferir sistemas: op.interferidoRE en el enemigo; no se activa mientras a su bando le quede alguien apostado sin ficha. Se va al activarse.
 *  - Avistar: tray.avistadoRE[s] = { tp, de, id }. Marcadores 'ataqueRE', 'defensaRE', 'escaneoRE' y 'vayrRE', en la mesa (src/game/marcadores.js).
 *  - Los Ancestros nos observan: op.ancestrosRE = la activación en la que vale. Anclajes: op.anclajeRE = { act, modo }.
 *
 * SUPUESTOS:
 *  - Agravio, Asegurar restos y Defensa templada se aplican solos: nunca empeoran nada.
 *  - Agravio va antes que Desgarradora: su crítico la activa. Con el blanco ofuscado no hay críticos, así que no cuenta.
 *  - Escaneo panespectral: la hoja en español difiere de la inglesa. Vale lo de la inglesa (y Wahapedia): Certera 1 y Saturación, y el marcador se va
 *    cuando el Locâlizador se activa de nuevo, cae o lo repite.
 *  - Señal: la errata deja elegir a cualquiera de los tuyos en la mesa, sin distancia ni vista.
 *  - Interferir no cuenta a quien no está en la mesa (reservas, bajo tierra): si no, nadie podría activarse.
 *  - Línea de haz: sale del centro del Tirador y es recta; la cortan los muros y el terreno Pesado más altos que su peana.
 */
import { ajustesArma, ajustesDefensa, ignoraLesionImpactar, reduceUnaVez, ultimoGolpe } from '../engine/dice.js';
import { dist, gap3, opGap, opR } from '../engine/geometry.js';
import { enControl } from '../engine/control.js';
import { ajusteAplTotal, controlDe, enRangoDe, hurtaRecoger } from '../engine/objetivos.js';
import { C_HEAVY, C_WALL, G, gridWalk } from '../engine/grid.js';
import { anclajes } from '../engine/movement.js';
import { SHOT_KINDS, firmaBlancos, judgeShot, noOfuscable } from '../engine/shots.js';
import { sightAnalysis } from '../engine/sight.js';
import { KINDS, OBJECTIVES, OPS, ajustesAgente } from '../engine/world.js';
import { OBJ_R } from '../config.js';
import { SUCESORES } from '../data/teams/sucesores.js';
import { buscadoraExtra } from './acciones.js';
import { sinAsistirContra } from './asistencias.js';
import { SANITARIOS } from './rastreadores.js';
import { UNICAS, paExtraUnica, vigente } from './unicas.js';

export const COMANDO = SUCESORES;
export const ALCANCE_MARCA = 3, ALCANCE_CERCANO = 6, MAX_AGRAVIO = 9, CAIDOS_OJO = 3, EMPUJE = 3, MIN_MANDATO = 2;
export const ARDID_RE = {
  necesidad: 'La necesidad mantiene', obtiene: 'El trabajo obtiene', templada: 'Defensa templada', fuego: 'Potencia de fuego cercana',
  ancestros: 'Los Ancestros nos observan', esfuerzo: 'Esfuerzo final', robusto: 'Robusto', trabarse: 'Trabarse por la recompensa',
};
const A = ARDID_RE;

export const esRE = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveRE = op => esRE(op) ? KINDS[op.kind].clave : null;
export const conPropulsor = op => claveRE(op) === 'propulsor';
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra && !o.reserva;
export const juegaRE = s => OPS.some(o => o.team === s && esRE(o));
export const suyos = s => OPS.filter(o => enMesa(o) && o.team === s && esRE(o));
export const rivales = s => OPS.filter(o => enMesa(o) && o.team !== s);
export const deClave = (s, k) => OPS.find(o => o.team === s && claveRE(o) === k && enMesa(o)) || null;
export const enemigosEn = op => OPS.filter(e => enMesa(e) && e.team !== op.team && enControl(op, e));
export const caidos = s => OPS.filter(o => o.team === s && esRE(o) && !o.alive && o.deployed !== false).length;

let tray = null, cargas = () => [];        // cargas: los marcadores de misión de la partida (los presta la interfaz)
export const conectarReglasRE = (t, f = null) => { tray = t; if (f) cargas = f; };
export const activoRE = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoRE = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const delBando = (k, s, v) => { tray[k] = [0, 1].map(i => i === s ? v : (tray[k] || [])[i] ?? null); };
export const ojo = o => ({ x: o.x, y: o.y, z: o.z || 0, team: o.team, op: o });
export const ve = (a, b) => a.id === b.id || sightAnalysis(ojo(a), b).visible;
export const act = op => op.activaciones || 0;
// ¿Está en su propia activación? (no reaccionando)
export const enSuActivacion = op => !!op && op.alive && op.ready && !op.reaccion;
export const blancoValido = (op, e) => SHOT_KINDS[judgeShot(ojo(op), e).kind].valid;

/* ---------- marcadores de objetivo y de misión ---------- */
const R_CARGA = 0.4;      // marcador de misión, como en src/ui/misionjuego.js
const opDe = id => OPS.find(o => o.id === id) || null;
// Los que puede elegir el bando para sus ardides: los de objetivo y los suyos de misión. [{ id, x, y, z, r, obj?, carga? }]
export const marcadoresDe = s => [...OBJECTIVES.map(o => ({ id: 'obj:' + o.id, x: o.x, y: o.y, z: o.z || 0, r: OBJ_R, obj: o })),
  ...cargas().filter(c => c.tipo !== 'obj' && c.dueno === s).map(c => { const l = c.lleva && opDe(c.lleva); return { id: 'carga:' + c.id, x: l ? l.x : c.x, y: l ? l.y : c.y, z: (l ? l.z : c.z) || 0, r: R_CARGA, carga: c }; })];
export const elegidoPor = (k, s) => { const t = tray && (tray[k] || [])[s]; return t && t.tp === tray.tp ? marcadoresDe(s).find(m => m.id === t.id) || null : null; };
// a `d`″ o menos del borde de un marcador
export const cercaDe = (o, m, d = ALCANCE_MARCA) => !!m && gap3(dist(o.x, o.y, m.x, m.y) - opR(o) - m.r, Math.abs((o.z || 0) - (m.z || 0))) <= d + 1e-9;
const disputa = (o, m) => m.obj ? enRangoDe(o, m.obj) : cercaDe(o, m, 1);
// ¿Disputa `o` un marcador de objetivo o uno de misión de los Sucesores del bando `s`?
export const enMarcador = (o, s) => marcadoresDe(s).some(m => disputa(o, m));
// ¿Controla el enemigo `e` un marcador de objetivo, o uno de misión del bando `s`? (lo disputa, y es de su bando)
export const controlaMarcador = (e, s) => marcadoresDe(s).some(m => disputa(e, m) && (m.obj ? controlDe(m.obj, OPS).controla === e.team : !OPS.some(o => enMesa(o) && o.team === s && disputa(o, m))));
export const disputados = s => OBJECTIVES.filter(o => suyos(s).some(x => enRangoDe(x, o))).length;

/* ---------- Agravio ---------- */
// Las fichas de `e` que cuentan para el bando `s`: las suyas y, si está junto al marcador de El trabajo obtiene, una más
export function agravioDe(s, e) {
  if (!e || e.team === s || !juegaRE(s)) return 0;
  const m = activoRE(s, A.obtiene) ? elegidoPor('obtieneRE', s) : null;
  return Math.min(MAX_AGRAVIO, (e.agravioRE || 0) + (m && cercaDe(e, m) ? 1 : 0));
}
export const darAgravio = (e, n = 1) => { e.agravioRE = Math.max(0, Math.min(MAX_AGRAVIO, (e.agravioRE || 0) + n)); if (!e.agravioRE) delete e.agravioRE; };

/* ---------- marcadores que pone el comando ---------- */
export const puestos = (tipo, s = null) => ((tray && tray.marcadores) || []).filter(m => m.tipo === tipo && (s === null || m.equipo === s));
export const junto = (o, tipo, s) => puestos(tipo, s).some(m => cercaDe(o, m));
// El de Escaneo que ya no vale: su Locâlizador cayó o empezó su siguiente activación
export const escaneoCaduca = m => !vigente({ de: m.dueno, act: (m.datos || {}).act | 0 }, OPS);
export const avistado = (a, e) => { const t = tray && esRE(a) && (tray.avistadoRE || [])[a.team], l = t && t.tp === tray.tp && t.id === e.id ? opDe(t.de) : null; return !!l && enMesa(l) && opGap(l, a) <= ALCANCE_MARCA + 1e-9; };

/* ---------- las armas ---------- */
const base = r => r.replace(/ \d+\+?$/, '');
const con = (w, r) => w.rules.some(x => base(x) === base(r)) ? w : { ...w, rules: [...w.rules, r] };
// dos Certeras juntas valen Certera 2
const conCertera = w => { const r = w.rules.find(x => /^Accurate /.test(x)); return !r ? { ...w, rules: [...w.rules, 'Accurate 1'] } : r === 'Accurate 1' ? { ...w, rules: w.rules.map(x => x === r ? 'Accurate 2' : x) } : w; };
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || !a || !esRE(a)) return w;
  let x = w;
  const contra = !!b && a.team !== b.team, s = a.team;
  if (w.type === 'M' && modo !== 'disparo') {
    const m = activoRE(s, A.necesidad) ? elegidoPor('necesidadRE', s) : null;
    if (m && cercaDe(a, m)) x = x.atk < 4 ? { ...x, atk: x.atk + 1 } : x.atk === 4 ? con(x, 'Balanced') : x;
    if (w.rules.includes('Force Impact*') && modo === 'combate' && !a.reaccion && (a.used || []).includes('charge')) x = con(x, 'Brutal');
  }
  if (!contra) return x;
  const n = agravioDe(s, b);
  if (n && !x.rules.some(r => /^Grudge /.test(r))) x = { ...x, rules: [...x.rules, `Grudge ${n}`] };
  if (junto(b, 'ataqueRE', s)) x = con(x, 'Balanced');
  if (modo === 'disparo' && w.type === 'R') {
    if (junto(b, 'escaneoRE', s)) x = conCertera(con(x, 'Saturate'));
    if (x.hit > 3 && activoRE(s, A.fuego) && opGap(a, b) <= ALCANCE_CERCANO + 1e-9) x = { ...x, hit: x.hit - 1 };
  }
  return x;
});
// Incesante y Equilibrada a la vez (nudillos junto al marcador de Ataque): las dos, con dados distintos
export const equilibradaRE = (op, regla, w) => esRE(op) && regla === 'Ceaseless' && w.rules.includes('Balanced');
noOfuscable.push((a, b) => esRE(a) && a.team !== b.team && avistado(a, b));
buscadoraExtra.push((w, sh) => esRE(sh.tirador) && !!sh.target && sh.target.team !== sh.tirador.team && !sh.sight.hardCover && w.type === 'R' && avistado(sh.tirador, sh.target));
firmaBlancos.push(() => tray && (tray.avistadoRE || []).some(Boolean) ? 're' + JSON.stringify(tray.avistadoRE) : '');

/* ---------- al defenderse ---------- */
// Defensa templada: con 0 o 1 éxitos en los dados tirados (la cobertura no se tira), un fallo pasa a éxito normal
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!b || !esRE(b) || !activoRE(b.team, A.templada) || !w || w.type !== 'R') return null;
  const save = (ctx && ctx.save) || b.save, exitos = (dfn.dice || []).filter(v => v === 6 || (v !== 1 && v >= save)).length;
  return exitos <= 1 && exitos < (dfn.dice || []).length ? { norm: dfn.norm + 1, nota: 'templadaRE' } : null;
});
// Asegurar restos (Combatiente): 1 de daño menos de uno de los éxitos, si disputa un marcador. En combate, src/ui/sucesores.js
export const aseguraRestos = (b, rival = null) => claveRE(b) === 'combatiente' && (!rival || rival.team !== b.team) && enMarcador(b, b.team);
reduceUnaVez.push((b, what) => aseguraRestos(b, what && what.by ? opDe(what.by) : null) ? 1 : 0);
ignoraLesionImpactar.push(op => esRE(op) && op.ancestrosRE === act(op) && enSuActivacion(op));

/* ---------- Bulldôzer ---------- */
const esBulldozer = op => claveRE(op) === 'bulldozer';
sinAsistirContra.push(esBulldozer);
ultimoGolpe.push(esBulldozer);

/* ---------- Médico de campo ---------- */
SANITARIOS.push({ ampara: esRE, es: o => claveRE(o) === 'medico' });

/* ---------- Interferir sistemas ---------- */
const empezo = op => !op.reaccion && ((op.used || []).length > 0 || op.ap < op.apl);
// ¿Tiene que esperar? Solo si aún no empezó su activación y queda otro de los suyos apostado, en la mesa y sin ficha
export const interferidoEspera = op => !!op && !!op.interferidoRE && op.ready && !empezo(op) && OPS.some(o => o !== op && o.team === op.team && enMesa(o) && o.ready && !o.interferidoRE);
export const quitaInterferencia = op => !!op.interferidoRE && op.ready && empezo(op);

/* ---------- acciones de misión y de recoger ---------- */
const DE_MARCADOR = ['misionRecoger', 'misionDejar'], esDeMision = id => !!(UNICAS[id] && UNICAS[id].mision) && !DE_MARCADOR.includes(id);
paExtraUnica.push((op, id) => {
  if (!UNICAS[id] || !UNICAS[id].mision) return 0;
  let n = 0;
  if (id !== 'misionDejar' && puestos('vayrRE').some(m => cercaDe(op, m))) n += 1;                                         // Granada especial VÂYR-3: a cualquiera
  if (id === 'misionRecoger' && esRE(op) && equipoRE(op.team, 'herramientasRE')) n -= 1;                                   // Herramientas de excavación
  if (claveRE(op) === 'sherpa' && esDeMision(id) && enSuActivacion(op) && !(op.used || []).some(u => u.startsWith('unica:') && esDeMision(u.slice(6)))) n -= 1;   // ¡Yo me encargo!
  return n;
});
hurtaRecoger.push(op => esRE(op) && equipoRE(op.team, 'herramientasRE'));
// La necesidad mantiene: 1 LPA más en el total del marcador elegido, si alguno de los suyos lo disputa
ajusteAplTotal.push((s, quienes, m) => {
  const t = tray && activoRE(s, A.necesidad) ? (tray.necesidadRE || [])[s] : null;
  return t && t.tp === tray.tp && m && quienes.some(esRE) && t.id === (m.tipo ? 'carga:' : 'obj:') + m.id ? 1 : 0;
});

/* ---------- Anclajes ---------- */
anclajes.push(op => {
  if (!esRE(op) || !enSuActivacion(op) || !equipoRE(op.team, 'anclajesRE')) return null;
  const ya = op.anclajeRE && op.anclajeRE.act === act(op) ? op.anclajeRE.modo : null;
  return ya ? [ya] : ['sube', 'baja'];
});

/* ---------- Mandato de Reclamación ---------- */
export const puedeMandato = s => juegaRE(s) && equipoRE(s, 'mandatoRE') && !(tray.mandatoRE || [])[s] && disputados(s) >= MIN_MANDATO;

/* ---------- Haz ---------- */
export const esHaz = w => !!w && (w.rules || []).includes('Beam*');
const tapado = (a, o) => !!G && gridWalk(a.x, a.y, o.x, o.y, k => (G.cls[k] === C_WALL || G.cls[k] === C_HEAVY) && G.zq[k] / 2 > Math.max(a.z || 0, o.z || 0) + 0.02);
// Las líneas que puede elegir: cada una, los agentes que quedan detrás del blanco (amigos también). Sin las que son peores que otra: las que alcanzan
// a menos enemigos y a los mismos amigos o más
export function lineasHaz(a, b) {
  const d0 = dist(a.x, a.y, b.x, b.y), R = opR(b), giro = Math.atan2(b.y - a.y, b.x - a.x), abre = d0 > R ? Math.asin(Math.min(1, R / d0)) : Math.PI / 2;
  const detras = OPS.filter(o => enMesa(o) && o.id !== a.id && o.id !== b.id && dist(a.x, a.y, o.x, o.y) > d0 && !tapado(a, o));
  const vistas = new Map();
  for (let k = -20; k <= 20; k++) {
    const g = giro + abre * 0.99 * k / 20, c = Math.cos(g), s = Math.sin(g);
    const l = detras.filter(o => Math.abs((o.x - a.x) * s - (o.y - a.y) * c) <= opR(o) + 1e-9 && (o.x - a.x) * c + (o.y - a.y) * s > 0);
    vistas.set(l.map(o => o.id).join(), l);
  }
  const malos = l => l.filter(o => o.team !== a.team), mios = l => l.filter(o => o.team === a.team), dentro = (x, y) => x.every(o => y.includes(o));
  const todas = [...vistas.values()];
  return todas.filter(l => !todas.some(q => q !== l && dentro(malos(l), malos(q)) && dentro(mios(q), mios(l)) && (malos(q).length > malos(l).length || mios(q).length < mios(l).length)));
}

/* ---------- Cuchillos de plasma ---------- */
// Se reparten al empezar (también al rehacer la mesa): antes que los Puños, que son peores; a los demás, al final
let enganchado = false;
export function engancharCuchillos() {      // después de las opciones de arma, que rehacen la lista (src/data/teams/index.js)
  if (enganchado) return;
  enganchado = true;
  ajustesAgente.push(op => { if (tray) repartirCuchillos([op], tray.equipoFaccion); });
}
export function repartirCuchillos(ops, faccion) {
  const k = 're.cuchillo';
  for (const o of ops) {
    if (!esRE(o) || claveRE(o) === 'medico' || !((faccion || [])[o.team] || []).includes('cuchillosRE') || o.weapons.includes(k)) continue;
    const i = o.weapons.findIndex(w => w === 're.punos');
    o.weapons = i >= 0 ? [...o.weapons.slice(0, i), k, ...o.weapons.slice(i)] : [...o.weapons, k];
  }
}
