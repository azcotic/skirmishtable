/**
 * El marcador de la franja de arriba (index.html #hudtop): el emblema y los PV de cada bando y el punto de inflexión
 * en medio, en una placa pequeña. Con un agente seleccionado se encoge bajo el menú ☰ (src/hud.css). Tocarlo abre la
 * hoja de puntuación (PV de crítica, táctica y asesinato por punto de inflexión, y PM) sobre la mesa (#hudsheet).
 * El estado de cada agente (heridas, PA, si ya actuó) está sobre su ficha en la mesa (board.js), no aquí.
 */
import { G, T } from '../i18n/es.js';
import { state } from '../state.js';
import { TEAMCOL_LT, TEAMNAME } from '../config.js';
import { OPS } from '../engine/world.js';
import { alternasObligatorias, bandoEnTurno } from './turno.js';
import { enDespliegue } from '../engine/deploy.js';
import { mayPlay } from '../net/sync.js';
import { teamOf } from '../view3d/units.js';
import { renderAll } from './board.js';
import { logLine } from './dom.js';
import { snapshot, tray } from './panels.js';
import { mayScore, opsState, scoreTotal, setScore } from './ops.js';
import { renderStatusCards } from './statuscards.js';
import { renderDuelo } from './duelo.js';
import { emblemaDe } from './facciones.js';
import { comunionHUD } from './vespid.js';

const COLS = T.operaciones.cols;
let sheetOpen = false;

const teamName = s => (teamOf(s) && teamOf(s).name) || TEAMNAME[s];
const kills = s => OPS.filter(o => o.team !== s && !o.alive && o.deployed !== false).length;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/* ---------- marcador ---------- */
function lado(s) {
  const t = teamOf(s), e = t && emblemaDe(t.id);
  const com = comunionHUD(s);   // puntos de Comunión (Aguijones Alados Véspid)
  const enTurno = alternasObligatorias() && !enDespliegue(OPS) && bandoEnTurno() === s;
  return `<span class="mc-lado s${s}${enTurno ? " enturno" : ""}" style="--eqlt:${TEAMCOL_LT[s]}">` +
    `${com ? `<small class="mc-pm mc-com" title="${esc(com.titulo)}">${com.n}<i>${com.corto}</i></small>` : ""}<small class="mc-pm">${tray.cp[s]}<i>${G.pm.abrev}</i></small><span class="mc-emb${e ? ` emb-${e}` : ""}" aria-hidden="true"></span>` +
    `<b class="mc-pv">${tray.vp[s]}</b></span>`;
}
// otra cara del marcador (la campaña: src/pve/juego.js): () => { html, titulo } o null
export const marcadorPropio = { f: () => null };
function marcador() {
  const suyo = marcadorPropio.f();
  if (suyo) return `<button class="marcador pve" id="hudbug" title="${esc(suyo.titulo)}" aria-label="${esc(suyo.titulo)}"><span class="mc-lado s0" style="--eqlt:${TEAMCOL_LT[0]}"><small class="mc-pm">${tray.cp[0]}<i>${G.pm.abrev}</i></small></span>` +
    `<span class="mc-pi"><small>${G.puntoInflexion.abrev}</small><b>${tray.tp}</b></span>${suyo.html}</button>`;
  return `<button class="marcador" id="hudbug" aria-expanded="${sheetOpen}" title="${esc(T.hud.hojaTitulo)}" ` +
    `aria-label="${esc(T.hud.pi(tray.tp) + ". " + T.hud.marcadorAria(teamName(0), tray.vp[0], teamName(1), tray.vp[1]) + " " + T.hud.pm(tray.cp[0]) + " / " + T.hud.pm(tray.cp[1]) + [0, 1].map(s => (comunionHUD(s) || {}).titulo).filter(Boolean).map(t => ". " + t).join(""))}">` +
    `${lado(0)}<span class="mc-pi"><small>${G.puntoInflexion.abrev}</small><b>${tray.tp}</b></span>${lado(1)}</button>`;
}
function sheet() {
  const dis = ok => ok ? "" : " disabled";
  const head = () => COLS.map(c => `<th>${c}</th>`).join("");
  const rows = [0, 1, 2, 3].map(tp => `<tr class="${tp + 1 === tray.tp ? "now" : ""}"><th>${T.hud.pi(tp + 1)}</th>${[0, 1].map(s => COLS.map((_, c) =>
    `<td><input type="number" min="0" max="9" class="hudvp" data-s="${s}" data-tp="${tp}" data-c="${c}" value="${opsState.score[s][tp][c] || ""}"${dis(mayScore(s))}></td>`).join("")).join("")}</tr>`).join("");
  const cp = s => `<div class="hcpctl"><span style="color:${TEAMCOL_LT[s]}">${esc(teamName(s))}</span>` +
    `<button class="mini" data-cp="${s}" data-d="-1" aria-label="${T.hud.gastar}"${dis(mayPlay())}>−</button><b>${T.hud.pm(tray.cp[s])}</b>` +
    `<button class="mini" data-cp="${s}" data-d="1" aria-label="${T.hud.ganar}"${dis(mayPlay())}>+</button>` +
    `<span class="hkills" title="${T.hud.bajasTitulo}">${T.hud.bajas(kills(s))}</span></div>`;
  return `<div class="hsheethead"><b>${T.hud.hoja}</b><button class="mini" id="hudclose" aria-label="${T.hud.cerrar}">×</button></div>
    <div class="hcprow">${cp(0)}${cp(1)}</div>
    <table class="hscore"><thead>
      <tr><th></th><th colspan="3" style="color:${TEAMCOL_LT[0]}">${esc(teamName(0))}</th><th colspan="3" style="color:${TEAMCOL_LT[1]}">${esc(teamName(1))}</th></tr>
      <tr><th></th>${head()}${head()}</tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th>${G.pv.abrev}</th><td colspan="3"><b>${scoreTotal(0)}</b></td><td colspan="3"><b>${scoreTotal(1)}</b></td></tr></tfoot></table>
    <div class="hint">${T.hud.hojaNota}</div>`;
}

/* ---------- render and wiring ---------- */
export function renderHud() {
  const top = document.getElementById("hudtop"), sh = document.getElementById("hudsheet");
  if (!top) return;
  // solo se reescribe lo que cambió, para no perder la casilla de puntos que tiene el foco
  const t = marcador();
  if (top._html !== t) { top.innerHTML = t; top._html = t; }
  sh.hidden = !sheetOpen;
  if (sheetOpen && !sh.contains(document.activeElement)) sh.innerHTML = sheet();
  renderStatusCards();
  renderDuelo();
}
// cancelar la elección del blanco (vista previa del duelo)
export function cancelarDuelo() { state.target = null; state.lastShot = null; renderAll(); }

export function wireHud() {
  const top = document.getElementById("hudtop"), sh = document.getElementById("hudsheet");
  top.addEventListener("click", ev => { if (ev.target.closest("#hudbug")) { sheetOpen = !sheetOpen; renderHud(); } });
  sh.addEventListener("click", ev => {
    if (ev.target.closest("#hudclose")) { sheetOpen = false; renderHud(); return; }
    const b = ev.target.closest("[data-cp]");
    if (!b || !mayPlay()) return;
    const s = +b.dataset.cp, d = +b.dataset.d;
    if (tray.cp[s] + d < 0) return;
    snapshot(); tray.cp[s] += d;
    logLine(T.hud.logPM(esc(teamName(s)), d > 0, tray.cp[s]));
    sh.innerHTML = sheet(); renderAll();
  });
  sh.addEventListener("change", ev => {
    const e = ev.target.closest(".hudvp");
    if (!e) return;
    setScore(+e.dataset.s, +e.dataset.tp, +e.dataset.c, e.value);
    sh.innerHTML = sheet();
  });
  document.addEventListener("keydown", ev => { if (ev.key === "Escape" && sheetOpen) { sheetOpen = false; renderHud(); } });
}
