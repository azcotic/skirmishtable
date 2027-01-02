/**
 * Rules constants (inches) and team/weapon definitions.
 */
/* ---------- constants & data (inches) ---------- */
export const S = 32;                 // px per inch
export let BASE_R = 0.551;           // base radius in inches (28mm; set by the ruleset)
export const OBJ_R = 0.787;          // 40mm objective radius
export let CTRL = 1.0;               // control range (set by the ruleset)
export function setBaseRadius(r) { BASE_R = r; }
export function setControlRange(r) { CTRL = r; }
// Bases the miniatures stand on (mm). A base measured off a model snaps to the nearest
// one; a measurement more than 15% off all of them isn't trusted (null).
export const BASE_SIZES = [28, 32, 40];
export function snapBase(mm) {
  if (!(mm > 0)) return null;
  const s = BASE_SIZES.reduce((a, b) => Math.abs(b - mm) < Math.abs(a - mm) ? b : a);
  return Math.abs(s - mm) <= 0.15 * s ? s : null;
}

export const WPN = {
  srgFire:  {name:"Master firearm", type:"R", atk:4, hit:3, dmgN:3, dmgC:4, rules:[]},
  srgBlade: {name:"Power blade",    type:"M", atk:4, hit:3, dmgN:4, dmgC:5, rules:[]},
  firearm:  {name:"Firearm",        type:"R", atk:4, hit:4, dmgN:3, dmgC:4, rules:[]},
  knife:    {name:"Knife",          type:"M", atk:3, hit:4, dmgN:2, dmgC:3, rules:[]},
  blades:   {name:"Heavy blades",   type:"M", atk:4, hit:4, dmgN:4, dmgC:5, rules:["Ceaseless"]},
};
export const TEAMNAME = ["Ash", "Slate"];
// Colores de los bandos: VERDE = aliado, ROJO = enemigo, relativo a quien mira (src/ui/bandos.js decide cuál
// bando es el aliado y llama a asignarBandos). Los arreglos se cambian en sitio: todos los módulos los leen al dibujar.
// El verde es claro y el rojo oscuro (distinta luminosidad) y además cada bando lleva su símbolo, para el daltonismo.
export const COLOR_ALIADO = { c: "#4fd46f", lt: "#8ceca4", gris: "#8fa896", txt: "#1f7a38" };
export const COLOR_ENEMIGO = { c: "#cf3a33", lt: "#f0746c", gris: "#a08887", txt: "#a02720" };
// Esquema clásico (escritorio y tablet): Ash naranja y Slate azul, como siempre. Solo el teléfono horizontal usa verde/rojo.
const CLASICO = { col: ["#e0672f", "#5b93a6"], lt: ["#f08a4b", "#7fb6c9"], gris: ["#a08a7a", "#83909a"] };
export const TEAMCOL = [...CLASICO.col];
export const TEAMCOL_LT = [...CLASICO.lt];
export const ENGAGE_COL = "#e0302a"; // engagement range: the rings round two models about to fight
export const TEAMGREY = [...CLASICO.gris]; // spent: colour drains once an operative has moved
// Colores de las órdenes, aparte del bando: naranja = trabarse (orden de trabarse), azul = ocultarse (orden de ocultarse)
export const ORDEN_COL = { engage: { c: "#f5922a", hex: 0xf5922a }, conceal: { c: "#2f7fe0", hex: 0x2f7fe0 } };
export const bando = { aliado: 0, telefono: false };   // qué bando (0 o 1) se ve como aliado, y si rige el esquema del teléfono
export function asignarBandos(aliado, telefono = false) {
  const [a, e] = aliado === 1 ? [1, 0] : [0, 1];
  bando.aliado = a; bando.telefono = !!telefono;
  if (!telefono) {
    for (const i of [0, 1]) { TEAMCOL[i] = CLASICO.col[i]; TEAMCOL_LT[i] = CLASICO.lt[i]; TEAMGREY[i] = CLASICO.gris[i]; }
    return;
  }
  TEAMCOL[a] = COLOR_ALIADO.c; TEAMCOL[e] = COLOR_ENEMIGO.c;
  TEAMCOL_LT[a] = COLOR_ALIADO.lt; TEAMCOL_LT[e] = COLOR_ENEMIGO.lt;
  TEAMGREY[a] = COLOR_ALIADO.gris; TEAMGREY[e] = COLOR_ENEMIGO.gris;
}
export const esAliado = team => team === bando.aliado;
export const esquemaTelefono = () => bando.telefono;   // verde/rojo, formas y colores de orden: solo con body.apaisado

// Mapas que se ofrecen en la interfaz: los dieciocho de Volkus (Operaciones aprobadas 2024, 2025 y 2026).
// Los demás (también los seis de Armageddon, a1 a a6) siguen en el código, ocultos (una partida guardada en ellos se abre igual); para verlos todos: `?mapas=todos` en la
// dirección, o localStorage "skirmishtable.mapas" = "todos". Los mapas importados de TTS (sin grupo) se ven siempre.
export const MAPAS_OFRECIDOS = ["v1", "v2", "v3", "v4", "v5", "v6", "y1", "y2", "y3", "y4", "y5", "y6", "z1", "z2", "z3", "z4", "z5", "z6"];
export function mapaVisible(clave, mapa) {
  if (MAPAS_OFRECIDOS.includes(clave) || (mapa && !mapa.group)) return true;
  try {
    if (/[?&]mapas=todos\b/.test(location.search) || localStorage.getItem("skirmishtable.mapas") === "todos") return true;
  } catch (e) { /* sin navegador o sin almacenamiento */ }
  return false;
}
