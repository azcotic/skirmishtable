/**
 * Los diálogos de la campaña: la caja por la que hablan los personajes por radio (se toca para seguir), los avisos cortos de radio, la carta
 * que roban los ANJ y la tarjeta del final. Solo pintan: cuándo sale cada cosa lo decide juego.js. Los retratos son dibujo propio.
 */
import { T } from '../i18n/es.js';
import { control } from '../ui/control.js';
import { aviso, logLine } from '../ui/dom.js';
import { esperar } from '../ui/ritmo.js';
import { sonar } from '../ui/sonido.js';

const CARA = {
  oriel: '<path d="M14 30a18 18 0 0 1 36 0v12h-6V30a12 12 0 0 0-24 0v12h-6z"/><path d="M22 28h20v14c0 8-5 12-10 12s-10-4-10-12z" opacity=".55"/><path d="M8 32h8v14H8zM48 32h8v14h-8zM50 46v6c0 3-3 5-6 5h-8v-4h8c1 0 2-1 2-2v-5z"/><path d="M26 35h4v3h-4zM34 35h4v3h-4z" fill="#0b1618"/>',
  morn: '<path d="M18 14h28l4 16-6 24H20l-6-24z" opacity=".5"/><circle cx="24" cy="30" r="9"/><circle cx="42" cy="30" r="7"/><circle cx="24" cy="30" r="4.5" fill="#0b1618"/><circle cx="42" cy="30" r="3" fill="#0b1618"/><path d="M22 44h20v3H22zM26 50h12v3H26zM44 8h4v10h-4z"/>',
  terror: '<path d="M8 12c10 2 16 8 18 18l-6-2 4 10-8-4 2 12C10 38 6 26 8 12zM56 12c-10 2-16 8-18 18l6-2-4 10 8-4-2 12c8-8 12-20 10-34z"/><path d="M32 22l8 18-8 18-8-18z"/><path d="M29 38h6l-3 12z" fill="#0b1618"/>',
};
const cara = q => `<span class="vx-cara vx-${q}"><svg viewBox="0 0 64 64" aria-hidden="true">${(CARA[q] || CARA.oriel)}</svg></span>`;
const quien = q => T.campana.personajes[q];

let cola = Promise.resolve();
// Una conversación: [[quién, texto], …]. Se cumple al terminar o al saltarla. Si hay otra abierta, espera su turno
export function decir(lineas) { cola = cola.then(() => hablar(lineas)).catch(e => console.error('Campaña:', e)); return cola; }
function hablar(lineas) {
  return new Promise(listo => {
    const D = T.campana.dialogo, caja = document.createElement('div');
    caja.id = 'voxdlg'; caja.className = 'vx'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true');
    let n = 0, desde = 0;
    const cerrar = () => { removeEventListener('keydown', tecla, true); caja.remove(); listo(); };
    const pintar = () => {
      const [q, t] = lineas[n], p = quien(q);
      desde = performance.now();
      caja.setAttribute('aria-label', p.nombre);
      caja.innerHTML = `<section class="vx-caja vx-de-${q}">${cara(q)}<div class="vx-cuerpo"><h3>${p.nombre}<small>${p.cargo}</small></h3><p aria-live="polite">${t}</p>` +
        `<div class="vx-pie"><span class="vx-puntos" aria-hidden="true">${lineas.map((_, i) => `<i class="${i === n ? 'ahora' : i < n ? 'hecho' : ''}"></i>`).join('')}</span>` +
        `${n < lineas.length - 1 ? `<button type="button" class="vx-saltar">${D.saltar}</button>` : ''}<button type="button" class="vx-seguir">${n < lineas.length - 1 ? D.seguir : D.cerrar}</button></div></div></section>`;
      logLine(`<b>${p.nombre}:</b> ${t}`);
      sonar(q === 'terror' ? 'susurro' : 'boton', { vol: 0.6 });
    };
    const seguir = () => { if (performance.now() - desde < 250) return; if (++n < lineas.length) pintar(); else cerrar(); };
    const tecla = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopImmediatePropagation(); seguir(); } else if (ev.key === 'Escape') { ev.stopImmediatePropagation(); cerrar(); } };
    caja.addEventListener('click', ev => { ev.stopPropagation(); if (ev.target.closest('.vx-saltar')) cerrar(); else seguir(); });
    addEventListener('keydown', tecla, true);
    document.body.appendChild(caja); pintar();
  });
}
// Una frase suelta por radio, que se va sola: [quién, texto]
export function voz([q, t]) {
  const p = quien(q);
  aviso(`<span class="vx-voz">${cara(q)}<span><b>${p.nombre}</b>${t}</span></span>`, false, { clase: 'vox', clave: 'vox', ms: 5200 });
  logLine(`<b>${p.nombre}:</b> ${t}`);
}
// Un número grande y lo que significa: la carta de los ANJ o el dado del escáner
export async function enseñarCarta(n, texto, peligro = false, titulo = T.campana.carta.titulo) {
  document.getElementById('cartaanj')?.remove();
  const c = document.createElement('div');
  c.id = 'cartaanj'; c.className = 'pve-carta' + (peligro ? ' peligro' : ''); c.setAttribute('role', 'status');
  c.innerHTML = `<small>${titulo}</small><b>${n}</b><span>${texto}</span>`;
  document.body.appendChild(c); sonar('ardid', { vol: 0.5 });
  if (control.jugando) await esperar(1500); else await new Promise(r => setTimeout(r, 1500));
  c.classList.add('sale'); setTimeout(() => c.remove(), 260);
}
export const finalHooks = { repetir: () => {}, campana: () => {}, menu: () => {} };
export function mostrarFinal(pve, r, faltan, datos) {
  const F = T.campana.final, e = document.createElement('div');
  document.getElementById('pvefinal')?.remove();
  e.id = 'pvefinal'; e.className = 'pve-final ' + r; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true');
  const fila = (ok, t) => `<li class="${ok ? 'si' : 'no'}">${t}</li>`;
  e.innerHTML = `<section><i class="pve-emblema" aria-hidden="true"></i><h2>${F[r]}</h2><ul>${fila(pve.salvos.length >= faltan, F.salvos(pve.salvos.length, pve.total, faltan))}${fila(datos, datos ? F.datos : F.sinDatos)}</ul>` +
    `<p>${F.tras[r]}</p><button type="button" class="pve-oro" data-f="${r === 'gana' ? 'campana' : 'repetir'}">${r === 'gana' ? F.campana : F.repetir}</button>` +
    `<div><button type="button" data-f="${r === 'gana' ? 'repetir' : 'campana'}">${r === 'gana' ? F.repetir : F.campana}</button><button type="button" data-f="menu">${F.menu}</button></div></section>`;
  e.addEventListener('click', ev => { const b = ev.target.closest('[data-f]'); if (!b) return; e.remove(); finalHooks[b.dataset.f](); });
  document.body.appendChild(e);
}
