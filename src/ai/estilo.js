/**
 * Cómo se plantea la computadora cada batalla: agresiva, equilibrada o defensiva. Sin DOM.
 *
 * Cada comando tiene un estilo natural, pero al empezar se tira: 60 % el suyo y el resto repartido, así que un comando defensivo a veces sale al
 * ataque y no se juega dos veces igual contra él. Desde el tercer punto de inflexión también cuenta el marcador: si va perdiendo por 3 PV o más
 * se vuelve un paso más agresiva; si va ganando por 3 o más, un paso más prudente.
 *
 * El estilo solo multiplica los pesos con los que facil.js puntúa las jugadas (PESOS): las reglas, los dados y lo que sabe son los mismos.
 * docs/IA.md §3 «Estilos».
 */
export const ESTILOS = ['defensivo', 'equilibrado', 'agresivo'];
const NATURAL = {
  '3352828814': 'agresivo',       // Garra Némesis
  '3272457903': 'agresivo',       // Saurios de Lustria
  '3348911404': 'agresivo',       // Orkomandos
  '3464059773': 'agresivo',       // Expoliagores Impíos
  '3499872484': 'agresivo',       // Mántifex
  'pena.noblez': 'agresivo', 'exoditas.dragoneros': 'agresivo', 'delirio.caballeros': 'agresivo', 'skaven.marea': 'agresivo',
  '3348897103': 'defensivo',      // Aquelarre Disforme
  '3466172522': 'defensivo',      // Marines de Plaga
  '3592724257': 'defensivo',      // Círculo Canóptico
  '3466150755': 'defensivo',      // Rastreadores
  'xv26.sigilo': 'defensivo', 'sucesores.recuperadores': 'defensivo',
};
export const estiloNatural = comando => NATURAL[comando] || 'equilibrado';
const SUYO = 0.6;
// El estilo de una batalla. rng: 0–1
export function sortearEstilo(comando, rng = Math.random) {
  const suyo = estiloNatural(comando), r = rng();
  if (r < SUYO) return suyo;
  const otros = ESTILOS.filter(e => e !== suyo);
  return otros[r < SUYO + (1 - SUYO) / 2 ? 0 : 1];
}
// El de ahora, según el marcador. ventaja: sus PV menos los del rival
export function estiloAhora(estilo, tp, ventaja) {
  const k = ESTILOS.indexOf(estilo), paso = tp < 3 ? 0 : ventaja <= -3 ? 1 : ventaja >= 3 ? -1 : 0;
  return ESTILOS[Math.max(0, Math.min(ESTILOS.length - 1, k + paso))];
}
// Por cuánto se multiplica cada peso. acosar se suma tal cual: pulgadas que los de cuerpo a cuerpo buscan al enemigo en vez de a un objetivo
export const FACTORES = {
  equilibrado: {},
  agresivo: { dano: 1.25, incapacitar: 1.2, rematar: 1.5, recibido: 0.55, riesgo: 0.4, expuesto: 0.5, acercar: 1.3, cubierto: 0.5, sostener: 0.7, acosar: 1 },
  defensivo: { recibido: 1.35, riesgo: 1.5, expuesto: 1.7, cubierto: 1.8, sostener: 1.5, perder: 1.25, acercar: 0.85 },
};
