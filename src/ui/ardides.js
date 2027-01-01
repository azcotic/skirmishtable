/**
 * Efectos de los ardides de estrategia (con nuestras palabras; los nombres, en src/i18n/nombres.js
 * y las descripciones, en src/i18n/es.js, T.ardidDesc). Un ardid usado en la fase de estrategia
 * vale todo ese punto de inflexión (tray.ardides[bando]).
 *
 * Aquelarre Disforme:
 * - Protección etérea: si disparan a uno de sus agentes, Penetración 1 pasa a Penetración en críticos 1.
 * - Hermandad de hechiceros: armas PSÍQUICAS de sus Hechiceros con Equilibrada; Incesante si hay
 *   otro Hechicero amigo a 9″ o menos.
 * - Rebaño salvaje: armas de combate de sus Tzaangor con Certera 1; también Severa si un amigo lo
 *   asiste (está en la zona de control del enemigo) o combate a 6″ o menos de un Hechicero que lo ve.
 * - El destino es mi arma: tira 2D6 y los guarda; en el tiroteo, uno puede reemplazar un dado de
 *   ataque de una secuencia (tuyo o del rival), uno por secuencia. Si sumaban menos de 9, al usar
 *   uno se descarta el otro. Los que queden se descartan al final del punto de inflexión.
 *
 * Ángeles de la Muerte:
 * - Doctrina de combate: se elige una doctrina (tray.doctrina[bando]); sus armas tienen Equilibrada
 *   al disparar a más de 6″ (devastadora), a 6″ o menos (táctica) o al combatir (asalto).
 * - Y no conocerán el miedo: sus agentes lesionados no empeoran Impactar ni Movimiento.
 * - Indomitus: si les disparan y sacan dos fallos o más en defensa, uno pasa a éxito normal.
 * - Tácticas flexibles: cambia la táctica de capítulo secundaria hasta el final del punto de inflexión (tray.flex).
 *
 * Los tres primeros del Aquelarre cambian el arma con la que se tira (ajustesArma, src/engine/dice.js): los dos
 * navegadores de una partida en línea los aplican igual. El destino pide una decisión a mitad de
 * tirada: solo fuera de línea, como la Repetición de mando.
 */
import { asistentes, sinAsistirContra } from '../game/asistencias.js';
import { CTRL, WPN } from '../config.js';
import { T } from '../i18n/es.js';
import { elegirOpcion } from './tirada.js';
import { UNICAS, unicasDe } from '../game/unicas.js';
import { ajustesArma, ajustesDefensa, bloquear, bonoCarga, bonoCorrer, recontar, critDesde, d6, ignoraLesion, ignoraSaturacion, isInjured, reduceCritico, reduceMove, reduceNormal, reglasOp } from '../engine/dice.js';
import { ignoraAturdir } from '../engine/efectos.js';
import { ajustesCoste, buscadoraAplica, cargarTrabado, enZonaDeControl } from '../game/acciones.js';
import { registrarDisparador } from '../game/disparadores.js';
import { comandoPorId, esArmaBolter, opcionesDe } from '../data/teams/index.js';
import { KINDS, OPS, ajustarAgente } from '../engine/world.js';
import { opGap } from '../engine/geometry.js';
import { saleCargando } from '../engine/movement.js';
import { sightAnalysis } from '../engine/sight.js';
import { camuflaje, judgeShot, ofuscado } from '../engine/shots.js';
import { conectarLogPlan, conectarPlan } from './saurios-plan.js';
import './saurios-combate.js';   // Saurios de Lustria: semilla de renacimiento, mordisco, barrido, guardián, escurridizos...

export const ARDID = {
  proteccion: 'Protección etérea',
  destino: 'El destino es mi arma',
  hermandad: 'Hermandad de hechiceros',
  rebano: 'Rebaño salvaje',
  doctrina: 'Doctrina de combate',
  miedo: 'Y no conocerán el miedo',
  flexibles: 'Tácticas flexibles',
  indomitus: 'Indomitus',
  emboscada: 'Emboscada en la jungla',
  furia: 'Furia predadora',
  colmillo: 'Colmillo en la brecha',
  espacio: 'Señor del Espacio y el Tiempo',
  sombras: 'Marea de Sombras',
  unidad: 'Marea de Unidad',
  celeridad: 'Marea de Celeridad',
  escalada: 'Marea de Escalada',
};
export const DOCTRINAS = ['devastadora', 'tactica', 'asalto'];

// el marcador (panels.js lo presta al cargar: así no hay ciclo de módulos)
let tray = null;
export const conectarArdides = t => { tray = t; conectarPlan(t); };
// el registro de la partida (panels.js lo presta, igual que el marcador)
let registro = () => {};
export const conectarRegistro = f => { registro = f; conectarLogPlan(f); };
const logLineAr = t => registro(t);

const activo = (s, nombre) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(nombre));
const perfil = op => (op && KINDS[op.kind]) || {};
const aquelarre = op => perfil(op).comando === '3348897103';
const angeles = op => perfil(op).comando === '2272196183';
const caballeros = op => perfil(op).comando === '2591533422';
// Fisiología transhumana y el Sello de pureza: los comparten Ángeles de la Muerte y Caballeros Grises
const imperiales = op => angeles(op) || caballeros(op);
const es = (op, palabra) => (perfil(op).palabras || []).includes(palabra);
const amigos = op => OPS.filter(o => o.alive && o.deployed !== false && o.team === op.team && o.id !== op.id);
const tiene = (w, r) => w.rules.some(x => x === r || x.startsWith(r.replace(/ \d+$/, '') + ' '));

// El arma de `a` contra `b`, cambiada por los ardides activos (modo: "disparo" o "combate")
// Especialistas en asedios: nadie asiste en un combate contra él
sinAsistirContra.push(b => tacticasDe(b).includes('asedios'));
ajustesArma.push((w, a, b, modo) => {
  if (modo === 'contraataque') modo = 'combate';   // el defensor de un combate (solo lo distinguen las reglas de equipo)
  if (!tray || !w) return w;
  let x = null;
  const copia = () => x || (x = { ...w, rules: [...w.rules] });
  const anadir = r => { if (!tiene(x || w, r)) copia().rules.push(r); };
  if (modo === 'disparo' && b && aquelarre(b) && activo(b.team, ARDID.proteccion) && w.rules.includes('Piercing 1')) {
    const c = copia(); c.rules[c.rules.indexOf('Piercing 1')] = 'Piercing Crits 1';
  }
  if (a && aquelarre(a) && es(a, 'hechicero') && activo(a.team, ARDID.hermandad) && w.rules.includes('PSYCHIC')) {
    const otro = amigos(a).some(o => es(o, 'hechicero') && opGap(o, a) <= 9 + 1e-9);
    anadir(otro ? 'Ceaseless' : 'Balanced');
  }
  if (a && angeles(a) && tacticasDe(a).length) {   // tácticas de capítulo que cambian el arma
    const t = tacticasDe(a);
    if (modo === 'combate' && w.type === 'M' && t.includes('agresivos')) anadir('Rending');
    if (modo === 'disparo' && w.type === 'R') {
      if (t.includes('asedios')) anadir('Saturate');
      const movio = (a.used || []).some(u => u === 'reposition' || u === 'charge' || u === 'fallBack');
      if (t.includes('tiradores') && !movio && esArmaBolter(w)) { anadir('Accurate 1'); anadir('Severe'); }
    }
  }
  if (a && angeles(a) && activo(a.team, ARDID.doctrina)) {
    const d = doctrina(a.team), lejos = b && opGap(a, b) > 6 + 1e-9;
    if ((modo === 'disparo' && b && (d === 'devastadora' ? lejos : d === 'tactica' ? !lejos : false))
      || (modo === 'combate' && d === 'asalto')) anadir('Balanced');
  }
  if (modo === 'combate' && a && aquelarre(a) && es(a, 'tzaangor') && activo(a.team, ARDID.rebano) && w.type === 'M') {
    anadir('Accurate 1');
    const asistido = b && asistentes(a, b).length > 0;
    const hechicero = amigos(a).some(o => es(o, 'hechicero') && opGap(o, a) <= 6 + 1e-9
      && sightAnalysis({ x: o.x, y: o.y, z: o.z || 0, team: o.team, op: o }, a).visible);
    if (asistido || hechicero) anadir('Severe');
  }
  return x || w;
});

/* ---------- Tácticas de capítulo (regla de facción de los Ángeles de la Muerte) ----------
 * tray.tacticas[bando] = [primaria, secundaria]; el ardid Tácticas flexibles cambia la secundaria
 * hasta el final del punto de inflexión (tray.flex[bando]). Los Sargentos suman la suya (Veterano
 * del Capítulo) y el Francotirador Eliminador siempre tiene Sigilosos (Capa de camuflaje). Los
 * efectos de la misma táctica no se acumulan.
 * 1 Agresivos: armas de combate con Desgarradora. 2 Duelistas: un éxito normal bloquea un crítico
 * sin resolver. 3 Resueltos: ignora los cambios de LPA y la Choque del rival. 4 Sigilosos: contra sus disparos, una
 * salvación por cobertura más o una guardada como crítico. 5 Móviles: Retroceder por 1 PA menos y
 * Cargar estando en zona de control, saliendo de ella. 6 Robustos: 5+ en defensa son críticos. 7 Tiradores
 * certeros: sin Cargar, Reposicionarse ni Retroceder, sus armas bólter tienen Certera 1 y Severa.
 * 8 Especialistas en asedios: armas a distancia con Saturación; los enemigos no pueden asistir contra
 * él (src/game/asistencias.js). */
export function tacticasDeBando(s) {
  const t = tray && tray.tacticas && tray.tacticas[s];
  if (!t) return [];
  const sec = (tray.flex && tray.flex[s]) || t[1];
  return [t[0], sec].filter(Boolean);
}
export function tacticasDe(op) {
  if (!angeles(op)) return [];
  const v = opcionesDe(op).map(o => o.tactica).filter(Boolean);
  const f = perfil(op).clave === 'francotirador' ? ['sigilosos'] : [];
  return [...new Set([...tacticasDeBando(op.team), ...v, ...f])];
}
const tiene_ = (op, t) => tacticasDe(op).includes(t);
// Sigilosos: ¿el defensor tiene que elegir al recibir este disparo? (hay cobertura que guardar)
// Devuelve los ids de sus opciones ('extra', 'critico' y, si la tiene por dos vías, 'ambas') o [].
export const mejorCobertura = [];      // otras reglas con el mismo efecto, sin sumarse a la cobertura alta (Pícaro de la Bandaestirpe Acechante): (blanco) => true
const picaro = (b, what) => !!b && mejorCobertura.some(f => f(b)) && !(what && what.alto);
export function opcionesSigilosos(b, w, what) {
  if (picaro(b, what) && w && w.type === 'R' && what && what.cover) return ['extra', 'critico'];
  if (!b || !angeles(b) || !w || w.type !== 'R' || !what || !what.cover || !tiene_(b, 'sigilosos')) return [];
  if (w.rules.some(r => r === 'Saturate') && !ignoraSaturacion.some(f => f(b))) return [];
  const doble = perfil(b).clave === 'francotirador' && tacticasDeBando(b.team).includes('sigilosos');
  return doble ? ['extra', 'critico', 'ambas'] : ['extra', 'critico'];
}
export const elegirTacticas = (s, p, sec) => { tray.tacticas = tray.tacticas || [null, null]; tray.tacticas[s] = [p, sec]; };
export function elegirFlexible(s, t) { tray.flex = tray.flex || [null, null]; tray.flex[s] = t; }

// Habilidades con ventana (datos del agente: habilidades). Las de "usos: batalla" se gastan una vez
// (op.habUsadas). habilidadDisponible: la de ese momento que aún puede usar, o null.
export const habilidadesDe = op => (perfil(op).habilidades || []);
export const habilidadDisponible = (op, cuando) =>
  habilidadesDe(op).find(h => h.cuando === cuando && !(h.usos === 'batalla' && (op.habUsadas || []).includes(h.id))) || null;
export function gastarHabilidad(op, id) {
  if (!(op.habUsadas || []).includes(id)) op.habUsadas = [...(op.habUsadas || []), id];
}
reglasOp.push(op => {
  if (!angeles(op)) return null;
  return { duelista: tiene_(op, 'duelistas'), sinChoque: tiene_(op, 'resueltos'), aura: !!habilidadDisponible(op, 'danoNormal') };
});
ignoraAturdir.push(op => tiene_(op, 'resueltos'));
ignoraSaturacion.push(op => angeles(op) && perfil(op).clave === 'francotirador');   // Capa de camuflaje
ajustesCoste.push((op, accion) => accion === 'fallBack' && tiene_(op, 'moviles') ? 1 : undefined);
cargarTrabado.push(op => tiene_(op, 'moviles'));
saleCargando.push(op => tiene_(op, 'moviles'));
ajustesDefensa.push((dfn, b, w, ctx) => {
  const pic = picaro(b, ctx && ctx.what);
  if (!b || (!angeles(b) && !pic) || !w || w.type !== 'R') return null;
  let { crit, norm } = dfn;
  const notas = [];
  if (tiene_(b, 'robustos')) {      // Robustos: 5+ son críticos
    const cincos = (dfn.dice || []).filter(v => v === 5 && v >= b.save).length;
    const sube = (dfn.dice || []).filter(v => v === 5).length;
    crit += sube; norm -= cincos; notas.push('robustos');
  }
  if (dfn.cover && (pic || tiene_(b, 'sigilosos'))) {   // Sigilosos: la mejor de sus opciones
    const ambas = perfil(b).clave === 'francotirador' && tacticasDeBando(b.team).includes('sigilosos');
    const dano = (n, c) => bloquear(ctx.aN, ctx.aC, n, c, w.dmgN, w.dmgC).dmg;
    const todas = { extra: [norm + 1, crit], critico: [norm - 1, crit + 1], ambas: [norm, crit + 1] };
    const ids = ambas ? ['extra', 'critico', 'ambas'] : ['extra', 'critico'];
    const elegida = ctx.what && ctx.what.sigilo;
    // la que eligió el jugador (partida fuera de línea); si no, la que menos daño deja pasar
    const id = ids.includes(elegida) ? elegida : ids.sort((x, y) => dano(...todas[x]) - dano(...todas[y]))[0];
    [norm, crit] = todas[id]; notas.push(pic ? 'picaro' : 'sigilosos');
  }
  return notas.length ? { norm, crit, nota: notas.join('+') } : null;
});

// Doctrina de combate: la elegida por el bando (devastadora por defecto)
export const doctrina = s => (tray && tray.doctrina && tray.doctrina[s]) || 'devastadora';
export function elegirDoctrina(s, d) { tray.doctrina = tray.doctrina || [null, null]; tray.doctrina[s] = d; }

// Guerra según las doctrinas (Sargentos): cada uno, una vez por batalla, usa Doctrina de combate gratis
// con su doctrina (Asalto y Táctica el Sargento Intercesor de Asalto; Devastadora y Táctica el
// Sargento Intercesor). Se devuelve el PM al elegirla; d = null deshace el descuento de este PI.
const GUERRA = { sargentoAsalto: ['asalto', 'tactica'], sargentoIntercesor: ['devastadora', 'tactica'] };
export function guerraDoctrinas(s, d) {
  tray.guerra = tray.guerra || [[], []]; tray.guerraPI = tray.guerraPI || [null, null];
  const prev = tray.guerraPI[s];
  if (prev) { tray.cp[s] -= 1; tray.guerra[s] = tray.guerra[s].filter(k => k !== prev); tray.guerraPI[s] = null; }
  if (!d) return false;
  const quien = OPS.find(o => o.alive && o.deployed !== false && o.team === s && angeles(o)
    && (GUERRA[perfil(o).clave] || []).includes(d) && !tray.guerra[s].includes(o.id + ':' + d));
  if (!quien) return false;
  const k = quien.id + ':' + d;
  tray.guerra[s].push(k); tray.guerraPI[s] = k; tray.cp[s] += 1;
  return true;
}

/* ---------- Ardides de tiroteo con ventana (src/game/disparadores.js) ----------
 * Todo es polvo (Aquelarre): cuando un dado de ataque normal va a hacer daño a un MARINE RÚBRICA
 * amigo, ese dado hace 1 menos. ctx = { b: defensor, w: arma, normales: dados normales que pasan }. */
registrarDisparador({
  id: 'todoPolvo', ardid: 'Todo es polvo', momento: 'recibirDano',
  quien: ctx => ctx.b.team,
  condicion: ctx => aquelarre(ctx.b) && es(ctx.b, 'rubrica') && ctx.normales > 0 && ctx.w.dmgN > 0,
  efecto: ctx => { ctx.r.dmg = Math.max(0, ctx.r.dmg - 1); ctx.r.notes.push('todoPolvo'); },
});

// Y no conocerán el miedo
ignoraLesion.push(op => angeles(op) && activo(op.team, ARDID.miedo));

// Indomitus: dos fallos o más en la defensa -> uno pasa a éxito normal
ajustesDefensa.push((dfn, b, w) => {
  if (!b || !angeles(b) || !activo(b.team, ARDID.indomitus) || !w || w.type !== 'R') return null;
  const fallos = (dfn.dice || []).filter(v => v !== 6 && (v === 1 || v < b.save)).length;
  return fallos >= 2 ? { norm: dfn.norm + 1, nota: 'indomitus' } : null;
});

/* ---------- El destino es mi arma ---------- */
// tray.destino[bando] = { dados: [d, d], bajo: suman menos de 9 } o null
export function guardarDestino(s, die) {
  tray.destino = tray.destino || [null, null];
  const dados = [die(), die()];
  tray.destino[s] = { dados, bajo: dados[0] + dados[1] < 9 };
  return dados;
}
export function quitarDestino(s) { if (tray && tray.destino) tray.destino[s] = null; }
export const dadosGuardados = s => (tray && tray.destino && tray.destino[s] && tray.destino[s].dados) || [];
// Usa el dado guardado número g del bando s; si sumaban menos de 9, se descarta el otro
export function gastarDestino(s, g) {
  const d = tray.destino[s], v = d.dados[g];
  d.dados.splice(g, 1);
  if (d.bajo) d.dados = [];
  if (!d.dados.length) tray.destino[s] = null;
  return v;
}

/* ---------- Ardides de tiroteo del Aquelarre Disforme ---------- */
const hechicero = op => aquelarre(op) && es(op, 'hechicero');
export const ven = (a, b) => sightAnalysis({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a }, b).visible;
const psiquicas = o => (o.weapons || []).filter(k => WPN[k] && WPN[k].type === 'R' && WPN[k].rules.includes('PSYCHIC'));

// Plan caprichoso: al terminar la activación de un Hechicero, acción libre de Correr o cambio de orden.
// La activación sigue abierta si da la acción (ctx.seguir); gratisCorrer lo leen puede() e input.js.
registrarDisparador({
  id: 'plan', ardid: 'Plan caprichoso', momento: 'finActivacion',
  quien: ctx => ctx.op.team,
  condicion: ctx => hechicero(ctx.op) && ctx.op.alive,
  efecto: async ctx => {
    const P = T.ardidesAD.plan, op = ctx.op;
    const id = await elegirOpcion({ titulo: P.titulo, quien: op.name, texto: P.texto(op.name), porDefecto: 'orden', opciones: [
      { id: 'correr', etiqueta: P.correr, detalle: P.correrDet }, { id: 'orden', etiqueta: P.orden, detalle: P.ordenDet }] });
    if (id === 'correr') { op.gratisCorrer = true; ctx.seguir = true; registro(P.logCorrer(op.name)); }
    else { op.order = op.order === 'conceal' ? 'engage' : 'conceal'; registro(P.logOrden(op.name)); }
  },
});

// Bombardeo astral con un arma que ya tiene Buscadora (Ligero): en cada disparo vale una de las dos. Buscadora solo si hace falta
// para que el blanco sea válido; si no, Devastadora 1, que siempre conviene más.
ajustesArma.push((w, a, b, modo) => {
  if (!w || modo !== 'disparo' || !b || !aquelarre(a) || !tiene(w, 'PSYCHIC') || !w.rules.includes('Seek Light') || !w.rules.includes('Devastating 1')) return w;
  const quita = buscadoraAplica(w, judgeShot({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a }, b)) ? 'Devastating 1' : 'Seek Light';
  return { ...w, rules: w.rules.filter(r => r !== quita) };
});

// Cábala psíquica: al activarse un Hechicero, toma prestada un arma psíquica a distancia de otro
// Hechicero a 9″ o menos y visible, hasta el final de su activación. Ese otro no puede usarla en
// todo el punto de inflexión, ni se puede elegir un arma que ya usó en él.
const libre = (o, clave) => !(o.psiPI || []).includes(clave) && !(o.vetadas || []).includes(clave);
const opcionesCabala = op => amigos(op).filter(o => hechicero(o) && opGap(o, op) <= 9 + 1e-9 && ven(op, o))
  .flatMap(o => [...psiquicas(o).filter(k => libre(o, k)).map(k => ({ o, k })),
    ...(KINDS[o.kind].unicas || []).filter(u => UNICAS[u] && !UNICAS[u].pendiente && libre(o, 'u:' + u)).map(u => ({ o, u }))]);
registrarDisparador({
  id: 'cabala', ardid: 'Cábala psíquica', momento: 'inicioActivacion',
  quien: ctx => ctx.op.team,
  condicion: ctx => hechicero(ctx.op) && opcionesCabala(ctx.op).length > 0,
  efecto: async ctx => {
    const C = T.ardidesAD.cabala, op = ctx.op, ops = opcionesCabala(op);
    const id = await elegirOpcion({ titulo: C.titulo, quien: op.name, texto: C.texto(op.name), porDefecto: null,
      opciones: ops.map(({ o, k, u }) => u
        ? ({ id: o.id + '|u:' + u, etiqueta: `${o.name} · ${T.unicas[u].nombre}`, detalle: T.unicas.acc })
        : ({ id: o.id + '|' + k, etiqueta: `${o.name} · ${WPN[k].name}`, detalle: `${WPN[k].atk}A ${WPN[k].hit}+ ${WPN[k].dmgN}/${WPN[k].dmgC}` })) });
    const e = ops.find(({ o, k, u }) => o.id + '|' + (u ? 'u:' + u : k) === id);
    if (!e) return;
    if (e.u) {
      op.unicasPrestadas = [...(op.unicasPrestadas || []), e.u];
      e.o.vetadas = [...(e.o.vetadas || []), 'u:' + e.u];
      registro(C.log(op.name, e.o.name, T.unicas[e.u].nombre));
      return;
    }
    if (!op.weapons.includes(e.k)) { op.weapons = [...op.weapons, e.k]; op.prestadas = [...(op.prestadas || []), e.k]; }
    e.o.vetadas = [...(e.o.vetadas || []), e.k];
    registro(C.log(op.name, e.o.name, WPN[e.k].name));
  },
});
// al terminar la activación, el arma prestada vuelve (el otro agente sigue sin poder usarla)
export function quitarPrestadas(op) {
  delete op.unicasPrestadas;
  if (!op.prestadas || !op.prestadas.length) return;
  op.weapons = op.weapons.filter(k => !op.prestadas.includes(k));
  if (!op.weapons.includes(op.weapon)) op.weapon = op.weapons[0];
  delete op.prestadas;
}

// Rebaño mutante: al activar un Tzaangor, otro Tzaangor apostado a 2″ o menos y visible se activa a
// la vez (comparten `grupo`; src/ui/turno.js deja actuar a los dos).
const opcionesRebano = op => amigos(op).filter(o => aquelarre(o) && es(o, 'tzaangor') && o.ready && !o.grupo
  && !(o.used && o.used.length) && opGap(o, op) <= 2 + 1e-9 && ven(op, o));
registrarDisparador({
  id: 'rebano', ardid: 'Rebaño mutante', momento: 'inicioActivacion',
  quien: ctx => ctx.op.team,
  condicion: ctx => aquelarre(ctx.op) && es(ctx.op, 'tzaangor') && !ctx.op.grupo && opcionesRebano(ctx.op).length > 0,
  efecto: async ctx => {
    const R = T.ardidesAD.rebano, op = ctx.op, ops = opcionesRebano(op);
    const id = await elegirOpcion({ titulo: R.titulo, quien: op.name, texto: R.texto(op.name), porDefecto: null,
      opciones: ops.map(o => ({ id: o.id, etiqueta: o.name })) });
    const otro = ops.find(o => o.id === id);
    if (!otro) return;
    op.grupo = otro.grupo = `r${tray.tp}-${op.id}`;
    registro(R.log(op.name, otro.name));
  },
});

/* ---------- Equipo de facción del Aquelarre Disforme ----------
 * tray.equipoFaccion[bando] = ids elegidos al armar el comando: 'balas', 'faucesdaemonicas', 'tunicas'
 * ('pergaminos' queda pendiente: depende de los Dones de Tzeentch).
 * Balas hechizadas: bólteres infierno, pistolas bólter infierno y pistolas automáticas, Devastadora 1.
 * Armas faucesdaemónicas: armas de combate de los Marines Rúbrica, +1 Ataque; al contraatacar, Certera 1.
 * Túnicas arcanas: una vez por PI y agente, un dado de ataque que va a hacer daño crítico a un
 * Hechicero hace daño normal. Vale en disparos y en combate (panels.js ofrece la ventana con cada
 * golpe crítico; supuesto: mismo efecto que en disparos, también al contraatacar). */
const equipo = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
const BALAS = ['Bólter infierno', 'Pistola bólter infierno', 'Pistola automática'];
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a || !aquelarre(a)) return w;
  if (modo === 'disparo' && w.type === 'R' && BALAS.includes(w.name) && equipo(a.team, 'balas') && !tiene(w, 'Devastating'))
    return { ...w, rules: [...w.rules, 'Devastating 1'] };
  if ((modo === 'combate' || modo === 'contraataque') && w.type === 'M' && es(a, 'rubrica') && equipo(a.team, 'faucesdaemonicas')) {
    const x = { ...w, rules: [...w.rules], atk: w.atk + 1 };
    if (modo === 'contraataque' && !tiene(x, 'Accurate')) x.rules.push('Accurate 1');
    return x;
  }
  return w;
});
registrarDisparador({
  id: 'tunicas', ardid: 'Túnicas arcanas', momento: 'recibirDano', gratis: true,
  quien: ctx => ctx.b.team,
  condicion: ctx => hechicero(ctx.b) && equipo(ctx.b.team, 'tunicas') && ctx.b.tunicaTP !== tray.tp && (ctx.criticos || 0) > 0 && ctx.w.dmgC > ctx.w.dmgN,
  efecto: ctx => {
    ctx.b.tunicaTP = tray.tp;
    ctx.r.dmg = Math.max(0, ctx.r.dmg - (ctx.w.dmgC - ctx.w.dmgN)); ctx.r.notes.push('tunicas');
    registro(T.ardidesAD.tunicas.log(ctx.b.name));
  },
});

/* ---------- Habilidades de ficha del Aquelarre Disforme ----------
 * Autómata hechizado (Marines Rúbrica): al activarse, su LPA baja 1 hasta el final de la activación,
 * salvo que haya un Hechicero amigo a 9″ o menos (panels.js, iniciarActivacion).
 * Lento y decidido (Combatiente Rúbrica): al disparar sin haber Cargado ni Reposicionado en la
 * activación, o al reaccionar, sus armas a distancia tienen Incesante.
 * Estandarte del rebaño (Portaicono Tzaangor): un dado de ataque normal de 3 o más contra un
 * Tzaangor amigo a 3″ o menos de él y visible para él hace 1 menos. */
export const automataSinHechicero = op => aquelarre(op) && es(op, 'rubrica')
  && !amigos(op).some(o => hechicero(o) && opGap(o, op) <= 9 + 1e-9);
ajustesArma.push((w, a, b, modo) => {
  if (modo !== 'disparo' || !w || w.type !== 'R' || !a || !aquelarre(a) || perfil(a).clave !== 'combatienteRubrica') return w;
  const movio = (a.used || []).some(u => u === 'reposition' || u === 'charge');
  if ((movio && !a.reaccion) || tiene(w, 'Ceaseless')) return w;
  return { ...w, rules: [...w.rules, 'Ceaseless'] };
});
reduceNormal.push(b => !!b && aquelarre(b) && es(b, 'tzaangor')
  && amigos(b).some(o => aquelarre(o) && perfil(o).clave === 'portaiconoTzaangor' && opGap(o, b) <= 3 + 1e-9 && ven(o, b)) ? 1 : 0);

/* ---------- Ardides de tiroteo de los Ángeles de la Muerte ----------
 * Ajustar doctrina: durante la activación de un Ángel (al empezar o al terminar), si usaste Doctrina de
 *   combate este punto de inflexión, cambias la doctrina elegida.
 * Fisiología transhumana: al disparar a un Ángel amigo, tras tirar la defensa, un éxito normal se guarda
 *   como crítico (ctx.what.fisiologia; lo lee el ajuste de defensa de abajo).
 * Asalto de choque: al combatir un Ángel que Cargó en esta activación, su arma tiene Choque y su primer
 *   golpe de la secuencia hace 1 más (hasta 7).
 * Ira de venganza: al reaccionar un Ángel, una acción de 1 PA más, gratis y distinta (con Relicarios del
 *   capítulo y orden de trabarse, cuesta 0 PM).
 * Equipo de facción (tray.equipoFaccion[bando]): 'sellos', 'relicarios', 'escudos', 'auspex'. */
/* ---------- Líder heroico (Capitán) ----------
 * Una vez por punto de inflexión, una de tres: un ardid de tiroteo usado sobre el propio Capitán no cuesta PM; o, con el Capitán en
 * la zona de aniquilación (en la mesa, en pie) y fuera de la zona de control de los enemigos, Ajustar doctrina no cuesta PM, o se
 * puede usar Doctrina de combate al activar a un Ángel, pagando su PM, si no se usó ya en este punto de inflexión.
 * SUPUESTO: los PM se ahorran solos con el primer ardid que cumpla; la Doctrina se ofrece en una ventana. tray.heroicoTP[bando] = punto de inflexión en que se usó (viaja en línea); tray.heroicoArdid[bando] = cuál. */
const capitanDe = s => OPS.find(o => o.alive && o.deployed !== false && o.team === s && angeles(o) && perfil(o).clave === 'capitan');
export function heroicoDisponible(s) {
  return !!(tray && capitanDe(s)) && !(tray.heroicoTP && tray.heroicoTP[s] === tray.tp);
}
const capitanLibre = s => { const c = capitanDe(s); return !!c && !enZonaDeControl(c, OPS).length; };
// Lo que cuesta un ardid de tiroteo con Líder heroico: gratis si se usa sobre el Capitán (`op`), o si es Ajustar doctrina y está libre
export const costeHeroico = (s, nombre, base, tiroteo, op = null) => base > 0 && tiroteo && heroicoDisponible(s)
  && ((nombre === 'Ajustar doctrina' && capitanLibre(s)) || (!!op && op === capitanDe(s))) ? 0 : base;
export function usarHeroico(s, nombre) {
  tray.heroicoTP = tray.heroicoTP || [null, null]; tray.heroicoArdid = tray.heroicoArdid || [null, null];
  tray.heroicoTP[s] = tray.tp; tray.heroicoArdid[s] = nombre;
  registro(T.ardidesAM.heroico((capitanDe(s) || {}).name || '', nombre));
}
// Devolver el ardid que se pagó con Líder heroico: el Capitán lo recupera
export function devolverHeroico(s, nombre) {
  if (!tray.heroicoTP || tray.heroicoTP[s] !== tray.tp || (tray.heroicoArdid || [])[s] !== nombre) return;
  tray.heroicoTP[s] = null; tray.heroicoArdid[s] = null;
}
// Los ardides de tiroteo con ventana de los Ángeles, con el costo de Líder heroico (sobre: el agente que lo recibe; base: su costo normal)
const conHeroico = (d, sobre, base = () => 1) => {
  const coste = ctx => costeHeroico(d.quien(ctx), d.ardid, base(ctx), true, sobre(ctx));
  return { ...d, coste, efecto: ctx => {
    if (base(ctx) > coste(ctx)) usarHeroico(d.quien(ctx), d.ardid);
    return d.efecto(ctx);
  } };
};

const ADOC = { devastadora: 'Devastadora', tactica: 'Táctica', asalto: 'Asalto' };
for (const momento of ['inicioActivacion', 'finActivacion']) registrarDisparador(conHeroico({
  id: 'ajustar-' + momento, ardid: 'Ajustar doctrina', momento,
  quien: ctx => ctx.op.team,
  condicion: ctx => angeles(ctx.op) && ctx.op.alive && activo(ctx.op.team, ARDID.doctrina),
  efecto: async ctx => {
    const A = T.ardidesAM.ajustar, s = ctx.op.team;
    const id = await elegirOpcion({ titulo: A.titulo, quien: ctx.op.name, texto: A.texto(ADOC[doctrina(s)]), porDefecto: null,
      opciones: DOCTRINAS.filter(d => d !== doctrina(s)).map(d => ({ id: d, etiqueta: ADOC[d] })) });
    if (!id) return;
    elegirDoctrina(s, id);
    registro(A.log(ctx.op.name, ADOC[id]));
  },
}, ctx => ctx.op));
// Líder heroico: Doctrina de combate al activar a un Ángel (cuesta su PM), si no se usó en la fase de estrategia
registrarDisparador({
  id: 'heroicoDoctrina', ardid: ARDID.doctrina, momento: 'inicioActivacion',
  quien: ctx => ctx.op.team,
  condicion: ctx => angeles(ctx.op) && ctx.op.alive && heroicoDisponible(ctx.op.team) && capitanLibre(ctx.op.team) && !activo(ctx.op.team, ARDID.doctrina),
  efecto: async ctx => {
    const s = ctx.op.team, H = T.ardidesAM, cap = (capitanDe(s) || {}).name || '';
    const id = await elegirOpcion({ titulo: ARDID.doctrina, quien: cap, texto: H.heroicoDoctrinaTexto, porDefecto: 'devastadora',
      opciones: DOCTRINAS.map(d => ({ id: d, etiqueta: ADOC[d] })) });
    const d = DOCTRINAS.includes(id) ? id : 'devastadora';
    tray.ardides = tray.ardides || [[], []]; tray.ardides[s].push(ARDID.doctrina);
    tray.heroicoTP = tray.heroicoTP || [null, null]; tray.heroicoArdid = tray.heroicoArdid || [null, null];
    tray.heroicoTP[s] = tray.tp; tray.heroicoArdid[s] = ARDID.doctrina;
    elegirDoctrina(s, d);
    registro(H.heroicoDoctrina(cap, ADOC[d]));
  },
});
registrarDisparador(conHeroico({
  id: 'fisiologia', ardid: 'Fisiología transhumana', momento: 'trasDefensa',
  quien: ctx => ctx.b.team,
  condicion: ctx => imperiales(ctx.b) && ctx.w.type === 'R' && ctx.r.dfn.norm > 0,
  efecto: ctx => { ctx.what.fisiologia = true; },
}, ctx => ctx.b));
ajustesDefensa.push((dfn, b, w, ctx) => ctx && ctx.what && ctx.what.fisiologia && imperiales(b) && dfn.norm > 0
  ? { norm: dfn.norm - 1, crit: dfn.crit + 1, nota: 'fisiologia' } : null);
registrarDisparador(conHeroico({
  id: 'choque', ardid: 'Asalto de choque', momento: 'combatir',
  quien: ctx => ctx.a.team,
  condicion: ctx => angeles(ctx.a) && (ctx.a.used || []).includes('charge') && !ctx.a.reaccion,
  efecto: ctx => {
    const p = ctx.est.pools[0];
    if (!tiene(p.w, 'Shock')) { p.w = { ...p.w, rules: [...p.w.rules, 'Shock'] }; ctx.est.wa = p.w; }
    p.plus1 = true;
  },
}, ctx => ctx.a));
registrarDisparador(conHeroico({
  id: 'ira', ardid: 'Ira de venganza', momento: 'reaccion',
  quien: ctx => ctx.op.team,
  condicion: ctx => angeles(ctx.op),
  efecto: ctx => { ctx.op.ap += 1; ctx.op.iraTP = tray.tp; registro(T.ardidesAM.ira(ctx.op.name)); },
}, ctx => ctx.op, ctx => equipo(ctx.op.team, 'relicarios') && ctx.op.order === 'engage' ? 0 : 1));

// Sellos de pureza (una vez por PI para el comando): con 2 o más fallos entre los dados de ataque de un
// Ángel o Caballero Gris, descarta uno y guarda otro como éxito normal. Cambia `dice` en el lugar; true si lo usó.
// Otras reglas iguales de otros comandos (Collares de dientes de lobo): (op, equipo(bando, id)) => texto del registro | null
export const sellosExtra = [];
export function aplicarSellos(op, dice, hit, rules) {
  if (!tray || (tray.sellos && tray.sellos[op.team] === tray.tp)) return false;
  const otro = sellosExtra.map(f => f(op, equipo)).find(Boolean);
  if (!otro && !(imperiales(op) && equipo(op.team, 'sellos'))) return false;
  const cd = critDesde(rules), exito = v => v !== 1 && (v >= cd || v >= hit);
  const fallos = dice.map((v, i) => exito(v) ? -1 : i).filter(i => i >= 0);
  if (fallos.length < 2) return false;
  dice[fallos[0]] = hit; dice.splice(fallos[1], 1);
  tray.sellos = tray.sellos || [null, null]; tray.sellos[op.team] = tray.tp;
  registro(otro || T.ardidesAM.sellos(op.name), !!otro, !!otro);
  return true;
}
// Escudos decorativos (una vez por PI): tras tirar el rival sus dados en un combate de un Ángel, sin
// repeticiones aún, sus dados menores que 6 no pueden guardarse como críticos (Letal, Desgarradora, Severa).
registrarDisparador({
  id: 'escudos', ardid: 'Escudos decorativos', momento: 'trasAtaqueCombate', gratis: true,
  quien: ctx => ctx.angel.team,
  condicion: ctx => angeles(ctx.angel) && equipo(ctx.angel.team, 'escudos') && !(tray.escudos && tray.escudos[ctx.angel.team] === tray.tp),
  efecto: ctx => {
    tray.escudos = tray.escudos || [null, null]; tray.escudos[ctx.angel.team] = tray.tp;
    const r = 1 - ctx.k, L = ctx.lados[r];
    const w2 = { ...L[4], rules: L[4].rules.filter(x => !/^Lethal\b|^Rending$|^Severe$/.test(x)) };
    L[4] = w2; ctx.est.pools[r].w = w2; if (r === 0) ctx.est.wa = w2; else ctx.est.wb = w2;
    recontar(L[2], L[3], w2.rules);
    ctx.est.pools[r].crit = L[2].crit; ctx.est.pools[r].norm = L[2].norm + (ctx.est.acc[r] || 0);
    registro(T.ardidesAM.escudos(ctx.angel.name));
  },
});
// Auspex (una vez por PI): al elegir blanco con una acción de Disparar, hasta el final de la activación
// los enemigos a 8″ o menos de ese agente no pueden estar ofuscados.
registrarDisparador({
  id: 'auspex', ardid: 'Auspex', momento: 'elegirBlanco', gratis: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => angeles(ctx.a) && equipo(ctx.a.team, 'auspex') && !(tray.auspex && tray.auspex[ctx.a.team] === tray.tp)
    && !!(ctx.shot && ctx.shot.obscured) && opGap(ctx.a, ctx.b) <= 8 + 1e-9,   // al Combatir no hay disparo
  efecto: ctx => {
    tray.auspex = tray.auspex || [null, null]; tray.auspex[ctx.a.team] = tray.tp;
    ctx.a.auspexTP = tray.tp; ctx.a.auspexAct = ctx.a.activaciones || 0;
    registro(T.ardidesAM.auspex(ctx.a.name));
  },
});
export const auspexVale = (a, b) => !!a && a.auspexTP === (tray && tray.tp) && a.auspexAct === (a.activaciones || 0) && opGap(a, b) <= 8 + 1e-9;

/* ---------- Pergaminos de hechicería (equipo de facción del Aquelarre) ----------
 * Una vez por batalla, al activarse o reaccionar un Hechicero amigo: cambia su Don de Tzeentch por otro
 * que no tenga ningún Hechicero amigo; lo conserva hasta el final de la batalla. tray.pergaminos[bando] = true. */
for (const momento of ['inicioActivacion', 'reaccion']) registrarDisparador({
  id: 'pergaminos-' + momento, ardid: 'Pergaminos de hechicería', momento, gratis: true,
  quien: ctx => ctx.op.team,
  condicion: ctx => hechicero(ctx.op) && ctx.op.alive && equipo(ctx.op.team, 'pergaminos') && !(tray.pergaminos && tray.pergaminos[ctx.op.team])
    && donesLibres(ctx.op).length > 0,
  efecto: async ctx => {
    const P = T.pergaminos, op = ctx.op, libres = donesLibres(op);
    const id = await elegirOpcion({ titulo: P.titulo, quien: op.name, texto: P.texto, porDefecto: null,
      opciones: libres.map(d => ({ id: d.id, etiqueta: d.nombre, detalle: T.faccion.desc[d.id] })) });
    if (!id) return;
    tray.pergaminos = tray.pergaminos || [false, false]; tray.pergaminos[op.team] = true;
    op.opciones = { ...op.opciones, dones: id };
    ajustarAgente(op);
    registro(P.log(op.name, libres.find(d => d.id === id).nombre));
  },
});
// los Dones que puede tomar `op`: distintos del suyo y de los de otros Hechiceros amigos, y con efecto en la app
function donesLibres(op) {
  const el = (KINDS[op.kind] && comandoDe(op) || {}).elecciones || [];
  const dones = (el.find(e => e.id === 'dones') || { opciones: [] }).opciones;
  const tomados = new Set(OPS.filter(o => o.team === op.team && o.alive && o.opciones).map(o => o.opciones.dones));
  return dones.filter(d => !d.pendiente && !tomados.has(d.id));
}
const comandoDe = op => comandoPorId(perfil(op).comando);

/* ---------- Saurios de Lustria (comando casero) ----------
 * Ardides de estrategia (tray.ardides): Emboscada en la jungla (a los Eslizones en cobertura, un dado de
 * defensa más conservado como normal) y Furia predadora (armas de combate de Saurios y Kroxigor que
 * Cargaron: Incesante). Ardides de tiroteo: Colmillo en la brecha (un dado de defensa conservado como
 * crítico, al disparar a un Saurio o Kroxigor) y Señor del Espacio y el Tiempo (al activarse un enemigo
 * visible a 6″ o menos de un Sacerdote, su Movimiento baja 2″ hasta el final del punto de inflexión).
 * Escurridizos aún no tiene efecto. Nunca se conservan más de 2 dados de defensa sin tirar en un disparo
 * (la cobertura da uno; Emboscada y Colmillo no coinciden: son de Eslizones y de Saurios).
 * Equipo de facción (tray.equipoFaccion[bando]): 'puntas' (Letal 5+ una vez por punto de inflexión al
 * disparar un Eslizón con Escupedardos o Jabalinas), 'escudosEstegadon' (Salvación 3+ la primera vez que
 * disparan a cada Saurio, salvo la Guardia), 'plumas' (el líder recupera 1D3 heridas al empezar cada punto
 * de inflexión) e 'idolo' (1 PM más, una vez por batalla). 'tambores': ver src/ui/sacerdotes-sl.js. */
const SL = '3272457903';
const saurios = op => perfil(op).comando === SL;
const esSaurioOKroxigor = op => saurios(op) && (es(op, 'saurio') || es(op, 'kroxigor'));
const PUNTAS = ['Escupedardos', 'Jabalinas'];
const puntasVale = a => !!tray && a.puntasTP === tray.tp && a.puntasAct === (a.activaciones || 0);
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a || !saurios(a)) return w;
  if (modo === 'contraataque') modo = 'combate';
  if (modo === 'combate' && w.type === 'M' && esSaurioOKroxigor(a) && activo(a.team, ARDID.furia)
    && (a.used || []).includes('charge') && !a.reaccion && !tiene(w, 'Ceaseless'))
    return { ...w, rules: [...w.rules, 'Ceaseless'] };
  if (modo === 'disparo' && w.type === 'R' && es(a, 'eslizon') && PUNTAS.includes(w.name) && equipo(a.team, 'puntas')
    && puntasVale(a) && !tiene(w, 'Lethal'))
    return { ...w, rules: [...w.rules, 'Lethal 5+'] };
  return w;
});
// Emboscada en la jungla
ajustesDefensa.push((dfn, b, w) => saurios(b) && es(b, 'eslizon') && w && w.type === 'R' && dfn.cover && activo(b.team, ARDID.emboscada)
  ? { norm: dfn.norm + 1, nota: 'emboscada' } : null);
// Colmillo en la brecha: tras tirar la defensa, un dado más como crítico
registrarDisparador({
  id: 'colmillo', ardid: 'Colmillo en la brecha', momento: 'trasDefensa',
  quien: ctx => ctx.b.team,
  condicion: ctx => esSaurioOKroxigor(ctx.b) && ctx.w.type === 'R',
  efecto: ctx => { ctx.what.colmillo = true; registro(T.ardidesSL.colmillo(ctx.b.name)); },
});
// Escudos de piel de estegadón: la primera vez que disparan a cada Saurio, su Salvación es 3+
registrarDisparador({
  id: 'escudoSaurio', ardid: 'Escudos de piel de estegadón', momento: 'trasDefensa', gratis: true,
  quien: ctx => ctx.b.team,
  condicion: ctx => saurios(ctx.b) && es(ctx.b, 'saurio') && perfil(ctx.b).clave !== 'guardiaSaurio' && equipo(ctx.b.team, 'escudosEstegadon')
    && !ctx.b.escudoUsado && ctx.w.type === 'R' && ctx.b.save > 3,
  efecto: ctx => { ctx.b.escudoUsado = true; ctx.what.escudoSaurio = true; registro(T.ardidesSL.escudoSaurio(ctx.b.name)); },
});
// Protectores abnegados: la Guardia Saurio y un líder a 3″ o menos uno del otro suman 1 a su salvación contra
// disparos de enemigos a 6″ o menos (nunca por encima de 2+)
const protegidos = (b, what) => {
  const at = what && OPS.find(o => o.id === what.by);
  if (!at || opGap(at, b) > 6 + 1e-9) return false;
  const juntos = f => OPS.some(o => o.alive && o.deployed !== false && o.team === b.team && o.id !== b.id && saurios(o) && f(o) && opGap(o, b) <= 3 + 1e-9);
  if (perfil(b).clave === 'guardiaSaurio') return juntos(o => perfil(o).lider);
  return !!perfil(b).lider && juntos(o => perfil(o).clave === 'guardiaSaurio');
};
// Defensa de los Saurios: Escudos de piel de estegadón (Salvación 3+), Protectores abnegados (+1) y Colmillo en la
// brecha (un dado más como crítico). Los dados con un resultado entre la nueva y la vieja Salvación pasan a valer.
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!b || !saurios(b) || !ctx || !ctx.what || !w || w.type !== 'R') return null;
  let { norm, crit } = dfn;
  const notas = [];
  const sube = (ctx.what.escudoSaurio ? 1 : 0) + (protegidos(b, ctx.what) ? 1 : 0), nueva = Math.max(2, b.save - sube);
  if (sube && nueva < b.save) {
    const extra = (dfn.dice || []).filter(v => v >= nueva && v < b.save && v > 1).length;
    if (extra) { norm += extra; notas.push(ctx.what.escudoSaurio ? 'escudoSaurio' : 'protectores'); }
  }
  if (ctx.what.colmillo) { crit += 1; notas.push('colmillo'); }
  return notas.length ? { norm, crit, nota: notas.join('+') } : null;
});
// Puntas de obsidiana (una vez por punto de inflexión para el comando): al elegir blanco con un Eslizón
registrarDisparador({
  id: 'puntas', ardid: 'Puntas de obsidiana', momento: 'elegirBlanco', gratis: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => saurios(ctx.a) && es(ctx.a, 'eslizon') && equipo(ctx.a.team, 'puntas') && !(tray.puntas && tray.puntas[ctx.a.team] === tray.tp)
    && PUNTAS.includes((WPN[ctx.a.weapon] || {}).name),
  efecto: ctx => {
    tray.puntas = tray.puntas || [null, null]; tray.puntas[ctx.a.team] = tray.tp;
    ctx.a.puntasTP = tray.tp; ctx.a.puntasAct = ctx.a.activaciones || 0;
    registro(T.ardidesSL.puntas(ctx.a.name));
  },
});
// Señor del Espacio y el Tiempo: al activarse un enemigo visible a 6″ o menos de un Sacerdote
registrarDisparador({
  id: 'espacio', ardid: 'Señor del Espacio y el Tiempo', momento: 'inicioActivacion',
  quien: ctx => 1 - ctx.op.team,
  condicion: ctx => ctx.op.alive && ctx.op.espacioTP !== tray.tp && OPS.some(o => o.alive && o.deployed !== false && o.team !== ctx.op.team
    && saurios(o) && es(o, 'sacerdote') && opGap(o, ctx.op) <= 6 + 1e-9 && ven(o, ctx.op)),
  efecto: ctx => { ctx.op.espacioTP = tray.tp; registro(T.ardidesSL.espacio(ctx.op.name)); },
});
reduceMove.push(op => tray && op.espacioTP != null && op.espacioTP === tray.tp ? 2 : 0);
// Plumas incandescentes: al empezar cada punto de inflexión (desde el 2.º), el líder recupera 1D3 heridas
export function equipoNuevoPI(die = d6) {
  if (!tray) return;
  for (const s of [0, 1]) {
    if (!equipo(s, 'plumas')) continue;
    const l = OPS.find(o => o.alive && o.deployed !== false && o.team === s && saurios(o) && perfil(o).lider);
    if (!l || l.wounds >= l.maxW) continue;
    const cura = Math.min(l.maxW - l.wounds, Math.ceil(die() / 2));
    l.wounds += cura; registro(T.ardidesSL.plumas(l.name, cura));
  }
}
// Ídolo de los Ancestrales: 1 PM más, una vez por batalla (en la primera fase de estrategia)
export function idoloAncestrales(s) {
  if (!tray || !equipo(s, 'idolo') || (tray.idolo && tray.idolo[s])) return 0;
  tray.idolo = tray.idolo || [false, false]; tray.idolo[s] = true; tray.cp[s] += 1;
  registro(T.ardidesSL.idolo(['Ash', 'Slate'][s]));
  return 1;
}

/* ---------- Habilidades de ficha de los Saurios de Lustria ----------
 * Sangre Fría: sus agentes ignoran todos los efectos de estar lesionados (Impactar y Movimiento).
 * Escudo de escamas (Combatiente Saurio): al combatir, sus éxitos normales bloquean críticos.
 * Orden Primordial (Saurio Escamadura): las armas de combate de los Saurios y Kroxigor amigos a 3″ o menos de él
 * (6″ con el Estandarte de guerra) tienen Equilibrada.
 * Ágil (Combatiente Eslizón): Retroceder cuesta 1 PA menos.
 * Camuflaje cromático (Eslizón Camaleón): con orden de ocultarse cuenta como en cobertura frente a los enemigos que
 * estén a más de 6″, aunque no haya terreno (con la Silenciosa de su cerbatana, dispara sin dejar de estar oculto).
 * Protectores abnegados (Guardia Saurio y líder): ver su ajuste de defensa, arriba. */
ignoraLesion.push(op => saurios(op));
reglasOp.push(op => saurios(op) && perfil(op).clave === 'combatienteSaurio' ? { duelista: true } : null);
const estandarte = op => opcionesDe(op).some(o => o.id === 'estandarte');
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a || w.type !== 'M' || !esSaurioOKroxigor(a) || (modo !== 'combate' && modo !== 'contraataque')) return w;
  if (tiene(w, 'Balanced') || tiene(w, 'Ceaseless')) return w;
  const cerca = OPS.some(o => o.alive && o.deployed !== false && o.team === a.team && o.id !== a.id && saurios(o) && perfil(o).clave === 'saurioEscamadura'
    && opGap(o, a) <= (estandarte(o) ? 6 : 3) + 1e-9);
  return cerca ? { ...w, rules: [...w.rules, 'Balanced'] } : w;
});
ajustesCoste.push((op, accion) => accion === 'fallBack' && saurios(op) && perfil(op).clave === 'combatienteEslizon' ? 1 : undefined);
camuflaje.push((t, gap) => !!t && saurios(t) && perfil(t).clave === 'camaleon' && t.order === 'conceal' && gap > 6 + 1e-9);

/* ---------- Caballeros Grises (comando casero, src/data/teams/caballeros-grises.js) ----------
 * Marea de Sombras: con orden de ocultarse y a cubierto, ofuscado ante disparos desde más de 6″.
 * Marea de Unidad: a 3″ o menos de otro Caballero Gris que lo ve, el daño (normal o crítico) de 4 o más que recibe baja en 1.
 * Marea de Celeridad: +1″ al Cargar y al Correr.
 * Marea de Escalada: sus armas tienen Equilibrada en su propia activación (no al contraatacar ni al reaccionar).
 * Y no conocerán el miedo (tiroteo): al activarse un Caballero Gris lesionado o aturdido, hasta el final de esa
 *   activación no cuenta como lesionado ni pierde LPA por Aturdidora (si ya estaba aturdido, gana 1 PA).
 * Fisiología transhumana y Sello de pureza: los de los Ángeles de la Muerte (arriba). */
const veCG = (o, b) => caballeros(o) && opGap(o, b) <= 3 + 1e-9 && ven(o, b);
ofuscado.push((ojo, b, gap, aCubierto) => !!b && caballeros(b) && activo(b.team, ARDID.sombras)
  && b.order === 'conceal' && !!aCubierto && gap > 6 + 1e-9);
const unidad = (b, dmg) => !!b && caballeros(b) && activo(b.team, ARDID.unidad) && dmg >= 4 && amigos(b).some(o => veCG(o, b)) ? 1 : 0;
reduceNormal.push(unidad);
reduceCritico.push(unidad);
bonoCarga.push(op => caballeros(op) && activo(op.team, ARDID.celeridad) ? 1 : 0);
bonoCorrer.push(op => caballeros(op) && activo(op.team, ARDID.celeridad) ? 1 : 0);
ajustesArma.push((w, a, b, modo) => !w || !a || modo === 'contraataque' || a.reaccion || !caballeros(a) || !activo(a.team, ARDID.escalada)
  || tiene(w, 'Balanced') ? w : { ...w, rules: [...w.rules, 'Balanced'] });
const sinMiedo = op => !!op && !!tray && caballeros(op) && op.miedoTP === tray.tp && op.miedoAct === (op.activaciones || 0);
ignoraLesion.push(sinMiedo);
ignoraAturdir.push(sinMiedo);
registrarDisparador({
  id: 'miedoCG', ardid: ARDID.miedo, momento: 'inicioActivacion',
  quien: ctx => ctx.op.team,
  condicion: ctx => caballeros(ctx.op) && ctx.op.alive && !ctx.op.reaccion && !sinMiedo(ctx.op) && (isInjured(ctx.op) || !!ctx.op.aturdido),
  efecto: ctx => {
    ctx.op.miedoTP = tray.tp; ctx.op.miedoAct = ctx.op.activaciones || 0;
    if (ctx.op.aturdido) ctx.op.ap += 1;   // la Aturdidora ya le quitó 1 de LPA: en esta activación no cuenta
    registro(T.ardidesCG.miedo(ctx.op.name));
  },
});

/* Hojas custodias (tiroteo): al combatir o contraatacar un Caballero Gris, una vez en ese combate, un bloqueo suyo para dos
 * éxitos normales o, con un normal, un crítico (src/engine/dice.js, opcionesCombate: est.hojas).
 * Solo en la muerte termina el deber (tiroteo): un Caballero Gris apostado que queda incapacitado sigue en la mesa con 1 herida y
 * sin contar como lesionado hasta el final de la siguiente activación de su bando o del punto de inflexión (finUltimoDeber).
 * Sigue incapacitado: el daño que reciba en ese tiempo no cambia nada (sostenerUltimoDeber) y, si cae en un combate, este termina. */
for (const lado of [0, 1]) registrarDisparador({
  id: 'hojas' + lado, ardid: 'Hojas custodias', momento: 'combatir',
  quien: ctx => (lado ? ctx.b : ctx.a).team,
  condicion: ctx => caballeros(lado ? ctx.b : ctx.a) && !!ctx.est && !(ctx.est.hojas && ctx.est.hojas[lado]),
  efecto: ctx => { ctx.est.hojas = ctx.est.hojas || [false, false]; ctx.est.hojas[lado] = true; registro(T.ardidesCG.hojas((lado ? ctx.b : ctx.a).name)); },
});
registrarDisparador({
  id: 'ultimoDeber', ardid: 'Solo en la muerte termina el deber', momento: 'incapacitado',
  quien: ctx => ctx.op.team,
  condicion: ctx => caballeros(ctx.op) && !ctx.op.alive && ctx.op.ready && !(ctx.op.used || []).length && !ctx.op.ultimoDeber,
  efecto: ctx => {
    ctx.op.alive = true; ctx.op.wounds = 1; ctx.op.ultimoDeber = { tp: tray.tp };
    registro(T.ardidesCG.ultimoDeber(ctx.op.name));
  },
});
ignoraLesion.push(op => !!op && !!op.ultimoDeber && op.alive);
// Tras cualquier daño (src/ui/panels.js, revisarFinal): el que sigue por el ardid vuelve a la mesa con 1 herida
export function sostenerUltimoDeber() {
  for (const o of OPS) if (o.ultimoDeber && !o.alive && o.ultimoDeber.tp === tray.tp) { o.alive = true; o.wounds = 1; }
}
// Al terminar una activación de su bando (no una reacción) o el punto de inflexión: los que seguían por el ardid caen
export function finUltimoDeber(bando = null) {
  for (const o of OPS) if (o.ultimoDeber && o.alive && (bando === null || o.team === bando)) {
    o.alive = false; o.wounds = 0; delete o.ultimoDeber;
    registro(T.ardidesCG.ultimoDeberFin(o.name));
  }
}
