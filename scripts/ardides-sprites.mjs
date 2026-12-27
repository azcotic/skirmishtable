/**
 * Iconos de las habilidades: una hoja por facción (public/iconos/<facción>.webp) y su índice (src/data/ardides-sprites.js). Van
 * aparte y no incrustadas en la página: solo se bajan las de los comandos que se ven, y el service worker las guarda por versión.
 *
 * Estilo: ficha de cartón serigrafiada. Una silueta blanca y plana, con los detalles recortados en negativo, sobre un camuflaje
 * de los colores vivos de la facción. Las siluetas son dibujos originales hechos con Stitch, en hojas de 3 x 3 en blanco sobre
 * negro (scripts/siluetas/*.webp); aquí se cortan por posición, se centran y se les pone el camuflaje por código. Por eso una
 * habilidad que comparten varias facciones (Astartes...) es el mismo dibujo con los colores de cada una.
 *
 * Añadir habilidades: la hoja en scripts/siluetas/, sus 9 nombres en HOJAS y quién la tiene en REPARTO.
 * Uso: node scripts/ardides-sprites.mjs   (compone en el Chromium de las pruebas)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.join(AQUI, '..');
const N = 144, COLS = 6;

// camuflaje de cada facción: [fondo, mancha, mancha viva, cuánta viva (0 a 1)]
const FACCIONES = {
  am: ['#0a2a86', '#1450d0', '#2a86ff', .34],   // Ángeles de la Muerte
  fg: ['#3a1410', '#7a2418', '#c8402a', .3],    // Expoliagores Impíos: sangre y cuero
  ok: ['#2c1c14', '#2f5a1c', '#5c9a26', .4],    // Kommandos: marrón oscuro y verde de camuflaje
  sl: ['#06443f', '#0a8a80', '#e6ae24', .32],   // Saurios de Lustria: turquesa y dorado
  gn: ['#052a48', '#0b4a76', '#b01c28', .5],    // Garra Némesis
  mp: ['#34450a', '#64820f', '#b4c41a', .34],   // Marines de Plaga
  cg: ['#2c4570', '#5480b0', '#10b8e8', .34],   // Caballeros Grises
  el: ['#2a4254', '#4f7890', '#e88c10', .34],   // Exploradores Lobo
  ad: ['#053e5e', '#087ba6', '#e2a21c', .4],     // Aquelarre Disforme: azul de Marine Rúbrica y dorado
};
// lo que hay en cada celda de cada hoja, de izquierda a derecha y de arriba abajo (null: dibujada, aún sin usar).
// «fg:Nombre»: solo de esa facción; «a|b»: dos nombres para el mismo dibujo; sin prefijo, lo que diga REPARTO
const HOJAS = {
  'marines-1': ['Doctrina de combate', 'Y no conocerán el miedo', 'Tácticas flexibles', 'Indomitus', 'Ajustar doctrina', 'Fisiología transhumana', 'Asalto de choque', 'Ira de venganza', 'Astartes'],
  'marines-2': ['devastadora', 'tactica', 'asalto', 'agresivos', 'duelistas', 'resueltos', 'sigilosos', 'moviles', 'robustos'],
  'marines-3': ['tiradores', 'asedios', 'Líder heroico', 'Aura de hierro', 'Guerra según las doctrinas', 'Veterano del Capítulo', 'Granadero', 'Capa de camuflaje', 'optica'],
  'expoliagores-1': ['fg:Temperamento violento', 'fg:Emboscada', 'fg:Disparos desgarradores', 'fg:Determinación temeraria', 'fg:Asalto despiadado', 'fg:Rabia salvaje', 'fg:Furia animal', 'fg:Impulso sangriento', 'fg:alataque|¡Al ataque!'],
  'expoliagores-2': ['fg:tanidoGong', 'fg:golpeCircular', 'fg:incitarFuria', 'fg:rejuvenecimiento', 'fg:torbellinoCuchillas', 'fg:ataqueContundente', 'fg:capaOscuridad', 'fg:Furia asesina', 'fg:Gong de guerra'],
  'expoliagores-3': ['fg:Portaicono', 'fg:Filos giratorios', 'fg:Astuto', 'fg:Campeón', 'fg:Cazacabezas', 'fg:A latigazos', 'fg:Cazador sensorial', 'fg:Berserker', 'fg:Salvaje'],
  'kommandos-1': ['ok:¡Dakka! ¡Dakka! ¡Dakka!', 'ok:¡Waaagh!', 'ok:Ezkondidoz', 'ok:¡Sssshhhh!', 'ok:¡Machakazloz!', 'ok:Zolo ez un razguño', 'ok:Aztutoz pero brutoz', 'ok:No te parez', 'ok:Degolladorez'],
  'kommandos-2': ['ok:manozALaObra', 'ok:ezkuchadme', 'ok:dakkaATodaMecha', 'ok:abrirBrecha', 'ok:ganchoPaTrepar', 'ok:La hora de laz tortaz', 'ok:¡Bum!', 'ok:Eztúpido', 'ok:Prescindible'],
  'kommandos-3': ['ok:Kachivachez táktikoz', 'ok:Achicharrador', 'ok:Tengo un plan, chavalez', 'ok:Ezkurridizo', 'ok:Lanzakobetez', 'ok:¿Ez lo mejor ke zabez hazer?', 'ok:Posición oculta', 'ok:Explozivoz: Explosiva', null],
  'nemesis-1': ['gn:Venimos a por vosotros', 'gn:La caza negra', 'gn:Avistar la presa', 'gn:Volver a la oscuridad', 'gn:Vocogrito', 'gn:Muerte al falso emperador', 'gn:Predisposición homicida', 'gn:Luchador rastrero', 'gn:premonicion'],
  'nemesis-2': ['gn:corazonada', 'gn:envenenarObjetivo', 'gn:imitacionDesconcertante', 'gn:Clarividencia', 'gn:Portento', 'gn:Terrotoxinas', 'gn:Veneno de terrotoxinas', 'gn:Aullador', 'gn:Apetito por la crueldad'],
  mixta: ['gn:Arrancadle la piel', 'gn:Tirano de los pozos de desollado', 'gn:Atormentador cruel', 'fg:Dones tóxicos', 'fg:Bomba de viruelas', 'fg:Golpes demoledores', null, 'gn:Portaicono', 'fg:Furia del guerrero'],
  'saurios-1': ['sl:Emboscada en la jungla', 'sl:Furia predadora', 'sl:Escurridizos', 'sl:Colmillo en la brecha', 'sl:Señor del Espacio y el Tiempo', 'sl:luzChotec', 'sl:presagioCeleste', 'sl:veloCeleste', 'sl:Sangre fría'],
  'saurios-2': ['sl:Orden primordial', 'sl:Mordisco', 'sl:Ejemplo depredador', 'sl:Lector de estrellas', 'sl:Escudriñar las estrellas', 'sl:Escudo de escamas', 'sl:Cohortes ordenadas', 'sl:Semilla de renacimiento', 'sl:Guardián inquebrantable'],
  'saurios-3': ['sl:Protectores abnegados', 'sl:Barrido del martillo', 'sl:Inmenso', 'sl:Ágil', 'sl:Emboscador', 'sl:Camuflaje cromático', 'sl:eterna', 'sl:garra', 'sl:acechadora'],
  // equipo universal: humo, aturdidora, mina, alambre, barricada, escalera, depósito, carga de demolición, comunicaciones
  equipo: ['granadaHumo', 'granadaAturdidora', null, null, null, null, null, null, null],
};
const TODAS = Object.keys(FACCIONES);
// quién tiene cada una; lo que no está aquí es solo de los Ángeles de la Muerte
const MARINES = TODAS.filter(f => !['fg', 'ok', 'sl'].includes(f));
const REPARTO = { Astartes: MARINES, 'Fisiología transhumana': ['am', 'cg', 'el'], 'Y no conocerán el miedo': ['am', 'cg'], granadaHumo: TODAS, granadaAturdidora: TODAS };

const lista = Object.entries(HOJAS).flatMap(([hoja, n]) => n.flatMap((x, celda) => { if (!x) return []; const m = /^([a-z]{2}):(.*)$/.exec(x), id = m ? m[2] : x; return (m ? [m[1]] : REPARTO[id] || ['am']).map(eq => ({ hoja, celda, id, eq })); }))
;
const indice = {}, cuantos = {};
for (const x of lista) { x.i = cuantos[x.eq] = (cuantos[x.eq] ?? -1) + 1; for (const n of x.id.split('|')) (indice[x.eq] ??= {})[n] = x.i; }
const imagenes = Object.fromEntries(Object.keys(HOJAS).map(h => [h, 'data:image/webp;base64,' + fs.readFileSync(path.join(AQUI, 'siluetas', h + '.webp')).toString('base64')]));

const nav = await chromium.launch(), pag = await nav.newPage();
const webps = await pag.evaluate(async ({ lista, imagenes, F, N, COLS }) => {
  const im = {}; for (const [k, u] of Object.entries(imagenes)) { im[k] = new Image(); im[k].src = u; await im[k].decode(); }
  const azar = s => () => { s = (s + 0x6d2b79f5) | 0; let q = Math.imul(s ^ s >>> 15, 1 | s); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  // Las siluetas de una hoja. No se corta recto por la celda, porque algún dibujo se sale de la suya: cada trazo va a la
  // celda donde está su centro, y los trocitos pegados a un borde (chispas, esquirlas), al dibujo que tienen más cerca.
  const hojas = {};
  const partir = hoja => hojas[hoja] ??= (() => {
    const I = im[hoja], W = I.width, H = I.height, [, g] = lienzo(W, H); g.drawImage(I, 0, 0);
    const p = g.getImageData(0, 0, W, H).data, v = new Float32Array(W * H), et = new Int32Array(W * H), trazos = [null];
    for (let k = 0; k < W * H; k++) v[k] = Math.max(0, Math.min(1, (p[k * 4] - 80) / 105));
    for (let k = 0; k < W * H; k++) {
      if (v[k] <= .3 || et[k]) continue;
      const n = trazos.length, t = { n: 0, sx: 0, sy: 0, x0: W, y0: H, x1: 0, y1: 0 }, pila = [k]; et[k] = n;
      while (pila.length) { const q = pila.pop(), x = q % W, y = q / W | 0; t.n++; t.sx += x; t.sy += y; t.x0 = Math.min(t.x0, x); t.x1 = Math.max(t.x1, x); t.y0 = Math.min(t.y0, y); t.y1 = Math.max(t.y1, y);
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b, m = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && v[m] > .3 && !et[m]) { et[m] = n; pila.push(m); } } }
      trazos.push(t);
    }
    const reales = trazos.filter(t => t && t.n >= 12), grandes = reales.filter(t => t.n > W * H * .0012);
    const celdaDe = t => Math.min(2, Math.floor(t.sx / t.n / W * 3)) + 3 * Math.min(2, Math.floor(t.sy / t.n / H * 3));
    for (const t of reales) t.celda = celdaDe(t);
    // los trocitos pegados al borde de su celda pueden ser del vecino: se unen en cadena, siempre el más cercano a algo ya colocado
    const borde = (v, L) => Math.min(...[1, 2].map(k => Math.abs(v - k * L / 3))), dudoso = t => !grandes.includes(t) && Math.min(borde(t.sx / t.n, W), borde(t.sy / t.n, H)) < W * .045;
    const duda = new Set(reales.filter(dudoso)), dueno = new Uint8Array(W * H), R = Math.round(W * .06);
    const coloca = t => { const n = trazos.indexOf(t); for (let y = t.y0; y <= t.y1; y++) for (let x = t.x0; x <= t.x1; x++) if (et[y * W + x] === n) dueno[y * W + x] = t.celda + 1; };
    for (const t of reales) if (!duda.has(t)) coloca(t);
    while (duda.size) {
      let cual = null, mejor = 1e9, celda = 0;
      for (const t of duda) for (let y = Math.max(0, t.y0 - R); y <= Math.min(H - 1, t.y1 + R); y++) for (let x = Math.max(0, t.x0 - R); x <= Math.min(W - 1, t.x1 + R); x++) { const q = dueno[y * W + x]; if (!q) continue; const d = Math.hypot(Math.max(0, t.x0 - x, x - t.x1), Math.max(0, t.y0 - y, y - t.y1)); if (d < mejor) { mejor = d; cual = t; celda = q - 1; } }
      if (!cual) { for (const t of duda) t.celda = -1; break; }       // motas sin dueño
      cual.celda = celda; coloca(cual); duda.delete(cual);
    }
    return Array.from({ length: 9 }, (_, celda) => {
      const de = reales.filter(t => t.celda === celda), x0 = Math.min(...de.map(t => t.x0)) - 1, y0 = Math.min(...de.map(t => t.y0)) - 1, w = Math.max(...de.map(t => t.x1)) - x0 + 2, h = Math.max(...de.map(t => t.y1)) - y0 + 2;
      const [c, q] = lienzo(w, h), d = q.createImageData(w, h), mias = new Set(de.map(t => trazos.indexOf(t)));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x + x0, Y = y + y0, k = Y * W + X, o = (y * w + x) * 4; if (X < 0 || Y < 0 || X >= W || Y >= H || !mias.has(et[k])) continue; d.data[o] = 248; d.data[o + 1] = 245; d.data[o + 2] = 235; d.data[o + 3] = v[k] * 255; }
      q.putImageData(d, 0, 0); return { c, x0: 0, y0: 0, w, h };
    });
  })();
  const silueta = (hoja, celda) => partir(hoja)[celda];
  const E = 4, G = N * E, hojasF = {};       // se compone a 4x y se reduce
  for (const eq of new Set(lista.map(x => x.eq))) { hojasF[eq] = lienzo(COLS * N, Math.ceil(lista.filter(x => x.eq === eq).length / COLS) * N); hojasF[eq][1].imageSmoothingQuality = 'high'; }
  lista.forEach(({ hoja, celda, eq, i }) => {
    const T = hojasF[eq][1];
    const [base, mancha, viva, cuanto] = F[eq], r = azar(i * 7919 + 41), [c, g] = lienzo(G, G);
    g.fillStyle = base; g.fillRect(0, 0, G, G);
    // manchas de lados rectos, como cinta recortada; las vivas, hacia los bordes para que la silueta no se pierda
    const trozo = (color, x, y, k) => { g.fillStyle = color; g.beginPath(); const n = 5 + Math.floor(r() * 3), a0 = r() * 6.28; for (let j = 0; j < n; j++) { const a = a0 + j / n * 6.283, d = k * (.6 + r() * .75); g.lineTo(x + Math.cos(a) * d * 1.35, y + Math.sin(a) * d); } g.closePath(); g.fill(); };
    for (let j = 0; j < 6; j++) trozo(mancha, r() * G, r() * G, G * .22);
    for (let j = 0, n = 3 + Math.round(cuanto * 5); j < n; j++) { const a = (j + r() * .8) / n * 6.283, d = G * (.34 + r() * .24); trozo(viva, G / 2 + Math.cos(a) * d, G / 2 + Math.sin(a) * d, G * (.09 + cuanto * .2)); }
    for (let j = 0; j < 240; j++) { g.fillStyle = r() < .55 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.09)'; const k = E * (.5 + r() * 1.8); g.fillRect(r() * G, r() * G, k * (1 + r() * 3), k); }   // tinta gastada
    const v = g.createRadialGradient(G / 2, G / 2, G * .34, G / 2, G / 2, G * .74); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = v; g.fillRect(0, 0, G, G);
    const s = silueta(hoja, celda), hueco = G * .88, z = Math.min(hueco / s.w, hueco / s.h), w = s.w * z, h = s.h * z;
    g.imageSmoothingQuality = 'high'; g.shadowColor = 'rgba(2,6,14,.75)'; g.shadowOffsetX = g.shadowOffsetY = E * 2.4; g.shadowBlur = E * .6;
    g.drawImage(s.c, s.x0, s.y0, s.w, s.h, (G - w) / 2, (G - h) / 2, w, h); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = E * 3; g.strokeRect(0, 0, G, G);                       // canto de la ficha
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = E; g.strokeRect(E * 2, E * 2, G - E * 4, G - E * 4);
    T.drawImage(c, i % COLS * N, Math.floor(i / COLS) * N, N, N);
  });
  return Object.fromEntries(Object.entries(hojasF).map(([eq, [c]]) => [eq, c.toDataURL('image/webp', .84)]));
}, { lista, imagenes, F: FACCIONES, N, COLS });
await nav.close();

const DIR = path.join(RAIZ, 'public/iconos'), hojas = {};
fs.mkdirSync(DIR, { recursive: true });
for (const [eq, u] of Object.entries(webps)) {
  const datos = Buffer.from(u.split(',')[1], 'base64'), filas = Math.ceil((cuantos[eq] + 1) / COLS);
  fs.writeFileSync(path.join(DIR, eq + '.webp'), datos);
  hojas[eq] = { url: `./iconos/${eq}.webp?v=${createHash('sha1').update(datos).digest('hex').slice(0, 10)}`, filas };
  console.log(eq, cuantos[eq] + 1, 'iconos ·', Math.round(datos.length / 1024), 'KB');
}
fs.writeFileSync(path.join(RAIZ, 'src/data/ardides-sprites.js'), `// Generado por scripts/ardides-sprites.mjs: la hoja de cada facción (public/iconos) y el lugar de cada icono (no editar a mano).
export const COLUMNAS = ${COLS};
export const HOJAS = ${JSON.stringify(hojas, null, 1)};
export const SPRITES = ${JSON.stringify(indice, null, 1)};
`);
