import { it } from 'vitest';
import { carreraCompleta } from './carrera';

it('islandia: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  carreraCompleta('pro', 7, 'islandia');
}, 180_000);
