/**
 * Mirar el mapa sin cerrar la pantalla de ardides (inicio.js) y medir con la regla. Mientras se mira (state.mirando), la pantalla sigue
 * abierta pero transparente: se puede tocar un agente para ver sus datos, abrir el registro y medir, pero no mover ni atacar (input.js).
 * La barra de abajo lleva a los ardides de vuelta. La regla usa la misma barra durante la partida: ahí dice lo medido y cómo salir.
 */
import { state } from '../state.js';
import { T, pulg } from '../i18n/es.js';
import { dist } from '../engine/geometry.js';
import { ICONO } from './iconos.js';
import { renderAcciones, setModoEspecial } from './acciones.js';
import { abrirPestana, cerrarHoja } from './sidepanel.js';

const pantalla = () => document.getElementById("inicio");
const midiendo = () => state.mode === "ruler";
const regla = () => document.getElementById("rulerbtn").click();      // la de siempre (controls.js): pasa al mapa 2D si hace falta

function poner(si) {
  state.mirando = si;
  pantalla().classList.toggle("mirando", si);
  document.body.classList.toggle("mirando", si);
}
// que: 'mapa' | 'registro' | 'regla' (con qué se abre)
export function mirarMapa(que) {
  poner(true);
  if (que === "registro") abrirPestana("registro");
  if (que === "regla" && !midiendo()) regla(); else renderAcciones();
}
export function dejarDeMirar() {
  if (!state.mirando) return;
  poner(false);
  cerrarHoja();
  if (midiendo()) regla(); else renderAcciones();
}

export function wireMirar() {
  const M = T.mirar, b = (id, ico, txt, cls = "de-no", activa = false) =>
    `<button class="accion ${cls}${activa ? " active" : ""}" data-esp="mirar:${id}"${id === "regla" ? ` aria-pressed="${activa}"` : ""}>${ico}${cls === "de-si" ? `<b>${txt}</b>` : `<small>${txt}</small>`}</button>`;
  const medir = document.getElementById("medirbtn");   // la regla, a un toque: junto al registro
  if (medir) medir.onclick = regla;
  setModoEspecial({
    html() {
      if (medir) medir.setAttribute("aria-pressed", String(midiendo()));   // se marca mientras la regla está puesta
      if (!state.mirando && !midiendo()) return null;
      const [p, q] = state.rulerPts, detalle = !midiendo() ? M.pista : p && q ? M.otra : p ? M.segundo : M.primero;
      return `<div class="de-fila"><div class="de-info" aria-live="polite"><b>${!midiendo() ? M.titulo : p && q ? pulg(Math.round(dist(p[0], p[1], q[0], q[1]) * 10) / 10) : M.regla}</b><small>${detalle}</small></div>` +
        (state.mirando ? b("registro", ICONO.registro, M.registro) + b("regla", ICONO.regla, M.regla, "de-no", midiendo()) + b("volver", ICONO.volver, M.volver, "de-si") : b("regla", ICONO.ok, M.listo, "de-si")) + "</div>";
    },
    click(x) {
      if (x.dataset.esp === "mirar:registro") abrirPestana("registro");
      else if (x.dataset.esp === "mirar:regla") regla();
      else if (x.dataset.esp === "mirar:volver") dejarDeMirar();
    },
  }, true);
}
