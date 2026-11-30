/**
 * Teléfono horizontal: UN solo botón de dados (#dadoflot) en lugar de una caja por bando.
 * Abre (o cierra) la caja del bando que tira: el del agente seleccionado, o el que tiene el turno. Los dados salen
 * con el color de ese bando (verde = aliado, rojo = enemigo; --side en styles.css). Reusa las cajas de dicebox.js
 * pulsando su icono original, así la tirada y su resumen funcionan igual que siempre.
 */
import { state } from '../state.js';
import { bandoEnTurno } from './turno.js';

const abierta = () => [0, 1].find(s => { const m = document.getElementById("dicemat" + s); return m && !m.hidden; });
export const bandoDeDados = () => state.sel ? state.sel.team : (bandoEnTurno() ?? 0);
export function alternarDados() {
  const s = abierta() ?? bandoDeDados();
  const ic = document.querySelector(`#dicedock${s} .diceicon`);
  if (ic) ic.click();
}
// el botón lleva el color del bando que tiraría
export function pintarBotonDados() {
  const b = document.getElementById("dadoflot");
  if (b) b.style.setProperty("--side", `var(--eq${abierta() ?? bandoDeDados()})`);
}
