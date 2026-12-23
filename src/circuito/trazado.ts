export interface PuntoTrazado {
  x: number;
  y: number;
  z: number;
  /** Tangente horizontal unitaria. */
  tx: number;
  tz: number;
  /** Curvatura horizontal en 1/m, siempre positiva. */
  curvatura: number;
}

export function crearPunto(): PuntoTrazado {
  return { x: 0, y: 0, z: 0, tx: 0, tz: 1, curvatura: 0 };
}

function catmullRom(a: number, b: number, c: number, d: number, t: number): number {
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}

/** Curva cerrada muestreada a distancia constante. Consultarla no crea objetos. */
export class Trazado {
  readonly longitud: number;
  readonly muestras: number;
  private readonly datos: Float64Array;

  constructor(control: readonly (readonly [number, number])[], altura: (x: number, z: number) => number, paso = 2) {
    if (control.length < 4) throw new Error('Un trazado cerrado necesita al menos 4 puntos de control');
    const finos = control.length * 64;
    const fx = new Float64Array(finos + 1);
    const fz = new Float64Array(finos + 1);
    const acumulada = new Float64Array(finos + 1);
    const n = control.length;
    for (let i = 0; i <= finos; i++) {
      const u = i / 64;
      const k = Math.floor(u);
      const t = u - k;
      const a = control[(k + n - 1) % n];
      const b = control[k % n];
      const c = control[(k + 1) % n];
      const d = control[(k + 2) % n];
      fx[i] = catmullRom(a[0], b[0], c[0], d[0], t);
      fz[i] = catmullRom(a[1], b[1], c[1], d[1], t);
      if (i > 0) acumulada[i] = acumulada[i - 1] + Math.hypot(fx[i] - fx[i - 1], fz[i] - fz[i - 1]);
    }
    this.longitud = acumulada[finos];
    this.muestras = Math.round(this.longitud / paso);
    const m = this.muestras;
    this.datos = new Float64Array(m * 6);
    const d = this.datos;
    let j = 0;
    for (let i = 0; i < m; i++) {
      const s = (i / m) * this.longitud;
      while (acumulada[j + 1] < s) j++;
      const f = (s - acumulada[j]) / (acumulada[j + 1] - acumulada[j]);
      const x = fx[j] + (fx[j + 1] - fx[j]) * f;
      const z = fz[j] + (fz[j + 1] - fz[j]) * f;
      d[i * 6] = x;
      d[i * 6 + 1] = altura(x, z);
      d[i * 6 + 2] = z;
    }
    for (let i = 0; i < m; i++) {
      const a = ((i + m - 1) % m) * 6;
      const b = ((i + 1) % m) * 6;
      const dx = d[b] - d[a];
      const dz = d[b + 2] - d[a + 2];
      const l = Math.hypot(dx, dz);
      d[i * 6 + 3] = dx / l;
      d[i * 6 + 4] = dz / l;
    }
    const ds = this.longitud / m;
    for (let i = 0; i < m; i++) {
      const a = ((i + m - 1) % m) * 6;
      const b = ((i + 1) % m) * 6;
      d[i * 6 + 5] = Math.hypot(d[b + 3] - d[a + 3], d[b + 4] - d[a + 4]) / (2 * ds);
    }
  }

  /** Escribe en `salida` el punto a `s` metros del origen; `s` puede salirse del rango. */
  leer(s: number, salida: PuntoTrazado): PuntoTrazado {
    const m = this.muestras;
    const u = ((((s / this.longitud) % 1) + 1) % 1) * m;
    const i = Math.floor(u) % m;
    const f = u - Math.floor(u);
    const a = i * 6;
    const b = ((i + 1) % m) * 6;
    const d = this.datos;
    salida.x = d[a] + (d[b] - d[a]) * f;
    salida.y = d[a + 1] + (d[b + 1] - d[a + 1]) * f;
    salida.z = d[a + 2] + (d[b + 2] - d[a + 2]) * f;
    const tx = d[a + 3] + (d[b + 3] - d[a + 3]) * f;
    const tz = d[a + 4] + (d[b + 4] - d[a + 4]) * f;
    const l = Math.hypot(tx, tz);
    salida.tx = tx / l;
    salida.tz = tz / l;
    salida.curvatura = d[a + 5] + (d[b + 5] - d[a + 5]) * f;
    return salida;
  }
}
