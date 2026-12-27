// Touch on a phone: no se arrastra; se elige la ficha, se toca el destino y un segundo toque confirma el movimiento (3D y 2D),
// with real touch input (CDP touch events, which the browser turns into pointer events
// and touch events, exactly as on a phone, including pan/scroll handling).
import { test, expect, devices } from '@playwright/test';

const { defaultBrowserType, ...pixel } = devices['Pixel 7'];
test.use(pixel);

const kz = (page, fn, arg) => page.evaluate(fn, arg);
async function place(page, id, x, y) {
  await kz(page, ([id, x, y]) => {
    const op = skirmishtable.world.OPS.find(o => o.id === id); op.x = x; op.y = y;
    for (const o of skirmishtable.world.OPS) if (o.id !== id && Math.hypot(o.x - x, o.y - y) < 6) o.alive = false;
    skirmishtable.state.sel = op;   // seleccionado de antemano: elegirlo al arrastrar abre su ficha y encoge el tablero a mitad del gesto
    skirmishtable.renderAll();
  }, [id, x, y]);
  await page.waitForTimeout(300);
}
// a one-finger drag from a to b (client pixels), in steps, like a real finger
async function fingerDrag(page, a, b) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
  await touch('touchStart', a);
  for (let i = 1; i <= 12; i++) await touch('touchMove', { x: a.x + (b.x - a.x) * i / 12, y: a.y + (b.y - a.y) * i / 12 });
  const during = await kz(page, () => {
    const d = skirmishtable.state.drag;
    return d ? { active: d.active, total: d.total } : null;
  });
  await touch('touchEnd');
  return during;
}
// un toque (sin mover el dedo)
async function tap(page, p) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(150);
}
const opAt = (page, id) => kz(page, id => { const o = skirmishtable.world.OPS.find(o => o.id === id); return [+o.x.toFixed(1), +o.y.toFixed(1)]; }, id);

// the operative landed where the finger let go (or the nearest spot its base fits)
async function expectNear(page, id, x, y) {
  const [ox, oy] = await opAt(page, id);
  expect(Math.hypot(ox - x, oy - y)).toBeLessThan(1);
}

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?deploy=zones');   // drop-zone deployment: the tests expect open table, not the random demo scatter
  // en el teléfono la partida abre en el mapa 2D: estas pruebas usan la mesa 3D
  await page.waitForFunction(() => window.skirmishtable && skirmishtable.world.MAP);
  await page.evaluate(() => { if (!skirmishtable.table3d.view3D) skirmishtable.table3d.setView(true); });
  await page.waitForFunction(() => skirmishtable.table3d.three);
});
test.afterEach(() => expect(errors).toEqual([]));

test('con el dedo no se arrastra: se toca el destino y se confirma con un segundo toque (3D)', async ({ page }) => {
  await place(page, 'A2', 10, 12);
  await page.locator('#board3d canvas').scrollIntoViewIfNeeded();
  const a = await kz(page, () => skirmishtable.table3d.boardToScreen(10, 12, 0.7));
  await fingerDrag(page, a, { x: a.x + 60, y: a.y });   // un arrastre sobre la ficha no la mueve
  expect(await opAt(page, 'A2')).toEqual([10, 12]);
  await place(page, 'A2', 10, 12);
  const b = await kz(page, () => skirmishtable.table3d.boardToScreen(14, 12, 0));
  await tap(page, b);   // vista previa de la ruta
  expect(await kz(page, () => { const d = skirmishtable.state.drag; return d && d.toque && d.valid; })).toBe(true);
  expect(await opAt(page, 'A2')).toEqual([10, 12]);
  await tap(page, await kz(page, () => skirmishtable.table3d.boardToScreen(14, 12, 0)));   // confirma (el diseño pudo moverse con el aviso)
  await expectNear(page, 'A2', 14, 12);
});

test('un toque algo fuera de la ficha la elige', async ({ page }) => {
  await place(page, 'A2', 10, 12);
  await kz(page, () => { skirmishtable.state.sel = null; skirmishtable.renderAll(); });
  await page.locator('#board3d canvas').scrollIntoViewIfNeeded();
  const a = await kz(page, () => skirmishtable.table3d.boardToScreen(10, 12, 0.35));
  await tap(page, { x: a.x + 14, y: a.y + 10 });
  expect(await kz(page, () => skirmishtable.state.sel && skirmishtable.state.sel.id)).toBe('A2');
});

test('a finger on empty table orbits instead of moving anything', async ({ page }) => {
  await place(page, 'A2', 10, 12);
  await page.locator('#board3d canvas').scrollIntoViewIfNeeded();
  const cam0 = await kz(page, () => skirmishtable.table3d.three.camera.position.toArray());
  const a = await kz(page, () => skirmishtable.table3d.boardToScreen(20, 16, 0));
  await fingerDrag(page, a, { x: a.x + 80, y: a.y });
  const cam1 = await kz(page, () => skirmishtable.table3d.three.camera.position.toArray());
  expect(cam1).not.toEqual(cam0);
  expect(await opAt(page, 'A2')).toEqual([10, 12]);
});

test('con el dedo se toca el destino y se confirma con un segundo toque (mapa 2D)', async ({ page }) => {
  await vista2d(page);
  await place(page, 'A2', 10, 12);
  await page.locator('#board').scrollIntoViewIfNeeded();
  const pt = (x, y) => kz(page, ([x, y]) => {
    const p = new DOMPoint(x * 32, y * 32).matrixTransform(document.getElementById('raiz').getScreenCTM());   // en vertical el mapa gira
    return { x: p.x, y: p.y };
  }, [x, y]);
  const dest = await pt(14, 12);
  await tap(page, dest);
  expect(await kz(page, () => { const d = skirmishtable.state.drag; return d && d.toque && d.valid; })).toBe(true);
  await tap(page, dest);
  await expectNear(page, 'A2', 14, 12);
});

// Teléfono de pie: «Descargar de Steam» (la única forma de tener los modelos en el sitio público) está dentro
// del menú ☰, que lleva un punto mientras falte; la nota sale como aviso y la página nunca se desplaza de lado.
test('Load from Steam is on screen on a phone', async ({ page }) => {
  await expect(page.locator('#menubtn')).toHaveClass(/pendiente/);
  await page.locator('#menubtn').tap();
  const btn = page.locator('#menupanel [data-orig=loadtts]');
  await expect(btn).toBeVisible();
  const box = await btn.boundingBox(), w = page.viewportSize().width;   // the screen, not innerWidth (an overflowing page widens that)
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(w);
  await expect(page.locator('.aviso[data-clave=nota3d]')).toBeVisible();
  expect(await kz(page, () => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
});

/* ---------- teléfono acostado (src/ui/apaisado.js) y fichas derechas con el mapa girado ---------- */
// vuelve a cargar la página con la opción de orientación ('' = la de fábrica) y el tamaño dado
async function conOrientacion(page, w, h, orientacion) {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript(o => {
    const base = { despliegue: 'azar', activaciones: 'libres' };
    if (o) base.orientacion = o;
    localStorage.setItem('skirmishtable.options', JSON.stringify(base));
  }, orientacion);
  await page.reload();
  await page.waitForFunction(() => window.skirmishtable && skirmishtable.world.MAP && skirmishtable.table3d.three);
}
// en el teléfono (acostado y de pie) las vistas están dentro del menú ☰ (src/ui/menuunico.js)
async function vista2d(page) {
  await page.locator('#menubtn').tap();
  await page.locator('#menupanel [data-orig=view2d]').tap();
  await page.locator('#menubtn').tap();
  await expect(page.locator('#menupanel')).toBeHidden();
}
const seleccionaUno = page => kz(page, () => {
  skirmishtable.state.sel = skirmishtable.world.OPS.find(o => o.alive);
  skirmishtable.renderAll();
});

test('por defecto el teléfono acostado usa el diseño acostado; con Orientación = Vertical, no', async ({ page }) => {
  await conOrientacion(page, 844, 390, '');
  expect(await kz(page, () => document.body.classList.contains('apaisado'))).toBe(true);
  expect(await kz(page, () => JSON.parse(localStorage.getItem('skirmishtable.options')).orientacion)).toBeUndefined();
  await conOrientacion(page, 844, 390, 'vertical');
  expect(await kz(page, () => document.body.classList.contains('apaisado'))).toBe(false);
  // la zona del pulgar sigue debajo del tablero
  const tab = await page.locator('.hojatabs').boundingBox(), stage = await page.locator('.stage').boundingBox();
  expect(tab.y).toBeGreaterThanOrEqual(stage.y + stage.height - 1);
});

test('fuera del modo horizontal (teléfono de pie) los colores siguen como siempre y arriba hay una sola franja con el ☰', async ({ page }) => {
  await conOrientacion(page, 390, 844, '');
  await vista2d(page);
  await kz(page, () => skirmishtable.renderAll());
  expect(await kz(page, () => document.querySelectorAll('#board [data-bando], #board [data-orden]').length)).toBe(0);
  expect(await kz(page, () => skirmishtable.world.OPS.length && getComputedStyle(document.documentElement).getPropertyValue('--eq0').trim())).toBe('#e0672f');
  await expect(page.locator('#menubtn')).toBeVisible();
  for (const sel of ['.hojatabs', '.topbar']) await expect(page.locator(sel)).toBeHidden();
  // la fila de iniciativa cabe entera, sin desplazarse
  expect(await kz(page, () => { const t = document.getElementById('hudtop'); return t.scrollWidth <= t.clientWidth + 1; })).toBe(true);
});

test('con Orientación = Horizontal el tablero ocupa toda la pantalla y los botones flotan en las esquinas', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  expect(await kz(page, () => document.body.classList.contains('apaisado'))).toBe(true);
  await vista2d(page);
  await seleccionaUno(page);
  await page.waitForTimeout(300);
  const stage = await page.locator('.stage').boundingBox();
  expect(stage.width * stage.height / (844 * 390)).toBeGreaterThan(0.9);
  expect(await kz(page, () => document.getElementById('raiz').getAttribute('transform'))).toBeFalsy();   // el mapa 2D no gira
  // abanico de acciones: círculos de al menos 44 px, abajo a la derecha y a la vista
  const acciones = page.locator('.acciones .accion');
  expect(await acciones.count()).toBeGreaterThan(3);
  for (const b of await acciones.all()) {
    const box = await b.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(43.5); expect(box.height).toBeGreaterThanOrEqual(43.5);
    expect(box.x).toBeGreaterThan(844 / 2); expect(box.x + box.width).toBeLessThanOrEqual(844);
    expect(box.y).toBeGreaterThan(390 / 4); expect(box.y + box.height).toBeLessThanOrEqual(390);
    expect(await b.getAttribute('data-corto')).toBeTruthy();   // glifo y una palabra
  }
  // los controles de abajo a la izquierda ya no están a la vista: pestañas, vistas, deshacer, opciones y dados van en el menú ☰
  for (const sel of ['.hojatabs', '.topbar', '#undoflot', '#optionsbtn', '#view2d', '.diceicon']) await expect(page.locator(sel).first()).toBeHidden();
  const cuadroIzq = await kz(page, () => [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && r.x < 120 && r.y > 390 / 2; }).map(b => b.id || b.className));
  expect(cuadroIzq.filter(x => x !== 'dadoflot')).toEqual([]);   // abajo a la izquierda solo el botón único de dados
  // el menú ☰: arriba a la derecha, de 44 px o más, con todo adentro
  const mb = await page.locator('#menubtn').boundingBox();
  expect(mb.width).toBeGreaterThanOrEqual(43.5); expect(mb.x + mb.width).toBeGreaterThan(844 - 80); expect(mb.y).toBeLessThan(40);
  await page.locator('#menubtn').tap();
  const panel = page.locator('#menupanel');
  await expect(panel).toBeVisible();
  const pb = await panel.boundingBox();
  expect(pb.x + pb.width).toBeLessThanOrEqual(844); expect(pb.y + pb.height).toBeLessThanOrEqual(390);
  for (const sel of ['[data-tab=agente]', '[data-tab=registro]', '[data-tab=mision]', '[data-tab=mas]', '[data-orig=view3d]', '[data-orig=view2d]', '[data-zoom="1"]', '[data-orig=undo]', '[data-orig=optionsbtn]', '[data-dado="1"]']) {
    const e = page.locator('#menupanel ' + sel);
    await e.scrollIntoViewIfNeeded();
    const box = await e.boundingBox();
    expect(box, sel).toBeTruthy();
    expect(box.height).toBeGreaterThanOrEqual(43.5);
  }
  // una pestaña abre la hoja y cierra el menú; la hoja cabe y un toque fuera la cierra
  await page.locator('#menupanel [data-tab=registro]').tap();
  await expect(panel).toBeHidden();
  await expect(page.locator('.main.hoja-abierta')).toHaveCount(1);
  const hoja = await page.locator('#sidepanel').boundingBox();
  expect(hoja.y).toBeGreaterThanOrEqual(0);
  expect(hoja.y + hoja.height).toBeLessThanOrEqual(390);
  expect(hoja.x + hoja.width).toBeLessThanOrEqual(844);
  await page.touchscreen.tap(60, 120);
  await expect(page.locator('.main.hoja-abierta')).toHaveCount(0);
});

test('el menú ☰ cambia de vista y de dados, y un toque fuera lo cierra', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await page.locator('#menubtn').tap();
  await page.locator('#menupanel [data-orig=view2d]').tap();
  await expect(page.locator('#menupanel [data-orig=view2d]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#board')).toBeVisible();
  await page.locator('#menupanel [data-orig=view3d]').tap();
  await expect(page.locator('#menupanel [data-orig=view3d]')).toHaveAttribute('aria-pressed', 'true');
  // los dados salen de la misma entrada
  await page.locator('#menupanel [data-dado="1"]').tap();
  await expect(page.locator('#menupanel')).toBeHidden();
  await expect(page.locator('#dicedock0 .dicemat')).toBeVisible();
  // tocar fuera cierra el menú
  await page.locator('#menubtn').tap();
  await expect(page.locator('#menupanel')).toBeVisible();
  await page.touchscreen.tap(300, 200);
  await expect(page.locator('#menupanel')).toBeHidden();
});

test('el botón de Orden es propio: naranja = trabarse, azul = ocultarse, también en el mapa', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  await kz(page, () => {
    const O = skirmishtable.world.OPS.filter(o => o.team === 0 && o.alive);
    O[0].order = 'engage'; O[1].order = 'conceal'; O[0].used = []; O[0].ready = true;
    skirmishtable.state.sel = O[0]; skirmishtable.renderAll();
  });
  const orden = page.locator('.acciones .accion.orden');
  await expect(orden).toBeVisible();
  expect(await orden.getAttribute('data-corto')).toBe('Trabarse');
  expect(await orden.evaluate(e => getComputedStyle(e).borderTopColor)).toBe('rgb(255, 217, 166)');
  // en el mapa 2D: aro interior y chapa en el color de la orden
  expect(await kz(page, () => [...document.querySelectorAll('#board [data-orden=engage]')].length)).toBeGreaterThan(0);
  expect(await kz(page, () => document.querySelector('#board [data-chip-orden=conceal]').getAttribute('fill'))).toBe('#2f7fe0');
  expect(await kz(page, () => document.querySelector('#board [data-chip-orden=engage]').getAttribute('fill'))).toBe('#f5922a');
  // tocarlo la cambia a ocultarse (azul)
  await orden.tap();
  expect(await kz(page, () => skirmishtable.state.sel.order)).toBe('conceal');
  await expect(page.locator('.acciones .accion.orden')).toHaveAttribute('data-corto', 'Ocultarse');
  expect(await page.locator('.acciones .accion.orden').evaluate(e => getComputedStyle(e).borderTopColor)).toBe('rgb(185, 214, 255)');
  // un agente sin acciones activables no tiene botón Habilidad (y la Orden nunca va en su panel)
  await expect(page.locator('.acciones [data-habilidades]')).toHaveCount(0);
  await expect(page.locator('#habpanel .orden, #habpanel [data-press=ordbtn]')).toHaveCount(0);
});

test('verde = aliado y rojo = enemigo, con forma distinta', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  const c = await kz(page, () => {
    const O = skirmishtable.world.OPS, a = O.find(o => o.alive && o.team === 0), e = O.find(o => o.alive && o.team === 1);
    skirmishtable.renderAll();
    const q = id => document.querySelector('#board g[data-oid="' + id + '"] [data-bando]');
    const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    return { ali: q(a.id).dataset.bando, ene: q(e.id).dataset.bando, aliFill: q(a.id).getAttribute('fill'), eneFill: q(e.id).getAttribute('fill'),
      aliTag: q(a.id).tagName, eneTag: q(e.id).tagName, eq0: v('--eq0'), eq1: v('--eq1') };
  });
  expect(c.ali).toBe('aliado'); expect(c.ene).toBe('enemigo');
  expect(c.aliFill).toBe('#4fd46f'); expect(c.eneFill).toBe('#cf3a33');
  expect(c.aliTag).toBe('circle'); expect(c.eneTag).toBe('polygon');   // la forma distingue sin depender del color
  expect(c.eq0).toBe('#4fd46f'); expect(c.eq1).toBe('#cf3a33');
  // con Activaciones: libres no hay turno y el aliado no cambia
  await kz(page, () => {
    const o = skirmishtable.world.OPS.find(o => o.alive && o.team === 1); o.used = ['reposition']; o.ap = Math.max(0, o.ap - 1);
    skirmishtable.renderAll();
  });
  expect(await kz(page, () => getComputedStyle(document.documentElement).getPropertyValue('--eq0').trim())).toBe('#4fd46f');
});

test('el HUD horizontal no estorba a los toques y se desvanece al arrastrar', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  await seleccionaUno(page);
  // fondos sin captura de toques; solo los botones los reciben
  const pe = sel => kz(page, sel => getComputedStyle(document.querySelector(sel)).pointerEvents, sel);
  expect(await pe('.filapista')).toBe('none');
  expect(await pe('.menuhud')).toBe('none');
  expect(await pe('#menubtn')).toBe('auto');
  expect(await pe('.acciones .accion')).toBe('auto');
  // al tocar el mapa el HUD se desvanece y no recibe toques
  await kz(page, () => document.querySelector('.stage').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  expect(await kz(page, () => document.body.classList.contains('hud-quieto'))).toBe(true);
  expect(await pe('.acciones .accion')).toBe('none');
  await kz(page, () => window.dispatchEvent(new PointerEvent('pointerup')));
  await expect.poll(() => kz(page, () => document.body.classList.contains('hud-quieto'))).toBe(false);
});

test('Horizontal con el teléfono de pie avisa y no cambia el diseño', async ({ page }) => {
  await conOrientacion(page, 390, 844, 'horizontal');
  expect(await kz(page, () => document.body.classList.contains('apaisado'))).toBe(false);
  await expect(page.locator('.aviso.explica')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });   // lo giras: el diseño apaisado se activa solo
  await expect.poll(() => kz(page, () => document.body.classList.contains('apaisado'))).toBe(true);
});

test('con el mapa 2D girado, los iconos de las fichas se ven derechos', async ({ page }) => {
  await conOrientacion(page, 390, 844, '');
  await vista2d(page);
  await kz(page, () => { for (const o of skirmishtable.world.OPS) o.order = 'conceal'; skirmishtable.renderAll(); });
  expect(await kz(page, () => document.getElementById('raiz').getAttribute('transform'))).toContain('rotate(-90)');
  // el icono de orden «ocultarse» (una cúpula) no debe quedar girado: su matriz en pantalla es la identidad
  const m = await kz(page, () => {
    const p = [...document.querySelectorAll('#board g[data-oid] path')].find(e => /a 4\.2 4\.2/.test(e.getAttribute('d')));
    const c = p.getScreenCTM(); return { a: c.a, b: c.b };
  });
  expect(m.a).toBeGreaterThan(0.1);
  expect(Math.abs(m.b)).toBeLessThan(0.01);
});

test('Habilidad solo muestra lo activable y el arma se cambia con su propio botón', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  await seleccionaUno(page);
  // un agente simple: sin botón Habilidad
  await expect(page.locator('.acciones [data-habilidades]')).toHaveCount(0);
  // con una acción única prestada sale el botón y el panel solo lista acciones (nunca armas ni pasivas)
  await kz(page, () => { const o = skirmishtable.state.sel; o.unicasPrestadas = ['ritual']; o.ap = o.apl; o.ready = true; skirmishtable.renderAll(); });
  const abrir = page.locator('.acciones [data-habilidades]');
  await expect(abrir).toBeVisible();
  await abrir.tap();
  const panel = page.locator('#habpanel');
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box.x).toBeGreaterThan(844 / 3);
  expect(box.width).toBeLessThanOrEqual(844 * 0.42 + 1);
  expect(box.x + box.width).toBeLessThanOrEqual(844); expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(390);
  expect(await page.locator('#habpanel [data-k^="w:"], #habpanel [data-sec=armas]').count()).toBe(0);
  const cards = page.locator('#habpanel .hb-card');
  expect(await cards.count()).toBeGreaterThan(0);
  for (const c of await cards.all()) expect((await c.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await page.touchscreen.tap(60, 200);   // un toque fuera lo cierra
  await expect(panel).toBeHidden();
  // el arma: botón propio solo con más de un arma
  const armas = await kz(page, () => { const o = skirmishtable.state.sel; o.unicasPrestadas = []; skirmishtable.renderAll(); return o.weapons.slice(); });
  if (armas.length > 1) {
    await page.locator('.acciones [data-sub=arma]').tap();
    await page.locator(`.acciones [data-arma="${armas[1]}"]`).tap();
    expect(await kz(page, () => skirmishtable.state.sel.weapon)).toBe(armas[1]);
  } else await expect(page.locator('.acciones [data-sub=arma]')).toHaveCount(0);
});

test('oculto: sin Apuntar, Disparar, Combatir ni Cargar; Mover despliega solo Mover y Correr', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  await kz(page, () => {
    const O = skirmishtable.world.OPS, a = O.find(o => o.team === 0 && o.alive), b = O.find(o => o.team === 1 && o.alive);
    a.order = 'conceal'; a.ready = true; a.ap = a.apl; a.used = []; b.x = a.x + 6; b.y = a.y;
    skirmishtable.state.sel = a; skirmishtable.state.target = b; skirmishtable.renderAll();
  });
  for (const id of ['tgtbtn', 'shootbtn', 'fightbtn', 'mv-charge']) await expect(page.locator(`.acciones [data-press="${id}"]`)).toHaveCount(0);
  await page.locator('.acciones [data-sub=mover]').tap();
  await expect(page.locator('.acciones .accion:not(.volver):not(.fin)')).toHaveCount(2);
  await expect(page.locator('.acciones [data-press=mv-reposition]')).toBeVisible();
  await expect(page.locator('.acciones [data-press=mv-dash]')).toBeVisible();
  await page.locator('.acciones .volver').tap();
  await expect(page.locator('.acciones [data-sub=mover]')).toBeVisible();
});

test('la disposición sigue el diseño: mapa a pantalla completa, abanico abajo a la derecha con Fin, sin texto fijo y un solo botón de dados', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  await seleccionaUno(page);
  await page.waitForTimeout(300);
  const mapa = await page.locator('#board').boundingBox();
  expect(mapa.y).toBeLessThanOrEqual(1); expect(mapa.y + mapa.height).toBeGreaterThanOrEqual(389);   // sin banda arriba ni abajo
  const fondo = await kz(page, () => getComputedStyle(document.querySelector('.acciones')).backgroundColor);
  expect(fondo).toBe('rgba(0, 0, 0, 0)');
  const fin = await page.locator('.acciones .accion.fin').boundingBox();
  expect(fin.x).toBeGreaterThan(844 - 90); expect(fin.y).toBeGreaterThan(390 - 90);
  const principal = await page.locator('.acciones .accion.principal').boundingBox();
  expect(principal.width).toBeGreaterThan(fin.width); expect(principal.x).toBeGreaterThan(844 / 2); expect(principal.y).toBeGreaterThan(390 / 2);
  // ninguna tira de texto fija: ni la ayuda ni la nota de la vista 3D
  for (const sel of ['#hint', '.viewbar']) expect(await page.locator(sel).first().isVisible()).toBe(false);
  // un solo botón de dados
  await expect(page.locator('#dadoflot')).toBeVisible();
  await expect(page.locator('.diceicon:visible')).toHaveCount(0);
  await page.locator('#dadoflot').tap();
  await expect(page.locator('.dicemat:visible')).toHaveCount(1);
});

test('al elegir blanco sale la vista previa del duelo y se puede cancelar', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  await kz(page, () => {
    const O = skirmishtable.world.OPS;
    const a = O.find(o => o.team === 0 && o.alive), b = O.find(o => o.team === 1 && o.alive);
    b.x = a.x + 6; b.y = a.y;   // a la vista y a tiro
    skirmishtable.state.sel = a; skirmishtable.state.target = b;
    skirmishtable.renderAll();
  });
  const duelo = page.locator('#duelo');
  await expect(duelo).toBeVisible();
  const atq = await page.locator('#duelo .du-card.atq').boundingBox(), def = await page.locator('#duelo .du-card.def').boundingBox();
  expect(atq.x).toBeLessThan(844 / 3); expect(def.x + def.width).toBeGreaterThan(844 * 2 / 3);
  expect(atq.y).toBeLessThan(60); expect(def.y).toBeLessThan(60);
  const etq = await page.locator('#duelo .du-etq').innerText();
  expect(etq).toMatch(/Impactar|Sin|visible|válido/i);
  for (const sel of ['#dux', '#duok']) {
    const b = page.locator(sel);
    if (await b.count()) { const box = await b.boundingBox(); expect(box.height).toBeGreaterThanOrEqual(43.5); }
  }
  await page.locator('#dux').tap();
  expect(await kz(page, () => skirmishtable.state.target)).toBeNull();
  await expect(duelo).toBeHidden();
});


test('al perder el foco se sueltan los gestos, el mapa ocupa toda la pantalla y las etiquetas de tiro van en español', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await vista2d(page);
  await seleccionaUno(page);
  // el mapa 2D no reserva espacio para el HUD: los botones flotan encima
  const mapa = await page.locator('#board').boundingBox();
  expect(mapa.y).toBeLessThanOrEqual(1); expect(mapa.y + mapa.height).toBeGreaterThanOrEqual(389);
  // perder el foco con el HUD desvanecido: vuelve solo
  await kz(page, () => document.querySelector('.stage').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  expect(await kz(page, () => document.body.classList.contains('hud-quieto'))).toBe(true);
  await kz(page, () => window.dispatchEvent(new Event('blur')));
  expect(await kz(page, () => document.body.classList.contains('hud-quieto'))).toBe(false);
  // etiquetas de tiro en español sobre el mapa
  await kz(page, () => skirmishtable.renderAll());
  const etiquetas = await kz(page, () => [...document.querySelectorAll('#board text[data-shot]')].map(t => t.textContent));
  for (const e of etiquetas) expect(e).not.toMatch(/CLEAR|COVER|OBSCURED|CONCEALED|ENGAGED|NO LOS/);
});

/* ---------- despliegue en la mesa 3D con el dedo ---------- */
for (const [nombre, w, h, orient] of [['horizontal', 844, 390, 'horizontal'], ['vertical', 390, 844, '']]) {
  test(`el despliegue se hace tocando la mesa 3D (teléfono ${nombre})`, async ({ page }) => {
    await conOrientacion(page, w, h, orient);
    // como al empezar por turnos: todos los agentes fuera de la mesa
    await kz(page, () => {
      for (const o of skirmishtable.world.OPS) { o.alive = false; o.deployed = false; }
      skirmishtable.table3d.setView(true);
      skirmishtable.renderAll();
    });
    await page.waitForTimeout(400);
    const antes = await kz(page, () => skirmishtable.world.OPS.filter(o => o.team === 0 && o.deployed === false).length);
    expect(antes).toBeGreaterThan(0);
    // un punto de la zona de descenso del primer bando que se vea en pantalla (en vertical la cámara recorta los lados)
    const p = await kz(page, () => {
      const dz = skirmishtable.world.DROPZONES.find(d => d.team === 0), vw = innerWidth, vh = innerHeight;
      for (let f = 0.5; f <= 1; f += 0.05) for (const g of [0.5, 0.3, 0.7]) {
        const q = skirmishtable.table3d.boardToScreen(dz.x + dz.w * (f > 0.5 ? f : 0.5), dz.y + dz.h * g, 0);
        if (q.x > 30 && q.x < vw - 30 && q.y > 100 && q.y < vh * 0.55) return q;
      }
      return skirmishtable.table3d.boardToScreen(dz.x + dz.w / 2, dz.y + dz.h / 2, 0);
    });
    await page.touchscreen.tap(p.x, p.y);
    await expect.poll(() => kz(page, () => skirmishtable.world.OPS.filter(o => o.team === 0 && o.deployed === false).length)).toBe(antes - 1);
  });
}

test('la lista de despliegue en horizontal es compacta y se pliega con su asa', async ({ page }) => {
  await conOrientacion(page, 844, 390, 'horizontal');
  await kz(page, () => {
    for (const o of skirmishtable.world.OPS) { o.alive = false; o.deployed = false; }
    skirmishtable.renderAll();
  });
  const lista = page.locator('.acciones.especial');
  await expect(lista).toBeVisible();
  const box = await lista.boundingBox();
  expect(box.width).toBeLessThanOrEqual(150);
  expect(box.x + box.width).toBeLessThanOrEqual(844);
  expect(await page.locator('.acciones.especial .acc-txt small').first().isVisible()).toBe(false);
  // convive con el menú ☰ de arriba a la derecha: la lista no lo tapa
  const menu = await page.locator('.menubtn').boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(menu.y + menu.height);
  await page.locator('#plegardesp').tap();
  await expect(page.locator('#plegardesp')).toHaveAttribute('aria-expanded', 'false');
  expect(await kz(page, () => JSON.parse(localStorage.getItem('skirmishtable.hudplegado')).desp)).toBe(true);
  await expect(lista).toBeHidden();
  await page.locator('#plegardesp').tap();
  await expect(lista).toBeVisible();
});

/* ---------- PWA ---------- */
test('la app es instalable: manifiesto, iconos y service worker del shell (sin tocar otros orígenes)', async ({ page }) => {
  const m = await kz(page, () => fetch('manifest.webmanifest').then(r => r.json()));
  expect(m.display).toBe('fullscreen');
  expect(m.display_override).toContain('standalone');
  expect(m.orientation).toBe('any');
  expect(m.lang).toBe('es');
  for (const i of m.icons) expect((await page.request.get(new URL(i.src, page.url()).href)).ok()).toBe(true);
  expect(await kz(page, () => document.querySelector('meta[name=viewport]').content)).toContain('viewport-fit=cover');
  expect(await kz(page, () => document.querySelector('meta[name=apple-mobile-web-app-capable]').content)).toBe('yes');
  // el service worker se registra (en producción) y solo cachea el shell: ningún recurso de otro origen
  await expect.poll(() => kz(page, () => navigator.serviceWorker.getRegistration().then(r => !!r))).toBe(true);
  await kz(page, () => navigator.serviceWorker.ready);
  const claves = await kz(page, async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(r.url); return out; });
  expect(claves.length).toBeGreaterThan(0);
  for (const u of claves) expect(new URL(u).origin).toBe(new URL(page.url()).origin);
  // Opciones: el botón de pantalla completa existe y no hay avisos sueltos en inglés
  await page.locator('#menubtn').tap();   // de pie, Opciones está dentro del menú ☰
  await page.locator('#menupanel [data-orig=optionsbtn]').tap();
  await expect(page.locator('#pantallacompleta')).toBeVisible();
  await expect(page.locator('#pantallacompleta')).toHaveText('Pantalla completa');
});
