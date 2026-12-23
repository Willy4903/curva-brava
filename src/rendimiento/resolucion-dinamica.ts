import { VentanaCuadros } from './estadisticas';

export interface AjustesResolucion {
  niveles: readonly number[];
  /** Baja un nivel si el p95 de la ventana supera este valor (ms). */
  umbralBajar: number;
  /** Solo cuenta como estable una ventana con p95 por debajo de este valor (ms). */
  umbralSubir: number;
  cuadrosVentana: number;
  /** Segundos estables antes de probar un nivel más alto. */
  esperaInicial: number;
  esperaMaxima: number;
}

export const AJUSTES_RESOLUCION: AjustesResolucion = {
  niveles: [1, 1.25, 1.5, 1.75, 2],
  umbralBajar: 19,
  umbralSubir: 17.5,
  cuadrosVentana: 60,
  esperaInicial: 5,
  esperaMaxima: 80,
};

/**
 * Elige la densidad de render. Con sincronía vertical no se ve cuánto margen sobra,
 * así que subir es un intento: si falla, la espera del siguiente intento se duplica.
 */
export class ResolucionDinamica {
  private nivel: number;
  private espera: number;
  private estable = 0;
  private transcurrido = 0;
  private desdeSubida = Infinity;
  private readonly ventana: VentanaCuadros;

  constructor(private readonly ajustes: AjustesResolucion = AJUSTES_RESOLUCION) {
    this.nivel = ajustes.niveles.length - 1;
    this.espera = ajustes.esperaInicial;
    this.ventana = new VentanaCuadros(ajustes.cuadrosVentana);
  }

  get densidad(): number {
    return this.ajustes.niveles[this.nivel];
  }

  /** Devuelve true si la densidad cambió y hay que aplicarla. */
  registrar(intervaloMs: number): boolean {
    const a = this.ajustes;
    this.ventana.agregar(intervaloMs, 0);
    this.transcurrido += intervaloMs / 1000;
    if (this.ventana.cantidad < a.cuadrosVentana) return false;
    const p95 = this.ventana.p95();
    const segundos = this.transcurrido;
    this.descartarVentana();
    this.desdeSubida += segundos;

    if (p95 > a.umbralBajar) {
      this.estable = 0;
      if (this.nivel === 0) return false;
      if (this.desdeSubida < a.esperaInicial) this.espera = Math.min(a.esperaMaxima, this.espera * 2);
      this.nivel--;
      this.desdeSubida = Infinity;
      return true;
    }
    if (p95 > a.umbralSubir) {
      this.estable = 0;
      return false;
    }
    this.estable += segundos;
    if (this.estable >= this.espera && this.nivel < a.niveles.length - 1) {
      this.nivel++;
      this.estable = 0;
      this.desdeSubida = 0;
      return true;
    }
    return false;
  }

  /** Tras una pausa, los intervalos previos ya no representan nada. */
  descartarVentana(): void {
    this.ventana.vaciar();
    this.transcurrido = 0;
  }
}
