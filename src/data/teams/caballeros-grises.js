/**
 * Caballeros Grises: comando casero (homebrew) de la comunidad, versión 3.1 Equilibrada (CJayUA). No es un
 * comando oficial de Kill Team: sus perfiles son de diseño propio. Solo datos: atributos y armas de cada
 * agente, como números, y la composición del comando. Las reglas de arma van con su nombre canónico en
 * inglés (ver garra-nemesis.js). Los nombres de los agentes casi todos son oficiales (Justicar, Purificador,
 * Interceptor, Purgador); Prognosticador y Duelista, y los de armas, ardides y equipo, son traducción nuestra.
 * Los modelos 3D vienen del catálogo de Steam (src/data/tts-teams.js, id "2591533422": Grey Knight Kill Team
 * 2021), un escaneo por arma.
 *
 * Efectos: Astartes; Psíquico Colectivo (PPC, poderes colectivos y acciones psíquicas: src/game/caballeros.js y
 * src/ui/caballeros.js); los ardides Mareas, Y no conocerán el miedo y Fisiología transhumana, y el Sello de pureza
 * (src/ui/ardides.js). Pendiente (ver docs/PENDIENTE.md): Paso disforme, Maestría némesis, los ardides Solo en la
 * muerte termina el deber y Hojas custodias y la Armadura de plata verdadera. Un solo martillo por comando (max).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

// las armas némesis: cada agente (salvo el Purgador) lleva un bólter de tormenta y una de ellas
const NEMESIS = [
  { id: "espada",   nombre: "Espada de fuerza némesis",   arma: "espada" },
  { id: "alfanjes", nombre: "Alfanjes némesis",           arma: "alfanjes" },
  { id: "baston",   nombre: "Bastón de custodia némesis", arma: "baston" },
  { id: "martillo", nombre: "Martillo daemon némesis",    arma: "martillo", max: 1 },   // uno por comando
];

export default {
  id: "2591533422",        // id en el catálogo (src/data/tts-teams.js): Grey Knight Kill Team 2021
  nombre: "Caballeros Grises",
  prefijo: "cg",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['astartesCG', 'psiquicoColectivo'],
  // ardides; qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc y T.ardidDescComando)
  ardides: {
    estrategia: ['Marea de Sombras', 'Marea de Unidad', 'Marea de Celeridad', 'Marea de Escalada'],
    tiroteo: ['Solo en la muerte termina el deber', 'Y no conocerán el miedo', 'Fisiología transhumana', 'Hojas custodias'],
  },
  // Astartes: si dispara dos veces, al menos un disparo con un arma bólter (src/game/acciones.js)
  astartesBolter: true,
  armas: {
    bolterTormenta: R("Bólter de tormenta", 4, 3, 2, 3, ["Relentless"]),
    incinerador:    R("Incinerador", 6, 2, 2, 3, ['Range 6"', 'Torrent 2"', "Saturate"]),
    psilenciador:   R("Psilenciador", 6, 3, 3, 4, ["Heavy (Dash only)", 'Torrent 1"']),
    psicanon:       R("Psicañón", 5, 3, 4, 5, ["Heavy (Dash only)", "Piercing 1"]),
    punos:          M("Puños", 4, 3, 3, 4),
    martillo:       M("Martillo daemon némesis", 4, 3, 5, 7, ["Brutal"]),
    alfanjes:       M("Alfanjes némesis", 5, 3, 4, 5, ["Balanced"]),
    espada:         M("Espada de fuerza némesis", 5, 3, 4, 6, ["Lethal 5+"]),
    baston:         M("Bastón de custodia némesis", 5, 3, 4, 5, ["Stun"]),
  },
  // Elección de equipo: el arma némesis de cada agente y el arma pesada del Purgador
  elecciones: [{
    id: "armasNemesis", agentes: ["justicar", "purificador", "interceptor", "prognosticador", "duelista"],
    opciones: NEMESIS.map(n => ({ id: n.id, nombre: n.nombre, equipo: ["bolterTormenta", n.arma], ...(n.max ? { max: n.max } : {}) })),
  }, {
    id: "armasPurgador", agentes: ["purgador"],
    opciones: [
      { id: "incinerador",  nombre: "Incinerador y puños",  equipo: ["incinerador", "punos"] },
      { id: "psicanon",     nombre: "Psicañón y puños",     equipo: ["psicanon", "punos"] },
      { id: "psilenciador", nombre: "Psilenciador y puños", equipo: ["psilenciador", "punos"] },
    ],
  }],
  agentes: {
    justicar:       { nombre: "Justicar", unicas: ["resguardo", "manoMartillo", "resurgir", "tortura"], lider: true, astartes: true, palabras: ["caballeroGris"], apl: 3, move: 6, save: 3, wounds: 15, armas: ["bolterTormenta", "espada"] },
    purificador:    { nombre: "Purificador", unicas: ["llamaPurificadora", "resguardo", "manoMartillo", "resurgir", "tortura"], astartes: true, palabras: ["caballeroGris"], apl: 3, move: 6, save: 3, wounds: 14, armas: ["bolterTormenta", "alfanjes"] },
    interceptor:    { nombre: "Interceptor", unicas: ["pasoDisforme", "resguardo", "manoMartillo", "resurgir", "tortura"], astartes: true, palabras: ["caballeroGris"], apl: 3, move: 7, save: 3, wounds: 14, armas: ["bolterTormenta", "martillo"] },
    prognosticador: { nombre: "Prognosticador", unicas: ["premonicionCG", "resguardo", "manoMartillo", "resurgir", "tortura"], astartes: true, palabras: ["caballeroGris"], apl: 3, move: 6, save: 3, wounds: 14, armas: ["bolterTormenta", "baston"] },
    purgador:       { nombre: "Purgador", unicas: ["punteriaAstral", "resguardo", "manoMartillo", "resurgir", "tortura"], astartes: true, palabras: ["caballeroGris"], apl: 3, move: 6, save: 3, wounds: 14, armas: ["psicanon", "punos"] },
    duelista:       { nombre: "Duelista", unicas: ["maestriaNemesis", "resguardo", "manoMartillo", "resurgir", "tortura"], astartes: true, palabras: ["caballeroGris"], apl: 3, move: 6, save: 3, wounds: 14, armas: ["bolterTormenta", "espada"] },
  },
  // composición: 6 agentes, uno de cada tipo
  composicion: {
    selecciones: 6,
    requiere: [{ claves: ["justicar"], min: 1, max: 1, nombre: "Justicar" }],
    repetibles: [],
  },
  plantilla: ["justicar", "purificador", "interceptor", "prognosticador", "purgador", "duelista"],
  ejemplos: [
    { nombre: "Escuadra completa", desc: "Los seis Caballeros Grises: el Justicar al mando, cuatro especialistas y el Purgador con su arma pesada.",
      agentes: ["justicar", "purificador", "interceptor", "prognosticador", "purgador", "duelista"] },
  ],
  // Equipos recomendados (pantalla de formación), con la forma de un equipo guardado (src/game/equiposGuardados.js):
  // los tres de KTDash. Los agentes son siempre los seis; cambian las armas y el equipo.
  recomendados: [
    { id: "recomendado:cg-purga-de-fuego", nombre: "Purga de fuego", desc: "Incinerador para limpiar a corta distancia y un martillo en el Justicar para rematar.",
      agentes: ["justicar", "purificador", "interceptor", "prognosticador", "purgador", "duelista"],
      faccion: { 0: { armasNemesis: "martillo" }, 1: { armasNemesis: "alfanjes" }, 2: { armasNemesis: "alfanjes" }, 3: { armasNemesis: "baston" },
        4: { armasPurgador: "incinerador" }, 5: { armasNemesis: "espada" } },
      equipo: ["sellos", "granadasExplosivas", "granadasEspeciales"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:cg-fuego-pesado", nombre: "Fuego pesado", desc: "Psicañón a distancia y espadas de fuerza: castiga desde lejos y aguanta el cuerpo a cuerpo.",
      agentes: ["justicar", "purificador", "interceptor", "prognosticador", "purgador", "duelista"],
      faccion: { 0: { armasNemesis: "espada" }, 1: { armasNemesis: "espada" }, 2: { armasNemesis: "alfanjes" }, 3: { armasNemesis: "baston" },
        4: { armasPurgador: "psicanon" }, 5: { armasNemesis: "alfanjes" } },
      equipo: ["sellos", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:cg-cazadores-de-elites", nombre: "Cazadores de élites", desc: "Martillo y espadas para cazar a los agentes más duros, con el psilenciador barriendo a los débiles.",
      agentes: ["justicar", "purificador", "interceptor", "prognosticador", "purgador", "duelista"],
      faccion: { 0: { armasNemesis: "martillo" }, 1: { armasNemesis: "espada" }, 2: { armasNemesis: "baston" }, 3: { armasNemesis: "espada" },
        4: { armasPurgador: "psilenciador" }, 5: { armasNemesis: "alfanjes" } },
      equipo: ["sellos", "granadasEspeciales"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};
