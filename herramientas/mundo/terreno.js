// Terreno de Perú: alturas que nacen de la pista, y color con sol, sombra y oclusión precalculados.
import datos from '/src/datos/peru.json';
import { Pista } from '/src/circuito/pista.ts';
import { sol } from './panorama.js';
import { escalon, imagen, mezcla, octavas, ruido, webp } from './ruido.js';

export const LADO = 1536, CENTRO = [-45, -48];
export default async () => {
  const pista = new Pista(datos), N = 769, paso = LADO / (N - 1), H = new Float32Array(N * N), D = new Float32Array(N * N), n1 = octavas(101, 4, 7, 0.5), n2 = octavas(107, 9, 6, 0.55), muestras = []; for (let i = 0; i < pista.n; i += 5) muestras.push([pista.x[i], pista.z[i], pista.y[i], i]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = CENTRO[0] - LADO / 2 + i * paso, z = CENTRO[1] - LADO / 2 + j * paso; let sw = 0, sh = 0, m = 1e9, k = 0; for (const [a, b, h, q] of muestras) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < m) { m = d; k = q; } const w = 1 / (d + 180) ** 2.1; sw += w; sh += w * h; }
    const s = pista.buscarCerca(x, z, k * pista.ds), ex = pista.valor(pista.x, s), ez = pista.valor(pista.z, s), tx = pista.valor(pista.tx, s), tz = pista.valor(pista.tz, s), lat = (x - ex) * tz - (z - ez) * tx, d = Math.sqrt(m), dl = Math.min(d, Math.hypot(x - ex, z - ez)), muro = pista.valor(lat > 0 ? pista.muroIzq : pista.muroDer, s), u = i / (N - 1), v = j / (N - 1);
    const cres = 1 - Math.abs(n1(u, v) * 2 - 1) * 1.6, lejos = escalon(22, 230, dl), fuera = escalon(0.62, 1, Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2);
    // Hacia el norte sube la montaña y hacia el sur cae al valle.
    let h = sh / sw + lejos * (cres * 34 + (n2(u, v) - 0.5) * 30 - 6) + escalon(10, 60, dl) * (n2(u + 0.3, v) - 0.5) * 9 + fuera * ((0.5 - v) * 150 + cres * 50);
    const corredor = pista.altura(s, Math.max(-muro - 5, Math.min(muro + 5, lat))) - 0.75; h = corredor + (h - corredor) * escalon(muro + 3.5, muro + 26, dl); H[j * N + i] = h; D[j * N + i] = dl - muro;
  }
  const L = (x, y) => { x = Math.max(0, Math.min(N - 1.001, x)); y = Math.max(0, Math.min(N - 1.001, y)); const i = x | 0, j = y | 0, a = x - i, b = y - j, p = H[j * N + i], q = H[(j + 1) * N + i]; return p + (H[j * N + i + 1] - p) * a + (q + (H[(j + 1) * N + i + 1] - q) * a - p - (H[j * N + i + 1] - p) * a) * b; };
  // Luz en la rejilla de alturas: sombra con penumbra y horizonte en ocho direcciones.
  const S = sol(), sombra = new Float32Array(N * N), ao = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = H[j * N + i] + 0.4; let so = 1, t = 2; for (let k = 0; k < 46; k++) { const y = h + S.y * t, g = L(i + (S.x * t) / paso, j + (S.z * t) / paso); so = Math.min(so, 0.5 + (0.5 * (y - g)) / (t * 0.045)); if (so <= 0) break; t *= 1.11; t += 0.6; } sombra[j * N + i] = Math.max(0, Math.min(1, so)); let o = 0; for (let q = 0; q < 8; q++) { const a = q * 0.785; let m = 0; for (const r of [3, 7, 15, 32, 64]) m = Math.max(m, (L(i + (Math.cos(a) * r) / paso, j + (Math.sin(a) * r) / paso) - h) / r); o += 1 - m / Math.hypot(1, m); } ao[j * N + i] = o / 8; }
  const T = 2048, f1 = octavas(201, 24, 6, 0.6), f2 = octavas(207, 7, 6, 0.55), f3 = octavas(211, 60, 4, 0.65), est = ruido(5, 512), bil = (A, x, y) => { const i = Math.min(N - 2, x | 0), j = Math.min(N - 2, y | 0), a = x - i, b = y - j; return (A[j * N + i] * (1 - a) + A[j * N + i + 1] * a) * (1 - b) + (A[(j + 1) * N + i] * (1 - a) + A[(j + 1) * N + i + 1] * a) * b; };
  const lin = (c) => c.map((q) => (q / 255) ** 2.2), ICHU = lin([146, 128, 80]), VERDE = lin([96, 99, 62]), TIERRA = lin([134, 98, 68]), ROCA = lin([120, 108, 98]), ROJA = lin([142, 88, 62]);
  const color = imagen(T, T, (x, y) => {
    const u = (x + 0.5) / T, v = (y + 0.5) / T, gx = u * (N - 1), gy = v * (N - 1), a = f1(u, v), b = f2(u, v), c = f3(u, v), e = 0.9, nx = (L(gx - e, gy) - L(gx + e, gy)) / (2 * e * paso) + (a - 0.5) * 0.5, nz = (L(gx, gy - e) - L(gx, gy + e)) / (2 * e * paso) + (c - 0.5) * 0.5, l = 1 / Math.hypot(nx, 1, nz), h = L(gx, gy), d = bil(D, gx, gy);
    const pend = l + (a - 0.5) * 0.14, roca = escalon(0.86, 0.72, pend); let k = mezcla(VERDE, ICHU, escalon(0.34, 0.62, b + (a - 0.5) * 0.5)); k = mezcla(k, TIERRA, escalon(0.52, 0.68, c * 0.5 + a * 0.55) * 0.75); const R = mezcla(ROCA, ROJA, escalon(0.42, 0.64, b)).map((q) => q * (0.7 + 0.6 * est(h * 1.1 + a * 3, u * 40))); k = mezcla(k, R, roca); k = mezcla(k, TIERRA, escalon(7, 0, d) * 0.85 * (0.6 + a * 0.6)); k = k.map((q) => q * (0.72 + 0.56 * c));
    const dif = Math.max(0, (nx * S.x + S.y + nz * S.z) * l) * bil(sombra, gx, gy), o = bil(ao, gx, gy) ** 1.5; return k.map((q, i) => 255 * Math.min(1, (q * ([2.75, 2.45, 2.02][i] * dif + [0.4, 0.52, 0.72][i] * o)) * 0.95) ** (1 / 2.2));
  });
  const M = 385, P = new Uint16Array(M * M + 0); let lo = 1e9, hi = -1e9; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); } for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) P[j * M + i] = Math.round(((H[j * 2 * N + i * 2] - lo) / (hi - lo)) * 65535); const cab = new Float32Array([M, LADO, CENTRO[0], CENTRO[1], lo, hi]), todo = new Uint8Array(cab.byteLength + P.byteLength); todo.set(new Uint8Array(cab.buffer)); todo.set(new Uint8Array(P.buffer), cab.byteLength); let bin = ''; for (let i = 0; i < todo.length; i += 8192) bin += String.fromCharCode(...todo.subarray(i, i + 8192));
  const luzMapa = imagen(512, 512, (x, y) => { const gx = ((x + 0.5) / 512) * (N - 1), gy = ((y + 0.5) / 512) * (N - 1); return [bil(sombra, gx, gy) * 255, bil(ao, gx, gy) * 255, 0]; });
  return { 'terreno.webp': webp(color, 0.84), 'luz.webp': webp(luzMapa, 0.9), 'terreno.bin': `data:,${btoa(bin)}` };
};
