export const enum Suelo {
  Asfalto = 0,
  Piano = 1,
  Cesped = 2,
  Tierra = 3,
}

/** Agarre relativo y resistencia extra a la rodadura de cada suelo. */
export const AGARRE: readonly number[] = [1, 0.94, 0.52, 0.62];
export const ARRASTRE: readonly number[] = [0, 0.004, 0.055, 0.045];

export interface Contacto {
  altura: number;
  nx: number;
  ny: number;
  nz: number;
  suelo: Suelo;
  /** Distancia recorrida sobre el eje de la pista y desvío lateral (positivo a la izquierda). */
  s: number;
  lateral: number;
  /** Penetración en el muro en metros (positiva si lo atravesó) y dirección que devuelve a la pista. */
  muro: number;
  mx: number;
  mz: number;
  /** Verdadero dentro del carril de recarga. */
  recarga: boolean;
}

export function crearContacto(): Contacto {
  return { altura: 0, nx: 0, ny: 1, nz: 0, suelo: Suelo.Asfalto, s: 0, lateral: 0, muro: -1, mx: 0, mz: 0, recarga: false };
}

export interface Superficie {
  /** `pista` es la última posición conocida sobre el eje: evita saltar a otro tramo cercano. */
  consultar(x: number, z: number, pista: number, salida: Contacto): void;
}

/** Plano infinito para las pruebas de rendimiento. */
export class Plano implements Superficie {
  constructor(
    private readonly suelo: Suelo = Suelo.Asfalto,
    private readonly pendiente = 0,
  ) {}

  consultar(_x: number, z: number, _pista: number, c: Contacto): void {
    const l = Math.hypot(1, this.pendiente);
    c.altura = z * this.pendiente;
    c.nx = 0;
    c.ny = 1 / l;
    c.nz = -this.pendiente / l;
    c.suelo = this.suelo;
    c.s = z;
    c.lateral = 0;
    c.muro = -1;
    c.mx = 0;
    c.mz = 0;
    c.recarga = false;
  }
}
