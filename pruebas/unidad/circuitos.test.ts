import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crearFarolas } from '../../src/circuito/farolas';
import { Pista } from '../../src/circuito/pista';
import { AMBIENTES, type IdPista } from '../../src/datos/ambientes';
import { CIRCUITOS } from '../../src/datos/circuitos';

describe.each(CIRCUITOS.map((c) => [c.id, c] as const))('%s', (id, datos) => {
  const p = new Pista(datos);

  it('trazado: longitud, pendiente, radio mínimo, separación y recta de recarga', () => {
    const { n, x, z } = p;
    let separacion = Infinity;
    for (let i = 0; i < n; i += 4) for (let j = i + 4; j < n; j += 4) {
      const arco = Math.min(j - i, n - (j - i)) * p.ds;
      if (arco > 140) separacion = Math.min(separacion, Math.hypot(x[i] - x[j], z[i] - z[j]));
    }
    const radio = 1 / Math.max(...p.curvatura.map(Math.abs));
    let recta = Infinity;
    for (let s = -90; s < datos.recarga.hasta - 40; s += 4) recta = Math.min(recta, 1 / Math.max(1e-6, Math.abs(p.valor(p.curvatura, s))));
    console.log(`${id}: ${p.longitud.toFixed(0)} m, radio ${radio.toFixed(1)} m, separación ${separacion.toFixed(0)} m, pendiente ${(Math.max(...p.pendiente.map(Math.abs)) * 100).toFixed(1)} %, recta ${recta.toFixed(0)} m`);
    expect(p.longitud).toBeGreaterThan(2250);
    expect(p.longitud).toBeLessThan(3300);
    expect(radio).toBeGreaterThan(13);
    expect(separacion).toBeGreaterThan(45);
    expect(Math.max(...p.pendiente.map(Math.abs))).toBeLessThan(0.135);
    // La parrilla y el carril de recarga quedan en un tramo casi recto.
    expect(recta).toBeGreaterThan(75);
  });

  it('terreno: queda bajo la pista en todo el corredor y sus archivos caben en el presupuesto', () => {
    const carpeta = `public/mundo/${id}`;
    const b = readFileSync(`${carpeta}/terreno.bin`);
    const datosT = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    const [m, lado, cx, cz, minimo, maximo] = new Float32Array(datosT, 0, 6);
    const crudas = new Uint16Array(datosT, 24, m * m);
    let peor = -Infinity;
    for (let s = 0; s < p.longitud; s += 5) for (const l of [-p.medio, 0, p.medio]) {
      const px = p.valor(p.x, s) + p.valor(p.tz, s) * l;
      const pz = p.valor(p.z, s) - p.valor(p.tx, s) * l;
      const u = ((px - cx) / lado + 0.5) * (m - 1);
      const v = ((pz - cz) / lado + 0.5) * (m - 1);
      const [i, j, a, c] = [Math.floor(u), Math.floor(v), u % 1, v % 1];
      const h = (q: number, r: number) => minimo + (crudas[r * m + q] / 65535) * (maximo - minimo);
      peor = Math.max(peor, (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - c) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * c - p.altura(s, l));
    }
    expect(peor).toBeLessThan(-0.05);
    const archivos = ['panorama', 'terreno', 'luz', 'berma', 'berma-n', 'muro', 'muro-n', 'mata', ...(id === 'peru' ? [] : ['plantas'])].map((a) => `${carpeta}/${a}.webp`);
    for (const a of archivos) expect(existsSync(a), a).toBe(true);
    const mb = archivos.reduce((t, a) => t + statSync(a).size, b.length) / 1048576;
    console.log(`${id}: ${mb.toFixed(2)} MB`);
    expect(mb).toBeLessThan(3);
  });

  it('farolas: solo de noche y siempre fuera de la pista', () => {
    const { noche } = AMBIENTES[id as IdPista];
    const f = crearFarolas(p, noche);
    expect(f.length > 0).toBe(noche > 0);
    for (const q of f) expect(Math.abs(q.lateral)).toBeGreaterThan(p.medio + 1);
  });
});
