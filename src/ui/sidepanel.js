/**
 * La hoja de paneles (index.html, aside#sidepanel): se abre a demanda desde el menú ☰ con los paneles de una pestaña
 * (Agente, Registro, Misión, Más); tocar la misma pestaña o ✕ la cierra. Empieza cerrada: primero el tablero.
 * De pie es una hoja inferior (se agranda arrastrando el asa); acostado y en escritorio, un panel lateral (src/hud.css).
 */
import { alReiniciarGestos, alPerderCaptura } from './gestos.js';

const KEY_AV = "skirmishtable.avanzado";    // la sección Avanzado, abierta o cerrada
// acostado o escritorio: la hoja es un panel lateral y el asa no la arrastra
const DE_PIE = typeof matchMedia === "function" ? matchMedia("(orientation: portrait)") : { matches: true };

let tab = "";       // pestaña abierta ("" = hoja cerrada)

const avisarTamano = () => window.dispatchEvent(new Event("resize"));   // la mesa 3D y las cajas de dados se ajustan a su caja

function apply() {
  const main = document.querySelector(".main"), aside = document.getElementById("sidepanel");
  main.classList.toggle("hoja-abierta", !!tab);
  aside.dataset.tab = tab;
  for (const b of document.querySelectorAll(".hojatabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
  const reg = document.getElementById("registrobtn");
  if (reg) reg.setAttribute("aria-expanded", String(tab === "registro"));
  avisarTamano();
}

// Abre una pestaña de la hoja (o la cierra si ya estaba abierta). Exportada para que otros
// módulos puedan llevar al jugador a un panel, p. ej. el registro.
export function abrirPestana(nombre) {
  tab = tab === nombre ? "" : nombre;
  apply();
}
export const cerrarHoja = () => {
  document.getElementById("sidepanel").classList.remove("alta");
  if (tab) { tab = ""; apply(); }
};

// La agarradera de la hoja (teléfono/tablet): arrastrarla hacia arriba la agranda casi a
// pantalla completa; hacia abajo, la vuelve a su alto o la cierra.
function wireAsa() {
  const asa = document.querySelector(".hojaasa"), aside = document.getElementById("sidepanel");
  if (!asa) return;
  let y0 = null, h0 = 0;
  alReiniciarGestos(() => { if (y0 !== null) { y0 = null; aside.style.maxHeight = aside.style.height = ""; } });
  alPerderCaptura(() => { if (y0 !== null) { y0 = null; aside.style.maxHeight = aside.style.height = ""; } });
  asa.addEventListener("pointerdown", ev => {
    if (!DE_PIE.matches || ev.target.closest("button")) return;
    y0 = ev.clientY; h0 = aside.getBoundingClientRect().height;
    asa.setPointerCapture(ev.pointerId);
  });
  asa.addEventListener("pointermove", ev => {
    if (y0 === null) return;
    const h = Math.max(60, h0 - (ev.clientY - y0));
    aside.style.maxHeight = aside.style.height = h + "px";   // la hoja sigue al dedo
  });
  const soltar = ev => {
    if (y0 === null) return;
    const dy = ev.clientY - y0;
    y0 = null;
    aside.style.maxHeight = aside.style.height = "";
    if (dy < -40) aside.classList.add("alta");
    else if (dy > 80 && !aside.classList.contains("alta")) cerrarHoja();
    else if (dy > 30) aside.classList.remove("alta");
    avisarTamano();
  };
  asa.addEventListener("pointerup", soltar);
  asa.addEventListener("pointercancel", soltar);
}

function wireAdvanced() {
  const av = document.getElementById("avanzado");
  if (!av) return;
  try { av.open = localStorage.getItem(KEY_AV) === "open"; } catch (e) {}
  av.addEventListener("toggle", () => {
    try { localStorage.setItem(KEY_AV, av.open ? "open" : "closed"); } catch (e) { /* ventana privada: no se recuerda */ }
  });
}

export function wireSidePanel() {
  const reg = document.getElementById("registrobtn");   // el registro, a un toque: junto al ☰
  if (reg) reg.onclick = () => abrirPestana("registro");
  wireAdvanced();
  wireAsa();
  for (const b of document.querySelectorAll(".hojatabs [data-tab]")) b.onclick = () => abrirPestana(b.dataset.tab);
  document.getElementById("hojacerrar").onclick = cerrarHoja;
  // la barra de acciones y la pista cambian de alto: el tablero (y la mesa 3D) se reajustan
  if (window.ResizeObserver) {
    const stage = document.querySelector(".stage");
    if (stage) new ResizeObserver(avisarTamano).observe(stage);
  }
  apply();
}
