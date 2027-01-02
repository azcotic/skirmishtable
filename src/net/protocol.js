/**
 * Online play, the pure half (no DOM, no network): room codes, seats, the host's check on
 * a player's update, and cleaning whatever arrives from another browser before it touches
 * the game. The unit tests run this in Node. See docs/MULTIPLAYER.md.
 */

import { BASE_SIZES, WPN } from "../config.js";
import { limpiar as limpiarMarcadores } from "../game/marcadores.js";
import { OCULTO, limpiarMision, ocultarSecretos } from "../game/misiones.js";
import { ARMA_ARPON, ARMA_DINAMITA, ARMA_REBANADORA, COMANDO as COMANDO_ORKOS, KACHIVACHEZ } from "../game/kommandos.js";
import { armasMX } from "../game/mantifex.js";
import { DEFAULT_ROSTER, KINDS, MAX_SIDE, ajustarAgente, mkOp, opName } from "../engine/world.js";

// room codes: no 0/O, 1/I/L, so they survive being read out loud
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newRoomCode(n = 10) {
  const r = crypto.getRandomValues(new Uint32Array(n));
  return Array.from(r, v => CODE_CHARS[v % CODE_CHARS.length]).join("");
}
// "#host=CODE" reopens a room you host (after a reload); "#room=CODE" joins one
export function parseRoomHash(hash) {
  const m = /^#(host|room)=([A-Za-z0-9]{6,24})$/.exec(hash || "");
  return m ? { role: m[1] === "host" ? "host" : "guest", code: m[2].toUpperCase() } : null;
}

// The host's side is taken; the first guest gets the other one (or the side it asks for,
// if free), everyone after that watches (null).
export function pickSeat(peers, hostSeat, want) {
  const taken = new Set([hostSeat, ...Object.values(peers)]);
  if ((want === 0 || want === 1) && !taken.has(want)) return want;
  for (const s of [0, 1]) if (!taken.has(s)) return s;
  return null;
}

// Why the host refuses a player's update (null = fine). The check stops a browser moving
// the other side's operatives, changing the map or rules, or a watcher changing anything.
// Dice, and the wounds they do, are checked against the shared rolls (fairdice.js).
import { turnoDespliegue } from "../engine/deploy.js";
const FIXED_FOR_FOES = ["x", "y", "order", "weapon", "name", "kind"];
export function updateProblem(prev, next, seat) {
  if (seat !== 0 && seat !== 1) return "watchers can't change the game";
  if (!next || typeof next !== "object") return "empty update";
  if (next.rules !== prev.rules || next.map !== prev.map || next.mapName !== prev.mapName)
    return "only the host changes the map or rules";
  if (!Array.isArray(next.ops)) return "roster doesn't match";
  // a player may add and remove their own side's operatives; the other side's stay as they are
  const ids = next.ops.map(o => o && o.id);
  if (new Set(ids).size !== ids.length) return "roster doesn't match";
  for (const p of prev.ops) {
    const n = next.ops.find(o => o && o.id === p.id);
    if (!n) { if (p.team !== seat) return `${p.id} belongs to the other player`; continue; }
    if (p.team !== seat && FIXED_FOR_FOES.some(k => n[k] !== p[k])) return `${p.id} belongs to the other player`;
  }
  for (const n of next.ops) {
    if (n && prev.ops.some(p => p.id === n.id)) continue;
    if (!n || opTeam(n.id) !== seat) return "only a side's own player adds its operatives";
  }
  // despliegue por turnos: solo en tu turno, y de a un agente
  const turno = turnoDespliegue(prev.ops);
  if (turno !== null) {
    const nuevos = next.ops.filter(n => n && n.deployed !== false && prev.ops.some(p => p.id === n.id && p.deployed === false) && !n.reserva);      // la reserva de la Legión de los Condenados va de una vez
    if (nuevos.length && (turno !== seat || nuevos.length > 1)) return "it's not your turn to deploy";
  }
  const mine = next.ops.filter(o => opTeam(o && o.id) === seat).length;
  if (mine > MAX_SIDE) return "too many operatives";
  if (!mine && prev.ops.some(p => p.team === seat)) return "a side keeps at least one operative";
  const other = 1 - seat, ms = next.minis;
  if (!Array.isArray(ms) || JSON.stringify(ms[other]) !== JSON.stringify(prev.minis[other]))
    return "the other side's miniatures belong to the other player";
  // the mission: the host sets the season and Crit Op; each player their own Tac Op,
  // Primary and score; markers are anyone's (players trust each other there)
  const a = prev.mission, b = next.mission;
  if (a && b) {
    // la crítica de la misión la decide quien tenga la iniciativa del 1.er PI (puede ser el invitado): solo una vez
    const ma = a.mision || {}, mb = b.mision || {};
    if (ma.op && mb.op !== ma.op) return "the Crit Op is already decided";
    if ((mb.modo || "preliminar") !== (ma.modo || "preliminar") || !!mb.sencillo !== !!ma.sencillo) return "only the host sets the mission";
    // la táctica, la primaria y los gambitos de misión de cada bando solo los elige su jugador (y una vez elegidos no cambian).
    // Lo secreto viaja como OCULTO hasta que se revela (sync.js): el OCULTO del otro bando es «lo que ya tiene», y pasar de
    // OCULTO al valor real es revelarlo.
    const val = (x, k, s) => (x[k] || [])[s] ?? null;
    const suyo = (k, s) => JSON.stringify(val(mb, k, s)) !== JSON.stringify(val(ma, k, s));
    for (const k of ["tac", "prim"]) {
      // (volver a null es una partida nueva)
      if (suyo(k, other) && val(mb, k, other) != null && val(mb, k, other) !== OCULTO) return "the other side's ops belong to the other player";
      if (val(ma, k, seat) != null && val(mb, k, seat) != null && val(ma, k, seat) !== OCULTO && val(mb, k, seat) !== OCULTO && suyo(k, seat))
        return "a secret op is already chosen";
    }
    for (const k of ["enviado", "reclamo", "reinicio"]) if (val(mb, k, other) != null && val(mb, k, other) !== OCULTO && suyo(k, other)) return "the other side's gambits belong to the other player";
    const decidida = !ma.op && !!mb.op;
    if (b.set !== a.set && !decidida || b.crit !== a.crit && !decidida) return "only the host sets the season and Crit Op";
    const mineOnly = k => JSON.stringify((b[k] || [])[other]) !== JSON.stringify((a[k] || [])[other]);
    if (["tac", "primary", "score"].some(mineOnly)) return "the other side's ops and score belong to the other player";
    if ((b.noteEdit || "own") !== (a.noteEdit || "own")) return "only the host sets who edits status cards";
    if (a.noteEdit !== "any" && mineOnly("notes")) return "the other side's status cards belong to the other player";
  }
  return null;
}
// The dice tray: up to 20 dice of 1–6, a target of 2–6, re-rolled indexes within range.
export function cleanDice(d) {
  const dice = Array.isArray(d && d.dice) ? d.dice.filter(v => Number.isInteger(v) && v >= 1 && v <= 6).slice(0, 20) : [];
  return {
    who: d && (d.who === 0 || d.who === 1) ? d.who : null,
    label: typeof (d && d.label) === "string" ? d.label.replace(/[<>"&]/g, "").slice(0, 80) : "",
    hit: d && Number.isInteger(d.hit) && d.hit >= 2 && d.hit <= 6 ? d.hit : 3,
    dice,
    rerolled: Array.isArray(d && d.rerolled) ? d.rerolled.filter(i => Number.isInteger(i) && i >= 0 && i < dice.length).slice(0, 20) : [],
  };
}
// Both sides' dice trays. An old single tray (links from before there were two) lands in
// the side that rolled it.
export function cleanDiceTrays(d) {
  if (Array.isArray(d)) return [0, 1].map(s => ({ ...cleanDice(d[s]), who: s }));
  const one = cleanDice(d), s = one.who === 1 ? 1 : 0;
  return [0, 1].map(i => i === s ? { ...one, who: s } : cleanDice({ who: i }));
}
// The mission and score sheet: indexes into the card catalog, small whole-number VP,
// markers by token index and board position.
export function cleanMission(m, catalog) {
  const idx = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : null;
  const set = idx(m && m.set, catalog.sets.length) ?? 0, s = catalog.sets[set];
  const pair = (p, n) => [0, 1].map(i => idx(Array.isArray(p) ? p[i] : null, n));
  const vp = v => Number.isInteger(v) && v >= 0 && v <= 9 ? v : 0;
  const score = [0, 1].map(i => [0, 1, 2, 3].map(tp => [0, 1, 2].map(c => vp(m && m.score && m.score[i] && m.score[i][tp] && m.score[i][tp][c]))));
  const pvObj = [0, 1].map(i => [0, 1, 2, 3].map(tp => vp(m && m.pvObj && m.pvObj[i] && m.pvObj[i][tp])));
  // fichas de versiones anteriores (llegan en mission.markers): quien aplica el juego las migra a tray.marcadores
  const markers = Array.isArray(m && m.markers) ? m.markers.slice(0, 60).filter(k => k && idx(k.k, catalog.tokens.length) !== null
    && Number.isFinite(k.x) && Number.isFinite(k.y) && Number.isInteger(k.id))
    .map(k => ({ id: k.id, k: k.k, x: k.x, y: k.y })) : [];
  return { set, crit: idx(m && m.crit, s.crit.length), tac: pair(m && m.tac, s.tac.length),
           primary: pair(m && m.primary, 3), score, pvObj, ...(markers.length ? { markers } : {}),
           mision: limpiarMision(m && m.mision),   // la operación crítica, sus marcas y PV automáticos (src/game/misiones.js)
           notes: [0, 1].map(i => cleanNotes(m && m.notes && m.notes[i])), noteEdit: m && m.noteEdit === "any" ? "any" : "own" };
}
// What a player's browser sends: its own side's secret Tac Op, Primary and Reboot pick as OCULTO until they're revealed
// (src/game/misiones.js ocultarSecretos). The other browser never gets them early; the sender keeps the real ones.
export function hideSecrets(g, seat) {
  if (!g || !g.mission || !g.mission.mision || (seat !== 0 && seat !== 1)) return g;
  return { ...g, mission: { ...g.mission, mision: ocultarSecretos(g.mission.mision, seat) } };
}
// A side's status cards: up to 12, each three short lines of the players' own text.
const NOTE_LEN = { h: 30, m: 24, s: 90 };
const line = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : "";
export function cleanNotes(list) {
  return Array.isArray(list) ? list.slice(0, 12).filter(n => n && typeof n === "object").map(n => ({
    h: line(n.h, NOTE_LEN.h), m: line(n.m, NOTE_LEN.m), s: line(n.s, NOTE_LEN.s), by: n.by === 0 || n.by === 1 ? n.by : null })) : [];
}

/* ---------- cleaning incoming data ---------- */
const num = (v, d) => typeof v === "number" && Number.isFinite(v) ? v : d;
const ACTS = ["reposition", "dash", "charge", "fallBack", "shoot", "fight", "carneBA", "trofeoBA"];      // las dos últimas: equipo de la Bandaestirpe Acechante
// Usos de armas Limitadas y granadas (op.usos): { clave: veces }, claves cortas y números pequeños
const cleanUsos = u => {
  if (!u || typeof u !== "object" || Array.isArray(u)) return undefined;
  const e = Object.entries(u).filter(([k, v]) => /^[\w.~-]{1,40}$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 20).slice(0, 16);
  return e.length ? Object.fromEntries(e) : undefined;
};
// Orkomandos: las armas del equipo de facción (Rebanadoraz, Dinamita, Arpón, Culata plegable) se reparten al empezar; viajan
// con el agente, pero solo las de su perfil y esas
const EXTRAS_ORKOS = [ARMA_DINAMITA, ARMA_ARPON, ARMA_REBANADORA, "ok.piztolaCulata", "ok.piztolaKalambrazoCulata"];
const armasDe = (o, l) => {
  if (l.kind === "mx.escupeveneno") return armasMX({ ...l, saco: !!o.saco });   // Saco dorsal distendido (Mántifex)
  if ((KINDS[l.kind] || {}).comando !== COMANDO_ORKOS || !Array.isArray(o.weapons)) return l.weapons;
  const base = (KINDS[l.kind] || {}).weapons || l.weapons;
  const w = o.weapons.filter(k => typeof k === "string" && Object.hasOwn(WPN, k) && (base.includes(k) || l.weapons.includes(k) || EXTRAS_ORKOS.includes(k))).slice(0, 8);
  return w.length ? w : l.weapons;
};
// Operatives from another browser: only the fields that change in play are taken, and
// only in their known shapes; names, stats and weapons come from this browser's roster.
// The incoming list says who is on the table: an operative this browser doesn't have yet
// (added in the other browser's Miniatures panel) is made here from its id, a known kind
// and a cleaned name. Null when nothing usable arrived.
const OP_ID = /^[AB][1-9]\d?$/;
export const opTeam = id => typeof id === "string" && OP_ID.test(id) ? (id[0] === "A" ? 0 : 1) : null;
// Control canóptico (src/game/canoptico.js): { de: id del Geomante, prev: { ready, ap, apl, used } }
function controlCC(c) {
  if (!c || typeof c !== "object" || typeof c.de !== "string" || !/^[A-Z]\d{1,2}$/.test(c.de) || !c.prev || typeof c.prev !== "object") return undefined;
  const n = v => Number.isInteger(v) ? Math.max(0, Math.min(9, v)) : 0;
  return { de: c.de, prev: { ready: !!c.prev.ready, ap: n(c.prev.ap), apl: n(c.prev.apl), used: Array.isArray(c.prev.used) ? c.prev.used.filter(u => ACTS.includes(u)).slice(0, 12) : [] } };
}
export function cleanOps(incoming, local) {
  if (!Array.isArray(incoming)) return null;
  const byId = new Map(local.map(l => [l.id, l])), seen = new Set(), out = [];
  for (const o of incoming.slice(0, 2 * MAX_SIDE)) {
    if (!o || typeof o !== "object" || opTeam(o.id) === null || seen.has(o.id)) continue;
    seen.add(o.id);
    // who it is: its name and kind, or the default roster's (links leave those out for it)
    const dflt = DEFAULT_ROSTER.find(d => d[0] === o.id);
    const name = typeof o.name === "string" ? opName(o.name, o.id) : dflt ? dflt[2] : null;
    const kind = typeof o.kind === "string" ? (Object.hasOwn(KINDS, o.kind) ? o.kind : "trooper") : dflt ? dflt[3] : null;
    // an id this browser has, but for a different operative (A2 removed, then a new A2
    // added): made afresh, like one it doesn't have
    const had = byId.get(o.id);
    const same = had && (name === null || name === had.name) && (kind === null || kind === had.kind);
    const l = same ? had : mkOp(o.id, opTeam(o.id), name || o.id, kind || "trooper", num(o.x, 1), num(o.y, 1));
    const armas = armasDe(o, l);
    out.push({ ...l, weapons: armas,
      x: num(o.x, l.x), y: num(o.y, l.y), z: Math.max(0, Math.min(8, num(o.z, 0))),
      wounds: Math.max(0, Math.min(l.maxW, num(o.wounds, l.wounds))), ap: num(o.ap, l.ap),
      order: o.order === "engage" ? "engage" : "conceal",
      ready: !!o.ready, alive: !!o.alive, deployed: o.deployed === false ? false : undefined,
      reacciono: o.reacciono ? true : undefined, reaccion: o.reaccion ? true : undefined,
      // elecciones de facción (Ecos de la Disformidad: si ya lo usó / lo está usando)
      ecosUsado: o.ecosUsado ? true : undefined, ecosActivo: o.ecosActivo ? true : undefined,
      volo: o.volo ? true : undefined, habUsadas: Array.isArray(o.habUsadas) ? o.habUsadas.filter(x => typeof x === "string" && /^[a-z]{1,16}$/.test(x)).slice(0, 6) : undefined,
      // Aturdidora: 1 LPA menos hasta el final de su siguiente activación
      aturdido: o.aturdido ? true : undefined, aturdidoAct: o.aturdidoAct ? true : undefined, paPerdido: o.paPerdido === 1 ? 1 : undefined, semillaUsada: o.semillaUsada ? true : undefined,   // Semilla de renacimiento ya gastada
      furia: o.furia ? true : undefined, furiaGolpes: Number.isInteger(o.furiaGolpes) ? Math.max(0, Math.min(2, o.furiaGolpes)) : undefined,   // Furia asesina
      cazaBonus: Number.isInteger(o.cazaBonus) ? Math.max(0, Math.min(8, o.cazaBonus)) : undefined, mataCombate: o.mataCombate ? true : undefined,
      terrotoxinas: o.terrotoxinas ? true : undefined, terroDe: o.terroDe === 0 || o.terroDe === 1 ? o.terroDe : undefined,
      venenoPlaga: o.venenoPlaga === 0 || o.venenoPlaga === 1 ? o.venenoPlaga : undefined, venenoPlagaTP: Number.isInteger(o.venenoPlagaTP) ? o.venenoPlagaTP : undefined,
      vitalidadTP: Number.isInteger(o.vitalidadTP) ? o.vitalidadTP : undefined, finalOfrecido: o.finalOfrecido ? true : undefined,
      abueloTP: Number.isInteger(o.abueloTP) ? o.abueloTP : undefined, abueloN: Number.isInteger(o.abueloN) ? o.abueloN : undefined,
      venenoTP: Number.isInteger(o.venenoTP) ? o.venenoTP : undefined,
      quemarMente: o.quemarMente ? true : undefined, quemarDe: o.quemarDe === 0 || o.quemarDe === 1 ? o.quemarDe : undefined,
      // Orkomandos: Apoyo (+1 LPA), ¡Dakka a toda mecha! (y otros Correr/Disparar libres), Posición oculta, No te parez, ¡Bum!
      apoyo: o.apoyo ? true : undefined, gratisCorrer: o.gratisCorrer ? true : undefined, gratisDisparar: o.gratisDisparar ? true : undefined,
      // Ataque contundente (Expoliagores Impíos): Combatir libre y Disparar en zona de control
      gratisCombatir: o.gratisCombatir ? true : undefined, contundente: o.contundente ? true : undefined,
      // efectos que duran hasta la siguiente activación de quien los puso (src/game/unicas.js: Capa de oscuridad, Tañido de gong…)
      fx: Array.isArray(o.fx) ? o.fx.filter(f => f && typeof f.id === "string" && /^[a-zA-Z]{1,24}$/.test(f.id) && opTeam(f.de) !== null && Number.isInteger(f.act))
        .slice(0, 8).map(f => ({ id: f.id, de: f.de, act: Math.max(0, Math.min(99, f.act)) })) : l.fx,
      activaciones: Number.isInteger(o.activaciones) ? Math.max(0, Math.min(99, o.activaciones)) : l.activaciones,
      movido: typeof o.movido === "number" && o.movido > 0 ? Math.min(99, o.movido) : undefined, venenoAct: Number.isInteger(o.venenoAct) ? o.venenoAct : undefined,   // Marines de Plaga
      drenado: Array.isArray(o.drenado) ? o.drenado.filter(s => s === 0 || s === 1).slice(0, 2) : undefined,   // Drenaalmas
      disparosBatalla: Number.isInteger(o.disparosBatalla) ? Math.max(0, Math.min(99, o.disparosBatalla)) : undefined,
      noParezTP: Number.isInteger(o.noParezTP) ? o.noParezTP : undefined, bumHecho: o.bumHecho ? true : undefined,
      usos: cleanUsos(o.usos),
      // Aguijones Alados Véspid: cuándo se movió o voló, fichas de Fragmento y daños ya recibidos, Vuelo raudo y Casco de comunión
      ...Object.fromEntries(["movPI", "movAct", "voloAct", "fragmentos", "fragPI", "lluviaPI", "raudoPI", "cascoAct"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      // Mandrágoras: Paso sombrío, oubliex apagado, Susurros, Horror reptante, Cosecha de almas (+1 LPA)
      ...Object.fromEntries(["pasoTP", "oubliexTP", "susurroTP", "horrorTP", "incorporeaTP", "incorporeaAct"].map(k => [k, Number.isInteger(o[k]) ? o[k] : undefined])),
      cosechaLPA: o.cosechaLPA ? true : undefined,
      // Mántifex: bajo tierra, lo que excavó, saco dorsal, ficha de Veneno y marcas de la activación
      bajoTierra: o.bajoTierra ? true : undefined, saco: o.saco ? true : undefined, evasion: o.evasion ? true : undefined, golpeCav: o.golpeCav ? true : undefined,
      excavo: o.excavo === 1 || o.excavo === 2 ? o.excavo : undefined, venenoMX: o.venenoMX === 0 || o.venenoMX === 1 ? o.venenoMX : undefined,
      ...Object.fromEntries(["excavoTP", "venenoMXTP", "retroTP", "carneTP"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      // Legión de los Condenados: reserva, LPA 3 del nivel 2, cuándo llegó, niveles de más y enemigos que incapacitó en esta activación
      reserva: o.reserva ? true : undefined, piroLPA: o.piroLPA ? true : undefined, aparicion: o.aparicion ? true : undefined,
      ...Object.fromEntries(["llegoTP", "llegoAct", "espectroAct", "vexilaTP", "bajasLC"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      // Peña de Noblez: ficha de Cabreado, machakado, Amenaza verde ya usada, a quién dañó cada Jefe Garra
      cabreado: o.cabreado ? true : undefined, verdeUsada: o.verdeUsada ? true : undefined,
      machakado: o.machakado && Number.isInteger(o.machakado.act) && (o.machakado.de === 0 || o.machakado.de === 1) ? { act: Math.max(0, Math.min(99, o.machakado.act)), de: o.machakado.de } : undefined,
      garraDe: Array.isArray(o.garraDe) ? o.garraDe.filter(x => opTeam(x) !== null).slice(0, 4) : undefined,
      // Rastreadores: fichas de marcador telemétrico, escudo del MV4, ¡Sanitario! y Veterano
      marcasRA: Number.isInteger(o.marcasRA) ? Math.max(0, Math.min(5, o.marcasRA)) : undefined, sinSanitario: o.sinSanitario ? true : undefined,
      ...Object.fromEntries(["marcaFuera", "escudoTP", "sanitarioTP", "veteranoRA", "fotonesXV"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      ...Object.fromEntries(["marcoA", "disparoA"].map(k => [k, opTeam(o[k]) !== null ? o[k] : undefined])),
      // Bandaestirpe Acechante: Chillido de victoria, flechas energizadas, Trofeo y lo que es una vez por activación o punto de inflexión
      victoriaBA: o.victoriaBA ? true : undefined, trofeoBA: o.trofeoBA ? true : undefined,
      ...Object.fromEntries(["energiaBA", "rapidoTP", "brincoBA", "hurtaBA", "asaltoBA"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      // Señores Dragoneros Exoditas: frente, Velocidad, las dos activaciones, lo que lleva corrido y lo que es una vez
      rumboEX: Number.isFinite(o.rumboEX) ? Math.max(0, Math.min(6.3, o.rumboEX)) : undefined, velEX: [3, 4, 7].includes(o.velEX) ? o.velEX : undefined, joyaEX: o.joyaEX ? true : undefined,
      ...Object.fromEntries(["actPIEX", "gastoEX", "topeEX", "movPIEX", "giroEX", "choqueEX", "nimboEX", "esquivoEX", "predPIEX", "velActEX", "matricesEX"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      carreraEX: o.carreraEX && Number.isInteger(o.carreraEX.act) ? { act: o.carreraEX.act, dir: o.carreraEX.dir < 0 ? -1 : 1, hecho: Math.max(0, Math.min(12, o.carreraEX.hecho | 0)), dist: Math.max(0, Math.min(12, num(o.carreraEX.dist, 0))), piv: !!o.carreraEX.piv, fin: !!o.carreraEX.fin, canto: !!o.carreraEX.canto,
        salto: !!o.carreraEX.salto, parada: !!o.carreraEX.parada, n0: o.carreraEX.n0 | 0, pausa: ["disparo", "mision"].includes(o.carreraEX.pausa) ? o.carreraEX.pausa : null } : undefined,
      vientoEX: o.vientoEX && opTeam(o.vientoEX.de) !== null && Number.isInteger(o.vientoEX.tp) ? { de: o.vientoEX.de, tp: o.vientoEX.tp } : undefined, lamentoEX: o.lamentoEX && Number.isInteger(o.lamentoEX.act) ? { act: o.lamentoEX.act } : undefined,
      guardiaEX: o.guardiaEX && Number.isInteger(o.guardiaEX.tp) && Number.isInteger(o.guardiaEX.act) ? { tp: o.guardiaEX.tp, act: o.guardiaEX.act } : undefined, predEX: o.predEX && Number.isInteger(o.predEX.act) && ["ofuscado", "amigos"].includes(o.predEX.que) ? { act: o.predEX.act, que: o.predEX.que } : undefined,
      // Sucesores Recuperadores: fichas de Agravio e Interferir, Cresta gastada, Los Ancestros nos observan y Anclajes
      agravioRE: Number.isInteger(o.agravioRE) && o.agravioRE > 0 ? Math.min(9, o.agravioRE) : undefined, interferidoRE: o.interferidoRE ? true : undefined, crestaRE: o.crestaRE ? true : undefined,
      ancestrosRE: Number.isInteger(o.ancestrosRE) ? Math.max(0, Math.min(99, o.ancestrosRE)) : undefined,
      anclajeRE: o.anclajeRE && Number.isInteger(o.anclajeRE.act) && ['sube', 'baja'].includes(o.anclajeRE.modo) ? { act: Math.max(0, Math.min(99, o.anclajeRE.act)), modo: o.anclajeRE.modo } : undefined,
      // Los Caballeros del Delirio: cargó contra la Bestia, Frenesí Real, curas, lo que es una vez por activación o punto de inflexión y Grito de Locura
      ...Object.fromEntries(["bestiaDE", "frenesiRealDE", "curaDE", "cargoDE", "imparableDE", "descensoDE"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      gritoDE: o.gritoDE && Number.isInteger(o.gritoDE.act) && armas.includes(o.gritoDE.w) ? { act: Math.max(0, Math.min(99, o.gritoDE.act)), w: o.gritoDE.w } : undefined,
      // Marea Skaven: lo que dura una activación o un punto de inflexión, el Equipo que se retiró y los Guerreros que entraron
      ...Object.fromEntries(["consumeSK", "sobrecargaSK", "estofadoSK", "marchitaSK", "ruinaSK"].map(k => [k, Number.isInteger(o[k]) ? Math.max(0, Math.min(99, o[k])) : undefined])),
      huidoSK: o.huidoSK ? true : undefined, extraSK: o.extraSK ? true : undefined, volvioSK: o.volvioSK ? true : undefined,
      // Círculo Canóptico: +1 LPA en la matriz, −1 por Reanimar, Brecha molecular pendiente y usos por punto de inflexión
      lpaMatriz: o.lpaMatriz ? true : undefined, reanimarAPL: o.reanimarAPL ? true : undefined, brecha: o.brecha ? true : undefined,
      defensaHecha: o.defensaHecha ? true : undefined, hazTP: Number.isInteger(o.hazTP) ? o.hazTP : undefined,
      ataudTP: Number.isInteger(o.ataudTP) ? o.ataudTP : undefined, reanimadoTP: Number.isInteger(o.reanimadoTP) ? o.reanimadoTP : undefined,
      // dos agentes que actúan a la vez (Rebaño mutante, Control canóptico) y lo que el constructo recupera al acabar su acción libre
      grupo: typeof o.grupo === "string" && /^[a-zA-Z0-9-]{1,16}$/.test(o.grupo) ? o.grupo : undefined,
      controlCanoptico: controlCC(o.controlCanoptico),
      apl: KINDS[l.kind] ? KINDS[l.kind].apl - (o.aturdido ? 1 : 0) + (o.apoyo ? 1 : 0) + (o.cosechaLPA ? 1 : 0) + (o.piroLPA ? 1 : 0) + (o.lpaMatriz ? 1 : 0) - (o.reanimarAPL ? 1 : 0) : l.apl,
      disparadas: Array.isArray(o.disparadas) ? o.disparadas.filter(k => typeof k === "string" && Object.hasOwn(WPN, k)).slice(0, 8) : [],
      base: BASE_SIZES.includes(o.base) || (o.base && o.base === (KINDS[l.kind] || {}).peana) ? o.base : undefined,      // (50 mm: los jinetes exoditas)
      weapon: armas.includes(o.weapon) ? o.weapon : armas.includes(l.weapon) ? l.weapon : armas[0],
      used: Array.isArray(o.used) ? o.used.filter(u => ACTS.includes(u)).slice(0, 12) : [] });
  }
  // las elecciones de facción de cada agente (ids cortos); ponen sus atributos y armas (src/data/teams)
  const ID = /^[a-zA-Z]{1,16}$/;
  for (const op of out) {
    const o = incoming.find(x => x && x.id === op.id);
    const opciones = o && o.opciones && typeof o.opciones === "object" ? Object.fromEntries(Object.entries(o.opciones)
      .filter(([e, v]) => ID.test(e) && typeof v === "string" && ID.test(v)).slice(0, 4)) : {};
    if (JSON.stringify(opciones) !== JSON.stringify(op.opciones || {})) {
      op.opciones = Object.keys(opciones).length ? opciones : undefined; ajustarAgente(op);
    }
    if (o && typeof o.weapon === "string" && op.weapons.includes(o.weapon)) op.weapon = o.weapon;
  }
  return out.length ? out : null;
}
export function cleanTray(t, d) {
  if (!t || typeof t !== "object") return d;
  const pair = (p, q) => Array.isArray(p) ? [num(p[0], q[0]), num(p[1], q[1])] : q;
  const out = { tp: num(t.tp, d.tp), cp: pair(t.cp, d.cp), vp: pair(t.vp, d.vp) };
  // fase de estrategia: quién tiene la iniciativa y los ardides usados en este punto de inflexión
  if (t.ini === 0 || t.ini === 1) out.ini = t.ini;
  // El destino es mi arma: los dados guardados de cada bando
  if (Array.isArray(t.destino)) out.destino = [0, 1].map(i => {
    const x = t.destino[i];
    return x && Array.isArray(x.dados) ? { dados: x.dados.filter(v => Number.isInteger(v) && v >= 1 && v <= 6).slice(0, 2), bajo: !!x.bajo } : null;
  });
  // Tácticas de capítulo (Ángeles de la Muerte): [primaria, secundaria] de cada bando, la secundaria
  // de Tácticas flexibles y los usos de Guerra según las doctrinas
  const idT = x => typeof x === "string" && /^[a-z]{1,16}$/.test(x) ? x : null;
  if (Array.isArray(t.tacticas)) out.tacticas = [0, 1].map(i => Array.isArray(t.tacticas[i]) ? [idT(t.tacticas[i][0]), idT(t.tacticas[i][1])] : null);
  if (Array.isArray(t.flex)) out.flex = [0, 1].map(i => idT(t.flex[i]));
  if (Array.isArray(t.guerra)) out.guerra = [0, 1].map(i => Array.isArray(t.guerra[i]) ? t.guerra[i].filter(x => typeof x === "string").slice(0, 8).map(x => x.slice(0, 40)) : []);
  if (Array.isArray(t.guerraPI)) out.guerraPI = [0, 1].map(i => typeof t.guerraPI[i] === "string" ? t.guerraPI[i].slice(0, 40) : null);
  // Doctrina de combate (Ángeles de la Muerte): la doctrina elegida por cada bando
  if (Array.isArray(t.doctrina)) out.doctrina = [0, 1].map(i => ["devastadora", "tactica", "asalto"].includes(t.doctrina[i]) ? t.doctrina[i] : null);
  // Gran Plan de los Saurios de Lustria: Asterismo y Formación elegidos, Asterismos activos y PI de la Formación Eterna
  if (t.saurios && typeof t.saurios === "object") {
    const ast = x => ["itzl", "quetzl", "sotek", "tepok"].includes(x) ? x : null, form = x => ["eterna", "garra", "acechadora"].includes(x) ? x : null;
    const par = (v, f) => [0, 1].map(i => Array.isArray(v) ? f(v[i]) : null);
    out.saurios = { asterismo: par(t.saurios.asterismo, ast), formacion: par(t.saurios.formacion, form),
      activos: [0, 1].map(i => Array.isArray(t.saurios.activos) && Array.isArray(t.saurios.activos[i]) ? [...new Set(t.saurios.activos[i].map(ast).filter(Boolean))] : []),
      eternaTP: par(t.saurios.eternaTP, x => Number.isInteger(x) && x >= 0 && x < 100 ? x : null) };
  }
  // Rastreadores: Arte de la guerra elegido y gastados, usos por punto de inflexión y Activación en grupo
  if (Array.isArray(t.arteRA)) out.arteRA = [0, 1].map(i => t.arteRA[i] && Number.isInteger(t.arteRA[i].tp) && ["montka", "kauyon"].includes(t.arteRA[i].que) ? { tp: t.arteRA[i].tp, que: t.arteRA[i].que } : null);
  if (Array.isArray(t.arteUsadaRA)) out.arteUsadaRA = [0, 1].map(i => Array.isArray(t.arteUsadaRA[i]) ? t.arteUsadaRA[i].filter(x => x === "montka" || x === "kauyon").slice(0, 2) : null);
  for (const k of ["visorRA", "altaRA", "orbitalRA", "fotonicaRA", "sanitarioRA"]) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => t[k][i] && Number.isInteger(t[k][i].tp) && Number.isInteger(t[k][i].n) ? { tp: t[k][i].tp, n: Math.max(0, Math.min(9, t[k][i].n)) } : null);
  if (t.cadenaRA && Number.isInteger(t.cadenaRA.tp) && (t.cadenaRA.team === 0 || t.cadenaRA.team === 1)) out.cadenaRA = { team: t.cadenaRA.team, tp: t.cadenaRA.tp };
  // Bandaestirpe Acechante: presa marcada, a quién vengan, órdenes cambiadas y usos por punto de inflexión
  const idBA = x => opTeam(x) !== null ? x : null;
  if (Array.isArray(t.presaBA)) out.presaBA = [0, 1].map(i => t.presaBA[i] && Number.isInteger(t.presaBA[i].tp) && idBA(t.presaBA[i].id) ? { tp: t.presaBA[i].tp, id: t.presaBA[i].id } : null);
  if (Array.isArray(t.vengarBA)) out.vengarBA = [0, 1].map(i => idBA(t.vengarBA[i]));
  if (Array.isArray(t.ordenBA)) out.ordenBA = [0, 1].map(i => t.ordenBA[i] && Number.isInteger(t.ordenBA[i].tp) && Array.isArray(t.ordenBA[i].ids) ? { tp: t.ordenBA[i].tp, ids: t.ordenBA[i].ids.filter(x => idBA(x)).slice(0, 3) } : null);
  for (const k of ["perforanteBA", "toxinasBA", "carneBA", "listoBA"]) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => t[k][i] && Number.isInteger(t[k][i].tp) && Number.isInteger(t[k][i].n) ? { tp: t[k][i].tp, n: Math.max(0, Math.min(9, t[k][i].n)) } : null);
  if (Array.isArray(t.trofeoBA)) out.trofeoBA = [0, 1].map(i => !!t.trofeoBA[i]);
  // Señores Dragoneros Exoditas: lo que el comando hace una vez por punto de inflexión y el objetivo sembrado
  for (const k of ["armaduraPIEX", "talismanPIEX", "matricesPIEX", "sembroEX", "cancionEX", "lamentosEX", "vientoUsadoEX", "guardiaUsadaEX"]) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => Number.isInteger(t[k][i]) && t[k][i] >= 0 && t[k][i] < 100 ? t[k][i] : null);
  if (Array.isArray(t.semillaEX)) out.semillaEX = [0, 1].map(i => { const v = t.semillaEX[i]; return v && idBA(v.op) && typeof v.obj === "string" ? { op: v.op, obj: v.obj.slice(0, 12) } : null; });
  // Sucesores Recuperadores: marcador de cada ardid, a quién le tiene echado el ojo el Theyn, avistado y usos
  for (const k of ['necesidadRE', 'obtieneRE']) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => t[k][i] && Number.isInteger(t[k][i].tp) && typeof t[k][i].id === 'string' && /^(obj|carga):[\w-]{1,24}$/.test(t[k][i].id) ? { tp: t[k][i].tp, id: t[k][i].id } : null);
  if (Array.isArray(t.ojoRE)) out.ojoRE = [0, 1].map(i => t.ojoRE[i] && Number.isInteger(t.ojoRE[i].tp) && Array.isArray(t.ojoRE[i].ids) ? { tp: t.ojoRE[i].tp, ids: t.ojoRE[i].ids.filter(x => idBA(x)).slice(0, 2) } : null);
  if (Array.isArray(t.avistadoRE)) out.avistadoRE = [0, 1].map(i => t.avistadoRE[i] && Number.isInteger(t.avistadoRE[i].tp) && idBA(t.avistadoRE[i].de) && idBA(t.avistadoRE[i].id) ? { tp: t.avistadoRE[i].tp, de: t.avistadoRE[i].de, id: t.avistadoRE[i].id } : null);
  if (Array.isArray(t.tacticoRE)) out.tacticoRE = [0, 1].map(i => Number.isInteger(t.tacticoRE[i]) ? t.tacticoRE[i] : null);
  // Los Caballeros del Delirio: El Decreto del Rey (un objetivo o un enemigo), Ecos de la Corte y equipo usado
  for (const k of ['decretoDE', 'ecosDE']) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => t[k][i] && Number.isInteger(t[k][i].tp) && typeof t[k][i].id === 'string' && (idBA(t[k][i].id) || /^obj:[\w-]{1,24}$/.test(t[k][i].id)) ? { tp: t[k][i].tp, id: t[k][i].id } : null);
  for (const k of ['calizDE', 'unguentoDE']) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => Number.isInteger(t[k][i]) && t[k][i] >= 0 && t[k][i] < 100 ? t[k][i] : null);
  for (const k of ['mandatoRE', 'sherpaRE']) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => !!t[k][i]);
  // Marea Skaven: lo que el comando usa una vez por punto de inflexión, los que volvieron y la Activación en Grupo
  for (const k of ["guardiaSK", "venenoUsadoSK", "enjambreSK", "estofadoUsadoSK", "vueltasSK"]) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => Number.isInteger(t[k][i]) && t[k][i] >= 0 && t[k][i] < 100 ? t[k][i] : null);
  if (Array.isArray(t.voluntadSK)) out.voluntadSK = [0, 1].map(i => !!t.voluntadSK[i]);
  if (t.cadenaSK && Number.isInteger(t.cadenaSK.tp) && (t.cadenaSK.team === 0 || t.cadenaSK.team === 1)) out.cadenaSK = { team: t.cadenaSK.team, tp: t.cadenaSK.tp };
  // equipo de facción elegido por cada bando (ids cortos): los efectos de equipo lo leen (src/ui/ardides.js, kommandos.js...)
  if (Array.isArray(t.equipoFaccion)) out.equipoFaccion = [0, 1].map(i => Array.isArray(t.equipoFaccion[i])
    ? t.equipoFaccion[i].filter(x => typeof x === "string" && /^[a-zA-Z]{1,24}$/.test(x)).slice(0, 8) : []);
  // Kachivachez táktikoz (Orkomandos): en qué punto de inflexión usó cada bando cada granada gratis
  if (Array.isArray(t.kachivache)) out.kachivache = [0, 1].map(i => Object.fromEntries(KACHIVACHEZ
    .filter(k => t.kachivache[i] && Number.isInteger(t.kachivache[i][k])).map(k => [k, t.kachivache[i][k]])));
  // Círculo Canóptico (src/ui/canoptico.js): usos por bando y punto de inflexión, Manipulador de matriz activo
  const tpPar = v => [0, 1].map(i => Array.isArray(v) && Number.isInteger(v[i]) && v[i] >= 0 && v[i] < 100 ? v[i] : null);
  for (const k of ["enlaceTP", "tunelTP", "baztaTP", "lioPN"]) if (Array.isArray(t[k])) out[k] = tpPar(t[k]);   // Mántifex: Enlace sináptico y marcador de Túnel de este punto de inflexión; Peña de Noblez: gambito del Kazike y ¡Al lío, chikoz!
  // Legión de los Condenados: marcadores de Manifestación y puntos de Rencor de este punto de inflexión, Tarot y usos por punto
  for (const k of ["manifLC", "rencorLC"]) if (Array.isArray(t[k])) out[k] = [0, 1].map(i => { const v = t[k][i]; return v && Number.isInteger(v.tp) && Number.isInteger(v.n) ? { tp: v.tp, n: Math.max(0, Math.min(9, v.n)) } : null; });
  for (const k of ["vexilaTP", "aparicionTP", "llamasTP"]) if (Array.isArray(t[k])) out[k] = tpPar(t[k]);
  if (Array.isArray(t.tarotLC)) out.tarotLC = [0, 1].map(i => { const v = t.tarotLC[i]; return v && Number.isInteger(v.tp) && Array.isArray(v.dados) ? { tp: v.tp, dados: v.dados.filter(n => Number.isInteger(n) && n >= 1 && n <= 6).slice(0, 3), pm: v.pm === 1 ? 1 : 0, total: Math.max(0, Math.min(2, v.total | 0)), fin: !!v.fin } : null; });
  if (Array.isArray(t.sentidosMX)) out.sentidosMX = [0, 1].map(i => !!t.sentidosMX[i]);
  for (const k of ["reanimarTP", "escabullirseTP", "heroicoTP"]) if (Array.isArray(t[k])) out[k] = tpPar(t[k]);   // heroicoTP: Líder heroico (Ángeles de la Muerte)
  // Mandrágoras (src/game/mandragoras.js): usos por punto de inflexión, puntos de Cosecha de almas y fichas de Persecución obsesiva
  for (const k of ["pasoSombrio", "glifoTP", "gemaTP", "dardosTP", "cepoSombraTP", "esconderseTP"]) if (Array.isArray(t[k])) out[k] = tpPar(t[k]);
  if (Array.isArray(t.cosecha)) out.cosecha = [0, 1].map(i => Number.isInteger(t.cosecha[i]) ? Math.max(0, Math.min(40, t.cosecha[i])) : 0);
  if (Array.isArray(t.persec)) out.persec = [0, 1].map(i => { const q = t.persec[i]; return q && Number.isInteger(q.tp) && typeof q.op === "string" && /^[A-Z]\d{1,2}$/.test(q.op) ? { tp: q.tp, op: q.op, usada: !!q.usada } : null; });
  if (Array.isArray(t.nodosDespiertos)) out.nodosDespiertos = [0, 1].map(i => Number.isInteger(t.nodosDespiertos[i]) ? Math.max(0, Math.min(3, t.nodosDespiertos[i])) : 0);
  if (Array.isArray(t.manipuladorUsado)) out.manipuladorUsado = [0, 1].map(i => !!t.manipuladorUsado[i]);
  if (t.cambiafases && typeof t.cambiafases === "object") out.cambiafases = Object.fromEntries([0, 1].filter(i => Number.isInteger(t.cambiafases[i])).map(i => [i, t.cambiafases[i]]));
  // Aguijones Alados Véspid: puntos de Comunión y el Estimulante de convergencia
  if (Array.isArray(t.comunion)) out.comunion = [0, 1].map(i => Number.isInteger(t.comunion[i]) ? Math.max(0, Math.min(9, t.comunion[i])) : 0);
  if (Array.isArray(t.convergencia)) out.convergencia = tpPar(t.convergencia);
  const idOp = v => typeof v === "string" && /^[A-Z]\d{1,2}$/.test(v) ? v : null;
  if (t.manipulador && typeof t.manipulador === "object" && idOp(t.manipulador.op) && idOp(t.manipulador.de) && (t.manipulador.equipo === 0 || t.manipulador.equipo === 1))
    out.manipulador = { equipo: t.manipulador.equipo, op: t.manipulador.op, de: t.manipulador.de };
  else if (t.manipulador === null) out.manipulador = null;
  if (t.nodosMovidos && Number.isInteger(t.nodosMovidos.tp) && Array.isArray(t.nodosMovidos.ids))
    out.nodosMovidos = { tp: t.nodosMovidos.tp, ids: t.nodosMovidos.ids.filter(Number.isInteger).slice(0, 4) };
  // marcadores de la mesa (humo, nube, fichas, objetivos colocados...): src/game/marcadores.js
  if (Array.isArray(t.marcadores)) out.marcadores = limpiarMarcadores(t.marcadores);
  for (const clave of ["ardides", "ardidesT"])   // de estrategia y de tiroteo
    if (Array.isArray(t[clave]))
      out[clave] = [0, 1].map(i => Array.isArray(t[clave][i]) ? t[clave][i].filter(x => typeof x === "string").slice(0, 8).map(x => x.slice(0, 60)) : []);
  return out;
}
export function cleanMinis(sides, teamIds) {
  return [0, 1].map(i => {
    const s = Array.isArray(sides) && sides[i] && typeof sides[i] === "object" ? sides[i] : {};
    const picks = {};
    if (s.picks && typeof s.picks === "object")
      for (const [k, v] of Object.entries(s.picks))
        if (/^[A-Z]\d{1,2}$/.test(k) && Number.isInteger(v) && v >= 0 && v < 1000) picks[k] = v;
    return { team: teamIds.includes(s.team) ? s.team : null, picks, ...(typeof s.color === "string" && /^[a-z]{3,14}$/.test(s.color) ? { color: s.color } : {}) };      // color de capítulo: si no existe, units.js lo pasa por alto
  });
}
// An imported map's definition: plain JSON, but its names end up in the page as HTML,
// so strip the characters that could make markup.
export function cleanStrings(v) {
  if (typeof v === "string") return v.replace(/[<>"&]/g, "");
  if (Array.isArray(v)) return v.map(cleanStrings);
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[cleanStrings(k)] = cleanStrings(x);
    return o;
  }
  return v;
}
