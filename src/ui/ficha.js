/**
 * La ficha completa de un agente, en una hoja que no bloquea la mesa (index.html, dialog#ficha; de pie sube desde abajo,
 * acostado y en escritorio es un panel a la izquierda: src/hud.css). Arriba, fijos, el retrato, el nombre y las heridas; luego
 * los atributos, una placa por arma (sus reglas se tocan para leer qué hacen) y las habilidades con su icono (se tocan para
 * leerlas enteras). Se abre con el retrato de la franja o con doble toque en la barra del despliegue (despliegue.js).
 */
import { G, T, pulg, queHaceRegla, traducirRegla } from '../i18n/es.js';
import { TEAMCOL, TEAMCOL_LT, TEAMNAME, WPN } from '../config.js';
import { effHit, effSave, isInjured } from '../engine/dice.js';
import { RULES } from '../rules/index.js';
import { teamOf } from '../view3d/units.js';
import { agentePorPoner, queEs } from './despliegue.js';
import { KINDS } from '../engine/world.js';
import { UNICAS, unicasDe } from '../game/unicas.js';
import { state } from '../state.js';
import { comandoPorId, opcionesDe } from '../data/teams/index.js';
import { tacticasDe } from './ardides.js';
import { asterismosActivos, formacion } from './saurios-plan.js';
import { ICONO } from './iconos.js';
import { iconoArmaDe, nombreArma } from './armas.js';
import { armaAhora } from './agentesel.js';
import { nombreBase, sprite } from './sprites.js';
import { cara } from './pantalla-fin.js';
import { equipoDelAgente } from '../game/equipo.js';
import { tray } from './panels.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Todo lo que sabe hacer el agente: [{ id (el del dibujo), nombre, texto, pa, nota }]
function habilidades(op, perfil) {
  const F = T.fichaDatos, fuera = [], c = perfil.comando && comandoPorId(perfil.comando);
  if (perfil.astartes) fuera.push({ id: "Astartes", nombre: F.astartes, texto: perfil.astartesBolter ? F.astartesBolterDesc : perfil.astartesPlasma ? F.astartesPlasmaDesc : F.astartesDesc });
  const reglas = F.reglasAgente[perfil.comando + ":" + perfil.clave] || [], vistas = new Set(reglas.map(r => nombreBase(r[0]).toLowerCase()));
  for (const id of unicasDe(op)) {
    const u = T.unicas[id], d = UNICAS[id];
    if (u && d && u.nombre && !vistas.has(nombreBase(u.nombre).toLowerCase())) fuera.push({ id, nombre: u.nombre, texto: u.desc || "", pa: d.pa });
  }
  for (const r of reglas) fuera.push({ id: r[0], nombre: r[0], texto: r[1], nota: r[2] ? F.noImplementada : "" });
  if (c && c.tacticas) for (const id of tacticasDe(op)) fuera.push({ id, nombre: c.tacticas.find(x => x.id === id).nombre, texto: (T.tacticas.desc || {})[id] || "", nota: T.tacticas.ficha });
  // lo elegido al formar el comando, si cambia algo (una configuración de armas sin texto ya se ve en sus armas)
  for (const d of opcionesDe(op)) if (T.faccion.desc[d.id]) fuera.push({ id: d.id, nombre: d.nombre, texto: T.faccion.desc[d.id], nota: d.pendiente ? T.faccion.pendiente : F.opcion });
  // la Formación y los Asterismos activos (Saurios de Lustria)
  const f = perfil.comando === "3272457903" ? formacion(op.team) : null, Z = T.saurios;
  if (f) fuera.push({ id: f, nombre: Z.formacion[f].nombre, texto: Z.fichaActivos(asterismosActivos(op.team).map(id => Z.asterismo[id].nombre)), nota: Z.ficha });
  return fuera;
}
// Lo que le da el equipo de facción del comando, con las reglas ya en uso (las granadas salen en sus armas y acciones)
export const equipoEnFicha = op => { const p = KINDS[op.kind] || {};
  return equipoDelAgente((tray.equipoFaccion || [])[op.team], p, p.clave, (op.weapons || []).filter(k => WPN[k]).map(k => WPN[k].name)).filter(id => T.equipo.nombre[id])
    .map(id => ({ id: T.equipo.nombre[id], nombre: T.equipo.nombre[id], texto: T.equipo.desc[id] || "" })); };
const tramo = pct => pct <= 33 ? "crit" : pct <= 66 ? "dano" : "";

export function abrirFicha(op) {
  const dlg = document.getElementById("ficha");
  if (!dlg || !op) return;
  const t = teamOf(op.team), F = T.fichaDatos, perfil = KINDS[op.kind] || {}, enMesa = op.deployed !== false;
  const heridas = !enMesa ? op.maxW : op.alive ? op.wounds : 0, pct = Math.round(100 * heridas / op.maxW);
  const stats = [
    [ICONO.statMov, G.movimiento.es, pulg(RULES.moves.primary.allow(op))],
    [ICONO.habilidad, G.lpa.abrev, op.apl],
    [ICONO.statSalv, G.salvacion.es, `${enMesa ? effSave(op) : op.save}+`],
  ];
  const arma = (k, n) => {
    const { w, ganadas } = enMesa && op.alive ? armaAhora(op, WPN[k]) : { w: WPN[k], ganadas: [] };
    const reglas = w.rules.map(r => `<button class="fi-regla${ganadas.includes(r) ? " ganada" : ""}" data-regla="${esc(r)}" aria-expanded="false">${ganadas.includes(r) ? "+ " : ""}${esc(traducirRegla(r))}</button>`).join("");
    return `<article class="fi-arma${op.weapon === k && enMesa ? " mano" : ""}"><header>${iconoArmaDe(op, w)}<div><b>${nombreArma(w)}</b><small>${w.type === "R" ? F.distancia : F.combate}</small></div>` +
      `<dl><div><dt>${G.ataques.abrev}</dt><dd>${w.atk}</dd></div><div><dt>${G.impactar.abrev}</dt><dd>${effHit(op, w)}+</dd></div><div><dt>${G.dano.abrev}</dt><dd>${w.dmgN}/${w.dmgC}</dd></div></dl></header>` +
      (reglas ? `<div class="fi-reglas">${reglas}</div><p class="fi-que" hidden></p>` : "") + "</article>";
  };
  const hab = h => `<details class="fi-hab"><summary>${sprite(h.id, perfil.comando)}<span><b>${esc(h.nombre)}</b>${h.nota ? `<em>${esc(h.nota)}</em>` : ""}<i>${esc(h.texto)}</i></span>` +
    `${h.pa !== undefined ? `<u class="ar-coste" title="${h.pa} ${G.pa.abrev}" aria-label="${h.pa} ${G.pa.abrev}">${h.pa}</u>` : ""}</summary></details>`;
  const armas = (op.weapons || []).filter(k => WPN[k]), habs = habilidades(op, perfil), deEquipo = equipoEnFicha(op);
  const estado = enMesa && !op.alive ? F.caido : enMesa && isInjured(op) ? F.lesionado : "";
  dlg.style.setProperty("--eq", TEAMCOL[op.team]);
  dlg.style.setProperty("--eqlt", TEAMCOL_LT[op.team]);
  dlg.innerHTML = `
    <header class="fi-cab">
      <div class="fi-escudo">${cara(op, perfil.comando)}<span class="as-id">${esc(op.id)}</span></div>
      <div class="fi-tit"><h2 id="fichatitulo">${esc(queEs(op))}</h2>
        <p>${perfil.lider ? `<span class="as-lider">${F.lider}</span>` : ""}${esc(t ? t.name : TEAMNAME[op.team])}${estado ? `<em>${estado}</em>` : ""}</p>
        <div class="fi-vida" aria-label="${esc(T.agenteSel.heridasAria(heridas, op.maxW))}"><span class="as-barra"><i class="${tramo(pct)}" style="width:${pct}%"></i></span><b>${heridas}/${op.maxW}</b></div></div>
      <button class="fi-x" data-cerrar="1" aria-label="${F.cerrar}">${ICONO.cerrar}</button>
    </header>
    <div class="fi-cuerpo">
      <div class="fi-stats">${stats.map(([i, k, v]) => `<div>${i}<b>${v}</b><span>${k}</span></div>`).join("")}</div>
      ${armas.length ? `<h3>${F.armas}<small>${F.tocaRegla}</small></h3>${armas.map(arma).join("")}` : ""}
      ${habs.length ? `<h3>${F.habilidades}</h3>${habs.map(hab).join("")}` : ""}
      ${deEquipo.length ? `<h3>${F.equipo}<small>${F.equipoNota}</small></h3>${deEquipo.map(hab).join("")}` : ""}
      ${perfil.comando ? `<button class="mu-btn fi-faccion" data-reglas="${op.team}">${ICONO.habilidad}<span>${T.reglasComando.ver}</span></button>` : `<p class="fi-nota">${F.provisional}</p>`}
    </div>`;
  tocadaDesdeQueAbrio = false;
  if (!dlg.open) dlg.show();
}
// Tocar una regla de arma: su explicación debajo; otro toque la cierra
function explicarRegla(b) {
  const caja = b.closest(".fi-arma").querySelector(".fi-que"), abrir = b.getAttribute("aria-expanded") !== "true";
  for (const x of b.parentElement.children) x.setAttribute("aria-expanded", "false");
  b.setAttribute("aria-expanded", String(abrir));
  caja.hidden = !abrir;
  if (abrir) caja.textContent = (b.classList.contains("ganada") ? `${T.agenteSel.ahora} esta regla, ${T.agenteSel.ganada}. ` : "") + queHaceRegla(b.dataset.regla);
}
// Al soltar una pulsación larga el navegador genera un clic sobre el fondo de la ficha recién
// abierta: solo cierra un toque que haya empezado después de abrirla.
let tocadaDesdeQueAbrio = false;

export function wireFicha() {
  const dlg = document.getElementById("ficha");
  if (!dlg) return;
  // "Ver ficha" en las acciones del agente seleccionado (panels.js lo pinta; aquí se atiende para
  // no importar ficha.js desde panels.js, que crearía un ciclo de módulos)
  document.addEventListener("click", ev => {
    if (ev.target.closest && ev.target.closest("#verficha, .verficha")) { const op = agentePorPoner() || state.sel; if (op) abrirFicha(op); }
  });
  dlg.addEventListener("pointerdown", () => { tocadaDesdeQueAbrio = true; });
  // no es modal: Escape o un toque fuera (que no sea el retrato que la abre) la cierran
  document.addEventListener("keydown", ev => { if (ev.key === "Escape" && dlg.open) dlg.close(); });
  document.addEventListener("pointerdown", ev => { if (dlg.open && !ev.target.closest("#ficha, .verficha, #avisos")) dlg.close(); });
  dlg.addEventListener("click", ev => {
    if (!tocadaDesdeQueAbrio) return;
    const regla = ev.target.closest("[data-regla]");
    if (regla) { explicarRegla(regla); return; }
    // ✕, "Cerrar" o tocar fuera de la ficha (el fondo del diálogo) la cierran
    if (ev.target === dlg || ev.target.closest("[data-cerrar]")) dlg.close();
  });
}
