/**
 * Exoarmaduras XV26 Sigilo (XV26 Stealth Battlesuits, Imperio T'au): perfiles de sus agentes y armas, como números.
 * Fuente: reglas de equipo de GW en español (con las erratas de octubre de 2026). Solo datos; nunca texto de reglas.
 *
 * Reglas del comando (Kauyon, Campos de sigilo, drones, ardides, equipo y fichas): src/game/xv26.js (sin DOM), src/ui/xv26.js,
 * src/ui/xv26-mapa.js y src/ui/xv26-ia.js.
 *
 * El id no es el de un mod de Steam: las miniaturas salen de varios (scripts/tts-teams.mjs) y en el catálogo van con este mismo id.
 */
const R = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "R", atk, hit, dmgN, dmgC, rules });
const M = (name, atk, hit, dmgN, dmgC, rules = []) => ({ name, type: "M", atk, hit, dmgN, dmgC, rules });
const XV = { apl: 3, move: 6, save: 3, wounds: 12, peana: 32 };
const DRON = { apl: 2, move: 6, save: 4, wounds: 7, peana: 28 };

export const XV26_SIGILO = 'xv26.sigilo';

const CANON = ["canonC", "canonB"], FUNDIDOR = ["fundidorC", "fundidorL"];
const opciones = extra => [
  { id: "canonXV", nombre: "Cañón rotativo", equipo: [...CANON, ...extra] },
  { id: "fundidorXV", nombre: "Bláster fundidor", equipo: [...FUNDIDOR, ...extra] },
];

export default {
  id: XV26_SIGILO,
  nombre: "Exoarmaduras XV26 Sigilo",
  arquetipos: ["Infiltración", "Reconocimiento"],
  prefijo: "xv",
  // reglas de facción (ids): su nombre y explicación, con nuestras palabras, en src/i18n/es.js (T.reglasFaccion)
  reglasFaccion: ['kauyonXV', 'camposSigiloXV'],
  // ardides (nombres oficiales en español); qué hace cada uno, con nuestras palabras, en src/i18n/es.js (T.ardidDesc)
  ardides: {
    estrategia: ['Cazadores pacientes', 'Vínculos de unidad', 'Preparar emboscada', 'Contramedidas de oleada holográfica'],
    tiroteo: ['Retropropulsores vectorizados', 'Camuflaje fantasmal', 'Propulsores al máximo', 'Protocolos de salvamento'],
  },
  armas: {
    canonC:      R("Cañón rotativo (concentrado)", 5, 4, 3, 4, ["Ceaseless"]),
    canonB:      R("Cañón rotativo (barrido)", 4, 4, 3, 4, ["Ceaseless", 'Torrent 1"']),
    fundidorC:   R("Bláster fundidor (corto alcance)", 4, 4, 6, 3, ['Range 6"', "Devastating 4", "Piercing 2"]),
    fundidorL:   R("Bláster fundidor (largo alcance)", 4, 4, 4, 5, ['Range 12"', "Piercing 1"]),
    pistola:     R("Pistola de inducción (a distancia)", 4, 4, 4, 5, ['Range 8"']),                                   // Shas'vre
    bocajarro:   M("Pistola de inducción (a bocajarro)", 3, 4, 4, 5, ["Accurate 1"]),
    bombaPEM:    R("Bomba PEM", 5, 3, 2, 2, ['Range 4"', 'Blast 2"', "Devastating 1", "Lethal 4+", "Limited 1", "Heavy (Reposition only)", "Saturate"]),   // Liberador
    punos:       M("Puños", 3, 4, 3, 4),
    carabina:    R("Carabina de inducción doble", 4, 4, 4, 5, ["Ceaseless"]),                                        // MV15
    topetazo:    M("Topetazo", 3, 5, 2, 3),
  },
  // Opciones de arma de la hoja del comando (equipo: las armas que lleva en lugar de las de su ficha)
  elecciones: [
    { id: "armaShasvre", agentes: ["shasvre"], opciones: opciones(["pistola", "bocajarro"]) },
    { id: "armaXV", agentes: ["designador", "infiltrador", "faro", "neutralizador"], opciones: opciones(["punos"]) },
    { id: "armaLiberador", agentes: ["liberador"], opciones: opciones(["bombaPEM", "punos"]) },
  ],
  // opciones con un máximo para todo el comando, aunque estén en elecciones distintas
  topes: [{ opcion: "fundidorXV", max: 2 }],
  // apl, move (″), save (+), wounds; armas: claves de arriba (la primera es la que lleva en mano)
  agentes: {
    shasvre:       { ...XV, nombre: "Shas'vre XV26", lider: true, wounds: 13, armas: [...CANON, "pistola", "bocajarro"], palabras: ["lider", "shasvre"] },
    telemetrico:   { ...DRON, nombre: "Dron telemétrico MV75", armas: ["topetazo"], palabras: ["dron"] },
    dronCombate:   { ...DRON, nombre: "Dron de combate MV15", armas: ["carabina", "topetazo"], palabras: ["dron"], unicas: ["fotonesXV"] },
    designador:    { ...XV, nombre: "Designador XV26", armas: [...CANON, "punos"], palabras: ["designador"], unicas: ["telemetriaXV"] },
    infiltrador:   { ...XV, nombre: "Infiltrador XV26", armas: [...CANON, "punos"], palabras: ["infiltrador"] },
    liberador:     { ...XV, nombre: "Liberador XV26", armas: [...CANON, "bombaPEM", "punos"], palabras: ["liberador"] },
    faro:          { ...XV, nombre: "Faro Celeste XV26", armas: [...CANON, "punos"], palabras: ["faro"] },
    neutralizador: { ...XV, nombre: "Neutralizador XV26", armas: [...CANON, "punos"], palabras: ["neutralizador"], unicas: ["interferirXV"] },
  },
  // composición: el Shas'vre, los dos drones y 4 de la lista; solo se repite el Infiltrador
  composicion: {
    selecciones: 7,
    requiere: [
      { claves: ["shasvre"], min: 1, max: 1, nombre: "Shas'vre XV26" },
      { claves: ["telemetrico"], min: 1, max: 1, nombre: "Dron telemétrico MV75" },
      { claves: ["dronCombate"], min: 1, max: 1, nombre: "Dron de combate MV15" },
    ],
    repetibles: ["infiltrador"],
  },
  plantilla: ["shasvre", "designador", "infiltrador", "faro", "neutralizador", "telemetrico", "dronCombate"],
  ejemplos: [
    { nombre: "Célula de sigilo", desc: "El Shas'vre, cuatro especialistas y los dos drones.",
      agentes: ["shasvre", "designador", "infiltrador", "faro", "neutralizador", "telemetrico", "dronCombate"] },
  ],
  // Equipos recomendados (pantalla de formación): ver garra-nemesis.js. Solo caben cuatro de los cinco especialistas: cambia el que se
  // queda en casa, quién lleva los dos blásteres fundidores y el equipo
  recomendados: [
    { id: "recomendado:xv-emboscada", nombre: "Cazador paciente", desc: "Deja que entren en tu mitad y los acribilla: marcadores telemétricos, cañones y dos blásteres.",
      agentes: ["shasvre", "designador", "infiltrador", "liberador", "faro", "telemetrico", "dronCombate"],
      faccion: { 0: { armaShasvre: "canonXV" }, 1: { armaXV: "canonXV" }, 2: { armaXV: "fundidorXV" }, 3: { armaLiberador: "fundidorXV" }, 4: { armaXV: "canonXV" } },
      equipo: ["multiapuntadoresXV", "selectoresXV", "filtrosXV", "interferidoresXV"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:xv-interferencia", nombre: "Interferencia", desc: "Quita LPA y control de los objetivos: el Neutralizador molesta y la baliza trae puntos de mando.",
      agentes: ["shasvre", "designador", "infiltrador", "faro", "neutralizador", "telemetrico", "dronCombate"],
      faccion: { 0: { armaShasvre: "fundidorXV" }, 1: { armaXV: "canonXV" }, 2: { armaXV: "fundidorXV" }, 3: { armaXV: "canonXV" }, 4: { armaXV: "canonXV" } },
      equipo: ["interferidoresXV", "selectoresXV", "comunicaciones", "barricadasLigeras"], granadas: { esp: 1, exp: 1 }, tacticas: [] },
    { id: "recomendado:xv-ruptura", nombre: "Ruptura", desc: "Más agresivo: bombas y granadas del Liberador, blásteres de cerca y humo para acercarse.",
      agentes: ["shasvre", "liberador", "designador", "faro", "neutralizador", "telemetrico", "dronCombate"],
      faccion: { 0: { armaShasvre: "fundidorXV" }, 1: { armaLiberador: "fundidorXV" }, 2: { armaXV: "canonXV" }, 3: { armaXV: "canonXV" }, 4: { armaXV: "canonXV" } },
      equipo: ["filtrosXV", "multiapuntadoresXV", "granadasEspeciales", "interferidoresXV"], granadas: { esp: 2, exp: 1 }, tacticas: [] },
  ],
};
