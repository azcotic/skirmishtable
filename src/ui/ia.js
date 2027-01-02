/**
 * La IA en la interfaz (docs/IA.md §5).
 * - "¿Qué haría la IA?": propone una activación para el bando al que le toca y la muestra.
 * - "Contra la computadora" (pantallas de inicio): cuando le toca al bando de la IA, juega su
 *   activación sola: piensa, anuncia qué hará y por qué, fija la orden y ejecuta cada paso con
 *   una pausa (moverA, doShoot, doFight: los mismos caminos que un jugador, con registro y
 *   deshacer) y termina su activación. Si el humano ya no tiene agentes apostados, sigue.
 */
import { T } from '../i18n/es.js';
import { TEAMNAME, WPN } from '../config.js';
import { KINDS, OPS } from '../engine/world.js';
import { state } from '../state.js';
import { decidirActivacion, decidirActivacionPoco } from '../ai/facil.js';
import { estiloAhora, sortearEstilo } from '../ai/estilo.js';
import { cierreActivacion, doFight, doShoot, endActivation, refreshSight, snapshot, tray, ventanaArdides } from './panels.js';
import { puedeUnica } from '../game/unicas.js';
import { accionesDe, contextoIA, hacerAccionMision } from './misionjuego.js';
import { vocogritoBloquea } from '../game/nemesis.js';
import { esMD, susurroBloquea } from '../game/mandragoras.js';
import { planPersecucion } from './mandragoras.js';
import { darPasoIA, pasoIA } from './mandragoras-mapa.js';
import { esMX } from '../game/mantifex.js';
import { esperarEmboscada } from './mantifex.js';
import { TEXTOS_PLAN, pasoMXIA, reaccionMXIA, rematarMXIA } from './mantifex-ia.js';
import { TEXTOS_LC, pasoLCIA, rematarLCIA } from './legion-ia.js';
import { esperarLlamas } from './legion.js';
import { esperarXV } from './xv26.js';
import { conSelectores, esXV } from '../game/xv26.js';
import { plantadoXVIA, reaccionXVIA, rematarXVIA } from './xv26-ia.js';
import { antesDeActuarRAIA, antesDeDispararRAIA, excluidosRA, rematarRAIA } from './rastreadores-ia.js';
import { acecharBAIA, antesDeActuarBAIA, antesDeDispararBAIA, excluidosBA, pasoBAIA, planBAIA, rematarBAIA } from './bandaestirpe-ia.js';
import { esperarBA } from './bandaestirpe.js';
import { esperarEX } from './exoditas.js';
import { TEXTOS_EX, pasoEXIA, rematarEXIA } from './exoditas-ia.js';
import { antesDeActuarDEIA, rematarDEIA } from './delirio-ia.js';
import { antesDeActuarREIA, excluidosRE, interferidosIA, rematarREIA } from './sucesores-ia.js';
import { antesDeActuarSKIA, excluidosSK, rematarSKIA } from './skaven-ia.js';
import { esperarSK } from './skaven.js';
import { claveLC, esLC } from '../game/legion.js';
import { reaccionPNIA, rematarPNIA } from './noblez-ia.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import { online } from '../net/sync.js';
import { moverA } from './input.js';
import { iniciarReaccion, pasar, reaccionables, pistaReaccion, ventanaReaccion } from './reaccion.js';
import { mejorDisparo } from '../ai/facil.js';
import { control, esDeLaIA } from './control.js';
import { jugarPVE } from '../pve/juego.js';
import { seguir } from './vista2d.js';
import { bandoEnTurno } from './turno.js';
import { flashOp2D, renderAll } from './board.js';
import { asentado, terminarMovimientos } from './animar.js';
import { cerrarEscenaCombate } from './combate.js';
import { esperar, wireRitmo } from './ritmo.js';
import { renderAcciones } from './acciones.js';
import { hint, logLine } from './dom.js';
import { queEs } from './despliegue.js';

const nombre = op => `${op.id} ${queEs(op)}`;

// El texto que explica un plan
export function explicar(plan) {
  const P = T.ia.plan, r = plan.razon || {}, op = nombre(plan.op), b = r.blanco ? nombre(r.blanco) : "";
  const arma = r.arma && WPN[r.arma] ? WPN[r.arma].name : "";
  let t;
  switch (plan.tipo) {
    case "disparar": t = P.disparar(op, b, arma, r.esperado, r.incapacitar); break;
    case "moverYDisparar": t = P.moverYDisparar(op, b, arma, r.esperado, r.incapacitar); break;
    case "cargar": t = P.cargar(op, b, r.esperado, r.incapacitar, r.recibido); break;
    case "combatir": t = P.combatir(op, b, r.esperado, r.incapacitar, r.recibido); break;
    case "objetivo": t = P.objetivo(op); break;
    case "cubrirse": t = P.cubrirse(op) + (r.meta && !r.meta.motivo ? P.hacia : ""); break;
    case "avanzar": t = P.avanzar(op); break;
    case "pasoSombrio": t = P.pasoSombrio(op); break;
    default: t = TEXTOS_PLAN.includes(plan.tipo) || TEXTOS_LC.includes(plan.tipo) || TEXTOS_EX.includes(plan.tipo) ? P[plan.tipo](op, b) : P.esperar(op);   // Mántifex bajo tierra
  }
  const fin = plan.pasos.filter(p => p.x !== undefined).pop(), z0 = plan.op.z || 0;
  if (fin && (fin.z || 0) > z0) t += P.sube(fin.z);
  else if (fin && (fin.z || 0) < z0) t += P.baja(fin.z || 0);
  if (r.riesgo) t += T.ia.riesgo(r.riesgo.carga, r.riesgo.expuesto);
  const O = T.puntosObjetivos.ia, v = r.obj;
  if (v) {
    if (v.ganan) t += O.ganar(v.ganan);
    if (v.pierden) t += O.perder(v.pierden);
    if (v.disputa) t += O.disputar;
  }
  if (r.romper) t += O.romper;
  if (plan.tipo === "esperar" && r.sostiene) t += O.sostener;
  else if (plan.tipo === "objetivo" && v && v.sostiene) t += O.sostener;
  // la misión: lo que viene de su táctica solo se cuenta si ya la reveló (para no delatarla)
  const mis = plan.mis, M = T.ia.mision, ve = x => x && x.motivo && (!x.tac || (mis && mis.revelada));
  if (ve(r.mision)) t += M[r.mision.motivo];
  else if (r.meta && ve(r.meta)) t += M.hacia[r.meta.motivo] || "";
  return t;
}
// lo que sabe la IA de la misión (sin los secretos del rival) para decidir
const decidir = (bando, rng = Math.random, excluir = []) => {
  const mis = contextoIA(bando), plan = decidirActivacion(bando, rng, excluir, mis);
  if (plan) plan.mis = mis;
  return plan;
};
// Cómo juega ese bando ahora (src/ai/estilo.js). Se sortea la primera vez que piensa en la batalla y se guarda con la partida
function estiloDe(bando) {
  const e = tray.estiloIA = [0, 1].map(i => (tray.estiloIA || [])[i] || null);
  if (!e[bando]) {
    const uno = OPS.find(o => o.team === bando && (KINDS[o.kind] || {}).comando);
    e[bando] = { base: sortearEstilo(uno ? KINDS[uno.kind].comando : null), dicho: null };
  }
  const ahora = estiloAhora(e[bando].base, tray.tp, tray.vp[bando] - tray.vp[1 - bando]);
  if (e[bando].dicho !== ahora) { logLine((e[bando].dicho ? T.ia.estiloCambia : T.ia.estilo)[ahora]); e[bando].dicho = ahora; }
  return ahora;
}
// lo mismo cediendo el hilo: la pantalla responde mientras la computadora piensa
const decidirPoco = async (bando, excluir = []) => {
  const mis = contextoIA(bando), plan = await decidirActivacionPoco(bando, Math.random, excluir, mis, 12, estiloDe(bando));
  if (plan) plan.mis = mis;
  return plan;
};


export function sugerir() {
  const bando = bandoEnTurno();
  const plan = bando === null ? null : decidir(bando, Math.random, interferidosIA(bando));
  if (!plan) { hint(T.ia.sinPlan); return null; }
  state.sel = plan.op;
  const ataque = plan.pasos.find(p => p.blanco);
  state.target = ataque ? ataque.blanco : null;
  if (ataque && ataque.arma) plan.op.weapon = ataque.arma;
  refreshSight();
  renderAll();
  const texto = explicar(plan);
  hint(texto);
  logLine(T.ia.log(TEAMNAME[bando], texto));
  const mov = plan.pasos.find(p => p.x !== undefined);
  if (mov) flashOp2D({ ...plan.op, x: mov.x, y: mov.y });
  return plan;
}

// La jugada se enseña eligiendo al agente de la computadora, pero sin quitarte el tuyo: si durante su turno tocas otra ficha para
// leerla, se queda elegida. Solo mientras resuelve un movimiento o un ataque (que leen la selección) pasa a ser la suya un momento.
let mostrado = null;
const mirando = () => (state.sel && state.sel !== mostrado ? state.sel : null);
function mostrar(op, blanco = null) {
  if (mirando()) return;
  mostrado = state.sel = op; state.target = blanco;
  seguir(blanco || op);                    // con zoom, el mapa va a donde pasa la acción
  if (blanco) refreshSight();
}
function volverA(ficha) {
  if (!ficha || state.sel !== mostrado) return;   // no mirabas nada, o ya tocaste otra
  state.sel = ficha.alive ? ficha : null; state.target = null; state.lastShot = null; state.moveType = "reposition";
  renderAll();
}
async function atacarCon(op, blanco, accion) {
  const ficha = mirando();
  mostrado = state.sel = op; state.target = blanco;
  refreshSight(); renderAll();
  await accion();
  volverA(ficha);
  await asentado();                          // que se vea la escena y su efecto en el mapa antes de seguir
}

let enCurso = false;
// Número de la jugada en marcha: ahora la pantalla responde mientras la computadora piensa, así que «Jugar» se puede pulsar a
// mitad (forzarTurnoIA empieza otra): la anterior lo nota y se retira sin tocar la mesa.
let jugada = 0;

// Juega la activación de la IA si le toca a su bando.
export async function jugarTurnoIA() {
  // con una pantalla de inicio o de estrategia abierta no juega (se llegó a pulsar Fin PI con su turno en espera); al cerrarla se la vuelve a llamar
  const ini = document.getElementById("inicio");
  if (ini && !ini.hidden) return;
  const bando = bandoEnTurno();
  if (enCurso || bando === null || !esDeLaIA(bando)) return;
  enCurso = true;
  control.jugando = true; renderAcciones();   // la barra pasa a la velocidad de su turno (ritmo.js)
  mostrado = null; state.sel = null; state.target = null; state.lastShot = null;   // lo que elijas desde aquí es para mirarlo
  const mia = ++jugada, sigo = () => mia === jugada && bandoEnTurno() === bando && esDeLaIA(bando);
  try {
    if (tray.pve && bando === 1) { await jugarPVE({ mostrar, atacarCon, sigo }); return; }      // la campaña: los ANJ juegan con su mazo
    // sin agentes apostados: solo puede reaccionar. La IA fácil reacciona disparando si tiene
    // un buen disparo desde donde está; si no, pasa.
    if (ventanaReaccion() === bando) {
      await esperar(control.pausa / 2);
      let mejor = null;
      for (const o of reaccionables(bando)) {
        if (esLC(o) && o.order === "conceal" && claveLC(o) !== "sargento") continue;      // oculto puede reaccionar, pero no disparar
        if (esXV(o) && o.order === "conceal" && !conSelectores(o)) continue;
        const d = mejorDisparo(o, o.x, o.y);
        if (d && d.puntos >= 3 && (!mejor || d.puntos > mejor.d.puntos)) mejor = { o, d };
      }
      const atacarMX = async (o, e) => { mostrar(o, e); renderAll(); await esperar(control.pausa / 2); await atacarCon(o, e, doFight); };
      const atacarPN = (o, e) => atacarMX(o, e);
      const misionXV = async o => { const a = accionesDe(o).find(id => id !== "misionDejar" && puedeUnica(o, id, OPS, tray).ok); if (a) { mostrar(o); renderAll(); await hacerAccionMision(o, a); renderAll(); } };
      if (!mejor) { if (!(await reaccionXVIA(reaccionables(bando), iniciarReaccion, misionXV, endActivation)) && !(await reaccionMXIA(reaccionables(bando), iniciarReaccion, atacarMX)) && !(await reaccionPNIA(reaccionables(bando), iniciarReaccion, atacarPN, endActivation)) && !(await acecharBAIA(bando))) pasar(bando); return; }   // Mántifex: salir y combatir
      iniciarReaccion(mejor.o);
      mejor.o.weapon = mejor.d.arma;
      if (esMX(mejor.o) || claveLC(mejor.o) === "sargento") mejor.o.order = "engage";   // Instintos de depredador: puede cambiarla al reaccionar
      mostrado = mejor.o;                    // iniciarReaccion ya lo eligió
      mostrar(mejor.o, mejor.d.blanco); renderAll();
      hint(T.ia.activa(nombre(mejor.o), T.reaccion.iaDispara(nombre(mejor.d.blanco))));
      await esperar(control.pausa);
      await atacarCon(mejor.o, mejor.d.blanco, doShoot);
      await esperar(control.pausa / 3);
      if (mejor.o.alive && mejor.o.ready) { endActivation(mejor.o); await cierreActivacion(); }
      return;
    }
    hint(T.ia.pensando);
    await esperar(80);                       // deja que la pista se pinte antes de pensar
    const callados = interferidosIA(bando), otros = [...new Set([...excluidosRA(bando), ...excluidosBA(bando), ...excluidosRE(bando), ...excluidosSK(bando), ...callados])];      // callados: interferidos por los Sucesores Recuperadores
         // Rastreadores: la Activación en grupo solo deja activar a otro Shas'la, y el dron telemétrico marca antes que nadie
    let plan = planPersecucion(bando) || await decidirPoco(bando, otros) || (otros.length ? await decidirPoco(bando, callados) : null);   // Persecución obsesiva (Mandrágoras): solo puede activar a la Fauces
    if (!sigo()) return;
    // el rival humano puede responder al inicio de su activación (Vocogrito de la Garra Némesis)
    if (plan && !online()) {
      await ventanaArdides('inicioActivacion', { op: plan.op });
      // sin los bloqueados; y si los que quedan estaban esperando a una activación en grupo que ya no puede ser, también ellos
      const sin = async ids => await decidirPoco(bando, [...otros, ...ids]) || (otros.length ? await decidirPoco(bando, [...callados, ...ids]) : null);
      if (vocogritoBloquea(plan.op)) plan = await sin([plan.op.id]);
      // Susurros atormentadores (Mandrágoras): elige a otro, que también puede oírlos
      for (const oyeron = []; plan && susurroBloquea(plan.op);) {
        oyeron.push(plan.op.id);
        plan = await sin(oyeron);
        if (plan && !oyeron.includes(plan.op.id)) await ventanaArdides('inicioActivacion', { op: plan.op });
        if (!sigo()) return;
      }
      if (!sigo()) return;
    }
    if (!plan) return;
    // Paso sombrío (Mandrágoras): si no iba a atacar, reaparece junto a un objetivo lejano que su bando no controla
    if (esMD(plan.op) && ["cubrirse", "avanzar", "esperar"].includes(plan.tipo) && !(plan.razon && plan.razon.sostiene)) {
      const s = pasoIA(plan.op);
      if (s) Object.assign(plan, { tipo: "pasoSombrio", orden: "conceal", pasos: [{ accion: "pasoSombrio", ...s }], razon: {} });
    }
    planBAIA(plan);                          // Ataque furtivo (Acechador de la Bandaestirpe Acechante) en lugar de cargar
    await asentado();                        // lo último que hiciste tú termina de verse
    if (!sigo()) return;
    const op = plan.op, texto = explicar(plan);
    mostrar(op);
    renderAll();
    hint(T.ia.activa(nombre(op), texto));
    logLine(T.ia.log(TEAMNAME[bando], texto)); control.motivo = texto;   // la escena de combate lo enseña
    const mov = plan.pasos.find(p => p.x !== undefined);
    if (mov) flashOp2D({ ...op, x: mov.x, y: mov.y });
    await esperar(control.pausa);
    if (op.order !== plan.orden && !op.reserva) {           // la orden se elige al activarse
      snapshot(); op.order = plan.orden;
      logLine(T.orden.log(op.name, op.order));
      renderAll();
      await esperar(control.pausa / 2);
    }
    antesDeActuarDEIA(op);                   // Caballeros del Delirio: se regenera al activarse
    for (const paso of await antesDeActuarSKIA(op, await antesDeActuarREIA(op, await antesDeActuarBAIA(op, await antesDeActuarRAIA(op, plan.pasos), plan)))) {
      if (!op.alive) break;
      if (await pasoMXIA(op, paso) || await pasoLCIA(op, paso) || await pasoBAIA(op, paso) || await pasoEXIA(op, paso)) {          // Mántifex: Excavar, Embestida tóxica. Legión de los Condenados: materializarse
        await asentado(); await esperar(control.pausa / 2);
      } else if (paso.accion === "pasoSombrio") {
        const ficha = mirando();
        mostrado = op; darPasoIA(op, paso); renderAll(); if (!ficha) seguir(op);
        volverA(ficha);
        await esperar(control.pausa);
      } else if (paso.x !== undefined) {
        const ficha = mirando();
        mostrado = op;
        const ok = moverA(op, paso.x, paso.y, paso.accion, paso.capa || 0);
        if (ok && !ficha) seguir(op);           // con zoom, el mapa lo acompaña
        volverA(ficha);
        await asentado(); await esperarBA(); await esperarSK(); await esperarEX(); await esperarLlamas();      // Llamas fantasmales (Legión de los Condenados)
        const plantado = await esperarXV();           // Retropropulsores vectorizados (XV26 Sigilo): el blanco de la carga se escapó
        if (plantado) {
          const d = await plantadoXVIA(plantado), k0 = op.weapon;
          if (d) { op.weapon = d.arma; if (puede(op, "shoot", OPS).ok) { mostrar(op, d.blanco); renderAll(); await atacarCon(op, d.blanco, doShoot); } else op.weapon = k0; }
          break;
        }
        if (await esperarEmboscada()) {        // la Guadaña trémula lo interrumpió: ya terminó, y él sigue si puede
          control.jugando = true; await asentado();
          if (!sigo()) return;
          const e = op.alive && enZonaDeControl(op, OPS)[0];
          if (e) { if (puede(op, "fight", OPS).ok) { mostrar(op, e); await atacarCon(op, e, doFight); } break; }
        }
        await esperar(control.pausa / 2);
        if (!ok) break;
      } else if (paso.accion === "shoot" || paso.accion === "fight") {
        if (!paso.blanco.alive || (paso.accion === "fight" && !puede(op, "fight", OPS).ok)) break;      // (se le escapó: ¡Demasiado Rápido para Pegar-Pegar!)
        if (paso.arma) op.weapon = paso.arma;
        mostrar(op, paso.blanco); renderAll();
        if (paso.accion === "shoot") { await antesDeDispararRAIA(op, paso.blanco); await antesDeDispararBAIA(op, paso.blanco); }      // Rastreadores: marca al blanco si le sobra un PA
        await esperar(control.pausa / 2);
        await atacarCon(op, paso.blanco, paso.accion === "shoot" ? doShoot : doFight);   // espera a que se resuelva (y a tus decisiones)
        await esperar(control.pausa / 3);
      }
    }
    await rematarMXIA(op, async (o, e) => { mostrar(o, e); renderAll(); await atacarCon(o, e, doFight); });   // Mántifex: segundo Combatir y volver bajo tierra
    const ataca = f => async (o, e) => { mostrar(o, e); renderAll(); await atacarCon(o, e, f); };
    await rematarLCIA(op, ataca(doFight), ataca(doShoot));      // Legión de los Condenados: segundo Disparar o Combatir
    await rematarXVIA(op, ataca(doShoot));      // Exoarmaduras XV26 Sigilo: marcar, interferir, fotones, la baliza y Camuflaje fantasmal
    await rematarRAIA(op, ataca(doShoot));      // Rastreadores: señal, botiquín, interferir, acelerador y fichas con lo que le quede
    await rematarEXIA(op, ataca(doFight), ataca(doShoot));      // Señores Dragoneros: atacar, curar, proteger, sembrar y vigilar con lo que le quede
    await rematarREIA(op, ataca(doShoot), ataca(doFight));      // Sucesores Recuperadores: marcar, interferir, sus marcadores y Los Ancestros nos observan
    await rematarDEIA(op, ataca(doFight));      // Caballeros del Delirio: segundo Combatir, Carga Imparable, Canto de Guerra y Frenesí Real
    await rematarSKIA(op, ataca(doShoot), ataca(doFight));      // Marea Skaven: lo que muerde, da LPA o huye con lo que le quede
    await rematarBAIA(op, ataca(doShoot));      // Bandaestirpe Acechante: ojos en las alturas, Pech'ra, Hurtar y lo que le quede
    await rematarPNIA(op, async (o, e, que) => { mostrar(o, e); renderAll(); await esperar(control.pausa / 3); await atacarCon(o, e, que === "shoot" ? doShoot : doFight); });   // Peña de Noblez: lo que le quede
    // las acciones de misión (de la crítica, de su táctica y Recoger marcador): al terminar sus pasos hace las que pueda
    // mientras le queden PA (heurística sencilla: siempre valen la pena; nunca deja lo que lleva)
    for (let n = 0; n < 3 && op.alive && op.ready; n++) {
      const accion = accionesDe(op).find(id => id !== "misionDejar" && puedeUnica(op, id, OPS, tray).ok);
      if (!accion) break;
      mostrar(op); renderAll();
      await esperar(control.pausa / 2);
      if (!(await hacerAccionMision(op, accion))) break;
      renderAll(); await esperar(control.pausa / 2);
    }
    if (op.alive && op.ready) { endActivation(op); await cierreActivacion(); }
  } catch (e) {                // un error en su jugada: se avisa y se detiene (el botón "Jugar su turno" lo reintenta)
    console.error("IA:", e);
    logLine(T.ia.fallo(String((e && e.message) || e)));
    hint(T.ia.falloPista);
    return;
  } finally {
    if (mia === jugada) {
      control.jugando = false; enCurso = false; renderAcciones();
      // su agente no se queda elegido: si no, tocar a uno tuyo lo marcaba como blanco de la computadora en vez de elegirlo
      if (state.sel && esDeLaIA(state.sel.team)) { state.sel = null; state.target = null; state.lastShot = null; renderAll(); }
    }
  }
  // ¿le vuelve a tocar? (el humano no tiene agentes apostados)
  setTimeout(() => {
    const t = bandoEnTurno();
    if (t !== null && esDeLaIA(t)) jugarTurnoIA();
    else if (t !== null) hint(pistaReaccion() || T.ia.tuTurno);
  }, 150);
}

// Destraba a la computadora si se quedó esperando (una ventana que no llegó, una recarga a mitad de su turno…):
// suelta los seguros de su turno y la hace jugar su activación ahora.
export function forzarTurnoIA() {
  const bando = bandoEnTurno();
  if (bando === null || !esDeLaIA(bando)) { hint(T.ia.noLeToca); return; }
  enCurso = false; control.jugando = false;
  jugarTurnoIA();
}

export function wireIA() {
  wireRitmo(() => { cerrarEscenaCombate(); terminarMovimientos(); });
  const b = document.getElementById("iasugerir");
  if (b) b.onclick = () => sugerir();
  const j = document.getElementById("iajugar");
  if (j) j.onclick = () => forzarTurnoIA();
  const siLeToca = () => setTimeout(() => { if ((!state.leccion || state.leccionLibre) && esDeLaIA(bandoEnTurno())) jugarTurnoIA(); }, 300);   // en una lección, el rival hace solo lo del guion
  control.alTerminarActivacion = siLeToca;
  control.alEmpezarTiroteo = siLeToca;
}
