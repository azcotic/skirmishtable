/**
 * La computadora con las Exoarmaduras XV26 Sigilo y contra ellas (reglas en src/game/xv26.js). Los planes salen de src/ai/facil.js, que ya juzga
 * los tiros con los Campos de sigilo, Kauyon y los marcadores telemétricos. Aquí está lo que ese plan no sabe:
 *  - jugándolas: oculta y lejos no la ve nadie, así que no le hace falta un muro (premio a terminar oculta a más de 3″ de quien se pueda mover);
 *    prefiere a quien ya entró en su mitad; al acabar gasta lo que le sobre en Marcador telemétrico concentrado, Interferir sistemas, fotones,
 *    dejar la baliza y Camuflaje fantasmal; y la fase de estrategia;
 *  - contra ellas: se acerca a 3″ de un oculto para poder dispararle, y destruye la baliza (la recoge, como cualquier marcador).
 * Los ardides de tiroteo y las reacciones los decide cada disparador (`ia`, src/ui/xv26.js): nunca espera una ventana.
 */
import { TEAMNAME } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { OBJECTIVES, OPS } from '../engine/world.js';
import { effMove } from '../engine/dice.js';
import { controlDe } from '../engine/objetivos.js';
import { enZonaDeControl, puede } from '../game/acciones.js';
import { puedeUnica, vetoUnica } from '../game/unicas.js';
import { ajusteOculto, destinosExtra, mejorDisparo, tiroExtra } from '../ai/facil.js';
import * as X from '../game/xv26.js';
import { ardidLibreXV, controlador, controladorUsado, dronesDe, emboscadaVale, h, hacerFantasmal, interferidores, objetivosXV, puedeFantasmal, sitiosLibres, tieneControlador, tieneInterferidores, trayXV, usarUnicaXV } from './xv26.js';
import { emboscadaSola } from './xv26-mapa.js';
import { ganchos } from './saurios-plan.js';
import { control, esDeLaIA } from './control.js';
import { esperar } from './ritmo.js';
import { T } from '../i18n/es.js';

const A = X.ARDID_XV;
/* ---------- al pensar ---------- */
// Terminar oculta donde ningún enemigo sin activar puede ponerse a 3″: ahí no le disparan. Vale como estar a cubierto, y algo más cerca de la acción
ajusteOculto.push((op, x, y) => {
  if (!X.esXV(op)) return 0;
  const cerca = X.rivales(op.team).filter(e => e.ready && dist(x, y, e.x, e.y) - opR(op) - opR(e) <= effMove(e) + X.ALCANCE_SIGILO).length;
  return cerca ? -0.4 * cerca : 1.6;
});
// Un enemigo oculto en sigilo no se ve desde lejos: probar también los sitios a menos de 3″ de él
destinosExtra.push((op, max) => X.rivales(op.team).filter(e => X.enSigilo(e) && opGap(op, e) > X.ALCANCE_SIGILO && opGap(op, e) <= max + X.ALCANCE_SIGILO).flatMap(e => {
  const a = Math.atan2(op.y - e.y, op.x - e.x), d = opR(op) + opR(e) + 2.4;
  return [0, 0.9, -0.9].map(g => [e.x + Math.cos(a + g) * d, e.y + Math.sin(a + g) * d]);
}));
tiroExtra.push((op, w, shot) => emboscadaVale(op, w, shot));
// Con la baliza ya colocada no la vuelve a recoger
vetoUnica.push((op, id) => { const c = id === 'misionRecoger' && X.esXV(op) && esDeLaIA(op.team) && X.balizaDe(h.mision(), op.team); return c && !c.lleva && dist(op.x, op.y, c.x, c.y) < 3 ? 'misionNadaRecoger' : null; });

/* ---------- lo que le queda por hacer, tras los pasos de su plan ---------- */
// disparar(op, enemigo): espera a que se resuelva
export async function rematarXVIA(op, disparar) {
  if (!X.esXV(op) || !op.alive || !op.ready) return;
  const tray = trayXV(), unica = id => puedeUnica(op, id, OPS, tray).ok, k = X.claveXV(op);
  const una = async (id, t) => { if (!t) return; await esperar(control.pausa / 2); await usarUnicaXV(op, id, t); };
  const amigosListos = OPS.some(o => o !== op && X.enMesa(o) && o.team === op.team && o.ready);
  if (k === 'designador' && unica('telemetriaXV') && amigosListos) await una('telemetriaXV', objetivosXV(op, 'telemetriaXV').filter(e => !e.telemetriaXV || e.telemetriaXV.tp !== tray.tp).sort((a, b) => b.wounds - a.wounds)[0]);
  if (k === 'neutralizador' && unica('interferirXV')) await una('interferirXV', objetivosXV(op, 'interferirXV').filter(e => !e.aturdido && e.ready).sort((a, b) => b.apl - a.apl || b.wounds - a.wounds)[0]);
  if (k === 'dronCombate' && unica('fotonesXV')) await una('fotonesXV', objetivosXV(op, 'fotonesXV').filter(e => !X.conFotones(e) && e.ready).sort((a, b) => opGap(op, a) - opGap(op, b))[0]);
  // la baliza: la deja cuando está a salvo y cerca de algún objetivo
  const c = X.balizaDe(h.mision(), op.team);
  if (c && c.lleva === op.id && unica('misionDejar') && X.objetivosCerca({ x: op.x, y: op.y }) > 0 && !X.rivales(op.team).some(e => opGap(op, e) <= 6) && h.dejarBaliza) { await esperar(control.pausa / 2); await h.dejarBaliza(op, c.id); }
  // lo que le quede para disparar (llegó sin haber disparado: la pose de su plan era otra)
  if (op.order === 'engage' && !(op.used || []).includes('shoot') && !enZonaDeControl(op, OPS).length) {
    const d = mejorDisparo(op, op.x, op.y);
    if (d && d.puntos > 1) { op.weapon = d.arma; if (puede(op, 'shoot', OPS).ok) { await esperar(control.pausa / 2); await disparar(op, d.blanco); } }
  }
  if (op.alive && puedeFantasmal(op) && ardidLibreXV(op.team, A.fantasmal) && op.wounds >= 4 && X.rivales(op.team).some(e => e.ready && X.ve(e, op))) {
    tray.ardidesT = tray.ardidesT || [[], []];
    tray.ardidesT[op.team].push(A.fantasmal); tray.cp[op.team] -= 1;
    h.registro(T.ventanaArdid.log(TEAMNAME[op.team], A.fantasmal, 1));
    hacerFantasmal(op); h.redibujar();
  }
}
// Ocultos: el Infiltrador reacciona para hacer una acción de misión. accion(op): la hace. true si reaccionó
export async function reaccionXVIA(lista, empezar, accion, terminar) {
  const op = lista.find(o => X.claveXV(o) === 'infiltrador' && o.order === 'conceal' && h.misionLibre(o));
  if (!op) return false;
  empezar(op);
  await esperar(control.pausa / 2);
  await accion(op);
  if (op.alive && op.ready) terminar(op);
  return true;
}

/* ---------- la dejaron plantada con Retropropulsores: usa lo que le quedaba de Cargar ---------- */
// ctx: { op, resto }. Se pone a tiro de alguien, o al menos más cerca. Devuelve { blanco, arma } si puede disparar
export async function plantadoXVIA({ op, resto }) {
  if (!op.alive || enZonaDeControl(op, OPS).length) return null;
  const vale = (x, y) => { const d = mejorDisparo(op, x, y); return (d ? 4 + d.puntos : 0) - 0.3 * Math.min(...X.rivales(op.team).map(e => dist(x, y, e.x, e.y)), 30); };
  if (resto >= 0.5) {
    const p = sitiosLibres(op, Math.min(resto, 8), true).map(q => [q, vale(...q)]).sort((a, b) => b[1] - a[1])[0];
    if (p && p[1] > vale(op.x, op.y) + 0.3) { ganchos.moverLibre(op, p[0][0], p[0][1], resto, T.xv26.logRetroSigue, null, true); await h.asentado(); }
  }
  const d = mejorDisparo(op, op.x, op.y);
  return d && d.puntos > 0.5 ? d : null;
}

/* ---------- fase de estrategia ---------- */
export async function estrategiaXVIA(s) {
  const tray = trayXV();
  if (!tray || !esDeLaIA(s) || !X.juegaXV(s) || !X.suyos(s).length) return;
  tray.ardides = tray.ardides || [[], []];
  const r = X.rivales(s), mios = X.suyos(s);
  const comprar = n => {
    if (tray.ardides[s].includes(n) || tray.cp[s] < 1) return false;
    tray.cp[s] -= 1; tray.ardides[s] = [...tray.ardides[s], n];
    h.registro(T.canoptico.logIAArdid(TEAMNAME[s], n, 1));
    return true;
  };
  if (tieneControlador(s) && !controladorUsado(s)) await controlador(s, dronesDe(s).find(o => X.claveXV(o) === 'dronCombate') || dronesDe(s)[0]);
  if (tieneInterferidores(s) && !X.interferido(s) && OBJECTIVES.length) {
    const nota = o => { const c = controlDe(o); return (c.controla === 1 - s ? 4 : 0) + c.apl[1 - s] - Math.min(...mios.map(q => dist(q.x, q.y, o.x, o.y))) * 0.2; };
    await interferidores(s, [...OBJECTIVES].sort((a, b) => nota(b) - nota(a))[0].id);
  }
  // guarda 1 PM para el tiroteo (Retropropulsores, Camuflaje fantasmal, salvamento)
  const lejos = r.some(e => mios.some(o => opGap(o, e) > 6)), dentro = r.filter(e => X.posicionKauyon(s, e) > 0 || mios.some(o => opGap(o, e) <= 12)).length;
  if (lejos && tray.cp[s] >= 2) comprar(A.oleada);
  if (dentro >= 2 && tray.cp[s] >= 2) comprar(A.cazadores);
  if (r.some(e => X.posicionKauyon(s, e) >= 1) && tray.cp[s] >= 2 && !tray.ardides[s].includes(A.emboscada) && emboscadaSola(s)) comprar(A.emboscada);
}
