export interface Resumen {
  cuadros: number;
  fps: number;
  p50: number;
  p95: number;
  p99: number;
  maximo: number;
  /** Porcentaje de cuadros por encima de 25 ms. */
  lentos: number;
  cpuMedia: number;
  cpuP95: number;
}

/** Metas acordadas para la fase 0. */
export const METAS = { p95: 17.5, lentos: 1, cpuP95: 10 } as const;

export function cumpleMetas(r: Resumen): boolean {
  return r.cuadros > 0 && r.p95 <= METAS.p95 && r.lentos < METAS.lentos && r.cpuP95 <= METAS.cpuP95;
}

/** Percentil por interpolación lineal sobre los `n` primeros valores, ya ordenados. */
export function percentil(ordenados: Float32Array, n: number, p: number): number {
  if (n === 0) return 0;
  const u = (n - 1) * p;
  const i = Math.floor(u);
  const j = Math.min(n - 1, i + 1);
  return ordenados[i] + (ordenados[j] - ordenados[i]) * (u - i);
}

/** Ventana circular de cuadros. Agregar no crea objetos. */
export class VentanaCuadros {
  private readonly intervalos: Float32Array;
  private readonly cpu: Float32Array;
  private readonly orden: Float32Array;
  private escritura = 0;
  private llenos = 0;

  constructor(readonly capacidad: number) {
    this.intervalos = new Float32Array(capacidad);
    this.cpu = new Float32Array(capacidad);
    this.orden = new Float32Array(capacidad);
  }

  get cantidad(): number {
    return this.llenos;
  }

  agregar(intervalo: number, cpu: number): void {
    this.intervalos[this.escritura] = intervalo;
    this.cpu[this.escritura] = cpu;
    this.escritura = (this.escritura + 1) % this.capacidad;
    if (this.llenos < this.capacidad) this.llenos++;
  }

  vaciar(): void {
    this.escritura = 0;
    this.llenos = 0;
  }

  private ordenar(origen: Float32Array): void {
    // Los huecos quedan en +Infinito y se van al final al ordenar.
    this.orden.fill(Infinity);
    for (let i = 0; i < this.llenos; i++) this.orden[i] = origen[i];
    this.orden.sort();
  }

  p95(): number {
    this.ordenar(this.intervalos);
    return percentil(this.orden, this.llenos, 0.95);
  }

  resumir(): Resumen {
    const n = this.llenos;
    let suma = 0;
    let sumaCpu = 0;
    let lentos = 0;
    for (let i = 0; i < n; i++) {
      suma += this.intervalos[i];
      sumaCpu += this.cpu[i];
      if (this.intervalos[i] > 25) lentos++;
    }
    this.ordenar(this.cpu);
    const cpuP95 = percentil(this.orden, n, 0.95);
    this.ordenar(this.intervalos);
    return {
      cuadros: n,
      fps: suma > 0 ? (1000 * n) / suma : 0,
      p50: percentil(this.orden, n, 0.5),
      p95: percentil(this.orden, n, 0.95),
      p99: percentil(this.orden, n, 0.99),
      maximo: n > 0 ? this.orden[n - 1] : 0,
      lentos: n > 0 ? (100 * lentos) / n : 0,
      cpuMedia: n > 0 ? sumaCpu / n : 0,
      cpuP95,
    };
  }
}
