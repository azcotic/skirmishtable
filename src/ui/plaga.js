/**
 * Efectos de los Marines de Plaga sobre las tiradas (reglas en src/game/plaga.js; perfiles en
 * src/data/teams/marines-plaga.js). Se conecta a los mismos ganchos que src/ui/unicas.js y ardides.js.
 */
import { ajustesArma, ajustesDefensa, reglasOp } from '../engine/dice.js';
import { aplicarToxica, claveDe, esPlaga } from '../game/plaga.js';

// Tóxica: +1 a ambos Daños contra quien ya tenía ficha de Veneno de este bando
ajustesArma.push((w, a, b) => aplicarToxica(w, a, b));

// Asquerosamente resistentes: todos los Marines de Plaga (src/engine/dice.js, resolverDisparo y aplicarCombate)
reglasOp.push(op => esPlaga(op) ? { asqueroso: true } : null);

// Fortaleza repugnante (Combatiente): al dispararle, los 5+ de sus dados de defensa son éxitos críticos
ajustesDefensa.push((dfn, b, w) => {
  if (!b || !esPlaga(b) || claveDe(b) !== 'combatiente' || !w || w.type !== 'R') return null;
  const dados = dfn.dice || [];
  const crit = dados.filter(v => v >= 5).length;
  const norm = dados.filter(v => v !== 1 && v >= b.save && v < 5).length + (dfn.cover ? 1 : 0);
  return crit === dfn.crit && norm === dfn.norm ? null : { crit, norm, nota: 'fortaleza' };
});
