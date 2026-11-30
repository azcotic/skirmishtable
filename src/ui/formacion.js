/**
 * Pantalla de formación de equipo (docs/SELECCION-EQUIPO.md §4): los agentes del comando, de pie sobre una plataforma
 * (fichas redondas con retrato o iniciales), y un panel con cuatro pestañas: Equipos (3 recomendados, los guardados y
 * "Armar uno propio"), Agentes, Habilidades (genérica: elecciones de facción, tácticas y plan de los Saurios) y Equipo.
 * Aquí solo se construye el HTML y se aplican las acciones al borrador (src/game/formacion.js); inicio.js hace de pegamento.
 * Las acciones llegan como `data-a` de cada botón.
 */
import { T } from '../i18n/es.js';
import { TTS_TEAMS } from '../data/tts-teams.js';
import { agenteDeMuestra, pesoAgente, puedeAnadir, recomendadosDe } from '../data/teams/index.js';
import { equipoDeFaccion, todoElEquipo, MAX_EQUIPO } from '../game/equipo.js';
import { borrarEquipo, leerEquipos, renombrarEquipo, validarEquipo } from '../game/equiposGuardados.js';
import * as F from '../game/formacion.js';
import { abrirFicha } from './ficha.js';
import { claveFigura, retratoDe } from '../view3d/retratos.js';
import { iniciales } from './facciones.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const COLORES = ['#6a4fae', '#2f7fb0', '#3c6bb8', '#2f9a73', '#7a8a2d', '#4f8a2d', '#a8452a'];

// El estado de la interfaz de la formación (una por bando)
export const nuevoEstadoUI = () => ({ tab: 'equipos', fichaI: null, renombrando: null, nombreTmp: '', borrando: null, aviso: '' });

// Retrato ya guardado de un agente (solo si está en memoria; si no, iniciales)
function retratoAgente(c, k) {
  try {
    const eq = TTS_TEAMS.find(t => t.id === c.id), a = c.agentes[k];
    const m = eq && eq.models.find(x => x.name === a.nombre || x.name.startsWith(a.nombre + ' ('));
    return m ? retratoDe(claveFigura(eq, m), null, { comando: c.id, nombre: claveFigura(eq, m) }) : null;
  } catch (e) { return null; }
}

/* ---------- escena ---------- */
function escena(b, ui, lado) {
  const c = F.comandoDe(b), Q = T.formacion;
  const n = b.agentes.length, tam = n <= 6 ? 'g' : n <= 10 ? 'm' : 'p';
  const fichas = b.agentes.map((k, i) => {
    const a = c.agentes[k], img = retratoAgente(c, k), arma = c.armas[F.armaDe(b, i)];
    return `<button class="fm-ag${ui.fichaI === i ? ' sel' : ''}${a.lider ? ' lider' : ''}" data-a="agente:${i}" aria-label="${esc(a.nombre)}">
      <span class="fm-token" style="--fac:${COLORES[(i + k.length) % COLORES.length]}">${img ? `<img alt="" src="${img}">` : `<b>${esc(iniciales(a.nombre))}</b>`}</span>
      <span class="fm-tn">${esc(a.nombre)}</span>${arma ? `<span class="fm-ta">${esc(arma.name)}</span>` : ''}</button>`;
  }).join('');
  return `<section class="fm-escena eq${lado}" aria-label="${Q.escena}">
    <div class="fm-plataforma"><div class="fm-fichas t-${tam}">${fichas || `<p class="fm-vacio">${Q.vacio}</p>`}</div></div>
    ${ui.fichaI !== null && b.agentes[ui.fichaI] ? fichaAgente(b, ui) : ''}</section>`;
}
function fichaAgente(b, ui) {
  const c = F.comandoDe(b), Q = T.formacion.ficha, i = ui.fichaI, k = b.agentes[i], a = c.agentes[k], actual = F.armaDe(b, i);
  const armas = a.armas.length > 1
    ? `<div class="fm-armas" role="group" aria-label="${Q.cambiarArma}">${a.armas.map(w => `<button class="fm-arma${w === actual ? ' activa' : ''}" data-a="arma:${w}" aria-pressed="${w === actual}">${esc(c.armas[w].name)}</button>`).join('')}</div>`
    : `<p class="fm-nota">${Q.unaArma}: ${esc(c.armas[actual].name)}</p>`;
  return `<div class="fm-mini" role="dialog" aria-label="${esc(a.nombre)}">
    <header><b>${esc(a.nombre)}</b><span>${T.inicio.statsCortas(a.move, a.apl, a.save, a.wounds)}</span></header>
    ${a.armas.length > 1 ? `<h4>${Q.cambiarArma}</h4>` : ''}${armas}
    <footer><button class="tel-sec-btn" data-a="ficha-ver">${Q.verFicha}</button><button class="tel-sec-btn" data-a="ficha-quitar">${Q.quitar}</button><button class="tel-sec-btn" data-a="ficha-cerrar">${Q.cerrar}</button></footer></div>`;
}

/* ---------- pestañas ---------- */
function tabEquipos(b, ui, ctx) {
  const c = F.comandoDe(b), Q = T.formacion.equipos;
  const tarjeta = (eq, titulo, extra = '') => {
    const activo = b.origen === eq.id;
    return `<button class="fm-eq${activo ? ' activa' : ''}" data-a="eq:${esc(eq.id)}" aria-pressed="${activo}">
      <b>${esc(titulo)}</b><span>${esc(eq.desc || Q.resumen(eq.agentes.length, F.usadas({ comando: c.id, agentes: eq.agentes })))}</span>${activo ? `<i class="fm-chip">${Q.enUso}</i>` : ''}${extra}</button>`;
  };
  const recs = recomendadosDe(c.id).map((r, k) => tarjeta(r, `${Q.recomendado(k + 1)} · ${r.nombre}`)).join('');
  const guardados = leerEquipos().filter(e => e.comando === c.id);
  const gs = guardados.map(eq => {
    const ok = validarEquipo(eq, ctx.saurios ? { saurios: ctx.saurios } : {}).ok;
    if (ui.renombrando === eq.id) return `<div class="fm-eq edit"><input class="fm-input" id="fmnombre" maxlength="40" value="${esc(ui.nombreTmp)}" aria-label="${Q.nombreEt}">
      <div class="fm-fila"><button class="tel-sec-btn" data-a="ren-ok">${Q.guardarNombre}</button><button class="tel-sec-btn" data-a="ren-no">${Q.cancelar}</button></div></div>`;
    if (ui.borrando === eq.id) return `<div class="fm-eq edit"><b>${Q.confirmar}</b><div class="fm-fila"><button class="tel-sec-btn peligro" data-a="del-si">${Q.siBorrar}</button><button class="tel-sec-btn" data-a="del-no">${Q.no}</button></div></div>`;
    const acciones = `<span class="fm-acc"><button class="fm-icono" data-a="ren:${esc(eq.id)}" aria-label="${Q.renombrar}" title="${Q.renombrar}">✎</button><button class="fm-icono" data-a="del:${esc(eq.id)}" aria-label="${Q.borrar}" title="${Q.borrar}">🗑</button></span>`;
    const activo = b.origen === eq.id;
    return `<div class="fm-eq-fila${ok ? '' : ' invalido'}"><button class="fm-eq${activo ? ' activa' : ''}" data-a="eq:${esc(eq.id)}"${ok ? '' : ' disabled'} aria-pressed="${activo}">
      <b>${esc(eq.nombre)}</b><span>${ok ? Q.resumen(eq.agentes.length, F.usadas({ comando: c.id, agentes: eq.agentes })) : Q.invalido}</span>${activo ? `<i class="fm-chip">${Q.enUso}</i>` : ''}</button>${acciones}</div>`;
  }).join('');
  const propio = `<button class="fm-eq${b.origen === 'propio' ? ' activa' : ''}" data-a="propio"><b>＋ ${Q.propio}</b><span>${Q.propioDesc}</span>${b.origen === 'propio' ? `<i class="fm-chip">${Q.enUso}</i>` : ''}</button>`;
  const pers = b.origen === null ? `<p class="fm-nota">${Q.personalizado}</p>` : '';
  return `<h3 class="tel-sec">${Q.recomendados}</h3>${recs}<h3 class="tel-sec">${Q.guardados(guardados.length)}</h3>${gs || `<p class="fm-nota">${Q.sinGuardados}</p>`}${propio}${pers}${ui.aviso ? `<p class="fm-error">${esc(ui.aviso)}</p>` : ''}`;
}

function tabAgentes(b) {
  const c = F.comandoDe(b), I = T.inicio, v = F.estado(b).agentes, comp = c.composicion || {};
  const errores = b.agentes.length ? v.errores.map(([t, x, y]) => I.error[t](t === 'repetido' ? c.agentes[x].nombre : x, y)) : [];
  const filas = Object.entries(c.agentes).map(([k, a]) => {
    const veces = b.agentes.filter(x => x === k).length, p = puedeAnadir(c, b.agentes, k);
    const medio = pesoAgente(c, k) < 1 ? ` <small class="medio" title="${I.medioTitulo}">½</small>` : pesoAgente(c, k) > 1 ? ` <small class="medio" title="${I.dobleTitulo}">×2</small>` : '';
    const motivo = p.motivo === 'unico' ? ` · <em>${I.soloUno}</em>` : p.motivo === 'maximo' ? ` · <em>${p.grupo.min === 1 && p.grupo.max === 1 ? I.yaHayLider : I.alMaximo(p.grupo.plural || p.grupo.nombre, p.grupo.max)}</em>` : '';
    return `<div class="fm-fila-ag${veces ? ' elegido' : ''}"><div class="fm-fila-info"><b>${esc(a.nombre)}${a.lider ? ` <small>${T.fichaDatos.lider}</small>` : ''}${medio}${veces ? ` <span class="pant-veces">×${veces}</span>` : ''}</b>
      <span>${I.statsCortas(a.move, a.apl, a.save, a.wounds)}${motivo}</span></div>
      <button class="fm-icono" data-a="ver:${k}" aria-label="${esc(I.verFicha(a.nombre))}">👁</button>
      <button class="fm-icono" data-a="rm:${k}"${veces ? '' : ' disabled'} aria-label="${esc(I.quitar(a.nombre))}">−</button>
      <button class="fm-icono mas" data-a="add:${k}"${p.ok ? '' : ' disabled'} aria-label="${esc(I.anadir(a.nombre))}">＋</button></div>`;
  }).join('');
  const reglas = [I.reglas.selecciones(v.max), ...(comp.requiere || []).map(r => r.max === 1 && r.min === 1 ? I.reglas.unoSolo(r.nombre) : r.min === 0 ? I.reglas.maximoGrupo(r.plural || r.nombre, r.max) : I.reglas.requiere(r.nombre)),
    ...(comp.repetibles ? [I.reglas.unicos] : []), ...(comp.medio ? [I.reglas.medio] : []), ...(comp.doble ? [I.reglas.doble] : [])];
  return `<p class="fm-nota">${I.cuenta(v.usadas, v.max)}</p>${errores.length ? `<ul class="pant-errores">${errores.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}${filas}
    <details class="fm-reglas"><summary>${I.reglasTitulo}</summary><ul class="pant-reglas">${reglas.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>`;
}

const opcionBtn = (a, titulo, desc, { activa = false, off = false } = {}) =>
  `<button class="fm-op${activa ? ' activa' : ''}" data-a="${a}"${off ? ' disabled' : ''} aria-pressed="${activa}"><b>${titulo}</b>${desc ? `<span>${desc}</span>` : ''}</button>`;

function tabHabilidades(b, ctx) {
  const c = F.comandoDe(b), H = T.formacion.habilidades, S = F.seccionesHabilidades(c), FA = T.faccion;
  let out = '';
  if (S.elecciones) {
    const grupos = F.gruposDeElecciones(b);
    out += grupos.map((g, gi) => {
      const elegido = F.elegidoGrupo(b, g), nombre = esc(c.agentes[b.agentes[g.miembros[0].i]].nombre);
      const quien = g.miembros.length > 1 ? H.paraTodos(nombre, g.miembros.length) : H.paraUno(nombre) + (g.e.unica && grupos.filter(x => x.e === g.e).length > 1 ? ` (${grupos.filter(x => x.e === g.e).indexOf(g) + 1}/${grupos.filter(x => x.e === g.e).length})` : '');
      const ya = g.e.unica ? F.tomadas(b, g.miembros[0]) : [];
      return `<section class="fm-hab${elegido ? ' hecha' : ''}"><h4>${FA.titulo[g.e.id] || FA.tituloGenerico}</h4><p class="fm-nota">${quien}${g.e.unica ? ` · ${H.unica}` : ''}</p>
        <div class="fm-ops">${g.e.opciones.map(o => opcionBtn(`op:${gi}:${o.id}`, esc(o.nombre),
        `${FA.desc[o.id] || ''}${o.pendiente ? ` <em class="pant-pendiente">${FA.pendiente}</em>` : ''}`, { activa: elegido === o.id, off: ya.includes(o.id) })).join('')}</div></section>`;
    }).join('');
  }
  if (S.tacticas) {
    const t = b.tacticas, Y = T.tacticas;
    const fila = (orden, titulo) => `<h5>${titulo}</h5><div class="fm-ops">${c.tacticas.map(x => opcionBtn(`tac:${orden}:${x.id}`, esc(x.nombre), esc(Y.desc[x.id] || ''),
      { activa: t[orden] === x.id, off: t[1 - orden] === x.id })).join('')}</div>`;
    out += `<section class="fm-hab${t[0] && t[1] ? ' hecha' : ''}"><h4>${H.tacticas}</h4><p class="fm-nota">${H.tacticasSub}</p>${fila(0, H.primaria)}${fila(1, H.secundaria)}</section>`;
  }
  if (S.plan) {
    const Z = T.saurios, p = b.saurios;
    out += `<section class="fm-hab${p[0] && p[1] ? ' hecha' : ''}"><h4>${H.plan}</h4><h5>${H.asterismo}</h5><div class="fm-ops">${ctx.saurios.asterismos.map(id =>
      opcionBtn(`plan:0:${id}`, esc(Z.asterismo[id].nombre), esc(Z.asterismo[id].desc) + ' <em>' + esc(Z.asterismo[id].cond) + '</em>', { activa: p[0] === id })).join('')}</div>
      <h5>${H.formacion}</h5><div class="fm-ops">${ctx.saurios.formaciones.map(id => opcionBtn(`plan:1:${id}`, esc(Z.formacion[id].nombre), esc(Z.formacion[id].desc), { activa: p[1] === id })).join('')}</div></section>`;
  }
  return out || `<p class="fm-nota">${H.sinNada}</p>`;
}

function tabEquipo(b) {
  const c = F.comandoDe(b), Q = T.equipo, E = T.formacion.equipo, n = b.equipo.length;
  const seccion = (titulo, lista) => lista.length ? `<h3 class="tel-sec">${titulo}</h3><div class="fm-ops">${lista.map(e => {
    const on = b.equipo.includes(e.id);
    return opcionBtn(`equipo:${e.id}`, esc(Q.nombre[e.id]), `${esc(Q.desc[e.id])}${e.pendiente ? ` <em class="pant-pendiente">${Q.pendiente}</em>` : ''}`, { activa: on, off: !on && n >= MAX_EQUIPO });
  }).join('')}</div>` : '';
  const fam = [['granadasEspeciales', 'esp', Q.granadas.especiales], ['granadasExplosivas', 'exp', Q.granadas.explosivas]].filter(([id]) => b.equipo.includes(id));
  const granadas = fam.length ? `<h3 class="tel-sec">${E.granadas}</h3>` + fam.map(([, k, t]) => `<section class="fm-hab"><h4>${t.titulo}</h4><div class="fm-ops">${[2, 1, 0].map(m =>
    opcionBtn(`gran:${k}:${m}`, esc(t.opcion(m)), '', { activa: b.granadas[k] === m })).join('')}</div></section>`).join('') : '';
  return `<p class="fm-nota">${E.contador(n, MAX_EQUIPO)}${n ? '' : ` · ${E.vacio}`}</p>` +
    seccion(Q.seccionFaccion, equipoDeFaccion(c)) + seccion(Q.seccionUniversal, todoElEquipo(c).filter(e => !e.faccion)) + granadas;
}

/* ---------- pantalla completa ---------- */
// { titulo, cuerpo, pie, cuenta }; ctx: { saurios: { asterismos, formaciones } }
export function pantallaFormacion(b, ui, lado, ctx) {
  const c = F.comandoDe(b), Q = T.formacion, st = F.estado(b, { saurios: ctx.saurios });
  const tabs = ['equipos', 'agentes', ...(F.tieneHabilidades(c) ? ['habilidades'] : []), 'equipo'];
  if (!tabs.includes(ui.tab)) ui.tab = 'equipos';
  const cont = ui.tab === 'equipos' ? tabEquipos(b, ui, ctx) : ui.tab === 'agentes' ? tabAgentes(b) : ui.tab === 'habilidades' ? tabHabilidades(b, ctx) : tabEquipo(b);
  const pestanas = tabs.map(t => `<button role="tab" class="fm-tab${ui.tab === t ? ' activa' : ''}" data-a="tab:${t}" aria-selected="${ui.tab === t}">${Q.pestanas[t]}${st.pestanas[t] ? `<i class="fm-punto" title="${Q.pendiente}"></i>` : ''}</button>`).join('');
  const motivo = st.ok ? '' : st.pestanas.agentes ? Q.motivos.agentes : Q.motivos.habilidades;
  return {
    titulo: (lado === 0 ? Q.titulo : Q.tituloRival)(c.nombre),
    cuerpo: `<div class="fm fm-eq${lado}">${escena(b, ui, lado)}<section class="fm-panel"><div class="fm-tabs" role="tablist">${pestanas}</div><div class="fm-contenido" data-tab="${ui.tab}">${cont}</div></section></div>`,
    pie: `<span class="fm-cuenta${st.agentes.ok ? ' ok' : ''}">${T.inicio.cuenta(st.agentes.usadas, st.agentes.max)}${st.agentes.ok ? ' ✓' : ''}</span>${motivo ? `<span class="fm-motivo">${motivo}</span>` : ''}` +
      `<button class="tel-principal" data-a="listo"${st.ok ? '' : ' disabled'}>${st.ok ? Q.listo : Q.completa}</button>`,
  };
}

/* ---------- acciones ---------- */
// Aplica la acción `a` (data-a). Devuelve true si hay que volver a pintar. `lado`: bando de la formación.
export function accionFormacion(a, b, ui, lado, ctx) {
  const c = F.comandoDe(b), [k, x, y] = a.split(':');
  ui.aviso = '';
  switch (k) {
    case 'tab': ui.tab = x; ui.fichaI = null; return true;
    case 'eq': {
      const eq = [...recomendadosDe(c.id), ...leerEquipos().filter(e => e.comando === c.id)].find(e => e.id === a.slice(3));
      if (!eq) return false;
      Object.assign(b, F.desdeEquipo(eq)); ui.fichaI = null; return true;
    }
    case 'propio': F.vaciar(b); ui.fichaI = null; ui.tab = 'agentes'; return true;
    case 'ren': { const eq = leerEquipos().find(e => e.id === a.slice(4)); if (!eq) return false; ui.renombrando = eq.id; ui.nombreTmp = eq.nombre; ui.borrando = null; return true; }
    case 'ren-ok': {
      const r = renombrarEquipo(ui.renombrando, ui.nombreTmp);
      if (!r.ok) ui.aviso = r.motivo === 'nombre' ? T.formacion.equipos.errorNombre : T.formacion.equipos.errorAlmacen; else ui.renombrando = null;
      return true;
    }
    case 'ren-no': ui.renombrando = null; return true;
    case 'del': ui.borrando = a.slice(4); ui.renombrando = null; return true;
    case 'del-si': {
      const id = ui.borrando, r = borrarEquipo(id); ui.borrando = null;
      if (!r.ok) ui.aviso = T.formacion.equipos.errorAlmacen; else if (b.origen === id) b.origen = null;
      return true;
    }
    case 'del-no': ui.borrando = null; return true;
    case 'add': return F.anadirAgente(b, x);
    case 'rm': return F.quitarUno(b, x);
    case 'ver': abrirFicha(agenteDeMuestra(lado, c.id, x)); return false;
    case 'agente': { const i = +x; ui.fichaI = ui.fichaI === i ? null : i; return true; }
    case 'arma': return ui.fichaI !== null && F.cambiarArma(b, ui.fichaI, x);
    case 'ficha-ver': if (ui.fichaI !== null) abrirFicha(agenteDeMuestra(lado, c.id, b.agentes[ui.fichaI])); return false;
    case 'ficha-quitar': { const i = ui.fichaI; ui.fichaI = null; return F.quitarAgente(b, i) || true; }
    case 'ficha-cerrar': ui.fichaI = null; return true;
    case 'op': return F.elegirOpcion(b, F.gruposDeElecciones(b)[+x], y);
    case 'tac': return F.elegirTactica(b, +x, y);
    case 'plan': return F.elegirPlan(b, +x, y, ctx.saurios);
    case 'equipo': return F.alternarEquipoB(b, x);
    case 'gran': return F.repartirB(b, x, +y);
  }
  return false;
}
