/**
 * Peña de Noblez (Nobz Mob): perfiles de sus agentes y armas, como números. Fuente: reglas de equipo oficiales de GW en español
 * (diciembre de 2026). Solo datos; nunca texto de reglas. Las reglas de arma van con su nombre canónico en inglés; las que llevan *
 * son propias de este comando: Salvo* (Salva), Spray* (Rociar), Burn* (Quemar), Kaboom!* (¡Boom!) y Squeeze* (Estrujar).
 *
 * Reglas de la ficha y del comando: src/game/noblez.js (sin DOM), src/ui/noblez.js (tiradas, ardides y acciones),
 * src/ui/noblez-mapa.js (lo que se toca y se dibuja en el mapa) y src/ui/noblez-ia.js (la computadora).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

// Este comando no sale del catálogo de Steam: su id es propio. Los modelos 3D se le añaden aparte (src/data/sin-modelo.js)
export const ID_NOBLEZ = "pena.noblez";

const KOBETE = ['Range 8"', 'Blast 1"', "Limited 1"];
const JEFE = { peana: 40, apl: 3, move: 6, save: 5, wounds: 15 }, GROT = { peana: 25, apl: 2, move: 6, save: 5, wounds: 5 };

export default {
  id: ID_NOBLEZ,
  nombre: "Peña de Noblez",
  prefijo: "pn",
  reglasFaccion: ["fuertezMandan", "kanijoFurriel"],
  ardides: {
    estrategia: ["¡Dakka! ¡Dakka! ¡Dakka!", "¡Waaagh!", "¡Al lío, chikoz!", "Loz orkoz nunka pierden"],
    tiroteo: ["Kon ganaz de bronka", "Kanijo zuertudo", "Apalizar", "¡Allá vamoz!"],
  },
  armas: {
    // Jefe Kazike, Jefe Noble y Jefe Machaka
    akribillador:       R("Akribillador ezpezial", 5, 5, 3, 4, ["Ceaseless"]),
    pezadoBarrido:      R("Akribillador pezado ezpezial (barrido)", 4, 4, 4, 5, ["Ceaseless", 'Torrent 1"']),
    pezadoConcentrado:  R("Akribillador pezado ezpezial (concentrado)", 5, 4, 4, 5, ["Ceaseless"]),
    kombiAkribillador:  R("Kombikobete (akribillador)", 5, 5, 3, 4, ["Balanced"]),
    kombiKobete:        R("Kombikobete (kobete)", 6, 5, 4, 5, KOBETE),
    garraEnergia:       M("Garra d'energía", 4, 3, 5, 7, ["Brutal", "Shock"]),
    pinchapena:         M("Pinchapeña", 4, 3, 4, 5),
    rebanadoraKazike:   M("Rebanadora ezpezial", 5, 3, 4, 5, ["Lethal 5+"]),
    rebanadora:         M("Rebanadora ezpezial", 5, 3, 4, 5),          // su regla sale de Perzonalizá
    partebokaz:         M("Partebokaz", 5, 3, 4, 5, ["Shock"]),
    // Jefe Dakka
    dakkaConcentrado:   R("Akribilladorez ezpezialez (concentrado)", 5, 4, 3, 4, ["Relentless"]),
    dakkaRociar:        R("Akribilladorez ezpezialez (rociar)", 5, 5, 3, 4, ["Heavy (Reposition only)", "Spray*"]),
    dakkaSalva:         R("Akribilladorez ezpezialez (salva)", 5, 4, 3, 4, ["Salvo*"]),
    punos:              M("Puños", 4, 3, 3, 4),
    // Jefe Korta
    piztola:            R("Piztola", 4, 5, 3, 4, ['Range 8"']),
    kachoRebanadora:    M("Kacho rebanadora", 5, 4, 6, 7),
    // Jefe Garra
    garrazEnergia:      M("Garraz d'energía", 4, 3, 5, 7, ["Brutal", "Shock", "Ceaseless", "Squeeze*"]),
    // Jefe Kema
    kemaConcentrado:    R("Kemakema pezado (concentrado)", 5, 2, 4, 4, ['Range 8"', "Heavy (Reposition only)", 'Torrent 0"', "Saturate"]),
    kemaQuemar:         R("Kemakema pezado (quemar)", 5, 3, 3, 3, ['Range 6"', "Heavy (Dash only)", 'Torrent 0"', "Saturate", "Burn*"]),
    kemaRafaga:         R("Kemakema pezado (ráfaga)", 5, 2, 3, 3, ['Range 12"', "Heavy (Reposition only)", 'Torrent 2"', "Saturate"]),
    bidon:              R("Bidón de combustible", 4, 3, 4, 5, ['Blast 2"', "Saturate", "Kaboom!*"]),
    // Kanijoz
    bolsaBombas:        R("Bolsa de bombas", 6, 4, 4, 5, ['Range 2"', 'Blast 2"', "Limited 1", "Saturate"]),
    piztolaKanijo:      R("Piztola", 4, 4, 3, 4, ['Range 8"']),
    punosKanijo:        M("Puños", 3, 5, 1, 2),
    cuchilloClavar:     M("Cuchillo (clavar)", 1, 2, 2, 4, ["Lethal 4+"]),
    cuchilloRajar:      M("Cuchillo (rajar)", 3, 5, 1, 4),
    kanijoAkribillador: R("Kombikobete (akribillador)", 5, 4, 3, 4),
    kanijoKobete:       R("Kombikobete (kobete)", 6, 4, 4, 5, KOBETE),
  },
  agentes: {
    kazike:     { nombre: "Jefe Kazike", lider: true, ...JEFE, wounds: 16, armas: ["akribillador", "rebanadoraKazike"], palabras: ["orko", "lider", "kazike"] },
    jefeNoble:  { nombre: "Jefe Noble", ...JEFE, armas: ["akribillador", "rebanadora"], palabras: ["orko", "jefeNoble"] },
    dakka:      { nombre: "Jefe Dakka", ...JEFE, armas: ["dakkaConcentrado", "dakkaSalva", "dakkaRociar", "punos"], palabras: ["orko", "dakka"] },
    korta:      { nombre: "Jefe Korta", ...JEFE, armas: ["piztola", "kachoRebanadora"], unicas: ["kortar"], palabras: ["orko", "korta"] },
    garra:      { nombre: "Jefe Garra", ...JEFE, armas: ["garrazEnergia"], palabras: ["orko", "garra"] },
    machaka:    { nombre: "Jefe Machaka", ...JEFE, armas: ["kombiAkribillador", "kombiKobete", "partebokaz"], unicas: ["machakar"], palabras: ["orko", "machaka"] },
    kema:       { nombre: "Jefe Kema", ...JEFE, armas: ["kemaRafaga", "kemaConcentrado", "kemaQuemar", "piztola", "pinchapena", "bidon"], palabras: ["orko", "kema"] },
    bombaz:     { nombre: "Kanijo Bombaz", ...GROT, armas: ["piztolaKanijo", "bolsaBombas", "punosKanijo"], palabras: ["orko", "grot", "bombaz"] },
    kuchilloz:  { nombre: "Kanijo Kuchilloz", ...GROT, armas: ["cuchilloRajar", "cuchilloClavar"], palabras: ["orko", "grot", "kuchilloz"] },
    piztolaz:   { nombre: "Kanijo Piztolaz", ...GROT, armas: ["kanijoAkribillador", "kanijoKobete", "punosKanijo"], palabras: ["orko", "grot", "piztolaz"] },
  },
  // Opciones de arma (equipo: las que lleva en lugar de las de su ficha) y Perzonalizá, que es una sola para todos los Jefez Noblez
  elecciones: [
    { id: "armasKazike", agentes: ["kazike"], opciones: [
      { id: "rebaAkribi", nombre: "Akribillador y rebanadora ezpezialez", equipo: ["akribillador", "rebanadoraKazike"] },
      { id: "garraAkribi", nombre: "Akribillador ezpezial y garra d'energía", equipo: ["akribillador", "garraEnergia"] },
      { id: "rebaKombi", nombre: "Kombikobete y rebanadora ezpezial", equipo: ["kombiAkribillador", "kombiKobete", "rebanadoraKazike"] },
      { id: "garraKombi", nombre: "Kombikobete y garra d'energía", equipo: ["kombiAkribillador", "kombiKobete", "garraEnergia"] },
      { id: "pezado", nombre: "Akribillador pezado ezpezial y pinchapeña", equipo: ["pezadoConcentrado", "pezadoBarrido", "pinchapena"] },
    ] },
    { id: "armasNoblez", agentes: ["jefeNoble"], opciones: [
      { id: "nobRebaAkribi", nombre: "Akribillador y rebanadora ezpezialez", equipo: ["akribillador", "rebanadora"] },
      { id: "nobGarraAkribi", nombre: "Akribillador ezpezial y garra d'energía", equipo: ["akribillador", "garraEnergia"] },
      { id: "nobRebaKombi", nombre: "Kombikobete y rebanadora ezpezial", equipo: ["kombiAkribillador", "kombiKobete", "rebanadora"] },
      { id: "nobGarraKombi", nombre: "Kombikobete y garra d'energía", equipo: ["kombiAkribillador", "kombiKobete", "garraEnergia"] },
    ] },
    { id: "armasMachaka", agentes: ["machaka"], opciones: [
      { id: "machKombi", nombre: "Kombikobete y partebokaz", equipo: ["kombiAkribillador", "kombiKobete", "partebokaz"] },
      { id: "machAkribi", nombre: "Akribillador ezpezial y partebokaz", equipo: ["akribillador", "partebokaz"] },
    ] },
    { id: "perzonaliza", agentes: ["jefeNoble"], opciones: [   // solo: la regla va a la rebanadora, no a la garra d'energía
      { id: "pzLetal", nombre: "Letal 5+", armas: { combate: { anadir: ["Lethal 5+"], solo: "Rebanadora ezpezial" } } },
      { id: "pzBrutal", nombre: "Brutal", armas: { combate: { anadir: ["Brutal"], solo: "Rebanadora ezpezial" } } },
      { id: "pzDesgarra", nombre: "Desgarradora", armas: { combate: { anadir: ["Rending"], solo: "Rebanadora ezpezial" } } },
    ] },
  ],
  // composición: el Kazike, los tres Kanijoz y otros cuatro; solo el Jefe Noble se repite
  composicion: {
    selecciones: 8,
    requiere: [
      { claves: ["kazike"], min: 1, max: 1, nombre: "Jefe Kazike" },
      { claves: ["bombaz"], min: 1, max: 1, nombre: "Kanijo Bombaz" },
      { claves: ["kuchilloz"], min: 1, max: 1, nombre: "Kanijo Kuchilloz" },
      { claves: ["piztolaz"], min: 1, max: 1, nombre: "Kanijo Piztolaz" },
    ],
    repetibles: ["jefeNoble"],
  },
  arquetipos: ["Buscar y destruir", "Seguridad"],
  plantilla: ["kazike", "dakka", "korta", "machaka", "kema", "bombaz", "kuchilloz", "piztolaz"],
  ejemplos: [
    { nombre: "Peña completa", desc: "Un especialista de cada cosa: fuego, llamas y dos que reparten de cerca.",
      agentes: ["kazike", "dakka", "korta", "machaka", "kema", "bombaz", "kuchilloz", "piztolaz"] },
    { nombre: "Puñoz por delante", desc: "Todo a combate, con el Jefe Kema quemando a los que se junten.",
      agentes: ["kazike", "garra", "korta", "machaka", "kema", "bombaz", "kuchilloz", "piztolaz"] },
  ],
  recomendados: [
    { id: "recomendado:pn-pena-completa", nombre: "Peña completa", desc: "Dakka, llamas y dos bestias de cerca: un especialista para cada problema.",
      agentes: ["kazike", "dakka", "korta", "machaka", "kema", "bombaz", "kuchilloz", "piztolaz"],
      faccion: { 0: { armasKazike: "rebaAkribi" }, 3: { armasMachaka: "machKombi" } }, equipo: ["armaduraPezada", "palozJefe", "garrapatoPikon"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:pn-punoz-por-delante", nombre: "Puñoz por delante", desc: "Garraz, rebanadoraz y partebokaz al frente: dos combates por activación cada uno.",
      agentes: ["kazike", "garra", "korta", "machaka", "kema", "bombaz", "kuchilloz", "piztolaz"],
      faccion: { 0: { armasKazike: "garraKombi" }, 3: { armasMachaka: "machAkribi" } }, equipo: ["armaduraPezada", "palozJefe", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
    { id: "recomendado:pn-maz-dakka", nombre: "Maz dakka", desc: "Los Kanijoz dan munición: dos disparos por activación cerca de ellos y un Kazike con akribillador pezado.",
      agentes: ["kazike", "dakka", "kema", "machaka", "garra", "bombaz", "kuchilloz", "piztolaz"],
      faccion: { 0: { armasKazike: "pezado" }, 3: { armasMachaka: "machKombi" } }, equipo: ["ezpezialMekaniko", "garrapatoPikon", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};
