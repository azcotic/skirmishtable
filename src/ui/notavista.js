/**
 * La nota de la vista 3D (#v3dnote: «Terreno en bloques…», el progreso de la descarga de modelos) ya no es una
 * tira fija bajo la barra de arriba (styles.css oculta .viewbar): cuando cambia, sale en la pila de avisos breves
 * (dom.js, aviso) y se va sola. No recibe toques: la mesa de debajo sigue respondiendo. En el teléfono acostado
 * no sale (como antes).
 * Mientras falte la descarga de Steam (#loadtts visible), el botón ☰ lleva un punto naranja: en el teléfono la
 * descarga está dentro del menú (menuunico.js). Solo observa el DOM: table3d.js sigue escribiendo la nota.
 */
import { aviso } from './dom.js';

const MS = 6000, CADA = 1500;   // cuánto dura el aviso; el progreso de la descarga se refresca como mucho cada 1,5 s
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function wireNotaVista() {
  const nota = document.getElementById("v3dnote");
  if (nota) {
    let ultima = "", t = null, antes = 0;
    const mostrar = () => {
      t = null;
      const txt = nota.textContent.trim();
      if (!txt || txt === ultima || document.body.classList.contains("apaisado")) return;
      ultima = txt; antes = Date.now();
      aviso(esc(txt), false, { siempre: true, ms: MS, clave: "nota3d", clase: "pista" });
    };
    const programar = () => { if (!t) t = setTimeout(mostrar, Math.max(0, CADA - (Date.now() - antes))); };
    new MutationObserver(programar).observe(nota, { childList: true, characterData: true, subtree: true });
    programar();
  }
  const steam = document.getElementById("loadtts"), menu = document.getElementById("menubtn");
  if (steam && menu) {
    const marcar = () => menu.classList.toggle("pendiente", !steam.hidden && steam.style.display !== "none" && !!steam.textContent.trim());
    new MutationObserver(marcar).observe(steam, { attributes: true, attributeFilter: ["style", "hidden"], childList: true, characterData: true, subtree: true });
    marcar();
  }
}
