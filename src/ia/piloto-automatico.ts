import type { Pista } from '../circuito/pista';
import type { Mandos, Vehiculo } from '../fisica/vehiculo';

/**
 * Sigue el eje de la pista y respeta un perfil de velocidad. Mueve el auto en el menú y en la prueba de
 * rendimiento, y da la referencia de la línea de trazada. No es todavía la IA de los rivales.
 */
export class PilotoAutomatico {
  /** Velocidad ideal por muestra de la pista, en m/s. */
  readonly limite: Float64Array;
  /** Desvío respecto del eje, en metros. */
  lateral = 0;

  constructor(
    private readonly pista: Pista,
    agarre = 0.86,
    private readonly turbo = false,
  ) {
    const { n, ds, curvatura } = pista;
    this.limite = Float64Array.from(curvatura, (c) => Math.min(75, Math.sqrt((agarre * 9.81) / Math.max(0.0005, Math.abs(c)))));
    // Propaga hacia atrás la frenada máxima.
    for (let k = 0; k < 2; k++) {
      for (let i = n - 1; i >= 0; i--) {
        const siguiente = this.limite[(i + 1) % n];
        this.limite[i] = Math.min(this.limite[i], Math.sqrt(siguiente * siguiente + 2 * 6.6 * ds));
      }
    }
  }

  conducir(auto: Vehiculo, m: Mandos): void {
    const { pista } = this;
    const s = pista.buscarCerca(auto.pos[0], auto.pos[2], auto.ruedas[0].contacto.s);
    const v = Math.max(4, auto.velocidad);
    const delante = s + 5 + v * 0.42;
    const px = pista.valor(pista.x, delante) + pista.valor(pista.tz, delante) * this.lateral - auto.pos[0];
    const pz = pista.valor(pista.z, delante) - pista.valor(pista.tx, delante) * this.lateral - auto.pos[2];
    const izquierda = px * auto.m[0] + pz * auto.m[2];
    const adelante = px * auto.m[6] + pz * auto.m[8];
    const curva = (2 * izquierda) / (izquierda * izquierda + adelante * adelante);
    const angulo = Math.atan(curva * auto.datos.batalla * (1 + 0.0016 * v * v));
    const util = Math.min(auto.datos.direccion.anguloMaximo, 0.143 + Math.atan((auto.datos.batalla * 11) / Math.max(20, v * v)));
    m.direccion = Math.max(-1, Math.min(1, -angulo / util));
    const objetivo = pista.valor(this.limite, s + v * 0.12);
    const error = objetivo - auto.velocidad;
    m.acelerador = Math.max(0, Math.min(1, error * 0.6));
    m.freno = Math.max(0, Math.min(1, -error * 0.35 - 0.1));
    m.turbo = this.turbo && error > 6 && Math.abs(m.direccion) < 0.3;
  }
}
