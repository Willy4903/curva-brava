import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Sesion } from '../../src/carrera/sesion';
import datosAuto from '../../src/datos/deportivo.json';
import { validarAuto, validarCircuito } from '../../src/datos/esquemas';
import datosPeru from '../../src/datos/peru.json';

const nueva = () => new Sesion(validarAuto(datosAuto), validarCircuito(datosPeru));

describe('Sesión', () => {
  it('retiene el auto durante la cuenta regresiva, aunque se acelere', () => {
    const s = nueva();
    s.jugador.automatico = false;
    s.cuenta = 1;
    s.jugador.mandos.acelerador = 1;
    const [x, , z] = s.jugador.vehiculo.pos;
    for (let i = 0; i < 118; i++) s.paso();
    expect(Math.hypot(s.jugador.vehiculo.pos[0] - x, s.jugador.vehiculo.pos[2] - z)).toBeLessThan(0.05);
    for (let i = 0; i < 240; i++) s.paso();
    expect(s.jugador.vehiculo.velocidad).toBeGreaterThan(5);
  });

  it('volver a la pista deja el auto derecho sobre el eje y anula la vuelta', () => {
    const s = nueva();
    for (let i = 0; i < 1500; i++) s.paso();
    s.reubicar();
    s.paso();
    expect(s.cronometro.valida).toBe(false);
    expect(Math.abs(s.jugador.vehiculo.ruedas[0].contacto.lateral)).toBeLessThan(1.2);
    expect(s.jugador.vehiculo.m[4]).toBeGreaterThan(0.95);
  });

  it('diez autos con física, choques e IA caben en el presupuesto de 3 ms por cuadro', () => {
    const s = nueva();
    s.preparar('carrera', 'pro', 3);
    for (let i = 0; i < 600; i++) s.paso();
    const inicio = performance.now();
    const cuadros = 600;
    for (let i = 0; i < cuadros * 2; i++) s.paso();
    const ms = (performance.now() - inicio) / cuadros;
    console.log(`Física e IA de 10 autos: ${ms.toFixed(3)} ms por cuadro en este equipo`);
    expect(ms).toBeLessThan(3);
  });
});

describe('Modelo del auto', () => {
  it.each(['deportivo', 'quebracho', 'illapa'])('%s respeta los topes de triángulos y peso', (modelo) => {
    const glb = readFileSync(`public/modelos/${modelo}.glb`);
    expect(glb.length).toBeLessThan(5 * 1024 * 1024);
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as {
      meshes: { name: string; primitives: { indices: number }[] }[];
      accessors: { count: number }[];
    };
    const total = (v: string) =>
      json.meshes.filter((m) => m.name.startsWith(`${v}-`)).reduce((n, m) => n + (json.accessors[m.primitives[0].indices].count / 3) * (/rueda|pinza/.test(m.name) ? 4 : 1), 0);
    console.log(`Triángulos de ${modelo}:`, Object.fromEntries(['alto', 'medio', 'bajo', 'lejos'].map((v) => [v, total(v)])));
    expect(total('alto')).toBeLessThanOrEqual(150_000);
    expect(total('medio')).toBeLessThanOrEqual(50_000);
    expect(total('medio')).toBeGreaterThan(30_000);
    expect(total('bajo')).toBeLessThanOrEqual(15_000);
    expect(total('lejos')).toBeLessThanOrEqual(4_000);
  });
});
