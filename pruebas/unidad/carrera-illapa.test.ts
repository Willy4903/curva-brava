import { it } from 'vitest';
import { carreraCompleta } from './carrera';

it.each(['peru', 'japon'])('illapa en %s: diez autos completan la carrera', (pista) => {
  carreraCompleta('pro', 7, pista, 'illapa');
}, 180_000);
