/**
 * Mazos de operaciones (solo datos: ids, tipo, carta del mod de Steam y topes). Sin texto de reglas: las explicaciones,
 * con nuestras palabras, están en src/i18n/es.js (T.mision.ops[id]); la lógica de puntuación, en src/game/misiones.js.
 *
 *   tts:      índice de la carta en TTS_OPS.sets[0].crit (src/data/tts-ops.js, Operaciones aprobadas 2025)
 *   topePI:   PV máximos que da en un mismo punto de inflexión (null = sin tope propio)
 *   accion:   la acción de misión que da (id en UNICAS, src/game/unicas.js) o null
 *   auto:     true si la app la puntúa sola; las demás se apuntan a mano («Editar»)
 */
export const TOPE_OP = 6;          // ninguna operación da más de 6 PV en la batalla
export const PI_TOTAL = 4;
export const MAZO_2025 = 0;        // índice del mazo en TTS_OPS.sets

export const OPS_CRITICAS = {
  reiniciar:   { tipo: 'critica', tts: 0, topePI: null, accion: null, auto: false },
  datos:       { tipo: 'critica', tts: 1, topePI: null, accion: null, auto: false },
  descargar:   { tipo: 'critica', tts: 2, topePI: null, accion: null, auto: false },
  celulas:     { tipo: 'critica', tts: 3, topePI: null, accion: null, auto: false },
  reclamar:    { tipo: 'critica', tts: 4, topePI: null, accion: null, auto: false },
  orbe:        { tipo: 'critica', tts: 5, topePI: null, accion: null, auto: false },
  transmision: { tipo: 'critica', tts: 6, topePI: 2, accion: 'misionTransmitir', auto: true },
  saquear:     { tipo: 'critica', tts: 7, topePI: 2, accion: 'misionSaquear', auto: true },
  asegurar:    { tipo: 'critica', tts: 8, topePI: 2, accion: 'misionAsegurar', auto: true },
};
// el mazo 2025 en el orden de sus cartas (para robar una)
export const MAZO_CRITICAS_2025 = Object.keys(OPS_CRITICAS).sort((a, b) => OPS_CRITICAS[a].tts - OPS_CRITICAS[b].tts);
// Operaciones preliminares del libro básico: la crítica sale con 1D3 (1, 2, 3)
export const PRELIMINARES = ['asegurar', 'saquear', 'transmision'];
// los modos de misión del paso «Misión» del inicio
export const MODOS = ['preliminar', 'aprobadas'];
// la acción de misión -> la operación que la da
export const OP_DE_ACCION = Object.fromEntries(Object.entries(OPS_CRITICAS).filter(([, o]) => o.accion).map(([id, o]) => [o.accion, id]));
