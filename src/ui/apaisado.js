/**
 * Orientación del teléfono. El HUD de la partida es uno solo y se reacomoda con CSS (src/hud.css); aquí solo quedan las
 * clases que usa el mapa 2D para decidir su giro (vista2d.js) y la opción «Orientación» (options.js):
 *   · body.apaisado: teléfono acostado (pantalla de poco alto) con la opción en Automático u Horizontal: el mapa va sin giro;
 *   · body.vertical: teléfono de pie: el mapa gira para llenar la pantalla alta.
 * Con la opción en Horizontal y el teléfono de pie, se avisa una vez de que conviene girarlo.
 * Además: el asa que pliega la lista de despliegue, el botón único de dados y cerrar la hoja al tocar fuera.
 */
import { T } from '../i18n/es.js';
import { options, onOptionChange } from './options.js';
import { aviso } from './dom.js';
import { cerrarHoja } from './sidepanel.js';
import { cerrarMenu } from './menuunico.js';
import { renderAll } from './board.js';
import { alternarDados } from './dadounico.js';

const ACOSTADO = typeof matchMedia === "function" ? matchMedia("(orientation: landscape) and (max-height: 500px)") : { matches: false, addEventListener() {} };
const DE_PIE = typeof matchMedia === "function" ? matchMedia("(orientation: portrait) and (max-width: 699px)") : { matches: false, addEventListener() {} };
let avisado = false, listo = false;   // listo: tras el primer ajuste (aún no hay mapa dibujado)

// "auto" y "horizontal": con la pantalla acostada y de poco alto; "vertical": nunca
export const esApaisado = () => options.orientacion !== "vertical" && ACOSTADO.matches;
export const esVertical = () => DE_PIE.matches && !esApaisado();

function ajustar() {
  const antes = document.body.className;
  document.body.classList.toggle("apaisado", esApaisado());
  document.body.classList.toggle("vertical", esVertical());
  if (options.orientacion === "horizontal" && DE_PIE.matches) {
    if (!avisado) { avisado = true; aviso(T.opciones.orientacion.avisoGirar, false, { siempre: true, ms: 6000, clave: "girar" }); }
  } else avisado = false;
  if (antes !== document.body.className) { cerrarMenu(); if (listo) renderAll(); window.dispatchEvent(new Event("resize")); }   // el mapa revisa su giro
}

const KEY = "skirmishtable.hudplegado";   // {desp}: la lista de despliegue plegada
let plegado = { desp: false };
try { plegado = { ...plegado, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* sin almacenamiento: empieza desplegado */ }
function aplicarPlegado() {
  document.body.classList.toggle("desp-plegada", !!plegado.desp);
  const pd = document.getElementById("plegardesp");
  if (pd) pd.setAttribute("aria-expanded", String(!plegado.desp));
  try { localStorage.setItem(KEY, JSON.stringify({ desp: !!plegado.desp })); } catch (e) { /* ventana privada: no se recuerda */ }
  window.dispatchEvent(new Event("resize"));   // la columna de la derecha cambia de ancho: el tablero se ajusta
}

export function wireApaisado() {
  aplicarPlegado();
  const pdb = document.getElementById("plegardesp");
  if (pdb) pdb.onclick = () => { plegado.desp = !plegado.desp; aplicarPlegado(); };
  const dado = document.getElementById("dadoflot");
  if (dado) dado.onclick = alternarDados;
  // la hoja de paneles flota sobre la mesa: un toque fuera la cierra
  document.addEventListener("pointerdown", ev => {
    if (!document.querySelector(".main.hoja-abierta")) return;
    if (ev.target.closest("#sidepanel, #menuhud, dialog, #avisos")) return;
    cerrarHoja();
  });
  ACOSTADO.addEventListener("change", ajustar);
  DE_PIE.addEventListener("change", ajustar);
  onOptionChange(k => { if (k !== "orientacion") return; ajustar(); window.dispatchEvent(new Event("resize")); });   // también cambia el giro del mapa (Vertical)
  ajustar();
  listo = true;
}
