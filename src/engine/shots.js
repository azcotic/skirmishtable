/**
 * Valid shots: what an operative standing at an eye point could shoot, and how the
 * current ruleset judges each shot — clear, in cover, obscured, or not a valid target
 * (Concealed in cover, in melee with a friendly, not visible). The 2D map, the 3D table and
 * the side panel all read this while an operative is selected or being dragged.
 */
import { foesNear } from './engage.js';
import { opR } from './geometry.js';
import { G, LEVELS, layerAt } from './grid.js';
import { firmaSegmentos, sightAnalysis } from './sight.js';
import { OPS } from './world.js';
import { RULES } from '../rules/index.js';
import { WPN } from '../config.js';

export const SHOT_KINDS = {
  clear:     {label: "Clear shot",  tag: "CLEAR",     valid: true},
  cover:     {label: "In cover",    tag: "COVER",     valid: true},
  obscured:  {label: "Obscured",    tag: "OBSCURED",  valid: true},
  concealed: {label: "Not a valid target (Conceal + cover)", tag: "CONCEALED", valid: false},
  engaged:   {label: "Not a valid target (in melee with a friendly)", tag: "ENGAGED", valid: false},
  hidden:    {label: "Not visible", tag: "NO LOS",    valid: false},
};

// How high an operative's base stands above the table, and whether it stands on a terrain
// feature with the Vantage Point trait: an upper floor (grid LEVELS) it has climbed onto
// is one. `z` / `vantage` set on the point win. TODO: fire steps (C_STEP cells) aren't
// Vantage Points yet, and sight itself is still judged on the table's 2D grid.
export function standing(p) {
  const z = p.z || 0, l = z ? layerAt(p.x, p.y, z) : 0;
  return {z, vantage: p.vantage !== undefined ? !!p.vantage : !!(l && LEVELS[l - 1].vantage)};
}

// Why the operative at eye {x, y, team, op?} can't take a Shoot action at all, or null:
// it is on Conceal (`{why: "conceal"}`) and its weapon isn't Silent (a Silent weapon can shoot from Conceal),
// or an enemy has it within control range (`{why: "engaged", by}`).
// Reglas que dejan disparar estando en la zona de control de un enemigo, solo contra un enemigo en ella (Ataque contundente del
// Portalacras): (agente) => true. Quien dispara comprueba el blanco (src/game/acciones.js, blancoFueraDeZona).
export const disparaEnZona = [];
export function cannotShoot(eye) {
  const op = eye.op || eye;
  const silenciosa = !!(op.weapon && WPN[op.weapon] && WPN[op.weapon].rules.some(r => r === "Silent"));   // Silenciosa: dispara aunque esté oculto
  if (RULES.orders && op.order === "conceal" && !silenciosa) return {why: "conceal"};
  if (eye.team === undefined) return null;
  const by = foesNear(eye.x, eye.y, eye.team, null, opR(op), eye.z || 0)[0];
  return by && !disparaEnZona.some(f => f(op)) ? {why: "engaged", by} : null;
}

// One shot from eye {x, y, team?, op?} at target {x, y, order}: is the target a valid
// target? Kill Team's steps, in order: an enemy with one of the shooter's friends in its
// control range is in melee, not a valid target; one that isn't visible isn't either. A
// target within 2" is a clear shot (no cover, no obscuring: see sightAnalysis). Further
// away it can be obscured, in cover, or both. In cover on Conceal it isn't a valid target,
// unless the shooter stands on a Vantage Point and the cover is only light terrain. Any
// other target is valid: obscured makes the attack dice suffer, cover gives a cover save,
// (from a Vantage Point, against Conceal: an improved one, `vantage`) and on Engage a Vantage Point at least `vantage.accurate[0]` / `[1]` above the target
// gives the shot Accurate 1 / 2.
// `line` is the sight line that decides the call: a clear line, the cover line through the
// cover or the one through the obscuring terrain; none to a target that isn't visible.
// `obscured` and `save` (a cover save) say what applies if it is shot.
// Reglas que hacen que un blanco cuente como en cobertura aunque no haya terreno (p. ej. Camuflaje cromático):
// (blanco, distancia en pulgadas) => true
export const camuflaje = [];
// Reglas que hacen que un blanco cuente como ofuscado aunque el terreno no lo ofusque (p. ej. el humo):
// (ojo de quien dispara, blanco, distancia en pulgadas, ¿está a cubierto?) => true
export const ofuscado = [];
// Reglas que le quitan al blanco la cobertura de terreno ligero (Inmenso): (blanco) => true
export const sinCoberturaLigera = [];
// Reglas por las que un blanco tras cobertura no es blanco válido, con prioridad sobre Buscadora y terreno aventajado
// (Ezkurridizo del Kanijo; Capa de oscuridad del Chamán): (blanco, distancia en pulgadas) => true, o un código del motivo
// (judgeShot lo deja en `escurridizo`)
export const sinBlancoEnCobertura = [];
// Lo que cambia esas reglas aparte de posiciones y órdenes (un efecto que empieza o se acaba): () => texto. Entra en la
// clave de la memoria de shotsFrom, para que no devuelva blancos de antes.
export const firmaBlancos = [];
// Reglas por las que un blanco con orden de ocultarse tras terreno solo ligero sigue siendo blanco válido (conserva la salvación por
// cobertura): Centinela armado del Trepatumbas (Círculo Canóptico). (blanco) => true
export const validoEnCoberturaLigera = [];
// Reglas que dejan a quien dispara como si estuviera en terreno aventajado y más arriba (Ocelos): (tirador) => pulgadas de más
export const elevado = [];
// Reglas por las que un blanco no es válido desde lejos aunque no esté a cubierto (Ingenio espectral de la Cepasombría):
// (blanco, distancia en pulgadas) => código del motivo | false (judgeShot lo deja en `escurridizo`)
export const noValidoLejos = [];
// Blancos enormes (Red Terror): el terreno de menos de 3″ de alto ni les da cobertura ni los ofusca. (blanco) => true
export const blancoEnorme = [];
// Reglas por las que un blanco no puede estar ofuscado para quien le dispara (Visión multidimensional y 3 fichas de marcador telemétrico de los
// Rastreadores): (tirador, blanco) => true
export const noOfuscable = [];
// Reglas por las que los amigos trabados con el blanco no impiden dispararle (Fuego de apoyo): (tirador, blanco) => true
export const ignoraAmigos = [];
// Blancos a los que solo cubre u ofusca un terreno pesado de 2″ o más que esté por completo en medio (los jinetes exoditas): (blanco) => true
export const coberturaEntera = [];
const BAJOS = /rubble|fire step/i;
export function judgeShot(eye, target) {
  const shooter = eye.op || eye;
  const s = sightAnalysis(eye, target);
  if (blancoEnorme.length && blancoEnorme.some(f => f(target))) {
    if (s.coverBy && BAJOS.test(s.coverBy.id)) { s.coverBy = null; s.hardCover = false; }
    if (s.obscBy && BAJOS.test(s.obscBy.id)) s.obscBy = null;
  }
  if (s.visible && coberturaEntera.length && coberturaEntera.some(f => f(target)) && !(s.entero && (s.hardCover || s.obscBy))) { s.coverBy = null; s.hardCover = false; s.obscBy = null; }
  const sinOfuscar = noOfuscable.some(f => f(shooter, target));
  // Un mismo elemento de terreno no da cobertura y ofusca a la vez: el defensor elige. La app elige por él lo que más lo protege: oculto,
  // la cobertura (así no es blanco válido); trabado, la ofuscación, salvo contra un arma que la ignora.
  if (s.mismo && RULES.obscure && RULES.obscure.notSameAsCover) {
    const w = WPN[shooter.weapon];
    if ((RULES.orders && target.order === "conceal") || (w && w.sinOfuscar) || sinOfuscar) s.obscBy = null;
    else { s.coverBy = null; s.hardCover = false; }
  }
  // the friend in melee with the target: one of the shooter's side within the target's
  // engagement range (never the shooter itself: it is at the eye point)
  const engagedBy = eye.team === undefined || ignoraAmigos.some(f => f(shooter, target)) ? null
    : foesNear(target.x, target.y, target.team, shooter.id ?? null, opR(target), target.z || 0)      // (con su peana de verdad: las hay de hasta 50 mm)
      .find(o => o.team === eye.team && o !== shooter) || null;
  const mas = elevado.reduce((n, f) => n + (f(shooter) || 0), 0), pie = standing(eye), up = mas ? { z: pie.z + mas, vantage: true } : pie;
  const V = RULES.vantage, drop = up.z - standing(target).z;
  const onVantage = !!(V && up.vantage);
  const ligera = !!(s.coverBy && !s.hardCover && sinCoberturaLigera.some(f => f(target)));   // solo terreno ligero: no le sirve
  const inCover = !!(s.visible && ((s.coverBy && !ligera) || camuflaje.some(f => f(target, s.gap))));
  const obscured = !!(s.visible && !sinOfuscar && (s.obscBy || ofuscado.some(f => f(eye, target, s.gap, inCover))));
  const conceal = !!(RULES.orders && target.order === "conceal");
  // a Concealed target in light cover, seen past from a Vantage Point
  const vantage = inCover && conceal && onVantage && !s.hardCover && drop >= V.accurate[0] - 1e-9;   // al menos 2″ más abajo
  const centinela = inCover && conceal && !s.hardCover && !!s.coverBy && validoEnCoberturaLigera.some(f => f(target));
  const lejano = noValidoLejos.map(f => f(target, s.gap)).find(Boolean) || false;
  const escurridizo = lejano || (inCover && (sinBlancoEnCobertura.map(f => f(target, s.gap)).find(Boolean) || false));
  let kind;
  if (engagedBy) kind = "engaged";
  else if (!s.visible) kind = "hidden";
  else if (escurridizo || (inCover && conceal && !vantage && !centinela)) kind = "concealed";
  else kind = obscured ? "obscured" : inCover ? "cover" : "clear";
  const accurate = s.visible && !conceal && onVantage ? V.accurate.filter(h => drop >= h - 1e-9).length : 0;
  const line = !s.visible ? null
             : kind === "concealed" ? (s.coverBy || {}).line || s.clearLine
             : obscured ? (s.obscBy || {}).line || s.clearLine : inCover ? (s.coverBy || {}).line || s.clearLine : s.clearLine;
  return {target, tirador: shooter, kind, sight: s, line, range: Math.max(0, s.gap), engagedBy,
          obscured, inCover, save: inCover, accurate, vantage, escurridizo};
}

// Every live enemy of eye.team, judged from eye. Re-judged only when the eye, any
// operative, the map or the rules change, so a drag that lingers on one landing spot
// stays cheap.
let memo = {g: null, key: null, shots: []};
export function shotsFrom(eye) {
  const foes = OPS.filter(o => o.alive && o.team !== eye.team && !o.bajoTierra);
  const key = RULES.id + "|" + firmaSegmentos() + "|" + firmaBlancos.map(f => f()).join(",") + "|" + eye.x.toFixed(3) + "," + eye.y.toFixed(3) + "," + (eye.z || 0) + "," + (eye.op ? eye.op.id + ":" + eye.op.weapon : "") + "|" +      // (el arma cuenta: ofuscación o cobertura, y ¡Muerte a todos, sí-sí! de la Marea Skaven)
    OPS.map(o => `${o.id}${o.alive ? "" : "x"}@${o.x.toFixed(3)},${o.y.toFixed(3)},${o.z || 0},${o.order},${o.team}`).join(";");
  if (memo.g === G && memo.key === key) return memo.shots;
  memo = {g: G, key, shots: foes.map(o => judgeShot(eye, o))};
  return memo.shots;
}
