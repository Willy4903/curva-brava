import { Pista } from '../circuito/pista';
import type { DatosAuto, DatosCircuito } from '../datos/esquemas';
import { densidadAire } from '../fisica/atmosfera';
import { DT_FISICA } from '../fisica/paso-fijo';
import { Suelo } from '../fisica/superficie';
import { type Ayudas, AYUDAS_COMPLETAS, crearMandos, type Mandos, Vehiculo } from '../fisica/vehiculo';
import { PilotoAutomatico } from '../ia/piloto-automatico';
import { Cronometro, type Evento } from './cronometro';
import { recargarTurbo } from './turbo';

/** Estado de un auto en los dos últimos pasos, para interpolar el dibujo. */
export class AutoEnPista {
  readonly mandos: Mandos = crearMandos();
  readonly previaPos = new Float64Array(3);
  readonly previaRot = new Float64Array(4);
  readonly piloto: PilotoAutomatico;

  constructor(
    readonly vehiculo: Vehiculo,
    pista: Pista,
    /** El jugador conduce con sus mandos; los demás, con el piloto automático. */
    public automatico: boolean,
  ) {
    this.piloto = new PilotoAutomatico(pista, 0.84, true);
  }

  recordar(): void {
    this.previaPos.set(this.vehiculo.pos);
    this.previaRot.set(this.vehiculo.rot);
  }
}

/** Une física, pista y cronómetro. No conoce el render ni el navegador. */
export class Sesion {
  readonly pista: Pista;
  readonly autos: AutoEnPista[] = [];
  readonly cronometro: Cronometro;
  ayudas: Ayudas = { ...AYUDAS_COMPLETAS };
  /** Autos que se simulan; el primero es el del jugador. */
  activos = 1;
  /** Segundos que faltan para la partida; los autos están retenidos. */
  cuenta = 0;
  tiempo = 0;
  /** Último evento de cronómetro sin atender por la interfaz. */
  evento: Evento = 'nada';
  /** Mayor golpe desde la última lectura, en m/s. */
  golpe = 0;
  private atascado = 0;

  constructor(
    datosAuto: DatosAuto,
    readonly circuito: DatosCircuito,
  ) {
    this.pista = new Pista(circuito);
    const densidad = densidadAire(circuito.altitud, circuito.temperatura);
    for (let i = 0; i < 6; i++) this.autos.push(new AutoEnPista(new Vehiculo(datosAuto, densidad), this.pista, true));
    this.cronometro = new Cronometro(this.pista.longitud, circuito.sectores);
    this.formar();
  }

  get jugador(): AutoEnPista {
    return this.autos[0];
  }

  /** Coloca los autos antes de la meta, en dos filas. */
  formar(separacion = 11): void {
    this.autos.forEach((a, i) => {
      a.piloto.lateral = i === 0 ? 0 : (i % 2 ? 1 : -1) * 2.6;
      this.colocar(a, this.pista.longitud - 24 + (i === 0 ? 0 : (i + 1) * separacion * 0.5), a.piloto.lateral);
      a.vehiculo.energia = 1;
      Object.assign(a.mandos, crearMandos());
    });
    Object.assign(this.cronometro, new Cronometro(this.pista.longitud, this.circuito.sectores));
    this.tiempo = 0;
    this.atascado = 0;
    this.evento = 'nada';
  }

  colocar(a: AutoEnPista, s: number, lateral: number): void {
    const p = this.pista;
    const q = p.normalizar(s);
    a.vehiculo.colocar(p.valor(p.x, q) + p.valor(p.tz, q) * lateral, p.valor(p.z, q) - p.valor(p.tx, q) * lateral, p.valor(p.tx, q), p.valor(p.tz, q), p, q);
    a.recordar();
  }

  /** Devuelve al jugador al centro de la pista. Anula la vuelta en curso. */
  reubicar(): void {
    const v = this.jugador.vehiculo;
    this.colocar(this.jugador, v.ruedas[0].contacto.s, 0);
    this.cronometro.anular();
    this.atascado = 0;
  }

  paso(): void {
    this.tiempo += DT_FISICA;
    this.cuenta = Math.max(0, this.cuenta - DT_FISICA);
    const retenido = this.cuenta > 0;
    for (let i = 0; i < this.activos; i++) {
      const a = this.autos[i];
      const v = a.vehiculo;
      a.recordar();
      if (a.automatico && !retenido) a.piloto.conducir(v, a.mandos);
      const mano = a.mandos.frenoMano;
      const freno = a.mandos.freno;
      if (retenido) {
        a.mandos.frenoMano = true;
        a.mandos.freno = 0;
      }
      v.avanzar(DT_FISICA, a.mandos, i === 0 ? this.ayudas : AYUDAS_COMPLETAS, this.pista);
      if (retenido) {
        // Retenido en la parrilla: el motor puede acelerar, pero el auto no se mueve.
        v.vel[0] = v.vel[2] = 0;
        a.mandos.frenoMano = mano;
        a.mandos.freno = freno;
      }
      recargarTurbo(v, DT_FISICA);
    }
    const v = this.jugador.vehiculo;
    this.golpe = Math.max(this.golpe, v.golpe);
    const s = v.ruedas[0].contacto.s;
    const fuera = v.ruedas.every((r) => r.suelo === Suelo.Tierra || r.suelo === Suelo.Cesped);
    const e = this.cronometro.avanzar(DT_FISICA, s, fuera);
    if (e !== 'nada') this.evento = e;
    // Volcado o clavado contra un muro: vuelve solo a la pista.
    const volcado = v.m[4] < 0.35;
    this.atascado = volcado ? this.atascado + DT_FISICA : 0;
    if (this.atascado > 2) this.reubicar();
  }
}
