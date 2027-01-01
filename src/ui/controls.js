/**
 * Map loading (UI side), the map picker, tray buttons and the TTS import button.
 */
import { limpiarSilencio } from '../game/disparadores.js';
import { alNuevoPI as marcadoresAlNuevoPI } from '../game/marcadores.js';
import { reiniciarArpon } from '../game/kommandos.js';
import { caeAlTerminar } from '../game/fellgor.js';
import { state } from '../state.js';
import { mapaVisible } from '../config.js';
import { px } from '../engine/geometry.js';
import { FEATS } from '../engine/grid.js';
import { BH, BW, MAP, MAPS, OPS, TERRAIN, buildWorld, rosterDefs, scatterRoster } from '../engine/world.js';
import { convertGallowdark, convertVolkusBag, findVolkusBags, parseBSON } from '../import/tts.js';
import { aplazarPintado, buildStatic, renderAll, renderTray } from './board.js';
import { HINT0, hint, logEl, logLine, svg } from './dom.js';
import { T } from '../i18n/es.js';
import { reiniciarVista } from './vista2d.js';
import { PM_INICIALES, pmDelPI } from '../game/fases.js';
import { control, esDeLaIA } from './control.js';

// Qué pasa al empezar un punto de inflexión. Por defecto, reparte los PM según las reglas sin
// preguntar; inicio.js pone sus pantallas de fase de estrategia (iniciativa y ardides).
let alNuevoPI = () => { const g = pmDelPI(tray.tp, tray.ini); tray.cp[0] += g[0]; tray.cp[1] += g[1]; renderTray(); };
export const setAlNuevoPI = fn => { alNuevoPI = fn; };
import { anunciarDespliegue, desplegarTodo, modoDespliegue, prepararDespliegue } from './despliegue.js';
import { cancelMode, doUndo, registrarMovimiento, reiniciarActivaciones, snapshot, tray, undoStack, ventanaArdides } from './panels.js';
import { build3DScene, setView, three, view3D } from '../view3d/table3d.js';
import { syncBases } from '../view3d/units.js';
import { RULES, RULESETS, fmtIn, setRuleset } from '../rules/index.js';
import { mayControl, mayPlay, maySetUp, pump, requestUndo } from '../net/sync.js';
import { restartRecording } from '../net/replayer.js';
import { equipoNuevoPI, finUltimoDeber } from './ardides.js';
import { finBatallaMX } from './mantifex.js';
import { aReserva, reservarSobrantes } from '../game/legion.js';
import { esMontado, nuevoPuntoEX } from '../game/exoditas.js';
import { pedirFin } from './finpunto.js';
import { misionNuevoPI, puntuarFinDePI } from './ops.js';
import { avisoFinPI, revelarSiFalta } from './misiones.js';
import { inicioPuntoDeInflexion } from './saurios-plan.js';

// online, only the host sets up the table and only the two players act
const REPLAYING = T.partida.viendoGrabacion;
const setupOnly = () => { if (maySetUp()) return false; hint(state.replay ? REPLAYING : T.partida.soloAnfitrion); return true; };
const playOnly = () => { if (mayPlay()) return false; hint(state.replay ? REPLAYING : T.partida.soloJugadores); return true; };



// desplegar: false = con «Automático», deja a los agentes fuera de la mesa: quien llama los despliega (desplegarTodo) o pone los suyos encima
// hecho: el mundo ya calculado en el worker (montaje.js); sin él, se calcula aquí
export function loadMap(keyOrMap, { desplegar = true, hecho = null } = {}) {
  buildWorld(typeof keyOrMap === "string" ? MAPS[keyOrMap] : keyOrMap, rosterDefs(), hecho);   // the same operatives, fresh
  syncBases();                    // the new roster stands on its miniatures' bases
  // cómo empieza la partida (opción "Despliegue" en ⚙; ?deploy=zones|auto|scatter en la dirección)
  const modo = modoDespliegue();
  if (modo === "azar") { scatterRoster(); reservarSobrantes(); for (const o of OPS) if (esMontado(o)) aReserva(o); }      // Legión de los Condenados: solo dos empiezan en la mesa
  else if (modo === "turnos" || modo === "auto") prepararDespliegue();
  aplazarPintado(() => reiniciarVista(), true);   // mapa completo, en vertical u horizontal según la pantalla (vista2d.js)
  state.sel = null; state.target = null; state.lastShot = null; state.drag = null;
  undoStack.length = 0; registrarMovimiento({ id: null }, []);   // mesa nueva: no queda nada que revertir
  restartRecording();             // a new table is a new game to record
  Object.assign(tray, {tp:1, cp:[PM_INICIALES, PM_INICIALES], vp:[0,0], ini:null, ardides:[[],[]]});
  tray.marcadores = [];
  for (const k of ['objetosFuera', 'depositoTP', 'humos', 'nubes', 'nurglete', 'luz', 'tambores', 'tamboresUsado', 'estrellasUsado', 'trofeoUsado', 'cepoTP', 'clarividencia', 'usoTP', 'ppc', 'poderesPI', 'bendicionUsada']) delete tray[k];   // Sacerdotes y Tambores de los Saurios
  if (modo === "auto" && desplegar) desplegarTodo();
  cancelMode();
  buildStatic();
  renderAll();
  renderMapButtons();
  if (three) aplazarPintado(() => build3DScene());
  const walls = TERRAIN.filter(t => t.kind === "wall").length;
  const hatches = Math.round(TERRAIN.filter(t => t.hatch).length / 2);
  const deploy = MAP.dropEdge === "long" ? T.partida.despliegueLargo : T.partida.despliegueCorto(MAP.dropDepth || 6);
  document.getElementById("mapnote").textContent = MAP.fine
    ? T.partida.notaFina(MAP.name, BW, BH, deploy, FEATS.length - 1, MAP.source)
    : T.partida.notaMuros(MAP.name, BW, BH, deploy, walls, hatches, MAP.source);
  logLine(T.partida.zonaCargada(MAP.name, MAP.source));
  if (modo === "turnos") {
    if (view3D) setView(false);   // se despliega tocando el mapa 2D
    anunciarDespliegue();
  }
}
// Rules picker: switching rules restarts the current map (base size, climbing costs and
// movement change the routing data).
export function useRuleset(id, announce = true) {
  setRuleset(id);
  renderRuleButtons();
  if (announce) logLine(`<b>Rules:</b> ${RULES.name} — ${RULES.blurb}`);
  if (MAP) loadMap(MAP);
}
export function renderRuleButtons() {
  const box = document.getElementById("rulebtns");
  box.innerHTML = "";
  for (const r of Object.values(RULESETS)) {
    const b = document.createElement("button");
    b.className = "mini" + (RULES === r ? " active" : "");
    b.textContent = r.short;
    b.title = r.name;
    b.onclick = () => { if (RULES !== r && !setupOnly()) useRuleset(r.id); };
    box.appendChild(b);
  }
  document.getElementById("rulenote").textContent =
    `${RULES.name} · ${RULES.baseMm}mm bases · control range ${fmtIn(RULES.controlRange)}″ · ${RULES.blurb}`;
}
// Map picker: one compact row per family (Volkus 2024, Volkus 2025, Gallowdark, …)
function renderMapButtons() {
  const box = document.getElementById("mapbtns");
  box.innerHTML = "";
  const rows = new Map();
  for (const [key, m] of Object.entries(MAPS)) {
    if (!m || !mapaVisible(key, m)) continue;
    const group = m.group || T.partida.importados;
    if (!rows.has(group)) {
      const row = document.createElement("div"); row.className = "maprow";
      const lab = document.createElement("span"); lab.className = "mapgroup"; lab.textContent = group;
      row.appendChild(lab); box.appendChild(row); rows.set(group, row);
    }
    const b = document.createElement("button");
    b.className = "mini" + (MAP === m ? " active" : "");
    b.textContent = m.short || m.name;
    b.title = m.name;
    b.onclick = () => { if (!setupOnly()) loadMap(key); };
    rows.get(group).appendChild(b);
  }
}
async function importTTSFile(file) {
  const buf = await file.arrayBuffer();
  let saveDoc;
  const dv = new DataView(buf);
  if (buf.byteLength > 5 && dv.getInt32(0, true) === buf.byteLength) saveDoc = parseBSON(buf);
  else saveDoc = JSON.parse(new TextDecoder().decode(buf));
  // Volkus first: a save can hold several Approved Ops layout bags — import them all
  const vbags = findVolkusBags(saveDoc);
  if (vbags.length) {
    let first = null, n = 0;
    for (const b of vbags.slice(0, 12)) {
      try {
        const key = "imp" + (n + 1);
        MAPS[key] = convertVolkusBag(b, b.Nickname || T.partida.importado(n + 1));
        n++; if (!first) first = key;
      } catch (e) {}
    }
    if (first) {
      loadMap(first);
      if (n > 1) logLine(T.partida.importVarios(n));
      return;
    }
  }
  const label = ((saveDoc && saveDoc.SaveName) || file.name || "TTS import").replace(/\.[^.]+$/, "");
  MAPS.import = convertGallowdark(saveDoc, label);
  loadMap("import");
}

// Wiring: event listeners and button handlers (called once from main.js).
export function wireControls() {

  /* ---------- tray buttons ---------- */
  document.getElementById("endtp").onclick = () => { if (!playOnly()) pedirFin(); };
  let cerrando = false;
  control.cerrarPunto = async () => {
    if (cerrando || playOnly()) return;
    cerrando = true;
    try { await cerrarPunto(); } finally { cerrando = false; }
  };
  const cerrarPunto = async () => {
    control.saltando = false;
    for (const bando of [0, 1]) await ventanaArdides('finTiroteo', { bando });   // al final de la fase de tiroteo (¡Machakazloz!)
    snapshot();
    if (tray.pve && control.pveCierra && await control.pveCierra()) return;      // la campaña: la misión puede acabar al cerrar el punto
    const ganados = tray.pve ? [0, 0] : puntuarFinDePI(tray.tp);   // la operación crítica (y el modo sencillo) al terminar el PI
    const ultimo = tray.pve ? Infinity : state.leccionLibre ? 2 : 4;      // la batalla final del tutorial dura dos puntos de inflexión
    if (tray.tp >= ultimo || (!tray.pve && control.sinAgentes())) {
      for (const o of OPS) if (caeAlTerminar(o)) logLine(T.fellgor.furiaFinBatalla(o.name));   // Furia asesina: con ficha, quedan incapacitados
      finBatallaMX();             // los Mántifex que siguen bajo tierra quedan incapacitados
      logLine(tray.tp >= ultimo ? T.partida.finBatalla : T.fin.aniquilado(tray.tp)); control.alFinBatalla(tray.tp >= ultimo ? "pi" : "aniquilado"); return; }
    finUltimoDeber();             // Solo en la muerte termina el deber (Caballeros Grises)
    tray.tp += 1; delete tray.impulso; tray.ardides = [[], []]; tray.ardidesT = [[], []]; limpiarSilencio(tray); tray.destino = [null, null]; reiniciarActivaciones();
    OPS.forEach(o => { o.ready = true; o.ap = o.apl; o.used = []; o.disparadas = []; delete o.reacciono; delete o.reaccion; delete o.volo; delete o.psiPI; delete o.vetadas; delete o.grupo; delete o.gratisCorrer; delete o.gratisDisparar; delete o.gratisCargar; delete o.gratisCombatir; delete o.contundente; delete o.tunicaTP; if (o.aplBase) { o.apl = o.aplBase; o.ap = o.apl; delete o.aplBase; } if (o.cuerno) { o.move -= 1; delete o.cuerno; } });
    nuevoPuntoEX();              // Señores Dragoneros: otras dos activaciones y 12″ para cada jinete
    OPS.forEach(o => { delete o.movido; delete o.drenado; });
    OPS.forEach(o => { delete o.raudo; delete o.ocelos; });   // Aguijones Alados Véspid
    OPS.forEach(o => { delete o.excavo; delete o.evasion; delete o.golpeCav; }); tray.emboscada = null; tray.emboscadaDebe = null;   // Mántifex
    reiniciarArpon(OPS);          // Arpón de los Orkomandos: una vez por punto de inflexión
    if ((tray.marcadores || []).some(m => m.tipo === 'nube')) logLine(T.plaga.nubeSeVa);   // Nube de moscas: se retira al empezar la siguiente fase de estrategia
    if ((tray.marcadores || []).some(m => m.tipo === 'humo')) logLine(T.granadas.humoDura);
    tray.marcadores = marcadoresAlNuevoPI(tray.marcadores, () => 1 + Math.floor(Math.random() * 3));   // humo: 1D3 de activaciones; nube: se retira; el resto no cambia
    misionNuevoPI();              // los objetivos dejan de transmitir y se pueden volver a saquear
    if (!tray.pve) { avisoFinPI(tray.tp - 1, ganados); revelarSiFalta(); }            // la operación crítica, si aún no salió (p. ej. sin la fase de estrategia)
    logLine(T.partida.nuevoPI(tray.tp));
    equipoNuevoPI();              // Plumas incandescentes (Saurios de Lustria)
    await inicioPuntoDeInflexion({ esIA: esDeLaIA, controla: team => mayControl({ team }) });   // Gran Plan: Asterismos y Lector de estrellas
    renderAll();
    alNuevoPI();                  // fase de estrategia: iniciativa, PM y ardides (inicio.js)
  };
  document.getElementById("undo").onclick = () => { if (!playOnly() && !requestUndo()) doUndo(); };
  document.getElementById("reset").onclick = () => { if (state.leccion) return control.leccion('otra'); if (setupOnly()) return; logEl.innerHTML = ""; loadMap(MAP); };
  document.getElementById("rulerbtn").onclick = () => {
    if (view3D && state.mode !== "ruler") setView(false);   // the ruler lives on the 2D map
    state.mode = state.mode === "ruler" ? null : "ruler"; state.rulerPts = [];
    hint(state.mode === "ruler" ? T.partida.regla : HINT0);
    renderAll();
  };
  for (const [id, team, key] of [["cpa",0,"cp"],["cpb",1,"cp"],["vpa",0,"vp"],["vpb",1,"vp"]]) {
    document.getElementById(id).style.cursor = "pointer";
    document.getElementById(id).title = T.partida.contadorTitulo;
    document.getElementById(id).onclick = ev => {
      if (playOnly()) return;
      tray[key][team] = Math.max(0, tray[key][team] + (ev.shiftKey ? -1 : 1)); renderTray(); pump();
    };
  }
  document.getElementById("importbtn").onclick = () => { if (!setupOnly()) document.getElementById("importfile").click(); };
  document.getElementById("importfile").addEventListener("change", async ev => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    try { await importTTSFile(f); }
    catch (e) {
      logLine(T.partida.importFallo(String(e && e.message || e)));
      hint(T.partida.importNoLeido);
    }
    ev.target.value = "";
  });
}
