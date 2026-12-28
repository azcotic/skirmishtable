/**
 * Repinta la textura de una miniatura en el navegador, una sola vez, antes de guardarla ya reducida (models.js, texturaProcesada).
 * Se pide con una marca al final del enlace en el catálogo (scripts/tts-teams.mjs, REPINTAR): `…#tau`. La marca no llega al
 * servidor y hace que la versión repintada se guarde aparte.
 *
 * mantifex: ver su función.
 * tau: cascos, equipo y armas rojos o amarillos pasan a blanco hueso; el cuerpo naranja no se toca.
 */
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
const PINTURAS = { tau, mantifex };
export async function repintar(blob, url) {
  const f = PINTURAS[(/#(\w+)$/.exec(url) || [])[1]];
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
