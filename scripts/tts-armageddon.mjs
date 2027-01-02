// Zona de aniquilación Armageddon (seis mapas de 2026): lee las bolsas «Armageddon 01» a «06» de un mod de Steam Workshop y escribe
//   - src/data/armageddon-layouts.js : dónde va cada pieza (posición, giro y escala de TTS), solo números;
//   - src/data/armageddon-pieces.js  : cómo se llama cada pieza, si es ligera o pesada, su techo y las mallas que la completan;
//   - src/data/tts-sources.js        : los enlaces al CDN de Steam de sus modelos. Solo añade o refresca las suyas.
// Las mallas se bajan a cache/meshes (ignorada por git) para que tools/fine_footprint.py trace las huellas después:
//   npm run tts:armageddon [-- ruta/al/3862790759.bson]   y luego   python tools/fine_footprint.py armageddon
// (sin ruta: cache/workshop/3862790759.bson si está; si no, lo pide a la API de Steam y lo guarda ahí)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseBSON } from '../src/import/tts.js';
import { TTS_SOURCES } from '../src/data/tts-sources.js';

const MOD = '3862790759';
const API = 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/';
const CDN = 'cdn.steamusercontent.com';
const cdn = u => u && u.replace(/^https?:\/\/[^/]*steamusercontent[^/]*\//, `https://${CDN}/`);
const key = u => { const p = (u || '').split('/').filter(Boolean); return p.length ? p[p.length - 1].slice(-16) : null; };
const MAT_KEY = '06EC984208223D38', MAT_ARM = MAT_KEY + '-ARM';   // el mismo tapete de Volkus con el dibujo de Armageddon
const COMUNES = new Set(['9C8BD76749A0A723', '2AA481BF3BB82CD4']);   // guías de despliegue y objetivos: los mismos de Volkus
// Apodo de la pieza en el mod -> nombre y clase de terreno (a mano, según las reglas de terreno oficiales)
const TIPOS = { Bunker: ['Bunker', 'heavy'], 'Large Ruin': ['Large ruin', 'heavy'], 'Small Ruin': ['Small ruin', 'heavy'], 'Heavy Wreck': ['Heavy wreck', 'heavy'],
  'Light Wreck': ['Light wreck', 'light'], 'Light Debris': ['Light debris', 'light'] };
const TECHO = { Bunker: 5 };   // techo macizo al que se sube, en medias pulgadas (la misma altura que el piso de la ruina grande)
const HUNDE = { 'Large Ruin': 0.25 };   // su piso está a unas 2,7″ en el modelo: se dibuja algo hundida para que las miniaturas pisen encima

const CACHE = new URL('../cache/', import.meta.url), dir = d => { const u = new URL(d + '/', CACHE); mkdirSync(u, { recursive: true }); return u; };
async function partida(ruta) {
  if (ruta) return readFileSync(ruta);
  const f = new URL(`${MOD}.bson`, dir('workshop'));
  if (existsSync(f)) return readFileSync(f);
  const r = await fetch(API, { method: 'POST', body: new URLSearchParams({ itemcount: '1', 'publishedfileids[0]': MOD }) });
  const d = (await r.json()).response.publishedfiledetails[0];
  if (!d.file_url) throw new Error(`Workshop ${MOD} no tiene archivo descargable (resultado ${d.result})`);
  const buf = Buffer.from(await (await fetch(d.file_url)).arrayBuffer());
  writeFileSync(f, buf);
  return buf;
}
// tamaño y primeros bytes de un archivo del CDN (falla si el enlace está roto)
async function sondear(url) {
  const r = await fetch(url, { headers: { Range: 'bytes=0-3' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  return { bytes: +((r.headers.get('content-range') || '').split('/')[1] || r.headers.get('content-length')), png: b[0] === 0x89 && b[1] === 0x50 };
}
const mallas = dir('meshes');
async function malla(k, url) {
  const f = new URL(k + '.obj', mallas);
  if (!existsSync(f)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return readFileSync(f, 'latin1');
}
// caja de la malla en el marco de Unity (X cambiada de signo), como las demás entradas
function caja(obj) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const l of obj.split('\n')) {
    if (!l.startsWith('v ')) continue;
    const p = l.trim().split(/\s+/), v = [-p[1], +p[2], +p[3]];
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]); }
  }
  return [lo, hi].map(v => v.map(n => +n.toFixed(4)));
}

const buf = await partida(process.argv[2]), save = parseBSON(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const bolsas = {};
(function buscar(o) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach(buscar); return; }
  const m = o.Name === 'Bag' && /^Armageddon 0([1-6])$/.exec(o.Nickname || '');
  if (m && (o.ContainedObjects || []).length >= 15) bolsas['a' + m[1]] = o;
  for (const k in o) if (k !== 'LuaScript') buscar(o[k]);
})(save);
if (Object.keys(bolsas).length !== 6) throw new Error(`faltan mapas: ${Object.keys(bolsas)}`);

// filas: [clave, posX, posZ, rotY, escalaX, posY, rotX, rotZ, escalaY, escalaZ, tinte?], igual que las de Volkus
const r4 = v => +(+v).toFixed(4), quieta = t => !t || [t.posX, t.posY, t.posZ, t.rotX, t.rotY, t.rotZ].every(v => Math.abs(v || 0) < 0.01);
const mapas = {}, piezas = { names: {}, kinds: {}, techos: {}, hunde: {}, hijas: {} }, usadas = {};
for (const id of Object.keys(bolsas).sort()) {
  const items = [];
  for (const o of bolsas[id].ContainedObjects) {
    const t = o.Transform, cm = o.CustomMesh, c = o.ColorDiffuse || {};
    let k = key(cm && cm.MeshURL);
    if (!k || !t) continue;                       // zonas de guion y demás
    if (k === MAT_KEY) { k = MAT_ARM; usadas[k] = { name: 'matObjSurface', cm }; }
    else if (!COMUNES.has(k)) {
      const apodo = (o.Nickname || '').replace(/^[A-Z] - /, ''), tipo = TIPOS[apodo];
      if (!tipo) throw new Error(`${id}: pieza desconocida «${o.Nickname}»`);
      usadas[k] = { name: apodo, cm };
      [piezas.names[k], piezas.kinds[k]] = tipo;
      if (TECHO[apodo]) piezas.techos[k] = TECHO[apodo];
      if (HUNDE[apodo]) piezas.hunde[k] = HUNDE[apodo];
      const hijas = (o.ChildObjects || []).filter(h => h.CustomMesh);
      if (!hijas.every(h => quieta(h.Transform))) throw new Error(`${id}: ${o.Nickname} trae mallas desplazadas`);
      if (hijas.length) piezas.hijas[k] = hijas.map(h => { const q = key(h.CustomMesh.MeshURL); usadas[q] = { name: apodo, cm: h.CustomMesh }; return q; });
    }
    const fila = [k, r4(t.posX), r4(t.posZ), r4(t.rotY || 0), r4(t.scaleX ?? 1), r4(t.posY || 0), r4(t.rotX || 0), r4(t.rotZ || 0), r4(t.scaleY ?? 1), r4(t.scaleZ ?? 1)];
    const tinte = ['r', 'g', 'b', 'a'].map(x => +(c[x] ?? 1).toFixed(3));
    if (tinte.some(v => v !== 1)) fila.push(tinte);
    items.push(fila);
  }
  const n = id.slice(1);
  mapas[id] = { name: `Armageddon '26 AO ${n}`, nick: bolsas[id].Nickname, items };
}

// catálogo de enlaces
const texs = {}, entradas = {};
for (const [k, { name, cm }] of Object.entries(usadas)) {
  const tex = cdn(cm.DiffuseURL), t = tex && (texs[tex] ||= await sondear(tex));
  if (k === MAT_ARM) { const b = TTS_SOURCES[MAT_KEY]; entradas[k] = { name, material: b.material, bounds: b.bounds, obj: b.obj, bytes: b.bytes, tex, texBytes: t.bytes }; continue; }
  const obj = cdn(cm.MeshURL);
  entradas[k] = { name, material: cm.MaterialIndex ?? 3, bounds: caja(await malla(k, obj)), obj, bytes: (await sondear(obj)).bytes, ...(tex ? { tex, texBytes: t.bytes, ...(t.png ? { png: true } : {}) } : {}) };
}
const fuentes = new URL('../src/data/tts-sources.js', import.meta.url);
let src = readFileSync(fuentes, 'utf8');
for (const [k, e] of Object.entries(entradas)) {
  const linea = ` ${JSON.stringify(k)}: ${JSON.stringify(e)},`, re = new RegExp(`^ ${JSON.stringify(k)}: .*$`, 'm');
  src = re.test(src) ? src.replace(re, () => linea) : src.replace(/\n};\s*$/, () => `\n${linea}\n};\n`);
}
writeFileSync(fuentes, src);

writeFileSync(new URL('../src/data/armageddon-layouts.js', import.meta.url), `/**
 * GENERADO por scripts/tts-armageddon.mjs: no lo edites. Los seis mapas 2026 de la zona de aniquilación Armageddon como los coloca
 * un mod de Steam Workshop (${MOD}): [clave, posX, posZ, rotY, escalaX, posY, rotX, rotZ, escalaY, escalaZ, tinte?] por
 * objeto. Solo números y claves de modelo; los enlaces están en tts-sources.js.
 */
export const ARMAGEDDON_LAYOUTS = ${JSON.stringify(mapas)};
`);
const js = o => `{\n${Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n  }`;
writeFileSync(new URL('../src/data/armageddon-pieces.js', import.meta.url), `/**
 * GENERADO por scripts/tts-armageddon.mjs: no lo edites. Las piezas de la zona de aniquilación Armageddon:
 *   names  : qué es cada una (en inglés, como en volkus-pieces.js; src/i18n/es.js las traduce)
 *   kinds  : su clase de terreno según las reglas oficiales (heavy = pesado, light = ligero)
 *   techos : piezas macizas con un techo al que se sube, y su altura en medias pulgadas (buildLevels, src/engine/grid.js)
 *   hunde  : pulgadas que baja el dibujo 3D de la pieza para que su piso coincida con la altura de las reglas
 *   hijas  : mallas que completan el modelo de la pieza; se dibujan en su mismo sitio y no cuentan como terreno aparte
 * La huella de cada una (todas sus mallas juntas) está en fine-pieces.js.
 */
export const ARMAGEDDON_PIECES = {
${Object.entries(piezas).map(([k, v]) => `  ${k}: ${js(v)},`).join('\n')}
};
`);
writeFileSync(new URL('armageddon_pieces.json', dir('parsed')), JSON.stringify(Object.fromEntries(Object.entries(piezas.names).map(([k, name]) =>
  [k, { name, kind: piezas.kinds[k], techo: piezas.techos[k] || 0, mallas: [k, ...(piezas.hijas[k] || [])] }]))));
const mb = n => (n / 1e6).toFixed(1), suma = l => l.reduce((a, b) => a + b, 0);
const mallasB = suma(Object.values(entradas).map(e => e.bytes)), texB = suma(Object.values(texs).map(t => t.bytes));
console.log(`${Object.keys(mapas).length} mapas, ${Object.keys(piezas.names).length} piezas, ${Object.keys(entradas).length} modelos: ${mb(mallasB)} MB de mallas + ${mb(texB)} MB de texturas`);
