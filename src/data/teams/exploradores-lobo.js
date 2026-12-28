/**
 * Exploradores Lobo (Wolf Scouts): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (diciembre de 2026, con las erratas de agosto de 2026). Solo datos; nunca
 * texto de reglas. Las reglas de arma van con su nombre canónico en inglés (ver garra-nemesis.js).
 *
 * Reglas de facción, de ficha, ardides y equipo: src/game/lobos.js (sin DOM) y src/ui/lobos.js.
 * Modelos: mod de Steam 3604255424 ("Wolf scouts"; otro autor, mismo formato que la serie Yellowscribed).
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });

export default {
  id: "3604255424",                 // id del mod en el catálogo de Steam (src/data/tts-teams.js)
  nombre: "Exploradores Lobo",
  prefijo: "el",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion). Astartes a la
  // caza es la regla Astartes (dos Disparar o dos Combatir; reaccionar con cualquier orden) y se añade sola.
  reglasFaccion: ['tormentaElemental'],
  // Astartes a la caza: si dispara dos veces y las dos con un arma de plasma (rifle o pistola), la segunda cuesta 1 PA más
  astartesPlasma: true,
  armasPesadasAstartes: ["pistolaPlasmaN", "pistolaPlasmaS", "riflePlasmaN", "riflePlasmaS"],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Mordisco de la tormenta', 'Luchadores salvajes', 'Ocultos en la tormenta', 'Ira tempestuosa'],
    tiroteo: ['Tocado por Lokyar', 'Fisiología transhumana', 'Sentidos aguzados', 'Devolver el ataque'],
  },
  armas: {
    // Jefe de Manada, Cazador y Maestro Trampero
    armaEnergia:        M("Arma de energía", 5, 3, 4, 6, ["Lethal 5+"]),
    pistolaPlasmaN:     R("Pistola de plasma (normal)", 4, 3, 3, 5, ['Range 8"', "Piercing 1"]),
    pistolaPlasmaS:     R("Pistola de plasma (sobrecarga)", 4, 3, 4, 5, ['Range 8"', "Lethal 5+", "Piercing 1", "Hot"]),
    filopunal5:         M("Filopuñal", 5, 3, 4, 5),
    filopunal4:         M("Filopuñal", 4, 3, 4, 5),
    // Portacolmillos (errata de agosto de 2026: Alcance 8″)
    pistolaAbsolvor:    R("Pistola bólter absolvor", 4, 3, 4, 5, ['Range 8"', "Piercing Crits 1"]),
    // Ojogélido
    carabinaInstigador: R("Carabina bólter instigador", 4, 3, 3, 4, ["Piercing Crits 1", "Silent"]),
    // Tirador
    riflePlasmaN:       R("Rifle de plasma (normal)", 4, 3, 4, 6, ["Piercing 1"]),
    riflePlasmaS:       R("Rifle de plasma (sobrecarga)", 4, 3, 5, 6, ["Lethal 5+", "Piercing 1", "Hot"]),
    // Sacerdote Rúnico Escaldo (errata: Fauces del Mundo Lobo con 4 ataques)
    faucesMundoLobo:    R("Fauces del Mundo Lobo", 4, 3, 3, 5, ["PSYCHIC", 'Blast 2"', "Severe"]),
    golpeTrueno:        R("Golpe de trueno", 5, 2, 2, 2, ["PSYCHIC", 'Range 6"', "Stun", "Seek Light", 'Torrent 2"', "Saturate"]),
    pistolaBolter:      R("Pistola bólter", 4, 3, 3, 4, ['Range 8"']),
    baculoRunico:       M("Báculo rúnico", 5, 3, 4, 6, ["PSYCHIC", "Shock"]),
    // Lobo Fenrisiano (errata: 4 ataques)
    colmillos:          M("Colmillos", 4, 3, 4, 5, ["Rending"]),
  },
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // palabras: exploradorLobo en todos; el resto por tipo (lobo = LOBO FENRISIANO, psiquico = PSÍQUICO)
  // imagen: retrato del agente en battlekit.killteam.ru (solo el enlace; el navegador la baja de allí; ver src/data/battlekit.js)
  agentes: {
    // Jefe de Manada: la tarjeta impresa dice 10 heridas; la errata anterior lo deja en 13
    jefeManada:     { nombre: "Jefe de Manada", imagen: "https://battlekit.killteam.ru/img/rosters/459.png", lider: true, astartes: true, apl: 3, move: 7, save: 3, wounds: 13,
      armas: ["pistolaPlasmaN", "pistolaPlasmaS", "armaEnergia"], palabras: ["exploradorLobo", "jefeManada"] },
    portacolmillos: { nombre: "Portacolmillos", imagen: "https://battlekit.killteam.ru/img/rosters/460.png", astartes: true, apl: 3, move: 7, save: 3, wounds: 13,
      armas: ["pistolaAbsolvor", "filopunal5"], unicas: ["balsamosCurativos"], palabras: ["exploradorLobo", "portacolmillos"] },
    ojogelido:      { nombre: "Ojogélido", imagen: "https://battlekit.killteam.ru/img/rosters/464.png", astartes: true, apl: 3, move: 7, save: 3, wounds: 13,
      armas: ["carabinaInstigador", "filopunal4"], unicas: ["sentidosCazador"], palabras: ["exploradorLobo", "ojogelido"] },
    tirador:        { nombre: "Tirador", imagen: "https://battlekit.killteam.ru/img/rosters/463.png", astartes: true, apl: 3, move: 7, save: 3, wounds: 13,
      armas: ["riflePlasmaN", "riflePlasmaS", "filopunal4"], palabras: ["exploradorLobo", "tirador"] },
    maestroTrampero: { nombre: "Maestro Trampero", imagen: "https://battlekit.killteam.ru/img/rosters/461.png", astartes: true, apl: 3, move: 7, save: 3, wounds: 13,
      armas: ["pistolaPlasmaN", "pistolaPlasmaS", "filopunal5"], unicas: ["colocarMina", "recogerMina"], palabras: ["exploradorLobo", "maestroTrampero"] },
    sacerdoteRunico: { nombre: "Sacerdote Rúnico Escaldo", imagen: "https://battlekit.killteam.ru/img/rosters/465.png", astartes: true, apl: 3, move: 7, save: 3, wounds: 13,
      armas: ["faucesMundoLobo", "golpeTrueno", "pistolaBolter", "baculoRunico"], unicas: ["llamarTormenta"], palabras: ["exploradorLobo", "psiquico", "sacerdoteRunico"] },
    cazador:        { nombre: "Cazador", imagen: "https://battlekit.killteam.ru/img/rosters/462.png", astartes: true, apl: 3, move: 7, save: 3, wounds: 13,
      armas: ["pistolaPlasmaN", "pistolaPlasmaS", "filopunal5"], palabras: ["exploradorLobo", "cazador"] },
    // Lobo Fenrisiano: peana ovalada de 60 × 35 mm (la app usa peanas redondas: la mide en la miniatura)
    loboFenrisiano: { nombre: "Lobo Fenrisiano", imagen: "https://battlekit.killteam.ru/img/rosters/466.png", astartes: true, apl: 2, move: 8, save: 5, wounds: 9,
      armas: ["colmillos"], palabras: ["exploradorLobo", "lobo"] },
  },
  // composición: 1 Lobo Fenrisiano + 5 agentes de la lista, cada uno una sola vez salvo el Cazador
  composicion: {
    selecciones: 6,
    requiere: [{ claves: ["loboFenrisiano"], min: 1, max: 1, nombre: "Lobo Fenrisiano" }],
    repetibles: ["cazador"],
  },
  arquetipos: ["Reconocimiento", "Buscar y destruir"],
  plantilla: ["jefeManada", "loboFenrisiano", "portacolmillos", "ojogelido", "tirador", "sacerdoteRunico"],
  ejemplos: [
    { nombre: "Manada completa", desc: "La tormenta del Sacerdote y fuego de plasma y carabina desde dentro de ella.",
      agentes: ["jefeManada", "loboFenrisiano", "portacolmillos", "ojogelido", "tirador", "sacerdoteRunico"] },
    { nombre: "Cazadores", desc: "Cargar desde la tormenta con los Cazadores y el Lobo Fenrisiano.",
      agentes: ["jefeManada", "loboFenrisiano", "cazador", "cazador", "sacerdoteRunico", "portacolmillos"] },
  ],
  // Equipos recomendados (pantalla de formación): 3 por comando, completos y con la forma de un equipo guardado
  // (src/game/equiposGuardados.js). `recomendadosDe(id)` (index.js) les añade el comando.
  recomendados: [
    { id: "recomendado:el-manada-completa", nombre: "Manada completa", desc: "La tormenta del Sacerdote y fuego de plasma y carabina desde dentro de ella.",
      agentes: ["jefeManada", "loboFenrisiano", "portacolmillos", "ojogelido", "tirador", "sacerdoteRunico"],
      faccion: {}, equipo: ["armasGelidas", "colgantes", "granadasExplosivas"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:el-cazadores", nombre: "Cazadores", desc: "La mina cierra una vía y el resto carga desde la tormenta con el Lobo Fenrisiano.",
      agentes: ["jefeManada", "loboFenrisiano", "maestroTrampero", "ojogelido", "sacerdoteRunico", "portacolmillos"],
      faccion: {}, equipo: ["armasGelidas", "trofeos", "granadasEspeciales"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
    { id: "recomendado:el-trampas", nombre: "Trampas y tormenta", desc: "La mina del Maestro Trampero cierra el paso mientras el Tirador dispara.",
      agentes: ["jefeManada", "loboFenrisiano", "maestroTrampero", "tirador", "ojogelido", "sacerdoteRunico"],
      faccion: {}, equipo: ["collares", "colgantes", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: [] },
  ],
};
