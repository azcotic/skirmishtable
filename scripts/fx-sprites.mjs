/**
 * Genera los efectos del combate (public/fx/<id>.webp): una hoja por efecto, 12 cuadros de 256 px en 4 × 3, con transparencia.
 * Todo es arte propio hecho aquí por simulación: fuego, humo y energía salen de ruido fractal con una rampa de color; los líquidos,
 * de gotas fundidas con su brillo; tajos, chispas y rayos, de trazos con luz. Los reproduce src/ui/fx-canvas.js.
 * Uso: node scripts/fx-sprites.mjs [id,id…]
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const solo = process.argv[2] ? process.argv[2].split(',') : null;
const b = await chromium.launch(), p = await b.newPage();
p.on('pageerror', e => console.log('ERR', e.message));
await p.setContent('<canvas></canvas>');
const hojas = await p.evaluate(solo => {
  const T = 256, N = 12, S = 2, W = T * S;     // cada cuadro se dibuja al doble y se reduce
  let sem = 1; const rnd = () => (sem = (sem * 16807) % 2147483647) / 2147483647, az = (a, b) => a + rnd() * (b - a);
  const nuevo = (w = W, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  // ruido fractal
  const perm = Array.from({ length: 512 }, (_, i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); });
  const h2 = (x, y, z) => perm[(x * 57 + y * 131 + z * 313 & 511)], sm = t => t * t * (3 - 2 * t);
  const ruido = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z), L = (a, b, t) => a + (b - a) * t;
    const c = k => L(L(h2(X, Y, Z + k), h2(X + 1, Y, Z + k), u), L(h2(X, Y + 1, Z + k), h2(X + 1, Y + 1, Z + k), u), v); return L(c(0), c(1), w); };
  const fbm = (x, y, z) => ruido(x, y, z) * .5 + ruido(x * 2.1, y * 2.1, z * 1.6 + 7) * .27 + ruido(x * 4.3, y * 4.3, z * 2.3 + 13) * .15 + ruido(x * 8.7, y * 8.7, z * 3 + 19) * .08;
  // rampas: [valor, r, g, b, a]
  const rampa = (R, v) => { v = Math.max(0, Math.min(1, v)); let i = 1; while (i < R.length - 1 && R[i][0] < v) i++; const A = R[i - 1], B = R[i], t = Math.max(0, Math.min(1, (v - A[0]) / (B[0] - A[0] || 1))); return [1, 2, 3, 4].map(k => A[k] + (B[k] - A[k]) * t); };
  const FUEGO = [[0, 40, 6, 0, 0], [.18, 90, 14, 2, .55], [.4, 214, 58, 8, .92], [.62, 255, 146, 28, 1], [.82, 255, 226, 120, 1], [1, 255, 255, 236, 1]];
  const HUMO = [[0, 20, 18, 17, 0], [.3, 34, 31, 29, .45], [.7, 74, 68, 63, .82], [1, 128, 118, 108, .92]];
  const DISF = [[0, 30, 0, 50, 0], [.2, 74, 8, 120, .5], [.45, 176, 34, 190, .9], [.7, 255, 96, 206, 1], [.88, 255, 196, 246, 1], [1, 255, 255, 255, 1]];
  const PLASMA = [[0, 0, 14, 60, 0], [.2, 4, 50, 150, .5], [.45, 20, 130, 238, .92], [.7, 110, 214, 255, 1], [1, 246, 255, 255, 1]];
  const VERDE = [[0, 0, 30, 6, 0], [.2, 6, 84, 24, .5], [.45, 30, 190, 66, .92], [.72, 150, 255, 140, 1], [1, 246, 255, 240, 1]];
  // campo por píxel: f(x, y en -1..1, t 0..1) -> intensidad
  const campo = (R, f) => t => { const [c, g] = nuevo(T), im = g.createImageData(T, T), d = im.data;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const [r, gg, bb, a] = rampa(R, f((i - T / 2) / (T / 2), (j - T / 2) / (T / 2), t)), k = 4 * (j * T + i); d[k] = r; d[k + 1] = gg; d[k + 2] = bb; d[k + 3] = a * 255; }
    g.putImageData(im, 0, 0); return c; };
  const bola = (vel = 1, semilla = 0, dureza = 1) => (x, y, t) => { const r = Math.hypot(x, y), R = .22 + .66 * Math.pow(t, .42), n = fbm(x * 2.6 + semilla, y * 2.6 - t * 1.4 * vel, t * 3 + semilla), borde = 1 - r / (R * (.62 + n * .72));
    const hueco = Math.max(0, t - .42) * 2.1; return Math.min(1, Math.max(0, borde * 1.5 * dureza) * (1.2 - t * .9) * (.2 + n * 1.45) - hueco * (1.15 - n * 1.3)) * (r > .97 ? 0 : 1); };
  // ---- trazos con luz: se dibujan sobre negro sumando y al final el negro pasa a transparente
  const luz = dibujo => t => { const [c, g] = nuevo(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.translate(W / 2, W / 2); dibujo(g, t); g.setTransform(1, 0, 0, 1, 0, 0);
    const im = g.getImageData(0, 0, W, W), d = im.data; for (let k = 0; k < d.length; k += 4) { const m = Math.max(d[k], d[k + 1], d[k + 2]) * d[k + 3] / 255; if (m) { const q = 255 / Math.max(d[k], d[k + 1], d[k + 2], 1); d[k] *= q; d[k + 1] *= q; d[k + 2] *= q; } d[k + 3] = m; } g.putImageData(im, 0, 0); return c; };
  const trazo = (g, pts, col, ancho, a) => { for (const [w, k] of [[5, .1], [2.4, .24], [1, .8]]) { g.strokeStyle = `rgba(${col},${a * k})`; g.lineWidth = ancho * w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } g.strokeStyle = `rgba(255,255,255,${a * .9})`; g.lineWidth = ancho * .4; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
  const halo = (g, x, y, r, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.35, `rgba(${col},${a * .42})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  // chispas con gravedad y roce
  const chispas = (n, o) => { sem = o.sem || 11; const L = Array.from({ length: n }, () => ({ a: az(o.a0 ?? 0, o.a1 ?? 6.283), v: az(.25, 1) * (o.v || 1), n: az(0, o.nace || .05), l: az(.45, 1), w: az(.5, 1.5) }));
    const pos = (s, t) => { const k = 1 - Math.exp(-3.2 * t); return [Math.cos(s.a) * s.v * k * W * .47, Math.sin(s.a) * s.v * k * W * .47 + (o.g ?? .5) * t * t * W * .4]; };
    return (g, t) => { for (const s of L) { const q = (t - s.n) / s.l; if (q <= 0 || q >= 1) continue; const A = pos(s, q * .9), B = pos(s, Math.max(0, q * .9 - .07)); trazo(g, [B, A], o.col(q), s.w * (o.w || 2) * (1 - q * .5), (1 - q) ** .7); } }; };
  const caliente = q => q < .25 ? '255,236,170' : q < .6 ? '255,170,60' : '240,84,20';
  // tajo: una media luna afilada que barre y se deshace en hebras
  const luna = (g, t, { col, r = .37, grueso = .15, giro = -.6, barrido = 2.5, x = 0, y = 0, rugoso = 0 }) => { const ab = Math.min(1, t / .34), cola = Math.max(0, (t - .2) / .8), a0 = giro - barrido / 2 + barrido * cola * .85, a1 = giro - barrido / 2 + barrido * (1 - (1 - ab) ** 3), M = 60, al = (1 - t) ** 1.15;
    if (a1 <= a0 + .02) return; g.save(); g.translate(x * W, y * W);
    for (const [e, k, c] of [[1.9, .16, col], [1.25, .4, col], [.72, .75, col], [.34, 1, '255,255,255']]) { g.beginPath(); const pt = (u, f) => { const an = a0 + (a1 - a0) * u, gr = Math.sin(Math.PI * Math.min(1, u * 1.02) ** 1.7) * grueso * e * (1 - t * .55), j = rugoso ? (ruido(u * 34, t * 9, f) - .5) * rugoso : 0; return [Math.cos(an) * W * (r + f * gr + j) * 1.15, Math.sin(an) * W * (r + f * gr + j)]; };
      for (let i = 0; i <= M; i++) g[i ? 'lineTo' : 'moveTo'](...pt(i / M, .32)); for (let i = M; i >= 0; i--) g.lineTo(...pt(i / M, -.68)); g.closePath(); g.fillStyle = `rgba(${c},${al * k})`; g.fill(); }
    const P = a1; if (t < .4) halo(g, Math.cos(P) * W * r * 1.15, Math.sin(P) * W * r, W * .17, col, .9 * (1 - t / .4)); g.restore(); };
  const rayo = (g, x0, y0, x1, y1, col, w, a, d = 5) => { let P = [[x0, y0], [x1, y1]], k = Math.hypot(x1 - x0, y1 - y0) * .22; for (let i = 0; i < d; i++) { const Q = [P[0]]; for (let j = 1; j < P.length; j++) { const [ax, ay] = P[j - 1], [bx, by] = P[j], n = az(-k, k), l = Math.hypot(bx - ax, by - ay) || 1; Q.push([(ax + bx) / 2 - (by - ay) / l * n, (ay + by) / 2 + (bx - ax) / l * n], P[j]); } P = Q; k *= .52; } trazo(g, P, col, w, a); return P; };
  const rayos = (n, col, radio = .46) => (g, t) => { sem = 5 + Math.floor(t * N) * 97; const a = (1 - t) ** .8; halo(g, 0, 0, W * .3 * (1 - t * .4), col, a * .8); for (let i = 0; i < n; i++) { const an = az(0, 6.283), r = W * radio * az(.55, 1) * Math.min(1, .45 + t * 2); const P = rayo(g, 0, 0, Math.cos(an) * r, Math.sin(an) * r, col, az(1.4, 3.4), a); if (rnd() > .35) { const [x, y] = P[Math.floor(P.length * az(.3, .7))]; rayo(g, x, y, x + az(-1, 1) * r * .5, y + az(-1, 1) * r * .5, col, 1.2, a * .8, 4); } } };
  // líquidos: gotas fundidas por desenfoque y umbral, con volumen y brillo
  const liquido = (base, luzc, o) => { sem = o.sem; const G = Array.from({ length: o.n }, (_, i) => { const f = rnd() < .78, u = az(-1, 1); return { a: f ? u * Math.abs(u) * 1.15 - .25 : az(0, 6.283), v: f ? az(.12, 1) : az(.08, .5), r: i < 9 ? az(11, 19) : i < 50 ? az(5, 10) : az(2, 5), l: az(.55, 1.1), e: az(1.6, 4.2) }; });
    return t => { const [c, g] = nuevo(); g.translate(W / 2, W / 2); g.fillStyle = '#fff'; const k = 1 - Math.exp(-3.6 * t);
      for (const s of G) { const x = Math.cos(s.a) * s.v * k * W * .44, y = Math.sin(s.a) * s.v * k * W * .4 + (o.g || .55) * t * t * W * .42, r = s.r * S * .62 * (1 - (t / s.l) ** 2.4); if (r <= .6) continue; g.save(); g.translate(x, y); g.rotate(Math.atan2(Math.sin(s.a) * s.v + t * 1.1, Math.cos(s.a) * s.v)); g.beginPath(); g.ellipse(0, 0, r * (1 + (s.e - 1) * (1 - t)), r * .8, 0, 0, 7); g.fill(); g.restore(); }
      const [d, h] = nuevo(); h.filter = `blur(${1.5 * S}px)`; h.drawImage(c, 0, 0); const im = h.getImageData(0, 0, W, W), q = im.data, A = new Float32Array(W * W); for (let i = 0; i < A.length; i++) A[i] = q[4 * i + 3] / 255;
      for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, v = A[i], al = Math.max(0, Math.min(1, (v - .3) * 9)); q[4 * i + 3] = al * 255; if (!al) continue; const nx = A[i - 1] - A[i + 1], ny = A[i - W] - A[i + W], som = Math.max(0, Math.min(1, .5 - (nx + ny) * 7)), br = Math.max(0, -(nx + ny) * 9 - .8) ** 2 * .8; for (let z = 0; z < 3; z++) q[4 * i + z] = Math.min(255, base[z] * (.38 + som * .9) * (1.15 - .4 * v) + luzc[z] * Math.min(1, br)); }
      h.filter = 'none'; h.putImageData(im, 0, 0); return d; }; };
  const mezcla = (...f) => t => { const [c, g] = nuevo(); for (const x of f) g.drawImage(x(t), 0, 0, W, W); return c; };
  const suma = (...f) => (g, t) => f.forEach(x => x(g, t));
  const frio = () => '190,214,255', cel = '70,170,255';
  const EF = {
    tajo: luz(suma((g, t) => luna(g, t, { col: '170,196,226', x: -.3 }), chispas(26, { col: caliente, v: .8, sem: 3, w: 1.6 }))),
    energia: luz(suma((g, t) => luna(g, t, { col: cel, grueso: .19, rugoso: .03, x: -.3 }), (g, t) => { sem = 31 + Math.floor(t * N) * 61; const a = (1 - t) ** .7; g.save(); g.translate(-.3 * W, 0); for (let i = 0; i < 6; i++) { const u = az(-1.9, .8), v = u + az(.3, .9), r = W * .39; rayo(g, Math.cos(u) * r * 1.15, Math.sin(u) * r, Math.cos(v) * r * az(.6, 1.3), Math.sin(v) * r * az(.6, 1.25), '120,200,255', az(1.2, 2.6), a, 4); } g.restore(); }, chispas(22, { col: () => '130,206,255', v: .95, sem: 8, g: .1, w: 1.5 }))),
    sierra: luz(suma((g, t) => luna(g, t, { col: '255,150,50', grueso: .13, rugoso: .055, giro: -.2, x: -.32 }), chispas(150, { col: caliente, a0: -2.5, a1: .5, nace: .55, sem: 17, w: 2.1, g: .75 }), (g, t) => halo(g, 0, 0, W * .2 * (1 - t * .5), '255,170,70', .95 * (1 - t) * (.7 + .3 * Math.sin(t * 60))))),
    garras: luz((g, t) => [-.17, 0, .17].forEach((x, i) => { const q = t * 1.25 - i * .07; if (q > 0 && q < 1) luna(g, q, { col: '255,110,96', r: .62, grueso: .075, giro: .0, barrido: 1.25, x: x - .56, y: x * .25 }); })),
    golpe: mezcla(campo(HUMO, (x, y, t) => { const r = Math.hypot(x, y * 1.15), R = .15 + .78 * t ** .5, n = fbm(x * 3, y * 3, t * 2); return Math.max(0, 1 - Math.abs(r - R * .8) / (.1 + .26 * n)) * (1 - t) ** .8 * (.5 + n) * (r > .98 ? 0 : 1); }),
      luz(suma((g, t) => { if (t < .6) { const a = 1 - t / .6; g.strokeStyle = `rgba(255,232,180,${a})`; g.lineWidth = W * .035 * a; g.beginPath(); g.arc(0, 0, W * (.08 + .38 * t ** .5), 0, 7); g.stroke(); halo(g, 0, 0, W * .3, '255,214,140', a); sem = 23; for (let i = 0; i < 12; i++) { const an = i * .5236 + az(-.2, .2), l = W * az(.2, .46); trazo(g, [[Math.cos(an) * l * t, Math.sin(an) * l * t], [Math.cos(an) * l * Math.min(1, t * 2.4 + .2), Math.sin(an) * l * Math.min(1, t * 2.4 + .2)]], '255,220,150', 5 * a, a); } } }, chispas(30, { col: caliente, sem: 29, w: 2.2 })))),
    chispas: luz(suma((g, t) => { if (t < .4) { const a = 1 - t / .4; halo(g, 0, 0, W * .34 * a + 10, '255,240,200', a); sem = 41; for (let i = 0; i < 8; i++) { const an = i * .785 + .39, l = W * (i % 2 ? .22 : .42) * (.5 + t * 1.6); trazo(g, [[0, 0], [Math.cos(an) * l, Math.sin(an) * l]], '255,236,190', 4 * a, a); } } }, chispas(90, { col: caliente, sem: 43, w: 2 }))),
    explosion: mezcla(campo(HUMO, (x, y, t) => t < .2 ? 0 : bola(.8, 5, .9)(x, y + .08 * t, Math.min(1, t * .8)) * .9), campo(FUEGO, bola(1.2, 2, 1.25)), luz(chispas(50, { col: caliente, sem: 47, w: 2.2, v: 1.05 }))),
    fuego: campo(FUEGO, (x, y, t) => { const yy = y + .15, n = fbm(x * 3, y * 2.6 + t * 4.4, t * 3), forma = 1 - Math.hypot(x * (1.35 + Math.max(0, -yy) * .9), yy * .82) / (.5 + n * .55); return Math.min(1, Math.max(0, forma * 1.75) * (.12 + n * 1.5)) * (.55 + .45 * Math.min(1, t * 5)) * Math.min(1, .25 + (1 - t) * 1.5); }),
    humo: campo(HUMO, bola(.5, 9, .85)),
    plasma: mezcla(campo(PLASMA, bola(1.6, 14, 1.2)), luz(rayos(5, '110,214,255', .44))),
    disforme: mezcla(campo(DISF, (x, y, t) => { const a = Math.atan2(y, x) + Math.hypot(x, y) * 2.6 - t * 3, r = Math.hypot(x, y); return bola(1, 21, 1.15)(Math.cos(a) * r, Math.sin(a) * r, t); }), luz(rayos(4, '255,120,230', .42))),
    gauss: mezcla(campo(VERDE, bola(1.4, 33, 1.1)), luz(rayos(6, '110,255,130', .45))),
    rayos: luz(rayos(9, '120,196,255')),
    sangre: liquido([150, 6, 8], [255, 128, 116], { n: 260, sem: 61 }),
    icor: liquido([96, 122, 18], [236, 255, 170], { n: 230, sem: 67 }),
    aceite: liquido([22, 24, 28], [150, 210, 170], { n: 220, sem: 71 }),
  };
  const out = {};
  for (const [id, f] of Object.entries(EF)) { if (solo && !solo.includes(id)) continue; const [c, g] = nuevo(4 * T, 3 * T); g.imageSmoothingQuality = 'high'; for (let i = 0; i < N; i++) g.drawImage(f((i + .5) / N), i % 4 * T, Math.floor(i / 4) * T, T, T); out[id] = c.toDataURL('image/webp', .82); }
  return out;
}, solo);
fs.mkdirSync('public/fx', { recursive: true });
let kb = 0;
for (const [id, u] of Object.entries(hojas)) { const d = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(`public/fx/${id}.webp`, d); kb += d.length / 1024; console.log(id, Math.round(d.length / 1024), 'KB'); }
console.log('total', Math.round(kb), 'KB');
await b.close();
