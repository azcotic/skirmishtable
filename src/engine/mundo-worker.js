// Calcula el mundo de un mapa (cuadrícula, huecos, pisos y rutas) fuera del hilo de la pantalla: en un teléfono es cerca de 1 s, que
// antes congelaba la entrada a la mesa. Lo abre src/ui/montaje.js y lo recibe buildWorld(mapa, agentes, hecho). Es el mismo motor
// con su propia copia del estado, así que la página nunca ve un mundo a medio hacer.
import { fijarPuertasUsuario } from '../data/puertas-usuario.js';
import { setRuleset } from '../rules/index.js';
import { buildWorld, tomarMundo } from './world.js';

self.onmessage = ({ data: { id, mapa, reglas, puertas } }) => {
  try {
    setRuleset(reglas); fijarPuertasUsuario(puertas);
    buildWorld(mapa);
    const hecho = tomarMundo(), { G } = hecho.suelo;
    // las rutas y las listas se copian; los arreglos de la cuadrícula se ceden (el próximo mapa crea los suyos)
    self.postMessage({ id, hecho }, ['cls', 'zq', 'fid', 'src', 'acc', 'clear', 'free'].map(k => G[k].buffer));
  } catch (e) {
    self.postMessage({ id, error: String((e && e.message) || e) });
  }
};
