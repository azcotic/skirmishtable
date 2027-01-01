/**
 * Las reglas de un comando durante la partida: sus reglas de facción (valen para todos sus agentes, salvo que el texto diga otra cosa),
 * lo que eligió antes de jugar (tácticas de capítulo, Gran Plan) y sus ardides. Usa la misma hoja que la ficha de un agente
 * (dialog#ficha, ficha.js). La abre cualquier botón con data-reglas: el menú ☰, las pantallas de ardides y la ficha del agente;
 * data-reglas vacío es el bando propio, y arriba se cambia al del rival.
 */
import { T } from '../i18n/es.js';
import { ARDIDES } from '../i18n/nombres.js';
import { TEAMCOL, TEAMCOL_LT, TEAMNAME } from '../config.js';
import { comandoPorId } from '../data/teams/index.js';
import { teamOf } from '../view3d/units.js';
import { state } from '../state.js';
import { net, online } from '../net/sync.js';
import { control } from './control.js';
import { bandoEnTurno } from './turno.js';
import { tacticasDeBando } from './ardides.js';
import { asterismosActivos, formacion } from './saurios-plan.js';
import { emblemaDe } from './facciones.js';
import { sprite } from './sprites.js';
import { ICONO } from './iconos.js';
import { tray } from './panels.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Las reglas de facción de un comando: [{ id, nombre, desc }] (también para la formación, formacion.js)
export function reglasDeComando(c) {
  const ids = (c && c.reglasFaccion) || [], F = T.fichaDatos;
  const l = ids.filter(id => T.reglasFaccion[id]).map(id => ({ id, nombre: T.reglasFaccion[id][0], desc: T.reglasFaccion[id][1] }));
  if (c && Object.values(c.agentes).some(a => a.astartes) && !ids.some(id => id.startsWith("astartes"))) l.push({ id: "astartes", nombre: F.astartes, desc: c.astartesBolter ? F.astartesBolterDesc : F.astartesDesc });
  return l;
}
// Lo elegido antes de jugar que vale para todo el comando
function elegido(c, s) {
  const Z = T.saurios;
  if (c.tacticas) return tacticasDeBando(s).filter(Boolean).map(id => ({ id, nombre: (c.tacticas.find(x => x.id === id) || {}).nombre || id, desc: (T.tacticas.desc || {})[id] || "" }));
  const f = c.id === "3272457903" ? formacion(s) : null;
  return f ? [{ id: f, nombre: Z.formacion[f].nombre, desc: Z.fichaActivos(asterismosActivos(s).map(id => Z.asterismo[id].nombre)) }] : [];
}
// El equipo que lleva: el de facción y el universal
const equipoElegido = s => [...((tray.equipoFaccion || [])[s] || []), ...((tray.equipoUniversal || [])[s] || [])].filter(id => T.equipo.nombre[id])
  .map(id => ({ nombre: T.equipo.nombre[id], desc: T.equipo.desc[id] || "" }));
const propio = () => control.ia !== null ? 1 - control.ia : online() && (net.seat === 0 || net.seat === 1) ? net.seat : state.sel ? state.sel.team : bandoEnTurno() ?? 0;

export function abrirReglas(s = propio()) {
  const dlg = document.getElementById("ficha"), R = T.reglasComando, t = teamOf(s), c = comandoPorId(t && t.id);
  if (!dlg || !t) return;
  const e = emblemaDe(t.id), yo = propio(), nombre = x => (teamOf(x) || {}).name || TEAMNAME[x];
  const fila = (abierta, id) => x => `<details class="fi-hab"${abierta ? " open" : ""}><summary>${sprite(id(x), t.id)}<span><b>${esc(x.nombre)}</b><i>${esc(x.desc)}</i></span></summary></details>`;
  const seccion = (titulo, lista, abierta, id = x => x.nombre) => lista.length ? `<h3>${titulo}</h3>${lista.map(fila(abierta, id)).join("")}` : "";
  const ard = k => ((ARDIDES[t.id] || {})[k] || []).map(n => ({ nombre: n, desc: T.ardidDescDe(n, t.id) || T.pantallaArdides.sinDesc }));
  dlg.style.setProperty("--eq", TEAMCOL[s]);
  dlg.style.setProperty("--eqlt", TEAMCOL_LT[s]);
  dlg.innerHTML = `
    <header class="fi-cab rg-cab"><span class="ar-emb${e ? ` emb-${e}` : ""}" aria-hidden="true"></span>
      <div class="fi-tit"><h2 id="fichatitulo">${esc(nombre(s))}</h2><p>${R.titulo}</p></div>
      <button class="fi-x" data-cerrar="1" aria-label="${T.fichaDatos.cerrar}">${ICONO.cerrar}</button></header>
    <div class="ar-tabs rg-tabs" role="tablist">${[yo, 1 - yo].map(x => `<button role="tab" data-reglas="${x}" aria-selected="${x === s}">${x === yo ? R.mias : R.rival}</button>`).join("")}</div>
    <div class="fi-cuerpo">
      ${c ? seccion(R.faccion, reglasDeComando(c), true) + seccion(R.elegido, elegido(c, s), true, x => x.id) + seccion(R.equipo, equipoElegido(s), false) : ""}
      ${seccion(R.estrategia, ard("estrategia"), false)}${seccion(R.tiroteo, ard("tiroteo"), false)}
    </div>`;
  if (!dlg.open) dlg.show();
}

export function wireReglas() {
  document.addEventListener("click", ev => {
    const b = ev.target.closest && ev.target.closest("[data-reglas]");
    if (b) abrirReglas(b.dataset.reglas === "" ? undefined : +b.dataset.reglas);
  });
}
// Qué hace algo que se ofrece en plena jugada: un ardid, un objeto del equipo de facción o una regla de agente, por su nombre
export function queHace(n, id) {
  const E = T.equipo, objeto = Object.keys(E.nombre).find(k => E.nombre[k] === n && E.desc[k]);
  if (T.ardidDescDe(n, id)) return T.ardidDescDe(n, id);
  if (objeto) return E.desc[objeto];
  const R = T.fichaDatos.reglasAgente;
  for (const [k, l] of Object.entries(R || {})) if (!id || k.startsWith(id + ':')) for (const r of l) if (r[0].replace(/\*$/, '') === n) return r[1];
  const u = Object.values(T.unicas || {}).find(x => x && x.nombre === n && x.desc), f = Object.values(T.reglasFaccion || {}).find(x => x && x[0] === n);
  return (u && u.desc) || (f && f[1]) || '';
}
