/**
 * Ardides y equipo de la Garra Némesis en la partida (ventanas y ganchos). Las reglas puras están en src/game/nemesis.js;
 * los textos, en src/i18n/es.js (T.nemesis, T.ardidDesc).
 *
 * Estratégicos (ya pagados en la fase de estrategia; cada uso es gratis y opcional, como los de los demás comandos):
 *  - Venimos a por vosotros: si la primera acción de la activación es Cargar, al terminar le hace 1D3 de daño a un enemigo
 *    en su zona de control (alMover).
 *  - La caza negra: contra un enemigo que ya estaba herido, repite uno de sus dados de ataque (ventanas 'antesDefensa' al
 *    disparar y 'combatir' al luchar).
 *  - Avistar la presa: sus armas a distancia tienen Alcance 6″ y Buscadora durante un Disparar. Se aplica solo cuando hace
 *    falta: si sin ella el blanco no sería válido y con ella sí (armaConAvistar / usarAvistar).
 * De tiroteo (1 PM):
 *  - Muerte al falso emperador: tras tirar sus dados de ataque contra un enemigo IMPERIUM, repite todos los fallados
 *    (Implacable; todos los IMPERIUM de la app son también ADEPTUS ASTARTES: Ángeles, Caballeros Grises y Exploradores Lobo).
 *  - Predisposición homicida: tras incapacitar a un enemigo en su zona de control, un Cargar (hasta 3″) o un Correr gratis.
 *  - Luchador rastrero: al contraatacar, resuelve uno de sus éxitos antes del orden normal y ningún otro (golpea primero con
 *    un solo éxito).
 * Habilidades de los agentes (más abajo): Clarividencia del Visionario (Premonición, Corazonada y Portento), Envenenar objetivo
 * del Siembramiedos, Arrancadle la piel del Robapieles e Imitación desconcertante del Ventrilokar. Las pasivas (Aullador, Apetito
 * por la crueldad, Atormentador cruel, Tirano de los pozos de desollado, Portaicono) están en src/game/nemesis.js.
 * El Vocogrito cuesta siempre 1 PM: el encarecimiento por cada uso solo sale entre las erratas anteriores del PDF de octubre de 2026,
 * y la carta vigente (español e inglés) ya no lo tiene.
 */
import { enControl } from '../engine/control.js';
import { T } from '../i18n/es.js';
import { registrarDisparador } from '../game/disparadores.js';
import { ajustesArma, recontar, d6 } from '../engine/dice.js';
import { aturdir, danarAgente } from '../engine/efectos.js';
import { enRangoDe } from '../engine/objetivos.js';
import { marcadoresDe, nuevoMarcador } from '../game/marcadores.js';
import { foesNear } from '../engine/engage.js';
import { opGap, opR } from '../engine/geometry.js';
import { OBJECTIVES, OPS } from '../engine/world.js';
import { alMover, alcanceArma, blancoConArdid, blancoValidoCon, vetosRetroceder } from '../game/acciones.js';
import { UNICAS, vetoUnica } from '../game/unicas.js';
import { activacionesDe, bajoAventajado, cepoDeCadena, cercaDeTerrenoPesado, conectarReglasNemesis, esAgenteGN, esGarraNemesis, esImperium, fallos, ganaTrofeo, gastarClarividencia, marcarUsadaEsePI, objetivosEnvenenables, puntosClarividencia, repetirFallos, unosFijos, usadaEsePI, vocogritoBloquea } from '../game/nemesis.js';
import { ven } from './ardides.js';
import { ganchos } from './saurios-plan.js';
import { state } from '../state.js';
import { elegirOpcion } from './tirada.js';
import { CTRL } from '../config.js';

export const ARDID_GN = {
  venimos: 'Venimos a por vosotros', caza: 'La caza negra', avistar: 'Avistar la presa', oscuridad: 'Volver a la oscuridad',
  voco: 'Vocogrito', muerte: 'Muerte al falso emperador', predisp: 'Predisposición homicida', rastrero: 'Luchador rastrero',
};
const A = ARDID_GN, N = () => T.nemesis;

let tray = null, registro = () => {}, refrescar = () => {}, esIA = () => false, revisar = () => {};
export function conectarNemesis(t, log, render, ia, revisarIncapacitados) {
  tray = t; registro = log;
  if (render) refrescar = render;
  if (ia) esIA = ia;
  if (revisarIncapacitados) revisar = revisarIncapacitados;
  conectarReglasNemesis(t);
}
const activo = (s, nombre) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(nombre));

/* ---------- los dados de un ataque, en una ventana de disparo o de combate ---------- */
// k: 0 = el atacante, 1 = el defensor (solo en combate). Devuelve null si ese lado no tira dados en esta ventana.
function lado(ctx, k) {
  if (ctx.est) {
    const e = ctx.est, roll = k === 0 ? e.ra : e.rb, w = k === 0 ? e.wa : e.wb;
    if (!roll || !w) return null;
    const hit = k === 0 ? e.hitA : e.hitB;
    return { op: k === 0 ? ctx.a : ctx.b, rival: k === 0 ? ctx.b : ctx.a, roll, hit, rules: w.rules, die: ctx.die,
      reclasificar: () => { recontar(roll, hit, w.rules); e.pools[k].crit = roll.crit; e.pools[k].norm = roll.norm + ((e.acc || [])[k] || 0); } };
  }
  if (k !== 0 || !ctx.atk || !ctx.w) return null;
  return { op: ctx.a, rival: ctx.b, roll: ctx.atk, hit: ctx.hit, rules: ctx.w.rules, die: ctx.die,
    reclasificar: () => recontar(ctx.atk, ctx.hit, ctx.w.rules) };
}
const fallados = l => fallos(l.roll.dice, l.hit, l.rules, unosFijos(l.op, l.rival, l.roll.dice));

for (const momento of ['antesDefensa', 'combatir']) for (const k of [0, 1]) {
  if (momento === 'antesDefensa' && k === 1) continue;
  const quien = ctx => { const l = lado(ctx, k); return l && l.op ? l.op.team : null; };
  // Muerte al falso emperador (1 PM)
  registrarDisparador({
    id: `muerte:${momento}:${k}`, ardid: A.muerte, momento, quien,
    condicion: ctx => { const l = lado(ctx, k); return !!l && esGarraNemesis(l.op) && l.op.alive && esImperium(l.rival) && fallados(l).length > 0; },
    efecto: ctx => {
      const l = lado(ctx, k), n = repetirFallos(l.roll.dice, l.hit, l.rules, l.die, unosFijos(l.op, l.rival, l.roll.dice));
      l.reclasificar();
      registro(N().logMuerte(l.op.name, n));
    },
  });
  // La caza negra (estratégico: gratis cada vez que se puede)
  registrarDisparador({
    id: `caza:${momento}:${k}`, ardid: A.caza, momento, gratis: true, quien,
    condicion: ctx => { const l = lado(ctx, k); return !!l && esGarraNemesis(l.op) && l.op.alive && activo(l.op.team, A.caza) && l.rival.wounds < l.rival.maxW && fallados(l).length > 0; },
    efecto: async ctx => {
      const l = lado(ctx, k), malos = fallados(l);
      const peor = malos.slice().sort((x, y) => x.v - y.v)[0];
      const id = await elegirOpcion({ titulo: A.caza, quien: l.op.name, texto: N().cazaTexto(l.op.name, l.rival.name), porDefecto: peor.i,
        opciones: malos.map(m => ({ id: m.i, etiqueta: N().cazaDado(m.i + 1, m.v) })) });
      const i = Number.isInteger(id) ? id : peor.i, antes = l.roll.dice[i];
      l.roll.dice[i] = l.die();
      l.reclasificar();
      registro(N().logCaza(l.op.name, antes, l.roll.dice[i]));
    },
  });
}
// Luchador rastrero (1 PM): al contraatacar, golpea primero con un solo éxito
registrarDisparador({
  id: 'rastrero', ardid: A.rastrero, momento: 'combatir',
  quien: ctx => ctx.est && ctx.b ? ctx.b.team : null,
  condicion: ctx => !!ctx.est && esGarraNemesis(ctx.b) && ctx.b.alive && ctx.a.alive && ctx.est.pools[1].crit + ctx.est.pools[1].norm > 0,
  efecto: ctx => {
    const p = ctx.est.pools[1];
    if (p.crit > 0) { p.crit = 1; p.norm = 0; } else p.norm = 1;
    ctx.est.turno = 1;
    registro(N().logRastrero(ctx.b.name));
  },
});

/* ---------- Avistar la presa ---------- */
const conAvistar = w => {
  const sin = (w.rules || []).filter(r => !/^Range /.test(r)), rango = alcanceArma(w);
  return { ...w, rules: [...sin, rango < 6 ? `Range ${rango}"` : 'Range 6"', 'Seek'] };
};
// El arma con Avistar la presa si eso hace válido un blanco que sin ella no lo sería (sin efectos secundarios)
export function armaConAvistar(op, w, shot) {
  if (!tray || !op || !w || !shot || w.type !== 'R' || !esGarraNemesis(op) || !activo(op.team, A.avistar)) return w;
  if (blancoValidoCon(w, shot)) return w;
  const w2 = conAvistar(w);
  return blancoValidoCon(w2, shot) ? w2 : w;
}
blancoConArdid.push((op, w, shot) => armaConAvistar(op, w, shot) !== w);
// Lo mismo, y lo anota: el arma queda con Avistar hasta que haga ese disparo
export function usarAvistar(op, w, shot) {
  const w2 = armaConAvistar(op, w, shot);
  if (w2 !== w) { op.avistar = op.disparosBatalla || 0; registro(N().logAvistar(op.name)); }
  return w2;
}
ajustesArma.push((w, a, b, modo) =>
  modo === 'disparo' && w && w.type === 'R' && a && a.avistar !== undefined && a.avistar === (a.disparosBatalla || 0) ? conAvistar(w) : w);

/* ---------- incapacitar: Trofeo atroz y Predisposición homicida ---------- */
const asesino = victima => victima && victima.incapacitadoPor ? OPS.find(o => o.id === victima.incapacitadoPor) || null : null;
// `killer` acaba de incapacitar a `victim` (disparo, combate o daño directo)
// Otras reglas que miran quién incapacitó a quién (Piromortis de la Legión de los Condenados): (asesino, víctima) => void
export const alCaer = [];
export function alIncapacitar(killer, victim) {
  if (!killer || !victim || victim.alive) return;
  victim.incapacitadoPor = killer.id;
  for (const f of alCaer) f(killer, victim);
  if (ganaTrofeo(killer, victim)) registro(N().logTrofeo(killer.name));
}
// Predisposición homicida (1 PM): se ofrece en la ventana 'incapacitado' (src/ui/panels.js: revisarFinal)
registrarDisparador({
  id: 'predisp', ardid: A.predisp, momento: 'incapacitado',
  quien: ctx => { const k = asesino(ctx.op); return k ? k.team : null; },
  condicion: ctx => { const k = asesino(ctx.op); return !!k && esGarraNemesis(k) && k.alive && !ctx.op.alive && enControl(k, ctx.op); },
  efecto: async ctx => {
    const k = asesino(ctx.op);
    const id = await elegirOpcion({ titulo: A.predisp, quien: k.name, texto: N().predispTexto(k.name), porDefecto: 'cargar',
      opciones: [{ id: 'cargar', etiqueta: N().cargar, detalle: N().cargarDet }, { id: 'correr', etiqueta: N().correr, detalle: N().correrDet }] });
    if (id === 'correr') k.gratisCorrer = true; else k.gratisCargar = true;
    registro(N().logPredisp(k.name, id === 'correr' ? N().correr : N().cargar));
  },
});

/* ---------- Venimos a por vosotros ---------- */
alMover.push((op, tipos, primera) => {
  if (!primera || tipos[0] !== 'charge' || !esGarraNemesis(op) || !op.alive || !activo(op.team, A.venimos)) return;
  const enemigos = foesNear(op.x, op.y, op.team, op.id, opR(op), op.z || 0);
  if (!enemigos.length) return;
  (async () => {
    let t = enemigos.slice().sort((x, y) => x.wounds - y.wounds)[0];
    if (enemigos.length > 1 && !esIA(op.team)) {
      const id = await elegirOpcion({ titulo: A.venimos, quien: op.name, texto: N().venimosTexto(op.name), porDefecto: t.id,
        opciones: enemigos.map(e => ({ id: e.id, etiqueta: e.name, detalle: `${e.wounds}/${e.maxW}` })) });
      t = enemigos.find(e => e.id === id) || t;
    }
    const d3 = Math.ceil(d6() / 2);
    danarAgente(t, d3, d6);
    registro(N().logVenimos(op.name, t.name, d3, !t.alive));
    if (!t.alive) { alIncapacitar(op, t); revisar(); }
    refrescar();
  })();
});

/* ---------- Vocogrito (1 PM) ---------- */
// Cuando el rival va a activar un agente que ve un agente de la Garra Némesis: tira 1D6; si supera su LPA, no se activa ahora
// (hasta que active a otro agente). Si no, se devuelven los PM y no se puede volver a usar en este PI. No se ofrece si
// el rival no tiene otro agente listo, y solo en la partida contra la computadora o en un mismo dispositivo.
registrarDisparador({
  id: 'voco', ardid: A.voco, momento: 'inicioActivacion',
  quien: ctx => ctx.op ? 1 - ctx.op.team : null,
  condicion: ctx => !!ctx.op && ctx.op.alive && !ctx.op.reaccion
    && OPS.some(o => o.alive && o.deployed !== false && o.team === ctx.op.team && o !== ctx.op && o.ready)
    && OPS.some(g => g.alive && g.deployed !== false && g.team !== ctx.op.team && esGarraNemesis(g) && ven(g, ctx.op)),
  efecto: ctx => {
    const op = ctx.op, dado = d6();
    if (dado > op.apl) {
      op.vocogrito = { tp: tray.tp, n: activacionesDe(op.team) };
      if (state.sel === op) state.sel = null;
      registro(N().logVoco(op.name, dado, op.apl, true));
    } else {
      tray.cp[1 - op.team] += 1;   // el ardid no se usa: recupera el PM (queda anotado como usado en este PI)
      registro(N().logVoco(op.name, dado, op.apl, false));
    }
    refrescar();
  },
});

/* ---------- Volver a la oscuridad (estratégico, 1 PM) ---------- */
// Un agente de la Garra Némesis hace ya un Retroceder o un Reposicionarse libre de 4″ como mucho; tiene que acabar con terreno
// pesado en su zona de control o bajo terreno aventajado, y no más cerca de ningún enemigo de lo que estaba.
// Se usa la recolocación libre de los Saurios (src/ui/input.js): se arrastra al agente sin gastar PA.
function validaOscuridad(aqui, op) {
  if (!(cercaDeTerrenoPesado(aqui, CTRL) || bajoAventajado(aqui))) return 'oscuridadSitio';
  if (OPS.some(e => e.alive && e.deployed !== false && e.team !== op.team && opGap(aqui, e) < opGap(op, e) - 1e-9)) return 'oscuridadCerca';
  return null;
}
export async function pedirOscuridad(lado, alTerminar) {
  const cands = OPS.filter(o => o.alive && o.deployed !== false && o.team === lado && esGarraNemesis(o));
  if (!cands.length || !ganchos.recolocar) { alTerminar && alTerminar(); return; }
  let op = cands[0];
  if (cands.length > 1) {
    const id = await elegirOpcion({ titulo: A.oscuridad, quien: N().quien(lado), texto: N().oscuridadElige, porDefecto: op.id,
      opciones: cands.map(o => ({ id: o.id, etiqueta: o.name, detalle: `${o.wounds}/${o.maxW}` })) });
    op = cands.find(o => o.id === id) || op;
  }
  ganchos.recolocar({ op, max: 4, lejos: null, valida: validaOscuridad, alTerminar, texto: N().oscuridadPista(op.name), log: (n, d) => N().logOscuridad(n, d) });
}

/* ---------- Cepo de cadena ---------- */
// Al Retroceder un enemigo: true si el cepo se lo impide (no gasta PA)
vetosRetroceder.push(op => {
  const r = cepoDeCadena(op);
  if (!r) return false;
  registro(N().logCepo(r.g.name, op.name, r.dados.join(', '), r.ok));
  return r.ok;
});

/* ---------- Visionario: Clarividencia (puntos que se ganan al preparar cada fase de estrategia, src/game/nemesis.js) ---------- */
// Premonición (1 PA): 1 punto de Clarividencia por 1 PM. true si se hizo
export function premonicion(op) {
  if (!gastarClarividencia(op.team)) return false;
  tray.cp[op.team] += 1; op.premonicionTP = tray.tp;
  registro(N().logPremonicion(op.name, puntosClarividencia(op.team)));
  return true;
}
// Corazonada (0 PA): se salta la activación que te toca (quien llama pasa el turno). true si se gastó el punto
export function corazonada(op) {
  if (usadaEsePI('corazonada', op.team) || !gastarClarividencia(op.team)) return false;
  marcarUsadaEsePI('corazonada', op.team);
  registro(N().logCorazonada(op.name, puntosClarividencia(op.team)));
  return true;
}
// Portento: al recibir un dado de ataque con daño normal, 1 punto para ignorar ese daño (una vez por punto de inflexión)
registrarDisparador({
  id: 'portento', ardid: 'Portento', momento: 'recibirDano', gratis: true,
  quien: ctx => ctx.b ? ctx.b.team : null,
  condicion: ctx => !!ctx.b && esAgenteGN(ctx.b, 'visionario') && ctx.b.alive && (ctx.normales || 0) > 0 && !!ctx.w && ctx.w.dmgN > 0 && !!ctx.r && ctx.r.dmg > 0
    && puntosClarividencia(ctx.b.team) >= 1 && !usadaEsePI('portento', ctx.b.team),
  efecto: ctx => {
    gastarClarividencia(ctx.b.team); marcarUsadaEsePI('portento', ctx.b.team);
    ctx.r.dmg = Math.max(0, ctx.r.dmg - ctx.w.dmgN);
    if (ctx.r.notes) ctx.r.notes.push('portento');
    registro(N().logPortento(ctx.b.name, puntosClarividencia(ctx.b.team)));
  },
});

/* ---------- Siembramiedos: Envenenar objetivo ---------- */
// Pone un marcador "objetivo envenenado" (tray.marcadores) en un objetivo que el agente controla. true si lo puso
export async function envenenarObjetivo(op) {
  const cands = objetivosEnvenenables(op);
  if (!cands.length) { registro(N().sinObjetivosEnvenenar); return false; }
  let o = cands[0];
  if (cands.length > 1) {
    const id = await elegirOpcion({ titulo: T.unicas.envenenarObjetivo.nombre, quien: op.name, texto: N().envenenarTexto, porDefecto: null,
      opciones: cands.map(x => ({ id: x.id, etiqueta: x.id })) });
    o = cands.find(x => x.id === id);
    if (!o) return false;
  }
  const m = nuevoMarcador('envenenado', o.x, o.y, { equipo: op.team, datos: { objetivo: o.id } }, tray.marcadores);
  if (!m) return false;
  tray.marcadores = [...(tray.marcadores || []), m];
  registro(N().logEnvenenar(op.name, o.id));
  refrescar();
  return true;
}
// Un enemigo sin ficha de Terrotoxinas de ese bando que disputa un objetivo envenenado: gana esa ficha (el marcador deja de estar
// envenenado) y recibe 2D3 de daño
alMover.push(op => {
  if (!tray || !op.alive) return;
  for (const m of marcadoresDe('envenenado', tray.marcadores)) {
    if (op.team === m.equipo || !m.datos) continue;
    const o = OBJECTIVES.find(x => x.id === m.datos.objetivo);
    if (!o || !enRangoDe(op, o) || (op.terrotoxinas && op.terroDe === m.equipo)) continue;
    op.terrotoxinas = true; op.terroDe = m.equipo;
    tray.marcadores = tray.marcadores.filter(x => x !== m);
    const dano = Math.ceil(d6() / 2) + Math.ceil(d6() / 2);
    danarAgente(op, dano, d6);
    registro(N().logObjetivoEnvenenado(op.name, o.id, dano, !op.alive));
    if (!op.alive) revisar();
    refrescar();
  }
});

/* ---------- Robapieles: Arrancadle la piel ---------- */
// El agente elegido tampoco puede recoger marcadores ni hacer acciones de misión
vetoUnica.push((op, id) => tray && op.sinMarcadoresTP === tray.tp && UNICAS[id] && UNICAS[id].mision && id !== 'misionDejar' ? 'sinPiel' : null);
const candidatosArrancadle = (k, victima) => OPS.filter(e => e.alive && e.deployed !== false && e.team !== k.team && e.id !== victima.id
  && (opGap(e, k) <= 6 + 1e-9 || opGap(e, victima) <= 6 + 1e-9) && ven(k, e));
registrarDisparador({
  id: 'arrancadle', ardid: 'Arrancadle la piel', momento: 'incapacitado', gratis: true,
  quien: ctx => { const k = asesino(ctx.op); return k ? k.team : null; },
  condicion: ctx => { const k = asesino(ctx.op); return !!k && esAgenteGN(k, 'robapieles') && k.alive && !ctx.op.alive && enControl(k, ctx.op)
    && k.arrancadleTP !== tray.tp && candidatosArrancadle(k, ctx.op).length > 0; },
  efecto: async ctx => {
    const k = asesino(ctx.op), c = candidatosArrancadle(k, ctx.op);
    let e = c[0];
    if (c.length > 1) {
      const id = await elegirOpcion({ titulo: 'Arrancadle la piel', quien: k.name, texto: N().arrancadleTexto(k.name), porDefecto: e.id,
        opciones: c.map(x => ({ id: x.id, etiqueta: x.name, detalle: `${x.wounds}/${x.maxW}` })) });
      e = c.find(x => x.id === id) || e;
    }
    e.sinMarcadoresTP = tray.tp; k.arrancadleTP = tray.tp;
    registro(N().logArrancadle(k.name, e.name));
    refrescar();
  },
});

/* ---------- Ventrilokar: Imitación desconcertante ---------- */
// Contra un enemigo a 6″: una de tres opciones, cada una una vez por batalla. true si se hizo
export async function imitacion(op, t) {
  const usadas = op.imitaciones || [];
  const todas = [['lpa', N().imitaLpa], ['orden', N().imitaOrden], ['correr', N().imitaCorrer]].filter(([i]) => !usadas.includes(i));
  if (!todas.length) return false;
  const id = await elegirOpcion({ titulo: T.unicas.imitacionDesconcertante.nombre, quien: op.name, texto: N().imitaTexto(t.name), porDefecto: null,
    opciones: todas.map(([i, e]) => ({ id: i, etiqueta: e })) });
  if (!todas.some(([i]) => i === id)) return false;
  op.imitaciones = [...usadas, id];
  if (id === 'lpa') { aturdir(t, ['Stun'], 1); registro(N().logImitaLpa(op.name, t.name)); }
  else if (id === 'orden') { t.order = t.order === 'conceal' ? 'engage' : 'conceal'; registro(N().logImitaOrden(op.name, t.name, t.order === 'conceal' ? N().ocultarse : N().trabarse)); }
  else {
    registro(N().logImitaCorrer(op.name, t.name));
    ganchos.recolocar({ op: t, max: 3, lejos: null, texto: N().imitaPista(t.name), log: (n, d) => N().logImitaMovio(n, d) });   // tú lo mueves
  }
  return true;
}

/* ---------- etiquetas en la tarjeta del agente ---------- */
export function etiquetasNemesis(op) {
  const t = N();
  let h = '';
  if (op.trofeo) h += ` <span class="tag">${t.tagTrofeo}</span>`;
  if (tray && op.sinMarcadoresTP === tray.tp) h += ` <span class="tag warn">${t.tagSinMarcadores}</span>`;
  if (vocogritoBloquea(op)) h += ` <span class="tag warn">${t.tagVoco}</span>`;
  if (esAgenteGN(op, 'visionario') && op.alive) h += ` <span class="tag">${t.tagClarividencia(puntosClarividencia(op.team))}</span>`;
  return h;
}
