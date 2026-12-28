// End-to-end smoke tests: the built page loads, and the core interactions work with a
// real mouse — on the 3D table (the default) and the 2D map: dragging into a nook,
// climbing, targeting, switching maps and rulesets, undo.
import { test, expect } from '@playwright/test';
import { T, pulg } from '../../src/i18n/es.js';

const kz = (page, fn, arg) => page.evaluate(fn, arg);
// board inches -> screen pixels (recomputed each time: the side panel can scroll the page)
const toScreen = (page, x, y) => page.evaluate(([x, y]) => {
  const p = new DOMPoint(x * 32, y * 32).matrixTransform(document.getElementById('raiz').getScreenCTM());   // con el giro y el zoom del mapa
  return { x: p.x, y: p.y };
}, [x, y]);
async function place(page, id, x, y) {
  await kz(page, ([id, x, y]) => {
    const op = skirmishtable.world.OPS.find(o => o.id === id); op.x = x; op.y = y;
    for (const o of skirmishtable.world.OPS) if (o.id !== id && Math.hypot(o.x - x, o.y - y) < 6) o.alive = false;   // clear the area
    skirmishtable.renderAll();
  }, [id, x, y]);
}
// la barra de arriba está oculta: las vistas, deshacer y las pestañas se piden desde el menú único ☰ (menuunico.js)
async function menu(page, sel) {
  if (await page.locator('#menupanel').isHidden()) await page.locator('#menubtn').click();
  await page.locator('#menupanel ' + sel).click();
  if (await page.locator('#menupanel').isVisible()) await page.locator('#menucerrar').click();
}
const to2D = page => menu(page, '[data-orig=view2d]');
// Escritorio ancho (1440 px): las acciones del agente están en la barra de mando #acciones (reflejan los botones
// de la ficha, que ahí quedan ocultos) y el resto en la pestaña «Más» de la hoja (cerrada al inicio).
const accion = (page, id) => page.locator(`#acciones [data-press="${id}"]`);
async function abrirMas(page) {
  const tab = page.locator('.hojatabs [data-tab="mas"]');
  if ((await tab.getAttribute('aria-selected')) !== 'true') await menu(page, '[data-tab=mas]');
}
// board inches -> screen pixels on the 3D table (z = height above the table)
const toScreen3D = (page, x, y, z = 0) => page.evaluate(([x, y, z]) => skirmishtable.table3d.boardToScreen(x, y, z), [x, y, z]);
// opts: fromZ / toZ = heights on the 3D table (an upper floor), shift = hold Shift (2D: aim for the floor)
async function drag(page, from, to, in3D = false, { fromZ = 0, toZ = 0, shift = false } = {}) {
  const a = in3D ? await toScreen3D(page, from[0], from[1], fromZ + 0.7) : await toScreen(page, ...from);
  const b = in3D ? await toScreen3D(page, to[0], to[1], toZ) : await toScreen(page, ...to);
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10);
  const during = await kz(page, () => {
    const d = skirmishtable.state.drag;
    return { total: d.total, climbs: d.path.filter(p => p[2]).map(p => p[2]), goalZ: d.goalZ, label: [...document.querySelectorAll('#board text')].map(t => t.textContent),
             overlay3D: skirmishtable.table3d.three ? skirmishtable.table3d.three.overlayGroup.children.length : 0 };
  });
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
  return during;
}

let errors;
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/?deploy=zones');   // drop-zone deployment: the tests expect open table, not the random demo scatter
  await page.waitForFunction(() => window.skirmishtable && skirmishtable.world.MAP);
});
test.afterEach(() => expect(errors).toEqual([]));

test('loads Volkus AO 1 on the 3D table, with the grouped map and rules pickers', async ({ page }) => {
  expect(await kz(page, () => [skirmishtable.world.MAP.name, skirmishtable.world.MAP.fine, skirmishtable.table3d.view3D, skirmishtable.rules.RULES.id]))
    .toEqual(['Volkus AO 1', true, true, 'killteam']);
  await expect(page.locator('#board3d canvas')).toBeVisible();
  await expect(page.locator('#rulebtns button')).toHaveCount(3);
  await expect(page.locator('#buildtag')).toHaveText(T.zona.version);
  await expect(page.locator('.maprow')).toHaveCount(4);
  await expect(page.locator('#mapbtns button')).toHaveCount(21);
});

test('sin la bandera de todos los mapas, se ofrecen los dieciocho de Volkus', async ({ page }) => {
  await page.evaluate(() => localStorage.removeItem('skirmishtable.mapas'));
  await page.reload();
  await page.waitForFunction(() => window.skirmishtable && skirmishtable.world.MAP);
  await expect(page.locator('#mapbtns button')).toHaveCount(18);
  await expect(page.locator('#mapbtns button[title="Volkus AO 1"]')).toHaveCount(1);
});

test('drags an operative into the stronghold corner nook on the 3D table', async ({ page }) => {
  await place(page, 'A2', 10.71, 7.48);
  const during = await drag(page, [10.71, 7.48], [12.05, 4.25], true);
  expect(during.total).toBe(4);
  expect(during.overlay3D).toBeGreaterThan(3);   // route ribbons, ghost, label
  const op = await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A2'); return [+o.x.toFixed(2), +o.y.toFixed(2)]; });
  expect(op).toEqual([12.05, 4.25]);
  await expect(page.locator('#log p').first()).toContainText(`${T.mover.verbo.reposition} ${pulg(4)}`);
});

test('drags an operative into the stronghold corner nook on the 2D map', async ({ page }) => {
  await to2D(page);
  await place(page, 'A2', 10.71, 7.48);
  const during = await drag(page, [10.71, 7.48], [12.05, 4.25]);
  expect(during.total).toBe(4);
  const op = await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A2'); return [+o.x.toFixed(2), +o.y.toFixed(2)]; });
  expect(op).toEqual([12.05, 4.25]);
  await expect(page.locator('#log p').first()).toContainText(`${T.mover.verbo.reposition} ${pulg(4)}`);
});

test('climbs over the low wall into the stronghold and labels the climb', async ({ page }) => {
  await to2D(page);
  await place(page, 'A2', 15.55, 4.25);
  const during = await drag(page, [15.55, 4.25], [12.05, 4.25]);
  expect(during.climbs).toEqual([2]);
  expect(during.label.some(t => t.includes(T.mover.tramoCruza(2, 0).split(' ▼')[0]))).toBe(true);
  await expect(page.locator('#log p').first()).toContainText(`trepando ${pulg(2)} de terreno`);
});

test('climbs onto an upper floor (Shift on the 2D map), then drops off it in a Dash', async ({ page }) => {
  await to2D(page);
  await place(page, 'A2', 10.5, 17.55);
  const up = await drag(page, [10.5, 17.55], [11.15, 17.55], false, { shift: true });
  expect(up.goalZ).toBe(3);
  expect(up.total).toBe(4);                      // 1" across + 3" up
  expect(up.label.some(t => t.includes(T.mover.tramoSube(3)))).toBe(true);
  expect(await kz(page, () => skirmishtable.world.OPS.find(o => o.id === 'A2').z)).toBe(3);
  await expect(page.locator('#log p').first()).toContainText('al piso superior de Ruina grande 1');
  const down = await drag(page, [11.15, 17.55], [10.3, 17.55]);   // the Dash: 1" across + 1" of the 3" drop
  expect(down.total).toBe(2);
  expect(down.goalZ).toBe(0);
  expect(down.label.some(t => t.includes(T.mover.tramoBaja(3, 1)))).toBe(true);
  expect(await kz(page, () => skirmishtable.world.OPS.find(o => o.id === 'A2').z)).toBe(0);
  await expect(page.locator('#log p').first()).toContainText(T.mover.verbo.dash);
});

test('on the 3D table, pointing at an upper floor climbs onto it', async ({ page }) => {
  await place(page, 'A2', 10.5, 17.55);
  const up = await drag(page, [10.5, 17.55], [12.35, 18.35], true, { toZ: 3 });
  expect(up.goalZ).toBe(3);
  expect(up.overlay3D).toBeGreaterThan(3);
  expect(await kz(page, () => skirmishtable.world.OPS.find(o => o.id === 'A2').z)).toBe(3);
});

test('judges a nooked target as in cover', async ({ page }) => {
  await to2D(page);
  await kz(page, () => {
    const ops = skirmishtable.world.OPS, a = ops.find(o => o.id === 'A1'), b = ops.find(o => o.id === 'B2');
    a.x = 7.3; a.y = 1; b.x = 12.05; b.y = 4.25; skirmishtable.renderAll();
  });
  let p = await toScreen(page, 7.3, 1);
  await page.mouse.click(p.x, p.y);
  // the valid-shots view already marks it: visible, but Conceal + cover
  await expect(page.locator('#shots li[data-oid="B2"]')).toHaveAttribute('data-shot', 'concealed');
  await expect(page.locator('#board text[data-shot="concealed"]').first()).toBeVisible();
  await accion(page, 'tgtbtn').click();
  await page.waitForFunction(() => !skirmishtable.state.suppressClick);   // el toque anterior ignora el clic durante 400 ms (input.js)
  p = await toScreen(page, 12.05, 4.25);
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#verdict')).toContainText(T.veredicto.grande.concealed);
  await expect(page.locator('#verdict')).toContainText('a cubierto tras Fortaleza 1');
});

// two operatives alone on open ground on Volkus AO 1, everyone else out of the way
async function duel(page) {
  await kz(page, () => {
    for (const o of skirmishtable.world.OPS) o.alive = o.id === 'A5' || o.id === 'B1';
    const ops = skirmishtable.world.OPS, a = ops.find(o => o.id === 'A5'), b = ops.find(o => o.id === 'B1');
    a.x = 19; a.y = 12.5; b.x = 25; b.y = 12.5; skirmishtable.renderAll();
  });
}
const opAt = (page, id) => kz(page, id => { const o = skirmishtable.world.OPS.find(o => o.id === id); return [+o.x.toFixed(2), +o.y.toFixed(2)]; }, id);

test('dragging into engagement range turns the move into a charge and rings both models', async ({ page }) => {
  await to2D(page);
  await duel(page);
  const a = await toScreen(page, 19, 12.5), b = await toScreen(page, 23.6, 12.5);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10);
  const during = await kz(page, () => { const d = skirmishtable.state.drag; return [d.p1.type, d.valid, d.foes.map(f => f.id)]; });
  expect(during).toEqual(['charge', true, ['B1']]);
  expect(await page.locator('#board [data-engaged]').count()).toBeGreaterThanOrEqual(2);   // the ghost and B1 light up
  await page.mouse.up();
  expect(await opAt(page, 'A5')).toEqual([23.6, 12.5]);
  expect(await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A5'); return [o.order, o.used]; })).toEqual(['engage', ['charge']]);
  await expect(page.locator('#log p', { hasText: `Brand ${T.mover.verbo.charge}` })).toHaveCount(1);
  await expect(page.locator('#log p', { hasText: 'pasa a orden de trabarse' })).toHaveCount(1);
  expect(await page.locator('#board [data-engaged]').count()).toBe(2);   // engaged: a red ring round both
});

test('a move after another move cannot end within engagement range', async ({ page }) => {
  await to2D(page);
  await duel(page);
  await drag(page, [19, 12.5], [21, 12.5]);                    // Reposition 2"
  expect(await opAt(page, 'A5')).toEqual([21, 12.5]);
  await drag(page, [21, 12.5], [23.6, 12.5]);                  // Dash into range: no Charge after moving
  expect(await opAt(page, 'A5')).toEqual([21, 12.5]);
  await expect(page.locator('#hint')).toContainText(T.mover.motivo.engagedAfterMove);
});

// [x, y, ready, full AP, actions used] of operative A2
const a2 = page => kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A2'); return [+o.x.toFixed(2), +o.y.toFixed(2), o.ready, o.ap === o.apl, o.used.length]; });

test('right-click menu on the 2D token and the top bar: mark expended, undo an activation', async ({ page }) => {
  await to2D(page);
  await place(page, 'A2', 10.71, 7.48);
  await drag(page, [10.71, 7.48], [12.05, 4.25]);
  expect(await a2(page)).toEqual([12.05, 4.25, true, false, 1]);
  // Undo activation puts it back where it started, ready with full AP
  const at = await toScreen(page, 12.05, 4.25);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(page.locator('.opmenu')).toBeVisible();
  await page.locator('.opmenu button', { hasText: T.menu.deshacer }).click();
  await expect(page.locator('.opmenu')).toHaveCount(0);
  expect(await a2(page)).toEqual([10.71, 7.48, true, true, 0]);
  await expect(page.locator('#log p').first()).toContainText('Se deshizo la activación');
  // the top bar's circle has the same menu: nothing done yet, so only Mark expended
  await page.locator('.hsq[data-oid="A2"]').click({ button: 'right' });
  await expect(page.locator('.opmenu button', { hasText: T.menu.deshacer })).toBeDisabled();
  await page.locator('.opmenu button', { hasText: T.menu.usado }).click();
  expect((await a2(page))[2]).toBe(false);
  await expect(page.locator('.hsq[data-oid="A2"]')).toHaveClass(/spent/);
  // and back to ready from the token
  const back = await toScreen(page, 10.71, 7.48);
  await page.mouse.click(back.x, back.y, { button: 'right' });
  await expect(page.locator('.opmenu button', { hasText: T.menu.usado })).toBeDisabled();
  await page.locator('.opmenu button', { hasText: T.menu.deshacer }).click();
  expect(await a2(page)).toEqual([10.71, 7.48, true, true, 0]);
  // a change of order alone can be undone, and Undo puts the order from before back
  // (the side panel's button scrolls the page: measure the board afresh each time)
  const clickAt = async (x, y, button = 'left') => { const p = await toScreen(page, x, y); await page.mouse.click(p.x, p.y, { button }); };
  const order = () => kz(page, () => skirmishtable.world.OPS.find(o => o.id === 'A2').order);
  const was = await order();
  await clickAt(10.71, 7.48);   // select it
  await accion(page, 'ordbtn').click();
  expect(await order()).not.toBe(was);
  await drag(page, [10.71, 7.48], [12.05, 4.25]);   // a snapshot after the flip keeps the order from before
  await clickAt(12.05, 4.25, 'right');
  await page.locator('.opmenu button', { hasText: T.menu.deshacer }).click();
  expect(await a2(page)).toEqual([10.71, 7.48, true, true, 0]);
  expect(await order()).toBe(was);
  await accion(page, 'ordbtn').click();
  await clickAt(10.71, 7.48, 'right');
  await expect(page.locator('.opmenu button', { hasText: T.menu.deshacer })).toBeEnabled();
  await page.locator('.opmenu button', { hasText: T.menu.deshacer }).click();
  expect(await order()).toBe(was);
  // Escape closes it
  await page.locator('.hsq[data-oid="A2"]').click({ button: 'right' });
  await expect(page.locator('.opmenu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.opmenu')).toHaveCount(0);
});

test('an expended token greys out; Mark incapacitated takes it off the table, and its top-bar circle brings it back', async ({ page }) => {
  await to2D(page);
  await place(page, 'A2', 10.71, 7.48);
  const tok = page.locator('#board g[data-oid="A2"]');
  const filter = () => tok.evaluate(g => g.style.filter);
  expect(await filter()).toBe('');
  await page.locator('.hsq[data-oid="A2"]').click({ button: 'right' });
  await page.locator('.opmenu button', { hasText: T.menu.usado }).click();
  expect(await filter()).toContain('grayscale');
  // incapacitated: gone from the map, a cross in the top bar
  const at = await toScreen(page, 10.71, 7.48);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.locator('.opmenu button', { hasText: T.menu.incapacitar }).click();
  await expect(tok).toHaveCount(0);
  await expect(page.locator('.hsq[data-oid="A2"]')).toHaveClass(/dead/);
  await expect(page.locator('#log p').first()).toContainText('queda incapacitado');
  // its circle offers only Back on the table, which puts it back where it was
  await page.locator('.hsq[data-oid="A2"]').click({ button: 'right' });
  await expect(page.locator('.opmenu button')).toHaveCount(1);
  await page.locator('.opmenu button', { hasText: T.menu.volver }).click();
  await expect(tok).toHaveCount(1);
  expect(await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A2'); return [o.alive, +o.x.toFixed(2), o.wounds > 0]; })).toEqual([true, 10.71, true]);
  // someone moved onto its spot while it was down: it comes back beside them, not on top
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.locator('.opmenu button', { hasText: T.menu.incapacitar }).click();
  await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A3'); o.alive = true; o.x = 10.71; o.y = 7.48; o.z = 0; skirmishtable.renderAll(); });
  await page.locator('.hsq[data-oid="A2"]').click({ button: 'right' });
  await page.locator('.opmenu button', { hasText: T.menu.volver }).click();
  await expect(tok).toHaveCount(1);
  await expect(page.locator('#log p').first()).toContainText('se movió a un lado');
  // its new spot is clear of A3 and of terrain
  expect(await kz(page, () => { const a = skirmishtable.world.OPS.find(o => o.id === 'A2'); return skirmishtable.movement.placeBlocked(a.x, a.y, 'A2', 0); })).toBeNull();
});

test('right-click menu on the 3D model', async ({ page }) => {
  await place(page, 'A2', 10.71, 7.48);
  const m = await toScreen3D(page, 10.71, 7.48, 0.7);
  await page.mouse.click(m.x, m.y, { button: 'right' });
  await page.locator('.opmenu button', { hasText: T.menu.usado }).click();
  expect((await a2(page))[2]).toBe(false);
  // a right-drag from the model pans: no menu, whether contextmenu comes on the press or the release
  await page.mouse.move(m.x, m.y);
  await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= 5; i++) await page.mouse.move(m.x + 8 * i, m.y);
  await page.mouse.up({ button: 'right' });
  await expect(page.locator('.opmenu')).toHaveCount(0);
});

test('switches maps from the picker and undoes a move', async ({ page }) => {
  await to2D(page);
  await abrirMas(page);
  await page.locator('.maprow button[title="Volkus \'25 AO 3"]').click();
  expect(await kz(page, () => skirmishtable.world.MAP.name)).toBe("Volkus '25 AO 3");
  const start = await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A1'); return [o.x, o.y]; });
  await drag(page, start, [start[0] + 2, start[1]]);
  await menu(page, '[data-orig=undo]');
  expect(await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'A1'); return [o.x, o.y]; })).toEqual(start);
});

test('the 3D table draws only when something changes, and redraws reuse their GPU resources', async ({ page }) => {
  const frames = () => kz(page, () => skirmishtable.table3d.three.renderer.info.render.frame);
  const drawn = async () => { const a = await frames(); await page.waitForTimeout(700); return (await frames()) - a; };
  await abrirMas(page);
  // with the miniatures' animation on, the selected operative's animated ring draws every frame...
  await page.selectOption('#ringready', 'ripple');
  await kz(page, () => {
    const s = document.getElementById('opt-idle'); s.value = 'on'; s.dispatchEvent(new Event('change'));
    skirmishtable.state.sel = skirmishtable.world.OPS[0]; skirmishtable.renderAll();
  });
  await expect.poll(drawn, { timeout: 60_000 }).toBeGreaterThan(0);
  // ...and with nothing selected the rings stand still: once loading settles, an untouched table draws nothing
  await kz(page, () => { skirmishtable.state.sel = null; skirmishtable.renderAll(); });
  await expect.poll(drawn, { timeout: 60_000 }).toBe(0);
  // re-rendering the operatives (selection, range rings, labels) allocates no new geometries or textures
  const memory = () => kz(page, async () => {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const m = skirmishtable.table3d.three.renderer.info.memory;
    return [m.geometries, m.textures];
  });
  await kz(page, () => { skirmishtable.state.sel = skirmishtable.world.OPS[0]; skirmishtable.renderAll(); });
  const before = await memory();
  for (let i = 0; i < 5; i++) await kz(page, () => skirmishtable.renderAll());
  expect(await memory()).toEqual(before);
  // orbiting draws
  const f0 = await frames(), c = await toScreen3D(page, 15, 11, 0);
  await page.mouse.move(c.x, c.y); await page.mouse.down();
  await page.mouse.move(c.x + 60, c.y, { steps: 5 }); await page.mouse.up();
  await expect.poll(frames).toBeGreaterThan(f0);
});

test('switches between the 3D table, top-down and the 2D map', async ({ page }) => {
  await menu(page, '[data-orig=view3dtop]');
  await expect(page.locator('#view3dtop')).toHaveClass(/active/);
  await to2D(page);
  await expect(page.locator('#board')).toBeVisible();
  await expect(page.locator('#view3dtop')).toBeHidden();
  await menu(page, '[data-orig=view3d]');
  await expect(page.locator('#board3d canvas')).toBeVisible();
});

// Se omite: la app queda fijada en Kill Team (Fase 1) y las etiquetas de movimiento ya salen de
// src/i18n/es.js, no del reglamento. Se borra junto con el selector de reglas.
test.skip('switches rulesets: labels, base size and movement costs follow the rules', async ({ page }) => {
  await page.locator('#rulebtns button', { hasText: 'Ashfall' }).click();
  expect(await kz(page, () => [skirmishtable.rules.RULES.id, +(skirmishtable.world.OPS[0] && 0.63).toFixed(2)])).toEqual(['ashfall', 0.63]);
  await expect(page.locator('#rulenote')).toContainText('32mm bases');
  await place(page, 'A2', 10, 12);
  const a = await toScreen3D(page, 10, 12, 0.7);
  await page.mouse.click(a.x, a.y);
  await expect(page.locator('#opcard')).toContainText('Advance 6');
  await expect(page.locator('#opcard')).toContainText('Assault 8');
  const ashfall = await drag(page, [10, 12], [12.4, 12], true);
  expect(ashfall.total).toBe(4);                   // 2.4″ paid in 2″ bounds
  await page.locator('#rulebtns button', { hasText: 'Infinity' }).click();
  await place(page, 'A2', 10, 12);
  const inf = await drag(page, [10, 12], [12.4, 12], true);
  expect(inf.total).toBeCloseTo(2.4, 1);           // measured exactly
  await expect(page.locator('#log p').first()).toContainText('moves 2.4"');
});

test('the Miniatures panel adds and removes operatives, and undo brings one back', async ({ page }) => {
  const ids = () => kz(page, () => skirmishtable.world.OPS.filter(o => o.team === 0).map(o => o.id));
  const tokens = () => page.locator('#board g[data-oid]').count();
  await to2D(page);
  await abrirMas(page);
  expect(await tokens()).toBe(12);
  // plain tokens: a generic operative
  await page.locator('#minis .miniaddbtn[data-side="0"]').click();
  expect(await ids()).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']);
  expect(await tokens()).toBe(13);
  await expect(page.locator('.hsqs').first().locator('.hsq')).toHaveCount(7);
  await expect(page.locator('#log p').first()).toContainText('se une a');
  await page.locator('#minis .minirm[data-op="A2"]').click();
  expect(await ids()).toEqual(['A1', 'A3', 'A4', 'A5', 'A6', 'A7']);
  expect(await tokens()).toBe(12);
  await menu(page, '[data-orig=undo]');
  expect(await ids()).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']);
  await expect(page.locator('#minis .minirm[data-op="A2"]')).toHaveCount(1);
  // a team: its models by name, duplicates counted; adding one names it after the model
  const team = await kz(page, () => skirmishtable.teams.find(t => new Set(t.models.map(m => m.name)).size < t.models.length));
  await page.locator('#minis .miniteam[data-side="1"]').selectOption(team.id);
  const groups = [...new Set(team.models.map(m => m.name))];
  await expect(page.locator('#minis .miniaddbtn[data-side="1"]')).toHaveCount(groups.length);
  await page.locator(`#minis .miniaddbtn[data-side="1"][data-name="${groups[0]}"]`).click();
  const b7 = await kz(page, () => { const o = skirmishtable.world.OPS.find(o => o.id === 'B7'); return o && { name: o.name, pick: skirmishtable.minis.sides[1].picks.B7 }; });
  expect(b7.name).toBe(groups[0]);
  expect(team.models[b7.pick].name).toBe(groups[0]);
  await expect(page.locator('#minis .minipick[data-op="B7"]')).toHaveValue(String(b7.pick));
});

test('editor de puertas: dibujar una puerta la marca en ámbar, se guarda, se exporta y sobrevive a recargar', async ({ page }) => {
  await page.goto('/?deploy=zones&editor=puertas', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.skirmishtable && skirmishtable.world.MAP);
  await page.evaluate(() => localStorage.removeItem('skirmishtable.puertas'));
  await expect(page.locator('#epanel')).toBeVisible();
  // un trozo de muro alto de la Fortaleza 1, con sitio alrededor
  const c = await kz(page, () => {
    const { G, FEATS, GRES } = skirmishtable.grid, f = FEATS.findIndex(x => x && x.id === 'Stronghold 1');
    for (let k = 0; k < G.n; k++) if (G.fid[k] === f && G.cls[k] === 1 && G.zq[k] >= 4) return [(k % G.nx + 0.5) * GRES, (Math.floor(k / G.nx) + 0.5) * GRES];
  });
  expect(await kz(page, () => skirmishtable.world.TERRAIN.some(t => t.acc))).toBe(false);
  await page.locator('#epdibujar').click();
  const a = await toScreen(page, c[0] - 0.4, c[1] - 0.4), b = await toScreen(page, c[0] + 0.4, c[1] + 0.4);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up();
  await expect(page.locator('#epestado')).toHaveText(T.editorPuertas.dibujada);
  expect(await kz(page, () => skirmishtable.world.TERRAIN.some(t => t.acc))).toBe(true);
  await expect(page.locator('#board [data-kind="puerta"]')).toHaveCount(1);
  expect(await kz(page, () => Object.keys(JSON.parse(localStorage.getItem('skirmishtable.puertas'))).length)).toBe(1);
  await page.locator('#epcodigo').click();
  await expect(page.locator('#eptexto')).toHaveValue(/export const PUERTAS_PIEZA = \{/);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.skirmishtable && skirmishtable.world.MAP);
  expect(await kz(page, () => skirmishtable.world.TERRAIN.some(t => t.acc))).toBe(true);   // las guardadas se aplican al construir el mundo
  await page.locator('#epborrartodas').click();
  expect(await kz(page, () => skirmishtable.world.TERRAIN.some(t => t.acc))).toBe(false);
  await page.evaluate(() => localStorage.removeItem('skirmishtable.puertas'));
});
