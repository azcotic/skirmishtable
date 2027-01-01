/**
 * La pantalla de ardides (de estrategia y de tiroteo): los cuatro a la vista con su sprite, el elegido explicado debajo y los
 * botones siempre fijos al pie: nada que buscar al final de un desplazamiento. Solo arma el marcado; los datos y los clics son
 * de inicio.js (data-v y los id de siempre). Tocar una carta la elige (data-ar); usarla es el botón del pie.
 */
import { T } from '../i18n/es.js';
import { sprite } from './sprites.js';
import { emblemaDe } from './facciones.js';
import { ICONO } from './iconos.js';

const E = T.pantallaArdides;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// opciones que cuelgan de un ardid ya usado (doctrina, táctica): [{ v, id, nombre, activa }]
const variantes = (titulo, lista, comando, bloqueado) => `<div class="ar-var"><h4>${esc(titulo)}</h4><div class="ar-var-l">` +
  lista.map(o => `<button class="ar-var-b${o.activa ? ' activa' : ''}" data-v="${esc(o.v)}" aria-pressed="${!!o.activa}"${bloqueado ? ' disabled' : ''}>${sprite(o.id, comando)}<span>${esc(o.nombre)}</span></button>`).join('') + '</div></div>';

/**
 * d: { titulo, equipo, comando (id), pm, cartas: [{ v, nombre, desc, coste, base, usado, puede, ahoraNo (no es por los PM: el motivo va en extra), extra: html | variantes }], elegida (v),
 *      lado (bando), gambitos (html), pestana: 'ardides' | 'gambitos', aviso (falta algo en los gambitos), pestanas: [[id, texto]] propias, sello (texto de los usados), soloVer (sin botón de usar), bloqueado, nota, botones (html del pie) }
 */
export function pantallaArdides(d) {
  const c = d.cartas.find(x => x.v === d.elegida) || d.cartas[0], e = emblemaDe(d.comando), enGambitos = d.gambitos && d.pestana === 'gambitos';
  const fichas = Array.from({ length: Math.min(6, d.pm) }, () => '<i></i>').join('');
  const carta = x => `<button class="ar-carta${x === c ? ' elegida' : ''}${x.usado ? ' usada' : ''}${!x.usado && !x.puede ? ' no' : ''}" data-ar="${esc(x.v)}" aria-pressed="${x === c}">` +
    `${sprite(x.nombre, d.comando, 'grande')}<b>${esc(x.nombre)}</b>` +
    (x.usado ? `<em>${d.sello || E.activo}</em>` : `<span class="ar-coste" aria-label="${esc(E.coste(x.coste))}">${x.coste}</span>`) + '</button>';
  const detalle = c ? `<section class="ar-det" aria-live="polite"><h3>${esc(c.nombre)}</h3>` +
    `<p>${esc(c.desc || E.sinDesc)}</p>${c.coste < c.base ? `<p class="ar-nota">${esc(T.ardidesAM.heroicoCoste)}</p>` : ''}` +
    `${c.variantes ? variantes(c.variantes.titulo, c.variantes.lista, d.comando, d.bloqueado) : ''}${c.extra || ''}</section>` : '';
  const usar = c && !enGambitos && !d.bloqueado && !d.soloVer
    ? `<button class="ar-usar${c.usado ? ' devolver' : ''}" data-v="${esc(c.v)}"${c.usado || c.puede ? '' : ' disabled'}>${esc(c.usado ? E.devolver : c.puede ? E.usar(c.coste) : c.ahoraNo ? E.ahoraNo : E.sinPM)}</button>` : '';
  const dos = d.pestanas ? `<div class="ar-tabs" role="tablist">${d.pestanas.map(([k, n]) => `<button role="tab" data-artab="${k}" aria-selected="${d.pestana === k}">${n}</button>`).join('')}</div>` : '';
  const pestanas = dos || (d.gambitos ? `<div class="ar-tabs" role="tablist">` +
    [['ardides', E.tabArdides], ['gambitos', E.tabGambitos]].map(([k, n]) => `<button role="tab" data-artab="${k}" aria-selected="${(enGambitos ? 'gambitos' : 'ardides') === k}">${n}${k === 'gambitos' && d.aviso ? '<i aria-hidden="true">!</i>' : ''}</button>`).join('') + '</div>' : '');
  return `<div class="ar">
    <header class="ar-cab"><span class="ar-emb${e ? ` emb-${e}` : ''}" aria-hidden="true"></span>
      <div class="ar-tit"><h2>${esc(d.titulo)}</h2><p>${esc(d.equipo)}</p></div>
      <div class="ar-pm" aria-label="${esc(E.pm(d.pm))}"><b>${d.pm}</b><small>${T.glosarioPM}</small><span aria-hidden="true">${fichas}</span></div></header>
    <div class="ar-fila">${pestanas}<div class="ar-util"><button data-reglas="${d.lado ?? ""}" aria-label="${esc(T.reglasComando.ver)}" title="${esc(T.reglasComando.ver)}">${ICONO.habilidad}<small>${E.util.reglas}</small></button>${["registro", "mapa", "regla"].map(k => `<button data-mirar="${k}" aria-label="${esc(E.util[k][1])}" title="${esc(E.util[k][1])}">${ICONO[k]}<small>${E.util[k][0]}</small></button>`).join("")}</div></div>
    <div class="ar-cuerpo${enGambitos ? ' gambitos' : ''}">${enGambitos ? `<div class="ar-gambitos">${d.gambitos}</div>`
    : d.cartas.length ? `<div class="ar-rejilla">${d.cartas.map(carta).join('')}</div>${detalle}` : `<p class="ar-nota">${esc(T.estrategia.sinArdides)}</p>`}</div>
    ${d.nota || enGambitos ? `<p class="ar-nota pie">${esc(enGambitos ? E.notaGambitos : d.nota)}</p>` : ''}
    <footer class="ar-pie">${usar}${d.botones}</footer>
  </div>`;
}
