// Banco de rendimiento (fase 0 de docs/PLAN-2.0.md): mide la app compilada (dist/, servida con `vite preview` en un
// puerto propio) con Playwright, en un perfil de teléfono y otro de escritorio, con caché fría y caliente.
//
//   npm run rendimiento                          los dos perfiles
//   npm run rendimiento -- --perfil telefono     uno solo (telefono | escritorio)
//   npm run rendimiento -- --tope 120            tope en segundos para que cargue la mesa 3D (por defecto 180)
//   npm run rendimiento -- --build               fuerza el build (si no, solo compila si algo cambió, como e2e.mjs)
//   npm run rendimiento -- --software            WebGL por software (SwiftShader) en lugar de la GPU del equipo
//   npm run rendimiento -- --sin-red --sin-cpu   diagnóstico: el teléfono sin limitar la red o la CPU
//   RENDIMIENTO_PORT=4321 npm run rendimiento    fija el puerto
//   RENDIMIENTO_CHROMIUM='--a;--b'               argumentos extra para Chromium (p. ej. un espejo local de Steam con --host-resolver-rules)
//
// Qué mide (cada visita: primero con un perfil de navegador vacío y luego reabriéndolo, con todo ya guardado):
//   1. arranque: navegación → botón «Jugar» de la pantalla de inicio visible y habilitado
//   2. «¡A jugar!» → mapa 2D dibujado con los agentes (sin esperar a los modelos: «Empezar sin esperar»)
//   5. primera activación de la computadora (le damos la iniciativa): duración y tareas largas (longtask)
//   3. Mesa 3D → modelos del mapa y miniaturas cargados (se pulsa «Descargar de Steam» si hace falta), con tope
//   4. dibujos por segundo con la mesa quieta 5 s y girando la cámara 5 s
//   6. memoria JS (performance.memory) con la mesa 3D cargada
// Escribe cache/rendimiento/<fecha>-<perfil>.json y .md (carpeta ignorada por git) y la tabla en la consola.
// Si una medida falla, se anota como fallida y se sigue con la siguiente.
import { chromium, devices } from '@playwright/test';
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const opcion = (n, def) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const TOPE_3D = Number(opcion('--tope', 180)) * 1000;
const SOLO = opcion('--perfil', null);
// un puerto por carpeta (como playwright.config.js, pero en otro rango): nunca el 5173 del servidor de desarrollo
const hash = [...RAIZ].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const PUERTO = Number(process.env.RENDIMIENTO_PORT) || 4700 + (hash % 500);
const URL_APP = `http://localhost:${PUERTO}/`;

const PERFILES = {
  telefono: {
    contexto: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
    cpu: 4,
    red: { offline: false, latency: 150, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8, connectionType: 'cellular4g' },
    descripcion: '390×844, táctil, densidad 3, CPU ×4 más lenta, 4G (9 Mbps, 150 ms)',
  },
  escritorio: {
    contexto: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    cpu: 1, red: null,
    descripcion: '1440×900, sin limitar CPU ni red',
  },
};
// metas de docs/PLAN-2.0.md («Objetivos medibles»)
const METAS = {
  arranque: { telefono: ['< 3 s', '< 1,5 s'], escritorio: ['< 3 s', '< 1,5 s'] },
  mapa2d: '< 2 s', mesa3d: '< 3 s (caliente)', fpsQuieto: '0', fpsGiro: { telefono: '≥ 30', escritorio: '≥ 55' },
  tareaMax: 'ninguna > 100 ms', memoria: '< 350 MB',
};

/* ---------- build y servidor ---------- */
const FUENTES = ['src', 'public', 'index.html', 'vite.config.js', 'package-lock.json', 'scripts/inline-plugin.js'];
function masReciente(ruta) {
  if (!existsSync(ruta)) return 0;
  const st = statSync(ruta);
  if (!st.isDirectory()) return st.mtimeMs;
  let m = st.mtimeMs;
  for (const e of readdirSync(ruta)) m = Math.max(m, masReciente(join(ruta, e)));
  return m;
}
function asegurarBuild() {
  const hecho = existsSync(join(RAIZ, 'dist/index.html')) ? statSync(join(RAIZ, 'dist/index.html')).mtimeMs : 0;
  const cambio = Math.max(...FUENTES.map(f => masReciente(join(RAIZ, f))));
  if (args.includes('--build') || cambio > hecho) {
    console.log('Compilando dist/…');
    execSync('npm run build', { stdio: 'inherit', cwd: RAIZ });
  } else console.log('dist/ está al día: se omite el build (usa --build para forzarlo).');
}
async function levantarServidor() {
  const srv = spawn('npx', ['vite', 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: RAIZ, shell: true, stdio: 'ignore' });
  for (let i = 0; i < 120; i++) {
    try { const r = await fetch(URL_APP); if (r.ok) return srv; } catch (e) { /* aún no */ }
    await new Promise(r => setTimeout(r, 500));
  }
  pararServidor(srv);
  throw new Error(`vite preview no respondió en ${URL_APP}`);
}
function pararServidor(srv) {
  if (!srv || srv.exitCode !== null) return;
  if (process.platform === 'win32') { try { execSync(`taskkill /pid ${srv.pid} /T /F`, { stdio: 'ignore' }); } catch (e) { /* ya terminó */ } }
  else srv.kill();
}

/* ---------- utilidades dentro de la página ---------- */
// antes de que corra la app: anota las tareas largas y olvida la partida guardada (así siempre sale la pantalla de inicio)
const INIT = () => {
  window.__largas = [];
  try {
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__largas.push({ t: e.startTime, ms: e.duration }); })
      .observe({ type: 'longtask', buffered: true });
  } catch (e) { /* sin longtask */ }
  try { localStorage.removeItem('skirmishtable.partida'); } catch (e) { /* sin almacenamiento */ }
};
// pulsa el siguiente botón del flujo de inicio (o la carta de misión); devuelve el paso en pantalla y qué pulsó
function avanzar(sels) {
  const vis = e => e && !e.disabled && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const ini = document.getElementById('inicio');
  const tel = ini && !ini.hidden && ini.querySelector('[data-paso]');
  const paso = tel ? tel.dataset.paso : null;
  for (const s of sels) for (const e of document.querySelectorAll(s)) if (vis(e)) { e.click(); return { paso, clic: s }; }
  return { paso, clic: null };
}
const SELS_INICIO = ['#mazomision .mz-seguir', '#inicio [data-paso="tportada"] [data-a="personalizar"]', '#inicio [data-v="azar"]', '#inicio [data-a="carga-ya"]',
  '#inicio .tel-principal', '#inicio [data-a="continuar"]', '#inicio .pant-jugar'];
const pasoActual = () => {
  const ini = document.getElementById('inicio');
  const tel = ini && !ini.hidden && ini.querySelector('[data-paso]');
  return tel ? tel.dataset.paso : null;
};
const largasEntre = (largas, t0, t1) => {
  const l = largas.filter(x => x.t + x.ms >= t0 && x.t <= t1);
  return { n: l.length, maxMs: l.length ? Math.round(Math.max(...l.map(x => x.ms))) : 0, totalMs: Math.round(l.reduce((a, x) => a + x.ms, 0)) };
};
const seg = ms => ms == null ? null : Math.round(ms / 10) / 100;

// una medida: si falla, queda { error } y se sigue
async function medir(res, nombre, fn) {
  const t = Date.now();
  try { res[nombre] = await fn(); }
  catch (e) { res[nombre] = { error: String(e && e.message || e).split('\n')[0].slice(0, 200) }; }
  console.log(`  · ${nombre}: ${JSON.stringify(res[nombre])} (${Math.round((Date.now() - t) / 1000)} s)`);
}

/* ---------- una visita completa ---------- */
async function visita(dir, perfil, tipo, software) {
  const P = PERFILES[perfil];
  const lanzar = { channel: 'chromium', headless: !args.includes('--headed'), ...P.contexto,
    args: ['--enable-precise-memory-info', ...(process.env.RENDIMIENTO_CHROMIUM || '').split(';').filter(Boolean), ...(software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', '--ignore-gpu-blocklist'])] };
  if (process.env.PW_CHROMIUM_PATH) { delete lanzar.channel; lanzar.executablePath = process.env.PW_CHROMIUM_PATH; }
  delete lanzar.defaultBrowserType;
  const ctx = await chromium.launchPersistentContext(dir, lanzar);
  const res = { tipo }, errores = [];
  try {
    await ctx.addInitScript(INIT);
    const page = ctx.pages()[0] || await ctx.newPage();
    page.on('pageerror', e => errores.push(e.message.slice(0, 160)));
    const cdp = await ctx.newCDPSession(page);
    if (P.cpu > 1 && !args.includes('--sin-cpu')) await cdp.send('Emulation.setCPUThrottlingRate', { rate: P.cpu });
    if (P.red && !args.includes('--sin-red')) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', P.red); }
    const ev = (fn, a) => page.evaluate(fn, a);
    const largas = () => ev(() => window.__largas.slice());

    // 1. arranque
    await medir(res, 'arranque', async () => {
      await page.goto(URL_APP, { waitUntil: 'commit', timeout: 120_000 });
      const h = await page.waitForFunction(() => {
        const b = document.querySelector('#inicio [data-paso="tportada"] [data-a="jugar"]');
        return b && !b.disabled && b.getClientRects().length > 0 ? performance.now() : null;
      }, null, { polling: 50, timeout: 120_000 });
      const listo = await h.jsonValue();
      const nav = await ev(() => {
        const n = performance.getEntriesByType('navigation')[0] || {};
        const fcp = performance.getEntriesByName('first-contentful-paint')[0];
        return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, fcp: fcp ? fcp.startTime : null, bytes: n.transferSize };
      });
      const gpu = await ev(() => {
        const gl = document.createElement('canvas').getContext('webgl');
        const e = gl && gl.getExtension('WEBGL_debug_renderer_info');
        return gl ? (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'sin WebGL';
      });
      res.gpu = gpu;
      return { s: seg(listo), fcpS: seg(nav.fcp), dclS: seg(nav.dcl), documentoKB: nav.bytes ? Math.round(nav.bytes / 1024) : 0,
        largas: largasEntre(await largas(), 0, listo) };
    });

    // 2. flujo de inicio hasta el resumen y «¡A jugar!» → mapa 2D con los agentes
    await medir(res, 'mapa2d', async () => {
      for (let i = 0; i < 30; i++) {
        const paso = await ev(pasoActual);
        if (paso === 'resumen') break;
        const r = await ev(avanzar, SELS_INICIO);
        if (!r.clic) throw new Error(`flujo de inicio atascado en «${paso}»`);
        await page.waitForFunction(p => {
          const ini = document.getElementById('inicio'), t = ini && !ini.hidden && ini.querySelector('[data-paso]');
          return (t ? t.dataset.paso : null) !== p || document.querySelector('#mazomision .mz-seguir');
        }, paso, { polling: 100, timeout: 20_000 }).catch(() => {});
        await page.waitForTimeout(150);
      }
      const t0 = await ev(() => { const b = document.getElementById('pantjugar'); if (!b) return null; const t = performance.now(); b.click(); return t; });
      if (t0 == null) throw new Error('no apareció «¡A jugar!»');
      const h = await page.waitForFunction(() => {
        const ya = document.querySelector('#inicio [data-a="carga-ya"]');
        if (ya) ya.click();   // «Empezar sin esperar»: el mapa 2D no espera a los modelos
        const p = (() => { const ini = document.getElementById('inicio'), t = ini && !ini.hidden && ini.querySelector('[data-paso]'); return t ? t.dataset.paso : null; })();
        if (p === 'resumen' || p === 'tcarga') return null;
        const st = window.skirmishtable, board = document.getElementById('board');
        if (!st || !board || board.style.display === 'none') return null;
        const vivos = st.world.OPS.filter(o => o.alive).length;
        return vivos > 0 && board.querySelectorAll('[data-oid]').length >= vivos ? performance.now() : null;
      }, null, { polling: 50, timeout: 60_000 });
      const t1 = await h.jsonValue();
      return { s: seg(t1 - t0), vista3dAlEmpezar: await ev(() => skirmishtable.table3d.view3D), largas: largasEntre(await largas(), t0, t1) };
    });

    // 5. primera activación de la computadora (le damos la iniciativa); las ventanas de decisión del humano se rechazan solas
    await medir(res, 'ia', async () => {
      await ev(() => {
        window.__respuestas = [];
        const re = /^(No avisar|No activar|No usar|Pasar|Toca para continuar|Seguir|Aceptar|Tirar|Lanzar|Continuar|Listo|Resolver|Aplicar)/i;
        window.__responder = setInterval(() => {
          for (const b of document.querySelectorAll('button')) {
            if (b.closest('#inicio') || b.disabled || !b.getClientRects().length || !re.test(b.textContent.trim())) continue;
            window.__respuestas.push(b.textContent.trim().slice(0, 30)); b.click(); return;
          }
        }, 300);
      });
      let t0 = null;
      for (let i = 0; i < 30; i++) {   // iniciativa (para la computadora), cartas de misión y ardides, hasta la fase de tiroteo
        const paso = await ev(pasoActual);
        if (!paso) { t0 = await ev(() => performance.now()); break; }
        const r = await ev(avanzar, ['#mazomision .mz-seguir', '#inicio [data-v="ini1"]', '#inicio .pant-jugar', '#inicio .tel-principal']);
        await page.waitForTimeout(r.clic ? 400 : 500);
      }
      if (t0 == null) throw new Error('no se llegó a la fase de tiroteo');
      const empezo = await page.waitForFunction(() => skirmishtable.control.jugando ? performance.now() : null, null, { polling: 50, timeout: 20_000 })
        .then(h => h.jsonValue()).catch(() => null);
      if (empezo == null) {   // no le tocó sola: «Jugar su turno»
        await ev(() => { const b = document.getElementById('iajugar'); if (b) b.click(); });
      }
      const h = await page.waitForFunction(() => !skirmishtable.control.jugando ? performance.now() : null, null, { polling: 50, timeout: 120_000 });
      const t1 = await h.jsonValue();
      const respuestas = await ev(() => { clearInterval(window.__responder); return window.__respuestas; });
      const ini = empezo ?? t0;
      return { s: seg(t1 - ini), largas: largasEntre(await largas(), ini, t1), respuestas, erroresPagina: errores.length };
    });

    // 3. Mesa 3D con los modelos del mapa y las miniaturas
    await medir(res, 'mesa3d', async () => {
      const t0 = await ev(() => { const t = performance.now(); document.getElementById('view3d').click(); return t; });
      let tope = false, t1 = null;
      try {
        const h = await page.waitForFunction(() => {
          const btn = document.getElementById('loadtts');
          if (btn && btn.style.display !== 'none' && !window.__pidioSteam) {
            window.__pidioSteam = btn.textContent.trim(); btn.click();
          }
          const st = window.skirmishtable, m = st.rendimiento.modelos, ahora = performance.now();
          window.__avance = window.__avance || [];   // MB cargados cada 15 s: si se alcanza el tope, dice si iba lento o se atascó
          const ult = window.__avance[window.__avance.length - 1];
          if (!ult || ahora - ult.t > 15000) window.__avance.push({ t: ahora, mb: Math.round(m.loaded / 1e5) / 10 });
          const listo = st.table3d.three && st.table3d.view3D && m.total > 0 && (m.loaded >= m.total || m.failed > 0) && st.rendimiento.miniaturasPendientes() === 0;
          if (!listo) { window.__listoDesde = null; return null; }
          window.__listoDesde = window.__listoDesde || performance.now();
          return performance.now() - window.__listoDesde > 1000 ? window.__listoDesde : null;   // estable 1 s (miniaturas que llegan tarde)
        }, null, { polling: 100, timeout: TOPE_3D });
        t1 = await h.jsonValue();
      } catch (e) { tope = true; t1 = await ev(() => performance.now()); }
      const info = await ev(() => {
        const st = skirmishtable, m = st.rendimiento.modelos, r = st.table3d.three && st.table3d.three.renderer;
        return { mb: Math.round(m.total / 1e5) / 10, cargadoMb: Math.round(m.loaded / 1e5) / 10, fallidos: m.failed, miniaturasPendientes: st.rendimiento.miniaturasPendientes(),
          pidioSteam: window.__pidioSteam || null,
          avanceMb: (window.__avance || []).map(a => a.mb), gpu: r ? { geometrias: r.info.memory.geometries, texturas: r.info.memory.textures } : null };
      });
      return { s: seg(t1 - t0), topeAlcanzado: tope, ...info, largas: largasEntre(await largas(), t0, t1) };
    });

    // 4. dibujos por segundo: mesa quieta y girando la cámara (se cuentan las llamadas reales a renderer.render)
    await medir(res, 'fps', async () => {
      const ok = await ev(() => {
        const t = skirmishtable.table3d.three;
        if (!t || !skirmishtable.table3d.view3D) return false;
        if (!t.renderer.__cuenta) {
          const orig = t.renderer.render.bind(t.renderer);
          t.renderer.__cuenta = 0;
          t.renderer.render = (s, c) => { t.renderer.__cuenta++; return orig(s, c); };
        }
        return true;
      });
      if (!ok) throw new Error('la mesa 3D no está abierta');
      await page.waitForTimeout(1000);
      const ventana = girar => ev(async girar => {
        const t = skirmishtable.table3d.three, r = t.renderer, { camera, controls } = t;
        const n0 = r.__cuenta, t0 = performance.now(), cuadros = [];
        let antes = t0;
        await new Promise(fin => {
          const paso = ahora => {
            cuadros.push(ahora - antes); antes = ahora;
            if (girar) {   // una vuelta cada ~6 s alrededor del centro de la mesa, como un dedo arrastrando
              const off = camera.position.clone().sub(controls.target);
              off.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.016 * Math.max(1, cuadros[cuadros.length - 1] / 16.7));
              camera.position.copy(controls.target).add(off); controls.update();
            }
            if (ahora - t0 < 5000) requestAnimationFrame(paso); else fin();
          };
          requestAnimationFrame(paso);
        });
        const s = (performance.now() - t0) / 1000, orden = cuadros.slice(1).sort((a, b) => a - b);
        return { dibujosPorS: Math.round((r.__cuenta - n0) / s * 10) / 10, cuadrosPorS: Math.round(cuadros.length / s * 10) / 10,
          p95ms: orden.length ? Math.round(orden[Math.floor(orden.length * 0.95)]) : null };
      }, girar);
      const tq = await ev(() => performance.now());
      const quieto = await ventana(false);
      const tg = await ev(() => performance.now());
      const giro = await ventana(true);
      const tf = await ev(() => performance.now());
      const l = await largas();
      return { quieto: { ...quieto, largas: largasEntre(l, tq, tg) }, girando: { ...giro, largas: largasEntre(l, tg, tf) } };
    });

    // 6. memoria con la mesa 3D cargada
    await medir(res, 'memoria', async () => {
      const m = await ev(() => performance.memory ? { usado: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize } : null);
      if (!m) throw new Error('performance.memory no disponible');
      return { usadoMb: Math.round(m.usado / 1e6), totalMb: Math.round(m.total / 1e6) };
    });
    res.erroresPagina = [...new Set(errores)].slice(0, 10);
  } finally { await ctx.close().catch(() => {}); }
  return res;
}

/* ---------- informe ---------- */
const v = (x, f) => !x ? '—' : x.error ? `falló (${x.error.slice(0, 60)})` : f(x);
const lg = l => l ? `${l.n} · máx ${l.maxMs} ms` : '—';
function tabla(perfil, fria, cal) {
  const filas = [
    ['1. Arranque hasta «Jugar»', x => `${x.s} s`, 'arranque', `${METAS.arranque[perfil][0]} / ${METAS.arranque[perfil][1]}`],
    ['   primer pintado (FCP)', x => x.fcpS == null ? '—' : `${x.fcpS} s`, 'arranque', ''],
    ['   tareas largas en el arranque', x => lg(x.largas), 'arranque', METAS.tareaMax],
    ['2. «¡A jugar!» → mapa 2D con agentes', x => `${x.s} s`, 'mapa2d', METAS.mapa2d],
    ['   tareas largas', x => lg(x.largas), 'mapa2d', METAS.tareaMax],
    ['3. Mesa 3D con modelos', x => `${x.s} s${x.topeAlcanzado ? ' (tope)' : ''} · ${x.mb} MB${x.fallidos ? ` · ${x.fallidos} fallidos` : ''}`, 'mesa3d', METAS.mesa3d],
    ['   tareas largas al cargar la mesa', x => lg(x.largas), 'mesa3d', METAS.tareaMax],
    ['4. Dibujos/s con la mesa quieta', x => `${x.quieto.dibujosPorS}`, 'fps', METAS.fpsQuieto],
    ['   Dibujos/s girando la cámara', x => `${x.girando.dibujosPorS} (p95 ${x.girando.p95ms} ms)`, 'fps', METAS.fpsGiro[perfil]],
    ['5. Activación de la computadora', x => `${x.s} s`, 'ia', ''],
    ['   tareas largas durante la IA', x => lg(x.largas), 'ia', METAS.tareaMax],
    ['6. Memoria JS con la mesa 3D', x => `${x.usadoMb} MB`, 'memoria', METAS.memoria],
  ];
  const md = ['| Métrica | Caché fría | Caché caliente | Meta 2.0 |', '|---|---|---|---|'];
  const coma = s => s.replace(/(\d)\.(\d)/g, '$1,$2');   // decimales con coma, como en el resto de la documentación
  for (const [nombre, f, k, meta] of filas) md.push(`| ${nombre} | ${coma(v(fria && fria[k], f))} | ${coma(v(cal && cal[k], f))} | ${meta} |`);
  return md.join('\n');
}

async function main() {
  asegurarBuild();
  const srv = await levantarServidor();
  const fecha = new Date(), sello = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}-${String(fecha.getHours()).padStart(2, '0')}${String(fecha.getMinutes()).padStart(2, '0')}`;
  let commit = '';
  try { commit = execSync('git rev-parse --short HEAD', { cwd: RAIZ }).toString().trim(); } catch (e) { /* sin git */ }
  const salida = join(RAIZ, 'cache/rendimiento');
  mkdirSync(salida, { recursive: true });
  try {
    for (const perfil of Object.keys(PERFILES).filter(p => !SOLO || p === SOLO)) {
      console.log(`\n== ${perfil}: ${PERFILES[perfil].descripcion} ==`);
      const dir = mkdtempSync(join(tmpdir(), 'kt-rendimiento-'));   // perfil de navegador vacío: caché fría
      const software = args.includes('--software');
      let fria = null, cal = null;
      try {
        console.log(' caché fría');
        fria = await visita(dir, perfil, 'fria', software).catch(e => ({ error: e.message }));
        console.log(' caché caliente');
        cal = await visita(dir, perfil, 'caliente', software).catch(e => ({ error: e.message }));
      } finally { try { rmSync(dir, { recursive: true, force: true }); } catch (e) { /* Chromium aún suelta archivos */ } }
      const datos = { fecha: fecha.toISOString(), commit, perfil, descripcion: PERFILES[perfil].descripcion, gpu: (fria && fria.gpu) || (cal && cal.gpu),
        topeMesa3dS: TOPE_3D / 1000, fria, caliente: cal };
      const md = `# Rendimiento · ${perfil} · ${sello} (${commit})\n\n${PERFILES[perfil].descripcion}. GPU: ${datos.gpu || '?'}\n\n${tabla(perfil, fria, cal)}\n`;
      writeFileSync(join(salida, `${sello}-${perfil}.json`), JSON.stringify(datos, null, 2));
      writeFileSync(join(salida, `${sello}-${perfil}.md`), md);
      console.log('\n' + md);
    }
  } finally { pararServidor(srv); }
  console.log(`Resultados en ${salida}`);
}
main().catch(e => { console.error(e); process.exit(1); });
