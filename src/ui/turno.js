/**
 * Activaciones alternas (Reglas breves): los jugadores se turnan; cada uno activa UN agente, hace
 * sus acciones y termina su activación ("Terminar activación"); entonces le toca al otro. Si un
 * bando ya no tiene agentes apostados, el otro sigue activando.
 *
 * Mientras un agente está en plena activación (ya se movió o gastó PA), ningún otro puede actuar.
 * Los agentes que no pueden actuar se pueden seleccionar para verlos, pero no moverse ni actuar.
 * Opción "Activaciones: libres" (⚙) para usar la mesa sin turnos (mesa de medir, tests e2e).
 */
import { T } from '../i18n/es.js';
import { TEAMNAME } from '../config.js';
import { KINDS, OPS } from '../engine/world.js';
import { vocogritoBloquea } from '../game/nemesis.js';
import { persecActiva, susurroBloquea } from '../game/mandragoras.js';
import { interrumpeMX } from '../game/mantifex.js';
import { esperaReserva } from '../game/legion.js';
import { enDespliegue } from '../engine/deploy.js';
import { empezo, turnoDeActivacion } from '../game/acciones.js';
import { cadenaRA, claveRA } from '../game/rastreadores.js';
import { cadenaSK, esGuerrero } from '../game/skaven.js';
import { interferidoEspera } from '../game/sucesores.js';
import { options } from './options.js';
import { control, esDeLaIA } from './control.js';
// Sin importar panels.js ni despliegue.js: crearían un ciclo de módulos (board → hud → turno →
// panels → … → ops, que usa panels a medio cargar). panels.js nos presta el marcador y el
// último bando que activó con conectarTurno().
let fuente = { tray: { ini: null }, ultimo: () => null };
export const conectarTurno = f => { fuente = f; };
const despliegueActivo = () => enDespliegue(OPS);
const queEs = op => (KINDS[op.kind] && KINDS[op.kind].nombre) || op.name;

export const alternasObligatorias = () => options.activaciones !== "libres";

// el agente que está en plena activación (ya actuó y aún no terminó), o null
// (la Guadaña trémula de los Mántifex que interrumpe a otro manda mientras dure su emboscada)
export const enActivacion = () => interrumpeMX() || OPS.find(o => o.alive && o.ready && empezo(o)) || null;

// Otra manera de repartir los turnos (la campaña: src/pve/juego.js): (iniciativa, último bando) => bando, null o undefined si no aplica
export const turnoPropio = { f: null };
function toca() {
  const ini = fuente.tray.ini ?? 0, u = fuente.ultimo(), v = turnoPropio.f ? turnoPropio.f(ini, u) : undefined;
  return v === undefined ? turnoDeActivacion(OPS, ini, u) : v;
}

// a qué bando le toca activar (0, 1, o null si todos están usados)
const enGrupo = () => OPS.find(o => o.alive && o.ready && o.grupo) || null;   // Rebaño mutante: dos agentes activan a la vez
export const bandoEnTurno = () => {
  const i = interrumpeMX();
  if (i) return i.team;
  const g = enGrupo();
  if (g) return g.team;
  const a = enActivacion();
  return a ? a.team : toca();
};

// Por qué `op` no puede actuar ahora (texto para la pista), o null si puede.
export function porQueNoActua(op) {
  if (!op || !op.alive) return null;
  if (op.ready && vocogritoBloquea(op)) return T.nemesis.vocoBloqueado(`${op.id} ${queEs(op)}`);   // Vocogrito (Garra Némesis)
  if (op.ready && susurroBloquea(op)) return T.mandragoras.susurroBloqueado(`${op.id} ${queEs(op)}`);   // Susurros atormentadores (Mandrágoras)
  if (esDeLaIA(op.team) && !control.jugando) return T.ia.esDeLaIA;      // contra la computadora
  if (!alternasObligatorias() || despliegueActivo() || !op.ready) return null;
  const i = interrumpeMX();
  if (i) return i === op ? null : T.turno.terminaPrimero(`${i.id} ${queEs(i)}`);
  const g = enGrupo();
  if (g) return op.grupo === g.grupo ? null : T.turno.terminaPrimero(`${g.id} ${queEs(g)}`);
  const a = enActivacion();
  if (a && a !== op) return T.turno.terminaPrimero(`${a.id} ${queEs(a)}`);
  if (a) return null;
  if (esperaReserva(op)) return T.legion.espera(queEs(op));      // reserva de la Legión de los Condenados: primero, los de la mesa
  // Impulso sangriento (Expoliagores Impíos): su bando vuelve a activar, pero solo al agente elegido
  const imp = fuente.tray.impulso;
  if (imp && imp.activo && imp.tp === fuente.tray.tp && op.team === imp.team && op.id !== imp.sig) {
    const sig = OPS.find(o => o.id === imp.sig);
    if (sig && sig.alive && sig.ready) return T.fellgor.impulsoSolo(`${sig.id} ${queEs(sig)}`);
  }
  // Persecución obsesiva (Mandrágoras): la Fauces Fúnebres interrumpe; su bando solo puede activarla a ella
  const per = persecActiva();
  if (per && op.id !== per.sig) {
    const sig = OPS.find(o => o.id === per.sig);
    if (sig && sig.alive && sig.ready && sig.team === op.team) return T.mandragoras.persecSolo(`${sig.id} ${queEs(sig)}`);
  }
  // Activación en grupo (Rastreadores): tras un Shas'la, su bando activa a otro
  const cad = cadenaRA();
  if (cad && op.team === cad.team && claveRA(op) !== 'shasla') return T.rastreadores.soloShasla;
  // Activación en Grupo (Marea Skaven): tras un Guerrero del Clan, su bando activa a otro
  const csk = cadenaSK();
  if (csk && op.team === csk.team && !esGuerrero(op)) return T.skaven.soloGuerrero;
  // Interferir sistemas (Sucesores Recuperadores): primero, los suyos sin interferir
  if (!(per && op.id === per.sig) && !(imp && imp.activo && imp.sig === op.id) && interferidoEspera(op)) return T.sucesores.interferidoEspera(`${op.id} ${queEs(op)}`);
  const t = toca();
  if (t !== null && op.team !== t) return T.turno.noEsTuTurno(TEAMNAME[t]);
  return null;
}
export const puedeActuar = op => !porQueNoActua(op);

// ¿Todos los agentes en la mesa están usados? Entonces toca "Fin del PI".
export const todosUsados = () => !despliegueActivo() && OPS.some(o => o.alive) && !OPS.some(o => o.alive && o.ready);

// La pista tras terminar una activación: a quién le toca ahora
export function pistaDeTurno() {
  if (!alternasObligatorias()) return null;
  const t = bandoEnTurno();
  if (t !== null && esDeLaIA(t)) return T.ia.pensando;
  if (t !== null && !OPS.some(o => o.alive && o.team === t && o.ready)) return T.reaccion.pista(TEAMNAME[t]);
  return t === null ? T.turno.finPI : T.turno.siguiente(TEAMNAME[t]);
}
