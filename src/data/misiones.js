/**
 * Mazos de operaciones (solo datos: ids, tipo, carta del mod de Steam y topes). Sin texto de reglas: las explicaciones,
 * con nuestras palabras, están en src/i18n/es.js (T.mision.ops[id]); la lógica de puntuación, en src/game/misiones.js.
 *
 *   tts:       índice de la carta en TTS_OPS.sets[0].crit / .tac (src/data/tts-ops.js, Operaciones aprobadas 2025)
 *   topePI:    PV máximos que da en un mismo punto de inflexión (null = sin tope propio)
 *   acciones:  las acciones de misión que da (ids en UNICAS, src/game/unicas.js)
 *   auto:      true si la app la puntúa sola; las demás se apuntan a mano («Editar»)
 *   arquetipo: (tácticas) buscar | seguridad | infiltracion | reconocimiento
 */
export const TOPE_OP = 6;          // ninguna operación da más de 6 PV en la batalla
export const PI_TOTAL = 4;
export const MAZO_2025 = 0;        // índice del mazo en TTS_OPS.sets

export const OPS_CRITICAS = {
  reiniciar:   { tipo: 'critica', tts: 0, topePI: null, acciones: ['misionReiniciar'], auto: true, gambito: true },
  datos:       { tipo: 'critica', tts: 1, topePI: null, acciones: ['misionCompilar', 'misionEnviar'], auto: true },
  descargar:   { tipo: 'critica', tts: 2, topePI: null, acciones: ['misionDescargar'], auto: true },
  celulas:     { tipo: 'critica', tts: 3, topePI: null, acciones: [], auto: true, recogerObjetivos: true },
  reclamar:    { tipo: 'critica', tts: 4, topePI: null, acciones: [], auto: true, gambito: true },
  orbe:        { tipo: 'critica', tts: 5, topePI: null, acciones: ['misionOrbe'], auto: true },
  transmision: { tipo: 'critica', tts: 6, topePI: 2, acciones: ['misionTransmitir'], auto: true },
  saquear:     { tipo: 'critica', tts: 7, topePI: 2, acciones: ['misionSaquear'], auto: true },
  asegurar:    { tipo: 'critica', tts: 8, topePI: 2, acciones: ['misionAsegurar'], auto: true },
};
// Operaciones tácticas del mazo 2025, por arquetipo. `revela`: cuándo se revela (texto en T.mision.revela)
export const OPS_TACTICAS = {
  desbandada:   { tipo: 'tactica', arquetipo: 'buscar', tts: 8, topePI: 2, acciones: [], revela: 'pv' },
  barrer:       { tipo: 'tactica', arquetipo: 'buscar', tts: 0, topePI: 2, acciones: ['misionDespejar'], revela: 'barrer' },
  dominar:      { tipo: 'tactica', arquetipo: 'buscar', tts: 5, topePI: 3, acciones: [], revela: 'baja' },
  estandarte:   { tipo: 'tactica', arquetipo: 'seguridad', tts: 3, topePI: null, acciones: ['misionEstandarte'], revela: 'accion' },
  martires:     { tipo: 'tactica', arquetipo: 'seguridad', tts: 10, topePI: 2, acciones: [], revela: 'martir' },
  enviado:      { tipo: 'tactica', arquetipo: 'seguridad', tts: 6, topePI: null, acciones: [], revela: 'gambito', gambito: true },
  dispositivos: { tipo: 'tactica', arquetipo: 'infiltracion', tts: 11, topePI: 2, acciones: ['misionDispositivo'], revela: 'accion' },
  robar:        { tipo: 'tactica', arquetipo: 'infiltracion', tts: 7, topePI: null, acciones: [], revela: 'baja' },
  rastrear:     { tipo: 'tactica', arquetipo: 'infiltracion', tts: 9, topePI: 2, acciones: [], revela: 'pv' },
  flanco:       { tipo: 'tactica', arquetipo: 'reconocimiento', tts: 1, topePI: 2, acciones: [], revela: 'gambito', gambito: true },
  recuperacion: { tipo: 'tactica', arquetipo: 'reconocimiento', tts: 4, topePI: null, acciones: ['misionRecuperar'], revela: 'pv' },
  explorar:     { tipo: 'tactica', arquetipo: 'reconocimiento', tts: 2, topePI: 2, acciones: ['misionExplorar'], revela: 'accion' },
};
export const ARQUETIPOS = ['buscar', 'seguridad', 'infiltracion', 'reconocimiento'];
// los nombres de arquetipo de las reglas de equipo (src/data/teams/*.js, campo `arquetipos`) -> id
export const ID_ARQUETIPO = { 'Buscar y destruir': 'buscar', 'Seguridad': 'seguridad', 'Infiltración': 'infiltracion', 'Reconocimiento': 'reconocimiento' };
export const tacticasDe = arquetipo => Object.keys(OPS_TACTICAS).filter(id => OPS_TACTICAS[id].arquetipo === arquetipo);
// la IA: qué táctica prefiere de cada arquetipo (la primera es la que mejor juega sola)
export const AFINIDAD_IA = { buscar: ['dominar', 'desbandada', 'barrer'], seguridad: ['martires', 'enviado', 'estandarte'],
  infiltracion: ['dispositivos', 'robar', 'rastrear'], reconocimiento: ['recuperacion', 'flanco', 'explorar'] };

// el mazo 2025 en el orden de sus cartas (para robar una)
export const MAZO_CRITICAS_2025 = Object.keys(OPS_CRITICAS).sort((a, b) => OPS_CRITICAS[a].tts - OPS_CRITICAS[b].tts);
// Operaciones preliminares del libro básico: la crítica sale con 1D3 (1, 2, 3)
export const PRELIMINARES = ['asegurar', 'saquear', 'transmision'];
// los modos de misión del paso «Misión» del inicio
export const MODOS = ['preliminar', 'aprobadas'];
// Acciones genéricas de marcadores: las tiene cualquier agente cuando hay algo que recoger o lleva algo
export const ACCIONES_MARCADOR = ['misionRecoger', 'misionDejar'];
// la acción de misión -> la operación que la da
export const OP_DE_ACCION = Object.fromEntries([...Object.entries(OPS_CRITICAS), ...Object.entries(OPS_TACTICAS)]
  .flatMap(([id, o]) => o.acciones.map(a => [a, id])));
// columnas de la operación primaria (0 crítica, 1 táctica, 2 asesinato)
export const PRIMARIAS = [0, 1, 2];
