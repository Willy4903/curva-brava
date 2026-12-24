import { expect, it } from 'vitest';
import { carreraCompleta } from './carrera';

it('novato: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  const r = carreraCompleta('novato', 7);
  expect(r.mejorVuelta).toBeGreaterThan(112);
  expect(r.mejorVuelta).toBeLessThan(124);
}, 180_000);
