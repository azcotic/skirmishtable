/**
 * Quién controla cada bando y avisos entre módulos de la partida. No importa nada, a propósito:
 * lo pueden importar turno.js, panels.js, despliegue.js, inicio.js e ia.js sin crear ciclos de
 * módulos (un ciclo dejaba la app sin cargar).
 *
 *   ia:       el bando que lleva la computadora (0, 1) o null (dos humanos)
 *   jugando:  la IA está ejecutando su activación (sus acciones pasan los controles de turno)
 *   pausa:    ms entre los pasos de la IA, para que se vean
 *   alTerminarActivacion / alEmpezarTiroteo / alCambiarDespliegue: los pone ia.js
 */
export const control = {
  ia: null,
  jugando: false,
  pausa: 900,
  alTerminarActivacion: () => {},
  alEmpezarTiroteo: () => {},
  alCambiarDespliegue: () => {},
  alComprobarFin: () => {},   // tras cada tirada o baja: ¿un bando se quedó sin agentes? (inicio.js)
  sinAgentes: () => false,    // ¿un bando se quedó sin agentes? Entonces el final del PI cierra la batalla (inicio.js)
  leccion: () => {},          // en una lección: 'salir', 'otra' o 'fin' (tutorial/guion.js)
  finMostrado: () => false,   // ¿ya salió la pantalla del final de la batalla? (inicio.js)
  cerrarPunto: async () => {},// cierra el punto de inflexión sin preguntar (controls.js)
  saltando: false,            // el jugador se saltó sus activaciones: la computadora juega las suyas a x2 (finpunto.js)
  alFinBatalla: () => {},     // al cerrar el último punto de inflexión (inicio.js)
};
// ambas: la computadora lleva los dos bandos (solo para el banco de pruebas: window.skirmishtable.control.ambas = true)
export const esDeLaIA = team => control.ia !== null && (team === control.ia || (!!control.ambas && (team === 0 || team === 1)));
