/**
 * Dos pantallas del flujo de inicio: contra quién se juega (la primera) y la zona de aniquilación (después del rival). El mapa se elige en dos
 * pasos: la orientación (qué bordes se despliegan) y uno de los mapas que deja ver `mapaVisible` (config.js). Los dos empiezan
 * «al azar»: el sorteo se hace al continuar y no repite el último mapa jugado. La preferencia se recuerda en este navegador.
 */
import { T } from '../i18n/es.js';
import { MAPS } from '../engine/world.js';
import { mapaVisible } from '../config.js';
import { miniaturaDe } from './miniatura-mapa.js';

const CLAVE_PREF = 'skirmishtable.mapaPref', CLAVE_ULTIMO = 'skirmishtable.mapa';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// vertical: cada comando en un borde corto; horizontal: en un borde largo (así se ve con el teléfono de pie)
export const orientacionDe = m => (m.dropEdge === 'long' ? 'horizontal' : 'vertical');
export const nombreMapa = k => { const m = MAPS[k]; const z = m && /^(Volkus|Armageddon) (20\d\d)$/.exec(m.group || ''); return !m ? k : z ? T.modoMapa.nombre(m.short, z[2], z[1]) : m.name; };
// lo que todavía no se puede hacer en esa zona, por su grupo
export const avisoMapa = grupo => /^Armageddon/.test(grupo || '') ? T.modoMapa.avisoBunker : null;
// los mapas que se ofrecen con esa orientación: [[clave, mapa], ...]
export const mapasOfrecidos = (orientacion = 'azar') => Object.entries(MAPS)
  .filter(([k, m]) => m && !/^imp/.test(k) && mapaVisible(k, m) && (orientacion === 'azar' || orientacionDe(m) === orientacion));

// La preferencia { orientacion, mapa }, siempre válida: lo que ya no se ofrece vuelve a «al azar»
export function prefValida(p) {
  const orientacion = p && ['vertical', 'horizontal'].includes(p.orientacion) ? p.orientacion : 'azar';
  return { orientacion, mapa: p && mapasOfrecidos(orientacion).some(([k]) => k === p.mapa) ? p.mapa : 'azar' };
}
export function prefRecordada() {
  try { return prefValida(JSON.parse(localStorage.getItem(CLAVE_PREF))); } catch (e) { return prefValida(null); }
}
export function recordarPref(p) { try { localStorage.setItem(CLAVE_PREF, JSON.stringify(p)); } catch (e) { /* ventana privada */ } }
// El último sorteado, para que no salga dos veces seguidas
export function recordarMapa(k) { try { localStorage.setItem(CLAVE_ULTIMO, k); } catch (e) { /* ventana privada */ } }
// El mapa de la partida según la preferencia. recordar: false = todavía no se sabe si se va a jugar
export function sortearMapa(p, recordar = true) {
  const pref = prefValida(p);
  let k = pref.mapa;
  if (k === 'azar') {
    let ultimo = null; try { ultimo = localStorage.getItem(CLAVE_ULTIMO); } catch (e) { /* sin almacenamiento */ }
    const todos = mapasOfrecidos(pref.orientacion).map(([x]) => x), otros = todos.filter(x => x !== ultimo), de = otros.length ? otros : todos;
    k = de[Math.floor(Math.random() * de.length)];
  }
  if (recordar) recordarMapa(k);
  return k;
}
// «Mapa al azar», «Mapa al azar, vertical» o «Volkus 4»
export const textoPref = p => { const q = prefValida(p); return q.mapa !== 'azar' ? nombreMapa(q.mapa) : T.modoMapa.azarDetalle(q.orientacion === 'azar' ? '' : T.modoMapa[q.orientacion]); };

// Dibujo de cada orientación: la mesa de pie, tu zona en verde y la del rival en rojo
const mesita = o => {
  const z = o === 'vertical' ? ['<rect x="2" y="29" width="22" height="7" class="a"/>', '<rect x="2" y="2" width="22" height="7" class="e"/>']
    : ['<rect x="2" y="2" width="5" height="34" class="a"/>', '<rect x="19" y="2" width="5" height="34" class="e"/>'];
  return `<svg class="or-mesa" viewBox="0 0 26 38" aria-hidden="true"><rect x="1" y="1" width="24" height="36" class="m"/>${o === 'azar' ? '<text x="13" y="27">?</text>' : z.join('')}</svg>`;
};

const MODOS = [['ia', 'contraIA', 'contraIADesc'], ['solo', 'solo', 'soloDesc'], ['linea', 'linea', 'lineaDesc']];

// Contra quién: tocar una opción ya pasa a elegir comando. estado: { modo }
export function pantallaModo(estado) {
  const I = T.inicio, M = T.modoMapa;
  const modos = MODOS.map(([id, t, d]) =>
    `<button class="tel-card tel-modo${estado.modo === id ? ' activa' : ''}" data-a="modo:${id}" aria-pressed="${estado.modo === id}"><b>${I[t]}</b><span>${I[d]}</span></button>`).join('');
  return { cuerpo: `<div class="tel-uno" role="group" aria-label="${M.modoTitulo}">${modos}</div>`, pie: '' };
}
// La zona de aniquilación: { cuerpo, pie }. estado: { pref: { orientacion, mapa } }
export function pantallaMapa(estado) {
  const M = T.modoMapa;
  const p = prefValida(estado.pref);
  const orientaciones = ['azar', 'vertical', 'horizontal'].map(o =>
    `<button class="or-op${p.orientacion === o ? ' activa' : ''}" data-a="orient:${o}" aria-pressed="${p.orientacion === o}">${mesita(o)}<b>${o === 'azar' ? M.azar : M[o]}</b></button>`).join('');
  const azar = `<button class="mp-op mp-azar${p.mapa === 'azar' ? ' activa' : ''}" data-a="mapa:azar" aria-pressed="${p.mapa === 'azar'}"><span class="mp-dado" aria-hidden="true">?</span><b>${M.azarMapa}</b></button>`;
  const grupos = new Map();   // edición -> sus mapas
  for (const [k, m] of mapasOfrecidos(p.orientacion)) {
    const g = m.group || T.partida.importados;
    grupos.set(g, (grupos.get(g) || '') +
      `<button class="mp-op${p.mapa === k ? ' activa' : ''}" data-a="mapa:${esc(k)}" aria-pressed="${p.mapa === k}" aria-label="${esc(nombreMapa(k))}, ${M[orientacionDe(m)]}">${miniaturaDe(k, m)}<b>${esc(m.short || m.name)}</b></button>`);
  }
  const mapas = [...grupos].sort(([x], [y]) => y.slice(-4).localeCompare(x.slice(-4)) || x.localeCompare(y)).map(([g, b]) => `<h4 class="mp-grupo">${esc(g)}</h4>${avisoMapa(g) ? `<p class="tel-nota mp-aviso">${avisoMapa(g)}</p>` : ''}<div class="mp-rejilla">${b}</div>`).join('');
  return {
    cuerpo: `<div class="tel-dos"><section class="tel-zona" aria-label="${M.orientacion}"><h3 class="tel-sec">${M.orientacion}</h3><div class="or-fila" role="group" aria-label="${M.orientacion}">${orientaciones}</div><p class="tel-nota or-nota">${M.orientacionDesc[p.orientacion]}</p></section>` +
      `<section class="tel-zona" aria-label="${M.mapas}"><h3 class="tel-sec">${M.mapas}</h3><div role="group" aria-label="${M.mapaTitulo}">${azar}${mapas}</div><p class="tel-nota">${/^Armageddon/.test((MAPS[p.mapa] || {}).group || '') ? M.pesoArmageddon : M.pesoNota}</p></section></div>`,
    pie: `<button class="tel-principal" data-a="continuar">${M.continuar}</button>`,
  };
}
