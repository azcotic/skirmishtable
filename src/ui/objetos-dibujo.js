/**
 * Los objetos del equipo universal en el mapa 2D, vistos desde arriba y dibujados aquí (nada de terceros). Algo más gruesos que la pieza real
 * para que se lean en el teléfono; el color del bando va en el canto. dibujarObjeto devuelve el <g>, o null si el tipo no es de estos.
 */
const NS = "http://www.w3.org/2000/svg";
const O = "#0b0f10", ACERO = "#8b9698", OSC = "#4d5659", LUZ = "#c9d2d0", ORO = "#e3a93a", ROJO = "#ff4b35", HUESO = "#efe4c4";
const r1 = v => Math.round(v * 10) / 10;
const caja = (x, y, w, h, f, mas = "") => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${f}" ${mas}/>`;
const bola = (x, y, r, f, mas = "") => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${f}" ${mas}/>`;
const linea = (d, c, w, mas = "") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${r1(w)}" ${mas}/>`;
const calavera = (x, y, r) => `<g fill="${HUESO}" stroke="${O}" stroke-width="${r1(r * .16)}">` + `<path d="M${r1(x - r)} ${r1(y - r * .1)}a${r1(r)} ${r1(r)} 0 1 1 ${r1(2 * r)} 0c0 ${r1(r * .5)} ${r1(-r * .35)} ${r1(r * .55)} ${r1(-r * .4)} ${r1(r * .6)}v${r1(r * .45)}h${r1(-1.2 * r)}v${r1(-r * .45)}c${r1(-r * .05)} ${r1(-r * .05)} ${r1(-r * .4)} ${r1(-r * .1)} ${r1(-r * .4)} ${r1(-r * .6)}z"/></g>` +
  bola(x - r * .4, y, r * .27, O) + bola(x + r * .4, y, r * .27, O);
const rivetes = (xs, y, r) => xs.map(x => bola(x, y, r, LUZ, `stroke="${O}" stroke-width=".8"`)).join("");

const DIBUJO = {
  barricadaLigera(L, u, c) {
    const h = u * .72, w = L + u * .1, x = -w / 2, n = 6; let s = "";
    for (let i = 0; i < n; i += 2) s += `<path d="M${r1(x + w * i / n)} ${r1(h * .02)}h${r1(w / n)}l${r1(-h * .4)} ${r1(h * .42)}h${r1(-w / n)}z" fill="${O}" opacity=".8"/>`;
    return caja(x - 3, -h / 2 - 3, w + 6, h + 6, O, 'rx="4"') + caja(x, -h / 2, w, h, ACERO, 'rx="2"') + caja(x, h * .02, w, h * .44, ORO) + `<g>${s}</g>` + caja(x, -h / 2, w, h * .2, c) + rivetes([x + w * .12, x + w * .5, x + w * .88], -h * .12, u * .07);
  },
  barricadaPesada(L, u, c) {
    const h = u * .95, w = L + u * .1, x = -w / 2; let s = caja(x - 3.5, -h / 2 - 3.5, w + 7, h + 7, O, 'rx="4"');
    for (let i = 0; i < 4; i++) s += caja(x + w * i / 4 + 1.5, -h / 2, w / 4 - 3, h, i % 2 ? OSC : ACERO, 'rx="2"') + rivetes([x + w * (i + .2) / 4, x + w * (i + .8) / 4], h * .3, u * .075);
    return s + caja(x, -h / 2, w, h * .2, c) + calavera(0, h * .02, h * .36);
  },
  barricadaPortatil(L, u, c) {
    const w = L / 2, h = u * .5, arco = `M${r1(-w)} ${r1(h * .7)}Q0 ${r1(-h * 1.5)} ${r1(w)} ${r1(h * .7)}`;
    return linea(arco, O, u * .72 + 6, 'stroke-linecap="round"') + linea(arco, c, u * .72, 'stroke-linecap="round"') + linea(arco, ACERO, u * .5, 'stroke-linecap="round"') + linea(arco, O, u * .12, `stroke-dasharray="${r1(u * .5)} ${r1(u * .4)}"`) + bola(0, -h * .4, u * .2, ORO, `stroke="${O}" stroke-width="2"`);
  },
  alambre(L, u, c) {
    const n = Math.max(4, Math.round(L / (u * .42))), p = L / n; let a = "", b = "";
    for (let i = 0; i < n; i++) { const x = -L / 2 + p * (i + .5); a += bola(x, 0, p * .72, "none", `stroke="${O}" stroke-width="4.5"`); b += bola(x, 0, p * .72, "none", `stroke="${LUZ}" stroke-width="2"`) + linea(`M${r1(x - 4)} ${r1(-p * .72 - 4)}l8 8m0-8l-8 8`, LUZ, 1.8); }
    return a + b + [-1, 1].map(s => bola(s * L / 2, 0, u * .2, c, `stroke="${O}" stroke-width="2.5"`)).join("");
  },
  escalera(L, u, c) {
    const h = u * .85, w = L, x = -w / 2, n = 4; let s = "";
    for (let i = 0; i < n; i++) { const y = -h / 2 + h * (i + .5) / n; s += linea(`M${r1(x)} ${r1(y)}H${r1(-x)}`, O, 7) + linea(`M${r1(x)} ${r1(y)}H${r1(-x)}`, ORO, 3.6); }
    for (const k of [-1, 1]) s += linea(`M${r1(k * w / 2)} ${r1(-h / 2 - 3)}V${r1(h / 2 + 3)}`, O, 9, 'stroke-linecap="round"') + linea(`M${r1(k * w / 2)} ${r1(-h / 2 - 3)}V${r1(h / 2 + 3)}`, c, 4.6, 'stroke-linecap="round"');
    return s;
  },
  mina(L, u, c) {
    const r = u * .62; let s = "";
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; s += linea(`M0 0L${r1(Math.cos(a) * r * 1.28)} ${r1(Math.sin(a) * r * 1.28)}`, O, 8, 'stroke-linecap="round"') + linea(`M0 0L${r1(Math.cos(a) * r * 1.22)} ${r1(Math.sin(a) * r * 1.22)}`, ACERO, 4, 'stroke-linecap="round"'); }
    return bola(0, 0, u * 1.5, ROJO, `fill-opacity=".1" stroke="${ROJO}" stroke-width="2.5" stroke-dasharray="6 6"`) + s + bola(0, 0, r, OSC, `stroke="${O}" stroke-width="3"`) + bola(0, 0, r * .84, "none", `stroke="${c}" stroke-width="3.5"`) + calavera(0, 0, r * .46) + bola(0, -r * .86, r * .18, ROJO, 'class="parpadea"');
  },
  deposito(L, u, c) {
    const a = u * .62, balas = [-1, 0, 1].map(k => `<path d="M${r1(k * a * .5 - a * .15)} ${r1(a * .5)}v${r1(-a * .6)}q${r1(a * .15)} ${r1(-a * .45)} ${r1(a * .3)} 0v${r1(a * .6)}z" fill="${ORO}" stroke="${O}" stroke-width="1.5"/>`).join("");
    return bola(0, 0, u * 1.5, c, `fill-opacity=".1" stroke="${c}" stroke-width="2" stroke-dasharray="6 6"`) + caja(-a - 3, -a - 3, 2 * a + 6, 2 * a + 6, O, 'rx="5"') + caja(-a, -a, 2 * a, 2 * a, "#5d6b3c", 'rx="3"') + caja(-a, -a, 2 * a, a * .32, c) + balas;
  },
  comunicaciones(L, u, c) {
    const a = u * .6;
    return bola(0, 0, u * 1.5, c, `fill-opacity=".1" stroke="${c}" stroke-width="2" stroke-dasharray="6 6"`) + bola(0, 0, a + 3, O) + bola(0, 0, a, "#26444d", `stroke="${c}" stroke-width="3.5"`) + linea(`M0 ${r1(a * .6)}V${r1(-a * .15)}`, LUZ, 4, 'stroke-linecap="round"') + bola(0, -a * .2, a * .16, ORO) +
      [.36, .62].map(k => linea(`M${r1(-a * k)} ${r1(-a * .2 - a * k * .55)}A${r1(a * k)} ${r1(a * k)} 0 0 0 ${r1(-a * k)} ${r1(-a * .2 + a * k * .55)}M${r1(a * k)} ${r1(-a * .2 - a * k * .55)}A${r1(a * k)} ${r1(a * k)} 0 0 1 ${r1(a * k)} ${r1(-a * .2 + a * k * .55)}`, LUZ, 2.6, 'stroke-linecap="round"')).join("");
  },
};
export const tieneDibujo = tipo => !!DIBUJO[tipo];
// u: píxeles por pulgada del mapa; color: el del bando; giro: grados que gira el mapa (los redondos se dibujan derechos)
export function dibujarObjeto(m, u, color, padre, giro = 0) {
  if (!DIBUJO[m.tipo]) return null;
  const g = document.createElementNS(NS, "g");
  const rot = m.largo ? (m.rot || 0) * 180 / Math.PI : -giro;
  g.setAttribute("transform", `translate(${r1(m.x * u)} ${r1(m.y * u)}) rotate(${r1(rot)})`);
  g.setAttribute("pointer-events", "none"); g.setAttribute("data-objeto", m.tipo);
  g.innerHTML = DIBUJO[m.tipo]((m.largo || 0) * u, u, color);
  padre.appendChild(g);
  return g;
}
