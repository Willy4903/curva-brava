import { expect } from 'vitest';
import { formatearTiempo } from '../../src/carrera/cronometro';
import { type AutoEnPista, Sesion } from '../../src/carrera/sesion';
import { autoPorId } from '../../src/datos/autos';
import { CIRCUITOS } from '../../src/datos/circuitos';
import type { Dificultad } from '../../src/ia/rival';

export const nuevaSesion = (pista = 'peru', auto = 'deportivo') => new Sesion(autoPorId(auto), CIRCUITOS.find((c) => c.id === pista)!);

export interface Resumen {
  lider: number;
  ultimo: number;
  mejorVuelta: number;
  orden: string;
}

/** Corre una carrera entera con diez conductores automáticos y comprueba las reglas que valen en toda dificultad. */
export function carreraCompleta(dificultad: Dificultad, semilla: number, pista = 'peru', auto = 'deportivo'): Resumen {
  const s = nuevaSesion(pista, auto);
  s.preparar('carrera', dificultad, semilla);
  s.jugador.automatico = true;
  const recarga = s.autos.map(() => 0);
  const minimo = s.autos.map(() => 1);
  let reubicados = 0;
  let fuertes = 0;
  let cambios = 0;
  let previo = '';
  const original = s.reubicar.bind(s);
  s.reubicar = (a?: AutoEnPista) => {
    reubicados++;
    original(a);
  };
  while (s.autos.some((a) => a.final < 0) && s.tiempo < 900) {
    s.paso();
    for (const a of s.autos) {
      if (a.recargando) recarga[a.indice] += 1 / 120;
      if (a.final < 0) minimo[a.indice] = Math.min(minimo[a.indice], a.vehiculo.combustible);
      if (a.vehiculo.golpe > 5) fuertes++;
    }
    const orden = s.orden.map((a) => a.indice).join();
    if (orden !== previo && s.tiempo > 12) cambios++;
    previo = orden;
  }
  const lider = s.orden[0].final;
  const ultimo = s.orden[9].final;
  const mejorVuelta = Math.min(...s.autos.map((a) => a.cronometro.mejor?.tiempo ?? Infinity));
  console.log(`${pista}, ${auto}, ${dificultad}: líder ${formatearTiempo(lider)}, último +${(ultimo - lider).toFixed(1)} s, mejor vuelta ${formatearTiempo(mejorVuelta)}, ${cambios} cambios de puesto, ${fuertes} golpes fuertes, reubicados ${reubicados}, recarga ${Math.min(...recarga).toFixed(1)} a ${Math.max(...recarga).toFixed(1)} s, mínimo ${(Math.min(...minimo) * 100).toFixed(0)} %`);
  for (const a of s.autos) {
    expect(a.final, `${a.nombre} termina`).toBeGreaterThan(0);
    expect(a.cronometro.vueltas).toBeGreaterThanOrEqual(5);
    // La recarga es parte de la carrera: nadie llega con un solo tanque y nadie se queda seco.
    expect(recarga[a.indice], `${a.nombre} recarga`).toBeGreaterThan(1);
    expect(minimo[a.indice], `${a.nombre} no se queda seco`).toBeGreaterThan(0);
  }
  expect(s.orden.map((a) => a.final)).toEqual(s.orden.map((a) => a.final).sort((x, y) => x - y));
  expect(reubicados).toBeLessThanOrEqual(2);
  expect(fuertes).toBeLessThan(15);
  expect(cambios).toBeGreaterThan(3);
  return { lider, ultimo, mejorVuelta, orden: previo };
}
