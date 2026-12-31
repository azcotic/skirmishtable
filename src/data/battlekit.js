/**
 * Logos y retratos de equipo de battlekit.killteam.ru (proyecto de fans), autorizado por el usuario el 30-nov-2026 como
 * origen de imágenes, igual que el CDN de Steam: aquí solo hay ENLACES; el navegador del jugador baja las imágenes de su
 * origen y no se guarda nada de terceros en el repo ni en el sitio publicado. Si no cargan (sin red, nombre cambiado,
 * bloqueo del enlace externo), la interfaz usa los emblemas de pixel art propios (src/assets/ui/emb-*.png).
 * { [id del comando en el catálogo de Steam]: nombre del equipo en battlekit }
 */
const BASE = 'https://battlekit.killteam.ru/img';
export const BATTLEKIT = {
  '3352828814': 'nemesis-claw',       // Garra Némesis
  '3348897103': 'warpcoven',          // Aquelarre Disforme
  '2272196183': 'intercessors',       // Ángeles de la Muerte
  '3466172522': 'plague-marines',     // Marines de Plaga
  '3348911404': 'kommandos',          // Orkomandos
  '3464059773': 'fellgor-ravagers',   // Expoliagores Impíos
  '3604255424': 'wolf-scout',         // Exploradores Lobo
  '3356062570': 'vespid-stingwings',  // Aguijones Alados Véspid
  '3352896702': 'mandrakes',          // Mandrágoras
  'legion.condenados': 'legion-of-the-damned',   // Legión de los Condenados
  'pena.noblez': 'nobz-mob',          // Peña de Noblez
  '3499872484': 'raveners',           // Mántifex
  '3592724257': 'canoptek',           // Círculo Canóptico
  // Caballeros Grises: comando casero (no son un equipo de Kill Team 2024), sin logo en battlekit
  // Saurios de Lustria: comando casero, sin logo en battlekit (se usa el emblema propio)
};
// los recién salidos no tienen logo todavía y el de los Exploradores Lobo llega en blanco: se usa el emblema propio (facciones.js)
const SIN_LOGO = ['legion.condenados', 'pena.noblez', '3604255424'];
export const logoDe = id => BATTLEKIT[id] && !SIN_LOGO.includes(id) ? `${BASE}/faction_icons/${BATTLEKIT[id]}.svg` : null;
export const retratoCirculoDe = id => BATTLEKIT[id] ? `${BASE}/facciones/${BATTLEKIT[id]}.png` : null;
