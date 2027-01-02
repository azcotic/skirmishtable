/**
 * Dice and injury helpers, and the dice part of Shoot and Fight. `die` gives the next D6:
 * Math.random offline, the shared roll online (src/net/fairdice.js), so both players'
 * browsers can work out the same result from the same dice.
 *
 * Reglas de arma aplicadas en las tiradas (Reglas breves de Kill Team 2024, con nuestras
 * palabras): Letal x+, Implacable, Incesante, Equilibrada (repeticiones automáticas: siempre
 * convienen), Severa, Castigadora, Desgarradora, Certera x, Devastadora x, Penetración x,
 * Críticos de penetración x, Saturación y Sobrecalentamiento al disparar; Brutal y Choque al
 * combatir. El defensor bloquea de la forma que menos daño recibe.
 *
 * Las piezas (rollAttack, clasificarAtaque, rollDefence, bloquear, y el combate paso a paso:
 * iniciarCombate / opcionesCombate / aplicarCombate / decisionCombate) se exportan para que la
 * interfaz pueda resolver tiradas con decisiones del jugador (Repetición de mando, golpear o
 * bloquear). shootRoll y fightRoll las componen sin decisiones (IA, partidas en línea).
 *
 * Las notas (r.notes) son códigos que traduce la interfaz (src/i18n/es.js, T.disparo.nota).
 */
import { WPN } from '../config.js';

/* ---------- dice ---------- */
// Los próximos D6, ya decididos: solo los usa el modo «Aprender» (src/tutorial/guion.js). Vacío, son al azar
export const dadosPreparados = [];
export const d6 = () => dadosPreparados.length ? dadosPreparados.shift() : 1 + Math.floor(Math.random()*6);

// Cambios al arma con que se tira según el momento de la partida (p. ej. los ardides:
// src/ui/ardides.js): f(arma, atacante, rival, "disparo" | "combate") -> arma (una copia si cambia)
export const ajustesArma = [];
export const armaPara = (w, a, b, modo) => ajustesArma.reduce((x, f) => f(x, a, b, modo) || x, w);
// Reglas por las que un atacante no puede repetir sus dados de ataque que sacaron 1 (Piel desollada de la Garra Némesis):
// (atacante, rival) => true
export const sinRepetirUnos = [];
// Reglas por las que un atacante no puede repetir NINGÚN dado de ataque (Aullador de la Garra Némesis): (atacante, rival) => true
export const sinRepetirTodo = [];
// Reglas por las que un defensor no puede repetir sus dados de defensa (Cresta neurodepredadora del Primus): (defensor) => true
export const sinRepetirDefensa = [];

// Una regla de arma de la lista: true si está sin número, su número si lo tiene, o null.
// "Piercing" no coincide con "Piercing Crits 1" ni "Seek" con "Seek Light".
export function regla(rules, nombre) {
  const r = (rules || []).find(x => x === nombre || (x.startsWith(nombre + " ") && !/^[A-Za-z]/.test(x.slice(nombre.length + 1))));
  if (!r) return null;
  const v = parseInt(r.slice(nombre.length), 10);
  return Number.isFinite(v) ? v : true;
}
export const numero = (rules, nombre) => { const v = regla(rules, nombre); return typeof v === "number" ? v : 0; };
export const critDesde = rules => { const l = regla(rules, "Lethal"); return typeof l === "number" ? l : 6; };

// Éxitos de unos dados de ataque ya tirados: críticos (≥ Letal o 6) y normales (≥ Impactar);
// el 1 siempre falla. Después, las reglas que cambian resultados (siempre convienen):
// Castigadora (con algún crítico, un fallo pasa a normal), Desgarradora (con algún crítico, un
// normal pasa a crítico) y Severa (sin críticos, un normal pasa a crítico).
// Un dado solo se guarda una vez: el que guardó Castigadora no lo cambia Desgarradora, y ninguna de las dos toca los de Certera.
// Agravio x (Sucesores Recuperadores): va primero y convierte hasta x normales, antes los de Certera, así que su crítico activa las otras dos.
// Severa sí puede cambiar un dado ya guardado. acc: dados de Certera de la secuencia; si solo hay de esos, Severa cambia uno y
// `norm` sale -1 (quien suma los de Certera a `norm` obtiene la cuenta buena).
export function clasificarAtaque(dice, hit, rules, acc = 0) {
  const cd = critDesde(rules);
  let crit = dice.filter(v => v !== 1 && v >= cd).length;
  let norm = dice.filter(v => v !== 1 && v < cd && v >= hit).length;
  let fail = dice.length - crit - norm;
  const notes = [];
  // Castigadora y Desgarradora piden haber guardado un crítico de la tirada; Severa, ninguno (y el
  // crítico que crea Severa no activa las otras dos)
  // El Decreto del Rey (Caballeros del Delirio) hace lo mismo con uno
  const decreto = regla(rules, "Royal Decree*") ? 1 : 0, agravio = Math.min(numero(rules, "Grudge"), norm + acc), cambia = Math.min(agravio + decreto, norm + acc), deCertera = Math.min(cambia, acc);
  if (agravio > 0) notes.push("grudge:" + agravio);
  if (cambia > agravio) notes.push("decreto");
  crit += cambia; norm -= cambia;
  const libres = norm + deCertera;         // normales que se pueden convertir: los que no guardó otra regla
  if (regla(rules, "Punishing") && crit > 0 && fail > 0) { fail--; norm++; notes.push("punishing"); }
  if (regla(rules, "Rending") && crit > 0 && libres > 0) { norm--; crit++; notes.push("rending"); }
  if (regla(rules, "Severe") && crit === 0 && norm + acc > 0) { norm--; crit++; notes.push("severe"); }
  return { crit, norm, notes };
}

// n dados de ataque, con las repeticiones del arma (Implacable: todos los fallos; Incesante:
// todos los de un mismo resultado fallado, el más repetido; Equilibrada: un fallo).
// manual: no repite nada; deja en `porRepetir` { regla, puede: [bool por dado] } para que lo decida el jugador
// acc: los dados de Certera de la secuencia (no se tiran); quedan en la tirada para volver a contarla con `recontar`
export function rollAttack(n, hit, rules, die = d6, op = null, rival = null, manual = false, acc = 0) {
  const cd = critDesde(rules);
  const exito = v => v !== 1 && (v >= cd || v >= hit);
  const noUnos = !!(op && rival && sinRepetirUnos.some(f => f(op, rival)));   // un 1 no se repite
  const noTodo = !!(op && sinRepetirTodo.some(f => f(op, rival)));   // ningún dado se repite
  const repetible = v => !noTodo && !exito(v) && !(noUnos && v === 1);
  let dice = Array.from({length: n}, () => die());
  const rerolled = [], notes = [];
  // Sabotear destino: los dados que saquen 6 se repiten (una sola vez)
  if (op && repiteSeises.some(f => f(op)) && dice.includes(6)) { dice = dice.map(v => v === 6 ? die() : v); notes.push("sabotaje"); }
  // Tortura mental: los críticos se repiten (una sola vez, antes de las repeticiones del arma)
  if (op && rival && repiteCriticos.some(f => f(op, rival)) && dice.some(v => v !== 1 && v >= cd)) { dice = dice.map(v => v !== 1 && v >= cd ? die() : v); notes.push("tortura"); }
  const repite = manual ? ["Relentless", "Ceaseless", "Balanced"].find(r => regla(rules, r)) : null;
  if (manual) { /* lo decide el jugador */ }
  else if (regla(rules, "Relentless")) {
    dice = dice.map((v, i) => { if (!repetible(v)) return v; rerolled.push(i); return die(); });
    if (rerolled.length) notes.push("relentless");
  } else if (regla(rules, "Ceaseless")) {
    const fails = dice.filter(repetible);
    if (fails.length) {
      const counts = {}; fails.forEach(v => counts[v] = (counts[v] || 0) + 1);
      const pick = +Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      dice = dice.map((v, i) => { if (v !== pick) return v; rerolled.push(i); return die(); });
      notes.push("ceaseless");
    }
  } else if (regla(rules, "Balanced")) {
    const i = dice.findIndex(repetible);
    if (i >= 0) { dice[i] = die(); rerolled.push(i); notes.push("balanced"); }
  }
  // Fuerza en el Número (Marea Skaven): un dado que sacó 1, si ninguna otra regla lo repitió
  const uno = !manual && regla(rules, "Numbers*") ? dice.findIndex((v, i) => v === 1 && repetible(v) && !rerolled.includes(i)) : -1;
  if (uno >= 0) { dice[uno] = die(); rerolled.push(uno); notes.push("numeroSK"); }
  const c = clasificarAtaque(dice, hit, rules, acc);
  return { dice, crit: c.crit, norm: c.norm, acc, rerolled, notes: [...notes, ...c.notes], ...(uno >= 0 ? { numero: true } : {}), ...(repite && dice.some(repetible) ? { porRepetir: { regla: repite, puede: dice.map(repetible) } } : {}) };
}

// Vuelve a contar una tirada de ataque (rollAttack) cuyos dados han cambiado: repeticiones, dados del destino…
export const recontar = (tirada, hit, rules) => Object.assign(tirada, clasificarAtaque(tirada.dice, hit, rules, tirada.acc || 0));

// Dados de defensa: 3 (menos los que quite Penetración); a cubierto, uno es un éxito normal
// guardado sin tirarlo.
export function rollDefence(save, cover, die = d6, dados = 3) {
  const rolled = Array.from({length: Math.max(0, dados - (cover ? 1 : 0))}, () => die());
  return { ...clasificarDefensa(rolled, save, cover), dice: rolled, cover };
}
export function clasificarDefensa(dice, save, cover) {
  const crit = dice.filter(v => v === 6).length;
  let norm = dice.filter(v => v !== 6 && v !== 1 && v >= save).length;
  if (cover) norm += 1;   // banked cover save
  return { crit, norm };
}

// Rompealmas* (Mandrágoras): el defensor no salva con su Salvación sino con su LPA: es éxito un resultado igual o menor que ella,
// el 1 siempre es crítico y el 6 siempre falla. Tiene prioridad sobre las reglas que cambian qué dados salvan (Robustos…).
export const esRompealmas = w => !!w && (w.rules || []).includes("Soulstrike*");
// Cómo salva `b` contra el arma `w`: { lpa (o null: salva normal), save, exito(v), critico(v) }. Lo usan la tirada y todo lo que
// enseña los dados de defensa (ventanas, escena de combate).
// cubierto: va a guardar una salvación por cobertura (¡A cubierto! de los Rastreadores le mejora la Salvación)
export function salvaCon(w, b, cubierto = false) {
  // w.mantoSalva: Salvación mejor contra este disparo si no guarda una salvación por cobertura (Manto de Espejismo)
  const save = Math.max(2, effSave(b) - (!cubierto && w && w.mantoSalva || 0) - (cubierto ? mejoraConCobertura.reduce((n, f) => n + (f(b) || 0), 0) : 0));
  if (!esRompealmas(w)) return { lpa: null, save, exito: v => v === 6 || (v !== 1 && v >= save), critico: v => v === 6 };
  const lpa = Math.max(1, Math.min(5, b.apl ?? 4));
  return { lpa, save, exito: v => v <= lpa, critico: v => v === 1 };
}

// Lo que queda sin bloquear si el defensor reparte sus éxitos para recibir el menor daño:
// normal bloquea normal; crítico bloquea normal o crítico; dos normales bloquean un crítico.
export function bloquear(aN, aC, dN, dC, dmgN, dmgC) {
  let mejor = { n: aN, c: aC, dmg: aN * dmgN + aC * dmgC };
  for (let x = 0; x <= Math.min(dC, aC); x++) {                 // críticos sobre críticos
    const restoDC = dC - x, critsVivos = aC - x;
    for (let y = 0; y <= Math.min(critsVivos, Math.floor(dN / 2)); y++) {   // pares de normales sobre críticos
      const c = critsVivos - y, n = Math.max(0, aN - (dN - 2 * y) - restoDC);
      const dmg = n * dmgN + c * dmgC;
      if (dmg < mejor.dmg) mejor = { n, c, dmg };
    }
  }
  return mejor;
}

// Impactar: 1 peor si está lesionado o tiene una ficha de Quemar mente (no se acumulan)
// Reglas que empeoran Impactar en 1 sin acumularse con estar lesionado ni con Quemar mente (p. ej. Contagio): (op) => true
export const empeoraImpactar = [];
// Reglas que no dejan que Impactar sea peor que un número (Paloz de jefe): (op) => ese número o null
export const topeImpactar = [];
// Reglas que hacen ignorar solo el cambio de Impactar por estar lesionado (Vínculos de unidad): (op, arma) => true
export const ignoraLesionImpactar = [];
export function effHit(op, w) {
  if (w.inercia) return Math.max(2, Math.min(6, w.hit));      // Amortiguador de inercia (Ojo preciso): nada se lo empeora
  const v = Math.max(2, Math.min(6, w.hit + ((penalizaLesion(op) && !ignoraLesionImpactar.some(f => f(op, w))) || op.quemarMente || empeoraImpactar.some(f => f(op)) ? 1 : 0)));
  return topeImpactar.reduce((m, f) => Math.min(m, f(op) || 6), v);
}
// Furia asesina (Expoliagores Impíos): con ficha está lesionado (rasgos().lesionFuria); el Combatiente no puede estarlo (sinLesion)
export function isInjured(op) { const r = rasgos(op); return !r.sinLesion && (!!r.lesionFuria || op.wounds < op.maxW/2); }
// Reglas que bajan el Movimiento (p. ej. un ardid): (op) => pulgadas menos; nunca baja de 4″
export const reduceMove = [];
// Reglas que hacen ignorar solo el cambio de Movimiento por estar lesionado (Pintura de guerra): (op) => true
export const ignoraLesionMove = [];
// Reglas que suman Movimiento (p. ej. un Asterismo): (op) => pulgadas más, después de los cambios anteriores
export const sumaMove = [];
export function effMove(op) {
  const base = penalizaLesion(op) && !ignoraLesionMove.some(f => f(op)) ? Math.max(4, op.move-2) : op.move, menos = reduceMove.reduce((a, f) => a + (f(op) || 0), 0);
  return (menos ? Math.max(4, base - menos) : base) + sumaMove.reduce((a, f) => a + (f(op) || 0), 0);
}
// Reglas que hacen ignorar los cambios por estar lesionado (p. ej. un ardid): (op) => true si lo ignora
// Reglas que suman pulgadas a la distancia de Cargar (p. ej. Tambores de guerra): (op) => pulgadas más
export const bonoCarga = [];
// Reglas que suman pulgadas a la distancia de Correr (Marea de Celeridad): (op) => pulgadas más
export const bonoCorrer = [];
export const ignoraLesion = [];
export const penalizaLesion = op => isInjured(op) && !ignoraLesion.some(f => f(op));
// Reglas que cambian la defensa ya tirada (p. ej. un ardid): (dfn, defensor, w) => dfn nueva o null
export const ajustesDefensa = [];
// Efectos de acciones únicas que hacen repetir dados al tirarlos (src/ui/unicas.js):
// repiteSeises(atacante) -> los 6 del ataque se repiten; repiteDefensa(defensor) -> los fallos de la defensa se repiten
export const repiteSeises = [];
// Reglas que bajan el daño de un dado de ataque normal de 3 o más contra un agente (src/ui/ardides.js): (defensor, daño) -> cuánto
export const reduceNormal = [];
export const bajaNormal = (b, dmg) => dmg >= 3 ? reduceNormal.reduce((s, f) => s + (f(b, dmg) || 0), 0) : 0;
// Reglas que bajan el daño de un dado de ataque crítico contra un agente (Marea de Unidad): (defensor, daño) -> cuánto
export const reduceCritico = [];
// Reglas que bajan una sola vez en todo el disparo el daño que recibe un agente, sea de un dado normal o crítico (Asegurar restos):
// (defensor, what) => cuánto
export const reduceUnaVez = [];
export const bajaCritico = (b, dmg) => reduceCritico.reduce((s, f) => s + (f(b, dmg) || 0), 0);
// Reglas que cambian los dados de un combate recién tirado (Resguardo hexagrámico): (est) => void
export const ajustesCombate = [];
// Reglas por las que quien contraataca resuelve primero (Fortaleza guarnecida): (atacante, defensor) => true
export const defensorPrimero = [];
export const repiteDefensa = [];
// Reglas que ignoran el daño de dados de ataque normales que iban a herir (Agilidad aérea): (defensor, cuántos dados normales entran, what,
// die) => { ignora: cuántos, nota } | null. Lo que tiren se guarda en `what`, para que al volver a resolver salga lo mismo.
export const ignoraDadoNormal = [];
// Partidas en línea: reglas que ignoran parte del daño normal de un disparo sin preguntar (ficha de Cabreado de la Peña de Noblez):
// (defensor, daño de los dados normales, what, die) => { ignora, nota } | null
export const aguantaDisparo = [];
// Lo mismo en un combate, con cada golpe: (est, quién golpea, op, daño, die) => { dmg: el nuevo, paso: lo que se apunta } | null
export const aguantaGolpe = [];
// Reglas que obligan al atacante a repetir sus éxitos críticos (Tortura mental): (atacante, rival) => true
export const repiteCriticos = [];
// Reglas que repiten los dados de defensa de UN mismo resultado (Hiperescudos del Círculo Canóptico):
// (defensor, dados, salvación, what, exito(v)) => el resultado que se repite, o null
export const repiteDefensaValor = [];
// Rasgos de un agente en combate y defensa que dan sus reglas (tácticas, fichas): (op) => { duelista, sinChoque, aura }
export const reglasOp = [];
export const rasgos = op => reglasOp.reduce((r, f) => Object.assign(r, f(op) || {}), {});
// Reglas que hacen ignorar Saturación al disparar contra un agente: (blanco) => true
export const ignoraSaturacion = [];
// Reglas que empeoran la Penetración x contra un agente (Escudo de escamas del Filo del Clan): (blanco, críticos guardados) => cuánto
export const mermaPenetracion = [];
// Reglas que dan una segunda oportunidad al ir a quedar incapacitado (Semilla de renacimiento, una vez por batalla):
// (agente) => true si la tiene. op.semillaUsada marca que ya se gastó. Se tira 1D6 con el mismo `die` de la tirada
// (así los dos navegadores de una partida en línea llegan al mismo resultado): 4+ y se queda con 1 herida.
export const renaceDe = [];
export const puedeRenacer = op => !!op && !op.semillaUsada && (renaceDe.some(f => f(op)) || renaceSeguro.some(f => f(op)));
// Reglas que, la primera vez en la batalla, dejan al agente con 1 herida sin tirar (Rudo veterano): (agente) => true
export const renaceSeguro = [];
export const seguro = op => renaceSeguro.some(f => f(op));
// Reglas que se salvan con otro resultado (Reliquia del Santo Rey: 3+): (agente) => el mínimo, o null
export const renaceUmbral = [];
export const umbralRenace = op => renaceUmbral.reduce((m, f) => Math.min(m, f(op) || 9), 9) % 9 || 4;
export const renaceCon = (v, op = null) => v >= (op ? umbralRenace(op) : 4);
// Salvación efectiva (p. ej. Cohortes ordenadas): la mejor entre la base y la que den las reglas: (agente) => número o null
export const ajustesSalvacion = [];
// Reglas que empeoran la Salvación de un agente (Marchitar de la Marea Skaven): (agente) => cuánto
export const empeoraSalvacion = [];
export const effSave = op => { const v = ajustesSalvacion.reduce((m, f) => { const v = f(op); return typeof v === "number" ? Math.min(m, v) : m; }, op.save), mal = empeoraSalvacion.reduce((n, f) => n + (f(op) || 0), 0);
  return mal ? Math.min(6, v + mal) : v; };
// Reglas que mejoran la Salvación solo si guarda una salvación por cobertura: (defensor) => cuánto
export const mejoraConCobertura = [];
// Lo mismo para quien solo tiene el arma y el blanco: ¿guardará su cobertura contra esta arma?
export const guardaCobertura = (w, b, cubierto) => !!cubierto && !(regla(w.rules, "Saturate") && !ignoraSaturacion.some(f => f(b)));
// Reglas que actúan al terminar un combate (Mordisco): f(est, die); pueden quitar heridas con danarVida
export const trasCombate = [];
// Reglas por las que quien cae en un combate aún golpea con uno de sus éxitos sin resolver (Peleador del Bulldôzer): (agente) => true
export const ultimoGolpe = [];
// Quita `dmg` heridas al agente i (0 o 1) del combate `est`; si iba a quedar incapacitado y puede renacer, tira 1D6.
// Devuelve el resultado de la semilla ({ dado, ok }) o null.
// Furia asesina en un combate: con ficha, un golpe crítico (con daño) o el segundo golpe normal lo incapacita y el daño
// no lo mata; sin ficha, el daño que lo mataría le deja 1 herida, gana la ficha y se descartan todos los dados que quedan.
// El suceso queda en est.furiaEv ({ i, tipo: 'gana' | 'incapacita' }) para el paso del registro.
function danarFuria(est, i, dmg, con) {
  const v = est.vida[i];
  if (v.furia) {
    let inca = false;
    if (dmg > 0) { if (con === "crit") inca = true; else { v.furiaGolpes = (v.furiaGolpes || 0) + 1; inca = v.furiaGolpes >= 2; } }
    if (inca) { v.wounds = 0; v.alive = false; est.furiaEv = { i, tipo: "incapacita" }; }
    else v.wounds = Math.max(1, v.wounds - dmg);
    return;
  }
  if (v.wounds - dmg <= 0) {
    v.wounds = 1; v.furia = true; v.furiaGolpes = 0; est.furiaEv = { i, tipo: "gana" };
    for (const p of est.pools) { p.crit = 0; p.norm = 0; }
  } else v.wounds -= dmg;
}
export function danarVida(est, i, dmg, die = est.die, con = null) {
  if (est.rasgos && est.rasgos[i].furia) { danarFuria(est, i, dmg, con); return null; }
  const v = est.vida[i], rudo = est.rudo && est.rudo[i];   // Rudo veterano ya usado en este combate: no cae en lo que queda de acción
  v.wounds = Math.max(rudo ? 1 : 0, v.wounds - dmg);
  if (v.wounds > 0) return null;
  v.alive = false;
  if (!die || v.semillaUsada || !puedeRenacer({ ...est.ops[i], semillaUsada: false })) return null;
  if (seguro(est.ops[i])) {   // Rudo veterano: 1 herida y se descartan todos los dados que quedaban, de los dos lados
    v.semillaUsada = true; v.wounds = 1; v.alive = true;
    est.rudo = est.rudo || [false, false]; est.rudo[i] = true;
    for (const p of est.pools) { p.crit = 0; p.norm = 0; }
    return { dado: null, ok: true, rudo: true };
  }
  const dado = die(), ok = renaceCon(dado, est.ops[i]);
  v.semillaUsada = true;
  if (ok) { v.wounds = 1; v.alive = true; }
  return { dado, ok };
}
// Al terminar un combate: las reglas de después de luchar (Mordisco)
export function cerrarCombate(est, die = est.die) { for (const f of trasCombate) f(est, die); }

/* ---------- Shoot ---------- */
// One shot, `what` = {by, at, w: weapon key, acc: Accurate dice, obsc: obscured, cover}:
// the attack and defence dice and the damage. The shooter `a` and target `b` aren't changed.
// Null if the weapon isn't one of the shooter's ranged weapons.
// selfDmg: daño que se hace el tirador con un arma de Sobrecalentamiento.
export function shootRoll(what, a, b, die = d6) {
  const w = WPN[what.w] && armaPara(WPN[what.w], a, b, "disparo");
  if (!w || w.type !== "R" || !a.weapons.includes(what.w)) return null;
  const hit = effHit(a, w);
  const atk = rollAttack(Math.max(0, w.atk - certera(what, w)), hit, w.rules, die, a, b, false, certera(what, w));
  // un blanco secundario (Área / Ráfaga: what.sec): Sobrecalentamiento ya se tiró en el principal
  return resolverDisparo(what, w, hit, atk, b, die, null, what.sec ? false : null);
}
// Dados de Certera: los del terreno aventajado y los de la regla del arma, guardados como
// éxitos normales sin tirarlos.
// varias Certera juntas (la del arma y la de disparar desde un punto elevado) valen, como mucho, Certera 2
// (what.sinCerteraArma: el arma no la tiene en esta secuencia, p. ej. Instintos de combatiente tras gastar un punto de Comunión)
export const certera = (what, w) => { const p = what.acc | 0, q = what.sinCerteraArma ? 0 : numero(w.rules, "Accurate"); return Math.max(0, Math.min(p && q ? Math.max(q, Math.min(2, p + q)) : p + q, w.atk)); };   // (el arma puede traer ya más de 2: Kauyon)
// Devastadora x, o con distancia ('2" Devastating 2'): {x, dist} (dist: null si no tiene), o null
export function devastadora(rules) {
  for (const r of rules || []) {
    const m = /^(?:(\d+(?:\.\d+)?)" )?Devastating (\d+)$/.exec(r);
    if (m) return { x: +m[2], dist: m[1] ? +m[1] : null };
  }
  return null;
}
// Área x / Ráfaga x: la distancia en pulgadas ('Blast 2"' -> 2), o null
export const distanciaRegla = (rules, nombre) => {
  const r = (rules || []).find(x => x.startsWith(nombre + " "));
  const v = r && parseFloat(r.slice(nombre.length + 1));
  return Number.isFinite(v) ? v : null;
};

// Del ataque ya tirado (y quizá repetido con Repetición de mando) al daño: ofuscado,
// Devastadora, Penetración, Saturación, la defensa (tirada aquí con `die`, o `dfnDados` si ya
// se tiró), bloqueos y Sobrecalentamiento.
export function resolverDisparo(what, w, hit, atk, b, die = d6, dfnDados = null, hotDado = null) {
  const R = w.rules, notes = [...(atk.notes || [])];
  const acc = certera(what, w);
  let aCrit = atk.crit, aNorm = atk.norm + acc;
  if (acc) notes.push(`Accurate ${acc}`);
  if (what.obsc && !w.sinOfuscar) {   // crits become normal, then discard one success (Visión incorpórea: no)
    aNorm += aCrit; aCrit = 0;
    if (notes.includes("punishing")) aNorm--;   // Castigadora pide un crítico guardado, y aquí no se guarda ninguno
    for (const n of ["punishing", "rending", "severe"]) if (notes.includes(n)) notes.splice(notes.indexOf(n), 1);
    for (let i = notes.length - 1; i >= 0; i--) if (String(notes[i]).startsWith("grudge:")) notes.splice(i, 1);
    if (w.filtros) notes.push("filtros");       // Filtros solnegro avanzados (XV26): no descarta el éxito; lo demás del ofuscado sigue
    else { if (aNorm > 0) aNorm--; notes.push("obscured"); }
  } else if (w.holo && !what.obsc && aNorm + aCrit > 0) {   // Contramedidas de oleada holográfica (XV26): un éxito menos, mejor uno normal
    if (aNorm > 0) aNorm--; else aCrit--;
    notes.push("holo");
  }
  // cada crítico guardado: daño inmediato (no se descarta: luego aún se resuelve). Con distancia,
  // ese daño también lo reciben los agentes cercanos al blanco (devArea: la interfaz lo aplica)
  const dv = devastadora(R), dev = dv ? dv.x * aCrit : 0;
  const devArea = dv && dv.dist && dev ? { dist: dv.dist, dmg: dev } : null;
  if (dev) notes.push("devastating:" + dev);
  const saturacion = !!regla(R, "Saturate") && !ignoraSaturacion.some(f => f(b));
  const cover = !!what.cover && !saturacion;
  if (saturacion && what.cover) notes.push("saturate");
  const merma = numero(R, "Piercing") ? Math.min(numero(R, "Piercing"), mermaPenetracion.reduce((n, f) => n + (f(b, aCrit) || 0), 0)) : 0;
  if (merma) notes.push("merma");
  const pen = numero(R, "Piercing") - merma + (aCrit > 0 ? numero(R, "Piercing Crits") : 0);
  if (pen) notes.push("piercing:" + pen);
  const critG = aCrit;      // los que guardó: lo que ya hicieron (Devastadora, Críticos de penetración, Aturdidora, Haz) no cambia
  if (what.sinCriticos && aCrit) { aNorm += aCrit; aCrit = 0; notes.push("robustoRE"); }      // Robusto (Sucesores Recuperadores)
  const salva = salvaCon(w, b, cover), save = salva.save;
  // Rompealmas: `eq` pasa cada dado a su equivalente en una defensa normal (crítico 6, éxito justo, fallo 1): así se clasifica con la
  // misma cuenta y las reglas que miran los dados (ajustesDefensa) siguen valiendo sin conocer esta
  const eq = salva.lpa === null ? null : v => salva.critico(v) ? 6 : salva.exito(v) ? Math.min(5, b.save) : 1;
  const contar = dice => clasificarDefensa(eq ? dice.map(eq) : dice, save, cover);
  if (eq) notes.push("soulstrike:" + salva.lpa);
  const tirados = dfnDados || Array.from({length: Math.max(0, Math.max(0, 3 - pen) - (cover ? 1 : 0))}, () => die());
  let dfn = { ...contar(tirados), dice: tirados, cover };
  // Protección del destino: todos los dados de defensa fallados se repiten (nunca empeora)
  const repiteD = !dfnDados && !sinRepetirDefensa.some(f => f(b));
  if (repiteD && repiteDefensa.some(f => f(b))) {
    const dice = dfn.dice.map(v => salva.exito(v) ? v : die());
    dfn = { ...contar(dice), dice, cover }; notes.push("proteccionDestino");
  }
  if (repiteD) for (const f of repiteDefensaValor) {
    const v = f(b, dfn.dice, save, what, salva.exito);
    if (v == null || !dfn.dice.includes(v)) continue;
    const dice = dfn.dice.map(x => x === v ? die() : x);
    dfn = { ...contar(dice), dice, cover }; notes.push("hiperescudos:" + v);
    break;
  }
  if (dfn.cover) notes.push("cover save banked");
  if (!cover && w.mantoSalva) notes.push("mantoDE");
  if (cover && mejoraConCobertura.some(f => f(b) > 0)) notes.push("mejoraCobertura");      // ¡A cubierto! (Rastreadores)
  // desde terreno aventajado contra un blanco oculto tras terreno ligero: su cobertura mejora (otra salvación guardada, o la suya como
  // crítico): la opción que deje pasar menos daño
  if (dfn.cover && what.alto) {
    const extra = [dfn.norm + 1, dfn.crit], critico = [dfn.norm - 1, dfn.crit + 1], dano = ([n, c]) => bloquear(aNorm, aCrit, n, c, w.dmgN, w.dmgC).dmg;
    [dfn.norm, dfn.crit] = dano(critico) < dano(extra) ? critico : extra; notes.push("cobAlta");
  }
  // (nuevos: los dados se acaban de tirar; al volver a contar unos ya tirados, una regla que quitó un dado no quita otro)
  for (const f of ajustesDefensa) {
    const reales = [], ctx = { aN: aNorm, aC: aCrit, what, die: eq ? () => { const v = die(); reales.push(v); return eq(v); } : die, save, nuevos: !dfnDados, atk };
    const vistos = eq ? { ...dfn, dice: dfn.dice.map(eq) } : dfn, d = f(vistos, b, w, ctx);
    if (!d) continue;
    if (eq && !d.dice && (d.crit ?? dfn.crit) === dfn.crit && (d.norm ?? dfn.norm) === dfn.norm) continue;   // contra Rompealmas no le sirvió (Robustos)
    if (eq && d.dice) d.dice = d.dice.map((v, i) => v === vistos.dice[i] || !reales.length ? dfn.dice[i] : reales.shift());   // los dados que de verdad salieron
    Object.assign(dfn, d); if (d.nota) notes.push(d.nota);
  }
  const rest = bloquear(aNorm, aCrit, dfn.norm, dfn.crit, w.dmgN, w.dmgC);
  // Asquerosamente resistentes (Marines de Plaga): cada dado de ataque que inflige 3 o más tira 1D6 y con 4+ baja 1
  // (rasgos(b).asqueroso === "siempre": Robustez enfermiza, baja 1 sin tirar, sin dejarlo por debajo de 2)
  // (asqueroso como objeto { umbral, soloNormal }: Dones tóxicos del Putrecuerno, solo daño normal y con ese resultado o más)
  const asq = rasgos(b).asqueroso, cfgAsq = asq && typeof asq === "object" ? asq : null;
  if (asq && rest.dmg > 0) {
    const dados = (w.dmgN >= 3 ? rest.n : 0) + (w.dmgC >= 3 && !(cfgAsq && cfgAsq.soloNormal) ? rest.c : 0);
    let k = 0;
    if (asq === "siempre") k = dados;
    else {
      what.asqDados = what.asqDados || [];
      while (what.asqDados.length < dados) what.asqDados.push(die());
      k = what.asqDados.slice(0, dados).filter(v => v >= (cfgAsq ? cfgAsq.umbral : 4)).length;
    }
    if (k) { rest.dmg -= k; notes.push("asqueroso:" + k); }
  }
  const baja = bajaNormal(b, w.dmgN);     // Estandarte del rebaño
  if (baja && rest.n > 0) { rest.dmg -= Math.min(baja, w.dmgN) * rest.n; notes.push("estandarte"); }
  const bajaC = rest.c > 0 ? bajaCritico(b, w.dmgC) : 0;   // Marea de Unidad
  if (bajaC) { rest.dmg -= Math.min(bajaC, w.dmgC) * rest.c; notes.push("unidad"); }
  // Aura de hierro (una vez por batalla): ignora el daño de un dado de ataque normal
  // (what.aura: la respuesta del jugador a la ventana; sin ella, se aplica sola, p. ej. en línea o la IA)
  const auraPosible = !!rasgos(b).aura && rest.n > 0;
  const aura = auraPosible && what.aura !== false ? w.dmgN : 0;
  if (aura) { rest.dmg -= aura; notes.push("aura"); }
  for (const f of ignoraDadoNormal) {
    const n = rest.n - (aura ? 1 : 0), v = n > 0 && w.dmgN > 0 ? f(b, n, what, die) : null;
    if (v) { rest.dmg -= Math.min(rest.dmg, (v.ignora || 0) * w.dmgN); if (v.nota) notes.push(v.nota); }
  }
  for (const f of aguantaDisparo) {
    const v = rest.n > 0 && rest.dmg > 0 ? f(b, Math.min(rest.dmg, rest.n * w.dmgN), what, die) : null;
    if (v) { rest.dmg -= Math.min(rest.dmg, v.ignora); if (v.nota) notes.push(v.nota); }
  }
  let selfDmg = 0, hotV = null;
  if (regla(R, "Hot") && hotDado !== false) {   // tras disparar: 1D6; si sale menos que Impactar, el tirador recibe el doble
    hotV = hotDado ?? die();                    // (false: blanco secundario, ya se tiró en el principal)
    if (hotV < hit) { selfDmg = hotV * 2; notes.push("hot:" + selfDmg); }
  }
  // atkN/atkC: los éxitos del ataque que llegan a la defensa (para explicar decisiones)
  // critDano: algún crítico hizo daño (Devastadora o sin bloquear): Quemar mente
  // Semilla de renacimiento: si el daño lo incapacita, 1D6 (guardado en `what` para no tirar otro al repetir la resolución)
  const unaVez = Math.min(dev + rest.dmg, reduceUnaVez.reduce((m, f) => Math.max(m, f(b, what) || 0), 0));
  if (unaVez > 0) notes.push("restosRE");
  let dmgTotal = dev + rest.dmg - Math.max(0, unaVez), semilla = null, furia = null;
  // Furia asesina: sin ficha, el daño que lo mataría le deja 1 herida y gana la ficha ('gana'); con ficha solo lo
  // incapacitan un daño crítico o el daño normal de 2 o más dados ('incapacita'); el resto del daño no lo mata.
  const fr = rasgos(b).furia;
  if (fr === "con") {
    if (dev > 0 || (rest.c > 0 && w.dmgC > 0) || (rest.n >= 2 && w.dmgN > 0)) { dmgTotal = b.wounds; furia = "incapacita"; }
    else dmgTotal = Math.min(dmgTotal, b.wounds - 1);
  } else if (fr === "sin" && dmgTotal >= b.wounds && dmgTotal > 0) { dmgTotal = b.wounds - 1; furia = "gana"; }
  if (!furia && dmgTotal >= b.wounds && dmgTotal > 0 && puedeRenacer(b)) {
    if (seguro(b)) semilla = { dado: null, ok: true, rudo: true };
    else {
      if (what.semillaDado == null) what.semillaDado = die();
      semilla = { dado: what.semillaDado, ok: renaceCon(what.semillaDado, b) };
    }
    if (semilla.ok) dmgTotal = b.wounds - 1;
  }
  return { w, hit, atk, dfn, dmg: dmgTotal, semilla, furia, notes, selfDmg, pen, cover, salva, sinBloquear: { n: rest.n, c: rest.c }, hotDado: hotV, atkN: aNorm, atkC: aCrit, critG, dev, devArea, aura: !!aura, auraPosible,
    critDano: dev > 0 || rest.c > 0 };
}

/* ---------- Fight ---------- */
// The melee weapon an operative fights with: its chosen one if that is melee, else its
// first melee weapon, else a knife.
export const meleeKey = op => WPN[op.weapon] && WPN[op.weapon].type === "M" ? op.weapon
  : op.weapons.find(k => WPN[k] && WPN[k].type === "M") || "knife";

// El combate paso a paso. Los dos tiran; luego, empezando por el atacante, se turnan para
// resolver un dado: golpear (hace su daño) o bloquear un dado del rival (normal con normal,
// crítico con normal o crítico; contra un arma Brutal solo se bloquea con críticos). Choque: la
// primera vez que se golpea con un crítico, se descarta también un éxito del rival. Escudo: cada
// bloqueo anula dos éxitos sin resolver del rival (contra: una lista de dos).
export function iniciarCombate(what, a, b, die = d6) {
  const ok = (op, k) => WPN[k] && WPN[k].type === "M" && (k === "knife" || op.weapons.includes(k) || op.weapons.includes(WPN[k].bocajarro));   // bocajarro: Descarga a bocajarro (Rastreadores)
  if (!ok(a, what.wa) || !ok(b, what.wb)) return null;
  const wa = armaPara(WPN[what.wa], a, b, "combate"), wb = armaPara(WPN[what.wb], b, a, "contraataque");
  const hitA = effHit(a, wa), hitB = effHit(b, wb);
  // Certera x: x dados guardados como éxitos normales sin tirarlos (acc)
  const acc = [wa, wb].map(w => Math.min(numero(w.rules, "Accurate"), w.atk));
  const primero = defensorPrimero.some(f => f(a, b)) ? 1 : 0;
  const m = what.manual || [];             // las repeticiones del arma las decide el jugador (fuera de línea)
  const ra = rollAttack(wa.atk - acc[0], hitA, wa.rules, die, a, b, !!m[0], acc[0]), rb = rollAttack(wb.atk - acc[1], hitB, wb.rules, die, b, a, !!m[1], acc[1]);
  const rg = [rasgos(a), rasgos(b)], conFuria = (o, r) => r.furia ? { furia: !!o.furia, furiaGolpes: o.furiaGolpes || 0 } : {};
  return { wa, wb, hitA, hitB, ra, rb, acc, ops: [a, b], rasgos: rg, usado: {}, oponenteUsado: [!b.ready, !a.ready],
    vida: [{ wounds: a.wounds, alive: a.alive, ...(a.semillaUsada ? { semillaUsada: true } : {}), ...conFuria(a, rg[0]) },
           { wounds: b.wounds, alive: b.alive, ...(b.semillaUsada ? { semillaUsada: true } : {}), ...conFuria(b, rg[1]) }], die,
    pools: [{ crit: ra.crit, norm: ra.norm + acc[0], w: wa, shock: false }, { crit: rb.crit, norm: rb.norm + acc[1], w: wb, shock: false }],
    turno: primero, primero, pasos: [], fin: ra.crit + ra.norm + acc[0] + rb.crit + rb.norm + acc[1] === 0 };
}
// Quién resuelve primero: el atacante, salvo que una regla se lo dé al defensor (est.primero = 1: Fortaleza guarnecida) o que a
// quien le toca no le queden éxitos
export function primerTurno(est) {
  const k = est.primero || 0;
  return est.pools[k].crit + est.pools[k].norm > 0 ? k : 1 - k;
}
// iniciarCombate con los ajustes de las reglas (Resguardo hexagrámico): lo que usa la partida
export function empezarCombate(what, a, b, die = d6) {
  const est = iniciarCombate(what, a, b, die);
  if (!est) return null;
  for (const f of ajustesCombate) f(est);
  const q = k => est.pools[k].crit + est.pools[k].norm;
  est.fin = q(0) + q(1) === 0;
  if (!est.fin) est.turno = primerTurno(est);
  return est;
}
// Lo que puede hacer el que tiene el turno: [{tipo: "golpe", con}, {tipo: "bloqueo", con, contra}]
export function opcionesCombate(est) {
  const p = est.pools[est.turno], q = est.pools[1 - est.turno], out = [];
  const soloCriticos = !!regla(q.w.rules, "Brutal");
  if (p.crit > 0) out.push({ tipo: "golpe", con: "crit" });
  if (p.norm > 0) out.push({ tipo: "golpe", con: "norm" });
  if (est.sinBloqueos || p.w.bocajarro) return out;   // Apalizar (Peña de Noblez): en este combate nadie bloquea. Descarga a bocajarro: él no bloquea
  if (p.crit > 0 && q.crit > 0) out.push({ tipo: "bloqueo", con: "crit", contra: "crit" });
  if (p.crit > 0 && q.norm > 0) out.push({ tipo: "bloqueo", con: "crit", contra: "norm" });
  // Duelistas: un éxito normal puede bloquear un crítico sin resolver (salvo contra Brutal)
  if (est.rasgos && est.rasgos[est.turno].duelista && p.norm > 0 && q.crit > 0 && !soloCriticos) out.push({ tipo: "bloqueo", con: "norm", contra: "crit" });
  if (p.norm > 0 && q.norm > 0 && !soloCriticos) out.push({ tipo: "bloqueo", con: "norm", contra: "norm" });
  // Hojas custodias (Caballeros Grises): una vez en el combate, un bloqueo para dos éxitos normales o, con uno normal, un crítico
  if (est.hojas && est.hojas[est.turno] === true) {
    if (p.norm > 0 && q.norm >= 2 && !soloCriticos) out.push({ tipo: "bloqueo", con: "norm", contra: ["norm", "norm"], hojas: true });
    if (p.crit > 0 && q.norm >= 2) out.push({ tipo: "bloqueo", con: "crit", contra: ["norm", "norm"], hojas: true });
    if (p.norm > 0 && q.crit > 0 && !soloCriticos && !(est.rasgos && est.rasgos[est.turno].duelista)) out.push({ tipo: "bloqueo", con: "norm", contra: "crit", hojas: true });
  }
  // Escudo tosco* (Marea Skaven): lo mismo, pero solo con su primer bloqueo del combate
  if (regla(p.w.rules, "Shield*") || (regla(p.w.rules, "Crude Shield*") && !est.pasos.some(x => x.quien === est.turno && x.tipo === "bloqueo"))) {
    if (p.crit > 0 && q.crit >= 2) out.push({ tipo: "bloqueo", con: "crit", contra: ["crit", "crit"] });
    if (p.crit > 0 && q.crit >= 1 && q.norm >= 1) out.push({ tipo: "bloqueo", con: "crit", contra: ["crit", "norm"] });
    if (p.crit > 0 && q.norm >= 2) out.push({ tipo: "bloqueo", con: "crit", contra: ["norm", "norm"] });
    if (p.norm > 0 && q.norm >= 2 && !soloCriticos) out.push({ tipo: "bloqueo", con: "norm", contra: ["norm", "norm"] });
  }
  return out;
}
export function aplicarCombate(est, op) {
  const i = est.turno, p = est.pools[i], q = est.pools[1 - i], rival = est.vida[1 - i];
  p[op.con]--;
  if (op.tipo === "golpe") {
    let dmg = op.con === "crit" ? p.w.dmgC : p.w.dmgN, aura = false;
    if (p.plus1 && !p.plus1Usado) { p.plus1Usado = true; dmg = Math.max(dmg, Math.min(7, dmg + 1)); }   // Asalto de choque: +1 de daño, hasta 7
    const bajo = {}, antesBaja = dmg;   // qué regla del rival bajó el daño de este dado: lo enseña el duelo en pantalla (src/ui/pelea.js)
    if (op.con === "norm" && est.ops) dmg = Math.max(0, dmg - bajaNormal(est.ops[1 - i], dmg));   // Estandarte del rebaño
    if (op.con === "crit" && est.ops) dmg = Math.max(0, dmg - bajaCritico(est.ops[1 - i], dmg));   // Marea de Unidad
    if (dmg < antesBaja) bajo.baja = antesBaja - dmg;
    const rr = est.rasgos ? est.rasgos[1 - i] : {}, u = est.usado || (est.usado = {});
    // Aura de hierro: ignora el daño de un dado normal, una vez por batalla
    if (rr.aura && op.aura !== false && op.con === "norm" && dmg > 0 && !u["aura" + (1 - i)]) { u["aura" + (1 - i)] = true; dmg = 0; aura = true; }
    // Asterismo Quetzl: el primer éxito normal que daña a un Saurio o Kroxigor (por PI) inflige 1 menos
    if (rr.quetzl && op.con === "norm" && dmg > 0 && !u["quetzl" + (1 - i)]) { u["quetzl" + (1 - i)] = true; dmg -= 1; bajo.quetzl = true; if (rr.gastarQuetzl && est.ops) rr.gastarQuetzl(est.ops[1 - i]); }
    // Asquerosamente resistentes: un dado que inflige 3 o más contra un Marine de Plaga baja 1 con 4+ en 1D6 (Robustez enfermiza: siempre)
    const cfgAsq = rr.asqueroso && typeof rr.asqueroso === "object" ? rr.asqueroso : null;
    if (rr.asqueroso && !op.asq && dmg >= 3 && (!cfgAsq || op.con === "norm")
      && (rr.asqueroso === "siempre" || est.die)) {
      const v = rr.asqueroso === "siempre" ? null : est.die(), min = cfgAsq ? cfgAsq.umbral : 4, ok = v === null || v >= min;
      if (ok) dmg -= 1;
      bajo.asqueroso = { v, min, ok };
    }
    if (op.menos) dmg = Math.max(0, dmg - op.menos);   // un ardid baja el daño de este dado (Todo es polvo: normal; Túnicas arcanas: crítico)
    if (op.sumar) dmg += op.sumar;                     // un ardid suma daño a este golpe (Veneno agresivo)
    if (op.mas) dmg += op.mas;                         // Furia animal
    for (const f of aguantaGolpe) { const v = f(est, i, op, dmg, est.die); if (v) { dmg = v.dmg; Object.assign(bajo, v.paso); } }
    // Machacar* (Demoledor de los Mántifex): cada golpe, desempate con 1D6; con 1 más si el rival tiene 9 Heridas o menos en su ficha.
    // Si gana, suma la diferencia (3 como mucho)
    let machaca = null;
    if (regla(p.w.rules, "Crush*") && est.die) {
      const bono = est.ops && est.ops[1 - i].maxW <= 9 ? 1 : 0;
      let x = 0, y = 0;
      for (let k = 0; k < 20 && x === y; k++) { x = est.die() + bono; y = est.die(); }
      machaca = { yo: x, rival: y, bono, mas: Math.max(0, Math.min(3, x - y)) };
      dmg += machaca.mas;
    }
    const semilla = danarVida(est, 1 - i, dmg, est.die, op.con), furia = est.furiaEv || null;
    est.furiaEv = null;
    // Engullir* (Red Terror): tras cada golpe crítico tira 1D6; si supera las heridas que le quedan al rival, lo incapacita y él las recupera
    let traga = null;
    if (op.con === "crit" && regla(p.w.rules, "Swallow Whole*") && est.die && rival.alive && est.ops) {
      const v = est.die(), ok = v > rival.wounds;
      if (ok) { rival.wounds = 0; rival.alive = false; est.vida[i].wounds = Math.min(est.ops[i].maxW, est.vida[i].wounds + v); }
      traga = { v, ok, quedaban: ok ? null : rival.wounds };
    }
    let choque = false;
    if (op.con === "crit" && !p.shock && regla(p.w.rules, "Shock") && !rr.sinChoque) {
      p.shock = true; choque = true;
      if (q.norm > 0) q.norm--; else if (q.crit > 0) q.crit--;
    }
    // Sangre ácida (equipo de los Mántifex): cada dado que le hace daño tira 1D6; con 5+, 1 de daño a quien golpeó
    let acida = null;
    if (rr.acida && dmg > 0 && est.die) { const v = est.die(); acida = { v, ok: v >= 5 }; if (acida.ok) { const s = danarVida(est, i, 1), f = est.furiaEv; est.furiaEv = null; if (s) acida.semilla = s; if (f) acida.furia = f.tipo; } }
    est.pasos.push({ quien: i, ...op, dmg, choque, aura, ...bajo, ...(semilla ? { semilla } : {}), ...(furia ? { furia: furia.tipo } : {}), ...(machaca ? { machaca } : {}), ...(acida ? { acida } : {}), ...(traga ? { traga } : {}) });
    // Cazador sensorial (Triturador): contra un agente usado, tras el primer golpe crítico de la secuencia, resuelve otro
    // éxito como golpe, antes que el rival (cuando hay un crítico guardado lo prefiere)
    if (op.con === "crit" && regla(p.w.rules, "Sensory") && est.oponenteUsado && est.oponenteUsado[i] && !u["sens" + i] && rival.alive && p.crit + p.norm > 0) {
      u["sens" + i] = true;
      aplicarCombate(est, { tipo: "golpe", con: p.crit > 0 ? "crit" : "norm", sensorial: true });
    }
    // Peleador: si este golpe lo incapacita, antes de caer golpea él con un éxito que le quedaba (el que más daño hace)
    if (!rival.alive && est.ops && est.vida[i].alive && q.crit + q.norm > 0 && !u["ult" + (1 - i)] && ultimoGolpe.some(f => f(est.ops[1 - i]))) {
      u["ult" + (1 - i)] = true; est.turno = 1 - i;
      aplicarCombate(est, { tipo: "golpe", con: q.crit > 0 && (q.w.dmgC >= q.w.dmgN || !q.norm) ? "crit" : "norm", ultimo: true });
    }
    // Maestría némesis (Duelista de los Caballeros Grises): una vez, resuelve otro éxito como golpe antes que el rival
    const rp = est.rasgos ? est.rasgos[i] : {};
    if (rp.maestria && !op.maestria && !u["maes" + i] && est.vida[1 - i].alive && p.crit + p.norm > 0) {
      u["maes" + i] = true;
      if (typeof rp.maestria === "function") rp.maestria();   // gasta la habilidad (src/ui/caballeros.js)
      aplicarCombate(est, { tipo: "golpe", con: p.crit > 0 ? "crit" : "norm", maestria: true });
    }
  } else {
    for (const c of [].concat(op.contra)) q[c]--;
    if (op.hojas) est.hojas[i] = "usada";
    est.pasos.push({ quien: i, ...op });
  }
  const quedan = k => est.pools[k].crit + est.pools[k].norm > 0;
  est.fin = !est.vida[0].alive || !est.vida[1].alive || (!quedan(0) && !quedan(1));
  if (!est.fin) est.turno = quedan(1 - i) ? 1 - i : i;   // se alternan; si el otro no tiene dados, sigue
}
// La decisión automática (IA, partidas en línea): rematar si puede; si el rival puede matarlo
// con lo que le queda, bloquear su dado más dañino; si no, golpear con el mejor dado.
export function decisionCombate(est) {
  const i = est.turno, p = est.pools[i], q = est.pools[1 - i], yo = est.vida[i], rival = est.vida[1 - i];
  const ops = opcionesCombate(est);
  const dano = (pool, con) => [].concat(con).reduce((s, c) => s + (c === "crit" ? pool.w.dmgC : pool.w.dmgN), 0);
  const mata = ops.filter(o => o.tipo === "golpe" && dano(p, o.con) >= rival.wounds);
  if (mata.length) return mata.find(o => o.con === "norm") || mata[0];
  const peligro = q.crit * q.w.dmgC + q.norm * q.w.dmgN >= yo.wounds;
  const bloqueos = ops.filter(o => o.tipo === "bloqueo");
  if (peligro && bloqueos.length) {
    // quitar el dado que más daño hace, gastando el dado propio más barato
    return bloqueos.sort((x, y) => dano(q, y.contra) - dano(q, x.contra) || (x.con === "norm" ? -1 : 1))[0];
  }
  return ops.find(o => o.tipo === "golpe" && o.con === "crit") || ops.find(o => o.tipo === "golpe") || ops[0];
}

// One fight, `what` = {by, at, wa, wb: the two melee weapon keys}, resuelto con decisiones
// automáticas. Returns the dice, the steps and both operatives' wounds and alive afterwards;
// `a` and `b` aren't changed. Null for a weapon that isn't the operative's (a knife always is).
export function fightRoll(what, a, b, die = d6) {
  const est = iniciarCombate(what, a, b, die);
  if (!est) return null;
  let guard = 0;
  while (!est.fin && guard++ < 60) {
    const ops = opcionesCombate(est);
    if (!ops.length) { est.turno = 1 - est.turno; if (!opcionesCombate(est).length) break; continue; }
    aplicarCombate(est, decisionCombate(est));
  }
  cerrarCombate(est, die);
  return { wa: est.wa, wb: est.wb, hitA: est.hitA, hitB: est.hitB, ra: est.ra, rb: est.rb,
           a: est.vida[0], b: est.vida[1], pasos: est.pasos };
}
