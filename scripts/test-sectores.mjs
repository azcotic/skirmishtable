// Pruebas unitarias por sectores (ver scripts/sectores.mjs).
//   node scripts/test-sectores.mjs sector <nombre...> [-- args de vitest]
//   node scripts/test-sectores.mjs lista [--medir]
//   node scripts/test-sectores.mjs cambios [--base <rama>] [--dry]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SECTORES, NOMBRES, archivosDe, elegir } from './sectores.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TIEMPOS = fileURLToPath(new URL('./sectores-tiempos.json', import.meta.url));
const MEDIDA = RAIZ + '.sector-medida.json';
const git = args => spawnSync('git', args, { cwd: RAIZ, encoding: 'utf8' });

function vitest(archivos, extra = [], capturar = false) {
  return spawnSync('npx', ['vitest', 'run', ...archivos, ...extra], {
    cwd: RAIZ, shell: process.platform === 'win32', stdio: capturar ? 'pipe' : 'inherit', encoding: 'utf8',
  });
}
const leerTiempos = () => existsSync(TIEMPOS) ? JSON.parse(readFileSync(TIEMPOS, 'utf8')) : {};
const seg = ms => ms == null ? '     ?  ' : (ms / 1000).toFixed(1).padStart(6) + ' s';

function correr(sectores, extra) {
  for (const s of sectores) if (!SECTORES[s]) { console.error(`Sector desconocido: ${s}. Disponibles: ${NOMBRES.join(', ')}`); process.exit(2); }
  if (!sectores.length) { console.log('Ningún sector que correr.'); return 0; }
  const archivos = sectores.flatMap(archivosDe);
  console.log(`Sectores: ${sectores.join(', ')} (${archivos.length} archivos)`);
  return vitest(archivos, extra).status ?? 1;
}

function lista(medir) {
  const t = leerTiempos();
  if (medir) {
    for (const s of NOMBRES) {
      const ini = Date.now();
      const r = vitest(archivosDe(s), ['--reporter=json', '--outputFile=.sector-medida.json'], true);
      const j = JSON.parse(readFileSync(MEDIDA, 'utf8'));
      t[s] = { tests: j.numTotalTests, ms: Date.now() - ini, ok: r.status === 0 };
      console.log(`${s.padEnd(9)} ${seg(t[s].ms)}  ${r.status === 0 ? 'ok' : 'FALLA'}`);
    }
    rmSync(MEDIDA, { force: true });
    writeFileSync(TIEMPOS, JSON.stringify(t, null, 2) + '\n');
  }
  console.log('\nSector     archivos  tests    tiempo   descripción');
  let ms = 0, tests = 0, arch = 0;
  for (const s of NOMBRES) {
    const x = t[s];
    ms += x?.ms ?? 0; tests += x?.tests ?? 0; arch += SECTORES[s].archivos.length;
    console.log(`${s.padEnd(9)} ${String(SECTORES[s].archivos.length).padStart(8)} ${String(x?.tests ?? '?').padStart(6)} ${seg(x?.ms)}   ${SECTORES[s].desc}`);
  }
  console.log(`${'TOTAL'.padEnd(9)} ${String(arch).padStart(8)} ${String(tests).padStart(6)} ${seg(ms)}   (suma de sectores corridos por separado; "npm run test:sectores -- --medir" lo actualiza)`);
}

function cambios(args) {
  const i = args.indexOf('--base');
  let base = i >= 0 ? args[i + 1] : undefined;
  if (!base) base = git(['rev-parse', '--verify', '-q', 'origin/main']).status === 0 ? 'origin/main' : 'main';
  const mb = git(['merge-base', 'HEAD', base]);
  if (mb.status !== 0) { console.error(`No hay base ${base}; corro todos los sectores.`); return correr(NOMBRES, []); }
  const ref = mb.stdout.trim();
  const lineas = o => o.stdout.split('\n').map(s => s.trim()).filter(Boolean);
  const cambiados = [...new Set([
    ...lineas(git(['diff', '--name-only', ref])),                          // commits de la rama + sin commitear
    ...lineas(git(['ls-files', '--others', '--exclude-standard'])),        // archivos nuevos sin añadir
  ])].sort();
  console.log(`Base: ${base} (${ref.slice(0, 7)}); ${cambiados.length} archivos cambiados`);
  const { sectores, razones, todos } = elegir(cambiados);
  for (const [f, s, why] of razones) console.log(`  ${f} -> ${Array.isArray(s) ? (s.join('+') || '(ninguno)') : s}  [${why}]`);
  console.log(todos ? 'Elegidos: TODOS los sectores (por seguridad o cambio amplio).' : `Elegidos: ${sectores.join(', ') || '(ninguno)'}`);
  if (args.includes('--dry')) return 0;
  return correr(sectores, []);
}

const [modo, ...resto] = process.argv.slice(2);
let codigo = 0;
if (modo === 'sector') {
  const k = resto.indexOf('--');
  const nombres = (k >= 0 ? resto.slice(0, k) : resto).flatMap(x => x.split(','));
  if (!nombres.length) { console.error(`Uso: npm run test:sector -- <${NOMBRES.join('|')}> [...]`); process.exit(2); }
  codigo = correr(nombres, k >= 0 ? resto.slice(k + 1) : []);
} else if (modo === 'lista') lista(resto.includes('--medir'));
else if (modo === 'cambios') codigo = cambios(resto);
else { console.error('Uso: sector <nombre...> | lista [--medir] | cambios [--base <rama>] [--dry]'); codigo = 2; }
process.exit(codigo);
