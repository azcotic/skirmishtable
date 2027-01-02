/**
 * The loaded killzone: map registry, board size, terrain lists, drop zones and the
 * roster. buildWorld() is the headless half of loading a map (no DOM).
 */
import { BASE_R } from '../config.js';
import { GDMAPS } from '../data/gallowdark.js';
import { VOLKUS_LAYOUTS } from '../data/volkus-layouts.js';
import { ARMAGEDDON_LAYOUTS } from '../data/armageddon-layouts.js';
import { GALLOWDARK_LAYOUTS } from '../data/gallowdark-layouts.js';
import { VOLKUS_TERRAIN } from '../data/volkus-ruins.js';
import { MAPAS_PVE } from '../pve/mapas.js';
import { dist, opR } from './geometry.js';
import { buildClearance, buildLevels, clearAt, composeFine, deriveFineLists, marcarAccesible, marcarPuertasPiezas, newGrid, ponerSuelo, rasterizeRects, tomarSuelo } from './grid.js';
import { buildNav, ponerRutas, tomarRutas } from './movement.js';
import { convertVolkusBag, gallowdarkModels3d } from '../import/tts.js';

export let BW = 30, BH = 22;         // board inches (set by the loaded map)
export let MAP = null;               // current map definition
export const MAPS = {
  volkus: {
    name: "Volkus Ruins", group: "Hand-made", w: 30, h: 22, dropDepth: 6,
    terrain: VOLKUS_TERRAIN,
    objectives: [ {id:"OBJ-A", x:15.0, y:7.9}, {id:"OBJ-B", x:10.9, y:12.6}, {id:"OBJ-C", x:19.4, y:14.2} ],
    spawns: [
      [[5.35,5.6],[5.35,9.3],[5.35,10.8],[5.4,14.6],[5.35,19.6],[5.35,3.9]],
      [[24.65,18.3],[24.65,12.5],[24.65,10.9],[24.65,5.3],[24.65,3.5],[24.65,20.0]],
    ],
  },
  v1: null, v2: null, v3: null, v4: null, v5: null, v6: null,   // Approved Ops 2024, built from VOLKUS_LAYOUTS at start-up
  y1: null, y2: null, y3: null, y4: null, y5: null, y6: null,   // Approved Ops 2025
  z1: null, z2: null, z3: null, z4: null, z5: null, z6: null,   // Approved Ops 2026
  a1: null, a2: null, a3: null, a4: null, a5: null, a6: null,   // Armageddon 2026 (ARMAGEDDON_LAYOUTS), ocultos por ahora
  gd1: Object.assign(GDMAPS.gd1, {group: "Gallowdark", short: "1"}),
  gd2: Object.assign(GDMAPS.gd2, {group: "Gallowdark", short: "2"}),
};
export let TERRAIN = [], OBJECTIVES = [], DROPZONES = [], DECOR = [], OVERHEAD = [];
// generic operative profiles (numbers we made up for the prototype); "trooper" is the one
// operatives added from the Miniatures panel get
export const KINDS = {
  leader:   {apl:3, move:6, save:3, wounds:14, weapons:["srgFire","srgBlade"]},
  marksman: {apl:2, move:6, save:4, wounds:8,  weapons:["firearm","knife"]},
  brawler:  {apl:2, move:6, save:4, wounds:10, weapons:["blades"]},
  trooper:  {apl:2, move:6, save:4, wounds:9,  weapons:["firearm","knife"]},
};
export function mkOp(id, team, name, kind, x, y) {
  if (!Object.hasOwn(KINDS, kind)) kind = "trooper";
  const t = KINDS[kind];
  return {id, team, name, kind, x, y, z:0, apl:t.apl, move:t.move, save:t.save,
          maxW:t.wounds, wounds:t.wounds, weapons:[...t.weapons], weapon:t.weapons[0],
          order:"conceal", ready:true, ap:t.apl, used:[], alive:true};
}
export let OPS = [];
export function spawnFree(x, y, pts) {
  if (x < BASE_R+0.1 || x > BW-BASE_R-0.1 || y < BASE_R+0.3 || y > BH-BASE_R-0.3) return false;
  if (clearAt(x, y) < BASE_R + 0.05) return false;
  return !pts.some(p => dist(p[0], p[1], x, y) < 1.3);
}
// Fill the drop zone from its inner edge, dodging terrain and the spots in `taken`:
// up to n free spots.
export function autoSpawn(team, n = 6, taken = []) {
  const dz = DROPZONES[team];
  const horizontal = dz.w >= dz.h; // wide shallow zone => long-edge deployment
  const pts = [...taken], start = pts.length, full = () => pts.length - start >= n;
  for (let step = 0; step < 5 && !full(); step++) {
    if (horizontal) {
      const y = team === 0 ? dz.y + dz.h - BASE_R - 0.2 - step*1.3 : dz.y + BASE_R + 0.2 + step*1.3;
      for (let x = 1.2; x <= BW - 1.2 && !full(); x += 1.5)
        if (spawnFree(x, y, pts)) pts.push([x, y]);
    } else {
      const x = team === 0 ? dz.x + dz.w - BASE_R - 0.2 - step*1.3 : dz.x + BASE_R + 0.2 + step*1.3;
      for (let y = 1.2; y <= BH - 1.2 && !full(); y += 1.5)
        if (spawnFree(x, y, pts)) pts.push([x, y]);
    }
  }
  return pts.slice(start);
}
export const DEFAULT_ROSTER = [
  ["A1",0,"Vekk","leader"],   ["A2",0,"Moss","marksman"], ["A3",0,"Harrow","marksman"],
  ["A4",0,"Snyde","marksman"],["A5",0,"Brand","brawler"], ["A6",0,"Kole","brawler"],
  ["B1",1,"Sarn","leader"],   ["B2",1,"Idra","marksman"], ["B3",1,"Pell","marksman"],
  ["B4",1,"Wrex","marksman"], ["B5",1,"Grum","brawler"],  ["B6",1,"Thane","brawler"],
];
// who is on the table, as rosterInit takes it: the UI passes this to a new map or a reset,
// so a roster built in the Miniatures panel stays
export const rosterDefs = () => OPS.length ? OPS.map(o => [o.id, o.team, o.name, o.kind, o.opciones]) : DEFAULT_ROSTER;
// Ajustes a un agente según sus elecciones de facción (los registra src/data/teams/index.js)
export const ajustesAgente = [];
export const ajustarAgente = op => { for (const f of ajustesAgente) f(op); return op; };
// The starting roster, every operative fresh in its side's drop zone (default: six a side).
export function rosterInit(defs = DEFAULT_ROSTER) {
  if (!MAP) {   // sin mapa todavía: solo quiénes son; buildWorld los coloca al cargarlo
    OPS = defs.map(([id, team, name, kind, opciones]) => {
      const op = mkOp(id, team, name, kind, 0, 0);
      if (opciones && Object.keys(opciones).length) { op.opciones = { ...opciones }; ajustarAgente(op); }
      return op;
    });
    return;
  }
  const spawns = MAP && MAP.spawns ? MAP.spawns.map(s => s.slice()) : [autoSpawn(0), autoSpawn(1)];
  for (const team of [0, 1]) {   // more operatives than the map has spots for: find more
    const want = defs.filter(d => d[1] === team).length - spawns[team].length;
    if (want > 0) spawns[team].push(...autoSpawn(team, want, spawns[team]));
  }
  const idx = [0, 0], placed = [];
  const out = [];
  for (const [id, team, name, kind, opciones] of defs) {
    let p = spawns[team][idx[team]++];
    if (!p) p = anyFreeSpot(placed);   // the drop zone is full: any free spot on the board
    // no room anywhere: leave the operative out, but a side keeps at least one, in the middle
    // of its drop zone (unchecked: the board has no free spot to offer)
    if (!p && !out.some(o => o.team === team)) {
      const dz = DROPZONES[team];
      p = [dz.x + dz.w / 2, dz.y + dz.h / 2];
    }
    if (!p) continue;
    placed.push([p[0], p[1]]);
    const op = mkOp(id, team, name, kind, p[0], p[1]);
    if (opciones && Object.keys(opciones).length) { op.opciones = { ...opciones }; ajustarAgente(op); }
    out.push(op);
  }
  OPS = out;
}
// A spot on the board that is clear of terrain and of the spots in `taken`, or null.
function anyFreeSpot(taken) {
  for (let y = 1.2; y <= BH - 1.2; y += 1.5)
    for (let x = 1.2; x <= BW - 1.2; x += 1.5)
      if (spawnFree(x, y, taken)) return [x, y];
  return null;
}

/* ---------- adding and removing operatives (the Miniatures panel) ---------- */
export const SIDE_LETTER = ["A", "B"];
// An operative's name as it may appear in the page: no markup characters, one line, at most
// 64 characters. Added operatives are named through this, and so are ones from other browsers.
export const opName = (v, d) => {
  const s = typeof v === "string" ? v.replace(/&/g, "and").replace(/[<>"\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 64) : "";
  return s || d;
};
export const MAX_SIDE = 30;   // operatives a side may field
// the lowest free id on a side: A7 after A1–A6, or A3 again once A3 is gone
export function nextOpId(team) {
  const used = new Set(OPS.map(o => o.id));
  for (let n = 1; n <= 99; n++) if (!used.has(SIDE_LETTER[team] + n)) return SIDE_LETTER[team] + n;
  return null;
}
// A new operative for a side, named after its model ("Cultist", then "Cultist 2"…), at a
// free spot in the side's drop zone. Null when the side is full or its drop zone has no room.
export function addOp(team, name = "Operative", kind = "trooper") {
  if (OPS.filter(o => o.team === team).length >= MAX_SIDE) return null;
  const id = nextOpId(team);
  if (!id) return null;
  const names = new Set(OPS.filter(o => o.team === team).map(o => o.name));
  const base = opName(name, "Operative").slice(0, 60);
  let nm = base;
  for (let k = 2; names.has(nm); k++) nm = `${base} ${k}`;
  const taken = OPS.filter(o => o.alive).map(o => [o.x, o.y]);
  const p = autoSpawn(team, 1, taken)[0];
  if (!p) return null;
  const op = mkOp(id, team, nm, kind, +p[0].toFixed(2), +p[1].toFixed(2));
  OPS.push(op);
  return op;
}
// Take an operative off the roster (not just incapacitated). A side keeps at least one.
export function removeOp(id) {
  const i = OPS.findIndex(o => o.id === id);
  if (i < 0 || OPS.filter(o => o.team === OPS[i].team).length <= 1) return false;
  OPS.splice(i, 1);
  return true;
}

// Demo set-up: most of each side (`count` of 6) moves off its drop zone to random
// free spots across the board, `covered` of them within `near` (1") of terrain
// that gives cover, the rest in the open. Never within 2" of an enemy, so nobody starts
// engaged, but plenty start within charge reach. The rest stay where rosterInit put them.
export function scatterRoster(rng = Math.random, count = 4, covered = 3, near = 1) {
  const m = near + 0.25;   // stay clear of the board edge, or the edge would count as "terrain"
  const okAt = (op, x, y, wantCover) => {
    const R = opR(op);
    if (x < R + m || x > BW - R - m || y < R + m || y > BH - R - m) return false;
    const c = clearAt(x, y);
    if (c < R + 0.05) return false;                                // the base must fit
    if (wantCover !== (c - R <= near)) return false;               // terrain within 1" of the base edge
    const dz = DROPZONES[1 - op.team];
    if (x >= dz.x && x <= dz.x + dz.w && y >= dz.y && y <= dz.y + dz.h) return false;
    return !OPS.some(o => o !== op && o.alive &&
      dist(o.x, o.y, x, y) < R + opR(o) + (o.team === op.team ? 0.3 : 2));
  };
  for (const team of [0, 1]) {
    const side = OPS.filter(o => o.team === team);
    for (let i = side.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [side[i], side[j]] = [side[j], side[i]]; }
    side.slice(0, count).forEach((op, k) => {
      const wantCover = k < covered;
      for (let tries = 0; tries < 4000; tries++) {
        const x = rng() * BW, y = rng() * BH;
        if (okAt(op, x, y, wantCover)) { op.x = +x.toFixed(2); op.y = +y.toFixed(2); return; }
      }
    });
  }
}

/* ---------- maps & the Tabletop Simulator importer ---------- */
// Engine side of loading a map — no DOM: the terrain grid and its clearance map, climb
// portals, drop zones and the starting roster. Headless tests call this directly.
// Lo pesado (cuadrícula, huecos, pisos y rutas: ~1 s en un teléfono) puede venir ya `hecho` de otro hilo: es lo que devolvió
// tomarMundo() allí con el mismo mapa, reglamento y puertas (mundo-worker.js). Se queda con esos arreglos: no sirven para otra vez.
export function buildWorld(map, roster = DEFAULT_ROSTER, hecho = null) {
  MAP = map;
  BW = MAP.w; BH = MAP.h;
  OBJECTIVES = JSON.parse(JSON.stringify(MAP.objectives || []));
  if (hecho) { ({ TERRAIN, DECOR, OVERHEAD } = hecho); ponerSuelo(hecho.suelo); }
  else calcularSuelo();
  const dd = MAP.dropDepth || 6;
  DROPZONES = MAP.dropEdge === "long" // long-edge deployment: shallow zones top & bottom
    ? [{team:0, x:0, y:0, w:BW, h:dd}, {team:1, x:0, y:BH-dd, w:BW, h:dd}]
    : [{team:0, x:0, y:0, w:dd, h:BH}, {team:1, x:BW-dd, y:0, w:dd, h:BH}];
  if (MAP.zonas) DROPZONES = [{ team: 0, ...MAP.zonas.tuya }, { team: 1, ...MAP.zonas.anj[0] }];   // la campaña: zonas propias de la misión
  if (hecho) ponerRutas(hecho.rutas); else buildNav();
  rosterInit(roster);
}
export const tomarMundo = () => ({ TERRAIN, DECOR, OVERHEAD, suelo: tomarSuelo(), rutas: tomarRutas() });
function calcularSuelo() {
  newGrid();
  if (MAP.fine) {                                        // pieces' traced footprints -> grid -> draw lists
    composeFine(MAP.place);
    for (const r of MAP.puertas || []) marcarAccesible(...r);   // puertas por posición (ver data/volkus-puertas.js)
    ({terrain: TERRAIN, decor: DECOR, overhead: OVERHEAD} = deriveFineLists());
  } else {
    TERRAIN = JSON.parse(JSON.stringify(MAP.terrain));   // fresh copies: no stale caches
    DECOR = JSON.parse(JSON.stringify(MAP.decor || [])); // fire steps: drawn, never block
    OVERHEAD = [];
    rasterizeRects();
    for (const r of MAP.puertas || []) marcarAccesible(...r);
  }
  buildClearance();
  buildLevels();                                        // upper floors an operative can climb onto
}
// Vuelve a marcar las puertas (tras cambiarlas en el editor) sin rehacer la mesa ni los agentes: las del
// repositorio y las del usuario por pieza, y las de MAP.puertas; rehace las listas de dibujo y las rutas.
export function refrescarPuertas() {
  if (!MAP || !MAP.fine) return;
  marcarPuertasPiezas(MAP.place);
  for (const r of MAP.puertas || []) marcarAccesible(...r);
  ({terrain: TERRAIN, decor: DECOR, overhead: OVERHEAD} = deriveFineLists());
  buildNav();
}
// Los mapas de serie hechos con piezas trazadas, por zona de aniquilación: [trazados, origen, grupo]
const ZONAS_TRAZADAS = [
  [VOLKUS_LAYOUTS, "Steam Workshop 3573927734 (KT24 Killzone Mod)", L => "Volkus 20" + L.nick.slice(7, 9)],
  [ARMAGEDDON_LAYOUTS, "Steam Workshop 3862790759", () => "Armageddon 2026"],
];
export function initMaps() {
  for (const [trazados, origen, grupo] of ZONAS_TRAZADAS) for (const [key, L] of Object.entries(trazados))
    MAPS[key] = Object.assign(convertVolkusBag({Nickname: L.nick, items: L.items}, L.name, origen), {group: grupo(L), short: L.name.replace(/^.*AO /, "")});
  for (const [key, L] of Object.entries(MAPAS_PVE))
    MAPS[key] = Object.assign(convertVolkusBag({ Nickname: L.nick, items: L.items }, L.name, "Steam Workshop 3573927734 (KT24 Killzone Mod)"),
      { group: 'Devlan', short: L.name.replace(/^.*· /, ''), objectives: (L.objetivos || []).map(([x, y], i) => ({ id: `OBJ-${i + 1}`, x, y })), zonas: L.zonas, bordeSalida: L.bordeSalida, pve: true });
  // Gallowdark: the walls above stay as measured (they are the rules); the mod's models are only the 3D picture
  for (const [key, L] of Object.entries(GALLOWDARK_LAYOUTS))
    if (MAPS[key]) Object.assign(MAPS[key], gallowdarkModels3d(L), {ground3d: true});
}
