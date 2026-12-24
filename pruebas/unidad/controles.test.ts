import { describe, expect, it } from 'vitest';
import { anguloInclinacion, curvaDireccion } from '../../src/entrada/controles';
import { interpretarPartida, partidaNueva } from '../../src/guardado';

describe('Dirección', () => {
  it('respeta la zona muerta, es simétrica, creciente y llega al tope', () => {
    expect(curvaDireccion(0.04, 0.05, 1)).toBe(0);
    expect(curvaDireccion(1, 0.05, 1)).toBeCloseTo(1, 9);
    expect(curvaDireccion(-0.6, 0.05, 1)).toBeCloseTo(-curvaDireccion(0.6, 0.05, 1), 9);
    let previo = 0;
    for (let v = 0.06; v <= 1; v += 0.02) {
      const c = curvaDireccion(v, 0.05, 1);
      expect(c).toBeGreaterThan(previo);
      previo = c;
    }
    expect(curvaDireccion(0.5, 0, 2)).toBeCloseTo(1, 9);
  });

  it('la inclinación da el mismo sentido en las dos posiciones horizontales', () => {
    // Teléfono horizontal y casi vertical frente a los ojos; beta es el giro como volante.
    const derecha = anguloInclinacion(20, -80, 90);
    const izquierda = anguloInclinacion(-20, -80, 90);
    expect(Math.abs(anguloInclinacion(0, -80, 90))).toBeLessThan(0.5);
    expect(Math.sign(derecha)).toBe(-Math.sign(izquierda));
    expect(Math.abs(derecha)).toBeGreaterThan(12);
    // Al dar la vuelta al teléfono, el mismo gesto físico invierte beta y debe girar hacia el mismo lado.
    expect(Math.sign(anguloInclinacion(-20, 80, 270))).toBe(Math.sign(derecha));
  });
});

describe('Partida guardada', () => {
  it('conserva los datos válidos y repara los dañados sin perder el resto', () => {
    const p = { ...partidaNueva(), controles: 'botones' as const, sonido: 0.4, records: { peru: { tiempo: 101.234, sectores: [30, 40, 31.234] as [number, number, number], valida: true } } };
    expect(interpretarPartida(JSON.stringify(p))).toEqual(p);
    const rota = interpretarPartida(JSON.stringify({ ...p, controles: 'mental', tamano: 99, color: 'x', records: { peru: { tiempo: -1 }, otra: null } }));
    expect(rota.controles).toBe('volante');
    expect(rota.tamano).toBe(1.4);
    expect(rota.color).toBe(0);
    expect(rota.sonido).toBe(0.4);
    expect(rota.records).toEqual({});
  });

  it('ignora texto ilegible o de otro esquema', () => {
    for (const t of [null, '', '{', '[]', 'null', '{"esquema":7}']) expect(interpretarPartida(t)).toEqual(partidaNueva());
  });
});
