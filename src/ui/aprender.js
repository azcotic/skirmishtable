/**
 * «Aprender a jugar»: el menú de lecciones y la memoria de las que ya hiciste (en este navegador). Aquí solo hay marcado; las acciones las
 * resuelve src/ui/inicio.js (data-a="leccion:<id>").
 */
import { T } from '../i18n/es.js';
import { LECCIONES } from '../tutorial/lecciones.js';

const CLAVE = 'skirmishtable.tutorial';
const leer = () => { try { const s = JSON.parse(localStorage.getItem(CLAVE)); return { hechas: Array.isArray(s && s.hechas) ? s.hechas : [], sabe: !!(s && s.sabe), visto: !!s }; } catch (e) { return { hechas: [], sabe: false, visto: false }; } };
const guardar = s => { try { localStorage.setItem(CLAVE, JSON.stringify({ hechas: s.hechas, sabe: s.sabe })); } catch (e) { /* ventana privada: no se recuerda */ } };

export const marcarHecha = id => { const s = leer(); if (!s.hechas.includes(id)) s.hechas.push(id); guardar(s); };
export const yaSabe = v => { const s = leer(); s.sabe = v; guardar(s); };
// La que sigue a `id` (por defecto, la última superada) entre las que faltan. Si te saltaste una, no te devuelve a ella hasta que no quede otra más adelante
export const siguienteLeccion = id => {
  const h = leer().hechas, i = LECCIONES.findIndex(l => l.id === (id || h[h.length - 1])), faltan = LECCIONES.filter(l => !h.includes(l.id));
  return faltan.find(l => LECCIONES.indexOf(l) > i) || faltan[0] || null;
};
// { pendiente: va de primero en el menú; preguntar: es la primera vez que entra; hechas, total }
export function estadoTutorial() {
  const s = leer(), base = LECCIONES.filter(l => !l.avanzada), hechas = base.filter(l => s.hechas.includes(l.id)).length;
  return { pendiente: !s.sabe && hechas < base.length, preguntar: !s.visto, hechas, total: base.length };      // las avanzadas son aparte: no lo dejan a medias
}

export function pantallaAprender() {
  const A = T.tutorial, { hechas: h } = leer(), sig = siguienteLeccion(), n = LECCIONES.filter(l => h.includes(l.id)).length;
  const fila = (l, i) => {
    const t = A.lecciones[l.id], hecha = h.includes(l.id), ahora = sig === l;
    return `<button class="ap-lec${hecha ? ' hecha' : ''}${ahora ? ' ahora' : ''}" data-a="leccion:${l.id}"><span class="ap-num" aria-hidden="true">${i + 1}</span>` +
      `<span class="ap-t"><b>${t.nombre}</b><span>${t.desc}</span></span>${hecha ? `<i class="ap-sello" role="img" aria-label="${A.superada}"></i>` : ahora ? `<em>${A.empieza}</em>` : ''}</button>`;
  };
  const bloques = [...new Set(LECCIONES.map(l => l.bloque))].map(b => `<h3 class="ap-bloque">${A.bloques[b]}</h3>` + LECCIONES.map((l, i) => l.bloque === b ? fila(l, i) : '').join(''));
  return { titulo: A.titulo, pie: '', cuerpo: `<div class="ap"><div class="ap-prog" role="img" aria-label="${A.progreso(n, LECCIONES.length)}"><i style="width:${100 * n / LECCIONES.length}%"></i><span>${A.progreso(n, LECCIONES.length)}</span></div>` +
    `${bloques.join('')}<p class="ap-nota">${A.masPronto}</p></div>` };
}
