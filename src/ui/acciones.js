/**
 * Barra de acciones contextual (zona del pulgar, index.html #acciones).
 * Con un agente seleccionado: sus movimientos, orden, Apuntar, Disparar, Combatir y Terminar.
 * Sin selección: Fin del PI, Deshacer y Regla.
 *
 * No tiene lógica propia: cada botón es un reflejo de un botón de la ficha del agente
 * (panels.js) o del marcador (index.html), con su texto, título y estado, y al tocarlo pulsa
 * el original. Así las reglas de qué se puede hacer siguen en un solo lugar.
 */
import { state } from '../state.js';
import { T, pulg } from '../i18n/es.js';
import { TEAMCOL } from '../config.js';
import { retrato } from '../view3d/units.js';
import { aviso } from './dom.js';
import { renderHabilidades, alternarHabilidades } from './habilidades.js';

// [id del botón original, clase extra]
const DEL_AGENTE = [["mv-reposition", "mov"], ["mv-dash", "mov"], ["mv-charge", "mov"], ["ordbtn", ""],
  ["tgtbtn", ""], ["shootbtn", "fuerte"], ["fightbtn", "fuerte"], ["endact", ""]];
// ("ardidestiroteo": los ardides de tiroteo se eligen y cuestan PM, pero aún no tienen efecto)
const DE_LA_PARTIDA = [["endtp", ""], ["undo", ""], ["rulerbtn", ""], ["ardidestiroteo", ""], ["iasugerir", "ia"], ["iajugar", "ia"]];

let alQuitarSeleccion = () => {};
// 🪽 volar (Vuelo inmaterial): input.js dice si el agente seleccionado puede y si ya lo eligió
export const accionesHooks = { volar: () => false, volando: () => false, porQue: () => null };
// un modo que pone sus propios botones (p. ej. el despliegue): { html() -> string|null, click(boton) }
// modos que ponen sus propios botones (despliegue, reacción): el primero que devuelva html manda
const especiales = [];
let especial = null;
export const setModoEspecial = m => { especiales.push(m); };

export function renderAcciones() {
  const bar = document.getElementById("acciones");
  if (!bar) return;
  let propio = null;
  especial = null;
  for (const m of especiales) { const h = m.html(); if (h != null) { propio = h; especial = m; break; } }
  if (propio != null) {
    for (const id of ["quitarsel", "fichasel", "volarsel", "minicard"]) { const b = document.getElementById(id); if (b) b.hidden = true; }
    bar.classList.remove("con-agente");
    bar.classList.add("especial");
    if (bar._html !== propio) { bar.innerHTML = propio; bar._html = propio; }
    return;
  }
  bar.classList.remove("especial");
  const conAgente = !!(state.sel && state.sel.alive);
  // trabado no puede correr: en su lugar, Retroceder (si la ficha lo muestra)
  const lista = conAgente ? DEL_AGENTE.map(([id, x]) => id === "mv-dash" && document.getElementById("mv-fallBack") ? ["mv-fallBack", "mov"] : [id, x]) : DE_LA_PARTIDA;
  const botones = lista.map(([id, extra]) => {
    const src = document.getElementById(id);
    if (!src) return "";
    const cls = ["accion", extra, ...[...src.classList].filter(c => c !== "mini")].filter(Boolean).join(" ");
    let [ico, corto] = T.acciones.corto[id] || ["", ""];   // el modo horizontal los muestra como círculos con glifo
    // el botón de Orden es propio y dice la orden vigente, con su color (naranja = trabarse, azul = ocultarse)
    if (id === "ordbtn" && document.body.classList.contains("apaisado")) { const o = src.classList.contains("engage") ? "engage" : "conceal"; ico = T.orden.icono[o]; corto = T.ordenColor[o + "Corto"]; }
    return `<button class="${cls}" data-press="${id}" data-ico="${ico}" data-corto="${corto}"${src.title ? ` title="${src.title.replace(/"/g, "&quot;")}"` : ""}${id === "ordbtn" && document.body.classList.contains("apaisado") ? ` aria-label="${(T.ordenColor[(src.classList.contains("engage") ? "engage" : "conceal")] || "").replace(/"/g, "&quot;")}"` : ""}` +
      `${src.disabled ? ' aria-disabled="true"' : ""}>${src.innerHTML}</button>`;
  });
  // ✕ quitar la selección y 📋 ver su ficha, en la línea de la pista (la barra no cambia de alto)
  for (const id of ["quitarsel", "fichasel"]) { const b = document.getElementById(id); if (b) b.hidden = !conAgente; }
  // la tarjeta mini del agente (teléfono: a la izquierda, junto a sus acciones): retrato, nombre y atributos
  const mc = document.getElementById("minicard");
  if (mc) {
    mc.hidden = !conAgente;
    if (conAgente) {
      const s = state.sel, r = retrato(s);
      const cara = r ? `<img class="mc-cara" src="${r}" alt="" style="border-color:${TEAMCOL[s.team]}">` : `<span class="mc-cara mc-letra" style="background:${TEAMCOL[s.team]}">${s.id}</span>`;
      const html = `${cara}<span class="mc-txt"><b>${s.id} · ${s.name.replace(/[<>&"]/g, "")}</b><small>${pulg(s.move)} · ${s.save}+ · ${s.wounds}/${s.maxW} H</small>` +
        `<span class="mc-barra"><i style="width:${Math.max(0, Math.round(100 * s.wounds / s.maxW))}%"></i></span></span>`;
      if (mc._html !== html) { mc.innerHTML = html; mc._html = html; }
    }
  }
  // PA que le quedan al agente seleccionado: círculos llenos = libres, vacíos = gastados
  const pa = document.getElementById("pasel");
  if (pa) {
    pa.hidden = !conAgente;
    if (conAgente) {
      const s = state.sel, total = Math.max(s.apl, s.ap), libres = Math.max(0, s.ap);
      const html = `<span class="pasel-t">${T.acciones.paEtiqueta}</span>` +
        Array.from({ length: total }, (_, i) => `<i class="${i < libres ? "on" : "off"}"></i>`).join("") +
        `<b>${libres}/${s.apl}</b>`;
      pa.className = "pasel" + (!s.ready ? " usado" : libres === 0 ? " cero" : "");
      pa.title = T.acciones.paTitulo(libres, s.apl);
      pa.setAttribute("aria-label", pa.title);
      if (pa._html !== html) { pa.innerHTML = html; pa._html = html; }
    }
  }
  const volar = document.getElementById("volarsel");
  if (volar) { volar.hidden = !(conAgente && accionesHooks.volar()); volar.classList.toggle("activo", accionesHooks.volando()); }
  // modo horizontal: el botón que abre el panel de habilidades (habilidades.js), con los demás
  if (conAgente && document.body.classList.contains("apaisado")) {
    const H = T.habilidadesHud;
    botones.push(`<button class="accion" data-habilidades="1" data-ico="✦" data-corto="${H.corto}" title="${H.titulo}" aria-label="${H.titulo}">${H.titulo}</button>`);
  }
  const html = botones.join("");
  bar.classList.toggle("con-agente", conAgente);
  if (bar._html !== html) { bar.innerHTML = html; bar._html = html; }
  renderHabilidades();
}

// onQuitar: qué hacer al tocar ✕ (quitar la selección); lo pasa main.js para no crear ciclos.
export function wireAcciones(onQuitar) {
  if (onQuitar) alQuitarSeleccion = onQuitar;
  const bar = document.getElementById("acciones");
  if (!bar) return;
  bar.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.habilidades) { alternarHabilidades(); return; }
    if (b.dataset.esp && especial) { especial.click(b); return; }
    const noDisponible = b.getAttribute("aria-disabled") === "true";
    // un botón que no se puede usar (o que las reglas restringen) explica por qué, en un aviso
    if (noDisponible || b.classList.contains("restricted")) {
      const razon = accionesHooks.porQue && accionesHooks.porQue(b.dataset.press);
      if (razon) aviso(razon, false, { siempre: true, ms: 7000, clave: "explica" });
    }
    if (noDisponible) return;
    const src = b.dataset.press && document.getElementById(b.dataset.press);
    if (src) src.click();
  });
  const quitar = document.getElementById("quitarsel");
  if (quitar) quitar.onclick = () => alQuitarSeleccion();
  renderAcciones();
}
