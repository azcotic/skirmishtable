/**
 * Efectos del combate sobre un lienzo: hojas de sprites propias con transparencia (public/fx, scripts/fx-sprites.mjs), pedazos de
 * figura que salen volando y cifras de daño. Un lienzo por escena; solo dibuja mientras hay algo vivo. `tempo` frena todo a la vez
 * (la pausa del golpe y la cámara lenta del remate). No sabe nada de la partida.
 */
const V = 2, CUADROS = 12, COLUMNAS = 4, LADO = 256;
// los que son luz se suman al fondo; los líquidos y el humo lo tapan
const SUMA = new Set(["tajo", "energia", "sierra", "garras", "chispas", "rayos", "plasma", "gauss", "disforme", "fuego", "explosion"]);
const hojas = new Map();
export function cargarFx(ids) {
  return Promise.all([...new Set(ids)].map(id => {
    if (!hojas.has(id)) {
      const im = new Image(), listo = new Promise(ok => { im.onload = () => ok(im.decode ? im.decode().catch(() => {}) : 0); im.onerror = () => { hojas.delete(id); ok(); }; });
      im.src = `./fx/${id}.webp?v=${V}`; hojas.set(id, { im, listo });
    }
    return hojas.get(id).listo;
  }));
}
const reducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function crearFx(caja) {
  const c = document.createElement("canvas"), g = c.getContext("2d"); c.className = "fx-lienzo"; caja.appendChild(c);
  let vivos = [], reloj = 0, antes = 0, pedido = 0, tempo = 1, vuelta = 0, dpr = 1, W = 0, H = 0;
  const medir = () => { const r = caja.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); };
  const cuadro = ahora => {
    const dt = Math.min(50, ahora - antes); antes = ahora;
    if (vuelta && ahora >= vuelta) { tempo = 1; vuelta = 0; }
    reloj += dt * tempo;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    vivos = vivos.filter(v => reloj < v.t0 + v.ms);
    for (const v of vivos) { const t = (reloj - v.t0) / v.ms; if (t < 0) continue; g.save(); v.pinta(t, (reloj - v.t0) / 1000); g.restore(); }
    pedido = vivos.length ? requestAnimationFrame(cuadro) : 0;
    if (!pedido) g.clearRect(0, 0, W, H);
  };
  const meter = (ms, demora, pinta) => { if (!W) medir(); vivos.push({ t0: reloj + demora, ms, pinta }); if (!pedido) { antes = performance.now(); pedido = requestAnimationFrame(cuadro); } };

  return {
    // un sprite: x, y al centro; tam: lado en px; giro en radianes; espejo: mira al otro lado
    sprite(id, { x, y, tam = 220, giro = 0, ms = 620, demora = 0, espejo = false, alfa = 1, vx = 0, vy = 0, desde = 0 }) {   // desde: el primer cuadro (saltarse el arranque)
      const h = hojas.get(id); if (!h) return;
      meter(ms, demora, (t, s) => {
        if (!h.im.naturalWidth) return;
        const n = Math.min(CUADROS - 1, desde + Math.floor(t * (CUADROS - desde)));
        g.globalCompositeOperation = SUMA.has(id) ? "lighter" : "source-over"; g.globalAlpha = alfa;
        g.translate(x + vx * s, y + vy * s); g.rotate(giro); if (espejo) g.scale(-1, 1);
        g.drawImage(h.im, n % COLUMNAS * LADO, Math.floor(n / COLUMNAS) * LADO, LADO, LADO, -tam / 2, -tam / 2, tam, tam);
      });
    },
    // la figura (una imagen de la página) se rompe en pedazos que caen; empuje: hacia dónde los lanza el golpe (px/s)
    deshacer(img, { empuje = 160, ms = 1500, espejo = false, ceniza = false } = {}) {
      const r = img.getBoundingClientRect(), b = caja.getBoundingClientRect();
      if (!img.naturalWidth || !r.width) return;
      // object-fit: contain, apoyada abajo
      const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k, x0 = r.left - b.left + (r.width - w) / 2, y0 = r.bottom - b.top - h;
      const o = document.createElement("canvas"); o.width = Math.ceil(w * dpr || w); o.height = Math.ceil(h * dpr || h);
      const q = o.getContext("2d"); if (espejo) { q.translate(o.width, 0); q.scale(-1, 1); } q.drawImage(img, 0, 0, o.width, o.height);
      const lado = Math.max(9, w / 13), P = [];
      for (let y = 0; y < h; y += lado) for (let x = 0; x < w; x += lado) {
        const cy = y / h, az = Math.random;
        P.push({ x, y, vx: empuje * (.3 + az() * .9) * (1.15 - cy * .5) + (az() - .5) * 150, vy: (ceniza ? -40 : -190) * az() - (1 - cy) * 60, w: (az() - .5) * 9, sale: ceniza ? cy * .45 + az() * .12 : az() * .07, f: az() });
      }
      meter(ms, 0, (t, s) => {
        const e = o.width / w;
        for (const p of P) {
          const u = Math.max(0, s - p.sale * ms / 1000), vida = 1 - Math.max(0, t - p.sale) / (1 - p.sale) * (1 + p.f * .5);
          if (vida <= 0) continue;
          g.save(); g.globalAlpha = Math.min(1, vida * 1.6);
          g.translate(x0 + p.x + lado / 2 + p.vx * u, y0 + p.y + lado / 2 + p.vy * u + (ceniza ? -30 : 620) * u * u); g.rotate(p.w * u); const z = ceniza ? vida : .5 + vida * .5; g.scale(z, z);
          const l = lado / 2 + .6; if (u > 0) { g.beginPath(); g.moveTo(-l, -l * (.4 + p.f * .6)); g.lineTo(l * (.3 + p.f * .7), -l); g.lineTo(l, l * (.9 - p.f * .5)); g.lineTo(-l * .4, l); g.closePath(); g.clip(); }
          g.drawImage(o, p.x * e, p.y * e, lado * e, lado * e, -l, -l, 2 * l, 2 * l); g.restore();
        }
      });
    },
    // un dado que se parte
    romper(x, y, color, { n = 16, lado = 13 } = {}) {
      const P = Array.from({ length: n }, () => ({ a: Math.random() * 6.283, v: 90 + Math.random() * 260, w: (Math.random() - .5) * 16, l: lado * (.4 + Math.random()), f: Math.random() }));
      meter(800, 0, (t, s) => { for (const p of P) { g.save(); g.globalAlpha = 1 - t * t; g.translate(x + Math.cos(p.a) * p.v * s, y + Math.sin(p.a) * p.v * s - 90 * s + 640 * s * s); g.rotate(p.w * s); g.fillStyle = color; g.beginPath(); g.moveTo(-p.l * .6, -p.l * .5); g.lineTo(p.l * .6, -p.l * (.2 + p.f * .4)); g.lineTo(p.l * (.1 + p.f * .4), p.l * .6); g.closePath(); g.fill(); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(-p.l * .4, -p.l * .4, p.l * .6, 1.6); g.restore(); } });
    },
    // un texto que salta con peso (daño, ¡Bloqueado!)
    texto(txt, { x, y, tam = 76, color = "#ff6a4a", ms = 1100, demora = 0 }) {
      meter(ms, demora, t => { const e = t < .12 ? 2.3 - 1.45 * (t / .12) : t < .22 ? .85 + .15 * (t - .12) / .1 : 1; g.globalAlpha = Math.min(1, t * 14, (1 - t) * 4); g.translate(x, y - Math.max(0, t - .3) * 46); g.scale(e, e);
        g.font = `900 ${tam}px "Big Shoulders", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = tam * .17; g.strokeStyle = "#14080a"; g.strokeText(txt, 0, 0); g.fillStyle = color; g.fillText(txt, 0, 0); });
    },
    // frena el tiempo de los efectos durante ms (0,05: la pausa del golpe; 0,3: cámara lenta)
    frenar(k, ms) { if (reducido()) return; tempo = k; vuelta = performance.now() + ms; },
    centro(el) { const r = el.getBoundingClientRect(), b = caja.getBoundingClientRect(); return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, w: r.width, h: r.height }; },
    medir, quitar() { cancelAnimationFrame(pedido); vivos = []; c.remove(); },
  };
}

/* ---------- qué efecto, qué sonido y qué muerte le toca a cada cual ---------- */
// arma -> { fx, son }; la primera que coincide manda
const ARMAS = [
  [/sierra/i, "sierra", "sierra"], [/plasma|flujo/i, "plasma", "plasma"], [/gauss|atomizador|tembloarcha|transdimensional/i, "gauss", "plasma"], [/tesla|chispazo|kalambra/i, "rayos", "energia"],
  [/fusi[óo]n|melta/i, "plasma", "plasma"], [/llama|incinerad|achicharrad|fuego|regurgitador/i, "fuego", "llamas"], [/granada|misil|bomba|dinamita|exploz|lanzakobet|lanzagranad/i, "explosion", "explosion"],
  [/psic|psil|disform|condenaci|quemar mente|entrop|maldici|r[úu]nico|b[áa]culo|khopesh|celestial|rayo astral/i, "disforme", "disforme"],
  [/garra|zarpa|colmillo|mordi|cuchillas triples|alfanjes/i, "garras", "garra"], [/energ|n[ée]mesis|celestita|rel[áa]mpago|power/i, "energia", "energia"],
  [/pu[ñn]o|maza|martillo|mayal|ariete|aplasta|bast[óo]n|culata/i, "golpe", "golpe"],
];
export function efectoDeArma(nombre, tipo) {
  for (const [re, fx, son] of ARMAS) if (re.test(nombre || "")) return { fx, son };
  return tipo === "fight" ? { fx: "tajo", son: "corte" } : { fx: "explosion", son: "bolter" };
}
// cómo sangra y cómo grita cada comando (la clave de su emblema, facciones.js)
export function cuerpoDe(emblema, nombre = "") {
  if (emblema === "cc") return { sangre: "aceite", grito: "apagado", ceniza: false, extra: "rayos" };
  if (emblema === "ad" && /r[úu]brica/i.test(nombre)) return { sangre: "humo", grito: "susurro", ceniza: true, extra: "disforme" };   // armaduras vacías: polvo
  if (emblema === "mp") return { sangre: "icor", grito: "gritoVox", ceniza: false };
  if (emblema === "fg" || emblema === "ad" || /lobo fenris|fenrisian/i.test(nombre)) return { sangre: "sangre", grito: "rugido", ceniza: false };
  if (emblema === "lc") return { sangre: "humo", grito: "susurro", ceniza: true, extra: "fuego" };   // espectros: se deshacen en ceniza
  if (emblema === "ok" || emblema === "nz") return { sangre: "sangre", grito: "alarido", ceniza: false };
  if (emblema === "sl") return { sangre: "sangre", grito: "chillido", ceniza: false };
  return { sangre: "sangre", grito: "gritoVox", ceniza: false };
}
