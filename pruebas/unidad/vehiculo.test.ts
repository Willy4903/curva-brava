import { describe, expect, it } from 'vitest';
import datosDeportivo from '../../src/datos/deportivo.json';
import { autoPorId } from '../../src/datos/autos';
import { validarAuto } from '../../src/datos/esquemas';
import { densidadAire } from '../../src/fisica/atmosfera';
import { Plano, Suelo, type Superficie } from '../../src/fisica/superficie';
import { type Ayudas, AYUDAS_COMPLETAS, crearMandos, SIN_AYUDAS, Vehiculo } from '../../src/fisica/vehiculo';

const DT = 1 / 120;
const datos = validarAuto(datosDeportivo);
const plano = new Plano();

function nuevo(superficie: Superficie = plano, densidad?: number) {
  const auto = new Vehiculo(datos, densidad);
  auto.colocar(0, 0, 0, 1, superficie);
  const mandos = crearMandos();
  const correr = (segundos: number, ayudas: Ayudas = AYUDAS_COMPLETAS, cada?: () => boolean | void) => {
    let t = 0;
    for (; t < segundos; t += DT) {
      auto.avanzar(DT, mandos, ayudas, superficie);
      if (cada?.() === true) break;
    }
    return t;
  };
  correr(1);
  return { auto, mandos, correr };
}

function aceleracion(densidad?: number): number {
  const { auto, mandos, correr } = nuevo(plano, densidad);
  mandos.acelerador = 1;
  return correr(30, AYUDAS_COMPLETAS, () => auto.velocidad >= 100 / 3.6);
}

/** Acelera, estabiliza a la velocidad pedida y devuelve el auto listo. */
function lanzar(kmh: number, superficie: Superficie = plano) {
  const p = nuevo(superficie);
  p.mandos.acelerador = 1;
  p.correr(40, AYUDAS_COMPLETAS, () => p.auto.velocidad >= kmh / 3.6);
  p.mandos.acelerador = 0;
  return p;
}

const cerca = (valor: number, meta: number) => {
  expect(valor).toBeGreaterThanOrEqual(meta * 0.9);
  expect(valor).toBeLessThanOrEqual(meta * 1.1);
};

describe('Deportivo: metas de la especificación (±10 %)', () => {
  it('0 a 100 km/h en 5,3 s', () => {
    const t = aceleracion();
    console.log('0-100:', t.toFixed(2), 's');
    cerca(t, 5.3);
  });

  it('velocidad máxima de 265 km/h', () => {
    const { auto, mandos, correr } = nuevo();
    mandos.acelerador = 1;
    correr(75);
    console.log('Máxima:', (auto.velocidad * 3.6).toFixed(1), 'km/h en', auto.marcha + 'a', auto.rpm.toFixed(0), 'rpm');
    cerca(auto.velocidad * 3.6, 265);
  });

  it('frenado de 100 a 0 km/h en 35 m', () => {
    const { auto, mandos, correr } = lanzar(100);
    const inicio = auto.pos[2];
    mandos.freno = 1;
    correr(8, AYUDAS_COMPLETAS, () => auto.velocidad < 0.1);
    console.log('Frenado:', (auto.pos[2] - inicio).toFixed(1), 'm');
    cerca(auto.pos[2] - inicio, 35);
  });

  it('1,05 g de aceleración lateral en círculo a unos 100 km/h', () => {
    const { auto, mandos, correr } = lanzar(100);
    let mejor = 0;
    // Aumenta el giro poco a poco y mantiene la velocidad: mide el máximo sostenido.
    correr(26, { ...AYUDAS_COMPLETAS, estabilidad: false }, () => {
      mandos.direccion = Math.min(1, mandos.direccion + DT / 18);
      mandos.acelerador = Math.max(0, Math.min(1, 0.35 + (100 / 3.6 - auto.velocidad) * 0.35));
      const giro = Math.abs(auto.angular[1]);
      const v = Math.hypot(auto.vel[0], auto.vel[2]);
      if (Math.abs(auto.velocidad * 3.6 - 100) < 6) mejor = Math.max(mejor, (giro * v) / 9.81 * 0.02 + mejor * 0.98);
    });
    console.log('Lateral:', mejor.toFixed(3), 'g');
    cerca(mejor, 1.05);
  });
});

describe('Comportamiento', () => {
  it('parado no vibra ni se desliza, tampoco en pendiente con freno', () => {
    for (const superficie of [plano, new Plano(Suelo.Asfalto, 0.12)]) {
      const { auto, mandos, correr } = nuevo(superficie);
      mandos.freno = superficie === plano ? 0 : 0.25;
      mandos.frenoMano = true;
      correr(2, { ...AYUDAS_COMPLETAS, cambioAutomatico: false });
      const [x, y, z] = auto.pos;
      let maxima = 0;
      correr(10, { ...AYUDAS_COMPLETAS, cambioAutomatico: false }, () => void (maxima = Math.max(maxima, Math.hypot(...auto.vel))));
      expect(maxima).toBeLessThan(0.01);
      expect(Math.hypot(auto.pos[0] - x, auto.pos[1] - y, auto.pos[2] - z)).toBeLessThan(0.02);
    }
  });

  it('transfiere peso: al frenar carga delante, al girar carga afuera', () => {
    const { auto, mandos, correr } = lanzar(100);
    mandos.freno = 0.8;
    correr(0.6);
    expect(auto.ruedas[0].carga + auto.ruedas[1].carga).toBeGreaterThan((auto.ruedas[2].carga + auto.ruedas[3].carga) * 1.4);
    const g = lanzar(80);
    g.mandos.direccion = 0.5;
    g.mandos.acelerador = 0.4;
    g.correr(1.2);
    // Gira a la derecha: cargan las ruedas izquierdas.
    expect(g.auto.ruedas[0].carga).toBeGreaterThan(g.auto.ruedas[1].carga * 1.3);
    expect(g.auto.pos[0]).toBeLessThan(0);
  });

  it('el acelerador provoca sobreviraje sin ayudas y el control de estabilidad lo contiene', () => {
    const derivaMaxima = (ayudas: Ayudas) => {
      const { auto, mandos, correr } = lanzar(60);
      mandos.direccion = 0.55;
      correr(0.8, ayudas);
      mandos.acelerador = 1;
      let maxima = 0;
      correr(2.5, ayudas, () => {
        const izquierda = auto.vel[0] * auto.m[0] + auto.vel[2] * auto.m[2];
        maxima = Math.max(maxima, Math.abs(Math.atan2(izquierda, auto.velocidad)));
      });
      return (maxima * 180) / Math.PI;
    };
    const libre = derivaMaxima({ ...SIN_AYUDAS, direccion: 0.35 });
    const asistido = derivaMaxima(AYUDAS_COMPLETAS);
    console.log('Deriva sin ayudas:', libre.toFixed(1), '° con ayudas:', asistido.toFixed(1), '°');
    expect(libre).toBeGreaterThan(14);
    expect(asistido).toBeLessThan(10);
  });

  it('sin ABS bloquea y frena peor; en césped frena mucho peor', () => {
    const distancia = (ayudas: Ayudas, superficie: Superficie) => {
      const { auto, mandos, correr } = lanzar(90, superficie);
      const z = auto.pos[2];
      mandos.freno = 1;
      correr(20, ayudas, () => auto.velocidad < 0.2);
      return auto.pos[2] - z;
    };
    const conAbs = distancia(AYUDAS_COMPLETAS, plano);
    expect(distancia({ ...AYUDAS_COMPLETAS, abs: false }, plano)).toBeGreaterThan(conAbs);
    expect(distancia(AYUDAS_COMPLETAS, new Plano(Suelo.Cesped))).toBeGreaterThan(conAbs * 1.5);
  });

  it('el turbo acelera más y se agota; la altura quita potencia', () => {
    const { auto, mandos, correr } = nuevo();
    mandos.acelerador = 1;
    mandos.turbo = true;
    const conTurbo = correr(30, AYUDAS_COMPLETAS, () => auto.velocidad >= 100 / 3.6);
    const normal = aceleracion();
    const andes = densidadAire(3500, 9);
    const enAltura = aceleracion(andes);
    console.log('0-100 con turbo:', conTurbo.toFixed(2), 's; en altura:', enAltura.toFixed(2), 's; densidad:', andes.toFixed(3));
    expect(conTurbo).toBeLessThan(normal - 0.3);
    correr(4);
    expect(auto.energia).toBe(0);
    expect(enAltura).toBeGreaterThan(normal + 0.6);
  });

  it('da marcha atrás con el freno y vuelve a primera con el acelerador', () => {
    const { auto, mandos, correr } = nuevo();
    mandos.freno = 1;
    correr(3);
    expect(auto.velocidad).toBeLessThan(-2);
    mandos.freno = 0;
    mandos.acelerador = 1;
    correr(4);
    expect(auto.velocidad).toBeGreaterThan(5);
  });
});

describe('Atmósfera', () => {
  it('coincide con la atmósfera estándar', () => {
    expect(densidadAire(0)).toBeCloseTo(1.225, 3);
    expect(densidadAire(3500)).toBeCloseTo(0.863, 2);
  });
});

describe.each([
  ['quebracho', { cien: [3.9, 5.2], maxima: [275, 310], frenado: 38, lateral: [0.95, 1.1] }],
  ['illapa', { cien: [3, 4.2], maxima: [260, 300], frenado: 31, lateral: [1.25, 1.7] }],
] as const)('%s: carácter medido', (id, meta) => {
  it('acelera, corre, frena y gira como corresponde a su ficha', () => {
    const d = autoPorId(id);
    const v = new Vehiculo(d);
    const m = crearMandos();
    v.colocar(0, 0, 0, 1, plano);
    const correr = (s: number, cada?: () => boolean | void) => {
      let t = 0;
      for (; t < s; t += DT) {
        v.avanzar(DT, m, AYUDAS_COMPLETAS, plano);
        if (cada?.() === true) break;
      }
      return t;
    };
    correr(1);
    m.acelerador = 1;
    const cien = correr(20, () => v.velocidad >= 100 / 3.6);
    // Frenada desde 100 km/h.
    const z0 = v.pos[2];
    m.acelerador = 0;
    m.freno = 1;
    const v0 = v.velocidad;
    correr(8, () => v.velocidad < 0.1);
    const frenado = (v.pos[2] - z0) * (100 / 3.6 / v0) ** 2;
    m.freno = 0;
    m.acelerador = 1;
    correr(80);
    const maxima = v.velocidad * 3.6;
    // Curva sostenida cerca de 110 km/h.
    m.acelerador = 0;
    m.freno = 0.5;
    correr(20, () => v.velocidad < 110 / 3.6);
    m.freno = 0;
    let lateral = 0;
    let suma = 0;
    let n = 0;
    correr(9, () => {
      m.direccion = Math.min(0.75, m.direccion + 0.0012);
      m.acelerador = v.velocidad < 110 / 3.6 ? 0.6 : 0.1;
      suma += Math.abs(v.angular[1] * v.velocidad) / 9.81;
      if (++n === 60) {
        lateral = Math.max(lateral, suma / n);
        suma = n = 0;
      }
    });
    console.log(`${id}: 0-100 ${cien.toFixed(2)} s, máxima ${maxima.toFixed(0)} km/h, frenado ${frenado.toFixed(1)} m, lateral ${lateral.toFixed(2)} g`);
    expect(cien).toBeGreaterThan(meta.cien[0]);
    expect(cien).toBeLessThan(meta.cien[1]);
    expect(maxima).toBeGreaterThan(meta.maxima[0]);
    expect(maxima).toBeLessThan(meta.maxima[1]);
    expect(frenado).toBeLessThan(meta.frenado);
    expect(lateral).toBeGreaterThan(meta.lateral[0]);
    expect(lateral).toBeLessThan(meta.lateral[1]);
  });
});
