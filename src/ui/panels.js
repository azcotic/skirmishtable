/**
 * Side panels (operative card, verdict, tray), actions (shoot, fight, undo) and UI state.
 */
import { enControl, estorba } from '../engine/control.js';
import { iconoArmaDe, nombreArma } from './armas.js';
import { state } from '../state.js';
import { CTRL, TEAMCOL, TEAMCOL_LT, TEAMNAME, WPN } from '../config.js';
import { retrato, teamOf } from '../view3d/units.js';
import { guardaCobertura, salvaCon, numero, aplicarCombate, bloquear, cerrarCombate, effSave, certera, recontar, critDesde, decisionCombate, effHit, empezarCombate, fightRoll,
  armaPara, d6, distanciaRegla, isInjured, meleeKey, opcionesCombate, resolverDisparo, rollAttack, shootRoll } from '../engine/dice.js';
import { enCurso, celebrarRelanzo, elegirCombate, elegirDestino, elegirRelanzo, elegirRepeticion, elegirSigilosos, ofrecerArdides, preguntarHabilidad } from './tirada.js';
import { queHace } from './reglascomando.js';
import { activar, candidatos, costeDe, silenciado, silenciar } from '../game/disparadores.js';
import { proponer, registrarColocacion } from './colocar.js';
import { asistentes } from '../game/asistencias.js';
import '../game/fortaleza.js';
import { cubreLaPortatil, usarUnicaEquipo } from './objetos.js';
import { conectarHumo, conectarMarcadores } from './unicas.js';
import './plaga.js';
import { conectarBendicion, conectarPlaga, ventilacionDe } from './plaga.js';
import './kommandos.js';
import './canoptico.js';
import { ataudPendiente, brechaMolecular, conectarCanoptico, controlCanoptico, correrReanimado, curarAtaud, finActivacionCC, perturbacion, reanimarCC,
  trasCombateCC, trasDisparoCC, unicaConObjetivo, usarManipulador } from './canoptico.js';
import { conectarKommandos, noParezActivo, textoPasosK } from './kommandos.js';
import { cobrar, colocacionLluvia, comprobarNeutrones, conectarVespid, etiquetasVespid, finDisparo, pagoDisparo, ponerLluvia, queDisparo, repeticionComunion,
  sinPuntosDisparo, trasDisparoVespid, usarUnicaVespid } from './vespid.js';
import { esVespid } from '../game/vespid.js';
import { anotarAtaqueMX, cancelaEmboscada, comprobarMX, conectarMantifex, debeTurnoMX, equilibradaDespues, etiquetasMX, finActivacionMX, finDisparoMX, motivoOtroMX,
  relanzoEmergencia, trasCombateMX, trasDisparoMX, usarUnicaMX } from './mantifex.js';
import { colocacionSalida, colocacionTunel, empezarSalida } from './mantifex-mapa.js';
import { crestaCerca, esMX } from '../game/mantifex.js';
import { conectarLegion, etiquetasLC, finActivacionLC, finDisparoLC, finLC, hayFinLC, llegoAhora, trasTirarLC } from './legion.js';
import { colocacionLlegada, colocacionManif } from './legion-mapa.js';
import { esLC, motivoMaterializar } from '../game/legion.js';
import { esXV } from '../game/xv26.js';
import { armaConEmboscada, conectarXV, etiquetasXV, finActivacionXV, finDisparoXV, usarEmboscada, usarUnicaXV } from './xv26.js';
import { colocacionEmboscada } from './xv26-mapa.js';
import { cerrarPilotajes, conectarRA, empezarDisparoRA, encadenarRA, etiquetasRA, finActivacionRA, finCombateRA, finDisparoRA, enPelea as marcarPelea, motivoMarcado, notasRA, trasSanitarioRA, usarAyudaRA, usarUnicaRA, valeConRA } from './rastreadores.js';
import { esRA } from '../game/rastreadores.js';
import { acabarDisparoBA, colocacionPechra, conectarBA, duelistaBA, empezarDisparoBA, etiquetasBA, finActivacionBA, finCombateBA, finDisparoBA, notasBA, textoPasosBA, trasCombatirBA, trasDisparoBA, trasPresaBA, usarUnicaBA } from './bandaestirpe.js';
import { conPicaro, equilibradaBA } from '../game/bandaestirpe.js';
import { conectarEX, etiquetasEX, finActivacionEX, hambreFeral, notasEX, otraEX, reflejoEX, talismanes, trasDisparoEX, trasDispararEnemigoEX, usarUnicaEX } from './exoditas.js';
import { registrarColocacionesEX } from './exoditas-mapa.js';
import { esMontado, evade, motivoEntrar, motivoEsprintar } from '../game/exoditas.js';
import { colocacionRE, conectarRE, etiquetasRE, finActivacionRE, hazRE, notasRE, textoPasosRE, usarUnicaRE } from './sucesores.js';
import { equilibradaRE, esRE } from '../game/sucesores.js';
import { conectarDE, etiquetasDE, finActivacionDE, regenerarDE, trasCombateDE, usarUnicaDE } from './delirio.js';
import { colocacionDecreto } from './delirio-mapa.js';
import { equilibradaDE, esDE } from '../game/delirio.js';
import { colocacionSK, conectarSK, encadenarSK, etiquetasSK, finActivacionSK, finCombateSK, finDisparoSK, notasSK, trasDisparoSK, usarUnicaSK } from './skaven.js';
import { esSK } from '../game/skaven.js';
import { darApoyo, quitarApoyo } from '../game/kommandos.js';
import { VETOS_PN, anotarFallosPN, ataqueResueltoPN, blancosDePN, boomPN, conectarNoblez, debeBoom, empiezaAtaquePN, etiquetasPN, finActivacionPN, finAtaquePN, finDisparoEnLineaPN, notasPN, reunirDados,
  sinRepetir, trasCombatePN, trasDadoPN, usarUnicaPN, variosBlancos } from './noblez.js';
import { colocacionQuemar, dispararQuemando, esQuemar } from './noblez-mapa.js';
import { conectarCaballeros, etiquetasCG, usarUnicaCG, ofrecerMaestria } from './caballeros.js';
import { esCG } from '../game/caballeros.js';
import { VETOS_MD, anotarAtaqueMD, cerrarPersecucion, conectarMandragoras, etiquetasMD, festinMD, hayTrasActivacionMD, horrorEnCurso, trasActivacionMD, trasCombateMD, trasDisparoMD } from './mandragoras.js';
import { empezarTinieblas } from './mandragoras-mapa.js';
import { claveMD, dadosQueHieren, soloContraPresa } from '../game/mandragoras.js';
import { armaConAguzados, conectarLobos, conectarLucharL, finAguzados, marcarInicioLobos, soltarMinaCaidos, usarAguzados, gastarRepeticionGratis, repeticionesGratis, textoPasosL, trasActivacionLobos, usarUnicaLobos } from './lobos.js';
import { ARMA_EXPLOZIVOZ, DADOS_BUM, costeBrecha, debeBum, exitoBum, gastarKachivache, kachivacheLibre, puntoBrecha, sitioGancho, terrenoEn } from '../game/kommandos.js';
import { nuevoMarcador } from '../game/marcadores.js';
import { flujoAlTerminar, limpiarFlujos, ponerFlujo } from '../game/aquelarre.js';
import { aturdidosNoParez, conectarLucharK } from './kommandos.js';
import { esPlaga } from '../game/plaga.js';
import { darVeneno, mayalGiratorio, vitalidad } from '../game/plaga.js';
import { alActivarVeneno, bendicion, danoCombate, tieneVeneno, venenoDeArma } from '../game/plaga.js';
import { marcadoresDe, trasActivacion } from '../game/marcadores.js';
import './fellgor.js';
import { conectarFellgor, filosGiratorios, recordarOrden, registrarDisparo, sinUnaPenetracion, textoPasosFellgor, ventanaCombateFellgor } from './fellgor.js';
import { EXTRA_TORBELLINO, bombaViruelas, caeAlTerminar, claveDe, danoTorbellino, danoViruelas, esFellgor, ganarFuria, golpeCircular, rejuvenecimiento, sincronizarFuria,
  zonasAtravesadas } from '../game/fellgor.js';
import { alcanzaHumo, chequeoAturdimiento, nuevoHumo } from '../game/granadas.js';
import { conectarSacerdotes, darPresagio } from './sacerdotes-sl.js';
import { alIncapacitar, armaConAvistar, conectarNemesis, corazonada, envenenarObjetivo, etiquetasNemesis, imitacion, premonicion, usarAvistar } from './nemesis.js';
import { lpaBloqueado, unosFijos } from '../game/nemesis.js';
import { conectarCombateSL, textoPasos, textoSemilla, trasLucha } from './saurios-combate.js';
import { UNICAS, objetivosUnica, paUnica, ponerEfecto, puedeUnica, unicasDe } from '../game/unicas.js';
import { botonMision, ordenarMision, usarAccionMision } from './misiones.js';
import { accionesDe, hacerAccionMision, nombreObjetivo } from './misionjuego.js';
import { misionActual } from './ops.js';
import { elegirOpcion } from './tirada.js';
import { finUltimoDeber, aplicarSellos, auspexVale, automataSinHechicero, ven, quitarPrestadas, conectarRegistro, conectarArdides, dadosGuardados, gastarDestino, gastarHabilidad, habilidadDisponible, opcionesSigilosos, sostenerUltimoDeber } from './ardides.js';
import { acechadora, ganchos, garraSolar } from './saurios-plan.js';
import { opGap, opR } from '../engine/geometry.js';
import { nearestFree, opLayer, useBase } from '../engine/movement.js';
import { SHOT_KINDS, cannotShoot, judgeShot, shotsFrom } from '../engine/shots.js';
import { KINDS, OPS } from '../engine/world.js';
import { finAturdido, danarAgente, ignoraAturdir, aturdir, critDanoCombate, danoDevastadoraArea, quemarMente, quitarAturdido, quitarQuemarMente, terrotoxinas,
  veneno, aguanta } from '../engine/efectos.js';
import { SHOT_COL, renderAll, renderOverlay } from './board.js';
import { HINT0, aviso, fmtDice, hint, logLine } from './dom.js';
import { vista } from './vista.js';
import { RULES, fmtIn, moveSpec } from '../rules/index.js';
import { mayControl, online } from '../net/sync.js';
import { showRoll } from './dicetray.js';
import { escenaCombate, nombreColor } from './combate.js';
import { options } from './options.js';
import { abrirPelea } from './pelea.js';
import { animarMovimiento, asentado, escenaAbierta, registrarAtaque } from './animar.js';
import { vigilarFin } from './finpunto.js';
import { sonar } from './sonido.js';
import { fairNote, rollFor } from '../net/roll.js';
import { renderMinis } from './minis.js';
import { nombreTerreno, G, T, pulg, traducirRegla } from '../i18n/es.js';
import { accionesHooks, renderAcciones } from './acciones.js';
import { peleaEnPuerta } from '../game/puertas.js';
import { accionesLegales, agotada, alcanceArma, alcanzaExtra, empezo, paInicial, armaParaDisparar, blancoFueraDeZona, blancoValidoCon, buscadoraAplica, costeAccion, esAutoBlanco, puede, puedeCambiarOrden, ordenesVetadas } from '../game/acciones.js';
import { alternasObligatorias, bandoEnTurno, conectarTurno, enActivacion, pistaDeTurno, porQueNoActua, puedeActuar, todosUsados } from './turno.js';
import { control, esDeLaIA } from './control.js';

// Repetición de mando (ardid de tiroteo, 1 PM, sin límite de usos): repetir un dado fallado.
// Pregunta al jugador (la IA decide sola: repite su peor fallo si le queda PM). Cambia `dados`
// en el lugar y devuelve true si se usó.
// fijos: índices de dados que no se pueden repetir (los puestos con El destino es mi arma)
async function repeticionDeMando(team, dados, exito, die, quien, vista = {}, inutil = false, fijos = null, critico = v => v === 6, fuera = null) {
  const gratis = repeticionesGratis(team) > 0;   // Lanzar las runas (Exploradores Lobo): Repeticiones de mando por 0 PM
  if ((tray.cp[team] < 1 && !gratis) || (!esDeLaIA(team) && silenciado(tray, team, T.repeticion.nombre))) return false;
  const ok = dados.map((v, k) => exito(v) || !!(fijos && fijos.has(k)));
  if (ok.every(Boolean)) return false;
  let i;
  if (esDeLaIA(team)) {
    if (inutil) return false;          // la IA no gasta PM si repetir no puede cambiar el resultado
    i = dados.map((v, k) => [v, k]).filter(([, k]) => !ok[k]).sort((x, y) => x[0] - y[0])[0][1];
  } else i = await elegirRepeticion({ quien, comando: (teamOf(team) || {}).id, dados, exito: ok, critico, pm: tray.cp[team], gratis, vista, fuera });
  if (i === 'silencio') { silenciar(tray, team, T.repeticion.nombre); return false; }   // No avisar hasta el próximo PI
  if (i === null || i === undefined) return false;
  const antes = dados[i], previos = [...dados];
  dados[i] = die();
  if (!gastarRepeticionGratis(team)) tray.cp[team] -= 1;
  logLine(T.repeticion.log(TEAMNAME[team], antes, dados[i]));
  if (!esDeLaIA(team)) await celebrarRelanzo({ titulo: T.repeticion.nombre, quien, antes: previos, dados, cuales: [i], exito, critico, fuera });
  return i + 1;   // qué dado fue (desde 1): un dado no se repite dos veces
}
// Incesante, Equilibrada o Implacable: el jugador ve su tirada y elige qué repite (roll.porRepetir, de rollAttack con manual).
// true si cambió algún dado: quien llama vuelve a contar los éxitos.
// fijos: dados que no se repiten (el puesto con El destino es mi arma). La computadora repite sola lo que más fallos le quita.
async function repetirPorArma(op, roll, hit, w, die, fijos = null, vista = {}) {
  const p = roll.porRepetir;
  if (!p) return false;
  delete roll.porRepetir;
  if (fijos) p.puede = p.puede.map((x, i) => x && !fijos.has(i));
  if (!p.puede.some(Boolean)) return false;
  if (esDeLaIA(op.team)) {
    const libres = roll.dice.map((v, i) => i).filter(i => p.puede[i]), cuantos = v => libres.filter(i => roll.dice[i] === v).length;
    const v = roll.dice[[...libres].sort((x, y) => cuantos(roll.dice[y]) - cuantos(roll.dice[x]))[0]];
    for (const i of p.regla === "Relentless" ? libres : p.regla === "Ceaseless" ? libres.filter(i => roll.dice[i] === v) : libres.slice(0, 1)) roll.dice[i] = die();
    const otro = equilibradaBA(op, p.regla, w) || equilibradaRE(op, p.regla, w) || equilibradaDE(op, p.regla, w) ? libres.find(i => roll.dice[i] !== v && p.puede[i]) : undefined;      // Bandaestirpe Acechante: y un dado más, distinto
    if (otro !== undefined) roll.dice[otro] = die();
    return true;
  }
  const cd = critDesde(w.rules), nombre = T.sellos.relanzo[w.relanzo] || T.relanzo.nombre[p.regla], is = await elegirRelanzo({ regla: p.regla, nombre, quien: op.name, comando: (teamOf(op.team) || {}).id, vista, arma: w.name, dados: roll.dice, exito: roll.dice.map(v => v !== 1 && (v >= cd || v >= hit)), critico: v => v !== 1 && v >= cd, puede: p.puede, fuera: { seguros: roll.acc } });
  if (!Array.isArray(is) || !is.length) return false;
  const previos = [...roll.dice];
  for (const i of is) roll.dice[i] = die();
  roll.repetidos = is;
  logLine(T.relanzo.log(op.name, nombre, is.map(i => previos[i]).join(" "), is.map(i => roll.dice[i]).join(" ")), true);
  await celebrarRelanzo({ titulo: nombre, quien: op.name, antes: previos, dados: roll.dice, cuales: is, exito: v => v !== 1 && (v >= cd || v >= hit), critico: v => v !== 1 && v >= cd, fuera: { seguros: roll.acc } });
  if (equilibradaDespues(op, p.regla, w) || equilibradaBA(op, p.regla, w) || equilibradaRE(op, p.regla, w) || equilibradaDE(op, p.regla, w)) {   // Muerte desde abajo (Mántifex): Incesante y, además, Equilibrada (un dado no repetido)
    roll.porRepetir = { regla: "Balanced", puede: roll.dice.map((v, i) => !is.includes(i) && (v === 1 || (v < cd && v < hit))) };
    await repetirPorArma(op, roll, hit, w, die, fijos, vista);
    delete roll.porRepetir;
  }
  return true;
}
// ¿alguien tiene dados guardados con El destino es mi arma? Entonces las repeticiones del arma de la computadora esperan a que se usen
const hayDestino = () => [0, 1].some(s => !esDeLaIA(s) && dadosGuardados(s).length > 0);
// la nota de la regla que repitió, para su sello (el recuento de éxitos borra las notas de la tirada)
const usada = (roll, w) => { roll.usoRegla = w.relanzo || (["Relentless", "Ceaseless", "Balanced"].find(x => w.rules.includes(x)) || "").toLowerCase(); };
// El destino es mi arma: antes de repetir, cada bando con dados guardados puede cambiar un dado de
// ataque de esta secuencia (suyo o del rival). grupos: [{team, nombre, dados, exito(v), fijos}].
// Devuelve los grupos cambiados. La IA solo mejora sus propios dados.
async function usarDestino(grupos) {
  const cambiados = new Set();
  for (const s of [0, 1]) {
    const g = dadosGuardados(s);
    if (!g.length) continue;
    let e = null;
    if (esDeLaIA(s)) {
      const mejor = g.map((v, k) => [v, k]).sort((x, y) => y[0] - x[0])[0];
      for (const [j, gr] of grupos.entries()) {
        if (gr.team !== s || !gr.exito(mejor[0])) continue;
        const i = gr.dados.findIndex(v => !gr.exito(v));
        if (i >= 0) { e = { g: mejor[1], grupo: j, i }; break; }
      }
    } else {
      e = await elegirDestino({ quien: TEAMNAME[s], guardados: g,
        grupos: grupos.map(gr => ({ nombre: gr.nombre, rival: gr.team !== s, dados: gr.dados, exito: gr.dados.map(gr.exito), fuera: { seguros: gr.seguros } })) });
    }
    if (!e) continue;
    const gr = grupos[e.grupo], antes = gr.dados[e.i], v = gastarDestino(s, e.g);
    gr.dados[e.i] = v; gr.fijos.add(e.i); cambiados.add(e.grupo);
    logLine(T.destino.log(TEAMNAME[s], antes, v, gr.nombre));
  }
  return [...cambiados];
}
// Ventana de ardides de tiroteo en un momento de la tirada (solo fuera de línea; la IA no recibe
// ventanas). Muestra juntos los que se pueden usar, aplica los activados (−1 PM, usado este punto
// de inflexión) y guarda el silencio. d.deFicha: regla de un agente, que ya cuenta ella misma lo que hizo. Devuelve los disparadores que se activaron.
export async function ventanaArdides(momento, ctx) {
  // la computadora: usa sola los ardides que saben decidir (d.ia), sin ventana
  for (const { d, bando } of candidatos(tray, momento, ctx).filter(({ d, bando }) => esDeLaIA(bando) && d.ia && d.ia(ctx))) {
    if (!activar(tray, bando, d.ardid, !!d.gratis, costeDe(d, ctx))) continue;
    if (!d.deFicha) if (!d.callado) logLine(d.gratis ? T.ventanaArdid.logEquipo(TEAMNAME[bando], d.ardid) : T.ventanaArdid.log(TEAMNAME[bando], d.ardid, costeDe(d, ctx)));
    sonar("ardid");
    await d.efecto(ctx);
  }
  // directo: no gasta nada y su efecto ya pregunta qué hacer, así que no se ofrece antes (Vínculos de unidad)
  for (const { d, bando } of candidatos(tray, momento, ctx)) if (d.directo && !esDeLaIA(bando) && mayControl({ team: bando })) { sonar("ardid"); await d.efecto(ctx); }
  const c = candidatos(tray, momento, ctx).filter(({ d, bando }) => !d.directo && !esDeLaIA(bando) && mayControl({ team: bando }));
  if (!c.length) return [];
  const { activar: si, silenciar: no } = await ofrecerArdides({ pm: tray.cp,
    lista: c.map(({ d, bando }) => ({ id: d.id, nombre: d.ardid, desc: queHace(d.ardid, (teamOf(bando) || {}).id), gratis: !!d.gratis, ficha: !!d.deFicha && !!d.gratis, coste: costeDe(d, ctx), bando, comando: (teamOf(bando) || {}).id, quien: (teamOf(bando) || {}).name || TEAMNAME[bando] })) });
  const hechos = [];
  for (const { d, bando } of c) {
    if (no.includes(d.id)) silenciar(tray, bando, d.ardid);
    if (si.includes(d.id) && d.yaNo && !d.condicion(ctx)) { d.yaNo(ctx); continue; }   // lo que se activó antes en esta ventana lo impide
    if (si.includes(d.id) && activar(tray, bando, d.ardid, !!d.gratis, costeDe(d, ctx))) {
      if (!d.deFicha) if (!d.callado) logLine(d.gratis ? T.ventanaArdid.logEquipo(TEAMNAME[bando], d.ardid) : T.ventanaArdid.log(TEAMNAME[bando], d.ardid, costeDe(d, ctx)));
      sonar("ardid");
      await d.efecto(ctx); hechos.push(d);
    }
  }
  return hechos;
}
// el agente al que ya se le sugirió terminar su activación por quedarse sin PA
let avisadoSinPA = null;
let avisadoOrden = null;

/* ---------- state / undo / log ---------- */
// ini: bando con la iniciativa (null antes de decidirla); ardides: los usados en este PI
export let tray = {tp:1, cp:[2,2], vp:[0,0], ini:null, ardides:[[],[]], marcadores:[]};
conectarArdides(tray); conectarRegistro(logLine); conectarCaballeros(tray, { snapshot: () => snapshot(), hint: m => hint(m), registro: logLine }); conectarPlaga(tray, logLine, () => renderAll(), hint, () => vista.aMapa2D()); conectarKommandos(tray, logLine); conectarLobos(tray, { registro: logLine, redibujar: () => renderAll(), hint: m => hint(m), aMapa2D: () => vista.aMapa2D(), snapshot: () => snapshot(), enLinea: () => online(), esIA: s => esDeLaIA(s), revisar: () => { revisarFinal(); control.alComprobarFin(); } }); conectarFellgor(tray, logLine, s => esDeLaIA(s)); conectarSacerdotes(tray, logLine); conectarNemesis(tray, logLine, () => { renderAll(); control.alComprobarFin(); }, s => esDeLaIA(s), () => incapacitadosPlaga());                // los ardides leen qué se usó en este punto de inflexión
conectarMandragoras(tray, { registro: logLine, hint: (t, c) => hint(t, c), snapshot: () => snapshot(), redibujar: () => renderAll(), esIA: s => esDeLaIA(s), enLinea: () => online(), controla: s => mayControl({ team: s }),
  ventana: (m, ctx) => ventanaArdides(m, ctx), asentado: () => asentado(), pasarTurno: s => pasarTurno(s), alTurno: () => control.alTerminarActivacion(), revisar: () => { revisarFinal(); control.alComprobarFin(); }, incapacitar: (k, v) => alIncapacitar(k, v),
  registrarMovimiento: (op, t) => registrarMovimiento(op, t) });   // Mandrágoras
conectarBendicion(() => online());   // Bendición del Abuelo (Marines de Plaga): no en línea
conectarLucharK(o => doFight(o));   // ¡Machakazloz! (Orkomandos)
conectarLucharL(o => doFight(o));   // Devolver el ataque (Exploradores Lobo)
conectarCanoptico(tray, logLine, () => renderAll(), hint, () => vista.aMapa2D());   // Círculo Canóptico
conectarVespid(tray, { registro: logLine, redibujar: () => renderAll(), hint: m => hint(m), snapshot: () => snapshot(), aMapa2D: () => vista.aMapa2D(), proponer: (...a) => proponer(...a),   // Aguijones Alados Véspid
  asentado: () => asentado(), rollFor, rolled: (n, done) => rolled(n, done), fairNote, enLinea: () => online(), controla: o => mayControl(o), pasarTurno: t => pasarTurno(t),
  quemar: async (a, w, lista, regla) => { await disparosSecundarios(a, { w, at: "antorcha", sinPrincipal: true }, lista.map(o => ({ id: o.id, acc: 0, obsc: false, cover: false })), false, regla); await revisarFinal(); },
  unica: (o, id) => ordenarMision(o, id), accionesMision: o => accionesDe(o) });
conectarMantifex(tray, { registro: logLine, redibujar: () => renderAll(), hint: m => hint(m), snapshot: () => snapshot(), enLinea: () => online(), controla: o => mayControl(o), ventana: (m, c) => ventanaArdides(m, c),   // Mántifex
  asentado: () => asentado(), pasarTurno: t => pasarTurno(t), revisar: () => revisarFinal(), terminar: o => endActivation(o), luchar: o => doFight(o), rollFor, rolled: (n, done) => rolled(n, done), fairNote,
  mision: () => misionActual(), empezarSalida: o => empezarSalida(o), usarUnica: (o, id) => usarUnica(o, id) });
conectarLegion(tray, { registro: logLine, redibujar: () => renderAll(), hint: m => hint(m), snapshot: () => snapshot(), enLinea: () => online(), controla: o => mayControl(o), ventana: (m, c) => ventanaArdides(m, c),   // Legión de los Condenados
  asentado: () => asentado(), pasarTurno: t => pasarTurno(t), revisar: () => revisarFinal(), rollFor, rolled: (n, done) => rolled(n, done), fairNote });
conectarXV(tray, { registro: logLine, redibujar: () => renderAll(), hint: m => hint(m), snapshot: () => snapshot(), enLinea: () => online(), controla: o => mayControl(o), ventana: (m, c) => ventanaArdides(m, c),   // Exoarmaduras XV26 Sigilo
  asentado: () => asentado(), revisar: () => revisarFinal(), secundarios: (a, b, w, shot) => blancosSecundarios(a, b, w, shot), mision: () => misionActual(), nombreObjetivo: id => nombreObjetivo(id),
  misionLibre: o => { const y = { ...o, ready: true, ap: 1, used: [], reaccion: true }; return accionesDe(y).some(id => id !== "misionDejar" && puedeUnica(y, id, OPS, tray).ok); },
  dejarBaliza: (o, id) => hacerAccionMision(o, "misionDejar", () => id) });
conectarRA(tray, { registro: logLine, hint: m => hint(m), snapshot: () => snapshot(), redibujar: () => renderAll(), refrescar: () => refreshSight(), enLinea: () => online(), controla: o => mayControl(o), ventana: (m, c) => ventanaArdides(m, c),   // Rastreadores
  asentado: () => asentado(), terminar: o => endActivation(o), accionesMision: o => accionesDe(o), hacerMision: (o, id) => esDeLaIA(o.team) ? hacerAccionMision(o, id) : ordenarMision(o, id) });
conectarBA(tray, { registro: logLine, hint: m => hint(m), snapshot: () => snapshot(), redibujar: () => renderAll(), enLinea: () => online(), controla: o => mayControl(o), ventana: (m, c) => ventanaArdides(m, c),   // Bandaestirpe Acechante
  asentado: () => asentado(), pasarTurno: t => pasarTurno(t), revisar: () => revisarFinal(), luchar: o => doFight(o), secuencias: (a, what, lista, caido, regla) => disparosSecundarios(a, what, lista, caido, regla),
  secundarios: (a, b, w, shot) => blancosSecundarios(a, b, w, shot), accionesMision: o => accionesDe(o), hacerMision: (o, id) => esDeLaIA(o.team) ? hacerAccionMision(o, id) : ordenarMision(o, id) });
conectarEX(tray, { registro: logLine, hint: m => hint(m), snapshot: () => snapshot(), redibujar: () => renderAll(), refrescar: () => refreshSight(), enLinea: () => online(), controla: o => mayControl(o), ventana: (m, c) => ventanaArdides(m, c),   // Señores Dragoneros Exoditas
  asentado: () => asentado(), pasarTurno: t => pasarTurno(t), revisar: () => revisarFinal(), luchar: o => doFight(o), secuencias: (a, what, lista, caido, regla) => disparosSecundarios(a, what, lista, caido, regla),
  accionesMision: o => accionesDe(o), hacerMision: (o, id) => esDeLaIA(o.team) ? hacerAccionMision(o, id) : ordenarMision(o, id), incapacitar: (k, v) => alIncapacitar(k, v), nombreObjetivo: id => nombreObjetivo(id),
  animar: (o, pts) => { registrarMovimiento(o, ['reposition']); animarMovimiento(o, pts); }, trasMover: (...a) => ganchos.trasCarrera(...a) });
conectarRE(tray, { registro: logLine, hint: m => hint(m), snapshot: () => snapshot(), redibujar: () => { refreshSight(); renderAll(); }, enLinea: () => online(), controla: o => mayControl(o), asentado: () => asentado(), revisar: () => revisarFinal(),   // Sucesores Recuperadores
  accionesMision: o => accionesDe(o), hacerMision: (o, id) => esDeLaIA(o.team) ? hacerAccionMision(o, id) : ordenarMision(o, id), cargas: () => misionActual().cargas || [], nombreObjetivo: id => nombreObjetivo(id), nombreCarga: c => T.mision.carga[c.tipo] });
conectarDE(tray, { registro: logLine, hint: m => hint(m), snapshot: () => snapshot(), redibujar: () => { refreshSight(); renderAll(); }, enLinea: () => online(), controla: o => mayControl(o), asentado: () => asentado(), luchar: o => doFight(o),   // Los Caballeros del Delirio
  nombreObjetivo: id => nombreObjetivo(id), rollFor: (...a) => rollFor(...a), rolled: (n, done) => rolled(n, done), fairNote: n => fairNote(n) });
conectarSK(tray, { registro: logLine, hint: m => hint(m), snapshot: () => snapshot(), redibujar: () => { refreshSight(); renderAll(); }, enLinea: () => online(), controla: o => mayControl(o), asentado: () => asentado(),   // Marea Skaven
  ventana: (m, c) => ventanaArdides(m, c), revisar: () => revisarFinal(), pasarTurno: t => pasarTurno(t), rolled: (n, done) => rolled(n, done),
  seguirTurno: o => { for (const f of accionesHooks.finActivacion) f(o); hint(pistaDeTurno() || ""); control.alComprobarFin(); control.alTerminarActivacion(); } });
conectarNoblez(tray, { registro: logLine, hint: m => hint(m), snapshot: () => snapshot(), redibujar: () => renderAll(), enLinea: () => online(), controla: o => mayControl(o), ventana: (m, c) => ventanaArdides(m, c),   // Peña de Noblez
  asentado: () => asentado(), revisar: () => { revisarFinal(); control.alComprobarFin(); }, luchar: o => doFight(o), rollFor, rolled: (n, done) => rolled(n, done), fairNote,
  secuencias: (a, what, lista, caido, regla) => disparosSecundarios(a, what, lista, caido, regla), secundarios: (a, b, w, shot) => blancosSecundarios(a, b, w, shot) });
conectarCombateSL({ registro: t => logLine(t), luchar: o => doFight(o), snapshot: () => snapshot(), redibujar: () => renderAll(), esIA: s => esDeLaIA(s), enLinea: () => online() });
export const undoStack = [];
// other modules' state that undo restores too ({get, set}; the ops & score panel)
export const undoExtras = [];
// Where each operative stood when its activation began, for "Undo activation". Every
// snapshot (taken before each change) refreshes the operatives that haven't acted yet,
// so the entry freezes the moment one starts acting. Local to this browser.
const actStart = new Map();
const untouched = o => o.ready && !o.used.length && o.ap === paInicial(o);
// An order change costs no AP, so it can be the first thing an activation does: the record
// taken before it (same turning point, same spot, different order) must not be refreshed.
const orderChanged = o => {
  const st = actStart.get(o.id);
  return !!st && !!RULES.orders && st.tp === tray.tp && st.order !== o.order && st.x === o.x && st.y === o.y && st.z === (o.z || 0);
};
// cada estado guardado lleva un número: así se sabe si hubo otra acción después de un movimiento
let guardados = 0;
// el último movimiento (para deshacerlo con doble toque, solo si no hizo nada después)
let ultimoMov = null;
export function registrarMovimiento(op, tipos) { ultimoMov = { id: op.id, tipos, guardado: guardados }; }
export function snapshot() {
  guardados++;
  for (const o of OPS) if (o.alive && untouched(o) && !orderChanged(o)) actStart.set(o.id, {tp: tray.tp, x: o.x, y: o.y, z: o.z || 0, order: o.order});
  undoStack.push(JSON.stringify({ops:OPS, tray, extras: undoExtras.map(x => x.get())}));
  if (undoStack.length > 40) undoStack.shift();
}
export function doUndo() {
  ultimoMov = null; control.saltando = false;
  const s = undoStack.pop();
  if (!s) { hint(online() ? T.deshacer.nadaEnLinea : T.deshacer.nada); return false; }
  const o = JSON.parse(s); OPS.splice(0, OPS.length, ...o.ops); Object.assign(tray, o.tray);
  if (o.extras) undoExtras.forEach((x, i) => { if (o.extras[i] !== undefined) x.set(o.extras[i]); });
  if (state.sel) state.sel = OPS.find(x => x.id === state.sel.id) || null;
  state.target = null; state.lastShot = null; cancelMode();
  logLine(T.deshacer.hecho);
  renderAll(); renderMinis();             // the roster may have changed (Miniatures panel)
  return true;
}

/* ---------- combat ---------- */
// Área x y Ráfaga x: los blancos secundarios de un disparo de `a` a `b` (shot: cómo se juzgó b),
// como [{id, acc, obsc, cover}].
//  - Área: todo agente (de cualquier bando, salvo el tirador) a x″ o menos del blanco y visible
//    para él; son blancos válidos aunque estén ocultos, y a cubierto si el principal lo estaba.
//  - Ráfaga: los demás blancos válidos a x″ o menos del blanco, que no estén en la zona de
//    control de un agente amigo del tirador; cada uno juzgado desde el tirador.
export function blancosSecundarios(a, b, w, shot) {
  const area = distanciaRegla(w.rules, "Blast"), rafaga = distanciaRegla(w.rules, "Torrent");
  const cerca = (o, d) => o.alive && o.deployed !== false && o.id !== a.id && o.id !== b.id && opGap(o, b) <= d + 1e-9;
  if (area) {
    const ojo = { x: b.x, y: b.y, z: b.z || 0, team: b.team, op: b };
    return OPS.filter(o => cerca(o, area) && judgeShot(ojo, o).kind !== "hidden")
      .map(o => ({ id: o.id, acc: 0, obsc: !!shot.obscured && !auspexVale(a, b), cover: !!shot.save, alto: !!shot.vantage }));   // a cubierto (también con la cobertura mejorada) y ofuscados si lo está el principal
  }
  if (rafaga) {
    const amigos = OPS.filter(o => o.alive && o.team === a.team);
    return shotsFrom({ x: a.x, y: a.y, z: a.z || 0, team: a.team, op: a })
      .filter(s => cerca(s.target, rafaga) && (SHOT_KINDS[s.kind].valid || buscadoraAplica(w, s)) && blancoValidoCon(w, s)
        && !amigos.some(f => enControl(f, s.target)))
      .map(s => ({ id: s.target.id, acc: Math.min(s.accurate || 0, w.atk), obsc: !!s.obscured, cover: !!s.save, alto: !!s.vantage }));
  }
  return [];
}
// Final ponzoñoso: un Marine de Plaga acaba de quedar incapacitado (solo fuera de línea)
// Se revisa tras cualquier tirada o acción (rolled, miasma): da igual de dónde venga el daño. No hay ventana en línea
// ni para la computadora (ventanaArdides no se las ofrece).
let revisionFinal = null;
function revisarFinal() {
  for (const o of OPS) if (!o.alive && o.deployed !== false && !o.escapo) aguanta(o);      // por si cayó por otra vía (veneno, un efecto)
  if (online()) return Promise.resolve();
  if (revisionFinal) return revisionFinal;
  revisionFinal = (async () => {
    sostenerUltimoDeber();   // Solo en la muerte termina el deber (Caballeros Grises)
    soltarMinaCaidos();      // Mina de disrupción (Exploradores Lobo): el Trampero que cae la deja a su lado
    for (let sq = OPS.find(debeBum); sq; sq = OPS.find(debeBum)) await bum(sq);   // ¡Bum! (Garrapato Bomba)
    for (let k = debeBoom(); k; k = debeBoom()) await boomPN(k);   // ¡Boom! (Jefe Kema y Kanijo Bombaz)
    for (const op of aturdidosNoParez()) await ventanaArdides('cambioLPA', { op });   // No te parez (Orkomandos)
    for (const op of OPS) if (!op.alive && op.deployed !== false && (esPlaga(op) || op.incapacitadoPor || esCG(op) || esMX(op) || esRE(op) || (esSK(op) && !op.huidoSK)) && !op.finalOfrecido) {
      op.finalOfrecido = true;
      await ventanaArdides('incapacitado', { op });
    }
    await trasSanitarioRA();   // ¡Sanitario! (Rastreadores): el salvado corre hasta el sanitario
    await trasPresaBA();       // Chillido de victoria y otra presa marcada (Bandaestirpe Acechante)
    renderAll();
  })().finally(() => { revisionFinal = null; });
  return revisionFinal;
}
const incapacitadosPlaga = () => revisarFinal();
// ¡Bum! (Garrapato Bomba): incapacitado sin haber usado sus Explozivoz, tira los dados; con algún 4+ las dispara centradas en
// él antes de retirarlo (solo los blancos del Área: él ya está fuera). Solo fuera de línea, como el resto de revisarFinal.
function bum(sq) {
  sq.bumHecho = true;
  return new Promise(fin => {
    const what = { k: "bum", by: sq.id, at: sq.id, tp: tray.tp, n: sq.activaciones || 0 };
    const why = rollFor(what, async (die, done, n) => {
      const dados = Array.from({ length: DADOS_BUM }, () => die());
      showRoll(dados, 4, sq.team, T.kommandos.bumTirada(sq.name));
      const ok = exitoBum(dados);
      logLine(T.kommandos.logBum(sq.name, dados.join(", "), ok) + fairNote(n), true, true);
      done();
      if (ok) {
        sq.usos = { ...(sq.usos || {}), [ARMA_EXPLOZIVOZ]: 1 };
        const lista = blancosSecundarios(sq, sq, WPN[ARMA_EXPLOZIVOZ], { save: false });
        if (lista.length) await disparosSecundarios(sq, { w: ARMA_EXPLOZIVOZ, at: sq.id }, lista, true);
        else logLine(T.kommandos.bumNadie(sq.name));
      }
      renderAll(); fin();
    });
    if (why) fin();
  });
}
// Marines de Plaga: Bendición del Abuelo (antes de la ficha nueva) y regla de arma Veneno. Texto para el registro.
function efectosPlaga(a, b, rules, dmg) {
  let extra = "";
  if (!online()) for (const c of bendicion(OPS, b, dmg, tray.tp)) extra += T.plaga.bendicion(c.op.name, c.curadas);
  if (venenoDeArma(a, b, rules, dmg > 0)) extra += T.plaga.ficha(b.name);
  return extra;
}
// Furia asesina (Expoliagores Impíos): un disparo hace que el blanco gane la ficha o quede incapacitado (ya está en el daño). Texto.
function efectosFuria(b, furia) {
  if (furia === "gana") { ganarFuria(b); return " " + T.fellgor.furiaGana(b.name); }
  if (furia === "incapacita") { b.alive = false; return " " + T.fellgor.furiaCae(b.name); }
  return "";
}
// Las reglas que contaron en una tirada, para que la escena de combate estampe el sello de cada una (con su sonido y vibración).
// base: el arma sin ajustes, para ver el daño que ganó; extra: sellos de lo que pasó después (aturdido, envenenado, choque…)
function sellos(notas, w, base, dados, extra = []) {
  const S = T.sellos, cd = critDesde(w.rules), letales = cd < 6 ? (dados || []).filter(v => v < 6 && v >= cd).length : 0;
  const mas = base ? w.dmgN - base.dmgN : 0;
  return [...new Set([letales ? S.letal(cd, letales) : "", ...(notas || []).map(n => { const [k, v] = String(n).split(/[: ]/); return S[k] ? S[k](v) : /^cover/.test(n) ? "" : T.disparo.nota(n); }),
    mas > 0 ? S.masDano(mas) : "", ...extra].filter(Boolean))].slice(0, 6);
}
// Lo que pasa después de una tirada de disparo además del daño al blanco: Devastadora con
// distancia y Aturdidora. Devuelve el texto para el registro.
function efectosDisparo(a, b, r, die = null) {
  let extra = "";
  if (quemarMente(OPS, a, b, r.w.rules, r)) extra += T.disparo.quemaMente(b.name);
  if (terrotoxinas(a, b, r.w.rules, r.critDano)) extra += T.disparo.terrotoxinas(b.name);
  extra += efectosPlaga(a, b, r.w.rules, r.dmg);
  extra += efectosFuria(b, r.furia);
  extra += reflejoEX(a, b, r, die);      // Ataque reflejado (Filo del Clan)
  registrarDisparo(a, b);           // Disparos desgarradores (Expoliagores Impíos)
  const area = danoDevastadoraArea(OPS, b, r, die);
  for (const o of area) if ((esLC(a) || esRE(o)) && !o.alive && o.team !== a.team) alIncapacitar(a, o);   // cuentan para su chequeo y para Sembrar el miedo
  if (area.length) extra += T.disparo.devArea(r.devArea.dmg, r.devArea.dist,
    area.map(o => o.name + (o.alive ? "" : T.disparo.cae)));
  for (const s of r.devSemillas || []) extra += textoSemilla(OPS.find(o => o.id === s.id), s);
  if (aturdir(b, r.w.rules, r.critG)) extra += T.disparo.aturdido(b.name);
  return extra;
}
// Una secuencia de disparo completa fuera de línea, con todas sus decisiones (repeticiones, ardides, habilidades): la del blanco
// principal y, en Área o Ráfaga, la de cada secundario, que se tira aparte (Reglas básicas). Devuelve el resultado sin aplicarlo.
// los dados de defensa que quitó la Penetración: ni los tirados, ni el de la cobertura, ni los que una regla guardó sin tirar
const quitadosDe = dfn => Math.max(0, 3 - dfn.dice.length - (dfn.cover ? 1 : 0) - (dfn.guardados || 0));
async function secuenciaDisparo(what, a, b, die) {
  let r;
  // fuera de línea: se puede usar Repetición de mando en el ataque y en la defensa
  let w = armaPara(WPN[what.w], a, b, "disparo");
  const hit = effHit(a, w), cd = critDesde(w.rules);
  const atk = rollAttack(Math.max(0, w.atk - certera(what, w)), hit, w.rules, die, a, b, !esDeLaIA(a.team) || hayDestino(), certera(what, w));
  const exitoAtk = v => v !== 1 && (v >= cd || v >= hit);
  let fijos = unosFijos(a, b, atk.dice);   // Piel desollada: los 1 no se repiten
  if ((await usarDestino([{ team: a.team, nombre: a.name, dados: atk.dice, exito: exitoAtk, fijos, seguros: atk.acc }])).length)
    recontar(atk, hit, w.rules);
  if (esLC(a)) {                       // Legión de los Condenados: Rencor ardiente y La ira del Emperador, antes de repetir
    const lc = await trasTirarLC({ op: a, rival: b, modo: 'disparo', roll: atk, hit, w, fijos, die });
    w = lc.w; fijos = lc.fijos;
    if (lc.cambio) recontar(atk, hit, w.rules);
  }
  // las repeticiones van después: el dado del destino se pone «antes de repetir» (reglas del Aquelarre)
  // Amenaza verde y Kanijo zuertudo (Peña de Noblez): viendo la tirada, antes de repetir; después esos dados ya no cambian
  // y Trabarse por la recompensa (Sucesores Recuperadores): esos dados tampoco se vuelven a repetir
  const ctxTirados = { a, b, w, what, atk, dados: atk.dice, exito: exitoAtk, die, hit, fijos, ya: atk.rerolled };
  await ventanaArdides('dadosTirados', ctxTirados);
  if (ctxTirados.relanzados) { fijos = new Set([...(fijos || []), ...ctxTirados.relanzados]); recontar(atk, hit, w.rules); }
  if (evade(a, b)) what.sinRepetir = true;      // Evasión sinuosa (Señores Dragoneros)
  if (what.sinRepetir) { delete atk.porRepetir; w = sinRepetir(w); recontar(atk, hit, w.rules); }
  const salva = salvaCon(w, b, guardaCobertura(w, b, what.cover)), conSalva = salva.lpa === null ? salva.save : T.mandragoras.salvaCon(salva.lpa);   // su Salvación o, contra Rompealmas, su LPA
  // lo que se enseña al decidir en el ataque: el rival aún no ha tirado (sus dados, con «?») y lo que entraría como mucho
  const contexto = () => ({ sub: w.name, rival: { nombre: b.name, sub: T.enCurso.salvaCon(conSalva), cubierto: !!what.cover && !w.rules.includes("Saturate"), faltan: Math.max(0, 3 - (what.cover && !w.rules.includes("Saturate") ? 1 : 0) - numero(w.rules, "Piercing") - (atk.crit ? numero(w.rules, "Piercing Crits") : 0)),
    vida: { vida: b.wounds, max: b.maxW, dano: atk.crit * w.dmgC + (atk.norm + certera(what, w)) * w.dmgN, hasta: true } } });
  if (await repetirPorArma(a, atk, hit, w, die, fijos, contexto())) { recontar(atk, hit, w.rules); usada(atk, w); }
  // Comunión (Aguijones Alados Véspid): 1 punto para repetir un dado de ataque, viendo la tirada
  if (esVespid(a) && await repeticionComunion({ a, w, what, atk, exito: exitoAtk, critico: v => v !== 1 && v >= cd, fijos, vista: contexto(), die }))
    recontar(atk, hit, w.rules);
  const ctxAtk = contexto();
  const mando = !what.sinRepetir && await repeticionDeMando(a.team, atk.dice, exitoAtk, die, a.name, ctxAtk, false, esVespid(a) || esLC(a) ? new Set([...(fijos || []), ...(atk.repetidos || [])]) : fijos, v => v !== 1 && v >= cd, { seguros: atk.acc });
  if (mando) recontar(atk, hit, w.rules);
  atk.nRep = (atk.rerolled || []).length + (atk.repetidos || []).length + (mando ? 1 : 0);   // cuántos se repitieron (Loz orkoz nunka pierden)
  anotarFallosPN(a, what, atk);        // Ezpezial del Mekániko
  if (await talismanes(a, b, atk, hit, w)) recontar(atk, hit, w.rules);      // Talismanes del clan (Señores Dragoneros)
  if (aplicarSellos(a, atk.dice, hit, w.rules)) recontar(atk, hit, w.rules);   // Sellos de pureza
  // Sigilosos: el defensor elige cómo guardar su cobertura (la computadora, sola)
  // desde aquí, cada decisión enseña lo que sacó el atacante
  enCurso.tirada = { a: { nombre: a.name, arma: w.name, dados: [...atk.dice], exito: exitoAtk, critico: v => v >= cd, seguros: atk.acc } };
  const conDefensa = () => { enCurso.tirada.d = { nombre: b.name, dados: [...r.dfn.dice], exito: salva.exito, critico: salva.critico, cobertura: r.dfn.cover, guardados: r.dfn.guardados || 0, quitados: quitadosDe(r.dfn), nota: salva.lpa === null ? "" : T.mandragoras.salvaNota(salva.lpa) }; enCurso.tirada.dano = r.dmg; enCurso.tirada.vida = b.wounds; enCurso.tirada.max = b.maxW; };
  const sig = opcionesSigilosos(b, w, what);
  if (sig.length && !esDeLaIA(b.team))
    what.sigilo = await elegirSigilosos({ quien: b.name, atacante: a.name, ids: sig, ataque: { crit: atk.crit, norm: atk.norm + certera(what, w) }, regla: conPicaro(b) ? "Pícaro" : null });
  if (habilidadDisponible(b, "danoNormal") && !esDeLaIA(b.team)) what.aura = false;   // la ventana decide
  await ventanaArdides('antesDefensa', { a, b, w, what, atk, hit, die });     // Sello del Caos (Expoliagores Impíos)
  if (what.sello) w = sinUnaPenetracion(w);
  r = resolverDisparo(what, w, hit, atk, b, die);
  // Emergencia entrelazada (Mántifex): el defensor ve sus dados y elige cuáles repite
  if (esMX(b)) conDefensa();
  const emergencia = esMX(b) ? await relanzoEmergencia(b, [...r.dfn.dice], die, salva) : null;
  if (emergencia) r = resolverDisparo(what, w, hit, atk, b, die, emergencia.dados, r.hotDado);
  // lo que sacó el atacante y cuánto cambiaría el daño si la repetición sale bien
  const siNormal = r.dev + bloquear(r.atkN, r.atkC, r.dfn.norm + 1, r.dfn.crit, w.dmgN, w.dmgC).dmg;
  const siCritico = r.dev + bloquear(r.atkN, r.atkC, r.dfn.norm, r.dfn.crit + 1, w.dmgN, w.dmgC).dmg;
  const ctxDfn = { rivalAntes: true, sub: T.enCurso.defiende, vida: { vida: b.wounds, max: b.maxW, dano: r.dmg }, gana: T.repeticion.gana(r.dmg, siNormal, siCritico, salva.lpa === null ? 6 : 1),
    rival: { nombre: a.name, sub: w.name, dados: [...atk.dice], exito: exitoAtk, critico: v => v !== 1 && v >= cd, fuera: { seguros: atk.acc } } };
  const dfn = [...r.dfn.dice];
  const zuerte = { a, b, w, what, r, dados: dfn, otros: atk.dice, exito: salva.exito };
  if (dfn.length) { conDefensa(); await ventanaArdides('dadosDefensa', zuerte); }   // Kanijo zuertudo (Peña de Noblez)
  if (zuerte.cambio || zuerte.relanzado !== undefined) r = resolverDisparo(what, w, hit, atk, b, die, dfn, r.hotDado);      // relanzado: el dado repetido junto al marcador de Defensa (Sucesores Recuperadores)
  const fijosDfn = zuerte.relanzado === undefined ? emergencia && emergencia.repetidos : new Set([...((emergencia && emergencia.repetidos) || []), zuerte.relanzado]);
  if (dfn.length && !zuerte.cambio && !crestaCerca(b) && await repeticionDeMando(b.team, dfn, salva.exito, die, b.name, ctxDfn, siCritico === r.dmg, fijosDfn, salva.critico, { cobertura: r.dfn.cover, guardados: r.dfn.guardados || 0, quitados: quitadosDe(r.dfn) }))
    r = resolverDisparo(what, w, hit, atk, b, die, dfn, r.hotDado);
  conDefensa();
  // Fisiología transhumana: tras la defensa, un éxito normal se guarda como crítico
  if ((await ventanaArdides('trasDefensa', { a, b, w, r, what })).length) r = resolverDisparo(what, w, hit, atk, b, die, [...r.dfn.dice], r.hotDado);
  // Aura de hierro: un dado normal va a hacerle daño: ¿lo ignora?
  if (r.auraPosible && what.aura === false && await preguntarHabilidad("aura", [a.name, w.dmgN], b.name)) {
    what.aura = true;
    r = resolverDisparo(what, w, hit, atk, b, die, [...r.dfn.dice], r.hotDado);
  }
  // Ardides de tiroteo al recibir daño (p. ej. Todo es polvo): cuántos dados normales llegan
  const resto = r.aura ? { n: 0, c: 0 } : bloquear(r.atkN, r.atkC, r.dfn.norm, r.dfn.crit, w.dmgN, w.dmgC);
  conDefensa();
  await ventanaArdides('recibirDano', { a, b, w, r, normales: resto.n, criticos: resto.c });
  enCurso.tirada = null;
  return r;
}
// Cada blanco secundario, uno tras otro: su propia secuencia, con su escena de combate, sin gastar PA ni usos; Sobrecalentamiento solo se
// tira en el principal. La siguiente espera a que se cierre la escena de la anterior.
// caido: el tirador ya está incapacitado (¡Bum! del Garrapato Bomba) y dispara igual
// la escena de un disparo ya resuelto; paso: «Blanco 2 de 3 · Área 2″» cuando el arma alcanza a varios
function escenaDisparo(a, b, r, what, vidaAntes, line, paso = "") {
  return escenaCombate({ tipo: "shoot", paso, a, b, atq: { dice: r.atk.dice, hit: r.hit, cd: critDesde(r.w.rules), seguros: r.atk.acc }, def: { dice: r.dfn.dice, hit: r.salva.save, lpa: r.salva.lpa, cobertura: r.dfn.cover, guardados: r.dfn.guardados || 0, quitados: quitadosDe(r.dfn) }, antes: vidaAntes, armas: [r.w.name, null],
      veneno: [false, line.includes(T.disparo.terrotoxinas(b.name)) || line.includes(T.plaga.ficha(b.name))],
      reglas: sellos([r.atk.usoRegla, ...r.notes].filter(Boolean), r.w, WPN[what.w], r.atk.dice, [line.includes(T.disparo.aturdido(b.name)) ? T.sellos.aturde : "", line.includes(T.disparo.terrotoxinas(b.name)) || line.includes(T.plaga.ficha(b.name)) ? T.sellos.envenena : ""]), resumen: T.escenaCombate.dispara(nombreColor(a), nombreColor(b), r.dmg) + (!b.alive ? T.escenaCombate.incapacitado(nombreColor(b)) : isInjured(b) ? T.escenaCombate.lesionado(nombreColor(b)) : "") });
}
// «Área 2″» o «Ráfaga 2″» si el arma alcanza a más de uno
export function reglaArea(w) { const x = (w ? w.rules : []).find(q => /^(Blast|Torrent)\b/.test(q)); return x ? traducirRegla(x) : ""; }
// what.sinPrincipal: no hay blanco principal, todos son de la lista (Asalto con antorcha celeste)
async function disparosSecundarios(a, what, lista, caido = false, regla = "") {
  const area = !what.sinPrincipal && !!distanciaRegla(WPN[what.w].rules, "Blast"), desde = what.sinPrincipal ? 1 : 2, total = lista.length + desde - 1;
  for (const [k, s] of lista.entries()) {
    const b = OPS.find(o => o.id === s.id);
    if ((!a.alive && !caido) || !b || !b.alive) continue;
    if (!online()) { await asentado(); if (!b.alive) continue; }
    const w2 = { k: "shoot", by: a.id, at: b.id, w: what.w, acc: s.acc, obsc: s.obsc, cover: s.cover, sec: what.at, ...(area ? { area: true } : {}), ...(s.alto ? { alto: true } : {}) };
    await new Promise(fin => {
      const why = rollFor(w2, async (die, done, n) => {
        await reunirDados(b);           // Loz fuertez mandan (Peña de Noblez)
        b.tras = false; b.sec = area;   // sec: blanco secundario de Área (Camuflado de la Cepasombría no vale)
        const r = n != null || online() ? shootRoll(w2, a, b, die) : await secuenciaDisparo(w2, a, b, die);
        delete b.sec;
        if (!r) { fin(); return; }
        r.notes.push(...notasPN(b, WPN[what.w]), ...notasRA(a, b, WPN[what.w]), ...notasEX(a, b, WPN[what.w]), ...notasBA(a, b, WPN[what.w], what.sec ? null : state.lastShot), ...notasRE(a, b, WPN[what.w])); finDisparoEnLineaPN(b, r);
        const vidaAntes = [a.wounds, b.wounds];
        showRoll(r.atk.dice, r.hit, a.team, T.disparo.tiradaAtq(a.name));
        showRoll(r.dfn.dice, r.salva.save, b.team, T.disparo.tiradaDef(b.name, r.dfn.cover) + (r.salva.lpa === null ? "" : T.mandragoras.salvaNota(r.salva.lpa)));
        const lpaB = b.apl;
        b.wounds = Math.max(0, b.wounds - r.dmg);
        if (a.team !== b.team) a.danoHecho = (a.danoHecho || 0) + vidaAntes[1] - b.wounds;
        const reanimador = b.wounds === 0 && !r.semilla ? reanimarCC(b, [what.at, ...lista.map(x => x.id)]) : null;   // Reanimar
        if (r.semilla) b.semillaUsada = true;     // Semilla de renacimiento (r.dmg ya la cuenta)
        if (r.aura) gastarHabilidad(b, "aura");
        let line = (reanimador ? T.canoptico.logReanimar(reanimador.name, b.name) + ' ' : '') + `${what.sinPrincipal ? "" : T.disparo.secundario + " "}` + T.disparo.log(a.name, b.name, r.w.name, fmtDice(r.atk.dice), fmtDice(r.dfn.dice), r.dfn.cover, r.dmg, r.notes);
        const sigueS = b.wounds === 0 ? aguanta(b) : null;      // Red Terror: no cae
        if (sigueS) line += sigueS;
        else if (b.wounds === 0) { b.alive = false; line += T.heridas.incapacitado; if (a.team !== b.team) alIncapacitar(a, b); }
        else if (isInjured(b)) line += T.heridas.lesionado;
        line += textoSemilla(b, r.semilla) + efectosDisparo(a, b, r, die) + trasDisparoCC(a, b, r, die) + trasDisparoVespid(a, b, r) + trasDisparoMX(a, b, r);
        const escena = escenaDisparo(a, b, r, what, vidaAntes, line, T.escenaCombate.blanco(k + desde, total, regla));
        logLine(line + fairNote(n), r.dmg > 0, !escena);
        rolled(n, done);
        if (reanimador && b.alive) correrReanimado(b, reanimador, { terminar: o => endActivation(o), esIA: s => esDeLaIA(s) });
        await festinMD(a, b, dadosQueHieren(r, r.w, vidaAntes[1]), lpaB);   // Festín de almas (Mandrágoras)
        fin();
      });
      if (why) fin();
    });
  }
}
// Por qué algo no se puede hacer: queda en el registro y sale un aviso en el centro (en el teléfono
// no hay tooltips ni se ve el registro). Se cierra solo.
function explicar(texto) {
  logLine(texto);
  aviso(texto, false, { siempre: true, ms: 7000, clave: "explica" });
}
// motivos que no dependen del blanco elegido: se dicen primero
const ANTES_QUE_EL_BLANCO = new Set(["sinPA", "sinPAExtra", "yaHecha", "reaccionNo", "bajoTierra", "armaPesada", "armaAgotada", "psiquicaRepetida", "dosPsiquicas", "sinBolter"]);
// «Según las reglas no puede …»: sin PA, con las cuentas; sin blanco, qué pasa con cada enemigo
function noPuedePorque(op, accion, r) {
  const M = T.reglas.motivo, coste = costeAccion(op, accion);
  let m = M[r.motivo] || r.motivo;
  if (r.motivo === "sinPA") m = M.sinPACuenta(coste, op.ap ?? op.apl);
  if (accion === "shoot" && (r.motivo === "sinBlanco" || r.motivo === "fueraDeAlcance")) {
    const w = WPN[op.weapon], tiros = shotsFrom({ x: op.x, y: op.y, z: op.z || 0, team: op.team, op });
    if (r.motivo === "sinBlanco") {
      const n = {};
      for (const s of tiros) if (!SHOT_KINDS[s.kind].valid) { const k = s.sight.invisible || s.kind; n[k] = (n[k] || 0) + 1; }   // invisible: Campos de sigilo
      const partes = Object.entries(n).map(([k, c]) => T.reglas.cuentaBlancos[k](c));
      if (partes.length) m += T.reglas.enemigos(partes.join(", "));
    } else {
      const cerca = Math.min(...tiros.filter(s => SHOT_KINDS[s.kind].valid).map(s => s.range));
      if (isFinite(cerca)) m = T.reglas.alcanceCuenta(alcanceArma(w), cerca);
    }
  }
  return T.reglas.noPuede(T.reglas.accion[accion], m);
}
// Por qué no se puede disparar ahora (o null): lo que doShoot comprobaría, sin hacer nada
function razonNoDisparar() {
  const a = state.sel;
  if (!a) return null;
  let w = WPN[a.weapon];
  if (w.type !== "R") return T.disparo.armaDeCombate;
  if (esAutoBlanco(a, w)) {               // Explosiva*: sin blanco que elegir
    if (agotada(a, a.weapon)) return T.disparo.agotada(w.name);
    const pa = puede(a, "shoot", OPS);
    return pa.ok ? null : T.reglas.noPuede(T.reglas.accion.shoot, T.reglas.motivo[pa.motivo] || pa.motivo);
  }
  const antes = puede(a, "shoot", OPS);
  if (!antes.ok && ANTES_QUE_EL_BLANCO.has(antes.motivo)) return noPuedePorque(a, "shoot", antes);
  if (!state.target) return T.disparo.eligeBlanco;
  const no = cannotShoot(selEye());
  if (no) return T.disparo.noPuedeLog(a.name, noShootWhy(no));
  if (blancoFueraDeZona(a, state.target, OPS)) return T.fellgor.contundenteFuera(state.target.name);   // Ataque contundente
  const presa = soloContraPresa(a, state.target);
  if (presa) return T.mandragoras.soloPresa(presa.name);   // Persecución obsesiva
  if (motivoOtroMX(a, state.target)) return motivoOtroMX(a, state.target);   // Emboscada subterránea (Mántifex)
  if (motivoMarcado(a, state.target)) return motivoMarcado(a, state.target);   // Rastreadores: marcó a otro en esta activación
  const shot = state.lastShot;
  if (shot && valeConRA(a, w, shot)) return null;      // Fuego de apoyo o Visor de análisis (Rastreadores)
  if (shot) w = armaConArdid(a, w, shot);   // Avistar la presa, Sentidos aguzados
  if (!shot || !(SHOT_KINDS[shot.kind].valid || buscadoraAplica(w, shot))) return T.disparo.noValido(state.target.name, shot ? shotWhy(shot) : T.disparo.sinBlanco);
  if (!blancoValidoCon(w, shot)) return T.disparo.fueraDeAlcance(state.target.name, w.name, alcanceArma(w), shot.range);
  if (agotada(a, a.weapon)) return T.disparo.agotada(w.name);
  const sinPuntos = sinPuntosDisparo(a, state.target);   // Comunión (Aguijones Alados Véspid)
  if (sinPuntos) return sinPuntos;
  const pr = puede(a, "shoot", OPS);
  if (!pr.ok) return T.reglas.noPuede(T.reglas.accion.shoot, T.reglas.motivo[pr.motivo] || pr.motivo);
  return null;
}
// ¿Llega `a` a combatir a `b`? Dentro de su zona de control, o por una puerta (Combatir en puerta, src/game/puertas.js)
const alcanzaCombate = (a, b) => enControl(a, b) || peleaEnPuerta(a, OPS).objetivos.includes(b) || alcanzaExtra(a, OPS).includes(b);
function razonNoCombatir() {
  const a = state.sel;
  if (!a) return null;
  const antes = puede(a, "fight", OPS);
  if (!antes.ok) return noPuedePorque(a, "fight", antes);
  if (!state.target) return T.combate.eligeBlanco;
  if (!alcanzaCombate(a, state.target)) return T.combate.fueraDeZona(CTRL);
  const presa = soloContraPresa(a, state.target);
  if (presa) return T.mandragoras.soloPresa(presa.name);   // Persecución obsesiva
  if (motivoOtroMX(a, state.target)) return motivoOtroMX(a, state.target);
  const pr = puede(a, "fight", OPS);
  if (!pr.ok) return T.reglas.noPuede(T.reglas.accion.fight, T.reglas.motivo[pr.motivo] || pr.motivo);
  return null;
}
const armaConArdid = (a, w, shot) => armaConEmboscada(a, armaConAguzados(a, armaConAvistar(a, w, shot), shot), shot);
const ACCION_DE = { "mv-reposition": "reposition", "mv-dash": "dash", "mv-charge": "charge", "mv-fallBack": "fallBack" };
// El motivo por el que el botón de la barra de acciones no se puede usar ahora (o null)
accionesHooks.movRevertible = () => (ultimoMov && state.sel && ultimoMov.id === state.sel.id && ultimoMov.guardado === guardados ? ultimoMov : null);
accionesHooks.revertir = () => { const m = accionesHooks.movRevertible(); if (m) deshacerMovimiento(m.tipos[m.tipos.length - 1]); };
accionesHooks.porQue = id => {
  if (!state.sel) return null;
  if (id === "shootbtn") return razonNoDisparar();
  if (id === "fightbtn") return razonNoCombatir();
  if (id === "ordbtn") return T.orden.fijada;
  const op = id === "tgtbtn" ? paraApuntar(state.sel) : state.sel, a = id === "tgtbtn" ? "shoot" : ACCION_DE[id];
  if (!a) return null;
  const r = puede(op, a, OPS);
  return r.ok ? null : noPuedePorque(op, a, r);
};
// el agente con el arma con la que dispararía (acciones.js hace lo mismo para decidir el botón)
const paraApuntar = op => { const k = armaParaDisparar(op, OPS); return k && k !== op.weapon ? { ...op, weapon: k } : op; };
// lo mismo en dos palabras, para ponerlo en el propio botón
accionesHooks.porQueCorto = id => {
  const op = state.sel, C = T.reglas.corto;
  if (!op) return null;
  if (id === "ordbtn") return C.ordenFijada;
  const r = puede(id === "tgtbtn" ? paraApuntar(op) : op, id === "tgtbtn" || id === "shootbtn" ? "shoot" : id === "fightbtn" ? "fight" : ACCION_DE[id], OPS);
  if (id === "shootbtn" && state.target && !(!r.ok && ANTES_QUE_EL_BLANCO.has(r.motivo))) {   // con blanco elegido: qué pasa con ese blanco
    const w = WPN[op.weapon], s = state.lastShot;
    if (w && w.type === "R" && s && !cannotShoot(selEye()) && !valeConRA(op, w, s)) {
      const con = armaConArdid(op, w, s);
      if (!(SHOT_KINDS[s.kind].valid || buscadoraAplica(con, s))) return C.blanco[s.sight.invisible || s.kind];
      if (!blancoValidoCon(con, s)) return C.fueraDeAlcance;
    }
  }
  return r.ok ? C.otro : C[r.motivo] || C.otro;
};
export async function doShoot() {
  if (!state.sel) return;
  let w = WPN[state.sel.weapon];
  // Explosiva* (Garrapato Bomba): no se elige blanco; él mismo es el principal, sin cobertura ni ofuscado, aun trabado
  const auto = !!w && w.type === "R" && esAutoBlanco(state.sel, w);
  // Quemar (Jefe Kema): se elige dónde va el marcador, no un blanco
  if (auto && esQuemar(w)) {
    const p = puede(state.sel, "shoot", OPS);
    if (!p.ok) { explicar(T.reglas.noPuede(T.reglas.accion.shoot, T.reglas.motivo[p.motivo] || p.motivo)); return; }
    return dispararQuemando(state.sel, state.target);
  }
  if (auto) state.target = state.sel;
  if (!state.target) return;
  if (w.type !== "R") { explicar(T.disparo.armaDeCombate); return; }
  const no = auto ? null : cannotShoot(selEye());
  if (no) { explicar(T.disparo.noPuedeLog(state.sel.name, noShootWhy(no))); return; }
  if (!auto && blancoFueraDeZona(state.sel, state.target, OPS)) { explicar(T.fellgor.contundenteFuera(state.target.name)); return; }   // Ataque contundente
  const presa = !auto && soloContraPresa(state.sel, state.target);
  if (presa) { explicar(T.mandragoras.soloPresa(presa.name)); return; }   // Persecución obsesiva (Mandrágoras)
  if (motivoOtroMX(state.sel, state.target)) { explicar(motivoOtroMX(state.sel, state.target)); return; }   // Emboscada subterránea (Mántifex)
  if (!auto && motivoMarcado(state.sel, state.target)) { explicar(motivoMarcado(state.sel, state.target)); return; }   // Rastreadores: marcó a otro
  if (!auto) refreshSight();             // judge it as things stand now, not when targeted
  let shot = auto ? { kind: "clear", accurate: 0, obscured: false, save: false, range: 0 } : state.lastShot;
  if (shot && !auto) w = usarAvistar(state.sel, w, shot);   // Avistar la presa: Alcance 6″ y Buscadora si así el blanco es válido
  if (shot && !auto) {                   // Sentidos aguzados: lo mismo, por 1 PM
    const tirador = state.sel, blanco = state.target, w2 = await usarAguzados(tirador, w, shot);
    if (!w2 || state.sel !== tirador || state.target !== blanco) { renderAll(); return; }
    w = w2;
  }
  if (shot && !auto) {                   // Preparar emboscada (XV26 Sigilo): Buscadora junto a su marcador, que se retira al acabar
    const tirador = state.sel, blanco = state.target, w3 = await usarEmboscada(tirador, w, shot);
    if (!w3 || state.sel !== tirador || state.target !== blanco) { finDisparoXV(tirador); renderAll(); return; }
    w = w3;
  }
  if (shot && !auto && esRA(state.sel)) {      // Fuego de apoyo y Visor de análisis (Rastreadores): solo si sin ellos no es blanco válido
    const tirador = state.sel, blanco = state.target;
    if (!await usarAyudaRA(tirador, w, shot) || state.sel !== tirador || state.target !== blanco) { finDisparoRA(tirador); renderAll(); return; }
    shot = state.lastShot;
  }
  if (!auto && (!shot || !(SHOT_KINDS[shot.kind].valid || buscadoraAplica(w, shot)))) {
    explicar(T.disparo.noValido(state.target.name, shot ? shotWhy(shot) : T.disparo.sinBlanco));
    renderAll(); return;
  }
  if (!auto && !blancoValidoCon(w, shot)) {        // Alcance x: más lejos que el alcance del arma
    explicar(T.disparo.fueraDeAlcance(state.target.name, w.name, alcanceArma(w), shot.range)); return;
  }
  if (agotada(state.sel, state.sel.weapon)) { explicar(T.disparo.agotada(w.name)); return; }
  // ya disparó todas las veces que puede, sin PA, o repite arma psíquica (regla Astartes)
  const pr = puede(state.sel, "shoot", OPS);
  if (!pr.ok && ["yaHecha", "sinPA", "sinPAExtra", "psiquicaRepetida", "dosPsiquicas", "sinBolter", "vueloRaudo", "antorchaCeleste", "dronEvasivo", "pilotajeRepetida", ...VETOS_PN, ...VETOS_MD].includes(pr.motivo)) {
    explicar(T.reglas.noPuede(T.reglas.accion.shoot, T.reglas.motivo[pr.motivo])); return;
  }
  // Comunión (Aguijones Alados Véspid): un blanco que no es el más cercano cuesta 1 punto, y se confirma
  const pago = auto ? { ok: true, forma: null } : await pagoDisparo(state.sel, state.target);
  if (!pago.ok) { const p = state.sel && state.target && sinPuntosDisparo(state.sel, state.target); if (p) explicar(p); return; }
  if (!state.sel || !state.target) return;
  // Auspex: al elegir blanco, los enemigos a 8″ o menos no pueden estar ofuscados
  const ctxBlanco = { a: state.sel, b: state.target, shot };
  if (!online() && !auto) await ventanaArdides('elegirBlanco', ctxBlanco);
  if (ctxBlanco.primero && ctxBlanco.reevaluar && state.sel && state.target) { refreshSight(); shot = state.lastShot || shot; ctxBlanco.reevaluar = false; }   // XV26 Sigilo: las bengalas y lo que tape al blanco original valen también para el dron
  if (ctxBlanco.sustituto && state.sel) state.target = ctxBlanco.sustituto;   // Esclavo para el sacrificio (Círculo Canóptico)
  if (!state.sel || !state.target) return;
  if (ctxBlanco.reevaluar) { refreshSight(); shot = state.lastShot; }   // Ocelos (Aguijones Alados Véspid)
  if (ctxBlanco.arma) w = ctxBlanco.arma(w);      // Multiapuntadores XV26
  if (ctxBlanco.regla) w = { ...w, rules: [...w.rules, ctxBlanco.regla] };   // Gema de alma (Mandrágoras): Área en este disparo
  // what is rolled for: the shot as this table judges it, fixed before the dice are known
  const what = {k: "shoot", by: state.sel.id, at: state.target.id, w: state.sel.weapon,
                acc: Math.min(shot.accurate, w.atk), obsc: !!shot.obscured && !auspexVale(state.sel, state.target), cover: !!shot.save, ...(shot.vantage ? {alto: true} : {}), ...(cubreLaPortatil(shot, state.target) ? {tras: true} : {}), ...queDisparo(state.sel, pago.forma)};
  // Área / Ráfaga: quiénes más reciben el disparo, decidido al apuntar
  const tirador = state.sel, multiple = variosBlancos(w), secundarios = multiple ? await blancosDePN(state.sel, state.target, w) : blancosSecundarios(state.sel, state.target, w, shot).filter(x => !ctxBlanco.solo || x.id === ctxBlanco.solo);   // multiple: Salva y Rociar (Jefe Dakka)
  if (multiple && (state.sel !== tirador || !state.target || state.target.id !== what.at)) return;
  if (secundarios.length && !multiple) logLine(T.disparo.secundarios(distanciaRegla(w.rules, "Blast") ? "area" : "rafaga",
    secundarios.map(s => OPS.find(o => o.id === s.id).name)));
  empezarDisparoBA();      // Bandaestirpe Acechante: si cae la presa marcada, se elige otra al acabar la acción
  if (!auto) empezarDisparoRA(state.sel, state.target, [what.at, ...secundarios.map(x => x.id)]);   // Rastreadores: ¡Sanitario! y Fuego de supresión
  if (auto) state.target = null;          // el blanco era él mismo: no queda apuntado
  // la tirada puede esperar decisiones del jugador: la promesa se cumple al resolverse (la IA la espera)
  let terminar;
  const hecho = new Promise(r => { terminar = r; }), quienDispara = state.sel;
  hecho.then(() => finAguzados(quienDispara));   // Sentidos aguzados: solo esta acción de Disparar
  hecho.then(() => { acabarDisparoBA(); finDisparoBA(quienDispara); });      // las balas especiales: solo esta acción de Disparar
  hecho.then(() => finDisparoSK(quienDispara));   // ¡Más-Más Poder! (Marea Skaven): solo esta acción de Disparar
  hecho.then(() => finDisparoRA(quienDispara));   // Visor de análisis y Fuego de apoyo (Rastreadores)
  hecho.then(() => { if (!esXV(quienDispara) && !tray.bengalaXV) return; finDisparoXV(quienDispara); renderAll(); });   // XV26 Sigilo: bengalas, telemetría y marcador de Emboscada
  const why = rollFor(what, async (die, done, n, cancel) => {
    // the dice arrive a moment after the click: judge again what they are for
    const a = OPS.find(o => o.id === what.by), b = OPS.find(o => o.id === what.at);
    if (!a || !b || !a.alive || !b.alive || (!a.gratisDisparar && a.ap < costeAccion(a, "shoot", what.w)) || a.weapon !== what.w) {
      cancel();
      logLine(T.disparo.yaNo(a ? a.name : what.by));
      renderAll(); terminar(); return;
    }
    snapshot();
    if (what.com) cobrar(a, what.com);     // Comunión: se paga ahora, así deshacer la devuelve
    b.tras = !!what.tras;   // la barricada portátil le mejora la Salvación
    await empiezaAtaquePN(a, b === a ? null : b);     // Loz fuertez mandan (Peña de Noblez)
    let r;
    if (n != null || online()) r = shootRoll(what, a, b, die);   // en línea: sin decisiones a mitad de tirada
    else {
      r = await secuenciaDisparo(what, a, b, die);
    }
    r.notes.push(...notasPN(b, WPN[what.w]), ...notasRA(a, b, WPN[what.w]), ...notasEX(a, b, WPN[what.w]), ...notasBA(a, b, WPN[what.w], what.sec ? null : state.lastShot), ...notasRE(a, b, WPN[what.w], state.lastShot), ...notasSK(a, b)); finDisparoEnLineaPN(b, r);
    const vidaAntes = [a.wounds, b.wounds];   // para la escena de combate
    showRoll(r.atk.dice, r.hit, a.team, T.disparo.tiradaAtq(a.name));
    showRoll(r.dfn.dice, r.salva.save, b.team, T.disparo.tiradaDef(b.name, r.dfn.cover) + (r.salva.lpa === null ? "" : T.mandragoras.salvaNota(r.salva.lpa)));
    const lpaB = b.apl;                      // la de antes de quedar aturdido: no cambia durante la acción
    b.wounds = Math.max(0, b.wounds - r.dmg);
    a.danoHecho = (a.danoHecho || 0) + vidaAntes[1] - b.wounds;   // para el mejor agente (pantalla-fin.js)
    const reanimador = b.wounds === 0 && !r.semilla ? reanimarCC(b, [b.id, ...secundarios.map(x => x.id)]) : null;   // Reanimar (Círculo Canóptico)
    if (r.semilla) b.semillaUsada = true;         // Semilla de renacimiento (r.dmg ya la cuenta)
    if (r.aura) gastarHabilidad(b, "aura");       // Aura de hierro: ya la gastó
    if (a.gratisDisparar) delete a.gratisDisparar; else a.ap -= costeAccion(a, "shoot", what.w);   // ¡Dakka a toda mecha!: un Disparar gratis
    trasDisparoMD(a, what.w); anotarAtaqueMD(a, b);   // Dardos de hueso, Persecución obsesiva (Mandrágoras)
    a.used.push("shoot"); a.disparosBatalla = (a.disparosBatalla || 0) + 1;   // Posición oculta (Francotiradork)
    a.psiPI = [...(a.psiPI || []), what.w];   // armas ya usadas en este punto de inflexión (Cábala psíquica)
    a.disparadas = [...(a.disparadas || []), what.w.split("~")[0]];   // Astartes: armas psíquicas ya usadas
    a.usos = { ...(a.usos || {}), [what.w]: ((a.usos || {})[what.w] || 0) + 1 };   // Limitada
    let line = T.disparo.log(a.name, b.name, r.w.name, fmtDice(r.atk.dice), fmtDice(r.dfn.dice), r.dfn.cover, r.dmg, r.notes);
    const sigue = b.wounds === 0 ? aguanta(b) : null;      // Red Terror: no cae
    if (sigue) line += sigue;
    else if (b.wounds === 0) { b.alive = false; line += T.heridas.incapacitado; alIncapacitar(a, b); }
    else if (isInjured(b)) line += T.heridas.lesionado;
    if (r.selfDmg) {                     // Sobrecalentamiento: el tirador se daña
      a.wounds = Math.max(0, a.wounds - r.selfDmg);
      line += T.disparo.sobrecalentado(a.name, r.selfDmg);
      if (a.wounds === 0) { a.alive = false; line += T.heridas.incapacitado; }
    }
    line += textoSemilla(b, r.semilla) + efectosDisparo(a, b, r, die);     // Devastadora con distancia, Aturdidora
    if (reanimador) line += T.canoptico.logReanimar(reanimador.name, b.name);
    line += trasDisparoSK(a, b, r);       // Marea Skaven: lo que le cuestan los 1
    line += trasDisparoVespid(a, b, r);   // Aguijones Alados Véspid: Fragmento de neutrones
    line += trasDisparoMX(a, b, r); anotarAtaqueMX(a, b);   // Mántifex: Veneno; Emboscada subterránea
    line += trasDisparoCC(a, b, r, die);  // Círculo Canóptico: Destierro dimensional, Defensa agresiva, Cambiafases
    const escena = escenaDisparo(a, b, r, what, vidaAntes, line, secundarios.length ? T.escenaCombate.blanco(1, secundarios.length + 1, reglaArea(w)) : "");
    logLine(line + fairNote(n), r.dmg > 0, !escena);   // también en un aviso en pantalla (si no hay escena de combate)
    rolled(n, done);
    if (secundarios.length) await disparosSecundarios(a, what, secundarios, auto, reglaArea(w));
    await hazRE(a, b, r);                 // Haz* (Sucesores Recuperadores): los que quedan en línea detrás del blanco
    ataqueResueltoPN();                   // Peña de Noblez: ya se tiró contra todos
    if (reanimador && b.alive) correrReanimado(b, reanimador, { terminar: o => endActivation(o), esIA: s => esDeLaIA(s) });   // Explosiva*: el Área estalla aunque él ya cayera
    if (!esDeLaIA(a.team) && mayControl(a)) await acechadora(a);   // Formación Acechadora (Saurios de Lustria)
    trasDisparoBA(a, what.w); trasDisparoEX(a, what.w); acabarDisparoBA();
    finDisparoRA(a);                      // Rastreadores: la acción terminó; el salvado por el sanitario puede correr
    await incapacitadosPlaga([b, a]);     // Final ponzoñoso (Marines de Plaga)
    await trasPresaBA();
    await trasSanitarioRA();              // (la revisión de arriba pudo empezar antes de acabar la acción)
    finDisparo(a);                        // Ocelos termina con la acción
    finDisparoMX(a, what.w);              // Saco dorsal distendido (Mántifex): se vacía
    finDisparoLC(a);                      // Proyectiles Aparición (Legión de los Condenados)
    await ponerLluvia(a, b, r.w);         // Bombardeo de neutrones (Bombaceleste)
    await festinMD(a, b, dadosQueHieren(r, r.w, vidaAntes[1]), lpaB); renderAll();   // Festín de almas (Mandrágoras)
    // Ardides al terminar el Disparo (Escurridizos): solo fuera de línea
    if (!online() && a.alive && b.alive) { await ventanaArdides('trasAtaque', { a, b, w: r.w, r, what }); renderAll(); }
    await finAtaquePN(a, b, { shot: what, w: what.w });
    await trasDispararEnemigoEX(a);       // Centinela del Nexo (Leyacechador en guardia)
    terminar();
  });
  if (why) { hint(T.disparo.aunNo(why)); terminar(); }
  return hecho;
}
// a roll's result is in: send it (online), and online a shared roll can't be undone
function rolled(n, done) {
  done();
  revisarFinal();
  if (n != null) undoStack.length = 0;
  cancelMode(); renderAll();
  control.alComprobarFin();        // ¿un bando se quedó sin agentes?
}
// opts (Saurios de Lustria: Barrido del martillo, Ejemplo depredador): { by, at, gratis } lucha gratis (0 PA, sin
// gastar la acción de Combatir) un agente cualquiera contra otro, en vez del agente y el blanco elegidos.
export function doFight(opts = {}) {
  const A = opts.by ? OPS.find(o => o.id === opts.by) : state.sel, B = opts.at ? OPS.find(o => o.id === opts.at) : state.target;
  const gratis = !!opts.gratis;
  if (!A || !B) return;
  // Esclavo para el sacrificio (Círculo Canóptico): otro constructo combate en lugar del Geomante, como si estuviera en zona de control
  if (!opts.esclavoVisto && !online() && candidatos(tray, 'elegirBlanco', { a: A, b: B, combate: true }).length) {
    const ctx = { a: A, b: B, combate: true };
    return ventanaArdides('elegirBlanco', ctx).then(() => doFight({ ...opts, by: A.id, at: (ctx.sustituto || B).id, esclavoVisto: true, esclavo: !!ctx.sustituto }));
  }
  if (!opts.esclavo && !alcanzaCombate(A, B)) { explicar(T.combate.fueraDeZona(CTRL)); return; }
  if (motivoOtroMX(A, B)) { explicar(motivoOtroMX(A, B)); return; }   // Emboscada subterránea (Mántifex)
  // ya combatió todas las veces que puede (dos, si es Astartes) o no le quedan PA
  const pr = gratis ? { ok: true } : puede(A, "fight", OPS);
  if (!pr.ok && ["yaHecha", "sinPA", "sinPAExtra", "pilotajeRepetida", ...VETOS_MD].includes(pr.motivo)) {
    explicar(T.reglas.noPuede(T.reglas.accion.fight, T.reglas.motivo[pr.motivo])); return;
  }
  const presa = !gratis && soloContraPresa(A, B);
  if (presa) { explicar(T.mandragoras.soloPresa(presa.name)); return; }   // Persecución obsesiva (Mandrágoras)
  const what = {k: "fight", by: A.id, at: B.id, wa: meleeKey(A),
                wb: B.weapons.find(k => WPN[k].type === "M") || "knife"};
  let terminar;
  const hecho = new Promise(r => { terminar = r; });
  const why = rollFor(what, async (die, done, n, cancel) => {
    const a = OPS.find(o => o.id === what.by), b = OPS.find(o => o.id === what.at);
    if (!a || !b || !a.alive || !b.alive || (!gratis && !a.gratisCombatir && a.ap < 1) || (!opts.esclavo && !alcanzaCombate(a, b))) {
      cancel();
      logLine(T.combate.yaNo(a ? a.name : what.by));
      renderAll(); terminar(); return;
    }
    snapshot();
    if (!online() && esDE(a) && !gratis) regenerarDE(a);      // Regeneración: al empezar su activación, antes de tirar
    let r, pelea = null, escapa = null;
    await empiezaAtaquePN(a, b, true);    // Loz fuertez mandan (Peña de Noblez)
    if (n != null || online()) r = fightRoll(what, a, b, die);   // en línea: decisiones automáticas
    else {
      // fuera de línea: Repetición de mando y, en cada turno, golpear o bloquear (la IA decide sola)
      await ventanaArdides('contraatacar', { a, b, what });      // Descarga a bocajarro (Rastreadores)
      if (!b.alive) {      // Puñalada por la Espalda (Marea Skaven): cayó antes de tirar los dados
        if (!gratis && a.gratisCombatir) delete a.gratisCombatir; else if (!gratis) a.ap -= 1;
        if (!gratis) a.used.push("fight");
        finCombateSK(a); cancel(); rolled(null, done); await incapacitadosPlaga([b, a]); renderAll(); terminar(); return;
      }
      for (const o of [a, b]) await ofrecerMaestria(o, s => mayControl({ team: s }) && !esDeLaIA(s));   // Maestría némesis (Caballeros Grises)
      const est = empezarCombate({ ...what, manual: [!esDeLaIA(a.team) || hayDestino(), !esDeLaIA(b.team) || hayDestino()] }, a, b, die);
      const lados = [[0, a, est.ra, est.hitA, est.wa], [1, b, est.rb, est.hitB, est.wb]];
      for (const [k, op, , , w] of lados) if (w.asiste) logLine(T.combate.asisten(asistentes(op, k ? a : b).map(o => o.name).join(' y '), op.name, w.asiste), true);
      if (est.primero && !b.bocaRA && !b.primeroBA) logLine(T.combate.guarnecida(b.name), true);   // Fortaleza guarnecida
      finCombateRA(b); finCombateBA(b); finCombateSK(a);
      const reclasificar = (k, roll, hit, w) => {
        recontar(roll, hit, w.rules);
        est.pools[k].crit = roll.crit; est.pools[k].norm = roll.norm + (est.acc[k] || 0);
      };
      // El destino es mi arma: antes de repetir, sobre los dados de cualquiera de los dos
      const fijosC = lados.map(([k, op, roll]) => unosFijos(op, k === 0 ? b : a, roll.dice));   // Piel desollada: los 1 no se repiten
      // Escudos decorativos: tras tirar el rival, antes de repetir
      for (const [k, angel] of [[0, a], [1, b]]) await ventanaArdides('trasAtaqueCombate', { angel, k, a, b, est, lados, fijos: fijosC, reclasificar });
      const grupos = lados.map(([k, op, roll, hit, w]) => ({ team: op.team, nombre: op.name, dados: roll.dice,
        exito: v => v !== 1 && (v >= critDesde(w.rules) || v >= hit), fijos: fijosC[k], seguros: roll.acc }));
      for (const k of await usarDestino(grupos)) reclasificar(k, lados[k][2], lados[k][3], lados[k][4]);
      for (const l of lados) if (esLC(l[1])) {      // Legión de los Condenados: Rencor ardiente y La ira del Emperador, antes de repetir
        const k = l[0], lc = await trasTirarLC({ op: l[1], rival: k ? a : b, modo: k ? 'contraataque' : 'combate', roll: l[2], hit: l[3], w: l[4], fijos: fijosC[k], die });
        l[4] = lc.w; est.pools[k].w = lc.w; if (k) est.wb = lc.w; else est.wa = lc.w;
        fijosC[k] = lc.fijos;
        if (lc.cambio) reclasificar(k, l[2], l[3], l[4]);
      }
      if (await hambreFeral(a, b, lados[0][2], lados[0][3], lados[0][4])) lados[0][4] = { ...lados[0][4], relanzo: 'feral' };      // Hambre feral (Señores Dragoneros)
      for (const [k, op, roll, hit, w] of lados) if (await repetirPorArma(op, roll, hit, w, die, fijosC[k])) { reclasificar(k, roll, hit, w); usada(roll, w); }
      for (const [k, op, roll, hit, w] of lados) {
        const cd = critDesde(w.rules);
        // los éxitos de los dos y sus heridas: el rival ya tiró
        const p = est.pools[k], q = est.pools[1 - k], rival = k === 0 ? b : a;
        const otro = lados[1 - k], cdO = critDesde(otro[4].rules), golpes = x => x.crit * x.w.dmgC + x.norm * x.w.dmgN;
        const ctx = { rivalAntes: k === 1, sub: w.name, vida: { vida: est.vida[k].wounds, max: op.maxW, dano: golpes(q), hasta: true },
          rival: { nombre: rival.name, sub: otro[4].name, dados: [...otro[2].dice], exito: v => v !== 1 && (v >= cdO || v >= otro[3]), critico: v => v !== 1 && v >= cdO, fuera: { seguros: otro[2].acc }, vida: { vida: est.vida[1 - k].wounds, max: rival.maxW, dano: golpes(p), hasta: true } } };
        const mando = !roll.sinRepetir && await repeticionDeMando(op.team, roll.dice, v => v !== 1 && (v >= cd || v >= hit), die, op.name, ctx, false, fijosC[k], v => v !== 1 && v >= cd, { seguros: roll.acc });
        if (mando) reclasificar(k, roll, hit, w);
        if (await talismanes(op, rival, roll, hit, w)) reclasificar(k, roll, hit, w);      // Talismanes del clan
        if (aplicarSellos(op, roll.dice, hit, w.rules)) reclasificar(k, roll, hit, w);   // Sellos de pureza
        if (await ventanaCombateFellgor(op, k, roll, hit, w, die, new Set([...(roll.repetidos || []), ...(fijosC[k] || []), ...(mando ? [mando - 1] : [])]))) reclasificar(k, roll, hit, w);   // Temperamento violento, Emboscada, Marcas sangrantes
      }
      await ventanaArdides('combatir', { a, b, est, die });      // Asalto de choque
      await filosGiratorios(est, a, b);                      // Filos giratorios (Flujogrey)
      const quedan = k => est.pools[k].crit + est.pools[k].norm > 0;
      est.fin = !quedan(0) && !quedan(1);
      if (!est.fin && !quedan(est.turno)) est.turno = 1 - est.turno;
      // el duelo en pantalla, si la escena de combate está encendida; si falla al dibujar, quedan las tarjetas de siempre
      const sinPelea = e => { console.warn("SkirmishTable: escena de cuerpo a cuerpo:", e); pelea = null; document.getElementById("pelea")?.remove(); document.body.classList.remove("en-pelea"); escenaAbierta(false); };
      const enPelea = async f => { if (!pelea) return null; try { return await f(pelea); } catch (e) { sinPelea(e); return null; } };
      if (options.escenaCombate !== "no") { try { pelea = abrirPelea({ est, ops: [a, b] }); } catch (e) { sinPelea(e); } }
      await enPelea(p => p.entrada());
      const feroz = duelistaBA(est, die);                          // Duelista feroz (Cortapieles): los fallos del rival, antes del primer golpe
      if (feroz.length) await enPelea(p => p.mostrar(feroz));
      let guard = 0;
      while (!est.fin && guard++ < 60) {
        const ops = opcionesCombate(est);
        if (!ops.length) { est.turno = 1 - est.turno; if (!opcionesCombate(est).length) break; continue; }
        const lado = est.turno === 0 ? a : b;
        const turno = est.turno, hechos = est.pasos.length;
        let op = esDeLaIA(lado.team) ? decisionCombate(est) : null;
        const jugada = await enPelea(p => op ? p.rival(turno, op) : p.elegir(turno, ops));
        op = op || (jugada && jugada.op) || await elegirCombate(est, { nombres: [a.name, b.name], opciones: ops });
        // Aura de hierro: si este golpe normal va a hacerle daño al otro, su jugador decide si lo ignora
        const [riv, ri] = est.turno === 0 ? [b, 1] : [a, 0];
        if (op.tipo === "golpe" && op.con === "norm" && est.pools[est.turno].w.dmgN > 0 && est.rasgos[ri].aura
            && !est.usado["aura" + ri] && !esDeLaIA(riv.team))
          op = { ...op, aura: await preguntarHabilidad("aura", [lado.name, est.pools[est.turno].w.dmgN], riv.name) };
        // Ardides de tiroteo al recibir daño normal (Todo es polvo): baja el daño de este dado
        const dN = est.pools[est.turno].w.dmgN;
        if (op.tipo === "golpe" && op.con === "norm" && !op.aura && dN > 0) {
          const c = { a: lado, b: riv, w: est.pools[est.turno].w, r: { dmg: dN, notes: [] }, normales: 1, vidaB: est.vida[ri].wounds };
          await ventanaArdides('recibirDano', c);
          if (c.r.dmg < dN) op = { ...op, menos: dN - c.r.dmg, ...(c.r.asqSiempre ? { asq: true } : {}) };
          if (c.r.dmg > dN) op = { ...op, mas: c.r.dmg - dN };       // Furia animal
          if (c.r.paso) op = { ...op, ...c.r.paso };                 // Cabreado (Peña de Noblez)
        }
        // Túnicas arcanas en combate (supuesto: igual que en disparos, un golpe crítico que va a herir a un
        // Hechicero amigo hace daño normal; una vez por PI y agente). Se ofrece con cada golpe crítico.
        const dC = est.pools[est.turno].w.dmgC;
        if (op.tipo === "golpe" && op.con === "crit" && dC > 0) {
          const c = { a: lado, b: riv, w: est.pools[est.turno].w, r: { dmg: dC, notes: [] }, normales: 0, criticos: 1, atacante: est.turno === 0, vidaB: est.vida[ri].wounds };
          await ventanaArdides('recibirDano', c);
          if (c.r.dmg < dC) op = { ...op, menos: dC - c.r.dmg, ...(c.r.asqSiempre ? { asq: true } : {}) };
          if (c.r.dmg > dC) op = { ...op, mas: c.r.dmg - dC };       // Furia animal
          if (c.r.sumar) op = { ...op, sumar: c.r.sumar };           // Veneno agresivo (Aguijones Alados Véspid)
          if (c.r.paso) op = { ...op, ...c.r.paso };                 // Cabreado (Peña de Noblez)
        }
        aplicarCombate(est, op);
        await enPelea(p => p.mostrar(est.pasos.slice(hechos), jugada));
        await trasDadoPN(est, a, b, turno, op);                      // Amenaza verde y Luchador taimado (Peña de Noblez)
      }
      escapa = est.escapa || null;
      const resueltos = est.pasos.length;
      cerrarCombate(est, die);     // lo que ocurre al terminar de luchar (Mordisco)
      if (est.pasos.length > resueltos) await enPelea(p => p.mostrar(est.pasos.slice(resueltos)));
      r = { wa: est.wa, wb: est.wb, hitA: est.hitA, hitB: est.hitB, ra: est.ra, rb: est.rb, a: est.vida[0], b: est.vida[1], pasos: est.pasos };
    }
    const vidaAntes = [a.wounds, b.wounds], lpas = [a.apl, b.apl];   // para la escena de combate
    if (!gratis) anotarAtaqueMD(a, b);
    showRoll(r.ra.dice, r.hitA, a.team, T.combate.tiradaAtq(a.name));
    showRoll(r.rb.dice, r.hitB, b.team, T.combate.tiradaDef(b.name));
    Object.assign(a, r.a); Object.assign(b, r.b);
    for (const p of r.pasos || []) if (p.aura) gastarHabilidad(p.quien === 0 ? b : a, "aura");   // Aura de hierro
    if (!gratis && a.gratisCombatir) { delete a.gratisCombatir; a.used.push("fight"); }   // Ataque contundente: un Combatir libre
    else if (!gratis) { a.ap -= 1; a.used.push("fight"); }
    const aturdidos = [aturdir(b, r.wa.rules, r.ra.crit) && b, aturdir(a, r.wb.rules, r.rb.crit) && a].filter(Boolean);
    const envenenados = [terrotoxinas(a, b, r.wa.rules, critDanoCombate(r.pasos, 0)) && b,
      terrotoxinas(b, a, r.wb.rules, critDanoCombate(r.pasos, 1)) && a].filter(Boolean);
    // quien la recibe en plena activación (el atacante, en el contraataque) sufre el veneno en la siguiente
    for (const o of envenenados) if (o.ready && empezo(o)) o.venenoTP = tray.tp;
    marcarPelea(true);                    // ¡Sanitario!: quien cae peleando está trabado
    const siguen = [a, b].map(o => o.alive ? null : aguanta(o)).filter(Boolean);      // Red Terror: no cae
    marcarPelea(false);
    let line = T.combate.log(a.name, b.name, fmtDice(r.ra.dice), fmtDice(r.rb.dice), a.wounds, b.wounds) + siguen.join('');
    if ((n != null || online()) && (r.wa.asiste || r.wb.asiste)) line += ' ' + T.combate.asistidos(r.wa.asiste || 0, r.wb.asiste || 0);
    if (!b.alive) line += T.combate.cae(b.name);
    if (!a.alive) line += T.combate.cae(a.name);
    for (const o of aturdidos) line += T.disparo.aturdido(o.name);
    for (const o of envenenados) line += T.disparo.terrotoxinas(o.name);
    for (const [x, y, ws, q] of [[a, b, r.wa.rules, 0], [b, a, r.wb.rules, 1]]) {   // Marines de Plaga
      const perdidas = (r.pasos || []).filter(p => p.quien === q && p.tipo === "golpe").reduce((m, p) => m + (p.dmg || 0), 0);
      line += efectosPlaga(x, y, ws, danoCombate(r.pasos, q) ? Math.max(1, perdidas) : 0);
    }
    line += textoPasos(r.pasos, a, b) + textoPasosK(r.pasos, a, b);   // Mordisco, Semilla de renacimiento y Ez lo mejor ke zabez hazer?
    line += textoPasosBA(r.pasos, a, b) + textoPasosRE(r.pasos, a, b);        // Duelista feroz; Peleador y Asegurar restos
    line += textoPasosFellgor(r.pasos, a, b) + textoPasosL(r.pasos, a, b);   // Luchadores salvajes   // Furia asesina y Cazacabezas
    line += trasCombateMD(a, b, r);             // Cosecha de almas y oubliex (Mandrágoras)
    line += trasCombateCC(a, b, die);           // Defensa agresiva (Círculo Canóptico)
    line += trasCombatePN(a, b, r);             // Estrujar y fichas de Cabreado (Peña de Noblez)
    line += trasCombateDE(a, b);                // Frenesí Alimenticio y Banquete Oportuno (Caballeros del Delirio)
    line += trasCombateMX(a, b, r); anotarAtaqueMX(a, b);   // Mántifex: Veneno, Machacar y Sangre ácida; Emboscada subterránea
    sincronizarFuria(a); sincronizarFuria(b);
    a.danoHecho = (a.danoHecho || 0) + Math.max(0, vidaAntes[1] - b.wounds); b.danoHecho = (b.danoHecho || 0) + Math.max(0, vidaAntes[0] - a.wounds);
    const envenena = o => envenenados.includes(o) || line.includes(T.plaga.ficha(o.name)) || line.includes(T.mantifex.ficha(o.name));   // Terrotoxinas, Veneno de plaga y de los Mántifex
    const datos = { tipo: "fight", a, b, atq: { dice: r.ra.dice, hit: r.hitA }, def: { dice: r.rb.dice, hit: r.hitB }, antes: vidaAntes, armas: [r.wa && r.wa.name, r.wb && r.wb.name],
      reglas: [...new Set([...sellos([r.ra.usoRegla, ...(r.ra.notes || [])].filter(Boolean), r.wa, WPN[what.wa], r.ra.dice), ...sellos([r.rb.usoRegla, ...(r.rb.notes || [])].filter(Boolean), r.wb, WPN[what.wb], r.rb.dice), (r.pasos || []).some(p => p.choque) ? T.sellos.choque : "", aturdidos.length ? T.sellos.aturde : "", envenena(a) || envenena(b) ? T.sellos.envenena : "", ...[0, 1].map(q => { const d = (r.pasos || []).filter(p => p.quien === q && p.acida && p.acida.ok).length; return d ? T.sellos.acida((q ? b : a).name, d) : ""; })].filter(Boolean))].slice(0, 6),
      veneno: [envenena(a), envenena(b)],
      resumen: T.escenaCombate.combate(nombreColor(a), nombreColor(b), a.wounds, b.wounds) + (!b.alive ? T.escenaCombate.incapacitado(nombreColor(b)) : "") + (!a.alive ? T.escenaCombate.incapacitado(nombreColor(a)) : "") };
    if (pelea) { registrarAtaque({ ...datos, conEscena: true }); pelea.final(datos); }
    const escena = !!pelea || escenaCombate(datos);
    logLine(line + fairNote(n), true, !escena);
    if (!b.alive) alIncapacitar(a, b);      // antes de rolled: su revisión ofrece ya los ardides de «al incapacitar»
    if (!a.alive) alIncapacitar(b, a);
    rolled(n, done);
    ataqueResueltoPN();                   // Peña de Noblez: ya pueden salir los ¡Boom!
    await incapacitadosPlaga([b, a]);     // Final ponzoñoso (Marines de Plaga) y Predisposición homicida (Garra Némesis)
    const hieren = k => (r.pasos || []).filter(q => q.quien === k && q.tipo === "golpe" && q.dmg > 0).length;
    await festinMD(a, b, hieren(0), lpas[1]); await festinMD(b, a, hieren(1), lpas[0]);   // Festín de almas (Mandrágoras)
    await trasLucha(a, b, { gratis });   // Barrido del martillo, Ejemplo depredador
    await salvaje(a, gratis);             // Salvaje (Triturador)
    // Devolver el ataque (Exploradores Lobo) y Asalto despiadado (Expoliagores): una sola ventana para los dos
    if (!online() && a.alive) { const rudo = (r.pasos || []).filter(p => p.semilla && p.semilla.rudo).map(p => (p.quien === 0 ? b : a).team); await ventanaArdides('trasCombatir', { op: a, a, b, rudo }); trasCombatirBA(a); renderAll(); }
    await finAtaquePN(a, b, { combate: true, gratis, escapa });   // Peña de Noblez
    terminar();
  });
  if (why) { hint(T.combate.aunNo(why)); terminar(); }
  return hecho;
}
// Salvaje (Triturador): la primera vez que combate en cada activación, si no queda incapacitado, combate gratis a continuación
// (a cualquier enemigo en su zona de control; solo fuera de línea).
async function salvaje(a, gratis) {
  if (online() || gratis || !a || !a.alive || a.reaccion || !esFellgor(a) || claveDe(a) !== "triturador" || a.salvajeAct === (a.activaciones || 0)) return;
  a.salvajeAct = a.activaciones || 0;
  const enemigos = OPS.filter(o => o.alive && o.deployed !== false && o.team !== a.team && enControl(a, o));
  if (!enemigos.length) return;
  let blanco = enemigos.reduce((m, o) => o.wounds < m.wounds ? o : m, enemigos[0]);
  if (enemigos.length > 1 && !esDeLaIA(a.team)) {
    const id = await elegirOpcion({ titulo: T.fellgor.salvajeTitulo, quien: a.name, texto: T.fellgor.salvajeTexto, porDefecto: blanco.id,
      opciones: enemigos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
    blanco = enemigos.find(o => o.id === id) || blanco;
  }
  logLine(T.fellgor.salvajeLog(a.name));
  await doFight({ by: a.id, at: blanco.id, gratis: true });
}
// The ruleset's move actions as buttons: ① main move, ② secondary move, and its charge.
function moveButtons(repoUsed, dashUsed, chargeUsed) {
  const M = RULES.moves, op = state.sel, out = [];
  const btn = (t, spec, used, prefix, title, extraCls = "") =>
    `<button id="mv-${t}" class="${state.moveType === t ? "active" : ""} ${used ? "used" : ""} ${extraCls}" title="${title}">` +
    `${used ? "✓ " + T.mover.nombre[t] : `${prefix}${T.mover.nombre[t]} ${pulg(op.reaccion ? Math.min(2, spec.allow(op)) : spec.allow(op))}`}</button>`;
  out.push(btn("reposition", M.primary, repoUsed, "① ", T.ficha.movTitulo(M.primary.allow(op), M.primary.climb)));
  out.push(btn("dash", M.secondary, dashUsed, "② ", T.ficha.movTitulo(M.secondary.allow(op), M.secondary.climb)));
  // Retroceder: solo aparece con un enemigo en su zona de control (en la barra, en lugar de Correr)
  if (OPS.some(o => o.alive && o.team !== op.team && enControl(op, o)))
    out.push(btn("fallBack", M.primary, op.used.includes("fallBack"), "", T.ficha.retrocederTitulo(M.primary.allow(op))));
  if (M.charge) {
    const restricted = !chargeUsed && (repoUsed || dashUsed);
    out.push(btn("charge", M.charge, chargeUsed, "", restricted
      ? T.ficha.cargaRestringida
      : T.ficha.cargaTitulo(M.charge.allow(op)), restricted ? "restricted" : ""));
  }
  return out.join("\n      ");
}
// Hand-applied damage (ploys, falls, house rules), logged the way TTS players' wound
// counters log it: "[12/15] Blademaster took damage".
export function adjustWounds(op, d) {
  if (!op || !op.alive) return;
  snapshot();
  op.wounds = Math.max(0, Math.min(op.maxW, op.wounds + d));
  let line = T.heridas.log(op.name, op.wounds, op.maxW, d < 0);
  if (op.wounds === 0) { op.alive = false; op.sinSanitario = true; line += T.heridas.incapacitado; }
  else if (d < 0 && isInjured(op) && !isInjured({ ...op, wounds: op.wounds - d })) line += T.heridas.lesionado;
  logLine(line, d < 0);
  renderAll();
}
function woundClass(op) { const f = op.wounds / op.maxW; return f <= 0.25 ? "crit" : f < 0.5 ? "hurt" : ""; }
export function defaultMoveType(op) {
  // trabado (un enemigo en su zona de control): lo que puede hacer es Retroceder
  if (!op.used.includes("fallBack") && !op.used.includes("reposition") && !op.used.includes("charge")
      && OPS.some(o => o.alive && o.team !== op.team && estorba(o, op) && enControl(op, o))) return "fallBack";
  const slot1Used = op.used.includes("reposition") || op.used.includes("charge");
  if (!slot1Used) return "reposition";
  if (!op.used.includes("dash")) return "dash";
  return "reposition";
}
// Veneno de terrotoxinas: el agente con la ficha que empieza su activación (su primera acción en
// este punto de inflexión; una reacción no cuenta) recibe 1D3 de daño. Lo tira quien lo controla.
let tirandoVeneno = false;
function comprobarVeneno() {
  if (tirandoVeneno) return;
  const op = OPS.find(o => o.alive && o.ready && o.terrotoxinas && !o.reaccion && o.venenoTP !== tray.tp
    && empezo(o) && mayControl(o));
  if (!op) return;
  tirandoVeneno = true;
  const what = { k: "veneno", by: op.id, at: op.id, tp: tray.tp };
  setTimeout(() => {
    const why = rollFor(what, (die, done, n) => {
      tirandoVeneno = false;
      if (!op.alive || op.venenoTP === tray.tp) { done(); return; }
      op.venenoTP = tray.tp;
      const d = veneno(op, die());
      logLine(T.disparo.veneno(op.name, d) + (op.alive ? "" : T.heridas.incapacitado) + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) tirandoVeneno = false;
  }, 0);
}
// Veneno de los Marines de Plaga: el agente con ficha que empieza su activación recibe 1 de daño. Se nota con su primera acción, o
// al terminar la activación si no hizo ninguna (alTerminar); la que recibió a mitad de esta activación no cuenta todavía. La
// Ventilación de veneno mira dónde estaba al activarse, no dónde acabó.
let tirandoVenenoPlaga = false;
const alActivarse = o => { const st = actStart.get(o.id); return st && st.tp === tray.tp ? { ...o, x: st.x, y: st.y, z: st.z } : o; };
function comprobarVenenoPlaga(alTerminar = null) {
  if (tirandoVenenoPlaga) return;
  const op = OPS.find(o => o.alive && o.ready && !o.reaccion && o.venenoPlagaTP !== tray.tp && (o === alTerminar || empezo(o))
    && !(tieneVeneno(o) && o.venenoAct === (o.activaciones || 0)) && (tieneVeneno(o) || ventilacionDe(alActivarse(o)) !== null) && mayControl(o));
  if (!op) return;
  tirandoVenenoPlaga = true;
  const vs = ventilacionDe(alActivarse(op)), what = { k: "venenoPlaga", by: op.id, at: op.id, tp: tray.tp, vent: vs !== null, de: tieneVeneno(op) ? op.venenoPlaga : vs };
  setTimeout(() => {
    const why = rollFor(what, (die, done, n) => {
      tirandoVenenoPlaga = false;
      if (!op.alive || op.venenoPlagaTP === tray.tp) { done(); return; }
      op.venenoPlagaTP = tray.tp;
      const res = alActivarVeneno(op, what.vent, what.de, die);
      if (res.tipo !== "nada") logLine((res.tipo === "dano" ? T.plaga.dano(op.name, res.valor) : T.plaga.ventilacionFicha(op.name)) + (op.alive ? "" : T.heridas.incapacitado) + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) tirandoVenenoPlaga = false;
  }, 0);
}
// Ataúd de nanoescarabajos (Círculo Canóptico): al activarse, el agente recupera hasta 1D3 heridas
let tirandoAtaud = false;
function comprobarAtaud(alTerminar = null) {
  if (tirandoAtaud) return;
  const op = OPS.find(o => ataudPendiente(o, o === alTerminar) && mayControl(o));
  if (!op) return;
  tirandoAtaud = true;
  const what = { k: "ataud", by: op.id, at: op.id, tp: tray.tp };
  setTimeout(() => {
    const why = rollFor(what, (die, done, n) => {
      tirandoAtaud = false;
      if (!op.alive || op.ataudTP === tray.tp) { done(); return; }
      const txt = curarAtaud(op, die);
      if (txt) logLine(txt + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) tirandoAtaud = false;
  }, 0);
}
// El retrato del agente para su tarjeta (el mismo de su ficha 2D), o nada mientras no esté
const retratoHtml = op => { const u = retrato(op); return u ? `<img class="opretrato" src="${u}" alt="" style="border-color:${TEAMCOL[op.team]}">` : ""; };
export function renderCard() {
  comprobarVeneno();
  comprobarVenenoPlaga();                 // ¿alguien con terrotoxinas acaba de empezar su activación?
  comprobarNeutrones();                   // Fragmento y Lluvia de neutrones (Aguijones Alados Véspid)
  comprobarMX();                          // Veneno y Carne metamórfica (Mántifex)
  comprobarAtaud();                       // Ataúd de nanoescarabajos (Círculo Canóptico)
  comprobarInicio();                 // ¿ardides al empezar la activación?
  const c = document.getElementById("opcard");
  vigilarFin();                      // ¿ya activaron todos? El punto de inflexión se cierra solo
  if (!state.sel || !state.sel.alive) { c.innerHTML = `<span class="hint">${T.ficha.vacia}</span>`; renderAcciones(); return; }
  const inj = isInjured(state.sel);
  const meleeFoes = OPS.filter(o => o.alive && o.team !== state.sel.team && enControl(state.sel, o))
    .concat(peleaEnPuerta(state.sel, OPS).objetivos, alcanzaExtra(state.sel, OPS));   // y los de al otro lado de una puerta
  const repoUsed = state.sel.used.includes("reposition"), dashUsed = state.sel.used.includes("dash"), chargeUsed = state.sel.used.includes("charge");
  const slot1Used = repoUsed || chargeUsed;
  c.innerHTML = `
    <div class="opcabeza">${retratoHtml(state.sel)}
    <div class="opname" style="color:${TEAMCOL_LT[state.sel.team]}">${state.sel.id} · ${state.sel.name} ${KINDS[state.sel.kind] && KINDS[state.sel.kind].comando ? (KINDS[state.sel.kind].lider ? `<span class="tag">${T.fichaDatos.lider}</span>` : "") : `<span class="tag">${T.tipos[state.sel.kind] || state.sel.kind}</span>`}
      ${inj ? `<span class="tag warn">${T.ficha.lesionado}</span>` : ''}${etiquetasNemesis(state.sel)}${etiquetasCG(state.sel)}${etiquetasRE(state.sel)}${etiquetasDE(state.sel)}${etiquetasSK(state.sel)}${etiquetasVespid(state.sel)}${etiquetasMD(state.sel)}${etiquetasMX(state.sel)}${etiquetasLC(state.sel)}${etiquetasXV(state.sel)}${etiquetasRA(state.sel)}${etiquetasBA(state.sel)}${etiquetasEX(state.sel)}${etiquetasPN(state.sel)}${state.sel.venenoPlaga === 0 || state.sel.venenoPlaga === 1 ? ` <span class="tag warn">${T.ficha.venenoPlaga}</span>` : ''}${state.sel.terrotoxinas ? ` <span class="tag warn">${T.ficha.terrotoxinas}</span>` : ''}${state.sel.aturdido ? ` <span class="tag warn">${T.ficha.aturdido}</span>` : ''}${state.sel.quemarMente ? ` <span class="tag warn">${T.ficha.quemarMente}</span>` : ''} ${state.sel.ready ? '' : `<span class="tag">${T.ficha.usado}</span>`}</div></div>
    <div class="stats">
      <div><div class="v">${state.sel.apl}</div><div class="k">${T.ficha.stat.lpa}</div></div>
      <div><div class="v">${pulg(RULES.moves.primary.allow(state.sel))}</div><div class="k">${T.ficha.stat.mov}</div></div>
      <div><div class="v">${effSave(state.sel)}+</div><div class="k">${T.ficha.stat.salv}</div></div>
      <div><div class="v">${state.sel.wounds}/${state.sel.maxW}</div><div class="k">${T.ficha.stat.heridas}</div></div>
      <div><div class="v">${state.sel.ap}</div><div class="k">${T.ficha.stat.pa}</div></div>
      <div><div class="v" title="${T.ficha.dosMovimientos(T.mover.nombre.reposition, RULES.moves.charge ? T.mover.nombre.charge : null, T.mover.nombre.dash)}">${slot1Used?"○":"●"}${dashUsed?"○":"●"}</div><div class="k">${T.ficha.stat.movs}</div></div>
    </div>
    <div class="woundbar"><i class="${woundClass(state.sel)}" style="width:${100*state.sel.wounds/state.sel.maxW}%"></i></div>
    <div class="btnrow woundbtns">
      <button class="mini" id="wdn" title="${T.ficha.menosHeridaTitulo}">${T.ficha.menosHerida}</button>
      <button class="mini" id="wup" title="${T.ficha.masHeridaTitulo}" ${state.sel.wounds >= state.sel.maxW ? "disabled" : ""}>${T.ficha.masHerida}</button>
    </div>
    <div class="btnrow">
      ${RULES.orders ? (() => {   // la orden actual, y qué hará el botón (o por qué ya no se puede cambiar)
        const fija = !puedeCambiarOrden(state.sel).ok, o = state.sel.order;
        // oculto y sin haber actuado: se resalta, para elegir la orden antes de moverse
        const elegir = !fija && o === "conceal" && state.sel.ready && mayControl(state.sel) && !porQueNoActua(state.sel);
        return `<button id="ordbtn" class="orden ${o}${fija ? " fijada" : ""}${elegir ? " elegir" : ""}" title="${fija ? T.orden.fijada : T.orden.titulo(o)}"${fija ? " disabled" : ""}>` +
          `${fija ? T.orden.botonFijo(o) : T.orden.boton(o)}</button>`;
      })() : ""}
      <button id="endact"${state.sel.ready && state.sel.ap <= 0 ? ' class="sugerido"' : ""}>${T.ficha.terminar}</button>
      <button id="verficha">${T.fichaDatos.ver}</button>
    </div>
    <div class="weapons">${state.sel.weapons.map(k => {
      const w = WPN[k];
      return `<label><input type="radio" name="wpn" value="${k}" ${state.sel.weapon===k?"checked":""}>
        <span class="wname">${iconoArmaDe(state.sel, w)} ${nombreArma(w)}</span>
        <span class="wstat">${w.atk}A ${effHit(state.sel,w)}+ ${w.dmgN}/${w.dmgC}${w.rules.length?" · "+T.ficha.reglas(w.rules):""}</span></label>`;
    }).join("")}</div>
    <div class="btnrow">${moveButtons(repoUsed, dashUsed, chargeUsed)}</div>
    <div class="btnrow">
      <button id="tgtbtn" class="${state.mode==='target'?'active':''}">${T.ficha.apuntarBoton}</button>
      <button id="shootbtn" ${(esAutoBlanco(state.sel) ? !puede(state.sel, "shoot", OPS).ok : !state.target || !state.lastShot || !(SHOT_KINDS[state.lastShot.kind].valid || buscadoraAplica(armaConArdid(state.sel, WPN[state.sel.weapon], state.lastShot), state.lastShot)) && !valeConRA(state.sel, WPN[state.sel.weapon], state.lastShot) || cannotShoot(selEye()) || WPN[state.sel.weapon].type!=="R") ? "disabled" : ""}>${T.ficha.disparar}</button>
      <button id="fightbtn" ${meleeFoes.length ? "" : "disabled"}>${T.ficha.combatir}</button>
    </div>${filaUnicas(state.sel)}`;
  c.querySelectorAll("[data-unica]").forEach(b => { b.onclick = () => usarUnica(state.sel, b.dataset.unica); });
  c.querySelectorAll("[data-mision]").forEach(b => { b.onclick = () => { if (mayControl(state.sel)) usarAccionMision(state.sel, b.dataset.mision); }; });
  if (RULES.orders) c.querySelector("#ordbtn").onclick = () => toggleOrder(state.sel.id);
  c.querySelector("#endact").onclick = () => endActivation(state.sel);
  c.querySelectorAll("input[name=wpn]").forEach(r => r.onchange = () => { state.sel.weapon = r.value; refreshSight(); renderAll(); });
  c.querySelector("#wdn").onclick = () => adjustWounds(state.sel, -1);
  c.querySelector("#wup").onclick = () => adjustWounds(state.sel, +1);
  for (const t of ["reposition", "dash", "charge", "fallBack"]) {
    if (!c.querySelector("#mv-" + t)) continue;
    c.querySelector("#mv-" + t).onclick = () => {
      // doble toque sobre Reposicionarse o Correr: deshace ese movimiento si fue lo último que hizo
      const ahora = performance.now();
      if ((t === "reposition" || t === "dash") && toqueMov.t === t && ahora - toqueMov.en < 400) {
        toqueMov = { t: null, en: 0 };
        deshacerMovimiento(t);
        return;
      }
      toqueMov = { t, en: ahora };
      state.moveType = t;
      if (state.drag && state.drag.toque && state.drag.replan) { state.drag.replan(); renderCard(); return; }   // movimiento por toque a medias: se rehace con el nuevo tipo
      const label = T.mover.nombre[t];
      const r = state.sel ? puede(state.sel, t, OPS) : { ok: true };
      if (state.sel && state.sel.used.includes(t))
        hint(T.mover.yaUsado(label));
      else if (!r.ok)                           // las reglas no lo permiten: se explica (la mesa no lo impide)
        hint(T.reglas.noPuede(label, T.reglas.motivo[r.motivo] || r.motivo));
      else
        hint(T.mover.elegido(label, state.sel && state.sel.name, allowance()));
      renderCard(); renderOverlay();   // el sombreado de alcance cambia con el movimiento elegido
    };
  }
  c.querySelector("#tgtbtn").onclick = () => {
    const s = state.sel, k = s && armaParaDisparar(s, OPS), wd = k && k !== s.weapon ? k : null;
    state.mode = state.mode === "target" && !wd ? null : "target";
    // Apuntar con un arma de combate en mano, u oculto con una que no es Silenciosa: pasa sola a otra con la que sí puede
    if (wd) { s.weapon = wd; refreshSight(); }
    hint(state.mode === "target" ? T.seleccion.apuntando : HINT0); renderAll(); };
  c.querySelector("#shootbtn").onclick = doShoot;
  // online: los agentes del otro jugador se ven, no se manejan; activaciones alternas: tampoco
  // los que no tienen el turno (turno.js), con el motivo arriba de la ficha
  const noActua = porQueNoActua(state.sel);
  if (!mayControl(state.sel) || noActua)
    c.querySelectorAll("button:not(#tgtbtn):not(#verficha), input").forEach(b => { b.disabled = true; });
  if (noActua) c.insertAdjacentHTML("afterbegin", `<div class="turnoaviso">${noActua}</div>`);
  // oculto al empezar su activación: avisar que se elige la orden antes de actuar (una vez por agente)
  if (RULES.orders && state.sel.order === "conceal" && state.sel.ready && puedeCambiarOrden(state.sel).ok
      && mayControl(state.sel) && !noActua) {
    if (avisadoOrden !== state.sel.id) { avisadoOrden = state.sel.id; hint(T.orden.eligeAntes(state.sel.name), T.orden.eligeAntesCorto); }
  } else if (avisadoOrden === state.sel.id && !puedeCambiarOrden(state.sel).ok) avisadoOrden = null;
  // sin PA: sugerir "Terminar activación" (una vez por agente)
  if (state.sel.ready && state.sel.ap <= 0 && mayControl(state.sel) && motivoEsprintar(state.sel)) {      // (un jinete exodita esprinta por 0 PA)
    if (avisadoSinPA !== state.sel.id) { avisadoSinPA = state.sel.id; hint(T.turno.sinPA(state.sel.name)); }
  } else if (avisadoSinPA === state.sel.id) avisadoSinPA = null;
  c.querySelector("#fightbtn").onclick = () => {
    if (!state.target || !alcanzaCombate(state.sel, state.target)) {
      state.target = meleeFoes[0]; refreshSight();
    }
    doFight();
  };
  // lo que las reglas no permiten ahora (src/game/acciones.js): atenuado y con el motivo
  const legal = Object.fromEntries(accionesLegales(state.sel, OPS).map(a => [a.accion, a]));
  for (const [id, a] of [["mv-reposition", "reposition"], ["mv-dash", "dash"], ["mv-charge", "charge"], ["mv-fallBack", "fallBack"], ["shootbtn", "shoot"], ["fightbtn", "fight"]]) {
    const b = c.querySelector("#" + id), r = legal[a];
    if (!b || !r || r.ok || r.motivo === "yaHecha") continue;   // lo ya hecho lleva su ✓
    b.classList.add("restricted");
    b.title = T.reglas.noPuede(T.reglas.accion[a], T.reglas.motivo[r.motivo] || r.motivo);
  }
  renderAcciones();               // la barra de acciones refleja estos botones
}
let toqueMov = { t: null, en: 0 };
function deshacerMovimiento(t) {
  const label = T.mover.nombre[t];
  if (ultimoMov && state.sel && ultimoMov.id === state.sel.id && ultimoMov.tipos.includes(t) && ultimoMov.guardado === guardados) {
    doUndo();
    hint(T.mover.deshecho(label));
  } else hint(T.mover.noDeshacer(label));
}
export function renderVerdict() {
  const v = document.getElementById("verdict");
  if (!state.sel || !state.target || !state.lastShot || !state.target.alive) {
    v.innerHTML = `<span class="hint">${T.veredicto.ayuda}</span>`; return;
  }
  const enEs = t => t && { id: nombreTerreno(t.id) };
  const shot = state.lastShot, s = shot.sight, c = enEs(s.coverBy), o = enEs(s.obscBy);
  let big, cls, why = [];
  const V = T.veredicto;
  big = V.grande[shot.kind];
  if (shot.kind === "engaged") { cls = "v-novis";
    why.push(V.aliadoCerca(shot.engagedBy.name, CTRL)); }
  else if (shot.kind === "hidden") { cls = "v-novis"; why.push(s.invisible ? V[s.invisible] : V.sinLinea); }   // invisible: Campos de sigilo
  else {
    if (shot.kind === "obscured") { cls = "v-obsc";
      why.push(V.ofuscado(o && o.id, RULES.obscure.fromShooter, RULES.obscure.fromTarget));
      if (c) why.push(V.tambienCubierto(c.id, shot.vantage)); }
    else if (shot.kind === "concealed") { cls = "v-novis";
      why.push(shot.escurridizo === "dron" || shot.escurridizo === "espectral" ? shotWhy(shot) : V.oculto(c && c.id, s.hardCover)); }
    else if (shot.kind === "cover") { cls = "v-cover";
      why.push(shot.vantage ? V.cubiertoAventajado(c && c.id) : V.cubierto(c && c.id, RULES.cover.range)); }
    else { cls = "v-valid"; why.push(V.limpio); }
    if (shot.accurate) why.push(V.certera(shot.accurate));
    // un blanco con orden de ocultarse sin cobertura sigue siendo válido (Reglas breves): se dice
    if (RULES.orders && state.target.order === "conceal" && !c && (shot.kind === "clear" || shot.kind === "obscured")) why.push(V.ocultoSinCobertura);
    if (RULES.cover.voidWithin > 0 && s.gap <= RULES.cover.voidWithin) why.push(V.muyCerca(RULES.cover.voidWithin));
  }
  why.push(V.distancia(s.gap));
  // reglas del arma elegida: Buscadora (vale contra un oculto a cubierto) y Alcance
  const wsel = WPN[state.sel.weapon];
  if (wsel && wsel.type === "R") {
    if (buscadoraAplica(wsel, shot)) why.push(V.buscadora(wsel.name));
    if (s.gap > alcanceArma(wsel) + 1e-9) why.push(V.fueraAlcance(wsel.name, alcanceArma(wsel)));
  }
  const no = cannotShoot(selEye());
  const head = no ? `<div class="why">${V.noPuede(state.sel.name, noShootWhy(no))}</div>` : "";
  v.innerHTML = `${head}<div class="big ${cls}">${big}</div><div class="why">${state.sel.name} → ${state.target.name} · ${why.join(" · ")}</div>`;
}
// the selected operative as a shooter, where it stands
const selEye = () => ({x: state.sel.x, y: state.sel.y, z: state.sel.z || 0, team: state.sel.team, op: state.sel});
// why an operative can't take a Shoot action at all
const noShootWhy = n => n.why === "conceal" ? T.disparo.noPuede.conceal : T.disparo.noPuede.engaged(n.by.name);
// one short reason per judgement, for the valid-shots list and the log
function shotWhy(s) {
  // sin terreno (coverBy u obscBy null): lo cubre u ofusca una regla (Ataviados de medianoche, humo, camuflaje…)
  const c = s.sight.coverBy, o = s.sight.obscBy, P = T.disparo.porque, ci = c ? nombreTerreno(c.id) : null;
  if (s.kind === "clear") return P.clear;
  if (s.kind === "cover") return s.vantage ? P.coverVantage(ci) : P.cover(ci, RULES.cover.range, s.accurate);
  if (s.kind === "obscured") return P.obscured(o && nombreTerreno(o.id), ci);
  if (s.kind === "concealed") return s.escurridizo === "glifo" ? P.glifo(ci || "") : s.escurridizo === "capa" ? P.capa(ci || "") : P[s.escurridizo] ? P[s.escurridizo]() : s.escurridizo ? P.escurridizo(ci) : P.concealed(ci);
  if (s.kind === "engaged") return P.engaged(s.engagedBy.name);
  return s.sight.invisible ? P[s.sight.invisible]() : P.hidden;
}

// The valid-shots summary: every enemy from the selected operative (or its landing spot
// while dragging), valid targets first. Rewritten only when the text changes.
const SHOT_ORDER = ["clear", "cover", "obscured", "engaged", "concealed", "hidden"];
export function renderShots(eye) {
  const box = document.getElementById("shots");
  if (!box) return;
  let html;
  if (!eye) html = state.drag && state.drag.active
    ? `<span class="hint">${T.blancos.sinLlegada}</span>`
    : `<span class="hint">${T.blancos.ayuda}</span>`;
  else {
    const list = [...shotsFrom(eye)].sort((p, q) => SHOT_ORDER.indexOf(p.kind) - SHOT_ORDER.indexOf(q.kind) || p.range - q.range);
    const valid = list.filter(s => SHOT_KINDS[s.kind].valid).length, no = cannotShoot(eye);
    html = `<div class="shothead">${T.blancos.cabecera(eye.op.name, eye.landing, valid, list.length)}` +
      `${no ? T.blancos.noPuede(noShootWhy(no)) : ""}</div><ul class="shotlist">` +
      list.map(s => `<li data-shot="${s.kind}" data-oid="${s.target.id}"><i style="background:${SHOT_COL[s.kind]}"></i>` +
        `<b>${s.target.id} ${s.target.name}</b> <span class="k-${s.kind}">${T.disparo.tipo[s.kind]}</span>` +
        `${s.kind === "hidden" ? "" : ` · ${pulg(s.range)}`}<span class="why"> — ${shotWhy(s)}</span></li>`).join("") + "</ul>";
  }
  if (box._html !== html) { box.innerHTML = html; box._html = html; }
}

/* ---------- interaction ---------- */
export function allowance() {
  if (!state.sel) return 0;
  const spec = moveSpec(state.moveType) || RULES.moves.primary;
  return spec.allow(state.sel);
}
// el bando que activó por última vez en este punto de inflexión (para saber a quién le toca)
export let ultimoBando = null;
export const reiniciarActivaciones = () => { ultimoBando = null; };
// Pasar (ventana de reacción): cuenta como si ese bando hubiera activado, le toca al rival
export const pasarTurno = team => { ultimoBando = team; };
conectarHumo(() => (tray.marcadores || []).filter(m => m.tipo === 'humo' || m.tipo === 'tinieblas'));   // tinieblas: Tejer las tinieblas (Mandrágoras)
conectarMarcadores(() => tray.marcadores || []);
conectarTurno({ tray, ultimo: () => ultimoBando });   // turno.js consulta el marcador sin importar este módulo
// Mark an operative expended: its activation is over for this turning point.
// Acciones únicas psíquicas (src/game/unicas.js): una fila de botones en la ficha
function filaUnicas(op) {
  const mision = botonMision(op);    // la acción de misión de la operación crítica, aparte y solo si se puede (en oro)
  const ids = unicasDe(op).filter(id => UNICAS[id] && !UNICAS[id].mision);
  if (!ids.length) return mision ? `<div class="btnrow unicas">${mision}</div>` : "";
  const botones = ids.map(id => {
    const p = puedeUnica(op, id, OPS, tray), tx = T.unicas[id] || T.unicasSL[id];
    const motivo = p.ok ? tx.desc : T.unicas.motivo[p.motivo] || "";
    return `<button data-unica="${id}" title="${motivo.replace(/"/g, "&quot;")}"${p.ok ? "" : " disabled"}>⚡ ${tx.nombre} ${paUnica(op, id)} ${G.pa.abrev}</button>`;
  }).join("");
  return `<div class="btnrow unicas">${mision}${botones}</div>`;
}
let humoPend = null;      // agente que está colocando una granada de humo
// ¿Por qué no se puede ahí? null si vale (colocar.js)
const motivoHumo = (x, y) => {
  const op = OPS.find(o => o.id === humoPend);
  return !op ? " " : !alcanzaHumo(op, x, y) ? T.granadas.humoLejos : !ven(op, { x, y, z: 0, base: 25, team: -1, id: "humo" }) ? T.granadas.humoNoVisible : null;
};
// Toque en el mapa con el modo "humo": coloca el marcador si está a 6″ o menos y el agente lo ve
export function colocarHumo(x, y) {
  const op = humoPend && OPS.find(o => o.id === humoPend);
  if (!op) { humoPend = null; return false; }
  const p = puedeUnica(op, "granadaHumo", OPS, tray);
  if (!p.ok) { cancelMode(); hint(T.unicas.motivo[p.motivo] || ""); return true; }
  if (!alcanzaHumo(op, x, y)) { hint(T.granadas.humoLejos); return true; }
  if (!ven(op, { x, y, z: 0, base: 25, team: -1, id: "humo" })) { hint(T.granadas.humoNoVisible); return true; }
  snapshot();
  op.ap -= UNICAS.granadaHumo.pa; op.used.push("unica:granadaHumo");
  if (kachivacheLibre(op, "granadaHumo", tray)) gastarKachivache(op, "granadaHumo", tray);   // Kachivachez táktikoz: no gasta las del comando
  else op.usos = { ...(op.usos || {}), granadaHumo: ((op.usos || {}).granadaHumo || 0) + 1 };
  const id = ((tray.marcadores || []).reduce((m, h) => Math.max(m, h.id), 0)) + 1;
  const humo = nuevoHumo(op, x, y, tray.tp, id);
  if (humo) tray.marcadores = [...(tray.marcadores || []), humo];
  humoPend = null; state.mode = null; hint(HINT0);
  logLine(T.unicas.log.granadaHumo(op.name));
  renderAll();
  return true;
}
let ganchoPend = null;    // Kanijo que está eligiendo dónde lanzar el Gancho pa' trepar
// el sitio nuevo tiene que ver el punto de terreno; reaccionando, a 2″ o menos de donde estaba
const valeGancho = (op, t) => s => {
  const d = Math.hypot(s.x - t.x, s.y - t.y) || 1;
  return (!op.reaccion || Math.hypot(s.x - op.x, s.y - op.y) <= 2 + 1e-9)
    && ven({ ...op, ...s }, { x: t.x + (s.x - t.x) / d * 0.3, y: t.y + (s.y - t.y) / d * 0.3, z: s.z, base: 25, team: -1, id: "gancho" });
};
const motivoGancho = (x, y) => {
  const op = OPS.find(o => o.id === ganchoPend), t = terrenoEn(x, y);
  if (!op || !t) return T.kommandos.ganchoSinTerreno;
  const d = Math.hypot(op.x - t.x, op.y - t.y) || 1;
  if (!ven(op, { x: t.x + (op.x - t.x) / d * 0.3, y: t.y + (op.y - t.y) / d * 0.3, z: 0, base: 25, team: -1, id: "gancho" })) return T.kommandos.ganchoNoVisible;
  return sitioGancho(op, t.x, t.y, valeGancho(op, t)) ? null : op.reaccion ? T.kommandos.ganchoReaccion : T.kommandos.ganchoSinSitio;
};
// Abrir brecha: propone el terreno más cercano; se puede tocar otro punto de terreno de su zona de control
let brechaPend = null;
function colocarBrecha(x, y) {
  const op = OPS.find(o => o.id === brechaPend), t = terrenoEn(x, y);
  brechaPend = null; state.mode = null;
  if (!op || !t || !puedeUnica(op, "abrirBrecha", OPS, tray).ok) return;
  snapshot();
  const coste = costeBrecha(op);
  op.ap -= coste; op.used.push("unica:abrirBrecha");
  const m = nuevoMarcador("brecha", t.x, t.y, { equipo: op.team, dueno: op.id }, tray.marcadores || []);
  if (m) tray.marcadores = [...(tray.marcadores || []), m];
  logLine(T.kommandos.logBrecha(op.name, coste)); hint(HINT0);
}
const motivoBrecha = (x, y) => {
  const op = OPS.find(o => o.id === brechaPend), t = terrenoEn(x, y);
  return op && t && Math.hypot(op.x - t.x, op.y - t.y) <= opR(op) + CTRL + 0.1 ? null : T.unicas.motivo.sinTerreno;
};
export function registrarColocaciones() {
  const pa = id => () => { const op = OPS.find(o => o.id === (humoPend || ganchoPend || brechaPend)); return op ? T.colocar.pa(paUnica(op, id)) : ""; };
  registrarColocacion("humo", { tipo: "humo", nombre: () => T.unicas.granadaHumo.nombre, coste: pa("granadaHumo"), valida: motivoHumo, alcance: () => { const op = OPS.find(o => o.id === humoPend); return op && { x: op.x, y: op.y, r: opR(op) + 6 }; }, hacer: colocarHumo, volver: cancelMode });
  registrarColocacion("salidaMX", colocacionSalida); registrarColocacion("tunelMX", colocacionTunel); registrarColocacion("llegadaLC", colocacionLlegada); registrarColocacion("manifLC", colocacionManif); registrarColocacion("emboscadaXV", colocacionEmboscada);   // Mántifex: salir del túnel y marcadores de Túnel
  registrarColocacionesEX();      // Señores Dragoneros: Esprintar, Girar, Salto y entrar en la mesa
  registrarColocacion("pechraBA", colocacionPechra);   // Marcado para la caza (Bandaestirpe Acechante)
  registrarColocacion("decretoDE", colocacionDecreto);     // El Decreto del Rey (Caballeros del Delirio)
  registrarColocacion("guerreroSK", colocacionSK);     // ¡Sálvese quien pueda! y Marea Incesante (Marea Skaven)
  registrarColocacion("marcadorRE", colocacionRE);     // VÂYR-3, Ataque, Defensa y Escaneo (Sucesores Recuperadores)
  registrarColocacion("lluvia", colocacionLluvia);   // Bombardeo de neutrones (Aguijones Alados Véspid)
  registrarColocacion("quemarPN", colocacionQuemar);   // Quemar (Jefe Kema, Peña de Noblez)
  registrarColocacion("gancho", { tipo: "brecha", nombre: () => T.unicas.ganchoPaTrepar.nombre, coste: pa("ganchoPaTrepar"), valida: motivoGancho, hacer: colocarGancho, volver: cancelMode });
  registrarColocacion("brecha", { tipo: "brecha", nombre: () => T.unicas.abrirBrecha.nombre, coste: pa("abrirBrecha"), valida: motivoBrecha, hacer: colocarBrecha, volver: cancelMode });
}
// Toque en el mapa con el modo "gancho": un punto visible de un elemento de terreno; se redespliega a 1″ o menos de él
export function colocarGancho(x, y) {
  const op = ganchoPend && OPS.find(o => o.id === ganchoPend);
  if (!op) { ganchoPend = null; return false; }
  const p = puedeUnica(op, "ganchoPaTrepar", OPS, tray);
  if (!p.ok) { cancelMode(); hint(T.unicas.motivo[p.motivo] || ""); return true; }
  const t = terrenoEn(x, y);
  if (!t) { hint(T.kommandos.ganchoSinTerreno); return true; }
  // visible: la cara del terreno que mira al agente (un punto dentro del muro taparía la línea de visión)
  const d = Math.hypot(op.x - t.x, op.y - t.y) || 1, cara = { x: t.x + (op.x - t.x) / d * 0.3, y: t.y + (op.y - t.y) / d * 0.3 };
  if (!ven(op, { ...cara, z: 0, base: 25, team: -1, id: "gancho" })) { hint(T.kommandos.ganchoNoVisible); return true; }
  const sitio = sitioGancho(op, t.x, t.y, valeGancho(op, t));
  if (!sitio) { hint(op.reaccion ? T.kommandos.ganchoReaccion : T.kommandos.ganchoSinSitio); return true; }
  snapshot();
  op.x = sitio.x; op.y = sitio.y; op.z = sitio.z;
  op.ap -= paUnica(op, "ganchoPaTrepar"); op.used.push("reposition", "unica:ganchoPaTrepar");   // cuenta como Reposicionarse
  ganchoPend = null; state.mode = null; hint(HINT0);
  logLine(T.kommandos.logGancho(op.name, sitio.z));
  renderAll();
  return true;
}
let usandoUnica = false;
async function usarUnica(op, id) {
  if (!op || usandoUnica || !mayControl(op)) return;
  const p = puedeUnica(op, id, OPS, tray);
  if (!p.ok) { hint(T.unicas.motivo[p.motivo] || ""); return; }
  if (id === "premonicion") {        // Premonición (Visionario): 1 punto de Clarividencia por 1 PM
    snapshot();
    if (premonicion(op)) { op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); op.psiPI = [...(op.psiPI || []), "u:" + id]; }
    renderAll();
    return;
  }
  if (id === "corazonada") {         // Corazonada (Visionario): saltarse la activación que te toca
    if (bandoEnTurno() !== op.team || enActivacion()) { hint(T.nemesis.corazonadaTurno); return; }
    snapshot();
    if (corazonada(op)) { pasarTurno(op.team); hint(pistaDeTurno() || ""); }
    renderAll();
    return;
  }
  if (id === "envenenarObjetivo") {  // Envenenar objetivo (Siembramiedos): una ficha en un marcador de objetivo que controla
    usandoUnica = true;
    try { snapshot(); if (await envenenarObjetivo(op)) { op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); } } finally { usandoUnica = false; }
    renderAll();
    return;
  }
  if (id === "granadaHumo") {        // Granada de humo: se elige dónde con un toque en el mapa (colocarHumo)
    humoPend = op.id; state.mode = "humo"; hint(T.granadas.colocaHumo); vista.aMapa2D();   // el toque solo se recoge en el mapa 2D
    return;
  }
  if (id === "tejerTinieblas") { empezarTinieblas(op); return; }   // Tejesombras (Mandrágoras): se elige dónde con un toque en el mapa
  if (UNICAS[id].equipo) { usarUnicaEquipo(op, id); return; }   // depósito de munición y barricada portátil (objetos.js)
  if (id === "optica") {             // Óptica (Francotirador Eliminador): sus blancos no están ofuscados hasta su siguiente activación
    snapshot();
    op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); ponerEfecto(op, id, op, OPS);
    logLine(T.unicas.log[id](op.name));
    renderAll();
    return;
  }
  if (id === "abrirBrecha") {        // Abrir brecha (Orkoriete): marcador de Brecha junto al terreno de su zona de control
    const pos = puntoBrecha(op);
    if (!pos) { hint(T.unicas.motivo.sinTerreno); return; }
    brechaPend = op.id; state.mode = "brecha"; vista.aMapa2D(); proponer("brecha", pos.x, pos.y);
    return;
  }
  if (id === "ganchoPaTrepar") {     // Gancho pa' trepar (Kanijo): se elige el punto de terreno con un toque en el mapa
    ganchoPend = op.id; state.mode = "gancho"; hint(T.kommandos.colocaGancho); vista.aMapa2D();
    return;
  }
  if (id === "mayalGiratorio") {     // Mayal giratorio: 1D3+2 a cada agente a 2″ o menos y visible; cuenta como Combatir
    snapshot();
    const what = { k: "mayal", by: op.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = rollFor(what, (die, done, n) => {
      op.ap -= UNICAS[id].pa; op.used.push("fight");
      const res = mayalGiratorio(op, OPS, ven, () => Math.ceil(die() / 2), die);
      logLine(T.plaga.mayal(op.name) + " " + res.map(r => T.plaga.mayalUno(r.op.name, r.d3, r.dano, r.ficha) + (r.op.alive ? "" : T.heridas.incapacitado)).join(" ") + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) hint(why);
    return;
  }
  if (id === "ataqueContundente") {  // Portalacras: Combatir y Disparar libres, en cualquier orden (con los botones de siempre)
    snapshot();
    op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); op.gratisCombatir = true; op.gratisDisparar = true; op.contundente = true;
    logLine(T.fellgor.contundenteLog(op.name));
    renderAll();
    return;
  }
  if (id === "dakkaATodaMecha") {    // Correr y Disparar libres, en cualquier orden (se hacen con los botones de siempre)
    snapshot();
    op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); op.gratisCorrer = true; op.gratisDisparar = true;
    logLine(T.unicas.log[id](op.name));
    renderAll();
    return;
  }
  if (id === "manipuladorMatriz") {   // Manipulador de matriz: el Geomante cuenta como cuarto nodo hasta el final de esta activación
    snapshot();
    if (usarManipulador(op)) op.used.push("unica:" + id);
    renderAll();
    return;
  }
  if (id === "perturbacionGeomantica") {   // Perturbación geomántica (Geomante): un punto a 8″ o menos; 2D6 a cada agente a 2″
    usandoUnica = true;
    try { await perturbacion(op, { snapshot, rollFor, rolled, fairNote }); } finally { usandoUnica = false; }
    renderAll();
    return;
  }
  if (id === "tanidoGong") {         // Tañido de gong (Pena de Muerte): su Salvación mejora 1 hasta el inicio de su siguiente activación
    snapshot();
    op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); ponerEfecto(op, id, op, OPS);
    logLine(T.fellgor.tanidoLog(op.name));
    renderAll();
    return;
  }
  if (id === "torbellinoCuchillas") {   // Torbellino de cuchillas (Flujogrey): Reposicionarse libre de Movimiento + 2″ atravesando
    // zonas de control enemigas; los 2 PA se pagan al soltarlo y cada enemigo cuya zona cruzó recibe 1D3+1 (Esc lo cancela sin gastar)
    if (!ganchos.recolocar) return;
    const max = RULES.moves.primary.allow(op) + EXTRA_TORBELLINO;
    ganchos.recolocar({ op, max, lejos: null, atraviesa: true, trepa: true, texto: T.fellgor.torbellinoPista(op.name, max),
      log: (n, d) => T.fellgor.torbellinoMueve(n, d),
      alAterrizar: (o, ruta) => {
        o.ap -= paUnica(o, id); o.used.push("unica:" + id, "reposition");
        const cruzados = zonasAtravesadas(o, ruta, OPS);
        if (!cruzados.length) { logLine(T.fellgor.torbellinoNadie); return; }
        const what = { k: "torbellino", by: o.id, tp: tray.tp, n: o.activaciones || 0 };
        const why = rollFor(what, (die, done, n) => {
          const res = danoTorbellino(cruzados, () => Math.ceil(die() / 2), die);
          logLine(T.fellgor.torbellino(o.name) + " " + res.map(r => T.fellgor.golpeUno(r.op.name, r.d3, r.dano) + (r.op.alive ? "" : T.heridas.incapacitado)).join(" ") + fairNote(n), true, true);
          for (const r of res) if (!r.op.alive) alIncapacitar(o, r.op);
          rolled(n, done);
        });
        if (why) hint(why);
      } });
    return;
  }
  if (id === "capaOscuridad") {      // Capa de oscuridad (Chamán): efecto sobre él mismo; lo lee capaCubre (src/ui/fellgor.js)
    snapshot();
    op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); op.psiPI = [...(op.psiPI || []), "u:" + id]; ponerEfecto(op, id, op, OPS);
    logLine(T.fellgor.capaLog(op.name));
    refreshSight(); renderAll();
    return;
  }
  if (id === "golpeCircular") {      // Golpe circular (Vándalo): 1D3+1 a cada otro agente a 2″ o menos y visible
    snapshot();
    const what = { k: "golpeCircular", by: op.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = rollFor(what, (die, done, n) => {
      op.ap -= UNICAS[id].pa; op.used.push("unica:" + id);
      const res = golpeCircular(op, OPS, ven, () => Math.ceil(die() / 2), die);
      logLine(T.fellgor.golpe(op.name) + " " + (res.length ? res.map(r => T.fellgor.golpeUno(r.op.name, r.d3, r.dano) + (r.op.alive ? "" : T.heridas.incapacitado)).join(" ") : T.fellgor.golpeNadie) + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) hint(why);
    return;
  }
  if (UNICAS[id].vespid) {           // Aguijones Alados Véspid: Casco de comunión, Guía aérea, Asalto con antorcha celeste, Ocelos, Vuelo raudo
    usandoUnica = true;
    try { await usarUnicaVespid(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].mantifex) {         // Mántifex: Excavar, Embestida tóxica, Saco dorsal distendido y Evasión serpenteante
    usandoUnica = true;
    try { await usarUnicaMX(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].xv) {               // Exoarmaduras XV26 Sigilo: Marcador telemétrico concentrado, Interferir sistemas y granada de fotones
    usandoUnica = true;
    try { await usarUnicaXV(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].ra) {               // Rastreadores: marcador telemétrico, señal, pilotaje, botiquín, interferir, acelerador y granada fotónica
    usandoUnica = true;
    try { await usarUnicaRA(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].ba) {               // Bandaestirpe Acechante: energizar, larga vista, ataque furtivo, traer, Pech'ra y ojos en las alturas
    usandoUnica = true;
    try { await usarUnicaBA(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].ex) {               // Señores Dragoneros: Canción de renovación y las que dan las mejoras
    usandoUnica = true;
    try { await usarUnicaEX(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].re) {               // Sucesores Recuperadores: nudillazo, botiquín, VÂYR-3, señal, interferir, evaluación, avistar y escaneo
    usandoUnica = true;
    try { await usarUnicaRE(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].de) {               // Los Caballeros del Delirio: Frenesí Real y Canto de Guerra
    usandoUnica = true;
    try { await usarUnicaDE(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].sk) {               // Marea Skaven: las de sus líderes y especialistas, ¡Sálvese quien pueda! y Enjambre de Ratas
    usandoUnica = true;
    try { await usarUnicaSK(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].noblez) {           // Peña de Noblez: Kortar y Machakar
    usandoUnica = true;
    try { await usarUnicaPN(op, id); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].cg) {               // Caballeros Grises: poderes colectivos y acciones psíquicas (gastan PPC)
    usandoUnica = true;
    try { await usarUnicaCG(op, id, { rollFor, fairNote, rolled, renderAll, logLine, revisarFinal }); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].lobos) {            // Exploradores Lobo: Bálsamos curativos, Sentidos de cazador, Llamar a la tormenta, Mina
    usandoUnica = true;
    try { await usarUnicaLobos(op, id, { rollFor, fairNote, rolled, renderAll, logLine }); } finally { usandoUnica = false; }
    return;
  }
  if (UNICAS[id].sinObjetivo) {      // Cuerno de la manada: sin objetivo
    snapshot();
    op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); op.cuernoTP = tray.tp;
    for (const o of OPS) if (o.alive && o.team === op.team && KINDS[o.kind].palabras.includes("tzaangor") && !o.cuerno) { o.cuerno = true; o.move += 1; }
    logLine(T.unicas.logCuerno(op.name));
    renderAll();
    return;
  }
  const objetivos = objetivosUnica(op, id, OPS, ven);
  if (!objetivos.length) { hint(T.unicas.sinObjetivos); return; }
  usandoUnica = true;
  let elegido;
  try {
    const tx = T.unicas[id] || T.unicasSL[id];
    elegido = await elegirOpcion({ titulo: tx.nombre, quien: op.name, texto: tx.desc, porDefecto: null,
      opciones: objetivos.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}`, detalle: `${o.wounds}/${o.maxW} H` })) });
  } finally { usandoUnica = false; }
  const t = objetivos.find(o => o.id === elegido);
  if (!t) return;
  const gastar = () => {
    op.ap -= UNICAS[id].pa; op.used.push("unica:" + id); op.psiPI = [...(op.psiPI || []), "u:" + id];
    if (UNICAS[id].granada && kachivacheLibre(op, id, tray)) gastarKachivache(op, id, tray);   // Kachivachez táktikoz
    else if (UNICAS[id].granada && bombaViruelas(op, id)) { /* Bomba de viruelas: no gasta las del comando */ }
    else if (UNICAS[id].granada) op.usos = { ...(op.usos || {}), [id]: ((op.usos || {})[id] || 0) + 1 };
  };
  snapshot();
  if (id === "imitacionDesconcertante") {   // Imitación desconcertante (Ventrilokar): elegir una opción contra el enemigo
    usandoUnica = true;
    try { if (await imitacion(op, t)) gastar(); } finally { usandoUnica = false; }
    renderAll();
    return;
  }
  if (id === "ritual") {        // 2D3 heridas recuperadas: dados repartidos como los demás
    const what = { k: "ritual", by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = rollFor(what, (die, done, n) => {
      const total = Math.ceil(die() / 2) + Math.ceil(die() / 2), antes = t.wounds;
      t.wounds = Math.min(t.maxW, t.wounds + total); gastar();
      tray.ritual = tray.ritual || [null, null]; tray.ritual[op.team] = tray.tp;
      logLine(T.unicas.logRitual(op.name, t.name, total, t.wounds - antes) + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) hint(why);
    return;
  }
  if (id === "vitalidadPutrida") {   // 2D6: con suma 7 recupera 7 heridas; si no, tantas como el dado más alto
    const what = { k: "vitalidad", by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = rollFor(what, (die, done, n) => {
      const d1 = die(), d2 = die(), total = vitalidad(d1, d2), antes = t.wounds;
      t.wounds = Math.min(t.maxW, t.wounds + total); gastar();
      op.vitalidadTP = tray.tp;   // una vez por punto de inflexión y por agente
      logLine(T.plaga.logVitalidad(op.name, t.name, d1, d2, t.wounds - antes) + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) hint(why);
    return;
  }
  if (id === "miasmaVenenoso") {      // ficha de Veneno si no tiene; si ya tiene, 3 de daño
    gastar();
    const tenia = tieneVeneno(t);
    if (tenia) danarAgente(t, 3, d6); else darVeneno(op, t);
    if (!t.alive) alIncapacitar(op, t);
    logLine(T.plaga.logMiasma(op.name, t.name, tenia) + (t.alive ? "" : T.heridas.incapacitado), true, true);
    renderAll();
    revisarFinal();
    return;
  }
  if (id === "luzChotec") {     // 1D3 heridas recuperadas: dados repartidos como el Ritual
    const what = { k: "luzChotec", by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = rollFor(what, (die, done, n) => {
      const total = Math.ceil(die() / 2), antes = t.wounds;
      t.wounds = Math.min(t.maxW, t.wounds + total); gastar();
      tray.luz = tray.luz || [null, null]; tray.luz[op.team] = tray.tp;
      logLine(T.unicasSL.logLuz(op.name, t.name, total, t.wounds - antes) + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) hint(why);
    return;
  }
  if (id === "granadaAturdidora") {   // chequeo de aturdimiento del blanco y de los que están a 1″ o menos: D6, 3+ aturde (2+ si es blanco válido)
    const what = { k: "granadaAturdidora", by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = rollFor(what, (die, done, n) => {
      gastar();
      const ojo = { x: op.x, y: op.y, z: op.z || 0, team: op.team, op };
      const res = chequeoAturdimiento(t, OPS, die, o => o.team !== op.team && SHOT_KINDS[judgeShot(ojo, o).kind].valid);
      // Bomba de viruelas (Putrecuerno): el enemigo que saca 3+ sufre además la mitad del dado, hacia arriba
      const viruelas = bombaViruelas(op) ? res.filter(r => r.op.team !== op.team && danoViruelas(r.dado) > 0) : [];
      for (const r of viruelas) { danarAgente(r.op, danoViruelas(r.dado), die); if (!r.op.alive) alIncapacitar(op, r.op); }
      logLine(T.unicas.log[id](op.name, t.name) + " " + res.map(r => T.granadas.chequeo(r.op.name, r.dado, r.aturdido, r.min)
        + (viruelas.includes(r) ? " " + T.fellgor.viruelas(r.op.name, danoViruelas(r.dado)) + (r.op.alive ? "" : T.heridas.incapacitado) : "")).join(" ") + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) hint(why);
    return;
  }
  if (UNICAS[id].apoyo && !UNICAS[id].canoptico) {        // Apoyo (Orkomandos): +1 LPA hasta el final de su siguiente activación
    const ok = darApoyo(t, noParezActivo(t) || lpaBloqueado(t));   // Inhibidores de comunicaciones (Garra Némesis)
    gastar();
    logLine(T.unicas.log[id](op.name, t.name) + (ok ? "" : T.kommandos.apoyoNada));
    renderAll();
    return;
  }
  if (id === "rejuvenecimiento") {   // Rejuvenecimiento apoplético (Chamán): 2D3 heridas, o 6 si el agente ya incapacitó luchando
    const what = { k: "rejuvenecimiento", by: op.id, at: t.id, tp: tray.tp, n: op.activaciones || 0 };
    const why = rollFor(what, (die, done, n) => {
      const d1 = die(), d2 = die(), total = rejuvenecimiento(t, d1, d2), antes = t.wounds;
      t.wounds = Math.min(t.maxW, t.wounds + total); gastar();
      logLine(T.fellgor.rejuvenecimientoLog(op.name, t.name, !!t.mataCombate, d1, d2, t.wounds - antes) + fairNote(n), true, true);
      rolled(n, done);
    });
    if (why) hint(why);
    return;
  }
  if (id === "incitarFuria") {       // Incitar furia (Domador): +1 LPA al agente hasta el final de su siguiente activación
    gastar();
    if (t.incitado) logLine(T.fellgor.incitarYa(t.name));
    else if (ignoraAturdir.some(f => f(t))) logLine(T.fellgor.incitarIgnora(t.name));
    else if (lpaBloqueado(t)) logLine(T.nemesis.inhibido(t.name));
    else { t.incitado = true; t.apl += 1; if (t.ready) t.ap += 1; logLine(T.fellgor.incitarLog(op.name, t.name)); }
    renderAll();
    return;
  }
  if (id === "controlCanoptico") { gastar(); controlCanoptico(op, t); renderAll(); return; }   // el constructo hace una acción libre de 1 PA
  if (id === "brechaMolecular") { gastar(); brechaMolecular(op, t); renderAll(); return; }     // su siguiente movimiento: se recoloca
  if (UNICAS[id].canoptico && unicaConObjetivo(op, id, t, gastar, { rollFor, rolled, fairNote })) { renderAll(); return; }   // Círculo Canóptico
  if (id === "flujoTemporal") {       // Flujo temporal (Aquelarre): marcador donde está el amigo; vuelve a él al acabar su siguiente activación
    const lista = ponerFlujo(op, t, tray.marcadores);
    if (!lista) { hint(T.unicas.flujoNo); return; }
    tray.marcadores = lista; gastar();
    logLine(T.unicas.log[id](op.name, t.name));
    renderAll();
    return;
  }
  if (id === "presagioCeleste") darPresagio(t); else ponerEfecto(op, id, t, OPS);
  gastar();
  logLine((T.unicas.log[id] || T.unicasSL.log[id])(op.name, t.name));
  renderAll();
}
let cerrando = false;
// Mientras se resuelve lo del final de una activación (chequeo de desmaterializarse…): la computadora lo espera antes de seguir
let cierre = null;
export const cierreActivacion = () => cierre || Promise.resolve();
// Terminar la activación. Fuera de línea, antes puede salir la ventana de los ardides "al terminar la
// activación" (Plan caprichoso): si dan una acción libre de Correr, la activación sigue abierta.
export function endActivation(op) {
  if (op && op.pilotoRA) { cerrarPilotajes(op.pilotoRA.de); renderAll(); return; }      // Pilotaje remoto (Rastreadores): el dron lo deja sin gastar nada
  if (!op || !op.alive || !op.ready || !mayControl(op) || !puedeActuar(op)) return;
  if (op.reserva && esMontado(op)) { if (!motivoEntrar(op)) { hint(T.exoditas.finReserva); return; } }
  else if (op.reserva && !motivoMaterializar(op)) { hint(T.legion.finReserva); return; }      // al activarse aparece: no se puede pasar
  if (!cerrando && hayFinLC(op)) {      // Legión de los Condenados: chequeo de desmaterializarse y Mártires eternos
    cerrando = true;
    cierre = (async () => {
      try { await finLC(op); } finally { cerrando = false; }
      if (op.alive) { endActivation(op); return; }
      finActivacionLC(op); if (state.sel === op) state.sel = null;
      ultimoBando = op.team; cancelMode(); renderAll(); hint(pistaDeTurno() || ""); control.alComprobarFin(); control.alTerminarActivacion();
    })().catch(e => console.error("Legión de los Condenados:", e)).finally(() => { cierre = null; });
    return;
  }
  if (!online() && !cerrando && !esDeLaIA(op.team) && candidatos(tray, 'finActivacion', { op }).length) {
    cerrando = true;
    (async () => {
      const ctx = { op, seguir: false };
      try { await ventanaArdides('finActivacion', ctx); } finally { cerrando = false; }
      if (ctx.seguir) { renderAll(); return; }
      // Devolver el ataque (Exploradores Lobo): si cayó en el Combatir libre del rival, su activación se da por terminada
      if (!op.alive) { ultimoBando = op.team; cancelMode(); renderAll(); hint(pistaDeTurno() || ""); control.alComprobarFin(); control.alTerminarActivacion(); return; }
      terminarActivacion(op);
    })();
    return;
  }
  terminarActivacion(op);
}
// Al empezar su activación (primera vez que se toca a un agente al que le toca), salen los ardides
// "al empezar la activación" (Cábala psíquica, Rebaño mutante); una sola vez por activación.
let preguntandoInicio = false;
// Autómata hechizado: al activarse, el LPA del Marine Rúbrica baja 1 durante la activación (se restaura
// al terminarla). Solo cuando lo activa su jugador; la computadora aún no lo tiene en cuenta.
function iniciarActivacion(op) {
  if (!op || !op.alive || !op.ready || op.reaccion || op.automataTP === tray.tp || online() || esDeLaIA(op.team)
    || !mayControl(op) || !puedeActuar(op) || empezo(op)) return;
  op.automataTP = tray.tp;
  if (!automataSinHechicero(op)) return;
  op.aplBase = op.apl; op.apl -= 1; op.ap -= 1;
  logLine(T.habilidadesAD.automata(op.name));
}
function comprobarInicio() {
  const op = state.sel;
  if (horrorEnCurso()) return;       // Horror reptante (Mandrágoras): ese Correr libre no es su activación
  if (state.recolocar) return;       // un movimiento libre de una regla (Nudillazo brutal empuja a un enemigo): tampoco
  iniciarActivacion(op);
  if (preguntandoInicio || online() || !op || !op.alive || !op.ready || op.reaccion || op.inicioTP === tray.tp
    || esDeLaIA(op.team) || !mayControl(op) || !puedeActuar(op) || empezo(op)) return;
  if (!candidatos(tray, 'inicioActivacion', { op }).length) return;
  op.inicioTP = tray.tp; preguntandoInicio = true;
  setTimeout(async () => {
    try { await ventanaArdides('inicioActivacion', { op }); } finally { preguntandoInicio = false; }
    renderAll();
  }, 0);
}
function terminarActivacion(op) {
  if (!op || !op.alive || !op.ready) return;
  if (cancelaEmboscada(op)) { cancelMode(); renderAll(); hint(pistaDeTurno() || ""); return; }   // Emboscada subterránea (Mántifex) sin atacar: como si nada
  ultimoBando = debeTurnoMX(op) ? 1 - op.team : op.team;   // interrumpido por una emboscada: le vuelve a tocar a su bando
  if (cerrarPersecucion(op)) {   // Persecución obsesiva sin atacar a su presa: se cancela, y le toca al rival
    cancelMode(); if (state.sel === op) state.sel = null;
    renderAll(); hint(pistaDeTurno() || ""); control.alTerminarActivacion();
    return;
  }
  const activacion = !op.reaccion;
  if (activacion) { comprobarVenenoPlaga(op); comprobarAtaud(op); }   // si no hizo ninguna acción, lo de «al activarse» ocurre ahora
  delete op.movido; delete op.drenado;   // Lentos y mortíferos, Drenaalmas
  finActivacionMX(op); finActivacionLC(op); finActivacionXV(op); finActivacionRA(op); finActivacionBA(op); finActivacionEX(op); finActivacionRE(op); finActivacionDE(op); finActivacionSK(op);
  if (!op.reaccion) op.activaciones = (op.activaciones || 0) + 1;   // efectos que duran hasta su siguiente activación (unicas.js)
  if (!op.reaccion) finUltimoDeber(op.team);   // Solo en la muerte termina el deber: al terminar la siguiente activación de su bando
  if (!op.reaccion && tray.marcadores && tray.marcadores.length) tray.marcadores = trasActivacion(tray.marcadores);   // el humo dura unas activaciones
  finActivacionPN(op);   // Peña de Noblez: Machakado, Garrapato pikón
  finActivacionCC(op);   // Círculo Canóptico: Manipulador de matriz, Control canóptico, LPA de Reanimar
  quitarPrestadas(op); delete op.grupo; delete op.gratisCorrer; delete op.gratisDisparar; delete op.gratisCargar; delete op.gratisCombatir; delete op.contundente;
  if (!op.reaccion) quitarApoyo(op);   // Apoyo de los Orkomandos: acaba al terminar su siguiente activación
  if (!op.reaccion) trasActivacionLobos(op);   // Mina de disrupción: el −1 LPA acaba al terminar su siguiente activación
  const flujo = op.reaccion ? null : flujoAlTerminar(op, tray.marcadores, OPS);   // Flujo temporal: vuelve a su marcador
  if (flujo) { tray.marcadores = limpiarFlujos(flujo.lista, OPS); logLine(flujo.vuelve ? T.unicas.flujoVuelve(op.name) : T.unicas.flujoQueda(op.name)); }
  if (op.aplBase) { op.apl = op.aplBase; delete op.aplBase; }   // Autómata hechizado
  snapshot();
  // Aturdidora: termina su siguiente activación (una reacción no cuenta como activación)
  if (!op.reaccion && finAturdido(op)) logLine(T.disparo.recuperaLPA(op.name));
  if (!op.reaccion && op.incitado) { op.incitado = false; op.apl -= 1; logLine(T.fellgor.incitarFin(op.name)); }   // Incitar furia
  const caeFuria = caeAlTerminar(op);   // Furia asesina: con ficha, al terminar su activación o reacción queda incapacitado
  if (caeFuria) logLine(T.fellgor.furiaTermina(op.name), true, true);
  if (!op.reaccion && quitarQuemarMente(op)) logLine(T.disparo.sinQuemarMente(op.name));
  garraSolar(op);                    // Formación Garra Solar (Saurios de Lustria)
  soltarOrdenes(op);                 // termina sin haber hecho nada: también cuenta como el agente que se activó
  op.ready = false; op.ap = op.apl; op.used = []; op.reaccion = false; op.disparadas = []; op.ecosActivo = false;
  if (state.sel === op) state.moveType = "reposition";
  logLine(T.activacion.termina(op.name));
  otraEX(op, !activacion);      // un jinete exodita se activa dos veces: tras la primera sigue apostado
  // Impulso sangriento (Expoliagores Impíos): al terminar quien lo usó, su bando vuelve a activar, solo al agente elegido
  const imp = tray.impulso;
  if (imp && imp.tp === tray.tp && imp.de === op.id && !imp.activo) {
    const sig = OPS.find(o => o.id === imp.sig);
    if (sig && sig.alive && sig.ready) { ultimoBando = 1 - op.team; imp.activo = true; logLine(T.fellgor.impulsoTurno(sig.name)); }
    else delete tray.impulso;
  } else if (imp && (imp.sig === op.id || imp.tp !== tray.tp)) delete tray.impulso;
  if (activacion && encadenarSK(op)) ultimoBando = 1 - op.team;      // Activación en Grupo (Guerreros del Clan de la Marea Skaven)
  if (activacion && encadenarRA(op)) ultimoBando = 1 - op.team;      // Activación en grupo (Shas'la de los Rastreadores)
  delete op.susurro; state.atraviesa = null;   // Mandrágoras
  cancelMode(); renderAll();
  for (const f of accionesHooks.finActivacion) f(op);
  const p = pistaDeTurno();          // activaciones alternas: a quién le toca ahora
  if (p) hint(p);
  if (caeFuria) control.alComprobarFin();
  const seguir = () => {
    control.alTerminarActivacion();    // contra la computadora: ¿le toca a la IA? (ia.js)
    // en línea, quien termina la última activación cierra el punto de inflexión; sin conexión lo hace finpunto.js
    if (online() && alternasObligatorias() && todosUsados()) setTimeout(() => { if (todosUsados()) control.cerrarPunto(); }, 500);
  };
  // Desaparición sibilina y Horror reptante (Mandrágoras): antes de que se active el siguiente
  if (activacion && hayTrasActivacionMD(op)) trasActivacionMD(op).catch(e => console.error("Mandrágoras:", e)).finally(seguir);
  else seguir();
}
// Something to undo: the operative has acted, or is expended.
export const canUndoActivation = op => !!op && op.alive && !op.reserva && !esMontado(op) && !llegoAhora(op) && (!untouched(op) || orderChanged(op));
// Put an operative back as it was when its activation began: where it stood, its order,
// ready with full AP. Wounds stay as they are (they may come from the other side).
export function undoActivation(op) {
  if (!canUndoActivation(op) || !mayControl(op)) return;
  const st = actStart.get(op.id), here = st && st.tp === tray.tp;
  snapshot();
  if (here) { op.x = st.x; op.y = st.y; op.z = st.z; if (RULES.orders) op.order = st.order; if (op.x < -20) op.bajoTierra = true; else delete op.bajoTierra; delete op.excavo; }
  op.ready = true; op.ap = op.apl; op.used = []; op.disparadas = []; delete op.movido; delete op.drenado;
  if (state.sel === op) state.moveType = "reposition";
  logLine(T.activacion.deshecha(op.name, here));
  cancelMode(); refreshSight(); renderAll();
}
// Take an operative off the table as incapacitated (down = true), or put it back (with at
// least 1 wound) if that was a mistake: where it was, or the nearest spot within 3" where its
// base fits (someone may have moved in meanwhile); if there's none it stays down.
export function setIncapacitated(op, down) {
  if (!op || op.alive !== down || !mayControl(op)) return;
  let spot = null;
  if (!down) {
    useBase(opR(op));
    spot = nearestFree(op.x, op.y, op.id, opLayer(op), 3);
    if (!spot) { logLine(T.activacion.sinEspacio(op.name)); return; }
  }
  snapshot();
  op.alive = !down; op.sinSanitario = down || undefined;      // retirado a mano: ¡Sanitario! no cuenta
  if (down) {
    if (state.sel === op) state.sel = null;
    if (state.target === op) state.target = null;
    logLine(T.activacion.fuera(op.name), true);
  } else {
    const moved = Math.hypot(spot[0] - op.x, spot[1] - op.y) > 1e-6;
    op.x = spot[0]; op.y = spot[1];
    op.wounds = Math.max(1, op.wounds);
    logLine(T.activacion.vuelve(op.name, op.wounds, moved));
  }
  cancelMode(); refreshSight(); renderAll();
}
export function cancelMode() { humoPend = null; ganchoPend = null; brechaPend = null; state.propuesta = null; state.mode = null; state.drag = null; state.rulerPts = []; hint(HINT0); }
// Judge the shot at the chosen target from where the selected operative stands.
export function refreshSight() {
  state.lastShot = state.sel && state.target && state.target.alive
    ? judgeShot(selEye(), state.target) : null;
}
// La orden que se cambió con el botón y aún no se usó: solo el agente que se activa cambia de orden. Si al final activas a
// otro, la del primero vuelve a ser la que tenía (si no, se podría cambiar la de todos sin activarlos).
const ordenElegida = new Map();   // id -> { tp, act, antes, nueva }
function soltarOrdenes(activo) {
  if (!alternasObligatorias() || activo.reaccion) return;
  for (const o of OPS) {
    const c = ordenElegida.get(o.id);
    if (!c || o === activo || o.team !== activo.team || (o.grupo && o.grupo === activo.grupo)) continue;
    ordenElegida.delete(o.id);
    if (c.tp !== tray.tp || c.act !== (o.activaciones || 0) || c.antes === c.nueva || o.order !== c.nueva || !o.alive || !untouched(o)) continue;
    o.order = c.antes; delete o.embAct;
    logLine(T.orden.vuelve(o.name, o.order));
  }
}
// main.js lo engancha a cada pintado (aquí arriba no se puede: board.js aún no ha cargado)
export const revisarOrdenes = () => { const a = enActivacion(); if (a) { if (ordenElegida.size) soltarOrdenes(a); } else marcarInicioLobos(); };

export function toggleOrder(oid) {
  const o = OPS.find(z => z.id === oid);
  if (!o || !o.alive || !mayControl(o)) return;
  const noActua = porQueNoActua(o);
  if (noActua) { hint(noActua); return; }
  if (!puedeCambiarOrden(o).ok) { hint(T.orden.fijada); return; }   // solo al empezar la activación
  const nueva = o.order === "conceal" ? "engage" : "conceal";
  if (o.furia && o.order === "engage") { hint(T.fellgor.furiaSinOcultarse); return; }   // Furia asesina: no puede ocultarse
  if (ordenesVetadas.some(f => f(o, nueva))) { hint(esSK(o) ? T.skaven.ordenPesada(o.name) : T.kommandos.ordenVetada(o.name, nueva)); return; }   // Eztúpido, Ezkurridizo
  snapshot();
  const antesOrden = o.order, previa = ordenElegida.get(o.id), act = o.activaciones || 0;
  o.order = nueva;
  if (o.reaccion && o.ecosActivo) o.ecosUsado = true;   // Ecos de la Disformidad: una vez por batalla
  soltarOrdenes(o);
  ordenElegida.set(o.id, { tp: tray.tp, act, antes: previa && previa.tp === tray.tp && previa.act === act ? previa.antes : antesOrden, nueva });
  recordarOrden(o, antesOrden);          // Emboscada (Expoliagores Impíos)
  refreshSight();
  logLine(T.orden.log(o.name, o.order));
  hint(T.orden.ayuda(o.name, o.order), T.orden.ayudaCorta(o.order));
  renderAll();
}
