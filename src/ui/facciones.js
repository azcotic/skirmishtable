/**
 * Elegir comando: una lista de estandartes, uno por comando, con su color, su emblema y su figura. Tocar uno lo abre ahí mismo, con la
 * descripción, sus reglas y el botón de elegir; arriba, pestañas por forma de jugar. La figura es una foto enlazada (battlekit.js, fotoDe);
 * si no hay o no carga, sale de `retratoDeFaccion`
 * (src/view3d/retratos.js: baja UN solo modelo y lo guarda como imagen en la caché del navegador); mientras no está, el emblema del
 * comando, que no hay que esperar. Los textos (con nuestras palabras) están en T.facciones.
 */
import { T } from '../i18n/es.js';
import { TTS_TEAMS } from '../data/tts-teams.js';
import { comandoPorId, seleccionesMax } from '../data/teams/index.js';
import { fotoDe, logoDe } from '../data/battlekit.js';
import logoSL from '../assets/ui/logo-sl.webp';
import logoCG from '../assets/ui/logo-cg.webp';
import logoEL from '../assets/ui/logo-el.webp';
import logoLC from '../assets/ui/logo-lc.webp';
import logoNZ from '../assets/ui/logo-nz.webp';
import logoXV from '../assets/ui/logo-xv.webp';
import logoEX from '../assets/ui/logo-ex.webp';
import logoDE from '../assets/ui/logo-de.webp';
import fotoDE from '../assets/ui/foto-de.webp';
import logoSK from '../assets/ui/logo-sk.webp';
import fotoSK from '../assets/ui/foto-sk.webp';
import fotoSL from '../assets/ui/foto-sl.webp';
import fotoCG from '../assets/ui/foto-cg.webp';
import { conexionLenta, modeloInsignia, retratoDeFaccion, retratoDeFaccionEnCache } from '../view3d/retratos.js';

// Los comandos que se ofrecen (ids del catálogo de Steam), en este orden
export const FACCIONES = ['3352828814', '3348897103', '2272196183', '3272457903', '3466172522', '3348911404', '3464059773', '2591533422', '3604255424', '3592724257', '3356062570', '3352896702', '3499872484', 'legion.condenados', 'pena.noblez', 'xv26.sigilo', '3466150755', 'bandaestirpe.acechante', 'exoditas.dragoneros', 'sucesores.recuperadores', 'delirio.caballeros', 'skaven.marea'];
export const facciones = () => FACCIONES.filter(id => comandoPorId(id) && TTS_TEAMS.some(t => t.id === id));
// MB aproximados de bajar el modelo del retrato (medidos en docs/SELECCION-EQUIPO.md §1 y §3)
const PESO_MB = { '3352828814': 3.3, '3348897103': 3.5, '2272196183': 2.4, '3272457903': 2.1, '3466172522': 4.5, '3348911404': 1.6, '3464059773': 3.0, '2591533422': 1.5, '3604255424': 2.5, '3592724257': 2.0, '3356062570': 3.0, '3352896702': 3.0, '3499872484': 3.0, 'skaven.marea': 1.8 };
export const pesoRetratoMB = id => PESO_MB[id] || 3;
// el color de cada facción (solo para el respaldo de iniciales)
const COLOR = { '3352828814': '#6a4fae', '3348897103': '#2f7fb0', '2272196183': '#3c6bb8', '3272457903': '#2f9a73', '3466172522': '#7a8a2d', '3348911404': '#4f8a2d', '3464059773': '#a8452a', '2591533422': '#8a96a3', '3604255424': '#5f8fb5', '3592724257': '#2f9a4a', '3356062570': '#c9822f', '3352896702': '#5b4b9a', '3499872484': '#8a2560', 'legion.condenados': '#b5441a', 'pena.noblez': '#7d6b1f', 'xv26.sigilo': '#3f7f86', '3466150755': '#b0722c', 'bandaestirpe.acechante': '#54762a', 'exoditas.dragoneros': '#1f7a68', 'sucesores.recuperadores': '#a8551f', 'delirio.caballeros': '#7d1f33', 'skaven.marea': '#5f8f2a' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const iniciales = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();

// lo que se sabe de cada retrato en esta sesión: id -> dataURL | null (no hay) | 'cargando'
const retratos = new Map();
export const retratoConocido = id => retratos.get(id);
// la foto enlazada pesa 30 veces menos que el modelo; la que falla no se vuelve a pedir en esta visita
const sinFoto = new Set(), FOTO_PROPIA = { '3272457903': fotoSL, '2591533422': fotoCG, 'delirio.caballeros': fotoDE, 'skaven.marea': fotoSK };      // hechas por el usuario
const fotoUtil = id => sinFoto.has(id) ? null : FOTO_PROPIA[id] || fotoDe(id);
const bajarFoto = url => new Promise(ok => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.onload = () => ok(true); im.onerror = () => ok(false); im.src = url; });

function pintarRetrato(id) {
  if (typeof document === 'undefined') return;
  const url = retratos.get(id), hay = !!url && url !== 'cargando';
  for (const caja of document.querySelectorAll(`[data-retrato="${id}"]`)) {
    caja.classList.toggle('con-imagen', hay);
    caja.classList.toggle('cargando', url === 'cargando');
    caja.classList.toggle('foto', hay && url === fotoUtil(id));
    const img = caja.querySelector('img');
    if (hay && img) img.src = url;
  }
  const btn = document.querySelector(`[data-a="miniatura:${id}"]`);
  if (btn) btn.hidden = hay ? true : (url === 'cargando' || !conexionLenta());
}

// Pide el retrato de `id` (primero la caché; si no, baja el modelo salvo ahorro de datos). Pinta al llegar.
export async function cargarRetrato(id, { forzar = false } = {}) {
  const foto = retratos.get(id) === undefined && fotoUtil(id);
  if (foto) {
    retratos.set(id, 'cargando'); pintarRetrato(id);
    if (await bajarFoto(foto)) { retratos.set(id, foto); pintarRetrato(id); return foto; }
    sinFoto.add(id); retratos.delete(id);
  }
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
let espera = 0;
// Precarga las vecinas cuando el jugador se detiene en un comando, no de paso (solo con buena conexión: cargarRetrato no baja nada con ahorro de datos)
export function precargarVecinas(lista, idx) {
  if (conexionLenta()) return;
  const vecinas = [lista[(idx + 1) % lista.length], lista[(idx - 1 + lista.length) % lista.length]].filter((x, k, a) => x && a.indexOf(x) === k);
  const pedir = () => { for (const id of vecinas) if (retratos.get(id) === undefined) cargarRetrato(id); };
  clearTimeout(espera);
  espera = setTimeout(() => typeof requestIdleCallback === 'function' ? requestIdleCallback(pedir, { timeout: 4000 }) : pedir(), 2500);
}

// Clave del emblema de cada equipo (clase .emb-XX). Lo que se ve es su logo (ponerLogo)
const EMBLEMA = { '2591533422': 'cg', '3352828814': 'gn', '3348897103': 'ad', '2272196183': 'am', '3272457903': 'sl', '3466172522': 'mp', '3348911404': 'ok', '3464059773': 'fg', '3604255424': 'el', '3592724257': 'cc', '3356062570': 'av', '3352896702': 'md', '3499872484': 'mx', 'legion.condenados': 'lc', 'pena.noblez': 'nz', 'xv26.sigilo': 'xv', '3466150755': 'ra', 'bandaestirpe.acechante': 'ba', 'exoditas.dragoneros': 'ex', 'sucesores.recuperadores': 're', 'delirio.caballeros': 'de', 'skaven.marea': 'sk' };
export const emblemaDe = id => { const e = EMBLEMA[id] || null; if (e) ponerLogo(id, e); return e; };
// La primera vez que se pide un emblema baja su logo y escribe la regla que lo pinta en todas las pantallas. Son siluetas negras: se aclaran
const puestos = new Set();
function ponerLogo(id, e) {
  if (puestos.has(e) || typeof document === 'undefined' || typeof Image === 'undefined') return;
  puestos.add(e);
  const u = logoEquipo(id), im = u && new Image();
  if (!im) return;
  im.referrerPolicy = 'no-referrer';
  im.onload = () => {
    const s = document.createElement('style'), c = `.emb-${e}`;
    s.textContent = `${c}{background-image:none!important}:where(${c}){position:relative}${c}::before{content:"";position:absolute;inset:7%;background:url("${u}") center/contain no-repeat;`
      + 'filter:invert(1) sepia(.2);image-rendering:auto;pointer-events:none}';
    document.head.append(s);
  };
  im.onerror = () => { puestos.delete(e); setTimeout(() => ponerLogo(id, e), 30000); };      // sin conexión: se reintenta más tarde
  im.src = u;
}
// Cómo juega cada comando, para las pestañas
const TIPO = { '3352828814': ['sigilo'], '3348897103': ['disparo', 'aguante'], '2272196183': ['combate', 'disparo'], '3272457903': ['combate'], '3466172522': ['aguante'], '3348911404': ['combate', 'sigilo'], '3464059773': ['combate'],
  '2591533422': ['disparo', 'aguante'], '3604255424': ['sigilo'], '3592724257': ['disparo', 'aguante'], '3356062570': ['disparo'], '3352896702': ['sigilo'], '3499872484': ['combate', 'sigilo'], 'legion.condenados': ['disparo', 'aguante'], 'pena.noblez': ['combate', 'aguante'], 'xv26.sigilo': ['disparo', 'sigilo'], '3466150755': ['disparo'], 'bandaestirpe.acechante': ['disparo', 'sigilo'], 'exoditas.dragoneros': ['combate', 'disparo'], 'sucesores.recuperadores': ['disparo', 'aguante'], 'delirio.caballeros': ['combate', 'aguante'], 'skaven.marea': ['combate', 'sigilo'] };
// Comandos caseros: no son equipos oficiales de Kill Team 2024. Tienen su propia pestaña, además de la de su forma de jugar
const CASEROS = ['3272457903', '2591533422', 'skaven.marea', 'delirio.caballeros'];
export const FILTROS = ['todos', 'combate', 'disparo', 'sigilo', 'aguante', 'caseros'];
let filtro = 'todos';
const pasaFiltro = id => filtro === 'todos' || (filtro === 'caseros' ? CASEROS.includes(id) : (TIPO[id] || []).includes(filtro));
const DIBUJO = {      // siluetas propias, 24 × 24
  todos: 'M12 2c5.5 0 9 3.6 9 8.4 0 2.700-1.200 4.600-3 5.800V20l-2 2h-2v-2.500h-1.200V22h-1.600v-2.500H10V22H8l-2-2v-3.800c-1.800-1.200-3-3.100-3-5.800C3 5.600 6.500 2 12 2zM8.200 9A2.300 2.300 0 1 0 8.200 13.600 2.300 2.300 0 1 0 8.200 9zM15.800 9a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 1 0 0-4.600zM12 13.500 10.700 16.500h2.600z',
  combate: 'M3 2l3.500.500L17 13l2-2 1.500 1.500-2.800 2.800L22 19.600 19.600 22l-4.300-4.300-2.800 2.800L11 19l2-2L2.500 6.500zM21 2l-.500 4.500-6 6-2.500-2.500 5.500-7.500zM9 13l2.300 2.300L8.800 17.800l1.200 1.200-1.500 1.500-2.300-2.300L4.400 22 2 19.600l3.800-1.800-2.300-2.300L5 14l1.200 1.200z',
  disparo: 'M11 1h2v3.100A8 8 0 0 1 19.900 11H23v2h-3.100A8 8 0 0 1 13 19.900V23h-2v-3.100A8 8 0 0 1 4.100 13H1v-2h3.100A8 8 0 0 1 11 4.100zM12 6.500A5.500 5.500 0 1 0 12 17.500 5.500 5.500 0 1 0 12 6.500zM12 9.700a2.300 2.300 0 1 1 0 4.600 2.300 2.300 0 1 1 0-4.600z',
  sigilo: 'M12 1c4 1.600 7 5.600 7 10.500L22 23H2l3-11.500C5 6.600 8 2.600 12 1zM12 6c-2.600 1.300-4 3.600-4 6.500 0 2.400 1.600 4.500 4 5.500 2.400-1 4-3.100 4-5.500C16 9.600 14.600 7.300 12 6zM9.300 11.500l2.200 1.200-.300 1.300-1.900-.900zM14.700 11.500v1.600l-1.900.900-.300-1.300z',
  caseros: 'M3 17.500 13.500 7l3.500 3.500L6.500 21H3zM14.800 5.700l2.200-2.200a1.500 1.500 0 0 1 2.100 0l1.400 1.400a1.500 1.500 0 0 1 0 2.100l-2.200 2.200zM12 19h9v2h-9z',
  aguante: 'M12 1l9 3v7.500c0 5.500-3.600 9.500-9 11.500-5.400-2-9-6-9-11.500V4zM10.700 6v4H7v2.600h3.700V18h2.600v-5.400H17V10h-3.700V6z',
};
// El emblema de cada comando: el oficial (battlekit) o, si no tiene, uno propio con el mismo trazo. Si el oficial no carga, el de pixel art
const LOGO_PROPIO = { '3272457903': logoSL, '2591533422': logoCG, '3604255424': logoEL, 'legion.condenados': logoLC, 'pena.noblez': logoNZ, 'xv26.sigilo': logoXV, 'exoditas.dragoneros': logoEX, 'delirio.caballeros': logoDE, 'skaven.marea': logoSK };
export const logoEquipo = id => logoDe(id) || LOGO_PROPIO[id] || null;
const logo = id => { const u = logoEquipo(id), e = emblemaDe(id); return u ? `<img alt="" src="${u}"${e ? ` onerror="this.parentNode.classList.add('emb-${e}');this.remove()"` : ' onerror="this.remove()"'}>` : ''; };

function estandarte(id, k, abierto, estado) {
  const F = T.facciones, c = comandoPorId(id), d = F.datos[id] || {}, nombre = c ? c.nombre : id;
  const url = retratoConocido(id), hay = typeof url === 'string' && url !== 'cargando';
  return `<article class="est${abierto ? ' abierto' : ''}" data-k="${k}" data-id="${id}" style="--fac:${COLOR[id] || '#555'}"${pasaFiltro(id) ? '' : ' hidden'}>
    <span class="est-emb" aria-hidden="true">${logo(id)}</span>
    <span class="est-fig${hay ? ' con-imagen' : ''}${hay && url === fotoUtil(id) ? ' foto' : ''}${url === 'cargando' ? ' cargando' : ''}" data-retrato="${id}" aria-hidden="true"><img alt=""${hay ? ` src="${url}"` : ''}>
      <span class="est-previa">${logo(id)}</span></span>
    <button class="est-tapa" data-a="faccion:${k}" aria-expanded="${abierto}"><b>${esc(nombre)}</b><small>${esc(d.estilo || '')} · ${F.agentes(c ? seleccionesMax(c) : 0).replace(' ', '\u00a0')}</small></button>
    <div class="est-mas"><p>${esc(d.desc || '')}</p><p class="est-dif dif-${d.dificultad || 'media'}">${F.dificultadEt}: <b>${F.dificultad[d.dificultad || 'media']}</b> · ${F.agentes(c ? seleccionesMax(c) : 0).replace(' ', '\u00a0')}</p>
      <button class="est-mini" data-a="miniatura:${id}"${hay || url === 'cargando' || !conexionLenta() ? ' hidden' : ''}>${F.verMiniatura(Math.round(pesoRetratoMB(id) * 10) / 10)}</button>
      <div class="est-acc"><button class="pant-secundario" data-a="fac-reglas">${F.reglas}</button><button class="tel-principal" data-a="continuar">${estado.lado === 0 ? F.elegirCorto : F.elegirRivalCorto}</button></div></div>
  </article>`;
}

// El cuerpo de la pantalla: { cuerpo, pie }. estado: { idx, lado } (lado: 0 = tuyo, 1 = rival)
export function pantallaFaccion(estado) {
  const F = T.facciones, lista = facciones();
  const pestana = f => `<button role="tab" data-a="fac-filtro:${f}" aria-selected="${f === filtro}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${DIBUJO[f]}"/></svg><span>${F.filtros[f]}</span></button>`;
  return { cuerpo: `<div class="ests eq${estado.lado}"><div class="est-tabs" role="tablist" aria-label="${F.filtrosEt}">${FILTROS.map(pestana).join('')}</div>
    <div class="est-lista">${lista.map((id, k) => estandarte(id, k, k === estado.idx, estado)).join('')}</div></div>`, pie: '' };
}

const suave = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
// Abre el estandarte k sin rehacer la pantalla (las figuras no parpadean) y lo deja entero a la vista
export function abrirEstandarte(raiz, k, { mover = true } = {}) {
  let este = null;
  for (const e of raiz.querySelectorAll('.est')) {
    const si = +e.dataset.k === k;
    e.classList.toggle('abierto', si); e.querySelector('.est-tapa').setAttribute('aria-expanded', si);
    if (si) este = e;
  }
  const lista = raiz.querySelector('.est-lista');
  if (!este || !lista) return;
  const a = este.offsetTop - lista.offsetTop, b = a + este.offsetHeight;
  const alto = lista.clientHeight, top = a < lista.scrollTop + 8 || b - a > alto - 16 ? a - 8 : b > lista.scrollTop + alto - 8 ? b - alto + 8 : null;
  if (top !== null) lista.scrollTo({ top: Math.max(0, top), behavior: mover ? suave() : 'auto' });
  // los estandartes que aún no se pintaron miden lo estimado: al llegar se comprueba que el abierto quedó entero
  if (mover) setTimeout(() => { if (!este.classList.contains('abierto') || !este.isConnected) return; const r = este.getBoundingClientRect(), l = lista.getBoundingClientRect(); if (r.bottom > l.bottom - 4 && r.height < l.height) lista.scrollBy({ top: r.bottom - l.bottom + 10, behavior: suave() }); }, 450);
}
// Cambia la pestaña. Devuelve el comando que queda abierto: el mismo si sigue a la vista o el primero de la pestaña
export function filtrar(raiz, f, idx) {
  if (!FILTROS.includes(f)) return idx;
  filtro = f;
  for (const b of raiz.querySelectorAll('.est-tabs button')) b.setAttribute('aria-selected', b.dataset.a === 'fac-filtro:' + f);
  for (const e of raiz.querySelectorAll('.est')) e.hidden = !pasaFiltro(e.dataset.id);
  const lista = facciones();
  return pasaFiltro(lista[idx]) ? idx : lista.findIndex(pasaFiltro);
}
export const verTodos = () => { filtro = 'todos'; };
// Las figuras que este navegador ya guardó, sin bajar nada
export async function figurasGuardadas() {
  for (const id of facciones()) {
    if (retratos.get(id) !== undefined) continue;
    if (fotoUtil(id)) { if (!conexionLenta()) await cargarRetrato(id); continue; }      // las fotos, una tras otra: son ligeras
    if (!modeloInsignia(id)) continue;
    const u = await retratoDeFaccionEnCache(id).catch(() => null);
    if (u && retratos.get(id) === undefined) { retratos.set(id, u); pintarRetrato(id); }
  }
  // las dos o tres que no tienen foto se generan de fondo, de una en una (con ahorro de datos, solo al pedirlas)
  for (const id of facciones()) if (!conexionLenta() && retratos.get(id) === undefined && document.querySelector('.ests')) await cargarRetrato(id);
}
