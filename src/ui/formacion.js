/**
 * Pantalla de formación de equipo (docs/FICHAS-PANTALLAS.md §2-4). Tres vistas en la misma pantalla del inicio:
 *  - formacion: arriba los desplegables de equipos guardados y recomendados; a la izquierda la escena con los agentes de
 *    pie sobre pedestales (retrato de cuerpo entero sacado de su modelo 3D); a la derecha el panel del agente elegido
 *    (perfil, armas, habilidades y sus elecciones); abajo la línea del equipo y "Confirmar equipo".
 *  - equipo: lista + detalle para elegir hasta 4 objetos (de facción y universal).
 *  - reglas: lista + detalle con las reglas de la facción (y lo que se elige antes de jugar) y los ardides.
 * Aquí solo se construye el HTML y se aplican las acciones al borrador (src/game/formacion.js); inicio.js hace de
 * pegamento. Las acciones llegan como `data-a` de cada botón (o de cada desplegable, con su valor).
 */
import { sprite } from './sprites.js';
import { T, pulg, traducirRegla } from '../i18n/es.js';
import { pesoAgente, puedeAnadir, recomendadosDe } from '../data/teams/index.js';
import { equipoDeFaccion, todoElEquipo, MAX_EQUIPO } from '../game/equipo.js';
import { COSTE_ARDID } from '../game/fases.js';
import { borrarEquipo, leerEquipos, renombrarEquipo, validarEquipo } from '../game/equiposGuardados.js';
import * as F from '../game/formacion.js';
import { conexionLenta, cuerpoEnCache, figuraDeAgente, retratoCuerpo } from '../view3d/retratos.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const Q = () => T.fm2;

// El estado de la interfaz de la formación (una por bando)
export const nuevoEstadoUI = () => ({ vista: 'formacion', sel: 0, hoja: null, renombrando: null, nombreTmp: '', borrando: null, aviso: '',
  eqTab: 'faccion', eqSel: null, rgTab: 'faccion', rgSel: null });

/* ---------- miniaturas de cuerpo entero (una por agente distinto) ---------- */
// clave "comando|agente" -> dataURL | null (no hay) | 'cargando'
const cuerpos = new Map();
let pendientes = 0, pedidas = 0, alTerminar = null, forzarCarga = false;
const claveCuerpo = (c, k) => `${c.id}|${k}`;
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
  for (const k of new Set(b.agentes)) {
    const clave = claveCuerpo(c, k);
    if (cuerpos.has(clave) && cuerpos.get(clave) !== null) continue;
    if (cuerpos.get(clave) === null && !forzar) continue;
    const fig = figuraDeAgente(c.id, k);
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
const urlCuerpo = (c, k) => { const u = cuerpos.get(claveCuerpo(c, k)); return typeof u === 'string' && u !== 'cargando' ? u : null; };
const faltanCuerpos = b => { const c = F.comandoDe(b); return b.agentes.some(k => cuerpos.get(claveCuerpo(c, k)) === null && figuraDeAgente(c.id, k)); };

/* ---------- piezas comunes ---------- */
// Pedestal isométrico (dibujo propio): tapa en rombo con rejilla y dos caras laterales
// Pedestal: sprite de pixel art propio (src/assets/ui/pedestal.png y pedestal-sel.png, scripts/ui-pixelart.mjs), por CSS
const PEDESTAL = `<span class="fm2-ped-img" aria-hidden="true"></span>`;
// Silueta mientras llega la miniatura
const SILUETA = `<svg class="fm2-silueta" viewBox="0 0 40 80" aria-hidden="true"><path d="M20 4a7 7 0 1 1 0 14a7 7 0 1 1 0-14Zm-9 17h18l5 22-5 2-3-13v18l3 24h-7l-2-20-2 20h-7l3-24V31l-3 13-5-2Z"/></svg>`;
// Iconos de pixel art (src/assets/ui/ic-*.png)
const ICONO_ARMA = { R: `<i class="ico ico-pistola"></i>`, M: `<i class="ico ico-espada"></i>` };
const ICONO_HAB = `<i class="ico ico-habilidad"></i>`;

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
  const opsR = recs.map((r, n) => `<option value="${esc(r.id)}"${b.origen === r.id ? ' selected' : ''}>${esc(`${T.formacion.equipos.recomendado(n + 1)} · ${r.nombre}`)}</option>`).join('');
  const acc = esGuardado ? `<button class="fm2-icono" data-a="ren:${esc(b.origen)}" aria-label="${M.renombrar}" title="${M.renombrar}">✎</button>
    <button class="fm2-icono" data-a="del:${esc(b.origen)}" aria-label="${M.borrar}" title="${M.borrar}">🗑</button>` : '';
  return `<div class="fm2-sel marco">
    <label class="fm2-campo"><span>${M.guardados}</span><select data-a="eq" ${guardados.length ? '' : 'disabled'}>
      <option value="" ${esGuardado ? '' : 'selected'}>${guardados.length ? M.sinGuardar : M.sinGuardados}</option>${opsG}</select></label>${acc}
    <label class="fm2-campo"><span>${M.recomendados}</span><select data-a="eq">
      ${esRec ? '' : `<option value="" selected>${b.origen === 'propio' && !b.agentes.length ? M.propio : M.personalizado}</option>`}${opsR}
      <option value="propio">${M.propio}</option></select></label>
    <button class="fm2-libro" data-a="vista:reglas" aria-label="${M.reglasComando}" title="${M.reglasComando}"><i class="ico ico-libro"></i></button></div>`;
}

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
    const a = datosAgente(c, s.k), url = urlCuerpo(c, s.k), clave = claveCuerpo(c, s.k), estado = cuerpos.get(clave);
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
    <div class="fm2-filas filas-${filas}">${filasHtml}</div>${b.agentes.length ? '' : `<p class="fm2-vacio">${M.sinAgentes}</p>`}${prog}${ver}
    ${ui.hoja ? hoja(b, ui) : ''}</section>`;
}

function panelAgente(b, ui) {
  const c = F.comandoDe(b), M = Q(), i = ui.sel, k = b.agentes[i];
  if (k === undefined) return `<section class="fm2-panel marco"><p class="fm2-nota">${M.sinAgentes}</p>
    <button class="fm2-btn" data-a="vista:reglas">${M.reglasComando}</button></section>`;
  const a = c.agentes[k], clave = claveCuerpo(c, k), url = urlCuerpo(c, k);
  const perfil = [[M.perfil.mov, pulg(a.move)], [M.perfil.salv, `${a.save}+`], [M.perfil.heridas, a.wounds], [M.perfil.lpa, a.apl]]
    .map(([e, v], n) => `<div class="fm2-stat s${n}"><span>${e}</span><b>${v}</b><i class="ico ico-${['mov', 'salv', 'heridas', 'lpa'][n]}"></i></div>`).join('');
  const armas = F.armasDe(b, i).map(w => {
    const x = c.armas[w];
    return x ? `<button class="fm2-fila-det" data-a="hoja:arma:${w}"><i class="fm2-ic">${ICONO_ARMA[x.type] || ICONO_ARMA.R}</i><span><b>${esc(x.name)}</b><small>${x.type === 'M' ? M.combate : M.distancia}</small></span><u class="fm2-mini-st"><s><i>${M.arma.ataques}</i>${x.atk}</s><s><i>${M.arma.impactar}</i>${x.hit}+</s><s><i>${M.arma.dano}</i>${x.dmgN}/${x.dmgC}</s></u><em>›</em></button>` : '';
  }).join('');
  const habs = habilidadesDe(c, k).map(h => `<button class="fm2-fila-det" data-a="hoja:hab:${h.id}"><i class="fm2-ic hab">${ICONO_HAB}</i><span><b>${esc(h.nombre)}</b><small>${h.tipo === 'accion' ? M.accion : M.pasiva}${h.pendiente ? ' · ' + M.aunNo : ''}</small></span><em>›</em></button>`).join('');
  const FA = T.faccion;
  const elecc = eleccionesDelAgente(b, i).map(({ g, gi }) => {
    const elegido = F.elegidoGrupo(b, g), ya = F.agotadas(b, g.miembros[0]);
    return `<div class="fm2-elec${elegido ? ' hecha' : ''}"><h5>${elegido ? '' : '◆ '}${FA.titulo[g.e.id] || FA.tituloGenerico}${g.miembros.length > 1 ? ` <small>(×${g.miembros.length})</small>` : ''}</h5>
      <div class="fm2-ops">${g.e.opciones.map(o => `<button class="fm2-op${elegido === o.id ? ' activa' : ''}" data-a="op:${gi}:${o.id}"${ya.includes(o.id) || F.agotada(b, g.miembros[0], o) ? ' disabled' : ''} aria-pressed="${elegido === o.id}" title="${esc(FA.desc[o.id] || '')}">${esc(o.nombre)}${o.pendiente ? ' *' : ''}</button>`).join('')}</div></div>`;
  }).join('');
  return `<section class="fm2-panel marco">
    <header class="fm2-cab"><span class="fm2-busto${url ? ' con-imagen' : ''}" data-cuerpo="${clave}"${url ? ` style="background-image:url('${url}')"` : ''}>${a.imagen ? `<img class="fm2-busto-img" alt="" src="${esc(a.imagen)}" onerror="this.remove()">` : ''}</span>
      <div class="fm2-cab-t"><h3>${esc(a.nombre)}</h3><p>${a.lider ? `<i class="fm2-lider">${M.lider}</i> ` : ''}${esc(c.nombre)}${pesoAgente(c, k) !== 1 ? ` · ${pesoAgente(c, k) < 1 ? '½' : '×2'}` : ''}</p></div></header>
    <div class="fm2-stats">${perfil}</div>
    <div class="fm2-panel-cont">
      <h4 class="fm2-sec">${M.armas}</h4>${armas}
      ${habs ? `<h4 class="fm2-sec">${M.habilidades}</h4>${habs}` : ''}
      ${elecc ? `<h4 class="fm2-sec">${M.elecciones}</h4>${elecc}` : ''}
      <div class="fm2-acc"><button class="fm2-btn" data-a="vista:reglas">📖 ${M.reglasComando}</button><button class="fm2-btn peligro" data-a="quitar">${M.quitar}</button></div>
    </div></section>`;
}

// La hoja de detalle (sobre la escena): arma, habilidad, añadir agente, renombrar o borrar un equipo guardado
function hoja(b, ui) {
  const c = F.comandoDe(b), M = Q(), [tipo, id] = ui.hoja;
  let cuerpo = '';
  if (tipo === 'arma') {
    const x = c.armas[id];
    if (!x) return '';
    const reglas = x.rules.map(traducirRegla);
    cuerpo = `<h3><i class="fm2-ic">${ICONO_ARMA[x.type] || ICONO_ARMA.R}</i>${esc(x.name)}</h3><p class="fm2-nota">${x.type === 'M' ? M.combate : M.distancia}</p>
      <div class="fm2-arma-st"><div><span>${M.arma.ataques}</span><b>${x.atk}</b></div><div><span>${M.arma.impactar}</span><b>${x.hit}+</b></div><div><span>${M.arma.dano}</span><b>${x.dmgN}/${x.dmgC}</b></div></div>
      <h4 class="fm2-sec">${M.arma.reglas}</h4>${reglas.length ? `<ul class="fm2-reglas">${reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : `<p class="fm2-nota">${M.arma.sinReglas}</p>`}`;
  } else if (tipo === 'hab') {
    const h = habilidadesDe(c, b.agentes[ui.sel]).find(x => x.id === id);
    if (!h) return '';
    cuerpo = `<h3><i class="fm2-ic hab">${ICONO_HAB}</i>${esc(h.nombre)}</h3><p class="fm2-nota">${h.tipo === 'accion' ? M.accion : M.pasiva}${h.pendiente ? ' · ' + M.aunNo : ''}</p><p class="fm2-texto">${esc(h.desc)}</p>`;
  } else if (tipo === 'anadir') {
    const I = T.inicio;
    cuerpo = `<h3>${M.anadirTitulo}</h3><p class="fm2-nota">${I.cuenta(F.usadas(b), F.estado(b).agentes.max)}</p><div class="fm2-lista">${Object.entries(c.agentes).map(([k, a]) => {
      const p = puedeAnadir(c, b.agentes, k), veces = b.agentes.filter(x => x === k).length;
      return `<button class="fm2-fila-det" data-a="add:${k}"${p.ok ? '' : ' disabled'}><span><b>${esc(a.nombre)}${veces ? ` <small>×${veces}</small>` : ''}</b>
        <small>${I.statsCortas(a.move, a.apl, a.save, a.wounds)}${p.ok ? '' : ' · ' + (p.motivo === 'unico' ? I.soloUno : I.alMaximo(p.grupo ? (p.grupo.plural || p.grupo.nombre) : '', p.grupo ? p.grupo.max : ''))}</small></span><em>＋</em></button>`;
    }).join('')}</div>`;
  } else if (tipo === 'ren') {
    cuerpo = `<h3>${M.renombrar}</h3><label class="fm2-nota" for="fmnombre">${M.nombreEt}</label><input class="fm-input" id="fmnombre" maxlength="40" value="${esc(ui.nombreTmp)}">
      <div class="fm2-acc"><button class="fm2-btn oro" data-a="ren-ok">${M.guardarNombre}</button><button class="fm2-btn" data-a="cerrar-hoja">${M.cancelar}</button></div>`;
  } else if (tipo === 'del') {
    const eq = leerEquipos().find(e => e.id === id);
    cuerpo = `<h3>${esc(M.confirmarBorrar(eq ? eq.nombre : ''))}</h3><div class="fm2-acc"><button class="fm2-btn peligro" data-a="del-si">${M.siBorrar}</button><button class="fm2-btn" data-a="cerrar-hoja">${M.cancelar}</button></div>`;
  }
  return `<div class="fm2-hoja marco" role="dialog"><button class="fm2-x" data-a="cerrar-hoja" aria-label="${M.cerrar}">×</button>${cuerpo}${ui.aviso ? `<p class="fm-error">${esc(ui.aviso)}</p>` : ''}</div>`;
}

function pieFormacion(b, ctx) {
  const M = Q(), st = F.estado(b, { saurios: ctx.saurios }), c = F.comandoDe(b);
  const nombres = b.equipo.map(id => T.equipo.nombre[id] || id);
  const motivo = st.ok ? '' : !st.agentes.ok ? M.motivoAgentes : (F.porElegir(b).some(x => !F.elegidoDe(b, x)) ? M.motivoElecciones : M.motivoTacticas);
  return `<div class="fm2-pie marco">
    <button class="fm2-eqlinea" data-a="vista:equipo"><b>${M.equipoLinea(b.equipo.length, MAX_EQUIPO)}</b><span>${nombres.length ? esc(nombres.join(' · ')) : M.sinEquipo}</span><em>${M.elegirEquipo} ›</em></button>
    <span class="fm2-cuenta${st.agentes.ok ? ' ok' : ''}">${T.inicio.cuenta(st.agentes.usadas, st.agentes.max)}${st.agentes.ok ? ' ✓' : ''}${motivo ? `<small>${motivo}</small>` : ''}</span>
    <button class="tel-principal fm2-confirmar" data-a="listo"${st.ok ? '' : ' disabled'}>${M.confirmar}</button></div>`;
}

/* ---------- vista: equipo (lista + detalle) ---------- */
function vistaEquipo(b, ui) {
  const c = F.comandoDe(b), M = Q().equipo, E = T.equipo, n = b.equipo.length;
  const fac = equipoDeFaccion(c), uni = todoElEquipo(c).filter(e => !e.faccion);
  if (!fac.length && ui.eqTab === 'faccion') ui.eqTab = 'universal';
  const lista = ui.eqTab === 'faccion' ? fac : uni;
  const tarjetas = lista.map(e => {
    const on = b.equipo.includes(e.id);
    // lo llevado lleva su propio botón × (quitar de un toque, sin abrir el detalle ni bajar hasta «Quitar»)
    return `<div class="fm2-tw"><button class="fm2-tarjeta${on ? ' llevado' : ''}${ui.eqSel === e.id ? ' sel' : ''}" data-a="eqsel:${e.id}" aria-pressed="${ui.eqSel === e.id}">
      <i class="fm2-ic grande"><i class="ico ico-${e.id.startsWith('granadas') ? 'granada' : fac.includes(e) ? 'faccion' : 'caja'}"></i></i><b>${esc(E.nombre[e.id] || e.id)}</b>${on ? '<em>✓</em>' : ''}</button>${on ? `<button class="fm2-quitar" data-a="equipo:${e.id}" aria-label="${M.quitar}: ${esc(E.nombre[e.id] || e.id)}" title="${M.quitar}">×</button>` : ''}</div>`;
  }).join('');
  const sel = ui.eqSel && [...fac, ...uni].find(e => e.id === ui.eqSel);
  let det = `<p class="fm2-nota">${M.toca}</p>`;
  if (sel) {
    const on = b.equipo.includes(sel.id), lleno = !on && n >= MAX_EQUIPO;
    const fam = sel.id === 'granadasEspeciales' ? ['esp', E.granadas.especiales] : sel.id === 'granadasExplosivas' ? ['exp', E.granadas.explosivas] : null;
    const reparto = fam && on ? `<h4 class="fm2-sec">${M.reparto}</h4><div class="fm2-ops">${[2, 1, 0].map(m =>
      `<button class="fm2-op${b.granadas[fam[0]] === m ? ' activa' : ''}" data-a="gran:${fam[0]}:${m}">${esc(fam[1].opcion(m))}</button>`).join('')}</div>` : '';
    det = `<h3>${esc(E.nombre[sel.id] || sel.id)}</h3><p class="fm2-nota">${fac.includes(sel) ? M.deFaccion : M.deUniversal}${sel.pendiente ? ' · ' + Q().aunNo : ''}</p>
      <button class="fm2-btn ${on ? 'peligro' : 'oro'} ancho" data-a="equipo:${sel.id}"${lleno ? ' disabled' : ''}>${on ? M.quitar : M.llevar}</button>${lleno ? `<p class="fm2-nota">${M.tope}</p>` : ''}
      <p class="fm2-texto">${esc(E.desc[sel.id] || '')}</p>${reparto}`;
  }
  const pest = [['faccion', M.faccion, fac.length], ['universal', M.universal, uni.length]].filter(x => x[2])
    .map(([t, nom]) => `<button role="tab" class="fm2-tab${ui.eqTab === t ? ' activa' : ''}" data-a="eqtab:${t}" aria-selected="${ui.eqTab === t}">${nom}</button>`).join('');
  return { cuerpo: `<div class="fm2-ld"><section class="fm2-lista-sec marco"><div class="fm2-tabs" role="tablist">${pest}<span class="fm2-llevas">${M.llevas(n, MAX_EQUIPO)}</span></div>
      <div class="fm2-cuadricula">${tarjetas || `<p class="fm2-nota">${M.nada}</p>`}</div></section><section class="fm2-det marco">${det}</section></div>`,
    pie: `<div class="fm2-pie marco"><span class="fm2-eqlinea solo"><b>${Q().equipoLinea(n, MAX_EQUIPO)}</b><span>${n ? esc(b.equipo.map(id => E.nombre[id] || id).join(' · ')) : Q().sinEquipo}</span></span>
      <button class="tel-principal" data-a="vista:formacion">${M.listo} ›</button></div>` };
}

/* ---------- vista: reglas del comando ---------- */
function vistaReglas(b, ui, ctx) {
  const c = F.comandoDe(b), R = Q().reglas, ard = c.ardides || {};   // los ardides, en el archivo de cada comando
  const S = F.seccionesHabilidades(c);
  let lista = '', det = `<p class="fm2-nota">${R.toca}</p>`;
  if (ui.rgTab === 'faccion') {
    const items = (c.reglasFaccion || []).filter(id => T.reglasFaccion[id]).map(id => ({ id: `rf-${id}`, nombre: T.reglasFaccion[id][0], desc: T.reglasFaccion[id][1] }));
    if (Object.values(c.agentes).some(a => a.astartes) && !(c.reglasFaccion || []).some(id => id.startsWith('astartes'))) items.push({ id: 'astartes', nombre: T.fichaDatos.astartes, desc: c.astartesBolter ? T.fichaDatos.astartesBolterDesc : T.fichaDatos.astartesDesc });
    if (S.tacticas) items.push({ id: 'tacticas', nombre: T.formacion.habilidades.tacticas, elegir: true });
    if (S.plan) items.push({ id: 'plan', nombre: T.formacion.habilidades.plan, elegir: true });
    lista = items.map(x => `<button class="fm2-fila-det${ui.rgSel === x.id ? ' sel' : ''}" data-a="rgsel:${x.id}"><span><b>${x.elegir && !hechoFaccion(b, x.id) ? '◆ ' : ''}${esc(x.nombre)}</b></span><em>›</em></button>`).join('') || `<p class="fm2-nota">${R.sinFaccion}</p>`;
    const x = items.find(y => y.id === ui.rgSel);
    if (x && x.id === 'tacticas') det = detalleTacticas(b, c);
    else if (x && x.id === 'plan') det = detallePlan(b, ctx);
    else if (x) det = `<h3>${esc(x.nombre)}</h3><p class="fm2-texto">${esc(x.desc)}</p>`;
  } else {
    const nombres = ard[ui.rgTab] || [];
    lista = nombres.length ? `<p class="fm2-nota">${R.seUsan}</p>` + nombres.map(n => `<button class="fm2-fila-det${ui.rgSel === n ? ' sel' : ''}" data-a="rgsel:${esc(n)}"><span><b>${esc(n)}</b><small>${R.coste(COSTE_ARDID)}</small></span><em>›</em></button>`).join('')
      : `<p class="fm2-nota">${R.sinArdides}</p>`;
    if (nombres.includes(ui.rgSel)) det = `<h3>${esc(ui.rgSel)}</h3><p class="fm2-nota">${ui.rgTab === 'estrategia' ? R.estrategia : R.tiroteo} · ${R.coste(COSTE_ARDID)}</p>
      <p class="fm2-texto">${esc(T.ardidDescDe(ui.rgSel, c.id) || R.sinDesc)}</p>`;
  }
  const pest = [['faccion', R.faccion], ['estrategia', R.estrategia], ['tiroteo', R.tiroteo]]
    .map(([t, nom]) => `<button role="tab" class="fm2-tab${ui.rgTab === t ? ' activa' : ''}" data-a="rgtab:${t}" aria-selected="${ui.rgTab === t}">${nom}</button>`).join('');
  return { cuerpo: `<div class="fm2-ld"><section class="fm2-lista-sec marco"><div class="fm2-tabs" role="tablist">${pest}</div><div class="fm2-lista">${lista}</div></section>
      <section class="fm2-det marco">${det}</section></div>`,
    pie: `<div class="fm2-pie marco"><span class="fm2-eqlinea solo"><b>${esc(c.nombre)}</b></span><button class="tel-principal" data-a="vista:formacion">${Q().equipo.listo} ›</button></div>` };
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
  if (ui.vista !== 'formacion') { ui.vista = 'formacion'; return true; }
  return false;
}

/* ---------- acciones ---------- */
// Aplica la acción `a` (data-a). Devuelve true si hay que volver a pintar. `lado`: bando de la formación.
export function accionFormacion(a, b, ui, lado, ctx) {
  const c = F.comandoDe(b), [k, x, y] = a.split(':');
  ui.aviso = '';
  switch (k) {
    case 'vista': ui.vista = x; ui.hoja = null; return true;
    case 'eq': {
      const id = a.slice(3);
      if (!id) return false;
      if (id === 'propio') { F.vaciar(b); ui.sel = 0; ui.hoja = ['anadir']; return true; }
      const eq = [...recomendadosDe(c.id), ...leerEquipos().filter(e => e.comando === c.id)].find(e => e.id === id);
      if (!eq) return false;
      Object.assign(b, F.desdeEquipo(eq)); ui.sel = 0; ui.hoja = null; return true;
    }
    case 'agente': ui.sel = +x; ui.hoja = null; return true;
    case 'anadir': ui.hoja = ['anadir']; return true;
    case 'add': {
      const ok = F.anadirAgente(b, x);
      if (ok) { ui.sel = b.agentes.lastIndexOf(x); if (!Object.keys(c.agentes).some(q => puedeAnadir(c, b.agentes, q).ok)) ui.hoja = null; }
      return true;
    }
    case 'quitar': { const i = ui.sel; F.quitarAgente(b, i); ui.sel = Math.max(0, Math.min(i, b.agentes.length - 1)); return true; }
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
    case 'eqtab': ui.eqTab = x; ui.eqSel = null; return true;
    case 'eqsel': ui.eqSel = x; return true;
    case 'equipo': F.alternarEquipoB(b, x); return true;
    case 'gran': return F.repartirB(b, x, +y) || true;
    case 'rgtab': ui.rgTab = x; ui.rgSel = null; return true;
    case 'rgsel': ui.rgSel = a.slice(6); return true;
  }
  return false;
}
