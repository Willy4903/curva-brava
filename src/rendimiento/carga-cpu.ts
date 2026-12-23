let sumidero = 0;

function trabajar(iteraciones: number): void {
  let x = 0.5 + (sumidero % 1) * 0.1;
  for (let i = 0; i < iteraciones; i++) x = Math.sqrt(x * 1.7 + 0.3) - Math.sin(x) * 0.1;
  sumidero = x;
}

/**
 * Carga de CPU artificial. No simula nada: ocupa el tiempo reservado para la física,
 * que recién se puede medir en la fase 1.
 */
export class CargaCpu {
  private porMs = 0;

  /** El reloj de Safari puede redondear a 1 ms, por eso se calibra con un bloque largo. */
  calibrar(): void {
    trabajar(200_000);
    let iteraciones = 200_000;
    let ms = 0;
    while (ms < 25) {
      iteraciones *= 2;
      const inicio = performance.now();
      trabajar(iteraciones);
      ms = performance.now() - inicio;
    }
    this.porMs = iteraciones / ms;
  }

  ejecutar(ms: number): void {
    if (ms > 0) trabajar(Math.round(ms * this.porMs));
  }
}
