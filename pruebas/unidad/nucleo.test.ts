import { describe, expect, it } from 'vitest';
import { PasoFijo } from '../../src/fisica/paso-fijo';
import { crearAleatorio } from '../../src/nucleo/aleatorio';

describe('PasoFijo', () => {
  it('da 120 pasos por segundo con cuadros de 60, 30 y 120 Hz', () => {
    for (const fps of [30, 60, 120]) {
      const paso = new PasoFijo();
      let total = 0;
      for (let i = 0; i < fps * 10; i++) total += paso.avanzar(1 / fps);
      expect(total).toBeGreaterThanOrEqual(1199);
      expect(total).toBeLessThanOrEqual(1200);
      expect(paso.descartado).toBe(0);
    }
  });

  it('limita los pasos tras un bloqueo y no arrastra la deuda', () => {
    const paso = new PasoFijo();
    expect(paso.avanzar(2)).toBe(8);
    expect(paso.descartado).toBeGreaterThan(1.9);
    expect(paso.avanzar(1 / 60)).toBeLessThanOrEqual(3);
  });

  it('mantiene alfa entre 0 y 1 con cuadros irregulares e ignora tiempos inválidos', () => {
    const paso = new PasoFijo();
    const azar = crearAleatorio(3);
    for (let i = 0; i < 5000; i++) {
      paso.avanzar(azar() * 0.05);
      expect(paso.alfa).toBeGreaterThanOrEqual(0);
      expect(paso.alfa).toBeLessThanOrEqual(1);
    }
    expect(paso.avanzar(NaN)).toBe(0);
    expect(paso.avanzar(-1)).toBe(0);
  });
});

describe('crearAleatorio', () => {
  it('repite la secuencia con la misma semilla y cubre [0, 1)', () => {
    const a = crearAleatorio(42);
    const b = crearAleatorio(42);
    const c = crearAleatorio(43);
    const serie = Array.from({ length: 1000 }, a);
    expect(serie).toEqual(Array.from({ length: 1000 }, b));
    expect(serie).not.toEqual(Array.from({ length: 1000 }, c));
    expect(Math.min(...serie)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...serie)).toBeLessThan(1);
    expect(serie.reduce((x, y) => x + y) / 1000).toBeCloseTo(0.5, 1);
  });
});
