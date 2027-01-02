/**
 * Boot: registers the built-in maps, wires the UI, picks the Kill Team rules, loads the
 * default killzone and opens the 3D table.
 */
import { abrirEditorPuertas } from './ui/editorpuertas.js';
import './styles.css';
import './tema.css';
import './diseno.css';             // decisiones junto al agente, avisos breves, teléfono de pie y escritorio
import './ardides.css';
import './efectos.css';            // animaciones de la mesa (src/ui/animar.js)
import './portada.css';            // pantalla de inicio (src/ui/portada.js)
import './hud.css';                // HUD único de la partida: franja, barra de mando, hojas (después de todo lo demás)
import './formacion.css';          // formación, equipo y reglas del comando (src/ui/formacion.js)
import './ficha.css';
import './tutorial.css';              // «Aprender a jugar» y la portada
import './jerarquia.css';
import './estandartes.css';
import './pve/campana.css';             // qué botón manda en cada pantalla: oro macizo = seguir; borde encendido = elegido
import { vista } from './ui/vista.js';
import './game/nemesis.js';   // reglas de la Garra Némesis (Ataviados de medianoche)
import * as world from './engine/world.js';
import * as grid from './engine/grid.js';
import * as movement from './engine/movement.js';
import * as sight from './engine/sight.js';
import { state } from './state.js';
import { antesDePintar, buildStatic, capasMapa, marcasAgente, renderAll } from './ui/board.js';
import { alcanceStats } from './ui/alcance.js';
import { revisarOrdenes, tray } from './ui/panels.js';
import { control } from './ui/control.js';
import { loadMap, useRuleset, wireControls } from './ui/controls.js';
import { logLine } from './ui/dom.js';
import { renderMinis } from './ui/minis.js';
import { mayControl, mayPlay, maySetUp, net, online, setAlCambiar, wireNet } from './net/sync.js';
import { diceTrays, wireDice } from './ui/dicetray.js';
import { wireDiceBox } from './ui/dicebox.js';
import { opsState, wireOps } from './ui/ops.js';
import { wireMisiones } from './ui/misiones.js';
import { wireHud, cancelarDuelo } from './ui/hud.js';
import { wireDuelo } from './ui/duelo.js';
import { wireHabilidades } from './ui/habilidades.js';
import { wireStatusCards } from './ui/statuscards.js';
import { wireShare } from './net/share.js';
import { wireReplay } from './net/replayer.js';
import { moverA, wireInput, wireVuelo } from './ui/input.js';
import { wireOpMenu } from './ui/opmenu.js';
import { wireThreatPicker } from './ui/threat.js';
import { wireOptions } from './ui/options.js';
import { wireJalar } from './ui/jalar.js';
import { wirePwa } from './ui/pwa.js';
import { wireSidePanel } from './ui/sidepanel.js';
import { wireAcciones } from './ui/acciones.js';
import { despliegueActivo, wireDespliegue } from './ui/despliegue.js';
import { wireRegistro } from './ui/registro.js';
import { alTenerFoto, fotoDe, intentar as intentarFoto } from './view3d/foto-cenital.js';
import { onOptionChange, options } from './ui/options.js';
import { wireVista2D } from './ui/vista2d.js';
import { inicioAlAbrir, wireInicio } from "./ui/inicio.js";
import { wireApaisado } from './ui/apaisado.js';
import { wireAgenteSel } from './ui/agentesel.js';
import { wireMenuUnico } from './ui/menuunico.js';
import { wireNotaVista } from './ui/notavista.js';
import { programarGuardado, restaurarPartida, wireGuardado, wireMenuPartida } from './ui/guardado.js';
import { wireFicha } from './ui/ficha.js';
import { wireIA } from './ui/ia.js';
import { wireAnimar } from './ui/animar.js';
import { wireTacto } from './ui/tacto.js';
import { estadoSonido, medirSonidos, sonar, wireSonido } from './ui/sonido.js';
import { wireReaccion } from './ui/reaccion.js';
import { registrarComandos } from './data/teams/index.js';
registrarComandos();              // perfiles reales de Garra Némesis y Aquelarre Disforme (KINDS y WPN)
import { cancelMode } from './ui/panels.js';
import * as table3d from './view3d/table3d.js';
import * as rules from './rules/index.js';
import { minis, miniaturasPendientes, onMinisChange, pausarRetratos2D, prepararMesaDeFondo } from './view3d/units.js';
import { progress as progresoModelos } from './view3d/models.js';
import { onRetrato } from './view3d/retratos.js';
import { TTS_TEAMS } from './data/tts-teams.js';
import { aplicarTextos } from './i18n/aplicar.js';
import { T } from './i18n/es.js';
import { traducirCatalogo, traducirArmasDemo } from './i18n/nombres.js';
import { WPN } from './config.js';
import { abrirEncuadres, cerrarEncuadres } from './ui/encuadres.js';
import { wireAnclaje } from './ui/anclaje.js';
import { wireDestino } from './ui/destino.js';
import { registrarColocacion, wireColocar } from './ui/colocar.js';
import { wireMirar } from './ui/mirar.js';
import { wireReglas } from './ui/reglascomando.js';
import { registrarColocaciones } from './ui/panels.js';
import { colocacionNube } from './ui/plaga.js';
import { colocacionMina, colocacionTormenta } from './ui/lobos.js';
import { colocacionNodo } from './ui/canoptico.js';
import { botonesMD, capasMD, colocacionPaso, colocacionPortal, colocacionTinieblas, iconosMD, limpiarTinieblas, marcasMD, notaDestinoMD } from './ui/mandragoras-mapa.js';
import { notasDestino } from './ui/destino.js';
import { empezarLeccion } from './tutorial/guion.js';
import { lecciones } from './ui/inicio.js';
import { accionesHooks } from './ui/acciones.js';
import { estadosExtra } from './ui/agentesel.js';
import { vigilarMX } from './ui/mantifex.js';
import { vigilarLC } from './ui/legion.js';
import { capasLC, iconosLC, marcasLC } from './ui/legion-mapa.js';
import { iconosPN, marcasPN } from './ui/noblez.js';
import { vigilarXV } from './ui/xv26.js';
import { botonesXV, iconosXV, marcasXV } from './ui/xv26-mapa.js';
import { capasPN } from './ui/noblez-mapa.js';
import { vigilarRA } from './ui/rastreadores.js';
import { vigilarBA } from './ui/bandaestirpe.js';
import { botonesBA, iconosBA, marcasBA } from './ui/bandaestirpe-mapa.js';
import { vigilarEX } from './ui/exoditas.js';
import { botonesEX, iconosEX, marcasEX, soltarColocacionEX } from './ui/exoditas-mapa.js';
import { vigilarRE } from './ui/sucesores.js';
import { botonesRE, iconosRE, marcasRE } from './ui/sucesores-mapa.js';
import { vigilarDE } from './ui/delirio.js';
import { botonesDE, capasDE, iconosDE, marcasDE } from './ui/delirio-mapa.js';
import { vigilarSK } from './ui/skaven.js';
import { botonesSK, iconosSK, marcasSK } from './ui/skaven-mapa.js';
import { botonesRA, capasRA, iconosRA, marcasRA, notaDestinoRA } from './ui/rastreadores-mapa.js';
import { wirePVE } from './pve/juego.js';
import { bandoEnTurno } from './ui/turno.js';

traducirArmasDemo(WPN);          // armas de la partida de prueba en español
traducirCatalogo(TTS_TEAMS);     // nombres de comandos y agentes en español oficial (src/i18n/nombres.js)
aplicarTextos();                 // textos de index.html desde src/i18n/es.js
wireInput();
wireRegistro();
antesDePintar.push(vigilarMX);        // Mántifex: el saco dorsal y la emboscada interrumpida
antesDePintar.push(vigilarLC); marcasAgente.push(marcasLC); capasMapa.push(capasLC); estadosExtra.push(iconosLC);   // Legión de los Condenados: LPA y marca de su nivel de Piromortis
wirePVE();                            // la campaña del Red Terror
antesDePintar.push(revisarOrdenes);   // la orden cambiada y no usada vuelve atrás si se activa a otro
// el mapa 2D con textura (foto-cenital.js): se redibuja al tener la foto, y se intenta al volver del 3D con la mesa ya bajada
const redibujarMapa = () => { buildStatic(); renderAll(); };
alTenerFoto(redibujarMapa);
onOptionChange(k => {
  if (k !== "texturaMapa") return;
  redibujarMapa();
  if (options.texturaMapa === "si") intentarFoto(undefined, { permitirDescarga: true });
});
document.getElementById("view2d").addEventListener("click", () => { if (options.texturaMapa !== "no") intentarFoto(); });
wireAnimar();                     // fichas que caminan, disparos, daño y PV que vuelan (src/ui/animar.js)
wireSonido();                     // efectos sintetizados; el audio arranca con el primer toque (src/ui/sonido.js)
wireTacto();                      // vibración al confirmar
wireAnclaje();                    // las decisiones de tirada, en una tarjeta junto al agente que decide
registrarColocaciones(); registrarColocacion('nube', colocacionNube); registrarColocacion('tormenta', colocacionTormenta);
registrarColocacion('mina', colocacionMina); registrarColocacion('canoptico', colocacionNodo);
// Mandrágoras: Paso sombrío, portales y Tejer las tinieblas; sombreado, marcas de las fichas y botones de la barra
registrarColocacion('pasoSombrio', colocacionPaso); registrarColocacion('portalSombrio', colocacionPortal); registrarColocacion('tinieblas', colocacionTinieblas);
antesDePintar.push(limpiarTinieblas); marcasAgente.push(marcasMD); capasMapa.push(capasMD); notasDestino.push(notaDestinoMD); accionesHooks.extra.push(botonesMD); estadosExtra.push(iconosMD);
marcasAgente.push(marcasPN); capasMapa.push(capasPN); estadosExtra.push(iconosPN);   // Peña de Noblez: fichas de Cabreado y machakado, áreas de Quemar, Kortar y ¡Boom!
antesDePintar.push(vigilarXV); marcasAgente.push(marcasXV); estadosExtra.push(iconosXV); accionesHooks.extra.push(botonesXV);   // Exoarmaduras XV26 Sigilo: la baliza, y lo que se ve en las fichas
antesDePintar.push(vigilarRA); marcasAgente.push(marcasRA); capasMapa.push(capasRA); estadosExtra.push(iconosRA); accionesHooks.extra.push(botonesRA); notasDestino.push(notaDestinoRA);   // Rastreadores: fichas de marcador, campos de los drones, Pilotaje y Veterano
antesDePintar.push(vigilarBA); marcasAgente.push(marcasBA); estadosExtra.push(iconosBA); accionesHooks.extra.push(botonesBA);   // Bandaestirpe Acechante: presa marcada, Pech'ra, Carne, Trofeo, Escabullirse y Hurtar
antesDePintar.push(vigilarEX, soltarColocacionEX); marcasAgente.push(marcasEX); estadosExtra.push(iconosEX); accionesHooks.extra.push(botonesEX);   // Señores Dragoneros: Velocidad, carrera, guardia, semillas y Joyas espirituales
antesDePintar.push(vigilarRE); marcasAgente.push(marcasRE); estadosExtra.push(iconosRE); accionesHooks.extra.push(botonesRE);
antesDePintar.push(vigilarDE); marcasAgente.push(marcasDE); capasMapa.push(capasDE); estadosExtra.push(iconosDE); accionesHooks.extra.push(botonesDE);   // Sucesores Recuperadores: Agravio, Interferir, Avistar y Los Ancestros nos observan
antesDePintar.push(vigilarSK); marcasAgente.push(marcasSK); estadosExtra.push(iconosSK); accionesHooks.extra.push(botonesSK);   // Marea Skaven: Marchitar, Sonido de Ruina, Voluntad y Estofado
wireReglas();                     // reglas de facción y ardides de cada comando
wireMirar();                      // ver el mapa desde los ardides, y la barra de la regla
wireColocar();                    // todo lo que se coloca en el mapa se confirma o se deja sin gastar nada
wireDestino();                    // confirmar un movimiento con el dedo, y elegir piso o suelo
wireOpMenu();
wireHud();
wireHabilidades();
wireDuelo(cancelarDuelo);
wireControls();
table3d.wireViewToggle();
vista.aMapa2D = () => { if (table3d.view3D) table3d.setView(false); };   // enlace para panels.js y plaga.js (src/ui/vista.js)
wireThreatPicker(() => renderAll());
wireMenuUnico();                  // menú único ☰ de la franja de arriba
wireNotaVista();                  // la nota de la vista 3D como aviso que se va solo; punto en el ☰ si falta la descarga
wireApaisado();                   // teléfono acostado (opción Orientación = Horizontal): antes del mapa, que revisa su giro
wireVista2D();                    // mapa 2D: en vertical si la pantalla está de pie; zoom con dos dedos o la rueda
wireOptions();
wirePwa();                        // app instalable y pantalla completa (botones en Opciones)
wireAgenteSel();                  // el agente seleccionado en la franja de arriba: tocar un icono explica qué es
wireSidePanel();
wireDespliegue();
wireFicha();
wireIA();
wireReaccion();
wireVuelo();
// ✕ en la barra de acciones: quitar la selección
wireAcciones(() => { state.sel = null; state.target = null; state.lastShot = null; cancelMode(); renderAll(); });
onRetrato(() => renderAll());      // un retrato de ficha 2D terminó de generarse
onMinisChange(bases => { if (bases) { renderAll(); renderMinis(); } });   // a model measured: rings, reach and fit follow its base

/* ---------- pantalla de encuadres de las fichas 2D (#/encuadres) ---------- */
// En desarrollo guarda en el archivo del proyecto (lo escribe el servidor de Vite,
// scripts/guardar-encuadres-plugin.js); en el sitio publicado, en este navegador, con botón para copiarlos.
const rutaEncuadres = () => /^#\/?encuadres/.test(location.hash);
const revisarRuta = () => { if (rutaEncuadres()) abrirEncuadres(); };
window.addEventListener('hashchange', () => {
  if (rutaEncuadres()) revisarRuta(); else cerrarEncuadres();
});

// Un botón pequeño y discreto en la barra superior para abrir la pantalla de encuadres
{
  const b = document.createElement('button');
  b.id = 'encuadresbtn'; b.className = 'mini icono'; b.textContent = '▣';
  b.title = T.encuadres.botonTitulo; b.setAttribute('aria-label', T.encuadres.botonTitulo);
  b.onclick = () => { location.hash = '#/encuadres'; };
  const o = document.getElementById('optionsbtn');
  if (o) o.before(b);
}

/* ---------- go ---------- */
world.initMaps();
useRuleset("killteam", false);
// Con la pantalla de inicio delante no hace falta ninguna mesa: montar un mapa cuesta ~1 s en un teléfono. El de la partida se
// monta al empezar (inicio.js, empezarYa) y, si se cierra el inicio sin partida, el de siempre (inicio.js, cerrar).
if (inicioAlAbrir()) pausarRetratos2D(true);   // nada de bajar modelos para la partida de fondo mientras se elige
else loadMap("v1");
for (const l of T.partida.bienvenida) logLine(l);
renderAll();
renderMinis();
wireDice(side => mayPlay() && (!online() || net.seat === side));   // a dice box per side: online, roll in your own
wireDiceBox();
wireOps(side => mayControl({ team: side }), maySetUp);   // online: your own side's ops; the host sets the mission
wireMisiones();                                          // botón y hoja «Misión», mazo animado y marcas de los objetivos
wireStatusCards();
wireNet();                      // host or join if the address says so (#host= / #room=)
wireShare();                    // or open a shared snapshot (#game=)
wireReplay();                   // record this game; or open a replay (#replay=)
// la partida guardada vuelve al recargar; si no hay (o no se pudo), pantallas de inicio
setAlCambiar(programarGuardado);
restaurarPartida();
wireMenuPartida(); wireGuardado();
lecciones.empezar = empezarLeccion;
wireJalar(); wireInicio();                   // pantallas de inicio: modo, mapa, comandos, despliegue (si no hay partida en la dirección)
// la mesa 3D es la vista por defecto, salvo durante el despliegue (se despliega en el mapa 2D)
// al abrir la app con las pantallas de inicio: mapa 2D y nada que bajar; la partida carga la mesa 3D desde la caché
// En un teléfono (táctil y angosto) la partida abre en el mapa 2D: la mesa 3D se puede elegir y se prepara de fondo.
const telefono = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches && innerWidth < 700;
if (window.THREE && THREE.OrbitControls) table3d.setView(!despliegueActivo() && !inicioAlAbrir() && !telefono);
if (window.THREE && !inicioAlAbrir()) setTimeout(prepararMesaDeFondo, 1500);   // modelos de la partida, listos para el 3D
// Editor de puertas de Volkus (?editor=puertas): marcar a mano las puertas de las Fortalezas y las Ruinas grandes (abre el mapa 2D)
if (/[?&]editor=puertas/.test(location.search)) abrirEditorPuertas();

// Debug/test handle: live views of the engine modules and UI state, for the browser
// console and the Playwright tests (e.g. skirmishtable.movement.findPath(...)).
revisarRuta();                  // si la dirección es #/encuadres (solo desarrollo)
window.skirmishtable = { world, grid, movement, sight, rules, table3d, state, loadMap, useRuleset, renderAll, diceTrays, minis, teams: TTS_TEAMS, tray, control, moverA, bandoEnTurno, ops: opsState, sonido: { estado: estadoSonido, medir: medirSonidos, sonar },
  // solo lectura, para el banco de rendimiento (scripts/rendimiento.mjs): bytes de la mesa 3D y miniaturas pendientes
  foto: { intentar: intentarFoto, de: fotoDe },
  rendimiento: { modelos: progresoModelos, miniaturasPendientes, alcance: alcanceStats } };
