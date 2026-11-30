/**
 * Teléfono acostado (opción "Orientación" = Horizontal, src/ui/options.js).
 * Con la opción activa y la pantalla acostada y de poco alto, el cuerpo lleva la clase .apaisado
 * (styles.css): el tablero ocupa todo el alto a la izquierda y el pulgar encuentra la barra superior,
 * la pista, las acciones y las pestañas en una columna a la derecha. El mapa 2D va sin giro
 * (vista2d.js: deseaVertical). Si el teléfono está de pie con la opción activa, solo se avisa una vez:
 * el juego sigue con el diseño de siempre.
 */
import { T } from '../i18n/es.js';
import { options, onOptionChange } from './options.js';
import { aviso } from './dom.js';
import { cerrarHoja } from './sidepanel.js';
import { renderPendientes } from './pendientes.js';
import { renderAcciones } from './acciones.js';

const ACOSTADO = typeof matchMedia === "function" ? matchMedia("(orientation: landscape) and (max-height: 500px)") : { matches: false, addEventListener() {} };
const DE_PIE = typeof matchMedia === "function" ? matchMedia("(orientation: portrait) and (max-width: 699px)") : { matches: false, addEventListener() {} };
let avisado = false;

export const esApaisado = () => options.orientacion === "horizontal" && ACOSTADO.matches;

function ajustar() {
  const antes = document.body.classList.contains("apaisado");
  document.body.classList.toggle("apaisado", esApaisado());
  if (options.orientacion === "horizontal" && DE_PIE.matches) {
    if (!avisado) { avisado = true; aviso(T.opciones.orientacion.avisoGirar, false, { siempre: true, ms: 6000, clave: "girar" }); }
  } else avisado = false;
  if (antes !== document.body.classList.contains("apaisado")) { renderPendientes(); renderAcciones(); window.dispatchEvent(new Event("resize")); }   // la tira de pendientes, el mapa y la mesa 3D se ajustan
}

export function wireApaisado() {
  // deshacer a mano en la esquina (es el mismo botón del menú Más)
  const und = document.getElementById("undoflot");
  if (und) und.onclick = () => document.getElementById("undo").click();
  // la hoja de pestañas es un panel flotante: un toque fuera la cierra
  document.addEventListener("pointerdown", ev => {
    if (!document.body.classList.contains("apaisado") || !document.querySelector(".main.hoja-abierta")) return;
    if (ev.target.closest("#sidepanel, .hojatabs, dialog, #avisos")) return;
    cerrarHoja();
  });
  ACOSTADO.addEventListener("change", ajustar);
  DE_PIE.addEventListener("change", ajustar);
  onOptionChange(k => { if (k !== "orientacion") return; ajustar(); window.dispatchEvent(new Event("resize")); });   // también cambia el giro del mapa (Vertical)
  ajustar();
}
