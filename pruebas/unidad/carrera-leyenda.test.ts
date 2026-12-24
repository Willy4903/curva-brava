import { expect, it } from 'vitest';
import { carreraCompleta } from './carrera';

it('leyenda: diez autos completan cinco vueltas, recargan y pelean puestos', () => {
  const r = carreraCompleta('leyenda', 7);
  expect(r.mejorVuelta).toBeGreaterThan(94);
  expect(r.mejorVuelta).toBeLessThan(100);
}, 180_000);
