/**
 * Carrusel de facciones (teléfono, paso 3 del flujo, docs/SELECCION-EQUIPO.md §3): una tarjeta grande con el retrato
 * de la facción, su descripción y sus datos; flechas, puntos y deslizar para pasar a la siguiente. El retrato sale de
 * `retratoDeFaccion` (src/view3d/retratos.js: baja UN solo modelo y lo guarda como imagen en la caché del navegador).
 * Sin red, sin WebGL o con ahorro de datos, se muestran las iniciales de la facción sobre su color y, con ahorro de
 * datos, un botón "Ver miniatura (≈N MB)". Los textos (con nuestras palabras) están en T.facciones.
 */
import { T } from '../i18n/es.js';
import { TTS_TEAMS } from '../data/tts-teams.js';
import { comandoPorId, seleccionesMax } from '../data/teams/index.js';
import { logoDe, retratoCirculoDe } from '../data/battlekit.js';
import { conexionLenta, modeloInsignia, retratoDeFaccion, retratoDeFaccionEnCache } from '../view3d/retratos.js';

// Los comandos que se ofrecen (ids del catálogo de Steam), en este orden
export const FACCIONES = ['3352828814', '3348897103', '2272196183', '3272457903', '3466172522', '3348911404', '3464059773', '2591533422', '3604255424', '3592724257', '3356062570', '3352896702', '3499872484', 'pena.noblez'];
export const facciones = () => FACCIONES.filter(id => comandoPorId(id) && TTS_TEAMS.some(t => t.id === id));
// MB aproximados de bajar el modelo del retrato (medidos en docs/SELECCION-EQUIPO.md §1 y §3)
const PESO_MB = { '3352828814': 3.3, '3348897103': 3.5, '2272196183': 2.4, '3272457903': 2.1, '3466172522': 4.5, '3348911404': 1.6, '3464059773': 3.0, '2591533422': 1.5, '3604255424': 2.5, '3592724257': 2.0, '3356062570': 3.0, '3352896702': 3.0, '3499872484': 3.0 };
export const pesoRetratoMB = id => PESO_MB[id] || 3;
// el color de cada facción (solo para el respaldo de iniciales)
const COLOR = { '3352828814': '#6a4fae', '3348897103': '#2f7fb0', '2272196183': '#3c6bb8', '3272457903': '#2f9a73', '3466172522': '#7a8a2d', '3348911404': '#4f8a2d', '3464059773': '#a8452a', '2591533422': '#8a96a3', '3604255424': '#5f8fb5', '3592724257': '#2f9a4a', '3356062570': '#c9822f', '3352896702': '#5b4b9a', '3499872484': '#8a2560', 'pena.noblez': '#7d6b1f' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const iniciales = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();

// lo que se sabe de cada retrato en esta sesión: id -> dataURL | null (no hay) | 'cargando'
const retratos = new Map();
export const retratoConocido = id => retratos.get(id);

function pintarRetrato(id) {
  if (typeof document === 'undefined') return;
  const url = retratos.get(id), hay = !!url && url !== 'cargando';
  for (const caja of document.querySelectorAll(`[data-retrato="${id}"]`)) {   // la tarjeta central y, si asoma, la vecina
    caja.classList.toggle('con-imagen', hay);
    caja.classList.toggle('cargando', url === 'cargando');
    const img = caja.querySelector('img');
    if (hay && img) img.src = url;
  }
  const btn = document.querySelector(`[data-a="miniatura:${id}"]`);
  if (btn) btn.hidden = hay ? true : (url === 'cargando' || !conexionLenta());
}

// Pide el retrato de `id` (primero la caché; si no, baja el modelo salvo ahorro de datos). Pinta al llegar.
export async function cargarRetrato(id, { forzar = false } = {}) {
  if (!modeloInsignia(id)) { retratos.set(id, null); return null; }
  if (retratos.get(id) === 'cargando') return null;
  if (typeof retratos.get(id) === 'string' && retratos.get(id) !== 'cargando') { pintarRetrato(id); return retratos.get(id); }
  const hayRed = forzar || !conexionLenta();
  if (!hayRed) {
    const c = await retratoDeFaccionEnCache(id);
    retratos.set(id, c || null); pintarRetrato(id); return c;
  }
  retratos.set(id, 'cargando'); pintarRetrato(id);
  const url = await retratoDeFaccion(id, { forzar });
  retratos.set(id, url || null); pintarRetrato(id);
  return url || null;
}
// Precarga la vecina en reposo (solo con buena conexión: cargarRetrato no baja nada con ahorro de datos)
export function precargarVecinas(lista, idx) {
  if (conexionLenta()) return;
  const vecinas = [lista[(idx + 1) % lista.length], lista[(idx - 1 + lista.length) % lista.length]].filter((x, k, a) => x && a.indexOf(x) === k);
  const pedir = () => { for (const id of vecinas) if (retratos.get(id) === undefined) cargarRetrato(id); };
  if (typeof requestIdleCallback === 'function') setTimeout(() => requestIdleCallback(pedir, { timeout: 4000 }), 1000);
  else setTimeout(pedir, 1500);
}

// Emblema de cada equipo: pixel art propio (src/assets/ui/emb-*.png, scripts/ui-pixelart.mjs), inspirado en su temática
const EMBLEMA = { '3352828814': 'gn', '3348897103': 'ad', '2272196183': 'am', '3272457903': 'sl', '3466172522': 'mp', '3348911404': 'ok', '3464059773': 'fg', '3604255424': 'el', '3592724257': 'cc', '3356062570': 'av', '3352896702': 'md', '3499872484': 'mx', 'pena.noblez': 'ok' };   // Peña de Noblez: de momento, el emblema orko de los Orkomandos (y sus dibujos)
export const emblemaDe = id => EMBLEMA[id] || null;
// Emblema de un equipo: su logo de battlekit (src/data/battlekit.js) si carga; si no, el de pixel art propio que hay debajo
const emblema = (id, clase) => { const e = emblemaDe(id), logo = logoDe(id);
  return `<span class="${clase}${e ? ` emb-${e}` : ''}" aria-hidden="true">${logo ? `<img class="fc-logo" alt="" src="${logo}" onload="this.parentNode.classList.add('con-logo')" onerror="this.remove()">` : ''}</span>`; };

// Una tarjeta del carrusel: la central (completa) o una vecina (miniatura, emblema y nombre; tocarla la trae al centro)
function tarjeta(id, papel, estado) {
  const F = T.facciones, c = comandoPorId(id), d = F.datos[id] || {}, nombre = c ? c.nombre : id;
  const url = retratoConocido(id), conImg = typeof url === 'string' && url !== 'cargando';
  const figura = `<div class="fc-escena"><div class="fc-fig fac-retrato${conImg ? ' con-imagen' : ''}${url === 'cargando' ? ' cargando' : ''}" data-retrato="${id}" style="--fac:${COLOR[id] || '#555'}">
      <img alt=""${conImg ? ` src="${url}"` : ''}><span class="fac-iniciales" aria-hidden="true">${esc(iniciales(nombre))}</span><span class="fac-cargando">${F.cargando}</span></div>
      <span class="fc-ped" aria-hidden="true"></span></div>`;
  if (papel !== 'centro') {
    return `<button class="fc-tarjeta fac-tarjeta ${papel} marco" data-a="${papel === 'izq' ? 'fac-ant' : 'fac-sig'}" aria-label="${esc(nombre)}">
      ${emblema(id, 'fc-emb')}${figura}<span class="fc-nom">${esc(nombre)}</span></button>`;
  }
  const lenta = conexionLenta(), mb = Math.round(pesoRetratoMB(id) * 10) / 10;
  return `<article class="fc-tarjeta fac-tarjeta centro marco" data-id="${id}">
    ${figura}
    <div class="fc-info">
      <header class="fc-cab">${emblema(id, 'fc-emb')}<h3 class="fc-nombre">${esc(nombre)}</h3></header>
      <p class="fc-desc">${esc(d.desc || '')}</p>
      <div class="fc-datos">
        <div class="fc-dato dif-${d.dificultad || 'media'}"><span>${F.dificultadEt}</span><b>${F.dificultad[d.dificultad || 'media']}</b></div>
        <div class="fc-dato"><span>${F.estiloEt}</span><b>${esc(d.estilo || '')}</b></div>
        <div class="fc-dato"><span>${F.agentesEt}</span><b>${c ? seleccionesMax(c) : ''}</b></div>
      </div>
      <button class="fm2-btn fac-mini" data-a="miniatura:${id}"${conImg || url === 'cargando' || !lenta ? ' hidden' : ''}>${F.verMiniatura(mb)}</button>
      <div class="fc-acc"><button class="fm2-libro" data-a="fac-reglas" aria-label="${T.fm2.reglasComando}" title="${T.fm2.reglasComando}"><i class="ico ico-libro"></i></button>
        <button class="tel-principal fc-elegir" data-a="continuar">${estado.lado === 0 ? F.elegirCorto : F.elegirRivalCorto}</button></div>
    </div></article>`;
}

// El cuerpo de la pantalla: { cuerpo, pie }. estado: { idx, lado } (lado: 0 = tuyo, 1 = rival)
// Tres tarjetas: la del centro es la elegida (grande); a los lados asoman la anterior y la siguiente, más pequeñas.
export function pantallaFaccion(estado) {
  const lista = facciones(), n = lista.length, id = lista[estado.idx];
  const ant = lista[(estado.idx - 1 + n) % n], sig = lista[(estado.idx + 1) % n];
  // selector rápido: el retrato redondo de cada equipo (battlekit) o, si no hay, su emblema
  const puntos = lista.map((x, k) => { const r = retratoCirculoDe(x);
    return `<button class="fc-mini${k === estado.idx ? ' ahora' : ''}" data-a="faccion:${k}" aria-label="${esc((comandoPorId(x) || {}).nombre || x)}">${emblema(x, 'fc-emb')}${r ? `<img class="fc-mini-img" alt="" src="${r}" onerror="this.remove()">` : ''}${emblemaDe(x) || r ? '' : `<span class="fc-ini" style="background:${COLOR[x] || '#555'}">${esc(iniciales((comandoPorId(x) || {}).nombre || x))}</span>`}</button>`; }).join('');
  const cuerpo = `<div class="fc eq${estado.lado}">
    <div class="fc-pista">${tarjeta(ant, 'izq', estado)}${tarjeta(id, 'centro', estado)}${tarjeta(sig, 'der', estado)}</div>
    <div class="fc-minis" role="tablist">${puntos}</div></div>`;
  return { cuerpo, pie: '' };
}
