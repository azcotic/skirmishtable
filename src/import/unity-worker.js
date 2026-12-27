// Reads Unity asset bundles and OBJ scans off the main thread: a big LZMA bundle takes
// seconds to unpack and a big OBJ a few hundred ms, which would otherwise freeze the table.
// Loaded inline by src/view3d/models.js.
//
// Con `procesar` ({ presupuesto, lado }) además deja el modelo listo para guardarlo (docs/PLAN-2.0.md, fase 1.2):
// reduce cada malla al presupuesto de triángulos (src/import/simplificar.js) y comprime las texturas de los paquetes
// de Unity a WebP (o JPEG) de `lado` px como mucho. kind "tex": reduce y comprime una textura de foto (un Blob).
// Lo que no se pueda reducir o comprimir se devuelve tal cual, con un aviso en `avisos`.
import { readBundle } from './unity.js';
import { parseOBJ } from './obj.js';
import { simplificar } from './simplificar.js';

const triangulos = parts => parts.reduce((a, p) => a + p.idx.length / 3, 0);

async function codificar(lienzo, conAlfa) {
  try {
    const b = await lienzo.convertToBlob({ type: "image/webp", quality: 0.85 });
    if (b.type === "image/webp") return b;
  } catch (e) { /* sin WebP: abajo */ }
  return lienzo.convertToBlob(conAlfa ? { type: "image/png" } : { type: "image/jpeg", quality: 0.88 });
}
// Una imagen (ImageBitmap u OffscreenCanvas) a lo sumo de `lado` px, comprimida
async function reducir(fuente, w, h, lado, conAlfa) {
  const k = Math.min(1, lado / Math.max(w, h)), w2 = Math.max(1, Math.round(w * k)), h2 = Math.max(1, Math.round(h * k));
  let img = fuente;
  if (k < 1) img = await createImageBitmap(fuente, { resizeWidth: w2, resizeHeight: h2, resizeQuality: "high" });
  const c = new OffscreenCanvas(w2, h2);
  c.getContext("2d").drawImage(img, 0, 0);
  if (img !== fuente && img.close) img.close();
  return { blob: await codificar(c, conAlfa), width: w2, height: h2 };
}
// Textura de un paquete de Unity (RGBA crudo) -> Blob comprimido. El canal alfa no se usa en la mesa (los materiales
// de los paquetes no recortan ni son transparentes): se fuerza opaco para que la compresión no pierda color.
async function texturaDePaquete(t, lado) {
  const px = new Uint8ClampedArray(t.rgba.length);
  px.set(t.rgba);
  for (let i = 3; i < px.length; i += 4) px[i] = 255;
  const c = new OffscreenCanvas(t.width, t.height);
  c.getContext("2d").putImageData(new ImageData(px, t.width, t.height), 0, 0);
  const r = await reducir(c, t.width, t.height, lado, false);
  return { key: t.key, width: r.width, height: r.height, blob: r.blob, alpha: false };
}

async function procesarModelo(parts, { presupuesto, lado }, avisos) {
  const antes = triangulos(parts);
  // el presupuesto se reparte entre las piezas según cuántos triángulos trae cada una
  const out = parts.map(p => {
    const parte = Math.max(200, Math.floor(presupuesto * (p.idx.length / 3) / (antes || 1)));
    // un OBJ dañado que perdió casi todas sus UV no lleva textura: se decide antes de reducir (models.js, partesDe)
    const sinUV = p.missingUV !== undefined ? p.missingUV > p.pos.length / 12 : undefined;
    try { return { ...simplificar(p, parte), tex: p.tex, sinUV }; } catch (e) { avisos.push("simplificar: " + ((e && e.message) || e)); return { ...p, sinUV }; }
  });
  // índices de 16 bits cuando alcanzan: la mitad de espacio guardado y en la GPU
  for (const p of out) if (p.idx instanceof Uint32Array && p.pos.length / 3 < 65536) p.idx = Uint16Array.from(p.idx);
  if (typeof OffscreenCanvas === "function") {
    const hechas = new Map();
    for (const p of out) {
      if (!p.tex || !p.tex.rgba) continue;
      if (!hechas.has(p.tex.key)) {
        try { hechas.set(p.tex.key, await texturaDePaquete(p.tex, lado)); }
        catch (e) { avisos.push("textura: " + ((e && e.message) || e)); hechas.set(p.tex.key, p.tex); }
      }
      p.tex = hechas.get(p.tex.key);
    }
  } else avisos.push("sin OffscreenCanvas: las texturas de los paquetes quedan sin comprimir");
  return { parts: out, antes, despues: triangulos(out) };
}

self.onmessage = async ({ data: { id, buf, kind, procesar, blob, lado } }) => {
  try {
    if (kind === "tex") {
      const bmp = await createImageBitmap(blob);
      const k = lado / Math.max(bmp.width, bmp.height);
      // ya cabe: se guarda el archivo original, sin volver a comprimirlo
      const r = k >= 1 ? { blob, width: bmp.width, height: bmp.height } : await reducir(bmp, bmp.width, bmp.height, lado, blob.type === "image/png");
      bmp.close();
      self.postMessage({ id, tex: r });
      return;
    }
    let parts = kind === "obj" ? [parseOBJ(new TextDecoder().decode(buf))] : readBundle(buf);
    const avisos = [];
    let info = null;
    if (procesar) { const r = await procesarModelo(parts, procesar, avisos); parts = r.parts; info = { antes: r.antes, despues: r.despues }; }
    const transfer = new Set();
    for (const p of parts) {
      for (const a of [p.pos, p.nrm, p.uv, p.idx]) transfer.add(a.buffer);
      if (p.tex && p.tex.rgba) transfer.add(p.tex.rgba.buffer);
    }
    self.postMessage({ id, parts, info, avisos }, [...transfer]);
  } catch (e) {
    self.postMessage({ id, error: String((e && e.message) || e) });
  }
};
