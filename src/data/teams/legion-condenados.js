/**
 * Legión de los Condenados (Legion of the Damned, Imperium): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (diciembre de 2026). Solo datos; nunca texto de reglas.
 *
 * Todas sus reglas de arma son las comunes. Las del comando (Llegar en momentos de necesidad, Piromortis, ardides, equipo y fichas):
 * src/game/legion.js (sin DOM), src/ui/legion.js, src/ui/legion-mapa.js y src/ui/legion-ia.js.
 *
 * sinModelos: todavía no está en el catálogo de Steam (src/data/tts-teams.js); se juega con ficha simple. Al añadir los modelos, su
 * equipo del catálogo tiene que llevar este id, y se quita la marca.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const LC = { apl: 2, move: 6, save: 3, wounds: 12, peana: 32 };

export const LEGION_CONDENADOS = 'legion.condenados';

export default {
  id: LEGION_CONDENADOS,
  sinModelos: true,
  nombre: "Legión de los Condenados",
  arquetipos: ["Buscar y destruir", "Seguridad"],
  prefijo: "lc",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['llegarLC', 'piromortisLC'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Proyectiles de condenación', 'Rencor ardiente', 'Apariciones inmortales', 'Fuerza sobrenatural'],
    tiroteo: ['Sembrar el miedo', 'Mártires eternos', 'Formas espectrales', 'La ira del Emperador'],
  },
  armas: {
    pistolaBolter:     R("Pistola bólter", 4, 3, 3, 4, ['Range 8"']),
    bolter:            R("Bólter", 4, 3, 3, 4),
    pistolaPlasmaN:    R("Pistola de plasma (normal)", 4, 3, 3, 5, ['Range 8"', "Piercing 1"]),                       // Sargento
    pistolaPlasmaS:    R("Pistola de plasma (sobrecarga)", 4, 3, 4, 5, ['Range 8"', "Lethal 5+", "Piercing 1", "Hot"]),
    fusion:            R("Rifle de fusión", 4, 3, 6, 3, ['Range 6"', "Devastating 4", "Piercing 2"]),                 // Tirador
    plasmaN:           R("Rifle de plasma (normal)", 4, 3, 4, 6, ["Piercing 1"]),
    plasmaS:           R("Rifle de plasma (sobrecarga)", 4, 3, 5, 6, ["Lethal 5+", "Piercing 1", "Hot"]),
    lanzallamasN:      R("Lanzallamas pesado (normal)", 5, 2, 3, 3, ['Range 8"', "Heavy (Reposition only)", 'Torrent 2"', "Saturate"]),   // Incinerador
    lanzallamasT:      R("Lanzallamas pesado (tromba)", 4, 2, 3, 3, ['Range 4"', "Seek Light", "Heavy (Reposition only)", "Saturate", 'Torrent 0"']),
    filoLlameante:     M("Filo llameante", 5, 3, 4, 6, ["Lethal 5+"]),
    espadaSierra:      M("Espada sierra", 5, 3, 4, 5),
    espectrales:       M("Armas espectrales", 4, 3, 3, 4, ["Brutal"]),
  },
  // Opciones de arma de la hoja del comando (equipo: las armas que lleva en lugar de las de su ficha)
  elecciones: [{
    id: "armasSargento", agentes: ["sargento"],
    opciones: [
      { id: "filo", nombre: "Pistola bólter y filo llameante", equipo: ["pistolaBolter", "filoLlameante"] },
      { id: "plasma", nombre: "Pistola de plasma y espada sierra", equipo: ["pistolaPlasmaN", "pistolaPlasmaS", "espadaSierra"] },
    ],
  }, {
    id: "armasTirador", agentes: ["tirador"],
    opciones: [
      { id: "fusion", nombre: "Pistola bólter, rifle de fusión y armas espectrales", equipo: ["fusion", "pistolaBolter", "espectrales"] },
      { id: "plasma", nombre: "Pistola bólter, rifle de plasma y armas espectrales", equipo: ["plasmaN", "plasmaS", "pistolaBolter", "espectrales"] },
    ],
  }],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  // habilidades: reglas que preguntan en una ventana (src/ui/ardides.js, habilidadesDe): Aura de hierro
  agentes: {
    sargento:    { ...LC, nombre: "Sargento de la Legión", lider: true, wounds: 13, armas: ["pistolaBolter", "filoLlameante"], palabras: ["lider", "sargento"],
      habilidades: [{ id: "aura", cuando: "danoNormal", ventana: "siNo", usos: "batalla" }] },
    anciano:     { ...LC, nombre: "Anciano de la Legión", armas: ["bolter", "espectrales"], palabras: ["anciano"] },
    tirador:     { ...LC, nombre: "Tirador de la Legión", armas: ["fusion", "pistolaBolter", "espectrales"], palabras: ["tirador"] },
    incinerador: { ...LC, nombre: "Incinerador de la Legión", armas: ["lanzallamasN", "lanzallamasT", "pistolaBolter", "espectrales"], palabras: ["incinerador"] },
    espectro:    { ...LC, nombre: "Espectro de la Legión", armas: ["bolter", "espectrales"], palabras: ["espectro"] },
  },
  // composición: 1 Sargento y 7 de la lista; cada uno una vez, salvo los Espectros
  composicion: {
    selecciones: 8,
    requiere: [{ claves: ["sargento"], min: 1, max: 1, nombre: "Sargento de la Legión" }],
    repetibles: ["espectro"],
  },
  plantilla: ["sargento", "anciano", "tirador", "incinerador", "espectro", "espectro", "espectro", "espectro"],
  ejemplos: [
    { nombre: "Escuadra completa", desc: "El Sargento, los tres especialistas y cuatro Espectros.",
      agentes: ["sargento", "anciano", "tirador", "incinerador", "espectro", "espectro", "espectro", "espectro"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js. La composición solo deja repetir Espectros: los tres llevan a
  // todos los especialistas y cambian las armas y el equipo
  recomendados: [
    { id: "recomendado:lc-fuego-brujo", nombre: "Fuego brujo", desc: "Fusión y filo llameante, con proyectiles que ignoran la cobertura. Aparece cerca y quema.",
      agentes: ["sargento", "anciano", "tirador", "incinerador", "espectro", "espectro", "espectro", "espectro"],
      faccion: { 0: { armasSargento: "filo" }, 2: { armasTirador: "fusion" } },
      equipo: ["proyectilesAparicion", "sellosExecracion", "llamasFantasmales", "lectorTarot"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:lc-plasma", nombre: "Juicio de plasma", desc: "Plasma para el Sargento y el Tirador: dispara de lejos mientras llegan los demás.",
      agentes: ["sargento", "anciano", "tirador", "incinerador", "espectro", "espectro", "espectro", "espectro"],
      faccion: { 0: { armasSargento: "plasma" }, 2: { armasTirador: "plasma" } },
      equipo: ["proyectilesAparicion", "sellosExecracion", "lectorTarot", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:lc-asalto", nombre: "Muro de llamas", desc: "Para pelear de cerca: quien les carga se quema, y las granadas abren camino.",
      agentes: ["sargento", "anciano", "tirador", "incinerador", "espectro", "espectro", "espectro", "espectro"],
      faccion: { 0: { armasSargento: "filo" }, 2: { armasTirador: "plasma" } },
      equipo: ["llamasFantasmales", "sellosExecracion", "proyectilesAparicion", "granadasExplosivas"], granadas: { esp: 1, exp: 2 }, tacticas: [] },
  ],
};
