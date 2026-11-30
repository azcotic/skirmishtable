// Genera los iconos de la PWA (public/icons/*.png y icon.svg): arte propio y simple, dibujado por código
// (fondo oscuro, anillo naranja y mira). No usa ninguna imagen de terceros. Uso: node scripts/generar-iconos.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

const BG = [0x14, 0x11, 0x0e], FG = [0xe0, 0x67, 0x2f], PUNTO = [0xf3, 0xec, 0xe2];

// color del punto (u, v) en [-1, 1]²: todo el arte cabe en el 62 % central (zona segura de los iconos "maskable")
function pintar(u, v) {
  const r = Math.hypot(u, v), s = 0.62;
  const anillo = Math.abs(r - 0.50 * s * 1.6) < 0.05;                       // anillo
  const mira = (Math.abs(u) < 0.035 || Math.abs(v) < 0.035) && r > 0.22 && r < 0.36 * 1.6 + 0.08;   // cuatro trazos
  const centro = r < 0.075;                                                  // punto central
  if (centro) return PUNTO;
  return anillo || mira ? FG : BG;
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size), SS = 3;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
        const c = pintar(((x + (i + .5) / SS) / size) * 2 - 1, ((y + (j + .5) / SS) / size) * 2 - 1);
        r += c[0]; g += c[1]; b += c[2];
      }
      const o = y * (size * 4 + 1) + 1 + x * 4, n = SS * SS;
      raw[o] = r / n; raw[o + 1] = g / n; raw[o + 2] = b / n; raw[o + 3] = 255;
    }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcT[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (tipo, datos) => {
    const t = Buffer.from(tipo), l = Buffer.alloc(4), k = Buffer.alloc(4);
    l.writeUInt32BE(datos.length); k.writeUInt32BE(crc(Buffer.concat([t, datos])));
    return Buffer.concat([l, t, datos, k]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const dir = new URL('../public/icons/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
for (const n of [180, 192, 512]) fs.writeFileSync(new URL(`icon-${n}.png`, dir), png(n));
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
fs.writeFileSync(new URL('icon.svg', dir), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${hex(BG)}"/>
<circle cx="256" cy="256" r="${(0.5 * 0.62 * 1.6 * 256).toFixed(1)}" fill="none" stroke="${hex(FG)}" stroke-width="25.6"/>
<g fill="${hex(FG)}"><rect x="238" y="${(256 - (0.36 * 1.6 + 0.08) * 256).toFixed(0)}" width="36" height="${(((0.36 * 1.6 + 0.08) - 0.22) * 256).toFixed(0)}"/><rect x="238" y="${(256 + 0.22 * 256).toFixed(0)}" width="36" height="${(((0.36 * 1.6 + 0.08) - 0.22) * 256).toFixed(0)}"/>
<rect y="238" x="${(256 - (0.36 * 1.6 + 0.08) * 256).toFixed(0)}" height="36" width="${(((0.36 * 1.6 + 0.08) - 0.22) * 256).toFixed(0)}"/><rect y="238" x="${(256 + 0.22 * 256).toFixed(0)}" height="36" width="${(((0.36 * 1.6 + 0.08) - 0.22) * 256).toFixed(0)}"/></g>
<circle cx="256" cy="256" r="19" fill="${hex(PUNTO)}"/></svg>
`);
console.log('iconos generados en public/icons/');
