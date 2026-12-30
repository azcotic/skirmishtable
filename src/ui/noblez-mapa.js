/**
 * Lo que la Peña de Noblez toca y dibuja en el mapa: el marcador de Quemar del Jefe Kema (se propone, se mueve y se confirma con
 * src/ui/colocar.js; hasta «Colocar» no gasta PA) y las áreas de Kortar y de ¡Boom! mientras se deciden. Reglas en src/game/noblez.js.
 */
import { S, WPN } from '../config.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { judgeShot } from '../engine/shots.js';
import { BH, BW, OPS } from '../engine/world.js';
import { puede } from '../game/acciones.js';
import * as P from '../game/noblez.js';
import { T } from '../i18n/es.js';
import { state } from '../state.js';
import { esDeLaIA } from './control.js';
import { proponer } from './colocar.js';
import { empiezaAtaquePN, finAtaquePN, h } from './noblez.js';
import { vista } from './vista.js';

const N = () => T.noblez, px = v => (v * S).toFixed(1);
let quema = null;                                  // { id: el Kema, fin: a quien espera el disparo }
const kema = () => (quema ? OPS.find(o => o.id === quema.id && o.alive) : null);
export const esQuemar = w => !!w && w.rules.includes('Burn*');

// El punto válido más cercano al tocado: a 6″ como mucho, en la dirección del dedo
function ajustar(op, x, y) {
  const d = dist(op.x, op.y, x, y), max = opR(op) + P.ALCANCE.quemar - P.R_QUEMAR, k = d > max ? max / d : 1;
  const r = P.R_QUEMAR;
  return [Math.min(BW - r, Math.max(r, op.x + (x - op.x) * k)), Math.min(BH - r, Math.max(r, op.y + (y - op.y) * k))];
}
const nombres = l => l.map(o => o.id).join(', ');
export const colocacionQuemar = {
  tipo: 'quemar', coste: () => T.colocar.pa(1),
  nombre: () => {
    const op = kema(), p = state.propuesta;
    if (!op || !p) return N().quemar;
    const l = P.queArde(op, p.x, p.y);
    return l.length ? N().arden(nombres(l.filter(o => o.team !== op.team)), nombres(l.filter(o => o.team === op.team))) : N().quemar;
  },
  ajusta: (x, y) => { const op = kema(); return op ? ajustar(op, x, y) : [x, y]; },
  valida: (x, y) => { const op = kema(); return !op ? ' ' : !P.cabeQuemar(op, x, y) ? N().quemarLejos : P.queArde(op, x, y).length ? null : N().quemarNadie; },
  alcance: () => { const op = kema(); return op && { x: op.x, y: op.y, r: opR(op) + P.ALCANCE.quemar }; },
  volver: () => { const q = quema; quema = null; state.mode = null; h.hint(T.ayuda.inicio); if (q) q.fin(); },
  hacer: (x, y) => { const op = kema(), q = quema; quema = null; state.mode = null; if (op) quemarYa(op, x, y).then(q.fin); else if (q) q.fin(); },
};
// El botón Disparar con el perfil de quemar: una promesa que se cumple al resolverlo (o al volver atrás)
export function dispararQuemando(op, blanco = null) {
  if (esDeLaIA(op.team)) { const p = sitioIA(op, blanco); return p ? quemarYa(op, ...p) : Promise.resolve(); }
  return new Promise(fin => {
    quema = { id: op.id, fin };
    state.target = null; state.mode = 'quemarPN';
    vista.aMapa2D(); h.hint(N().quemarPista);
    // propone de entrada el sitio que más enemigos alcanza
    const p = sitioIA(op, blanco) || [op.x, op.y + (op.y < BH / 2 ? 4 : -4)];
    proponer('quemarPN', ...p);
  });
}
// El mejor sitio para el marcador: más enemigos (y cuanto más tocados, mejor) y ningún amigo si se puede
export function sitioIA(op, blanco = null) {
  let mejor = null, m = 0;
  for (const e of OPS.filter(o => P.enMesa(o) && !o.bajoTierra && o.team !== op.team && opGap(op, o) <= P.ALCANCE.quemar + 0.01)) {
    const d = dist(op.x, op.y, e.x, e.y) || 1;
    for (const mas of [0, 0.7, 2]) {
      const [x, y] = ajustar(op, op.x + (e.x - op.x) * (d + mas) / d, op.y + (e.y - op.y) * (d + mas) / d), l = P.queArde(op, x, y);
      const v = l.reduce((s, o) => s + (o.team === op.team ? -1.4 : 1 + (o.wounds <= 6 ? 0.4 : 0) + (blanco && o.id === blanco.id ? 0.5 : 0)), 0);
      if (v > m) { m = v; mejor = [x, y]; }
    }
  }
  return mejor;
}
// Dispara contra todos los que arden, del más cercano al más lejano: a cubierto no están, ofuscados sí pueden estarlo
async function quemarYa(op, x, y) {
  if (!puede(op, 'shoot', OPS).ok) return;
  const arma = P.ARMA.quemar, ojo = { x: op.x, y: op.y, z: op.z || 0, team: op.team, op }, l = P.queArde(op, x, y);
  if (!l.length) return;
  h.snapshot();
  op.ap -= 1; op.used.push('shoot'); op.disparosBatalla = (op.disparosBatalla || 0) + 1;
  op.psiPI = [...(op.psiPI || []), arma]; op.disparadas = [...(op.disparadas || []), arma]; op.usos = { ...(op.usos || {}), [arma]: ((op.usos || {})[arma] || 0) + 1 };
  state.areaPN = { x: op.x, y: op.y, x2: x, y2: y, ids: l.map(o => o.id), de: op.team };
  h.registro(N().logQuemar(op.name, l.map(o => o.name).join(', ')), true, true);
  h.redibujar();
  await empiezaAtaquePN(op, null);
  await h.secuencias(op, { w: arma, at: 'quemar', sinPrincipal: true }, l.map(o => ({ id: o.id, acc: 0, obsc: !!judgeShot(ojo, o).obscured, cover: false })), false, N().quemar);
  state.areaPN = null;
  await finAtaquePN(op, null, { w: arma });
  h.revisar();
}

/* ---------- lo que se sombrea (capasMapa, board.js) ---------- */
const circulo = (x, y, r) => `M${px(x - r)} ${px(y)}a${px(r)} ${px(r)} 0 1 0 ${px(2 * r)} 0a${px(r)} ${px(r)} 0 1 0 ${px(-2 * r)} 0z`;
// La franja entre dos círculos de radios R y r, con los dos dentro
function franja(ax, ay, R, bx, by, r) {
  const d = dist(ax, ay, bx, by);
  if (d < 1e-6) return circulo(ax, ay, Math.max(R, r));
  const nx = -(by - ay) / d, ny = (bx - ax) / d, q = (x, y) => `${px(x)} ${px(y)}`;
  return `M${q(ax + nx * R, ay + ny * R)}L${q(bx + nx * r, by + ny * r)}A${px(r)} ${px(r)} 0 0 0 ${q(bx - nx * r, by - ny * r)}L${q(ax - nx * R, ay - ny * R)}A${px(R)} ${px(R)} 0 0 0 ${q(ax + nx * R, ay + ny * R)}z`;
}
export function capasPN() {
  const out = [], a = state.areaPN, op = kema(), p = state.propuesta;
  const marcar = (ids, de) => { for (const o of OPS.filter(o => ids.includes(o.id))) out.push({ d: circulo(o.x, o.y, opR(o) + 0.18), fill: o.team === de ? '#ffd15c' : '#ff3a1a', opacidad: 0.4, borde: o.team === de ? '#ffd15c' : '#ff5a2a', nombre: 'alcanza-' + o.id }); };
  if (a) {
    out.push({ d: a.x2 === undefined ? circulo(a.x, a.y, a.r) : franja(a.x, a.y, P.R_QUEMAR, a.x2, a.y2, P.R_QUEMAR), fill: '#ff5a2a', opacidad: 0.3, borde: '#ffb04a', nombre: 'area-pn' });
    marcar(a.ids || [], a.de);
  }
  if (op && p && p.modo === 'quemarPN') {
    out.push({ d: franja(op.x, op.y, P.R_QUEMAR, p.x, p.y, P.R_QUEMAR), fill: '#ff5a2a', opacidad: 0.4, borde: '#ffb04a', nombre: 'quemado' });
    marcar(P.queArde(op, p.x, p.y).map(o => o.id), op.team);
  }
  return out;
}
export const armaQuemar = op => op && esQuemar(WPN[op.weapon]);
