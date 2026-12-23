import { type BufferGeometry, type InstancedMesh, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { crearPunto } from '../../src/circuito/trazado';
import { crearGeometrias, DETALLE_JUGADOR, DETALLE_RIVAL, triangulosAuto } from '../../src/render/auto-prueba';
import { triangulos } from '../../src/render/geometria';
import { alturaTerreno, crearTrazadoPrueba, PistaPrueba } from '../../src/render/pista-prueba';
import { texturaAsfalto, texturaCesped, texturaCielo } from '../../src/render/texturas';

function sinInvalidos(g: BufferGeometry): boolean {
  return ['position', 'normal'].every((n) => (g.getAttribute(n).array as Float32Array).every(Number.isFinite));
}

describe('Autos de prueba', () => {
  const jugador = crearGeometrias(DETALLE_JUGADOR);
  const rival = crearGeometrias(DETALLE_RIVAL);

  it('usa casi todo el presupuesto de triángulos sin excederlo', () => {
    expect(triangulosAuto(jugador)).toBeLessThanOrEqual(50_000);
    expect(triangulosAuto(jugador)).toBeGreaterThan(46_000);
    expect(triangulosAuto(rival)).toBeLessThanOrEqual(15_000);
    expect(triangulosAuto(rival)).toBeGreaterThan(13_500);
    expect(triangulos(jugador.sombra)).toBeLessThan(1_500);
  });

  it('la banda de rodadura mira hacia afuera', () => {
    const pos = jugador.rueda.getAttribute('position');
    const nor = jugador.rueda.getAttribute('normal');
    const ind = jugador.rueda.index!;
    let revisados = 0;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < ind.count; i += 3) {
      a.fromBufferAttribute(pos, ind.getX(i));
      if (Math.hypot(a.y, a.z) < 0.325) continue;
      b.fromBufferAttribute(pos, ind.getX(i + 1)).sub(a);
      c.fromBufferAttribute(pos, ind.getX(i + 2)).sub(a);
      const cara = b.cross(c);
      if (cara.length() < 1e-9) continue;
      revisados++;
      expect(cara.y * a.y + cara.z * a.z).toBeGreaterThan(0);
      expect(nor.getY(ind.getX(i)) * a.y + nor.getZ(ind.getX(i)) * a.z).toBeGreaterThan(0);
    }
    expect(revisados).toBeGreaterThan(200);
  });

  it('genera geometría válida, con medidas de auto y normales hacia afuera', () => {
    for (const g of Object.values(jugador) as BufferGeometry[]) expect(sinInvalidos(g)).toBe(true);
    const c = jugador.carroceria;
    c.computeBoundingBox();
    const t = c.boundingBox!.getSize(new Vector3());
    expect(t.z).toBeCloseTo(4.4, 1);
    expect(t.x).toBeGreaterThan(1.7);
    expect(t.x).toBeLessThan(2);
    const pos = c.getAttribute('position');
    const nor = c.getAttribute('normal');
    let afuera = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) * nor.getX(i) + (pos.getY(i) - 0.5) * nor.getY(i) > 0) afuera++;
    expect(afuera / pos.count).toBeGreaterThan(0.9);
  });
});

describe('Pista de prueba', () => {
  const trazado = crearTrazadoPrueba();
  const pista = new PistaPrueba(trazado, texturaAsfalto(), texturaCesped());

  it('la superficie mira hacia arriba y queda sobre el terreno', () => {
    const asfalto = pista.grupo.children[0] as Mesh;
    const normales = asfalto.geometry.getAttribute('normal');
    for (let i = 0; i < normales.count; i++) expect(normales.getY(i)).toBeGreaterThan(0.9);
    const p = trazado.leer(100, crearPunto());
    expect(p.y).toBeCloseTo(alturaTerreno(p.x, p.z), 1);
  });

  it('el multiplicador de vegetación es proporcional y ningún árbol invade la pista', () => {
    const arboles = pista.grupo.children.filter((o): o is InstancedMesh => 'isInstancedMesh' in o);
    const total = () => arboles.reduce((n, a) => n + (a.visible ? a.count : 0), 0);
    const base = total();
    pista.vegetacion(3);
    expect(total() / base).toBeCloseTo(3, 1);
    pista.vegetacion(0);
    expect(total()).toBe(0);
    pista.vegetacion(1);
    const p = crearPunto();
    let minimo = Infinity;
    for (const malla of arboles) {
      for (let i = 0; i < malla.instanceMatrix.count; i++) {
        const x = malla.instanceMatrix.array[i * 16 + 12];
        const z = malla.instanceMatrix.array[i * 16 + 14];
        for (let s = 0; s < trazado.longitud; s += 10) {
          trazado.leer(s, p);
          minimo = Math.min(minimo, Math.hypot(p.x - x, p.z - z));
        }
      }
    }
    expect(minimo).toBeGreaterThan(12);
  });

  it('el cielo HDR supera 1 en el sol y no tiene valores inválidos', () => {
    const datos = texturaCielo().image.data as unknown as Uint16Array;
    // En media precisión, infinitos, NaN y negativos quedan en 0x7c00 o más.
    const maximo = datos.reduce((a, b) => Math.max(a, b), 0);
    expect(maximo).toBeLessThan(0x7c00);
    // 0x4c00 equivale a 16 en media precisión.
    expect(maximo).toBeGreaterThan(0x4c00);
  });
});
