/**
 * Contraste, brillo y penumbra del terreno en el mapa 2D (sección «Terreno» del menú ☰, menuunico.js). Solo cambia el suelo y la
 * escenografía: las fichas, las zonas y los letreros quedan igual.
 *
 * Mientras se arrastra un control, la foto lleva un filtro CSS; al soltar se hace una copia ya ajustada y el filtro se quita, para que
 * deslizar el mapa y redibujarlo cueste lo mismo que antes. Donde el navegador no sabe filtrar en un canvas, se queda el filtro.
 */
import { options, setOption } from './options.js';
import { svg } from './dom.js';

export const TERRENO = { contraste: [60, 200, 100], brillo: [60, 200, 100], penumbra: [0, 70, 36] };   // [mínimo, máximo, de fábrica], en %
for (const [k, [min, max, base]] of Object.entries(TERRENO)) if (!(options[k] >= min && options[k] <= max)) options[k] = base;
export const terrenoTocado = () => Object.entries(TERRENO).some(([k, v]) => options[k] !== v[2]);

const filtro = () => (options.contraste === 100 && options.brillo === 100 ? "" : `contrast(${options.contraste}%) brightness(${options.brillo}%)`);
let copia = { de: null, filtro: null, url: null }, turno = 0;
const foto = () => svg.querySelector("image[data-foto]"), dibujo = () => svg.querySelector("[data-terreno]");

// lo que dibuja board.js al montar el mapa: la foto ajustada si ya está hecha, o la original con el filtro puesto
export function fotoAjustada(url) {
  const f = filtro();
  if (!f) return { href: url, filtro: "" };
  if (copia.de === url && copia.filtro === f) return { href: copia.url, filtro: "" };
  hornear(url);
  return { href: url, filtro: f };
}
export const filtroDibujo = filtro;   // el mapa dibujado, sin foto

async function hornear(url) {
  const f = filtro(), n = ++turno;
  try {
    const im = new Image(); im.src = url; await im.decode();
    const c = document.createElement("canvas"), g = c.getContext("2d");
    if (!("filter" in g)) return;
    c.width = im.naturalWidth; c.height = im.naturalHeight; g.filter = f; g.drawImage(im, 0, 0);
    const b = await new Promise(ok => c.toBlob(ok, "image/webp", 0.9));
    if (!b || n !== turno) return;                 // mientras tanto se movió otra vez el control
    const vieja = copia.url; copia = { de: url, filtro: f, url: URL.createObjectURL(b) };
    const el = foto();
    if (el && el.dataset.origen === url) {
      const lista = new Image(); lista.src = copia.url; await lista.decode();   // ya decodificada: el cambio no parpadea
      if (n === turno) { el.setAttribute("href", copia.url); el.style.filter = ""; }
    }
    if (vieja) setTimeout(() => URL.revokeObjectURL(vieja), 2000);
  } catch (e) { /* se queda el filtro CSS */ }
}

// Al mover un control: se ve al momento
export function probarTerreno(k, v) {
  options[k] = v; turno++;
  const el = foto(), d = dibujo();
  if (el) { if (el.getAttribute("href") !== el.dataset.origen) el.setAttribute("href", el.dataset.origen); el.style.filter = filtro(); }
  else if (d) d.style.filter = filtro();
  const s = svg.querySelector("[data-penumbra]"); if (s) s.setAttribute("opacity", opacidadPenumbra(!!el));
}
// Al soltarlo: se recuerda y se hace la copia ajustada
export function fijarTerreno(k, v) {
  probarTerreno(k, v); setOption(k, v);
  const el = foto(); if (!el) return;
  const a = fotoAjustada(el.dataset.origen); el.setAttribute("href", a.href); el.style.filter = a.filtro;
}
export function restablecerTerreno() { for (const [k, v] of Object.entries(TERRENO)) if (options[k] !== v[2]) fijarTerreno(k, v[2]); }
// lo oscuro que queda lo que el agente no ve; sobre el mapa dibujado, claro de por sí, menos de la mitad
export const opacidadPenumbra = conFoto => +(options.penumbra / 100 * (conFoto ? 1 : 0.42)).toFixed(3);
