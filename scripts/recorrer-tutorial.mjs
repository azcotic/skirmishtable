// Recorre las lecciones de «Aprender» como lo haría un jugador: toca donde está el aro y espera al paso siguiente. Falla si alguna se traba.
//   npx vite preview --port 4197   y luego   node scripts/recorrer-tutorial.mjs [--ancho 412] [--alto 785] [--leccion paso] [--fotos carpeta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const W = +arg('ancho', 412), H = +arg('alto', 785), solo = arg('leccion', null), fotos = arg('fotos', null), url = arg('url', 'http://localhost:4197/');
if (fotos) fs.mkdirSync(fotos, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: W < 1000, serviceWorkers: 'block' })).newPage();
let mal = 0;
p.on('pageerror', e => { mal++; console.log('ERROR', e.message, (e.stack || '').split('\n')[1]); });
const foto = n => fotos && p.screenshot({ path: `${fotos}/${W}-${n}.png` });
await p.goto(url, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('[data-a="ensename"]'); await p.waitForTimeout(700); await foto('0-pregunta');
await p.locator('[data-a="ya-se"]').tap(); await p.waitForTimeout(300); await foto('0-portada');
await p.locator('[data-a="aprender"]').tap(); await p.waitForTimeout(300); await foto('0-lecciones');
const ids = await p.$$eval('[data-a^="leccion:"]', l => l.map(e => e.dataset.a.slice(8)));
const estado = () => p.evaluate(() => {
  const t = document.getElementById('tutorial');
  if (!t) return null;
  const a = t.querySelector('.tu-aro'), r = a.getBoundingClientRect(), c = t.querySelector('.tu-caja').getBoundingClientRect();
  return { fin: t.classList.contains('fin'), paso: [...t.querySelectorAll('.tu-puntos i')].findIndex(i => i.className === 'ahora'), txt: t.querySelector('.tu-txt').textContent, aro: a.hidden ? (t.dataset.toca ? t.dataset.toca.split(',').map(Number) : null) : [r.x + r.width / 2, r.y + r.height / 2, r.width, r.height].map(Math.round),
    tapa: !a.hidden && c.bottom > r.top + 4 && c.top < r.bottom - 4 && c.right > r.left && c.left < r.right, fuera: !a.hidden && (r.left < -14 || r.top < -14 || r.right > innerWidth + 14 || r.bottom > innerHeight + 14) };
});
for (const id of ids.filter(i => (!solo && i !== 'batalla') || i === solo)) {
  await p.locator(`[data-a="leccion:${id}"]`).tap(); await p.waitForFunction(() => !document.getElementById('montando') && document.querySelector('#tutorial'), null, { timeout: 60000 }).catch(() => {});
  let otra = false, antes = -1, desde = Date.now();
  for (;;) {
    await p.waitForTimeout(150);
    const e = await estado();
    if (!e) { mal++; console.log(id, 'se cerró sola'); break; }
    if (e.fin) { await p.waitForTimeout(400); await foto(`${id}-fin`); console.log(id, 'superada'); break; }
    if (e.paso !== antes && e.aro) {
      await p.waitForTimeout(350); const f = await estado(); if (!f || !f.aro || f.paso !== e.paso) continue;
      antes = f.paso; desde = Date.now(); otra = false; await foto(`${id}-${f.paso + 1}`);
      console.log(' ', id, f.paso + 1, f.txt, f.aro.join(','), f.tapa ? '¡EL MENSAJE TAPA!' : '', f.fuera ? '¡FUERA DE PANTALLA!' : ''); if (f.tapa || f.fuera) mal++;
      if (!f.paso) { const [ax, ay, aw = 60, ah = 60] = f.aro, y = Math.abs(H * .4 - ay) > ah ? H * .4 : H * .75; const px = Math.abs(W * .45 - ax) > aw ? W * .45 : W * .9; if (!await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.tu-toca'), [px, y])) await p.touchscreen.tap(px, y); }     // un toque donde no va: no debe pasar nada
      await p.touchscreen.tap(f.aro[0], f.aro[1]);
      if (process.argv.includes('--doble')) await p.touchscreen.tap(f.aro[0], f.aro[1]);      // un doble toque no debe estropear nada
    } else if (e.aro && e.paso === antes && !otra && Date.now() - desde > 5000) { otra = true; console.log('  ', id, e.paso + 1, 'segundo toque'); await p.touchscreen.tap(e.aro[0], e.aro[1]);      // como haría cualquiera
    } else if (Date.now() - desde > 15000) { mal++; console.log(id, 'SE TRABÓ en el paso', e.paso + 1, JSON.stringify(e)); await foto(`${id}-trabada`); break; }
  }
  await p.locator('#tutorial [data-tu="menu"], #tutorial [data-tu="salir"]').first().evaluate(e => e.click()); await p.waitForTimeout(500);
}
await foto('9-lecciones'); await b.close();
console.log(mal ? `Con ${mal} problemas` : 'Todo bien'); process.exit(mal ? 1 : 0);
