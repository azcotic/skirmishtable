/**
 * Pantalla de formación de equipo (docs/FICHAS-PANTALLAS.md §2-4). Tres vistas en la misma pantalla del inicio:
 *  - formacion: arriba los desplegables de equipos guardados y recomendados; a la izquierda la escena con los agentes de
 *    pie sobre pedestales (retrato de cuerpo entero sacado de su modelo 3D); a la derecha el panel del agente elegido
 *    (perfil, armas, habilidades y sus elecciones); abajo la línea del equipo y "Confirmar equipo".
 *  - anadir: pantalla propia con todos los agentes del comando, − y + en cada fila; tocar la fila abre su ficha antes de añadirlo.
 *  - equipo: las 4 ranuras arriba y la lista de objetos (de facción y universal) con su explicación a la vista; un toque lleva o quita.
 *  - reglas: la misma lista con las reglas de la facción (y lo que se elige antes de jugar) y los ardides.
 * Aquí solo se construye el HTML y se aplican las acciones al borrador (src/game/formacion.js); inicio.js hace de
 * pegamento. Las acciones llegan como `data-a` de cada botón (o de cada desplegable, con su valor).
 */
import { haySprite, sprite } from './sprites.js';
import { ICONO } from './iconos.js';
import { iconoArma, nombreArma } from './armas.js';
import { reglasDeComando } from './reglascomando.js';
import { T, pulg, traducirRegla } from '../i18n/es.js';
import { pesoAgente, puedeAnadir, recomendadosDe } from '../data/teams/index.js';
import { equipoDeFaccion, equipoDelAgente, esDeFaccion, todoElEquipo, topeEquipo } from '../game/equipo.js';
import { COSTE_ARDID } from '../game/fases.js';
import { borrarEquipo, leerEquipos, renombrarEquipo, validarEquipo } from '../game/equiposGuardados.js';
import * as F from '../game/formacion.js';
import { coloresDe } from '../data/capitulos.js';
import { conexionLenta, cuerpoEnCache, figuraDeAgente, figurasDeFormacion, retratoCuerpo } from '../view3d/retratos.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const Q = () => T.fm2;

// El estado de la interfaz de la formación (una por bando)
export const nuevoEstadoUI = () => ({ vista: 'formacion', sel: 0, hoja: null, renombrando: null, nombreTmp: '', borrando: null, aviso: '',
  eqTab: 'faccion', rgTab: 'faccion', cand: null, orden: null, deshacer: null });   // cand: el agente que se mira en «Añadir»; deshacer: el último quitado

/* ---------- miniaturas de cuerpo entero (una por agente distinto) ---------- */
// clave "comando|agente" -> dataURL | null (no hay) | 'cargando'
const cuerpos = new Map();
let pendientes = 0, pedidas = 0, alTerminar = null, forzarCarga = false;
const claveCuerpo = (c, k) => { const f = figuraDeAgente(c.id, k); return `${c.id}|${f ? f.clave : k}`; };   // la figura de muestra de un agente
// Las figuras de la formación, una por hueco: los agentes repetidos llevan miniaturas distintas si el equipo las tiene
let memoFig = { firma: '', v: [] };
function figurasDe(b) {
  const c = F.comandoDe(b), ags = b.agentes.map((k, i) => ({ kind: `${c.prefijo}.${k}`, weapons: F.armasDe(b, i).map(w => `${c.prefijo}.${w}`) })), firma = c.id + (b.color || '') + JSON.stringify(ags);
  if (memoFig.firma !== firma) memoFig = { firma, v: figurasDeFormacion(c.id, ags, b.color) };
  return memoFig.v;
}
const claveHueco = (b, i) => { const f = figurasDe(b)[i]; return f ? `${F.comandoDe(b).id}|${f.clave}${b.color ? '|' + b.color : ''}` : claveCuerpo(F.comandoDe(b), b.agentes[i]); };
const urlDe = clave => { const u = cuerpos.get(clave); return typeof u === 'string' && u !== 'cargando' ? u : null; };
// Se avisa una vez que no queda ninguna miniatura de la formación por llegar (inicio.js precarga entonces el mapa)
export const alTerminarRetratos = fn => { alTerminar = fn; };
function pintarCuerpo(clave) {
  if (typeof document === 'undefined') return;
  const url = cuerpos.get(clave);
  for (const el of document.querySelectorAll(`[data-cuerpo="${clave}"]`)) {
    el.classList.toggle('con-imagen', typeof url === 'string' && url !== 'cargando');
    el.classList.toggle('cargando', url === 'cargando');
    if (typeof url === 'string' && url !== 'cargando') {
      if (el.tagName === 'IMG') el.src = url; else el.style.backgroundImage = `url("${url}")`;
    }
  }
  const p = document.querySelector('.fm2-progreso');
  if (p) { p.textContent = Q().cargandoMinis(pedidas - pendientes, pedidas); p.hidden = pendientes === 0; }
}
// Pide las miniaturas que falten de los agentes del borrador (de una en una: la cola está en retratos.js)
export function pedirCuerpos(b, { forzar = false } = {}) {
  const c = F.comandoDe(b);
  if (!c) return;
  if (forzar) forzarCarga = true;
  for (const [i, k] of b.agentes.entries()) {
    const clave = claveHueco(b, i);
    if (cuerpos.has(clave) && cuerpos.get(clave) !== null) continue;
    if (cuerpos.get(clave) === null && !forzar) continue;
    const fig = figurasDe(b)[i] || figuraDeAgente(c.id, k);
    if (!fig) { cuerpos.set(clave, null); continue; }
    cuerpos.set(clave, 'cargando'); pendientes++; pedidas++;
    const pedir = (conexionLenta() && !forzarCarga) ? cuerpoEnCache(c.id, fig) : retratoCuerpo(c.id, fig, { forzar });
    pedir.then(url => {
      cuerpos.set(clave, url || null); pendientes--;
      pintarCuerpo(clave);
      if (!pendientes && alTerminar) alTerminar();
    });
  }
  if (!pendientes && alTerminar) alTerminar();
}
// Cuántas de las miniaturas de la formación ya están y cuántas vienen de camino
export function cargaCuerpos(b) {
  const l = b.agentes.map((k, i) => cuerpos.get(claveHueco(b, i))), pendientes = l.filter(v => v === 'cargando').length;
  return { total: l.length, pendientes, listas: l.length - pendientes };
}
// La figura de muestra de los agentes sin retrato enlazado (pantalla Añadir): solo las que este navegador ya tiene guardadas. El modelo de un
// agente se baja al añadirlo al equipo (pedirCuerpos), no por mirar la lista: pedido del usuario
const miradas = new Set();
function pedirMuestras(c) {
  for (const k of Object.keys(c.agentes)) {
    const clave = claveCuerpo(c, k), fig = !c.agentes[k].imagen && !cuerpos.has(clave) && !miradas.has(clave) && figuraDeAgente(c.id, k);
    if (!fig) continue;
    miradas.add(clave);
    cuerpoEnCache(c.id, fig).then(url => { if (!url || cuerpos.has(clave)) return; cuerpos.set(clave, url); pintarCuerpo(clave); });
  }
}
const urlCuerpo = (c, k) => urlDe(claveCuerpo(c, k));
const faltanCuerpos = b => { const c = F.comandoDe(b); return b.agentes.some((k, i) => cuerpos.get(claveHueco(b, i)) === null && figuraDeAgente(c.id, k)); };

/* ---------- piezas comunes ---------- */
// Pedestal isométrico (dibujo propio): tapa en rombo con rejilla y dos caras laterales
// Pedestal: sprite de pixel art propio (src/assets/ui/pedestal.png y pedestal-sel.png, scripts/ui-pixelart.mjs), por CSS
const PEDESTAL = `<span class="fm2-ped-img" aria-hidden="true"></span>`;
// Silueta mientras llega la miniatura
const SILUETA = `<svg class="fm2-silueta" viewBox="0 0 40 80" aria-hidden="true"><path d="M20 4a7 7 0 1 1 0 14a7 7 0 1 1 0-14Zm-9 17h18l5 22-5 2-3-13v18l3 24h-7l-2-20-2 20h-7l3-24V31l-3 13-5-2Z"/></svg>`;
// Iconos de pixel art (src/assets/ui/ic-*.png)
const dibujoArma = (x, c) => iconoArma(x, c.id);
const ICONO_HAB = `<i class="ico ico-habilidad"></i>`;
const dibujoHab = (h, c) => (haySprite(h.nombre, c.id) ? sprite(h.nombre, c.id) : haySprite(h.id.replace(/^u:/, ''), c.id) ? sprite(h.id.replace(/^u:/, ''), c.id) : `<i class="fm2-ic hab">${ICONO_HAB}</i>`);
const ICONO_OK = '<svg viewBox="0 0 24 24"><path d="M4.5 12.8l5 5L19.5 6.6"/></svg>', ICONO_MENOS = '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>', ICONO_MAS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';

const datosAgente = (c, k) => c.agentes[k];
// Las habilidades de un agente: [{ id, tipo: 'pasiva'|'accion', nombre, desc, pendiente }]
function habilidadesDe(c, k) {
  const a = c.agentes[k], FD = T.fichaDatos, out = [];
  (FD.reglasAgente[c.id + ':' + k] || []).forEach((r, n) => out.push({ id: `r${n}`, tipo: 'pasiva', nombre: r[0], desc: r[1], pendiente: !!r[2] }));
  for (const u of a.unicas || []) { const t = T.unicas[u]; if (t) out.push({ id: `u:${u}`, tipo: 'accion', nombre: t.nombre, desc: t.desc }); }
  const propia = (c.reglasFaccion || []).find(id => id.startsWith('astartes') && T.reglasFaccion[id]);
  if (a.astartes) out.push({ id: 'astartes', tipo: 'pasiva', nombre: FD.astartes, desc: propia ? T.reglasFaccion[propia][1] : c.astartesBolter ? FD.astartesBolterDesc : FD.astartesDesc });
  return out;
}
// Los grupos de elecciones de facción en los que está el agente i del borrador
const eleccionesDelAgente = (b, i) => F.gruposDeElecciones(b).map((g, gi) => ({ g, gi })).filter(({ g }) => g.miembros.some(m => m.i === i));
const faltaEleccion = (b, i) => eleccionesDelAgente(b, i).some(({ g }) => !F.elegidoGrupo(b, g));

/* ---------- vista: formación ---------- */
function selectores(b, ui, ctx) {
  const c = F.comandoDe(b), M = Q();
  const guardados = leerEquipos().filter(e => e.comando === c.id);
  const opsG = guardados.map(eq => {
    const ok = validarEquipo(eq, ctx.saurios ? { saurios: ctx.saurios } : {}).ok;
    return `<option value="${esc(eq.id)}"${b.origen === eq.id ? ' selected' : ''}${ok ? '' : ' disabled'}>${esc(eq.nombre)}${ok ? '' : ' ' + M.invalido}</option>`;
  }).join('');
  const esGuardado = guardados.some(e => e.id === b.origen);
  const recs = recomendadosDe(c.id);
  const esRec = recs.some(r => r.id === b.origen);
  const opR = (r, n) => `<option value="${esc(r.id)}"${b.origen === r.id ? ' selected' : ''}>${esc(`${T.formacion.equipos.recomendado(n + 1)} · ${r.nombre}`)}</option>`, deCap = recs.filter(r => r.capitulo);
  const opsR = recs.filter(r => !r.capitulo).map(opR).join('') + (deCap.length ? `<optgroup label="${M.porCapitulo}">${deCap.map(r => `<option value="${esc(r.id)}"${b.origen === r.id ? ' selected' : ''}>${esc(r.nombre)}</option>`).join('')}</optgroup>` : '');
  const acc = esGuardado ? `<button class="fm2-icono" data-a="ren:${esc(b.origen)}" aria-label="${M.renombrar}" title="${M.renombrar}"><svg viewBox="0 0 24 24"><path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/></svg></button>
    <button class="fm2-icono" data-a="del:${esc(b.origen)}" aria-label="${M.borrar}" title="${M.borrar}"><svg viewBox="0 0 24 24"><path d="M4 6.5h16M9 6V3.5h6V6M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6"/></svg></button>` : '';
  return `<div class="fm2-sel marco">
    ${guardados.length ? `<label class="fm2-campo"><span>${M.guardados}</span><select data-a="eq">
      <option value="" ${esGuardado ? '' : 'selected'}>${M.sinGuardar}</option>${opsG}</select></label>${acc}` : ''}
    <label class="fm2-campo"><span>${M.recomendados}</span><select data-a="eq">
      ${esRec ? '' : `<option value="" selected>${b.origen === 'propio' && !b.agentes.length ? M.propio : M.personalizado}</option>`}${opsR}
      <option value="propio">${M.propio}</option></select></label>
    ${coloresDe(c.id) ? `<button class="fm2-libro fm2-pintura" data-a="colores" aria-expanded="${!!ui.colores}" aria-label="${M.color}" title="${M.color}"><i style="background:${tonoDe(b)}"></i></button>` : ''}
    <button class="fm2-libro" data-a="vista:reglas" aria-label="${M.reglasComando}" title="${M.reglasComando}"><i class="ico ico-libro"></i></button></div>`;
}

// Colores de capítulo (Ángeles de la Muerte): una tira sobre la escena, para ver el cambio en las miniaturas al momento
const tonoDe = b => (coloresDe(b.comando).find(x => x.id === b.color) || coloresDe(b.comando)[0]).tono;
const tiraColores = (b, l = coloresDe(b.comando), de = b.color || l[0].id) => `<div class="fm2-colores" role="group" aria-label="${Q().color}"><p>${esc(Q().colores[de])}</p>${l.map(x =>
  `<button data-a="color:${x.id}" class="${de === x.id ? 'activa' : ''}" aria-pressed="${de === x.id}" aria-label="${esc(Q().colores[x.id])}" title="${esc(Q().colores[x.id])}"><i style="background:${x.tono}"></i></button>`).join('')}</div>`;
function escena(b, ui) {
  const c = F.comandoDe(b), M = Q();
  const puede = Object.keys(c.agentes).some(k => puedeAnadir(c, b.agentes, k).ok);
  const slots = b.agentes.map((k, i) => ({ k, i }));
  if (puede) slots.push({ mas: true });
  // Hasta 7 pedestales: una fila en arco (el primero, el líder, al centro y delante; los demás hacia los lados y más
  // atrás). Más agentes: dos o tres filas escalonadas, la de atrás desplazada medio pedestal.
  const n = slots.length, filas = n <= 7 ? 1 : n <= 14 ? 2 : 3;
  const porFila = Math.ceil(n / filas);
  const lugar = (m, j) => {   // posición (0 = izquierda) del j-ésimo pedestal en un arco de m, desde el centro hacia fuera
    const c = (m - 1) / 2, orden = [...Array(m).keys()].sort((x, y) => Math.abs(x - c) - Math.abs(y - c) || y - x);
    const p = orden[j];
    return { p, d: c ? Math.abs(p - c) / c : 0 };
  };
  const ped = (s, estilo) => {
    if (s.mas) return `<button class="fm2-ped mas" data-a="anadir" aria-label="${M.anadir}" style="${estilo}"><span class="fm2-fig"><b>＋</b></span>${PEDESTAL}<span class="fm2-nom">${M.anadir}</span></button>`;
    const a = datosAgente(c, s.k), clave = claveHueco(b, s.i), url = urlDe(clave), estado = cuerpos.get(clave);
    return `<button class="fm2-ped${ui.sel === s.i ? " sel" : ""}${a.lider ? " lider" : ""}" data-a="agente:${s.i}" aria-pressed="${ui.sel === s.i}" aria-label="${esc(a.nombre)}" style="${estilo}">
      <span class="fm2-fig${url ? " con-imagen" : ""}${estado === "cargando" ? " cargando" : ""}">${SILUETA}<img alt="" data-cuerpo="${clave}"${url ? ` src="${url}"` : ""}></span>
      ${PEDESTAL}<span class="fm2-nom">${faltaEleccion(b, s.i) ? `<i class="fm2-falta" title="${M.motivoElecciones}">◆</i>` : ""}${esc(a.nombre)}</span></button>`;
  };
  let filasHtml;
  if (filas === 1) {
    filasHtml = `<div class="fm2-fila f0" style="--n:${n}">${slots.map((s, j) => {
      const { p, d } = lugar(n, j);
      return ped(s, `order:${p};--d:${d.toFixed(2)};z-index:${10 - Math.round(d * 6)}`);
    }).join("")}</div>`;
  } else {
    // de atrás hacia delante: las filas de atrás se dibujan primero (quedan tapadas por las de delante)
    const grupos = [];
    for (let f = 0; f < filas; f++) grupos.push(slots.slice(f * porFila, (f + 1) * porFila));
    filasHtml = grupos.map((lista, f) => `<div class="fm2-fila f${filas - 1 - f}" style="--n:${porFila}">${lista.map(s => ped(s, "")).join("")}</div>`).join("");
  }
  const prog = `<p class="fm2-progreso" ${pendientes ? '' : 'hidden'}>${M.cargandoMinis(pedidas - pendientes, pedidas)}</p>`;
  const ver = faltanCuerpos(b) ? `<button class="fm2-ver" data-a="ver-minis">${conexionLenta() ? M.verMinis : M.reintentar}</button>` : '';
  return `<section class="fm2-escena" aria-label="${T.formacion.escena}"><div class="fm2-suelo"></div>
    <div class="fm2-filas filas-${filas}${filas === 2 && n % 2 ? " desigual" : ""}">${filasHtml}</div>${b.agentes.length ? '' : `<p class="fm2-vacio">${M.sinAgentes}</p>`}${prog}${ver}
    ${ui.colores && !ui.hoja && coloresDe(b.comando) ? tiraColores(b) : ''}${ui.hoja ? hoja(b, ui) : ''}</section>`;
}

const perfilDe = a => { const P = Q().perfil; return `<div class="fm2-stats">${[[P.mov, pulg(a.move)], [P.salv, `${a.save}+`], [P.heridas, a.wounds], [P.lpa, a.apl]]
  .map(([e, v], n) => `<div class="fm2-stat s${n}"><span>${e}</span><b>${v}</b><i class="ico ico-${['mov', 'salv', 'heridas', 'lpa'][n]}"></i></div>`).join('')}</div>`; };
// bajo el nombre: líder y cuántas selecciones ocupa, si no es una
const subtitulo = (c, k) => { const M = Q(), n = pesoAgente(c, k), x = [c.agentes[k].lider ? `<i class="fm2-lider">${M.lider}</i>` : '', n !== 1 ? M.ocupa(n) : ''].filter(Boolean); return x.length ? `<p>${x.join(' ')}</p>` : ''; };
const ICONO_FUERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M9 6V3.5h6V6M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6"/></svg>';

function panelAgente(b, ui) {
  const c = F.comandoDe(b), M = Q(), i = ui.sel, k = b.agentes[i];
  // nadie elegido (equipo vacío o recién quitado uno): no se enseña a otro agente, así un segundo toque no quita a dos
  if (k === undefined) { const hay = Object.keys(c.agentes).some(q => puedeAnadir(c, b.agentes, q).ok);
    return `<section class="fm2-panel marco fm2-libre"><p role="status">${esc(ui.deshacer ? M.quitado(ui.deshacer.nombre) : M.sinElegir)}</p><div class="fm2-acc">${ui.deshacer ? `<button class="fm2-btn" data-a="deshacer">${M.deshacer}</button>` : ''}
      ${hay ? `<button class="fm2-btn oro" data-a="anadir">${M.anadir}</button>` : ''}</div></section>`; }
  const a = c.agentes[k], clave = claveHueco(b, i), url = urlDe(clave);
  const armas = F.armasDe(b, i).map(w => {
    const x = c.armas[w];
    return x ? `<button class="fm2-fila-det" data-a="hoja:arma:${w}">${dibujoArma(x, c)}<span><b>${nombreArma(x)}</b><small>${x.type === 'M' ? M.combate : M.distancia}</small></span><u class="fm2-mini-st"><s><i>${M.arma.ataques}</i>${x.atk}</s><s><i>${M.arma.impactar}</i>${x.hit}+</s><s><i>${M.arma.dano}</i>${x.dmgN}/${x.dmgC}</s></u><em>›</em></button>` : '';
  }).join('');
  const habs = habilidadesDe(c, k).map(h => `<button class="fm2-fila-det" data-a="hoja:hab:${h.id}">${dibujoHab(h, c)}<span><b>${esc(h.nombre)}</b><small>${h.tipo === 'accion' ? M.accion : M.pasiva}${h.pendiente ? ' · ' + M.aunNo : ''}</small></span><em>›</em></button>`).join('');
  const deEquipo = equipoDelAgente(b.equipo.filter(id => esDeFaccion(c, id)), a, k, F.armasDe(b, i).map(w => (c.armas[w] || {}).name || '')).map(id =>
    `<button class="fm2-fila-det" data-a="hoja:eq:${id}">${sprite(T.equipo.nombre[id], c.id)}<span><b>${esc(T.equipo.nombre[id])}</b><small>${M.equipoNota}</small></span><em>›</em></button>`).join('');
  const FA = T.faccion;
  const elecc = eleccionesDelAgente(b, i).map(({ g, gi }) => {
    const elegido = F.elegidoGrupo(b, g), ya = F.agotadas(b, g.miembros[0]);
    return `<div class="fm2-elec${elegido ? ' hecha' : ''}"><h5>${elegido ? '' : '◆ '}${FA.titulo[g.e.id] || FA.tituloGenerico}${g.miembros.length > 1 ? ` <small>(×${g.miembros.length})</small>` : ''}</h5>
      <div class="fm2-ops">${g.e.opciones.map(o => `<button class="fm2-op${elegido === o.id ? ' activa' : ''}" data-a="op:${gi}:${o.id}"${ya.includes(o.id) || F.agotada(b, g.miembros[0], o) ? ' disabled' : ''} aria-pressed="${elegido === o.id}" title="${esc(FA.desc[o.id] || '')}">${esc(o.nombre)}${o.pendiente ? ' *' : ''}</button>`).join('')}</div></div>`;
  }).join('');
  return `<section class="fm2-panel marco">
    <header class="fm2-cab"><span class="fm2-busto${url ? ' con-imagen' : ''}" data-cuerpo="${clave}"${url ? ` style="background-image:url('${url}')"` : ''}>${a.imagen && !b.color ? `<img class="fm2-busto-img" alt="" src="${esc(a.imagen)}" onerror="this.remove()">` : ''}</span>
      <div class="fm2-cab-t"><h3>${esc(a.nombre)}</h3>${subtitulo(c, k)}</div>
      <button class="fm2-btn peligro fm2-fuera" data-a="quitar" aria-label="${esc(M.quitarA(a.nombre))}">${ICONO_FUERA}<span>${M.quitarCorto}</span></button></header>
    ${perfilDe(a)}
    <div class="fm2-panel-cont" data-scr="${i}:${k}">
      <h4 class="fm2-sec">${M.armas}</h4>${armas}
      ${habs ? `<h4 class="fm2-sec">${M.habilidades}</h4>${habs}` : ''}
      ${deEquipo ? `<h4 class="fm2-sec">${M.deEquipo}</h4>${deEquipo}` : ''}
      ${elecc ? `<h4 class="fm2-sec">${M.elecciones}</h4>${elecc}` : ''}
      <div class="fm2-acc"><button class="fm2-btn" data-a="vista:reglas">${M.reglasComando}</button></div>
    </div></section>`;
}

// La hoja de detalle (sobre la escena): arma, habilidad, renombrar o borrar un equipo guardado
function hoja(b, ui) {
  const c = F.comandoDe(b), M = Q(), [tipo, id] = ui.hoja;
  let cuerpo = '';
  if (tipo === 'arma') {
    const x = c.armas[id];
    if (!x) return '';
    const reglas = x.rules.map(traducirRegla);
    cuerpo = `<h3>${dibujoArma(x, c)}<span>${nombreArma(x)}</span></h3><p class="fm2-nota">${x.type === 'M' ? M.combate : M.distancia}</p>
      <div class="fm2-arma-st"><div><span>${M.arma.ataques}</span><b>${x.atk}</b></div><div><span>${M.arma.impactar}</span><b>${x.hit}+</b></div><div><span>${M.arma.dano}</span><b>${x.dmgN}/${x.dmgC}</b></div></div>
      <h4 class="fm2-sec">${M.arma.reglas}</h4>${reglas.length ? `<ul class="fm2-reglas">${reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : `<p class="fm2-nota">${M.arma.sinReglas}</p>`}`;
  } else if (tipo === 'hab') {
    const h = habilidadesDe(c, b.agentes[ui.sel]).find(x => x.id === id);
    if (!h) return '';
    cuerpo = `<h3>${dibujoHab(h, c)}${esc(h.nombre)}</h3><p class="fm2-nota">${h.tipo === 'accion' ? M.accion : M.pasiva}${h.pendiente ? ' · ' + M.aunNo : ''}</p><p class="fm2-texto">${esc(h.desc)}</p>`;
  } else if (tipo === 'eq') {
    cuerpo = `<h3>${sprite(T.equipo.nombre[id], c.id)}${esc(T.equipo.nombre[id])}</h3><p class="fm2-nota">${M.equipoNota}</p><p class="fm2-texto">${esc(T.equipo.desc[id] || '')}</p>`;
  } else if (tipo === 'ren') {
    cuerpo = `<h3>${M.renombrar}</h3><label class="fm2-nota" for="fmnombre">${M.nombreEt}</label><input class="fm-input" id="fmnombre" maxlength="40" value="${esc(ui.nombreTmp)}">
      <div class="fm2-acc"><button class="fm2-btn oro" data-a="ren-ok">${M.guardarNombre}</button><button class="fm2-btn" data-a="cerrar-hoja">${M.cancelar}</button></div>`;
  } else if (tipo === 'del') {
    const eq = leerEquipos().find(e => e.id === id);
    cuerpo = `<h3>${esc(M.confirmarBorrar(eq ? eq.nombre : ''))}</h3><div class="fm2-acc"><button class="fm2-btn peligro" data-a="del-si">${M.siBorrar}</button><button class="fm2-btn" data-a="cerrar-hoja">${M.cancelar}</button></div>`;
  }
  return `<div class="fm2-hoja marco" role="dialog"><button class="fm2-x" data-a="cerrar-hoja" aria-label="${M.cerrar}">${ICONO.cerrar}</button>${cuerpo}${ui.aviso ? `<p class="fm-error">${esc(ui.aviso)}</p>` : ''}</div>`;
}

function pieFormacion(b, ctx) {
  const M = Q(), st = F.estado(b, { saurios: ctx.saurios }), c = F.comandoDe(b);
  const nombres = b.equipo.map(id => T.equipo.nombre[id] || id);
  const motivo = st.ok ? '' : !st.agentes.ok ? M.motivoAgentes : (F.porElegir(b).some(x => !F.elegidoDe(b, x)) ? M.motivoElecciones : M.motivoTacticas);
  return `<div class="fm2-pie marco">
    <button class="fm2-eqlinea" data-a="vista:equipo" aria-label="${esc(M.elegirEquipo + ': ' + (nombres.join(', ') || M.sinEquipo))}"><b>${M.equipoLinea(b.equipo.length, topeEquipo(c, b.agentes))}</b>${ranuras(b, c, false)}<em>${M.elegirEquipo}</em></button>
    <span class="fm2-cuenta${st.agentes.ok ? ' ok' : ''}">${T.inicio.cuenta(st.agentes.usadas, st.agentes.max)}${st.agentes.ok ? ' ✓' : ''}${motivo ? `<small>${motivo}</small>` : ''}</span>
    <button class="tel-principal fm2-confirmar" data-a="listo"${st.ok ? '' : ' disabled'}>${M.confirmar}</button></div>`;
}

/* ---------- vista: añadir agentes ---------- */
// Pantalla propia (no enseña al agente que estaba elegido): arriba, el equipo que llevas; debajo, todos los agentes del comando con
// − y + en la misma fila. Tocar la fila abre su ficha antes de decidir.
const cara = (c, k, cls = '') => { const url = urlCuerpo(c, k), img = c.agentes[k].imagen;
  return `<span class="fm2-busto ${cls}${url ? ' con-imagen' : ''}" data-cuerpo="${claveCuerpo(c, k)}"${url ? ` style="background-image:url('${url}')"` : ''}>${img ? `<img class="fm2-busto-img" alt="" loading="lazy" src="${esc(img)}" onerror="this.remove()">` : ''}</span>`; };
const porQueNo = p => p.motivo === 'unico' ? T.inicio.soloUno : p.motivo === 'lleno' ? T.inicio.noCabe : T.inicio.alMaximo(p.grupo ? (p.grupo.plural || p.grupo.nombre) : '', p.grupo ? p.grupo.max : '');
// primero los que se pueden añadir; el orden se fija al entrar, para que las filas no salten bajo el dedo
const ordenAnadir = (c, b) => { const ks = Object.keys(c.agentes), si = k => puedeAnadir(c, b.agentes, k).ok; return [...ks.filter(si), ...ks.filter(k => !si(k))]; };
function vistaAnadir(b, ui) {
  const c = F.comandoDe(b), M = Q(), I = T.inicio, st = F.estado(b).agentes;
  pedirMuestras(c);
  const filas = (ui.orden || ordenAnadir(c, b)).map(k => {
    const a = c.agentes[k], p = puedeAnadir(c, b.agentes, k), n = b.agentes.filter(x => x === k).length;
    const armas = (a.armas || []).map(w => c.armas[w] && c.armas[w].name).filter(Boolean).join(' · ');
    return `<div class="an-fila${n ? ' on' : ''}${p.ok ? '' : ' no'}"><button class="an-ver" data-a="cand:${k}" aria-label="${esc(M.verFicha(a.nombre))}">${cara(c, k)}<span class="an-txt"><b>${esc(a.nombre)}</b>
      <small>${I.statsCortas(a.move, a.apl, a.save, a.wounds)}</small>${p.ok ? `<small class="an-armas">${esc(armas)}</small>` : `<em>${esc(porQueNo(p))}</em>`}</span></button>
      <span class="an-paso">${n ? `<button data-a="menos:${k}" aria-label="${esc(M.quitarA(a.nombre))}">${ICONO_MENOS}</button><b>${n}</b>` : ''}<button class="mas" data-a="add:${k}"${p.ok ? '' : ' disabled'} aria-label="${esc(I.anadir(a.nombre))}">${ICONO_MAS}</button></span></div>`;
  }).join('');
  const k = ui.cand, a = k && c.agentes[k], p = a && puedeAnadir(c, b.agentes, k);
  const ficha = a ? `<div class="an-ficha marco"><header class="fm2-cab">${cara(c, k)}<div class="fm2-cab-t"><h3>${esc(a.nombre)}</h3>${subtitulo(c, k)}</div></header>${perfilDe(a)}
      <div class="an-det"><h4 class="fm2-sec">${M.armas}</h4>${(a.armas || []).map(w => c.armas[w]).filter(Boolean).map(x => `<div class="an-arma">${dibujoArma(x, c)}<span><b>${nombreArma(x)}</b><small>${esc(x.rules.map(traducirRegla).join(', ') || M.arma.sinReglas)}</small></span><u class="fm2-mini-st"><s><i>${M.arma.ataques}</i>${x.atk}</s><s><i>${M.arma.impactar}</i>${x.hit}+</s><s><i>${M.arma.dano}</i>${x.dmgN}/${x.dmgC}</s></u></div>`).join('')}
      ${habilidadesDe(c, k).map((h, n) => `${n ? '' : `<h4 class="fm2-sec">${M.habilidades}</h4>`}<div class="an-hab">${dibujoHab(h, c)}<span><b>${esc(h.nombre)}</b><small>${esc(h.desc)}</small></span></div>`).join('')}</div></div>` : '';
  const cuenta = `<span class="fm2-cuenta${st.ok ? ' ok' : ''}">${I.cuenta(st.usadas, st.max)}${st.ok ? ' ✓' : ''}</span>`;
  return { cuerpo: `<div class="fcv an"><section class="an-equipo marco"><b>${M.tuEquipo}</b><div class="an-caras">${b.agentes.map(x => cara(c, x)).join('') || `<span class="fm2-nota">${M.sinNadie}</span>`}</div></section>
      <section class="fcv-lista marco">${c.composicion && c.composicion.marea ? `<p class="fm2-nota an-nota">${esc(I.reglas.marea[c.id])}</p>` : ''}<div class="fc-lista">${filas}</div></section>${ficha}</div>`,
    pie: a ? `<div class="fm2-pie marco an-pie"><button class="fm2-btn" data-a="cand:">${M.volverLista}</button><button class="tel-principal" data-a="add:${k}"${p.ok ? '' : ' disabled'}>${p.ok ? M.anadirEste : esc(porQueNo(p))}</button></div>`
      : `<div class="fm2-pie marco an-pie">${cuenta}<button class="tel-principal" data-a="vista:formacion">${M.equipo.listo}</button></div>` };
}

/* ---------- vista: equipo ---------- */
// Una fila que se lee entera sin abrir nada: dibujo, nombre, explicación y a la derecha su estado
const filaCarta = ({ accion, dibujo, nombre, desc, nota = '', marca = '', cls = '', extra = '', off = false, pulsado = null }) =>
  `<div class="fc ${cls}"><${accion ? 'button' : 'div'} class="fc-cuerpo"${accion ? ` data-a="${esc(accion)}"` : ''}${off ? ' disabled' : ''}${pulsado === null ? '' : ` aria-pressed="${pulsado}"`}>${dibujo}<span class="fc-txt"><b>${esc(nombre)}</b>${nota ? `<em>${esc(nota)}</em>` : ''}<small>${esc(desc)}</small></span>${marca ? `<span class="fc-marca" aria-hidden="true">${marca}</span>` : ''}</${accion ? 'button' : 'div'}>${extra}</div>`;
// Las ranuras del equipo: las llenas se tocan para vaciarlas (o, en la formación, para ir a elegir)
function ranuras(b, c, quitar) {
  const M = Q().equipo, E = T.equipo;
  return `<div class="ranuras">${Array.from({ length: topeEquipo(c, b.agentes) }, (_, i) => {
    const id = b.equipo[i];
    if (!id) return `<span class="ranura vacia">${ICONO.calavera}${quitar ? `<small>${M.libre}</small>` : ''}</span>`;
    const n = E.nombre[id] || id;
    return quitar ? `<button class="ranura" data-a="equipo:${id}" aria-label="${esc(M.quitarEste(n))}" title="${esc(M.quitarEste(n))}">${sprite(id, c.id)}<i class="ranura-x">${ICONO.cerrar}</i><small>${esc(n)}</small></button>` : `<span class="ranura">${sprite(id, c.id)}</span>`;
  }).join('')}</div>`;
}
function vistaEquipo(b, ui) {
  const c = F.comandoDe(b), M = Q().equipo, E = T.equipo, n = b.equipo.length;
  const fac = equipoDeFaccion(c), uni = todoElEquipo(c).filter(e => !e.faccion);
  if (!fac.length && ui.eqTab === 'faccion') ui.eqTab = 'universal';
  const lista = ui.eqTab === 'faccion' ? fac : uni, lleno = n >= topeEquipo(c, b.agentes);
  const fila = e => {
    const on = b.equipo.includes(e.id);
    const fam = e.id === 'granadasEspeciales' ? ['esp', E.granadas.especiales] : e.id === 'granadasExplosivas' ? ['exp', E.granadas.explosivas] : null;
    const reparto = fam && on ? `<div class="fc-ops" role="group" aria-label="${M.reparto}">${[2, 1, 0].map(m =>
      `<button class="fc-op${b.granadas[fam[0]] === m ? ' activa' : ''}" data-a="gran:${fam[0]}:${m}" aria-pressed="${b.granadas[fam[0]] === m}">${esc(fam[1].opcion(m))}</button>`).join('')}</div>` : '';
    return filaCarta({ accion: `equipo:${e.id}`, dibujo: sprite(e.id, c.id), nombre: E.nombre[e.id] || e.id, desc: E.desc[e.id] || '', nota: e.pendiente ? Q().aunNo : '',
      marca: on ? ICONO_OK : ICONO_MAS, cls: (on ? 'on' : '') + (e.pendiente ? ' pend' : ''), extra: reparto, off: !on && lleno, pulsado: on });
  };
  // primero lo que ya funciona en la partida
  const filas = [...lista].sort((x, y) => !!x.pendiente - !!y.pendiente).map(fila).join('');
  const cuantos = l => l.filter(e => b.equipo.includes(e.id)).length;
  const pest = [['faccion', M.faccion, fac], ['universal', M.universal, uni]].filter(x => x[2].length)
    .map(([t, nom, l]) => `<button role="tab" class="fm2-tab${ui.eqTab === t ? ' activa' : ''}" data-a="eqtab:${t}" aria-selected="${ui.eqTab === t}">${nom}${cuantos(l) ? ` <i class="fc-num">${cuantos(l)}</i>` : ''}</button>`).join('');
  return { cuerpo: `<div class="fcv eq"><section class="fcv-arriba marco"><p class="fcv-cuenta${lleno ? ' lleno' : ''}"><b>${M.llevas(n, topeEquipo(c, b.agentes))}</b><span>${lleno ? M.tope : M.toca}</span></p>${ranuras(b, c, true)}</section>
      <section class="fcv-lista marco"><div class="fm2-tabs" role="tablist">${pest}</div><div class="fc-lista">${filas || `<p class="fm2-nota">${M.nada}</p>`}</div></section></div>`,
    pie: `<div class="fm2-pie marco"><button class="tel-principal" data-a="vista:formacion">${M.listo}</button></div>` };
}

/* ---------- vista: reglas del comando ---------- */
function vistaReglas(b, ui, ctx) {
  const c = F.comandoDe(b), R = Q().reglas, ard = c.ardides || {};   // los ardides, en el archivo de cada comando
  const S = F.seccionesHabilidades(c);
  let lista = '';
  if (ui.rgTab === 'faccion') {
    const items = reglasDeComando(c);
    // lo que se elige antes de jugar va lo primero, abierto en la misma lista
    const elegir = (S.tacticas ? detalleTacticas(b, c) : '') + (S.plan ? detallePlan(b, ctx) : '');
    lista = (elegir ? `<div class="fc-elegir">${elegir}</div>` : '') + items.map(x => filaCarta({ dibujo: sprite(x.nombre, c.id), nombre: x.nombre, desc: x.desc })).join('') || `<p class="fm2-nota">${R.sinFaccion}</p>`;
  } else {
    const nombres = ard[ui.rgTab] || [];
    lista = nombres.length ? `<p class="fm2-nota">${R.seUsan}</p>` + nombres.map(n => filaCarta({ dibujo: sprite(n, c.id), nombre: n, desc: T.ardidDescDe(n, c.id) || R.sinDesc, marca: R.coste(COSTE_ARDID) })).join('')
      : `<p class="fm2-nota">${R.sinArdides}</p>`;
  }
  const pest = [['faccion', R.faccion], ['estrategia', R.estrategia], ['tiroteo', R.tiroteo]]
    .map(([t, nom]) => `<button role="tab" class="fm2-tab${ui.rgTab === t ? ' activa' : ''}" data-a="rgtab:${t}" aria-selected="${ui.rgTab === t}">${t === 'faccion' && ((S.tacticas && !hechoFaccion(b, 'tacticas')) || (S.plan && !hechoFaccion(b, 'plan'))) ? '◆ ' : ''}${nom}</button>`).join('');
  return { cuerpo: `<div class="fcv"><section class="fcv-lista marco"><div class="fm2-tabs" role="tablist">${pest}</div><div class="fc-lista">${lista}</div></section></div>`,
    pie: `<div class="fm2-pie marco"><button class="tel-principal" data-a="vista:formacion">${Q().equipo.listo}</button></div>` };
}
const hechoFaccion = (b, id) => id === 'tacticas' ? !!(b.tacticas[0] && b.tacticas[1]) : !!(b.saurios[0] && b.saurios[1]);
function detalleTacticas(b, c) {
  const H = T.formacion.habilidades, Y = T.tacticas, t = b.tacticas;
  const fila = (orden, titulo) => `<h4 class="fm2-sec">${titulo}</h4><div class="fm2-ops col">${c.tacticas.map(x =>
    `<button class="fm2-op${t[orden] === x.id ? ' activa' : ''}" data-a="tac:${orden}:${x.id}"${t[1 - orden] === x.id ? ' disabled' : ''} aria-pressed="${t[orden] === x.id}">${sprite(x.id, c.id)}<b>${esc(x.nombre)}</b><small>${esc(Y.desc[x.id] || '')}</small></button>`).join('')}</div>`;
  return `<h3>${H.tacticas}</h3><p class="fm2-nota">${H.tacticasSub}</p>${fila(0, H.primaria)}${fila(1, H.secundaria)}`;
}
function detallePlan(b, ctx) {
  const H = T.formacion.habilidades, Z = T.saurios, p = b.saurios;
  return `<h3>${H.plan}</h3><h4 class="fm2-sec">${H.asterismo}</h4><div class="fm2-ops col">${ctx.saurios.asterismos.map(id =>
    `<button class="fm2-op${p[0] === id ? ' activa' : ''}" data-a="plan:0:${id}"><b>${esc(Z.asterismo[id].nombre)}</b><small>${esc(Z.asterismo[id].desc)} ${esc(Z.asterismo[id].cond)}</small></button>`).join('')}</div>
    <h4 class="fm2-sec">${H.formacion}</h4><div class="fm2-ops col">${ctx.saurios.formaciones.map(id =>
    `<button class="fm2-op${p[1] === id ? ' activa' : ''}" data-a="plan:1:${id}"><b>${esc(Z.formacion[id].nombre)}</b><small>${esc(Z.formacion[id].desc)}</small></button>`).join('')}</div>`;
}

/* ---------- pantalla completa ---------- */
// { titulo, cuerpo, pie }; ctx: { saurios: { asterismos, formaciones } }
export function pantallaFormacion(b, ui, lado, ctx) {
  const c = F.comandoDe(b), M = Q();
  if (ui.sel >= b.agentes.length) ui.sel = Math.max(0, b.agentes.length - 1);
  if (ui.vista === 'equipo') { const r = vistaEquipo(b, ui); return { titulo: M.equipo.titulo(c.nombre), ...r }; }
  if (ui.vista === 'anadir') return { titulo: M.anadirTitulo, ...vistaAnadir(b, ui) };
  if (ui.vista === 'reglas') { const r = vistaReglas(b, ui, ctx); return { titulo: M.reglas.titulo(c.nombre), ...r }; }
  pedirCuerpos(b);
  return {
    titulo: (lado === 0 ? T.formacion.titulo : T.formacion.tituloRival)(c.nombre),
    cuerpo: `<div class="fm2 fm2-eq${lado}"><div class="fm2-izq">${selectores(b, ui, ctx)}${escena(b, ui)}</div>${panelAgente(b, ui)}</div>`,
    pie: pieFormacion(b, ctx),
  };
}
// Reglas del comando por sí sola (desde el carrusel de facciones, antes de elegir): { titulo, cuerpo, pie }
export function pantallaReglas(b, ui, ctx) { const r = vistaReglas(b, ui, ctx); return { titulo: Q().reglas.titulo(F.comandoDe(b).nombre), ...r }; }
// "←" del inicio: desde Equipo o Reglas vuelve a la formación (true); si no, que el inicio haga lo suyo (false)
export function atrasFormacion(ui) {
  if (ui.hoja) { ui.hoja = null; return true; }
  if (ui.vista === 'anadir' && ui.cand) { ui.cand = null; return true; }
  if (ui.vista !== 'formacion') { ui.vista = 'formacion'; return true; }
  return false;
}

/* ---------- acciones ---------- */
// Aplica la acción `a` (data-a). Devuelve true si hay que volver a pintar. `lado`: bando de la formación.
export function accionFormacion(a, b, ui, lado, ctx) {
  const c = F.comandoDe(b), [k, x, y] = a.split(':');
  ui.aviso = '';
  if (!['quitar', 'deshacer', 'agente', 'hoja', 'cerrar-hoja'].includes(k)) ui.deshacer = null;
  const abrirAnadir = () => Object.assign(ui, { vista: 'anadir', hoja: null, cand: null, orden: ordenAnadir(c, b) });
  switch (k) {
    case 'vista': ui.vista = x; ui.hoja = null; return true;
    case 'eq': {
      const id = a.slice(3);
      if (!id) return false;
      if (id === 'propio') { F.vaciar(b); ui.sel = 0; abrirAnadir(); return true; }
      const eq = [...recomendadosDe(c.id), ...leerEquipos().filter(e => e.comando === c.id)].find(e => e.id === id);
      if (!eq) return false;
      Object.assign(b, F.desdeEquipo(eq)); ui.sel = 0; ui.hoja = null; return true;
    }
    case 'colores': ui.colores = !ui.colores; ui.hoja = null; return true;
    case 'color': b.color = x === coloresDe(b.comando)[0].id ? null : x; return true;
    case 'agente': ui.sel = +x; ui.hoja = null; return true;
    case 'anadir': abrirAnadir(); return true;
    case 'cand': ui.cand = x || null; return true;
    case 'menos': F.quitarUno(b, x); ui.sel = Math.max(0, Math.min(ui.sel, b.agentes.length - 1)); return true;
    case 'add': {
      const ok = F.anadirAgente(b, x);
      // con el equipo completo ya no hay nada que añadir: vuelve a la formación con el nuevo elegido
      if (ok) { ui.cand = null; ui.sel = b.agentes.lastIndexOf(x); if (!Object.keys(c.agentes).some(q => puedeAnadir(c, b.agentes, q).ok)) ui.vista = 'formacion'; }
      return true;
    }
    case 'deshacer': if (ui.deshacer) { Object.assign(b, ui.deshacer.b); ui.sel = ui.deshacer.i; ui.deshacer = null; } return true;
    case 'quitar': { const i = ui.sel; if (!b.agentes[i]) return false;
      ui.hoja = null; ui.deshacer = { i, nombre: c.agentes[b.agentes[i]].nombre, b: JSON.parse(JSON.stringify(b)) }; F.quitarAgente(b, i); ui.sel = -1; return true; }
    case 'hoja': ui.hoja = [x, a.slice(k.length + x.length + 2)]; return true;
    case 'cerrar-hoja': ui.hoja = null; ui.renombrando = null; ui.borrando = null; return true;
    case 'ver-minis': pedirCuerpos(b, { forzar: true }); return true;
    case 'ren': { const eq = leerEquipos().find(e => e.id === a.slice(4)); if (!eq) return false; ui.renombrando = eq.id; ui.nombreTmp = eq.nombre; ui.hoja = ['ren', eq.id]; return true; }
    case 'ren-ok': {
      const r = renombrarEquipo(ui.renombrando, ui.nombreTmp);
      if (!r.ok) ui.aviso = r.motivo === 'nombre' ? T.formacion.equipos.errorNombre : T.formacion.equipos.errorAlmacen; else { ui.renombrando = null; ui.hoja = null; }
      return true;
    }
    case 'del': ui.borrando = a.slice(4); ui.hoja = ['del', ui.borrando]; return true;
    case 'del-si': {
      const id = ui.borrando, r = borrarEquipo(id); ui.borrando = null; ui.hoja = null;
      if (!r.ok) ui.aviso = T.formacion.equipos.errorAlmacen; else if (b.origen === id) b.origen = null;
      return true;
    }
    case 'op': return F.elegirOpcion(b, F.gruposDeElecciones(b)[+x], y) || true;
    case 'tac': return F.elegirTactica(b, +x, y) || true;
    case 'plan': return F.elegirPlan(b, +x, y, ctx.saurios) || true;
    case 'eqtab': ui.eqTab = x; return true;
    case 'equipo': F.alternarEquipoB(b, x); return true;
    case 'gran': return F.repartirB(b, x, +y) || true;
    case 'rgtab': ui.rgTab = x; return true;
  }
  return false;
}
