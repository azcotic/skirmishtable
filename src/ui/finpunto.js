/**
 * El final del punto de inflexión. No hay botón en la barra: se cierra solo cuando ya no quedan activaciones (y la mesa se quedó quieta).
 * En el menú ☰ está «Terminar el punto de inflexión», para saltarse lo que falta: pregunta antes y, contra la computadora, ella juega
 * las activaciones que le queden al doble de velocidad; tus agentes quedan usados y no reaccionan.
 * En línea lo cierra quien termina la última activación (panels.js), para que no lo hagan los dos navegadores a la vez.
 */
import { T } from '../i18n/es.js';
import { OPS } from '../engine/world.js';
import { enDespliegue } from '../engine/deploy.js';
import { online } from '../net/sync.js';
import { state } from '../state.js';
import { asentado } from './animar.js';
import { control } from './control.js';
import { hint, logLine } from './dom.js';
import { renderAll } from './board.js';
import { accionesHooks } from './acciones.js';
import { enActivacion, alternasObligatorias, todosUsados } from './turno.js';
import { decisionAbierta, elegirOpcion } from './tirada.js';
import { ultimaEX } from './exoditas.js';
import { cancelMode, endActivation, pasarTurno, snapshot, tray } from './panels.js';

const inicioAbierto = () => { const e = document.getElementById('inicio'); return !!e && !e.hidden; };
const quieto = () => !control.jugando && !(tray.pve && (tray.pve.impacto || (tray.pve.baliza && !tray.pve.baliza.faltan))) && !decisionAbierta() && !inicioAbierto() && !document.body.classList.contains('en-pelea');
const toca = () => !(tray.pve && tray.pve.fin) && todosUsados() && alternasObligatorias() && !online() && (!state.leccion || state.leccionLibre) && !control.finMostrado();

// Quien cae en su propia activación (un contraataque, un arma que se sobrecalienta, una mina…) ya la gastó: le toca al rival
function soltarCaidos() {
  if (online() || enDespliegue(OPS) || (state.leccion && !state.leccionLibre)) return;
  const caido = OPS.find(o => !o.alive && o.ready && !o.escapo && !o.huidoSK && !o.reserva && o.deployed !== false && o.used && o.used.length);
  if (!caido) return;
  caido.ready = false; delete caido.reaccion;
  pasarTurno(caido.team);
  if (control.jugando) return;      // la computadora sigue sola al acabar su turno
  for (const f of accionesHooks.finActivacion) f(caido);
  (async () => {
    await asentado();
    if (control.jugando) return;
    if (state.sel === caido) state.sel = state.target = null;
    renderAll(); control.alComprobarFin(); control.alTerminarActivacion();
  })();
}

let vigilando = false;
// Se llama cada vez que se pinta la ficha: si ya activaron todos, cierra el punto de inflexión en cuanto termine de verse lo último.
export async function vigilarFin() {
  soltarCaidos();
  if (vigilando || !toca()) return;
  vigilando = true;
  try {
    while (toca()) {
      const tp = tray.tp;
      await asentado();
      await new Promise(r => setTimeout(r, 700));      // un respiro para ver cómo quedó la mesa
      if (tp === tray.tp && toca() && quieto()) { await control.cerrarPunto(); break; }
    }
  } finally { vigilando = false; }
}

const listos = s => OPS.filter(o => o.alive && o.ready && (s === undefined || o.team === s)).length;
// Desde el menú: pregunta si quedan activaciones, y las salta
export async function pedirFin() {
  if (enDespliegue(OPS)) { hint(T.finPunto.despliegue); return; }
  if (!alternasObligatorias() || !listos()) return control.cerrarPunto();
  const F = T.finPunto, tp = tray.tp, conIA = control.ia !== null && !online(), yo = conIA ? 1 - control.ia : undefined;
  const si = await elegirOpcion({ titulo: F.titulo, quien: '', texto: conIA ? F.contraIA(listos(yo), listos(control.ia)) : F.dosJugadores(listos()),
    opciones: [{ id: false, etiqueta: F.no }, { id: true, etiqueta: conIA && !listos(yo) ? F.siRapida : F.si(listos(yo)) }], porDefecto: false });
  if (!si || tp !== tray.tp) return;
  if (!conIA) return control.cerrarPunto();
  saltar(yo);
}
function saltar(yo) {
  const mio = enActivacion(), activo = mio && mio.team === yo ? mio : null, n = listos(yo);
  snapshot();
  ultimaEX(yo);      // los jinetes exoditas tampoco tienen ya su segunda activación
  logLine(T.finPunto.log(n));
  control.saltando = true;      // la computadora, a x2 como poco (ritmo.js)
  for (const o of OPS) if (o.team === yo && o.alive) {
    o.reacciono = true;
    if (o !== activo) Object.assign(o, { ready: false, ap: o.apl, used: [], reaccion: false, disparadas: [] });
  }
  if (activo) { endActivation(activo); return; }
  state.sel = state.target = null; cancelMode();
  if (!control.jugando) pasarTurno(yo);
  renderAll();
  if (!control.jugando) control.alTerminarActivacion();
}
