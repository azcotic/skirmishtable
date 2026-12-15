/**
 * Efectos de los Expoliagores Impíos sobre las tiradas, ardides y equipo de facción (reglas de ficha en
 * src/game/fellgor.js; Furia asesina en src/engine/dice.js y efectos.js; perfiles en src/data/teams/fellgor.js).
 * Se conecta a los mismos ganchos que src/ui/plaga.js y src/ui/ardides.js. Textos en src/i18n/es.js (T.fellgor, T.ardidDesc,
 * T.equipo).
 *
 * Reglas de ficha: Dones tóxicos (Putrecuerno: ignora cambios de LPA y Choque, y 5+ en 1D6 resta 1 a un daño normal de 3 o
 *   más), Furia del guerrero (Combatiente), A latigazos (Domador), Golpes demoledores (Vándalo), Cazador sensorial
 *   (Triturador, en dice.js), Cazacabezas (Cuernoentrañas), Berserker (Triturador no dispara), Campeón (Cuernoentrañas combate dos
 *   veces), Salvaje (Triturador), Filos giratorios (Flujogrey), Gong de guerra (Pena de Muerte), Rejuvenecimiento (Chamán).
 * Ardides de estrategia (tray.ardides[bando], valen todo el punto de inflexión): Temperamento violento, Emboscada,
 *   Disparos desgarradores y Determinación temeraria. SUPUESTO: Emboscada y Determinación temeraria siguen la fe de erratas
 *   (la carta impresa es la versión anterior).
 * Ardides de tiroteo (src/game/disparadores.js): Rabia salvaje, Furia animal, Asalto despiadado e Impulso sangriento.
 * Acciones y gambito: Capa de oscuridad (blancos válidos), Ataque contundente (disparo en zona de control), ¡Al ataque!.
 * Equipo de facción (tray.equipoFaccion[bando]): adornos, marcas, selloCaos, pintura.
 * Todo lo que pide decisiones a mitad de una tirada solo ocurre fuera de línea (como el resto de las ventanas).
 */
import { CTRL } from '../config.js';
import { T } from '../i18n/es.js';
import { OPS } from '../engine/world.js';
import { opGap } from '../engine/geometry.js';
import { aplicarCombate, ajustesArma, ajustesDefensa, ajustesSalvacion, clasificarDefensa, critDesde, effSave, ignoraLesionMove,
  opcionesCombate, reglasOp, sumaMove, trasCombate } from '../engine/dice.js';
import { danarAgente, ignoraAturdir } from '../engine/efectos.js';
import { ajustesCoste, vetoAccion } from '../game/acciones.js';
import { disparaEnZona, firmaBlancos, sinBlancoEnCobertura } from '../engine/shots.js';
import { registrarDisparador } from '../game/disparadores.js';
import { UNICAS, efectoEn, paExtraUnica } from '../game/unicas.js';
import { ALCANCE_CAPA, ALCANCE_LATIGAZOS, aplExtraMarcadores, candidatosImpulso, claveDe, cuernoferreoDe, elegiblesAlAtaque, esFellgor, grupoAlAtaque,
  paExtraBerserker } from '../game/fellgor.js';
import { aplExtraObjetivo } from '../engine/objetivos.js';
import { RULES } from '../rules/index.js';
import { ganchos } from './saurios-plan.js';
import { ven } from './ardides.js';
import { elegirOpcion } from './tirada.js';

export const ARDID_F = {
  violento: 'Temperamento violento', emboscada: 'Emboscada', desgarradores: 'Disparos desgarradores', determinacion: 'Determinación temeraria',
  asalto: 'Asalto despiadado', rabia: 'Rabia salvaje', furiaAnimal: 'Furia animal', impulso: 'Impulso sangriento',
};
export const ESTRATEGIA_FELLGOR = [ARDID_F.violento, ARDID_F.emboscada, ARDID_F.desgarradores, ARDID_F.determinacion];
export const COSTE_ARDID_FELLGOR = 1;   // confirmar costo: las cartas no lo muestran

let tray = null, registro = () => {}, esIA = () => false;
export const conectarFellgor = (t, log, ia) => { tray = t; registro = log; if (ia) esIA = ia; };
const activo = (s, n) => !!(tray && tray.ardides && (tray.ardides[s] || []).includes(n));
const equipo = (s, id) => !!(tray && tray.equipoFaccion && (tray.equipoFaccion[s] || []).includes(id));
const vivo = o => o.alive && o.deployed !== false;
const amigos = op => OPS.filter(o => vivo(o) && o.team === op.team && o.id !== op.id);
const tiene = (w, r) => w.rules.some(x => x === r || x.startsWith(r.replace(/ \d+$/, '') + ' '));

/* ---------- reglas de ficha del motor ---------- */
// Furia asesina (rasgo 'furia': 'sin' | 'con'), Furia del guerrero y Dones tóxicos, como rasgos del agente
reglasOp.push(op => {
  if (!esFellgor(op)) return null;
  const k = claveDe(op), r = { furia: op.furia ? 'con' : 'sin' };
  if (op.furia) { if (k === 'combatiente') r.sinLesion = true; else r.lesionFuria = true; }
  if (k === 'putrecuerno') { r.asqueroso = { umbral: 5, soloNormal: true }; r.sinChoque = true; }
  return r;
});
// Dones tóxicos: ignora cualquier cambio a su LPA
ignoraAturdir.push(op => esFellgor(op) && claveDe(op) === 'putrecuerno');
// Pintura de guerra (equipo): los Expoliagores amigos ignoran el cambio de Movimiento por estar lesionados
ignoraLesionMove.push(op => esFellgor(op) && equipo(op.team, 'pintura'));
// Berserker (Triturador): no realiza acciones de Disparar
vetoAccion.push((op, accion) => accion === 'shoot' && esFellgor(op) && claveDe(op) === 'triturador' ? 'berserker' : null);
// Marcadores: con ficha de Furia asesina la LPA cuenta 1 para controlarlos; el Pena de Muerte (Portaicono) no tiene ese límite y
// cuenta 1 más (src/engine/objetivos.js y los marcadores de misión de misionjuego.js)
aplExtraObjetivo.push(op => aplExtraMarcadores(op));
// Berserker (Triturador): Recoger marcador y las acciones de misión cuestan 1 PA más (salvo Abrir brecha y Operar portillo)
paExtraUnica.push((op, id) => paExtraBerserker(op, !!(UNICAS[id] && UNICAS[id].mision), id));
// Ataque contundente (Portalacras): con su Disparar libre y la pistola automática puede disparar en zona de control, a un
// enemigo en ella (op.contundente lo pone la acción; panels.js, usarUnica)
disparaEnZona.push(op => !!op && op.contundente && op.gratisDisparar && esFellgor(op) && claveDe(op) === 'portalacras'
  && /(^|\.)pistolaAutomatica$/.test(op.weapon || ''));
// Rabia salvaje: +1″ de Movimiento hasta el final de la activación en que se usó
sumaMove.push(op => op && op.rabiaAct !== undefined && op.rabiaAct === (op.activaciones || 0) ? 1 : 0);

/* ---------- A latigazos (Domador) ----------
 * Un enemigo a 3″ o menos de un Domador amigo y visible para él (si el Domador no está en la zona de control de otro enemigo):
 * -1 al Ataque de sus armas de combate (mínimo 1) y retroceder le cuesta 1 PA más. */
export function domadorQueLoFrena(op) {
  if (!op) return null;
  return OPS.find(d => vivo(d) && d.team !== op.team && esFellgor(d) && claveDe(d) === 'domador' && opGap(d, op) <= ALCANCE_LATIGAZOS + 1e-9
    && !OPS.some(e => vivo(e) && e.team !== d.team && e.id !== op.id && opGap(d, e) <= CTRL + 1e-9) && ven(d, op)) || null;
}
ajustesCoste.push((op, accion) => accion === 'fallBack' && domadorQueLoFrena(op) ? 3 : undefined);   // 2 PA y 1 más

/* ---------- Capa de oscuridad (Chamán) ----------
 * Mientras dure el efecto (hasta el inicio de la siguiente activación del Chamán), un Expoliagor amigo a 3″ o menos de él y
 * visible para él, con orden de ocultarse y a cubierto, no es blanco válido (ni con Buscadora ni desde terreno aventajado). */
const chamanesConCapa = () => OPS.filter(ch => vivo(ch) && esFellgor(ch) && efectoEn(ch, 'capaOscuridad', OPS));
export const capaCubre = b => !!b && esFellgor(b) && vivo(b) && b.order === 'conceal'
  && chamanesConCapa().some(ch => ch.team === b.team && opGap(ch, b) <= ALCANCE_CAPA + 1e-9 && (ch.id === b.id || ven(ch, b)));
sinBlancoEnCobertura.push(b => capaCubre(b) ? 'capa' : false);
firmaBlancos.push(() => chamanesConCapa().map(ch => ch.id).join(''));

/* ---------- armas ---------- */
export function registrarDisparo(a, b) {          // Disparos desgarradores: quién ha disparado a este agente en este punto de inflexión
  if (!tray || !esFellgor(a) || !b) return;
  const f = b.fgDisparos && b.fgDisparos.tp === tray.tp ? b.fgDisparos : { tp: tray.tp, ids: [] };
  if (!f.ids.includes(a.id)) f.ids = [...f.ids, a.id];
  b.fgDisparos = f;
}
ajustesArma.push((w, a, b, modo) => {
  if (!w || !a) return w;
  let x = w;
  const copia = () => x === w ? (x = { ...w, rules: [...w.rules] }) : x;
  if (w.type === 'M' && domadorQueLoFrena(a) && w.atk > 1) copia().atk = w.atk - 1;                  // A latigazos
  if (esFellgor(a)) {
    if (modo === 'combate' && tiene(w, 'Demolishing') && !tiene(w, 'Ceaseless')) copia().rules.push('Ceaseless');   // Golpes demoledores
    if (tiene(w, 'Headhunter') && a.cazaBonus && w.dmgC < 8) copia().dmgC = Math.min(8, w.dmgC + a.cazaBonus);       // Cazacabezas
    if (modo === 'disparo' && w.type === 'R' && b && activo(a.team, ARDID_F.desgarradores) && b.fgDisparos && tray && b.fgDisparos.tp === tray.tp) {
      const otros = b.fgDisparos.ids.filter(id => id !== a.id);
      if (otros.length > 1 && !tiene(x, 'Relentless')) copia().rules.push('Relentless');
      else if (otros.length === 1 && !tiene(x, 'Ceaseless') && !tiene(x, 'Relentless')) copia().rules.push('Ceaseless');
    }
  }
  return x;
});

/* ---------- defensa: Determinación temeraria y Tañido de gong ---------- */
// Determinación temeraria: al dispararle a un Expoliagor amigo usado, uno de sus dados de defensa es un éxito normal sin tirarlo
ajustesDefensa.push((dfn, b, w) => {
  if (!b || !esFellgor(b) || b.ready || !w || w.type !== 'R' || !activo(b.team, ARDID_F.determinacion) || !(dfn.dice || []).length) return null;
  const dice = dfn.dice.slice(0, -1), c = clasificarDefensa(dice, effSave(b), dfn.cover);
  return { dice, crit: c.crit, norm: c.norm + 1, nota: 'determinacion' };
});
// Tañido de gong (Pena de Muerte): su Salvación mejora 1 mientras dure el efecto
ajustesSalvacion.push(op => op && esFellgor(op) && efectoEn(op, 'tanidoGong', OPS) ? Math.max(2, op.save - 1) : null);

/* ---------- Cazacabezas y Rejuvenecimiento ---------- */
// Tras un combate: el que incapacita a un enemigo luchando queda marcado (op.mataCombate, lo lee Rejuvenecimiento
// apoplético) y, con una cortacráneos, tira 1D3: recupera esas heridas (salvo con ficha de Furia asesina) y suma el
// resultado al Daño crítico del arma (hasta 8).
trasCombate.push((est, die) => {
  for (const i of [0, 1]) {
    const yo = est.vida[i], rival = est.vida[1 - i], op = est.ops[i];
    if (!esFellgor(op) || rival.alive || !est.ops[1 - i].alive) continue;
    yo.mataCombate = true;
    if (!tiene(est.pools[i].w, 'Headhunter')) continue;
    const d3 = Math.ceil(die() / 2), antes = yo.wounds;
    if (!yo.furia) yo.wounds = Math.min(op.maxW, yo.wounds + d3);
    yo.cazaBonus = (op.cazaBonus || 0) + d3;
    est.pasos.push({ quien: i, tipo: 'cazacabezas', d3, curadas: yo.wounds - antes });
  }
});
export function textoPasosFellgor(pasos, a, b) {
  let t = '';
  for (const p of pasos || []) {
    const op = p.quien === 0 ? a : b;
    if (p.tipo === 'cazacabezas') t += ` ${T.fellgor.cazacabezas(op.name, p.d3, p.curadas)}`;
    if (p.furia === 'gana') t += ` ${T.fellgor.furiaGana(p.quien === 0 ? b.name : a.name)}`;
    if (p.furia === 'incapacita') t += ` ${T.fellgor.furiaCae(p.quien === 0 ? b.name : a.name)}`;
  }
  return t;
}

/* ---------- ventanas en un combate (solo fuera de línea) ----------
 * Después de tirar los dados de ataque, en este orden: Temperamento violento (repetir todos), Emboscada (guardar un fallo como
 * éxito normal o un normal como crítico) y Marcas sangrantes (equipo: 1 de daño para repetir un dado). `roll.dice` cambia en el
 * lugar; devuelve true si cambió algo (el llamador vuelve a clasificar). k: 0 atacante, 1 defensor. */
const si_no = (titulo, quien, texto, si) => elegirOpcion({ titulo, quien, texto, porDefecto: 'no',
  opciones: [{ id: 'si', etiqueta: si }, { id: 'no', etiqueta: T.fellgor.no }] });
export async function ventanaCombateFellgor(op, k, roll, hit, w, die) {
  if (!tray || !esFellgor(op) || !op.alive || esIA(op.team)) return false;
  const F = T.fellgor;
  let cambio = false;
  const cd = critDesde(w.rules), exito = v => v !== 1 && (v >= cd || v >= hit);
  // cada pregunta empieza con lo que sacó (los dados cambian entre una y otra)
  const conDados = texto => {
    const c = roll.dice.filter(v => v !== 1 && v >= cd).length, n = roll.dice.filter(v => exito(v) && v < cd).length;
    return `${F.tusDados(roll.dice, hit, c, n)} ${texto}`;
  };
  if (activo(op.team, ARDID_F.violento) && roll.dice.length && await si_no(ARDID_F.violento, op.name, conDados(F.violentoTexto), F.violentoSi) === 'si') {
    roll.dice = roll.dice.map(() => die());
    registro(F.violentoLog(op.name)); cambio = true;
  }
  if (k === 0 && activo(op.team, ARDID_F.emboscada) && !op.furia && op.embAct === (op.activaciones || 0)) {
    const fallo = roll.dice.findIndex(v => !exito(v)), normal = roll.dice.findIndex(v => exito(v) && v < cd);
    const opciones = [];
    if (fallo >= 0 && hit < cd) opciones.push({ id: 'fallo', etiqueta: F.emboscadaFallo });
    if (normal >= 0) opciones.push({ id: 'normal', etiqueta: F.emboscadaNormal });
    if (opciones.length) {
      const id = await elegirOpcion({ titulo: ARDID_F.emboscada, quien: op.name, texto: conDados(F.emboscadaTexto), porDefecto: 'no',
        opciones: [...opciones, { id: 'no', etiqueta: F.no }] });
      if (id === 'fallo') { roll.dice[fallo] = Math.min(6, hit); registro(F.emboscadaLog(op.name, false)); cambio = true; }
      else if (id === 'normal') { roll.dice[normal] = cd; registro(F.emboscadaLog(op.name, true)); cambio = true; }
    }
  }
  if (equipo(op.team, 'marcas') && !(tray.marcas && tray.marcas[op.team] === tray.tp)) {
    const fallo = roll.dice.findIndex(v => !exito(v));
    if (fallo >= 0 && await si_no(F.marcasTitulo, op.name, conDados(F.marcasTexto), F.marcasSi) === 'si') {
      tray.marcas = tray.marcas || [null, null]; tray.marcas[op.team] = tray.tp;
      danarAgente(op, 1, die);
      const nuevo = die(); roll.dice[fallo] = nuevo;
      const fallo2 = !exito(nuevo);
      if (fallo2) danarAgente(op, 1, die);
      registro(F.marcasLog(op.name, nuevo, fallo2)); cambio = true;
    }
  }
  return cambio;
}

/* ---------- Filos giratorios (Flujogrey) ----------
 * Al combatir o contraatacar sin ficha de Furia asesina, puede resolver uno de sus éxitos antes del orden normal; debe usarse
 * para bloquear. Se ofrece justo antes de empezar a resolver los dados; la computadora lo usa siempre que puede. */
const etiquetaBloqueo = o => T.fellgor.filosOpcion(o.con, [].concat(o.contra).join('/'));
export async function filosGiratorios(est, a, b) {
  if (!tray || est.fin) return false;
  let usado = false;
  for (const [k, op] of [[0, a], [1, b]]) {
    if (!esFellgor(op) || claveDe(op) !== 'flujogrey' || op.furia || !op.alive || est.fin) continue;
    est.turno = k;
    const bloqueos = opcionesCombate(est).filter(o => o.tipo === 'bloqueo');
    if (!bloqueos.length) continue;
    let eleg = bloqueos[0];
    if (!esIA(op.team)) {
      const id = await elegirOpcion({ titulo: T.fellgor.filosTitulo, quien: op.name, texto: T.fellgor.filosTexto, porDefecto: -1,
        opciones: [...bloqueos.map((o, i) => ({ id: i, etiqueta: etiquetaBloqueo(o) })), { id: -1, etiqueta: T.fellgor.no }] });
      eleg = id >= 0 ? bloqueos[id] : null;
    }
    if (!eleg) continue;
    aplicarCombate(est, eleg); usado = true;
    registro(T.fellgor.filosLog(op.name));
  }
  if (usado && !est.fin) est.turno = 0;   // luego sigue el orden normal: primero el atacante
  else if (!est.fin) est.turno = est.pools[0].crit + est.pools[0].norm > 0 ? 0 : 1;
  return usado;
}

/* ---------- ardides de tiroteo ---------- */
// Adornos de bronce (equipo): una vez por batalla, Furia animal y Rabia salvaje cuestan 0 PM cada uno
const bronceLibre = (s, nombre) => equipo(s, 'adornos') && !(tray.bronce && (tray.bronce[s] || []).includes(nombre));
const gastarBronce = (s, nombre) => {
  if (!bronceLibre(s, nombre)) return;
  tray.bronce = tray.bronce || [[], []]; tray.bronce[s] = [...tray.bronce[s], nombre];
};
const costeBronce = nombre => ctx => bronceLibre((ctx.op || ctx.a).team, nombre) ? 0 : COSTE_ARDID_FELLGOR;
// Rabia salvaje: al activarse un Expoliagor amigo, +1″ de Movimiento hasta el final de su activación
registrarDisparador({
  id: 'rabia', ardid: ARDID_F.rabia, momento: 'inicioActivacion', coste: costeBronce(ARDID_F.rabia),
  quien: ctx => ctx.op.team,
  condicion: ctx => esFellgor(ctx.op) && ctx.op.alive && ctx.op.rabiaAct !== (ctx.op.activaciones || 0),
  efecto: ctx => { gastarBronce(ctx.op.team, ARDID_F.rabia); ctx.op.rabiaAct = ctx.op.activaciones || 0; registro(T.fellgor.rabiaLog(ctx.op.name)); },
});
// Furia animal: al combatir o contraatacar y golpear con un éxito crítico, ese golpe hace 1 de daño más
registrarDisparador({
  id: 'furiaAnimal', ardid: ARDID_F.furiaAnimal, momento: 'recibirDano', coste: costeBronce(ARDID_F.furiaAnimal),
  quien: ctx => ctx.a ? ctx.a.team : null,   // sin atacante en el contexto (otro momento de daño): no se ofrece
  condicion: ctx => esFellgor(ctx.a) && ctx.w.type === 'M' && (ctx.criticos || 0) > 0 && ctx.b.alive,
  efecto: ctx => { gastarBronce(ctx.a.team, ARDID_F.furiaAnimal); ctx.r.dmg += 1; ctx.r.notes.push('furiaAnimal'); registro(T.fellgor.furiaAnimalLog(ctx.a.name)); },
});

/* ---------- Gong de guerra (Pena de Muerte) ----------
 * Un dado de ataque que va a hacer daño crítico a otro Expoliagor amigo a 3″ o menos de un Pena de Muerte sin ficha de Furia
 * asesina hace daño normal en su lugar (a decisión del jugador, con la ventana de daño). SUPUESTO: no cuenta el propio Pena
 * de Muerte (la hoja habla de "un agente ... a 3″ o menos de este agente"). */
export const gongCerca = b => !!b && esFellgor(b) && OPS.some(g => vivo(g) && g.team === b.team && g.id !== b.id && claveDe(g) === 'penaDeMuerte'
  && !g.furia && opGap(g, b) <= 3 + 1e-9);
registrarDisparador({
  id: 'gong', ardid: 'Gong de guerra', momento: 'recibirDano', gratis: true,
  quien: ctx => ctx.b.team,
  condicion: ctx => (ctx.criticos || 0) > 0 && ctx.w.dmgC > ctx.w.dmgN && gongCerca(ctx.b),
  efecto: ctx => {
    ctx.r.dmg = Math.max(0, ctx.r.dmg - (ctx.w.dmgC - ctx.w.dmgN)); ctx.r.notes.push('gong');
    registro(T.fellgor.gongLog(ctx.b.name));
  },
});

/* ---------- equipo: Sello del Caos ----------
 * Una vez por punto de inflexión, al disparar a un Expoliagor amigo, al empezar los dados de defensa, la x de Penetración
 * baja en 1 en esa secuencia (Penetración 1 se ignora). El llamador (panels.js) lee ctx.what.sello. */
registrarDisparador({
  id: 'selloCaos', ardid: 'Sello del Caos', momento: 'antesDefensa', gratis: true,
  quien: ctx => ctx.b.team,
  condicion: ctx => esFellgor(ctx.b) && equipo(ctx.b.team, 'selloCaos') && !(tray.selloCaos && tray.selloCaos[ctx.b.team] === tray.tp)
    && ctx.w.rules.some(r => /^Piercing \d+$/.test(r)),
  efecto: ctx => {
    tray.selloCaos = tray.selloCaos || [null, null]; tray.selloCaos[ctx.b.team] = tray.tp;
    ctx.what.sello = true; registro(T.fellgor.selloLog(ctx.b.name));
  },
});
// el arma con la Penetración empeorada en 1 (Penetración 1 desaparece)
export const sinUnaPenetracion = w => ({ ...w, rules: w.rules.map(r => { const m = /^Piercing (\d+)$/.exec(r); return m ? (+m[1] > 1 ? `Piercing ${+m[1] - 1}` : null) : r; }).filter(Boolean) });

/* ---------- Emboscada: ¿cambió la orden de ocultarse a trabarse al empezar la activación? ---------- */
// Lo llama toggleOrder (panels.js): recuerda con qué orden empezó la activación y marca la emboscada si pasó de ocultarse a trabarse.
export function recordarOrden(op, antes) {
  const act = op.activaciones || 0;
  if (op.ordenAct !== act) { op.ordenAct = act; op.ordenIni = antes; }
  op.embAct = op.ordenIni === 'conceal' && op.order === 'engage' ? act : undefined;
}

/* ---------- Astuto (Portalacras) ----------
 * Al final de su activación, sin ficha de Furia asesina, puedes cambiar su orden (ventana de fin de activación). */
registrarDisparador({
  id: 'astuto', ardid: 'Astuto', momento: 'finActivacion', gratis: true,
  quien: ctx => ctx.op.team,
  condicion: ctx => esFellgor(ctx.op) && claveDe(ctx.op) === 'portalacras' && ctx.op.alive && !ctx.op.furia,
  efecto: ctx => { ctx.op.order = ctx.op.order === 'conceal' ? 'engage' : 'conceal'; registro(T.orden.log(ctx.op.name, ctx.op.order)); },
});

/* ---------- Asalto despiadado ----------
 * Tras una acción de Combatir de un Expoliagor amigo en su activación, si ya no está en la zona de control de ningún enemigo:
 * Cargar libre de 3″ como mucho, aunque ya hubiera cargado (gratisCargar: lo leen puede() e input.js, como Predisposición
 * homicida). Ventana 'trasCombatir' de doFight (panels.js), solo fuera de línea. */
registrarDisparador({
  id: 'asalto', ardid: ARDID_F.asalto, momento: 'trasCombatir', coste: () => COSTE_ARDID_FELLGOR,
  quien: ctx => ctx.a ? ctx.a.team : null,
  condicion: ctx => esFellgor(ctx.a) && vivo(ctx.a) && ctx.a.ready && !ctx.a.reaccion && !ctx.a.gratisCargar && !enZonaEnemiga(ctx.a),
  efecto: ctx => { ctx.a.gratisCargar = true; registro(T.fellgor.asaltoLog(ctx.a.name)); },
});

/* ---------- Impulso sangriento ----------
 * Durante la activación de un Expoliagor amigo, cuando incapacita a un enemigo en su zona de control: eliges a otro Expoliagor
 * amigo apostado a 3″ o menos del caído y visible para él. Al terminar la activación del primero, le toca otra vez a su bando y
 * solo puede activar a ese (tray.impulso; panels.js, terminarActivacion, y turno.js, porQueNoActua). Solo fuera de línea. */
const asesinoDe = v => v && v.incapacitadoPor ? OPS.find(o => o.id === v.incapacitadoPor) || null : null;
registrarDisparador({
  id: 'impulso', ardid: ARDID_F.impulso, momento: 'incapacitado', coste: () => COSTE_ARDID_FELLGOR,
  quien: ctx => { const k = asesinoDe(ctx.op); return k ? k.team : null; },
  condicion: ctx => {
    const k = asesinoDe(ctx.op);
    return !!k && esFellgor(k) && k.alive && k.ready && !k.reaccion && !ctx.op.alive && opGap(k, ctx.op) <= CTRL + 1e-9
      && !!tray && !(tray.impulso && tray.impulso.de === k.id) && candidatosImpulso(k, ctx.op, OPS, ven).length > 0;
  },
  efecto: async ctx => {
    const k = asesinoDe(ctx.op), cands = candidatosImpulso(k, ctx.op, OPS, ven);
    let s = cands[0];
    if (cands.length > 1) {
      const id = await elegirOpcion({ titulo: ARDID_F.impulso, quien: k.name, texto: T.fellgor.impulsoElige, porDefecto: s.id,
        opciones: cands.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}` })) });
      s = cands.find(o => o.id === id) || s;
    }
    tray.impulso = { team: k.team, de: k.id, sig: s.id, tp: tray.tp };
    registro(T.fellgor.impulsoLog(k.name, s.name));
  },
});

/* ---------- ¡Al ataque! (gambito estratégico del Cuernoférreo) ----------
 * En la pantalla de ardides de estrategia (src/ui/inicio.js), una vez por punto de inflexión, si el Cuernoférreo está en la mesa y
 * sin ficha de Furia asesina: eliges un Expoliagor amigo a 6″ o menos y visible; ese y cada otro Expoliagor amigo a 2″ o menos de
 * él y visible para él hacen un Correr libre, uno tras otro, en el orden que elijas (Esc o tocar a otro agente salta ese Correr).
 * Los que están en zona de control de un enemigo no pueden Correr. Solo lo usa el jugador (la computadora no). */
export const tieneAlAtaque = s => !!cuernoferreoDe(s, OPS);
export const alAtaqueUsado = s => !!(tray && tray.alAtaque && tray.alAtaque[s] === tray.tp);
export const puedeAlAtaque = s => { const c = cuernoferreoDe(s, OPS); return !!c && !c.furia && !alAtaqueUsado(s) && elegiblesAlAtaque(c, OPS, ven).length > 0; };
const enZonaEnemiga = o => OPS.some(e => vivo(e) && e.team !== o.team && opGap(o, e) <= CTRL + 1e-9);
export async function alAtaque(s) {
  if (!puedeAlAtaque(s) || !ganchos.recolocar) return false;
  const F = T.fellgor, c = cuernoferreoDe(s, OPS), eleg = elegiblesAlAtaque(c, OPS, ven);
  const id = await elegirOpcion({ titulo: F.alAtaqueNombre, quien: c.name, texto: F.alAtaqueElige, porDefecto: null,
    opciones: eleg.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}` })) });
  const e = eleg.find(o => o.id === id);
  if (!e) return false;
  tray.alAtaque = tray.alAtaque || [null, null]; tray.alAtaque[s] = tray.tp;
  let quedan = grupoAlAtaque(e, OPS, ven);
  registro(F.alAtaqueLog(c.name, quedan.map(o => o.name).join(', ')));
  for (;;) {
    const libres = quedan.filter(o => vivo(o) && !enZonaEnemiga(o));
    if (!libres.length) break;
    let sig = libres[0];
    if (libres.length > 1) {
      const k = await elegirOpcion({ titulo: F.alAtaqueNombre, quien: c.name, texto: F.alAtaqueSiguiente, porDefecto: 'fin',
        opciones: [...libres.map(o => ({ id: o.id, etiqueta: `${o.id} ${o.name}` })), { id: 'fin', etiqueta: F.alAtaqueFin }] });
      sig = libres.find(o => o.id === k);
      if (!sig) break;
    }
    quedan = quedan.filter(o => o !== sig);
    const max = RULES.moves.secondary.allow(sig);
    await new Promise(fin => ganchos.recolocar({ op: sig, max, lejos: null, alTerminar: fin, texto: F.alAtaquePista(sig.name, max),
      log: (n, d) => F.alAtaqueCorre(n, d) }));
  }
  return true;
}
