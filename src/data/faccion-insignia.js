/**
 * El modelo "insignia" de cada comando para su retrato en el carrusel de facciones (src/view3d/retratos.js,
 * retratoDeFaccion): UN solo modelo ligero y reconocible por comando, para no bajar el equipo entero antes de elegirlo.
 * Solo el NOMBRE del modelo tal como aparece en el catálogo de Steam (src/data/tts-teams.js, donde están los enlaces):
 * { [id del comando]: "nombre del modelo" }. Sin enlaces ni imágenes; los archivos que baja el navegador son los mismos
 * que usará la partida.
 */
export const FACCION_INSIGNIA = {
  "3352828814": "Visionary",                 // Garra Némesis
  "3348897103": "Sorcerer of Destiny",       // Aquelarre Disforme (versión clásica)
  "2272196183": "Assault Intercessor Sergeant",   // Ángeles de la Muerte (pedido del usuario)
  "3272457903": "Saurus Oldblood",           // Saurios de Lustria: su líder, el Saurio Escamadura (pedido del usuario)
  "3466172522": "Plague Marine Champion",    // Marines de Plaga
  "3348911404": "Kommando Boss Nob",         // Orkomandos
  "3464059773": "Ironhorn",                  // Expoliagores Impíos
  "3604255424": "Pack Leader",               // Exploradores Lobo
  "2591533422": "Grey Knight Justicar (Nemesis force sword)",   // Caballeros Grises
  "3592724257": "Geomancer",                 // Círculo Canóptico
  "3356062570": "Vespid Strain Leader",      // Aguijones Alados Véspid
  "3352896702": "Nightfiend",                // Mandrágoras
  "3499872484": "Ravener Prime",             // Mántifex
  "legion.condenados": "Sargento de la Legión",   // Legión de los Condenados
  "xv26.sigilo": "Shas'vre XV26",            // Exoarmaduras XV26 Sigilo
  "3466150755": "Shas'ui Pathfinder",     // Rastreadores
  "bandaestirpe.acechante": "Negociamuertes (Rifle Kroot)",   // Bandaestirpe Acechante
  "exoditas.dragoneros": "Filo del Clan",   // Señores Dragoneros Exoditas
  "sucesores.recuperadores": "Theyn",   // Sucesores Recuperadores
  "delirio.caballeros": "Archirregente Abominable",   // Los Caballeros del Delirio
  "skaven.marea": "Señor de las Garras",   // Marea Skaven
  "pena.noblez": "Jefe Kazike (Akribillador pezado ezpezial)",   // Peña de Noblez
};
/**
 * Giro extra (grados) sobre el frente que se adivina solo (frenteAuto, por dónde pesan mochila y capa) cuando la
 * insignia sale de espaldas o de lado en el carrusel: { [id del comando]: grados }. Solo números.
 */
export const GIRO_INSIGNIA = {
  "2591533422": 180,                          // Caballeros Grises: el Justicar salía de espaldas
  "3356062570": 270,                          // Aguijones Alados Véspid: el Himenóptero salía de espaldas
  "3352896702": 270,                          // Mandrágoras: el Demonio Nocturno salía de lado
  "3466172522": 45,                           // Marines de Plaga: el Campeón salía girado
};
