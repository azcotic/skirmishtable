/**
 * Los colores de capítulo de los Ángeles de la Muerte: todos usan las mismas reglas y las mismas miniaturas (azules, Ultramarines), así que
 * cada color es solo una pintura sobre su textura (src/view3d/repintar.js). El color va aparte del equipo: cada bando lleva el suyo
 * (minis.sides[bando].color) y no cambia ninguna regla. Sin color, el azul original.
 * tono: el del botón. pintura: [sombra, medio, luz] a los que pasa el azul de la armadura, y `gamma` (menos de 1 aclara los medios).
 */
export const COLORES_CAPITULO = [
  { id: 'azul',     tono: '#1f4fb4', pintura: null },
  { id: 'rojo',     tono: '#a81a1a', pintura: [[.13, .01, .01], [.62, .06, .05], [1, .42, .34]], gamma: .82 },
  { id: 'amarillo', tono: '#e0a51c', pintura: [[.26, .12, .01], [.88, .58, .06], [1, .92, .55]], gamma: .62 },
  { id: 'verde',    tono: '#1f8a3a', pintura: [[.01, .09, .02], [.08, .46, .15], [.55, .95, .5]], gamma: .8 },
  { id: 'verdeoscuro', tono: '#12402a', pintura: [[.01, .04, .02], [.04, .2, .11], [.36, .62, .42]], gamma: .85 },
  { id: 'negro',    tono: '#1d2126', pintura: [[.015, .015, .02], [.075, .085, .1], [.5, .55, .62]], gamma: 1.05 },
  { id: 'blanco',   tono: '#e6e4dc', pintura: [[.2, .21, .24], [.76, .76, .75], [1, 1, .98]], gamma: .72 },
];
export const COMANDO_CAPITULOS = '2272196183';
// Los comandos que dejan elegir color. El primero de cada lista es el de fábrica (color null en el equipo).
// XV26 Sigilo: el catálogo ya las pide moradas y verdes, como el EVA-01 (marca #eva, src/view3d/repintar.js); «ambar» quita la marca
const COLORES = {
  [COMANDO_CAPITULOS]: COLORES_CAPITULO,
  'xv26.sigilo': [{ id: 'eva', tono: 'linear-gradient(135deg, #6a3bb0 55%, #6fe03a 55%)' }, { id: 'ambar', tono: 'linear-gradient(135deg, #1b232c 55%, #f0a81c 55%)', original: true }],
};
export const coloresDe = idComando => COLORES[idComando] || null;
const porId = new Map(COLORES_CAPITULO.map(c => [c.id, c]));
export const pinturaDe = id => (porId.get(id) || {}).pintura ? porId.get(id) : null;
// Un color guardado o que llega de fuera: el que sea válido para ese comando, o null (el de fábrica)
export const colorValido = (idComando, color) => (COLORES[idComando] || []).slice(1).some(c => c.id === color) ? color : null;

// El equipo del catálogo con ese color: los mismos modelos con la marca de la pintura en sus texturas («…#caprojo») o, si la textura va dentro
// del archivo (bundle), en `pinta`. Siempre el mismo objeto para el mismo color: las cachés se fían de eso
const memo = new Map();
export function conColor(equipo, color) {
  if (!equipo || !colorValido(equipo.id, color)) return equipo;
  const k = equipo.id + color, { original } = COLORES[equipo.id].find(c => c.id === color);
  const pinta = e => original ? e.tex ? { ...e, tex: e.tex.replace(/#\w+$/, '') } : e : e.bundle ? { ...e, pinta: 'cap' + color } : e.tex ? { ...e, tex: e.tex + '#cap' + color } : e;
  if (!memo.has(k)) memo.set(k, { ...equipo, models: equipo.models.map(m => ({ ...m, ...(original && m.base ? { base: pinta(m.base) } : {}), parts: m.parts.map(pinta) })) });
  return memo.get(k);
}
