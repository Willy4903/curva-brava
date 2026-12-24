import { describe, expect, it } from 'vitest';
import { recargarCombustible, TIEMPO_LLENADO } from '../../src/carrera/combustible';
import { chocarAutos } from '../../src/fisica/choques';
import { DT_FISICA } from '../../src/fisica/paso-fijo';
import { interpretarPartida, partidaNueva } from '../../src/guardado';
import { nuevaSesion } from './carrera';

describe('Combustible', () => {
  it('un tanque no alcanza para las cinco vueltas a ritmo de carrera, pero sí para dos', () => {
    const s = nuevaSesion();
    s.preparar('carrera', 'pro', 1, 1);
    s.jugador.automatico = true;
    const v = s.jugador.vehiculo;
    while (s.cronometro.vueltas < 2 && s.tiempo < 400) s.paso();
    const porVuelta = (1 - v.combustible) / 2;
    console.log(`Consumo: ${(porVuelta * 100).toFixed(1)} % por vuelta`);
    expect(porVuelta).toBeGreaterThan(0.24);
    expect(porVuelta).toBeLessThan(0.33);
  });

  it('sin combustible el auto conserva empuje para llegar despacio a la recarga', () => {
    const s = nuevaSesion();
    s.preparar('carrera', 'pro', 1, 1);
    const j = s.jugador;
    j.automatico = false;
    s.colocar(j, 400, 0);
    j.vehiculo.combustible = 0;
    j.mandos.acelerador = 1;
    for (let i = 0; i < 20 * 120; i++) s.paso();
    expect(j.vehiculo.velocidad * 3.6).toBeGreaterThan(20);
    expect(j.vehiculo.velocidad * 3.6).toBeLessThan(60);
  });

  it('solo recarga detenido dentro del carril, y el lleno tarda lo previsto', () => {
    const s = nuevaSesion();
    s.preparar('carrera', 'pro', 1, 1);
    const j = s.jugador;
    const v = j.vehiculo;
    j.automatico = false;
    const centro = (s.circuito.recarga.desde + s.circuito.recarga.hasta) / 2;
    v.combustible = 0;
    s.colocar(j, centro, 0);
    j.mandos.frenoMano = true;
    for (let i = 0; i < 240; i++) s.paso();
    expect(v.combustible).toBe(0);
    s.colocar(j, centro, s.pista.lateralRecarga(0.5));
    let t = 0;
    while (v.combustible < 1 && t < 20) {
      s.paso();
      t += DT_FISICA;
    }
    expect(t).toBeGreaterThan(TIEMPO_LLENADO - 0.5);
    expect(t).toBeLessThan(TIEMPO_LLENADO + 1.5);
    v.vel[0] = 9;
    expect(recargarCombustible(v, false, DT_FISICA)).toBe(false);
  });

  it('el carril limita la velocidad sin que el jugador haga nada', () => {
    const s = nuevaSesion();
    s.preparar('carrera', 'pro', 1, 1);
    const j = s.jugador;
    j.automatico = false;
    s.colocar(j, s.circuito.recarga.desde + 46, s.pista.lateralRecarga(0.5));
    j.mandos.acelerador = 1;
    let maxima = 0;
    while (j.vehiculo.ruedas[0].contacto.s < s.circuito.recarga.hasta - 50 && s.tiempo < 30) {
      j.mandos.acelerador = 1;
      j.mandos.freno = 0;
      s.paso();
      maxima = Math.max(maxima, j.vehiculo.velocidad * 3.6);
    }
    expect(maxima).toBeGreaterThan(45);
    expect(maxima).toBeLessThan(64);
  });
});

describe('Choques entre autos', () => {
  it('un alcance conserva el impulso, los separa y no gana energía', () => {
    const s = nuevaSesion();
    s.preparar('carrera', 'pro', 1);
    const [a, b] = [s.autos[1].vehiculo, s.autos[2].vehiculo];
    s.colocar(s.autos[1], 150, 0);
    s.colocar(s.autos[2], 154, 0);
    const [tx, tz] = [a.m[6], a.m[8]];
    a.vel.set([tx * 30, 0, tz * 30]);
    b.vel.set([tx * 20, 0, tz * 20]);
    const golpe = chocarAutos(a, b);
    expect(golpe).toBeCloseTo(10, 0);
    expect(a.vel[0] + b.vel[0]).toBeCloseTo(tx * 50, 6);
    expect(a.vel[2] + b.vel[2]).toBeCloseTo(tz * 50, 6);
    const energia = [a, b].reduce((e, v) => e + v.vel[0] ** 2 + v.vel[2] ** 2, 0);
    expect(energia).toBeLessThan(30 * 30 + 20 * 20);
    expect(b.vel[0] * tx + b.vel[2] * tz).toBeGreaterThan(a.vel[0] * tx + a.vel[2] * tz);
    expect(chocarAutos(a, b)).toBe(0);
  });

  it('lado a lado sin tocarse no hay choque', () => {
    const s = nuevaSesion();
    s.preparar('carrera', 'pro', 1);
    s.colocar(s.autos[1], 150, 1.2);
    s.colocar(s.autos[2], 150, -1.2);
    expect(chocarAutos(s.autos[1].vehiculo, s.autos[2].vehiculo)).toBe(0);
  });
});

describe('Reglas de carrera', () => {
  it('el jugador larga último y la misma semilla repite la misma carrera', () => {
    const correr = (semilla: number) => {
      const s = nuevaSesion();
      s.preparar('carrera', 'pro', semilla);
      expect(s.jugador.puesto).toBe(10);
      s.jugador.automatico = true;
      for (let i = 0; i < 40 * 120; i++) s.paso();
      return s.autos.map((a) => a.vehiculo.pos[0]);
    };
    const una = correr(11);
    expect(correr(11)).toEqual(una);
    expect(correr(12)).not.toEqual(una);
  });

  it('todos los autos son iguales: la dificultad no regala potencia, agarre ni tanque', () => {
    for (const d of ['novato', 'leyenda'] as const) {
      const s = nuevaSesion();
      s.preparar('carrera', d, 5);
      for (const a of s.autos) {
        expect(a.vehiculo.datos).toBe(s.jugador.vehiculo.datos);
        expect(a.vehiculo.densidad).toBe(s.jugador.vehiculo.densidad);
      }
    }
  });

  it('la partida guarda dificultad y mejores puestos, y descarta los imposibles', () => {
    const p = interpretarPartida(JSON.stringify({ ...partidaNueva(), dificultad: 'leyenda', carreras: { 'peru-pro': { puesto: 3, tiempo: 550 }, x: { puesto: 14, tiempo: 550 }, y: null } }));
    expect(p.dificultad).toBe('leyenda');
    expect(p.carreras).toEqual({ 'peru-pro': { puesto: 3, tiempo: 550 } });
    // Una partida de la versión anterior, sin estos campos, sigue siendo válida.
    const { dificultad, carreras, ...anterior } = partidaNueva();
    expect([dificultad, carreras]).toEqual(['novato', {}]);
    expect(interpretarPartida(JSON.stringify({ ...anterior, color: 3 }))).toEqual({ ...partidaNueva(), color: 3 });
  });
});
