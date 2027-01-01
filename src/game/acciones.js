/**
 * Motor de partida (sin DOM): qué acciones puede hacer un agente en su activación.
 * Fuente: Reglas breves de Kill Team (2024), con nuestras palabras. Es la base de la IA
 * (docs/IA.md) y del modo aprendizaje ("no puedes Cargar con orden de ocultarse").
 *
 * Identificadores de acción (los mismos que op.used): reposition, dash, fallBack, charge,
 * shoot, fight. Cada consulta devuelve {ok, motivo}; motivo es un código que la interfaz
 * traduce (src/i18n/es.js, T.reglas.motivo).
 *
 * `ops` debe ser la lista de agentes de la partida (OPS de src/engine/world.js): el motor de
 * disparos (shotsFrom) consulta esa misma lista para buscar blancos válidos.
 *
 * Simplificación: la zona de control se mide solo por distancia (1″ entre peanas); la regla
 * pide además que el enemigo sea visible. La Reacción y las reglas de arma que cambian lo que
 * se puede hacer (salvo Silenciosa y Pesada) quedan para después.
 */
import { enControl, estorba } from '../engine/control.js';
import { WPN } from '../config.js';
import { SHOT_KINDS, disparaEnZona, shotsFrom } from '../engine/shots.js';
import { regla } from '../engine/dice.js';
import { esArmaBolter } from '../data/teams/index.js';
import { KINDS, OPS } from '../engine/world.js';
import { esGranadaArma, esGranadero, quedan } from './granadas.js';
import { peleaEnPuerta } from './puertas.js';

// Reglas de arma que deciden si se puede disparar a un blanco:
// Alcance x (como mucho x″ entre peanas) y Buscadora (un blanco con orden de ocultarse no
// puede usar el terreno para estar a cubierto: se le puede disparar, conserva su salvación;
// Buscadora (Ligero), solo si su cobertura es ligera).
export const alcanceArma = w => { const v = regla(w && w.rules, "Range"); return typeof v === "number" ? v : Infinity; };
// Reglas que dan Buscadora a un disparo por cómo está el blanco (fichas de marcador telemétrico de los Rastreadores): (arma, disparo) => true
export const buscadoraExtra = [];
export const buscadoraAplica = (w, sh) => !!w && sh.kind === "concealed" && !sh.escurridizo
  && (buscadoraExtra.some(f => f(w, sh)) || regla(w.rules, "Seek") === true || ((w.rules || []).includes("Seek Light") && !sh.sight.hardCover));
export const blancoValidoCon = (w, sh) => (SHOT_KINDS[sh.kind].valid || buscadoraAplica(w, sh)) && sh.range <= alcanceArma(w) + 1e-9;
// Limitada x: usos por batalla de cada arma (op.usos)
// Reglas que agotan un arma además de Limitada (p. ej. la Dinamita de los Orkomandos, una vez por batalla para el comando): (op, claveDeArma) => true
export const agotadaExtra = [];
export const agotada = (op, k) => {
  if (agotadaExtra.some(f => f(op, k))) return true;
  if (esGranadaArma(k)) return !esGranadero(op) && quedan(OPS, op.team, k) <= 0;   // el límite de las granadas es del comando
  const v = regla(WPN[k] && WPN[k].rules, "Limited"); return typeof v === "number" && ((op.usos || {})[k] || 0) >= v; };

// Con cuántos PA empieza la activación que le toca, si no es con su LPA (los jinetes exoditas: dos activaciones, 3 PA como mucho en cada una):
// (op) => PA | undefined
export const paDeInicio = [];
export const paInicial = op => { for (const f of paDeInicio) { const n = f(op); if (n !== undefined) return n; } return op.apl; };
// ¿Ya hizo algo en la activación en curso?
export const empezo = op => !!(op.used && op.used.length) || (op.ap ?? op.apl) < paInicial(op);
// Enemigos contra los que puede combatir aunque no estén en su zona de control (un jinete, a 4″ en vertical): (op, ops) => [enemigos]
export const combateExtra = [];
export const alcanzaExtra = (op, ops) => combateExtra.flatMap(f => f(op, ops));
export const COSTE = { reposition: 1, dash: 1, fallBack: 2, charge: 1, shoot: 1, fight: 1 };
export const ACCIONES = Object.keys(COSTE);

// Astartes (Aquelarre Disforme): un Astartes Herejes puede Disparar dos veces o Combatir dos veces
// en su activación (no las dos cosas dos veces). Si dispara dos veces con un arma pesada (cañón
// cosechaalmas, lanzallamas disforme), el segundo disparo cuesta 1 PA más. No puede usar la misma
// arma PSÍQUICA a distancia dos veces en una activación. Además puede reaccionar con cualquier orden.
// Ángeles de la Muerte (astartesBolter): si dispara dos veces, al menos un disparo con un arma
// bólter; y el segundo cuesta 1 PA más solo si los dos son con la misma arma pesada (rifle bólter
// de francotirador, bólter pesado; sus modos cuentan como la misma arma).
export const esAstartes = op => !!(op && KINDS[op.kind] && KINDS[op.kind].astartes);
const conBolter = op => !!(op && KINDS[op.kind] && KINDS[op.kind].astartesBolter);
// Exploradores Lobo (astartesPlasma): el segundo disparo cuesta 1 PA más solo si los dos son con un arma de plasma
const conPlasma = op => !!(op && KINDS[op.kind] && KINDS[op.kind].astartesPlasma);
const armaBase = w => w ? w.name.replace(/ (.*)$/, "") : "";
const primerDisparo = op => WPN[(op.disparadas || [])[0]];
const veces = (op, a) => (op.used || []).filter(x => x === a).length;
const sinDon = k => (k || "").split("~")[0];
// Lo que cuesta la acción ahora (con el arma en mano, o `wk`)
// Reglas que cambian lo que cuesta una acción (p. ej. Móviles): (op, accion, coste) => coste nuevo | undefined
export const ajustesCoste = [];
// Reglas que impiden una acción por completo (p. ej. Berserker): (op, accion) => código de motivo | null
export const vetoAccion = [];
// Ganchos al terminar un movimiento (Venimos a por vosotros): (op, tipos, eraLaPrimeraAccion) => void
export const alMover = [];
// Reglas que impiden Retroceder justo al empezar (Cepo de cadena): (op) => true si lo impide (no se gastan PA)
export const vetosRetroceder = [];
// Reglas que cortan un movimiento a mitad de la ruta (Mina de disrupción): (op, ruta) => { i, x, y } = el tramo y el punto donde se
// queda, o null
export const cortesMovimiento = [];
// Reglas por las que un disparo que ahora no es válido lo sería con un ardid (Avistar la presa, Sentidos aguzados): (op, arma, disparo) => true
export const blancoConArdid = [];
// Reglas que dejan Cargar estando en la zona de control de un enemigo: (op) => true
export const cargarTrabado = [];
// Reglas que dejan Cargar con orden de ocultarse (Degolladorez de los Orkomandos), y entonces la orden se conserva: (op) => true
export const cargarOculto = [];
// Reglas que dan dos acciones de Combatir en una activación (La hora de laz tortaz): (op) => true
export const combatirDoble = [];
// Reglas que dan, en una activación, dos acciones de Disparar (al menos una con un arma bólter) o dos de Combatir, no las dos cosas
// (Piromortis de la Legión de los Condenados): (op) => true
export const dobleAtaque = [];
const conDoble = op => dobleAtaque.some(f => f(op));
// Reglas que hacen ignorar la regla de arma Pesada (Vanguardia llameante): (op) => true
export const sinPesada = [];
// Reglas que dan dos acciones de Disparar en una activación (Kanijo furriel): (op) => true
export const dispararDoble = [];
// Armas que nunca se eligen para Disparar: solo las usa una regla (antorcha celeste, bidón de combustible)
export const soloPorRegla = w => !!w && w.rules.some(r => r === "Skytorch*" || r === "Kaboom!*");
// Reglas que impiden una acción (Eztúpido): (op, accion) => true
export const accionesVetadas = [];
// Reglas que impiden elegir una orden ('engage' | 'conceal') (Eztúpido, Ezkurridizo): (op, orden) => true
export const ordenesVetadas = [];
// Armas cuyo blanco principal es el propio tirador (Explosiva* del Garrapato Bomba): se disparan aunque esté en la zona de
// control de un enemigo y sin elegir blanco: (op, arma) => true
export const disparoAutoBlanco = [];
// Reglas que dejan reaccionar con cualquier orden (Instintos de depredador de los Mántifex): (op) => true
export const reaccionaOculto = [];
// y las que dejan cambiar la orden al reaccionar, antes de hacer nada: (op) => true
export const ordenAlReaccionar = [];
export const esAutoBlanco = (op, w = WPN[op && op.weapon]) => !!op && !!w && disparoAutoBlanco.some(f => f(op, w));
export function costeAccion(op, accion, wk = op && op.weapon) {
  const w = WPN[wk];
  for (const f of ajustesCoste) { const c = f(op, accion, COSTE[accion]); if (c !== undefined) return c; }
  if (accion === "shoot" && esAstartes(op) && veces(op, "shoot") >= 1 && w && w.recargaAstartes
    && (!conBolter(op) || armaBase(primerDisparo(op)) === armaBase(w))
    && (!conPlasma(op) || !!(primerDisparo(op) && primerDisparo(op).recargaAstartes))) return COSTE.shoot + 1;
  return COSTE[accion];
}
// ¿Ya hizo esta acción todas las veces que puede en esta activación?
function yaHecha(op, accion) {
  const n = veces(op, accion);
  if (!n) return false;
  if (accion === "fight" && !op.reaccion && combatirDoble.some(f => f(op))) return n >= 2;
  if (accion === "shoot" && !op.reaccion && dispararDoble.some(f => f(op))) return n >= 2;
  // Campeón (Cuernoentrañas): puede combatir dos veces en su activación
  if (accion === "fight" && !op.reaccion && !esAstartes(op) && KINDS[op.kind] && KINDS[op.kind].dobleCombate) return n >= 2;
  if (op.reaccion || !(esAstartes(op) || conDoble(op)) || (accion !== "shoot" && accion !== "fight")) return true;
  const otra = accion === "shoot" ? "fight" : "shoot";
  return n >= 2 || veces(op, otra) >= 2;
}
const MOVIMIENTOS = ["reposition", "dash", "fallBack", "charge"];

export const enemigos = (op, ops) => ops.filter(o => o.alive && o.team !== op.team);
// enemigos dentro de su zona de control
export const enZonaDeControl = (op, ops) => enemigos(op, ops).filter(o => enControl(op, o));
// Disparar estando en zona de control (disparaEnZona de src/engine/shots.js: Ataque contundente): solo contra un enemigo que
// esté en ella. true si `b` no vale por eso.
export const blancoFueraDeZona = (op, b, ops) => !!b && enZonaDeControl(op, ops).length > 0 && !enControl(op, b);

const armas = op => (op.weapons || []).map(k => WPN[k]).filter(Boolean);
const tieneRegla = (w, nombre) => w.rules.some(r => r === nombre || r.startsWith(nombre + " "));

// ¿Puede `op` hacer `accion` ahora? -> {ok: true} o {ok: false, motivo}
export function puede(op, accion, ops) {
  const no = motivo => ({ ok: false, motivo });
  if (!op || !op.alive) return no("fuera");
  if (!op.ready) return no("usado");
  if (!(accion in COSTE)) return no("desconocida");
  for (const f of vetoAccion) { const m = f(op, accion); if (m) return no(m); }
  // Plan caprichoso: una acción libre de Correr, aunque otra acción lo impidiera (no en zona de control)
  if (accion === "dash" && op.gratisCorrer && enZonaDeControl(op, ops).length === 0) return { ok: true };
  // Predisposición homicida: un Cargar libre, aunque otra acción lo impidiera
  if (accion === "charge" && op.gratisCargar) return { ok: true };
  if (accionesVetadas.some(f => f(op, accion))) return no("vetada");
  // ¡Dakka a toda mecha!, Ataque contundente: un Disparar o un Combatir gratis, aunque ya lo hubiera hecho
  const libreD = (accion === "shoot" && op.gratisDisparar) || (accion === "fight" && op.gratisCombatir);
  if (!libreD && yaHecha(op, accion)) return no("yaHecha");
  // reaccionando, cada acción es de 1 PA; si una regla da una segunda, no pueden ser Disparar y Combatir, y el tope de 2″ es para
  // las dos juntas (SUPUESTO: por eso solo se mueve una vez)
  if (!libreD && op.reaccion) {
    const hizo = a => (op.used || []).includes(a);
    if (costeAccion(op, accion) > 1 || (accion === "shoot" && hizo("fight")) || (accion === "fight" && hizo("shoot"))
      || (MOVIMIENTOS.includes(accion) && MOVIMIENTOS.some(hizo))) return no("reaccionNo");
  }
  if (!libreD && (op.ap ?? op.apl) < costeAccion(op, accion)) return no(costeAccion(op, accion) > COSTE[accion] ? "sinPAExtra" : "sinPA");
  const usado = a => (op.used || []).includes(a);
  const zona = enZonaDeControl(op, ops), trabado = zona.length > 0, sujeto = zona.some(o => estorba(o, op));   // sujeto: hay alguno que no esté machakado
  // un arma Pesada: si ya disparó con ella, no se mueve (salvo el movimiento que la regla permita)
  const ligera = sinPesada.some(f => f(op));
  const pesadaUsada = usado("shoot") && !ligera && armas(op).some(w => w === WPN[op.weapon] && tieneRegla(w, "Heavy"));
  switch (accion) {
    case "reposition":
      if (sujeto) return no("enZonaDeControl");
      if (usado("charge") || usado("fallBack")) return no("yaCargoORetrocedio");
      if (pesadaUsada && !tieneRegla(WPN[op.weapon], "Heavy (Reposition only)")) return no("armaPesada");
      return { ok: true };
    case "dash":
      if (sujeto) return no("enZonaDeControl");
      if (usado("charge")) return no("yaCargo");
      if (pesadaUsada && !tieneRegla(WPN[op.weapon], "Heavy (Dash only)")) return no("armaPesada");
      return { ok: true };
    case "fallBack":
      if (!trabado) return no("sinEnemigoEnZona");
      if (usado("reposition") || usado("charge")) return no("yaSeMovio");
      if (pesadaUsada) return no("armaPesada");
      return { ok: true };
    case "charge":
      if (op.order === "conceal" && !cargarOculto.some(f => f(op))) return no("ocultarse");
      if (sujeto && !cargarTrabado.some(f => f(op))) return no("yaEnZona");
      if (usado("reposition") || usado("dash") || usado("fallBack")) return no("yaSeMovio");
      if (pesadaUsada) return no("armaPesada");
      return { ok: true };
    case "shoot": {
      const w = WPN[op.weapon];
      if (!w || w.type !== "R") return no("sinArmaDistancia");
      const auto = esAutoBlanco(op, w);
      const enZona = trabado && !auto && disparaEnZona.some(f => f(op));   // Ataque contundente: solo a un enemigo en su zona
      if (trabado && !auto && !enZona) return no("enZonaDeControl");
      if (op.order === "conceal" && !tieneRegla(w, "Silent")) return no("ocultarse");
      // Pesada: no dispara si ya se movió en esta activación (salvo el movimiento permitido)
      if (tieneRegla(w, "Heavy") && !ligera) {
        const permitido = tieneRegla(w, "Heavy (Reposition only)") ? "reposition" : tieneRegla(w, "Heavy (Dash only)") ? "dash" : null;
        if (MOVIMIENTOS.some(m => usado(m) && m !== permitido)) return no("armaPesada");
      }
      if (agotada(op, op.weapon)) return no("armaAgotada");
      if (tieneRegla(w, "PSYCHIC") && (op.disparadas || []).includes(sinDon(op.weapon))) return no("psiquicaRepetida");
      if ((op.vetadas || []).includes(op.weapon)) return no("psiquicaRepetida");   // Cábala psíquica: la usa otro agente
      if ((conBolter(op) || conDoble(op)) && !op.reaccion && veces(op, "shoot") === 1 && primerDisparo(op)
        && !esArmaBolter(primerDisparo(op)) && !esArmaBolter(w)) return no("sinBolter");
      if (auto) return { ok: true };
      const todos = shotsFrom({ x: op.x, y: op.y, z: op.z || 0, team: op.team, op }).filter(s => !enZona || !blancoFueraDeZona(op, s.target, ops));
      if (!todos.some(s => blancoValidoCon(w, s) || blancoConArdid.some(f => f(op, w, s)))) {
        // hay blancos válidos, pero ninguno al alcance del arma
        if (todos.some(s => SHOT_KINDS[s.kind].valid || buscadoraAplica(w, s))) return no("fueraDeAlcance");
        return no("sinBlanco");
      }
      return { ok: true };
    }
    case "fight":
      // sin enemigo en zona de control, vale Combatir en puerta (mapa de Volkus; src/game/puertas.js)
      if (!trabado && !peleaEnPuerta(op, ops).ok && !alcanzaExtra(op, ops).length) return no("sinEnemigoEnZona");
      if (!armas(op).some(w => w.type === "M")) return no("sinArmaCombate");
      return { ok: true };
  }
  return no("desconocida");
}

// Con qué arma dispararía ahora: la que tiene en mano, salvo que con ella no pueda por ser de combate o porque, oculto, no es
// Silenciosa; entonces, otra suya que sí sirva (mejor una con la que ya pueda disparar). null si no tiene ninguna.
export function armaParaDisparar(op, ops) {
  const vale = k => WPN[k] && WPN[k].type === "R" && !soloPorRegla(WPN[k]) && (op.order !== "conceal" || tieneRegla(WPN[k], "Silent"));
  if (vale(op.weapon)) return op.weapon;
  const otras = (op.weapons || []).filter(vale);
  return otras.find(k => puede({ ...op, weapon: k }, "shoot", ops).ok) || otras[0] || null;
}

// La orden (trabarse u ocultarse) se elige al empezar la activación, antes de la primera acción;
// mientras no haya hecho ninguna se puede volver a cambiar. Después queda fijada hasta su
// próxima activación.
export function puedeCambiarOrden(op) {
  if (!op || !op.alive) return { ok: false, motivo: "fuera" };
  if (!op.ready) return { ok: false, motivo: "usado" };
  // Ecos de la Disformidad: reaccionando con ese don, aún puede cambiar su orden antes de actuar
  if (op.reaccion && op.ecosActivo && !(op.used && op.used.length)) return { ok: true };
  if (op.reaccion && !(op.used && op.used.length) && ordenAlReaccionar.some(f => f(op))) return { ok: true };
  if ((op.used && op.used.some(u => u !== 'carneBA' && u !== 'trofeoBA')) || (op.ap ?? op.apl) < paInicial(op)) return { ok: false, motivo: "ordenFijada" };   // Carne y Trofeo (Bandaestirpe Acechante) no son acciones: la orden aún se elige
  return { ok: true };
}

// Todas las acciones con su coste y si se pueden ahora (para la IA y para la interfaz).
export function accionesLegales(op, ops) {
  return ACCIONES.map(a => ({ accion: a, coste: costeAccion(op, a), ...puede(op, a, ops) }));
}

// A quién le toca activar: se alterna, empezando por quien tiene la iniciativa; si un bando no
// tiene agentes apostados, el otro sigue. ultimo = el bando que activó por última vez (o null
// al empezar la fase de tiroteo). Devuelve 0, 1 o null si el punto de inflexión terminó.
// Reaccionar: un agente usado, con orden de trabarse (un Astartes, con cualquiera), que no
// reaccionó en este punto de inflexión.
export const puedeReaccionar = o => o.alive && !o.ready && o.deployed !== false && !o.reserva
  && (o.order === "engage" || esAstartes(o) || reaccionaOculto.some(f => f(o))) && !o.reacciono;

// Reglas que dan algo que hacer en lugar de reaccionar (Acechante: cambiar la orden de un agente): (agente) => true
export const reaccionAlterna = [];

export function turnoDeActivacion(ops, ini, ultimo = null) {
  const apostados = s => ops.some(o => o.alive && o.team === s && o.ready);
  const quiere = ultimo === null ? (ini === 1 ? 1 : 0) : 1 - ultimo;
  if (apostados(quiere)) return quiere;
  // sin apostados, pero el rival sí: le toca igual si puede reaccionar (o pasar)
  if (apostados(1 - quiere) && ops.some(o => o.team === quiere && (puedeReaccionar(o) || reaccionAlterna.some(f => f(o))))) return quiere;
  if (apostados(1 - quiere)) return 1 - quiere;
  return null;
}
