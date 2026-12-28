/**
 * Mandrágoras (Mandrakes): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (diciembre de 2026, con su fe de erratas). Solo datos; nunca texto de reglas.
 *
 * Regla de arma propia (nombre canónico en inglés): "Soulstrike*" (Rompealmas*: el defensor salva con resultados iguales o
 * menores que su LPA; src/engine/dice.js, salvaCon). Las demás reglas están en src/game/mandragoras.js y src/ui/mandragoras.js.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
// los cinco agentes que no son la líder comparten atributos
const perfil = { apl: 2, move: 7, save: 5, wounds: 8 };

export default {
  id: "3352896702",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Mandrágoras",
  arquetipos: ["Infiltración", "Reconocimiento"],
  prefijo: "md",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['ensombrecido', 'pasoSombrio', 'entesUmbrios', 'rompealmas'],
  // ardides (nombres oficiales en español); qué hace cada uno, en src/i18n/es.js (T.ardidDescComando: «Desaparición sibilina»
  // también es el nombre de un ardid de otro comando, así que su texto va por comando)
  ardides: {
    estrategia: ['Horror reptante', 'Mortaja de crepúsculo', 'Filo en la oscuridad', 'Pesadilla inescapable'],
    tiroteo: ['Desaparición sibilina', 'Festín de almas', 'No hay donde esconderse', 'Mordisco de las sombras'],
  },
  armas: {
    rayoImpio:        R("Rayo impío", 4, 3, 3, 4, ["Soulstrike*"]),
    marchitador:      M("Marchitador", 5, 3, 4, 6, ["Lethal 5+", "Shock"]),
    descargaEstallido: R("Descarga impía (estallido)", 5, 3, 3, 4, ['Blast 2"', "Soulstrike*"]),
    descargaQuemadura: R("Descarga impía (quemadura)", 5, 3, 3, 4, ["Lethal 5+", "Soulstrike*"]),
    filoTremulo:      M("Filo trémulo", 4, 3, 4, 5, ["Lethal 5+"]),
    filoImpio:        M("Filo impío", 4, 3, 5, 6, ["Brutal", "Lethal 5+"]),
    gritoHorripilante: R("Grito horripilante", 5, 2, 2, 2, ['Range 6"', "Devastating 2", "Seek Light", "Stun", "Soulstrike*"]),
    // Dardos de hueso (equipo de facción): se añade a los agentes al empezar (src/game/mandragoras.js, repartirDardos)
    dardoHueso:       R("Dardo de hueso", 4, 3, 2, 4, ['Range 6"', "Rending", "Silent"]),
  },
  agentes: {
    nocturna:     { nombre: "Nocturna", lider: true, apl: 2, move: 7, save: 5, wounds: 9, armas: ["rayoImpio", "marchitador"], palabras: ["nocturna"] },
    abisal:       { nombre: "Abisal", ...perfil, armas: ["descargaEstallido", "descargaQuemadura", "filoTremulo"], unicas: ["envolverFuegoimpio"], palabras: ["abisal"] },
    catadora:     { nombre: "Catadora de Carnes", ...perfil, armas: ["rayoImpio", "filoImpio"], palabras: ["catadora"] },
    fauces:       { nombre: "Fauces Fúnebres", ...perfil, armas: ["rayoImpio", "gritoHorripilante", "filoTremulo"], unicas: ["proyeccionPareidolica"], palabras: ["fauces"] },
    tejesombras:  { nombre: "Tejesombras", ...perfil, armas: ["rayoImpio", "filoTremulo"], unicas: ["tejerTinieblas"], palabras: ["tejesombras"] },
    combatiente:  { nombre: "Combatiente", ...perfil, armas: ["rayoImpio", "filoTremulo"], palabras: ["combatiente"] },
  },
  // composición: 1 Nocturna y 8 agentes de la lista; cada uno una sola vez salvo los Combatientes
  composicion: {
    selecciones: 9,
    requiere: [{ claves: ["nocturna"], min: 1, max: 1, nombre: "Nocturna" }],
    repetibles: ["combatiente"],
  },
  plantilla: ["nocturna", "abisal", "catadora", "fauces", "tejesombras", "combatiente", "combatiente", "combatiente", "combatiente"],
  ejemplos: [
    { nombre: "Cónclave de sombras", desc: "Todas las especialistas y cuatro Combatientes: la forma más completa de jugar el comando.",
      agentes: ["nocturna", "abisal", "catadora", "fauces", "tejesombras", "combatiente", "combatiente", "combatiente", "combatiente"] },
    { nombre: "Filos en la noche", desc: "Sin la Tejesombras: más Combatientes para cargar desde las sombras.",
      agentes: ["nocturna", "abisal", "catadora", "fauces", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"] },
  ],
  recomendados: [
    { id: "recomendado:md-conclave-de-sombras", nombre: "Cónclave de sombras", desc: "Todas las especialistas y cuatro Combatientes, con portales, fuego y susurros.",
      agentes: ["nocturna", "abisal", "catadora", "fauces", "tejesombras", "combatiente", "combatiente", "combatiente", "combatiente"],
      faccion: {}, equipo: ["glifoSombrio", "gemaAlma", "cepoMandragora", "dardosHueso"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:md-filos-en-la-noche", nombre: "Filos en la noche", desc: "Para cargar desde las sombras: más Combatientes y el cepo para que nadie escape.",
      agentes: ["nocturna", "abisal", "catadora", "fauces", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"],
      faccion: {}, equipo: ["cepoMandragora", "glifoSombrio", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
    { id: "recomendado:md-fuego-umbrio", nombre: "Fuego umbrío", desc: "Para disparar a distancia: la Abisal marca al blanco y los rayos ganan Área.",
      agentes: ["nocturna", "abisal", "fauces", "tejesombras", "combatiente", "combatiente", "combatiente", "combatiente", "combatiente"],
      faccion: {}, equipo: ["gemaAlma", "dardosHueso", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};
