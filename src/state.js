// Mutable state shared across modules. Anything here is reassigned from more than one
// module (ES module bindings can only be reassigned by the module that declares them).
export const state = {
  sel: null,
  mode: null,
  moveType: "reposition",
  target: null,
  lastShot: null,
  drag: null,
  propulsores: null,      // Propulsores al máximo preparado (Exoarmaduras XV26 Sigilo): id del agente (ui/xv26.js)
  suppressClick: false,
  rulerPts: [],
  mirando: false,         // se mira el mapa con la pantalla de ardides abierta: no se mueve ni se ataca (ui/mirar.js)
  leccionLibre: false,    // la lección es una batalla de verdad: juega la computadora, hay fases y se termina a los dos puntos de inflexión
  leccionExpuesta: false, // la lección enseña el aviso «Te disparan…» (ui/expuesto.js)
  leccion: null,          // la lección de «Aprender» en curso (tutorial/guion.js): no se guarda la partida ni se graba
  replay: false,          // a replay is on the table: look, don't touch (net/replayer.js)
};
