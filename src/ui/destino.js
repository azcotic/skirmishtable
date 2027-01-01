/**
 * Confirmar un movimiento con el dedo: mientras hay una ruta a la vista (state.drag.toque), la barra de abajo dice qué va a pasar
 * (movimiento, pulgadas, PA y cuánto sube), deja elegir piso o suelo si en ese punto caben los dos, y confirma o cancela.
 */
import { state } from '../state.js';
import { LEVELS, layerZ } from '../engine/grid.js';
import { chopIncrements } from '../engine/movement.js';
import { T, G, pulg } from '../i18n/es.js';
import { ICONO } from './iconos.js';
import { setModoEspecial } from './acciones.js';
import { OPS } from '../engine/world.js';
import { esAlado, resumenAntorcha } from './vespid.js';
import { costeAccion } from '../game/acciones.js';
import { avisoExposicion, lineasExposicion, tocarExposicion } from './expuesto.js';
import { cancelarDestino, confirmarDestino, elegirCapa, volverRecolocar } from './input.js';

// lo que otras reglas dicen del punto donde terminaría: (drag) => texto o ''
export const notasDestino = [];
const esc = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function resumen(d) {
  const D = T.mover.destino;
  if (!d.path) return [D.no, T.mover.motivo[d.why] || T.mover.bloqueado];
  const quema = d.valid && d.libre && resumenAntorcha(d);   // Asalto con antorcha celeste: a quién alcanza
  if (quema) return quema;
  const doble = d.total > d.primAllow + 1e-9 && d.p2, sube = chopIncrements(d.path).reduce((a, s) => a + (s.up || 0), 0);
  // pidió subir y la ruta no llega al piso
  if (d.capa && (d.goalLayer || 0) !== d.capa) return [D.noSube, D.cuesta(layerZ(d.capa))];
  if (!d.valid) return [D.no, T.mover.motivo[d.why] || T.mover.bloqueado];
  const gratis = d.p1.type === "charge" && d.op.gratisCargar;      // un Cargar libre
  const pa = d.libre || gratis ? 0 : d.p1.type === "fallBack" ? costeAccion(d.op, "fallBack") : doble ? 2 : 1;
  const com = d.comunion && d.comunion.formas.length ? T.vespid.boton[d.comunion.formas[0]] : "";   // Comunión: cargar contra otro
  if (com) return [`${T.mover.nombre[d.p1.type]} · ${com}`, [pulg(d.total), T.vespid.cargaDetalle(d.comunion.cercanos.map(e => e.id).join(", "))].join(" · ")];
  const [rotulo, coste] = (d.libre && state.recolocar && state.recolocar.rotulo) || [];
  return [rotulo || (doble ? D.doble(T.mover.nombre[d.p1.type], T.mover.nombre[d.p2.type]) : T.mover.nombre[d.p1.type]),
    [pulg(d.total), esAlado(d.op) && !d.libre ? (d.vuelo ? T.vespid.volando : T.vespid.aPie) : "", coste || pa ? coste || `${pa} ${G.pa.abrev}` : gratis ? D.gratis : "", sube ? D.sube(sube) : "", d.clamped || d.partial ? D.tope : "", ...notasDestino.map(f => f(d))].filter(Boolean).join(" · ")];
}

export function wireDestino() {
  setModoEspecial({
    html() {
      const d = state.drag;
      if ((!d || !d.active) && state.recolocar && !state.mode) {   // un ardid o habilidad mueve a un agente: tocar el destino, o dejarlo donde está
        const op = OPS.find(o => o.id === state.recolocar.id);
        return `<div class="de-fila"><div class="de-info" aria-live="polite"><b>${esc(op ? op.name : "")}</b><small>${esc(T.colocar.mueveHasta(pulg(state.recolocar.max)))}</small></div>` +
          `<button class="accion de-no de-ancho" data-esp="dejar">${ICONO.volver}<small>${esc(T.colocar.noMover)}</small></button></div>`;
      }
      if (!d || !d.toque || !d.active) return null;
      const D = T.mover.destino, [titulo, detalle] = resumen(d), mal = !d.valid || !d.path || (d.capa && (d.goalLayer || 0) !== d.capa);
      const capas = (d.capas || []).length > 1 ? `<div class="de-capas" role="group" aria-label="${esc(D.capas)}">` + [...d.capas].sort((a, b) => layerZ(b) - layerZ(a)).map(l =>
        `<button class="accion${l === d.capa ? " active" : ""}" data-esp="capa" data-capa="${l}" aria-pressed="${l === d.capa}"><b>${l ? `▲ ${pulg(LEVELS[l - 1].z)}` : "▼"}</b><small>${esc(l ? D.arriba : D.suelo)}</small></button>`).join("") + `</div>` : "";
      const ex = mal ? null : avisoExposicion(d);      // quién podría dispararle ahí: tocarlo enseña desde dónde
      const info = `<b>${esc(titulo)}</b><small>${esc(detalle)}</small>` + (ex ? `<span class="de-ex ${ex.tono}">${ex.tono === "bien" ? ICONO.ok : ICONO.apuntar || ""}<i class="de-largo">${esc(ex.txt)}</i><i class="de-corto" aria-hidden="true">${esc(ex.corto)}</i></span>` : "");
      return `<div class="de-fila">` + (ex && ex.tono !== "espera"
        ? `<button class="de-info" data-esp="expuesto" aria-pressed="${lineasExposicion().length > 0}" aria-label="${esc(T.expuesto.boton(`${titulo} · ${detalle}. ${ex.txt}`))}">${info}</button>`
        : `<div class="de-info${mal ? " mal" : ""}" aria-live="polite">${info}</div>`) + capas +
        `<button class="accion de-no" data-esp="no" aria-label="${esc(D.cancelar)}">${ICONO.cerrar}</button>` +
        `<button class="accion de-si" data-esp="si"${mal ? " disabled" : ""}>${ICONO.mover}<b>${esc((d.libre && state.recolocar && state.recolocar.confirmar) || (d.comunion && !mal ? T.mover.nombre.charge : D.confirmar))}</b>${d.comunion && !mal ? `<small>${esc(T.vespid.boton[d.comunion.formas[0]])}</small>` : ""}</button></div>`;
    },
    click(b) {
      if (b.dataset.esp === "dejar") volverRecolocar();
      else if (b.dataset.esp === "expuesto") tocarExposicion();
      else if (b.dataset.esp === "si") confirmarDestino();
      else if (b.dataset.esp === "no") cancelarDestino();
      else if (b.dataset.esp === "capa") elegirCapa(+b.dataset.capa);
    },
  });
}
