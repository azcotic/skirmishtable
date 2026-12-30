/**
 * Motor de disparadores de ardides de tiroteo (sin DOM).
 *
 * Cada ardid se declara como datos: su momento, su condición y su efecto. Al llegar el momento, la
 * interfaz pregunta `candidatos(...)` y muestra una ventana con los que se pueden usar: el bando
 * tiene PM, no usó ya ese ardid en este punto de inflexión y no pidió "No avisar".
 *
 * Momentos: inicioActivacion, antesAtaque, trasAtaque, antesDefensa, recibirDano, combatir,
 * moverCargar, finActivacion, incapacitado, finTiroteo (al pulsar Fin del PI, ctx = { bando }), cambioLPA (a un agente le
 * acaban de bajar el LPA, p. ej. aturdido; ctx = { op }), trasCombatir (terminó una acción de Combatir; ctx = { op: quien
 * combatió, a: el mismo, b: su rival }), festin (se resolvieron los dados de ataque de un disparo o de un lado de un combate; ctx = { a: quien
 * hizo el daño, b: su rival, golpes: dados que hirieron, lpa }), trasActivacion (terminó la activación de cualquier agente; ctx = { op }).
 *
 * El silencio ("No avisar hasta el próximo punto de inflexión") se guarda por bando y por ardid en
 * tray.silencio[bando] y se borra al empezar el siguiente punto de inflexión.
 */
import { puedeUsarArdid } from './fases.js';

export const MOMENTOS = ['inicioActivacion', 'antesAtaque', 'trasAtaque', 'antesDefensa', 'trasDefensa', 'recibirDano', 'elegirBlanco',
  'trasAtaqueCombate', 'combatir', 'trasCombatir', 'moverCargar', 'reaccion', 'finActivacion', 'incapacitado', 'finTiroteo', 'cambioLPA', 'festin', 'trasActivacion'];

// La lista de disparadores: se llena desde src/ui/ardides.js con registrarDisparador.
// { id, ardid (nombre oficial), momento, quien(ctx) -> bando, condicion(ctx) -> bool,
//   efecto(ctx) -> void | promesa, coste?(ctx) -> PM (1 si falta; 0 con alguna regla de equipo),
//   callado?: su efecto ya cuenta en el registro qué pasó, sin la línea de «usa…» }
export const DISPARADORES = [];
export function registrarDisparador(d) {
  if (!MOMENTOS.includes(d.momento)) throw new Error(`Momento desconocido: ${d.momento}`);
  DISPARADORES.push(d);
  return d;
}

export const silenciado = (tray, s, ardid) => !!(tray.silencio && (tray.silencio[s] || []).includes(ardid));
export function silenciar(tray, s, ardid) {
  tray.silencio = tray.silencio || [[], []];
  if (!tray.silencio[s].includes(ardid)) tray.silencio[s].push(ardid);
}
export const limpiarSilencio = tray => { tray.silencio = [[], []]; };

export const costeDe = (d, ctx) => d.coste ? d.coste(ctx) : 1;
// Los ardides que se pueden ofrecer ahora, agrupados en una sola ventana: [{ d, bando }]
// gratis: reglas de equipo, sin PM ni registro de ardid usado; su condicion decide cuándo están disponibles.
export function candidatos(tray, momento, ctx) {
  const usados = tray.ardidesT || [[], []];
  return DISPARADORES.filter(d => d.momento === momento).map(d => ({ d, bando: d.quien(ctx) }))
    .filter(({ d, bando }) => (bando === 0 || bando === 1)
      && (d.gratis || puedeUsarArdid(tray.cp, usados, bando, d.ardid, costeDe(d, ctx)))
      && !silenciado(tray, bando, d.ardid)
      && d.condicion(ctx));
}

// Activa un ardid: −1 PM y queda usado este punto de inflexión. Devuelve false si no se podía.
export function activar(tray, bando, ardid, gratis = false, coste = 1) {
  if (gratis) return true;
  tray.ardidesT = tray.ardidesT || [[], []];
  if (!puedeUsarArdid(tray.cp, tray.ardidesT, bando, ardid, coste)) return false;
  tray.ardidesT[bando].push(ardid);
  tray.cp[bando] -= coste;
  return true;
}
