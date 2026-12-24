// Texturas repetibles del mundo andino. Todo se calcula; no hay fotografías.
import { azar, celdas, escalon, imagen, mezcla, normales, octavas, webp } from './ruido.js';

const reducir = (c, k) => { const d = document.createElement('canvas'); d.width = c.width / k; d.height = c.height / k; const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, d.width, d.height); return d; };

/** Asfalto: el ancho de la imagen es el ancho de la pista (11,5 m) y el alto, 23 m. */
function asfalto() {
  const W = 1024, H = 2048, a = octavas(3, 4, 7, 0.55), b = octavas(9, 16, 5, 0.6), c = octavas(21, 3, 6), grano = azar(5), piedra = celdas(8, 256, 512), alt = new Float32Array(W * H), r = azar(77);
  const parches = Array.from({ length: 5 }, () => [0.1 + r() * 0.65, r(), 0.08 + r() * 0.16, 0.03 + r() * 0.07, r()]), grietas = Array.from({ length: 9 }, () => { let x = r(), y = r(), d = r() * 6.28; return Array.from({ length: 90 }, () => { d += (r() - 0.5) * 0.9; x += Math.cos(d) * 0.006; y += Math.sin(d) * 0.003; return [x, y]; }); }), G = new Float32Array(W * H);
  for (const g of grietas) for (const [x, y] of g) for (let k = -3; k <= 3; k++) for (let j = -3; j <= 3; j++) { const X = ((Math.round(x * W) + k) % W + W) % W, Y = ((Math.round(y * H) + j) % H + H) % H; G[Y * W + X] = Math.max(G[Y * W + X], 1 - Math.hypot(k, j) / 3); }
  const im = imagen(W, H, (x, y) => {
    const u = x / W, v = y / H, m = a(u, v), f = b(u, v), [d1, d2, id] = piedra(u, v), i = y * W + x; let l = 70 + (m - 0.5) * 46 + (f - 0.5) * 34 + (id - 0.5) * 26 * escalon(0.0, 0.3, d2 - d1) + (grano() - 0.5) * 14, h = (id * 0.4 + Math.min(1, (d2 - d1) * 2.6) * 0.6) * 0.8 + f * 0.5;
    // Trazada: dos huellas de goma y el centro algo más claro.
    const goma = Math.exp(-(((u - 0.33) / 0.075) ** 2)) + Math.exp(-(((u - 0.67) / 0.075) ** 2)); l -= goma * (15 + 12 * c(u, v)); h -= goma * 0.14;
    for (const [px, py, pw, ph, t] of parches) { const q = Math.min(pw / 2 - Math.abs(u - px - pw / 2), (ph / 2 - Math.abs(v - py)) * 2) * 40 + (f - 0.5) * 0.6; if (q > 0) { l += (t - 0.7) * 26 * Math.min(1, q * 3); if (q < 0.18) { l -= 18; h -= 0.3; } } }
    const g = G[i]; l -= g * 46; h -= g * 1.3; const borde = Math.max(escalon(0.035, 0, u), escalon(0.965, 1, u)); l += borde * 26 * (m + 0.2);
    let p = [l * 1.02, l, l * 0.965]; p = mezcla(p, [118, 98, 74], borde * 0.55 * escalon(0.35, 0.7, m + f * 0.4 - 0.1));
    // Pintura gastada: bordes blancos y doble línea amarilla central.
    const uso = escalon(0.34, 0.5, f * 0.7 + m * 0.35) * (1 - g); const ln = (q, w) => escalon(w, w * 0.82, Math.abs(u - q)); const bl = Math.max(ln(0.045, 0.0062), ln(0.955, 0.0062)) * uso, am = Math.max(ln(0.4915, 0.0045), ln(0.5085, 0.0045)) * uso * 0.85; if (bl > 0) { p = mezcla(p, [206, 204, 196], bl * 0.9); h += bl * 0.22; } if (am > 0) { p = mezcla(p, [196, 148, 40], am * 0.85); h += am * 0.2; }
    alt[i] = h; return p;
  });
  return { 'asfalto.webp': webp(im, 0.84), 'asfalto-n.webp': webp(reducir(normales(alt, W, H, 1.5), 2), 0.8) };
}
/** Grava, tierra rojiza y matas secas al borde de la pista: 6 m por lado. */
function berma() {
  const N = 1024, a = octavas(31, 4, 7, 0.55), b = octavas(37, 9, 6, 0.6), p1 = celdas(33, 90, 90), p2 = celdas(35, 34, 34), h = new Float32Array(N * N), pasto = octavas(41, 6, 6), hebra = octavas(43, 64, 3, 0.6);
  const im = imagen(N, N, (x, y) => { const u = x / N, v = y / N, m = a(u, v), f = b(u, v), [d1, d2, i1] = p1(u, v), [e1, , i2] = p2(u + f * 0.012, v), g = escalon(0.52, 0.66, pasto(u, v)), gr = i2 > 0.62 ? escalon(0.34, 0.2, e1) : 0; let c = mezcla([92, 68, 48], [150, 120, 88], m); c = mezcla(c, [118, 108, 96].map((q) => q * (0.6 + i1 * 0.7)), escalon(0.1, 0.35, d2 - d1) * 0.55); c = mezcla(c, [138, 130, 120].map((q) => q * (0.65 + i2 * 0.45) * (0.75 + 0.5 * (0.34 - e1))), gr * 0.95); const hb = hebra(u + v * 0.3, v * 0.35); c = mezcla(c, mezcla([112, 92, 42], [182, 154, 82], hb), g * (1 - gr) * 0.85); c = c.map((q) => q * (0.72 + f * 0.56)); h[y * N + x] = f * 0.7 + Math.min(1, (d2 - d1) * 2) * 0.35 + gr * (1.3 - e1 * 2) + g * hb * 1.4; return c; });
  return { 'berma.webp': webp(im, 0.82), 'berma-n.webp': webp(reducir(normales(h, N, N, 2), 2), 0.84) };
}
/** Muro de piedra seca: 4 m de largo por 1 m de alto. */
function muro() {
  const W = 1024, H = 256, p = celdas(51, 15, 5, 0.72), b = octavas(53, 8, 6, 0.6), l = octavas(57, 5, 5), h = new Float32Array(W * H), r = azar(4);
  const im = imagen(W, H, (x, y) => { const u = x / W, v = y / H, f = b(u, v * 0.25), [d1, d2, id] = p(u + (f - 0.5) * 0.02, v + (f - 0.5) * 0.05), j = escalon(0.03, 0.17, d2 - d1), t = [[126, 112, 96], [104, 96, 88], [146, 126, 102], [92, 82, 74]][Math.floor(id * 4)]; let c = t.map((q) => q * (0.62 + f * 0.72) * (0.88 + 0.24 * ((id * 7) % 1))); const li = escalon(0.56, 0.72, l(u, v * 0.25)) * escalon(0.4, 0.62, f); c = mezcla(c, [168, 158, 112], li * 0.5); c = c.map((q) => q * (0.16 + 0.84 * j) * (0.94 + r() * 0.12)); h[y * W + x] = j * (1.7 - d1 * 1.1) + f * 0.8; return c; });
  return { 'muro.webp': webp(im, 0.85), 'muro-n.webp': webp(normales(h, W, H, 2.6), 0.86) };
}
/** Detalle fino del terreno: rojo para pradera y verde para roca, centrados en gris medio. */
function detalle() {
  const N = 1024, a = octavas(61, 14, 6, 0.62), b = octavas(67, 5, 7, 0.6), g = celdas(63, 46, 46), h = octavas(69, 40, 4, 0.7), s = octavas(71, 8, 6, 0.6);
  return { 'detalle.webp': webp(imagen(N, N, (x, y) => { const u = x / N, v = y / N, [d1, , id] = g(u, v), mata = escalon(0.52, 0.12, d1) * (0.4 + id * 0.6), P = 70 + a(u, v) * 70 + mata * 78 * (0.5 + h(u, v)) - escalon(0.4, 0.7, d1) * 26, gr = Math.abs(b(u, v) - 0.5) * 2, R = 60 + s(u, v) * 135 - escalon(0.07, 0, gr) * 62; return [P, R, 128]; }), 0.8) };
}
/** Mata de ichu con transparencia, para tarjetas cruzadas. */
function ichu() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = azar(91); g.lineCap = 'round';
  for (let i = 0; i < 620; i++) { const t = i / 620, x0 = N / 2 + (r() - 0.5) * 120, a = (r() - 0.5) * 1.75, L = (0.5 + r() * 0.5) * N * 0.93 * (1 - Math.abs(a) * 0.24), x1 = x0 + Math.sin(a) * L * 0.42, y1 = N - Math.cos(a) * L * 0.62, x2 = x0 + Math.sin(a) * L * 0.95 + (r() - 0.5) * 50, y2 = N - Math.cos(a) * L, b = 0.42 + t * 0.62 + r() * 0.12, k = g.createLinearGradient(x0, N, x2, y2), q = r(); const A = q < 0.25 ? [120, 116, 52] : q < 0.7 ? [190, 158, 84] : [216, 186, 116]; k.addColorStop(0, `rgb(${A.map((z) => (z * b * 0.38) | 0)})`); k.addColorStop(0.5, `rgb(${A.map((z) => (z * b * 0.85) | 0)})`); k.addColorStop(1, `rgb(${A.map((z) => Math.min(255, z * b * 1.08) | 0)})`); g.strokeStyle = k; g.lineWidth = 1.5 + r() * 2.6; g.beginPath(); g.moveTo(x0, N + 4); g.quadraticCurveTo(x1, y1, x2, y2); g.stroke(); }
  return { 'ichu.webp': webp(c, 0.85) };
}
export default async () => ({ ...asfalto(), ...berma(), ...muro(), ...detalle(), ...ichu() });
