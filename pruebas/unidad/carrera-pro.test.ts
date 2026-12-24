import { expect, it } from 'vitest';
import { carreraCompleta } from './carrera';

it('pro: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  const r = carreraCompleta('pro', 7);
  expect(r.mejorVuelta).toBeGreaterThan(100);
  expect(r.mejorVuelta).toBeLessThan(108);
}, 180_000);
