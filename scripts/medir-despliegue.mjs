/**
 * Comprueba y mide el despliegue automático (src/game/despliegue-auto.js) con todos los comandos en los mapas de Volkus.
 *   node scripts/medir-despliegue.mjs [--comando <parte del nombre>] [--mapas v1,y3] [--rapido]
 * Falla (código 1) si un comando no declara su entrada en REGLAS_DESPLIEGUE o si algún agente queda en un sitio ilegal.
 * Compara con el reparto al azar dentro de la zona. «A tiro»: qué parte de los puntos de la zona rival tendría blanco válido (oculto).
 */
import { createServer } from 'vite';
const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1] || true; };
const srv = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }), L = f => srv.ssrLoadModule('/src/' + f);
const [w, T, A, D, M, geo, S, cfg, mv, grid, mx] = await Promise.all(['engine/world.js', 'data/teams/index.js', 'game/despliegue-auto.js', 'engine/deploy.js', 'data/tts-teams.js', 'engine/geometry.js', 'engine/shots.js', 'config.js', 'engine/movement.js', 'engine/grid.js', 'game/mantifex.js'].map(L));
T.registrarComandos(); w.initMaps();
let sem = 11; const rng = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
const filtro = arg('comando'), mapas = arg('mapas') ? arg('mapas').split(',') : cfg.MAPAS_OFRECIDOS;
const comandos = T.COMANDOS.filter(c => !filtro || c.nombre.toLowerCase().includes(String(filtro).toLowerCase()));
let errores = 0; const mal = (...a) => { errores++; if (errores < 30) console.log('  ✗', ...a); };
for (const c of T.COMANDOS) if (!A.REGLAS_DESPLIEGUE[c.id]) mal(`${c.nombre} (${c.id}) no declara su despliegue en REGLAS_DESPLIEGUE`);

const peana = o => { const k = w.KINDS[o.kind]; return k.peana || (k.wounds >= 16 ? 40 : k.wounds >= 10 ? 32 : 28); };
const defs = (c, t) => { const r = (c.recomendados || [])[0]; return r.agentes.map((k, i) => ['AB'[t] + (i + 1), t, c.agentes[k].nombre, `${c.prefijo}.${k}`]); };
// ojos de medida: rejilla propia, distinta de la que usa el algoritmo
function ojos(t) {
  const z = w.DROPZONES.find(d => d.team !== t), l = [], m = [];
  grid.onLayer(0, () => {
    for (let y = 0.85; y < w.BH - 0.6; y += 2.1) for (let x = 0.85; x < w.BW - 0.6; x += 2.1) {
      if (grid.clearAt(x, y) < 0.6) continue;
      const d = D.distanciaAZona(x, y, z);
      if (d <= 0) l.push([x, y]); else if (d <= 5.5) m.push([x, y]);
    }
  });
  return { l, m };
}
const aTiro = (o, l) => l.filter(([x, y]) => S.SHOT_KINDS[S.judgeShot({ x, y, z: 0 }, o).kind].valid).length / (l.length || 1);
const nuevo = () => ({ n: 0, cero: 0, ya: 0, luego: 0 }), suma = (r, o, E) => { const a = aTiro(o, E.l), b = aTiro(o, E.m); r.n++; r.ya += a; r.luego += b; if (!a) r.cero++; };
const total = { auto: nuevo(), azar: nuevo() }, porMapa = {}, porCom = {}; let ms = 0, veces = 0, peor = 0, bajo = 0, fuera = 0;
function legal(quien) {
  for (const o of w.OPS) {
    const z = w.DROPZONES.find(d => d.team === o.team), rival = w.DROPZONES.find(d => d.team !== o.team);
    if (o.deployed === false) { mal(quien, o.name, 'sin colocar'); continue; }
    if (o.order !== 'conceal') mal(quien, o.name, 'sin orden de ocultarse');
    if (o.bajoTierra) { bajo++; if (w.OPS.filter(q => q.team === o.team && !q.bajoTierra).length < 2) mal(quien, 'menos de dos Mántifex en la mesa'); continue; }
    if (!D.dentroDeZona({ base: o.base }, o.x, o.y, z)) {
      if (A.reglaDespliegue(o).fuera?.(o) === 'emboscada' && D.dentroDeEmboscada(o, o.x, o.y, rival, w.BW, w.BH)) fuera++;
      else if (D.distanciaAZona(o.x, o.y, z) > 0 || Math.min(o.x, o.y) < 0) mal(quien, o.name, 'fuera de zona', o.x, o.y); else mal(quien, o.name, 'la peana asoma de la zona', o.x, o.y);
    }
    if (D.chocaConAgente(o, o.x, o.y, w.OPS.filter(q => !q.bajoTierra))) mal(quien, o.name, 'encima de otro agente');
    if (grid.onLayer(0, () => grid.clearAt(o.x, o.y)) < geo.opR(o) - 0.06) mal(quien, o.name, 'sobre terreno', o.x, o.y);
  }
}
for (const [im, m] of mapas.entries()) {
  if (im) console.log(`… ${im} de ${mapas.length} mapas, errores ${errores}`);
  porMapa[m] = { auto: nuevo(), azar: nuevo() };
  for (const [i, c] of comandos.entries()) {
    if (arg('rapido') && (i + im) % 4) continue;
    const rival = T.COMANDOS[(T.COMANDOS.indexOf(c) + 5) % T.COMANDOS.length], P = porCom[c.nombre] ||= { auto: nuevo(), azar: nuevo() };
    w.buildWorld(w.MAPS[m], [...defs(c, 0), ...defs(rival, 1)]);
    for (const o of w.OPS) o.base = peana(o);
    const E = [ojos(0), ojos(1)];
    for (const modo of ['auto', 'azar']) {
      D.retirarParaDesplegar(w.OPS); for (const o of w.OPS) delete o.bajoTierra;
      if (modo === 'auto') {
        A.olvidarDespliegue();
        const t0 = performance.now();
        for (let t; (t = D.turnoDespliegue(w.OPS)) !== null;) {
          const s = A.siguienteAuto(D.porDesplegar(w.OPS, t), rng);
          if (s.bajo) mx.desplegarBajo(s.op); else if (s.sitio) D.desplegar(s.op, s.sitio.x, s.sitio.y); else { mal(m, c.nombre, s.op.name, 'sin sitio'); break; }
        }
        const d = performance.now() - t0; ms += d; veces++; peor = Math.max(peor, d);
        legal(`${m} ${c.nombre}:`);
      } else for (const o of D.porDesplegar(w.OPS)) {
        const z = w.DROPZONES.find(d => d.team === o.team), R = geo.opR(o); mv.useBase(R);
        for (let k = 0; k < 400; k++) { const p = mv.nearestFree(z.x + R + rng() * (z.w - 2 * R), z.y + R + rng() * (z.h - 2 * R), o.id, 0, 0.5); if (p && D.dentroDeZona(o, p[0], p[1], z) && !D.chocaConAgente(o, p[0], p[1], w.OPS)) { D.desplegar(o, p[0], p[1]); break; } }
      }
      for (const o of w.OPS) if (o.alive && !o.bajoTierra) for (const r of o.team ? [total[modo], porMapa[m][modo]] : [total[modo], porMapa[m][modo], P[modo]]) suma(r, o, E[o.team]);
    }
  }
}
const f = r => `sin que le disparen ${(100 * r.cero / r.n).toFixed(0).padStart(3)}% · a tiro de ${(100 * r.ya / r.n).toFixed(1).padStart(4)}% · si se mueven ${(100 * r.luego / r.n).toFixed(1).padStart(4)}%`;
for (const [k, r] of [...Object.entries(porMapa), ...Object.entries(porCom), ['TOTAL', total]]) if (r.auto.n) console.log(k.padEnd(24), 'auto:', f(r.auto), '| azar:', f(r.azar));
console.log(`agentes ${total.auto.n} · bajo tierra ${bajo} · emboscados fuera de zona ${fuera} · errores ${errores} · cálculo medio ${(ms / veces).toFixed(0)} ms (los dos bandos), peor ${peor.toFixed(0)} ms`);
await srv.close(); process.exit(errores ? 1 : 0);
