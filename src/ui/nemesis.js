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
 *    (Implacable; todos los IMPERIUM de la app son también ADEPTUS ASTARTES).
 *  - Predisposición homicida: tras incapacitar a un enemigo en su zona de control, un Cargar (hasta 3″) o un Correr gratis.
 *  - Luchador rastrero: al contraatacar, resuelve uno de sus éxitos antes del orden normal y ningún otro (golpea primero con
 *    un solo éxito).
 * Sin programar todavía: Vocogrito (bloquea una activación del rival) y Volver a la oscuridad (movimiento libre en medio de
 * otra activación): necesitan tocar el orden de activaciones.
 */
import { T } from '../i18n/es.js';
import { registrarDisparador } from '../game/disparadores.js';
import { ajustesArma, clasificarAtaque, d6 } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { foesNear } from '../engine/engage.js';
import { opGap, opR } from '../engine/geometry.js';
import { OPS } from '../engine/world.js';
import { alMover, alcanceArma, blancoValidoCon, vetosRetroceder } from '../game/acciones.js';
import { activacionesDe, bajoAventajado, cepoDeCadena, cercaDeTerrenoPesado, conectarReglasNemesis, esGarraNemesis, esImperium, fallos, ganaTrofeo, repetirFallos, unosFijos } from '../game/nemesis.js';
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
      reclasificar: () => { Object.assign(roll, clasificarAtaque(roll.dice, hit, w.rules)); e.pools[k].crit = roll.crit; e.pools[k].norm = roll.norm + ((e.acc || [])[k] || 0); } };
  }
  if (k !== 0 || !ctx.atk || !ctx.w) return null;
  return { op: ctx.a, rival: ctx.b, roll: ctx.atk, hit: ctx.hit, rules: ctx.w.rules, die: ctx.die,
    reclasificar: () => Object.assign(ctx.atk, clasificarAtaque(ctx.atk.dice, ctx.hit, ctx.w.rules)) };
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
export function alIncapacitar(killer, victim) {
  if (!killer || !victim || victim.alive) return;
  victim.incapacitadoPor = killer.id;
  if (ganaTrofeo(killer, victim)) registro(N().logTrofeo(killer.name));
}
// Predisposición homicida (1 PM): se ofrece en la ventana 'incapacitado' (src/ui/panels.js: revisarFinal)
registrarDisparador({
  id: 'predisp', ardid: A.predisp, momento: 'incapacitado',
  quien: ctx => { const k = asesino(ctx.op); return k ? k.team : null; },
  condicion: ctx => { const k = asesino(ctx.op); return !!k && esGarraNemesis(k) && k.alive && !ctx.op.alive && opGap(k, ctx.op) <= CTRL + 1e-9; },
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
