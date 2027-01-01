/**
 * Barra de mando (index.html #acciones): la única barra de acciones de la partida, igual en el teléfono de pie
 * (abajo, en fila), acostado y en escritorio (a la derecha, en columna); solo cambia la hoja de estilos (src/hud.css).
 *   · Con un agente tuyo seleccionado: botones cuadrados grandes con icono propio, una palabra y su costo en PA, y FIN.
 *   · Sin selección: lo mínimo, Deshacer (lo demás está en el menú ☰; el punto de inflexión se cierra solo, finpunto.js).
 *   · Un modo propio (despliegue, reacción) pone sus botones (setModoEspecial).
 *
 * No tiene lógica propia: cada botón refleja uno de la ficha del agente (panels.js) o del marcador (index.html), con su
 * título y estado, y al tocarlo pulsa el original. Qué botones salen y cuál es el principal lo decide relevancia.js.
 */
import { state } from '../state.js';
import { T } from '../i18n/es.js';
import { WPN } from '../config.js';
import { OPS } from '../engine/world.js';
import { RULES } from '../rules/index.js';
import { accionesLegales, alcanzaExtra, armaParaDisparar, cargarOculto, costeAccion, esAutoBlanco, enZonaDeControl, puede, soloPorRegla } from '../game/acciones.js';
import { peleaEnPuerta } from '../game/puertas.js';
import { aviso } from './dom.js';
import { renderHabilidades, alternarHabilidades, activables } from './habilidades.js';
import { relevancia, controlaAtacante } from './relevancia.js';
import { mayControl } from '../net/sync.js';
import { esDeLaIA } from './control.js';
import { porQueNoActua } from './turno.js';
import { pintarBotonDados } from './dadounico.js';
import { renderAgenteSel } from './agentesel.js';
import { ICONO } from './iconos.js';
import { botonArma } from './armas.js';
import { botonDisparo } from './vespid.js';
import { barraBajoTierra } from './mantifex-mapa.js';

// sin selección: [id del botón original, icono]
const DE_LA_PARTIDA = [["undo", "revertir"]];

let alQuitarSeleccion = () => {}, atacaste = -1e9;
// 🪽 volar (Vuelo inmaterial): input.js dice si el agente seleccionado puede y si ya lo eligió
// movRevertible: el último movimiento del agente seleccionado si aún se puede revertir ({ tipos }) o null; revertir: lo revierte (panels.js)
export const accionesHooks = { volarTitulo: () => null, volar: () => false, volando: () => false, porQue: () => null, porQueCorto: () => null, movRevertible: () => null, revertir: () => {},
  extra: [], finActivacion: [] };   // finActivacion: (op) al completar una activación o reacción · extra: (op) => [{ id, ico, corto, title, pa?, activo?, hacer() }] botones de las reglas de un comando
// modos que ponen sus propios botones (despliegue, reacción): { html() -> string|null, click(boton) }; el primero que devuelva html manda
const especiales = [];
let especial = null;
export const setModoEspecial = (m, primero) => { if (primero) especiales.unshift(m); else especiales.push(m); };

let sub = null, subDe = null;   // submenú abierto: "mover" | "arma" (se cierra al cambiar de agente)
const attr = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// un botón de la barra: icono, una palabra y el costo en PA (si cuesta)
function boton(b) {
  const cls = ["accion", ...(b.cls || []), b.principal ? "principal" : "", b.estado === "atenuado" ? "atenuado" : ""].filter(Boolean).join(" ");
  const pa = b.pa ? `<span class="ac-pa" aria-hidden="true">${b.pa} ${T.acciones.pa}</span>` : "";
  const titulo = b.title ? ` title="${attr(b.title + (b.pa ? " · " + T.acciones.costo(b.pa) : ""))}" aria-label="${attr(b.title + (b.pa ? " · " + T.acciones.costo(b.pa) : ""))}"` : "";
  return `<button class="${cls}" ${b.attrs || ""}${titulo}${b.estado === "atenuado" ? ' aria-disabled="true"' : ""}>` +
    `<span class="ac-ico">${b.dibujo || ICONO[b.ico] || ""}</span><span class="ac-txt">${attr(b.corto)}</span>${b.modo || ""}${b.sub ? `<small class="ac-sub">${attr(b.sub)}</small>` : ""}${pa}</button>`;
}
// un botón reflejo del original de la ficha (su título y su estado); ico = clave de iconos.js
function dePanel(id, ico, estado, extra = {}) {
  const src = document.getElementById(id);
  if (!src) return null;
  const corto = (T.acciones.corto[id] || (id.startsWith("misionbtn-") ? T.acciones.corto.misionbtn : null) || ["", ""])[1];
  return { id, ico, corto, cls: [...src.classList].filter(c => c !== "mini" && c !== "restricted"), attrs: `data-press="${id}"`, title: src.title || corto,
    estado: src.disabled ? "atenuado" : estado, ...extra };
}

// sin selección: Deshacer
function deLaPartida() {
  const fuera = [];
  for (const [id, ico] of DE_LA_PARTIDA) {
    const src = document.getElementById(id);
    if (!src || src.hidden) continue;
    fuera.push(dePanel(id, ico, "ok"));
  }
  return fuera;
}

// con un agente: las acciones en orden fijo (los botones no saltan de sitio) y la principal resaltada; FIN al final
function delAgente(s) {
  if (!controlaAtacante({ puedeControlar: mayControl(s), esIA: esDeLaIA(s.team), motivoNoActua: porQueNoActua(s) })) return [];
  if (subDe !== s.id) { sub = null; subDe = s.id; }
  const legalL = accionesLegales(s, OPS), legal = Object.fromEntries(legalL.map(a => [a.accion, a]));
  if (!document.getElementById("mv-charge")) delete legal.charge;
  // si con el arma en mano no puede disparar (es de combate o, oculto, no es Silenciosa) pero lleva otra que sí, manda esa: Apuntar la pone en mano
  const arma = armaParaDisparar(s, OPS), cambia = !!arma && arma !== s.weapon;
  if (cambia) { const con = { ...s, weapon: arma }; legal.shoot = { accion: "shoot", coste: costeAccion(con, "shoot"), ...puede(con, "shoot", OPS) }; }
  const coste = a => legal[a] && legal[a].coste > 0 ? legal[a].coste : 0;
  const ordSrc = document.getElementById("ordbtn");
  const ord = RULES.orders && ordSrc && !s.reserva ? { fija: ordSrc.classList.contains("fijada") } : null;
  const enMano = s.weapons.filter(k => WPN[k] && !soloPorRegla(WPN[k]));   // la antorcha celeste y el bidón del Kema solo salen con su regla
  const r = relevancia({
    listo: !!s.ready, oculto: !!ord && s.order === "conceal", silenciosa: !!arma, ocultoPuede: cargarOculto.some(f => f(s)), trabado: enZonaDeControl(s, OPS).length > 0, enPuerta: peleaEnPuerta(s, OPS).ok || alcanzaExtra(s, OPS).length > 0, disparaTrabado: !!(s.contundente && s.gratisDisparar), autoBlanco: esAutoBlanco(s), legal,
    armaDistancia: !s.bajoTierra && s.weapons.some(k => WPN[k] && WPN[k].type === "R"), apuntando: state.mode === "target", conBlanco: !!state.target && state.target.alive && !cambia,
    nArmas: s.bajoTierra ? 0 : enMano.length, habilidades: activables().length, objetos: 0, orden: ord });
  const B = T.acciones.abanico;
  // si acaba de mover, correr o cargar (y no hizo nada después), ese mismo botón pasa a ser «Revertir»
  const rev = accionesHooks.movRevertible();
  const claveRev = rev && rev.tipos.length ? (rev.tipos.includes("charge") ? "cargar" : "mover") : null;
  if (claveRev && !r.botones.some(b => b.id === claveRev)) r.botones.push({ id: claveRev, estado: "ok" });
  if (claveRev === "mover") sub = null;
  if (sub === "mover" && !r.mover.length) sub = null;
  if (sub === "arma" && enMano.length < 2) sub = null;
  const fin = r.fin ? dePanel("endact", "fin", "ok", { corto: B.fin }) : null;
  if (fin) fin.cls.push("fin");
  if (sub) {   // las opciones del submenú, con «Volver» delante
    const [, corto] = B.volver;
    const lista = [{ id: "volver", ico: "volver", corto, cls: ["volver"], attrs: 'data-sub-cerrar="1"', title: B.volverTitulo, estado: "ok" }];
    if (sub === "mover") for (const m of r.mover) {
      const b = dePanel("mv-" + m.id, m.id === "reposition" ? "mover" : m.id === "dash" ? "correr" : "retroceder", m.estado, { attrs: `data-press="mv-${m.id}" data-cierra-sub="1"`, pa: coste(m.id) });
      if (b) { if (b.estado === "atenuado") b.sub = accionesHooks.porQueCorto("mv-" + m.id) || ""; lista.push(b); }
    } else for (const k of enMano) lista.push({ id: "w:" + k, ...botonArma(s, k),
      cls: ["con-arma", s.weapon === k ? "active" : ""], attrs: `data-arma="${attr(k)}" data-cierra-sub="1"`, title: WPN[k].name, estado: "ok" });
    return fin ? [...lista, fin] : lista;
  }
  const por = {
    mover: () => ({ id: "mover", ico: "mover", corto: B.mover[1], cls: ["mov"], attrs: 'data-sub="mover"', title: B.moverTitulo, pa: coste("reposition") }),
    cargar: () => dePanel("mv-charge", "cargar", null, { pa: coste("charge") }),
    apuntar: () => dePanel("tgtbtn", "apuntar", null, { pa: coste("shoot") }),
    disparar: () => dePanel("shootbtn", "disparar", null, { pa: coste("shoot"), ...botonDisparo(s, state.target) }),   // sub: lo que cuesta en Comunión
    combatir: () => dePanel("fightbtn", "combatir", null, { pa: coste("fight") }),
    orden: () => {
      const o = ordSrc.classList.contains("engage") ? "engage" : "conceal";
      return { ...dePanel("ordbtn", o === "engage" ? "trabarse" : "ocultarse", null), corto: T.ordenColor[o + "Corto"], title: T.ordenColor[o] };
    },
    arma: () => ({ id: "arma", ico: "arma", ...(WPN[s.weapon] && (({ dibujo, modo }) => ({ dibujo: dibujo + modo }))(botonArma(s, s.weapon))), corto: B.arma[1], cls: ["llevo-arma"], attrs: 'data-sub="arma"', title: B.armaTitulo }),
    habilidad: () => ({ id: "habilidad", ico: "habilidad", corto: T.habilidadesHud.corto, attrs: 'data-habilidades="1"', title: T.habilidadesHud.titulo }),
  };
  if (claveRev) por[claveRev] = () => ({ id: "revertir", ico: "revertir", corto: B.revertir[1], cls: ["revertir"], attrs: 'data-revertir="1"',
    title: B.revertirTitulo(T.mover.nombre[rev.tipos[rev.tipos.length - 1]] || ""), estado: "ok" });
  const ORDEN = ["mover", "cargar", "apuntar", "disparar", "combatir", "habilidad", "arma", "orden"];
  const PRESS = { cargar: "mv-charge", apuntar: "tgtbtn", disparar: "shootbtn", combatir: "fightbtn", orden: "ordbtn" };
  const lista = [];
  for (const id of ORDEN) {
    const b = r.botones.find(x => x.id === id);
    const mk = b && por[id] && por[id]();
    if (!mk) continue;
    mk.estado = b.estado === "atenuado" || mk.estado === "atenuado" ? "atenuado" : "ok";
    mk.principal = id === r.principal && !claveRev;
    // apagado: el motivo, en dos palabras, en el mismo botón; al tocarlo sale entero
    if (mk.estado === "atenuado" && !mk.sub) mk.sub = accionesHooks.porQueCorto(PRESS[id] || (r.mover[0] && "mv-" + r.mover[0].id)) || "";
    lista.push(mk);
  }
  // la acción de misión (Asegurar, Saquear, Transmitir), en oro, cuando se puede hacer
  for (const mis of document.querySelectorAll("[id^=misionbtn-]"))
    lista.push(dePanel(mis.id, "mision", "ok", { corto: mis.textContent.replace(/^◎\s*/, "").split(" · ")[0], sub: mis.textContent.split(" · ")[2] || "", cls: ["mision"] }));
  // volar (Vuelo inmaterial): pulsa el original de input.js
  if (accionesHooks.volar()) lista.push({ id: "volar", ico: "volar", corto: T.mover.volarCorto, cls: accionesHooks.volando() ? ["active"] : [], attrs: 'data-press="volarsel"', title: accionesHooks.volarTitulo() || T.mover.volarTitulo, estado: "ok" });
  for (const x of accionesHooks.extra.flatMap(f => f(s))) lista[x.primero ? "unshift" : "push"]({ id: x.id, ico: x.ico, corto: x.corto, pa: x.pa, sub: x.sub, title: x.title, cls: x.activo ? ["active"] : [], attrs: `data-extra="${x.id}"`, estado: "ok" });
  return fin ? [...lista, fin] : lista;
}

// Con un agente elegido la pista (#hint) no se ve: lo que acaba de explicar un botón que se enciende sale también en un aviso
function explicarPista(encendido) {
  const t = document.getElementById("hint").textContent, viejo = document.querySelector('#avisos [data-clave="explica"]');
  if (!encendido) { if (viejo) viejo.remove(); } else if (t) aviso(attr(t), false, { siempre: true, ms: 8000, clave: "explica" });
}
// un borde difuminado avisa de que hay más botones hacia ese lado
function bordesCarril(c) {
  if (!c) return;
  c.classList.toggle("mas-izq", c.scrollLeft > 2);
  c.classList.toggle("mas-der", c.scrollLeft + c.clientWidth < c.scrollWidth - 2);
}

export function renderAcciones() {
  const bar = document.getElementById("acciones");
  if (!bar) return;
  renderAgenteSel();
  let propio = null;
  especial = null;
  for (const m of especiales) { const h = m.html(); if (h != null) { propio = h; especial = m; break; } }
  bar.classList.toggle("especial", propio != null);
  document.body.classList.toggle("modo-especial", propio != null);
  if (propio != null) {
    if (bar._html !== propio) { bar.innerHTML = propio; bar._html = propio; }
    return;
  }
  const conAgente = !!(state.sel && state.sel.alive);
  const volar = document.getElementById("volarsel");
  if (volar) volar.hidden = !(conAgente && accionesHooks.volar());
  const botones = conAgente ? delAgente(state.sel) : deLaPartida();
  // un carril que se desliza con las acciones y, fuera de él, FIN: ningún botón queda debajo de FIN
  const hay = botones.filter(Boolean), esFin = b => (b.cls || []).includes("fin");
  const html = `<div class="ac-carril">${conAgente ? "" : barraBajoTierra.html()}${hay.filter(b => !esFin(b)).map(boton).join("")}</div>${hay.filter(esFin).map(boton).join("")}`;
  bar.classList.toggle("con-agente", conAgente);
  if (bar._html !== html) {
    const antes = bar.querySelector(".ac-carril"), x = antes ? antes.scrollLeft : 0, mismo = bar._agente === (conAgente ? state.sel.id : null);
    bar.innerHTML = html; bar._html = html; bar._agente = conAgente ? state.sel.id : null;
    const carril = bar.querySelector(".ac-carril");
    if (mismo) carril.scrollLeft = x;   // al redibujar no vuelve al principio
    carril.addEventListener("scroll", () => bordesCarril(carril), { passive: true });
  }
  bordesCarril(bar.querySelector(".ac-carril"));
  renderHabilidades();
  pintarBotonDados();
}

// onQuitar: qué hacer al tocar ✕ (quitar la selección); lo pasa main.js para no crear ciclos.
export function wireAcciones(onQuitar) {
  if (onQuitar) alQuitarSeleccion = onQuitar;
  const bar = document.getElementById("acciones");
  if (!bar) return;
  bar.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.esp && especial) { especial.click(b); return; }
    if (b.dataset.extra) { const x = state.sel && accionesHooks.extra.flatMap(f => f(state.sel)).find(e => e.id === b.dataset.extra); if (x) { x.hacer(); if (x.explica) explicarPista(!x.activo); } return; }
    if (b.dataset.bajo) { accionesHooks.elegir(b.dataset.bajo); return; }   // un Mántifex bajo tierra
    if (b.dataset.revertir) { accionesHooks.revertir(); return; }
    if (b.dataset.habilidades) { alternarHabilidades(); return; }
    if (b.dataset.sub) { sub = sub === b.dataset.sub ? null : b.dataset.sub; renderAcciones(); return; }
    if (b.dataset.subCerrar) { sub = null; renderAcciones(); return; }
    if (b.dataset.arma) {   // cambiar de arma: pulsa el botón de la ficha
      const r = document.querySelector(`#opcard input[name=wpn][value="${CSS.escape(b.dataset.arma)}"]`);
      sub = null; if (r) r.click(); else renderAcciones();
      return;
    }
    if (b.dataset.cierraSub) sub = null;
    const noDisponible = b.getAttribute("aria-disabled") === "true";
    // un botón que no se puede usar (o que las reglas restringen) explica por qué, en un aviso
    if (noDisponible || b.classList.contains("restricted")) {
      const razon = accionesHooks.porQue && accionesHooks.porQue(b.dataset.press);
      if (razon) aviso(attr(razon).replace(/&lt;(\/?b)>/g, "<$1>"), false, { siempre: true, ms: 6000, clave: "explica" });
    }
    if (noDisponible) return;
    // un doble toque en Combatir o Disparar no ataca dos veces: el ataque tarda un momento en abrir su pantalla
    if (b.dataset.press === "fightbtn" || b.dataset.press === "shootbtn") { if (performance.now() - atacaste < 600) return; atacaste = performance.now(); }
    const src = b.dataset.press && document.getElementById(b.dataset.press);
    if (src) src.click();
  });
  const quitar = document.getElementById("quitarsel");
  if (quitar) quitar.onclick = () => alQuitarSeleccion();
  renderAcciones();
}
