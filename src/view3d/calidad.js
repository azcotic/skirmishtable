/**
 * Niveles de calidad de la mesa 3D (docs/PLAN-2.0.md, fase 1). Un solo lugar del que leen el dibujo (table3d.js, idle.js) y el
 * procesado de modelos (models.js, retratos.js), para que todos usen los mismos números.
 *
 * - dpr: densidad de píxeles máxima del lienzo
 * - sombras: 'no' | 'horneada' (se calcula una vez al cambiar la mesa) | 'viva' (como antes)
 * - antialias: suavizado de bordes
 * - textura: lado máximo en píxeles de cada textura procesada
 * - triangulos: presupuesto de triángulos por miniatura al reducir su malla (Infinity: sin reducir)
 * - respiracion: la animación de las miniaturas puede encenderse en este nivel
 *
 * `calidadActual()` devuelve el nivel elegido en ⚙ o, en «auto», el que detecta `detectarCalidad()`.
 */
export const NIVELES = {
  baja:  { dpr: 1,   sombras: 'no',       antialias: false, textura: 512,  triangulos: 15000,    respiracion: false },
  media: { dpr: 1.5, sombras: 'horneada', antialias: false, textura: 1024, triangulos: 40000,    respiracion: true },
  alta:  { dpr: 2,   sombras: 'viva',     antialias: true,  textura: 2048, triangulos: Infinity, respiracion: true },
};

const CLAVE = 'skirmishtable.calidad';   // 'auto' | 'baja' | 'media' | 'alta'

// Heurística sin medir fotogramas (la afina la fase 1.1): memoria y núcleos del aparato y si es táctil
export function detectarCalidad() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const mem = nav.deviceMemory || 4, nucleos = nav.hardwareConcurrency || 4;
  const tactil = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (mem <= 3 || nucleos <= 4) return 'baja';
  if (tactil) return 'media';
  return 'alta';
}

export function nivelElegido() {
  try { const v = localStorage.getItem(CLAVE); return v && (v === 'auto' || NIVELES[v]) ? v : 'auto'; } catch (e) { return 'auto'; }
}
export function elegirNivel(v) {
  try { localStorage.setItem(CLAVE, v); } catch (e) { /* ventana privada: no se recuerda */ }
}
export const nombreCalidad = () => { const v = nivelElegido(); return v === 'auto' ? detectarCalidad() : v; };
export const calidadActual = () => NIVELES[nombreCalidad()];
