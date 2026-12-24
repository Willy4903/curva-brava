import { it } from 'vitest';
import { carreraCompleta } from './carrera';

it('japon: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  carreraCompleta('pro', 7, 'japon');
}, 180_000);
