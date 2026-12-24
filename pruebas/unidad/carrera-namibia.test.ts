import { it } from 'vitest';
import { carreraCompleta } from './carrera';

it('namibia: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  carreraCompleta('pro', 7, 'namibia');
}, 180_000);
