// Terreno de cada pista: alturas que nacen del trazado, y color con sol, sombra, oclusión y farolas precalculados.
// Uso: node herramientas/taller.mjs mundo/terreno.js public/mundo/<id> <id>
import { crearFarolas } from '/src/circuito/farolas.ts';
import { Pista } from '/src/circuito/pista.ts';
import { AMBIENTES } from '/src/datos/ambientes.ts';
import { sol } from './panorama.js';
import { escalon, imagen, mezcla, octavas, ruido, webp } from './ruido.js';

const LADO = 1536;
const lin = (c) => c.map((q) => (q / 255) ** 2.2);
const cresta = (n) => 1 - Math.abs(n * 2 - 1) * 1.6;

/** alto(q): relieve añadido lejos de la pista. color(q): albedo lineal. sol y cielo: luz con la que se revela. */
const BIOMAS = {
  peru: {
    alto: (q) => q.lejos * (q.cres * 34 + (q.n2 - 0.5) * 30 - 6) + q.cerca * (q.n3 - 0.5) * 9 + q.fuera * ((0.5 - q.v) * 150 + q.cres * 50),
    color(q) { let k = mezcla(lin([96, 99, 62]), lin([146, 128, 80]), escalon(0.34, 0.62, q.b + (q.a - 0.5) * 0.5)); k = mezcla(k, lin([134, 98, 68]), escalon(0.52, 0.68, q.c * 0.5 + q.a * 0.55) * 0.75); const R = mezcla(lin([120, 108, 98]), lin([142, 88, 62]), escalon(0.42, 0.64, q.b)).map((z) => z * (0.7 + 0.6 * q.est)); k = mezcla(k, R, q.roca); return mezcla(k, lin([134, 98, 68]), q.borde * 0.85 * (0.6 + q.a * 0.6)); },
    sol: [2.75, 2.45, 2.02], cielo: [0.4, 0.52, 0.72],
  },
  brasil: {
    alto: (q) => q.lejos * ((q.n1 - 0.32) * 62 + (q.n2 - 0.5) * 26) + q.cerca * (q.n3 - 0.5) * 8 + q.fuera * (34 + (q.n1 - 0.4) * 90),
    color(q) { let k = mezcla(lin([38, 62, 24]), lin([74, 104, 36]), escalon(0.3, 0.7, q.a * 0.6 + q.c * 0.4)); k = mezcla(k, lin([104, 122, 48]), escalon(0.56, 0.72, q.b) * 0.6); k = mezcla(k, lin([112, 62, 38]), escalon(0.6, 0.74, q.c * 0.45 + q.a * 0.55) * 0.55); k = mezcla(k, lin([92, 88, 82]).map((z) => z * (0.6 + 0.7 * q.est)), q.roca * 0.8); return mezcla(k, lin([104, 62, 40]), q.borde * 0.75 * (0.5 + q.a * 0.7)); },
    sol: [0.95, 0.96, 0.9], cielo: [0.98, 1.08, 1.12],
  },
  italia: {
    alto(q) { const costa = escalon(0, 34, q.z - 238 + (q.n2 - 0.5) * 26); return { mezclar: costa, hacia: -14, suma: q.lejos * (q.cres * 26 + (q.n2 - 0.5) * 24 - 2) + q.cerca * (q.n3 - 0.5) * 7 + q.fuera * (Math.max(0, 0.62 - q.v) * 210 + q.cres * 40) }; },
    color(q) { let k = mezcla(lin([112, 112, 62]), lin([156, 140, 88]), escalon(0.34, 0.62, q.b + (q.a - 0.5) * 0.4)); k = mezcla(k, lin([72, 84, 42]), escalon(0.52, 0.64, q.a * 0.6 + q.c * 0.4) * 0.85); const te = escalon(0.42, 0.5, (q.h * 0.19 + q.a * 0.35) % 1); k = mezcla(k, lin([172, 150, 112]), te * 0.28 * q.lejos); k = mezcla(k, lin([192, 176, 148]).map((z) => z * (0.62 + 0.62 * q.est)), Math.max(q.roca, escalon(5, 1.5, q.h))); return mezcla(k, lin([172, 146, 108]), q.borde * 0.85 * (0.6 + q.a * 0.6)); },
    sol: [2.9, 2.32, 1.62], cielo: [0.42, 0.52, 0.7],
  },
  islandia: {
    alto: (q) => q.lejos * (q.cres * 20 + (q.n2 - 0.5) * 22 - 4) + q.cerca * (q.n3 - 0.5) * 7 + (q.n4 - 0.5) * 4 * escalon(6, 26, q.dl) + q.fuera * ((0.5 - q.v) * 70 + q.cres * 34),
    color(q) { let k = mezcla(lin([38, 38, 41]), lin([72, 69, 67]), q.c * 0.7 + q.a * 0.3); k = mezcla(k, lin([84, 98, 42]), escalon(0.5, 0.64, q.b * 0.55 + q.a * 0.5) * (1 - q.roca) * 0.85); k = mezcla(k, lin([176, 190, 204]), escalon(0.62, 0.7, q.b * 0.4 + q.n * 0.7) * escalon(0.9, 0.97, q.l) * 0.8 * q.lejos); k = mezcla(k, lin([54, 52, 53]).map((z) => z * (0.5 + 0.8 * q.est)), q.roca); return mezcla(k, lin([48, 46, 47]), q.borde * 0.9); },
    sol: [0.85, 0.63, 0.55], cielo: [0.44, 0.78, 0.8],
  },
  japon: {
    alto: (q) => q.lejos * (q.cres * 46 + (q.n2 - 0.5) * 34 - 6) + q.cerca * (q.n3 - 0.5) * 8 + q.fuera * (40 + (0.5 - q.v) * 90 + q.cres * 60),
    color(q) { let k = mezcla(lin([44, 58, 40]), lin([78, 88, 54]), escalon(0.34, 0.66, q.a * 0.6 + q.c * 0.4)); k = mezcla(k, lin([96, 74, 52]), escalon(0.52, 0.68, q.b * 0.5 + q.c * 0.5) * 0.6); k = mezcla(k, lin([184, 128, 142]), escalon(0.66, 0.78, q.c) * escalon(0.5, 0.62, q.b) * 0.6); k = mezcla(k, lin([92, 92, 96]).map((z) => z * (0.6 + 0.7 * q.est)), q.roca); return mezcla(k, lin([92, 84, 74]), q.borde * 0.8 * (0.6 + q.a * 0.6)); },
    sol: [0.62, 0.74, 1.0], cielo: [0.22, 0.31, 0.5],
  },
  namibia: {
    alto: (q) => q.lejos * (q.duna * 34 + q.duna2 * 7 - 9) + q.cerca * (q.n3 - 0.5) * 4 + q.fuera * (q.duna * 42 + 8),
    color(q) { let k = mezcla(lin([188, 104, 56]), lin([214, 140, 82]), escalon(0.3, 0.7, q.b)); k = k.map((z) => z * (0.9 + 0.2 * q.onda)); k = mezcla(k, lin([206, 168, 120]), escalon(0.55, 0.7, q.a * 0.5 + q.b * 0.5) * (1 - q.lejos) * 0.7); k = mezcla(k, lin([132, 92, 60]), escalon(0.62, 0.74, q.c * 0.6 + q.a * 0.4) * (1 - q.lejos) * 0.6); return mezcla(k, lin([196, 146, 100]), q.borde * 0.7); },
    sol: [3.0, 2.0, 1.22], cielo: [0.42, 0.42, 0.52],
  },
};

export default async (id) => {
  const datos = (await import(`/src/datos/${id}.json`)).default, B = BIOMAS[id], pista = new Pista(datos), N = 769, paso = LADO / (N - 1);
  const CENTRO = id === 'peru' ? [-45, -48] : [pista.x, pista.z].map((v) => Math.round((Math.min(...v) + Math.max(...v)) / 2));
  const H = new Float32Array(N * N), D = new Float32Array(N * N), n1 = octavas(101, 4, 7, 0.5), n2 = octavas(107, 9, 6, 0.55), n4 = octavas(131, 46, 4, 0.6), nd1 = octavas(141, 5, 3, 0.4), muestras = []; for (let i = 0; i < pista.n; i += 5) muestras.push([pista.x[i], pista.z[i], pista.y[i], i]);
  // Cresta afilada con cara suave a barlovento y pendiente fuerte a sotavento.
  const duna = (u, v, f) => { const w = (nd1(u, v) - 0.5) * 1.5, t = ((u * 0.8 + v * 0.42) * f + w * 1.7 + 9) % 1, k = t < 0.7 ? t / 0.7 : (1 - t) / 0.3; return k * k * (3 - 2 * k) * (0.35 + 0.65 * escalon(0.32, 0.66, nd1(v * 1 + 0.37, u))) ; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = CENTRO[0] - LADO / 2 + i * paso, z = CENTRO[1] - LADO / 2 + j * paso; let sw = 0, sh = 0, m = 1e9, k = 0; for (const [a, b, h, q] of muestras) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < m) { m = d; k = q; } const w = 1 / (d + 180) ** 2.1; sw += w; sh += w * h; }
    const s = pista.buscarCerca(x, z, k * pista.ds), ex = pista.valor(pista.x, s), ez = pista.valor(pista.z, s), tx = pista.valor(pista.tx, s), tz = pista.valor(pista.tz, s), lat = (x - ex) * tz - (z - ez) * tx, d = Math.sqrt(m), dl = Math.min(d, Math.hypot(x - ex, z - ez)), muro = pista.valor(lat > 0 ? pista.muroIzq : pista.muroDer, s), u = i / (N - 1), v = j / (N - 1);
    const a1 = n1(u, v), r = B.alto({ u, v, x, z, dl, n1: a1, cres: cresta(a1), n2: n2(u, v), n3: n2(u + 0.3, v), n4: id === 'islandia' ? n4(u, v) : 0, duna: id === 'namibia' ? duna(u, v, 7) : 0, duna2: id === 'namibia' ? duna(v + 0.3, u, 17) : 0, lejos: escalon(22, 230, dl), cerca: escalon(10, 60, dl), fuera: escalon(0.62, 1, Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2) });
    let h = sh / sw + (typeof r === 'number' ? r : r.suma); if (typeof r !== 'number') h += (r.hacia - h) * r.mezclar;
    const corredor = pista.altura(s, Math.max(-muro - 5, Math.min(muro + 5, lat))) - 0.75; h = corredor + (h - corredor) * escalon(muro + (id === 'italia' ? 1.8 : 3.5), muro + (id === 'italia' && lat < 0 && z > 190 ? 13 : 26), dl); H[j * N + i] = h; D[j * N + i] = dl - muro;
  }
  const L = (x, y) => { x = Math.max(0, Math.min(N - 1.001, x)); y = Math.max(0, Math.min(N - 1.001, y)); const i = x | 0, j = y | 0, a = x - i, b = y - j, p = H[j * N + i], q = H[(j + 1) * N + i]; return p + (H[j * N + i + 1] - p) * a + (q + (H[(j + 1) * N + i + 1] - q) * a - p - (H[j * N + i + 1] - p) * a) * b; };
  // Luz en la rejilla de alturas: sombra con penumbra y horizonte en ocho direcciones.
  const S = sol(id), sombra = new Float32Array(N * N), ao = new Float32Array(N * N), farol = new Float32Array(N * N), difusa = id === 'brasil';
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = H[j * N + i] + 0.4; let so = 1, t = 2; if (difusa) so = 0.9; else for (let k = 0; k < 46; k++) { const y = h + S.y * t, g = L(i + (S.x * t) / paso, j + (S.z * t) / paso); so = Math.min(so, 0.5 + (0.5 * (y - g)) / (t * 0.045)); if (so <= 0) break; t *= 1.11; t += 0.6; } sombra[j * N + i] = Math.max(0, Math.min(1, so)); let o = 0; for (let q = 0; q < 8; q++) { const a = q * 0.785; let m = 0; for (const r of [3, 7, 15, 32, 64]) m = Math.max(m, (L(i + (Math.cos(a) * r) / paso, j + (Math.sin(a) * r) / paso) - h) / r); o += 1 - m / Math.hypot(1, m); } ao[j * N + i] = o / 8; }
  // Farolas: irradiancia de un punto a cuatro metros, sin sombras.
  for (const f of crearFarolas(pista, AMBIENTES[id].noche)) { const gx = (f.x - CENTRO[0] + LADO / 2) / paso, gz = (f.z - CENTRO[1] + LADO / 2) / paso, R = 15; for (let j = Math.max(0, (gz - R) | 0); j < Math.min(N, gz + R); j++) for (let i = Math.max(0, (gx - R) | 0); i < Math.min(N, gx + R); i++) { const d2 = ((i - gx) ** 2 + (j - gz) ** 2) * paso * paso, al = Math.max(1.5, f.y - H[j * N + i] - 0.75); farol[j * N + i] += (f.techo ? 0.8 : 1) * (al ** 3 / (d2 * 0.42 + al * al) ** 1.5) * 0.95; } }
  const T = 2048, f1 = octavas(201, 24, 6, 0.6), f2 = octavas(207, 7, 6, 0.55), f3 = octavas(211, 60, 4, 0.65), est = ruido(5, 512), bil = (A, x, y) => { const i = Math.min(N - 2, x | 0), j = Math.min(N - 2, y | 0), a = x - i, b = y - j; return (A[j * N + i] * (1 - a) + A[j * N + i + 1] * a) * (1 - b) + (A[(j + 1) * N + i] * (1 - a) + A[(j + 1) * N + i + 1] * a) * b; };
  const lampara = lin([(AMBIENTES[id].farol >> 16) & 255, (AMBIENTES[id].farol >> 8) & 255, AMBIENTES[id].farol & 255]), rugoso = id === 'namibia' ? 0.12 : 0.5;
  const color = imagen(T, T, (x, y) => {
    const u = (x + 0.5) / T, v = (y + 0.5) / T, gx = u * (N - 1), gy = v * (N - 1), a = f1(u, v), b = f2(u, v), c = f3(u, v), e = 0.9, nx = (L(gx - e, gy) - L(gx + e, gy)) / (2 * e * paso) + (a - 0.5) * rugoso, nz = (L(gx, gy - e) - L(gx, gy + e)) / (2 * e * paso) + (c - 0.5) * rugoso, l = 1 / Math.hypot(nx, 1, nz), h = L(gx, gy), d = bil(D, gx, gy);
    let k = B.color({ a, b, c, h, l, n: n2(u, v), d, roca: escalon(0.86, 0.72, l + (a - 0.5) * 0.14), est: est(h * 1.1 + a * 3, u * 40), borde: escalon(7, 0, d), lejos: escalon(6, 60, d), onda: Math.sin((u * 900 + v * 420 + a * 22) * 1.0) }); if (id !== 'namibia') k = k.map((q) => q * (0.72 + 0.56 * c));
    const dif = Math.max(0, (nx * S.x + S.y + nz * S.z) * l) * bil(sombra, gx, gy), o = bil(ao, gx, gy) ** 1.5, f = bil(farol, gx, gy) * 1.5; return k.map((q, i) => 255 * Math.min(1, q * (B.sol[i] * dif + B.cielo[i] * o + lampara[i] * f) * 0.95) ** (1 / 2.2));
  });
  const M = 385, P = new Uint16Array(M * M); let lo = 1e9, hi = -1e9; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); } for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) P[j * M + i] = Math.round(((H[j * 2 * N + i * 2] - lo) / (hi - lo)) * 65535); const cab = new Float32Array([M, LADO, CENTRO[0], CENTRO[1], lo, hi]), todo = new Uint8Array(cab.byteLength + P.byteLength); todo.set(new Uint8Array(cab.buffer)); todo.set(new Uint8Array(P.buffer), cab.byteLength); let bin = ''; for (let i = 0; i < todo.length; i += 8192) bin += String.fromCharCode(...todo.subarray(i, i + 8192));
  const luzMapa = imagen(512, 512, (x, y) => { const gx = ((x + 0.5) / 512) * (N - 1), gy = ((y + 0.5) / 512) * (N - 1); return [bil(sombra, gx, gy) * 255, bil(ao, gx, gy) * 255, Math.min(255, bil(farol, gx, gy) * 200)]; });
  return { 'terreno.webp': webp(color, 0.82), 'luz.webp': webp(luzMapa, 0.9), 'terreno.bin': `data:,${btoa(bin)}` };
};
