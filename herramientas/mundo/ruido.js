// Ruido repetible con semilla y utilidades de imagen.
export const azar = (n) => () => ((n = (Math.imul(n ^ (n >>> 15), 2246822519) + 0x6d2b79f5) | 0), ((n ^ (n >>> 13)) >>> 0) / 4294967296);
export const escalon = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function ruido(semilla, P) {
  const r = azar(semilla), t = Float32Array.from({ length: P * P }, r), L = (i, j) => t[(((j % P) + P) % P) * P + (((i % P) + P) % P)], S = (f) => f * f * f * (f * (f * 6 - 15) + 10);
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = S(x - i), b = S(y - j), p = L(i, j), q = L(i, j + 1); return p + (L(i + 1, j) - p) * a + (q + (L(i + 1, j + 1) - q) * a - p - (L(i + 1, j) - p) * a) * b; };
}
/** Suma de octavas con periodo entero: u y v en [0, 1) repiten sin costura. */
export function octavas(semilla, P, n = 6, caida = 0.5) { const N = Array.from({ length: n }, (_, k) => ruido(semilla + k * 13, P << k)); let total = 0; for (let k = 0, a = 1; k < n; k++, a *= caida) total += a; return (u, v) => { let a = 1, t = 0; for (let k = 0; k < n; k++) { t += a * N[k](u * (P << k), v * (P << k)); a *= caida; } return t / total; }; }
/** Celdas de Worley periódicas: distancia a los dos puntos más cercanos e identificador. */
export function celdas(semilla, PX, PY, desorden = 1) { const r = azar(semilla), p = Array.from({ length: PX * PY }, () => [0.5 + (r() - 0.5) * desorden, 0.5 + (r() - 0.5) * desorden, r()]); return (u, v) => { const x = u * PX, y = v * PY, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const c = p[((((j + dj) % PY) + PY) % PY) * PX + ((((i + di) % PX) + PX) % PX)], d = Math.hypot(i + di + c[0] - x, j + dj + c[1] - y); if (d < a) { b = a; a = d; id = c[2]; } else if (d < b) b = d; } return [a, b, id]; }; }
export function imagen(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = fn(x, y), k = (y * w + x) * 4; d.data[k] = p[0]; d.data[k + 1] = p[1]; d.data[k + 2] = p[2]; d.data[k + 3] = p[3] ?? 255; } g.putImageData(d, 0, 0); return c; }
/** Mapa de normales a partir de alturas periódicas. */
export function normales(H, w, h, fuerza) { const L = (x, y) => H[((y + h) % h) * w + ((x + w) % w)]; return imagen(w, h, (x, y) => { const dx = (L(x - 1, y) - L(x + 1, y)) * fuerza, dy = (L(x, y + 1) - L(x, y - 1)) * fuerza, l = 127.5 / Math.hypot(dx, dy, 1); return [127.5 + dx * l, 127.5 + dy * l, 127.5 + l]; }); }
export const webp = (c, q = 0.86) => c.toDataURL('image/webp', q);
