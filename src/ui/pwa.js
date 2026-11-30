/**
 * App instalable (PWA) y pantalla completa.
 * - El service worker (public/sw.js) solo se registra en producción y solo guarda el shell de la app.
 * - "Instalar app" (en Opciones) usa beforeinstallprompt: aparece solo cuando el navegador permite instalar.
 * - "Pantalla completa" usa la Fullscreen API, si el navegador la tiene.
 * Las rutas salen de import.meta.env.BASE_URL, así que funcionan con cualquier base de Vite.
 */
import { T } from '../i18n/es.js';
import { aviso } from './dom.js';

let pendiente = null;   // el evento beforeinstallprompt guardado hasta que el jugador lo pida

export function registrarServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => { /* sin SW la app funciona igual */ });
  });
}

const enPantallaCompleta = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const yaInstalada = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;

export function wirePwa() {
  registrarServiceWorker();
  const inst = document.getElementById('instalarapp'), full = document.getElementById('pantallacompleta');
  if (inst) {
    window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); pendiente = ev; if (!yaInstalada()) inst.hidden = false; });
    window.addEventListener('appinstalled', () => { pendiente = null; inst.hidden = true; aviso(T.pwa.instalada, false, { siempre: true }); });
    inst.onclick = async () => {
      if (!pendiente) return;
      const p = pendiente; pendiente = null; inst.hidden = true;
      p.prompt();
      try { await p.userChoice; } catch (e) { /* cancelado */ }
    };
  }
  const el = document.documentElement;
  const pedir = el.requestFullscreen || el.webkitRequestFullscreen;
  if (full && pedir && !yaInstalada()) {
    full.hidden = false;
    const pintar = () => {
      const on = enPantallaCompleta();
      full.textContent = on ? T.pwa.salirPantallaCompleta : T.pwa.pantallaCompleta;
      full.setAttribute('aria-pressed', String(on));
    };
    full.onclick = () => {
      if (enPantallaCompleta()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { const r = pedir.call(el); if (r && r.catch) r.catch(() => {}); }
    };
    document.addEventListener('fullscreenchange', pintar);
    document.addEventListener('webkitfullscreenchange', pintar);
    pintar();
  }
}
