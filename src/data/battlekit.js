/**
 * Logos y retratos de equipo de battlekit.killteam.ru (proyecto de fans), autorizado por el usuario el 30-nov-2026 como
 * origen de imágenes, igual que el CDN de Steam: aquí solo hay ENLACES; el navegador del jugador baja las imágenes de su
 * origen y no se guarda nada de terceros en el repo ni en el sitio publicado. Si no cargan (sin red, nombre cambiado,
 * bloqueo del enlace externo), la interfaz usa emblemas de pixel art propios (src/assets/ui/emb-*.png).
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
  '3499872484': 'raveners',           // Mántifex
  '3466150755': 'pathfinders',        // Rastreadores
  'bandaestirpe.acechante': 'farstalker-kinband',   // Bandaestirpe Acechante
  'sucesores.recuperadores': 'hearthkyn-salvager',   // Sucesores Recuperadores
  '3592724257': 'canoptek',           // Círculo Canóptico
  // Caballeros Grises: comando casero (no son un equipo de Kill Team 2024), sin logo en battlekit
  // Marea Skaven: comando casero, sin logo ni foto en battlekit
  // Saurios de Lustria: comando casero, sin logo en battlekit (se usa el emblema propio)
};
// el de los Exploradores Lobo llega en blanco. Quien no tenga logo aquí lleva un emblema propio con el mismo trazo (facciones.js)
const SIN_LOGO = ['3604255424'];
export const logoDe = id => BATTLEKIT[id] && !SIN_LOGO.includes(id) ? `${BASE}/faction_icons/${BATTLEKIT[id]}.svg` : null;

// Foto de la miniatura de cada comando, recortada y sin fondo (unos 230 px, de 25 a 90 KB), para la elección de comando: un enlace, como los
// logos. Los Saurios y los Caballeros Grises no están ahí: llevan la imagen que hizo el usuario (facciones.js, FOTO_PROPIA)
const FOTO = {
  ...BATTLEKIT,
  'exoditas.dragoneros': 'exodite-dragon-master', 'pena.noblez': 'nobz-mob', 'legion.condenados': 'legion-of-the-damned', 'xv26.sigilo': 'xv26-stealth-battlesuit',
};
export const fotoDe = id => FOTO[id] ? `${BASE}/facciones/${FOTO[id]}.png` : null;
