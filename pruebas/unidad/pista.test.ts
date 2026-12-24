import { describe, expect, it } from 'vitest';
import { Cronometro, formatearTiempo } from '../../src/carrera/cronometro';
import { recargarTurbo } from '../../src/carrera/turbo';
import { Pista } from '../../src/circuito/pista';
import datosAuto from '../../src/datos/deportivo.json';
import { validarAuto, validarCircuito } from '../../src/datos/esquemas';
import datosPeru from '../../src/datos/peru.json';
import { densidadAire } from '../../src/fisica/atmosfera';
import { crearContacto, Suelo } from '../../src/fisica/superficie';
import { AYUDAS_COMPLETAS, crearMandos, SIN_AYUDAS, Vehiculo } from '../../src/fisica/vehiculo';
import { PilotoAutomatico } from '../../src/ia/piloto-automatico';
import { crearAleatorio } from '../../src/nucleo/aleatorio';


const DT = 1 / 120;
const pista = new Pista(validarCircuito(datosPeru));
const auto = validarAuto(datosAuto);

function enPista(s = pista.longitud - 40) {
  const v = new Vehiculo(auto, densidadAire(pista.datos.altitud, pista.datos.temperatura));
  v.colocar(pista.valor(pista.x, s), pista.valor(pista.z, s), pista.valor(pista.tx, s), pista.valor(pista.tz, s), pista, s);
  return v;
}

describe('Circuito de Perú', () => {
  it('cumple longitud, desnivel, pendiente, radio mínimo y separación entre tramos', () => {
    const { n, x, y, z } = pista;
    const desnivel = Math.max(...y) - Math.min(...y);
    const pendiente = Math.max(...pista.pendiente.map(Math.abs));
    const radio = 1 / Math.max(...pista.curvatura.map(Math.abs));
    let separacion = Infinity;
    for (let i = 0; i < n; i += 4) {
      for (let j = i + 4; j < n; j += 4) {
        const arco = Math.min(j - i, n - (j - i)) * pista.ds;
        if (arco > 140) separacion = Math.min(separacion, Math.hypot(x[i] - x[j], z[i] - z[j]));
      }
    }
    console.log(`Perú: ${pista.longitud.toFixed(0)} m, desnivel ${desnivel.toFixed(0)} m, pendiente ${(pendiente * 100).toFixed(1)} %, radio ${radio.toFixed(1)} m, separación ${separacion.toFixed(0)} m`);
    expect(pista.longitud).toBeGreaterThan(2250);
    expect(pista.longitud).toBeLessThan(2750);
    expect(desnivel).toBeGreaterThan(70);
    expect(pendiente).toBeLessThan(0.135);
    expect(radio).toBeGreaterThan(13);
    // Técnico: al menos tres curvas cerradas.
    const cerrada = pista.curvatura.map((c) => (Math.abs(c) > 1 / 32 ? 1 : 0));
    expect(cerrada.filter((c, i) => c === 1 && cerrada[(i + n - 1) % n] === 0).length).toBeGreaterThanOrEqual(3);
    expect(separacion).toBeGreaterThan(45);
  });

  it('la altura y la normal son coherentes, sin saltos en la meta', () => {
    const c = crearContacto();
    for (let s = 0; s < pista.longitud; s += 7.3) {
      for (const lateral of [-4, 0, 4]) {
        const x = pista.valor(pista.x, s) + pista.valor(pista.tz, s) * lateral;
        const z = pista.valor(pista.z, s) - pista.valor(pista.tx, s) * lateral;
        pista.consultar(x, z, s, c);
        expect(c.lateral).toBeCloseTo(lateral, 0);
        expect(c.altura).toBeCloseTo(pista.altura(s, lateral), 0);
        const h = c.altura;
        const [nx, ny, nz] = [c.nx, c.ny, c.nz];
        pista.consultar(x + 0.5, z + 0.5, s, c);
        expect(Math.abs(h - (nx * 0.5 + nz * 0.5) / ny - c.altura)).toBeLessThan(0.06);
      }
    }
  });
});

describe('Vueltas completas', () => {
  it('un conductor prudente completa vueltas válidas con y sin ayudas, y el turbo las mejora', () => {
    const correr = (ayudas: typeof SIN_AYUDAS, turbo: boolean, agarre: number) => {
      const v = enPista();
      const crono = new Cronometro(pista.longitud, pista.datos.sectores);
      const conductor = new PilotoAutomatico(pista, agarre, turbo);
      const m = crearMandos();
      let golpes = 0;
      let maxima = 0;
      for (let t = 0; t < 400 && crono.vueltas < 3; t += DT) {
        conductor.conducir(v, m);
        v.avanzar(DT, m, ayudas, pista);
        recargarTurbo(v, DT);
        if (v.golpe > 1) golpes++;
        maxima = Math.max(maxima, v.velocidad);
        crono.avanzar(DT, v.ruedas[0].contacto.s, v.ruedas.every((r) => r.suelo === Suelo.Tierra));
      }
      expect(crono.vueltas).toBe(3);
      expect(golpes).toBe(0);
      expect(crono.mejor).toBeDefined();
      return { tiempo: crono.mejor!.tiempo, maxima: maxima * 3.6 };
    };
    const normal = correr(AYUDAS_COMPLETAS, false, 0.86);
    const sin = correr(SIN_AYUDAS, false, 0.7);
    const turbo = correr(AYUDAS_COMPLETAS, true, 0.86);
    console.log('Vuelta:', formatearTiempo(normal.tiempo), 'sin ayudas:', formatearTiempo(sin.tiempo), 'con turbo:', formatearTiempo(turbo.tiempo), 'máxima:', turbo.maxima.toFixed(0));
    expect(turbo.tiempo).toBeLessThan(normal.tiempo - 0.5);
  });

  it('10 minutos con entradas aleatorias: sin NaN, sin salir de los muros y sin atravesar el suelo', () => {
    const azar = crearAleatorio(2026);
    const v = enPista();
    const m = crearMandos();
    const c = crearContacto();
    let peor = -Infinity;
    let bajo = Infinity;
    let volcado = 0;
    for (let i = 0; i < 600 * 120; i++) {
      if (i % 40 === 0) {
        m.direccion = azar() * 2 - 1;
        m.acelerador = azar() < 0.75 ? 1 : azar();
        m.freno = azar() < 0.12 ? azar() : 0;
        m.frenoMano = azar() < 0.05;
        m.turbo = azar() < 0.3;
      }
      v.avanzar(DT, m, i % 7200 < 3600 ? AYUDAS_COMPLETAS : SIN_AYUDAS, pista);
      recargarTurbo(v, DT);
      if (i % 12 === 0) {
        expect(v.pos.every(Number.isFinite) && v.vel.every(Number.isFinite) && v.rot.every(Number.isFinite)).toBe(true);
        pista.consultar(v.pos[0], v.pos[2], v.ruedas[0].contacto.s, c);
        peor = Math.max(peor, c.muro);
        bajo = Math.min(bajo, v.pos[1] - c.altura);
        if (v.m[4] < 0.4) volcado++;
      }
      // Cada 40 s vuelve a la pista, como haría el jugador atascado contra un muro.
      if (i % 4800 === 4799) {
        const s = azar() * pista.longitud;
        v.colocar(pista.valor(pista.x, s), pista.valor(pista.z, s), pista.valor(pista.tx, s), pista.valor(pista.tz, s), pista, s);
      }
    }
    console.log(`Aleatorio: centro a ${(-peor).toFixed(2)} m del muro como mínimo, altura mínima ${bajo.toFixed(2)} m, volcado ${volcado}`);
    expect(peor).toBeLessThan(0);
    expect(bajo).toBeGreaterThan(0.15);
    expect(volcado).toBe(0);
  });

  it('no atraviesa un muro a 260 km/h de frente', () => {
    const v = enPista(100);
    const k = 72;
    v.vel[0] = pista.valor(pista.tz, 100) * k;
    v.vel[2] = -pista.valor(pista.tx, 100) * k;
    const m = crearMandos();
    const c = crearContacto();
    let golpe = 0;
    for (let i = 0; i < 240; i++) {
      v.avanzar(DT, m, AYUDAS_COMPLETAS, pista);
      golpe = Math.max(golpe, v.golpe);
      pista.consultar(v.pos[0], v.pos[2], v.ruedas[0].contacto.s, c);
      expect(c.muro).toBeLessThan(0);
    }
    expect(golpe).toBeGreaterThan(40);
  });
});

describe('Cronómetro', () => {
  const L = 1000;
  const nuevo = () => new Cronometro(L, [0.3, 0.7]);
  const recorrer = (c: Cronometro, desde: number, metros: number, v: number, fuera = false) => {
    const pasos = Math.round(Math.abs(metros) / (v * DT));
    const eventos: string[] = [];
    for (let i = 1; i <= pasos; i++) {
      const s = (((desde + (metros * i) / pasos) % L) + L) % L;
      const e = c.avanzar(DT, s, fuera);
      if (e !== 'nada') eventos.push(e);
    }
    return eventos;
  };

  it('mide con precisión de milésimas y separa los sectores', () => {
    const c = nuevo();
    c.avanzar(DT, 990, false);
    // 37,3 m/s: el cruce nunca cae justo en un paso.
    const eventos = recorrer(c, 990, 1020, 37.3);
    expect(eventos).toEqual(['sector', 'sector', 'vuelta']);
    expect(c.ultima!.tiempo).toBeCloseTo(1000 / 37.3, 2);
    expect(c.ultima!.sectores[0]).toBeCloseTo(300 / 37.3, 2);
    expect(c.ultima!.sectores.reduce((a, b) => a + b)).toBeCloseTo(c.ultima!.tiempo, 9);
  });

  it('cruzar la meta en sentido contrario no cuenta y retroceder no repite sectores', () => {
    const c = nuevo();
    c.avanzar(DT, 990, false);
    recorrer(c, 990, 60, 40);
    expect(recorrer(c, 50, -200, 40)).toEqual([]);
    expect(c.sentidoContrario).toBe(true);
    expect(recorrer(c, 850, 200, 40)).toEqual([]);
    expect(c.vueltas).toBe(0);
    expect(recorrer(c, 50, 300, 40)).toEqual(['sector']);
    recorrer(c, 350, -100, 40);
    expect(recorrer(c, 250, 100, 40)).toEqual([]);
    expect(recorrer(c, 350, 660, 40)).toEqual(['sector', 'vuelta']);
    expect(c.vueltas).toBe(1);
  });

  it('una salida de pista anula la vuelta y no mejora el récord; la siguiente vuelve a valer', () => {
    const c = nuevo();
    c.avanzar(DT, 990, false);
    recorrer(c, 990, 500, 40);
    expect(recorrer(c, 490, 5, 40, true)).toEqual(['anulada']);
    recorrer(c, 495, 510, 40);
    expect(c.ultima!.valida).toBe(false);
    expect(c.mejor).toBeUndefined();
    recorrer(c, 5, 1000, 30);
    expect(c.mejor!.valida).toBe(true);
  });

  it('formatea con coma y milésimas', () => {
    expect(formatearTiempo(83.4567)).toBe('1:23,457');
    expect(formatearTiempo(59.9996)).toBe('1:00,000');
  });
});

describe('Datos', () => {
  it('rechaza campos faltantes, desconocidos o fuera de rango', () => {
    expect(() => validarAuto({ ...datosAuto, masa: -1 })).toThrow('auto.masa');
    expect(() => validarAuto({ ...datosAuto, extra: 1 })).toThrow('extra');
    expect(() => validarAuto({ ...datosAuto, motor: undefined })).toThrow('auto.motor');
    expect(() => validarCircuito({ ...datosPeru, puntos: [[0, 0, 0]] })).toThrow('puntos');
  });
});
