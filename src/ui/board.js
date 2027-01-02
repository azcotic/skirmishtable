/**
 * SVG board rendering: terrain, objectives, operatives, shadows and the move overlay.
 */
import { state } from '../state.js';
import { WPN } from '../config.js';
import { CTRL, ENGAGE_COL, OBJ_R, COLOR_ALIADO, COLOR_ENEMIGO, ORDEN_COL, TEAMCOL, esquemaTelefono, TEAMCOL_LT, TEAMGREY, TEAMNAME, esAliado } from '../config.js';
import { actualizarBandos } from './bandos.js';
import { renderHud } from './hud.js';
import { VOLKUS_PIECES } from '../data/volkus-pieces.js';
import { distanciaRegla, isInjured } from '../engine/dice.js';
import { blobPoints, dist, opR, px, wallSegments } from '../engine/geometry.js';
import { chopIncrements, climbDown, climbUp, frontSteps, opLayer } from '../engine/movement.js';
import { LEVELS } from '../engine/grid.js';
import { engagements } from '../engine/engage.js';
import { SHOT_KINDS, shotsFrom } from '../engine/shots.js';
import { coneShadows, sightCone, visibilityPolygon } from '../engine/sight.js';
import { BH, BW, DECOR, DROPZONES, MAP, OBJECTIVES, OPS, OVERHEAD, TERRAIN } from '../engine/world.js';
import { controlDe } from '../engine/objetivos.js';
import { pump } from '../net/sync.js';
import { NS, el, lienzo, svg, derecho } from './dom.js';
import { transformRaiz } from './vista2d.js';
import { fotoDe } from '../view3d/foto-cenital.js';
import { RULES, fmtIn, moveLabel } from '../rules/index.js';
import { T, pulg } from '../i18n/es.js';
import { zonaActiva, zonasObjeto } from './despliegue.js';
import { alcanceColocacion, zonasColocacion } from './colocar.js';
import { dibujarObjeto, tieneDibujo } from './objetos-dibujo.js';
import { dibujarPechra } from './bandaestirpe-mapa.js';
import { dibujarPropuesta, dibujarRumbo } from './exoditas-mapa.js';
import { paInicial } from '../game/acciones.js';
import { dibujarMarcaRE, esMarcaRE } from './sucesores-mapa.js';
import { dibujarTrono } from './delirio-mapa.js';
import { blancosSecundarios, reglaArea, refreshSight, renderCard, renderShots, renderVerdict, tray } from './panels.js';
import { sincronizarObjetos } from '../game/objetos.js';
import { sincronizarBrechas } from '../game/kommandos.js';
import { TIPOS, objetivosDeMapa } from '../game/marcadores.js';
import { ANCHO_MATRIZ, cerrarControles, matrizDe, sincronizarLPA } from '../game/canoptico.js';
import { options } from './options.js';
import { TTS_OPS } from '../data/tts-ops.js';
import { lineasExposicion } from './expuesto.js';
import { THREAT_COL, dragThreat, threatImageURL, threatLabel, threatLevel } from './threat.js';
export const MARKER_R = 0.45;   // marker tokens on the table (about 23mm across)
import { sync3DOps, sync3DOverlay, three, view3D } from '../view3d/table3d.js';
import { retrato } from '../view3d/units.js';
import { alcanceActual } from './alcance.js';
import { urlSombra } from './sombra.js';
import { dibujarFragmentos, dibujarLluvia, dibujarVespid } from './vespid.js';
import { dibujarManifestacion } from './legion-mapa.js';
import { dibujarEmboscada } from './xv26-mapa.js';
import { dibujarEnterrados, dibujarTunel, dibujarVenenoMX } from './mantifex-mapa.js';
import { filtroDibujo, fotoAjustada, opacidadPenumbra } from './terreno.js';
import { dibujarPisos, pisoSobre, placa } from './alturas.js';

let gStatic, gObj, gOps, gOverlay, gTags, gMis;
// Un rectángulo que completa tu zona (campaña), sin la parte que ya pinta el principal: `z` sobresale por arriba o por la derecha
const sinSolape = (z, t) => z.x >= t.x && z.x + z.w <= t.x + t.w ? { ...z, h: Math.min(z.h, t.y - z.y) } : { ...z, x: t.x + t.w, w: z.x + z.w - t.x - t.w };
// how climbing this terrain is priced under the current ruleset
function climbText(z) {
  const M = RULES.moves, can = [["reposition", M.primary], ["dash", M.secondary], ["charge", M.charge]]
    .filter(([, m]) => m && m.climb).map(([t]) => T.mover.nombre[t]);
  return T.terreno.trepar(climbUp(z), climbDown(z), can);
}
// Pintado en pausa mientras se monta una partida (montaje.js). En pausa, buildStatic y renderAll ponen al día el estado pero solo apuntan
// qué falta dibujar; el montaje lo va pidiendo de a una parte (siguientePintado) y así ningún dibujo ocupa el hilo de un tirón.
let enPausa = false;
const falta = new Set(), aplazado = [];
export function pausarPintado() { enPausa = true; }
// Algo más que pintar o medir: enseguida o, en pausa, al final (o antes del mapa, si de eso depende su tamaño)
export const aplazarPintado = (f, antesDelMapa = false) => { if (!enPausa) return f(); aplazado.push(f); if (antesDelMapa) f.antes = true; };
// La siguiente parte por dibujar (una función), o null si no queda nada. El marcador y las barras van antes que el mapa: fijan el tamaño
// que le queda, y así el navegador mide el dibujo una sola vez.
export function siguientePintado() {
  const parte = (k, f) => () => { falta.delete(k); f(); }, otra = i => aplazado.splice(i, 1)[0];
  for (const k of ['barras', 'tarjeta']) if (falta.has(k)) return parte(k, PARTES[k]);
  const i = aplazado.findIndex(f => f.antes);
  if (i >= 0) return otra(i);
  if (falta.has('mesa')) return parte('mesa', () => { dibujarMesa(); falta.add('pisos').add('fichas'); });
  if (falta.has('pisos')) return parte('pisos', () => { if (MAP.fine) dibujarPisos(gStatic); });
  for (const k of ['fichas', 'avisar']) if (falta.has(k)) return parte(k, PARTES[k]);
  return aplazado.length ? otra(0) : null;
}
// Se acabó la pausa: lo que quedara por dibujar (solo si algo falló) sale de una vez
export function reanudarPintado() {
  enPausa = false;
  for (let f; (f = siguientePintado());) f();
}
export function buildStatic() {
  if (!MAP) return;             // aún no hay mesa (pantalla de inicio)
  if (enPausa) { falta.add('mesa'); return; }
  dibujarMesa();
  if (MAP.fine) dibujarPisos(gStatic);   // el borde y la altura de los pisos superiores (alturas.js), encima del terreno
}
function dibujarMesa() {
  svg.innerHTML = "";
  lienzo.g = el("g", {id: "raiz", transform: transformRaiz()}, svg);   // el giro del mapa en vertical (vista2d.js)
  gStatic = el("g", {"data-terreno":"1"});
  // heat glow for the Engage order
  const grad = el("radialGradient", {id:"hotglow"}, gStatic);
  for (const [off, col, op] of [["35%","#ff8c2e",0.9],["65%","#ff9d3d",0.45],["100%","#ff9d3d",0]]) {
    const s = document.createElementNS(NS, "stop");
    s.setAttribute("offset", off); s.setAttribute("stop-color", col); s.setAttribute("stop-opacity", op);
    grad.appendChild(s);
  }
  // la foto cenital de la mesa 3D (foto-cenital.js) si ya está hecha en este navegador; si no, el tablero de papel de siempre
  const foto = options.texturaMapa !== "no" ? fotoDe(MAP) : null, raya = foto ? "#ffffff" : "#d8cdb8";
  el("rect", {x:0, y:0, width:px(BW), height:px(BH), fill: foto ? "#23211d" : "#e9e1d1", rx:4}, gStatic);
  if (!foto && filtroDibujo()) gStatic.style.filter = filtroDibujo();
  if (foto) {
    const a = fotoAjustada(foto);   // con el contraste y el brillo del menú (terreno.js)
    el("image", {href: a.href, x:0, y:0, width:px(BW), height:px(BH), preserveAspectRatio:"none", "data-foto":"1", "data-origen":foto, ...(a.filtro ? {style:`filter:${a.filtro}`} : {})}, gStatic);
    el("rect", {x:0, y:0, width:px(BW), height:px(BH), fill:"#0b0d10", "fill-opacity":0.2}, gStatic);   // un velo: las fichas destacan
  }
  // inch grid
  for (let i = 1; i < BW; i++) el("line", {x1:px(i), y1:0, x2:px(i), y2:px(BH), stroke:raya, "stroke-width":i%5?0.5:1, "stroke-opacity": foto ? 0.09 : 1}, gStatic);
  for (let j = 1; j < BH; j++) el("line", {x1:0, y1:px(j), x2:px(BW), y2:px(j), stroke:raya, "stroke-width":j%5?0.5:1, "stroke-opacity": foto ? 0.09 : 1}, gStatic);
  // centreline runs between the drop zones
  if (MAP && MAP.dropEdge === "long")
    el("line", {x1:0, y1:px(BH/2), x2:px(BW), y2:px(BH/2), stroke:"#a89a80", "stroke-width":1, "stroke-dasharray":"6 5"}, gStatic);
  else
    el("line", {x1:px(BW/2), y1:0, x2:px(BW/2), y2:px(BH), stroke:"#a89a80", "stroke-width":1, "stroke-dasharray":"6 5"}, gStatic);
  // drop zones
  for (const dz of MAP && MAP.zonas ? [DROPZONES[0], ...(MAP.zonas.tuya.mas || []).map(z => ({ team: 0, muda: true, ...sinSolape(z, MAP.zonas.tuya) })), ...MAP.zonas.anj.map((z, n) => ({ team: 1, n: n + 1, ...z }))] : DROPZONES) {
    el("rect", {x:px(dz.x), y:px(dz.y), width:px(dz.w), height:px(dz.h),
      fill: TEAMCOL[dz.team], opacity: foto ? 0.17 : 0.14}, gStatic);
    if (dz.muda) continue;
    // de pie (vista2d.js) el rótulo va al centro de la zona: a lo ancho, o a lo alto si la zona es un borde largo
    const aLoAlto = lienzo.girarTextos && MAP && MAP.dropEdge === "long";
    const rotuloY = dz.n ? px(dz.y + dz.h * (dz.h > 10 ? 0.2 : 0.5)) + 5 : aLoAlto || (MAP && MAP.zonas && dz.w > dz.h) ? px(dz.y+dz.h/2)+5 : lienzo.girarTextos ? px(BH/2) : dz.y < BH/2 ? px(Math.min(1.1, dz.y+dz.h-0.4)) : px(BH-0.5);
    el("text", {x:px(dz.x+dz.w/2), y: rotuloY, ...(aLoAlto ? {transform:"rotate(0)"} : {}),
      "text-anchor":"middle", ...(foto ? {stroke:"#0b0d10", "stroke-width":3, "paint-order":"stroke"} : {}), fill: foto ? TEAMCOL_LT[dz.team] : !esquemaTelefono() ? (dz.team===0?"#b4571f":"#4a7a8c") : esAliado(dz.team) ? COLOR_ALIADO.txt : COLOR_ENEMIGO.txt,
      "font-family":"'Big Shoulders',sans-serif", "font-size":15, "font-weight":700,
      "letter-spacing":"2"}, gStatic).textContent = dz.n ? T.terreno.zonaANJ(dz.n) : T.terreno.zonaDescenso(TEAMNAME[dz.team]);
  }
  if (MAP && MAP.bordeSalida) el('text', { x: px(MAP.bordeSalida - 0.62), y: px(BH / 2) + 5, 'text-anchor': 'middle', fill: '#0c3a1c', 'font-family': "'Big Shoulders',sans-serif", 'font-size': 14, 'font-weight': 900, 'letter-spacing': 3, 'pointer-events': 'none' }, gStatic).textContent = T.campana.salida;      // la campaña: por dónde se escapa
  // terrain: walls as clean strips, rubble as irregular ruin footprints
  el("clipPath", {id:"boardclip"}, gStatic).appendChild(
    (() => { const r = document.createElementNS(NS, "rect");
      r.setAttribute("x", 0); r.setAttribute("y", 0);
      r.setAttribute("width", px(BW)); r.setAttribute("height", px(BH)); return r; })());
  if (MAP && MAP.fine) renderFineTerrain(foto);
  else {
    // height-scaled cast shadows first (sun from the north-west), then bodies
    const gShadow = el("g", {opacity:0.16, "clip-path":"url(#boardclip)"}, gStatic);
    for (const t of TERRAIN) {
      if (t.kind === "wall") {
        for (const s of wallSegments(t)) { // shadow per height section
          const off = s.z * 0.14;
          el("rect", {x:px(s.x+off), y:px(s.y+off), width:px(s.w), height:px(s.h), fill:"#33291d"}, gShadow);
        }
      } else {
        const off = t.z * 0.14;
        el("polygon", {points: blobPoints(t).map(p => px(p[0]+off) + "," + px(p[1]+off)).join(" "),
          fill:"#33291d"}, gShadow);
      }
    }
    const WALL_FILL = {2:"#45413a", 3:"#2b2a26", 4:"#15140f"};
    // fire steps first, under the walls: Vantage platforms that are Insignificant and
    // Exposed — they never block movement, sight or give cover, so they aren't TERRAIN
    for (const d of DECOR) {
      const r = el("rect", {x:px(d.x), y:px(d.y), width:px(d.w), height:px(d.h), rx:2,
        fill:"#d9b765", "fill-opacity":0.45, stroke:"#b08d3a", "stroke-width":1, "stroke-dasharray":"3 2"}, gStatic);
      const tip = document.createElementNS(NS, "title");
      tip.textContent = T.terreno.escalon;
      r.appendChild(tip);
    }
    for (const t of TERRAIN) {
      let elBody;
      if (t.kind === "wall") {
        const vert = t.h > t.w;
        for (const s of wallSegments(t)) {
          const seg = el("rect", {x:px(s.x), y:px(s.y), width:px(s.w), height:px(s.h),
            fill: t.acc ? "#a8721f" : t.hatch ? "#5a5244" : (WALL_FILL[s.z] || "#2b2a26"), "data-tid":t.id,
            ...(t.acc ? {stroke:PUERTA_COL, "stroke-width":1.2, "stroke-dasharray":"3 2"} : {})}, gStatic);
          const tip = document.createElementNS(NS, "title");
          tip.textContent = t.acc
            ? T.terreno.puerta(s.z)
            : t.hatch
            ? T.terreno.escotilla
            : t.noclimb
            ? T.terreno.mampara(s.z)
            : T.terreno.muro(s.z, climbText(s.z));
          seg.appendChild(tip);
          if (!t.noclimb && (vert ? s.h : s.w) >= 0.9)
            el("text", {x: px(vert ? s.x + s.w + 0.15 : s.x + s.w/2),
              y: px(vert ? s.y + s.h/2 : s.y + s.h + 0.42) + (vert ? 4 : 0),
              "text-anchor": vert ? "start" : "middle", fill:"#8b8072",
              "font-family":"'JetBrains Mono',monospace", "font-size":10, "font-weight":600,
              "pointer-events":"none"}, gStatic).textContent = s.z + '"';
        }
        continue;
      } else {
        const fill = t.kind === "heavy" ? (t.z >= 3 ? "#354b3b" : "#41584a") : "#7d9c81";
        elBody = el("polygon", {points: blobPoints(t).map(p => px(p[0]) + "," + px(p[1])).join(" "),
          fill, stroke: t.kind === "heavy" ? "#324437" : "#5d7a62", "stroke-width":1.5,
          "stroke-linejoin":"round", "data-tid": t.id}, gStatic);
        el("text", {x:px(t.x + t.w/2), y:px(t.y + t.h/2)+4, "text-anchor":"middle",
          fill: t.kind === "heavy" ? "#c8dccd" : "#26352a",
          "font-family":"'JetBrains Mono',monospace", "font-size":11, "font-weight":600,
          "pointer-events":"none"}, gStatic).textContent = t.z + '"';
      }
      const tip = document.createElementNS(NS, "title");
      tip.textContent = t.kind === "heavy"
        ? T.terreno.pesado(t.z, climbText(t.z))
        : T.terreno.ligero(t.z, climbText(t.z));
      elBody.appendChild(tip);
    }
  }
  gObj = el("g", {});
  gOverlay = el("g", {"pointer-events":"none"});
  gOps = el("g", {});
  gTags = el("g", {"pointer-events":"none"});   // shot tags, above the tokens
  gMis = el("g", {"pointer-events":"none", class:"mis-capa"});   // marcadores de misión sueltos y cargados (src/ui/misiones.js)
}
// Fine maps: the terrain grid drawn as merged cell rectangles, one SVG path per kind
// and height so thousands of footprint cells stay a handful of DOM nodes.
// foto: la escenografía ya se ve en la imagen; aquí queda solo lo que hace falta para jugar (puertas, alturas y las ayudas al pasar el ratón)
function renderFineTerrain(foto = null) {
  const f1 = v => +px(v).toFixed(1);
  const rp = (r, o = 0) => `M${f1(r.x + o)} ${f1(r.y + o)}h${f1(r.w)}v${f1(r.h)}h${-f1(r.w)}z`;
  const tip = (node, text) => { const t = document.createElementNS(NS, "title"); t.textContent = text; node.appendChild(t); return node; };
  const pat = el("pattern", {id:"ovhatch", width:7, height:7, patternUnits:"userSpaceOnUse", patternTransform:"rotate(45)"}, gStatic);
  el("rect", {width:7, height:7, fill:"#c9d7e4"}, pat);
  el("line", {x1:1, y1:0, x2:1, y2:7, stroke:"#9fb5cb", "stroke-width":2}, pat);
  if (OVERHEAD.length)
    tip(el("path", {d: OVERHEAD.map(r => rp(r)).join(""), fill: foto ? "#7fc4ff" : "url(#ovhatch)", opacity: foto ? 0.07 : 0.8}, gStatic),
      T.terreno.pisoSuperior(T.mover.nombre.reposition + (RULES.moves.charge ? "/" + T.mover.nombre.charge : "")));
  const byKZ = new Map();
  const puertas = TERRAIN.filter(t => t.acc);   // terreno accesible: se dibuja aparte, encima
  for (const t of TERRAIN) if (!t.acc) { const key = t.kind + "|" + t.z; if (!byKZ.has(key)) byKZ.set(key, []); byKZ.get(key).push(t); }
  const gShadow = el("g", {opacity:0.16, "clip-path":"url(#boardclip)"}, gStatic);
  if (!foto) for (const [key, list] of byKZ) {        // a smear from the foot to the tip, so thin walls read as height
    const z = +key.split("|")[1], d = list.map(t => rp(t)).join("");
    for (let f = 1; f <= 3; f++) {
      const o = (px(z * 0.14 * f / 3)).toFixed(1);
      el("path", {d, fill:"#33291d", transform:`translate(${o} ${o})`}, gShadow);
    }
  }
  if (DECOR.length)
    tip(el("path", {d: DECOR.map(r => rp(r)).join(""), fill:"#d9b765", "fill-opacity": foto ? 0 : 0.6, stroke:"#b08d3a", "stroke-width": foto ? 0 : 0.6}, gStatic),
      T.terreno.escalon);
  const WALL_FILL = z => z <= 2 ? "#4a453d" : z === 3 ? "#2e2c28" : z === 4 ? "#1f1e1a" : "#121110";
  const order = [...byKZ.keys()].sort((a, b) => {
    const rank = {light: 0, heavy: 1, wall: 2};
    const [ka, za] = a.split("|"), [kb, zb] = b.split("|");
    return rank[ka] - rank[kb] || za - zb;
  });
  for (const key of order) {
    const [kind, zs] = key.split("|"), z = +zs, list = byKZ.get(key);
    const fill = kind === "wall" ? WALL_FILL(z) : kind === "heavy" ? (z >= 3 ? "#354b3b" : "#41584a") : "#86a389";
    const text = kind === "wall"
      ? T.terreno.muro(z, climbText(z))
      : kind === "heavy"
      ? T.terreno.pesado(z, climbText(z))
      : T.terreno.ligero(z, climbText(z));
    tip(el("path", {d: list.map(t => rp(t)).join(""), fill: foto && kind === "light" ? "#4fbf7a" : foto ? "#000" : fill, "fill-opacity": !foto ? 1 : kind === "light" ? 0.24 : 0, stroke: foto ? "none" : fill, "stroke-width":0.6, "pointer-events":"all", "data-kind":kind}, gStatic), text);
  }
  if (puertas.length) {
    const pat2 = el("pattern", {id:"puertahatch", width:6, height:6, patternUnits:"userSpaceOnUse", patternTransform:"rotate(-45)"}, gStatic);
    el("rect", {width:6, height:6, fill:"#8a5a14"}, pat2);
    el("line", {x1:0, y1:0, x2:0, y2:6, stroke:"#e0a43a", "stroke-width":2.5}, pat2);
    tip(el("path", {d: puertas.map(t => rp(t)).join(""), fill:"url(#puertahatch)", "fill-opacity": foto ? 0.55 : 1, stroke:PUERTA_COL, "stroke-width": foto ? 0 : 1, "data-kind":"puerta"}, gStatic),
      T.terreno.puerta(Math.max(...puertas.map(t => t.z))));
  }
  for (const p of MAP.place || []) {        // rubble heights, as on the rect maps
    const tpl = VOLKUS_PIECES.templates[p.k];
    if (!tpl || tpl[4] === "step") continue;
    const r = p.a * Math.PI / 180, cx = tpl[2] * p.s, cz = tpl[3] * p.s;
    const X = p.x + cx * Math.cos(r) + cz * Math.sin(r), Y = p.y - cx * Math.sin(r) + cz * Math.cos(r);
    placa(gStatic, px(X), px(Y), pulg(tpl[5]), "altura", {escala: 0.8});
  }
}
function renderObjectives() {
  gObj.innerHTML = "";
  for (const o of OBJECTIVES) {
    const cd = controlDe(o, OPS), contest = cd.apl;   // el mismo control que puntúa (con los objetivos cargados)
    const owner = cd.controla === 0 || cd.controla === 1 ? cd.controla : -1;
    el("circle", {cx:px(o.x), cy:px(o.y), r:px(OBJ_R), fill:"#1b1712", stroke:"#c99a3f", "stroke-width":3}, gObj);
    // calavera de latón: cráneo, cuencas, nariz y dientes
    const k = px(OBJ_R) / 14, cal = el("g", {transform:`translate(${px(o.x)} ${px(o.y)}) scale(${k})`, opacity: owner === -1 ? 0.95 : 0.35}, derecho(el("g", {"pointer-events":"none"}, gObj), px(o.x), px(o.y)));
    el("path", {d:"M0-9C-5.6-9-8-5.4-8-1.6-8 1-6.9 2.4-5.4 3.2L-5 7.4H5L5.4 3.2C6.9 2.4 8 1 8-1.6 8-5.4 5.6-9 0-9Z", fill:"#d9b35c"}, cal);
    el("path", {d:"M-5.6-1.6 -1.4-.8 -2.2 2.2 -5 1.8ZM5.6-1.6 1.4-.8 2.2 2.2 5 1.8ZM0 1.8 1.2 4.2H-1.2ZM-2.3 5.2h.8v2.2h-.8ZM-.4 5.2h.8v2.2h-.8ZM1.5 5.2h.8v2.2h-.8Z", fill:"#1b1712"}, cal);
    el("circle", {cx:px(o.x), cy:px(o.y), r:px(OBJ_R)+4, fill:"none",
      stroke: owner===-1 ? "#8a7c60" : TEAMCOL[owner], "stroke-width": owner===-1?1:3,
      "stroke-dasharray": owner===-1 ? "3 4" : "none", opacity:.9}, gObj);
    el("text", {x:px(o.x), y:px(o.y)+4, "text-anchor":"middle", fill:"#fff3d6", stroke:"#0b0d10", "stroke-width":3, "paint-order":"stroke",
      "font-family":"'JetBrains Mono',monospace", "font-size":11, "font-weight":700}, gObj)
      .textContent = owner===-1 ? "" : T.terreno.objetivo(contest[owner]);
    // marcas de las operaciones (src/ui/misiones.js): transmitiendo (anillo dorado que late) y chapitas (asegurado,
    // saqueado, orbe, datos, inerte, descargado, dispositivos, mártires, barrido / despejado)
    const mk = marcasObjetivo.de(o.id);
    if (!mk) continue;
    const cx = px(o.x), cy = px(o.y), R = px(OBJ_R);
    const chapa = (dx, fill, glifo, titulo, color = "#14110e") => {
      const g = el("g", {class: "obj-marca", "pointer-events": "none"}, gObj);
      el("circle", {cx: cx + dx, cy: cy - R - 2, r: 11, fill, stroke: "#14110e", "stroke-width": 1.5}, g);
      el("text", {x: cx + dx, y: cy - R + 3, "text-anchor": "middle", fill: color, "font-size": 13, "font-weight": 800}, g).textContent = glifo;
      g.appendChild(document.createElementNS(NS, "title")).textContent = titulo;
    };
    if (mk.transmite) el("circle", {cx, cy, r: R + 10, fill: "none", stroke: "#e2b23c", "stroke-width": 3, "stroke-dasharray": "5 4", class: "obj-transmite", "pointer-events": "none"}, gObj);
    const ch = mk.chapas || [];   // chapitas en fila sobre el objetivo: asegurado, transmitiendo, saqueado, orbe, datos…
    ch.forEach((c, k) => chapa((k - (ch.length - 1) / 2) * 24, c.fill === 'bando0' ? TEAMCOL[0] : c.fill === 'bando1' ? TEAMCOL[1] : c.fill, c.glifo, c.titulo, c.color));
  }
  pintarMarcadoresMision();
}
// marcadores de misión en la mesa (estandarte, Inteligencia, Recuperación) y lo que lleva cada agente
function pintarMarcadoresMision() {
  if (!gMis) return;
  gMis.innerHTML = "";
  if (gMis.parentNode && gMis.parentNode.lastChild !== gMis) gMis.parentNode.appendChild(gMis);   // encima de las fichas
  const col = f => f === 'bando0' ? TEAMCOL[0] : f === 'bando1' ? TEAMCOL[1] : f;
  const gu = marcasObjetivo.guias();   // tu táctica: el territorio rival y la línea de los flancos
  if (gu) {
    const z = gu.zona;
    const r = el("rect", {x: px(z.x), y: px(z.y), width: px(z.w), height: px(z.h), fill: TEAMCOL[gu.bando], "fill-opacity": 0.07,
      stroke: TEAMCOL[gu.bando], "stroke-width": 2, "stroke-dasharray": "10 8", "stroke-opacity": 0.55, class: "mis-territorio"}, gMis);
    r.appendChild(document.createElementNS(NS, "title")).textContent = gu.texto;
    if (gu.linea) el("line", {x1: px(gu.linea[0]), y1: px(gu.linea[1]), x2: px(gu.linea[2]), y2: px(gu.linea[3]), stroke: TEAMCOL[gu.bando],
      "stroke-width": 3, "stroke-dasharray": "4 6", "stroke-opacity": 0.8, class: "mis-flanco"}, gMis);
  }
  for (const k of marcasObjetivo.sueltos()) {
    const g = el("g", {class: "mis-suelto"}, gMis), x = px(k.x), y = px(k.y), r = 10;
    el("polygon", {points: `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`, fill: col(k.fill), stroke: "#14110e", "stroke-width": 1.5}, g);
    el("text", {x, y: y + 4, "text-anchor": "middle", fill: k.color || "#14110e", "font-size": 11, "font-weight": 800}, g).textContent = k.glifo;
    g.appendChild(document.createElementNS(NS, "title")).textContent = k.titulo;
  }
  for (const k of marcasObjetivo.cargados()) {
    const o = OPS.find(p => p.id === k.lleva);
    if (!o || !o.alive) continue;
    const R = px(opR(o)), x = px(o.x) - R * 0.8, y = px(o.y) - R * 0.8 - k.i * 14;
    const g = el("g", {class: "mis-cargado"}, gMis);
    el("rect", {x: x - 8, y: y - 8, width: 16, height: 16, rx: 3, fill: col(k.fill), stroke: "#14110e", "stroke-width": 1.5}, g);
    el("text", {x, y: y + 4, "text-anchor": "middle", fill: k.color || "#14110e", "font-size": 11, "font-weight": 800}, g).textContent = k.glifo;
    g.appendChild(document.createElementNS(NS, "title")).textContent = k.titulo;
  }
}
// quién pone marcas en los objetivos (src/ui/misiones.js): (idObjetivo) => { asegurado, transmite, saqueado } | null
// sueltos(): [{ x, y, glifo, fill, titulo }] y cargados(): [{ lleva: id del agente, i, glifo, fill, titulo }]
export const marcasObjetivo = { de: () => null, sueltos: () => [], cargados: () => [], guias: () => null };
// la chapita del número: círculo = aliado, rombo = enemigo (no depende del color); con `texto` lleva el número del agente
function chapaBando(g, x, y, op, fill, texto) {
  const o = op.ready ? 1 : 0.55, ali = !esquemaTelefono() || esAliado(op.team);
  if (ali) el("circle", {cx:x, cy:y, r:esquemaTelefono() ? 8.5 : 8, fill, stroke:"#14110e", "stroke-width":esquemaTelefono() ? 1.2 : 1, opacity:o, "data-bando":"aliado"}, g);
  else el("polygon", {points:`${x},${y-10.5} ${x+10.5},${y} ${x},${y+10.5} ${x-10.5},${y}`, fill, stroke:"#14110e", "stroke-width":1.2, opacity:o, "data-bando":"enemigo"}, g);
  if (texto) el("text", {x, y:y+3.5, "text-anchor":"middle", fill:"#14110e", "font-family":"'Big Shoulders',sans-serif", "font-size":10, "font-weight":800}, g).textContent = texto;
}
function star4(cx, cy, ro, ri) { // four-pointed spiked star (official engage icon)
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? ro : ri;
    pts.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1));
  }
  return pts.join(" ");
}
// the red ring round a model in (or about to be in) engagement range
function engageRing(parent, x, y, R) {
  el("circle", {cx:px(x), cy:px(y), r:px(R)+12, fill:"none", stroke:ENGAGE_COL, "stroke-width":7, opacity:.25, "pointer-events":"none"}, parent);
  el("circle", {cx:px(x), cy:px(y), r:px(R)+12, fill:"none", stroke:ENGAGE_COL, "stroke-width":2.5,
    class:"engpulse", "data-engaged":"1", "pointer-events":"none"}, parent);
}
// The rings round the selected operative, out from its base edge: control range (white,
// solid) and the distance inside which terrain gives no cover (Kill Team 2″; red, dashed).
// [inches, colour, dash]; shared with the 3D table.
export function rangeRings() {
  const out = [[CTRL, "#f5e9d8", "none"]], far = RULES.cover ? RULES.cover.voidWithin : 2;
  if (far > CTRL + 1e-9) out.push([far, "#d0442c", "6 4"]);
  return out;
}
const BASE_TRAIL = "#e8822e";   // faint orange: the base's path and its outline per increment
const PUERTA_COL = "#d19a2e";   // ámbar: las puertas (terreno accesible) y el tramo que las cruza
// las animaciones de la mesa (animar.js): antes de borrar las fichas y al dibujar cada una
export const pintadoHooks = { antes: () => {}, ficha: () => {} };
// marcas de estado que otras reglas ponen en las fichas: (op) => [{ lado: 'izq' | 'der', fill, color, d (trazo de 24 × 24), texto, glifo, titulo }]
export const marcasAgente = [];
// zonas que otras reglas sombrean bajo los movimientos: () => [{ d (trazo en px del mapa), fill, opacidad, borde?, nombre }]
export const capasMapa = [];
// señales de la misión: listas de { circulo: [x, y, r] o rect: [x, y, w, h], tono, texto } en pulgadas; las pintan el mapa 2D y la mesa 3D
export const senalesMapa = [];
export const senales = () => senalesMapa.flatMap(f => f());
export const TONO_SENAL = { hacer: ["#ffb02e", 0.3], meta: ["#ff4a2e", 0.45], tuyo: ["#2fd06a", 0.4], nada: ["#6d7a7a", 0.45] };
function pintarSenales() {
  const libres = [];
  for (const s of senales()) {
    const [col, op] = TONO_SENAL[s.tono], c = s.circulo, r = s.rect;
    const a = { fill: col, "fill-opacity": r ? op * 0.45 : op, stroke: col, "stroke-width": 3, "stroke-dasharray": s.tono === "nada" ? "4 5" : "none", "pointer-events": "none", "data-senal": s.tono };
    if (c) el("circle", { cx: px(c[0]), cy: px(c[1]), r: px(c[2]), ...a }, gOverlay); else el("rect", { x: px(r[0]), y: px(r[1]), width: px(r[2]), height: px(r[3]), ...a }, gOverlay);
    // el letrero, encima de las fichas
    if (s.texto) placa(gTags, px(c ? c[0] : r[0] + r[2] / 2), px(c ? c[1] : r[1] + r[3] / 2), s.texto, s.tono, { dy: c ? px(c[2]) + 12 : 0, escala: 0.95, evita: libres, attrs: { "data-letrero-senal": s.tono } });
  }
}
function pintarMarcas(op, g) {
  const lista = marcasAgente.flatMap(f => f(op)), R = px(opR(op)), n = { izq: 0, der: 0 }, total = lista.filter(m => m.lado === 'der').length;
  if (!lista.length) return;
  const cx = px(op.x), cy = px(op.y), capa = derecho(el("g", {"pointer-events":"none", "data-marcas":op.id}, g), cx, cy);
  for (const m of lista) {
    const i = n[m.lado]++, col = Math.floor(i / 3), x = m.lado === "izq" ? cx - R - 3 : cx + R + 4 + col * 15, y = m.lado === "izq" ? cy : cy + (i % 3 - (Math.min(3, total - col * 3) - 1) / 2) * 15;
    el("circle", {cx:x, cy:y, r:7.6, fill:m.fill, stroke:"#0b0d10", "stroke-width":1.3}, capa);
    if (m.d) el("path", {d:m.d, fill:m.color, transform:`translate(${(x - 5).toFixed(1)} ${(y - 5).toFixed(1)}) scale(.417)`}, capa);
    if (m.texto) el("text", {x, y:y + 4, transform:"rotate(0)", "text-anchor":"middle", fill:m.color, "font-family":"'Big Shoulders',sans-serif", "font-size":11, "font-weight":800}, capa).textContent = m.texto;
    capa.lastChild.appendChild(document.createElementNS(NS, "title")).textContent = m.titulo;
  }
}
function renderOps() {
  pintadoHooks.antes();
  gOps.innerHTML = "";
  dibujarTunel({el, g: gOps, px, derecho});   // el TÚNEL de los Mántifex, debajo de todo lo demás
  // markers placed from the Ops panel (grenades, mission tokens), under the operatives
  for (const m of tray.marcadores || []) {
    const t = m.tipo === "ficha" && m.datos && Number.isInteger(m.datos.k) ? TTS_OPS.tokens[m.datos.k] : null;
    if (!t) continue;
    const r = px(MARKER_R);
    el("circle", {cx:px(m.x), cy:px(m.y), r:r + 1.5, fill:"#14110e", opacity:.6, "pointer-events":"none"}, gOps);
    derecho(el("image", {href:t.img, x:px(m.x) - r, y:px(m.y) - r, width:2 * r, height:2 * r,
      "clip-path":"circle(50%)", "pointer-events":"none"}, gOps), px(m.x), px(m.y)).appendChild(
      document.createElementNS(NS, "title")).textContent = t.name;
  }
  // Matriz de nodos de obeliscos (Círculo Canóptico): franjas de 20 mm entre nodos a 6″ o menos, bajo los nodos
  for (const s of [0, 1]) {
    const mat = matrizDe(tray.marcadores, s, OPS, tray.manipulador);
    for (const [a, b] of mat.enlaces) {
      el("line", {x1:px(a.x), y1:px(a.y), x2:px(b.x), y2:px(b.y), stroke:"#0a1418", "stroke-width":px(ANCHO_MATRIZ) + 3, opacity:.5, "stroke-linecap":"round", "pointer-events":"none"}, gOps);
      el("line", {x1:px(a.x), y1:px(a.y), x2:px(b.x), y2:px(b.y), stroke:"#3ed860", "stroke-width":px(ANCHO_MATRIZ), opacity:.35, "pointer-events":"none"}, gOps);
      el("line", {x1:px(a.x), y1:px(a.y), x2:px(b.x), y2:px(b.y), stroke:TEAMCOL[s], "stroke-width":1.5, "stroke-dasharray":"6 4", opacity:.9, "pointer-events":"none"}, gOps);
    }
  }
  // marcadores de la mesa (tray.marcadores: humo, nube, depósitos, barricadas...): un solo dibujo para todos.
  // Los objetivos del mapa se dibujan aparte (OBJECTIVES), así que aquí se saltan los de tipo 'objetivo'.
  for (const m of state.propuesta && TIPOS[state.propuesta.tipo] ? [...(tray.marcadores || []), state.propuesta] : tray.marcadores || []) {
    const t = TIPOS[m.tipo];
    if (!t || m.tipo === "objetivo" || (m.tipo === "tunel" && m !== state.propuesta) || (m.tipo === "ficha" && m.datos && Number.isInteger(m.datos.k))) continue;
    const seg = t.forma === "segmento" ? {x1:px(m.x - Math.cos(m.rot || 0) * m.largo / 2), y1:px(m.y - Math.sin(m.rot || 0) * m.largo / 2),
      x2:px(m.x + Math.cos(m.rot || 0) * m.largo / 2), y2:px(m.y + Math.sin(m.rot || 0) * m.largo / 2), "stroke-linecap":"round", "pointer-events":"none"} : null;
    const propio = tieneDibujo(m.tipo), colBando = m.equipo === 0 || m.equipo === 1 ? TEAMCOL[m.equipo] : t.color;
    if (propio) dibujarObjeto(seg ? m : {...m, x:0, y:0}, px(1), colBando, seg ? gOps : el("g", {transform:`translate(${px(m.x)} ${px(m.y)})`}, derecho(el("g", {}, gOps), px(m.x), px(m.y))));
    if (seg && !propio) el("line", {...seg, stroke:"#0a1418", "stroke-width":Math.max(9, px(m.r * 2) + 5)}, gOps);   // contorno oscuro: se lee sobre el mapa claro
    const nodo = propio ? null : seg
      ? el("line", {...seg, stroke:m.equipo === 0 || m.equipo === 1 ? TEAMCOL[m.equipo] : t.color, "stroke-width":Math.max(5, px(m.r * 2) + 1), "stroke-dasharray":m.tipo === "escalera" ? "6 4" : null}, gOps)
      : el("circle", {cx:px(m.x), cy:px(m.y), r:px(m.r), fill:t.color, opacity:.45, stroke:t.color, "stroke-dasharray":"4 3", "pointer-events":"none"}, gOps);
    if (nodo) nodo.appendChild(document.createElementNS(NS, "title")).textContent = T.marcadores[m.tipo] || m.tipo;
    if (m === state.propuesta) {   // lo que aún no se colocó: verde si vale ahí, rojo si no, y latiendo
      const col = m.no ? "#ff5a48" : "#7dff9a", o = {fill:"none", stroke:col, "stroke-width":3, "pointer-events":"none", class:"propuesta"};
      el("circle", {cx:px(m.x), cy:px(m.y), r:px(seg ? m.largo / 2 + 0.25 : Math.max(m.r, 0.5)) + 5, ...o}, gOps);
      if (m.alcance) el("circle", {cx:px(m.x), cy:px(m.y), r:px(m.alcance), ...o, "stroke-dasharray":"7 5", "stroke-width":2}, gOps);
      if (!seg) el("path", {d:`M${px(m.x) - 9} ${px(m.y)}h18M${px(m.x)} ${px(m.y) - 9}v18`, ...o}, gOps);
      dibujarPropuesta({el, g: gOps, px}, m);      // la carrera de un jinete exodita y hacia dónde queda mirando
    }
    if (m.tipo === "lluvia") dibujarLluvia({el, g: gOps, px}, m);   // Lluvia de neutrones (Aguijones Alados Véspid)
    if (m.tipo === "pechra") dibujarPechra({el, g: gOps, px}, m);   // Bandaestirpe Acechante
    if (m.tipo === "tronoDE") dibujarTrono({el, g: gOps, px}, m);   // Caballeros del Delirio: El Decreto del Rey
    if (esMarcaRE(m.tipo)) dibujarMarcaRE({el, g: gOps, px}, m);   // Sucesores Recuperadores
    if (m.tipo === "emboscadaXV") dibujarEmboscada({el, g: gOps, px}, m);   // Exoarmaduras XV26 Sigilo
    if (m.tipo === "manifestacion") dibujarManifestacion({el, g: gOps, px, derecho}, m);   // Legión de los Condenados
    if (m.tipo === "nodo") {   // Nodo de obeliscos: aro del color del bando y un obelisco verde encima
      const cx = px(m.x), cy = px(m.y), r = px(m.r);
      el("circle", {cx, cy, r, fill:"#0a1418", stroke:m.equipo === 0 || m.equipo === 1 ? TEAMCOL[m.equipo] : t.color, "stroke-width":2.5, "pointer-events":"none"}, gOps);
      el("polygon", {points:`${cx},${cy - r * .85} ${cx + r * .42},${cy} ${cx},${cy + r * .85} ${cx - r * .42},${cy}`, fill:"#3ed860", stroke:"#b8ffc8", "stroke-width":1, "pointer-events":"none"}, gOps)
        .appendChild(document.createElementNS(NS, "title")).textContent = T.marcadores.nodo;
      // su número (Nodo 1, 2, 3: como en la ventana para moverlos)
      const n = (tray.marcadores || []).filter(x => x.tipo === "nodo" && x.equipo === m.equipo).indexOf(m) + 1;
      derecho(el("text", {x:cx + r * 1.1, y:cy - r * .6, "font-size":Math.max(10, r * 1.1), "font-weight":700, fill:"#0a1418", stroke:"#b8ffc8", "stroke-width":3, "paint-order":"stroke", "pointer-events":"none"}, gOps), cx + r * 1.1, cy - r * .6).textContent = n;
    }
  }
  // engaged pairs: a red ring round both models and a line between them
  for (const [a, b] of engagements()) {
    el("line", {x1:px(a.x), y1:px(a.y), x2:px(b.x), y2:px(b.y), stroke:ENGAGE_COL, "stroke-width":2.5,
      "stroke-dasharray":"5 3", opacity:.8, "pointer-events":"none"}, gOps);
    for (const o of [a, b]) engageRing(gOps, o.x, o.y, opR(o));
  }
  dibujarEnterrados({el, g: gOps, px, derecho});   // los Mántifex bajo tierra, junto a su marcador 0
  for (const op of OPS) {
    if (!op.alive || op.bajoTierra) continue;
    // an expended operative's whole token (order chip and wounds too) loses most of its colour
    const g = el("g", {"data-oid": op.id, cursor:"pointer", style:"touch-action:none" + (op.ready ? "" : ";filter:grayscale(.8) brightness(.85)")}, gOps);
    const R = opR(op);
    // generous invisible hit target so tokens are grabbable on touch screens
    el("circle", {cx:px(op.x), cy:px(op.y), r:px(R + 0.5), fill:"rgba(0,0,0,0)"}, g);
    if (state.sel && state.sel.id === op.id) {
      // range rings, measured from the base edge as the rules do (as on the 3D table):
      // control range (shaded, solid) and the 2″ inside which cover doesn't count (red)
      el("circle", {cx:px(op.x), cy:px(op.y), r:px(R+CTRL), fill:TEAMCOL[op.team], opacity:.12, "pointer-events":"none", "data-sel":"1"}, g);
      for (const [r, col, dash] of rangeRings())
        el("circle", {cx:px(op.x), cy:px(op.y), r:px(R + r), fill:"none", stroke:col, "data-ring": r,
          "stroke-width":1.5, "stroke-dasharray":dash, opacity:.85, "pointer-events":"none"}, g);
      for (const [r, col] of rangeRings())
        el("text", {x:px(op.x), y:px(op.y - R - r) + 11, "text-anchor":"middle", fill:col, stroke:"#14110e",
          "stroke-width":2.5, "paint-order":"stroke", "font-family":"'JetBrains Mono',monospace", "font-size":9.5,
          "font-weight":700, "pointer-events":"none", "data-sel":"1"}, g).textContent = fmtIn(r) + "″";
      el("circle", {cx:px(op.x), cy:px(op.y), r:px(R)+2.5, fill:"none", stroke:"#f5e9d8", "stroke-width":2, opacity:.9, "data-sel":"1"}, g);
    }
    if (ofrecidos.es(op)) el("circle", {cx:px(op.x), cy:px(op.y), r:px(R)+6, fill:"none", stroke:"#ffd15c", "stroke-width":4, "data-ofrecido":op.id, "pointer-events":"none"}, gOps);   // fuera de g: los usados van en gris
    const moved = op.used.some(u => u === "reposition" || u === "dash" || u === "charge");
    const fill = moved || !op.ready ? TEAMGREY[op.team] : TEAMCOL[op.team];
    if (RULES.orders && op.order === "engage") { // hot ember glow — active and dangerous (dimmed once expended)
      const glow = el("circle", {cx:px(op.x), cy:px(op.y), r:px(R)+11, fill:"url(#hotglow)"}, g);
      if (op.ready) glow.setAttribute("class", "hotpulse");
      else glow.setAttribute("opacity", "0.3");
    }
    el("circle", {cx:px(op.x), cy:px(op.y), r:px(R), fill,
      stroke:"#14110e", "stroke-width":1.5, opacity: op.ready ? 1 : 0.55}, g);
    // la imagen de la miniatura (generada desde su modelo 3D, solo en este navegador); sin ella, el número
    const img = retrato(op);
    if (img) {
      const cid = `retrato-${op.id}`;
      const cp = el("clipPath", {id: cid}, g);
      el("circle", {cx:px(op.x), cy:px(op.y), r:px(R)}, cp);
      const im = el("image", {x:px(op.x-R), y:px(op.y-R), width:px(2*R), height:px(2*R), "clip-path":`url(#${cid})`,
        "pointer-events":"none", opacity: op.ready ? 1 : 0.55, preserveAspectRatio: /^https?:/.test(img) ? "xMidYMin slice" : "xMidYMid slice"}, g);
      im.setAttribute("href", img);
      derecho(im, px(op.x), px(op.y));   // la miniatura se ve derecha aunque el mapa esté girado
      el("circle", {cx:px(op.x), cy:px(op.y), r:px(R)-1.5, fill:"none", stroke:fill, "stroke-width":3,
        opacity: op.ready ? 1 : 0.55, "pointer-events":"none"}, g);
      // número del agente en una chapita abajo a la izquierda: redonda si es aliado, rombo si es enemigo (no depende del color)
      chapaBando(g, px(op.x-R*0.78), px(op.y+R*0.78), op, fill, op.id);
    } else {
      el("text", {x:px(op.x), y:px(op.y)+4, "text-anchor":"middle", fill:"#14110e",
        "font-family":"'Big Shoulders',sans-serif", "font-size":13, "font-weight":800,
        opacity: op.ready ? 1 : 0.55}, g).textContent = op.id;
      if (esquemaTelefono()) chapaBando(g, px(op.x-R*0.78), px(op.y+R*0.78), op, fill);
    }
    // order token, official style: orange chip with a white icon while ready
    // (spiked star = Engage, dome = Conceal), flipped to its dark face when expended.
    // Rulesets without orders get a plain ready/expended dot.
    const tx = px(op.x + R * 0.82), ty = px(op.y - R * 0.82);
    const tr = esquemaTelefono() ? 9 : 7.5;
    // la orden va en su propio color, aparte del bando: naranja = trabarse, azul = ocultarse (también apostado: se ve de un vistazo)
    const ordCol = RULES.orders && esquemaTelefono() ? ORDEN_COL[op.order === "engage" ? "engage" : "conceal"] : null;
    const chip = ordCol ? ordCol.c : op.ready ? "#e8722e" : "#332619";
    const icon = ordCol ? "#ffffff" : op.ready ? "#fff3e4" : "#a97844";
    if (ordCol) el("circle", {cx:px(op.x), cy:px(op.y), r:px(R)-5, fill:"none", stroke:ordCol.c, "stroke-width":2.2, opacity:.95, "pointer-events":"none", "data-orden":op.order === "engage" ? "engage" : "conceal"}, g);
    el("circle", {cx:tx, cy:ty, r:RULES.orders ? tr : 4.5, fill:chip, stroke:"#14110e", "stroke-width":esquemaTelefono() ? 1.2 : 1, "data-chip-orden":op.order === "engage" ? "engage" : "conceal"}, g);
    if (!RULES.orders) {}
    else if (op.order === "engage")
      el("polygon", {points: star4(tx, ty, tr - 1.8, 2.1), fill:icon}, g);
    else
      derecho(el("path", {d:`M ${(tx-4.2).toFixed(1)} ${(ty+2.4).toFixed(1)} a 4.2 4.2 0 0 1 8.4 0 z`, fill:icon}, g), tx, ty);
    if (isInjured(op)) el("circle", {cx:px(op.x+R*0.8), cy:px(op.y+R*0.8), r:4, fill:"#d3a04a", stroke:"#14110e", "stroke-width":1}, g);
    dibujarFragmentos({el, g, px, derecho}, op);   // fichas de Fragmento de neutrones
    dibujarVenenoMX({el, g, px, derecho}, op);     // ficha de Veneno de los Mántifex
    // la altura: arriba de un piso lleva un aro celeste y su placa; en la mesa con un piso encima, la placa dice que está debajo
    const techo = !op.z && pisoSobre(op.x, op.y);
    if (op.z) el("circle", {cx:px(op.x), cy:px(op.y), r:px(R)+4.5, fill:"none", stroke:"#8fd0ff", "stroke-width":3, "pointer-events":"none"}, g);
    if (op.z || techo) placa(g, px(op.x), px(op.y), op.z ? `▲ ${pulg(op.z)}` : T.mover.destino.debajo, op.z ? "piso" : "altura", {dy: -px(R) - 13, escala: 0.8, attrs: {"data-altura": op.z || 0}});
    // bajo la ficha: barra de heridas (verde, ámbar herido, rojo crítico) y, si aún no actuó, sus PA en rombos dorados.
    // Va en un grupo que se endereza con el mapa girado (derecho), así siempre queda debajo en la pantalla.
    const cx = px(op.x), cy = px(op.y), rp = px(R), bw = Math.max(26, rp * 1.7), pct = Math.max(0, Math.min(1, op.wounds / op.maxW));
    const hp = derecho(el("g", {"pointer-events":"none", "data-heridas":op.id}, g), cx, cy);
    el("rect", {x:(cx - bw / 2 - 1).toFixed(1), y:(cy + rp + 2).toFixed(1), width:(bw + 2).toFixed(1), height:6, fill:"#14110e", stroke:"#6e5126", "stroke-width":.8}, hp);
    el("rect", {x:(cx - bw / 2).toFixed(1), y:(cy + rp + 3).toFixed(1), width:(bw * pct).toFixed(1), height:4,
      fill: op.wounds <= op.maxW / 4 ? "#e0573f" : isInjured(op) ? "#d3a04a" : "#7fd08e"}, hp);
    if (op.ready && op.apl > 0) {
      const n = Math.max(paInicial(op), op.ap), paso = 7.5, x0 = cx - (n - 1) * paso / 2, y0 = cy + rp + 12.5;
      for (let i = 0; i < n; i++) {
        const x = x0 + i * paso;
        el("path", {d:`M ${x.toFixed(1)} ${(y0 - 3.2).toFixed(1)} l 3.2 3.2 l -3.2 3.2 l -3.2 -3.2 z`, fill: i < op.ap ? "#f0c060" : "#2a1d0c", stroke:"#14110e", "stroke-width":1}, hp);
      }
    }
    dibujarRumbo({el, g, px}, op);      // el frente de los jinetes exoditas
    pintarMarcas(op, g);
    pintadoHooks.ficha(op, g);
  }
}
// Where the valid-shots view looks from: the landing spot while dragging (nothing while
// the drag has no legal landing), else the selected operative. Shared with the 3D table.
export function shotEye() {
  const d = state.drag;
  if (d && d.active) return d.valid && d.path && d.goal ? {x: d.goal[0], y: d.goal[1], z: d.goalZ || 0, team: d.op.team, op: d.op, landing: true} : null;
  return state.sel && state.sel.alive && !state.sel.bajoTierra ? {x: state.sel.x, y: state.sel.y, z: state.sel.z || 0, team: state.sel.team, op: state.sel, landing: false} : null;
}
// one colour per shot judgement, on the 2D map, the 3D table and the side panel
export const SHOT_COL = {clear: "#3f9a3a", cover: "#d79a1e", obscured: "#8d5fa8", concealed: "#a8873f", engaged: "#b5523b", hidden: "#857b70"};
// What the deciding line meets: the obscuring terrain, or the cover whenever the target is
// in it; nothing for a clear shot or one that isn't visible.
export function shotHit(sh) {
  return sh.kind === "obscured" ? sh.sight.obscBy : sh.inCover ? sh.sight.coverBy : null;
}
// A sight cone on the map: from the shooter's chosen base point to the whole of the
// target's base, tinted with the shot's colour, the slices that walls or heavy terrain
// block shaded dark, and a dot on the point the shooter picked.
function drawCone([ax, ay, az = 0], o, col, {strong = false, dashed = false} = {}) {
  const rays = sightCone(ax, ay, o, 32, az);
  if (!rays) return;
  const poly = pts => "M" + pts.map(([x, y]) => px(x).toFixed(1) + " " + px(y).toFixed(1)).join(" L") + "Z";
  const g = el("g", {"pointer-events": "none", "data-cone": strong ? "target" : ""}, gOverlay);
  el("path", {d: poly([[ax, ay], ...rays.map(r => [ax + r.ux * r.far, ay + r.uy * r.far])]),
    fill: col, "fill-opacity": strong ? 0.24 : 0.13, stroke: col, "stroke-opacity": strong ? 0.9 : 0.6,
    "stroke-width": strong ? 1.4 : 1, "stroke-dasharray": dashed ? "3 4" : "none", "stroke-linejoin": "round"}, g);
  const shade = coneShadows(ax, ay, rays);
  if (shade.length) el("path", {d: shade.map(poly).join(" "), fill: "#33291d", "fill-opacity": strong ? 0.5 : 0.35,
    "data-cone-shade": shade.length}, g);
  el("circle", {cx: px(ax), cy: px(ay), r: strong ? 3.5 : 2.5, fill: col, stroke: "#14110e", "stroke-width": 1}, g);
}
function renderShadows(eye) {
  const foto = options.texturaMapa !== "no" && fotoDe(MAP);   // sobre la foto, oscura de por sí, la sombra va más marcada
  const g = el("g", {opacity: opacidadPenumbra(!!foto), "data-penumbra":"1", "clip-path":"url(#boardclip)", "pointer-events":"none"}, gOverlay);
  const color = foto ? "#05070a" : "#33291d";
  if (LEVELS.length) el("image", {href: urlSombra(eye.x, eye.y, eye.z || 0, color), x:0, y:0, width:px(BW), height:px(BH), preserveAspectRatio:"none", "data-sombra":eye.z || 0}, g);   // con pisos: según la altura
  else {
  const poly = visibilityPolygon(eye.x, eye.y).map(p => px(p[0]).toFixed(1) + " " + px(p[1]).toFixed(1));
  el("path", {d: `M0 0H${px(BW)}V${px(BH)}H0Z M${poly.join(" L")}Z`,
    fill: color, "fill-rule":"evenodd"}, g);
  }
  // Every enemy, marked by how a shot at it is judged (base-to-base cover lines, so a
  // model peeking around a corner still counts): solid ring = a valid target, dashed =
  // not one. The cone runs from the base point the shooter picked to the whole target
  // base (dot = where the deciding line crosses cover or obscuring terrain); none to an
  // enemy it can't see. The chosen target's cone is drawn bolder further down.
  const chosen = state.lastShot && !eye.landing ? state.target : null;
  for (const sh of shotsFrom(eye)) {
    const o = sh.target, col = SHOT_COL[sh.kind], k = SHOT_KINDS[sh.kind];
    if (sh.line && o !== chosen) drawCone(sh.sight.from, o, col, {dashed: !k.valid});
    const hit = shotHit(sh);
    if (hit) el("circle", {cx:px(hit.at[0]), cy:px(hit.at[1]), r:3.5, fill:col, stroke:"#14110e", "stroke-width":1}, gOverlay);
    const oR = opR(o);
    if (sh.kind === "clear")
      el("circle", {cx:px(o.x), cy:px(o.y), r:px(oR)+8, fill:"none", stroke:col, "stroke-width":5, opacity:0.25}, gOverlay);
    el("circle", {cx:px(o.x), cy:px(o.y), r:px(oR)+4, fill:"none", stroke:col,
      "stroke-width": k.valid ? 2.5 : 1.5, "stroke-dasharray": k.valid ? "none" : "4 3", opacity: k.valid ? 1 : 0.8}, gOverlay);
    // la etiqueta va encima de la ficha en pantalla (debajo están sus heridas y PA): un grupo que se endereza con el mapa girado
    const et = derecho(el("g", {"pointer-events":"none"}, gTags), px(o.x), px(o.y));
    el("text", {x:px(o.x), y:px(o.y - oR)-7, "text-anchor":"middle", fill:col, stroke:"#f5efe2", "stroke-width":3, transform:"rotate(0)",
      "paint-order":"stroke", "font-family":"'JetBrains Mono',monospace", "font-size":9.5, "font-weight":600,
      "data-shot": sh.kind}, et).textContent = T.disparo.etiqueta[sh.kind] || k.tag;
  }
}
// The move label: "Reposition 5" / 6"", or both actions when the move chains into the second.
export function dragLabelText() {
  const d = state.drag;
  const chained = d.total > d.primAllow + 1e-9 && d.p2;
  const M = T.mover;
  let txt = chained
    ? M.etiquetaDoble(d.p1.type, d.primAllow, d.p2.type, d.total - d.primAllow, d.secAllow)
    : M.etiqueta(d.p1.type, d.total, d.primAllow);
  if (d.goalZ) txt += M.alPiso(d.goalZ, LEVELS[d.goalLayer - 1].name);
  else if (d.path && opLayer(d.op)) txt += M.aLaMesa;
  if (d.partial) txt += M.parcial;
  else if (d.clamped && d.total >= d.primAllow + d.secAllow - 1e-9) txt += M.maximo;
  if (!d.valid) txt += ` — ${M.motivo[d.why || "occupied"]}`;
  else if (d.foes && d.foes.length) txt += M.contra(d.foes.map(f => f.name));
  return txt;
}
// A charging enemy's route to the ghost, moving from the enemy towards it in the picked
// style: a faint track, flowing dashes or comets on it (SMIL, timed from the page's start,
// so the redraw on every pointer move doesn't restart them), an arrowhead, and a dashed
// outline of the enemy's base where the charge would stop.
export const CHARGE_SPEED = 6;   // inches per second, for the comets; the dashes flow slower
function chargePath2D(o, route) {
  const pts = route.map(p => [px(p[0]), px(p[1])]), col = THREAT_COL.charge, style = state.threatPaths;
  const d = "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L");
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const g = el("g", {"pointer-events":"none", "data-charge-path": style}, gOverlay);
  el("path", {d, fill:"none", stroke:col, "stroke-width": style === "arrow" ? 2.4 : 1.6, opacity: style === "arrow" ? 0.85 : 0.3,
    "stroke-linejoin":"round", "stroke-linecap":"round"}, g);
  if (style === "flow") {
    const p = el("path", {d, fill:"none", stroke:col, "stroke-width":2.6, "stroke-dasharray":"8 8", "stroke-linecap":"round", opacity:0.9}, g);
    el("animate", {attributeName:"stroke-dashoffset", from:0, to:-16, dur:"0.4s", begin:"0s", repeatCount:"indefinite"}, p);
  } else if (style === "comet") {
    const dur = Math.max(0.5, len / px(CHARGE_SPEED));
    for (const [r, op, lead] of [[4.2, 1, 0.1], [3.2, 0.6, 0.05], [2.3, 0.35, 0]]) {
      // at (0, 0) until the motion places it, so hidden until then too; the head starts early
      const c = el("circle", {r, fill:col, opacity:op, visibility:"hidden"}, g), begin = `${(-lead * dur).toFixed(3)}s`;
      el("animateMotion", {path:d, dur:`${dur.toFixed(2)}s`, begin, repeatCount:"indefinite"}, c);
      el("set", {attributeName:"visibility", to:"visible", begin}, c);
    }
  }
  // arrowhead on the last leg, and the enemy's base where it would end up
  const [ax, ay] = pts[pts.length - 2], [bx, by] = pts[pts.length - 1], a = Math.atan2(by - ay, bx - ax), s = 9;
  const tip = (t, r) => `${(bx + Math.cos(a + t) * r).toFixed(1)},${(by + Math.sin(a + t) * r).toFixed(1)}`;
  el("polygon", {points: [tip(0, 0), tip(Math.PI - 0.45, s), tip(Math.PI + 0.45, s)].join(" "), fill:col, opacity:0.9}, g);
  el("circle", {cx:bx, cy:by, r:px(opR(o)), fill:col, "fill-opacity":0.08, stroke:col, "stroke-width":1.3,
    "stroke-dasharray":"3 3", opacity:0.8}, g);
}
// The landing ghost under threat: a ring in the colour of the worst threat, a line from
// each enemy that could reach it (solid red = charge, dashed amber = shoot without cover),
// and who, under the move label.
function threatGhost(at, [gx, gy], R, routes) {
  const lvl = threatLevel(at);
  if (!lvl) return;
  for (const o of at.close) if (!at.charge.includes(o))
    el("line", {x1:px(o.x), y1:px(o.y), x2:px(gx), y2:px(gy), stroke:THREAT_COL.close, "stroke-width":2,
      "stroke-dasharray":"6 4", opacity:0.9, "pointer-events":"none"}, gOverlay);
  for (const o of at.charge) {
    const route = routes && routes.get(o);
    if (route && route.length > 1) { chargePath2D(o, route); continue; }
    el("line", {x1:px(o.x), y1:px(o.y), x2:px(gx), y2:px(gy), stroke:THREAT_COL.charge, "stroke-width":2.5,
      opacity:0.9, "pointer-events":"none"}, gOverlay);
  }
  el("circle", {cx:px(gx), cy:px(gy), r:px(R)+5, fill:"none", stroke:THREAT_COL[lvl], "stroke-width":3.5, "data-threat-ghost":lvl}, gOverlay);
  el("text", {x:px(gx)+16, y:px(gy)+4, fill:THREAT_COL[lvl], stroke:"#14110e", "stroke-width":3, "paint-order":"stroke",
    "font-family":"'JetBrains Mono',monospace", "font-size":12, "font-weight":700}, gOverlay).textContent = threatLabel(at);
}
export function renderOverlay(cursor) {
  gOverlay.innerHTML = ""; gTags.innerHTML = "";
  const eye = shotEye();
  renderShots(eye);
  if (view3D && three) { sync3DOverlay(); return; }   // the 3D table draws its own
  // despliegue: la zona de descenso del bando en turno, resaltada
  const dzA = zonaActiva();
  if (dzA) el("rect", {x:px(dzA.x)+2, y:px(dzA.y)+2, width:px(dzA.w)-4, height:px(dzA.h)-4, fill:TEAMCOL[dzA.team],
    "fill-opacity":0.14, stroke:TEAMCOL[dzA.team], "stroke-width":3, "stroke-dasharray":"10 6", "data-despliegue":dzA.team}, gOverlay);
  // colocar algo: dónde vale (objetos del equipo) y hasta dónde llega quien lo coloca
  for (const f of capasMapa) for (const c of f()) if (c.d) el("path", {d:c.d, fill:c.fill, "fill-opacity":c.opacidad, stroke:c.borde || "none", "stroke-width":2, "stroke-dasharray":"7 5", "shape-rendering":c.borde ? "auto" : "crispEdges", "pointer-events":"none", "data-capa":c.nombre}, gOverlay);
  pintarSenales();
  const vale = zonasObjeto() || zonasColocacion(), al = alcanceColocacion();
  if (vale) el("path", {d: vale.map(([x, y, w, h]) => `M${px(x)} ${px(y)}h${px(w)}v${px(h)}h${-px(w)}z`).join(""), fill:"#3fe07a", "fill-opacity":0.3, "pointer-events":"none", "shape-rendering":"crispEdges", "data-vale":vale.length}, gOverlay);
  if (al) el("circle", {cx:px(al.x), cy:px(al.y), r:px(al.r), fill:"#3fe07a", "fill-opacity":0.12, stroke:"#7dff9a", "stroke-width":2.5, "stroke-dasharray":"9 6", "pointer-events":"none"}, gOverlay);
  // visibility and valid shots: from the drag ghost while moving, else from the selected operative
  if (eye) renderShadows(eye);
  // alcance de movimiento del agente seleccionado (alcance.js), encima de las sombras para que no lo apaguen:
  // azul fuerte lo que alcanza con 1 PA y azul suave lo que exige encadenar otro movimiento (2 PA)
  const alc = alcanceActual();
  for (const [tramo, opacidad] of [["dos", 0.2], ["uno", 0.46]])
    if (alc && alc[tramo]) el("path", {d: alc[tramo], fill: "#1f6fe8", "fill-opacity": opacidad, stroke: "none", "shape-rendering": "crispEdges", "pointer-events": "none", "data-alcance": tramo}, gOverlay);
  if (alc && alc.arriba) el("path", {d: alc.arriba, fill: "url(#alcancearriba)", stroke: "none", "shape-rendering": "crispEdges", "pointer-events": "none", "data-alcance": "arriba"}, gOverlay);
  // where the ready enemies could charge the moving base, or shoot it from inside the cover void
  const threat = dragThreat();
  if (threat && state.threatStyle !== "warn")
    el("image", {href: threatImageURL(threat.map, state.threatStyle), x:0, y:0, width:px(BW), height:px(BH),
      preserveAspectRatio:"none", "pointer-events":"none", "data-threat": state.threatStyle}, gOverlay);
  // ruler
  if (state.mode === "ruler" && state.rulerPts.length) {
    const [p1] = state.rulerPts, p2 = state.rulerPts[1] || cursor;
    if (!p2) el("circle", {cx:px(p1[0]), cy:px(p1[1]), r:6, fill:"#ffd45a", stroke:"#000", "stroke-width":2}, gOverlay);
    if (p2) {
      el("line", {x1:px(p1[0]), y1:px(p1[1]), x2:px(p2[0]), y2:px(p2[1]), stroke:"#000", "stroke-width":7, "stroke-linecap":"round", opacity:.6}, gOverlay);
      el("line", {x1:px(p1[0]), y1:px(p1[1]), x2:px(p2[0]), y2:px(p2[1]), stroke:"#ffd45a", "stroke-width":3.5, "stroke-linecap":"round"}, gOverlay);
      for (const p of [p1, p2]) el("circle", {cx:px(p[0]), cy:px(p[1]), r:6, fill:"#ffd45a", stroke:"#000", "stroke-width":2}, gOverlay);
      const d = dist(p1[0],p1[1],p2[0],p2[1]);
      el("text", {x:px((p1[0]+p2[0])/2), y:px((p1[1]+p2[1])/2)-12, "text-anchor":"middle", fill:"#ffe9a8", stroke:"#000", "stroke-width":6, "paint-order":"stroke",
        "font-family":"'Big Shoulders',sans-serif", "font-size":30, "font-weight":800}, gOverlay)
        .textContent = d.toFixed(1).replace(".", ",") + '"';
    }
  }
  // drag movement path (auto-routed around terrain, clamped at the combined allowance)
  if (state.drag && state.drag.active && state.drag.goal) {
    const R = opR(state.drag.op);
    if (state.drag.path) {
      const colorOf = t => t === "dash" ? "#8d5fa8" : t === "charge" ? ENGAGE_COL : "#2a4f9e"; // secondary violet, charge red, main move blue
      const chained = state.drag.total > state.drag.primAllow + 1e-9 && state.drag.p2;
      // the route as its actual movement increments: straight steps, turns between steps
      const steps = chopIncrements(state.drag.path);
      // the ground the base sweeps (as wide as the base) and a faint base outline at every
      // increment, so it's clear how the base itself gets round terrain and other models
      const swept = el("g", {opacity:0.9}, gOverlay);
      for (const st of steps) if (!st.climb && !st.door)
        el("line", {x1:px(st.x1), y1:px(st.y1), x2:px(st.x2), y2:px(st.y2), stroke:BASE_TRAIL,
          "stroke-width":px(2 * R), "stroke-linecap":"round", opacity:0.13}, swept);
      for (const st of steps)
        el("circle", {cx:px(st.x2), cy:px(st.y2), r:px(R), fill:"none", stroke:BASE_TRAIL,
          "stroke-width":1.2, opacity:0.55, "data-trail":"1"}, swept);
      // the increments themselves are traced by the front of the base, from its edge
      let inch = 0;
      const letreros = [], ocupado = [];   // las placas del recorrido van al final, encima de todo
      for (const st of frontSteps(steps, R)) {
        inch += st.cost;
        const c = inch <= state.drag.primAllow + 1e-9 || !state.drag.p2 ? colorOf(state.drag.p1.type) : colorOf(state.drag.p2.type);
        if (st.gap) el("line", {x1:px(st.gap[0]), y1:px(st.gap[1]), x2:px(st.x1), y2:px(st.y1), stroke:c, "stroke-width":2}, gOverlay);
        if (st.door) { // terreno accesible (puerta): cruza directo, con 1″ extra
          el("line", {x1:px(st.x1), y1:px(st.y1), x2:px(st.x2), y2:px(st.y2), stroke:PUERTA_COL, "stroke-width":3, "stroke-dasharray":"2 4"}, gOverlay);
          letreros.push([px((st.x1+st.x2)/2), px((st.y1+st.y2)/2), T.mover.tramoPuertaCorto, "puerta"]);
          el("circle", {cx:px(st.x2), cy:px(st.y2), r:3.2, fill:"#efe8d8", stroke:PUERTA_COL, "stroke-width":1.5}, gOverlay);
        } else if (st.climb) { // a climb (over a wall, or onto a floor) or a drop: bold amber rungs + the height paid
          el("line", {x1:px(st.x1), y1:px(st.y1), x2:px(st.x2), y2:px(st.y2),
            stroke: st.kind === "drop" ? "#3f7bb5" : "#b5731f", "stroke-width":3, "stroke-dasharray":"3 3"}, gOverlay);
          letreros.push([px((st.x1+st.x2)/2), px((st.y1+st.y2)/2), st.kind === "up" ? T.mover.tramoSube(st.up)
            : st.salto ? T.mover.tramoSalta(st.down) : st.kind === "drop" ? T.mover.tramoBaja(st.climb, st.down) : T.mover.tramoCruza(st.up, st.down), st.kind === "drop" ? "bajar" : "subir"]);
          el("circle", {cx:px(st.x2), cy:px(st.y2), r:3.2, fill:"#efe8d8", stroke:"#b5731f", "stroke-width":1.5}, gOverlay);
        } else {
          el("line", {x1:px(st.x1), y1:px(st.y1), x2:px(st.x2), y2:px(st.y2),
            stroke:c, "stroke-width":2}, gOverlay);
          if (Math.abs(inch - state.drag.primAllow) < 1e-6 && chained) // handover between the two move actions
            el("circle", {cx:px(st.x2), cy:px(st.y2), r:5.5, fill:"#efe8d8", stroke:colorOf(state.drag.p2.type), "stroke-width":2}, gOverlay);
          else if (st.partial) // short increment — still costs the full inch
            el("circle", {cx:px(st.x2), cy:px(st.y2), r:3.2, fill:"#efe8d8", stroke:c, "stroke-width":1.5}, gOverlay);
          else
            el("circle", {cx:px(st.x2), cy:px(st.y2), r:2.2, fill:c}, gOverlay);
        }
      }
      const col = !state.drag.valid ? "#cf4f37" : chained ? colorOf(state.drag.p2.type) : colorOf(state.drag.p1.type);
      el("circle", {cx:px(state.drag.goal[0]), cy:px(state.drag.goal[1]), r:px(R), fill:TEAMCOL[state.drag.op.team],
        "fill-opacity":0.35, stroke:col, "stroke-width":1.5, "stroke-dasharray":"3 3"}, gOverlay);
      // the ghost's engagement range: lights up red, with a ring on every enemy inside it
      const foes = state.drag.foes || [], hot = foes.length > 0;
      el("circle", {cx:px(state.drag.goal[0]), cy:px(state.drag.goal[1]), r:px(R + CTRL), fill: hot ? ENGAGE_COL : "none",
        "fill-opacity":0.12, stroke: hot ? ENGAGE_COL : "#f5e9d8", "stroke-width": hot ? 2 : 1.2,
        "stroke-dasharray": hot ? "none" : "4 3", opacity: hot ? 0.95 : 0.8}, gOverlay);
      if (hot) {
        engageRing(gOverlay, state.drag.goal[0], state.drag.goal[1], R);
        for (const f of foes) engageRing(gOverlay, f.x, f.y, opR(f));
      }
      // con el dedo el detalle está en la barra de abajo (destino.js) y aquí van solo las pulgadas; con ratón, el letrero entero
      const corto = state.drag.toque, gz = state.drag.goalZ;
      placa(gOverlay, px(state.drag.goal[0]), px(state.drag.goal[1]), !corto ? dragLabelText() : !state.drag.valid ? "✕" : `${gz ? `▲ ${pulg(gz)} · ` : ""}${pulg(state.drag.total)}`,
        state.drag.valid ? "mover" : "no", {dy: -px(R + CTRL) - 16, evita: ocupado, attrs: {"data-letrero": "destino"}});
      if (gz) el("circle", {cx:px(state.drag.goal[0]), cy:px(state.drag.goal[1]), r:px(R)+4, fill:"none", stroke:"#8fd0ff", "stroke-width":3, "pointer-events":"none"}, gOverlay);
      for (const [x, y, txt, tipo] of letreros) placa(gOverlay, x, y, txt, tipo, {dx: 34 + txt.length * 5, evita: ocupado, attrs: {"data-letrero": tipo}});
      for (const t of lineasExposicion()) {      // desde dónde le dispararían ahí: rojo ya, ámbar si se mueven
        const [x1, y1] = t.de.map(px), [x2, y2] = t.a.map(px), c = t.ahora ? "#ff5a3c" : "#ffc23d", g = el("g", {"pointer-events":"none", "data-expuesto": t.ahora ? "ahora" : "luego"}, gOverlay);
        if (!t.ahora) {
          el("line", {x1:px(t.e.x), y1:px(t.e.y), x2:x1, y2:y1, stroke:c, "stroke-width":1.5, "stroke-dasharray":"2 5", opacity:0.7}, g);
          el("circle", {cx:x1, cy:y1, r:px(opR(t.e)), fill:c, "fill-opacity":0.22, stroke:c, "stroke-width":2, "stroke-dasharray":"4 3"}, g);
        }
        el("line", {x1, y1, x2, y2, stroke:"#14110e", "stroke-width":4.5, opacity:0.55}, g);
        el("line", {x1, y1, x2, y2, stroke:c, "stroke-width":2.2, "stroke-dasharray": t.ahora ? "none" : "9 5"}, g);
      }
      if (threat) threatGhost(threat.at, state.drag.goal, R, threat.routes);
    } else {
      el("line", {x1:px(state.drag.sx), y1:px(state.drag.sy), x2:px(state.drag.goal[0]), y2:px(state.drag.goal[1]),
        stroke:"#cf4f37", "stroke-width":2, "stroke-dasharray":"6 4"}, gOverlay);
      el("circle", {cx:px(state.drag.goal[0]), cy:px(state.drag.goal[1]), r:px(R), fill:"none",
        stroke:"#cf4f37", "stroke-width":1.5, "stroke-dasharray":"3 3"}, gOverlay);
      el("text", {x:px(state.drag.goal[0])+16, y:px(state.drag.goal[1])-12, fill:"#cf4f37",
        "font-family":"'JetBrains Mono',monospace", "font-size":13, "font-weight":600}, gOverlay)
        .textContent = T.mover.bloqueado;
    }
  }
  dibujarArea();
  dibujarVespid({el, g: gOverlay, px, placa});   // Comunión (a quién sin gastar), Guía aérea y la franja de la antorcha celeste
  // the chosen target's sight cone, and the terrain that gives it cover or obscures it
  if (state.lastShot && state.sel && state.target && state.target.alive) {
    const s = state.lastShot.sight;
    if (s.visible) drawCone(s.from, state.target, SHOT_COL[state.lastShot.kind],
      {strong: true, dashed: !SHOT_KINDS[state.lastShot.kind].valid});
    for (const t of [s.coverBy, s.obscBy]) {
      if (!t) continue;
      el("rect", {x:px(t.x)-3, y:px(t.y)-3, width:px(t.w)+6, height:px(t.h)+6, fill:"none",
        stroke: t === s.obscBy ? "#8d5fa8" : "#a06a10", "stroke-width":2, "stroke-dasharray":"5 4"}, gOverlay);
    }
  }
}
// "Where is it?": a burst of light on an operative's token (picked from the board overlay)
// Apuntando con un arma de Área o Ráfaga: el círculo que alcanza alrededor del blanco y cada agente que también recibirá el disparo,
// en rojo si es enemigo y en ámbar a rayas si es de los tuyos
function dibujarArea() {
  const a = state.sel, b = state.target;
  if (state.mode !== "target" || !a || !b || !b.alive || !state.lastShot || a.team === b.team) return;
  const w = WPN[a.weapon], d = w && w.type === "R" ? distanciaRegla(w.rules, "Blast") || distanciaRegla(w.rules, "Torrent") : 0;
  if (!d) return;
  const cx = px(b.x), cy = px(b.y), r = px(opR(b) + d), g = el("g", {"pointer-events":"none", "data-area":d}, gOverlay);
  el("circle", {cx, cy, r, fill:"#ff5a2a", "fill-opacity":0.2, stroke:"#1a0803", "stroke-width":6, "stroke-opacity":0.6}, g);
  el("circle", {cx, cy, r, fill:"none", stroke:"#ff8a4a", "stroke-width":3, "stroke-dasharray":"12 6"}, g);
  for (const s of blancosSecundarios(a, b, w, state.lastShot)) {
    const o = OPS.find(x => x.id === s.id); if (!o) continue;
    const amigo = o.team === a.team;
    el("line", {x1:cx, y1:cy, x2:px(o.x), y2:px(o.y), stroke:amigo ? "#ffd15c" : "#ff8a4a", "stroke-width":2.5, "stroke-dasharray":"4 4"}, g);
    el("circle", {cx:px(o.x), cy:px(o.y), r:px(opR(o)) + 6, fill:amigo ? "#ffd15c" : "#ff3a1a", "fill-opacity":0.3, stroke:amigo ? "#ffd15c" : "#ff5a2a", "stroke-width":5, "data-alcanza":o.id}, g);
    if (amigo) placa(g, px(o.x), px(o.y), T.disparo.amigoEnArea, "subir", {dy: px(opR(o)) + 26, escala: .8});
  }
  placa(g, cx, cy, reglaArea(w), "no", {dy: r * .94 + 4});
}
export function flashOp2D(op) {
  const g = el("g", {class: "flash2d", "pointer-events": "none"});
  for (const [r, w, d] of [[opR(op) + 0.2, 3, 0], [opR(op) + 0.2, 2, 0.3], [opR(op) + 0.2, 1.5, 0.6]])
    el("circle", {cx: px(op.x), cy: px(op.y), r: px(r), fill: "none", stroke: TEAMCOL_LT[op.team], "stroke-width": w,
      style: `animation-delay:${d}s`}, g);
  el("circle", {class: "core", cx: px(op.x), cy: px(op.y), r: px(opR(op) + 0.3), fill: TEAMCOL_LT[op.team]}, g);
  setTimeout(() => g.remove(), 2300);
}
export function renderTray() {
  document.getElementById("tpv").textContent = tray.tp;
  document.getElementById("cpa").textContent = tray.cp[0];
  document.getElementById("cpb").textContent = tray.cp[1];
  document.getElementById("vpa").textContent = tray.vp[0];
  document.getElementById("vpb").textContent = tray.vp[1];
}
// Con la opción de objetivos colocables, los marcadores de tipo 'objetivo' se suman a los del mapa; sin ella,
// solo valen los del mapa. Se mantiene OBJECTIVES (motor) en su sitio, sin tocar el motor.
// (lista de objetivos) => lista ajustada (src/ui/misionjuego.js)
export const ajusteObjetivos = [];
function sincronizarObjetivos() {
  const base = (MAP && MAP.objectives) || [];
  let quiero = options.objetivosColocables === 'si' ? objetivosDeMapa(base, tray.marcadores) : JSON.parse(JSON.stringify(base));
  for (const f of ajusteObjetivos) quiero = f(quiero);   // objetivos cargados (Células de energía): van con quien los lleva
  if (JSON.stringify(quiero) !== JSON.stringify(OBJECTIVES)) OBJECTIVES.splice(0, OBJECTIVES.length, ...quiero);
}
// lo que se revisa antes de cada pintado (la misión: notas de asesinato, bajas, marcadores cargados; src/ui/ops.js)
export const antesDePintar = [];
// agentes que se ofrecen para elegir (reaccion.js): un aro dorado los distingue de los demás usados. Función: op -> booleano
export const ofrecidos = { es: () => false };
export function renderAll(cursor) {
  if (!MAP) return;             // aún no hay mesa (pantalla de inicio)
  for (const f of antesDePintar) f();
  // Círculo Canóptico: +1 LPA a sus agentes en la matriz de nodos de obeliscos (se pone y se quita según dónde estén)
  sincronizarLPA(OPS, [0, 1].map(s => matrizDe(tray.marcadores, s, OPS, tray.manipulador)));
  const geo = cerrarControles(OPS);   // Control canóptico: el constructo ya hizo su acción libre; se vuelve al Geomante
  if (geo && geo.alive && geo.ready && state.sel && state.sel.id !== geo.id) state.sel = geo;
  if (actualizarBandos()) buildStatic();   // verde = aliado, rojo = enemigo, según quién mira (las zonas del mapa cambian de color)
  sincronizarObjetivos();
  sincronizarObjetos(tray.marcadores);   // barricadas, alambre y escaleras del equipo
  sincronizarBrechas(tray.marcadores);   // Abrir brecha (Orkomandos): terreno accesible junto a cada marcador de Brecha
  refreshSight();               // the chosen target's call, as things stand after this change
  for (const [k, f] of Object.entries(PARTES)) if (enPausa) falta.add(k); else f(cursor);
}
const PARTES = {
  fichas: cursor => { renderObjectives(); renderOps(); renderOverlay(cursor); },
  tarjeta: () => { renderTray(); renderCard(); },
  barras: () => { renderVerdict(); renderHud(); },
  avisar: () => {
    if (view3D && three) sync3DOps();
    pump();                     // online: send the game if this render follows a change
  },
};
