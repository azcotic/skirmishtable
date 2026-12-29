/**
 * Qué botones del abanico de acciones (teléfono horizontal) se muestran, en qué orden y con qué estado.
 * Función pura, sin DOM: acciones.js solo la consume. Las reglas de «se puede o no» siguen en
 * src/game/acciones.js; aquí solo se decide qué es relevante ahora.
 *
 * Entrada `e`:
 *   listo        el agente puede actuar (apostado)
 *   oculto       tiene la orden de ocultarse: no carga, y solo dispara con un arma Silenciosa
 *   silenciosa   tiene un arma Silenciosa con la que disparar aun oculto
 *   ocultoPuede  aun oculto puede Cargar (reglas de su comando)
 *   trabado      hay un enemigo en su zona de control
 *   enPuerta     hay un enemigo con el que Combatir en puerta (src/game/puertas.js)
 *   disparaTrabado  aun trabado puede disparar (Ataque contundente: Disparar libre pendiente)
 *   legal        { reposition, dash, fallBack, charge, shoot, fight }: { ok, motivo } (accionesLegales);
 *                una acción ausente es que las reglas de esta partida no la tienen
 *   armaDistancia  tiene algún arma de disparo
 *   apuntando    eligió Apuntar (modo de elegir blanco)
 *   conBlanco    ya hay un blanco elegido
 *   nArmas       cuántas armas/perfiles tiene
 *   habilidades  cuántas habilidades activables tiene (acciones únicas y ardides; nunca pasivas ni armas)
 *   objetos      cuánto equipo usable tiene
 *   orden        { fija } si las reglas usan órdenes, o null
 * Salida: { botones: [{id, estado}] (el principal va primero), principal, mover: [{id, estado}], fin }
 *   estado: "ok" | "atenuado" (aplica, pero ahora no se puede pagar o usar)
 */
const MOTIVOS_DE_PAGO = new Set(["sinPA", "sinPAExtra"]);

// Estado de una acción según las reglas: "ok", "atenuado" (falta pagarla) o null (no aplica, no se muestra)
function estadoLegal(r) {
  if (!r) return null;
  if (r.ok) return "ok";
  return MOTIVOS_DE_PAGO.has(r.motivo) ? "atenuado" : null;
}

export function relevancia(e) {
  const vacio = { botones: [], principal: null, mover: [], fin: false };
  if (!e || !e.listo) return vacio;
  const L = e.legal || {};

  // Mover / Correr (o Retroceder si está trabado): un solo botón con dos opciones
  const mover = [];
  const opMover = (id, r) => { const s = estadoLegal(r); if (s) mover.push({ id, estado: s }); };
  opMover("reposition", L.reposition);
  opMover(e.trabado && L.fallBack ? "fallBack" : "dash", e.trabado && L.fallBack ? L.fallBack : L.dash);

  const hay = {};
  if (mover.length) hay.mover = mover.every(m => m.estado === "atenuado") ? "atenuado" : "ok";
  const oculto = e.oculto && !e.ocultoPuede;
  // Cargar: nunca oculto; las reglas deciden lo demás
  if (!oculto && L.charge && estadoLegal(L.charge)) hay.cargar = estadoLegal(L.charge);
  // Apuntar: solo si puede disparar (no oculto, salvo con un arma Silenciosa; con arma de distancia, sin enemigo en su zona de control salvo que una regla
  // lo permita: `disparaTrabado`, Ataque contundente del Portalacras con su Disparar libre pendiente)
  // `autoBlanco` (Explosiva* del Garrapato Bomba): no se elige blanco y también vale trabado
  const puedeApuntar = e.autoBlanco || (!e.oculto || !!e.silenciosa) && (!e.trabado || !!e.disparaTrabado) && e.armaDistancia;
  // Un solo botón a la vez: sin blanco, Apuntar; con blanco, Disparar en su lugar (tocar a otro enemigo cambia el blanco)
  if (puedeApuntar && !e.conBlanco && !e.autoBlanco) hay.apuntar = estadoLegal(L.shoot) || "atenuado";
  // Disparar (confirmar): solo con un blanco elegido
  if (puedeApuntar && (e.conBlanco || e.autoBlanco)) hay.disparar = estadoLegal(L.shoot) || "atenuado";
  // Combatir: hay un enemigo al alcance. La orden de ocultarse no lo impide (solo Disparar y Cargar)
  if ((e.trabado || e.enPuerta) && L.fight) hay.combatir = estadoLegal(L.fight) || "atenuado";
  if (e.orden) hay.orden = e.orden.fija ? "atenuado" : "ok";
  if (e.nArmas > 1) hay.arma = "ok";
  if (e.habilidades > 0) hay.habilidad = "ok";
  if (e.objetos > 0) hay.objetos = "ok";

  // la acción más relevante del momento va al centro del abanico; el resto, en este orden
  const PRIORIDAD = ["disparar", "combatir", "apuntar", "mover", "cargar", "orden", "arma", "habilidad", "objetos"];
  const botones = PRIORIDAD.filter(id => hay[id]).map(id => ({ id, estado: hay[id] }));
  const principal = ["disparar", "combatir", "apuntar", "mover"].find(id => hay[id] === "ok") ||
    ["disparar", "combatir", "apuntar", "mover"].find(id => hay[id]) || null;
  if (principal) botones.sort((a, b) => (b.id === principal) - (a.id === principal));
  return { botones, principal, mover, fin: true };
}

/**
 * ¿Quien mira este dispositivo decide las acciones del agente seleccionado (el atacante)? Solo entonces se muestran
 * el abanico de acciones, la vista previa del duelo y su botón de confirmar. No se muestran cuando:
 *   · es un agente de la computadora (esIA), ni siquiera mientras juega;
 *   · en línea, el agente es del asiento del otro jugador o este no está conectado (puedeControlar = mayControl de net/sync.js);
 *   · las reglas de turno dicen que ahora no le toca (motivoNoActua, de turno.js: activaciones alternas, etc.).
 * Con dos jugadores en un mismo dispositivo, puedeControlar es siempre verdadero y manda el turno: solo el bando que activa.
 */
export const controlaAtacante = ({ puedeControlar, esIA, motivoNoActua } = {}) => !!puedeControlar && !esIA && !motivoNoActua;
