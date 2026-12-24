import { CONFIG_BASE, type ConfigEscena } from './escena-config';
import { VentanaCuadros, type Resumen } from './estadisticas';

export interface CasoBarrido {
  nombre: string;
  cambio: Partial<ConfigEscena>;
}

/** Cada caso cambia un solo factor respecto de la base. La base se repite al final para detectar calentamiento. */
export const CASOS_BARRIDO: readonly CasoBarrido[] = [
  { nombre: 'Base', cambio: {} },
  { nombre: 'Resolución 1x', cambio: { densidad: 1 } },
  { nombre: 'Resolución 1,5x', cambio: { densidad: 1.5 } },
  { nombre: 'Resolución 3x', cambio: { densidad: 3 } },
  { nombre: 'Sin sombras', cambio: { sombras: 0 } },
  { nombre: 'Sombras 1024', cambio: { sombras: 1024 } },
  { nombre: 'Pintura estándar', cambio: { pintura: 'estandar' } },
  { nombre: 'Pintura sin escamas', cambio: { pintura: 'fisica' } },
  { nombre: 'Un solo auto', cambio: { autos: 1 } },
  { nombre: 'Sin vegetación', cambio: { vegetacion: 0 } },
  { nombre: 'Vegetación x3', cambio: { vegetacion: 3 } },
  { nombre: '+100 objetos', cambio: { objetosExtra: 100 } },
  { nombre: '+300 objetos', cambio: { objetosExtra: 300 } },
  { nombre: 'CPU artificial +3 ms', cambio: { cargaCpu: 3 } },
  { nombre: 'CPU artificial +6 ms', cambio: { cargaCpu: 6 } },
  { nombre: 'Base repetida', cambio: {} },
];

export interface ResultadoCaso {
  nombre: string;
  config: ConfigEscena;
  resumen: Resumen;
  drawCalls: number;
  triangulos: number;
  /** Cuadro completo esperando a la GPU, sin sincronía vertical (ms). Aproxima el margen real. */
  cuadroForzadoMs: number;
}

export interface TramoResistencia {
  minuto: number;
  resumen: Resumen;
  densidad: number;
}

export interface Medidor {
  aplicar(config: ConfigEscena, resolucionDinamica: boolean): void;
  /** Dibuja varios cuadros seguidos esperando a la GPU y devuelve ms por cuadro. */
  medirForzado(cuadros: number): number;
  contadores(): { drawCalls: number; triangulos: number; densidad: number };
}

export interface Duraciones {
  calentamiento: number;
  medicion: number;
  resistencia: number;
  tramo: number;
  cuadrosForzados: number;
}

export const DURACIONES: Duraciones = {
  calentamiento: 2,
  medicion: 7,
  resistencia: 600,
  tramo: 30,
  cuadrosForzados: 20,
};

const CAPACIDAD = 60 * 60;

/** Recorre todos los casos. Una interrupción repite el caso en curso. */
export class Barrido {
  readonly resultados: ResultadoCaso[] = [];
  interrupciones = 0;
  terminado = false;
  private indice = 0;
  private transcurrido = 0;
  private readonly ventana = new VentanaCuadros(CAPACIDAD);

  constructor(
    private readonly medidor: Medidor,
    private readonly duraciones: Duraciones = DURACIONES,
    private readonly casos: readonly CasoBarrido[] = CASOS_BARRIDO,
  ) {
    this.empezarCaso();
  }

  get avance(): number {
    return this.terminado ? 1 : this.indice / this.casos.length;
  }

  get etiqueta(): string {
    return this.terminado ? 'Terminado' : `${this.indice + 1}/${this.casos.length} · ${this.casos[this.indice].nombre}`;
  }

  private empezarCaso(): void {
    this.transcurrido = 0;
    this.ventana.vaciar();
    this.medidor.aplicar({ ...CONFIG_BASE, ...this.casos[this.indice].cambio }, false);
  }

  interrumpir(): void {
    if (this.terminado) return;
    this.interrupciones++;
    this.empezarCaso();
  }

  cuadro(intervaloMs: number, cpuMs: number): void {
    if (this.terminado) return;
    this.transcurrido += intervaloMs / 1000;
    if (this.transcurrido <= this.duraciones.calentamiento) return;
    this.ventana.agregar(intervaloMs, cpuMs);
    if (this.transcurrido < this.duraciones.calentamiento + this.duraciones.medicion) return;

    const { drawCalls, triangulos } = this.medidor.contadores();
    const caso = this.casos[this.indice];
    this.resultados.push({
      nombre: caso.nombre,
      config: { ...CONFIG_BASE, ...caso.cambio },
      resumen: this.ventana.resumir(),
      drawCalls,
      triangulos,
      cuadroForzadoMs: this.medidor.medirForzado(this.duraciones.cuadrosForzados),
    });
    this.indice++;
    if (this.indice >= this.casos.length) this.terminado = true;
    else this.empezarCaso();
  }
}

/** Escena base continua con resolución dinámica, para ver el efecto del calor. */
export class Resistencia {
  readonly tramos: TramoResistencia[] = [];
  interrupciones = 0;
  terminado = false;
  private total = 0;
  private enTramo = 0;
  private readonly ventana = new VentanaCuadros(CAPACIDAD);

  constructor(
    private readonly medidor: Medidor,
    private readonly duraciones: Duraciones = DURACIONES,
  ) {
    medidor.aplicar({ ...CONFIG_BASE }, true);
  }

  get avance(): number {
    return this.terminado ? 1 : Math.min(1, this.total / this.duraciones.resistencia);
  }

  get etiqueta(): string {
    const faltan = Math.max(0, Math.ceil(this.duraciones.resistencia - this.total));
    return `Faltan ${Math.floor(faltan / 60)}:${String(faltan % 60).padStart(2, '0')}`;
  }

  /** El tiempo en pausa no cuenta; solo queda anotado que hubo un corte. */
  interrumpir(): void {
    if (!this.terminado) this.interrupciones++;
  }

  cuadro(intervaloMs: number, cpuMs: number): void {
    if (this.terminado) return;
    this.total += intervaloMs / 1000;
    this.enTramo += intervaloMs / 1000;
    this.ventana.agregar(intervaloMs, cpuMs);
    const fin = this.total >= this.duraciones.resistencia;
    if (this.enTramo >= this.duraciones.tramo || fin) {
      this.tramos.push({
        minuto: this.total / 60,
        resumen: this.ventana.resumir(),
        densidad: this.medidor.contadores().densidad,
      });
      this.ventana.vaciar();
      this.enTramo = 0;
    }
    if (fin) this.terminado = true;
  }
}
