/**
 * Reglas de las Mandrágoras (sin DOM). Perfiles en src/data/teams/mandragoras.js; efectos sobre las tiradas, ventanas, ardides y
 * equipo en src/ui/mandragoras.js; textos en src/i18n/es.js (T.mandragoras).
 *
 * Ensombrecido, con nuestras palabras: un agente (de cualquier bando) lo está si se cumple alguna:
 *  - tiene terreno pesado a 1″ o menos que no sea más bajo que él: en el suelo, cualquier muro o elemento pesado; en un piso, solo
 *    lo que sobresale por encima de sus pies. La barricada pesada del equipo también cuenta;
 *  - alguna parte de su peana está debajo de terreno aventajado (un piso superior);
 *  - hay un marcador de Portal sombrío en su zona de control.
 *
 * Estado (se guarda, se deshace y se sincroniza con la mesa):
 *  - tray.pasoSombrio[bando] = punto de inflexión en que se usó el Paso sombrío normal; op.pasoTP = el último en que lo usó ella
 *    (desde entonces no puede Disparar ni Combatir hasta el siguiente punto de inflexión).
 *  - tray.cosecha[bando] = puntos de Cosecha de almas; op.cosechaLPA = ya gastó uno en +1 LPA.
 *  - tray.persec[bando] = { tp, op } la ficha de Persecución obsesiva; tray.persecAct = la activación que interrumpe.
 *  - op.oubliexTP = punto de inflexión en que se apagó el oubliex (se enciende al apostarse o al incapacitar con el Marchitador).
 *  - op.susurro = { tp, n } (no puede activarse todavía) y op.susurroTP (ya se tiró por él en este punto de inflexión).
 *  - op.horrorTP: ya hizo el Correr libre de Horror reptante en este punto de inflexión.
 *  - tray.glifoTP, tray.gemaTP, tray.dardosTP, tray.cepoSombraTP: equipo de una vez por punto de inflexión.
 *  - Fuegoimpío, Proyección pareidólica y Glifo sombrío: efectos con duración (op.fx, src/game/unicas.js).
 */
import { enControl, puntoEnControl } from '../engine/control.js';
import { conAsistencia } from './asistencias.js';
import { conCompacta } from './fortaleza.js';
import { KINDS, OPS } from '../engine/world.js';
import { WPN } from '../config.js';
import { C_HEAVY, C_WALL, G, GRES, LEVELS, floorAt } from '../engine/grid.js';
import { dist, opR } from '../engine/geometry.js';
import { armaPara, d6, effSave } from '../engine/dice.js';
import { RASTREADORES } from '../data/teams/rastreadores.js';
import { BANDAESTIRPE } from '../data/teams/bandaestirpe.js';
import { EXODITAS } from '../data/teams/exoditas.js';
import { nivelVel } from './exoditas.js';
import { LEGION_CONDENADOS } from '../data/teams/legion-condenados.js';
import { esXV } from './xv26.js';

export const COMANDO_MD = '3352896702';
export const esMD = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO_MD;
export const claveMD = op => (esMD(op) ? KINDS[op.kind].clave : null);
export const DARDO = 'md.dardoHueso', RAYO = 'md.rayoImpio';
const vivo = o => !!o && o.alive && o.deployed !== false;

let tray = null;
export const conectarReglasMD = t => { tray = t; };
export const activoMD = (s, nombre) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(nombre));
export const equipoMD = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const juegaMD = s => OPS.some(o => o.team === s && esMD(o));
// una regla de una vez por punto de inflexión y bando: ¿ya se usó? y marcarla
export const usadaPI = (regla, s) => !!tray && !!tray[regla] && tray[regla][s] === tray.tp;
export function marcarPI(regla, s) { tray[regla] = [0, 1].map(i => (i === s ? tray.tp : (tray[regla] || [])[i] ?? null)); }

/* ---------- Ensombrecido ---------- */
const marcadores = tipo => ((tray && tray.marcadores) || []).filter(m => m.tipo === tipo);
export const portales = (s = null) => marcadores('portalSombrio').filter(m => s === null || m.equipo === s);
export const cercaPortal = (op, m) => puntoEnControl(op, m, m.r);
function cercaDePesado(op) {
  if (!G) return false;
  const z = op.z || 0, alcance = opR(op) + 1, r = Math.ceil(alcance / GRES) + 1, ci = Math.floor(op.x / GRES), cj = Math.floor(op.y / GRES);
  for (let j = Math.max(0, cj - r); j <= Math.min(G.ny - 1, cj + r); j++)
    for (let i = Math.max(0, ci - r); i <= Math.min(G.nx - 1, ci + r); i++) {
      const k = j * G.nx + i, c = G.cls[k];
      if ((c !== C_WALL && c !== C_HEAVY) || (z > 0 && G.zq[k] / 2 <= z + 0.02)) continue;
      if (Math.hypot((i + 0.5) * GRES - op.x, (j + 0.5) * GRES - op.y) - GRES * 0.71 <= alcance) return true;
    }
  if (z > 0) return false;
  return marcadores('barricadaPesada').some(m => {   // la barricada pesada del equipo universal
    const h = (m.largo || 0) / 2, c = Math.cos(m.rot || 0), s = Math.sin(m.rot || 0), t = Math.max(-h, Math.min(h, (op.x - m.x) * c + (op.y - m.y) * s));
    return dist(op.x, op.y, m.x + c * t, m.y + s * t) - m.r <= alcance + 1e-9;
  });
}
const BORDE = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);
function bajoPiso(op) {
  const z = op.z || 0, R = opR(op) - 0.02;
  return LEVELS.some(L => L.z > z + 0.5 && (floorAt(L, op.x, op.y) || BORDE.some(([c, s]) => floorAt(L, op.x + c * R, op.y + s * R))));
}
export const ensombrecido = op => !!op && (bajoPiso(op) || cercaDePesado(op) || portales().some(m => cercaPortal(op, m)));
// Cambia si cambia algo de lo anterior aparte de dónde está el agente (para guardar cálculos)
export const firmaSombra = () => [...portales(), ...marcadores('barricadaPesada')].map(m => `${m.x},${m.y},${m.z || 0},${m.rot || 0}`).join(';');

// Las sombras y los perfiles de un ataque, tal como se tirarían (vista previa y computadora). Fuera de este comando, los de la ficha.
const conRA = (a, b) => [a, b].some(o => [RASTREADORES, BANDAESTIRPE, EXODITAS].includes((KINDS[o.kind] || {}).comando));      // fichas de marcador, drones, Inhibidor de gravedad…; presa marcada, Robusto…
export function previstoDisparo(w, a, b) {
  if (!esMD(a) && !esMD(b) && (esXV(a) || esXV(b) || conRA(a, b))) return { w: conCompacta(armaPara(w, a, b, 'disparo'), b), blanco: { save: effSave(b), heridas: b.wounds, ...(nivelVel(b) > 3 ? { guardados: 1 } : {}) } };   // Kauyon, marcadores telemétricos, oleada holográfica…
  if (!esMD(a) && !esMD(b)) return { w: [LEGION_CONDENADOS, 'skaven.marea'].includes((KINDS[a.kind] || {}).comando) ? armaPara(w, a, b, 'disparo') : conCompacta(w, b), blanco: { save: effSave(b), heridas: b.wounds } };
  return { w: armaPara(w, a, b, 'disparo'), blanco: { save: effSave(b), heridas: b.wounds, lpa: b.apl,
    guardados: esMD(b) && activoMD(b.team, 'Mortaja de crepúsculo') && ensombrecido(b) ? 1 : 0 } };
}
// Otros comandos cuyas reglas cambian el arma y se quieren contar en la previsión (Caballeros del Delirio): (a, b) => true
export const previstos = [];
export const previstoCombate = (w, a, b, modo = 'combate') => (w && (esMD(a) || esMD(b) || conRA(a, b) || previstos.some(f => f(a, b))) ? armaPara(w, a, b, modo) : conAsistencia(w, a, b));

/* ---------- Paso sombrío ---------- */
// Con qué puede hacer ahora el Paso: { normal: queda el del comando, desde: portales junto a ella } (o null si no puede ninguno)
export function modosPaso(op) {
  if (!tray || !esMD(op) || !vivo(op) || op.reaccion || op.pasoTP === tray.tp || !ensombrecido(op)) return null;
  const ps = portales(op.team), desde = ps.length === 2 ? ps.filter(m => cercaPortal(op, m)) : [], normal = !usadaPI('pasoSombrio', op.team);
  return normal || desde.length ? { normal, desde } : null;
}
// ¿Usaría los portales para acabar en `aqui`? (junto al otro portal que el de salida)
export const pasaPorPortal = (modos, aqui, s) => modos.desde.some(m => portales(s).some(o => o.id !== m.id && cercaPortal(aqui, o)));

/* ---------- Cosecha de almas ---------- */
export const puntosCosecha = s => (tray && tray.cosecha && tray.cosecha[s]) || 0;
export function sumarCosecha(s, n) { tray.cosecha = [0, 1].map(i => ((tray.cosecha || [])[i] || 0) + (i === s ? n : 0)); }

/* ---------- Susurros atormentadores ---------- */
const activacionesDe = team => OPS.filter(o => o.team === team).reduce((a, o) => a + (o.activaciones || 0), 0);
export const callar = op => { op.susurro = { tp: tray.tp, n: activacionesDe(op.team) }; };
const callado = op => !!tray && !!op.susurro && op.susurro.tp === tray.tp && op.susurro.n === activacionesDe(op.team);
const libres = (op, s) => OPS.some(o => o !== op && vivo(o) && o.team === s && o.ready && !callado(o));
// No puede activarse hasta que su bando active a otro agente (si no queda ninguno, los susurros no tienen efecto)
export const susurroBloquea = op => !!op && callado(op) && libres(op, op.team);
export const hayOtroQueActivar = op => libres(op, op.team);

/* ---------- Persecución obsesiva ---------- */
export const persecucionDe = s => { const p = tray && tray.persec && tray.persec[s]; return p && p.tp === tray.tp ? p : null; };
export const persecActiva = () => (tray && tray.persecAct && tray.persecAct.tp === tray.tp ? tray.persecAct : null);
// La Fauces Fúnebres que se activó por su Persecución solo ataca a su presa hasta que lo haga
export function soloContraPresa(a, b) {
  const p = persecActiva();
  if (!p || p.hecho || !a || !b || p.sig !== a.id || p.contra === b.id) return null;
  const presa = OPS.find(o => o.id === p.contra);
  return vivo(presa) ? presa : null;
}

/* ---------- Oubliex ---------- */
export const oubliexActivo = op => claveMD(op) === 'nocturna' && !!tray && op.oubliexTP !== tray.tp;

/* ---------- Cepo de cadena y Cobrarse una parte (al Retroceder un enemigo) ---------- */
// null si no se puede usar, o { g, dados, ok }: con algún 4+ el enemigo no puede Retroceder
export function cepoMD(op, die = d6) {
  if (!tray || !vivo(op)) return null;
  const g = OPS.find(o => vivo(o) && o.team !== op.team && esMD(o) && equipoMD(o.team, 'cepoMandragora') && !usadaPI('cepoSombraTP', o.team) && enControl(o, op)
    && !OPS.some(x => vivo(x) && x.team === op.team && x.id !== op.id && enControl(o, x)));
  if (!g) return null;
  const dados = op.maxW > g.maxW ? [die()] : [die(), die()], ok = dados.some(v => v >= 4);
  if (ok) marcarPI('cepoSombraTP', g.team);
  return { g, dados, ok };
}
export const catadoraJunto = op => OPS.find(o => vivo(o) && o.team !== op.team && claveMD(o) === 'catadora' && enControl(o, op)) || null;

/* ---------- equipo: Dardos de hueso ---------- */
export function repartirDardos(ops, equipoPorBando) {
  for (const o of ops) if (esMD(o) && WPN[DARDO] && ((equipoPorBando || [])[o.team] || []).includes('dardosHueso') && !o.weapons.includes(DARDO)) o.weapons = [...o.weapons, DARDO];
}

/* ---------- Festín de almas ---------- */
// Dados de ataque que hicieron daño en un disparo: los que quedaron sin bloquear, hasta que el blanco cae
export function dadosQueHieren(r, w, vida) {
  let quedan = vida - (r.dev || 0), n = 0;
  const sin = r.sinBloquear || { n: 0, c: 0 };
  for (const d of [...Array(sin.c).fill(w.dmgC), ...Array(sin.n).fill(w.dmgN)]) { if (quedan <= 0) break; if (d > 0) { n++; quedan -= d; } }
  return n;
}
