/**
 * Ops & score: the mission cards and score sheet of a Kill Team game, as the KT24 Killzone
 * Mod lays them out in Tabletop Simulator. Cards and token art load from the mod's own links
 * (src/data/tts-ops.js) into this browser; the site hosts none of them.
 *
 *   - the season (Approved Ops 2025 / 2024), the shared Crit Op and the Kill Op
 *   - each side's Tac Op, and which op is its Primary (scores double at the end)
 *   - VP per turning point for Crit / Tac / Kill, totalled into the Battle tray
 *   - the universal equipment cards, and markers (grenades, objective tokens) on the table
 * Shared online like the rest of the game (src/net/sync.js).
 */
import { G, T } from '../i18n/es.js';
import { TTS_OPS } from '../data/tts-ops.js';
import { TEAMCOL, TEAMNAME } from '../config.js';
import { state } from '../state.js';
import { cachedFetch } from '../view3d/models.js';
import { descargasEnPausa } from '../view3d/units.js';
import { hint, logLine, HINT0 } from './dom.js';
import { antesDePintar, renderAll } from './board.js';
import { snapshot, tray, undoExtras } from './panels.js';
import { OPS } from '../engine/world.js';
import { marcadoresDe, nuevoMarcador, quitar } from '../game/marcadores.js';
import { options } from './options.js';
import { prescindible as garrapato } from '../game/kommandos.js';
import { prescindibleCC } from '../game/canoptico.js';
import { llegoDespues, sinCaer, vueltas } from '../game/skaven.js';
import { cuentaComoBaja } from '../game/fellgor.js';
import { esDronXV } from '../game/xv26.js';
// Prescindible (Garrapato Bomba), Constructo prescindible (Combatiente Macrocito del Círculo Canóptico) y los drones de las Exoarmaduras XV26
export const prescindible = o => garrapato(o) || prescindibleCC(o) || esDronXV(o);
import { controlDeTodos } from '../engine/objetivos.js';
import { COL_ASES, OCULTO, alNuevoPI, asesinatoPorPI, decidirOp, misionNueva, prepararOp, puntuarFinPI, pvAsesinato, pvCrit, pvPrimaria, pvTac, sumarCrit } from '../game/misiones.js';
import { papelesActuales, puntuarFinBatallaMision, puntuarTacticasFinPI, registrarMisionJuego } from './misionjuego.js';
import { MAZO_2025, OPS_CRITICAS } from '../data/misiones.js';
import { faltanParaGrado, gradoDeBajas } from '../game/killop.js';

const COLS = T.operaciones.cols;
const blankScore = () => [0, 1].map(() => [0, 1, 2, 3].map(() => [0, 0, 0]));
// notes: each side's status cards on the board edges ({h header, m main, s small text,
// by: the side that last changed it, when not its own}); noteEdit: "own" or "any" side may edit them
// score: la hoja a mano («Editar»); mision: la operación crítica y sus PV automáticos (src/game/misiones.js)
export const opsState = { set: 0, crit: null, tac: [null, null], primary: [null, null], score: blankScore(),
                          notes: [[], []], noteEdit: "own",
                          pvObj: [[0, 0, 0, 0], [0, 0, 0, 0]],   // modo sencillo: PV por controlar objetivos, por bando y PI
                          mision: misionNueva() };
const listeners = [];
export const onOpsChange = fn => listeners.push(fn);
export const cambiado = () => changed();
function changed(render = true) {
  // los PV de la bandeja salen de la misión y de la hoja (antes de usarlas, los contadores de la bandeja son manuales)
  actualizarPV();
  if (render) renderOps();
  renderAll();
  for (const fn of listeners) fn();
}
// los PV de la bandeja salen de la misión y de la hoja (antes de usarlas, los contadores de la bandeja son manuales)
function actualizarPV() {
  if (misionActual().op || scoreTotal(0) + scoreTotal(1) > 0 || opsState.primary.some(p => p !== null))
    for (const s of [0, 1]) tray.vp[s] = scoreTotal(s);
}
export const misionActual = () => opsState.mision || (opsState.mision = misionNueva());
const suma = l => (l || []).reduce((a, v) => a + (v | 0), 0);
// PV de asesinato de un bando: la nota de ahora (1 PV por nota, al momento); al final, la nota final más el extra
export const pvAses = side => misionActual().ases ? suma(misionActual().ases[side]) : (OPS.length ? gradoActual(side) : 0);
// los PV de asesinato de cada PI (las notas ganadas o perdidas en él)
export const asesPorPI = side => asesinatoPorPI(misionActual(), side, OPS.length ? gradoActual(side) : 0, tray.tp);
// end-of-game total: the Primary op's VP count again, halved and rounded up
export function scoreTotal(side) {
  const rows = opsState.score[side], sum = c => rows.reduce((a, r) => a + r[c], 0);
  const m = misionActual(), crit = pvCrit(m, opsState.score, side), ases = sum(COL_ASES) + pvAses(side);
  const porCol = [crit, pvTac(m, opsState.score, side), ases];
  return porCol[0] + porCol[1] + porCol[2] + pvPrimaria(primariaQueCuenta(side), porCol) + pvObjetivos(side);
}
// la operación primaria que ya suma: la del gambito, al final de la batalla; la apuntada a mano en el panel, siempre
export function primariaQueCuenta(side) {
  const m = misionActual(), g = m.prim ? m.prim[side] : null;
  if (g === OCULTO) return null;   // en línea: la del rival aún no llegó
  if (g !== null && g !== undefined) return m.primRev ? g : null;
  return opsState.primary[side];
}
// De dónde salen los PV de un bando (pantalla de fin y hoja «Misión»)
export function desglosePV(side) {
  const m = misionActual(), rows = opsState.score[side], sum = c => rows.reduce((a, r) => a + r[c], 0);
  const porPI = ((opsState.pvObj && opsState.pvObj[side]) || [0, 0, 0, 0]).map(v => v | 0);
  const [nota, bono] = (m.ases && m.ases[side]) || [OPS.length ? gradoActual(side) : 0, 0];
  const critica = pvCrit(m, opsState.score, side), tactica = pvTac(m, opsState.score, side), asesinato = sum(COL_ASES) + nota + bono;
  const p = primariaQueCuenta(side), primaria = pvPrimaria(p, [critica, tactica, asesinato]);
  return { porPI, objetivos: suma(porPI), critica, tactica, asesinato, nota, bono, primaria, primCol: p, op: m.op, tac: m.tac && m.tac[side] !== OCULTO ? m.tac[side] : null, sencillo: !!m.sencillo };
}
export const pvObjetivos = side => ((opsState.pvObj && opsState.pvObj[side]) || []).reduce((a, v) => a + (v | 0), 0);
export const currentSet = () => TTS_OPS.sets[opsState.set] || TTS_OPS.sets[0];
// replace from the network (already cleaned). Si llega la operación crítica recién decidida, se muestra el mazo.
let alRevelar = () => {};
export const setAlRevelar = fn => { alRevelar = fn; };
export function setOpsState(o, revelar = true) {
  const antes = misionActual().op;
  Object.assign(opsState, o);
  renderOps();
  if (revelar && !antes && misionActual().op) alRevelar(misionActual());
}

/* ---------- card images: one cell cut from the card sheet ---------- */
const cut = new Map();
export function cardImage(c) {
  const key = `${c.sheet}#${c.i}`;
  if (!cut.has(key)) cut.set(key, cachedFetch(c.sheet).then(r => r.blob()).then(createImageBitmap).then(img => {
    const w = img.width / c.cols, h = img.height / c.rows, col = c.i % c.cols, row = Math.floor(c.i / c.cols);
    const cv = document.createElement("canvas"); cv.width = Math.round(w); cv.height = Math.round(h);
    cv.getContext("2d").drawImage(img, col * w, row * h, w, h, 0, 0, cv.width, cv.height);
    return new Promise(res => cv.toBlob(b => res(URL.createObjectURL(b)), "image/jpeg", 0.92));
  }));
  return cut.get(key);
}
// <img> placeholders get their picture when it arrives. Solo las que se ven: con el panel cerrado (o la lista plegada) no se
// baja ninguna carta; al empezar la partida son decenas de MB que le quitaban la red a las miniaturas y a la mesa 3D.
let vigia = null;
function fillImages(box) {
  const poner = im => {
    const c = cardFrom(im.dataset.card);
    if (c) cardImage(c).then(u => { im.src = u; im.classList.add("ready"); }, () => { im.alt = T.operaciones.noDisponible; });
  };
  const todas = box.querySelectorAll("img[data-card]");
  if (vigia) vigia.disconnect();
  if (typeof IntersectionObserver !== "function") { todas.forEach(poner); return; }
  vigia = new IntersectionObserver((l, o) => { for (const e of l) if (e.isIntersecting) { o.unobserve(e.target); poner(e.target); } }, { rootMargin: "200px" });
  todas.forEach(im => vigia.observe(im));
}
function cardFrom(ref) {
  const [kind, i] = ref.split(":"), set = currentSet();
  if (kind === "tac") return set.tac[+i];
  if (kind === "crit") return set.crit[+i];
  if (kind === "kill") return set.kill;
  if (kind === "extra") return set.extras[+i];
  if (kind === "eq") return TTS_OPS.equipment[+i];
  return null;
}
const cardImg = (ref, title, cls = "") => `<img class="cardthumb ${cls}" data-card="${ref}" alt="${title}" title="${T.operaciones.ampliar(title)}">`;
function showCard(ref) {
  const c = cardFrom(ref);
  if (!c) return;
  let ov = document.getElementById("cardview");
  if (!ov) {
    ov = document.createElement("div"); ov.id = "cardview";
    ov.onclick = () => ov.remove();
    document.body.appendChild(ov);
  }
  ov.innerHTML = `<figure><img alt="${c.name}"><figcaption>${c.name}${c.text ? " — " + c.text.replace(/</g, "&lt;") : ""}${T.operaciones.cerrarCarta}</figcaption></figure>`;
  cardImage(c).then(u => { ov.querySelector("img").src = u; });
}

/* ---------- markers on the table ---------- */
// Las fichas y los objetivos colocados son marcadores de tray.marcadores (src/game/marcadores.js): tipo 'ficha'
// (datos.k = índice en el catálogo de fichas) y tipo 'objetivo' (solo cuentan con la opción de objetivos colocables).
let markerPick = null;          // token index (o 'objetivo') waiting to be placed
const fichasPuestas = () => [...marcadoresDe('ficha', tray.marcadores), ...(options.objetivosColocables === 'si' ? marcadoresDe('objetivo', tray.marcadores) : [])];
const nombreDe = m => m.tipo === 'objetivo' ? T.marcadores.objetivo : (TTS_OPS.tokens[m.datos && m.datos.k] ? TTS_OPS.tokens[m.datos.k].name : "?");
export function placeMarkerAt(x, y) {
  if (markerPick === null) return false;
  snapshot();
  const k = markerPick, lista = tray.marcadores || [];
  const m = k === 'objetivo' ? nuevoMarcador('objetivo', x, y, {}, lista) : nuevoMarcador('ficha', x, y, { datos: { k } }, lista);
  if (m) { tray.marcadores = [...lista, m]; logLine(T.operaciones.colocado(k === 'objetivo' ? T.marcadores.objetivo : TTS_OPS.tokens[k].name)); }
  else logLine(T.operaciones.mesaLlena);
  markerPick = null; state.mode = null; hint(HINT0);
  changed();
  return true;
}
export function markerMode() { return markerPick !== null; }

/* ---------- the panel ---------- */
const alPintar = [];
export const alPintarOps = fn => alPintar.push(fn);
let mine = () => true, host = () => true;
let undoRegistrado = false;
export function wireOps(mayEditSide, maySetUp) {
  if (mayEditSide) mine = mayEditSide;
  if (maySetUp) host = maySetUp;
  if (!undoRegistrado) { undoRegistrado = true; undoExtras.push({ get: () => JSON.parse(JSON.stringify(opsState)), set: o => { Object.assign(opsState, o); renderOps(); } }); }
  renderOps();
}
export function renderOps() {
  const box = document.getElementById("opsbox");
  if (!box) return;
  const set = currentSet(), dis = ok => ok ? "" : " disabled";
  const opt = (list, sel) => `<option value="">—</option>` + list.map((c, i) => `<option value="${i}"${sel === i ? " selected" : ""}>${c.name}</option>`).join("");
  const side = s => {
    const tac = opsState.tac[s], p = opsState.primary[s];
    return `<div class="opside"><b style="color:${TEAMCOL[s]}">${TEAMNAME[s]}</b>
      <label>${T.operaciones.tactica} <select class="optac" data-s="${s}"${dis(mine(s))}>${opt(set.tac, tac)}</select></label>
      <label title="${T.operaciones.primariaTitulo}">${T.operaciones.primaria}
        <select class="opprim" data-s="${s}"${dis(mine(s))}><option value="">—</option>${COLS.map((n, i) => `<option value="${i}"${p === i ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      ${tac !== null ? cardImg("tac:" + tac, set.tac[tac].name) : ""}</div>`;
  };
  const scoreRows = [0, 1, 2, 3].map(tp => `<tr><th>${T.hud.pi(tp + 1)}</th>${[0, 1].map(s => COLS.map((_, c) =>
    `<td><input type="number" min="0" max="9" class="opvp" data-s="${s}" data-tp="${tp}" data-c="${c}" value="${opsState.score[s][tp][c] || ""}"${dis(mine(s))}></td>`).join("")).join("")}</tr>`).join("");
  box.innerHTML = `
    <div class="btnrow oprow">
      <label>${T.operaciones.temporada} <select id="opset"${dis(host())}>${TTS_OPS.sets.map((x, i) => `<option value="${i}"${i === opsState.set ? " selected" : ""}>${x.name}</option>`).join("")}</select></label>
      <label>${T.operaciones.critica} <select id="opcrit"${dis(host())}>${opt(set.crit, opsState.crit)}</select></label>
      <button class="mini" id="opcritrnd"${dis(host())} title="${T.operaciones.robarTitulo}">${T.operaciones.robar}</button>
    </div>
    <div class="cardrow">
      ${opsState.crit !== null ? cardImg("crit:" + opsState.crit, set.crit[opsState.crit].name) : ""}
      ${set.kill ? cardImg("kill:0", T.operaciones.eliminacion) : ""}
    </div>
    <div class="opsides">${side(0)}${side(1)}</div>
    <table class="opscore"><thead>
      <tr><th></th><th colspan="3" style="color:${TEAMCOL[0]}">${TEAMNAME[0]}</th><th colspan="3" style="color:${TEAMCOL[1]}">${TEAMNAME[1]}</th></tr>
      <tr><th></th>${[0, 1].map(() => COLS.map(n => `<th>${n}</th>`).join("")).join("")}</tr></thead>
      <tbody>${scoreRows}</tbody>
      <tfoot><tr><th>${G.pv.abrev}</th><td colspan="3"><b>${scoreTotal(0)}</b></td><td colspan="3"><b>${scoreTotal(1)}</b></td></tr></tfoot></table>
    ${set.extras.length ? `<details><summary>${T.operaciones.iniciativa}</summary><div class="cardrow">${set.extras.map((c, i) => cardImg("extra:" + i, c.name, "small")).join("")}</div></details>` : ""}
    <details><summary>${T.operaciones.equipo}</summary><div class="cardrow">${TTS_OPS.equipment.map((c, i) => cardImg("eq:" + i, c.name, "small")).join("")}</div></details>
    <details${fichasPuestas().length || markerPick !== null ? " open" : ""}><summary>${T.operaciones.marcadores(fichasPuestas().length)}</summary>
      <div class="tokrow">${TTS_OPS.tokens.map((t, i) => `<button class="tok${markerPick === i ? " active" : ""}" data-k="${i}" title="${T.operaciones.marcadorTitulo(t.name)}"${dis(mine(0) || mine(1))}><img loading="lazy" ${descargasEnPausa() ? "data-src" : "src"}="${t.img}" alt="${t.name}" crossorigin="anonymous"></button>`).join("")}</div>
      ${options.objetivosColocables === 'si' ? `<button class="mini${markerPick === 'objetivo' ? " active" : ""}" id="opobjetivo" title="${T.operaciones.objetivoTitulo}"${dis(host())}>${T.operaciones.objetivoBoton}</button>` : ""}
      ${fichasPuestas().length ? `<div class="toklist">${fichasPuestas().map(m => `<span>${nombreDe(m)} <button class="mini" data-rm="${m.id}" title="${T.operaciones.quitar}"${dis(mine(0) || mine(1))}>×</button></span>`).join(" ")}</div>` : ""}
    </details>
    ${misionActual().sencillo ? `<div class="hint">${T.puntosObjetivos.resumen(TEAMNAME[0], pvObjetivos(0), TEAMNAME[1], pvObjetivos(1))}</div>` : ""}
    <div class="hint">${T.mision.editarNota}</div>
    <div class="hint">${T.operaciones.nota}</div>`;
  if (!descargasEnPausa()) fillImages(box);   // con las pantallas de inicio abiertas no se baja nada (se pinta al empezar)
  for (const fn of alPintar) fn();            // la hoja «Misión» (src/ui/misiones.js)
  box.querySelectorAll("img[data-card]").forEach(im => im.onclick = () => showCard(im.dataset.card));
  const sel = (q, fn) => { const e = box.querySelector(q); if (e) e.onchange = () => fn(e.value); };
  sel("#opset", v => { snapshot(); Object.assign(opsState, { set: +v, crit: null, tac: [null, null] }); changed(); });
  sel("#opcrit", v => { snapshot(); opsState.crit = v === "" ? null : +v; if (v !== "") logLine(T.operaciones.criticaLog(set.crit[+v].name)); changed(); });
  box.querySelector("#opcritrnd").onclick = () => {
    snapshot(); opsState.crit = Math.floor(Math.random() * set.crit.length);
    logLine(T.operaciones.robada(set.crit[opsState.crit].name)); changed();
  };
  box.querySelectorAll(".optac").forEach(e => e.onchange = () => {
    snapshot(); opsState.tac[+e.dataset.s] = e.value === "" ? null : +e.value;
    if (e.value !== "") logLine(T.operaciones.tacticaLog(TEAMNAME[+e.dataset.s], set.tac[+e.value].name));
    changed();
  });
  box.querySelectorAll(".opprim").forEach(e => e.onchange = () => { snapshot(); opsState.primary[+e.dataset.s] = e.value === "" ? null : +e.value; changed(); });
  box.querySelectorAll(".opvp").forEach(e => e.onchange = () => {
    setScore(+e.dataset.s, +e.dataset.tp, +e.dataset.c, e.value, false);
    box.querySelector("tfoot").innerHTML = `<tr><th>VP</th><td colspan="3"><b>${scoreTotal(0)}</b></td><td colspan="3"><b>${scoreTotal(1)}</b></td></tr>`;
  });
  box.querySelectorAll(".tok").forEach(b => b.onclick = () => {
    markerPick = markerPick === +b.dataset.k ? null : +b.dataset.k;
    state.mode = markerPick === null ? null : "marker";
    hint(markerPick === null ? HINT0 : T.operaciones.colocar(TTS_OPS.tokens[markerPick].name));
    renderOps();
  });
  const bo = box.querySelector("#opobjetivo");
  if (bo) bo.onclick = () => {
    markerPick = markerPick === 'objetivo' ? null : 'objetivo';
    state.mode = markerPick === null ? null : "marker";
    hint(markerPick === null ? HINT0 : T.operaciones.colocar(T.marcadores.objetivo));
    renderOps();
  };
  box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
    snapshot(); tray.marcadores = quitar(tray.marcadores, +b.dataset.rm); changed();
  });
}
// one box of the score sheet (this panel's or the board overlay's)
export const mayScore = s => mine(s);
export function setScore(s, tp, c, value, render = true) {
  const v = Math.max(0, Math.min(9, value | 0));
  snapshot(); opsState.score[s][tp][c] = v;
  logLine(T.operaciones.puntos(TEAMNAME[s], tp + 1, c, v, scoreTotal(s)));
  changed(render);
}
// status cards: your own side's, or both when the host has said anyone may edit them
export const mayNote = s => opsState.noteEdit === "any" ? mine(0) || mine(1) : mine(s);
export const mayNoteSetUp = () => host();
export function setNotes(s, list, line) {
  snapshot(); opsState.notes[s] = list.slice(0, 12);   // the host keeps 12 a side (protocol.js)
  if (line) logLine(line);
  changed(false);
}
export function setNoteEdit(v) {
  snapshot(); opsState.noteEdit = v === "any" ? "any" : "own";
  logLine(T.operaciones.quienEdita(opsState.noteEdit === "any"));
  changed(false);
}
/* ---------- operación de asesinato: 1 PV por nota al momento; al final, +1 a la nota más alta ---------- */
// agentes de cada bando al empezar la batalla, y los que ya cayeron
// el Garrapato Bomba (Prescindible) no cuenta ni al empezar ni al quedar incapacitado
// (los Guerreros de ¡Sálvese quien pueda!, de la Marea Skaven, no estaban al empezar)
const inicial = s => OPS.filter(o => o.team === s && !prescindible(o) && !llegoDespues(o)).length;
// Furia asesina: el Expoliagor con ficha ya cuenta como incapacitado para el rival (cuentaComoBaja)
const caidos = s => OPS.filter(o => o.team === s && cuentaComoBaja(o) && !prescindible(o) && !sinCaer(o) && !o.volvioSK).length + vueltas(s);      // Marea Skaven: quien huyó no cayó, y quien volvió ya contó
// la nota de asesinato que lleva `s` y cuántas bajas le faltan para la siguiente
export const gradoActual = s => gradoDeBajas(inicial(1 - s), caidos(1 - s));
export const faltanNota = s => faltanParaGrado(inicial(1 - s), caidos(1 - s));

// Fin de la batalla: la nota de asesinato queda fija y, tras el 4.º PI, 1 PV más para el bando con la nota más alta
// (misión.ases). Solo una vez.
export function puntuarKillOp(conBono) {
  const m = misionActual();
  if (m.ases || !OPS.length) return;
  puntuarFinBatallaMision();   // marcadores cargados; se revelan la táctica y la primaria
  m.ases = pvAsesinato([inicial(0), inicial(1)], [caidos(0), caidos(1)], conBono);
  for (const s of [0, 1]) {
    const [g, b] = m.ases[s];
    logLine(T.operaciones.puntosGrado(TEAMNAME[s], g, g + b, !!b), g + b > 0);
  }
  changed();
}
// Antes de pintar (board.js): si la nota de asesinato de un bando cambió (una baja, o un agente que vuelve a la mesa), se
// avisa en el registro y los PV de la bandeja se ponen al día al momento.
export function vigilarAsesinato() {
  const m = misionActual();
  if (m.ases || !OPS.length || state.replay) return;
  if (!m.notaVista) m.notaVista = [0, 0];
  let cambio = false;
  for (const s of [0, 1]) {
    const g = gradoActual(s), antes = m.notaVista[s] | 0;
    if (g === antes) continue;
    m.notaVista[s] = g; cambio = true;
    if (!tray.pve) logLine(T.mision.logNota(TEAMNAME[s], g, g - antes), g > antes);
  }
  if (cambio) actualizarPV();
}
/* ---------- final de cada PI: la operación crítica y, en modo sencillo, 1 PV por objetivo controlado ---------- */
// `tp` es el PI que termina (1–4). Devuelve los PV que ganó cada bando en este PI (para el aviso).
export function puntuarFinDePI(tp) {
  const m = misionActual(), i = Math.max(0, Math.min(3, (tp | 0) - 1));
  const ctl = controlDeTodos(), ganados = [0, 0];
  if (!opsState.pvObj) opsState.pvObj = [[0, 0, 0, 0], [0, 0, 0, 0]];
  if (m.op && OPS_CRITICAS[m.op] && OPS_CRITICAS[m.op].auto) {
    const r = puntuarFinPI(m, tp, ctl.map(c => ({ id: c.obj.id, controla: c.controla, apl: c.apl })));
    for (const s of [0, 1]) if (r.pv[s] > 0) {
      const v = sumarCrit(m, opsState.score, s, tp, r.pv[s]);
      logLine(T.mision.logFinPI(TEAMNAME[s], T.mision.ops[m.op].nombre, v, (T.mision.logCuenta[m.op] || T.mision.logCuenta.otra)(r.cuenta[s])), v > 0);
    }
  }
  puntuarTacticasFinPI(tp);   // la operación táctica de cada bando (operaciones aprobadas)
  if (m.sencillo && ctl.length) for (const s of [0, 1]) {   // modo sencillo (no oficial)
    const suyos = ctl.filter(c => c.controla === s).map(c => c.obj.id);
    opsState.pvObj[s][i] = suyos.length;
    logLine(T.puntosObjetivos.log(TEAMNAME[s], tp, suyos), suyos.length > 0);
  }
  // la nota de asesinato de cada bando al terminar este PI (para el desglose por PI)
  if (OPS.length) { if (!m.notaFin) m.notaFin = [[null, null, null, null], [null, null, null, null]]; for (const s of [0, 1]) m.notaFin[s][i] = gradoActual(s); }
  for (const s of [0, 1]) ganados[s] = m.pv[s][i] + ((m.pvTac || [[], []])[s][i] | 0) + (m.sencillo ? opsState.pvObj[s][i] : 0) + (opsState.score[s][i] || []).reduce((a, v) => a + v, 0)
    + asesPorPI(s)[i];
  changed();
  return ganados;
}
// Empieza un PI nuevo: los objetivos dejan de transmitir y se pueden volver a saquear
export function misionNuevoPI() { alNuevoPI(misionActual()); changed(); }
// Partida nueva: hoja de puntos en blanco y la misión elegida en el inicio (la crítica se decide en el 1.er PI)
export function reiniciarPuntos(modo, sencillo, tac = null) {
  const m = misionActual();
  Object.assign(opsState, { score: blankScore(), pvObj: [[0, 0, 0, 0], [0, 0, 0, 0]], crit: null, tac: [null, null], primary: [null, null],
    mision: misionNueva(modo || m.modo, sencillo ?? m.sencillo) });
  if (Array.isArray(tac) && opsState.mision.modo === 'aprobadas') opsState.mision.tac = [0, 1].map(s => tac[s] || null);   // las tácticas del paso «Misión»
  delete opsState.killop; delete opsState.pvBajas;
  tray.vp = [0, 0];
  changed();
}
// La operación crítica sale ahora (1D3 de quien tiene la iniciativa, o una carta del mazo 2025). Devuelve la misión.
export function decidirCritica(quien, dado) {
  const m = misionActual();
  if (m.op) return null;
  snapshot();
  decidirOp(m, quien, dado);
  prepararOp(m, papelesActuales());   // el papel de cada objetivo (central y de cada jugador) y el orbe en el central
  opsState.set = MAZO_2025; opsState.crit = OPS_CRITICAS[m.op].tts;   // la carta, en el panel de siempre
  logLine(T.mision.logDecidida(TEAMNAME[quien] || "", T.mision.ops[m.op].nombre, m.tirada, m.modo), true);
  changed();
  return m;
}

/* ---------- acciones de misión: las de la crítica, la táctica de cada bando y Recoger / Dejar marcador ---------- */
// (al conectar la interfaz: los módulos se cargan en ciclo). La lógica está en misionjuego.js.
export function registrarAccionesMision() {
  antesDePintar.push(vigilarAsesinato);   // la nota de asesinato da sus PV al momento
  registrarMisionJuego();
}
export { hacerAccionMision, objetivosControlados } from './misionjuego.js';
// Esc / another mode clears a pending marker
export function cancelMarker() { if (markerPick !== null) { markerPick = null; renderOps(); } }
export { blankScore };
// undo covers the ops and score too
// (se registra al conectar la interfaz, wireOps: panels.js puede no estar cargado aún por los ciclos de módulos)
