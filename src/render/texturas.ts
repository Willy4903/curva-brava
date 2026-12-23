import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { crearAleatorio } from '../nucleo/aleatorio';

/** Dirección hacia el sol, normalizada. */
export const SOL: readonly [number, number, number] = [0.48, 0.62, 0.62];

/** Ruido de valor que se repite sin costura cada `periodo` celdas. */
function crearRuido(semilla: number, periodo: number): (x: number, y: number) => number {
  const azar = crearAleatorio(semilla);
  const tabla = Float32Array.from({ length: periodo * periodo }, () => azar());
  const leer = (i: number, j: number) => tabla[(((j % periodo) + periodo) % periodo) * periodo + (((i % periodo) + periodo) % periodo)];
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = leer(i, j) + (leer(i + 1, j) - leer(i, j)) * sx;
    const b = leer(i, j + 1) + (leer(i + 1, j + 1) - leer(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

function texturaColor(datos: Uint8Array, ancho: number, alto: number): DataTexture {
  const t = new DataTexture(datos, ancho, alto, RGBAFormat);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Asfalto a lo ancho de la pista (u) con líneas blancas y zona más oscura de trazada. */
export function texturaAsfalto(): DataTexture {
  const n = 512;
  const datos = new Uint8Array(n * n * 4);
  const azar = crearAleatorio(11);
  const manchas = crearRuido(12, 8);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n;
      let v = 74 + (azar() - 0.5) * 34 + (manchas((x / n) * 8, (y / n) * 8) - 0.5) * 16;
      v -= 14 * (Math.exp(-(((u - 0.38) / 0.07) ** 2)) + Math.exp(-(((u - 0.62) / 0.07) ** 2)));
      const linea = (u > 0.02 && u < 0.034) || (u > 0.966 && u < 0.98);
      if (linea) v = 205 + (azar() - 0.5) * 30;
      const k = (y * n + x) * 4;
      datos[k] = v;
      datos[k + 1] = v;
      datos[k + 2] = v + 3;
      datos[k + 3] = 255;
    }
  }
  return texturaColor(datos, n, n);
}

export function texturaCesped(): DataTexture {
  const n = 256;
  const datos = new Uint8Array(n * n * 4);
  const azar = crearAleatorio(21);
  const manchas = crearRuido(22, 8);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const m = manchas(x / 32, y / 32);
      const f = 0.72 + 0.35 * m + (azar() - 0.5) * 0.4;
      const k = (y * n + x) * 4;
      datos[k] = 92 * f + 14 * m;
      datos[k + 1] = 112 * f;
      datos[k + 2] = 56 * f;
      datos[k + 3] = 255;
    }
  }
  return texturaColor(datos, n, n);
}

/** Normales aleatorias pequeñas: imitan las microescamas metálicas de la pintura. */
export function texturaEscamas(): DataTexture {
  const n = 256;
  const datos = new Uint8Array(n * n * 4);
  const azar = crearAleatorio(31);
  for (let k = 0; k < datos.length; k += 4) {
    datos[k] = 128 + (azar() - 0.5) * 150;
    datos[k + 1] = 128 + (azar() - 0.5) * 150;
    datos[k + 2] = 235;
    datos[k + 3] = 255;
  }
  const t = texturaColor(datos, n, n);
  t.colorSpace = LinearSRGBColorSpace;
  t.repeat.set(3, 3);
  return t;
}

/** Mancha oscura bajo el auto, para que no parezca flotar. */
export function texturaContacto(): DataTexture {
  const n = 64;
  const datos = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = Math.abs((x + 0.5) / n - 0.5) * 2;
      const dy = Math.abs((y + 0.5) / n - 0.5) * 2;
      const d = (dx ** 4 + dy ** 4) ** 0.25;
      const a = Math.min(1, Math.max(0, (1 - d) / 0.42));
      datos[(y * n + x) * 4 + 3] = 225 * a * a * (3 - 2 * a);
    }
  }
  return texturaColor(datos, n, n);
}

/** Cielo HDR generado por código. Sirve de fondo y de mapa de reflejos. */
export function texturaCielo(): DataTexture {
  const w = 1024;
  const h = 512;
  const datos = new Uint16Array(w * h * 4);
  const uno = DataUtils.toHalfFloat(1);
  const nubes = crearRuido(41, 64);
  for (let j = 0; j < h; j++) {
    // La fila 0 es el nadir: DataTexture guarda de abajo hacia arriba.
    const elevacion = ((j + 0.5) / h - 0.5) * Math.PI;
    const sy = Math.sin(elevacion);
    const cy = Math.cos(elevacion);
    for (let i = 0; i < w; i++) {
      const a = ((i + 0.5) / w - 0.5) * Math.PI * 2;
      const dx = Math.cos(a) * cy;
      const dz = Math.sin(a) * cy;
      const alSol = dx * SOL[0] + sy * SOL[1] + dz * SOL[2];
      let r: number;
      let g: number;
      let b: number;
      if (sy >= 0) {
        const t = Math.pow(1 - sy, 3.2);
        r = 0.16 + 0.62 * t;
        g = 0.34 + 0.5 * t;
        b = 0.78 + 0.2 * t;
        const escala = 2.2 / (sy + 0.16);
        const nx = dx * escala + 32;
        const nz = dz * escala + 32;
        const densidad = nubes(nx, nz) * 0.55 + nubes(nx * 2, nz * 2) * 0.28 + nubes(nx * 4, nz * 4) * 0.17;
        const nube = Math.min(1, Math.max(0, (densidad - 0.52) * 4)) * Math.min(1, sy * 6);
        r += (1.35 - r) * nube;
        g += (1.35 - g) * nube;
        b += (1.4 - b) * nube;
        const halo = Math.max(0, alSol) ** 60 * 1.6 + Math.max(0, alSol) ** 900 * 60;
        r += halo;
        g += halo * 0.93;
        b += halo * 0.8;
      } else {
        const t = Math.min(1, -sy * 5);
        r = 0.62 - 0.5 * t;
        g = 0.66 - 0.53 * t;
        b = 0.68 - 0.59 * t;
      }
      const k = (j * w + i) * 4;
      datos[k] = DataUtils.toHalfFloat(r);
      datos[k + 1] = DataUtils.toHalfFloat(g);
      datos[k + 2] = DataUtils.toHalfFloat(b);
      datos[k + 3] = uno;
    }
  }
  const t = new DataTexture(datos, w, h, RGBAFormat, HalfFloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.colorSpace = LinearSRGBColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
