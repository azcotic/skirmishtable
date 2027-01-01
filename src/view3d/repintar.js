/**
 * Repinta la textura de una miniatura en el navegador, una sola vez, antes de guardarla ya reducida (models.js, texturaProcesada).
 * Se pide con una marca al final del enlace en el catálogo (scripts/tts-teams.mjs, REPINTAR): `…#tau`. La marca no llega al
 * servidor y hace que la versión repintada se guarde aparte.
 *
 * mantifex: ver su función.
 * cap<color>: la armadura azul de los Ángeles de la Muerte, con el color de su capítulo (src/data/capitulos.js).
 * kroot: la hierba azul vivo de las peanas de la Bandaestirpe Acechante, de hierba seca. Nada más se toca.
 * eva: las XV26 Sigilo, negras y ámbar en el original, con el morado y el verde del EVA-01. La arena de la peana no se toca.
 * tau: cascos, equipo y armas rojos o amarillos pasan a blanco hueso; el cuerpo naranja no se toca.
 */
import { pinturaDe } from '../data/capitulos.js';

const suave = (x, a, b) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
function tau(a) {
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, v = a[i + 1] / 255, b = a[i + 2] / 255, M = Math.max(r, v, b), k = M - Math.min(r, v, b);
    if (k < 0.08 || M !== r && M !== v) continue;
    const S = k / M, h = M === r ? (v - b) / k * 60 : 120 + (b - r) / k * 60;            // -60 a 180: rojo 0, naranja 30, amarillo 60
    const rojo = suave(S, 0.26, 0.4) * (1 - suave(h, 2, 8)) * suave(h, -32, -22);
    const arma = suave(h, 43, 48) * (1 - suave(h, 64, 72)) * suave(S, 0.25, 0.4) * (1 - suave(S, 0.86, 0.95));
    const w = Math.max(rojo, arma);
    if (!w) continue;
    const n = Math.min(1, rojo > arma ? 0.2 + M * 1.15 : 0.12 + M * 1.08);
    a[i] = 255 * (r * (1 - w) + n * w); a[i + 1] = 255 * (v * (1 - w) + n * 0.985 * w); a[i + 2] = 255 * (b * (1 - w) + n * 0.95 * w);
  }
}
// mantifex: el Ravener clásico (hueso, morado y rojo vivo) con los colores del resto del comando: placas azul pizarra, guadañas rojo
// óxido, carne parda y la peana, blanca en el original, de tierra oscura
function mantifex(a) {
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, v = a[i + 1] / 255, b = a[i + 2] / 255, M = Math.max(r, v, b), n = Math.min(r, v, b), S = M ? (M - n) / M : 0;
    let c, l = M;
    if (S < 0.05 && M > 0.93) { c = [0.27, 0.22, 0.18]; l = 1; }                             // peana
    else if (b === M && S > 0.25) { c = [0.42, 0.58, 0.7]; l = Math.min(1, 0.12 + M * 1.25); }        // placas
    else if (r === M && S > 0.45) { c = [0.72, 0.33, 0.27]; l = Math.min(1, 0.1 + M * 0.95); }        // guadañas
    else { c = [0.62, 0.47, 0.47]; l = Math.min(1, M * M * 1.08); }                              // carne y hueso
    a[i] = 255 * c[0] * l; a[i + 1] = 255 * c[1] * l; a[i + 2] = 255 * c[2] * l;
  }
}
// capitulo: solo el azul de la armadura (el oro, las armas, la carne, los visores y la peana no se tocan). La luz de cada punto elige entre la
// sombra, el medio y la luz de la pintura: así se conservan los pliegues, los bordes y el desgaste del escaneo
function capitulo(a, { pintura: [s, m, l], gamma }) {
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, v = a[i + 1] / 255, b = a[i + 2] / 255, M = Math.max(r, v, b), k = M - Math.min(r, v, b);
    if (M !== b || k < 0.02) continue;
    const S = k / M, h = 240 + (r - v) / k * 60;                                      // 180 cian · 240 azul · 300 magenta
    const w = suave(S, 0.16, 0.38) * suave(h, 194, 206) * (1 - suave(h, 268, 285)) * suave(k, 0.02, 0.07);
    if (!w) continue;
    const u = Math.pow(M, gamma), t = u < 0.62 ? u / 0.62 : (u - 0.62) / 0.38, A = u < 0.62 ? s : m, B = u < 0.62 ? m : l;
    for (let j = 0; j < 3; j++) a[i + j] = a[i + j] * (1 - w) + 255 * w * (A[j] + (B[j] - A[j]) * t);
  }
}
// kroot: solo el azul muy saturado (la hierba); las alas del Pech'ra y las capas azules son más apagadas
function kroot(a) {
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, v = a[i + 1] / 255, b = a[i + 2] / 255, M = Math.max(r, v, b), k = M - Math.min(r, v, b);
    if (M !== b || k < 0.08) continue;
    const h = 240 + (r - v) / k * 60, w = suave(k / M, 0.6, 0.74) * suave(h, 200, 210) * (1 - suave(h, 252, 265));
    if (!w) continue;
    const l = Math.min(1, 0.1 + M * 0.72);
    a[i] = 255 * (r * (1 - w) + 0.78 * l * w); a[i + 1] = 255 * (v * (1 - w) + 0.66 * l * w); a[i + 2] = 255 * (b * (1 - w) + 0.34 * l * w);
  }
}
// eva: lo frío u oscuro (paneles negros, bordes azulados) pasa a morado y el ámbar a verde vivo; lo casi negro queda negro y lo naranja, naranja
function eva(a) {
  const N = [.03, .02, .05], P = [.36, .15, .68], L = [.78, .62, 1];
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, v = a[i + 1] / 255, b = a[i + 2] / 255, M = Math.max(r, v, b), k = M - Math.min(r, v, b), S = M ? k / M : 0;
    const h = k < .004 ? 220 : M === r ? (v - b) / k * 60 : M === v ? 120 + (b - r) / k * 60 : 240 + (r - v) / k * 60;      // -60 a 300
    const verde = suave(S, .44, .56) * suave(M, .2, .42) * suave(h, 22, 31) * (1 - suave(h, 62, 75));
    if (verde) {
      const l = Math.min(1, .08 + M * .98);
      a[i] = 255 * (r * (1 - verde) + .42 * l * verde); a[i + 1] = 255 * (v * (1 - verde) + l * verde); a[i + 2] = 255 * (b * (1 - verde) + .16 * l * verde);
      continue;
    }
    const frio = suave(h, 150, 190) * (1 - suave(h, 285, 300)) * suave(k, .008, .03), oscuro = (1 - suave(M, .16, .3)) * (1 - suave(k, .05, .1));
    const w = Math.max(frio, oscuro);
    if (!w) continue;
    const u = Math.pow(M, .7), t = u < .5 ? u / .5 : (u - .5) / .5, A = u < .5 ? N : P, B = u < .5 ? P : L;
    for (let j = 0; j < 3; j++) a[i + j] = a[i + j] * (1 - w) + 255 * w * (A[j] + (B[j] - A[j]) * t);
  }
}
const PINTURAS = { tau, mantifex, eva, kroot };
const pintorDe = marca => { const p = /^cap/.test(marca || '') && pinturaDe(marca.slice(3)); return p ? a => capitulo(a, p) : PINTURAS[marca]; };
// Los píxeles de una textura sin comprimir (los modelos con la textura dentro), en una copia
export function repintarPixeles(rgba, marca) {
  const f = pintorDe(marca);
  if (!f) return rgba;
  const c = new Uint8Array(rgba); f(c);
  return c;
}
export async function repintar(blob, url) {
  const f = pintorDe((/#(\w+)$/.exec(url) || [])[1]);
  if (!f) return blob;
  const im = await createImageBitmap(blob), c = document.createElement("canvas");
  c.width = im.width; c.height = im.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(im, 0, 0); im.close();
  const d = g.getImageData(0, 0, c.width, c.height);
  f(d.data); g.putImageData(d, 0, 0);
  const b = await new Promise(ok => c.toBlob(ok, "image/webp", 0.86));
  c.width = c.height = 0;
  return b || blob;
}
