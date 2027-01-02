/**
 * Flujo de inicio de partida, estilo juego de móvil: pantallas sencillas, una decisión por
 * pantalla; tocas una opción y pasas a la siguiente (← vuelve atrás).
 *
 *   Inicio (solitario / con un amigo / aprender) → zona de aniquilación → tu comando →
 *   comando rival → despliegue → resumen → ¡A jugar!  (en línea: + pantalla para invitar)
 *
 * Se muestra al abrir la app, salvo que la dirección traiga una partida (#room=, #host=,
 * #game=, #replay=) o ?deploy=, o que este navegador lo omita (localStorage
 * "skirmishtable.inicio" = "omitir", lo usan los tests). "Nueva partida" lo vuelve a abrir.
 */
import { T } from '../i18n/es.js';
import { REPARTO_INICIAL, repartirGranadas } from '../game/granadas.js';
import { repartirEquipo as repartirEquipoOrkos } from '../game/kommandos.js';
import { bandoLobos, fenrisianoSinParar, lanzarRunasInicio, pedirSinParar, pedirTormenta } from './lobos.js';
import { puedeAstucia } from '../game/lobos.js';
import { alAtaque, alAtaqueUsado, puedeAlAtaque, tieneAlAtaque } from './fellgor.js';
import { elegirPersecucion, estrategiaMDIA, persecElegida, tienePersecucion } from './mandragoras.js';
import { repartirDardos } from '../game/mandragoras.js';
import { MAP, MAPS } from '../engine/world.js';
import { TTS_TEAMS } from '../data/tts-teams.js';
import { EQUIPO_EXTRA, ID_TERROR, MISION } from '../pve/datos.js';
import { elegirDificultad, pantallaCampana } from '../pve/campana.js';
import { prepararCine } from '../pve/cine.js';
import { abrirMision, prepararPVE, repetirSinCine } from '../pve/juego.js';
import { finalHooks } from '../pve/dialogo.js';
import { loadMap } from './controls.js';
import { setTeam } from '../view3d/units.js';
import { renderMinis } from './minis.js';
import { setOption } from './options.js';
import { hostGame, net, online } from '../net/sync.js';
import { sonar } from './sonido.js';
import { cerrarHoja } from './sidepanel.js';
import { state } from '../state.js';
import { control, esDeLaIA } from './control.js';
import { desplegarTodo, despliegueActivo, pista, setAlTerminarDespliegue } from './despliegue.js';
import { doUndo, snapshot, tray, ventanaArdides } from './panels.js';
import { hint, logLine } from './dom.js';
import { aplazarPintado, renderAll } from './board.js';
import { setAlNuevoPI } from './controls.js';
import { TEAMNAME, mapaVisible } from '../config.js';
import { G } from '../i18n/es.js';
import { teamOf } from '../view3d/units.js';
import { ARDIDES } from '../i18n/nombres.js';
import { pmDelPI, puedeUsarArdid, quienDecide, tirarD6, COSTE_ARDID } from '../game/fases.js';
import { OPS, rosterInit } from '../engine/world.js';
import { agenteDeMuestra, comandoPorId, eleccionesDe, modelosPara, pesoAgente, plantillaDefs, puedeAnadir, seleccionesMax,
  validarComando } from '../data/teams/index.js';
import { abrirFicha } from './ficha.js';
import { ARDID, DOCTRINAS, costeHeroico, devolverHeroico, idoloAncestrales, dadosGuardados, doctrina, elegirDoctrina, elegirFlexible, guardarDestino, guerraDoctrinas, quitarDestino, tacticasDeBando, usarHeroico } from './ardides.js';
import { ARDID_GN, pedirOscuridad } from './nemesis.js';
import { ARDID_K, pedirSsshhhh } from './kommandos.js';
import { prepararClarividencia } from '../game/nemesis.js';
import { bandoConPlata, elegirPlata, plataElegida, ppcAlEmpezarPI } from './caballeros.js';
import { ARDID_C, animarNodos, colocarNodosSolos, costeAnimar, escabullirse, escabullirseSolo, faltanNodos, gambitoNodos, gastarAnimar, juegaCC,
  prepararNodosDespiertos, puedeEscabullirse, respuestaNodal, estrategiaIA } from './canoptico.js';
import { esCC } from '../game/canoptico.js';
import { ardidDesdePantalla, comunionAlEmpezarPI, costeVespid, estrategiaVespidIA, motivoArdid } from './vespid.js';
import { ARDID_MX, ardidDesdePantallaMX, enlaceSinaptico, enlaceUsado, gastarSentidos, haySibilina, motivoArdidMX, prepararMX, puedeSentidos, sibilina, tieneEnlace } from './mantifex.js';
import { colocarTunel0, faltaTunel0, pedirTunel, tieneTunel, tunelSolo, tunelUsado } from './mantifex-mapa.js';
import { estrategiaMXIA } from './mantifex-ia.js';
import { ARDID_PN, alLio, bazta, baztaUsado, candidatosBazta, lioHecho, motivoArdidPN, opcionesLio, prepararPN, tieneBazta } from './noblez.js';
import { estrategiaPNIA } from './noblez-ia.js';
import { juegaMX, siguienteTunel } from '../game/mantifex.js';
import { ARDID_LC, aparicionesInmortales, ardidDesdePantallaLC, haySanables, motivoArdidLC, prepararLC, tarotDe, tirarTarot } from './legion.js';
import { pedirManifestacion } from './legion-mapa.js';
import { estrategiaLCIA } from './legion-ia.js';
import { ULTIMO_GAMBITO, faltanMarcas, juegaLC, puntosRencor } from '../game/legion.js';
import { ardidDesdePantallaXV, controlador, controladorUsado, interferidores, motivoArdidXV, prepararXV, quitarEmboscada, repartirBalizas, tieneControlador, tieneInterferidores, tiradaBaliza, tirarBaliza } from './xv26.js';
import { pedirEmboscada } from './xv26-mapa.js';
import { estrategiaXVIA } from './xv26-ia.js';
import { ARDID_XV, interferido, juegaXV } from '../game/xv26.js';
import { arteDelPI, barrido, elegirArte, motivoArdidRA, motivoEstrategiaRA, prepararRA, tieneArte } from './rastreadores.js';
import { estrategiaRAIA } from './rastreadores-ia.js';
import { ARDID_RA, arteLibre, juegaRA } from '../game/rastreadores.js';
import { cambiarOrdenPI, elegirPresa, motivoArdidBA, prepararBA, tienePresa } from './bandaestirpe.js';
import { estrategiaBAIA } from './bandaestirpe-ia.js';
import { motivoArdidEX, prepararEX } from './exoditas.js';
import { estrategiaEXIA } from './exoditas-ia.js';
import { darSherpa, elegirMarcadorRE, elegirOjo, elegirTactico, fijarMarcador, gastarMandato, marcadorElegido, motivoArdidRE, ojoDelPI, pideMarcador, prepararRE, tacticoUsado, tieneOjo, tieneTactico } from './sucesores.js';
import { estrategiaREIA, mandatoIA } from './sucesores-ia.js';
import { puedeMandato } from '../game/sucesores.js';
import { ecoElegido, elegirEco, fijarEco, marcha, motivoArdidDE, motivoEstrategiaDE, nombreDecreto, pideEco, prepararDE } from './delirio.js';
import { pedirDecreto } from './delirio-mapa.js';
import { estrategiaDEIA } from './delirio-ia.js';
import { ARDID_DE, decretoDe, juegaDE } from '../game/delirio.js';
import { corred, hayCorredores, marea, motivoArdidSK, motivoMarea, prepararSK, sinDevolucion } from './skaven.js';
import { estrategiaSKIA } from './skaven-ia.js';
import { ARDID_SK, juegaSK } from '../game/skaven.js';
import { MAX_ORDENES, juegaBA, ordenesDe, presaDe, trabados } from '../game/bandaestirpe.js';
import { esGranadaArma } from '../game/granadas.js';
import { misionActual } from './ops.js';
import { pasarTurno } from './panels.js';
import { ARDID_P, costeEstrategia, pedirNube, quitarNube, quitarNurgletes, usarNurgletes, objetivosNurgletes } from './plaga.js';
import { ventanaInicioPI } from './sacerdotes-sl.js';
import { d6 } from '../engine/dice.js';
import { showRoll } from './dicetray.js';
import { desglosePV, gradoActual, puntuarKillOp, reiniciarPuntos, renderOps } from './ops.js';
import { elegirTacticaSecreta, faltanGambitos, gambitosIA, gambitosMisionHTML, revelarCritica, tacticaIA, usarGambitoMision } from './misiones.js';
import { pantallaArdides } from './pantalla-ardides.js';
import { dejarDeMirar, mirarMapa } from './mirar.js';
import { pantallaFin } from './pantalla-fin.js';
import { sprite } from './sprites.js';
import { pausarRetratos2D, prepararMesaDeFondo, setPick } from '../view3d/units.js';
import { precargar, precargarMapa } from '../view3d/models.js';
import { conexionLenta, modeloDeAgente, urlsDeModelo } from '../view3d/retratos.js';
import { bandoEnTurno, enActivacion, pistaDeTurno } from './turno.js';
import { mayControl } from '../net/sync.js';
import { ASTERISMOS, FORMACIONES, asterismosActivos, formacion, iniciarPlan, planAlAzar } from './saurios-plan.js';
import { MAX_EQUIPO, ponerTopeEquipo, topeEquipo, alternarEquipo, equipoDeFaccion, separar, todoElEquipo } from '../game/equipo.js';
import { avisoMapa, nombreMapa, orientacionDe, pantallaMapa, pantallaModo, prefRecordada, prefValida, recordarMapa, recordarPref, sortearMapa, textoPref } from './modomapa.js';
import { abrirEstandarte, cargarRetrato, facciones, figurasGuardadas, filtrar, pantallaFaccion, precargarVecinas, verTodos } from './facciones.js';
import { accionFormacion, alTerminarRetratos, atrasFormacion, cargaCuerpos, nuevoEstadoUI, pantallaFormacion, pantallaReglas } from './formacion.js';
import * as FM from '../game/formacion.js';
import { guardarEquipo } from '../game/equiposGuardados.js';
import { precargarFigura, precargarMenu, reposo } from './precarga.js';
import { abrirCarga, avanceCarga, cargando, cerrarCarga, prepararCarga, terminarCarga } from './carga.js';
import { adelantarMundo, cancelarMontaje, montando, montarMesa } from './montaje.js';
import { RAPIDA, guardarUltima, leerUltima, pantallaPortada } from './portada.js';
import { estadoTutorial, pantallaAprender, siguienteLeccion, yaSabe } from './aprender.js';

const KEY = "skirmishtable.inicio";
export const KEY_PARTIDA = "skirmishtable.partida";   // la partida guardada (src/ui/guardado.js)
// los comandos de prueba (ids del catálogo de Steam): Garra Némesis y Aquelarre Disforme
const COMANDOS_PRUEBA = ["3352828814", "3348897103", "2272196183", "3272457903", "3466172522", "3348911404", "3464059773", "2591533422", "3604255424", "3592724257", "3356062570", "3352896702", "3499872484", "legion.condenados", "pena.noblez", "xv26.sigilo", "3466150755", "bandaestirpe.acechante", "exoditas.dragoneros", "sucesores.recuperadores", "delirio.caballeros", "skaven.marea"];   // Caballeros Grises al final; Garra Némesis, Aquelarre Disforme, Ángeles de la Muerte, Saurios de Lustria, Marines de Plaga, Orkomandos, Expoliagores Impíos, Círculo Canóptico
const COMANDO_SAURIOS = "3272457903";
const ORDEN = ["modo", "mapa", "comando0", "plantilla0", "comando1", "plantilla1", "despliegue", "mision", "resumen"];

// plantilla: los agentes elegidos de cada bando (claves); config: el nombre de la configuración
// faccion: por bando, lo elegido en las elecciones de facción de su comando (src/data/teams):
// { [índice del agente en la plantilla]: { [id de la elección]: id de la opción } }
const eleccion = { modo: null, mapa: null, comando: [null, null], plantilla: [null, null], config: [null, null], faccion: [{}, {}], tacticas: [[null, null], [null, null]], saurios: [[null, null], [null, null]], equipo: [[], []], granadas: [{ ...REPARTO_INICIAL }, { ...REPARTO_INICIAL }], armas: [{}, {}], despliegue: null, mision: { modo: "preliminar", sencillo: false } };
// Lo que falta o hay que elegir en un bando: una entrada por agente y elección que le toca
function porElegir(s) {
  if (!eleccion.plantilla[s]) return [];
  const els = eleccionesDe(eleccion.comando[s]);
  return els.flatMap(e => eleccion.plantilla[s].map((k, i) => e.agentes.includes(k) ? { e, i } : null).filter(Boolean));
}
const elegido = (s, { e, i }) => (eleccion.faccion[s][i] || {})[e.id];
// lo que ya eligieron los demás agentes del bando en esa elección (si es "unica", no se repite)
const tomadas = (s, { e, i }) => porElegir(s).filter(x => x.e === e && x.i !== i).map(x => elegido(s, x)).filter(Boolean);
// los que eligen junto con x: él solo si la elección es "unica"; si no, todos los del mismo tipo
const mismos = (s, x) => x.e.unica ? [x] : porElegir(s).filter(y => y.e === x.e && eleccion.plantilla[s][y.i] === eleccion.plantilla[s][x.i]);
function elegirOpcion(s, { e, i }, id) { eleccion.faccion[s][i] = { ...(eleccion.faccion[s][i] || {}), [e.id]: id }; }
// Tras la configuración de un bando: sus elecciones de facción (si las hay), una pantalla por
// agente, y luego el siguiente paso. La computadora elige al azar entre las que ya hacen algo.
// Tras las elecciones de facción: las tácticas de capítulo si el comando las tiene; luego, el siguiente paso
function trasFaccion(s) {
  const c = comandoPorId(eleccion.comando[s]), despues = s === 0 ? "comando1" : "despliegue";
  eleccion.tacticas[s] = [null, null];
  if (!c || !c.tacticas) return trasTacticas(s);
  if (s === 1 && eleccion.modo === "ia") {   // la computadora elige dos distintas al azar
    const ids = c.tacticas.map(t => t.id), p = ids[Math.floor(Math.random() * ids.length)];
    const resto = ids.filter(x => x !== p);
    eleccion.tacticas[1] = [p, resto[Math.floor(Math.random() * resto.length)]];
    return trasTacticas(1);
  }
  return ir("tacticas" + s);
}
// Tras las tácticas: el Gran Plan y la Formación de los Saurios de Lustria (la computadora los elige al azar)
function trasTacticas(s) {
  eleccion.saurios = eleccion.saurios || [[null, null], [null, null]];
  eleccion.saurios[s] = [null, null];
  if (eleccion.comando[s] !== COMANDO_SAURIOS) return trasPlan(s);
  if (s === 1 && eleccion.modo === "ia") { const p = planAlAzar(); eleccion.saurios[1] = [p.asterismo, p.formacion]; return trasPlan(1); }
  return ir("saurios" + s);
}
// Tras el Gran Plan: el equipo del comando (la computadora no lleva equipo todavía); luego, el siguiente paso
function trasPlan(s) {
  const c = comandoPorId(eleccion.comando[s]), sigue = s === 0 ? "comando1" : "despliegue";
  eleccion.equipo[s] = []; eleccion.granadas[s] = { ...REPARTO_INICIAL };
  if (!c || (s === 1 && eleccion.modo === "ia")) return ir(sigue);
  return ir("equipo" + s);
}
function trasConfig(s) {
  eleccion.faccion[s] = {};
  const lista = porElegir(s);
  if (!lista.length) return trasFaccion(s);
  if (s === 1 && eleccion.modo === "ia") {
    for (const x of lista) {
      const ya = Object.values(eleccion.faccion[1][x.i] || {}), libres = x.e.opciones.filter(o => !o.pendiente && !(x.e.unica && tomadas(1, x).includes(o.id)) && !(x.e.distinta && ya.includes(o.id)));
      if (libres.length) elegirOpcion(1, x, libres[Math.floor(Math.random() * libres.length)].id);
    }
    return trasFaccion(1);
  }
  return ir("faccion" + s);
}
/* ---------- flujo nuevo (todos los dispositivos): contra quién → tu comando → formación → aviso → rival → zona → misión → despliegue → resumen ----------
 * Con ?inicio=antiguo se usa el flujo de siempre (pantallas de más abajo). */
const nuevoFlujo = () => !(typeof location !== "undefined" && /[?&]inicio=antiguo/.test(location.search));
let flujo = false;
const ORDEN_NUEVO = ["tmodo", "tfaccion0", "tformacion0", "tfaccion1", "tmapa", "mision", "despliegue", "resumen"];
const PASOS_NUEVOS = /^t(portada|modo|mapa|faccion|formacion|aviso|carga|aprender|campana)\d?$/;
const tmodo = { modo: "ia", pref: null }, tfac = [{ idx: 0, lado: 0 }, { idx: 1, lado: 1 }];
const borrador = [null, null], uiForm = [nuevoEstadoUI(), nuevoEstadoUI()];
const avisoUI = [{ guardar: false, nombre: "", error: "" }, { guardar: false, nombre: "", error: "" }];
const ctxPlan = { saurios: { asterismos: ASTERISMOS, formaciones: FORMACIONES } };
const etiquetaEquipo = b => b.origen ? b.nombre : T.formacion.equipos.personalizado;

function contenidoNuevo() {
  const s = +paso.slice(-1);
  switch (paso) {
    case "taprender": return pantallaAprender();
    case "tcampana": return pantallaCampana();
    case "tmodo": return { titulo: T.modoMapa.titulo, ...pantallaModo(tmodo) };
    case "tmapa": {
      const r = pantallaMapa(tmodo), H = T.herramientas;
      const herr = `<div class="tel-herr"><button class="tel-herr-b" data-a="herr:retratos" title="${H.retratosTitulo}"><span aria-hidden="true">▣</span> ${H.retratos}</button><button class="tel-herr-b" data-a="herr:puertas" title="${H.puertasTitulo}"><span aria-hidden="true">⌗</span> ${H.puertas}</button></div>`;
      return { titulo: T.modoMapa.mapaTitulo, cuerpo: r.cuerpo + herr, pie: r.pie };
    }
    case "tfaccion0": case "tfaccion1": {
      const rg = tfac[s].reglas;   // Reglas del comando abiertas desde la tarjeta (solo consulta)
      if (rg) return pantallaReglas(rg.b, rg.ui, ctxPlan);
      const r = pantallaFaccion(tfac[s]);
      return { titulo: s === 0 ? T.facciones.titulo : T.facciones.tituloRival, cuerpo: r.cuerpo, pie: r.pie };
    }
    case "tformacion0": case "tformacion1": {
      const r = pantallaFormacion(borrador[s], uiForm[s], s, ctxPlan);
      return { titulo: r.titulo, cuerpo: r.cuerpo, pie: r.pie };
    }
    case "taviso0": case "taviso1": {
      const A = T.aviso, b = borrador[s], u = avisoUI[s];
      const nom = FM.nombreSugerido(b, T.formacion.equipos.personalizado);
      return { titulo: A.titulo, cuerpo: `<div class="av"><p class="av-sub">${esc(A.sub(FM.comandoDe(b).nombre))}</p>
        <p class="av-pregunta">${A.pregunta}</p>
        <button class="av-sw${u.guardar ? " on" : ""}" data-a="av-sw" role="switch" aria-checked="${u.guardar}"><i></i><span>${A.guardar}</span></button>
        ${u.guardar ? `<label class="av-et" for="avnombre">${A.nombreEt}</label><input class="fm-input" id="avnombre" maxlength="40" placeholder="${A.nombreHint}" value="${esc(u.nombre || nom)}">` : ""}
        ${u.error ? `<p class="fm-error">${esc(u.error)}</p>` : ""}</div>`,
        pie: `<button class="tel-principal" data-a="entrar">${eleccion.modo === "pve" ? A.aLaMesa : A.entrar}</button>` };
    }
  }
  return { titulo: "", cuerpo: "", pie: "" };
}
function renderNuevo(el) {
  const mas = eleccion.modo === "pve" && eleccion.pve === 9 ? EQUIPO_EXTRA : 0;      // la última defensa: dos opciones de equipo más
  ponerTopeEquipo(MAX_EQUIPO + mas);
  const cabe = borrador[0] ? topeEquipo(comandoPorId(borrador[0].comando), borrador[0].agentes) : 0;
  if (borrador[0] && borrador[0].equipo.length > cabe) borrador[0].equipo = borrador[0].equipo.slice(0, cabe);
  if (paso === "tportada") {   // pantalla de inicio (src/ui/portada.js): su propia composición, sin cabecera de pasos
    const u = leerUltima(), e = u || eleccionRecomendada();
    el.classList.add("inicio-nuevo");
    el.innerHTML = `<div class="tel tel-portada" data-paso="tportada">${pantallaPortada({ ...e, detalleMapa: textoPref(prefRecordada()) }, { propia: !!u, partida: partidaIniciada ? { ...(ultimaEleccion || {}), tp: tray.tp, pv: tray.vp } : null, tutorial: estadoTutorial() }).cuerpo}</div>`;
    return;
  }
  const c = contenidoNuevo();
  const i = ORDEN_NUEVO.indexOf(paso.replace(/^taviso/, "tformacion"));
  const puntos = i < 0 || eleccion.modo === "pve" ? "" : ORDEN_NUEVO.map((_, k) => `<i class="${k < i ? "hecho" : k === i ? "ahora" : ""}"></i>`).join("");
  // al repintar se conserva el desplazamiento de las zonas con scroll (panel del agente, listas de equipo y reglas)
  const ZONAS = [".fm2-panel-cont", ".fm2-lista", ".fm2-cuadricula", ".fm2-det", ".fc-lista", ".fm2-hoja", ".est-lista"];
  const scr = ZONAS.map(z => { const e = el.querySelector(z); return e ? [e.scrollTop, e.dataset.scr] : [0]; });
  el.classList.add("inicio-nuevo");
  el.innerHTML = `<div class="tel" data-paso="${paso}">
    <header class="tel-cab">${pila.length ? `<button class="pant-atras" id="pantatras" aria-label="${T.inicio.atras}">←</button>` : `<span class="pant-marca">Skirmish<b>Table</b></span>`}
      <h2 class="tel-titulo">${c.titulo}</h2><div class="pant-puntos" aria-hidden="true">${puntos}</div></header>
    <div class="tel-cuerpo">${c.cuerpo}</div><footer class="tel-pie">${c.pie}</footer></div>`;
  ZONAS.forEach((z, k) => { const e = el.querySelector(z); if (e && scr[k][0] && scr[k][1] === e.dataset.scr) e.scrollTop = scr[k][0]; });   // con otro agente elegido, desde arriba
  if (/^tfaccion/.test(paso)) {
    const t = tfac[+paso.slice(-1)], lista = facciones();
    if (!t.reglas) { cargarRetrato(lista[t.idx]); precargarVecinas(lista, t.idx); figurasGuardadas(); abrirEstandarte(el, t.idx, { mover: false }); }
  }
}
// Abre otro estandarte en la lista de comandos, sin rehacer la pantalla
function pasarFaccion(t, k) {
  t.idx = k;
  try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* sin vibración */ }
  abrirEstandarte(pantalla(), k); cargarRetrato(facciones()[k]); precargarVecinas(facciones(), k);
}
// El mapa según la preferencia. Se sortea al principio, aunque se elija después del rival, para ir calculando la mesa mientras se arma el equipo. Una
// sola vez: volver atrás y continuar sin cambiar la preferencia no saca otro
function sortearZona() {
  const clave = JSON.stringify(tmodo.pref);
  if (tmodo.sorteo !== clave) { eleccion.mapa = sortearMapa(tmodo.pref); tmodo.sorteo = clave; }
}
function aMision(n) { verTodos(); eleccion.modo = "pve"; eleccion.pve = n; eleccion.mapa = MISION[n].mapa; prepararCine(n); return ir("tfaccion0"); }
function accionNuevo(btn) {
  const a = btn.dataset.a || "", s = +paso.slice(-1);
  switch (paso) {
    case "tportada":
      if (a === "aprender") return ir("taprender");
      if (a === "campana") return ir("tcampana");
      if (a === "ensename") { yaSabe(false); const l = siguienteLeccion(); return l && lecciones.empezar(l.id) ? undefined : ir("taprender"); }
      if (a === "ya-se") { yaSabe(true); return render(); }
      if (a === "jugar") return jugarRapido();
      if (a === "continuar-partida") return continuarPartida();
      if (a === "amigo") { prepararPersonalizar(); tmodo.modo = "linea"; return ir("tmodo"); }
      if (a === "personalizar") { prepararPersonalizar(); return ir("tmodo"); }
      return;
    case "tcampana":
      if (a.startsWith("mision:")) return aMision(+a.slice(7));
      if (a.startsWith("dificultad:")) { elegirDificultad(a.slice(11)); return render(); }
      return;
    case "taprender":
      if (a.startsWith("leccion:")) lecciones.empezar(a.slice(8));
      return;
    case "tmodo":
      if (a.startsWith("modo:")) { eleccion.modo = tmodo.modo = a.slice(5); sortearZona(); return ir("tfaccion0"); }
      return;
    case "tmapa":
      if (a.startsWith("orient:")) { tmodo.pref = prefValida({ ...tmodo.pref, orientacion: a.slice(7) }); return render(); }
      if (a.startsWith("mapa:")) { tmodo.pref = prefValida({ ...tmodo.pref, mapa: a.slice(5) }); return render(); }
      if (a === "herr:puertas") { location.href = location.pathname + "?editor=puertas"; return; }
      if (a === "herr:retratos") { const el = pantalla(); if (el) el.hidden = true; volviendoDeHerramienta = true; location.hash = "#/encuadres"; return; }
      if (a === "continuar") {
        recordarPref(tmodo.pref); sortearZona();
        return ir("mision");
      }
      return;
    case "tfaccion0": case "tfaccion1": {
      const t = tfac[s], lista = facciones();
      if (t.reglas) { if (a === "vista:formacion") t.reglas = null; else accionFormacion(a, t.reglas.b, t.reglas.ui, s, ctxPlan); return render(); }
      if (a === "fac-reglas") { t.reglas = { b: FM.borradorInicial(lista[t.idx]), ui: { ...nuevoEstadoUI(), vista: "reglas" } }; return render(); }
      if (a.startsWith("fac-filtro:")) { const k = filtrar(pantalla(), a.slice(11), t.idx); return pasarFaccion(t, k); }
      if (a.startsWith("faccion:")) return pasarFaccion(t, +a.slice(8));
      if (a.startsWith("miniatura:")) { cargarRetrato(a.slice(10), { forzar: true }); return; }
      if (a === "continuar") {
        const id = lista[t.idx];
        eleccion.comando[s] = id;  verTodos();
        if (s === 1 && eleccion.modo === "ia") {   // la computadora lleva un equipo recomendado al azar
          borrador[1] = FM.recomendadoAlAzar(id);
          FM.aplicarAEleccion(borrador[1], eleccion, 1, borrador[1].nombre);
          return ir("tmapa");
        }
        if (!borrador[s] || borrador[s].comando !== id) { borrador[s] = FM.borradorInicial(id); uiForm[s] = nuevoEstadoUI(); avisoUI[s] = { guardar: false, nombre: "", error: "" }; }
        ir("tformacion" + s);
        return esperarMiniaturas(s);
      }
      return;
    }
    case "tformacion0": case "tformacion1": {
      if (a === "listo") {
        if (!FM.estado(borrador[s], ctxPlan).ok) return;
        FM.aplicarAEleccion(borrador[s], eleccion, s, etiquetaEquipo(borrador[s]));
        avisoUI[s].error = "";
        return ir("taviso" + s);
      }
      if (accionFormacion(a, borrador[s], uiForm[s], s, ctxPlan)) render();
      return;
    }
    case "taviso0": case "taviso1": {
      const u = avisoUI[s], A = T.aviso;
      if (a === "av-sw") { u.guardar = !u.guardar; u.error = ""; return render(); }
      if (a === "entrar") {
        if (u.guardar) {
          const nombre = (u.nombre || FM.nombreSugerido(borrador[s], T.formacion.equipos.personalizado)).trim();
          if (!nombre) { u.error = A.errorNombre; return render(); }
          const r = guardarEquipo(FM.datosParaGuardar(borrador[s], nombre), ctxPlan);
          if (!r.ok) { u.error = r.motivo === "lleno" ? A.errorLleno : r.motivo === "invalido" ? A.errorInvalido : A.errorAlmacen; return render(); }
          borrador[s].origen = r.equipo.id; borrador[s].nombre = r.equipo.nombre; u.guardar = false;
          hint(A.guardado);
        }
        if (eleccion.modo === "pve") { Object.assign(eleccion, { despliegue: "turnos", mision: null }); eleccion.comando[1] = ID_TERROR; eleccion.plantilla[1] = ["terror"]; return empezar(); }
        return s === 0 ? ir("tfaccion1") : ir("tmapa");
      }
    }
  }
}
let volviendoDeHerramienta = false;

let paso = "modo";
const pila = [];
let tirada = null;          // fase de estrategia en línea y contra la computadora: {dados: [a, b], decide: 0|1|null, rueda: los dados aún giran}
const tiraConIA = () => !online() && control.ia !== null;
// contra la computadora: los dos dados ruedan un momento y se sabe quién decide
function rodarIniciativa() {
  const esta = tirada, reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  esta.rueda = true; render(); sonar("dados");
  const giro = reducido ? 0 : setInterval(() => document.querySelectorAll("#inicio .ini-dado .mdie").forEach(d => { d.dataset.f = 1 + (+d.dataset.f + Math.floor(Math.random() * 5)) % 6; }), 80);
  setTimeout(() => {
    clearInterval(giro); delete esta.rueda;
    if (tirada !== esta || paso !== "iniciativa") return;
    render();
    if (esta.decide === 1 - control.ia && mandatoIA(control.ia)) setTimeout(() => { if (tirada === esta && paso === "iniciativa" && mandatoIA(control.ia)) repetirMandato(control.ia); }, 900);      // Mandato de Reclamación de la computadora
  }, reducido ? 0 : 950);
}
// Mandato de Reclamación (Sucesores Recuperadores), una vez por batalla: repite el D6 de ese bando
function repetirMandato(s) {
  const antes = tirada.dados[s];
  tirada.dados[s] = tirarD6(); tirada.decide = quienDecide(tirada.dados, tray.ini); gastarMandato(s);
  logLine(T.sucesores.logMandato(TEAMNAME[s], antes, tirada.dados[s]), true, true);
  return tiraConIA() ? rodarIniciativa() : render();
}
// la pantalla de esa tirada: el dado de cada uno y, cuando paran, quién decide. La computadora siempre se queda con la iniciativa
function iniciativaConIA(astucia) {
  const E = T.estrategia, ia = control.ia, yo = 1 - ia, titulo = `${E.titulo(tray.tp)} · ${E.iniTitulo}`;
  const dado = s => `<span class="ini-dado eq${s}${tirada && tirada.rueda ? " rueda" : tirada && tirada.decide === s ? " gana" : ""}"><b>${s === ia ? (tray.pve ? T.campana.tiranidos : E.computadora) : E.tu}</b>` +
    `<span class="mdie" data-f="${tirada ? tirada.dados[s] : 6}"${tirada && !tirada.rueda ? ` role="img" aria-label="${tirada.dados[s]}"` : ""}>${"<i></i>".repeat(9)}</span><small>${esc((teamOf(s) || {}).name || "")}</small></span>`;
  const dados = `<div class="ini-dados${tirada ? "" : " sin"}">${dado(yo)}${dado(ia)}</div>`;
  if (!tirada) return { titulo, sub: E.tirarIASub, html: dados + opcion("tirar", E.tirar, "", { activa: true }) };
  if (tirada.rueda) return { titulo, sub: E.rodando, html: dados };
  if (tirada.decide === null) return { titulo, sub: E.empate, html: dados + opcion("tirar", E.tirar, "", { activa: true }) + astucia };
  const empate = tirada.dados[0] === tirada.dados[1], mas = tray.tp > 1;
  if (tirada.decide === ia) return { titulo, sub: E.decideIA(empate, mas), html: dados + opcion("ini" + ia, E.seguir, "", { activa: true }) + astucia };
  return { titulo, sub: E.decidesTu(empate), html: dados + opcion("ini" + yo, E.empiezoYo, E.empiezoYoD(mas)) + opcion("ini" + ia, E.empiezaIA, E.empiezaIAD(mas)) + astucia };
}
let ordenArdides = [0, 1];  // quién elige ardides primero (quien tiene la iniciativa)
const SIN_ATRAS = ["invitar", "listo", "iniciativa", "ardidesA", "ardidesB", "fin", "ardidesT"];
const bando = s => { const t = teamOf(s); return t ? `${TEAMNAME[s]} · ${t.name}` : TEAMNAME[s]; };

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pantalla = () => document.getElementById("inicio");
const nombreComando = id => id ? (TTS_TEAMS.find(t => t.id === id) || {}).name || id : T.inicio.fichasSimples;

// una opción grande: título, descripción y valor
// la pantalla de ardides: la carta elegida (data-v) y la pestaña abierta (null: la que haga falta)
let cartaAr = null, pestanaAr = null, pasoAr = null;
const opcion = (v, titulo, desc = "", { activa = false, deshabilitada = false, extra = "" } = {}) =>
  `<button class="pant-op${activa ? " activa" : ""}" data-v="${esc(v)}"${deshabilitada ? " disabled" : ""}>` +
  `<span class="pant-op-t">${titulo}</span>${desc ? `<span class="pant-op-d">${desc}</span>` : ""}${extra}</button>`;

// El Gran Plan de un bando de Saurios: su Formación y los Asterismos activos (se ve en la fase de estrategia)
// Gambito de los Nodos de obeliscos (Círculo Canóptico): colocarlos (1.er PI) o moverlos hasta 3″ (los siguientes)
function gambitoNodosHTML(lado, mio) {
  if (!juegaCC(lado)) return "";
  const N = T.canoptico, colocar = faltanNodos(lado), dib = id => sprite(id, (teamOf(lado) || {}).id);
  const escab = puedeEscabullirse(lado) ? opcion("cc:escabullirse", dib("Escabullirse incesantemente") + N.escabullirseNombre, N.escabullirseDesc, { deshabilitada: !mio }) : "";
  if (!colocar && tray.tp <= 1) return `<div class="pant-grupo"><h3>${N.gambitoTitulo}</h3><p class="pant-nota">${N.colocados}</p>${escab}</div>`;
  return `<div class="pant-grupo"><h3>${N.gambitoTitulo}</h3>` +
    opcion("nodos:gambito", dib("nodos") + (colocar ? N.gambitoColocar : N.gambitoMover), colocar ? N.gambitoColocarDesc : N.gambitoMoverDesc, { deshabilitada: !mio }) + escab + "</div>";
}
// Legión de los Condenados: los marcadores de Manifestación y los dados del Lector del Tarot imperial
function gambitoLegionHTML(lado, mio) {
  if (!juegaLC(lado)) return "";
  const N = T.legion, id = (teamOf(lado) || {}).id, faltan = faltanMarcas(lado), t = tarotDe(lado);
  return (tray.tp <= ULTIMO_GAMBITO ? opcion("lc:manif", sprite("manifestacionLC", id) + esc(faltan ? N.gambitoNombre(faltan) : N.gambitoHecho), esc(N.gambitoDesc(2 * tray.tp)), { activa: !faltan, deshabilitada: !mio || !faltan }) : "")
    + (t ? `<div class="pant-op lc-tarot"><span class="pant-op-t">${sprite("lectorTarot", id)}${esc(T.equipo.nombre.lectorTarot)}</span><span class="tdados">${t.dados.map((v, i) => `<span class="tdado${t.pm && t.dados.filter(x => x === v).length > 1 ? " exito" : ""}" style="--n:${i}">${v}</span>`).join("")}</span><span class="pant-op-d">${esc(N.tarotNota(t.pm, t.total, t.fin))}</span></div>` : "");
}
// Exoarmaduras XV26 Sigilo: Controlador de Dron, Interferidores de redes y el dado de la baliza
function gambitoXVHTML(lado, mio) {
  if (!juegaXV(lado)) return "";
  const N = T.xv26, id = (teamOf(lado) || {}).id, t = tiradaBaliza(lado);
  return (tieneControlador(lado) ? opcion("xv:dron", sprite("Controlador de Dron XV26", id) + esc(N.controlador), esc(N.controladorDesc), { activa: controladorUsado(lado), deshabilitada: !mio }) : "")
    + (tieneInterferidores(lado) ? opcion("xv:interf", sprite("interferidoresXV", id) + esc(T.equipo.nombre.interferidoresXV), esc(N.interferidoresDesc), { activa: !!interferido(lado), deshabilitada: !mio }) : "")
    + (t ? `<div class="pant-op lc-tarot"><span class="pant-op-t">${sprite("Baliza", id)}${esc(N.baliza)}</span><span class="tdados"><span class="tdado${t.pm ? " exito" : ""}">${t.dado}</span></span><span class="pant-op-d">${esc(N.balizaNota(t.dado, t.mas, t.pm))}</span></div>` : "");
}
// Rastreadores: Arte de la guerra del Shas'ui (Mont'ka o Kauyon; cada uno, una vez por batalla)
function gambitoRAHTML(lado, mio) {
  if (!tieneArte(lado)) return "";
  const N = T.rastreadores, id = (teamOf(lado) || {}).id, ya = arteDelPI(lado);
  const op = que => { const gastado = ya !== que && !arteLibre(lado, que); return opcion("ra:" + que, sprite(N.arte[que], id) + esc(N.arte[que]), esc(gastado ? N.arteGastado : N.arteDesc[que]), { activa: ya === que, deshabilitada: !mio || gastado }); };
  return op("montka") + op("kauyon");
}
// Bandaestirpe Acechante: la presa del Negociamuertes y, si hay alguien trabado, cambiar su orden (hasta tres)
function gambitoBAHTML(lado, mio) {
  if (!juegaBA(lado)) return "";
  const N = T.bandaestirpe, id = (teamOf(lado) || {}).id, p = presaDe(lado), ids = ordenesDe(lado), l = trabados(lado);
  return (tienePresa(lado) ? opcion("ba:presa", sprite(N.presa, id) + esc(N.presa), esc(p ? N.presaEs(p.name) : N.presaDesc), { activa: !!p, deshabilitada: !mio }) : "")
    + (l.length ? `<p class="ar-nota">${esc(N.acechanteTexto(MAX_ORDENES - ids.length))}</p>` + l.map(o => opcion("ba:orden:" + o.id, esc(`${o.id} ${o.name}`), esc(N.ordenAhora(o.order)), { activa: ids.includes(o.id), deshabilitada: !mio || (!ids.includes(o.id) && ids.length >= MAX_ORDENES) })).join("") : "");
}
// Sucesores Recuperadores: Ojo de los ancestros (Theyn) y Táctico (Anâlista)
function gambitoREHTML(lado, mio) {
  const N = T.sucesores, id = (teamOf(lado) || {}).id, ids = tieneOjo(lado) ? ojoDelPI(lado) : [], quienes = ids.map(x => (OPS.find(o => o.id === x) || {}).name).join(" y ");
  return (tieneOjo(lado) ? opcion("re:ojo", sprite(N.ojo, id) + esc(N.ojo), esc(quienes ? N.ojoEs(quienes) : N.ojoDesc), { activa: !!quienes, deshabilitada: !mio }) : "")
    + (tieneTactico(lado) ? opcion("re:tactico", sprite(N.tactico, id) + esc(N.tactico), esc(tacticoUsado(lado) ? N.tacticoHecho : N.tacticoDesc), { activa: tacticoUsado(lado), deshabilitada: !mio }) : "");
}
// Los Caballeros del Delirio: El Decreto del Rey
function gambitoDEHTML(lado, mio) {
  if (!juegaDE(lado)) return "";
  const N = T.delirio, id = (teamOf(lado) || {}).id, d = decretoDe(lado);
  return opcion("de:decreto", sprite(N.decreto, id) + esc(N.decreto), esc(d ? N.decretoEs(nombreDecreto(d)) : N.decretoDesc), { activa: !!d, deshabilitada: !mio });
}
function notaPlan(lado) {
  const f = formacion(lado);
  if (!f) return "";
  const Z = T.saurios;
  return `<p class="pant-nota"><b>${esc(Z.formacion[f].nombre)}</b> · ${esc(Z.fichaActivos(asterismosActivos(lado).map(id => Z.asterismo[id].nombre)))}</p>`;
}

function opcionesComando(lado) {
  const elegido = eleccion.comando[lado];
  return COMANDOS_PRUEBA.filter(id => TTS_TEAMS.some(t => t.id === id))
    .map(id => opcion(id, esc(nombreComando(id)), T.inicio.comandoDesc(id, seleccionesMax(comandoPorId(id))), { activa: elegido === id }))
    .concat(opcion("", T.inicio.fichasSimples, T.inicio.fichasSimplesDesc, { activa: eleccion.comando[lado] === "" }))
    .join("");
}

function opcionesMapa() {
  const grupos = new Map();
  for (const [k, m] of Object.entries(MAPS)) {
    if (!m || /^imp/.test(k) || !mapaVisible(k, m)) continue;
    const g = m.group || "";
    if (!grupos.has(g)) grupos.set(g, []);
    grupos.get(g).push(`<button class="pant-mapa${eleccion.mapa === k ? " activa" : ""}" data-v="${esc(k)}" title="${esc(m.name)}">${esc(m.short || m.name)}</button>`);
  }
  return [...grupos].map(([g, bs]) => `<div class="pant-grupo"><h3>${esc(g)}</h3><div class="pant-mapas">${bs.join("")}</div></div>`).join("");
}

function contenido() {
  const I = T.inicio;
  switch (paso) {
    case "modo": return { titulo: I.modoTitulo, sub: I.modoSub, html:
      opcion("ia", I.contraIA, I.contraIADesc) + opcion("solo", I.solo, I.soloDesc) + opcion("linea", I.linea, I.lineaDesc) +
      opcion("aprender", I.aprender, I.aprenderDesc, { deshabilitada: true, extra: `<span class="pant-pronto">${I.pronto}</span>` }) };
    case "mapa": return { titulo: I.mapaTitulo, sub: I.mapaSub, html: opcionesMapa() };
    case "comando0": return { titulo: I.comandoTitulo, sub: I.comandoSub, html: opcionesComando(0) };
    case "plantilla0": case "plantilla1": {   // 3 configuraciones de ejemplo y "Elige tú mismo"
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]);
      const html = c.ejemplos.map((e, k) => opcion("ej:" + k, esc(e.nombre),
        `${esc(e.desc)}<br><span class="pant-agentes">${e.agentes.map(a => esc(c.agentes[a].nombre)).join(" · ")}</span>`,
        { activa: eleccion.config[s] === e.nombre })).join("") +
        opcion("propia", I.propia, I.propiaDesc(seleccionesMax(c)), { activa: eleccion.config[s] === I.propia });
      return { titulo: s === 0 ? I.configTitulo : I.configTituloRival, sub: esc(c.nombre), html };
    }
    case "faccion0": case "faccion1": {        // elecciones de facción: una pantalla por agente y elección
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]), lista = porElegir(s), F = T.faccion;
      const x = lista.find(y => !elegido(s, y)) || lista[lista.length - 1];
      // sin "unica" (p. ej. las armas), los agentes iguales eligen juntos: una pantalla por tipo
      const clave = y => eleccion.plantilla[s][y.i], juntos = mismos(s, x);
      const deEsta = lista.filter(y => y.e === x.e && (x.e.unica || y === mismos(s, y)[0])), ya = x.e.unica ? tomadas(s, x) : [];
      const html = x.e.opciones.map(o => opcion(`op:${lista.indexOf(x)}:${o.id}`, esc(o.nombre),
        `${F.desc[o.id] || ""}${o.pendiente ? ` <em class="pant-pendiente">${F.pendiente}</em>` : ""}`,
        { activa: elegido(s, x) === o.id, deshabilitada: ya.includes(o.id) })).join("");
      return { titulo: F.titulo[x.e.id] || F.tituloGenerico,
        sub: F.sub(esc(c.agentes[clave(x)].nombre), deEsta.indexOf(juntos[0]) + 1, deEsta.length, !!x.e.unica, juntos.length), html };
    }
    case "tacticas0": case "tacticas1": {      // tácticas de capítulo: primaria y luego secundaria (distintas)
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]), t = eleccion.tacticas[s], F = T.tacticas;
      const segunda = !!t[0];
      const html = c.tacticas.map(x => opcion("t:" + x.id, sprite(x.id, c.id) + esc(x.nombre), esc(F.desc[x.id] || ""),
        { activa: false, deshabilitada: segunda && x.id === t[0] })).join("");
      return { titulo: segunda ? F.tituloSecundaria : F.tituloPrimaria,
        sub: segunda ? F.subSecundaria(esc(c.tacticas.find(x => x.id === t[0]).nombre)) : F.subPrimaria, html };
    }
    case "saurios0": case "saurios1": {        // Gran Plan (Asterismo) y luego Formación de los Saurios de Lustria
      const s = +paso.slice(-1), p = eleccion.saurios[s], Z = T.saurios, segunda = !!p[0];
      const html = segunda
        ? FORMACIONES.map(id => opcion("f:" + id, esc(Z.formacion[id].nombre), esc(Z.formacion[id].desc))).join("")
        : ASTERISMOS.map(id => opcion("a:" + id, esc(Z.asterismo[id].nombre), esc(Z.asterismo[id].desc) + "<br><em>" + esc(Z.asterismo[id].cond) + "</em>")).join("");
      return { titulo: segunda ? Z.tituloFormacion : Z.tituloAsterismo, sub: segunda ? Z.subFormacion(esc(Z.asterismo[p[0]].nombre)) : Z.subAsterismo, html };
    }
    case "equipo0": case "equipo1": {          // equipo del comando: hasta 4 opciones
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]), Q = T.equipo;
      const html = [[Q.seccionFaccion, equipoDeFaccion(c)], [Q.seccionUniversal, todoElEquipo(c).filter(e => !e.faccion)]]
        .filter(([, l]) => l.length).map(([t, l]) => `<div class="pant-grupo"><h3>${t}</h3>` + l.map(e => {
          const on = eleccion.equipo[s].includes(e.id);
          return opcion("eq:" + e.id, esc(Q.nombre[e.id]), `${esc(Q.desc[e.id])}${e.pendiente ? ` <em class="pant-pendiente">${Q.pendiente}</em>` : ""}`,
            { activa: on, deshabilitada: !on && eleccion.equipo[s].length >= topeEquipo(c, eleccion.plantilla[s]) });
        }).join("") + "</div>").join("");
      return { titulo: Q.titulo, sub: Q.sub(esc(c.nombre), eleccion.equipo[s].length, topeEquipo(c, eleccion.plantilla[s])), html,
        principal: `<button class="pant-jugar" id="pantequipo">${eleccion.equipo[s].length ? Q.continuar : Q.sinEquipo}</button>` };
    }
    case "granadas0": case "granadas1": {      // repartir las 2 granadas especiales y las 2 explosivas elegidas
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]), Q = T.equipo.granadas, g = eleccion.granadas[s];
      const fam = [["granadasEspeciales", "esp", Q.especiales], ["granadasExplosivas", "exp", Q.explosivas]].filter(([id]) => eleccion.equipo[s].includes(id));
      const html = fam.map(([, k, t]) => `<div class="pant-grupo"><h3>${t.titulo}</h3>` + [2, 1, 0].map(n =>
        opcion(k + ":" + n, esc(t.opcion(n)), "", { activa: g[k] === n })).join("") + "</div>").join("");
      return { titulo: Q.titulo, sub: Q.sub(esc(c.nombre)), html, principal: `<button class="pant-jugar" id="pantgranadas">${T.equipo.continuar}</button>` };
    }
    case "elegir0": case "elegir1": {          // armar el comando agente por agente
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]), lista = eleccion.plantilla[s] || [];
      const v = validarComando(c, lista), comp = c.composicion || {};
      const elegidos = lista.length
        ? lista.map((k, i) => `<button class="pant-chip" data-v="rm:${i}" aria-label="${esc(I.quitar(c.agentes[k].nombre))}">${esc(c.agentes[k].nombre)} ✕</button>`).join("")
        : `<p class="pant-nota">${I.ningunoAun}</p>`;
      const disponibles = Object.entries(c.agentes).map(([k, a]) => {
        const veces = lista.filter(x => x === k).length, p = puedeAnadir(c, lista, k);
        const medio = pesoAgente(c, k) < 1 ? ` <small class="medio" title="${I.medioTitulo}">½</small>`
          : pesoAgente(c, k) > 1 ? ` <small class="medio" title="${I.dobleTitulo}">×2</small>` : "";
        return `<div class="pant-agente${veces ? " elegido" : ""}">
          <div class="pant-agente-info"><b>${esc(a.nombre)}${a.lider ? ` <small>${T.fichaDatos.lider}</small>` : ""}${medio}${veces ? ` <span class="pant-veces">×${veces}</span>` : ""}</b>
            <span>${I.statsCortas(a.move, a.apl, a.save, a.wounds)}${p.motivo === "unico" ? ` · <em>${I.soloUno}</em>` : p.motivo === "maximo" ? ` · <em>${p.grupo.min === 1 && p.grupo.max === 1 ? I.yaHayLider : I.alMaximo(p.grupo.plural || p.grupo.nombre, p.grupo.max)}</em>` : ""}</span></div>
          <button class="pant-ver" data-v="ver:${k}" aria-label="${esc(I.verFicha(a.nombre))}">👁</button>
          <button class="pant-mas" data-v="add:${k}"${p.ok ? "" : " disabled"} aria-label="${esc(I.anadir(a.nombre))}">＋</button></div>`;
      }).join("");
      const reglas = [I.reglas.selecciones(v.max), ...(comp.requiere || []).map(r => r.max === 1 && r.min === 1 ? I.reglas.unoSolo(r.nombre) : r.min === 0 ? I.reglas.maximoGrupo(r.plural || r.nombre, r.max) : I.reglas.requiere(r.nombre)),
        ...(comp.repetibles ? [I.reglas.unicos] : []), ...(comp.medio ? [I.reglas.medio] : []), ...(comp.doble ? [I.reglas.doble] : []), ...(comp.marea ? [I.reglas.marea[c.id]] : [])];
      const errores = lista.length ? v.errores.map(([t, x, y]) => I.error[t](t === "repetido" ? c.agentes[x].nombre : x, y)) : [];
      return { titulo: I.armarTitulo, sub: `${esc(c.nombre)} · ${I.cuenta(v.usadas, v.max)}`,
        html: `<div class="pant-elegidos">${elegidos}</div>
          ${errores.length ? `<ul class="pant-errores">${errores.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
          <h3 class="pant-sec">${I.disponibles}</h3>${disponibles}
          <h3 class="pant-sec">${I.reglasTitulo}</h3><ul class="pant-reglas">${reglas.map(r => `<li>${esc(r)}</li>`).join("")}</ul>`,
        principal: `<button class="pant-jugar" id="pantlistoarmar"${v.ok ? "" : " disabled"}>${I.listoArmar(lista.length, v.ok)}</button>` };
    }
    case "comando1": return { titulo: eleccion.modo === "ia" ? I.rivalTituloIA : I.rivalTitulo,
      sub: eleccion.modo === "linea" ? I.rivalSubLinea : eleccion.modo === "ia" ? I.rivalSubIA : I.rivalSub, html: opcionesComando(1) };
    case "despliegue": return { titulo: I.despliegueTitulo, sub: I.despliegueSub, html:
      opcion("turnos", I.turnos, I.turnosDesc, { activa: eleccion.despliegue === "turnos" }) +
      opcion("auto", I.auto, I.autoDesc, { activa: eleccion.despliegue === "auto" }) +
      opcion("azar", I.azar, I.azarDesc, { activa: eleccion.despliegue === "azar" }) };
    case "mision": {   // operaciones preliminares (1D3 al empezar) u operaciones aprobadas 2025; y el modo sencillo aparte
      const M = T.mision, e = eleccion.mision || (eleccion.mision = { modo: "preliminar", sencillo: false });
      return { titulo: M.pasoTitulo, sub: M.pasoSub, html:
        opcion("preliminar", M.preliminar, M.preliminarDesc, { activa: e.modo === "preliminar", extra: `<span class="pant-pronto">${M.recomendado}</span>` }) +
        opcion("aprobadas", M.aprobadas, M.aprobadasDesc, { activa: e.modo === "aprobadas" }) +
        `<div class="pant-grupo">${opcion("sencillo", (e.sencillo ? "☑ " : "☐ ") + M.sencillo, M.sencilloDesc, { activa: e.sencillo })}</div>` +
        // operaciones aprobadas: cada bando elige su táctica en secreto (en línea, cada uno en su 1.er PI)
        (e.modo === "aprobadas" && eleccion.modo !== "linea" ? `<div class="pant-grupo"><h3>${M.tacPaso}</h3><p class="pant-nota">${M.tacPasoNota}</p>` +
          [0, 1].map(s => eleccion.modo === "ia" && s === 1
            ? opcion("tacia", esc(M.tacDe(nombreComando(eleccion.comando[s]))), M.tacIA, { deshabilitada: true })
            : opcion("tac:" + s, esc(M.tacDe(nombreComando(eleccion.comando[s]))), (e.tac || [])[s] ? M.tacElegida : M.tacToca, { activa: !!(e.tac || [])[s] })).join("") + "</div>" : ""),
        principal: `<button class="pant-jugar" id="pantmisionok">${M.continuar}</button>` };
    }
    case "resumen": return { titulo: I.resumenTitulo, sub: "", html:
      `<dl class="pant-resumen">` +
      `<dt>${I.rModo}</dt><dd>${eleccion.modo === "linea" ? I.linea : eleccion.modo === "ia" ? I.contraIA : I.solo}</dd>` +
      `<dt>${I.rMapa}</dt><dd>${esc(nombreMapa(eleccion.mapa))}${MAPS[eleccion.mapa] ? ` · ${T.modoMapa[orientacionDe(MAPS[eleccion.mapa])]}` : ""}${avisoMapa((MAPS[eleccion.mapa] || {}).group) ? `<br><small>${avisoMapa(MAPS[eleccion.mapa].group)}</small>` : ""}</dd>` +
      `<dt>${I.rComando}</dt><dd>${esc(nombreComando(eleccion.comando[0]))}${eleccion.config[0] ? ` · ${esc(eleccion.config[0])}` : ""}</dd>` +
      `<dt>${I.rRival}</dt><dd>${esc(nombreComando(eleccion.comando[1]))}${eleccion.config[1] ? ` · ${esc(eleccion.config[1])}` : ""}</dd>` +
      [0, 1].map(s => { const z = (eleccion.saurios || [])[s];
        return z && z[0] && z[1] ? `<dt>${T.saurios.resumenPlan(s)}</dt><dd>${esc(T.saurios.asterismo[z[0]].nombre)}</dd><dt>${T.saurios.resumenFormacion(s)}</dt><dd>${esc(T.saurios.formacion[z[1]].nombre)}</dd>` : ""; }).join("") +
      [0, 1].map(s => { const c = comandoPorId(eleccion.comando[s]), t = eleccion.tacticas[s];
        return c && c.tacticas && t[0] && t[1] ? `<dt>${T.tacticas.resumen(s)}</dt><dd>${esc(c.tacticas.find(x => x.id === t[0]).nombre)} · ${esc(c.tacticas.find(x => x.id === t[1]).nombre)}</dd>` : ""; }).join("") +
      `<dt>${I.rDespliegue}</dt><dd>${I[eleccion.despliegue] || I.turnos}</dd>` +
      `<dt>${T.mision.resumen}</dt><dd>${T.mision.resumenValor((eleccion.mision || {}).modo, (eleccion.mision || {}).sencillo)}</dd></dl>`,
      principal: `<button class="pant-jugar" id="pantjugar">${I.jugar}</button>` };
    case "listo": return { titulo: I.listoTitulo, sub: I.listoSub, html: "",
      principal: `<button class="pant-jugar" id="pantempezar">${I.empezar}</button>` +
        `<button class="pant-secundario" id="pantdeshacer">${I.deshacerUltimo}</button>` };
    case "iniciativa": {
      const E = T.estrategia;
      const opciones = d => [0, 1].map(s => opcion("ini" + s, esc(bando(s)), E.iniOpDesc, { deshabilitada: d, extra: `<span class="pant-marca-eq eq${s}"></span>` })).join("");
      if (!online() && control.ia === null) return { titulo: `${E.titulo(tray.tp)} · ${E.iniTitulo}`, sub: E.iniSoloSub, html: opciones(false) };
      if (!tirada && !tiraConIA()) return { titulo: `${E.titulo(tray.tp)} · ${E.iniTitulo}`, sub: E.tirarSub, html: opcion("tirar", E.tirar) };
      const dados = !tirada ? "" : `<div class="pant-dados"><span class="eq0">${esc(TEAMNAME[0])} <b>${tirada.dados[0]}</b></span><span class="eq1">${esc(TEAMNAME[1])} <b>${tirada.dados[1]}</b></span></div>`;
      // Astucia lupina (Jefe de Manada de los Exploradores Lobo): una vez por batalla, repetir tu D6
      const astucia = !tirada || tirada.rueda ? "" : [0, 1].filter(s => mayControl({ team: s }) && !esDeLaIA(s) && puedeAstucia(OPS, s, (tray.astucia || [])[s]))
        .map(s => opcion("astucia" + s, esc(T.lobos.astuciaNombre), esc(T.lobos.astuciaDesc(bando(s), tirada.dados[s])))).join("")
        // Sentidos agudizados (equipo de los Mántifex): una vez por batalla, lo mismo
        + [0, 1].filter(s => mayControl({ team: s }) && !esDeLaIA(s) && puedeSentidos(s)).map(s => opcion("sentidos" + s, sprite("sentidosAgudizados", "3499872484") + esc(T.mantifex.sentidosNombre), esc(T.mantifex.sentidosDesc(bando(s), tirada.dados[s])))).join("")
        // Mandato de Reclamación (equipo de los Sucesores Recuperadores)
        + [0, 1].filter(s => mayControl({ team: s }) && !esDeLaIA(s) && puedeMandato(s)).map(s => opcion("mandato" + s, sprite("mandatoRE", "sucesores.recuperadores") + esc(T.equipo.nombre.mandatoRE), esc(T.sucesores.mandatoDesc(bando(s), tirada.dados[s])))).join("");
      if (tiraConIA()) return iniciativaConIA(astucia);
      if (tirada.decide === null) return { titulo: `${E.titulo(tray.tp)} · ${E.iniTitulo}`, sub: E.empate, html: dados + opcion("tirar", E.tirar) + astucia };
      const mio = mayControl({ team: tirada.decide });
      return { titulo: `${E.titulo(tray.tp)} · ${E.iniTitulo}`, sub: mio ? E.decide(esc(TEAMNAME[tirada.decide])) : E.esperaDecision(esc(TEAMNAME[tirada.decide])),
        html: dados + opciones(!mio) + astucia };
    }
    case "ardidesT": {   // ardides de tiroteo: se usan durante la fase de tiroteo
      const E = T.estrategia, lado = ladoTiroteo, mio = mayControl({ team: lado }) && !esDeLaIA(lado);
      // dos pestañas: los de tiroteo (se usan aquí) y los de estrategia de este punto de inflexión, para consultarlos
      const ver = pestanaAr === "estrategia" ? "estrategia" : "tiroteo", clave = ver === "tiroteo" ? "ardidesT" : "ardides";
      const t = teamOf(lado), lista = (t && ARDIDES[t.id] && ARDIDES[t.id][ver]) || [];
      const usados = (tray[clave] && tray[clave][lado]) || [];
      const cartas = lista.map(n => {
        const usado = usados.includes(n), [base, coste] = costesArdid(lado, n, clave);
        const motivo = ver === "tiroteo" && !usado ? motivoArdid(lado, n) ?? motivoArdidMX(lado, n) ?? motivoArdidLC(lado, n) ?? motivoArdidXV(lado, n) ?? motivoArdidRA(lado, n) ?? motivoArdidBA(lado, n) ?? motivoArdidEX(lado, n) ?? motivoArdidRE(lado, n) ?? motivoArdidDE(lado, n) ?? motivoArdidSK(lado, n) ?? motivoArdidPN(lado, n) : null;   // Aguijones Alados Véspid: cuándo se puede usar
        return { v: "ardidT:" + n, nombre: n, desc: T.ardidDescDe(n, t.id), base, coste, usado, puede: mio && !motivo && puedeUsarArdid(tray.cp, tray.ardidesT || [[], []], lado, n, coste), ...(motivo ? { ahoraNo: true, extra: `<p class="ar-nota">${esc(motivo)}</p>` } : {}) };
      });
      const otro = control.ia === null ? `<button id="pantotrobando">${E.verOtro(esc(TEAMNAME[1 - lado]))}</button>` : "";
      return { propio: pantallaArdides({ titulo: ver === "tiroteo" ? E.tiroteoTitulo : E.ardidesTitulo, equipo: `${(t && t.name) || TEAMNAME[lado]} · ${E.titulo(tray.tp)}`, comando: t && t.id, lado, pm: tray.cp[lado], cartas, elegida: cartaAr,
        pestanas: [["tiroteo", T.pantallaArdides.tabTiroteo], ["estrategia", T.pantallaArdides.tabEstrategia]], pestana: ver, soloVer: ver === "estrategia", sello: ver === "tiroteo" ? T.pantallaArdides.usado : T.pantallaArdides.activo,
        bloqueado: !mio, nota: ver === "tiroteo" ? T.pantallaArdides.notaTiroteo : T.pantallaArdides.notaEstrategia, botones: `<button id="pantmesa">${T.pantallaArdides.volver}</button>${otro}` }) };
    }
    case "ardidesA": case "ardidesB": {
      const E = T.estrategia, lado = ordenArdides[paso === "ardidesA" ? 0 : 1], mio = mayControl({ team: lado });
      const t = teamOf(lado), lista = (t && ARDIDES[t.id] && ARDIDES[t.id].estrategia) || [];
      const usados = (tray.ardides && tray.ardides[lado]) || [];
      // Tormenta elemental (Exploradores Lobo): gambito estratégico gratis, colocar o mover el marcador de Tormenta
      const gambito = (bandoLobos(lado) ? opcion("tormenta", sprite("tormenta", t.id) + esc(T.lobos.gambitoNombre), esc(T.lobos.gambitoDesc), { activa: !!(tray.tormentaPI && tray.tormentaPI[lado] === tray.tp), deshabilitada: !mio }) : "")
        // Sin parar (Lobo Fenrisiano): gambito, una vez por batalla, un movimiento libre
        + (fenrisianoSinParar(lado) ? opcion("sinparar", sprite("sinparar", t.id) + esc(T.lobos.sinPararNombre), esc(T.lobos.sinPararGambito), { deshabilitada: !mio }) : "")
        // Armadura de plata verdadera (Caballeros Grises): gambito, elegir el agente que la lleva
        + (bandoConPlata(lado) ? opcion("plata", sprite("plata", t.id) + esc(T.caballeros.plata.nombre), esc(T.caballeros.plata.desc), { activa: plataElegida(lado), deshabilitada: !mio }) : "")
        // ¡Al ataque! (Expoliagores Impíos): gambito del Cuernoférreo, Correr libre para un grupo de Expoliagores
        + (tieneAlAtaque(lado) ? opcion("fg:alataque", sprite("alataque", t.id) + esc(T.fellgor.alAtaqueNombre), esc(T.fellgor.alAtaqueDesc), { activa: alAtaqueUsado(lado), deshabilitada: !mio || !puedeAlAtaque(lado) }) : "")
        // Persecución obsesiva (Mandrágoras): gambito de la Fauces Fúnebres, marcar a un enemigo
        + (tienePersecucion(lado) ? opcion("md:persec", sprite("Persecución obsesiva", t.id) + esc(T.mandragoras.persecNombre), esc(T.mandragoras.persecDesc), { activa: persecElegida(lado), deshabilitada: !mio }) : "")
        // Mántifex: el siguiente marcador de Túnel y el Enlace sináptico del Primus
        + (tieneTunel(lado) ? opcion("mx:tunel", sprite("tunelMX", t.id) + esc(T.mantifex.gambitoNombre(tunelUsado(lado) ? Math.max(1, (siguienteTunel(lado) ?? 5) - 1) : siguienteTunel(lado))), esc(T.mantifex.gambitoDesc), { activa: tunelUsado(lado), deshabilitada: !mio || tunelUsado(lado) }) : "")
        + (tieneEnlace(lado) ? opcion("mx:enlace", sprite("Enlace sináptico", t.id) + esc(T.mantifex.enlaceNombre), esc(T.mantifex.enlaceDesc(tray.tp)), { activa: enlaceUsado(lado), deshabilitada: !mio || enlaceUsado(lado) }) : "")
        // Peña de Noblez: ¡Bazta d'azer el kateto! (Jefe Kazike), una ficha de Cabreado
        + (tieneBazta(lado) ? opcion("pn:bazta", sprite("¡Bazta d'azer el kateto!", t.id) + esc(T.noblez.bazta), esc(T.noblez.baztaDesc), { activa: baztaUsado(lado), deshabilitada: !mio || baztaUsado(lado) || !candidatosBazta(lado).length }) : "");
      const c = comandoPorId(t && t.id);
      const cartas = lista.map(n => {
        const usado = usados.includes(n), [base, coste] = costesArdid(lado, n, "ardides");
        const noRA = usado ? null : motivoEstrategiaRA(lado, n) ?? motivoEstrategiaDE(lado, n) ?? (n === ARDID_SK.marea && juegaSK(lado) ? motivoMarea(lado) : n === ARDID_SK.corred && juegaSK(lado) && !hayCorredores(lado) ? T.skaven.corredNadie : null);      // Barrido de reconocimiento (Rastreadores)
        const carta = { v: "ardid:" + n, nombre: n, desc: T.ardidDescDe(n, t.id), base, coste, usado, puede: mio && !noRA && puedeUsarArdid(tray.cp, tray.ardides || [[], []], lado, n, coste), ...(noRA ? { ahoraNo: true, extra: `<p class="ar-nota">${esc(noRA)}</p>` } : {}) };
        if (usado && n === ARDID.destino) {   // los dos dados: se lanzan con un botón y se ven en pantalla
          const d = dadosGuardados(lado);
          carta.extra = !d.length ? opcion("destino:tirar", T.destino.lanzar, T.destino.lanzarDesc, { deshabilitada: !mio })
            : `<div class="pant-dados"><span class="eq${lado}">${T.destino.titulo} <b>${d[0]}</b></span><span class="eq${lado}"><b>${d[1]}</b></span></div><p class="ar-nota">${d[0] + d[1] < 9 ? T.destino.bajoNota : T.destino.altoNota}</p>`;
        }
        if (usado && n === ARDID.flexibles && c && c.tacticas) {
          const prim = (tray.tacticas && tray.tacticas[lado] || [])[0], ahora = tacticasDeBando(lado)[1];
          carta.variantes = { titulo: T.tacticas.flexTitulo, lista: c.tacticas.filter(x => x.id !== prim).map(x => ({ v: "flex:" + x.id, id: x.id, nombre: x.nombre, activa: ahora === x.id })) };
        }
        // Doctrina de combate: una vez usado, se elige la doctrina
        if (usado && n === ARDID.doctrina) carta.variantes = { titulo: T.doctrinas.titulo, lista: DOCTRINAS.map(d => ({ v: "doc:" + d, id: d, nombre: T.doctrinas[d], activa: doctrina(lado) === d })) };
        if (usado && pideMarcador(lado, n)) carta.extra = `<p class="ar-nota">${esc(T.sucesores.marcadorEs(marcadorElegido(lado, n)))}</p>`;      // Sucesores Recuperadores
        if (usado && pideEco(lado, n)) carta.extra = `<p class="ar-nota">${esc(T.delirio.ecosEs(ecoElegido(lado)))}</p>`;      // Caballeros del Delirio
        if (usado && n === ARDID_LC.rencor && juegaLC(lado)) carta.extra = `<p class="ar-nota">${esc(T.legion.rencorQuedan(puntosRencor(lado)))}</p>`;
        return carta;
      });
      const ultimo = paso === "ardidesB";
      // El destino es mi arma ya elegido pero sin lanzar sus dos dados: no se sigue hasta lanzarlos
      const faltaLanzar = usados.includes(ARDID.destino) && !dadosGuardados(lado).length;
      const faltaMision = mio && faltanGambitos(lado);   // operaciones aprobadas: táctica, primaria (1.er PI) y gambitos de la misión
      const gambitos = notaPlan(lado) + gambitosMisionHTML(lado, mio, opcion) + gambitoNodosHTML(lado, mio) + gambito + gambitoLegionHTML(lado, mio) + gambitoXVHTML(lado, mio) + gambitoRAHTML(lado, mio) + gambitoBAHTML(lado, mio) + gambitoREHTML(lado, mio) + gambitoDEHTML(lado, mio);
      return { propio: pantallaArdides({ titulo: E.ardidesTitulo, equipo: mio ? `${(t && t.name) || TEAMNAME[lado]} · ${E.titulo(tray.tp)}` : E.esperaArdides(TEAMNAME[lado]), comando: t && t.id, lado, pm: tray.cp[lado], cartas, elegida: cartaAr,
        gambitos, pestana: pestanaAr || (faltaMision || (tieneTunel(lado) && !tunelUsado(lado)) || faltanMarcas(lado) > 0 || (juegaLC(lado) && tarotDe(lado) && !usados.length) || (!usados.length && ((tieneControlador(lado) && !controladorUsado(lado)) || (tieneInterferidores(lado) && !interferido(lado)) || (tienePresa(lado) && !presaDe(lado)) || (tieneOjo(lado) && !ojoDelPI(lado).length) || (juegaDE(lado) && !decretoDe(lado)) || (tieneTactico(lado) && !tacticoUsado(lado)) || (tieneArte(lado) && !arteDelPI(lado) && (arteLibre(lado, "montka") || arteLibre(lado, "kauyon"))))) ? "gambitos" : "ardides"), aviso: faltaMision, bloqueado: !mio,
        botones: mio ? `<button id="pantardidesok"${faltaLanzar || faltaMision ? " disabled" : ""}>${faltaLanzar ? T.destino.lanzaPrimero : faltaMision ? T.mision.faltanGambitos : ultimo || esDeLaIA(ordenArdides[1]) ? T.pantallaArdides.listo : E.siguiente(esc(TEAMNAME[ordenArdides[1]]))}</button>` : "" }) };
    }
    case "fin": {
      const r = resultadoFinal();
      return { propio: pantallaFin({ ...r, yo: ladoPropio(r.ganador), compartido: control.ia === null && !online(), pi: tray.tp, pv: tray.vp, ia: control.ia,
        equipos: [0, 1].map(s => ({ nombre: teamOf(0) && teamOf(1) && teamOf(0).id !== teamOf(1).id ? teamOf(s).name : bando(s), comando: (teamOf(s) || {}).id })), agentes: OPS.filter(o => o.deployed !== false),
        desglose: [0, 1].map(desglosePV), revancha: !online() && !!ultimaEleccion }) };
    }
    case "invitar": {
      const link = location.origin + location.pathname + location.search + "#room=" + net.code;
      return { titulo: I.invitarTitulo, sub: I.invitarSub, html:
        `<input class="pant-link" id="pantlink" readonly value="${esc(link)}" aria-label="${I.invitarTitulo}">` +
        `<button class="pant-op" id="pantcopiar"><span class="pant-op-t">${I.copiar}</span></button>`,
        principal: `<button class="pant-jugar" id="pantmesa">${I.irMesa}</button>` };
    }
  }
  return { titulo: "", sub: "", html: "" };
}

function render() {
  const el = pantalla();
  if (!el) return;
  if (flujo && PASOS_NUEVOS.test(paso)) return renderNuevo(el);
  el.classList.remove("inicio-nuevo");
  // armar el comando cuenta como el paso de su configuración, para los puntos de progreso
  const orden = flujo ? ORDEN_NUEVO : ORDEN;
  if (paso !== pasoAr) { dejarDeMirar(); pasoAr = paso; cartaAr = pestanaAr = null; }
  const c = contenido();
  if (c.propio) {   // pantalla con marcado propio (pantalla-ardides.js); al redibujar conserva lo desplazado de su parte interior
    const y = [".ar-det", ".ar-gambitos"].map(q => (el.querySelector(q) || {}).scrollTop || 0);
    el.innerHTML = c.propio;
    [".ar-det", ".ar-gambitos"].forEach((q, k) => { const x = el.querySelector(q); if (x) x.scrollTop = y[k]; });
    return;
  }
  const i = orden.indexOf(/^(elegir|faccion|tacticas|saurios|equipo|granadas)/.test(paso) ? "plantilla" + paso.slice(-1) : paso);
  const puntos = i < 0 ? "" : orden.map((_, k) => `<i class="${k < i ? "hecho" : k === i ? "ahora" : ""}"></i>`).join("");
  el.innerHTML = `<div class="pant" data-paso="${paso}">
    <div class="pant-cab">
      ${pila.length && !SIN_ATRAS.includes(paso) ? `<button class="pant-atras" id="pantatras" aria-label="${T.inicio.atras}">←</button>` : `<span class="pant-marca">Skirmish<b>Table</b></span>`}
      <div class="pant-puntos" aria-hidden="true">${puntos}</div>
    </div>
    <h2 class="pant-titulo">${c.titulo}</h2>
    ${c.sub ? `<p class="pant-sub">${c.sub}</p>` : ""}
    <div class="pant-opciones">${c.html}</div>
    ${c.principal ? `<div class="pant-pie">${c.principal}</div>` : ""}
  </div>`;
  el.scrollTop = 0;
}

function ir(siguiente) {
  pila.push(paso); paso = siguiente; render();
  if (siguiente === "tmodo" || siguiente === "tcampana") precargarFigura(facciones()[tfac[0].idx]);   // la siguiente parada es el menú de equipos
  // el mapa ya se sabe: se va calculando mientras se elige lo demás
  if (/^tfaccion/.test(siguiente)) adelantarMundo(MAPS[eleccion.mapa]);
  if (siguiente === "mision") adelantarMundo(MAPS[eleccion.mapa]);
  if (siguiente === "taprender") adelantarMundo(MAPS[(siguienteLeccion() || {}).mapa]);
}
function atras() {
  if (flujo && /^tformacion/.test(paso) && atrasFormacion(uiForm[+paso.slice(-1)])) return render();   // de Equipo o Reglas a la formación
  if (flujo && /^tfaccion/.test(paso) && tfac[+paso.slice(-1)].reglas) { tfac[+paso.slice(-1)].reglas = null; return render(); }
  if (pila.length) { paso = pila.pop(); render(); }
}
// Al elegir un comando: la pantalla de carga mientras llegan sus miniaturas, como mucho PACIENCIA_MINIS. «Entrar ya» la quita antes; lo que
// falte sigue llegando a la formación, como siempre. Si ya estaban en el navegador no aparece
const PACIENCIA_MINIS = 12000;
async function esperarMiniaturas(s) {
  const c = comandoPorId(eleccion.comando[s]), falta = () => cargaCuerpos(borrador[s]), espera = ms => new Promise(ok => setTimeout(ok, ms));
  if (!c || conexionLenta()) return;
  await espera(150);      // las guardadas llegan enseguida
  if (!falta().pendientes || !flujo || paso !== "tformacion" + s) return;
  abrirCarga({ titulo: T.carga.minis(falta().listas, falta().total), boton: { texto: T.carga.entrar, alTocar: cerrarCarga } });
  for (let t = performance.now(), f; cargando() && (f = falta()).pendientes && performance.now() - t < PACIENCIA_MINIS;) { avanceCarga(f.listas / f.total, T.carga.minis(f.listas, f.total)); await espera(120); }
  if (cargando()) await terminarCarga();
}
// En la formación, cuando ya llegaron las miniaturas, empieza a bajar de fondo lo de la partida (mapa y modelos)
alTerminarRetratos(() => { if (flujo && /^tformacion/.test(paso)) precargarPartida(); });

function elegir(v) {
  switch (paso) {
    case "modo": eleccion.modo = v; return ir("mapa");
    case "mapa": eleccion.mapa = v; return ir("comando0");
    case "comando0": case "comando1": {
      const s = +paso.slice(-1), c = comandoPorId(v);
      eleccion.comando[s] = v; eleccion.plantilla[s] = null; eleccion.config[s] = null;
      if (!c) return ir(s === 0 ? "comando1" : "despliegue");   // fichas simples: sin configuración
      if (s === 1 && eleccion.modo === "ia") {          // la computadora elige una de las de ejemplo
        const e = c.ejemplos[Math.floor(Math.random() * c.ejemplos.length)];
        eleccion.plantilla[1] = [...e.agentes]; eleccion.config[1] = e.nombre;
        return trasConfig(1);
      }
      return ir("plantilla" + s);
    }
    case "plantilla0": case "plantilla1": {
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]);
      if (v === "propia") { eleccion.plantilla[s] = eleccion.config[s] === T.inicio.propia ? eleccion.plantilla[s] : []; return ir("elegir" + s); }
      const e = c.ejemplos[+v.slice(3)];
      eleccion.plantilla[s] = [...e.agentes]; eleccion.config[s] = e.nombre;
      return trasConfig(s);
    }
    case "faccion0": case "faccion1": {
      const s = +paso.slice(-1), [, n, id] = v.split(":"), lista = porElegir(s);
      for (const y of mismos(s, lista[+n])) elegirOpcion(s, y, id);
      if (lista.every(y => elegido(s, y))) return trasFaccion(s);
      return render();
    }
    case "tacticas0": case "tacticas1": {      // primero la primaria, luego la secundaria
      const s = +paso.slice(-1), t = eleccion.tacticas[s], c = comandoPorId(eleccion.comando[s]), id = v.slice(2);
      if (!c.tacticas.some(x => x.id === id)) return;
      if (!t[0]) { t[0] = id; return render(); }
      if (id === t[0]) return;
      t[1] = id;
      return trasTacticas(s);
    }
    case "saurios0": case "saurios1": {        // primero el Asterismo, luego la Formación
      const s = +paso.slice(-1), p = eleccion.saurios[s];
      if (!p[0]) { if (v.startsWith("a:") && ASTERISMOS.includes(v.slice(2))) { p[0] = v.slice(2); return render(); } return; }
      if (!v.startsWith("f:") || !FORMACIONES.includes(v.slice(2))) return;
      p[1] = v.slice(2);
      return trasPlan(s);
    }
    case "equipo0": case "equipo1": {
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]);
      if (v.startsWith("eq:")) eleccion.equipo[s] = alternarEquipo(c, eleccion.equipo[s], v.slice(3), eleccion.plantilla[s]);
      return render();
    }
    case "granadas0": case "granadas1": {
      const s = +paso.slice(-1), m = /^(esp|exp):([012])$/.exec(v);
      if (m) eleccion.granadas[s][m[1]] = +m[2];
      return render();
    }
    case "elegir0": case "elegir1": {
      const s = +paso.slice(-1), c = comandoPorId(eleccion.comando[s]), lista = eleccion.plantilla[s] = eleccion.plantilla[s] || [];
      if (v.startsWith("add:") && puedeAnadir(c, lista, v.slice(4)).ok) lista.push(v.slice(4));
      else if (v.startsWith("rm:")) lista.splice(+v.slice(3), 1);
      else if (v.startsWith("ver:")) { abrirFicha(agenteDeMuestra(s, c.id, v.slice(4))); return; }
      return render();
    }
    case "despliegue": eleccion.despliegue = v; return ir(flujo ? "resumen" : "mision");
    case "mision": {
      const e = eleccion.mision || (eleccion.mision = { modo: "preliminar", sencillo: false });
      if (v.startsWith("tac:")) {   // la táctica de un bando, en secreto («Pásale el teléfono a…»)
        const s = +v.slice(4);
        return elegirTacticaSecreta(s, id => { e.tac = e.tac || [null, null]; e.tac[s] = id; }, eleccion.comando[s],
          { pasar: eleccion.modo !== "ia", nombre: nombreComando(eleccion.comando[s]) }).then(() => render());
      }
      if (v === "sencillo") e.sencillo = !e.sencillo; else if (v === "preliminar" || v === "aprobadas") e.modo = v;
      return render();
    }
    case "iniciativa":
      if (tiraConIA() && v !== "tirar" && (!tirada || tirada.rueda || (v.startsWith("ini") && (tirada.decide === null || (esDeLaIA(tirada.decide) && v !== "ini" + tirada.decide))))) return;
      if (v === "tirar") {
        if (tiraConIA() && tirada && (tirada.rueda || tirada.decide !== null)) return;      // un doble toque no vuelve a tirar
        tirada = { dados: [tirarD6(), tirarD6()] };
        tirada.decide = quienDecide(tirada.dados, tray.ini);
        logLine(T.estrategia.logDados(TEAMNAME[0], tirada.dados[0], TEAMNAME[1], tirada.dados[1]));
        return tiraConIA() ? rodarIniciativa() : render();
      }
      if (v.startsWith("astucia") && tirada) {   // Astucia lupina: repite el D6 de ese bando (una vez por batalla)
        const s = +v.slice(7);
        if (!mayControl({ team: s }) || !puedeAstucia(OPS, s, (tray.astucia || [])[s])) return;
        const antes = tirada.dados[s];
        tirada.dados[s] = tirarD6(); tirada.decide = quienDecide(tirada.dados, tray.ini);
        tray.astucia = tray.astucia || [false, false]; tray.astucia[s] = true;
        logLine(T.lobos.logAstucia(TEAMNAME[s], antes, tirada.dados[s]));
        return render();
      }
      if (v.startsWith("mandato") && tirada) {
        const s = +v.slice(7);
        return mayControl({ team: s }) && puedeMandato(s) ? repetirMandato(s) : undefined;
      }
      if (v.startsWith("sentidos") && tirada) {
        const s = +v.slice(8);
        if (!mayControl({ team: s }) || !puedeSentidos(s)) return;
        const antes = tirada.dados[s];
        tirada.dados[s] = tirarD6(); tirada.decide = quienDecide(tirada.dados, tray.ini); gastarSentidos(s);
        logLine(T.mantifex.logSentidos(TEAMNAME[s], antes, tirada.dados[s]));
        return render();
      }
      return fijarIniciativa(+v.slice(3));
    case "ardidesA": case "ardidesB":
      if (v === "lc:manif") {           // Legión de los Condenados: colocar los marcadores de Manifestación en el mapa
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado }) || !faltanMarcas(lado)) return;
        cerrar();
        return pedirManifestacion(lado).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "ra:montka" || v === "ra:kauyon") {      // Rastreadores: Arte de la guerra
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (mayControl({ team: lado })) elegirArte(lado, v.slice(3));
        return render();
      }
      if (v === "ba:presa" || v.startsWith("ba:orden:")) {      // Bandaestirpe Acechante: presa marcada y Acechante
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        if (v !== "ba:presa") { cambiarOrdenPI(lado, v.slice(9)); return render(); }
        cerrar();
        return elegirPresa(lado).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "re:ojo" || v === "re:tactico") {               // Sucesores Recuperadores: con la mesa a la vista
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        cerrar();
        return (v === "re:ojo" ? elegirOjo(lado) : elegirTactico(lado)).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "de:decreto") {             // Caballeros del Delirio: El Decreto del Rey, tocando el mapa
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        cerrar();
        return pedirDecreto(lado).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "xv:dron" || v === "xv:interf") {   // Exoarmaduras XV26 Sigilo: con la mesa a la vista
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        cerrar();
        return (v === "xv:dron" ? controlador(lado) : interferidores(lado)).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "mx:tunel" || v === "mx:enlace") {   // Mántifex: gambitos del Túnel y del Primus
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        if (v === "mx:enlace") { snapshot(); enlaceSinaptico(lado); renderAll(); return render(); }
        cerrar();
        return pedirTunel(lado).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "pn:bazta") {               // Peña de Noblez: ¡Bazta d'azer el kateto!, con la mesa a la vista
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        cerrar();
        return bazta(lado).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v.startsWith("ardid:")) return alternarArdid(ordenArdides[paso === "ardidesA" ? 0 : 1], v.slice(6));
      if (v === "plata") {              // Armadura de plata verdadera: elegir el agente
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        snapshot(); cerrar();                 // con la mesa a la vista: la tarjeta quedaba debajo de esta pantalla
        return elegirPlata(lado, TEAMNAME[lado]).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "tormenta") {           // Tormenta elemental: se coloca con un toque en el mapa y se vuelve a esta pantalla
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        cerrar();
        return pedirTormenta(lado, () => { tray.tormentaPI = tray.tormentaPI || [null, null]; tray.tormentaPI[lado] = tray.tp; const el = pantalla(); if (el) el.hidden = false; render(); }, null, () => { const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "sinparar") {           // Sin parar (Lobo Fenrisiano): elegir la acción y arrastrarlo en el mapa
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        cerrar();
        return pedirSinParar(lado, () => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "destino:tirar") return lanzarDestino(ordenArdides[paso === "ardidesA" ? 0 : 1]);
      if (v === "fg:alataque") {            // ¡Al ataque! (Expoliagores Impíos): Correr libres, arrastrando en el mapa
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado }) || !puedeAlAtaque(lado)) return;
        snapshot(); cerrar();
        const antes = huellaMesa();
        return alAtaque(lado).then(() => { if (huellaMesa() === antes && tray.alAtaque) tray.alAtaque[lado] = null; renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "md:persec") {              // Persecución obsesiva (Mandrágoras): elegir al enemigo
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        snapshot(); cerrar();                 // con la mesa a la vista: la tarjeta y los enemigos
        return elegirPersecucion(lado, TEAMNAME[lado]).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "cc:escabullirse") {        // Escabullirse incesantemente: un Combatiente vuelve a su zona de descenso
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        snapshot(); cerrar();
        return escabullirse(lado).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v === "nodos:gambito") {          // Nodos de obeliscos (Círculo Canóptico): se colocan o mueven tocando el mapa
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        snapshot(); cerrar();
        return gambitoNodos(lado).then(() => { renderAll(); const el = pantalla(); if (el) el.hidden = false; render(); });
      }
      if (v.startsWith("mis:")) {           // gambitos de la misión (operaciones aprobadas), en secreto
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        return usarGambitoMision(lado, v).then(() => { renderAll(); render(); });
      }
      if (v.startsWith("flex:")) {          // Tácticas flexibles: la nueva secundaria
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        snapshot(); elegirFlexible(lado, v.slice(5));
        logLine(T.tacticas.logFlex(TEAMNAME[lado], v.slice(5)));
        renderAll(); return render();
      }
      if (v.startsWith("doc:")) {
        const lado = ordenArdides[paso === "ardidesA" ? 0 : 1];
        if (!mayControl({ team: lado })) return;
        snapshot(); elegirDoctrina(lado, v.slice(4));
        if (guerraDoctrinas(lado, v.slice(4))) logLine(T.doctrinas.guerra(TEAMNAME[lado]));
        logLine(T.doctrinas.log(TEAMNAME[lado], T.doctrinas[v.slice(4)].split(":")[0].toLowerCase()));
        renderAll(); return render();
      }
      break;
    case "ardidesT":
      if (v.startsWith("ardidT:")) return alternarArdid(ladoTiroteo, v.slice(7), "ardidesT");
  }
}

/* ---------- fase de estrategia (cada punto de inflexión) ---------- */
export function abrirFaseEstrategia() {
  const el = pantalla();
  if (!el) return;
  tirada = null;
  if (tray.tp === 1 && !online()) tray.ini = null;      // batalla nueva: en el primer empate se vuelve a tirar
  tray.ardides = [[], []];
  tray.doctrina = [null, null]; tray.flex = [null, null]; tray.guerraPI = [null, null];
  paso = "iniciativa"; pila.length = 0;
  el.hidden = false;
  if (tray.pve && tray.tp === 1) return fijarIniciativa(0);      // la campaña: en el primero, empiezas tú
  render();
}
// Quien decide elige quién tiene la iniciativa: se reparten los PM del punto de inflexión.
function fijarIniciativa(s) {
  snapshot();
  tray.ini = s;
  const g = pmDelPI(tray.tp, s);
  tray.cp[0] += g[0]; tray.cp[1] += g[1];
  idoloAncestrales(0); idoloAncestrales(1);   // Ídolo de los Ancestrales (Saurios de Lustria)
  darSherpa(0); darSherpa(1);                 // Buenos suministros (Sherpa de los Sucesores Recuperadores)
  for (const [b, n] of prepararClarividencia()) logLine(T.nemesis.logClarividencia(TEAMNAME[b], n));   // Clarividencia (Visionario de la Garra Némesis)
  ppcAlEmpezarPI(b => TEAMNAME[b], logLine, b => mayControl({ team: b }) && !esDeLaIA(b), () => { renderAll(); render(); });   // Psíquico Colectivo (Caballeros Grises)
  for (const m of faltaTunel0()) tunelSolo(m);   // Mántifex: el marcador 0, si nadie lo colocó (en línea)
  for (const l of [s, 1 - s]) tirarBaliza(l);     // Baliza del Faro Celeste (Exoarmaduras XV26 Sigilo)
  for (const l of [s, 1 - s]) tirarTarot(l);      // Lector del Tarot imperial (Legión de los Condenados)
  comunionAlEmpezarPI();             // puntos de Comunión (Aguijones Alados Véspid)
  logLine(T.estrategia.logIni(TEAMNAME[s], g[0], g[1], TEAMNAME[0], TEAMNAME[1]));
  ordenArdides = [s, 1 - s];
  if (tray.pve) tray.cp[1] = 0;
  if (tray.tp === 1 && !tray.pve) revelarCritica(s);   // la operación crítica: 1D3 de quien tiene la iniciativa (o carta del mazo 2025)
  if (control.ia !== null && !tray.pve) gambitosIA(control.ia);   // la computadora: su primaria y los gambitos de su misión
  renderAll();
  irArdides("ardidesA");
}
// la pantalla de ardides de un bando; la IA no usa ardides todavía: se salta la suya
function irArdides(p) {
  const lado = ordenArdides[p === "ardidesA" ? 0 : 1];
  if (esDeLaIA(lado)) return p === "ardidesA" ? irArdides("ardidesB") : aTiroteo();
  ir(p);
}
// Usar un ardid (−1 PM) o devolverlo si fue sin querer (+1 PM).
// clave: "ardides" (de estrategia) o "ardidesT" (de tiroteo), los usados en este punto de inflexión
// Lo que cuesta un ardid: [normal, ahora] (ahora 0 si lo paga Líder heroico del Capitán de los Ángeles de la Muerte)
function costesArdid(lado, n, clave) {
  const base = clave === "ardides" ? costeVespid(lado, n, costeEstrategia(lado, n, COSTE_ARDID)) : n === ARDID_C.animar ? costeAnimar(lado) : COSTE_ARDID;
  return [base, costeHeroico(lado, n, base, clave === "ardidesT")];
}
// dónde está todo en la mesa: para saber si algo se movió o se colocó
const huellaMesa = () => OPS.map(o => `${o.x},${o.y},${o.z}`).join(";") + JSON.stringify((tray.marcadores || []).map(m => [m.tipo, m.x, m.y]));
function alternarArdid(lado, n, clave = "ardides") {
  if (!mayControl({ team: lado })) return;
  tray[clave] = tray[clave] || [[], []];
  const usados = tray[clave][lado];
  if (clave === "ardidesT") {        // Aguijones Alados Véspid: Ocelos y Vuelo raudo, sobre el agente elegido; los otros dos salen en su ventana
    const motivo = motivoArdid(lado, n);
    if (motivo) return;               // la carta ya dice por qué
    if (motivo === "") { ardidDesdePantalla(n); cerrar(); renderAll(); return; }
    const motivoMX = motivoArdidMX(lado, n);   // Mántifex: Evasión serpenteante; los otros tres salen en su ventana
    if (motivoMX) return;
    if (motivoMX === "") { ardidDesdePantallaMX(); cerrar(); renderAll(); return; }
    const motivoLC = motivoArdidLC(lado, n);   // Legión de los Condenados: Formas espectrales; los otros tres salen en su ventana
    if (motivoLC) return;
    if (motivoLC === "") { cerrar(); ardidDesdePantallaLC(); renderAll(); return; }
    const motivoXV = motivoArdidXV(lado, n);   // Exoarmaduras XV26 Sigilo: Propulsores al máximo; los otros tres salen en su ventana
    if (motivoXV) return;
    if (motivoXV === "") { cerrar(); ardidDesdePantallaXV(); renderAll(); return; }
    if (motivoArdidEX(lado, n)) return;        // Señores Dragoneros: salen como botones, viendo los dados o a media carrera
    if (motivoArdidBA(lado, n)) return;        // Bandaestirpe Acechante: salen en su ventana o en la barra
    if (motivoArdidSK(lado, n)) return;        // Marea Skaven: lo mismo
    if (motivoArdidRE(lado, n)) return;        // Sucesores Recuperadores: lo mismo
    if (motivoArdidDE(lado, n)) return;        // Caballeros del Delirio: salen en su ventana o en la barra
    if (motivoArdidRA(lado, n)) return;        // Rastreadores: los cuatro salen en su ventana
    if (motivoArdidPN(lado, n)) return;        // Peña de Noblez: los cuatro salen en su ventana
  } else if (!usados.includes(n) && (motivoEstrategiaRA(lado, n) || motivoEstrategiaDE(lado, n))) return;      // Barrido de reconocimiento: la carta ya dice por qué
  if (clave === "ardides" && usados.includes(n) && n === ARDID_RA.barrido && juegaRA(lado)) { hint(T.rastreadores.barridoYa); logLine(T.rastreadores.barridoYa, false, true); return; }
  if (n === ARDID_DE.marcha && clave === "ardides" && usados.includes(n)) { hint(T.delirio.marchaYa); logLine(T.delirio.marchaYa, false, true); return; }      // Marcha del Festín: ya corrieron
  if (clave === "ardides" && usados.includes(n) && juegaSK(lado) && sinDevolucion(lado, n)) { hint(T.skaven.yaNo); logLine(T.skaven.yaNo, false, true); return; }
  if (n === ARDID_PN.lio && usados.includes(n) && lioHecho(lado)) { hint(T.noblez.lioYa); logLine(T.noblez.lioYa, false, true); return; }
  snapshot();
  const [base, coste] = costesArdid(lado, n, clave);
  if (usados.includes(n)) {
    usados.splice(usados.indexOf(n), 1); tray.cp[lado] += (tray.costeArdid && tray.costeArdid[lado + n]) ?? COSTE_ARDID;
    devolverHeroico(lado, n);
    if (n === ARDID_XV.emboscada) quitarEmboscada(lado);
    if (pideMarcador(lado, n)) fijarMarcador(lado, n, null);
    if (pideEco(lado, n)) fijarEco(lado, null);
    if (n === ARDID_P.nube) quitarNube(lado);
    if (n === ARDID_P.nurgletes) quitarNurgletes(lado);
    if (n === ARDID.doctrina) { guerraDoctrinas(lado, null); elegirDoctrina(lado, null); }
    if (n === ARDID.flexibles) elegirFlexible(lado, null);
    logLine(T.estrategia.logDevuelto(TEAMNAME[lado], n));
    if (n === ARDID.destino) quitarDestino(lado);
  } else if (n === ARDID_C.respuesta && clave === "ardidesT" && !(bandoEnTurno() === lado && (!enActivacion() || esCC(enActivacion())))) {
    hint(T.canoptico.respuestaCuando); return;
  } else if (n === ARDID_C.animar && clave === "ardidesT" && bandoEnTurno() !== lado) {
    hint(T.canoptico.animarTurno); return;
  } else if (puedeUsarArdid(tray.cp, tray[clave], lado, n, coste)) {
    if (n === ARDID_P.nurgletes && !objetivosNurgletes(lado).length) { hint(T.plaga.sinNurgletes); return; }
    if (n === 'Horror reptante' && tray.tp <= 1) { hint(T.mandragoras.horrorPrimero); return; }   // Mandrágoras: no en el primer punto de inflexión
    if (n === ARDID_MX.sibilina && clave === "ardides" && juegaMX(lado) && !haySibilina(lado)) { hint(T.mantifex.sibilinaNadie); logLine(T.mantifex.sibilinaNadie, false, true); return; }
    if (n === ARDID_LC.apariciones && juegaLC(lado) && !haySanables(lado)) { hint(T.legion.sanaNadie); logLine(T.legion.sanaNadie, false, true); return; }
    if (n === ARDID_PN.lio && !opcionesLio(lado).length) { hint(T.noblez.lioNadie); logLine(T.noblez.lioNadie, false, true); return; }
    if (n === ARDID_K.ssshhhh && tray.tp <= 1) { hint(T.kommandos.ssshhhhPrimero); return; }   // no en el primer punto de inflexión
    usados.push(n); tray.cp[lado] -= coste;
    if (coste < base) usarHeroico(lado, n);   // Líder heroico (Capitán)
    tray.costeArdid = { ...(tray.costeArdid || {}), [lado + n]: coste };
    // volver atrás en el mapa sin haber movido ni colocado nada devuelve los PM
    const abre = () => { const el = pantalla(); if (el) el.hidden = false; }, antes = huellaMesa(), devolver = () => alternarArdid(lado, n, clave), oDevolver = () => { abre(); if (huellaMesa() === antes) devolver(); else render(); };
    if (n === ARDID_C.respuesta && clave === "ardidesT") { cerrar(); respuestaNodal(lado).then(ok => { if (!ok) devolver(); renderAll(); }); }
    if (n === ARDID_C.animar) {   // Animar nodos de obeliscos: en lugar de activar, mover los nodos; luego activa el rival
      if (coste === 0) gastarAnimar(lado);
      cerrar();
      animarNodos(lado).then(() => {
        if (huellaMesa() === antes) {   // no movió ningún nodo: no gasta nada ni pierde el turno
          if (coste === 0 && tray.nodosDespiertos) tray.nodosDespiertos[lado] += 1;
          devolver(); renderAll(); return;
        }
        if (coste === 0) tray.ardidesT[lado] = tray.ardidesT[lado].filter(x => x !== n);   // Nodos despiertos: se puede volver a usar
        pasarTurno(lado); renderAll(); hint(pistaDeTurno() || T.ayuda.inicio); control.alTerminarActivacion();
      });
    }
    if (clave === "ardides" && pideMarcador(lado, n)) { cerrar(); elegirMarcadorRE(lado, n).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // Sucesores Recuperadores
    if (pideEco(lado, n)) { cerrar(); elegirEco(lado).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // Caballeros del Delirio
    if (n === ARDID_DE.marcha) { cerrar(); marcha(lado).then(k => { abre(); if (k) { renderAll(); render(); } else { tray.ardides[lado] = tray.ardides[lado].filter(x => x !== n); tray.cp[lado] += coste; logLine(T.estrategia.logDevuelto(TEAMNAME[lado], n)); renderAll(); render(); } }); }
    if ((n === ARDID_SK.corred || n === ARDID_SK.marea) && juegaSK(lado)) { cerrar(); (n === ARDID_SK.corred ? corred(lado) : marea(lado)).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // Marea Skaven
    if (n === ARDID_XV.emboscada) { cerrar(); pedirEmboscada(lado).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // Exoarmaduras XV26 Sigilo
    if (n === ARDID_P.nube) { cerrar(); pedirNube(lado, () => { abre(); render(); }, () => { abre(); devolver(); }); }
    if (n === ARDID_GN.oscuridad) { cerrar(); pedirOscuridad(lado, oDevolver); }
    if (n === ARDID_MX.sibilina && clave === "ardides" && juegaMX(lado)) { cerrar(); sibilina(lado).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // Mántifex
    if (n === ARDID_RA.barrido && juegaRA(lado)) { cerrar(); barrido(lado).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolverBarrido(lado, coste); }); }   // Rastreadores
    if (n === ARDID_PN.lio) { cerrar(); alLio(lado).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // Peña de Noblez
    if (n === ARDID_K.ssshhhh) { cerrar(); pedirSsshhhh(lado, oDevolver); }
    if (n === ARDID_LC.apariciones) { cerrar(); aparicionesInmortales(lado).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // Legión de los Condenados
    if (n === ARDID_P.nurgletes) { cerrar(); usarNurgletes(lado).then(ok => { abre(); if (ok) { renderAll(); render(); } else devolver(); }); }   // con la mesa a la vista: la tarjeta quedaba debajo de esta pantalla
    if (n === ARDID.doctrina) { elegirDoctrina(lado, "devastadora"); if (guerraDoctrinas(lado, "devastadora")) logLine(T.doctrinas.guerra(TEAMNAME[lado])); }
    logLine(T.estrategia.logArdid(TEAMNAME[lado], n));
    // El destino es mi arma: los dos dados se lanzan después, con su botón (destino:tirar)
  }
  renderAll();
  render();
}
// Nadie corrió con el Barrido de reconocimiento: se devuelve lo que costó
function devolverBarrido(lado, coste) {
  tray.ardides[lado] = tray.ardides[lado].filter(x => x !== ARDID_RA.barrido); tray.cp[lado] += coste;
  logLine(T.estrategia.logDevuelto(TEAMNAME[lado], ARDID_RA.barrido));
  renderAll(); render();
}
// Lanza los 2D6 de El destino es mi arma y los guarda para el tiroteo (se ven en la pantalla y en la caja de dados)
function lanzarDestino(lado) {
  if (!mayControl({ team: lado }) || dadosGuardados(lado).length) return;
  snapshot();
  const [x, y] = guardarDestino(lado, d6);
  showRoll([x, y], 0, lado, T.destino.titulo);
  logLine(T.destino.guarda(TEAMNAME[lado], x, y, x + y < 9));
  renderAll();
  render();
}
// Ardides de tiroteo: la pantalla del bando que juega (contra la computadora, siempre el tuyo)
let ladoTiroteo = 0;
export function abrirArdidesTiroteo() {
  const el = pantalla();
  if (!el) return;
  const enTurno = bandoEnTurno();
  ladoTiroteo = control.ia !== null ? 1 - control.ia : enTurno !== null ? enTurno : 0;
  paso = "ardidesT"; pila.length = 0;
  el.hidden = false;
  render();
}
async function aTiroteo() {
  cerrar();
  for (const s of [0, 1]) if (faltanNodos(s)) colocarNodosSolos(s);
  for (const s of [0, 1]) if (esDeLaIA(s)) { escabullirseSolo(s); estrategiaIA(s); estrategiaVespidIA(s); estrategiaMDIA(s, TEAMNAME[s]); estrategiaMXIA(s); estrategiaLCIA(s); estrategiaEXIA(s); await estrategiaXVIA(s); await estrategiaRAIA(s); await estrategiaBAIA(s); await estrategiaDEIA(s); await estrategiaREIA(s); await estrategiaSKIA(s); await estrategiaPNIA(s); }   // la computadora: Escabullirse, nodos y ardides de estrategia   // Escabullirse incesantemente de la computadora   // Nodos de obeliscos que nadie colocó (o de la computadora)
  await ventanaInicioPI({ esDeLaIA, mayControl: s => mayControl({ team: s }) });   // Escudriñar las estrellas y Tambores de guerra (Saurios)
  renderAll();
  logLine(T.estrategia.logTiroteo(TEAMNAME[tray.ini]));
  hint(T.estrategia.tiroteo(TEAMNAME[tray.ini]));
  if (!online()) { for (const s of [tray.ini, 1 - tray.ini]) await ventanaArdides("inicioTiroteo", { bando: s }); renderAll(); }      // Una causa valiosa (Rastreadores)
  control.alEmpezarTiroteo();        // si la IA tiene la iniciativa, empieza ella (ia.js)
}

// Lo que la partida va a bajar (mapa elegido y miniaturas de los agentes elegidos), de fondo y a la caché del navegador.
// Empieza en la formación, cuando ya llegaron sus retratos; al empezar se completa con lo del rival.
// Primero las miniaturas de los dos comandos y después la escenografía del mapa.
export function precargarPartida() {
  for (const s of [0, 1]) {
    const b = borrador[s], c = comandoPorId(b ? b.comando : eleccion.comando[s]), agentes = b ? b.agentes : eleccion.plantilla[s];
    if (!c || !agentes) continue;
    for (const k of new Set(agentes)) { const mo = modeloDeAgente(c.id, k); if (mo) precargar(urlsDeModelo(mo)); }
  }
  const m = MAPS[eleccion.mapa];
  if (m) { precargarMapa(m); adelantarMundo(m); }
}
// "¡A jugar!": la partida no espera al 3D (docs/PLAN-2.0.md, 1.2). Lo que falte se sigue bajando de fondo y la mesa 3D se
// deja procesada y guardada (primero las miniaturas, luego la escenografía); mientras, las fichas usan battlekit o la letra.
// La mesa se monta por partes y con un telón (montaje.js): hasta que el mundo está calculado no cambia nada y se puede cancelar.
// -> true si empezó
async function empezar({ cancelado, antes = null } = {}) {
  if (flujo) precargarPartida();
  const ok = await montarMesa(eleccion.mapa, hecho => { if (antes) antes(); empezarYa(hecho); }, { cancelado });
  if (ok && window.THREE) setTimeout(prepararMesaDeFondo, 1500);
  return ok;
}
// Arma la partida con lo elegido y cierra las pantallas (en línea: antes, la de invitar).
function empezarYa(hecho) {
  finMostrado = false; sinAgentesAvisado = false;
  pausarRetratos2D(false); aplazarPintado(renderOps);   // ya se pueden bajar las cartas y fichas del panel de operaciones
  ultimaEleccion = JSON.parse(JSON.stringify(eleccion)); partidaIniciada = true;   // para Reiniciar y para guardar
  pantallaPendiente = null; partidaHooks.nueva();
  if (flujo && eleccion.modo !== "pve") guardarUltima(ultimaEleccion);   // lo que repetirá «Jugar» en la pantalla de inicio
  tray.pve = null;
  control.ia = eleccion.modo === "ia" || eleccion.modo === "pve" ? 1 : null;   // contra la computadora: la IA lleva el comando rival
  setOption("despliegue", eleccion.despliegue);
  for (const s of [0, 1]) setTeam(s, eleccion.comando[s] || null, (eleccion.color || [])[s]);
  // los agentes de cada bando: el comando de prueba con sus fichas reales (o fichas simples)
  // con sus elecciones de facción (5.º dato de cada agente)
  tray.tacticas = [0, 1].map(s => eleccion.tacticas[s][0] && eleccion.tacticas[s][1] ? [...eleccion.tacticas[s]] : null);
  tray.flex = [null, null]; tray.guerra = [[], []]; tray.guerraPI = [null, null]; tray.heroicoTP = [null, null]; tray.heroicoArdid = [null, null]; tray.astucia = [false, false];
  iniciarPlan(tray, [0, 1].map(s => eleccion.comando[s] === COMANDO_SAURIOS && (eleccion.saurios || [])[s] ? { asterismo: eleccion.saurios[s][0], formacion: eleccion.saurios[s][1] } : null));   // Gran Plan de los Saurios
  tray.equipoFaccion = [0, 1].map(s => separar(comandoPorId(eleccion.comando[s]), eleccion.equipo[s] || []).faccion);
  tray.equipoUniversal = [0, 1].map(s => separar(comandoPorId(eleccion.comando[s]), eleccion.equipo[s] || []).universal);
  rosterInit([0, 1].flatMap(s => plantillaDefs(s, eleccion.comando[s], eleccion.plantilla[s])
    .map((d, i) => eleccion.faccion[s][i] ? [...d, eleccion.faccion[s][i]] : d)));
  const aPasos = eleccion.despliegue === "auto" && eleccion.modo !== "linea";
  loadMap(eleccion.mapa, { desplegar: !aPasos, hecho });
  tray.cosecha = [0, 0]; tray.persec = [null, null]; tray.persecAct = null;   // Mandrágoras: Cosecha de almas y Persecución obsesiva
  for (const k of ['pasoSombrio', 'glifoTP', 'gemaTP', 'dardosTP', 'cepoSombraTP', 'esconderseTP', 'horrorCallado']) tray[k] = [null, null];
  repartirDardos(OPS, tray.equipoFaccion);        // y sus Dardos de hueso
  repartirEquipoOrkos(OPS, tray.equipoFaccion);   // Orkomandos: Rebanadoraz, Dinamita, Arpón y Culata plegable
  prepararMX(); tray.tunelTP = [null, null];      // Mántifex
  prepararLC();                                   // Legión de los Condenados
  tray.comunion = null; tray.convergencia = [null, null];   // Aguijones Alados Véspid: los puntos salen en la fase de estrategia
  lanzarRunasInicio(TEAMNAME);                    // Exploradores Lobo: Lanzar las runas (3D6 antes de la batalla)
  prepararNodosDespiertos(() => 1 + Math.floor(Math.random() * 3));   // Círculo Canóptico: 1D3 usos de Animar nodos sin coste
  repartirGranadas(OPS, tray.equipoUniversal, eleccion.granadas, tray.equipoFaccion);
  prepararXV(esGranadaArma);                      // Exoarmaduras XV26 Sigilo: los drones, sin granadas
  prepararRA(esGranadaArma);                      // Rastreadores: los drones, sin granadas; fichas y usos a cero
  prepararBA(esGranadaArma);                      // Bandaestirpe Acechante: los mastines, sin granadas; presa y usos a cero
  prepararEX(esGranadaArma);                      // Señores Dragoneros: las Dracolitas, sin granadas; movimiento, PA y usos a cero
  tray.estiloIA = null;                           // la computadora sortea su estilo en cada batalla (src/ai/estilo.js)
  prepararDE();                                   // Caballeros del Delirio: Decreto, Ecos y equipo a cero
  prepararSK();                                   // Marea Skaven: usos a cero
  prepararRE();                                   // Sucesores Recuperadores: cuchillos de plasma; fichas y usos a cero
  prepararPN();                                   // Peña de Noblez: el Jefe Garra, sin granadas; fichas y usos a cero
  for (const s of [0, 1]) {   // el arma de cada agente, si la formación cambió la primera (índice del agente -> clave de arma)
    const c = comandoPorId(eleccion.comando[s]), ops = OPS.filter(o => o.team === s);
    if (c) for (const [i, w] of Object.entries((eleccion.armas || [])[s] || {})) if (ops[i] && c.armas[w]) ops[i].weapon = `${c.prefijo}.${w}`;
  }   // tras cargar el mapa (rehace los agentes): granadas del equipo universal (src/game/granadas.js)
  const em = eleccion.mision || {}, tacs = [0, 1].map(s => (em.tac || [])[s] || (control.ia === s ? tacticaIA(s, eleccion.comando[s]) : null));
  reiniciarPuntos(em.modo, em.sencillo, tacs);   // hoja de PV en blanco y la misión elegida
  repartirBalizas(misionActual());               // la baliza del Faro Celeste (XV26 Sigilo)
  // cada agente con el modelo 3D que le corresponde
  for (const s of [0, 1]) {
    const picks = modelosPara(OPS.filter(o => o.team === s), teamOf(s));
    for (const [id, i] of Object.entries(picks)) setPick(s, id, i);
  }
  if (eleccion.modo === "pve") { prepararPVE(eleccion.pve); }
  aplazarPintado(renderMinis);
  cerrarHoja();
  if (tray.pve) { cerrar(); renderAll(); abrirMision(eleccion.comando[0]); return; }
  if (eleccion.modo === "linea" && !online()) { hostGame(); ir("invitar"); return; }
  const conTunel = () => { for (const s of faltaTunel0()) tunelSolo(s); };      // automático: también el marcador de Túnel 0 de los Mántifex
  if (aPasos && despliegueActivo()) { cerrar(); desplegarTodo(() => { conTunel(); abrirFaseEstrategia(); }); return; }
  if (eleccion.despliegue === "auto") conTunel();
  if (!despliegueActivo()) { if (faltaTunel0().length) { cerrar(); colocarTunel0().then(abrirFaseEstrategia); } else abrirFaseEstrategia(); }   // automático o al azar: ya están en la mesa, empieza el PI 1
  else cerrar();
}

finalHooks.repetir = () => reiniciarPartida(repetirSinCine); finalHooks.menu = () => abrirInicio(); finalHooks.campana = () => { abrirInicio(); ir("tcampana"); }; finalHooks.mision = n => { const k = facciones().indexOf(eleccion.comando[0]); abrirInicio(); ir("tcampana"); if (k >= 0) tfac[0].idx = k; aMision(n); };      // con el mismo comando a la vista
const eleccionVacia = () => ({ modo: null, pve: null, mapa: null, comando: [null, null], plantilla: [null, null], config: [null, null], faccion: [{}, {}], tacticas: [[null, null], [null, null]], saurios: [[null, null], [null, null]], equipo: [[], []], granadas: [{ ...REPARTO_INICIAL }, { ...REPARTO_INICIAL }], armas: [{}, {}], despliegue: null, mision: { modo: "preliminar", sencillo: false } });
// La partida de «Jugar» la primera vez: contra la computadora, con un equipo recomendado de cada comando (src/data/teams)
function eleccionRecomendada() {
  const e = { ...eleccionVacia(), modo: "ia", despliegue: "turnos" };
  [FM.borradorInicial(RAPIDA.tuyo), FM.recomendadoAlAzar(RAPIDA.rival)].forEach((b, s) => FM.aplicarAEleccion(b, e, s, b.nombre));
  return e;
}
// El mapa de la próxima «Partida rápida» se sortea con la portada a la vista y se va calculando de fondo (montaje.js)
let sorteoRapida = null;
async function adelantarRapida() {
  sorteoRapida = null;
  await reposo();
  prepararCarga();
  if (paso !== "tportada" || pantalla().hidden || montando()) return;
  const pref = prefRecordada();
  sorteoRapida = { mapa: sortearMapa(pref, false), pref: JSON.stringify(pref) }; adelantarMundo(MAPS[sorteoRapida.mapa]);
}
// «Jugar»: repite la última partida empezada en este navegador (o la recomendada) y arranca sin más pantallas
function jugarRapido() {
  const u = leerUltima();
  Object.assign(eleccion, eleccionVacia(), u ? JSON.parse(JSON.stringify(u)) : eleccionRecomendada());
  const pref = prefRecordada();
  eleccion.mapa = sorteoRapida && sorteoRapida.pref === JSON.stringify(pref) ? sorteoRapida.mapa : sortearMapa(pref);   // «al azar» sale otro mapa en cada partida
  recordarMapa(eleccion.mapa);
  sorteoRapida = null;
  if (!eleccion.despliegue) eleccion.despliegue = "turnos";
  borrador[0] = borrador[1] = null;
  empezar({ cancelado: prepararPersonalizar });      // cancelar: la portada, sin rastro de lo que se iba a jugar
}
// «Personalizar» (y «Jugar con un amigo»): el flujo completo de siempre, partiendo de lo último que se jugó
function prepararPersonalizar() {
  const u = leerUltima(), lista = facciones();
  Object.assign(eleccion, eleccionVacia());
  Object.assign(tmodo, { modo: (u && u.modo) || "ia", pref: prefRecordada(), sorteo: null });
  verTodos();
  [0, 1].forEach(s => { const k = u ? lista.indexOf(u.comando[s]) : -1; tfac[s].idx = k >= 0 ? k : s; tfac[s].reglas = null; });
  borrador[0] = borrador[1] = null;
  uiForm[0] = nuevoEstadoUI(); uiForm[1] = nuevoEstadoUI();
}
// «Continuar partida»: vuelve a la mesa (o a la pantalla de la fase de estrategia en la que estaba)
let pantallaPendiente = null;
// guardado.js: { nueva: empieza una partida; ponerAlDia: antes de continuar, por si la guardada es más reciente que la de esta página }
export const partidaHooks = { nueva: () => {}, ponerAlDia: () => false };
function continuarPartida() {
  if (partidaHooks.ponerAlDia()) {   // había una más reciente y ya está en la mesa
    pantallaPendiente = null; pausarRetratos2D(false);
    if (!PASOS_GUARDABLES.includes(paso)) cerrar();
    return;
  }
  const p = pantallaPendiente; pantallaPendiente = null;
  pausarRetratos2D(false);
  if (p) return restaurarPantalla(p);
  cerrar();
}
// La pantalla de inicio. conservar: la partida en curso sigue viva y se ofrece «Continuar partida» (botón «Nueva
// partida» y al abrir la app con una partida guardada); sin conservar, la partida anterior se abandona (Salir, fin).
export function abrirInicio({ conservar = false } = {}) {
  const el = pantalla();
  if (!el) return;
  cancelarMontaje();
  pantallaPendiente = conservar && partidaIniciada ? pantallaGuardable() : null;
  if (!conservar || !partidaIniciada) {
    finMostrado = false; sinAgentesAvisado = false;
    partidaIniciada = false; ultimaEleccion = null;   // el menú principal: la partida anterior se abandona
    try { localStorage.removeItem(KEY_PARTIDA); } catch (e) {}
  }
  pausarRetratos2D(true);   // las fichas de la partida de fondo no bajan nada mientras se elige
  Object.assign(eleccion, eleccionVacia());
  flujo = nuevoFlujo();
  paso = flujo ? "tportada" : "modo"; pila.length = 0;
  if (flujo) prepararPersonalizar();
  el.hidden = false;
  render();
  if (flujo) adelantarRapida();
  if (flujo) precargarMenu(facciones()[tfac[0].idx]);   // insignias, retratos y planos del menú de equipos, en ratos libres
}
// Las lecciones de «Aprender»: guion.js las presta al cargar (así no hay ciclo de módulos), y al salir de una vuelve al menú de lecciones.
// hay: si se recuperó la partida que estaba en curso
export const lecciones = { empezar: () => false };
export function abrirAprender(hay, portada = false) {
  partidaIniciada = !!hay;
  abrirInicio({ conservar: true });
  if (!portada) ir("taprender");
}
// La fase de estrategia de una lección (guion.js): solo tu pantalla de ardides
export function abrirArdidesLeccion() {
  ordenArdides = [0, 1]; paso = "ardidesA"; pila.length = 0; cartaAr = pestanaAr = null;
  pantalla().hidden = false;
  render();
}
// conMesa: false = quien llama carga la suya enseguida
export function cerrar({ conMesa = true } = {}) {
  dejarDeMirar();
  const el = pantalla();
  if (el) el.hidden = true;
  if (conMesa && !MAP) loadMap("v1");   // la app abrió directo en el inicio, sin montar ninguna mesa (main.js)
}

// Al terminar el despliegue: confirmar antes del primer punto de inflexión. Equipo y
// operaciones aparecen como pasos opcionales (aún no disponibles).
// Fin de la batalla: al terminar el último punto de inflexión, o el punto de inflexión en que un bando se queda sin agentes
// (la batalla sigue hasta ese final: se puntúan los objetivos igual). Gana quien tenga más PV, aunque no le queden agentes.
let finMostrado = false, sinAgentesAvisado = false;
function resultadoFinal() {
  const enMesa = s => OPS.filter(o => o.team === s && o.deployed !== false);
  const enPie = [0, 1].map(s => enMesa(s).filter(o => o.alive).length);
  const total = [0, 1].map(s => enMesa(s).length);
  const bajas = [0, 1].map(s => enMesa(1 - s).filter(o => !o.alive).length);   // enemigos que incapacitó
  const motivo = (enPie[0] === 0 || enPie[1] === 0) && tray.tp < 4 ? "aniquilado" : "pi";   // "aniquilado": acabó antes del 4.º PI porque un bando se quedó sin agentes
  const ganador = tray.vp[0] > tray.vp[1] ? 0 : tray.vp[1] > tray.vp[0] ? 1 : null;
  return { enPie, total, bajas, ganador, motivo };
}
// el bando de quien mira este teléfono; con dos jugadores en el mismo, el que gana (siempre hay quien celebra)
const ladoPropio = ganador => control.ia !== null ? 1 - control.ia : online() ? net.seat : ganador;
export function abrirFin() {
  const el = pantalla();
  if (!el) return;
  finMostrado = true;
  paso = "fin"; pila.length = 0;
  el.hidden = false;
  render();
  const { ganador } = resultadoFinal(), yo = ladoPropio(ganador);
  sonar(ganador === null ? "ardid" : ganador === yo ? "victoria" : "derrota");
}
function comprobarFin() {
  if (state.leccion || finMostrado || despliegueActivo() || !OPS.some(o => o.deployed !== false)) return;

  // un bando sin agentes NO cierra la batalla al instante: sigue hasta que se cierre el punto de inflexión (finpunto.js), que puntúa los objetivos
  if (sinAgentes() && !sinAgentesAvisado) { sinAgentesAvisado = true; logLine(T.fin.logAniquilado); }
}
function sinAgentes() {
  const enMesa = s => OPS.filter(o => o.team === s && o.deployed !== false);
  return [0, 1].some(s => enMesa(s).length > 0 && !enMesa(s).some(o => o.alive));
}

export function abrirListo() {
  const el = pantalla();
  if (!el) return;
  paso = "listo"; pila.length = 0;
  el.hidden = false;
  render();
}

/* ---------- la partida en curso (guardado.js: recargar, Reiniciar y Salir) ---------- */
let partidaIniciada = false;
let ultimaEleccion = null;          // lo elegido en las pantallas de inicio, para Reiniciar
export const hayPartidaIniciada = () => partidaIniciada;
export const eleccionDeLaPartida = () => ultimaEleccion;
export function marcarPartida(e) { partidaIniciada = true; ultimaEleccion = e || null; }
const PASOS_GUARDABLES = ["iniciativa", "ardidesA", "ardidesB", "ardidesT", "listo"];
// La pantalla de la fase de estrategia abierta ahora (para volver a ella al recargar), o null
export function pantallaGuardable() {
  const el = pantalla();
  if (!el || el.hidden || !PASOS_GUARDABLES.includes(paso)) return null;
  return { paso, ordenArdides, ladoTiroteo, tirada };
}
export function restaurarPantalla(p) {
  const el = pantalla();
  if (!el || !p || !PASOS_GUARDABLES.includes(p.paso)) return;
  paso = p.paso; pila.length = 0;
  if (Array.isArray(p.ordenArdides)) ordenArdides = p.ordenArdides;
  if (p.ladoTiroteo === 0 || p.ladoTiroteo === 1) ladoTiroteo = p.ladoTiroteo;
  tirada = p.tirada || null; if (tirada) delete tirada.rueda;
  el.hidden = false;
  render();
}
// Reiniciar: la misma configuración, desde el principio
// antes: lo que cambia justo al empezar (si se cancela, no pasa)
export function reiniciarPartida(antes = null) {
  if (!ultimaEleccion) return abrirInicio();
  Object.assign(eleccion, JSON.parse(JSON.stringify(ultimaEleccion)));
  empezar({ antes }).then(ok => { if (ok) logLine(T.guardado.reiniciada); });
}
// Salir: al menú principal, olvidando la partida
export function salirAlMenu() { abrirInicio(); }
const direccionConPartida = () => typeof location !== "undefined" && (/#(room|host|game|replay)=/.test(location.hash) || /[?&](deploy|editor)=/.test(location.search));
const inicioOmitido = () => { try { return localStorage.getItem(KEY) === "omitir"; } catch (e) { return false; } };

// ¿Se muestra al abrir la app?
export function inicioAlAbrir() {
  try { if (localStorage.getItem(KEY_PARTIDA)) return false; } catch (e) {}   // hay una partida guardada: main.js la restaura
  return !direccionConPartida() && !inicioOmitido();
}

export function wireInicio() {
  const el = pantalla();
  if (!el) return;
  el.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    if (b.id === "pantatras") return atras();
    if (b.dataset.ar) { cartaAr = b.dataset.ar; const d = el.querySelector(".ar-det"); if (d) d.scrollTop = 0; return render(); }
    if (b.dataset.mirar) return mirarMapa(b.dataset.mirar);
    if (b.dataset.artab) { pestanaAr = b.dataset.artab; cartaAr = null; return render(); }
    if (flujo && PASOS_NUEVOS.test(paso)) return accionNuevo(b);
    if (b.id === "pantequipo") {
      const s = +paso.slice(-1);
      if (eleccion.equipo[s].some(id => id === "granadasEspeciales" || id === "granadasExplosivas")) return ir("granadas" + s);
      return ir(s === 0 ? "comando1" : "despliegue");
    }
    if (b.id === "pantgranadas") { const s = +paso.slice(-1); return ir(s === 0 ? "comando1" : "despliegue"); }
    if (b.id === "pantjugar") return empezar();
    if (b.id === "pantmisionok") return ir(flujo ? "despliegue" : "resumen");
    if (b.id === "pantmesa") return cerrar();
    if (b.id === "pantnueva") return abrirInicio();
    if (b.id === "pantrevancha") return reiniciarPartida();
    if (b.id === "pantlistoarmar") {               // comando armado a mano
      const s = +paso.slice(-1);
      eleccion.config[s] = T.inicio.propia;
      return trasConfig(s);
    }
    if (b.id === "pantotrobando") { ladoTiroteo = 1 - ladoTiroteo; return render(); }
    if (b.id === "pantempezar") {                  // confirmado: empieza el primer punto de inflexión
      logLine(T.despliegue.termina); abrirFaseEstrategia(); return;
    }
    if (b.id === "pantardidesok") { if (paso === "ardidesA") irArdides("ardidesB"); else aTiroteo(); return; }
    if (b.id === "pantdeshacer") {                 // vuelve al despliegue: se retira el último agente
      cerrar(); doUndo(); if (despliegueActivo()) hint(pista()); else if (faltaTunel0().length) colocarTunel0().then(abrirListo); return;
    }
    if (b.id === "pantcopiar") {
      const inp = document.getElementById("pantlink");
      inp.select();
      (navigator.clipboard ? navigator.clipboard.writeText(inp.value) : Promise.reject()).catch(() => document.execCommand("copy"));
      b.querySelector(".pant-op-t").textContent = T.inicio.copiado;
      return;
    }
    if (b.dataset.v !== undefined) elegir(b.dataset.v);
  });
  // los desplegables de la formación (equipos guardados y recomendados): su acción es data-a + ":" + el valor
  el.addEventListener("change", ev => {
    const sel = ev.target.closest && ev.target.closest("select[data-a]");
    if (sel && flujo && PASOS_NUEVOS.test(paso)) accionNuevo({ dataset: { a: `${sel.dataset.a}:${sel.value}` } });
  });
  el.addEventListener("input", ev => {
    const s = +paso.slice(-1);
    if (ev.target.id === "avnombre") avisoUI[s].nombre = ev.target.value;
    if (ev.target.id === "fmnombre") uiForm[s].nombreTmp = ev.target.value;
  });
  // al volver de la herramienta de retratos (#/encuadres), se muestra de nuevo el inicio donde estaba
  window.addEventListener("hashchange", () => {
    if (volviendoDeHerramienta && !/^#\/?encuadres/.test(location.hash)) { volviendoDeHerramienta = false; el.hidden = false; }
  });
  setAlTerminarDespliegue(() => { if (faltaTunel0().length) colocarTunel0().then(abrirListo); else abrirListo(); });   // Mántifex: el marcador de Túnel 0, al acabar el despliegue
  // fin de la batalla: los PV de la operación de bajas (con el punto extra tras el 4.º PI)
  control.alFinBatalla = motivo => { if (state.leccion) { puntuarKillOp(true); control.leccion('fin'); return; } puntuarKillOp(motivo === "pi"); abrirFin(); };
  control.alComprobarFin = comprobarFin;
  control.sinAgentes = sinAgentes;
  control.finMostrado = () => finMostrado;
  // en cada punto de inflexión, la fase de estrategia (los tests la omiten: PM automáticos)
  let omitir = false;
  try { omitir = localStorage.getItem(KEY) === "omitir"; } catch (e) {}
  if (!omitir) setAlNuevoPI(abrirFaseEstrategia);
  const at = document.getElementById("ardidestiroteo");
  if (at) at.onclick = abrirArdidesTiroteo;
  const nueva = document.getElementById("nuevapartida");
  if (nueva) nueva.onclick = () => state.leccion ? control.leccion('salir') : abrirInicio({ conservar: true });
  if (inicioAlAbrir()) abrirInicio();
  // partida guardada ya restaurada (main.js): la pantalla de inicio con «Continuar partida»
  else if (partidaIniciada && nuevoFlujo() && !direccionConPartida() && !inicioOmitido()) abrirInicio({ conservar: true });
}
