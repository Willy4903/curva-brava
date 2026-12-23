import { BufferAttribute, BufferGeometry, Color } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Superficie paramétrica de nu x nv celdas. Con `cerrada`, v da la vuelta y comparte vértices. */
export function superficie(
  nu: number,
  nv: number,
  cerrada: boolean,
  punto: (u: number, v: number, salida: [number, number, number]) => void,
): BufferGeometry {
  const columnas = cerrada ? nv : nv + 1;
  const posicion = new Float32Array((nu + 1) * columnas * 3);
  const uv = new Float32Array((nu + 1) * columnas * 2);
  const indices: number[] = [];
  const p: [number, number, number] = [0, 0, 0];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j < columnas; j++) {
      punto(i / nu, j / nv, p);
      const k = i * columnas + j;
      posicion.set(p, k * 3);
      uv[k * 2] = p[2];
      uv[k * 2 + 1] = p[0] + p[1];
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const j2 = cerrada ? (j + 1) % nv : j + 1;
      const a = i * columnas + j;
      const b = i * columnas + j2;
      const c = (i + 1) * columnas + j;
      const d = (i + 1) * columnas + j2;
      indices.push(a, b, c, b, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(posicion, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function colorear(g: BufferGeometry, color: number): BufferGeometry {
  const c = new Color(color);
  const n = g.getAttribute('position').count;
  const datos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(datos, i * 3);
  g.setAttribute('color', new BufferAttribute(datos, 3));
  return g;
}

export function unir(partes: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(partes);
  for (const parte of partes) parte.dispose();
  return g;
}

export function triangulos(g: BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}
