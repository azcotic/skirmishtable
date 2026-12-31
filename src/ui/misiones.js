/**
 * Misiones en la interfaz: el botón «Misión» de la barra superior y su hoja (operaciones, cómo se puntúan y PV de cada
 * bando por operación y por PI, con los topes; la táctica y la primaria del rival, «?» hasta que se revelan), el mazo
 * animado que revela la operación crítica al empezar, el aviso al terminar cada PI, las acciones de misión en la barra
 * de acciones, las marcas y marcadores de misión del mapa 2D, los gambitos de misión de la fase de estrategia y las
 * elecciones secretas («Pásale el teléfono a…» cuando juegan dos en el mismo aparato).
 * La lógica pura está en src/game/misiones.js; la de la mesa, en misionjuego.js; el estado y la puntuación, en ops.js.
 */
import { G, T } from '../i18n/es.js';
import { TEAMCOL_LT, TEAMNAME } from '../config.js';
import { AFINIDAD_IA, ID_ARQUETIPO, OPS_CRITICAS, OPS_TACTICAS, TOPE_OP, MAZO_2025, tacticasDe } from '../data/misiones.js';
import { TTS_OPS } from '../data/tts-ops.js';
import { OCULTO, gambitosPendientes, pvCrit, pvCritPI, pvTac, pvTacPI, topePIDe } from '../game/misiones.js';
import { UNICAS, paUnica, puedeUnica } from '../game/unicas.js';
import { OPS, OBJECTIVES } from '../engine/world.js';
import { controlDeTodos } from '../engine/objetivos.js';
import { comandoPorId } from '../data/teams/index.js';
import { alPintarOps, asesPorPI, cardImage, decidirCritica, desglosePV, faltanNota, gradoActual, misionActual, opsState,
  pvObjetivos, registrarAccionesMision, scoreTotal, setAlRevelar } from './ops.js';
import { accionesDe, geo, candidatosEnviado, fijarEnviado, fijarPrimaria, fijarReclamo, fijarReinicio, fijarTactica, hacerAccionMision,
  idsObjetivos, nombreBlanco, nombreObjetivo, papel, revelarFlanco } from './misionjuego.js';
import { etiquetaMision, prepararMision } from './vespid.js';
import { tray } from './panels.js';
import { marcasObjetivo, renderAll } from './board.js';
import { aviso, hint } from './dom.js';
import { abrirPestana } from './sidepanel.js';
import { teamOf } from '../view3d/units.js';
import { mayControl, net, online } from '../net/sync.js';
import { control, esDeLaIA } from './control.js';
import { elegirOpcion } from './tirada.js';

const M = T.mision;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const nombreBando = s => (teamOf(s) && teamOf(s).name) || TEAMNAME[s];
const dado = n => 1 + Math.floor(Math.random() * n);
const reducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const mazo = () => TTS_OPS.sets[MAZO_2025] || TTS_OPS.sets[0];
const carta = id => OPS_CRITICAS[id] ? mazo().crit[OPS_CRITICAS[id].tts] : OPS_TACTICAS[id] ? mazo().tac[OPS_TACTICAS[id].tts] : null;
const hotseat = () => !online() && control.ia === null;

/* ---------- secretos: quién puede ver la táctica y la primaria de un bando ---------- */
const verAhora = [false, false];   // dos en el mismo aparato: «Ver la mía» la muestra unos segundos
export function veoSecretoDe(s) {
  if (online()) return net.seat === s;
  if (control.ia !== null) return !esDeLaIA(s);
  return verAhora[s];
}
const veoTactica = s => misionActual().tacRev[s] || veoSecretoDe(s);
const veoPrimaria = s => misionActual().primRev || veoSecretoDe(s);
// Elegir en secreto: con dos jugadores en el mismo aparato, primero «Pásale el teléfono a…»
// pasar: pedir el «Pásale el teléfono» (por defecto, si juegan dos en el mismo aparato); nombre: el del bando
export async function elegirSecreto(lado, { titulo, texto, opciones, pasar = hotseat(), nombre = null }) {
  if (pasar) {
    const n = nombre || nombreBando(lado);
    const ok = await elegirOpcion({ titulo: M.pasaTitulo(n), quien: "", texto: M.pasaTexto, porDefecto: "no",
      opciones: [{ id: "si", etiqueta: M.soy(n) }, { id: "no", etiqueta: M.cancelar }] });
    if (ok !== "si") return null;
  }
  return elegirOpcion({ titulo, quien: nombre || nombreBando(lado), texto, opciones, porDefecto: null });
}
// los arquetipos del comando de un bando (ids). Sin dato: Buscar y destruir y Seguridad
export function arquetiposDe(s, teamId = null) {
  const id = teamId || (teamOf(s) && teamOf(s).id);
  const c = comandoPorId(id), a = (c && c.arquetipos || []).map(n => ID_ARQUETIPO[n]).filter(Boolean);
  return a.length ? a : ['buscar', 'seguridad'];
}
const opcionesTactica = (s, teamId) => arquetiposDe(s, teamId).flatMap(a => tacticasDe(a).map(id => ({ id, etiqueta: `${M.ops[id].nombre} · ${M.arquetipo[a]}`, detalle: M.ops[id].resumen })));
// Elegir la táctica de `lado` en secreto (paso «Misión» o gambito del 1.er PI). `fijar(id)` la guarda.
export async function elegirTacticaSecreta(lado, fijar, teamId = null, opts = {}) {
  const id = await elegirSecreto(lado, { titulo: M.tacElegir, texto: M.tacElegirTexto, opciones: opcionesTactica(lado, teamId), ...opts });
  if (id) fijar(id);
  return id;
}
// La IA: la táctica que mejor juega sola de su primer arquetipo
export const tacticaIA = (s, teamId = null) => AFINIDAD_IA[arquetiposDe(s, teamId)[0]][0];

/* ---------- la operación crítica se decide al fijar la iniciativa del 1.er PI (inicio.js) ---------- */
export function revelarCritica(quien) {
  const m = decidirCritica(quien, dado);
  if (m) mostrarMazo(m);
}
// Por si la partida pasó del 1.er PI sin decidirla (sin fase de estrategia): sale ahora, con quien tenga la iniciativa
export function revelarSiFalta() { if (!misionActual().op) revelarCritica(tray.ini === 1 ? 1 : 0); }

/* ---------- el mazo animado: las cartas salen del mazo, una se da la vuelta y se lee ---------- */
export function mostrarMazo(m) {
  if (!m || !m.op || typeof document === "undefined") return;
  document.getElementById("mazomision")?.remove();
  const c = carta(m.op), tx = M.ops[m.op], dorso = c && c.back ? ` style="background-image:url('${c.back}')"` : "";
  const quien = m.quien === 0 || m.quien === 1 ? esc(nombreBando(m.quien)) : "";
  const cab = m.modo === "aprobadas" ? M.mazoRoba(quien) : M.mazoTirada(quien, m.tirada);
  const el = document.createElement("div");
  el.id = "mazomision"; el.className = "mazo" + (reducido() ? " quieto" : "");
  el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", M.mazoAria(tx.nombre));
  el.innerHTML = `<div class="mz-caja">
    <p class="mz-titulo">${M.mazoTitulo}</p>
    <p class="mz-cab">${cab}</p>
    ${m.modo === "aprobadas" ? "" : `<div class="mz-dado" aria-hidden="true"><span>1D3</span><b>${m.tirada}</b></div>`}
    <div class="mz-mesa">
      <div class="mz-mazo" aria-hidden="true">${[0, 1, 2, 3].map(i => `<i class="mz-dorso" style="--i:${i}"${dorso}></i>`).join("")}</div>
      <div class="mz-carta"><div class="mz-giro">
        <div class="mz-cara mz-reverso"${dorso}></div>
        <div class="mz-cara mz-frente"><div class="mz-propia"><span class="mz-sello">◎</span><b>${esc(tx.nombre)}</b><small>${esc(M.critica)}</small></div><img alt="" hidden></div>
      </div></div>
    </div>
    <div class="mz-texto"><h3>${esc(tx.nombre)}</h3><p>${esc(tx.resumen)}</p>
      ${tx.pasos ? `<ol>${tx.pasos.map(p => `<li>${esc(p)}</li>`).join("")}</ol>` : ""}
      ${m.modo === "aprobadas" ? `<p class="mz-manual">${M.mazoSecretos}</p>` : ""}</div>
    <button class="mz-seguir">${M.mazoSeguir}</button></div>`;
  document.body.appendChild(el);
  if (c) cardImage(c).then(u => { const im = el.querySelector(".mz-frente img"); if (im) { im.src = u; im.hidden = false; el.querySelector(".mz-propia").hidden = true; } }, () => {});
  el.addEventListener("click", () => { el.classList.add("saliendo"); setTimeout(() => el.remove(), reducido() ? 0 : 220); });
  setTimeout(() => el.querySelector(".mz-seguir")?.focus(), 50);
}

/* ---------- aviso al terminar cada PI ---------- */
export function avisoFinPI(tp, ganados) {
  if (!ganados) return;
  aviso(M.finPI(tp, esc(nombreBando(0)), ganados[0], esc(nombreBando(1)), ganados[1], tray.vp[0], tray.vp[1]), false, { siempre: true, ms: 6000, clave: "finpi" });
}

/* ---------- la hoja «Misión» ---------- */
const listaObj = ids => ids.length ? ids.map(nombreObjetivo).join(", ") : M.ninguno;
function estadoCritica(m) {
  const ctl = controlDeTodos(), total = ctl.length;
  const de = s => ctl.filter(c => c.controla === s).length;
  if (tray.tp <= 1 && !["orbe", "reiniciar"].includes(m.op)) return M.estado.pi1;
  switch (m.op) {
    case "asegurar": { const n = s => Object.values(m.asegurado).filter(v => v === s).length; return M.estado.asegurar(n(0), n(1)); }
    case "transmision": {
      const t = ctl.filter(c => m.transmite.includes(c.obj.id));
      return M.estado.transmision(t.filter(c => c.controla === 0).length, t.filter(c => c.controla === 1).length, t.length);
    }
    case "saquear": return M.estado.saquear(m.saqueado.length);
    case "orbe": return M.estado.orbe(m.orbe ? nombreObjetivo(m.orbe) : "—");
    case "datos": return M.estado.datos(Object.entries(m.datos || {}).filter(([, n]) => n > 0).map(([id, n]) => `${nombreObjetivo(id)} ${n}`).join(" · ") || M.ninguno, m.compilados[0], m.compilados[1]);
    case "descargar": return M.estado.descargar(listaObj(m.descargado || []));
    case "reiniciar": return m.inerte.length ? M.estado.inerte(listaObj(m.inerte)) : M.estado.reinicioPend;
    case "reclamar": return M.estado.reclamo([0, 1].map(s => m.reclamo[s] ? `${nombreBando(s)}: ${nombreObjetivo(m.reclamo[s].obj)} (${M.reclamoTipo[m.reclamo[s].tipo]})` : "").filter(Boolean).join(" · ") || M.estado.reclamoPend);
    case "celulas": return M.estado.celulas((m.cargas || []).filter(c => c.tipo === "obj" && c.lleva).length, de(0), de(1));
    default: return M.estado.controlas(de(0), total);
  }
}
function estadoTactica(m, s) {
  const n = l => (l || []).length, cs = m.cargas || [];
  switch (m.tac[s]) {
    case "dominar": return M.estadoTac.dominar(Object.entries(m.domina).filter(([id]) => (OPS.find(o => o.id === id) || {}).team === s).reduce((a, [, v]) => a + v, 0));
    case "martires": return M.estadoTac.martires(Object.values(m.martir).reduce((a, f) => a + (f[s] | 0), 0));
    case "enviado": { const e = OPS.find(o => o.id === m.enviado[s]); return M.estadoTac.enviado(e ? e.name : null); }
    case "dispositivos": return M.estadoTac.dispositivos(listaObj(m.dispositivo[s]));
    case "robar": return M.estadoTac.robar(cs.filter(c => c.tipo === "intel" && c.dueno === s && c.lleva).length, cs.filter(c => c.tipo === "intel" && c.dueno === s && !c.lleva).length);
    case "recuperacion": return M.estadoTac.recuperacion(n(m.buscado[s]), cs.filter(c => c.tipo === "recup" && c.dueno === s && c.lleva).length);
    case "explorar": return M.estadoTac.explorar(n(m.vigilado[s]));
    case "flanco": return m.tacRev[s] ? M.estadoTac.flancoRev : M.estadoTac.flancoSin;
    case "estandarte": return M.estadoTac.estandarte(m.estandartePuesto[s], cs.some(c => c.tipo === "estandarte" && c.dueno === s && c.lleva));
    case "barrer": return M.estadoTac.barrer(listaObj(m.despejado[s]), listaObj(m.barrido[s]));
    case "rastrear": return M.estadoTac.rastrear;
    case "desbandada": return M.estadoTac.desbandada;
    default: return "";
  }
}
const lista = p => p ? `<ol class="ms-pasos">${p.map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : "";
const consejo = tx => tx.consejo ? `<p class="ms-consejo">${esc(tx.consejo)}</p>` : "";
function htmlTactica(m, fila) {
  if (m.modo !== "aprobadas") return "";
  const bloques = [0, 1].map(s => {
    const id = m.tac[s], ve = veoTactica(s) && id !== OCULTO;   // en línea, la del rival llega oculta hasta que la revela
    const cab = `<b style="color:${TEAMCOL_LT[s]}">${esc(nombreBando(s))}</b>`;
    if (!id) return `<div class="ms-tac">${cab} <span class="ms-secreto">${M.tacSinElegir}</span></div>`;
    if (!ve) return `<div class="ms-tac">${cab} <span class="ms-secreto" aria-label="${M.secreta}">?</span> <small>${M.secretaHasta}</small>
      ${hotseat() ? `<button class="mini ms-ver" data-ver="${s}">${M.verLaMia}</button>` : ""}</div>`;
    const tx = M.ops[id], tope = topePIDe(m, s, "tac");
    return `<div class="ms-tac">${cab} · <b>${esc(tx.nombre)}</b> <small>${esc(M.arquetipo[OPS_TACTICAS[id].arquetipo])} · ${m.tacRev[s] ? M.revelada : M.soloTu}</small>
      <button class="mini ms-carta" data-carta="${id}">${M.verCarta}</button>
      <p>${esc(tx.resumen)}</p>${veoSecretoDe(s) ? lista(tx.pasos) + consejo(tx) : ""}
      <p class="ms-estado">${esc(estadoTactica(m, s))}</p>
      <ul class="ms-pv">${fila(s, `${M.tope(pvTac(m, opsState.score, s), TOPE_OP)} · ${M.estePI(pvTacPI(m, opsState.score, s, tray.tp), tope)}`)}</ul></div>`;
  }).join("");
  const prim = [0, 1].map(s => {
    const p = m.prim[s], cab = `<b style="color:${TEAMCOL_LT[s]}">${esc(nombreBando(s))}</b>`;
    if (p === null) return `<li>${cab} ${tray.tp <= 1 ? M.primPend : M.primSin}</li>`;
    return `<li>${cab} ${veoPrimaria(s) && p !== OCULTO ? `★ ${M.colNombre[p]}${m.primRev ? ` · +${desglosePV(s).primaria} ${G.pv.abrev}` : ` · ${M.alFinal}`}` : `<span class="ms-secreto">?</span> <small>${M.secretaHasta}</small>`}</li>`;
  }).join("");
  return `<section class="ms-op"><h3><span class="ms-et">${M.tactica}</span> ${M.tacticaTitulo}</h3><p>${esc(M.tacticaDesc)}</p>${bloques}</section>
    <section class="ms-op"><h3><span class="ms-et">★</span> ${M.primaria}</h3><p>${esc(M.primariaDesc)}</p><ul class="ms-pv">${prim}</ul></section>`;
}
function htmlMision() {
  const m = misionActual(), tope = OPS_CRITICAS[m.op] ? OPS_CRITICAS[m.op].topePI : null;
  const tot = `<div class="ms-total">${[0, 1].map(s => `<span class="eq${s}"><small>${esc(nombreBando(s))}</small><b style="color:${TEAMCOL_LT[s]}">${scoreTotal(s)}</b></span>`).join(`<i>–</i>`)}<em>${G.pv.abrev} · ${T.hud.pi(tray.tp)}</em></div>`;
  const fila = (s, txt) => `<li><b style="color:${TEAMCOL_LT[s]}">${esc(nombreBando(s))}</b> ${txt}</li>`;
  const tx = m.op ? M.ops[m.op] : null;
  const crit = !m.op ? `<section class="ms-op"><h3><span class="ms-et">${M.critica}</span> ${M.pendiente}</h3>
      <p>${esc(m.modo === "aprobadas" ? M.aprobadasDesc : M.preliminarDesc)}</p></section>`
    : `<section class="ms-op"><h3><span class="ms-et">${M.critica}</span> ${esc(tx.nombre)}${carta(m.op) ? ` <button class="mini ms-carta" data-carta="${m.op}">${M.verCarta}</button>` : ""}</h3>
      <p>${esc(tx.resumen)}</p>${lista(tx.pasos)}${consejo(tx)}
      <p class="ms-estado">${esc(estadoCritica(m))}</p>
      <ul class="ms-pv">${[0, 1].map(s => fila(s, `${esc(tx.nombre)} ${M.tope(pvCrit(m, opsState.score, s), TOPE_OP)} · ${M.estePI(pvCritPI(m, opsState.score, s, tray.tp), tope)}`)).join("")}</ul></section>`;
  const A = M.ops.asesinato;
  const ases = `<section class="ms-op"><h3><span class="ms-et">${M.asesinato}</span> ${esc(A.nombre)}</h3><p>${esc(A.resumen)}</p>${lista(A.pasos)}
    <ul class="ms-pv">${[0, 1].map(s => { const d = desglosePV(s);
      return fila(s, `${esc(M.nota(gradoActual(s), faltanNota(s)))} · ${M.tope(d.asesinato, TOPE_OP)}${d.bono ? ` · ${M.bonoNota}` : ""}`); }).join("")}</ul></section>`;
  const sencillo = m.sencillo ? `<section class="ms-op"><h3><span class="ms-et">+</span> ${M.sencilloFila}</h3><p>${esc(M.sencilloDesc)}</p>
    <ul class="ms-pv">${[0, 1].map(s => fila(s, `${pvObjetivos(s)} ${G.pv.abrev}`)).join("")}</ul></section>` : "";
  const porPI = s => tp => { const i = tp - 1;
    return (m.pv[s][i] | 0) + (m.pvTac[s][i] | 0) + (m.sencillo ? (opsState.pvObj[s][i] | 0) : 0) + opsState.score[s][i].reduce((a, v) => a + v, 0) + asesPorPI(s)[i]; };
  const tabla = `<table class="ms-tabla"><caption>${M.porPI}</caption><thead><tr><th></th>${[0, 1].map(s => `<th style="color:${TEAMCOL_LT[s]}">${esc(nombreBando(s))}</th>`).join("")}</tr></thead>
    <tbody>${[1, 2, 3, 4].map(tp => `<tr class="${tp === tray.tp ? "ahora" : ""}"><th>${T.hud.pi(tp)}</th>${[0, 1].map(s => `<td>${porPI(s)(tp)}</td>`).join("")}</tr>`).join("")}
    ${[0, 1].some(s => desglosePV(s).bono) ? `<tr><th>${M.bonoNota}</th>${[0, 1].map(s => `<td>${desglosePV(s).bono}</td>`).join("")}</tr>` : ""}
    ${[0, 1].some(s => desglosePV(s).primaria) ? `<tr><th>${M.primaria}</th>${[0, 1].map(s => `<td>${desglosePV(s).primaria}</td>`).join("")}</tr>` : ""}</tbody>
    <tfoot><tr><th>${M.total}</th>${[0, 1].map(s => `<td><b>${scoreTotal(s)}</b></td>`).join("")}</tr></tfoot></table>`;
  return tot + crit + htmlTactica(m, fila) + ases + sencillo + tabla;
}
export function renderMision() {
  const box = typeof document !== "undefined" && document.getElementById("misionbox");
  if (!box) return;
  const h = htmlMision();
  if (box._html !== h) { box.innerHTML = h; box._html = h; }
  const b = document.getElementById("misionhud");
  if (b) b.classList.toggle("sin-op", !misionActual().op);
}

/* ---------- las acciones de misión del agente seleccionado (barra de acciones, en oro) ---------- */
// los botones de la ficha (panels.js) que la barra de acciones refleja; solo los que se pueden hacer ahora
export function botonMision(op) {
  if (!op || !mayControl(op)) return "";
  return accionesDe(op).filter(id => UNICAS[id] && puedeUnica(op, id, OPS, tray).ok).map(id => {
    const tx = T.unicas[id];
    return `<button id="misionbtn-${id}" class="mision" data-mision="${id}" title="${esc(tx.desc)}">◎ ${esc(tx.nombre)} · ${paUnica(op, id)} ${G.pa.abrev}${etiquetaMision(op, id)}</button>`;
  }).join("");
}
// a qué objetivo, marcador o enemigo (si hay varios): pregunta a quien juega
const elegirBlanco = (op, id) => async (tipo, ids) => elegirOpcion({ titulo: tipo === "orbeDestino" ? M.orbeDestino : T.unicas[id].nombre, quien: op.name,
  texto: tipo === "orbeDestino" ? M.orbeDestinoTexto : M.elegirBlanco, porDefecto: ids[0],
  opciones: ids.map(b => ({ id: b, etiqueta: tipo === "orbeDestino" ? nombreObjetivo(b) : nombreBlanco(id, b) })) });
export async function usarAccionMision(op, id) {
  const p = puedeUnica(op, id, OPS, tray);
  if (!p.ok) { hint(T.unicas.motivo[p.motivo] || ""); return false; }
  if (!esDeLaIA(op.team) && !(await prepararMision(op, id))) return false;   // Comunión: se confirma antes de gastar (Aguijones Alados Véspid)
  const ok = await hacerAccionMision(op, id, esDeLaIA(op.team) ? null : elegirBlanco(op, id));
  if (ok) renderAll();
  return ok;
}

// La orden de otro agente (Casco de comunión): ya está pagada y guardada
export const ordenarMision = (op, id) => hacerAccionMision(op, id, elegirBlanco(op, id), false);

/* ---------- marcas de los objetivos y marcadores de misión en el mapa 2D (board.js) ---------- */
// { transmite: bool, chapas: [{ glifo, fill, titulo, color? }] }
export function marcasDe(objId) {
  const m = misionActual();
  if (!m.op && m.modo !== "aprobadas") return null;
  const ch = [], K = M.marca, a = m.asegurado[objId];
  if (a === 0 || a === 1) ch.push({ glifo: "⚑", fill: "bando" + a, titulo: K.asegurado });
  if (m.transmite.includes(objId)) ch.push({ glifo: "≋", fill: "#e2b23c", titulo: K.transmite });
  if (m.saqueado.includes(objId)) ch.push({ glifo: "✕", fill: "#8a8170", titulo: K.saqueado, color: "#f5e9d8" });
  if (m.orbe === objId) ch.push({ glifo: "●", fill: "#b48cff", titulo: K.orbe });
  if ((m.datos || {})[objId] > 0) ch.push({ glifo: String(m.datos[objId]), fill: "#7fd0e8", titulo: K.datos(m.datos[objId]) });
  if ((m.inerte || []).includes(objId)) ch.push({ glifo: "⏻", fill: "#5c6670", titulo: K.inerte, color: "#e8e2d8" });
  if ((m.descargado || []).includes(objId)) ch.push({ glifo: "⤓", fill: "#8a8170", titulo: K.descargado, color: "#f5e9d8" });
  for (const s of [0, 1]) {
    if (m.dispositivo[s].includes(objId)) ch.push({ glifo: "⌬", fill: "bando" + s, titulo: K.dispositivo });
    if ((m.martir[objId] || [0, 0])[s] > 0) ch.push({ glifo: "✝", fill: "bando" + s, titulo: K.martir(m.martir[objId][s]) });
    if (m.despejado[s].includes(objId)) ch.push({ glifo: "✓", fill: "bando" + s, titulo: K.despejado });
    if (m.barrido[s].includes(objId)) ch.push({ glifo: "≫", fill: "bando" + s, titulo: K.barrido });
  }
  return { transmite: m.transmite.includes(objId), chapas: ch };
}
// Guías en el mapa para tu táctica (si la ves): el territorio rival (Flanco, Enviado, Plantar estandarte) y la línea de
// los flancos. -> { zona: { x, y, w, h }, bando, linea: [x1, y1, x2, y2] | null, texto } | null
export function guias() {
  const m = misionActual();
  if (m.modo !== "aprobadas") return null;
  const s = [0, 1].find(k => ["flanco", "enviado", "estandarte"].includes(m.tac[k]) && veoTactica(k) && (veoSecretoDe(k) || control.ia === null));
  if (s === undefined) return null;
  const g = geo(), rival = 1 - s, bajo = (rival === 0) === g.bajo0;
  const zona = g.eje === "x" ? { x: bajo ? 0 : g.w / 2, y: 0, w: g.w / 2, h: g.h } : { x: 0, y: bajo ? 0 : g.h / 2, w: g.w, h: g.h / 2 };
  const linea = m.tac[s] !== "flanco" ? null : g.eje === "x" ? [0, g.h / 2, g.w, g.h / 2] : [g.w / 2, 0, g.w / 2, g.h];
  return { zona, bando: s, linea, texto: M.guiaTerritorio };
}
const GLIFO = { intel: "✉", recup: "◆", estandarte: "⚐", obj: "◎", baliza: "⌖" };
export const sueltos = () => (misionActual().cargas || []).filter(c => !c.lleva && c.tipo !== "obj")
  .map(c => ({ x: c.x, y: c.y, glifo: GLIFO[c.tipo], fill: c.dueno === 0 || c.dueno === 1 ? "bando" + c.dueno : "#cbbfa4", titulo: M.carga[c.tipo] }));
export function cargados() {
  const out = [], n = {};
  for (const c of misionActual().cargas || []) if (c.lleva) {
    n[c.lleva] = n[c.lleva] | 0;
    out.push({ lleva: c.lleva, i: n[c.lleva]++, glifo: GLIFO[c.tipo], fill: c.tipo === "obj" ? "#cbbfa4" : "bando" + c.dueno, titulo: M.lleva(M.carga[c.tipo]) });
  }
  return out;
}

/* ---------- gambitos de misión en la pantalla de ardides de la fase de estrategia (inicio.js) ---------- */
// opcion(v, titulo, desc, { activa, deshabilitada }) es el ayudante de inicio.js. Los textos no dicen qué táctica tiene
// cada bando (la pantalla la ven los dos): el gambito de la táctica se abre siempre en secreto.
export function gambitosMisionHTML(lado, mio, opcion) {
  const m = misionActual();
  if (m.modo !== "aprobadas") return "";
  const tp = tray.tp, P = gambitosPendientes(m, lado, tp), d = !mio;
  let h = "";
  if (!m.tac[lado]) h += opcion("mis:tactica", M.gTactica, M.gTacticaDesc, { deshabilitada: d });
  if (tp === 1) h += opcion("mis:primaria", M.gPrimaria, m.prim[lado] !== null ? M.gHecho : M.gPrimariaDesc, { activa: m.prim[lado] !== null, deshabilitada: d || m.prim[lado] !== null });
  if (m.tac[lado]) h += opcion("mis:tac", M.gTac, M.gTacDesc, { deshabilitada: d });
  if (m.op === "reclamar" && tp >= 2) h += opcion("mis:reclamar", M.gReclamar, m.reclamo[lado] ? `${nombreObjetivo(m.reclamo[lado].obj)} · ${M.reclamoTipo[m.reclamo[lado].tipo]}` : M.gReclamarDesc,
    { activa: !!m.reclamo[lado], deshabilitada: d || !P.includes("reclamar") });
  if (m.op === "reiniciar") h += opcion("mis:reiniciar", M.gReiniciar, m.reinicio[lado] ? M.gHecho : M.gReiniciarDesc, { activa: !!m.reinicio[lado], deshabilitada: d || !!m.reinicio[lado] });
  return h ? `<div class="pant-grupo"><h3>${M.gTitulo}</h3>${h}</div>` : "";
}
// ¿le faltan gambitos de misión a `lado`? (la táctica sin elegir también cuenta)
export const faltanGambitos = lado => { const m = misionActual(); return m.modo === "aprobadas" && (!m.tac[lado] || gambitosPendientes(m, lado, tray.tp).length > 0); };
export async function usarGambitoMision(lado, v) {
  const m = misionActual(), n = nombreBando(lado);
  if (v === "mis:tactica") return elegirTacticaSecreta(lado, id => fijarTactica(lado, id));
  if (v === "mis:primaria") {
    const col = await elegirSecreto(lado, { titulo: M.gPrimaria, texto: M.gPrimariaTexto,
      opciones: [0, 1, 2].map(c => ({ id: c, etiqueta: M.colNombre[c], detalle: M.primariaDet[c] })) });
    if (col !== null && col !== undefined) fijarPrimaria(lado, col);
    return;
  }
  if (v === "mis:tac") {   // el gambito de la táctica (Flanco: revelarla; Enviado: elegir el agente), en secreto
    const id = m.tac[lado];
    if (id === "flanco") {
      const r = await elegirSecreto(lado, { titulo: M.ops.flanco.nombre, texto: m.tacRev[lado] ? M.flancoYa : M.flancoTexto,
        opciones: m.tacRev[lado] ? [{ id: "no", etiqueta: M.entendido }] : [{ id: "si", etiqueta: M.flancoRevelar }, { id: "no", etiqueta: M.flancoAun }] });
      if (r === "si") revelarFlanco(lado);
      return;
    }
    if (id === "enviado" && tray.tp >= 2) {
      if (m.enviado[lado]) { await elegirSecreto(lado, { titulo: M.ops.enviado.nombre, texto: M.enviadoYa((OPS.find(o => o.id === m.enviado[lado]) || {}).name || ""), opciones: [{ id: "ok", etiqueta: M.entendido }] }); return; }
      const c = candidatosEnviado(lado);
      const op = await elegirSecreto(lado, { titulo: M.ops.enviado.nombre, texto: M.enviadoTexto, opciones: c.map(o => ({ id: o.id, etiqueta: o.name, detalle: `${o.wounds}/${o.maxW}` })) });
      if (op) fijarEnviado(lado, op);
      return;
    }
    await elegirSecreto(lado, { titulo: M.gTac, texto: id === "enviado" ? M.enviadoPI1 : M.sinGambito(M.ops[id].nombre), opciones: [{ id: "ok", etiqueta: M.entendido }] });
    return;
  }
  if (v === "mis:reclamar") {
    const libres = idsObjetivos().filter(id => !m.reclamados[lado].includes(id));
    const opciones = libres.flatMap(id => ["controlar", "sinRival"].map(t => ({ id: id + "|" + t, etiqueta: `${nombreObjetivo(id)} · ${M.reclamoTipo[t]}` })));
    const r = await elegirOpcion({ titulo: M.gReclamar, quien: n, texto: M.gReclamarTexto, opciones, porDefecto: null });
    if (r) { const [obj, t] = r.split("|"); fijarReclamo(lado, obj, t); }
    return;
  }
  if (v === "mis:reiniciar") {
    const ids = idsObjetivos();
    const r = await elegirSecreto(lado, { titulo: M.gReiniciar, texto: M.gReiniciarTexto, opciones: ids.map((id, i) => ({ id, etiqueta: `${i + 1} · ${nombreObjetivo(id)}` })) });
    if (r) fijarReinicio(lado, r);
  }
}
// La computadora: sus gambitos de misión en la fase de estrategia (heurísticas sencillas)
export function gambitosIA(lado) {
  const m = misionActual();
  if (m.modo !== "aprobadas") return;
  if (!m.tac[lado]) fijarTactica(lado, tacticaIA(lado));
  if (tray.tp === 1 && m.prim[lado] === null) fijarPrimaria(lado, OBJECTIVES.length >= 3 && m.op ? 0 : 2);   // crítica si hay objetivos; si no, asesinato
  if (m.tac[lado] === "flanco" && tray.tp >= 2 && !m.tacRev[lado]) revelarFlanco(lado);
  if (m.tac[lado] === "enviado" && tray.tp >= 2 && !m.enviado[lado]) {
    const c = candidatosEnviado(lado).sort((a, b) => b.wounds - a.wounds)[0];
    if (c) fijarEnviado(lado, c.id);
  }
  if (m.op === "reclamar" && tray.tp >= 2 && !m.reclamo[lado]) {
    const p = papel(), libres = idsObjetivos().filter(id => !m.reclamados[lado].includes(id));
    const obj = libres.find(id => p[id] === lado) || libres.find(id => p[id] === "centro") || libres[0];
    if (obj) fijarReclamo(lado, obj, "controlar");
  }
  if (m.op === "reiniciar" && !m.reinicio[lado]) {
    const ids = idsObjetivos(), p = papel();
    fijarReinicio(lado, ids.find(id => p[id] === 1 - lado) || ids[0]);   // que quede inerte uno que no es el suyo
  }
}

export function wireMisiones() {
  registrarAccionesMision();
  setAlRevelar(mostrarMazo);
  marcasObjetivo.de = marcasDe; marcasObjetivo.sueltos = sueltos; marcasObjetivo.cargados = cargados; marcasObjetivo.guias = guias;
  alPintarOps(renderMision);
  const b = document.getElementById("misionhud");
  if (b) b.onclick = () => { renderMision(); abrirPestana("mision"); };
  const box = document.getElementById("misionbox");
  if (box) box.addEventListener("click", async ev => {
    const k = ev.target.closest("[data-carta]");
    if (k) { const c = carta(k.dataset.carta); if (c) mostrarCarta(c); return; }
    const v = ev.target.closest("[data-ver]");
    if (v) {   // dos en el mismo aparato: ver la táctica y la primaria propias unos segundos
      const s = +v.dataset.ver, r = await elegirSecreto(s, { titulo: M.verLaMia, texto: M.verTexto, opciones: [{ id: "ver", etiqueta: M.ver }] });
      if (r !== "ver") return;
      verAhora[s] = true; renderMision();
      setTimeout(() => { verAhora[s] = false; renderMision(); }, 8000);
    }
  });
  renderMision();
}
// la carta en grande (imagen del mod de Steam, cargada en este navegador)
function mostrarCarta(c) {
  let ov = document.getElementById("cardview");
  if (!ov) { ov = document.createElement("div"); ov.id = "cardview"; ov.onclick = () => ov.remove(); document.body.appendChild(ov); }
  ov.innerHTML = `<figure><img alt="${esc(c.name)}"><figcaption>${esc(c.name)}${T.operaciones.cerrarCarta}</figcaption></figure>`;
  cardImage(c).then(u => { const im = ov.querySelector("img"); if (im) im.src = u; }, () => {});
}
