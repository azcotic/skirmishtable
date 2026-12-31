/**
 * Reglas de las Exoarmaduras XV26 Sigilo (sin DOM). Textos en src/i18n/es.js (T.xv26); perfiles en src/data/teams/xv26-sigilo.js; tiradas,
 * ventanas, ardides y equipo en src/ui/xv26.js; lo que se toca y se dibuja en el mapa en src/ui/xv26-mapa.js; la computadora en src/ui/xv26-ia.js.
 *
 * Con nuestras palabras:
 *  - Campos de sigilo: un agente suyo con orden de ocultarse no es visible para un enemigo a más de 3″, haya terreno o no. Entra en un solo
 *    sitio, `noVisible` de src/engine/sight.js. A 3″ o menos todo es normal, y Cargar contra él no pide verlo.
 *  - Kauyon: Certera al disparar según dónde esté el blanco (kauyon): 1 a 3″ o menos de tu territorio, 2 en él, 3 a 3″ o menos de tu zona de
 *    descenso. Por el Bien Supremo (Shas'vre en la mesa y dos amigos caídos que no sean drones) suma 1, hasta 3.
 *  - Marcado: un enemigo que es blanco válido del Designador o del MV75, o que ven y está a 2″ o menos del marcador de Emboscada.
 *  - Baliza: un marcador de misión más ({ tipo: 'baliza' } en las cargas de src/game/misiones.js): se recoge, se deja y se suelta igual.
 *  - Marcas del agente: libreXV (Controlador de Dron), fotonesXV, telemetriaXV (Marcador telemétrico concentrado), vinculoXV, fantasmal,
 *    selectorXV (reacciona con Selectores: solo dispara), multiXV y telemetriaAhora (solo esa acción de Disparar).
 *
 * SUPUESTOS:
 *  - «En tu territorio» y «a 3″ o menos de…» se miden desde la peana: basta con que una parte llegue.
 *  - Contramedidas de oleada holográfica no se suma a estar ofuscado, tampoco si unos Filtros solnegro perdonan el éxito del ofuscado.
 *  - Cazadores pacientes vale al disparar y al combatir (atacando), no al contraatacar.
 *  - Interferir sistemas es un cambio de LPA como los demás de la app: no se acumula con estar aturdido, y quien los ignora lo ignora.
 *  - El Neutralizador y el Faro Celeste se ven y están a 0″ de sí mismos: el Pack de sensores y las bengalas también les valen a ellos.
 *  - El marcador de Emboscada va a la altura de la mesa. La Baliza se coloca donde está el agente (como los demás marcadores de la app).
 *  - Que el disco de arriba sea la «cabeza» de los drones no se tiene en cuenta: todos los agentes miran desde la misma altura.
 *  - Con Selectores (o el Infiltrador oculto) solo se ofrece reaccionar a quien de verdad tenga algo que hacer.
 */
import { WPN } from '../config.js';
import { ajustesArma, ignoraLesionImpactar, ignoraLesionMove, reduceMove } from '../engine/dice.js';
import { dist, opGap, opR } from '../engine/geometry.js';
import { clearAt, onLayer } from '../engine/grid.js';
import { distanciaAZona } from '../engine/deploy.js';
import { aplExtraObjetivo, ajusteAplTotal } from '../engine/objetivos.js';
import { SHOT_KINDS, firmaBlancos, judgeShot, ofuscado } from '../engine/shots.js';
import { noVisible, sightAnalysis } from '../engine/sight.js';
import { BH, BW, DROPZONES, KINDS, MAP, OBJECTIVES, OPS } from '../engine/world.js';
import { OBJ_R } from '../config.js';
import { XV26_SIGILO } from '../data/teams/xv26-sigilo.js';
import { enTerritorio, geometria } from './misiones.js';

export const COMANDO = XV26_SIGILO;
export const ALCANCE_SIGILO = 3, ALCANCE_VINCULO = 6, ALCANCE_BENGALA = 3, ALCANCE_PACK = 8, ALCANCE_PACK_AMIGOS = 3, ALCANCE_EMBOSCADA = 2;
export const R_BALIZA = 0.4;               // como los demás marcadores de misión (unos 20 mm)
export const ARMA_BARRIDO = 'Cañón rotativo (barrido)';
export const ARDID_XV = {
  cazadores: 'Cazadores pacientes', vinculos: 'Vínculos de unidad', emboscada: 'Preparar emboscada', oleada: 'Contramedidas de oleada holográfica',
  retro: 'Retropropulsores vectorizados', fantasmal: 'Camuflaje fantasmal', propulsores: 'Propulsores al máximo', salvamento: 'Protocolos de salvamento',
};
const A = ARDID_XV;

export const esXV = op => !!op && (KINDS[op.kind] || {}).comando === COMANDO;
export const claveXV = op => esXV(op) ? KINDS[op.kind].clave : null;
export const esDronXV = op => esXV(op) && (KINDS[op.kind].palabras || []).includes('dron');
export const xvNoDron = op => esXV(op) && !esDronXV(op);
export const enMesa = o => !!o && o.alive && o.deployed !== false && !o.bajoTierra;
export const juegaXV = s => OPS.some(o => o.team === s && esXV(o));
export const suyos = s => OPS.filter(o => enMesa(o) && o.team === s && esXV(o));
export const rivales = s => OPS.filter(o => enMesa(o) && o.team !== s);
export const deClave = (s, k) => suyos(s).find(o => claveXV(o) === k) || null;

let tray = null;
export const conectarReglasXV = t => { tray = t; };
export const activoXV = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
export const equipoXV = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
export const usadoPI = (k, s) => !!tray && (tray[k] || [])[s] === tray.tp;
export const marcarPI = (k, s) => { tray[k] = [0, 1].map(i => i === s ? tray.tp : (tray[k] || [])[i] ?? null); };

/* ---------- Campos de sigilo ---------- */
noVisible.push((a, b, gap) => gap > ALCANCE_SIGILO + 1e-9 && b.order === 'conceal' && a.team !== b.team && esXV(b) ? 'sigilo' : false);
export const enSigilo = op => esXV(op) && op.order === 'conceal';
export const ojo = o => ({ x: o.x, y: o.y, z: o.z || 0, team: o.team, op: o });
export const ve = (a, b) => a.id === b.id || sightAnalysis(ojo(a), b).visible;

/* ---------- Kauyon y Por el Bien Supremo ---------- */
const zonaDe = s => DROPZONES.find(d => d.team === s) || DROPZONES[s];
const caidos = s => OPS.filter(o => o.team === s && xvNoDron(o) && !o.alive && o.deployed !== false && !o.escapo).length;
export const bienSupremo = s => caidos(s) >= 2 && !!deClave(s, 'shasvre');
// Certera que da la posición de `e` contra el bando `s`, sin Por el Bien Supremo
export function posicionKauyon(s, e) {
  if (DROPZONES.length < 2 || !e) return 0;
  const R = opR(e), z = zonaDe(s), g = geometria(BW, BH, DROPZONES);
  if (Math.min(...[z, ...(z.mas || [])].map(q => distanciaAZona(e.x, e.y, q))) - R <= 3 + 1e-9) return 3;
  return enTerritorio(g, s, e.x, e.y, -R) ? 2 : enTerritorio(g, s, e.x, e.y, -R - 3) ? 1 : 0;
}
export function kauyon(s, e) { const n = posicionKauyon(s, e); return n ? Math.min(3, n + (bienSupremo(s) ? 1 : 0)) : 0; }

/* ---------- marcador de Emboscada ---------- */
export const R_EMBOSCADA = 0.394;          // 20 mm
export const marcaEmboscada = s => ((tray && tray.marcadores) || []).find(m => m.tipo === 'emboscadaXV' && m.equipo === s) || null;
export const juntoAEmboscada = (s, e) => { const m = marcaEmboscada(s); return !!m && !(e.z > 1) && dist(e.x, e.y, m.x, m.y) - opR(e) - m.r <= ALCANCE_EMBOSCADA + 1e-9; };
// Por qué no se puede poner ahí ('territorio' | 'enemigo' | 'terreno'), o null
export function motivoEmboscada(s, x, y) {
  if (!enTerritorio(geometria(BW, BH, DROPZONES), s, x, y, R_EMBOSCADA)) return 'territorio';
  if (x < R_EMBOSCADA || y < R_EMBOSCADA || x > BW - R_EMBOSCADA || y > BH - R_EMBOSCADA || onLayer(0, () => clearAt(x, y)) < R_EMBOSCADA - 0.05) return 'terreno';
  return rivales(s).some(e => dist(e.x, e.y, x, y) - opR(e) - R_EMBOSCADA <= ALCANCE_EMBOSCADA + 1e-9) ? 'enemigo' : null;
}
let memoE = { clave: '', l: [] };
export function sitiosEmboscada(s) {
  const clave = [MAP && MAP.name, BW, BH, s, rivales(s).map(e => `${e.x.toFixed(1)},${e.y.toFixed(1)}`).join(';')].join('|');
  if (memoE.clave === clave) return memoE.l;
  const l = [];
  for (let y = 0.5; y < BH; y += 0.5) for (let x = 0.5; x < BW; x += 0.5) if (!motivoEmboscada(s, x, y)) l.push([x, y]);
  memoE = { clave, l };
  return l;
}

/* ---------- Marcador telemétrico ---------- */
const firma = () => (tray ? tray.tp : 0) + '|' + OPS.map(o => `${o.id}${o.alive ? '' : 'x'}${o.x.toFixed(2)},${o.y.toFixed(2)},${o.z || 0}${o.order[0]}${o.reacciono ? 'r' : ''}`).join(';') + firmaBlancos.map(f => f()).join();
let memo = { clave: '', v: new Map() };
const recordar = (k, f) => {
  const clave = firma();
  if (memo.clave !== clave) memo = { clave, v: new Map() };
  if (!memo.v.has(k)) memo.v.set(k, f());
  return memo.v.get(k);
};
// Quién lo marca para el bando `s`: el Designador o el MV75, o null
export function marcadoPor(s, e) {
  if (!enMesa(e) || e.team === s) return null;
  const punteros = suyos(s).filter(o => ['designador', 'telemetrico'].includes(claveXV(o)));
  if (!punteros.length) return null;
  const m = marcaEmboscada(s);
  return recordar(`m${s}${e.id}${m ? m.x + ',' + m.y : ''}`, () => punteros.find(o => { const j = judgeShot(ojo(o), e); return SHOT_KINDS[j.kind].valid || (j.sight.visible && juntoAEmboscada(s, e)); }) || null);
}
// Marcador telemétrico concentrado: ¿queda el efecto de este bando sobre `e`?
export const telemetriaDe = (s, e) => !!(tray && e && e.telemetriaXV && e.telemetriaXV.tp === tray.tp && e.telemetriaXV.team === s);

/* ---------- las armas ---------- */
const base = r => r.replace(/ \d+\+?$/, '');
const con = (w, r) => w.rules.some(x => base(x) === base(r)) ? w : { ...w, rules: [...w.rules, r] };
// Electrobengalas: { faro, a: quién dispara, tp } mientras dura esa acción
export const bengalaCubre = (a, b) => {
  const f = tray && tray.bengalaXV, op = f && a && f.a === a.id && OPS.find(o => o.id === f.faro);
  return !!op && enMesa(op) && esXV(b) && b.team === op.team && a.team !== b.team && opGap(op, b) <= ALCANCE_BENGALA + 1e-9 && opGap(a, b) > 2 + 1e-9 && ve(op, b);
};
ofuscado.push((mira, b) => !!tray && !!tray.bengalaXV && bengalaCubre(mira.op || mira, b));
firmaBlancos.push(() => tray && tray.bengalaXV ? 'be' + tray.bengalaXV.a : '');
ajustesArma.push((w, a, b, modo) => {
  if (!w || !tray || (!esXV(a) && !esXV(b))) return w;
  let x = w;
  const contra = !!b && !!a && a.team !== b.team;
  if (esXV(a) && contra) {
    const usado = !b.ready, distancia = modo === 'disparo' && w.type === 'R';
    if (usado && activoXV(a.team, A.cazadores) && (distancia || (modo === 'combate' && w.type === 'M'))) { x = con(x, 'Balanced'); if (distancia) x = con(x, 'Saturate'); }
    if (distancia) {
      const k = kauyon(a.team, b), ya = x.rules.find(r => /^Accurate \d/.test(r));
      if (k && !(ya && parseInt(ya.slice(9), 10) >= k)) x = { ...x, rules: [...x.rules.filter(r => r !== ya), `Accurate ${k}`] };
      if (marcadoPor(a.team, b)) x = con(x, 'Severe');
      if (a.telemetriaAhora && !w.granada) x = { ...x, hit: Math.max(2, x.hit - 1) };
      if (equipoXV(a.team, 'filtrosXV')) x = { ...x, filtros: true };
    }
  }
  if (esXV(b) && contra && modo === 'disparo' && w.type === 'R') {
    if (activoXV(b.team, A.oleada) && opGap(a, b) > 6 + 1e-9) x = { ...x, holo: true };
    if (tray.bengalaXV && bengalaCubre(a, b) && x.rules.some(r => /^Piercing/.test(r))) x = { ...x, rules: x.rules.filter(r => !/^Piercing/.test(r)) };
  }
  return x;
});
// El arma en barrido con los Multiapuntadores: Ráfaga 2″ o 3″
export const conRafaga = (w, d) => ({ ...w, rules: w.rules.map(r => /^Torrent /.test(r) ? `Torrent ${d}"` : r) });

/* ---------- Vínculos de unidad ---------- */
export const conVinculo = op => xvNoDron(op) && activoXV(op.team, A.vinculos) && suyos(op.team).some(o => o !== op && xvNoDron(o) && opGap(o, op) <= ALCANCE_VINCULO + 1e-9 && ve(o, op));
const vinculo = (op, que) => !!op && !!op.vinculoXV && op.vinculoXV.que === que && op.vinculoXV.act === (op.activaciones || 0) && op.ready;
ignoraLesionMove.push(op => vinculo(op, 'mover'));
ignoraLesionImpactar.push(op => vinculo(op, 'impactar'));

/* ---------- drones ---------- */
export const libreXV = op => esDronXV(op) && op.libreXV === (op.activaciones || 0);      // Controlador de Dron: hasta acabar su siguiente activación
aplExtraObjetivo.push(op => esDronXV(op) && !libreXV(op) ? -1 : 0);
export const quitarGranadas = (ops, esGranada) => {   // no usa armas que no estén en su ficha
  for (const o of ops) if (esDronXV(o)) { o.weapons = o.weapons.filter(k => !esGranada(k)); if (!o.weapons.includes(o.weapon)) o.weapon = o.weapons[0]; delete o.granadas; }
};

/* ---------- granada de fotones ---------- */
export const conFotones = op => !!op && op.fotonesXV === (op.activaciones || 0) && op.fotonesXV !== undefined;
reduceMove.push(op => conFotones(op) ? 2 : 0);

/* ---------- Interferidores de redes ---------- */
// tray.interferidorXV[s] = { tp, id: el marcador elegido (objetivo, u otro marcador de misión) }
export const interferido = s => { const i = tray && (tray.interferidorXV || [])[s]; return i && i.tp === tray.tp ? i.id : null; };
ajusteAplTotal.push((s, quienes, marcador) => {
  const r = 1 - s, id = marcador && interferido(r);
  if (!id || (marcador.id !== id && marcador.obj !== id)) return 0;
  const mios = suyos(r);
  return quienes.some(e => mios.some(o => opGap(o, e) <= 3 + 1e-9)) ? -1 : 0;
});

/* ---------- la baliza ---------- */
export const balizaDe = (m, s) => ((m && m.cargas) || []).find(c => c.tipo === 'baliza' && c.dueno === s) || null;
export const objetivosCerca = c => OBJECTIVES.filter(o => dist(o.x, o.y, c.x, c.y) - OBJ_R - R_BALIZA <= 6 + 1e-9).length;

/* ---------- reaccionar con orden de ocultarse ---------- */
const alcance = w => { const r = w.rules.find(x => /^Range /.test(x)); return r ? parseFloat(r.slice(6)) : Infinity; };
// ¿Tiene a quién disparar, si se pusiera en trabarse ahora mismo? (sin contar granadas ni la bomba, que no cambia nada)
export function tieneTiro(op) {
  return recordar('t' + op.id, () => {
    const armas = op.weapons.map(k => WPN[k]).filter(w => w && w.type === 'R');
    if (!armas.length) return false;
    const largo = Math.max(...armas.map(alcance)), yo = { ...ojo(op), op: { ...op, order: 'engage' } };
    return rivales(op.team).some(e => { const g = opGap(op, e); return g <= largo && SHOT_KINDS[judgeShot(yo, e).kind].valid; });
  });
}
// Selectores de objetivo integrados: oculto, a más de 3″ de todo enemigo y con a quién disparar
export const conSelectores = op => enSigilo(op) && equipoXV(op.team, 'selectoresXV') && rivales(op.team).every(e => opGap(op, e) > 3 + 1e-9) && tieneTiro(op);
