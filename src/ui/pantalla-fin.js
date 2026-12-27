/**
 * El final de la batalla: victoria, derrota o empate para quien mira, el marcador, el mejor agente, los agentes de cada bando
 * (los incapacitados, tachados) y de dónde salen los puntos. Solo arma el marcado; los datos y los clics son de inicio.js.
 */
import { G, T } from '../i18n/es.js';
import { TEAMCOL, TEAMCOL_LT } from '../config.js';
import { emblemaDe } from './facciones.js';
import { retrato } from '../view3d/units.js';

const F = T.fin;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// el retrato del agente (o el emblema de su comando debajo, mientras llega) en un marco
export function cara(op, comando) {
  const r = retrato(op), e = emblemaDe(comando);
  return `<span class="cara${e ? ` emb-${e}` : ''}">${r ? `<img src="${esc(r)}" alt="" draggable="false">` : ''}</span>`;
}

// Quién más pesó en la batalla: primero por enemigos incapacitados, luego por daño hecho. null si nadie hizo nada.
export function mejorAgente(agentes) {
  const n = agentes.map(op => ({ op, bajas: agentes.filter(v => !v.alive && v.team !== op.team && v.incapacitadoPor === op.id).length, dano: op.danoHecho || 0 }))
    .filter(x => x.bajas || x.dano).sort((a, b) => b.bajas - a.bajas || b.dano - a.dano);
  return n[0] || null;
}

// d: { ganador (0, 1 o null), yo, compartido (dos jugadores en este dispositivo), motivo, pi, pv, ia, enPie, total, equipos: [{ nombre, comando }], agentes, desglose, revancha }
export function pantallaFin(d) {
  const tono = d.ganador === null ? 'empate' : d.compartido || d.ganador === d.yo ? 'victoria' : 'derrota', m = mejorAgente(d.agentes);
  const titulo = tono === 'empate' ? F.empate : tono === 'victoria' ? F.victoria : F.derrota;
  const color = s => `--eq:${TEAMCOL[s]};--eqlt:${TEAMCOL_LT[s]}`, emb = s => { const e = emblemaDe(d.equipos[s].comando); return e ? ` emb-${e}` : ''; };
  // el bando propio, siempre a la izquierda
  const orden = d.yo === 1 ? [1, 0] : [0, 1];
  const lado = s => `<div class="fn-lado${d.ganador === s ? ' gana' : ''}" style="${color(s)}"><span class="fn-emb${emb(s)}" aria-hidden="true"></span><b>${d.pv[s]}</b>` +
    `<span class="fn-eq">${esc(d.equipos[s].nombre)}</span>${d.ia === s ? `<small>${F.computadora}</small>` : ''}</div>`;
  const mejor = m ? `<section class="fn-mejor" style="${color(m.op.team)}">${cara(m.op, d.equipos[m.op.team].comando)}<div><small>${F.mejor}</small><b>${esc(m.op.name)}</b><span>${esc(F.mejorDato(m.bajas, m.dano))}</span></div></section>` : '';
  const tropa = s => `<div class="fn-tropa" style="${color(s)}"><p><b>${esc(d.equipos[s].nombre)}</b><span>${esc(F.enPie(d.enPie[s], d.total[s]))}</span></p><div>` +
    d.agentes.filter(o => o.team === s).map(o => `<span class="fn-op${o.alive ? '' : ' caido'}" role="img" aria-label="${esc(o.alive ? F.vivo(o.name) : F.caido(o.name))}" title="${esc(o.name)}">${cara(o, d.equipos[s].comando)}</span>`).join('') + '</div></div>';
  // cada operación en una fila, con los puntos de los dos bandos a los lados
  const filas = [
    [F.fCritica, x => x.critica, x => x.op && T.mision.ops[x.op] ? T.mision.ops[x.op].nombre : ''],
    [F.fTactica, x => x.tactica, x => x.tac && T.mision.ops[x.tac] ? T.mision.ops[x.tac].nombre : ''],
    [F.fAsesinato, x => x.asesinato, () => ''],
    [F.fPrimaria, x => x.primaria, x => x.primCol !== null && x.primCol !== undefined ? T.mision.colNombre[x.primCol] : ''],
    [F.fObjetivos, x => x.sencillo ? x.objetivos : 0, () => ''],
  ].map(([n, v, det]) => ({ n, v: orden.map(s => v(d.desglose[s]) || 0), det: orden.map(s => det(d.desglose[s])) })).filter(f => f.v[0] || f.v[1]);
  const fila = f => { const igual = f.det[0] === f.det[1]; return `<tr><td>${f.v[0]}</td><th scope="row">${esc(f.n)}` +
    (igual ? (f.det[0] ? `<small>${esc(f.det[0])}</small>` : '') : `<small>${f.det.map(x => esc(x || '—')).join(' · ')}</small>`) + `</th><td>${f.v[1]}</td></tr>`; };
  const puntos = filas.length ? `<section class="fn-puntos"><h3>${F.puntos}</h3><table><tbody>${filas.map(fila).join('')}</tbody><tfoot><tr><td>${d.pv[orden[0]]}</td><th scope="row">${F.total}</th><td>${d.pv[orden[1]]}</td></tr></tfoot></table></section>` : '';
  return `<div class="fn ${tono}">
    <div class="fn-cuerpo">
      <header class="fn-cab"><span class="fn-alas" aria-hidden="true"></span><h2>${titulo}</h2>
        <p>${esc(d.ganador === null ? F.subEmpate : F.subGana(d.equipos[d.ganador].nombre))}</p></header>
      <div class="fn-marcador" aria-label="${esc(orden.map(s => `${d.equipos[s].nombre}: ${d.pv[s]} ${G.pv.abrev}`).join(', '))}">${lado(orden[0])}<i aria-hidden="true">${G.pv.abrev}</i>${lado(orden[1])}</div>
      ${mejor}
      <section class="fn-agentes"><h3>${F.agentes}</h3>${orden.map(tropa).join('')}</section>
      ${puntos}
      <p class="fn-nota">${esc(d.motivo === 'aniquilado' ? F.aniquilado(d.pi) : F.trasPI(d.pi))}</p>
    </div>
    <footer class="ar-pie">${d.revancha ? `<button class="ar-usar" id="pantrevancha" title="${esc(F.revanchaTitulo)}">${F.revancha}</button>` : ''}<button id="pantnueva"${d.revancha ? '' : ' class="ar-usar"'}>${F.nueva}</button><button id="pantmesa">${F.verMesa}</button></footer>
  </div>`;
}
