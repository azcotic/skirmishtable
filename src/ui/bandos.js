/**
 * Verde = aliado, rojo = enemigo, relativo a quien mira. Decide qué bando se ve como aliado y deja los colores
 * en config.js (TEAMCOL...) y en variables CSS (--eq0, --eq1, --eq0lt, --eq1lt) para tarjetas, marcador y cajas.
 *   · en línea: tu asiento;
 *   · contra la computadora: el bando humano;
 *   · dos jugadores en un solo dispositivo: el bando al que le toca activar (el verde cambia con el turno);
 *   · si no hay turno (despliegue, mesa libre): el que ya era aliado (al empezar, el bando 0).
 * Cada bando lleva además un símbolo (● aliado, ◆ enemigo) que no depende del color.
 */
import { T } from '../i18n/es.js';
import { asignarBandos, bando, COLOR_ALIADO, COLOR_ENEMIGO } from '../config.js';
import { net, online } from '../net/sync.js';
import { control } from './control.js';
import { alternasObligatorias, bandoEnTurno } from './turno.js';
import { enDespliegue } from '../engine/deploy.js';
import { OPS } from '../engine/world.js';

export function bandoAliado() {
  if (online() && (net.seat === 0 || net.seat === 1)) return net.seat;
  if (control.ia === 0 || control.ia === 1) return 1 - control.ia;
  if (alternasObligatorias() && !enDespliegue(OPS)) {
    const t = bandoEnTurno();
    if (t === 0 || t === 1) return t;
  }
  return bando.aliado;
}

let ultimo = "";
export function actualizarBandos() {
  const a = bandoAliado(), tel = true;   // un solo HUD: verde/rojo en todos los tamaños
  asignarBandos(a, tel);
  const clave = a + (tel ? "t" : "c");
  if (clave === ultimo) return false;
  // también la primera vez: las zonas del mapa ya estaban dibujadas con los colores clásicos
  ultimo = clave;
  const r = document.documentElement.style, e = 1 - a;
  if (tel) {
    r.setProperty(`--eq${a}`, COLOR_ALIADO.c); r.setProperty(`--eq${a}lt`, COLOR_ALIADO.lt);
    r.setProperty(`--eq${e}`, COLOR_ENEMIGO.c); r.setProperty(`--eq${e}lt`, COLOR_ENEMIGO.lt);
  } else for (const p of ["--eq0", "--eq0lt", "--eq1", "--eq1lt"]) r.removeProperty(p);   // vuelven los colores clásicos de la hoja de estilos
  document.body.dataset.aliado = String(a);
  return true;   // true si el verde cambió de bando (el mapa 2D redibuja sus zonas)
}
export const simboloBando = team => team === bando.aliado ? T.bandos.simboloAliado : T.bandos.simboloEnemigo;
export const rolBando = team => team === bando.aliado ? T.bandos.aliado : T.bandos.enemigo;
