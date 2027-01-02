/**
 * Las habilidades que cuentan en un cuerpo a cuerpo, de los dos lados, para el duelo en pantalla (src/ui/pelea.js): equipo (Sangre
 * ácida), tácticas, reglas de facción y de agente, ardides en uso y reglas del arma. Cada una lleva su icono, su nombre y lo que hace.
 *
 * Solo lee: qué ocurre lo deciden src/engine/dice.js y las reglas de cada comando. `id` es la clave con la que pelea.js la enciende.
 */
import { T, queHaceRegla, traducirRegla } from '../i18n/es.js';
import { KINDS } from '../engine/world.js';
import { bajaCritico, bajaNormal, puedeRenacer } from '../engine/dice.js';
import { ICONO } from './iconos.js';
import { haySprite, nombreBase, sprite } from './sprites.js';
import { tray } from './panels.js';

const perfil = op => KINDS[op.kind] || {};
const reglasDe = p => T.fichaDatos.reglasAgente[p.comando + ':' + p.clave] || [];
const deFicha = (p, nombre) => (reglasDe(p).find(r => nombreBase(r[0]).replace(/[¿?¡!]/g, '') === nombre.replace(/[¿?¡!]/g, '')) || [])[1];
const enUso = (op, ardid) => ((tray.ardides || [])[op.team] || []).includes(ardid);
const conEquipo = (op, id) => ((tray.equipoFaccion || [])[op.team] || []).includes(id);

import { mejora, nivelVel } from '../game/exoditas.js';

// reglas de arma que actúan al resolver los dados o al terminar: primero estas; las de la tirada ya se ven en los dados y van al final
const AL_RESOLVER = ['Squeeze*', 'Shock', 'Brutal', 'Shield*', 'Crush*', 'Sensory', 'Headhunter', 'Ravener Poison*', 'Poison', 'Toxic', 'Terrorchem*', 'Stun'];
const SIN_EFECTO = /^(Range|PSYCHIC|Limited|Silent|Seek|Heavy)/;
const ICO_ARMA = { Shock: 'habilidad', Brutal: 'habCombate', 'Shield*': 'habDefensa', Stun: 'statLpa', Rending: 'habCombate', Severe: 'habCombate', Balanced: 'dado', Ceaseless: 'dado', Relentless: 'dado', Accurate: 'apuntar', Punishing: 'dado' };

// Las habilidades del agente k (0: quien ataca, 1: quien contraataca) en el combate est
export function habilidadesDuelo(est, k, ops) {
  const op = ops[k], p = perfil(op), r = (est.rasgos || [])[k] || {}, D = T.pelea.hab, out = [];
  const poner = (id, nombre, texto, dibujo = nombre, ico = 'habilidad') => {
    if (out.some(h => h.id === id)) return;
    out.push({ id, nombre, texto: (id === 'baja' && nombre !== 'Marea de Unidad') || (id === 'asqueroso' && r.asqueroso !== true) ? texto || '' : D.texto[id] || texto || '', icono: haySprite(dibujo, p.comando) ? sprite(dibujo, p.comando) : `<span class="pl-ico">${ICONO[ico]}</span>` });
  };
  const eq = (id, clave) => poner(id, T.equipo.nombre[clave], T.equipo.desc[clave], clave);
  if (r.acida) eq('acida', 'sangreAcida');
  if (r.furia) poner('furia', T.reglasFaccion.furiaAsesina[0], T.reglasFaccion.furiaAsesina[1], 'Furia asesina');
  if (puedeRenacer(op) && p.comando === 'delirio.caballeros') eq('semilla', 'reliquiaDE');
  else if (puedeRenacer(op)) { const n = deFicha(p, 'Rudo veterano') ? 'Rudo veterano' : 'Semilla de renacimiento'; poner('semilla', n, deFicha(p, n)); }
  if (r.aura) poner('aura', 'Aura de hierro', deFicha(p, 'Aura de hierro'));
  if (r.quetzl) { if (conEquipo(op, 'trofeos')) eq('quetzl', 'trofeos'); else poner('quetzl', T.saurios.asterismo.quetzl.nombre, T.saurios.asterismo.quetzl.desc, 'Escudo de escamas', 'habDefensa'); }
  if (r.asqueroso) {
    if (typeof r.asqueroso === 'object') poner('asqueroso', 'Dones tóxicos', deFicha(p, 'Dones tóxicos'));
    else poner('asqueroso', T.reglasFaccion.asquerosamente[0], r.asqueroso === 'siempre' ? T.ardidDesc['Robustez enfermiza'] : T.reglasFaccion.asquerosamente[1], 'Robustez enfermiza', 'habDefensa');
  }
  if (deFicha(p, 'Cascarón reforzado')) poner('cascaron', 'Cascarón reforzado', deFicha(p, 'Cascarón reforzado'), 'Cascarón reforzado', 'habDefensa');
  if (enUso(op, 'Marea de Unidad') && bajaCritico(op, 4)) poner('baja', 'Marea de Unidad', T.ardidDescDe('Marea de Unidad', p.comando));
  else if (bajaNormal(op, 3)) poner('baja', D.estandarte[0], D.estandarte[1], 'Portaicono', 'habDefensa');
  if (est.resguardo && est.resguardo[k]) poner('resguardo', T.unicas.resguardo.nombre, T.unicas.resguardo.desc, 'resguardo');
  if (op.furtivoBA) poner('maestria', T.unicas.furtivoBA.nombre, T.unicas.furtivoBA.desc, 'furtivoBA');      // Acechador Kroot
  else if (r.maestria) poner('maestria', T.unicas.maestriaNemesis.nombre, T.unicas.maestriaNemesis.desc, 'maestriaNemesis');
  if (est.hojas && est.hojas[k]) poner('hojas', 'Hojas custodias', T.ardidDescDe('Hojas custodias', p.comando));
  if (r.duelista) { const e = deFicha(p, 'Escudo de escamas'); poner('duelista', e ? 'Escudo de escamas' : D.duelistas, e || T.tacticas.desc.duelistas, e ? 'Escudo de escamas' : 'duelistas'); }
  if (k === 1 && enUso(op, 'Luchadores salvajes')) poner('luchadores', 'Luchadores salvajes', T.ardidDescDe('Luchadores salvajes', p.comando));
  if (k === 0 && deFicha(p, 'Mordisco')) poner('mordisco', 'Mordisco', D.mordisco);
  if (deFicha(p, 'Duelista feroz')) poner('feroz', 'Duelista feroz', deFicha(p, 'Duelista feroz'), 'Duelista feroz', 'cuerpo');
  if (k === 0 && mejora(op, 'puntaLanza') && nivelVel(op) > 3) poner('lanza', 'Punta de lanza del clan', T.faccion.desc.puntaLanza, 'puntaLanza', 'habCombate');      // Filo del Clan
  if (deFicha(p, 'Robusto')) poner('robusto', 'Robusto', deFicha(p, 'Robusto'), 'Robusto', 'habDefensa');
  if (deFicha(p, '¿Ez lo mejor ke zabez hazer?')) poner('rajador', '¿Ez lo mejor ke zabez hazer?', deFicha(p, '¿Ez lo mejor ke zabez hazer?'));
  if (r.sinChoque && typeof r.asqueroso !== 'object') poner('sinChoque', D.resueltos, T.tacticas.desc.resueltos, 'resueltos');
  if (op.cabreado) poner('cabreado', T.noblez.cabreado, T.noblez.cabreadoTexto, 'Cabreado');   // Peña de Noblez
  for (const n of ['Akorazado', 'Tiparrako duro', 'Luchador taimado']) if (deFicha(p, n)) poner(n, n, deFicha(p, n), n, n === 'Luchador taimado' ? 'habMover' : 'habDefensa');
  const w = est.pools[k].w, orden = x => { const i = AL_RESOLVER.indexOf(x); return i < 0 ? 99 : i; };
  for (const x of [...new Set(w.rules)].filter(x => !SIN_EFECTO.test(x)).sort((x, y) => orden(x) - orden(y))) {
    const n = traducirRegla(x), base = nombreBase(n);
    poner(x, base, D.arma[x] || deFicha(p, base) || queHaceRegla(x), base, /^Lethal/.test(x) ? 'calavera' : ICO_ARMA[x.replace(/ \d.*$/, '')] || 'cuerpo');
  }
  return out;
}
