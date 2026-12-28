/**
 * Efectos en la partida del equipo universal que se coloca en la mesa (las reglas de colocación y el terreno, en src/game/objetos.js):
 *  - Mina: explota la primera vez que queda en la zona de control de un agente, también a mitad de su recorrido: 1D3+3.
 *  - Depósito de munición: Recarga de munición (0 PA) si lo controlas; una vez por punto de inflexión. Hasta el siguiente, el agente repite un
 *    dado de ataque al disparar con sus armas (la misma decisión que Equilibrada).
 *  - Aparato de comunicaciones: +3″ a las acciones de Apoyo del agente que controla el suyo.
 *  - Barricada portátil: cubre a quien está pegado a ella, le mejora 1 la Salvación, y se mueve con él (Moverse con barricada).
 * SUPUESTOS: «lo controla» = el agente está a 1″ o menos y su bando tiene más LPA ahí; la barricada solo la mueve su bando; las granadas y
 * las armas del equipo de facción no aprovechan el depósito.
 */
import { CTRL } from '../config.js';
import { dist, opR } from '../engine/geometry.js';
import { ajustesArma, ajustesSalvacion } from '../engine/dice.js';
import { danarAgente } from '../engine/efectos.js';
import { OPS } from '../engine/world.js';
import { RULES } from '../rules/index.js';
import { UNICAS, alcanceExtra, unicasExtra, vetoUnica } from '../game/unicas.js';
import { puede } from '../game/acciones.js';
import { controlMarcador } from '../game/marcadores.js';
import { llevarBarricada, minaPisada, portatilDe, sincronizarObjetos, sitioPortatil } from '../game/objetos.js';
import { ganchos } from './saurios-plan.js';
import { T } from '../i18n/es.js';
import { aviso, hint, logLine } from './dom.js';
import { renderAll } from './board.js';
import { snapshot, tray } from './panels.js';
import { vibrar } from './tacto.js';

const O = () => T.objetos;
const mios = (tipo, equipo) => ((tray && tray.marcadores) || []).filter(m => m.tipo === tipo && m.equipo === equipo);
const alLado = (op, m) => !(op.z || 0) && dist(op.x, op.y, m.x, m.y) - opR(op) - m.r <= CTRL + 1e-9;
const controla = (op, tipo) => !!op && mios(tipo, op.team).some(m => alLado(op, m) && controlMarcador(m, OPS).controla === op.team);

/* ---------- minas ---------- */
export function pisarMina(op, ruta) {
  for (let m; op.alive && (m = minaPisada(op, ruta, tray.marcadores));) {
    tray.marcadores = tray.marcadores.filter(x => x !== m);
    const d = 1 + Math.floor(Math.random() * 3), dano = d + 3;
    danarAgente(op, dano, () => 1 + Math.floor(Math.random() * 6));
    const txt = O().minaLog(op.name, d, dano) + (op.alive ? "" : T.heridas.incapacitado);
    logLine(txt, true); vibrar([60, 40, 120]); renderAll();
    aviso(`<span>${txt}</span>`, true, { siempre: true, ms: 5000, clave: "mina" });
  }
}

/* ---------- acciones ---------- */
unicasExtra.push(op => op && op.alive && op.deployed !== false ? [
  ...(mios('deposito', op.team).some(m => alLado(op, m)) ? ['reabastecer'] : []),
  ...(portatilDe(op, mios('barricadaPortatil', op.team)) ? ['moverBarricada'] : [])] : []);
vetoUnica.push((op, id) => {
  if (id === 'reabastecer') return tray.depositoTP && tray.depositoTP[op.team] === tray.tp ? 'yaEsePI' : controla(op, 'deposito') ? null : 'sinControl';
  if (id === 'moverBarricada') { const r = puede(op, 'reposition', OPS); return r.ok || r.motivo === 'sinPA' ? null : 'ganchoMovido'; }
  return null;
});
export function usarUnicaEquipo(op, id) {
  if (id === 'reabastecer') {
    snapshot();
    tray.depositoTP = tray.depositoTP || [null, null]; tray.depositoTP[op.team] = tray.tp;
    op.reabastecido = tray.tp; op.used.push('unica:reabastecer');
    logLine(O().reabastece(op.name)); vibrar(20);
    renderAll();
    return;
  }
  const m = portatilDe(op, mios('barricadaPortatil', op.team)), max = RULES.moves.primary.allow(op) - 2, desde = { x: op.x, y: op.y };
  if (!m || !ganchos.recolocar) return;
  if (max <= 0) { hint(O().sinMovimiento); return; }
  llevarBarricada(m.id); sincronizarObjetos(tray.marcadores);     // en sus manos no estorba el paso
  ganchos.recolocar({ op, max, lejos: null, texto: O().barricadaPista(op.name, max), log: (n, d) => O().barricadaLog(n, d),
    alAterrizar: o => {
      o.ap -= UNICAS.moverBarricada.pa; o.used.push('reposition', 'unica:moverBarricada');
      const nueva = sitioPortatil(m, desde, o.x, o.y, o.team, tray.marcadores);
      tray.marcadores = nueva ? tray.marcadores.map(x => x.id === m.id ? nueva : x) : tray.marcadores.filter(x => x.id !== m.id);
      if (!nueva) logLine(O().barricadaPerdida);
      llevarBarricada(null);
    },
    alTerminar: () => { llevarBarricada(null); renderAll(); } });
}

/* ---------- efectos ---------- */
const DE_EQUIPO = /^(Dinamita|Arpón|Granada)/;
ajustesArma.push((w, a, b, modo) => w && modo === 'disparo' && w.type === 'R' && a && tray && a.reabastecido != null && a.reabastecido === tray.tp && !w.granada
  && !DE_EQUIPO.test(w.name) && !w.rules.includes('Balanced') ? { ...w, rules: [...w.rules, 'Balanced'] } : w);
alcanceExtra.push((op, id) => UNICAS[id].apoyo && controla(op, 'comunicaciones') ? 3 : 0);
// Protectora: mejora 1 la Salvación (máximo 2+) mientras la cobertura del disparo venga de la barricada portátil (`tras`, lo pone panels.js)
ajustesSalvacion.push(op => op && op.tras ? Math.max(2, op.save - 1) : null);
export const cubreLaPortatil = (shot, b) => !!(shot && shot.save && shot.coverBy && shot.coverBy.id === T.marcadores.barricadaPortatil.toLowerCase() && portatilDe(b, tray.marcadores));
