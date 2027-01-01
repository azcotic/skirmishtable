/**
 * Los Rastreadores en la partida: ganchos sobre tiradas, ventanas, ardides, equipo y acciones únicas. Las reglas puras (fichas de marcador
 * telemétrico, drones, Arte de la guerra) están en src/game/rastreadores.js; lo que se ve en el mapa y los botones de la barra, en
 * src/ui/rastreadores-mapa.js; la computadora, en src/ui/rastreadores-ia.js. Textos en src/i18n/es.js (T.rastreadores, T.ardidDesc, T.equipo, T.unicas).
 *
 * Ardides de estrategia: Barrido de reconocimiento (inicio.js abre el mapa: cada uno corre o se queda), Fuego de supresión, Vínculo y ¡A cubierto!
 *   (cambian el arma o la salvación).
 * De tiroteo: Una causa valiosa (ventana al empezar la fase), Fuego de apoyo (al disparar a quien pelea con los tuyos), Protocolos de salvamento (al
 *   elegir blanco) y Descarga a bocajarro (al contraatacar).
 * Equipo: Visor de análisis (al elegir blanco, o para que lo sea), Marcador de alta intensidad y Enlace orbital (al marcar) y Granada fotónica.
 * Lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea, como en los demás comandos.
 */
import { OPS } from '../engine/world.js';
import { TEAMNAME, WPN } from '../config.js';
import { d6, defensorPrimero, distanciaRegla, ignoraDadoNormal, sinRepetirTodo } from '../engine/dice.js';
import { aturdir, noCae } from '../engine/efectos.js';
import { enControl } from '../engine/control.js';
import { SHOT_KINDS } from '../engine/shots.js';
import { RULES } from '../rules/index.js';
import { ajustesCoste, alMover, blancoConArdid, blancoValidoCon, buscadoraAplica, enZonaDeControl, vetoAccion } from '../game/acciones.js';
import { MOMENTOS, activar, registrarDisparador } from '../game/disparadores.js';
import { UNICAS, filtrosUnica, objetivosUnica, paExtraUnica, paUnica, ponerEfecto, puedeUnica, unicasExtra, vetoUnica } from '../game/unicas.js';
import { darApoyo } from '../game/kommandos.js';
import { lpaBloqueado } from '../game/nemesis.js';
import * as X from '../game/rastreadores.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { ganchos } from './saurios-plan.js';
import { elegirOpcion, ensenarDado } from './tirada.js';
import { sonar } from './sonido.js';

const A = X.ARDID_RA, N = () => T.rastreadores;
const { esRA, claveRA, esDronRA, raNoDron, enMesa, equipoRA, usosPI, gastarPI } = X;
export const COSTE_RA = 1, MAX_ALTA = 2;

let tray = null;
// lo que presta panels.js (así no hay ciclos al cargar)
export const h = { registro: () => {}, hint: () => {}, snapshot: () => {}, redibujar: () => {}, refrescar: () => {}, enLinea: () => false, controla: () => true, ventana: async () => [],
  asentado: async () => {}, terminar: () => {}, accionesMision: () => [], hacerMision: async () => false };
export function conectarRA(t, ayudas) { tray = t; Object.assign(h, ayudas); X.conectarReglasRA(t); }
export const trayRA = () => tray;
export const contar = (t, golpe = true) => h.registro(t, golpe, true);       // al registro y en un aviso en pantalla
export const ardidLibreRA = (s, n, coste = COSTE_RA) => !!tray && !((tray.ardidesT || [])[s] || []).includes(n) && tray.cp[s] >= coste;
const volver = () => ({ id: 'no', etiqueta: T.vespid.volver });
const vida = o => `${o.wounds}/${o.maxW} H`;
const conFichas = o => o.marcasRA ? `${vida(o)} · ${N().fichas(o.marcasRA)}` : vida(o);
const etiqueta = o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: vida(o) });

/* =========================================== lo que puede y no puede cada uno =========================================== */
const PROPIAS_DRON = ['marcadorRA', 'induccionRA'];          // las de su ficha: las demás, solo con Pilotaje remoto
const yaPilotada = (op, que) => !!op.pilotoRA && (op.pilotoRA.hechas || []).includes(que);
ajustesCoste.push((op, accion) => op.pilotoRA && accion === 'fallBack' ? 1 : undefined);      // la acción libre no cuesta PA: cabe cualquiera
vetoAccion.push((op, accion) => yaPilotada(op, accion) ? 'pilotajeRepetida' : null);
const marcables = op => X.rivales(op.team).filter(e => (e.marcasRA || 0) < X.MAX_MARCAS && X.puedeMarcarA(op, e));
filtrosUnica.marcadorRA = (op, e) => (e.marcasRA || 0) < X.MAX_MARCAS && X.puedeMarcarA(op, e);
filtrosUnica.senalRA = (op, t) => !t.apoyo;
filtrosUnica.granadaFotonicaRA = (op, t) => t.fotonesXV === undefined || t.fotonesXV !== (t.activaciones || 0);
const orbitalListo = op => equipoRA(op.team, 'orbitalRA') && !usosPI('orbitalRA', op.team) && marcables(op).length > 0;
export const objetivosRA = (op, id) => objetivosUnica(op, id, OPS, X.ve);
export const heridosBotiquin = op => OPS.filter(o => enMesa(o) && o.team === op.team && raNoDron(o) && o.wounds < o.maxW && o.sanitarioTP !== tray.tp && (o.id === op.id || enControl(op, o)));
export const dronesDe = s => X.suyos(s).filter(esDronRA);
vetoUnica.push((op, id) => {
  if (!esRA(op) || !UNICAS[id] || !tray) return null;
  if (esDronRA(op) && !op.pilotoRA && !PROPIAS_DRON.includes(id)) return 'dronRA';
  if (yaPilotada(op, 'unica:' + id)) return 'pilotajeRepetida';
  if (id === 'marcadorRA') {
    if (claveRA(op) !== 'shasla' && enZonaDeControl(op, OPS).length) return 'enZonaDeControl';
    if (!objetivosRA(op, id).length && !orbitalListo(op)) return op.disparoA && !X.puedeMarcarA(op, {}) ? 'marcadorBlanco' : 'marcadorNadie';
  }
  if (id === 'pilotajeRA' && !dronesDe(op.team).length) return 'pilotajeNadie';
  if (id === 'botiquinRA' && !heridosBotiquin(op).length) return 'sinHeridos';
  if (id === 'granadaFotonicaRA' && usosPI('fotonicaRA', op.team)) return 'yaEsePI';
  return null;
});
paExtraUnica.push((op, id) => op.pilotoRA && UNICAS[id].pa > 1 ? 1 - UNICAS[id].pa : 0);      // la acción libre de un dron pilotado: cabe cualquiera
unicasExtra.push(op => X.sabeMarcar(op) && !esDronRA(op) && equipoRA(op.team, 'fotonicaRA') ? ['granadaFotonicaRA'] : []);

/* =========================================== Marcador telemétrico =========================================== */
// Pone las fichas y cuenta qué ganan los tuyos. n: cuántas; orbital: sin verlo
function aplicarMarca(op, t, n, orbital = false) {
  const puso = X.darMarcas(t, n), otros = orbital ? [] : X.analizados(op, t).filter(o => X.darMarcas(o, 1));
  if (!op.pilotoRA) op.marcoA = t.id;
  contar(N().logMarca(op.name, t.name, puso, t.marcasRA, orbital), false);
  if (otros.length) h.registro(N().logAnalizar(op.name, otros.map(o => o.name).join(', ')), true);
  sonar('ardid');
}
// Cuántas fichas pone ahora `op` sin preguntar: el MV7, dos; con el Marcador de alta intensidad, dos
const altaLista = (op, t) => claveRA(op) !== 'telemetrico' && equipoRA(op.team, 'altaIntensidadRA') && usosPI('altaRA', op.team) < MAX_ALTA && (t.marcasRA || 0) < X.MAX_MARCAS - 1;
// t: el enemigo ya elegido (la computadora); alta: con el Marcador de alta intensidad; gratis: no gasta PA (Pilotaje de la computadora)
export async function marcar(op, t = null, { alta = null, orbital = false, gratis = false } = {}) {
  const U = T.unicas.marcadorRA, s = op.team;
  if (!t) {
    const c = objetivosRA(op, 'marcadorRA').sort((a, b) => (b.marcasRA || 0) - (a.marcasRA || 0)), con = orbitalListo(op);
    const id = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(o => ({ ...etiqueta(o), detalle: conFichas(o) })),
      ...(con ? [{ id: 'orbital', etiqueta: T.equipo.nombre.orbitalRA, detalle: N().orbitalDet }] : []), volver()] });
    if (id === 'orbital') {
      const l = marcables(op), e = await elegirOpcion({ titulo: T.equipo.nombre.orbitalRA, quien: op.name, texto: N().orbitalElige, porDefecto: 'no', opciones: [...l.map(o => ({ ...etiqueta(o), detalle: conFichas(o) })), volver()] });
      t = l.find(o => o.id === e); orbital = true;
    } else t = c.find(o => o.id === id);
    if (!t) return false;
    if (!orbital && altaLista(op, t)) {
      const q = await elegirOpcion({ titulo: U.nombre, quien: `${op.name} → ${t.name}`, texto: N().altaTexto(MAX_ALTA - usosPI('altaRA', s)), porDefecto: 'uno',
        opciones: [{ id: 'dos', etiqueta: N().fichas(2), detalle: T.equipo.nombre.altaIntensidadRA }, { id: 'uno', etiqueta: N().fichas(1), detalle: N().altaGuardar }, volver()] });
      if (q === 'no') return false;
      alta = q === 'dos';
    }
  } else if (alta === null) alta = !orbital && altaLista(op, t);
  h.snapshot();
  if (!gratis) pagar(op, 'marcadorRA');
  if (orbital) gastarPI('orbitalRA', s);
  if (alta && !orbital) gastarPI('altaRA', s);
  aplicarMarca(op, t, orbital ? 1 : alta ? 2 : X.fichasDe(op), orbital);
  h.redibujar();
  return true;
}
// Quien lleva fichas pierde una al moverse en su activación
alMover.push(op => { if (X.quitarMarca(op)) h.registro(N().logPierde(op.name, op.marcasRA)); });

/* =========================================== las demás acciones únicas =========================================== */
const pagar = (op, id) => { op.ap -= paUnica(op, id); op.used.push('unica:' + id); };
// t: el objetivo ya elegido (la computadora)
export async function usarUnicaRA(op, id, t = null, mas = {}) {
  if (id === 'marcadorRA') return marcar(op, t, mas);
  const U = T.unicas[id];
  if (id === 'induccionRA') {
    h.snapshot(); pagar(op, id);
    ponerEfecto(op, id, op, OPS);
    if (op.pilotoRA) op.fx[op.fx.length - 1].act -= 1;      // hasta que empiece su próxima activación, no la que viene después
    contar(N().logInduccion(op.name), false); sonar('ardid'); h.redibujar();
    return true;
  }
  if (id === 'pilotajeRA') return pilotar(op);
  const c = id === 'botiquinRA' ? heridosBotiquin(op) : objetivosRA(op, id);
  if (!c.length) { h.hint(T.unicas.sinObjetivos); return false; }
  if (!t) {
    const k = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...c.map(o => ({ ...etiqueta(o), detalle: `${vida(o)} · ${T.ficha.stat.lpa} ${o.apl}` })), volver()] });
    t = c.find(o => o.id === k);
  }
  if (!t) return false;
  h.snapshot();
  pagar(op, id);
  if (id === 'senalRA') { contar(darApoyo(t, lpaBloqueado(t)) ? N().logSenal(op.name, t.name) : N().logSenalNada(t.name)); sonar('ardid'); }
  if (id === 'interferirRA') { contar(aturdir(t, ['Stun'], 1) ? N().logInterferir(op.name, t.name) : N().logInterferirNada(t.name)); sonar('ardid'); }
  if (id === 'granadaFotonicaRA') {
    const v = d6(), ok = v >= 3;
    gastarPI('fotonicaRA', op.team);
    if (ok) t.fotonesXV = t.activaciones || 0;             // la misma ficha que la granada de fotones de las XV26
    h.registro(N().logFotonica(op.name, t.name, v, ok), ok); h.redibujar();
    await ensenarDado({ titulo: U.nombre, quien: `${op.name} → ${t.name}`, dados: [v], exito: () => ok, ok, texto: ok ? T.xv26.fotonesSi : T.xv26.fotonesNo });
  }
  if (id === 'botiquinRA') {
    const ds = [d6(), d6()].map(v => Math.ceil(v / 2)), total = ds[0] + ds[1], antes = t.wounds;
    t.wounds = Math.min(t.maxW, t.wounds + total);
    h.registro(N().logBotiquin(op.name, t.name, total, t.wounds - antes), true); h.redibujar();
    await ensenarDado({ titulo: U.nombre, quien: `${op.name} → ${t.name}`, dados: ds, texto: N().cura(t.wounds - antes, t.wounds, t.maxW) });
  }
  h.redibujar();
  return true;
}

/* ---------- Pilotaje remoto: el dron hace una acción libre en plena activación del Controlador ----------
 * El PA se gasta cuando el dron la hace; si el Controlador hace otra cosa antes, o elige a otro dron, no cuesta nada. */
const hechasCon = (c, d) => (c.pilotadasRA || []).filter(x => x.startsWith(d.id + ':')).map(x => x.slice(d.id.length + 1));
async function pilotar(op) {
  const l = dronesDe(op.team), U = T.unicas.pilotajeRA;
  const id = await elegirOpcion({ titulo: U.nombre, quien: op.name, texto: U.corto, porDefecto: 'no', opciones: [...l.map(etiqueta), volver()] });
  const d = l.find(o => o.id === id);
  if (!d) return false;
  cerrarPilotajes(op.id);
  h.snapshot();
  d.pilotoRA = { de: op.id, n: op.used.length, hechas: hechasCon(op, d), prev: { ready: !!d.ready, ap: d.ap, used: [...(d.used || [])], disparadas: d.disparadas || [] } };
  Object.assign(d, { ready: true, ap: 1, used: [], disparadas: [], grupo: 'ra' + op.id }); op.grupo = 'ra' + op.id;
  state.sel = d; state.target = null;
  h.registro(N().logPilota(op.name, d.name)); h.redibujar(); h.hint(N().pilotaPista(d.name));
  return true;
}
export function cerrarPilotajes(forzar = null) {
  for (const d of OPS) {
    const p = d.pilotoRA;
    if (!p) continue;
    const c = OPS.find(o => o.id === p.de), hizo = (d.used || [])[0], roto = forzar === p.de || !d.alive || !c || !c.alive || !c.ready || c.used.length > p.n;
    if (!hizo && !roto) continue;
    Object.assign(d, { ready: p.prev.ready, ap: p.prev.ready ? p.prev.ap : 0, used: [...p.prev.used], disparadas: p.prev.disparadas });
    delete d.grupo; delete d.pilotoRA;
    if (!c) continue;
    delete c.grupo;
    if (hizo && c.ready) { c.ap -= UNICAS.pilotajeRA.pa; c.used.push('unica:pilotajeRA'); c.pilotadasRA = [...(c.pilotadasRA || []), d.id + ':' + hizo]; }
    if (state.sel === d && c.alive && c.ready) { state.sel = c; state.target = null; }
  }
}

/* =========================================== al elegir blanco =========================================== */
const conVisor = (a, b) => raNoDron(a) && equipoRA(a.team, 'visorRA') && !usosPI('visorRA', a.team) && !a.visorRA && X.marcasDe(a.team, b) > 0 && X.marcasDe(a.team, b) < X.MAX_MARCAS;
function usarVisor(a, b) { a.visorRA = b.id; gastarPI('visorRA', a.team); contar(N().logVisor(a.name, b.name, X.marcasPara(a, b)), false); }
registrarDisparador({
  id: 'visorRA', ardid: 'Visor de análisis de tiro', momento: 'elegirBlanco', gratis: true, deFicha: true,
  quien: ctx => ctx.a.team, condicion: ctx => !ctx.combate && ctx.a.team !== ctx.b.team && X.deFicha(WPN[ctx.a.weapon]) && conVisor(ctx.a, ctx.b), ia: () => true,
  efecto: ctx => { usarVisor(ctx.a, ctx.b); ctx.reevaluar = true; },
});
// Un disparo que solo vale con el Visor (4 o 5 fichas: Buscadora) o con Fuego de apoyo (amigos trabados con el blanco, a 6″ o menos)
const valeVisor = (a, w, sh) => !!sh && sh.kind === 'concealed' && X.deFicha(w) && conVisor(a, sh.target) && blancoValidoCon(w, { ...sh, tirador: { ...a, visorRA: sh.target.id } });
const valeApoyo = (a, w, sh) => { if (!ardidLibreRA(a.team, A.apoyo)) return false; const s = X.conApoyo(a, sh); return !!s && !!w && w.type === 'R' && blancoValidoCon(w, s); };
export const valeConRA = (a, w, sh) => esRA(a) && !!sh && !!sh.target && sh.target.team !== a.team && !h.enLinea() && (valeVisor(a, w, sh) || valeApoyo(a, w, sh));
blancoConArdid.push((op, w, sh) => valeConRA(op, w, sh));
// Lo pregunta y lo paga. Devuelve true si se sigue adelante (quien llama vuelve a juzgar el disparo), false si lo deja
export async function usarAyudaRA(a, w, sh) {
  if (!esRA(a) || !sh || SHOT_KINDS[sh.kind].valid || buscadoraAplica(w, sh) || !valeConRA(a, w, sh)) return true;
  const visor = valeVisor(a, w, sh), b = sh.target, titulo = visor ? T.equipo.nombre.visorRA : A.apoyo;
  if (!esDeLaIA(a.team)) {
    const id = await elegirOpcion({ titulo, quien: a.name, texto: visor ? N().visorTexto(b.name) : N().apoyoTexto(b.name), porDefecto: 'no', opciones: [{ id: 'si', etiqueta: visor ? N().visorSi : N().apoyoSi, detalle: visor ? N().visorDet : T.colocar.pm(COSTE_RA) }, volver()] });
    if (id !== 'si') return false;
  }
  if (visor) usarVisor(a, b);
  else {
    if (!activar(tray, a.team, A.apoyo, false, COSTE_RA)) return false;
    a.apoyoRA = b.id; h.registro(T.ventanaArdid.log(TEAMNAME[a.team], A.apoyo, COSTE_RA), true); sonar('ardid');
  }
  h.refrescar();
  return true;
}
// Marcó a otro en esta activación: solo puede disparar al marcado. El motivo, o null
export const motivoMarcado = (a, b) => X.vedadoRA(a, b) ? N().soloMarcado((OPS.find(o => o.id === a.marcoA) || {}).name || a.marcoA) : null;
// Protocolos de salvamento: un dron cercano pasa a ser el blanco, con la cobertura y el ofuscado del original
const arma = ctx => WPN[ctx.a.weapon] || { rules: [] };
// gratis con el Controlador en la mesa o si el elegido es el MV4; los demás cuestan 1 PM
const gratisCon = (s, d) => !!X.deClave(s, 'controlador') || claveRA(d) === 'defensa';
const escudos = b => X.escoltas(b).filter(d => gratisCon(b.team, d) || tray.cp[b.team] >= COSTE_RA);
registrarDisparador({
  id: 'salvamentoRA', ardid: A.salvamento, momento: 'elegirBlanco', coste: ctx => escudos(ctx.b).some(d => gratisCon(ctx.b.team, d)) ? 0 : COSTE_RA,
  quien: ctx => ctx.b.team,
  condicion: ctx => !ctx.combate && ctx.a.team !== ctx.b.team && raNoDron(ctx.b) && !distanciaRegla(arma(ctx).rules, 'Blast') && !distanciaRegla(arma(ctx).rules, 'Torrent') && escudos(ctx.b).length > 0,
  ia: ctx => { const w = arma(ctx), d = X.escoltas(ctx.b)[0]; return !!d && ctx.b.wounds <= 3 * Math.max(w.dmgN || 0, w.dmgC || 0); },
  efecto: async ctx => {
    // si alguno es gratis, todavía no se pagó nada y los demás cuestan su PM; si no, el PM ya está pagado y valen todos
    const s = ctx.b.team, todos = X.escoltas(ctx.b), libre = todos.some(d => gratisCon(s, d)), orden = ['defensa', 'combate', 'reconocimiento', 'antigravedad', 'acelerador', 'telemetrico'];
    const c = (libre ? escudos(ctx.b) : todos).sort((x, y) => orden.indexOf(claveRA(x)) - orden.indexOf(claveRA(y)) || y.wounds - x.wounds);
    let d = c[0];
    if (c.length > 1 && !esDeLaIA(s)) {
      const id = await elegirOpcion({ titulo: A.salvamento, quien: ctx.b.name, texto: T.xv26.salvamentoElige, porDefecto: d.id, opciones: c.map(o => ({ ...etiqueta(o), detalle: `${vida(o)} · ${gratisCon(s, o) ? N().sinPM : T.colocar.pm(COSTE_RA)}` })) });
      d = c.find(o => o.id === id) || d;
    }
    if (libre && !gratisCon(s, d)) tray.cp[s] -= COSTE_RA;     // se abrió gratis por el MV4, pero eligió a otro
    ctx.sustituto = d; ctx.primero = true;
    contar(T.xv26.logSalvamento(d.name, ctx.b.name));
  },
});
// Mientras se resuelve el disparo de `a` contra `b`: quiénes son sus blancos (¡Sanitario!) y el principal (Fuego de supresión)
let blancos = null;
export function empezarDisparoRA(a, b, ids) {
  blancos = ids; X.fijarPrincipal(a, b);
  for (const o of OPS) if (o.protegidoRA) delete o.protegidoRA;      // solo valía para la acción en que se salvó
  if (esRA(a) && !a.pilotoRA) a.disparoA = b.id;
  if (X.suprimido(a, b)) contar(N().logSupresion(a.name), false);
}
export function finDisparoRA(a) {
  blancos = null; X.fijarPrincipal(null);
  if (a) { delete a.visorRA; delete a.apoyoRA; }
}
sinRepetirTodo.push((a, b) => !!blancos && X.suprimido(a, b));
// Lo que contó en la tirada, para el registro y los sellos de la escena de combate
export const notasRA = (a, b, w) => !esRA(a) || !b || a.team === b.team ? [] : [X.deFicha(w) && X.marcasPara(a, b) ? `marcasRA:${X.marcasPara(a, b)}` : '', w.induccion && X.acelerado(a) ? 'induccionRA' : ''].filter(Boolean);

/* =========================================== al recibir daño =========================================== */
// Generador de escudos (MV4): una vez por punto de inflexión ignora un dado de daño normal. En línea, solo
const conEscudo = b => claveRA(b) === 'defensa' && b.escudoTP !== (tray && tray.tp);
registrarDisparador({
  id: 'escudoRA', ardid: 'Generador de escudos', momento: 'recibirDano', gratis: true, deFicha: true,
  quien: ctx => ctx.b.team, condicion: ctx => conEscudo(ctx.b) && ctx.normales > 0 && ctx.w.dmgN > 0 && ctx.r.dmg > 0, ia: () => true,
  efecto: ctx => { ctx.b.escudoTP = tray.tp; ctx.r.dmg = Math.max(0, ctx.r.dmg - ctx.w.dmgN); ctx.r.notes.push('escudoRA'); h.registro(N().logEscudo(ctx.b.name), true); },
});
ignoraDadoNormal.push((b, n, what) => {
  if (!h.enLinea() || (!conEscudo(b) && !what.escudoRA)) return null;
  what.escudoRA = true; b.escudoTP = tray.tp;
  return { ignora: 1, nota: 'escudoRA' };
});
// ¡Sanitario!: el que iba a caer se queda con 1 herida, y lo que queda de acción no lo incapacita
const salvados = [];
let peleando = false;      // mientras se aplica el daño de un combate (panels.js)
export const enPelea = si => { peleando = si; };
noCae.push(op => {
  if (!X.SANITARIOS.some(r => r.ampara(op))) return null;
  if (op.protegidoRA) { op.wounds = 1; op.alive = true; return N().sanitarioSigue; }
  if (op.sinSanitario) return null;
  const s = peleando ? null : X.sanitarioPara({ ...op, alive: true }, blancos || []);      // quien cae peleando está trabado: no vale
  if (!s) { op.sinSanitario = true; return null; }           // se mira solo en el momento de caer
  gastarPI('sanitarioRA', op.team);
  op.wounds = 1; op.alive = true; op.protegidoRA = true; op.sanitarioTP = tray.tp;
  for (const o of [s, op]) if (!o.reanimarAPL) {
    o.reanimarAPL = true; o.apl = Math.max(1, o.apl - 1);
    if (o.ready && !(o.used || []).length && o.ap > o.apl) o.ap = o.apl;
  }
  salvados.push({ id: op.id, de: s.id });
  return N().sanitarioLog(s.name);
});
// Después de la acción: el salvado corre gratis si quiere, hasta la zona de control del sanitario. Si era su activación, se termina
export async function trasSanitarioRA() {
  if (blancos || !salvados.length) return;
  for (const x of salvados.splice(0)) {
    const b = OPS.find(o => o.id === x.id), s = OPS.find(o => o.id === x.de);
    if (!b) continue;
    delete b.protegidoRA;
    if (!b.alive || !s) continue;
    contar(N().logSanitario(s.name, b.name)); sonar('ardid');
    const suya = b.ready && !b.pilotoRA && (b.used || []).length > 0;
    if (!h.enLinea() && !esDeLaIA(b.team) && s.alive && ganchos.recolocar && !enZonaDeControl(b, OPS).length) {
      const antes = state.sel;
      await h.asentado();
      await new Promise(fin => ganchos.recolocar({ op: b, max: RULES.moves.secondary.allow(b), valida: aqui => enControl(aqui, s) ? null : 'sanitarioSitio', texto: N().sanitarioPista(b.name, s.name), log: N().logSanitarioCorre, alTerminar: fin }));
      if (antes && antes.alive) state.sel = antes;
    }
    if (suya && b.alive && b.ready) h.terminar(b);
    h.redibujar();
  }
}

/* =========================================== Descarga a bocajarro =========================================== */
MOMENTOS.push('contraatacar', 'inicioTiroteo');
const PROMEDIO = k => { const w = WPN[k]; return w.atk * (7 - w.hit) * (w.dmgN + (w.rules.some(r => /^Lethal/.test(r)) ? 1 : 0)); };
registrarDisparador({
  id: 'bocajarroRA', ardid: A.bocajarro, momento: 'contraatacar',
  quien: ctx => ctx.b.team, condicion: ctx => raNoDron(ctx.b) && ctx.a.team !== ctx.b.team && X.bocajarros(ctx.b).length > 0 && X.estabaLibre(ctx.a, ctx.b),
  ia: () => true,
  efecto: async ctx => {
    const b = ctx.b, c = X.bocajarros(b).sort((x, y) => PROMEDIO(y) - PROMEDIO(x));
    let k = c[0];
    if (c.length > 1 && !esDeLaIA(b.team)) {
      const id = await elegirOpcion({ titulo: A.bocajarro, quien: b.name, texto: N().bocaElige, porDefecto: k, opciones: c.map(q => ({ id: q, etiqueta: WPN[q].name, detalle: `${WPN[q].atk}A ${WPN[q].hit}+ ${WPN[q].dmgN}/${WPN[q].dmgC}` })) });
      if (c.includes(id)) k = id;
    }
    ctx.what.wb = k;
    b.bocaRA = !!(b.ready && b.order === 'engage' && WPN[k].induccion);
    contar(N().logBocajarro(b.name, WPN[k].name, b.bocaRA));
  },
});
defensorPrimero.push((a, b) => !!b.bocaRA);
export const finCombateRA = b => { if (b) delete b.bocaRA; };

/* =========================================== Una causa valiosa =========================================== */
// Una acción libre de misión, como si estuviera activado y sin haber hecho nada, solo mientras se consulta o se hace
function enPrestado(o, f) {
  const antes = { ready: o.ready, ap: o.ap, used: o.used, reaccion: o.reaccion }, vuelve = () => Object.assign(o, antes);
  Object.assign(o, { ready: true, ap: 2, used: [], reaccion: false });
  let r;
  try { r = f(o); } catch (e) { vuelve(); throw e; }
  return r && r.finally ? r.finally(vuelve) : (vuelve(), r);
}
const misionesDe = o => enPrestado(o, x => h.accionesMision(x).filter(id => id !== 'misionDejar' && puedeUnica(x, id, OPS, tray).ok));
export const puedenCausa = s => X.suyos(s).filter(o => raNoDron(o) && misionesDe(o).length);
registrarDisparador({
  id: 'causaRA', ardid: A.causa, momento: 'inicioTiroteo',
  quien: ctx => ctx.bando, condicion: ctx => X.juegaRA(ctx.bando) && puedenCausa(ctx.bando).length > 0, ia: () => true,
  efecto: async ctx => {
    const c = puedenCausa(ctx.bando), ia = esDeLaIA(ctx.bando);
    let o = c[0];
    if (c.length > 1 && !ia) { const id = await elegirOpcion({ titulo: A.causa, quien: TEAMNAME[ctx.bando], texto: N().causaElige, porDefecto: o.id, opciones: c.map(x => ({ id: x.id, etiqueta: `${x.id} ${x.name}`, detalle: misionesDe(x).map(a => T.unicas[a].nombre).join(' · ') })) }); o = c.find(x => x.id === id) || o; }
    const l = misionesDe(o);
    let acc = l[0];
    if (l.length > 1 && !ia) { const id = await elegirOpcion({ titulo: A.causa, quien: o.name, texto: N().causaQue, porDefecto: acc, opciones: l.map(a => ({ id: a, etiqueta: T.unicas[a].nombre })) }); if (l.includes(id)) acc = id; }
    contar(N().logCausa(o.name), false);
    await enPrestado(o, x => h.hacerMision(x, acc));
    h.redibujar();
  },
});

/* =========================================== fase de estrategia =========================================== */
// Arte de la guerra (Shas'ui): uno por punto de inflexión, y cada uno una vez por batalla. Se puede cambiar hasta que empiece el tiroteo
export const tieneArte = s => X.juegaRA(s) && !!X.deClave(s, 'shasui');
export const arteDelPI = s => { const t = tray && (tray.arteRA || [])[s]; return t && t.tp === tray.tp ? t.que : null; };
export function elegirArte(s, que) {
  const ya = arteDelPI(s), usados = ((tray.arteUsadaRA || [])[s] || []).filter(x => x !== ya);
  if (!tieneArte(s) || (que !== ya && usados.includes(que))) return false;
  h.snapshot();
  const quita = que === ya, pon = (k, v) => { tray[k] = [0, 1].map(i => i === s ? v : (tray[k] || [])[i] ?? null); };
  pon('arteRA', quita ? null : { tp: tray.tp, que }); pon('arteUsadaRA', quita ? usados : [...usados, que]);
  h.registro(quita ? N().logArteNo(TEAMNAME[s]) : N().logArte(TEAMNAME[s], que)); if (!quita) sonar('ardid');
  h.redibujar();
  return true;
}
// Por qué no se puede usar ahora un ardid de estrategia, o null
export function motivoEstrategiaRA(s, n) {
  if (!X.juegaRA(s) || n !== A.barrido) return null;
  return tray.tp <= 1 ? N().barridoPrimero : X.bordesRA(s).some(b => X.juntoABorde(s, b).length) ? null : N().barridoNadie;
}
// Barrido de reconocimiento: se elige un borde y cada uno de los que están a 6″ corre gratis, en el orden que quieras. false si nadie se movió
export async function barrido(s) {
  const l = X.bordesRA(s).map(b => ({ b, ops: X.juntoABorde(s, b) })).filter(x => x.ops.length);
  if (!l.length || !ganchos.recolocar) return false;
  let e = l[0];
  if (l.length > 1) { const id = await elegirOpcion({ titulo: A.barrido, quien: TEAMNAME[s], texto: N().barridoElige, porDefecto: 'no', opciones: [...l.map(x => ({ id: x.b.id, etiqueta: N().borde[x.b.id], detalle: x.ops.map(o => o.name).join(', ') })), volver()] }); e = l.find(x => x.b.id === id); }
  if (!e) return false;
  let quedan = [...e.ops], hubo = false;
  while (quedan.length) {
    const id = await elegirOpcion({ titulo: A.barrido, quien: N().borde[e.b.id], texto: N().barridoQuien, porDefecto: 'fin', opciones: [...quedan.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}` })), { id: 'fin', etiqueta: N().barridoFin }] });
    const o = quedan.find(x => x.id === id);
    if (!o) break;
    let corrio = false;
    await new Promise(fin => ganchos.recolocar({ op: o, max: RULES.moves.secondary.allow(o), valida: aqui => X.acabaEnBorde(s, aqui, aqui.x, aqui.y) ? null : 'barridoSitio', texto: N().barridoPista(o.name), log: N().logBarrido, alAterrizar: () => { corrio = true; }, alTerminar: fin }));
    await h.asentado();
    if (corrio) { hubo = true; quedan = quedan.filter(x => x !== o); }
  }
  state.sel = null; h.redibujar();
  return hubo;
}
// Pantalla de ardides de tiroteo (inicio.js): los cuatro salen solos en su ventana; aquí se dice cuándo
export const motivoArdidRA = (lado, nombre) => X.juegaRA(lado) && Object.values(A).includes(nombre) && N().cuando[nombre] ? N().cuando[nombre] : null;

/* =========================================== activarse y terminar =========================================== */
// Veterano (Aguerrido): antes de su primera acción, usa el otro Arte de la guerra en lugar del elegido
export const puedeVeterano = op => claveRA(op) === 'aguerrido' && op.alive && op.ready && !op.reaccion && !(op.used || []).length && !!arteDelPI(op.team);
export function alternarVeterano(op) {
  const act = op.activaciones || 0;
  h.snapshot();
  if (op.veteranoRA === act) delete op.veteranoRA; else op.veteranoRA = act;
  const que = X.arteDe(op);
  h.hint(N().veterano(que)); h.registro(N().logVeterano(op.name, que)); h.redibujar();
}
// Lo que se acaba al terminar cualquier activación o reacción (terminarActivacion, panels.js; antes de contar la activación)
export function finActivacionRA(op) {
  cerrarPilotajes(op.id);
  finDisparoRA(op);
  for (const k of ['marcoA', 'disparoA', 'veteranoRA', 'pilotadasRA', 'bocaRA']) delete op[k];
}
// Terminó la activación de un Shas'la: su bando activa a otro antes que el rival
export function encadenarRA(op) {
  if (!tray || op.reaccion || !X.encadenar(op)) return false;
  contar(N().logCadena(TEAMNAME[op.team]), false);
  return true;
}

// Antes de cada pintado: el dron que ya hizo su acción libre vuelve a como estaba
export const vigilarRA = () => cerrarPilotajes();
// Al empezar una partida
export function prepararRA(esGranada) {
  for (const k of ['arteRA', 'arteUsadaRA', 'visorRA', 'altaRA', 'orbitalRA', 'fotonicaRA', 'sanitarioRA']) tray[k] = [null, null];
  delete tray.cadenaRA; blancos = null; salvados.length = 0; X.fijarPrincipal(null);
  X.quitarGranadasRA(OPS, esGranada);
}
// Lo que se ve de cada agente, suyo o enemigo: [{ id, n?, titulo, texto }] (marcas de la ficha, iconos de la franja y etiquetas)
export function estadosRA(op) {
  if (!tray || !enMesa(op)) return [];
  const E = N().estado, out = [], n = X.marcasDe(1 - op.team, op);
  if (n) out.push({ id: 'marcas', n, titulo: N().fichas(n), texto: N().queDan(n) });
  const arte = X.arteDe(op);
  if (arte) out.push({ id: arte, titulo: N().arte[arte], texto: N().arteDesc[arte] });
  if (X.acelerado(op)) out.push({ id: 'induccion', titulo: E.induccion[0], texto: E.induccion[1] });
  if (X.acelerando(op)) out.push({ id: 'acelera', titulo: E.acelera[0], texto: E.acelera[1] });
  if (X.frenado(op)) out.push({ id: 'gravedad', titulo: E.gravedad[0], texto: E.gravedad[1] });
  if (X.activoRA(op.team, A.vinculo) && X.junto(op)) out.push({ id: 'vinculo', titulo: A.vinculo, texto: E.vinculo });
  if (op.pilotoRA) out.push({ id: 'piloto', titulo: T.unicas.pilotajeRA.nombre, texto: E.piloto });
  return out;
}
export const etiquetasRA = op => estadosRA(op).map(e => ` <span class="tag" title="${e.texto.replace(/"/g, '&quot;')}">${e.titulo}</span>`).join('');
