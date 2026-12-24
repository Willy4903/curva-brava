import { it } from 'vitest';
import { carreraCompleta } from './carrera';

it('italia: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  carreraCompleta('pro', 7, 'italia');
}, 180_000);
