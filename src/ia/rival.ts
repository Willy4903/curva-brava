import type { Pista } from '../circuito/pista';
import type { Mandos, Vehiculo } from '../fisica/vehiculo';

export type Dificultad = 'novato' | 'pro' | 'leyenda';

/** Lo que un conductor puede ver de otro auto. */
export interface Visible {
  s: number;
  lateral: number;
  velocidad: number;
  enRecarga: boolean;
}

export interface Caracter {
  /** Parte del agarre disponible que se atreve a usar. */
  ritmo: number;
  /** Probabilidad de cometer un error en cada vuelta. */
  errores: number;
  /** De 0 a 1: decisión para adelantar y defender. */
  agresividad: number;
}

/** Las dificultades cambian ritmo, errores y decisión. Nadie recibe potencia, agarre ni combustible extra. */
export const CARACTER: Record<Dificultad, Caracter> = {
  novato: { ritmo: 0.62, errores: 0.5, agresividad: 0.25 },
  pro: { ritmo: 0.86, errores: 0.22, agresividad: 0.6 },
  leyenda: { ritmo: 1, errores: 0.06, agresividad: 0.9 },
};

const acotar = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Conductor rival: sigue la trazada, adelanta, defiende, se equivoca y administra el combustible. */
export class Rival {
  /** Vueltas que faltan por completar, contando la actual. Lo actualiza la sesión. */
  vueltasRestantes = 5;
  /** Punto del carril donde piensa detenerse, o -1 si no va a parar. */
  parada = -1;
  private objetivo = 0;
  private limiteTrafico = Infinity;
  private espera = 0;
  private errorEn = -1;
  private errorHasta = -1;
  private vueltaPrevia = -1;
  private gastoVuelta = 0.31;
  private combustiblePrevio = 1;
  private lado = 0;
  /** Cada piloto usa el turbo con distinta frecuencia; se sortea una vez. */
  private readonly azarFijo: number;

  constructor(
    private readonly pista: Pista,
    private readonly linea: Float64Array,
    private readonly perfil: Float64Array,
    readonly caracter: Caracter,
    private readonly azar: () => number,
  ) {
    this.azarFijo = azar() * 0.5;
  }

  reiniciar(lateral: number): void {
    this.objetivo = lateral;
    this.parada = -1;
    this.limiteTrafico = Infinity;
    this.errorEn = this.errorHasta = this.vueltaPrevia = -1;
    this.combustiblePrevio = 1;
    this.gastoVuelta = 0.31;
    this.lado = 0;
    this.espera = this.azar() * 0.05;
  }

  /** Planifica la vuelta que empieza: posible error y necesidad de recargar. */
  private planificar(vuelta: number, v: Vehiculo): void {
    if (this.vueltaPrevia > 0 && this.parada < 0 && this.combustiblePrevio > v.combustible) this.gastoVuelta = 0.5 * this.gastoVuelta + 0.5 * (this.combustiblePrevio - v.combustible);
    this.vueltaPrevia = vuelta;
    this.combustiblePrevio = v.combustible;
    this.errorEn = this.azar() < this.caracter.errores ? 300 + this.azar() * (this.pista.longitud - 700) : -1;
  }

  /** Para al pasar por la meta si lo que queda no alcanza para la vuelta siguiente y no puede terminar así. */
  private decidirParada(v: Vehiculo, s: number, otros: readonly Visible[], yo: number): void {
    const p = this.pista;
    const faltan = p.longitud - s;
    if (this.parada >= 0 || faltan > 260 || this.vueltasRestantes <= 1) return;
    const necesita = this.gastoVuelta * (this.vueltasRestantes - 1);
    if (v.combustible > necesita * 1.06 || v.combustible > this.gastoVuelta * 1.22) return;
    // Elige el puesto libre más adelantado, para no estorbar a los que vienen detrás.
    const { desde, hasta } = p.datos.recarga;
    for (let q = hasta - 66; q > desde + 62; q -= 9) {
      if (!otros.some((o, i) => i !== yo && o.enRecarga && Math.abs(p.separacion(q, o.s)) < 7.5)) {
        this.parada = q;
        return;
      }
    }
    this.parada = desde + 66;
  }

  private mirarTrafico(v: Vehiculo, s: number, lateral: number, otros: readonly Visible[], yo: number): void {
    const p = this.pista;
    const vel = Math.max(3, v.velocidad);
    const borde = p.medio - 1.15;
    const lejos = s + 6 + vel * 0.55;
    let deseo = p.valor(this.linea, lejos);
    if (this.errorHasta > 0) deseo = acotar(deseo * 0.4 + Math.sign(deseo || 1) * -1.4, -borde, borde);
    this.limiteTrafico = Infinity;

    // El auto de adelante que estorba la línea elegida.
    let cerca = Math.max(13, vel * 0.85);
    let rival: Visible | undefined;
    for (let i = 0; i < otros.length; i++) {
      if (i === yo || otros[i].enRecarga) continue;
      const d = p.separacion(s, otros[i].s);
      if (d <= 2.5 || d > cerca) continue;
      const estorba = Math.min(Math.abs(otros[i].lateral - deseo), Math.abs(otros[i].lateral - lateral)) < 2.25;
      if (!estorba) continue;
      cerca = d;
      rival = otros[i];
    }
    if (rival) {
      const cierre = vel - rival.velocidad;
      let elegido = NaN;
      if (cierre > -1.5 + (1 - this.caracter.agresividad) * 2 || this.lado !== 0) {
        let costo = Infinity;
        for (let lado = 1; lado >= -1; lado -= 2) {
          const q = rival.lateral + lado * 2.55;
          if (Math.abs(q) > borde) continue;
          let libre = true;
          for (let i = 0; i < otros.length; i++) {
            if (i === yo || otros[i] === rival || otros[i].enRecarga) continue;
            const d = p.separacion(s, otros[i].s);
            if (d > -5.5 && d < cerca + 7 && Math.abs(otros[i].lateral - q) < 2.15) libre = false;
          }
          if (!libre) continue;
          // Prefiere el lado cercano a su línea y no cambia de idea a mitad de maniobra.
          const c = Math.abs(q - deseo) + Math.abs(q - lateral) * 0.7 - (this.lado === lado ? 2.2 : 0);
          if (c < costo) {
            costo = c;
            elegido = q;
            this.lado = lado;
          }
        }
      }
      const separado = Math.abs(rival.lateral - lateral);
      if (Number.isNaN(elegido)) {
        this.lado = 0;
        this.limiteTrafico = Math.max(2, rival.velocidad + (cerca - 6.6) * 0.55);
      } else {
        deseo = elegido;
        // Mientras no haya hueco lateral, no se le echa encima.
        if (separado < 2.05) this.limiteTrafico = Math.max(3, rival.velocidad + (cerca - 5.4) * 0.95);
      }
    } else this.lado = 0;

    // Al costado: deja siempre el ancho de un auto.
    for (let i = 0; i < otros.length; i++) {
      if (i === yo) continue;
      const o = otros[i];
      const d = p.separacion(s, o.s);
      if (d < -5 || d > 5.2 || Math.abs(o.lateral - lateral) > 4.5) continue;
      const lado = lateral >= o.lateral ? 1 : -1;
      const minimo = o.lateral + lado * 2.3;
      if ((deseo - minimo) * lado < 0) deseo = minimo;
      if (Math.abs(deseo) > borde) {
        // Sin espacio para los dos: cede el que va más atrás.
        deseo = acotar(deseo, -borde, borde);
        if (d > 0) this.limiteTrafico = Math.min(this.limiteTrafico, Math.max(4, o.velocidad - 2));
      }
    }

    // Defensa en recta: un solo movimiento, corto, hacia el lado por donde llega el perseguidor.
    if (!rival && Math.abs(p.valor(p.curvatura, s + 40)) < 0.004) {
      for (let i = 0; i < otros.length; i++) {
        if (i === yo || otros[i].enRecarga) continue;
        const d = p.separacion(s, otros[i].s);
        if (d > -17 && d < -6.5 && otros[i].velocidad > vel + 0.8) deseo += acotar(otros[i].lateral - deseo, -1.5, 1.5) * this.caracter.agresividad;
      }
    }
    this.objetivo = acotar(deseo, -borde, borde);
  }

  conducir(v: Vehiculo, m: Mandos, s: number, lateral: number, vuelta: number, otros: readonly Visible[], yo: number, dt: number): void {
    const p = this.pista;
    if (vuelta !== this.vueltaPrevia) this.planificar(vuelta, v);
    const vel = Math.max(3, v.velocidad);
    if (this.errorEn > 0 && s > this.errorEn && s < this.errorEn + 40 && Math.abs(p.valor(p.curvatura, s + vel)) > 0.012) {
      this.errorHasta = s + 55;
      this.errorEn = -1;
    }
    if (this.errorHasta > 0 && (s > this.errorHasta || s < this.errorHasta - 120)) this.errorHasta = -1;
    this.decidirParada(v, s, otros, yo);

    this.espera -= dt;
    if (this.espera <= 0) {
      this.espera = 0.05;
      this.mirarTrafico(v, s, lateral, otros, yo);
    }
    let meta = this.objetivo;
    let limite = Math.min(p.valor(this.perfil, s + vel * 0.1), p.valor(this.perfil, s + vel * 0.28) + 1.5);
    if (this.errorHasta > 0) limite *= 1.09;
    // Fuera de la trazada la curva es más cerrada de lo previsto.
    limite *= 1 - 0.02 * Math.min(4, Math.abs(lateral - p.valor(this.linea, s))) * Math.min(1, Math.abs(p.valor(p.curvatura, s + 8)) * 50);
    limite = Math.min(limite, this.limiteTrafico);

    if (this.parada >= 0) {
      const { desde, hasta } = p.datos.recarga;
      const falta = p.separacion(s, this.parada);
      const entrada = p.separacion(s, desde);
      const lleno = v.combustible >= Math.min(1, this.gastoVuelta * this.vueltasRestantes * 1.15);
      if (entrada > 0) {
        limite = Math.min(limite, Math.sqrt(16 * 16 + 2 * 6.2 * (entrada + 26)));
        if (entrada < 60) meta = -p.medio + 1.5;
      } else if (s < hasta - 20 && s < p.longitud / 2) {
        const dentro = p.valor(p.carril, s + 6);
        const quieto = falta > -3 && !lleno;
        meta = -p.medio + 1.5 + (p.lateralRecarga(quieto && falta < 24 ? 1 : 0) + p.medio - 1.5) * dentro;
        limite = Math.min(s > hasta - 60 ? 30 : 16, quieto ? Math.sqrt(2 * 3.4 * Math.max(0, falta)) : 99);
        // Respeta al que está justo delante en el carril.
        for (let i = 0; i < otros.length; i++) {
          if (i === yo || Math.abs(otros[i].lateral - lateral) > 2.1) continue;
          const d = p.separacion(s, otros[i].s);
          if (d > 0.5 && d < 16) limite = Math.min(limite, Math.max(0, otros[i].velocidad + (d - 6) * 0.8));
        }
        if (quieto && falta < 0.8) limite = 0;
      } else if (s < p.longitud / 2) this.parada = -1;
    }

    // Persigue un punto por delante sobre la línea deseada.
    const mira = 4.5 + vel * 0.4;
    const q = s + mira;
    const enLinea = this.parada >= 0 || this.lado !== 0 ? meta : meta + (p.valor(this.linea, q) - p.valor(this.linea, s + 6 + vel * 0.55)) * 0.8;
    const cambio = acotar(enLinea - lateral, -(1.1 + mira * 0.24), 1.1 + mira * 0.24);
    const l = lateral + cambio;
    const px = p.valor(p.x, q) + p.valor(p.tz, q) * l - v.pos[0];
    const pz = p.valor(p.z, q) - p.valor(p.tx, q) * l - v.pos[2];
    const izquierda = px * v.m[0] + pz * v.m[2];
    const adelante = px * v.m[6] + pz * v.m[8];
    const curva = (2 * izquierda) / Math.max(4, izquierda * izquierda + adelante * adelante);
    const d = v.datos;
    const angulo = Math.atan(curva * d.batalla * (1 + 0.0016 * vel * vel));
    const util = Math.min(d.direccion.anguloMaximo, d.neumatico.derivaPico * 1.12 + Math.atan((d.batalla * 11) / Math.max(20, vel * vel)));
    m.direccion = adelante < 0 ? -Math.sign(izquierda || 1) : acotar(-angulo / util, -1, 1);

    const error = limite - v.velocidad;
    m.acelerador = limite <= 0 ? 0 : acotar(error * 0.55 + 0.12, 0, 1);
    m.freno = limite <= 0 ? 0.6 : acotar(-error * 0.3 - 0.08, 0, 1);
    m.frenoMano = limite <= 0 && v.velocidad < 0.6;
    // Detenido, el freno pondría marcha atrás: basta el freno de mano.
    if (m.frenoMano) m.freno = 0;
    m.turbo = this.parada < 0 && error > 7 && v.energia > 0.3 && Math.abs(m.direccion) < 0.35 && this.caracter.agresividad > this.azarFijo;
  }
}
