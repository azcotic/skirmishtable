/**
 * La penumbra de lo que un agente no ve, como imagen, cuando el mapa tiene pisos superiores: desde arriba se ve por encima de los
 * muros bajos, así que lo visible ya no es un solo polígono. La usan el mapa 2D (board.js) y la mesa 3D (table3d.js).
 */
import { tramosVisibles } from '../engine/sight.js';
import { G } from '../engine/grid.js';
import { BH, BW } from '../engine/world.js';

const E = 16;                 // píxeles por pulgada
let lienzo = null, memo = { g: null, clave: "", url: null, n: 0 };

// el lienzo con la penumbra (blanco opaco = no se ve), rehecho solo si cambió el punto o el mapa
export function sombraDesde(x, y, z = 0) {
  const clave = `${x.toFixed(2)},${y.toFixed(2)},${z}`;
  if (memo.g === G && memo.clave === clave) return { canvas: lienzo, n: memo.n };
  lienzo = lienzo || document.createElement("canvas");
  lienzo.width = Math.round(BW * E); lienzo.height = Math.round(BH * E);
  const c = lienzo.getContext("2d"), rayos = tramosVisibles(x, y, z), t = Math.tan(Math.PI / rayos.length) * 1.25;   // un poco más anchos: sin rendijas
  c.fillStyle = "#fff"; c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.globalCompositeOperation = "destination-out"; c.beginPath();
  for (const { ux, uy, tramos } of rayos) for (const [a, b] of tramos) {
    const p = (d, l) => [(x + ux * d - uy * d * t * l) * E, (y + uy * d + ux * d * t * l) * E];
    c.moveTo(...p(a, -1)); c.lineTo(...p(b, -1)); c.lineTo(...p(b, 1)); c.lineTo(...p(a, 1)); c.closePath();
  }
  c.fill(); c.globalCompositeOperation = "source-over";
  memo = { g: G, clave, url: null, n: memo.n + 1 };
  return { canvas: lienzo, n: memo.n };
}
// la misma penumbra, teñida, como dirección de imagen para el mapa 2D
export function urlSombra(x, y, z, color) {
  const { canvas } = sombraDesde(x, y, z);
  if (!memo.url || memo.color !== color) {
    const o = document.createElement("canvas"); o.width = canvas.width; o.height = canvas.height;
    const c = o.getContext("2d"); c.drawImage(canvas, 0, 0); c.globalCompositeOperation = "source-in"; c.fillStyle = color; c.fillRect(0, 0, o.width, o.height);
    memo.url = o.toDataURL(); memo.color = color;
  }
  return memo.url;
}
