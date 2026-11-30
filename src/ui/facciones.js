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
import { conexionLenta, modeloInsignia, retratoDeFaccion, retratoDeFaccionEnCache } from '../view3d/retratos.js';

// Los comandos que se ofrecen (ids del catálogo de Steam), en este orden
export const FACCIONES = ['3352828814', '3348897103', '2272196183', '3272457903', '3466172522', '3348911404', '3464059773'];
export const facciones = () => FACCIONES.filter(id => comandoPorId(id) && TTS_TEAMS.some(t => t.id === id));
// MB aproximados de bajar el modelo del retrato (medidos en docs/SELECCION-EQUIPO.md §1 y §3)
const PESO_MB = { '3352828814': 3.3, '3348897103': 3.5, '2272196183': 2.4, '3272457903': 2.1, '3466172522': 4.5, '3348911404': 1.6, '3464059773': 3.0 };
export const pesoRetratoMB = id => PESO_MB[id] || 3;
// el color de cada facción (solo para el respaldo de iniciales)
const COLOR = { '3352828814': '#6a4fae', '3348897103': '#2f7fb0', '2272196183': '#3c6bb8', '3272457903': '#2f9a73', '3466172522': '#7a8a2d', '3348911404': '#4f8a2d', '3464059773': '#a8452a' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const iniciales = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();

// lo que se sabe de cada retrato en esta sesión: id -> dataURL | null (no hay) | 'cargando'
const retratos = new Map();
export const retratoConocido = id => retratos.get(id);

function pintarRetrato(id) {
  const caja = typeof document !== 'undefined' && document.querySelector(`[data-retrato="${id}"]`);
  if (!caja) return;
  const url = retratos.get(id);
  caja.classList.toggle('con-imagen', !!url && url !== 'cargando');
  caja.classList.toggle('cargando', url === 'cargando');
  const img = caja.querySelector('img');
  if (url && url !== 'cargando') {
    if (img) img.src = url; else caja.insertAdjacentHTML('afterbegin', `<img alt="" src="${url}">`);
  }
  const btn = document.querySelector(`[data-a="miniatura:${id}"]`);
  if (btn) btn.hidden = !!url && url !== 'cargando' ? true : (url === 'cargando' || !conexionLenta());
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

// El cuerpo de la pantalla: { cuerpo, pie }. estado: { idx, lado } (lado: 0 = tuyo, 1 = rival)
export function pantallaFaccion(estado) {
  const F = T.facciones, lista = facciones(), id = lista[estado.idx], c = comandoPorId(id), d = F.datos[id] || {};
  const url = retratoConocido(id);
  const conImg = typeof url === 'string' && url !== 'cargando';
  const lenta = conexionLenta();
  const mb = Math.round(pesoRetratoMB(id) * 10) / 10;
  const nombre = c ? c.nombre : id;
  const puntos = lista.map((x, k) => `<button class="fac-punto${k === estado.idx ? ' ahora' : ''}" data-a="faccion:${k}" aria-label="${esc((comandoPorId(x) || {}).nombre || x)}"></button>`).join('');
  const cuerpo = `<div class="fac-escena eq${estado.lado}">
    <button class="fac-flecha" data-a="fac-ant" aria-label="${F.anterior}">‹</button>
    <article class="fac-tarjeta" data-id="${id}">
      <div class="fac-retrato${conImg ? ' con-imagen' : ''}${url === 'cargando' ? ' cargando' : ''}" data-retrato="${id}" style="--fac:${COLOR[id] || '#555'}">
        ${conImg ? `<img alt="" src="${url}">` : ''}<span class="fac-iniciales" aria-hidden="true">${esc(iniciales(nombre))}</span>
        <span class="fac-cargando">${F.cargando}</span>
      </div>
      <div class="fac-info">
        <h3 class="fac-nombre">${esc(nombre)}</h3>
        <p class="fac-desc">${esc(d.desc || '')}</p>
        <ul class="fac-datos">
          <li><span>${F.dificultadEt}</span><b class="dif-${d.dificultad || 'media'}">${F.dificultad[d.dificultad || 'media']}</b></li>
          <li><span>${F.estiloEt}</span><b>${esc(d.estilo || '')}</b></li>
          <li><span>${F.agentesEt}</span><b>${c ? T.inicio.comandoAgentes(seleccionesMax(c)) : ''}</b></li>
        </ul>
        <button class="tel-sec-btn fac-mini" data-a="miniatura:${id}"${conImg || url === 'cargando' || !lenta ? ' hidden' : ''}>${F.verMiniatura(mb)}</button>
      </div>
    </article>
    <button class="fac-flecha" data-a="fac-sig" aria-label="${F.siguiente}">›</button>
  </div><div class="fac-puntos" role="tablist">${puntos}</div>`;
  return { cuerpo, pie: `<button class="tel-principal" data-a="continuar">${estado.lado === 0 ? F.elegir : F.elegirRival}</button>` };
}
