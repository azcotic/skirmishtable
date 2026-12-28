/**
 * Las Mandrágoras en la partida: ganchos sobre las tiradas, ventanas, ardides, equipo y reglas de cada agente. Las reglas puras (qué
 * es estar ensombrecida, quién puede usar qué) están en src/game/mandragoras.js; lo que se toca o se dibuja en el mapa (Paso sombrío,
 * portales, Tejer las tinieblas, sombreado y marcas), en src/ui/mandragoras-mapa.js. Textos en src/i18n/es.js (T.mandragoras).
 *
 * Regla de facción: Rompealmas en src/engine/dice.js (salvaCon). Entes umbríos: al dispararles se ignora Penetración (y Críticos de
 *   penetración) y, ensombrecidas, su Salvación mejora 1.
 * Ardides de estrategia: Mortaja de crepúsculo (un dado de defensa guardado sin tirarlo), Pesadilla inescapable (repetir un dado de
 *   ataque: se resuelve como Equilibrada, viendo la tirada), Filo en la oscuridad (Cargar con orden de ocultarse; input.js mira dónde
 *   termina) y Horror reptante (un Correr libre tras cada activación enemiga: trasActivacionMD).
 * Ardides de tiroteo: Desaparición sibilina y Festín de almas (ventanas), Mordisco de las sombras (al empezar un combate) y No hay
 *   donde esconderse (botón de la barra; el movimiento, en input.js).
 * Todo lo que pide decisiones a mitad de una tirada o de una activación solo ocurre fuera de línea, como en los demás comandos.
 *
 * SUPUESTOS: Susurros y Persecución se ofrecen al elegir por primera vez al agente que toca activar (como el Vocogrito). Persecución: si
 *   la Fauces termina sin atacar a su presa, su activación se cancela: vuelve a donde estaba, apostada. Pesadilla: si el arma ya tiene
 *   una repetición propia, no se suma otra. Cobrarse una parte y el cepo se usan solos, porque siempre convienen.
 */
import { CTRL, WPN } from '../config.js';
import { T } from '../i18n/es.js';
import { KINDS, OBJECTIVES, OPS } from '../engine/world.js';
import { dist, opGap } from '../engine/geometry.js';
import { ajustesArma, ajustesDefensa, ajustesSalvacion, clasificarDefensa, d6, effSave, empeoraImpactar, ignoraLesionMove, penalizaLesion, reduceMove } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { SHOT_KINDS, firmaBlancos, judgeShot, sinBlancoEnCobertura } from '../engine/shots.js';
import { cargarOculto, enZonaDeControl, vetoAccion, vetosRetroceder } from '../game/acciones.js';
import { candidatos, registrarDisparador } from '../game/disparadores.js';
import { UNICAS, efectoEn, filtrosUnica, ponerEfecto, vetoUnica } from '../game/unicas.js';
import { lpaBloqueado } from '../game/nemesis.js';
import { controlDeTodos } from '../engine/objetivos.js';
import { disparo } from '../game/probabilidades.js';
import * as M from '../game/mandragoras.js';
import { ganchos } from './saurios-plan.js';
import { elegirOpcion } from './tirada.js';
import { state } from '../state.js';

export const ARDID_MD = {
  horror: 'Horror reptante', mortaja: 'Mortaja de crepúsculo', filo: 'Filo en la oscuridad', pesadilla: 'Pesadilla inescapable',
  sibilina: 'Desaparición sibilina', festin: 'Festín de almas', esconderse: 'No hay donde esconderse', mordisco: 'Mordisco de las sombras',
};
const A = ARDID_MD, N = () => T.mandragoras;
const { esMD, claveMD, ensombrecido, activoMD, equipoMD, usadaPI, marcarPI } = M;

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, esIA: () => false, enLinea: () => false, controla: () => true,
  ventana: async () => [], asentado: async () => {}, pasarTurno: () => {}, alTurno: () => {}, revisar: () => {}, incapacitar: () => {} };
export function conectarMandragoras(t, ayudas) { tray = t; Object.assign(h, ayudas); M.conectarReglasMD(t); }
export const trayMD = () => tray;
const vivo = o => o.alive && o.deployed !== false;
const tiene = (w, r) => w.rules.some(x => x === r || x.startsWith(r + ' '));
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` });
const contar = t => h.registro(t, true, true);   // al registro y en un aviso en pantalla

/* ---------- Entes umbríos ---------- */
ajustesSalvacion.push(op => esMD(op) && ensombrecido(op) ? Math.max(2, op.save - 1) : null);
/* ---------- armas ---------- */
const fuegoDe = (op, s) => { const f = efectoEn(op, 'envolverFuegoimpio', OPS), d = f && OPS.find(o => o.id === f.de); return !!d && d.team === s; };
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a || !tray || (!esMD(a) && !esMD(b))) return w;
  let x = w;
  const copia = () => x === w ? (x = { ...w, rules: [...w.rules] }) : x, disparo = modo === 'disparo' && w.type === 'R';
  if (disparo && esMD(b)) {
    if (w.rules.some(r => /^Piercing/.test(r))) copia().rules = x.rules.filter(r => !/^Piercing/.test(r));       // Entes umbríos
    if (fuegoDe(b, b.team)) { copia(); x.dmgN = Math.max(1, x.dmgN - 1); x.dmgC = Math.max(1, x.dmgC - 1); }        // Fuegoimpío sobre una amiga
  }
  if (!esMD(a)) return x;
  if (disparo && b && b.team !== a.team && fuegoDe(b, a.team)) { copia(); x.dmgN += 1; x.dmgC += 1; if (!tiene(x, 'Saturate')) x.rules.push('Saturate'); }
  const sombra = claveMD(a) === 'combatiente' && w.type === 'M' || activoMD(a.team, A.pesadilla) ? ensombrecido(a) : false;
  if (sombra && claveMD(a) === 'combatiente' && w.name === WPN['md.filoTremulo'].name) copia().dmgC += 1;            // Guerrera sombría
  if (sombra && activoMD(a.team, A.pesadilla) && !['Balanced', 'Ceaseless', 'Relentless'].some(r => tiene(x, r))) { copia().rules.push('Balanced'); x.relanzo = 'pesadilla'; }
  return x;
});
/* ---------- Mortaja de crepúsculo ---------- */
ajustesDefensa.push((dfn, b, w, ctx) => {
  if (!esMD(b) || !w || w.type !== 'R' || !activoMD(b.team, A.mortaja) || !ensombrecido(b)) return null;
  const nota = { norm: dfn.norm + 1, guardados: 1, nota: 'mortaja' };
  if (!ctx.nuevos) return nota;                    // esos dados ya venían sin el guardado
  if (!(dfn.dice || []).length) return null;
  const fuera = clasificarDefensa(dfn.dice.slice(-1), effSave(b), false);   // el último no se tira: se guarda
  return { ...nota, dice: dfn.dice.slice(0, -1), crit: dfn.crit - fuera.crit, norm: nota.norm - fuera.norm };
});
/* ---------- Filo en la oscuridad ---------- */
cargarOculto.push(op => esMD(op) && activoMD(op.team, A.filo));
// ¿Puede acabar ahí esta carga con orden de ocultarse? (la usa input.js al trazar la ruta): null o el motivo
export const motivoCargaOculta = (op, aqui) => esMD(op) && op.order === 'conceal' && activoMD(op.team, A.filo) && !ensombrecido(op) && !ensombrecido(aqui) ? 'filoSombra' : null;

/* ---------- lo que no puede hacer ---------- */
vetoAccion.push((op, accion) => {
  if (accion !== 'shoot' && accion !== 'fight' || !tray || !esMD(op)) return null;
  if (op.pasoTP === tray.tp) return 'pasoSombrio';
  return accion === 'shoot' && op.weapon === M.DARDO && usadaPI('dardosTP', op.team) ? 'dardosUsados' : null;
});
export const VETOS_MD = ['pasoSombrio', 'dardosUsados'];

/* ---------- Glifo sombrío (equipo) ---------- */
sinBlancoEnCobertura.push((b, gap) => gap > 2 + 1e-9 && esMD(b) && b.order === 'conceal' && efectoEn(b, 'glifoSombrio', OPS) ? 'glifo' : false);
firmaBlancos.push(() => OPS.filter(o => o.fx && o.fx.length && esMD(o) && efectoEn(o, 'glifoSombrio', OPS)).map(o => o.id).join(''));
registrarDisparador({
  id: 'glifoSombrio', ardid: 'Glifo sombrío', momento: 'inicioActivacion', gratis: true,
  quien: ctx => ctx.op.team,
  condicion: ctx => esMD(ctx.op) && !ctx.op.reaccion && equipoMD(ctx.op.team, 'glifoSombrio') && !usadaPI('glifoTP', ctx.op.team) && ensombrecido(ctx.op),
  ia: () => true,
  efecto: ctx => {
    marcarPI('glifoTP', ctx.op.team); ponerEfecto(ctx.op, 'glifoSombrio', ctx.op, OPS);
    contar(N().logGlifo(ctx.op.name));
  },
});

/* ---------- Gema de alma (equipo) ---------- */
const junto = (a, b) => OPS.filter(o => vivo(o) && o !== a && o !== b && opGap(o, b) <= 1 + 1e-9);
registrarDisparador({
  id: 'gemaAlma', ardid: 'Gema de alma', momento: 'elegirBlanco', gratis: true,
  quien: ctx => ctx.a.team,
  condicion: ctx => !ctx.combate && esMD(ctx.a) && ctx.a.weapon === M.RAYO && equipoMD(ctx.a.team, 'gemaAlma') && !usadaPI('gemaTP', ctx.a.team) && junto(ctx.a, ctx.b).length > 0,
  ia: ctx => junto(ctx.a, ctx.b).every(o => o.team !== ctx.a.team),
  efecto: ctx => { marcarPI('gemaTP', ctx.a.team); ctx.regla = 'Blast 1"'; contar(N().logGema(ctx.a.name)); },
});

/* ---------- Oubliex (Nocturna) ---------- */
registrarDisparador({
  id: 'oubliex', ardid: 'Oubliex', momento: 'recibirDano', gratis: true,
  quien: ctx => ctx.b ? ctx.b.team : null,
  condicion: ctx => !!ctx.b && M.oubliexActivo(ctx.b) && ctx.b.alive && (ctx.normales || 0) + (ctx.criticos || 0) > 0 && !!ctx.r && ctx.r.dmg > 0,
  ia: () => true,
  efecto: ctx => {   // un D6 por cada dado que hiere, empezando por el que más daño hace, hasta que uno se ignora
    const dados = [], golpes = [...Array(ctx.criticos || 0).fill(ctx.w.dmgC), ...Array(ctx.normales || 0).fill(ctx.w.dmgN)].filter(d => d > 0);
    let salva = 0;
    for (const g of golpes) { const v = d6(); dados.push(v); if (v >= 5) { salva = g; break; } }
    if (salva) { ctx.r.dmg = Math.max(0, ctx.r.dmg - salva); ctx.b.oubliexTP = tray.tp; if (ctx.r.notes) ctx.r.notes.push('oubliex'); }
    contar(N().logOubliex(ctx.b.name, dados.join(', '), salva));
  },
});

/* ---------- Mordisco de las sombras ---------- */
registrarDisparador({
  id: 'mordiscoSombras', ardid: A.mordisco, momento: 'combatir',
  quien: ctx => ctx.est && ctx.b ? ctx.b.team : null,
  condicion: ctx => !!ctx.est && esMD(ctx.b) && ctx.b.alive && ctx.a.alive && !ctx.a.reaccion && (ctx.a.used || []).includes('charge') && ensombrecido(ctx.b)
    && ctx.est.pools[1].crit + ctx.est.pools[1].norm > 0 && ctx.est.pools[0].crit + ctx.est.pools[0].norm > 0,
  ia: () => true,
  efecto: ctx => { ctx.est.turno = 1; contar(N().logMordisco(ctx.b.name)); },
});

/* ---------- Festín de almas ---------- */
const FESTIN = 6;
registrarDisparador({
  id: 'festinAlmas', ardid: A.festin, momento: 'festin',
  quien: ctx => ctx.a ? ctx.a.team : null,
  condicion: ctx => esMD(ctx.a) && ctx.a.alive && ctx.a.wounds < ctx.a.maxW && ctx.golpes > 0 && ctx.b.team !== ctx.a.team && opGap(ctx.a, ctx.b) <= FESTIN + 1e-9,
  ia: ctx => Math.min(ctx.a.maxW - ctx.a.wounds, ctx.golpes * ctx.lpa) >= 3,
  efecto: ctx => {
    const antes = ctx.a.wounds;
    ctx.a.wounds = Math.min(ctx.a.maxW, ctx.a.wounds + ctx.golpes * ctx.lpa);
    contar(N().logFestin(ctx.a.name, ctx.golpes, ctx.lpa, ctx.a.wounds - antes));
  },
});
// Tras resolver un disparo o un lado de un combate. lpa: la del rival al empezar la acción
export async function festinMD(a, b, golpes, lpa) {
  if (!tray || h.enLinea() || !esMD(a) || !golpes) return;
  if (!candidatos(tray, 'festin', { a, b, golpes, lpa }).length) return;
  await h.asentado();                              // cuando se cierra la escena del ataque
  await h.ventana('festin', { a, b, golpes, lpa });
}

/* ---------- Cosecha de almas (Catadora de Carnes) ---------- */
function cosechar(op, victima) {
  const n = (victima.apl ?? 4) >= 3 ? 2 : 1;
  M.sumarCosecha(op.team, n);
  return N().logCosecha(op.name, n, M.puntosCosecha(op.team));
}
const subeLPA = op => !op.cosechaLPA && op.apl <= (KINDS[op.kind] || {}).apl && !lpaBloqueado(op);
registrarDisparador({
  id: 'cosechaAlmas', ardid: 'Cosecha de almas', momento: 'inicioActivacion', gratis: true,
  quien: ctx => ctx.op.team,
  condicion: ctx => esMD(ctx.op) && !ctx.op.reaccion && M.puntosCosecha(ctx.op.team) > 0 && (subeLPA(ctx.op) || ctx.op.wounds < ctx.op.maxW),
  ia: () => true,
  efecto: async ctx => {
    const op = ctx.op, herida = op.wounds < op.maxW, opciones = [...(subeLPA(op) ? [{ id: 'lpa', etiqueta: N().cosechaLpa, detalle: N().cosechaLpaDet }] : []), ...(herida ? [{ id: 'curar', etiqueta: N().cosechaCurar, detalle: `${op.wounds}/${op.maxW} H` }] : [])];
    const que = opciones.length === 1 ? opciones[0].id : h.esIA(op.team) ? (op.maxW - op.wounds >= 3 ? 'curar' : 'lpa')
      : await elegirOpcion({ titulo: 'Cosecha de almas', quien: op.name, texto: N().cosechaTexto(M.puntosCosecha(op.team)), porDefecto: null, opciones });
    if (!que) return;
    M.sumarCosecha(op.team, -1);
    if (que === 'lpa') { op.cosechaLPA = true; op.apl += 1; op.ap += 1; contar(N().logCosechaLpa(op.name)); }
    else {
      const d = [d6(), d6()].map(v => Math.ceil(v / 2)), antes = op.wounds;
      op.wounds = Math.min(op.maxW, op.wounds + d[0] + d[1]);
      contar(N().logCosechaCura(op.name, d.join(' + '), op.wounds - antes));
    }
  },
});
// Después de un combate: el filo impío cosecha y el Marchitador vuelve a encender el oubliex. Texto para el registro
export function trasCombateMD(a, b, r) {
  let t = '';
  for (const [yo, rival, w] of [[a, b, r.wa], [b, a, r.wb]]) {
    if (rival.alive || !esMD(yo) || !w) continue;
    if (claveMD(yo) === 'catadora' && w.name === WPN['md.filoImpio'].name) t += ' ' + cosechar(yo, rival);
    if (claveMD(yo) === 'nocturna' && w.name === WPN['md.marchitador'].name && yo.alive && yo.oubliexTP === tray.tp) { delete yo.oubliexTP; t += ' ' + N().oubliexVuelve(yo.name); }
  }
  return t;
}
export function trasDisparoMD(a, arma) { if (tray && arma === M.DARDO) marcarPI('dardosTP', a.team); }

/* ---------- Retroceder ante las Mandrágoras: Cepo de cadena y Cobrarse una parte ---------- */
vetosRetroceder.push(op => {
  const r = M.cepoMD(op);
  if (r) { contar(N().logCepo(r.g.name, op.name, r.dados.join(', '), r.ok)); if (r.ok) return true; }
  const c = M.catadoraJunto(op);
  if (!c) return false;
  const d = [d6(), d6()].map(v => Math.ceil(v / 2)), lpa = op.apl;
  danarAgente(op, d[0] + d[1], d6);
  let t = N().logParte(c.name, op.name, d.join(' + '), d[0] + d[1]);
  if (!op.alive) { h.incapacitar(c, op); t += T.heridas.incapacitado + ' ' + cosechar(c, { apl: lpa }); }
  contar(t);
  if (!op.alive) { h.revisar(); return true; }
  return false;
});

/* ---------- Proyección pareidólica (Fauces Fúnebres) ---------- */
const proyectado = op => !!efectoEn(op, 'proyeccionPareidolica', OPS);
empeoraImpactar.push(op => !!(op && op.fx && op.fx.length) && proyectado(op));
reduceMove.push(op => op && op.fx && op.fx.length && proyectado(op) && !(penalizaLesion(op) && !ignoraLesionMove.some(f => f(op))) ? 2 : 0);   // no se acumula con estar lesionado
const ojo = op => ({ x: op.x, y: op.y, z: op.z || 0, team: op.team, op });
filtrosUnica.proyeccionPareidolica = (op, o) => { const z = enZonaDeControl(op, OPS); return (!z.length || (z.length === 1 && z[0] === o)) && (ensombrecido(o) || SHOT_KINDS[judgeShot(ojo(op), o).kind].valid); };
filtrosUnica.envolverFuegoimpio = (op, o) => !fuegoDe(o, op.team);
vetoUnica.push((op, id) => id === 'proyeccionPareidolica' && enZonaDeControl(op, OPS).length > 1 ? 'enZonaDeControl' : null);

/* ---------- Susurros atormentadores (Nocturna) ---------- */
const susurradora = op => OPS.find(o => vivo(o) && o.team !== op.team && claveMD(o) === 'nocturna' && opGap(o, op) <= 6 + 1e-9);
registrarDisparador({
  id: 'susurros', ardid: 'Susurros atormentadores', momento: 'inicioActivacion', gratis: true,
  quien: ctx => ctx.op ? 1 - ctx.op.team : null,
  condicion: ctx => ctx.op.alive && !ctx.op.reaccion && ctx.op.susurroTP !== tray.tp && !!susurradora(ctx.op) && M.hayOtroQueActivar(ctx.op),
  ia: ctx => ctx.op.apl <= 4,
  efecto: ctx => {
    const op = ctx.op, dado = d6(), ok = dado > op.apl;
    op.susurroTP = tray.tp;
    if (ok) { M.callar(op); if (state.sel === op) state.sel = null; }
    contar(N().logSusurros(susurradora(op).name, op.name, dado, op.apl, ok));
    h.redibujar();
  },
});

/* ---------- Persecución obsesiva (Fauces Fúnebres) ---------- */
const faucesDe = s => OPS.find(o => vivo(o) && o.team === s && claveMD(o) === 'fauces') || null;
export const tienePersecucion = s => !!tray && !!faucesDe(s);
export const persecElegida = s => !!M.persecucionDe(s);
const marcarPresa = (s, op) => { tray.persec = [0, 1].map(i => (i === s ? { tp: tray.tp, op: op.id } : (tray.persec || [])[i] || null)); h.registro(N().logPersecElige(faucesDe(s).name, op.name)); };
export async function elegirPersecucion(s, nombreBando) {
  const rivales = OPS.filter(o => vivo(o) && o.team !== s);
  if (!rivales.length || !faucesDe(s)) return;
  const id = await elegirOpcion({ titulo: N().persecNombre, quien: nombreBando, texto: N().persecElige, porDefecto: null, opciones: rivales.map(etiqueta) });
  const t = rivales.find(o => o.id === id);
  if (t) marcarPresa(s, t);
}
const ocupada = f => !vivo(f) || !f.ready || f.reaccion || (f.used || []).length > 0;
registrarDisparador({
  id: 'persecucion', ardid: 'Persecución obsesiva', momento: 'inicioActivacion', gratis: true,
  quien: ctx => ctx.op ? 1 - ctx.op.team : null,
  condicion: ctx => {
    const s = 1 - ctx.op.team, p = M.persecucionDe(s), f = faucesDe(s);
    return !!p && p.op === ctx.op.id && !p.usada && !!f && !ocupada(f) && !ctx.op.reaccion && ctx.op.susurroTP !== tray.tp;
  },
  ia: ctx => !!tiroA(faucesDe(1 - ctx.op.team), ctx.op),
  yaNo: ctx => h.registro(N().persecYaNo(ctx.op.name)),   // ya tiró por él con los Susurros en esta misma ventana
  efecto: ctx => {
    const op = ctx.op, s = 1 - op.team, f = faucesDe(s);
    tray.persec[s].usada = true; op.susurroTP = tray.tp;   // ya se interrumpió su activación: tampoco valen los Susurros
    tray.persecAct = { tp: tray.tp, sig: f.id, contra: op.id, hecho: false,
      antes: { x: f.x, y: f.y, z: f.z || 0, order: f.order, wounds: f.wounds, paso: [...(tray.pasoSombrio || [null, null])], pasoTP: f.pasoTP } };
    h.pasarTurno(op.team);                           // le toca a su bando, y solo puede activar a ella (turno.js)
    state.sel = f; state.target = null; state.lastShot = null;
    contar(N().logPersec(f.name, op.name));
    h.redibujar(); h.alTurno();
  },
});
// Atacó a su presa: la condición está cumplida
export function anotarAtaqueMD(a, b) { const p = M.persecActiva(); if (p && a && b && p.sig === a.id && p.contra === b.id) p.hecho = true; }
// Al terminar la activación de `op`: si era la interrupción de la Persecución y no atacó a su presa, se cancela (true)
export function cerrarPersecucion(op) {
  const p = M.persecActiva();
  if (!p || p.sig !== op.id) return false;
  tray.persecAct = null;
  const presa = OPS.find(o => o.id === p.contra);
  if (p.hecho || !presa || !vivo(presa)) return false;
  const { paso, pasoTP, wounds, ...antes } = p.antes;
  Object.assign(op, antes, { ready: true, ap: op.apl, used: [], disparadas: [] });
  tray.pasoSombrio = paso; if (pasoTP === undefined) delete op.pasoTP; else op.pasoTP = pasoTP;
  contar(N().logPersecCancela(op.name, presa.name));
  return true;
}

/* ---------- después de cada activación: Desaparición sibilina y Horror reptante ---------- */
const sibilinas = s => OPS.filter(o => vivo(o) && o.team === s && esMD(o) && o.order === 'engage' && ensombrecido(o));
for (const s of [0, 1]) registrarDisparador({
  id: 'sibilina' + s, ardid: A.sibilina, momento: 'trasActivacion',
  quien: () => s,
  condicion: () => sibilinas(s).length > 0,
  ia: () => sibilinas(s).some(o => !o.ready) && OPS.some(o => vivo(o) && o.team !== s && o.ready),
  efecto: async () => {
    const c = sibilinas(s).sort((a, b) => a.ready - b.ready || a.wounds - b.wounds);
    let op = c[0];
    if (c.length > 1 && !h.esIA(s)) {
      const id = await elegirOpcion({ titulo: A.sibilina, quien: N().nombre, texto: N().sibilinaElige, porDefecto: op.id, opciones: c.map(etiqueta) });
      op = c.find(o => o.id === id) || op;
    }
    op.order = 'conceal';
    contar(N().logSibilina(op.name));
  },
});
const corredoras = s => OPS.filter(o => vivo(o) && o.team === s && esMD(o) && o.order === 'conceal' && o.horrorTP !== tray.tp && ensombrecido(o) && !enZonaDeControl(o, OPS).length);
const horrorListo = op => activoMD(1 - op.team, A.horror) && tray.tp > 1 && !(tray.horrorCallado && tray.horrorCallado[1 - op.team] === tray.tp) && corredoras(1 - op.team).length > 0;
// ¿Hay algo que ofrecer cuando `op` termina su activación? (panels.js solo espera en ese caso)
export const hayTrasActivacionMD = op => !!tray && !h.enLinea() && (candidatos(tray, 'trasActivacion', { op }).length > 0 || horrorListo(op));
export async function trasActivacionMD(op) {
  await h.asentado();
  if (candidatos(tray, 'trasActivacion', { op }).length) await h.ventana('trasActivacion', { op });
  if (horrorListo(op)) await horror(1 - op.team);
  h.redibujar();
}
// mientras elige y corre no se está activando a nadie: no salen las ventanas de «al activarse» (panels.js, comprobarInicio)
let corriendo = false;
export const horrorEnCurso = () => corriendo;
async function horror(s) {
  const c = corredoras(s);
  if (h.esIA(s)) return horrorIA(c);
  if (!h.controla(s) || !ganchos.recolocar) return;
  const id = await elegirOpcion({ titulo: A.horror, quien: N().nombre, texto: N().horrorElige, porDefecto: 'no',
    opciones: [...c.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}` })), { id: 'no', etiqueta: N().horrorPasa }, { id: 'callar', etiqueta: N().horrorCallar }] });
  if (id === 'callar') tray.horrorCallado = [0, 1].map(i => (i === s ? tray.tp : (tray.horrorCallado || [])[i] ?? null));
  const op = c.find(o => o.id === id);
  if (!op) return;
  const antes = state.sel;
  corriendo = true;
  try { await new Promise(fin => ganchos.recolocar({ op, max: 3, lejos: null, alTerminar: fin, texto: N().horrorPista(op.name),
    valida: (aqui, _, z) => ensombrecido({ ...aqui, z: z ?? aqui.z }) ? null : 'horrorSombra',
    alAterrizar: o => { o.horrorTP = tray.tp; }, log: (n, d) => N().logHorror(n, +d.toFixed(1)) })); }
  finally { state.sel = antes && antes.alive ? antes : null; corriendo = false; }
}
// La computadora: la que más se acerca a un objetivo que su bando no controla (al menos 1″), acabando ensombrecida
function horrorIA(c) {
  const metas = controlDeTodos().filter(x => x.controla !== c[0].team).map(x => x.obj);
  let mejor = null;
  for (const op of c) for (const m of metas.length ? metas : OBJECTIVES) {
    const d = dist(op.x, op.y, m.x, m.y);
    if (d < 1.5) continue;
    for (const [k, g] of [[3, 0], [3, 0.6], [3, -0.6], [2, 0]]) {
      const a = Math.atan2(m.y - op.y, m.x - op.x) + g, x = op.x + Math.cos(a) * Math.min(k, d), y = op.y + Math.sin(a) * Math.min(k, d);
      const gana = d - dist(x, y, m.x, m.y);
      if (gana >= 1 && (!mejor || gana > mejor.gana) && ensombrecido({ ...op, x, y })) mejor = { op, x, y, gana };
    }
  }
  if (!mejor || !h.moverLibre) return;
  const { op, x, y } = mejor;
  if (h.moverLibre(op, x, y, 3, N().logHorror, aqui => ensombrecido(aqui) ? null : 'horrorSombra')) op.horrorTP = tray.tp;
}

/* ---------- No hay donde esconderse ----------
 * Durante su activación, al moverse: atraviesa el terreno como si no estuviera hasta el final de ella. El botón de la barra lo prepara
 * (state.atraviesa) y el PM se gasta al confirmar el primer movimiento (input.js, planAtraviesa). */
const incorporea = op => op.incorporeaAct === (op.activaciones || 0) && op.incorporeaTP === tray.tp;
const pagadoEnPantalla = op => ((tray.ardidesT || [])[op.team] || []).includes(A.esconderse) && !usadaPI('esconderseTP', op.team);   // activado desde «Ardides»
export const puedeAtravesar = op => !!tray && esMD(op) && vivo(op) && op.ready && !op.reaccion && (incorporea(op) || pagadoEnPantalla(op)
  || (tray.cp[op.team] >= 1 && !((tray.ardidesT || [])[op.team] || []).includes(A.esconderse)));
export const costeAtravesar = op => incorporea(op) || pagadoEnPantalla(op) ? 0 : 1;
export function pagarAtravesar(op) {
  if (incorporea(op)) return '';
  if (!pagadoEnPantalla(op)) {
    tray.ardidesT = tray.ardidesT || [[], []];
    tray.ardidesT[op.team] = [...tray.ardidesT[op.team], A.esconderse]; tray.cp[op.team] -= 1;
  }
  marcarPI('esconderseTP', op.team);
  op.incorporeaAct = op.activaciones || 0; op.incorporeaTP = tray.tp;
  return N().logAtraviesa(op.name);
}

/* ---------- la computadora ---------- */
// El mejor disparo de la Fauces contra su presa desde donde está: { arma, r } o null
function tiroA(f, presa) {
  if (!f || !presa || f.pasoTP === tray.tp || enZonaDeControl(f, OPS).length) return null;
  const sh = judgeShot({ ...ojo(f), op: { ...f, order: 'engage' } }, presa);
  if (!SHOT_KINDS[sh.kind].valid) return null;
  let mejor = null;
  for (const k of f.weapons) {
    const w = WPN[k], rango = w && w.type === 'R' ? (w.rules.find(r => r.startsWith('Range ')) || 'Range 99').slice(6) : null;
    if (!rango || sh.range > parseFloat(rango) + 1e-9 || (k === M.DARDO && usadaPI('dardosTP', f.team))) continue;
    const p = M.previstoDisparo(w, f, presa), r = disparo(p.w, p.blanco, { cubierto: !!sh.save, alto: !!sh.vantage, ofuscado: sh.kind === 'obscured', certera: sh.accurate || 0 });
    if (!mejor || r.esperado > mejor.r.esperado) mejor = { arma: k, r };
  }
  return mejor;
}
// Activación forzada de la computadora: la Fauces que interrumpe a su presa. Un plan como los de src/ai/facil.js, o null
export function planPersecucion(bando) {
  const p = tray && M.persecActiva(), f = p && !p.hecho && OPS.find(o => o.id === p.sig), presa = p && OPS.find(o => o.id === p.contra);
  if (!f || f.team !== bando || !f.ready) return null;
  const t = vivo(presa) && tiroA(f, presa);
  return t ? { op: f, tipo: 'disparar', orden: 'engage', pasos: [{ accion: 'shoot', blanco: presa, arma: t.arma }], razon: { blanco: presa, arma: t.arma, ...t.r } }
    : { op: f, tipo: 'esperar', orden: f.order, pasos: [], razon: {} };
}
// Fase de estrategia de la computadora: la Persecución (al enemigo más cercano a la Fauces) y Mortaja, Horror reptante (desde el 2.º
// punto de inflexión) y Pesadilla, guardando 1 PM para los de tiroteo
export function estrategiaMDIA(s, nombreBando) {
  if (!tray || !h.esIA(s) || !M.juegaMD(s)) return;
  const f = faucesDe(s), rivales = OPS.filter(o => vivo(o) && o.team !== s);
  if (f && rivales.length && !persecElegida(s)) marcarPresa(s, rivales.reduce((a, b) => opGap(f, b) < opGap(f, a) ? b : a));
  tray.ardides = tray.ardides || [[], []];
  for (const [n, minimo] of [[A.mortaja, 1], ...(tray.tp > 1 ? [[A.horror, 2]] : []), [A.pesadilla, 2]]) {
    if (tray.ardides[s].includes(n) || tray.cp[s] < minimo) continue;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.ventanaArdid.log(nombreBando, n, 1));
  }
}

/* ---------- lo que se ve de cada agente: marcas en su ficha, etiquetas e iconos ---------- */
// [{ id, n?, titulo, texto }]: id = dibujo de la marca (src/ui/mandragoras-mapa.js)
export function estadosMD(op) {
  if (!tray || !op || !vivo(op)) return [];
  const t = N().estado, out = [], pon = (id, n) => out.push({ id, n, titulo: t[id][0], texto: t[id][1] });
  if (esMD(op) && ensombrecido(op)) pon('sombra');
  if (esMD(op) && op.pasoTP === tray.tp) pon('paso');
  if (M.oubliexActivo(op)) pon('oubliex');
  if (claveMD(op) === 'catadora' && M.puntosCosecha(op.team) > 0) pon('cosecha', M.puntosCosecha(op.team));
  if (esMD(op) && op.cosechaLPA) pon('lpa');
  if (esMD(op) && efectoEn(op, 'glifoSombrio', OPS)) pon('glifo');
  if (efectoEn(op, 'envolverFuegoimpio', OPS)) pon('fuego');
  if (efectoEn(op, 'proyeccionPareidolica', OPS)) pon('proyeccion');
  if ([0, 1].some(s => { const p = M.persecucionDe(s); return p && p.op === op.id && !p.usada; })) pon('persec');
  if (M.susurroBloquea(op)) pon('susurro');
  return out;
}
export const etiquetasMD = op => estadosMD(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}${e.n ? ` ${e.n}` : ''}</span>`).join('')
  + (esMD(op) && claveMD(op) !== 'catadora' && M.puntosCosecha(op.team) > 0 ? ` <span class="tag">${N().tagCosecha(M.puntosCosecha(op.team))}</span>` : '');
