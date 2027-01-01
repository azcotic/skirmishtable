/**
 * «Ahora»: la franja que dice qué toca hacer en la campaña, entre la placa del agente y el mapa. Se calcula con lo que hay en la mesa cada vez que se
 * pinta; tocarla abre la hoja de la misión. Aquí se decide el paso; los textos, en T.campana.guia.
 */
import { T } from '../i18n/es.js';
import { OPS } from '../engine/world.js';
import { enDespliegue } from '../engine/deploy.js';
import { state } from '../state.js';
import { control } from '../ui/control.js';
import { AGUANTAR, VENTAJA, DANO_BOMBAS } from './datos.js';
import * as A from './anj.js';

// El paso: [texto, urgente]
export function pasoActual(pve, tp, motivo) {
  const G = T.campana.guia, M = G[pve.mision], t = A.terror(), sel = state.sel && state.sel.team === 0 && state.sel.alive ? state.sel : null;
  if (enDespliegue(OPS)) return [M.despliega];
  if (pve.mision === 3) {
    const lleva = OPS.find(o => o.alive && o.team === 0 && pve.escaneos.includes(o.id)), fuera = pve.salvos.some(id => pve.escaneos.includes(id)), f = Math.max(0, A.hacenFalta(pve) - pve.salvos.length);
    if (fuera) return [M.salgan(f)];
    if (lleva) return sel && A.juntoASalida(sel) ? [M.escapa, true] : [M.saca(lleva.name, Math.max(0, f - 1))];
    if (!t || t.bajoTierra) return [M.avanza];
    return sel && !motivo(sel) ? [M.escanea, true] : [M.acerca];
  }
  if (pve.mision === 4) {
    const g = pve.guaridas.length, c = A.guaridasTuyas(pve);
    if (g < 3) {
      const tn = sel && A.tunelDe(sel);
      if (tn && !pve.buscados[tn.id]) { const no = motivo(sel); return no ? [no] : [M.busca, true]; }
      return [M.ve(3 - g)];
    }
    if (c < 2) return [M.controla(c), true];
    return tp < 4 ? [M.aguanta(tp)] : [M.ultimo, true];
  }
  if (pve.mision === 7) {
    if (pve.falta) return [M.baja];
    if (t && t.bajoTierra) return [M.espera(pve.restan)];
    return t && t.acecho ? [M.huye(pve.restan), true] : [M.derriba(pve.restan), pve.restan <= 10];
  }
  if (pve.mision === 8) {
    const b = pve.baliza, cerca = b && sel && Math.hypot(sel.x - b.x, sel.y - b.y) <= 7;
    if (b) return [M.cae(b.faltan, cerca && sel.name), b.faltan <= 1 || cerca];
    if (t && t.bajoTierra && pve.madriguera) return [M.espera];
    return sel && !motivo(sel) ? [M.pon(DANO_BOMBAS - pve.golpes), true] : [M.acerca(DANO_BOMBAS - pve.golpes)];
  }
  if (pve.mision === 1) { const f = Math.max(0, A.hacenFalta(pve) - pve.salvos.length); return sel && A.juntoASalida(sel) ? [M.escapa, true] : pve.oleada ? [M.corre(f), true] : [M.cruza(f)]; }
  if (pve.mision === 2) {
    const n = A.porSellar(pve).length, tn = sel && A.tunelDe(sel);
    if (tp < 2) return [M.acerca(n)];
    if (tn && !pve.volados[tn.id]) { const no = motivo(sel); return no ? [no] : [M.vuela, true]; }
    return [M.ve(n)];
  }
  if (pve.mision === 6) {
    const c = A.reagrupados(), n = A.tuyos().length, m = A.cuartos().sort((a, b) => b.mios - a.mios || b.ventaja - a.ventaja)[0];
    if (c) return tp >= 4 ? [M.ultimo(c.i + 1), true] : [M.aguanta(c.i + 1, tp)];
    if (m.mios === n) return [m.terror ? M.echalo(m.i + 1) : M.limpia(m.i + 1, VENTAJA - m.ventaja), true];
    return [M.junta(m.i + 1, n - m.mios)];
  }
  if (pve.mision === 9) return pve.aguanto ? [M.sigue(tp)] : t && t.acecho && !t.bajoTierra ? [M.huye(tp), true] : [M.aguanta(tp), tp >= AGUANTAR];
  if (pve.falta) return [M.revisa(3 - pve.revisadas.length)];
  if (pve.fichas >= A.FICHAS_FIN) return [M.remata, true];
  if (t && t.bajoTierra) return [M.espera(pve.fichas)];
  return t && t.acecho ? [M.huye, true] : [M.derriba(pve.fichas)];
}
let antes = '';
export function pintarGuia(pve, tp, motivo, abrir) {
  let e = document.getElementById('pveguia');
  if (e) e.classList.toggle('espera', control.jugando);
  if (e && !e.hidden && control.jugando && pve && !pve.fin) return;      // en el turno de los ANJ se queda como estaba, atenuada
  const paso = pve && !pve.fin && !state.leccion ? pasoActual(pve, tp, motivo) : null;
  if (!paso) { if (e) e.hidden = true; antes = ''; return; }
  if (!e) {
    e = document.createElement('button'); e.id = 'pveguia'; e.type = 'button'; e.className = 'pve-guia'; e.setAttribute('aria-live', 'polite');
    e.addEventListener('click', ev => { ev.stopPropagation(); abrir(); }); document.querySelector('.main').before(e);
  }
  e.hidden = false;
  const clave = paso[0] + (paso[1] ? '!' : '');
  if (clave === antes) return;
  antes = clave; e.classList.toggle('urge', !!paso[1]);
  e.innerHTML = `<b>${T.campana.guia.ahora}</b><span>${paso[0]}</span>`;
  e.classList.remove('nuevo'); void e.offsetWidth; e.classList.add('nuevo');
}
