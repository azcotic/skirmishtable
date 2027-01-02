/**
 * Efectos de las acciones únicas psíquicas del Aquelarre Disforme sobre las tiradas
 * (reglas y números en src/game/unicas.js; la acción se realiza desde la ficha, panels.js).
 */
import { ajustesArma, repiteDefensa, repiteSeises } from '../engine/dice.js';
import { OPS } from '../engine/world.js';
import { opGap } from '../engine/geometry.js';
import { descuentoMision, efectoEn, misionEnZona } from '../game/unicas.js';
import { tieneApendice } from '../game/aquelarre.js';
import { ofuscado } from '../engine/shots.js';
import { conBombazPalo, dentroDeHumo, esAcolitoSK, esGranadero, rebajarPenetracion } from '../game/granadas.js';
import { T } from '../i18n/es.js';
import { segmentosCobertura } from '../engine/sight.js';
import { portatilDe } from '../game/objetos.js';

let marcadoresDeMesa = () => [];
export const conectarMarcadores = f => { marcadoresDeMesa = f; };
const TIPOS_BARRICADA = { barricadaLigera: 'ligera', barricadaPortatil: 'ligera', barricadaPesada: 'pesada' };

repiteDefensa.push(b => !!efectoEn(b, 'proteccionDestino', OPS));   // Protección del destino
repiteSeises.push(a => !!efectoEn(a, 'saboteaDestino', OPS));       // Sabotear destino

// Prender: las armas de los agentes del bando que lo puso, contra el enemigo marcado, tienen Incesante
ajustesArma.push((w, a, b) => {
  if (!w || !a || !b) return w;
  const fx = efectoEn(b, 'prender', OPS);
  if (!fx) return w;
  const dueno = OPS.find(o => o.id === fx.de);
  if (!dueno || dueno.team !== a.team || w.rules.includes('Ceaseless')) return w;
  return { ...w, rules: [...w.rules, 'Ceaseless'] };
});


// Barricadas del equipo (marcadores de tray.marcadores): dan cobertura a quien queda detrás, a 1″ o menos del blanco.
// Ligera y portátil = terreno ligero; pesada = terreno pesado (con ocultarse, el blanco deja de ser válido).
// La portátil solo cubre a quien está pegado a ella.
segmentosCobertura.push((a, b) => marcadoresDeMesa().filter(m => TIPOS_BARRICADA[m.tipo] && (m.tipo !== 'barricadaPortatil' || !b || portatilDe(b, [m]))).map(m => {
  const h = (m.largo || 0) / 2, c = Math.cos(m.rot || 0), s = Math.sin(m.rot || 0);
  return { id: 'M' + m.id, nombre: (T.marcadores[m.tipo] || m.tipo).toLowerCase(), x1: m.x - c * h, y1: m.y - s * h, x2: m.x + c * h, y2: m.y + s * h, hard: TIPOS_BARRICADA[m.tipo] === 'pesada' };
}));

// Granada de humo (src/game/granadas.js; los humos son marcadores de tipo 'humo' de tray.marcadores, que panels.js conecta aquí)
let humosDe = () => [];
export const conectarHumo = f => { humosDe = f; };
// ofuscado para quien dispara desde más de 2″ si uno de los dos está entero dentro del humo
ofuscado.push((ojo, blanco, gap) => gap > 2 && (dentroDeHumo(blanco, humosDe()) || dentroDeHumo(ojo.op || ojo, humosDe())));
// al disparar a un enemigo entero dentro del humo, Penetración 2 y Críticos de penetración 2 bajan a 1
ajustesArma.push((w, a, b, modo) => {
  if (!w || !b || modo !== 'disparo' || (a && opGap(a, b) <= 2 + 1e-9) || !dentroDeHumo(b, humosDe())) return w;   // a 2″ o menos, no
  const rules = rebajarPenetracion(w.rules);
  return rules.some((r, i) => r !== w.rules[i]) ? { ...w, rules } : w;
});

// Granadero Intercesor de Asalto: +1 a Impactar con sus granadas (Impactar 3+ pasa a 2+; nunca mejor que 2+)
ajustesArma.push((w, a) => w && w.granada && esGranadero(a) && !conBombazPalo(a) && !esAcolitoSK(a) && w.hit > 2 ? { ...w, hit: w.hit - 1 } : w);

// Apéndice mutante (Don de Tzeentch, src/game/aquelarre.js): acciones de misión aun con enemigos en su zona de control y la
// primera de cada activación cuesta 1 PA menos
descuentoMision.push(tieneApendice);
misionEnZona.push(tieneApendice);

// Óptica (Francotirador Eliminador): hasta el inicio de su siguiente activación, al disparar, sus blancos no cuentan como ofuscados
ajustesArma.push((w, a, b, modo) => w && modo === 'disparo' && w.type === 'R' && !w.sinOfuscar && efectoEn(a, 'optica', OPS) ? { ...w, sinOfuscar: true } : w);
