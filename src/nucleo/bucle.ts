/** A 120 Hz se dibuja un refresco de cada dos: la meta es 60 fps estables, no el máximo. */
const INTERVALO_MINIMO = 1000 / 60 - 3;

/** Bucle de animación con pausa. El primer cuadro tras reanudar no se reporta. */
export class Bucle {
  private anterior = -1;
  private pedido = 0;

  constructor(private readonly alCuadro: (intervaloMs: number) => void) {}

  get activo(): boolean {
    return this.pedido !== 0;
  }

  iniciar(): void {
    if (this.activo) return;
    this.anterior = -1;
    this.pedido = requestAnimationFrame(this.cuadro);
  }

  detener(): void {
    cancelAnimationFrame(this.pedido);
    this.pedido = 0;
  }

  /** Olvida el último instante; se usa tras un bloqueo intencional. */
  saltar(): void {
    this.anterior = -1;
  }

  private readonly cuadro = (t: number): void => {
    this.pedido = requestAnimationFrame(this.cuadro);
    if (this.anterior < 0) {
      this.anterior = t;
      return;
    }
    const intervalo = t - this.anterior;
    if (intervalo < INTERVALO_MINIMO) return;
    this.anterior = t;
    this.alCuadro(intervalo);
  };
}
