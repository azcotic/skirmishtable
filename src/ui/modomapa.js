/**
 * Pantalla "Modo de juego + zona de aniquilación" del flujo de inicio para teléfono (docs/SELECCION-EQUIPO.md §2):
 * a la izquierda (horizontal) o arriba (vertical) el modo; a la derecha o abajo el mapa, que ya viene escogido
 * (el último usado, y la primera vez Volkus 1) y se cambia tocando otra tarjeta. Solo se ofrecen los mapas que
 * deja ver `mapaVisible` (config.js: SOLO_UN_MAPA / MAPA_UNICO). El mapa se recuerda en localStorage.
 */
import { T } from '../i18n/es.js';
import { MAPS } from '../engine/world.js';
import { MAPA_UNICO, mapaVisible } from '../config.js';

export const CLAVE_MAPA = 'skirmishtable.mapa';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// los mapas que se ofrecen: [[clave, mapa], ...]
export const mapasOfrecidos = () => Object.entries(MAPS).filter(([k, m]) => m && !/^imp/.test(k) && mapaVisible(k, m));

// El mapa marcado de entrada: el último usado (si todavía se ofrece) o, la primera vez, Volkus 1
export function mapaRecordado() {
  const of = mapasOfrecidos();
  try {
    const k = localStorage.getItem(CLAVE_MAPA);
    if (k && of.some(([x]) => x === k)) return k;
  } catch (e) { /* sin almacenamiento: se usa el de siempre */ }
  return of.some(([k]) => k === MAPA_UNICO) ? MAPA_UNICO : (of[0] || [])[0] || null;
}
export function recordarMapa(k) { try { localStorage.setItem(CLAVE_MAPA, k); } catch (e) { /* ventana privada */ } }

// Cuánto se descarga (MB, ver docs/SELECCION-EQUIPO.md §1): Volkus ≈59, Gallowdark ≈17
export const pesoMapaMB = m => /gallow/i.test((m && m.group) || '') ? 17 : 59;

// Vista cenital esquemática: tablero, zonas de descenso, terreno (si el mapa lo trae como rectángulos) y objetivos
function cenital(m) {
  const w = m.w || 30, h = m.h || 22, d = m.dropDepth || 6, largo = m.dropEdge === 'long';
  const num = n => Number.isFinite(n);
  const rects = (m.terrain || []).filter(t => t && num(t.x) && num(t.y) && num(t.w) && num(t.h))
    .map(t => `<rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" class="mm-terreno"/>`).join('');
  const objs = (m.objectives || []).filter(o => num(o.x) && num(o.y)).map(o => `<circle cx="${o.x}" cy="${o.y}" r="0.9" class="mm-obj"/>`).join('');
  const z = largo
    ? `<rect x="0" y="0" width="${w}" height="${d}" class="mm-zona a"/><rect x="0" y="${h - d}" width="${w}" height="${d}" class="mm-zona e"/>`
    : `<rect x="0" y="0" width="${d}" height="${h}" class="mm-zona a"/><rect x="${w - d}" y="0" width="${d}" height="${h}" class="mm-zona e"/>`;
  return `<svg class="mm-cenital" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect width="${w}" height="${h}" class="mm-mesa"/>${z}${rects}${objs}</svg>`;
}

const MODOS = [['ia', 'contraIA', 'contraIADesc'], ['solo', 'solo', 'soloDesc'], ['linea', 'linea', 'lineaDesc']];

// El cuerpo de la pantalla: { cuerpo, pie }. estado: { modo, mapa }
export function pantallaModoMapa(estado) {
  const I = T.inicio, M = T.modoMapa;
  const modos = MODOS.map(([id, t, d]) =>
    `<button class="tel-card tel-modo${estado.modo === id ? ' activa' : ''}" data-a="modo:${id}" aria-pressed="${estado.modo === id}"><b>${I[t]}</b><span>${I[d]}</span></button>`).join('') +
    `<button class="tel-card tel-modo" disabled><b>${I.aprender}</b><span>${I.aprenderDesc}</span><i class="tel-pronto">${M.pronto}</i></button>`;
  const mapas = mapasOfrecidos().map(([k, m]) =>
    `<button class="tel-card tel-mapa${estado.mapa === k ? ' activa' : ''}" data-a="mapa:${esc(k)}" aria-pressed="${estado.mapa === k}">${cenital(m)}` +
    `<span class="tel-mapa-t"><b>${esc(m.name || k)}</b><small>${M.peso(pesoMapaMB(m))}</small></span></button>`).join('');
  return {
    cuerpo: `<div class="tel-dos"><section class="tel-zona" aria-label="${M.modoTitulo}"><h3 class="tel-sec">${M.modoTitulo}</h3>${modos}</section>` +
      `<section class="tel-zona" aria-label="${M.mapaTitulo}"><h3 class="tel-sec">${M.mapaTitulo}</h3>${mapas}<p class="tel-nota">${M.pesoNota}</p></section></div>`,
    pie: `<button class="tel-principal" data-a="continuar">${M.continuar}</button>`,
  };
}
