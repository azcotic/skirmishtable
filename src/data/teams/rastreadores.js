/**
 * Rastreadores (Pathfinders, Imperio T'au): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (con las erratas de noviembre de 2026). Solo datos; nunca texto de reglas.
 *
 * Los nombres de los agentes van sin el «Rastreador» con el que empiezan todos en la hoja oficial: en un teléfono no se distinguirían.
 *
 * Reglas del comando (fichas de marcador telemétrico, drones, ardides, equipo y fichas): src/game/rastreadores.js (sin DOM),
 * src/ui/rastreadores.js, src/ui/rastreadores-mapa.js y src/ui/rastreadores-ia.js.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = [], mas = {}) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules, ...mas });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const TAU = { apl: 2, move: 6, save: 5, wounds: 7, peana: 25 };
const DRON = { apl: 2, move: 6, save: 4, wounds: 7, peana: 32, palabras: ["dron"] };
const IND = { induccion: true };              // «arma de inducción»: Descarga a bocajarro y el Dron acelerador de inducción
const INERCIA = { inercia: true };            // Amortiguador de inercia: nada le empeora Impactar

export const RASTREADORES = '3466150755';

export default {
  id: RASTREADORES,
  nombre: "Rastreadores",
  arquetipos: ["Infiltración", "Reconocimiento"],
  prefijo: "ra",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['marcadoresRA', 'dronesRA'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Barrido de reconocimiento', 'Fuego de supresión', 'Vínculo', '¡A cubierto!'],
    tiroteo: ['Una causa valiosa', 'Fuego de apoyo', 'Protocolos de salvamento', 'Descarga a bocajarro'],
  },
  armas: {
    carabina3:   R("Carabina de inducción", 4, 3, 4, 5, [], IND),                                                        // Shas'ui
    carabina:    R("Carabina de inducción", 4, 4, 4, 5, [], IND),
    silenciada:  R("Carabina de inducción silenciada", 4, 3, 4, 5, ["Silent"], IND),                                     // Aguerrido
    fundidora:   R("Granada fundidora", 4, 3, 4, 3, ['Range 6"', "Devastating 2", "Limited 1", "Piercing 2", "Saturate"]),   // Granadero de asalto
    precisionN:  R("Rifle acelerador de precisión (normal)", 4, 3, 4, 4, ["Devastating 2", "Lethal 5+", "Piercing 1"], INERCIA),   // Ojo preciso
    precisionD:  R("Rifle acelerador de precisión (dardos)", 4, 3, 3, 4, ["Piercing 1", "Silent"], INERCIA),
    acelerador:  R("Rifle acelerador", 4, 4, 4, 4, ["Devastating 2", "Lethal 5+", "Piercing 1"]),                        // Experto en armas
    ionicoN:     R("Rifle iónico (normal)", 5, 4, 4, 5, ["Piercing Crits 1"]),
    ionicoS:     R("Rifle iónico (sobrecarga)", 5, 4, 4, 5, ["Lethal 5+", "Piercing 1", "Hot"]),
    canonC:      R("Cañón rotativo (concentrado)", 5, 4, 3, 4, ["Punishing", "Ceaseless", "Heavy (Reposition only)"], IND),     // MB3
    canonB:      R("Cañón rotativo (barrido)", 4, 4, 3, 4, ["Punishing", "Ceaseless", "Heavy (Reposition only)", 'Torrent 1"'], IND),
    doble:       R("Carabina de inducción doble", 4, 4, 4, 5, ["Ceaseless"], IND),                                       // MV1
    culata4:     M("Culata", 3, 4, 2, 3),                                                                                // Shas'ui
    culata:      M("Culata", 3, 5, 2, 3),
    bionico:     M("Brazo biónico", 3, 4, 3, 4),                                                                         // Aguerrido
    punos:       M("Puños", 3, 5, 2, 3),                                                                                 // Técnico de comunicaciones
    topetazo:    M("Topetazo", 3, 5, 2, 3),
  },
  // Opciones de arma de la hoja del comando (equipo: las armas que lleva en lugar de las de su ficha)
  elecciones: [
    { id: "armaExperto", agentes: ["experto"], opciones: [
      { id: "ionicoRA", nombre: "Rifle iónico", equipo: ["ionicoN", "ionicoS", "culata"] },
      { id: "aceleradorRA", nombre: "Rifle acelerador", equipo: ["acelerador", "culata"] },
    ] },
  ],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  agentes: {
    shasui:         { ...TAU, nombre: "Shas'ui", lider: true, wounds: 8, armas: ["carabina3", "culata4"], palabras: ["lider", "shasui"], unicas: ["marcadorRA"] },
    granadero:      { ...TAU, nombre: "Granadero de asalto", armas: ["carabina", "fundidora", "culata"], palabras: ["granadero"], unicas: ["marcadorRA"] },
    aguerrido:      { ...TAU, nombre: "Aguerrido", wounds: 8, armas: ["silenciada", "bionico"], palabras: ["aguerrido"], unicas: ["marcadorRA"] },
    comunicaciones: { ...TAU, nombre: "Técnico de comunicaciones", armas: ["carabina", "punos"], palabras: ["comunicaciones"], unicas: ["marcadorRA", "senalRA"] },
    controlador:    { ...TAU, nombre: "Controlador de drones", armas: ["carabina", "culata"], palabras: ["controlador"], unicas: ["marcadorRA", "pilotajeRA"] },
    ojo:            { ...TAU, nombre: "Ojo preciso", armas: ["precisionN", "precisionD", "culata"], palabras: ["ojo"] },
    sanitario:      { ...TAU, nombre: "Técnico sanitario", armas: ["carabina", "culata"], palabras: ["medico", "sanitario"], unicas: ["marcadorRA", "botiquinRA"] },
    interferidor:   { ...TAU, nombre: "Interferidor transpectral", armas: ["carabina", "culata"], palabras: ["interferidor"], unicas: ["marcadorRA", "interferirRA"] },
    experto:        { ...TAU, nombre: "Experto en armas", armas: ["ionicoN", "ionicoS", "culata"], palabras: ["experto"] },
    shasla:         { ...TAU, nombre: "Shas'la", armas: ["carabina", "culata"], palabras: ["shasla"], unicas: ["marcadorRA"] },
    reconocimiento: { ...DRON, nombre: "Dron de reconocimiento MB3", apl: 3, wounds: 12, armas: ["canonC", "canonB", "topetazo"], unicas: ["marcadorRA"] },
    combate:        { ...DRON, nombre: "Dron de combate MV1", armas: ["doble", "topetazo"] },
    defensa:        { ...DRON, nombre: "Dron de defensa MV4", armas: ["topetazo"] },
    telemetrico:    { ...DRON, nombre: "Dron telemétrico MV7", armas: ["topetazo"], unicas: ["marcadorRA"] },
    acelerador:     { ...DRON, nombre: "Dron acelerador de inducción MV31", armas: ["topetazo"], unicas: ["aceleradorRA"] },
    antigravedad:   { ...DRON, nombre: "Dron antigravedad MV33", armas: ["topetazo"] },
  },
  // composición: el Shas'ui y 11 selecciones más (el MB3 cuenta como dos, así que con él son 11 agentes). Solo se repiten el Shas'la y,
  // hasta dos, el Experto en armas
  composicion: {
    selecciones: 12,
    doble: ["reconocimiento"],
    requiere: [
      { claves: ["shasui"], min: 1, max: 1, nombre: "Shas'ui" },
      { claves: ["experto"], min: 0, max: 2, nombre: "Experto en armas" },
    ],
    repetibles: ["shasla", "experto"],
  },
  plantilla: ["shasui", "granadero", "aguerrido", "comunicaciones", "controlador", "ojo", "sanitario", "interferidor", "experto", "experto", "telemetrico", "combate"],
  ejemplos: [
    { nombre: "Equipo de rastreo", desc: "El Shas'ui, todos los especialistas y dos drones.",
      agentes: ["shasui", "granadero", "aguerrido", "comunicaciones", "controlador", "ojo", "sanitario", "interferidor", "experto", "experto", "telemetrico", "combate"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js. Los tres llevan al Shas'ui y a todos los especialistas, con los dos
  // Expertos en armas distintos; cambian los drones y el equipo
  recomendados: [
    { id: "recomendado:ra-marcado", nombre: "Blanco marcado", desc: "El dron telemétrico llena de fichas al blanco y el acelerador de inducción remata cada carabina.",
      agentes: ["shasui", "granadero", "aguerrido", "comunicaciones", "controlador", "ojo", "sanitario", "interferidor", "experto", "experto", "telemetrico", "acelerador"],
      faccion: { 8: { armaExperto: "ionicoRA" }, 9: { armaExperto: "aceleradorRA" } },
      equipo: ["altaIntensidadRA", "visorRA", "orbitalRA", "fotonicaRA"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:ra-reconocimiento", nombre: "Ojo en el cielo", desc: "Once agentes con el gran dron MB3: 12 heridas, 3 de LPA y fichas a todo un grupo de enemigos.",
      agentes: ["shasui", "granadero", "aguerrido", "comunicaciones", "controlador", "ojo", "sanitario", "interferidor", "experto", "experto", "reconocimiento"],
      faccion: { 8: { armaExperto: "ionicoRA" }, 9: { armaExperto: "aceleradorRA" } },
      equipo: ["visorRA", "altaIntensidadRA", "comunicaciones", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:ra-escudo", nombre: "Escudo y gravedad", desc: "Aguanta más: el dron de defensa recibe los disparos y el antigravedad frena a quien venga a la carga.",
      agentes: ["shasui", "granadero", "aguerrido", "comunicaciones", "controlador", "ojo", "sanitario", "interferidor", "experto", "experto", "defensa", "antigravedad"],
      faccion: { 8: { armaExperto: "ionicoRA" }, 9: { armaExperto: "aceleradorRA" } },
      equipo: ["fotonicaRA", "orbitalRA", "altaIntensidadRA", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
  ],
};
