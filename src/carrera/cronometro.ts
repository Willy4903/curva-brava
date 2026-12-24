export interface Vuelta {
  tiempo: number;
  sectores: [number, number, number];
  valida: boolean;
}

export type Evento = 'nada' | 'sector' | 'vuelta' | 'anulada';

/**
 * Tiempos por vuelta y sector. Usa la posición sobre el eje de la pista, que da un salto en la meta.
 * El instante de cruce se interpola: un paso de física dura 8,3 ms y la interfaz muestra milésimas.
 */
export class Cronometro {
  /** Tiempo de la vuelta en curso; vale 0 hasta cruzar la meta por primera vez. */
  actual = 0;
  valida = true;
  enVuelta = false;
  sector = 0;
  vueltas = 0;
  mejor: Vuelta | undefined;
  ultima: Vuelta | undefined;
  sentidoContrario = false;
  private reloj = 0;
  private inicio = 0;
  private marcas: number[] = [];
  private previa = -1;
  /** Distancia neta desde la meta; retroceder resta. */
  private progreso = 0;
  private maximo = 0;

  /** Metros netos desde la primera vez que cruzó la meta; negativo antes de la largada. */
  get distancia(): number {
    return this.vueltas * this.longitud + this.progreso;
  }

  constructor(
    private readonly longitud: number,
    private readonly sectores: readonly [number, number],
  ) {}

  /** `fuera` indica que las cuatro ruedas salieron de los límites de la pista. */
  avanzar(dt: number, s: number, fuera: boolean): Evento {
    const antes = this.reloj;
    this.reloj += dt;
    if (this.previa < 0) {
      this.previa = s;
      // Antes de la meta el progreso es negativo: la primera vuelta empieza al cruzarla.
      this.progreso = s > this.longitud / 2 ? s - this.longitud : s;
      this.maximo = this.progreso;
      return 'nada';
    }
    let delta = s - this.previa;
    if (delta > this.longitud / 2) delta -= this.longitud;
    else if (delta < -this.longitud / 2) delta += this.longitud;
    this.previa = s;
    const anterior = this.progreso;
    this.progreso += delta;
    if (this.progreso > this.maximo) this.maximo = this.progreso;
    this.sentidoContrario = this.progreso < this.maximo - 12;

    let evento: Evento = 'nada';
    if (!this.enVuelta) {
      if (anterior < 0 && this.progreso >= 0) {
        this.empezar(antes + (dt * -anterior) / (this.progreso - anterior));
        this.progreso = Math.max(0, this.progreso);
        this.maximo = this.progreso;
      }
      return evento;
    }
    if (fuera && this.valida) {
      this.valida = false;
      evento = 'anulada';
    }
    // Los sectores se cumplen por avance neto y en orden: volver atrás no los repite.
    const meta = this.sector < 2 ? this.sectores[this.sector] * this.longitud : this.longitud;
    if (anterior < meta && this.progreso >= meta && delta > 0) {
      const instante = antes + (dt * (meta - anterior)) / delta;
      this.marcas.push(instante - this.inicio);
      if (this.sector < 2) {
        this.sector++;
        evento = 'sector';
      } else {
        const [a, b, c] = this.marcas;
        const vuelta: Vuelta = { tiempo: c, sectores: [a, b - a, c - b], valida: this.valida };
        this.ultima = vuelta;
        if (vuelta.valida && (!this.mejor || vuelta.tiempo < this.mejor.tiempo)) this.mejor = vuelta;
        this.vueltas++;
        this.progreso -= this.longitud;
        this.maximo = this.progreso;
        this.empezar(instante);
        evento = 'vuelta';
      }
    }
    this.actual = this.reloj - this.inicio;
    return evento;
  }

  private empezar(instante: number): void {
    this.enVuelta = true;
    this.inicio = instante;
    this.marcas = [];
    this.sector = 0;
    this.valida = true;
    this.actual = this.reloj - instante;
  }

  /** Volver a la pista cuenta como ayuda externa: la vuelta en curso deja de valer. */
  anular(): void {
    this.valida = false;
  }
}

export function formatearTiempo(segundos: number): string {
  const ms = Math.round(segundos * 1000);
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}
