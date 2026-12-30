/**
 * Comandos que todavía no tienen miniaturas en el catálogo de Steam (src/data/tts-teams.js, que se genera solo): se les apunta una entrada
 * vacía para que se puedan elegir y jugar con su ficha simple. Si el catálogo ya trae el equipo, esto no hace nada.
 */
import { TTS_TEAMS } from './tts-teams.js';
import { ID_NOBLEZ } from './teams/pena-noblez.js';

export const SIN_MODELO = [
  { id: ID_NOBLEZ, name: 'Nobz Mob' },
];
export function completarCatalogo() {
  for (const t of SIN_MODELO) if (!TTS_TEAMS.some(x => x.id === t.id)) TTS_TEAMS.push({ ...t, models: [] });
}
