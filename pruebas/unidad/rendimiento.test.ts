import { describe, expect, it, vi } from 'vitest';
import { cumpleMetas, VentanaCuadros } from '../../src/rendimiento/estadisticas';
import { Barrido, CASOS_BARRIDO, type Duraciones, type Medidor, Resistencia } from '../../src/rendimiento/pruebas-rendimiento';
import { clasificarRefresco } from '../../src/rendimiento/refresco';
import { interpretarRegistro } from '../../src/rendimiento/registro';
import { AJUSTES_RESOLUCION, ResolucionDinamica } from '../../src/rendimiento/resolucion-dinamica';

vi.stubGlobal('__VERSION__', 'prueba');
vi.stubGlobal('__COMMIT__', 'prueba');

describe('VentanaCuadros', () => {
  it('calcula percentiles, fps y cuadros lentos', () => {
    const v = new VentanaCuadros(200);
    for (let i = 1; i <= 100; i++) v.agregar(i, i / 10);
    const r = v.resumir();
    expect(r.cuadros).toBe(100);
    expect(r.p50).toBeCloseTo(50.5, 3);
    expect(r.p95).toBeCloseTo(95.05, 3);
    expect(r.maximo).toBe(100);
    expect(r.lentos).toBe(75);
    expect(r.fps).toBeCloseTo(1000 / 50.5, 3);
    expect(r.cpuP95).toBeCloseTo(9.505, 3);
  });

  it('descarta los cuadros más antiguos al llenarse', () => {
    const v = new VentanaCuadros(10);
    for (let i = 0; i < 10; i++) v.agregar(100, 1);
    for (let i = 0; i < 10; i++) v.agregar(16, 1);
    expect(v.resumir().maximo).toBe(16);
  });

  it('no aprueba una medición vacía', () => {
    expect(cumpleMetas(new VentanaCuadros(5).resumir())).toBe(false);
  });
});

describe('ResolucionDinamica', () => {
  /** Simula un equipo cuyo cuadro tarda `costo(densidad)` ms, con sincronía a 60 Hz. */
  function simular(segundos: number, costo: (densidad: number, t: number) => number) {
    const r = new ResolucionDinamica();
    const cambios: { t: number; densidad: number }[] = [];
    let t = 0;
    while (t < segundos) {
      const refrescos = Math.max(1, Math.ceil(costo(r.densidad, t) / 16.7));
      const ms = refrescos * 16.67;
      t += ms / 1000;
      if (r.registrar(ms)) cambios.push({ t, densidad: r.densidad });
    }
    return { r, cambios };
  }

  it('no cambia si el equipo sobra', () => {
    expect(simular(120, () => 8).cambios).toHaveLength(0);
  });

  it('baja hasta un nivel sostenible y no oscila', () => {
    // Sostiene 1,5x pero no 1,75x.
    const { r, cambios } = simular(600, (d) => 6 * d * d);
    expect(r.densidad).toBe(1.5);
    // Cada intento fallido duplica la espera, hasta 80 s: pocos cambios en 10 minutos.
    expect(cambios.length).toBeLessThan(26);
    const finales = cambios.filter((c) => c.t > 300);
    expect(finales.length).toBeLessThanOrEqual(8);
  });

  it('recupera la densidad cuando la carga desaparece', () => {
    const { r } = simular(240, (d, t) => (t < 20 ? 12 * d * d : 5));
    expect(r.densidad).toBe(2);
  });

  it('nunca sale de los niveles permitidos', () => {
    const { r } = simular(60, () => 200);
    expect(r.densidad).toBe(AJUSTES_RESOLUCION.niveles[0]);
  });
});

describe('Pruebas de rendimiento', () => {
  const duraciones: Duraciones = { calentamiento: 1, medicion: 2, resistencia: 60, tramo: 10, cuadrosForzados: 3 };
  function medidorFalso() {
    const medidor = {
      aplicar: vi.fn<Medidor['aplicar']>(),
      medirForzado: vi.fn<Medidor['medirForzado']>(() => 9),
      contadores: vi.fn<Medidor['contadores']>(() => ({ drawCalls: 100, triangulos: 200_000, densidad: 2 })),
    };
    return medidor;
  }

  it('el barrido recorre todos los casos una vez y descarta el calentamiento', () => {
    const m = medidorFalso();
    const b = new Barrido(m, duraciones);
    for (let i = 0; !b.terminado && i < 10_000; i++) b.cuadro(16.7, 4);
    expect(b.resultados.map((r) => r.nombre)).toEqual(CASOS_BARRIDO.map((c) => c.nombre));
    expect(m.aplicar).toHaveBeenCalledTimes(CASOS_BARRIDO.length);
    for (const r of b.resultados) {
      expect(r.resumen.cuadros).toBeGreaterThan(115);
      expect(r.resumen.cuadros).toBeLessThan(125);
      expect(r.cuadroForzadoMs).toBe(9);
    }
  });

  it('una interrupción repite el caso sin mezclar cuadros anteriores', () => {
    const m = medidorFalso();
    const b = new Barrido(m, duraciones);
    for (let i = 0; i < 150; i++) b.cuadro(16.7, 4);
    b.interrumpir();
    for (let i = 0; i < 400 && b.resultados.length === 0; i++) b.cuadro(20, 4);
    expect(b.interrupciones).toBe(1);
    expect(b.resultados[0].nombre).toBe('Base');
    expect(b.resultados[0].resumen.p50).toBeCloseTo(20, 3);
  });

  it('la resistencia cubre todo el tiempo en tramos y usa resolución dinámica', () => {
    const m = medidorFalso();
    const r = new Resistencia(m, duraciones);
    expect(m.aplicar.mock.calls[0][1]).toBe(true);
    for (let i = 0; !r.terminado && i < 10_000; i++) r.cuadro(16.7, 4);
    expect(r.tramos).toHaveLength(6);
    expect(r.tramos.at(-1)?.minuto).toBeCloseTo(1, 2);
  });
});

describe('Refresco', () => {
  it('distingue 30 Hz del sistema de 60 y 120 Hz', () => {
    expect(clasificarRefresco(Array(40).fill(33.3) as number[]).limitadoA30).toBe(true);
    expect(clasificarRefresco(Array(40).fill(16.7) as number[]).limitadoA30).toBe(false);
    expect(clasificarRefresco(Array(40).fill(8.3) as number[]).limitadoA30).toBe(false);
    // Un salto aislado no cambia la clasificación.
    expect(clasificarRefresco([...(Array(39).fill(16.7) as number[]), 400]).limitadoA30).toBe(false);
  });
});

describe('Registro', () => {
  it('descarta texto dañado o de otro esquema', () => {
    for (const texto of [null, '', '{', 'null', '[]', '{"esquema":99,"barrido":{}}']) {
      const r = interpretarRegistro(texto);
      expect(r.esquema).toBe(1);
      expect(r.barrido).toBeUndefined();
    }
  });
});
