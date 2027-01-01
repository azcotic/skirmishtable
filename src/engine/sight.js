/**
 * Line of sight, cover and obscuring, judged on the terrain grid.
 */
import { CTRL } from '../config.js';
import { dist, opGap, opR, perimeterPts } from './geometry.js';
import { C_HEAVY, C_LIGHT, C_OVER, C_STEP, C_WALL, FEATS, G, GRES, gridWalk, LEVELS, SCAN_SLACK, floorAt, layerAt } from './grid.js';
import { BH, BW } from './world.js';
import { RULES } from '../rules/index.js';
import { VOLKUS_PIECES } from '../data/volkus-pieces.js';

// Sight samples sit this far inside a base's edge. A base may press SCAN_SLACK into a
// scanned wall's traced cells, so the samples stay clear of them: a wall the base only
// touches neither blocks a line to it nor gives it cover.
const INSET = 0.02 + SCAN_SLACK;

// Segmentos de cobertura que no están en la cuadrícula del mapa (barricadas del equipo, marcadores de la mesa):
// cada función devuelve [{id, x1, y1, x2, y2, hard}]. Dan cobertura como el terreno (ligero, o pesado si `hard`)
// pero no tapan la vista.
export const segmentosCobertura = [];
export const firmaSegmentos = () => segmentosCobertura.flatMap(f => f()).map(s => `${s.id}:${s.x1.toFixed(2)},${s.y1.toFixed(2)},${s.x2.toFixed(2)},${s.y2.toFixed(2)}`).join(";");
// Punto donde el segmento (ax,ay)-(bx,by) cruza al segmento s, o null
export function cruce(ax, ay, bx, by, s) {
  const rx = bx - ax, ry = by - ay, qx = s.x2 - s.x1, qy = s.y2 - s.y1, den = rx * qy - ry * qx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((s.x1 - ax) * qy - (s.y1 - ay) * qx) / den, u = ((s.x1 - ax) * ry - (s.y1 - ay) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + rx * t, ay + ry * t] : null;
}

// Reglas por las que un agente no puede ser visible para otro, haya terreno o no (Campos de sigilo de las Exoarmaduras XV26):
// (quien mira, a quién, distancia en pulgadas) => código del motivo | false. Quien mira: { x, y, z?, team?, op? } (sin bando, un punto de mira
// cualquiera: cuenta como enemigo). Es el único sitio donde entran: lo consultan sightAnalysis y canSee, y de ahí salen los blancos, los avisos,
// las habilidades que piden «visible», el despliegue automático y la computadora. La zona de control (control.js) va aparte.
export const noVisible = [];
export const invisiblePara = (a, b, gap) => { for (const f of noVisible) { const m = f(a, b, gap ?? opGap(a, b)); if (m) return m; } return null; };

export const sightStop = k => { const c = G.cls[k]; return c === C_WALL || c === C_HEAVY; };
// gridWalk with sightStop, unrolled: proving a target hidden checks hundreds of lines
export function lineBlocked(x1, y1, x2, y2) {
  const {nx, ny, cls} = G, dx = x2 - x1, dy = y2 - y1;
  let i = Math.floor(x1 / GRES), j = Math.floor(y1 / GRES);
  const ie = Math.floor(x2 / GRES), je = Math.floor(y2 / GRES);
  const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const tdx = si ? GRES / Math.abs(dx) : Infinity, tdy = sj ? GRES / Math.abs(dy) : Infinity;
  let tmx = si > 0 ? ((i + 1) * GRES - x1) / dx : si < 0 ? (i * GRES - x1) / dx : Infinity;
  let tmy = sj > 0 ? ((j + 1) * GRES - y1) / dy : sj < 0 ? (j * GRES - y1) / dy : Infinity;
  for (let n = 0; n < 4000; n++) {
    if (i >= 0 && j >= 0 && i < nx && j < ny) { const c = cls[j * nx + i]; if (c === C_WALL || c === C_HEAVY) return true; }
    if (i === ie && j === je) return false;
    if (tmx < tmy) { if (tmx > 1) return false; tmx += tdx; i += si; }
    else { if (tmy > 1) return false; tmy += tdy; j += sj; }
  }
  return false;
}

/* ---------- con alturas ----------
   Si alguno de los dos está en un piso superior, las líneas se trazan en tres dimensiones (Reglas básicas 2024): la visión va de
   la cabeza de quien mira a cualquier parte de la miniatura, y las líneas de cobertura, de peana a peana. Un muro o elemento
   pesado tapa solo hasta su altura; el piso es una losa delgada que tapa lo que la atraviesa. Con los dos en la mesa todo sigue
   midiéndose en el plano, como permiten las reglas. */
export const CABEZA = 1.4;                 // altura de los ojos y de la parte más alta de una miniatura, en pulgadas
const CUERPO = [1.3, 0.7, 0.2], LOSA = 0.5, ALTO_SEGMENTO = 1;
export const conAltura = (a, b) => !!((a.z || 0) || (b.z || 0));
// una línea de (x1, y1) a la altura h1 hasta (x2, y2) a la altura h2: ¿la tapa algo?
export function lineBlocked3D(x1, y1, h1, x2, y2, h2) {
  const {cls, zq} = G; let prev = -1, hPrev = h1, tapa = false;
  const mira = (k, hI, hO) => {
    const c = cls[k], z = zq[k] / 2;
    if (c === C_WALL || c === C_HEAVY) return Math.min(hI, hO) < z - 0.02;
    return c === C_OVER && (hI - z) * (hO - z) < 0;
  };
  gridWalk(x1, y1, x2, y2, (k, t) => {
    const h = h1 + (h2 - h1) * t;
    if (prev >= 0 && mira(prev, hPrev, h)) return (tapa = true);
    prev = k; hPrev = h; return false;
  });
  return tapa || (prev >= 0 && mira(prev, hPrev, h2));
}
const algunaParte = (ax, ay, ha, bx, by, zb) => CUERPO.some(h => !lineBlocked3D(ax, ay, ha, bx, by, zb + h));
// la planta en la que está cada uno: su propio piso es terreno ligero y no sobresale por encima de sus pies
const plantaDe = o => { const l = o.z ? layerAt(o.x, o.y, o.z) : 0; return l ? LEVELS[l - 1] : null; };

const pieza = f => f && f.pi !== undefined ? VOLKUS_PIECES.names[f.piece] : null;
// Escalones de tiro (Volkus): son terreno aventajado de la Fortaleza en la que están. Los elementos unidos al escalón en el que
// está `o` (el escalón y su Fortaleza), o [] si no está en uno.
const ESCALON_PEGADO = 3;            // celdas de separación máxima entre el escalón y su Fortaleza
let escalones = { de: null, m: new Map() };
function unidosAlEscalon(o) {
  if (o.z) return [];
  const {nx, ny, cls, fid} = G, i = Math.floor(o.x / GRES), j = Math.floor(o.y / GRES);
  if (i < 0 || j < 0 || i >= nx || j >= ny || cls[j * nx + i] !== C_STEP) return [];
  if (escalones.de !== G) escalones = { de: G, m: new Map() };
  const id = fid[j * nx + i];
  if (escalones.m.has(id)) return escalones.m.get(id);
  const s = new Set([id]);
  for (let k = 0; k < G.n; k++) if (fid[k] === id && cls[k] === C_STEP) {
    const x = k % nx, y = k / nx | 0;
    for (let b = Math.max(0, y - ESCALON_PEGADO); b <= Math.min(ny - 1, y + ESCALON_PEGADO); b++)
      for (let a = Math.max(0, x - ESCALON_PEGADO); a <= Math.min(nx - 1, x + ESCALON_PEGADO); a++) if (pieza(FEATS[fid[b * nx + a]]) === 'Stronghold') s.add(fid[b * nx + a]);
  }
  const r = [...s].map(n => FEATS[n]);
  escalones.m.set(id, r);
  return r;
}
// Line-of-sight analysis between two operatives (Kill Team 2024 style). Cover lines run
// from any one point of the attacker's base to every part of the target's base, straight
// through terrain. Walls and heavy terrain block sight; light doesn't. Visible: some cover
// line is unblocked. A target within `cover.voidWithin` of the attacker (Kill Team: 2") is
// neither obscured nor in cover. Further away: obscured when a cover line crosses
// sight-blocking terrain far from both operatives (Kill Team: more than 1" from the
// attacker's base and more than 2" from the target's); in cover when a cover line crosses
// terrain close to the target (Kill Team: within 1"). Other operatives never give cover,
// block sight or obscure. The target must be visible before
// any cover line is drawn, and the lines start from a base point that can see it: of
// those, the attacker picks the one that suits it best: not obscured first, then not in
// cover, then in light rather than heavy cover. Distances come from the ruleset. Judged
// cell by cell, so a nooked operative gets cover from the actual wall beside it, not a
// whole building.
export function sightAnalysis(a, b) {
  // un agente bajo tierra (Mántifex) no está en la mesa: ni ve ni se le ve
  if (b.bajoTierra || a.bajoTierra || (a.op && a.op.bajoTierra && a.x < -20)) return {visible: false, gap: 99, coverBy: null, obscBy: null, hardCover: false, from: [a.x, a.y], clearLine: null};
  const rA = opR(a), rB = opR(b);
  const aPts = perimeterPts(a, 16, rA - INSET), bPts = perimeterPts(b, 24, rB - INSET);
  const gap = opGap(a, b), half = GRES / 2, nx = G.nx;
  const invisible = invisiblePara(a, b, gap);
  if (invisible) return {visible: false, invisible, gap, coverBy: null, obscBy: null, hardCover: false, from: aPts[0], clearLine: null};
  const { cover } = RULES, far = gap > cover.voidWithin, obscure = far && RULES.obscure;
  const segs = far ? segmentosCobertura.flatMap(f => f(a, b)) : [], segPorId = new Map(segs.map(s => [s.id, s]));
  const alto = conAltura(a, b), za = a.z || 0, zb = b.z || 0, La = alto ? plantaDe(a) : null, Lb = alto ? plantaDe(b) : null;
  // el terreno pesado unido al piso en el que está cualquiera de los dos no ofusca
  const unidos = [La, Lb].filter(Boolean).map(L => FEATS[L.fid]).concat(unidosAlEscalon(a), unidosAlEscalon(b)), unido = fid => { const f = FEATS[fid]; return !!f && unidos.some(u => u && (u === f || (u.pi !== undefined && u.pi === f.pi))); };
  // la muralla de arriba de una Ruina grande es terreno ligero (la de una Fortaleza, pesado)
  const ruinaDe = Lb && pieza(FEATS[Lb.fid]) === 'Large ruin' ? FEATS[Lb.fid].pi : -1;
  // Visible: any one unblocked line (each walk stops at the first wall). Not visible
  // means nothing else to judge.
  const eyeAt = seeFrom(aPts, bPts, za, zb);
  if (eyeAt < 0) return {visible: false, gap, coverBy: null, obscBy: null, hardCover: false, from: aPts[0], clearLine: null};
  // Walk every cover line from (ax, ay) end to end. visit(kind, fid, cx, cy, d, line)
  // hears each cover / obscuring cell, when given. Gives up (null) as soon as this point
  // can no longer beat `rival`.
  const rank = r => (r.obsc ? 4 : 0) + (r.cover ? 2 : 0) + (r.hard ? 1 : 0);
  const lost = (r, q) => q && rank(r) >= rank(q);
  const linesFrom = (ax, ay, visit, rival) => {
    const r = {ax, ay, clear: 0, cover: false, hard: false, obsc: false, clearTo: null, duras: 0};
    for (const [bx, by] of bPts) {
      if (rival && (r.obsc || r.cover) && lost(r, rival)) return null;
      let blocked = alto && !algunaParte(ax, ay, za + CABEZA, bx, by, zb), dura = false;
      gridWalk(ax, ay, bx, by, (k, t) => {
        let c = G.cls[k];
        if (alto) {     // ¿la línea de peana a peana pasa por dentro del terreno, o por encima?
          if (c < C_WALL || (c > C_LIGHT && c !== C_OVER)) return false;
          const x = (k % nx + 0.5) * GRES, y = ((k / nx | 0) + 0.5) * GRES, h = za + (zb - za) * t;
          const L = La && floorAt(La, x, y) ? La : Lb && floorAt(Lb, x, y) ? Lb : null, top = L ? L.z : G.zq[k] / 2;
          if (h >= top - 0.02 || (c === C_OVER && h < top - LOSA)) return false;
          if (L || c === C_OVER || (ruinaDe >= 0 && (FEATS[G.fid[k]] || {}).pi === ruinaDe)) c = C_LIGHT;
        } else if (c < C_WALL || c > C_LIGHT) return false;
        if (c !== C_LIGHT && !alto) blocked = true;
        if (c !== C_LIGHT && G.zq[k] >= 4) dura = true;
        const cx = (k % nx + 0.5) * GRES, cy = ((k / nx | 0) + 0.5) * GRES;
        const dB = dist(cx, cy, b.x, b.y) - rB - half;
        if (far && dB <= cover.range + 1e-9) {
          r.cover = true; if (c !== C_LIGHT) r.hard = true;
          if (visit) visit("cov", G.fid[k], cx, cy, dB, bx, by);
        }
        if (c !== C_LIGHT && obscure && !(unidos.length && unido(G.fid[k]))) {
          const dA = dist(cx, cy, a.x, a.y) - rA - half;
          if (dA > obscure.fromShooter && dB > obscure.fromTarget) { r.obsc = true; if (visit) visit("obs", G.fid[k], cx, cy, Math.min(dA, dB), bx, by); }
        }
        return false;
      });
      if (far) for (const s of segs) {
        const p = cruce(ax, ay, bx, by, s);
        if (!p) continue;
        const dB = dist(p[0], p[1], b.x, b.y) - rB;
        if (dB > cover.range + 1e-9) continue;
        if (alto && za + (zb - za) * dist(ax, ay, p[0], p[1]) / (dist(ax, ay, bx, by) || 1) >= ALTO_SEGMENTO) continue;   // la línea pasa por encima
        r.cover = true; if (s.hard) r.hard = true;
        if (visit) visit("cov", s.id, p[0], p[1], Math.max(0, dB), bx, by);
      }
      if (dura) r.duras++;
      if (!blocked) { r.clear++; if (!r.clearTo) r.clearTo = [bx, by]; }
    }
    return r;
  };
  // the attacker's pick, among the points that can see the target (at least one clear
  // line): try the point found above first, then the rest
  let best = null;
  for (let n = 0; n < aPts.length; n++) {
    const [ax, ay] = aPts[(eyeAt + n) % aPts.length];
    const r = linesFrom(ax, ay, null, best);
    if (r && r.clear && (!best || !lost(r, best))) best = r;
    if (!best.obsc && !best.cover) break;               // nothing beats an unhindered point
  }
  // one actual unblocked sight line from the chosen point, for drawing/explaining
  const clearLine = [[best.ax, best.ay], best.clearTo];
  // the chosen point again, now noting which terrain feature gave cover / obscured and
  // the cover line that crossed it nearest the target
  const cov = new Map(), obs = new Map();
  if (best.cover || best.obsc) linesFrom(best.ax, best.ay, (which, fid, x, y, d, bx, by) => {
    const m = which === "cov" ? cov : obs, e = m.get(fid);
    if (!e) m.set(fid, {x0: x, y0: y, x1: x, y1: y, d, at: [x, y], to: [bx, by]});
    else {
      e.x0 = Math.min(e.x0, x); e.y0 = Math.min(e.y0, y); e.x1 = Math.max(e.x1, x); e.y1 = Math.max(e.y1, y);
      if (d < e.d) { e.d = d; e.at = [x, y]; e.to = [bx, by]; }
    }
  });
  const pick = m => {
    let bf = -1, be = null;
    for (const [fid, e] of m) if (!be || e.d < be.d) { bf = fid; be = e; }
    if (!be) return null;
    const line = [[best.ax, best.ay], be.to];
    const sg = segPorId.get(bf);   // una barricada: se resalta entera y se nombra por su tipo
    const f = sg ? {id: sg.nombre || "terrain", kind: "wall"} : FEATS[bf] || {id: "terrain", kind: "wall"};
    if (sg) return {id: f.id, kind: f.kind, x: Math.min(sg.x1, sg.x2) - 0.15, y: Math.min(sg.y1, sg.y2) - 0.15,
                    w: Math.abs(sg.x2 - sg.x1) + 0.3, h: Math.abs(sg.y2 - sg.y1) + 0.3, at: be.at, line};
    return {id: f.id, kind: f.kind, x: be.x0 - half, y: be.y0 - half, w: be.x1 - be.x0 + GRES, h: be.y1 - be.y0 + GRES,
            at: be.at, line};
  };
  // hardCover: some of the cover is heavy terrain or a wall, not just light terrain
  // mismo: lo único que le da cobertura es también lo único que lo ofusca (judgeShot: el defensor se queda con una de las dos)
  const mismo = cov.size === 1 && obs.size === 1 && cov.has([...obs.keys()][0]);
  // entero: todas las líneas cruzan terreno pesado de 2″ o más (los jinetes exoditas: src/engine/shots.js, coberturaEntera)
  return {visible: true, gap, mismo, entero: best.duras >= bPts.length, coverBy: pick(cov), obscBy: pick(obs), hardCover: best.hard, from: za ? [best.ax, best.ay, za] : [best.ax, best.ay], clearLine};
}
// The sight cone from one attacker point (ax, ay) to the whole of b's base, for drawing:
// n + 1 rays fanned between the two tangents to b's base. Each ray has its direction
// (ux, uy), the distance at which it leaves the far side of the base (`far`) and, when a
// wall or heavy terrain stops it before it reaches the base, the distance to that (`stop`,
// else null). Null when the point is inside b's base.
export function sightCone(ax, ay, b, n = 32, za = 0) {
  const R = opR(b), dx = b.x - ax, dy = b.y - ay, d = Math.hypot(dx, dy);
  if (d <= R + 1e-6) return null;
  const th = Math.atan2(dy, dx), al = Math.asin(R / d), rays = [];
  for (let i = 0; i <= n; i++) {
    const a = th - al + 2 * al * i / n, ux = Math.cos(a), uy = Math.sin(a);
    const p = dx * ux + dy * uy, h = Math.sqrt(Math.max(0, R * R - d * d + p * p)), near = p - h;
    let stop = null;
    if (za || b.z) {     // con alturas: se corta donde el terreno llega hasta la línea de los ojos a la miniatura
      const h1 = za + CABEZA, h2 = (b.z || 0) + CUERPO[0];
      if (lineBlocked3D(ax, ay, h1, ax + ux * near, ay + uy * near, h2)) gridWalk(ax, ay, ax + ux * near, ay + uy * near, (k, t) => {
        const c = G.cls[k], h = h1 + (h2 - h1) * t, z = G.zq[k] / 2;
        return ((c === C_WALL || c === C_HEAVY) && h < z) || (c === C_OVER && Math.abs(h - z) < 0.1) ? (stop = t * near, true) : false;
      });
    } else
    gridWalk(ax, ay, ax + ux * near, ay + uy * near, (k, t) => sightStop(k) && (stop = t * near, true));
    rays.push({ux, uy, far: p + h, stop});
  }
  return rays;
}
// The blocked parts of a sight cone, as polygons ([[x, y], ...]): each run of rays that
// terrain stops, from where they stop to the far side of the target's base. A run reaches
// half way to the clear ray on each side, where the shadow's edge lies.
export function coneShadows(ax, ay, rays) {
  const out = [], at = (r, d) => [ax + r.ux * d, ay + r.uy * d];
  for (let i = 0; i < rays.length; i++) {
    if (rays[i].stop === null) continue;
    let j = i;
    while (j + 1 < rays.length && rays[j + 1].stop !== null) j++;
    const run = rays.slice(i, j + 1);
    if (i > 0) run.unshift(midRay(rays[i - 1], rays[i]));
    if (j < rays.length - 1) run.push(midRay(rays[j], rays[j + 1]));
    out.push([...run.map(r => at(r, r.stop)), ...run.reverse().map(r => at(r, r.far))]);
    i = j;
  }
  return out;
}
// the ray half way between two neighbours, stopped where the stopped one of them is
function midRay(r, s) {
  const ux = r.ux + s.ux, uy = r.uy + s.uy, l = Math.hypot(ux, uy);
  return {ux: ux / l, uy: uy / l, far: (r.far + s.far) / 2, stop: r.stop ?? s.stop};
}
// Index of the first attacker point with an unblocked line to some target point, or -1.
function seeFrom(aPts, bPts, za = 0, zb = 0) {
  if (za || zb) return aPts.findIndex(([ax, ay]) => bPts.some(([bx, by]) => algunaParte(ax, ay, za + CABEZA, bx, by, zb)));
  for (let i = 0; i < aPts.length; i++) for (const [bx, by] of bPts)
    if (!lineBlocked(aPts[i][0], aPts[i][1], bx, by)) return i;
  return -1;
}
// Just the visibility test of sightAnalysis: can a see any part of b's base?
export function canSee(a, b) {
  if (invisiblePara(a, b)) return false;
  return seeFrom(perimeterPts(a, 16, opR(a) - INSET), perimeterPts(b, 24, opR(b) - INSET), a.z || 0, b.z || 0) >= 0;
}
export function inControlRange(a, b) {
  if (opGap(a,b) > CTRL) return false;
  // visible check (coarse): any clear line
  return canSee(a, b);
}
// Subtle shadow-cast visibility: sight-blocking terrain (walls & heavy) casts
// shadows from the operative's position; enemies with a clear sight line get a halo.
// What the eye point sees: rays cast through the terrain grid until they hit a wall or
// heavy terrain cell (or the board edge). Everything outside that polygon is shaded.
export function visibilityPolygon(fx, fy) {
  const N = 720, pts = [];
  let hitT = 1;
  const stop = (k, t) => { const c = G.cls[k]; if (c === C_WALL || c === C_HEAVY) { hitT = t; return true; } return false; };
  for (let n = 0; n < N; n++) {
    const ang = 2 * Math.PI * n / N, dx = Math.cos(ang), dy = Math.sin(ang);
    let t = Infinity;
    if (dx > 1e-9) t = Math.min(t, (BW - fx) / dx); else if (dx < -1e-9) t = Math.min(t, -fx / dx);
    if (dy > 1e-9) t = Math.min(t, (BH - fy) / dy); else if (dy < -1e-9) t = Math.min(t, -fy / dy);
    const ex = fx + dx * t, ey = fy + dy * t;
    hitT = 1;
    gridWalk(fx, fy, ex, ey, stop);
    pts.push([fx + (ex - fx) * hitT, fy + (ey - fy) * hitT]);
  }
  return pts;
}

// la altura del piso superior en cada celda (0 = no hay), una vez por mapa
let pisos = { de: null, z: null };
function pisosDe() {
  if (pisos.de === LEVELS) return pisos.z;
  const {nx, ny} = G, z = new Float32Array(nx * ny);
  for (const L of LEVELS) for (let j = 0; j < L.h; j++) for (let i = 0; i < L.w; i++) if (L.floor[j * L.w + i]) { const a = L.i0 + i, b = L.j0 + j; if (a >= 0 && b >= 0 && a < nx && b < ny) z[b * nx + a] = L.z; }
  pisos = { de: LEVELS, z };
  return z;
}
// Lo que se ve desde (fx, fy) a la altura z, para dibujarlo cuando hay pisos superiores: por cada rayo, los tramos [d0, d1] en los
// que se vería a alguien de pie. En los pisos, a alguien encima del piso; en el resto, a alguien en la mesa (si quien mira también
// está en la mesa, cualquier muro lo tapa, igual que en sightAnalysis).
export function tramosVisibles(fx, fy, z = 0, N = 900) {
  const {nx, ny, cls, zq} = G, E = z + CABEZA, out = [], paso = GRES;
  const piso = pisosDe();
  for (let n = 0; n < N; n++) {
    const ang = 2 * Math.PI * n / N, ux = Math.cos(ang), uy = Math.sin(ang), tramos = [];
    let cuesta = -Infinity, plano = false, ini = null;    // cuesta: la línea más alta que ya tapó algo
    let d = 0;
    for (; ; d += paso) {
      const x = fx + ux * d, y = fy + uy * d;
      if (x < 0 || y < 0 || x >= BW || y >= BH) break;
      const k = Math.floor(y / GRES) * nx + Math.floor(x / GRES), c = cls[k], top = zq[k] / 2, p = piso[k];
      const solido = c === C_WALL || c === C_HEAVY;
      if (solido && !p) plano = true;
      const s = d < 0.05 ? -Infinity : ((p || 0) + CUERPO[0] - E) / d;
      const ve = z === 0 && !p ? !plano && !solido : (p || !solido || top < 0.6) && s >= cuesta;
      if (ve && ini === null) ini = d;
      if (!ve && ini !== null) { tramos.push([ini, d]); ini = null; }
      if (d >= 0.05 && (solido || (c === C_OVER && top <= E))) cuesta = Math.max(cuesta, (top - E) / d);
      if (solido && p) plano = true;
    }
    if (ini !== null) tramos.push([ini, d]);
    out.push({ ux, uy, tramos });
  }
  return out;
}
