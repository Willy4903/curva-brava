import { BackSide, ClampToEdgeWrapping, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearFilter, LinearSRGBColorSpace, Mesh, MeshBasicMaterial, RGBAFormat, SphereGeometry, type Texture } from 'three';
import type { Ambiente } from '../datos/ambientes';

/** La imagen cubre desde 14,4° bajo el horizonte hasta el cenit. */
const INICIO = 0.42;

/** Cúpula que sigue a la cámara. Se dibuja sin tone mapping porque la imagen ya está revelada. */
export function crearCupula(panorama: Texture): Mesh {
  const g = new SphereGeometry(1500, 64, 32);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const W = 65;
  for (let i = 0; i < pos.count; i++) {
    // Se recorre el azimut por columna, para que la costura no invierta la textura.
    const columna = i % W;
    const u = columna / 64;
    const a = (u - 0.5) * Math.PI * 2;
    const y = pos.getY(i) / 1500;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    pos.setXYZ(i, Math.cos(a) * r * 1500, y * 1500, Math.sin(a) * r * 1500);
    uv.setXY(i, u, Math.max(0.002, (Math.asin(y) / Math.PI + 0.5 - INICIO) / (1 - INICIO)));
  }
  const m = new Mesh(g, new MeshBasicMaterial({ map: panorama, side: BackSide, depthWrite: false, fog: false, toneMapped: false }));
  // El orden de recorrido invierte las caras en algunas columnas: se dibujan ambas.
  m.material.side = 2;
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

/** Mapa HDR para reflejos, a partir del panorama: devuelve al sol y a las nubes el brillo que la imagen no guarda. */
export function crearEntorno(panorama: Texture, ambiente: Ambiente): DataTexture {
  const [sx, sy, sz] = ambiente.sol;
  const norma = Math.hypot(sx, sy, sz);
  const suelo = `#${ambiente.horizonte.toString(16).padStart(6, '0')}`;
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = suelo;
  g.fillRect(0, 0, w, h);
  g.drawImage(panorama.image as CanvasImageSource, 0, 0, w, Math.round(h * (1 - INICIO)));
  const p = g.getImageData(0, 0, w, h).data;
  const d = new Uint16Array(w * h * 4);
  const uno = DataUtils.toHalfFloat(1);
  for (let j = 0; j < h; j++) {
    const e = (0.5 - (j + 0.5) / h) * Math.PI;
    for (let i = 0; i < w; i++) {
      const a = ((i + 0.5) / w - 0.5) * Math.PI * 2;
      const o = (j * w + i) * 4;
      const k = ((h - 1 - j) * w + i) * 4;
      const sol = (Math.cos(a) * Math.cos(e) * sx + Math.sin(e) * sy + Math.sin(a) * Math.cos(e) * sz) / norma;
      const brillo = Math.max(0, sol) ** 900 * ambiente.brilloAstro + Math.max(0, sol) ** 40 * Math.min(0.9, ambiente.brilloAstro * 0.05);
      for (let q = 0; q < 3; q++) {
        const v = (p[o + q] / 255) ** 2.2;
        d[k + q] = DataUtils.toHalfFloat(v * (1 + 1.6 * v ** 3) + brillo * [1, 0.92, 0.78][q]);
      }
      d[k + 3] = uno;
    }
  }
  const t = new DataTexture(d, w, h, RGBAFormat, HalfFloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.colorSpace = LinearSRGBColorSpace;
  t.wrapT = ClampToEdgeWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
