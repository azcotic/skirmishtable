/**
 * Despliegue automático (sin DOM): dónde colocar a cada agente antes de la batalla. Lo usan la opción «Automático», el botón «Auto» del
 * despliegue por turnos y la computadora (src/ui/despliegue.js).
 *
 * Cómo elige: prueba los sitios de la zona de descenso (cada PASO pulgadas) y los puntúa por
 *   · quién le dispararía ahí con orden de ocultarse, desde la zona rival («ya») y desde donde el rival llega con un movimiento («luego»):
 *     el terreno solo cuenta si queda ENTRE los dos, como en el juego (se comprueba con sightAnalysis en los mejores sitios);
 *   · el camino que le queda hasta un objetivo, rodeando el terreno (un rincón sin salida sale caro);
 *   · su papel: quien pelea de cerca o es rápido, adelante; el tirador de largo alcance, a un paso de una línea de tiro útil; el líder, seguro;
 *   · no amontonarse ni ir todos al mismo objetivo; y un poco de azar para que no salga siempre igual.
 *
 * REGLAS_DESPLIEGUE es el sitio donde CADA comando declara cómo se despliega solo. Todo comando nuevo tiene que tener su entrada, aunque sea
 * `{}` (= todos en su zona de descenso, sin nada especial): scripts/medir-despliegue.mjs falla si falta. Campos:
 *   fuera(op)  -> 'emboscada' si ese agente puede ir a cualquier punto de la mesa a más de 6″ de la zona rival (o null)
 *   bajo(lista) -> de los que faltan, los ids que se quedan bajo tierra (los valida puedeDesplegarBajo)
 *   papel      -> { claveDeAgente: 'tirador' | 'cuerpo' | 'lider' | 'normal' } si el que se deduce de sus armas no sirve
 *   invisible  -> true si oculto no se le ve desde la zona rival (Campos de sigilo): su sitio no se juzga por los tiros
 *   nota       -> qué dice su regla y de dónde sale; lo que se hace DESPUÉS de desplegar (túnel, nodos, runas) no va aquí, solo se anota
 */
import { WPN } from '../config.js';
import { BH, BW, DROPZONES, KINDS, MAP, OBJECTIVES, OPS } from '../engine/world.js';
import { C_LIGHT, C_WALL, G, GRES, NAV_R, clearAt, gridWalk, onLayer, setNavRadius } from '../engine/grid.js';
import { nearestFree } from '../engine/movement.js';
import { dist, opR } from '../engine/geometry.js';
import { cruce, firmaSegmentos, lineBlocked, segmentosCobertura, sightAnalysis } from '../engine/sight.js';
import { sinCoberturaLigera, validoEnCoberturaLigera } from '../engine/shots.js';
import { cajaDeZona, chocaConAgente, dentroDeEmboscada, dentroDeZona, distanciaAZona } from '../engine/deploy.js';
import { RULES } from '../rules/index.js';
import { TIPOS } from './marcadores.js';
import { apoyarEscalera, motivoObjeto } from './objetos.js';
import { claveMX, desplegarBajo, puedeDesplegarBajo } from './mantifex.js';
import { aReserva, claveLC, puedeReserva } from './legion.js';
import './xv26.js';      // Campos de sigilo: los tiros se juzgan con ellos
import './bandaestirpe.js';
import { esMontado, puedeReservaEX } from './exoditas.js';
import './sucesores.js';
import './delirio.js';
import './skaven.js';
import './rastreadores.js';   // el Movimiento de sus drones

export const REGLAS_DESPLIEGUE = {
  "3352828814": {},                                   // Garra Némesis
  "3348897103": {},                                   // Aquelarre Disforme
  "2272196183": {},                                   // Ángeles de la Muerte
  "3272457903": {                                     // Saurios de Lustria (comando casero)
    fuera: op => clave(op) === 'camaleon' ? 'emboscada' : null,
    nota: 'Emboscador (Eslizón Camaleón): a cualquier punto a más de 6″ de la zona de descenso rival, oculto. Regla del comando casero.',
  },
  "3466172522": {},                                   // Marines de Plaga
  "3348911404": { papel: { garrapatoBomba: 'cuerpo' } },   // Orkomandos. El Gancho pa' trepar redespliega DURANTE la batalla: no cambia esto
  "3464059773": {},                                   // Expoliagores Impíos
  "2591533422": {},                                   // Caballeros Grises
  "3604255424": { nota: 'Lanzar las runas es antes de la batalla, pero no mueve agentes.' },   // Exploradores Lobo
  "3592724257": { nota: 'Los nodos y Escabullirse incesantemente son gambitos: van en la fase de estrategia, ya desplegados.' },   // Círculo Canóptico
  "3356062570": {},                                   // Aguijones Alados Véspid: volar no cambia el despliegue
  "3352896702": { nota: 'Paso sombrío y Portal sombrío se usan en la batalla, no al desplegar.' },   // Mandrágoras
  "3499872484": {                                     // Mántifex
    // Los dos primeros van a la mesa; los demás pueden quedarse bajo tierra. Tres arriba (abajo no controlan objetivos) y el resto acecha
    bajo: lista => {
      const orden = ['tremula', 'garravil', 'combatiente', 'escupeveneno', 'demoledor', 'primus'];
      const equipo = lista.length ? OPS.filter(o => o.team === lista[0].team) : [], ya = equipo.filter(o => o.bajoTierra).length;
      return [...lista].sort((a, b) => orden.indexOf(claveMX(a)) - orden.indexOf(claveMX(b))).slice(0, Math.max(0, equipo.length - 3 - ya)).map(o => o.id);
    },
    nota: 'Excavar (PDF oficial). El marcador de Túnel 0 se coloca al final del despliegue: tunelSolo, src/ui/mantifex-mapa.js.',
  },
  "legion.condenados": {                              // Legión de los Condenados
    // A la mesa, el Sargento y otro: el Anciano, que desde el principio sube el nivel de quien aparezca cerca. Los demás, a la reserva
    bajo: lista => {
      const equipo = lista.length ? OPS.filter(o => o.team === lista[0].team) : [], puestos = equipo.filter(o => o.deployed !== false && !o.reserva);
      const orden = ['sargento', 'anciano', 'tirador', 'incinerador', 'espectro'], cabe = Math.max(0, 2 - puestos.length);
      return [...lista].sort((a, b) => orden.indexOf(claveLC(a)) - orden.indexOf(claveLC(b))).slice(cabe).map(o => o.id);
    },
    papel: { anciano: 'lider' },
    nota: 'Llegar en momentos de necesidad (PDF oficial): el Sargento y otro agente se despliegan de forma normal; los demás, en reserva, y aparecen en la fase de tiroteo.',
  },
  // Exoarmaduras XV26 Sigilo: el PDF oficial no dice nada de desplegar. Se despliegan ocultas y a más de 3″ nadie las ve (Campos de sigilo): no
  // necesitan un muro, así que solo cuenta el camino a los objetivos y no quedar al alcance de una carga
  "xv26.sigilo": { invisible: true, papel: { shasvre: 'lider', telemetrico: 'normal', dronCombate: 'normal', designador: 'normal', infiltrador: 'normal', liberador: 'normal', faro: 'normal', neutralizador: 'normal' },
    nota: 'El Pack de sensores y los Retropropulsores mueven agentes durante la batalla: no cambian el despliegue.' },
  // Rastreadores: el PDF oficial no dice nada de desplegar. Los drones sin armas no van a la cabeza (a los objetivos cuentan 1 LPA menos): siguen a
  // los suyos, que es donde sirven. El MB3 dispara desde lejos pero es el que más aguanta: va como uno más
  "3466150755": { papel: { telemetrico: 'normal', defensa: 'normal', acelerador: 'normal', antigravedad: 'normal', reconocimiento: 'normal', combate: 'normal', sanitario: 'lider', controlador: 'lider', granadero: 'normal', aguerrido: 'normal' },
    nota: 'Barrido de reconocimiento es un ardid de la fase de estrategia, y no se puede usar en el primer punto de inflexión: no cambia el despliegue.' },
  // Bandaestirpe Acechante: el PDF oficial no dice nada de desplegar. El trabuco y el desollador (6″) y las pistolas (8″) deciden de cerca: van con
  // los demás; el Acechador y el Cortapieles, a la cabeza, y los Mastines (8″ de Movimiento), a los objetivos
  "bandaestirpe.acechante": { papel: { largavista: 'tirador', cazaarquero: 'tirador', sangrefria: 'normal', rastreador: 'normal', combatiente: 'normal', tiradorPesado: 'normal', pistolero: 'normal', acechador: 'cuerpo', cortapieles: 'cuerpo', mastin: 'cuerpo' },
    nota: 'Acechante cambia órdenes en la Preparación de cada punto de inflexión, ya desplegados: no cambia el despliegue.' },
  // Señores Dragoneros Exoditas: a la mesa, solo las dos Dracolitas; los tres jinetes, en reserva. Las Dracolitas corren 8″ y pelean de cerca
  "exoditas.dragoneros": { bajo: lista => lista.filter(esMontado).map(o => o.id), papel: { dracolita: 'cuerpo' },
    nota: 'Tácticas de dracocaballería (PDF oficial): las dos Dracolitas se despliegan de forma normal; los jinetes, en reserva, y entran por su borde de la mesa al activarse en la primera fase de tiroteo.' },
  // Sucesores Recuperadores: el PDF oficial no dice nada de desplegar. El Bulldôzer y el del propulsor (8″ volando) van a la cabeza; el Médico, el
  // Anâlista y el Locâlizador sirven cerca de los suyos; los demás, con sus bólteres de siempre, como uno más
  "sucesores.recuperadores": { papel: { tirador: 'tirador', bulldozer: 'cuerpo', propulsor: 'cuerpo', theyn: 'lider', medico: 'lider', analista: 'lider', localizador: 'normal', radiovinculado: 'lider', granadero: 'normal', sherpa: 'normal', combatiente: 'normal' },
    nota: 'El Ojo de los ancestros y Táctico son gambitos de la fase de estrategia, ya desplegados; el propulsor mueve durante la batalla: no cambian el despliegue.' },
  // Los Caballeros del Delirio (comando casero): el documento dice que se despliega como siempre. Pelean de cerca, también los que gritan a 6″: nadie se
  // queda atrás. Archirregente, Cortesano Acechador y Portador sirven cerca de los suyos
  "delirio.caballeros": { papel: { archirregente: 'lider', rey: 'cuerpo', guardian: 'cuerpo', acechador: 'lider', portador: 'lider', infernal: 'normal', carnicero: 'cuerpo', horror: 'cuerpo', desollador: 'cuerpo' },
    nota: 'El Decreto del Rey y la Marcha del Festín son de la fase de estrategia, ya desplegados; volar no cambia el despliegue. Regla del comando casero.' },
  // Marea Skaven (comando casero): su documento dice que se despliega como siempre. El Maestro de la Muerte carga oculto y la Rata Ogro pega de cerca: a
  // la cabeza. La pieza de disparo busca una línea de tiro; los de apoyo, cerca de los suyos; las Alimañas, con quien protegen
  "skaven.marea": { papel: { maestroMuerte: 'cuerpo', rataOgro: 'cuerpo', equipoPesado: 'tirador', senorGarras: 'lider', videnteGris: 'lider', archibrujo: 'lider', musico: 'lider', portaestandarte: 'normal', alimana: 'lider', acolito: 'normal', sacerdotePlaga: 'normal', guerrero: 'normal' },
    nota: 'Marea Incesante y ¡Corred-Escabullíos! se usan en la fase de estrategia, ya desplegados: no cambian el despliegue.' },
  // Peña de Noblez: el PDF oficial no dice nada de desplegar (Perzonaliza se elige antes de la batalla, pero no mueve a nadie). El Kema y el
  // Machaka deciden de cerca, y los Kanijoz van a los objetivos: ninguno es un tirador de los que se quedan atrás
  "pena.noblez": { papel: { kema: 'cuerpo', machaka: 'cuerpo', bombaz: 'normal', piztolaz: 'normal', kuchilloz: 'normal' } },
};
const clave = op => (KINDS[op.kind] || {}).clave || '';
export const reglaDespliegue = op => REGLAS_DESPLIEGUE[(KINDS[op.kind] || {}).comando] || {};

const PASO = 0.5, OJOS = 12, CELDA = 0.5;
const PEANA_SIN_MEDIR = 32;      // mm: la peana sale del modelo, que en la primera partida quizá todavía no ha llegado
const PESO = {
  tirador: { ya: 13, luego: 8, avance: 0.1, mira: 3.2 },
  cuerpo: { ya: 12, luego: 7, avance: 0.3, mira: 0 },
  normal: { ya: 13, luego: 8, avance: 0.18, mira: 0.8 },
  lider: { ya: 14, luego: 9, avance: 0.14, mira: 0.4 },
};

// El papel de un agente según sus armas y su movimiento
export function papelDe(op) {
  const k = KINDS[op.kind] || {}, fijo = (reglaDespliegue(op).papel || {})[k.clave];
  if (fijo) return fijo;
  let lejos = 0, cerca = 0;
  for (const c of op.weapons || []) {
    const w = WPN[c]; if (!w || w.granada) continue;
    const v = w.atk * (7 - w.hit) / 6 * w.dmgN, r = (w.rules || []).find(x => x.startsWith('Range '));
    if (w.type === 'M') cerca = Math.max(cerca, v); else if (!r || parseFloat(r.slice(6)) > 12) lejos = Math.max(lejos, v);
  }
  if (!lejos || op.move >= 8 || cerca > lejos * 1.5) return 'cuerpo';
  return k.lider ? 'lider' : (op.weapons || []).some(c => WPN[c] && (WPN[c].rules || []).some(r => r.startsWith('Heavy'))) || lejos > cerca * 1.15 ? 'tirador' : 'normal';
}

/* ---------- la mesa en una rejilla de media pulgada: distancias a pie ---------- */
function pasable(R) {
  const w = Math.ceil(BW / CELDA), h = Math.ceil(BH / CELDA), p = new Uint8Array(w * h);
  onLayer(0, () => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i + 0.5) * CELDA, y = (j + 0.5) * CELDA;
      if (clearAt(x, y) >= R - 0.02) { p[j * w + i] = 1; continue; }
      const k = Math.floor(y / GRES) * G.nx + Math.floor(x / GRES);      // una puerta también es camino
      if (G.acc && G.acc[k]) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (i + a >= 0 && j + b >= 0 && i + a < w && j + b < h) p[(j + b) * w + i + a] ||= 2;
    }
  });
  return { w, h, p };
}
// distancia a pie desde el más cercano de `de` ([[x, y]]) a cada celda, y cuál de ellos es
function campo(M, de) {
  const { w, h, p } = M, d = new Float32Array(w * h).fill(Infinity), quien = new Int16Array(w * h).fill(-1), cubos = [];
  const pon = (k, v, q) => { if (v < d[k] - 1e-4) { d[k] = v; quien[k] = q; (cubos[Math.round(v / 0.1)] ||= []).push(k); } };
  de.forEach(([x, y], q) => pon(Math.min(h - 1, Math.max(0, Math.floor(y / CELDA))) * w + Math.min(w - 1, Math.max(0, Math.floor(x / CELDA))), 0, q));
  for (let c = 0; c < cubos.length; c++) for (const k of cubos[c] || []) {
    if (Math.round(d[k] / 0.1) !== c) continue;
    const i = k % w, j = k / w | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const ii = i + a, jj = j + b, m = jj * w + ii;
      if ((!a && !b) || ii < 0 || jj < 0 || ii >= w || jj >= h || !p[m]) continue;
      if (a && b && !(p[j * w + ii] && p[jj * w + i])) continue;
      pon(m, d[k] + CELDA * (a && b ? 1.414 : 1) * (p[m] === 2 ? 1.6 : 1), quien[k]);
    }
  }
  return { d, quien, en: (x, y) => { const k = Math.min(h - 1, Math.floor(y / CELDA)) * w + Math.min(w - 1, Math.floor(x / CELDA)); return [d[k], quien[k]]; } };
}
// n puntos de la lista, lo más separados posible (el primero, al azar)
function repartidos(l, n, rng) {
  if (l.length <= n) return l;
  const out = [l[Math.floor(rng() * l.length)]], md = l.map(p => dist(p[0], p[1], out[0][0], out[0][1]));
  while (out.length < n) {
    let b = 0; for (let i = 1; i < l.length; i++) if (md[i] > md[b]) b = i;
    out.push(l[b]); l.forEach((p, i) => { md[i] = Math.min(md[i], dist(p[0], p[1], l[b][0], l[b][1])); });
  }
  return out;
}

/* ---------- estimación rápida de un tiro: 0 no se ve, 1 se ve pero a cubierto (oculto no es blanco), 2 blanco ---------- */
const FRANJAS = [0, -0.9, 0.9, -0.5, 0.5];
function tiroRapido(ex, ey, x, y, R, segs) {
  const d = dist(ex, ey, x, y);
  if (d < 1e-6) return 2;
  const ux = (y - ey) / d, uy = -(x - ex) / d, fin = FRANJAS.map(f => [x + ux * R * f, y + uy * R * f]);
  if (fin.every(([a, b]) => lineBlocked(ex, ey, a, b))) return 0;
  if (d - 2 * R <= RULES.cover.voidWithin) return 2;
  // la cobertura solo puede estar a 1″ o menos del blanco: basta con mirar el final de cada línea
  const lim = R + RULES.cover.range + GRES / 2, t = Math.max(0, 1 - (lim + 0.3) / d);
  for (const [a, b] of fin) {
    if (gridWalk(ex + (a - ex) * t, ey + (b - ey) * t, a, b, k => G.cls[k] >= C_WALL && G.cls[k] <= C_LIGHT && dist((k % G.nx + 0.5) * GRES, ((k / G.nx | 0) + 0.5) * GRES, x, y) <= lim)) return 1;
    for (const s of segs) { const q = cruce(ex, ey, a, b, s); if (q && dist(q[0], q[1], x, y) <= lim) return 1; }
  }
  return 2;
}

/* ---------- el análisis de una zona: se calcula una vez por bando, tamaño de peana y mesa ---------- */
let memo = new Map(), memoDe = '';
const firma = () => [MAP && MAP.name, BW, BH, DROPZONES.map(z => `${z.x},${z.y},${z.w},${z.h}`).join(';'), firmaSegmentos()].join('|');
export const olvidarDespliegue = () => { memo = new Map(); };      // partida nueva: otros puntos de mira y otro azar
function mirada(t, rng) {      // desde dónde puede disparar el rival, y los objetivos
  const c = 'mirada' + t;
  if (memo.has(c)) return memo.get(c);
  const dz = DROPZONES.find(z => z.team !== t), M = pasable(0.6), ya = [], luego = [], dentro = [];
  for (let k = 0; k < M.p.length; k++) if (M.p[k] === 1) {
    const x = (k % M.w + 0.5) * CELDA, y = ((k / M.w | 0) + 0.5) * CELDA;
    if (distanciaAZona(x, y, dz) <= 0 && x > dz.x + 0.6 && x < dz.x + dz.w - 0.6 && y > dz.y + 0.6 && y < dz.y + dz.h - 0.6) dentro.push([x, y]);
  }
  const deEl = campo(M, dentro);
  for (let k = 0; k < M.p.length; k++) if (M.p[k] === 1 && deEl.d[k] > 0 && deEl.d[k] <= 6) luego.push([(k % M.w + 0.5) * CELDA, ((k / M.w | 0) + 0.5) * CELDA]);
  ya.push(...repartidos(dentro, OJOS, rng));
  const objs = (OBJECTIVES || []).map(o => [o.x, o.y]);
  const r = { ya, luego: repartidos(luego.filter(p => distanciaAZona(p[0], p[1], dz) > 2.5), OJOS, rng), deEl, objs: objs.length ? objs : [[BW / 2, BH / 2]] };
  memo.set(c, r);
  return r;
}
// De una vez, o por partes (adelantarSitios): cada `yield` es un sitio donde se puede ceder el hilo
function sitios(t, R, fuera, rng) { const g = buscarSitios(t, R, fuera, rng); let p; do p = g.next(); while (!p.done); return p.value; }
function* buscarSitios(t, R, fuera, rng) {
  if (memoDe !== firma()) { memo = new Map(); memoDe = firma(); }
  const c = `${t}|${R.toFixed(3)}|${fuera || ''}`;
  if (memo.has(c)) return memo.get(c);
  const mia = DROPZONES.find(z => z.team === t), suya = DROPZONES.find(z => z.team !== t), V = mirada(t, rng), M = pasable(R), ruta = campo(M, V.objs);
  const segs = segmentosCobertura.flatMap(f => f()), op = { base: R * 50.8 }, l = [], paso = fuera ? 0.9 : PASO;
  const z = fuera ? { x: 0, y: 0, w: BW, h: BH } : cajaDeZona(mia), B = R + 0.01, nx = Math.max(1, Math.ceil((z.w - 2 * B) / paso)), ny = Math.max(1, Math.ceil((z.h - 2 * B) / paso));
  for (let j = 0; j <= ny; j++) { onLayer(0, () => {
    for (let i = 0; i <= nx; i++) {
      const x = +(z.x + B + (z.w - 2 * B) * i / nx).toFixed(2), y = +(z.y + B + (z.h - 2 * B) * j / ny).toFixed(2);
      if (clearAt(x, y) < R + 0.01) continue;
      if (fuera ? !dentroDeEmboscada(op, x, y, suya, BW, BH) : !dentroDeZona(op, x, y, mia)) continue;
      const s = { x, y, ya: 0, luego: 0, visto: 0, mira: 0 };
      for (const [k, w] of [['ya', V.ya], ['luego', V.luego]]) {
        if (k === 'luego' && s.ya > 0.35) { s.luego = s.ya; break; }      // ya es malo: no hace falta mirar más
        for (const [a, b] of w) {
        const v = tiroRapido(a, b, x, y, R, segs);
        if (v === 2) s[k] += 1 / w.length; else if (v === 1) s.visto += 1 / w.length;
        }
      }
      const [d, q] = ruta.en(x, y);
      s.ruta = Number.isFinite(d) ? d : 30; s.obj = q; s.peligro = V.deEl.en(x, y)[0];
      let libres = 0;      // que no quede encajonado: cuántos lados tiene despejados
      for (let a = 0; a < 8; a++) { const px = x + 1.4 * Math.cos(a * Math.PI / 4), py = y + 1.4 * Math.sin(a * Math.PI / 4); if (px > 0 && py > 0 && px < BW && py < BH && clearAt(px, py) >= R - 0.05) libres++; }
      s.libres = libres / 8;
      l.push(s);
    }
  }); yield; }
  // línea de tiro útil: qué parte de los objetivos y del sitio al que saldrá el rival vería tras un paso de 3″ o menos
  const metas = [...V.objs, ...V.luego.slice(0, 7)];
  for (const [i, s] of l.entries()) { s.propia = metas.filter(([a, b]) => !lineBlocked(a, b, s.x, s.y)).length / metas.length; if (i % 20 === 19) yield; }
  for (const [i, s] of l.entries()) { s.mira = Math.max(...l.filter(o => dist(o.x, o.y, s.x, s.y) <= 3).map(o => o.propia)); if (i % 60 === 59) yield; }
  memo.set(c, l);
  return l;
}

// Mientras el jugador mira la mesa, deja listo el análisis de los agentes que faltan, a ratos de unos milisegundos: así «Auto» y la computadora no
// paran la pantalla. sigue(): ¿hace falta todavía?
export async function adelantarSitios(lista, sigue, rng = Math.random) {
  const cede = () => new Promise(r => setTimeout(r, 16)), hechos = new Set();
  for (const o of lista) {
    const op = o.base ? o : { ...o, base: PEANA_SIN_MEDIR }, R = opR(op), k = op.team + '|' + R.toFixed(3);
    if (hechos.has(k)) continue;
    hechos.add(k); await cede();
    if (!sigue()) return;
    const g = buscarSitios(op.team, R, null, rng), firme = firma();
    for (let desde = performance.now(); !g.next().done;) if (performance.now() - desde > 8) { await cede(); if (!sigue() || firma() !== firme) return; desde = performance.now(); }
  }
}

// Los tiros con el juicio del juego (sightAnalysis) contra un sitio: qué parte de los ojos le dispararía estando oculto. Lo que se ve desde
// cada ojo se recuerda por sitio (sirve para todos los agentes de esa peana). Los rivales ya colocados cuentan como ojos
const RUEDA = n => Array.from({ length: n }, (_, i) => [Math.cos(2 * Math.PI * i / n), Math.sin(2 * Math.PI * i / n)]), DE = RUEDA(6), A = RUEDA(8);
const asoma = (x, y, o) => { const r = opR(o) - 0.05; return DE.some(([a, b]) => A.some(([c, d]) => !lineBlocked(x + a * 0.5, y + b * 0.5, o.x + c * r, o.y + d * r))); };
function exacto(op, s, V, rivales) {
  const yo = { ...op, x: s.x, y: s.y, z: 0, order: 'conceal' }, sinLigera = [...sinCoberturaLigera, ...validoEnCoberturaLigera].some(g => g(yo));
  const ve = ([x, y]) => {
    const c = `e${op.team}|${opR(op).toFixed(2)}|${s.x},${s.y}|${x},${y}`;
    let v = memo.get(c);
    if (v === undefined && !asoma(x, y, yo)) memo.set(c, v = 0);      // no se ve: es lo más caro de demostrar con todas las líneas
    if (v === undefined) { const a = sightAnalysis({ x, y, z: 0 }, yo); memo.set(c, v = !a.visible ? 0 : !a.coverBy ? 2 : a.hardCover ? 0 : 1); }
    return v === 2 || (v === 1 && sinLigera);
  };
  const parte = l => l.length ? l.filter(ve).length / l.length : 0;
  return { ya: Math.max(parte(V.ya), parte(rivales)), luego: parte(V.luego) };
}

// El mejor sitio para `op`: { x, y, emboscada } o null si no cabe en ninguno
export function sitioPara(quien, rng = Math.random) {
  const op = quien.base ? quien : { ...quien, base: PEANA_SIN_MEDIR };
  const R = opR(op), P = PESO[papelDe(op)], sinTiros = reglaDespliegue(op).invisible ? 0 : 1, especial = reglaDespliegue(op).fuera, fuera = especial ? especial(op) : null;
  const mia = DROPZONES.find(z => z.team === op.team), suya = DROPZONES.find(z => z.team !== op.team), antes = NAV_R;
  const l = [...sitios(op.team, R, null, rng), ...(fuera ? sitios(op.team, R, fuera, rng).map(s => ({ ...s, fuera: !dentroDeZona(op, s.x, s.y, mia) })) : [])];
  const amigos = OPS.filter(o => o.id !== op.id && o.alive && !o.bajoTierra && o.team === op.team), rivales = OPS.filter(o => o.alive && !o.bajoTierra && o.team !== op.team).map(o => [o.x, o.y]);
  const V = mirada(op.team, rng), cerca = amigos.map(o => V.objs.map((p, i) => [dist(o.x, o.y, p[0], p[1]), i]).sort((a, b) => a[0] - b[0])[0][1]);
  const comun = s => {
    let v = -P.avance * s.ruta + P.mira * s.mira + 2 * Math.min(0.6, s.libres) - 1.2 * s.visto * sinTiros;
    if (s.peligro < 9) v -= (9 - s.peligro) * 0.9;                         // le cargarían en el primer punto de inflexión
    for (const o of amigos) { const g = dist(o.x, o.y, s.x, s.y) - opR(o) - R; v -= g < 1 ? 5 - 3 * g : g < 2.4 ? 1.4 * (2.4 - g) : 0; }
    return v - 0.45 * cerca.filter(i => i === s.obj).length + s.azar;
  };
  const nota = l.map(s => { const q = { ...s, azar: rng() * 0.9 }; q.v = comun(q); q.n = q.v - (P.ya * s.ya + P.luego * s.luego) * sinTiros; return q; }).sort((a, b) => b.n - a.n);
  try {
    setNavRadius(R);      // basta con el radio: rehacer las rutas (useBase) es lento y aquí no hacen falta
    let mejor = null, vistos = 0;
    for (const s of nota) {
      if (vistos >= 7) break;
      const p = (nearestFree(s.x, s.y, op.id, 0, 0.3) || []).map(v => +v.toFixed(2));
      if (!p.length || chocaConAgente(op, p[0], p[1], OPS)) continue;
      const en = dentroDeZona(op, p[0], p[1], mia);
      if (!en && !(fuera && dentroDeEmboscada(op, p[0], p[1], suya, BW, BH))) continue;
      vistos++;
      const e = exacto(op, { x: p[0], y: p[1] }, V, rivales), n = s.v - P.ya * e.ya - P.luego * e.luego;
      if (!mejor || n > mejor.n) mejor = { x: p[0], y: p[1], n, emboscada: !en };
      if (vistos >= 2 && !e.ya && !e.luego) break;
    }
    return mejor;
  } finally { setNavRadius(antes); }
}

// Los que se quedan bajo tierra de los que faltan en un bando
export function vanBajo(lista) {
  const f = lista.length && reglaDespliegue(lista[0]).bajo;
  return f ? f(lista) : [];
}
// Lo deja fuera de la mesa como dicen las reglas de su comando: bajo tierra (Mántifex) o en reserva (Legión de los Condenados)
export const dejarAbajo = op => (claveLC(op) || esMontado(op) ? aReserva(op) : desplegarBajo(op));
// A quién colocar ahora de los que faltan de un bando: primero los tiradores (necesitan el sitio), después quien va adelante y el líder; los
// que irán bajo tierra, al final. -> { op, bajo: true } | { op, sitio } | { op, sitio: null }
const TURNO = { tirador: 0, cuerpo: 1, normal: 2, lider: 3 };
export function siguienteAuto(lista, rng = Math.random) {
  const abajo = new Set(vanBajo(lista));
  const op = [...lista].sort((a, b) => (abajo.has(a.id) - abajo.has(b.id)) || TURNO[papelDe(a)] - TURNO[papelDe(b)])[0];
  if (!op) return null;
  if (abajo.has(op.id) && (puedeDesplegarBajo(op) || puedeReserva(op) || puedeReservaEX(op))) return { op, bajo: true };
  return { op, sitio: sitioPara(op, rng) };
}

/* ---------- objetos del equipo ---------- */
// Dónde poner solo un objeto del equipo: { x, y, rot } o null. Barricadas: delante de la zona propia, donde tapen a quien se ponga detrás;
// minas y alambre: cerca del objetivo del centro, fuera de tu camino; munición y radio: al resguardo, a un paso de tu zona; escalera: en un muro cercano
export function sitioObjeto(tipo, t, marcadores, rng = Math.random) {
  const mia = DROPZONES.find(z => z.team === t), suya = DROPZONES.find(z => z.team !== t), ancha = mia.w >= mia.h, V = mirada(t, rng), segs = segmentosCobertura.flatMap(f => f());
  const cx = suya.x + suya.w / 2 - mia.x - mia.w / 2, cy = suya.y + suya.h / 2 - mia.y - mia.h / 2, L = Math.hypot(cx, cy) || 1, ux = cx / L, uy = cy / L;
  const barricada = tipo.startsWith('barricada'), centro = [...V.objs].sort((a, b) => dist(...a, BW / 2, BH / 2) - dist(...b, BW / 2, BH / 2))[0];
  let mejor = null;
  for (let i = 0, buenos = 0; i < 1500 && buenos < 90; i++) {
    let x = 0.5 + rng() * (BW - 1), y = 0.5 + rng() * (BH - 1), rot = barricada || tipo === 'alambre' ? (ancha ? 0 : Math.PI / 2) + (rng() < 0.7 ? 0 : (rng() < 0.5 ? 1 : -1) * Math.PI / 8) : 0;
    if (barricada) { x = mia.x - 1 + rng() * (mia.w + 2); y = mia.y - 1 + rng() * (mia.h + 2); }
    if (tipo === 'escalera') { const p = apoyarEscalera(x, y); if (!p) continue; ({ x, y, rot } = p); }
    if (rot < 0) rot += Math.PI;
    if (motivoObjeto(tipo, x, y, rot, t, marcadores)) continue;
    buenos++;
    const zona = distanciaAZona(x, y, mia);
    let v = rng() * 0.6;
    if (barricada) {
      const bx = x - ux * 0.95, by = y - uy * 0.95;      // el sitio que protegería
      if (!dentroDeZona({ base: 32 }, bx, by, mia) || onLayer(0, () => clearAt(bx, by)) < 0.63) v -= 20;
      else v += 5 * [...V.ya, ...V.luego].filter(([a, b]) => tiroRapido(a, b, bx, by, 0.63, segs) === 2).length / (V.ya.length + V.luego.length || 1);
    } else if (tipo === 'mina' || tipo === 'alambre') v -= Math.abs(dist(x, y, ...centro) - 2.6) * 0.8 - Math.min(4, zona) * 0.6;
    else if (tipo === 'escalera') v -= Math.abs(zona - 2) * 0.6;
    else v -= Math.abs(zona - 1) + 3 * V.ya.filter(([a, b]) => tiroRapido(a, b, x, y, 0.4, segs) > 0).length / (V.ya.length || 1);
    if (!mejor || v > mejor.v) mejor = { x, y, rot, v };
  }
  return mejor;
}
