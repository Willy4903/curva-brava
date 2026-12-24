import { it } from 'vitest';
import { carreraCompleta } from './carrera';

it.each(['peru', 'japon'])('quebracho en %s: diez autos completan la carrera', (pista) => {
  carreraCompleta('pro', 7, pista, 'quebracho');
}, 180_000);
