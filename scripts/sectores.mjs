// Fuente única de verdad de los SECTORES de pruebas unitarias.
//  - SECTORES: sector -> lista de archivos de tests/unit (todo archivo en exactamente un sector).
//  - REGLAS: archivo cambiado -> sectores afectados (lo usa `npm run test:cambios`).
// Si añades una prueba nueva, ponla aquí; tests/unit/sectores.test.js falla si falta o se repite.

export const SECTORES = {
  motor: {
    desc: 'Motor: dados, tiros, vista, movimiento, trabarse, reglas, objetivos, bases, mapas, niveles, amenaza, despliegue',
    archivos: ['dice', 'shots', 'sight', 'movement', 'engage', 'rules', 'objetivos', 'bases', 'maps', 'levels', 'threat', 'deploy', 'puertas', 'puertas-editor'],
  },
  juego: {
    desc: 'Juego: acciones, fases, disparadores, únicas, equipo, granadas, marcadores, probabilidades, killop',
    archivos: ['acciones', 'fases', 'disparadores', 'unicas', 'equipo', 'granadas', 'marcadores', 'probabilidades', 'killop', 'puertas-pelea'],
  },
  comandos: {
    desc: 'Comandos y facciones: Ángeles, Aquelarre, Garra, Saurios, Marines de Plaga, equipos, ardides, tácticas',
    archivos: ['angeles-muerte', 'ardides-angeles-tiroteo', 'ardides-angeles', 'ardides-saurios', 'ardides', 'pergaminos',
      'marines-plaga', 'kommandos', 'fellgor', 'marines-plaga-ardides', 'saurios-combate', 'saurios-plan', 'sacerdotes-saurios',
      'teams', 'comandos', 'faccion', 'tacticas', 'equipos-guardados'],
  },
  red: {
    desc: 'Red y datos: protocolo, enlaces, repetición, dados justos, importación, roster, ops',
    archivos: ['net', 'link', 'replay', 'fairdice', 'import', 'roster', 'ops'],
  },
  ia: {
    desc: 'IA contra la computadora',
    archivos: ['ia-objetivos', 'ia-saurios'],
  },
  'ui-i18n': {
    desc: 'Interfaz e i18n: textos, nombres, caja de dados, Gallowdark 3D, importadores Unity/OBJ, reposo 3D',
    archivos: ['relevancia', 'faccion-insignia', 'i18n', 'nombres', 'dicebox', 'gallowdark3d', 'unity', 'obj', 'idle'],
  },
  meta: {
    desc: 'Comprobación de que los sectores cubren todas las pruebas',
    archivos: ['sectores'],
  },
};

export const DIR_TESTS = 'tests/unit';
export const archivoDe = n => `${DIR_TESTS}/${n}.test.js`;
export const archivosDe = s => SECTORES[s].archivos.map(archivoDe);
export const NOMBRES = Object.keys(SECTORES);
export const TODOS = NOMBRES;

export function sectorDe(archivo) {
  const m = /^tests\/unit\/(.+)\.test\.js$/.exec(archivo);
  return m ? NOMBRES.find(s => SECTORES[s].archivos.includes(m[1])) : undefined;
}

// Sectores por tipo de cambio. Se evalúa en orden; gana la primera regla que coincide.
// `sectores: []` = no afecta a ninguna prueba unitaria. 'todos' = suite completa (por defecto seguro).
const M_ENGINE = ['motor', 'juego', 'comandos', 'ia'];
export const REGLAS = [
  // el motor depende de estos: afectan a casi todo
  { re: /^src\/(config|state)\.js$/, sectores: 'todos', why: 'configuración/estado global' },
  { re: /^src\/engine\/world\.js$/, sectores: 'todos', why: 'world.js lo usa casi toda prueba' },
  { re: /^src\/rules\//, sectores: 'todos', why: 'rulesets: los usan motor, juego y red' },
  { re: /^src\/engine\//, sectores: M_ENGINE, why: 'motor' },
  { re: /^src\/game\//, sectores: ['juego', 'comandos', 'ia'], why: 'lógica de juego' },
  { re: /^src\/ai\//, sectores: ['ia', 'comandos'], why: 'IA' },
  { re: /^src\/net\//, sectores: ['red'], why: 'red' },
  { re: /^src\/data\/teams\//, sectores: ['comandos', 'juego', 'ia'], why: 'datos de equipos' },
  { re: /^src\/data\/tts-teams\.js$/, sectores: ['comandos', 'ui-i18n'], why: 'catálogo de equipos de Steam' },
  { re: /^src\/data\/tts-ops\.js$/, sectores: ['red'], why: 'catálogo de ops' },
  { re: /^src\/data\/retrato-encuadres\.js$/, sectores: ['ui-i18n'], why: 'encuadres de retratos' },
  { re: /^src\/data\//, sectores: ['motor', 'red', 'ui-i18n'], why: 'datos de mapas/piezas' },
  { re: /^src\/import\//, sectores: ['ui-i18n', 'red'], why: 'importadores' },
  { re: /^src\/i18n\//, sectores: ['ui-i18n', 'comandos', 'juego'], why: 'textos y nombres' },
  { re: /^src\/ui\//, sectores: ['ui-i18n', 'comandos', 'juego'], why: 'interfaz' },
  { re: /^src\/view3d\//, sectores: ['ui-i18n', 'comandos'], why: 'vista 3D' },
  { re: /^src\/(main\.js|styles\.css)$/, sectores: ['ui-i18n'], why: 'entrada/estilos' },
  { re: /^scripts\/(sectores|test-sectores)\.mjs$|^vite\.config\.js$|^package(-lock)?\.json$/, sectores: 'todos', why: 'configuración de pruebas/dependencias' },
  // tests/unit/<x>.test.js -> su propio sector (se resuelve en elegir())
  { re: /^tests\/unit\//, sectores: 'propio', why: 'prueba modificada' },
  // no afectan a las pruebas unitarias (las e2e se corren aparte)
  { re: /^(docs\/|tests\/e2e\/|tools\/|index\.html$|playwright\.config\.js$|scripts\/(e2e|medir-despliegue|tts-[a-z]+|fetch-saves|export-maps|strip-skeleton)\.mjs$|scripts\/.*plugin\.js$|vercel\.json$|UNLICENSE$|\.gitignore$|.*\.md$)/,
    sectores: [], why: 'no afecta a las pruebas unitarias' },
];

// archivos cambiados -> { sectores, razones: [[archivo, sectores|'todos', why]], todos }
export function elegir(archivos, { maxArchivos = 60 } = {}) {
  const razones = [];
  const set = new Set();
  let todos = archivos.length > maxArchivos;
  if (todos) razones.push(['(' + archivos.length + ' archivos)', 'todos', 'cambio amplio']);
  for (const f of archivos) {
    const r = REGLAS.find(x => x.re.test(f));
    if (!r) { todos = true; razones.push([f, 'todos', 'archivo sin regla: por seguridad corre todo']); continue; }
    let s = r.sectores;
    if (s === 'propio') {
      const p = sectorDe(f);
      if (!p) { todos = true; razones.push([f, 'todos', 'prueba sin sector (añádela a scripts/sectores.mjs)']); continue; }
      s = [p];
    }
    if (s === 'todos') { todos = true; razones.push([f, 'todos', r.why]); continue; }
    razones.push([f, s, r.why]);
    s.forEach(x => set.add(x));
  }
  const sectores = todos ? [...TODOS] : NOMBRES.filter(n => set.has(n));
  return { sectores, razones, todos };
}
