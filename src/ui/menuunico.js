/**
 * Menú único ☰ de la partida (franja de arriba, en todos los tamaños): un solo botón que abre un panel con todo lo que
 * no hace falta a cada momento, por orden de uso: lo de la jugada (ardides, reglas del comando, misión, deshacer, dados), la
 * ayuda de la computadora, la vista del mapa y, al final, los paneles, las opciones y los ajustes del terreno.
 *
 * Sin lógica propia, igual que acciones.js: cada botón del menú pulsa el original de index.html (que en este
 * modo está oculto), así que las reglas de qué se puede hacer siguen en un solo lugar. El menú se cierra al
 * tocar fuera o al elegir una acción de un solo uso, y recuerda su última sección abierta.
 */
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { teamOf } from '../view3d/units.js';
import { TEAMNAME } from '../config.js';
import { view3D } from '../view3d/table3d.js';
import { zoomPaso } from './vista2d.js';
import { options } from './options.js';
import { ICONO } from './iconos.js';
import { TERRENO, fijarTerreno, probarTerreno, restablecerTerreno, terrenoTocado } from './terreno.js';

const M = T.menuUnico;
let abierto = false, terrenoAbierto = false;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const orig = id => document.getElementById(id);
const visible = el => !!el && !el.hidden && el.style.display !== "none";
const nombreEquipo = s => (teamOf(s) && teamOf(s).name) || TEAMNAME[s];

export const menuAbierto = () => abierto;

// [id del botón original, texto, ¿cierra el menú al pulsarlo?]
function boton(id, texto, cierra, extra = "") {
  const src = orig(id);
  if (!src) return "";
  return `<button class="mu-btn${src.classList.contains("active") ? " activo" : ""}" data-orig="${id}" data-cierra="${cierra ? 1 : 0}"${extra}` +
    ` aria-pressed="${src.classList.contains("active")}"${src.title ? ` title="${esc(src.title)}"` : ""}>${texto}</button>`;
}

// Por orden de uso: primero lo que hace falta en plena jugada, luego la ayuda y la vista, y al final lo que se toca una vez por partida
function html() {
  const usable = id => orig(id) && !orig(id).hidden && !orig(id).disabled;
  const cara = (ico, texto) => `${ICONO[ico]}<span>${esc(texto)}</span>`;
  const pestana = (id, texto, ico) => { const b = document.querySelector(`.hojatabs [data-tab="${id}"]`);
    return b ? `<button class="mu-btn mu-tab" data-tab="${id}" data-cierra="1" aria-selected="${b.getAttribute("aria-selected") === "true"}">${ico ? cara(ico, texto) : esc(texto)}</button>` : ""; };
  const sec = (t, c, cls = "") => c ? `<section>${t ? `<h3>${t}</h3>` : ""}<div class="mu-fila${cls}">${c}</div></section>` : "";
  const jugada = (usable("ardidestiroteo") ? boton("ardidestiroteo", cara("ardides", M.ardides), true) : "") +
    `<button class="mu-btn" data-reglas="" data-cierra="1">${cara("habilidad", M.reglas)}</button>` + pestana("mision", M.mision, "mision") +
    boton("undo", cara("revertir", M.deshacer), true) +
    (orig("dadoflot") ? `<button class="mu-btn" data-dado="1" data-cierra="1">${cara("dado", M.dados)}</button>` : "");
  const ayuda = ["iasugerir", "iajugar"].filter(usable).map(id => boton(id, esc(orig(id).textContent.trim()), true)).join("");
  const vistas = [boton("view3d", "3D", false), boton("view2d", "2D", false), visible(orig("view3dtop")) ? boton("view3dtop", esc(T.vista.cenital), false) : ""].join("");
  const zoom = `<button class="mu-btn" data-zoom="1" aria-label="${M.acercar}" title="${M.acercar}">＋</button>` +
    `<button class="mu-btn" data-zoom="-1" aria-label="${M.alejar}" title="${M.alejar}">－</button>` +
    (view3D ? "" : boton("vistareset", M.encuadrar, false, orig("vistareset") && orig("vistareset").hidden ? " disabled" : "").replace(/ title="[^"]*"/, ""));
  const steam = visible(orig("loadtts")) && orig("loadtts").textContent.trim() ? boton("loadtts", esc(orig("loadtts").textContent.trim()), true) : "";
  // contraste, brillo y penumbra del terreno: solo en el mapa 2D, plegado (se ajusta una vez)
  const terreno = view3D ? "" : `<details class="mu-terreno"${terrenoAbierto ? " open" : ""}><summary class="mu-btn">${M.terreno}</summary>${Object.entries(TERRENO).map(([k, [min, max]]) =>
    `<label class="mu-control"><span>${M.controles[k]}</span><input type="range" data-terr="${k}" min="${min}" max="${max}" step="2" value="${options[k]}"><output>${options[k]} %</output></label>`).join("")}` +
    `<button class="mu-btn" data-terr-base="1"${terrenoTocado() ? "" : " disabled"}>${M.restablecer}</button></details>`;
  return `<div class="mu-cab"><b>${M.abrir}</b><button class="mu-x" id="menucerrar" aria-label="${M.cerrar}" title="${M.cerrar}">✕</button></div>` +
    `<div class="mu-cuerpo">${sec("", jugada, " mu-jugada")}${sec(M.ayuda, ayuda)}${sec(M.vista, vistas + zoom)}` +
    `${sec(M.partida, pestana("agente", M.agente) + pestana("registro", M.registroCorto) + pestana("mas", M.mas) + boton("optionsbtn", M.opciones, true) + (state.leccion ? boton("nuevapartida", esc(T.tutorial.salir), true) : "") + (usable("endtp") ? boton("endtp", cara("finPI", M.finPunto), true, ' data-fin="1"') : "") + steam, " mu-dos")}${terreno}</div>`;
}

export function renderMenu() {
  const p = orig("menupanel"), b = orig("menubtn");
  if (!p || !b) return;
  p.hidden = !abierto;
  b.setAttribute("aria-expanded", String(abierto));
  if (abierto) {
    const y = p.querySelector(".mu-cuerpo") ? p.querySelector(".mu-cuerpo").scrollTop : 0;
    p.innerHTML = html();
    p.querySelector(".mu-cuerpo").scrollTop = y;
  }
}
export function abrirMenu() { abierto = true; renderMenu(); }
export function cerrarMenu() { if (!abierto) return; abierto = false; renderMenu(); }

export function wireMenuUnico() {
  const b = orig("menubtn"), p = orig("menupanel");
  if (!b || !p) return;
  b.onclick = () => { abierto ? cerrarMenu() : abrirMenu(); };
  // mientras se arrastra un control, el menú se aparta para ver el mapa
  const mirar = r => { p.classList.toggle("mirando", !!r); for (const l of p.querySelectorAll(".mu-control")) l.classList.toggle("moviendo", !!r && l.contains(r)); };
  p.addEventListener("pointerdown", ev => { if (ev.target.matches("[data-terr]")) mirar(ev.target); });
  for (const t of ["pointerup", "pointercancel"]) addEventListener(t, () => mirar(null));
  p.addEventListener("input", ev => { const r = ev.target.closest("[data-terr]"); if (r) { r.nextElementSibling.textContent = `${r.value} %`; probarTerreno(r.dataset.terr, +r.value); } });
  p.addEventListener("change", ev => { const r = ev.target.closest("[data-terr]"); if (r) { fijarTerreno(r.dataset.terr, +r.value); p.querySelector("[data-terr-base]").disabled = !terrenoTocado(); } });
  p.addEventListener("toggle", ev => { if (ev.target.matches(".mu-terreno")) terrenoAbierto = ev.target.open; }, true);
  p.addEventListener("click", ev => {
    if (ev.target.closest("[data-terr-base]")) { restablecerTerreno(); renderMenu(); return; }
    if (ev.target.closest("#menucerrar")) { cerrarMenu(); return; }
    const z = ev.target.closest("[data-zoom]");
    if (z) {
      const f = +z.dataset.zoom;
      if (view3D) { const c = orig("board3d").querySelector("canvas"); if (c) c.dispatchEvent(new WheelEvent("wheel", { deltaY: f > 0 ? -120 : 120, bubbles: true, cancelable: true })); }
      else zoomPaso(f > 0 ? 1.4 : 1 / 1.4);
      setTimeout(renderMenu, 0);
      return;
    }
    const t = ev.target.closest("[data-tab]"), d = ev.target.closest("[data-dado]"), o = ev.target.closest("[data-orig]");
    const g = ev.target.closest("[data-reglas]");   // las reglas del comando: las abre reglascomando.js
    const btn = t || d || o || g;
    if (!btn || btn.disabled) return;
    if (t) document.querySelector(`.hojatabs [data-tab="${t.dataset.tab}"]`).click();
    else if (d) orig("dadoflot").click();
    else if (o) orig(o.dataset.orig).click();
    if (btn.dataset.cierra === "1") cerrarMenu(); else setTimeout(renderMenu, 50);
  });
  // un toque fuera del menú lo cierra
  document.addEventListener("pointerdown", ev => { if (abierto && !ev.target.closest("#menuhud")) cerrarMenu(); });
  document.addEventListener("keydown", ev => { if (ev.key === "Escape" && abierto) cerrarMenu(); });
}
