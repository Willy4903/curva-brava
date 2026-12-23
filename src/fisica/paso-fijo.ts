export const FRECUENCIA_FISICA = 120;
export const DT_FISICA = 1 / FRECUENCIA_FISICA;

/**
 * Convierte tiempo de cuadro variable en pasos de duración fija.
 * El tope de pasos evita que un cuadro lento genere otro aún más lento.
 */
export class PasoFijo {
  /** Fracción del paso siguiente ya transcurrida; sirve para interpolar el render. */
  alfa = 0;
  /** Tiempo descartado por el tope, en segundos. */
  descartado = 0;
  private acumulado = 0;

  constructor(
    readonly dt = DT_FISICA,
    readonly maxPasos = 8,
  ) {}

  /** Devuelve cuántos pasos hay que simular en este cuadro. */
  avanzar(segundos: number): number {
    if (!(segundos > 0)) return 0;
    this.acumulado += segundos;
    // El margen absorbe el error de redondeo: 1/60 s deben ser 2 pasos, no 1.
    let pasos = Math.floor(this.acumulado / this.dt + 1e-9);
    if (pasos > this.maxPasos) {
      const sobrante = (pasos - this.maxPasos) * this.dt;
      this.descartado += sobrante;
      this.acumulado -= sobrante;
      pasos = this.maxPasos;
    }
    this.acumulado = Math.max(0, this.acumulado - pasos * this.dt);
    this.alfa = Math.min(1, this.acumulado / this.dt);
    return pasos;
  }

  reiniciar(): void {
    this.acumulado = 0;
    this.alfa = 0;
  }
}
