/**
 * Marea Skaven: comando casero (homebrew), no oficial de Kill Team. Basado en Skaventide, de Raddarat (KTDash), y ajustado por el usuario a Kill
 * Team 2024: su documento manda en los números, la composición y las reglas. Solo datos; las explicaciones, con nuestras palabras, en src/i18n/es.js.
 *
 * Reglas del comando (facción, ardides, equipo y acciones): src/game/skaven.js (sin DOM), src/ui/skaven.js, src/ui/skaven-mapa.js y
 * src/ui/skaven-ia.js. Los SUPUESTOS están anotados en src/game/skaven.js.
 *
 * Ajustes de equilibrio sobre el documento (enero de 2027, tras perder 14 partidas de 14 entre computadoras): el Guerrero del Clan tiene 8 heridas (eran
 * 7), la Pistola robada impacta con 4+ (era 5+), el Arma tosca tiene 4 ataques y daño 3/4 (eran 3 y 2/3) y el Guerrero que vuelve con Marea Incesante no cuenta otra vez como baja (src/game/skaven.js).
 *
 * Nombres: los del documento, salvo el Acolyte Globadier, que GW llama en español «Acólito del Viento Envenenado» (perfiles de batalla de Age of Sigmar).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const CLAN = { apl: 2, move: 6, save: 5, wounds: 7, peana: 25 };
const PESADA = "Heavy (Dash only)";
const ESCUDO = { armasGuerreroSK: "escudo" }, PISTOLA = { armasGuerreroSK: "pistola" };
const guerreros = (desde, escudos, pistolas) => Object.fromEntries(Array.from({ length: escudos + pistolas }, (_, i) => [desde + i, i < escudos ? ESCUDO : PISTOLA]));
const veces = (n, k) => Array.from({ length: n }, () => k);

export const SKAVEN = 'skaven.marea';

const HORDA = ["senorGarras", "maestroMuerte", "sacerdotePlaga", "acolito", "portaestandarte", "musico", "alimana", ...veces(6, "guerrero")];
const CIENCIA = ["archibrujo", "equipoPesado", "acolito", "portaestandarte", "alimana", "alimana", ...veces(5, "guerrero")];
const ARIETE = ["videnteGris", "rataOgro", "maestroMuerte", "sacerdotePlaga", "musico", "alimana", ...veces(5, "guerrero")];
const DESC = {
  horda: "Trece agentes que corren de dos en dos hacia los objetivos, con todos los especialistas.",
  ciencia: "La ametralladora y el Archibrujo disparan; dos Alimañas dan la cara por ellos.",
  ariete: "El Vidente Gris ablanda armaduras; la Rata Ogro y el Maestro de la Muerte rematan.",
};

export default {
  id: SKAVEN,
  nombre: "Marea Skaven",
  arquetipos: ["Buscar y destruir", "Infiltración"],
  prefijo: "sk",
  // reglas de facción (ids): su nombre y explicación en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['muerteSK', 'numeroSK'],
  // ardides; qué hace cada uno, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['¡Corred-Escabullíos!', 'Liderar desde Atrás', 'Marea Incesante', 'Frenesí de la Manada'],
    tiroteo: ['¡Demasiado Rápido para Pegar-Pegar!', 'Voluntad de la Rata Cornuda', '¡Más-Más Poder!', 'Puñalada por la Espalda'],
  },
  armas: {
    ratling:        R("Ametralladora Ratling", 5, 4, 2, 3, [PESADA, "Punishing", 'Torrent 1"']),
    canonFuego:     R("Cañón de Fuego Disforme", 4, 2, 2, 3, ['Range 8"', 'Torrent 1"', "Saturate"]),
    estrellas:      R("Estrellas arrojadizas", 4, 3, 2, 4, ['Range 6"', "Silent"]),
    globo:          R("Globo de Viento Envenenado", 4, 4, 2, 3, ['Range 6"', 'Blast 2"', "Devastating 1", "Saturate"]),
    guantelete:     R("Guantelete Lanzallamas", 4, 2, 2, 3, ['Range 6"', 'Torrent 1"', "Saturate"]),
    lanzallamas:    R("Lanzallamas de Disformidad", 5, 2, 2, 3, [PESADA, 'Range 8"', 'Torrent 2"', "Saturate"]),
    pistolaMaestra: R("Pistola maestra robada", 4, 3, 2, 4, ['Range 8"', "Lethal 5+"]),
    pistolaRobada:  R("Pistola robada", 4, 4, 2, 3, ['Range 8"']),
    rayo:           R("Rayo de Disformidad", 4, 3, 3, 4, ["PSYCHIC", 'Range 8"', 'Blast 1"', "Saturate"]),
    vientoPlaga:    R("Viento de Plaga", 4, 3, 2, 3, ["PSYCHIC", 'Range 6"', 'Torrent 1"', "Saturate"]),
    alabarda:       M("Alabarda", 4, 3, 4, 5),
    alabardaJaula:  M("Alabarda Jaula de Tormenta", 4, 3, 4, 5, ["Lethal 5+"]),
    armaTosca:      M("Arma tosca y escudo", 4, 4, 3, 4, ["Crude Shield*"]),
    baculoPlaga:    M("Báculo con punta de piedra bruja", 4, 4, 3, 4, ["Shock"]),
    bastonBruja:    M("Bastón de Piedra Bruja", 4, 4, 2, 4, ["Shock"]),
    cuchillo:       M("Cuchillo oxidado", 3, 5, 2, 3),
    espadaDisforme: M("Espada forjada en disformidad", 4, 3, 4, 5, ["Severe"]),
    espadasLloronas: M("Espadas Lloronas", 4, 3, 3, 4, ["Ceaseless", "Lethal 5+"]),
    garras:         M("Garras", 3, 4, 1, 3),
    garrasColmillos: M("Garras y Colmillos", 4, 4, 5, 6, ["Brutal"]),
    garrote:        M("Garrote", 3, 4, 3, 3, ["Stun"]),
  },
  // Elección de equipo (no de reglas): el arma con que se elige al agente, como la hoja de equipo
  elecciones: [{
    id: "armasGuerreroSK", agentes: ["guerrero"],
    opciones: [
      { id: "escudo",  nombre: "Arma tosca y escudo", equipo: ["armaTosca"] },
      { id: "pistola", nombre: "Pistola robada y garras", equipo: ["pistolaRobada", "garras"] },
    ],
  }, {
    id: "armasPesadaSK", agentes: ["equipoPesado"],
    opciones: [
      { id: "ratling",     nombre: "Ametralladora Ratling", equipo: ["ratling", "cuchillo"] },
      { id: "lanzallamas", nombre: "Lanzallamas de Disformidad", equipo: ["lanzallamas", "cuchillo"] },
    ],
  }, {
    id: "armasOgroSK", agentes: ["rataOgro"],
    opciones: [
      { id: "garras", nombre: "Garras y Colmillos", equipo: ["garrasColmillos"] },
      { id: "canon",  nombre: "Cañón de Fuego Disforme", equipo: ["canonFuego", "garrasColmillos"] },
    ],
  }],
  // palabras: lider y especialista (Liderar desde Atrás, Guardaespaldas de Élite), pesada (las piezas pesadas, que muchas reglas excluyen) y psiquico.
  // SUPUESTO: la peana ovalada de 60×35 mm del Equipo de Arma Pesada se juega como redonda de 50 mm, igual que los jinetes exoditas
  agentes: {
    senorGarras:     { nombre: "Señor de las Garras", lider: true, palabras: ["lider"], unicas: ["roedSK"], apl: 2, move: 6, save: 3, wounds: 10, peana: 32, armas: ["pistolaMaestra", "espadaDisforme"] },
    videnteGris:     { nombre: "Vidente Gris", lider: true, palabras: ["lider", "psiquico"], unicas: ["consumirSK", "marchitarSK"], apl: 2, move: 6, save: 4, wounds: 9, peana: 32, armas: ["rayo", "bastonBruja"] },
    archibrujo:      { nombre: "Archibrujo", lider: true, palabras: ["lider"], unicas: ["sobrecargaSK"], apl: 2, move: 6, save: 3, wounds: 9, peana: 32, armas: ["guantelete", "alabardaJaula"] },
    rataOgro:        { nombre: "Rata Ogro", palabras: ["pesada"], apl: 2, move: 6, save: 5, wounds: 14, peana: 50, armas: ["garrasColmillos"] },
    equipoPesado:    { nombre: "Equipo de Arma Pesada", palabras: ["pesada"], unicas: ["salveseSK"], apl: 2, move: 5, save: 5, wounds: 10, peana: 50, armas: ["ratling", "cuchillo"] },
    maestroMuerte:   { nombre: "Maestro de la Muerte", palabras: ["especialista"], apl: 2, move: 7, save: 4, wounds: 8, peana: 32, armas: ["estrellas", "espadasLloronas"] },
    sacerdotePlaga:  { nombre: "Sacerdote de Plaga", palabras: ["especialista", "psiquico"], unicas: ["libroSK"], apl: 2, move: 6, save: 5, wounds: 8, peana: 32, armas: ["vientoPlaga", "baculoPlaga"] },
    acolito:         { nombre: "Acólito del Viento Envenenado", palabras: ["especialista"], ...CLAN, armas: ["globo", "cuchillo"] },
    musico:          { nombre: "Músico del Clan", palabras: ["especialista"], unicas: ["ruinaSK"], ...CLAN, armas: ["garrote"] },
    portaestandarte: { nombre: "Portaestandarte del Clan", palabras: ["especialista"], ...CLAN, armas: ["armaTosca"] },
    alimana:         { nombre: "Alimaña", palabras: ["elite"], apl: 2, move: 6, save: 4, wounds: 8, peana: 28, armas: ["alabarda"] },
    guerrero:        { nombre: "Guerrero del Clan", ...CLAN, wounds: 8, armas: ["armaTosca"] },
  },
  // composición: 1 líder y 11 selecciones más. Una pieza pesada cuenta dos (quedan 11 agentes). Sin ella se puede llevar un Guerrero más (`marea`): 13
  composicion: {
    selecciones: 12,
    doble: ["rataOgro", "equipoPesado"],
    marea: { sin: ["rataOgro", "equipoPesado"], mas: 1 },
    requiere: [
      { claves: ["senorGarras", "videnteGris", "archibrujo"], min: 1, max: 1, nombre: "Líder" },
      { claves: ["rataOgro", "equipoPesado"], min: 0, max: 1, nombre: "Pieza pesada", plural: "Pieza pesada" },
      { claves: ["alimana"], min: 0, max: 2, nombre: "Alimaña", plural: "Alimañas" },
    ],
    repetibles: ["alimana", "guerrero"],
  },
  plantilla: HORDA,
  ejemplos: [
    { nombre: "Marea Incesante", desc: DESC.horda, agentes: HORDA },
    { nombre: "Fuego y Ciencia Skryre", desc: DESC.ciencia, agentes: CIENCIA },
    { nombre: "Ariete del Clan Maestro", desc: DESC.ariete, agentes: ARIETE },
  ],
  recomendados: [
    { id: "recomendado:sk-marea", nombre: "Marea Incesante", desc: DESC.horda, agentes: HORDA, faccion: guerreros(7, 4, 2),
      equipo: ["estofadoSK", "enjambreSK", "talismanesSK", "escaleras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:sk-ciencia", nombre: "Fuego y Ciencia Skryre", desc: DESC.ciencia, agentes: CIENCIA, faccion: { 1: { armasPesadaSK: "ratling" }, ...guerreros(6, 3, 2) },
      equipo: ["enjambreSK", "talismanesSK", "granadasExplosivas", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:sk-ariete", nombre: "Ariete del Clan Maestro", desc: DESC.ariete, agentes: ARIETE, faccion: { 1: { armasOgroSK: "canon" }, ...guerreros(6, 5, 0) },
      equipo: ["estofadoSK", "venenoSK", "enjambreSK", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
  ],
};
