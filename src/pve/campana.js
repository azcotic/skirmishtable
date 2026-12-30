/**
 * La pantalla de la campaña del Red Terror (menú de misiones) y lo que recuerda este navegador: qué misiones jugaste y cómo quedaron.
 * Solo marcado y memoria: las acciones (data-a="mision:<n>") las resuelve src/ui/inicio.js.
 */
import { T } from '../i18n/es.js';
import { MISIONES_PVE } from './datos.js';

const CLAVE = 'skirmishtable.campana.terror';
const leer = () => { try { const s = JSON.parse(localStorage.getItem(CLAVE)); return s && typeof s === 'object' && s.misiones ? s : { misiones: {} }; } catch (e) { return { misiones: {} }; } };
export function apuntarMision(n, gana) {
  const s = leer(), m = s.misiones[n] || { jugadas: 0, ganadas: 0 };
  m.jugadas++; if (gana) m.ganadas++;
  s.misiones[n] = m;
  try { localStorage.setItem(CLAVE, JSON.stringify(s)); } catch (e) { /* ventana privada: no se recuerda */ }
}
export function pantallaCampana() {
  const C = T.campana, s = leer();
  const fila = ({ n }) => {
    const m = C.misiones[n], q = s.misiones[n];
    return `<li><button class="ca-mis" data-a="mision:${n}"><span class="ca-num">${n}</span><span class="ca-t"><b>${m.nombre}</b><span>${m.desc}</span>${q ? `<small${q.ganadas ? ' class="si"' : ''}>${C.marca(q.ganadas, q.jugadas)}</small>` : ''}</span><em>${C.jugar}</em></button></li>`;
  };
  return { titulo: C.titulo, pie: '', cuerpo: `<div class="ca"><section class="ca-cab"><i aria-hidden="true"></i><p>${C.lema}</p></section><ol class="ca-lista">${MISIONES_PVE.filter(m => m.lista).map(fila).join('')}<li class="ca-mis pronto"><span class="ca-num">…</span><span class="ca-t"><b>${C.sinNombre}</b></span><em>${C.pronto}</em></li></ol><p class="ca-nota">${C.nota}</p></div>` };
}
