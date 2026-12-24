import type { DatosAuto } from '../datos/esquemas';
import type { Pista } from './pista';

const G = 9.81;

/**
 * Trazada que abre, toca el vértice y vuelve a abrir. Reduce la curvatura al mínimo dentro del ancho útil:
 * descenso por gradiente sobre las segundas diferencias, de lejos a cerca.
 */
export function calcularTrazada(pista: Pista, margen = 1.55): Float64Array {
  const { n, x, z, tx, tz } = pista;
  const o = new Float64Array(n);
  const limite = pista.medio - margen;
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  const ex = new Float64Array(n);
  const ez = new Float64Array(n);
  for (const [k, vueltas] of [[24, 260], [12, 260], [6, 220], [3, 120]] as const) {
    for (let v = 0; v < vueltas; v++) {
      for (let i = 0; i < n; i++) {
        px[i] = x[i] + tz[i] * o[i];
        pz[i] = z[i] - tx[i] * o[i];
      }
      for (let i = 0; i < n; i++) {
        const a = (i + n - k) % n;
        const b = (i + k) % n;
        ex[i] = px[a] - 2 * px[i] + px[b];
        ez[i] = pz[a] - 2 * pz[i] + pz[b];
      }
      for (let i = 0; i < n; i++) {
        const a = (i + n - k) % n;
        const b = (i + k) % n;
        const gx = ex[a] - 2 * ex[i] + ex[b];
        const gz = ez[a] - 2 * ez[i] + ez[b];
        o[i] = Math.max(-limite, Math.min(limite, o[i] - 0.055 * (gx * tz[i] - gz * tx[i])));
      }
    }
  }
  return o;
}

/** Curvatura con signo de una línea desplazada del eje. */
export function curvaturaDe(pista: Pista, o: Float64Array): Float64Array {
  const { n, x, z, tx, tz } = pista;
  const c = new Float64Array(n);
  const k = 3;
  const X = (i: number) => x[i] + tz[i] * o[i];
  const Z = (i: number) => z[i] - tx[i] * o[i];
  for (let i = 0; i < n; i++) {
    const a = (i + n - k) % n;
    const b = (i + k) % n;
    const ax = X(i) - X(a);
    const az = Z(i) - Z(a);
    const bx = X(b) - X(i);
    const bz = Z(b) - Z(i);
    c[i] = (2 * (az * bx - ax * bz)) / (Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(ax + bx, az + bz));
  }
  return c;
}

/** Velocidad alcanzable en cada punto según agarre, potencia, aire y pendiente. `ritmo` escala el agarre que se arriesga. */
export function perfilVelocidad(pista: Pista, curvatura: Float64Array, auto: DatosAuto, densidad: number, ritmo: number): Float64Array {
  const { n, ds, pendiente } = pista;
  const mu = Math.min(...auto.neumatico.agarre) * pista.datos.agarre * 0.86 * ritmo;
  const cla = auto.aero.cla[0] + auto.aero.cla[1];
  const potencia = Math.max(...auto.motor.curva.map(([r, t]) => r * t * 0.10472)) * auto.motor.eficiencia * (densidad / 1.225) * 0.94;
  const v = Float64Array.from(curvatura, (c) => {
    const k = Math.abs(c) - (mu * 0.5 * densidad * cla) / auto.masa;
    return k <= 1e-5 ? 85 : Math.min(85, Math.sqrt((mu * G) / k));
  });
  const reparto = (i: number) => {
    const lateral = (v[i] * v[i] * Math.abs(curvatura[i])) / (mu * G);
    return Math.sqrt(Math.max(0.05, 1 - Math.min(1, lateral * lateral)));
  };
  for (let p = 0; p < 2; p++) {
    for (let j = 0; j < n; j++) {
      const b = (j + 1) % n;
      const arrastre = (0.5 * densidad * auto.aero.cda * v[j] * v[j]) / auto.masa;
      const a = Math.min(mu * G * 0.52 * reparto(j), potencia / (auto.masa * Math.max(6, v[j]))) - arrastre - G * pendiente[j] - 0.13;
      v[b] = Math.min(v[b], Math.sqrt(Math.max(9, v[j] * v[j] + 2 * a * ds)));
    }
    for (let j = n - 1; j >= 0; j--) {
      const b = (j + 1) % n;
      const a = mu * G * 0.8 * reparto(b) + G * pendiente[j];
      v[j] = Math.min(v[j], Math.sqrt(v[b] * v[b] + 2 * Math.max(1, a) * ds));
    }
  }
  return v;
}
