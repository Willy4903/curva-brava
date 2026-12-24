import { it } from 'vitest';
import { carreraCompleta } from './carrera';

it('brasil: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  carreraCompleta('pro', 7, 'brasil');
}, 180_000);
