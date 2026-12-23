import { type Puntero, Punteros } from '../entrada/punteros';
import type { RegistroTactil } from '../rendimiento/registro';
import { crear, numero } from './dom';

const MAX_DEDOS = 10;
const RADIO_ZONA = 44;
/** Posiciones relativas de las zonas: las esquinas y bordes donde iOS puede robar el toque. */
const ZONAS: readonly (readonly [nombre: string, x: number, y: number])[] = [
  ['Superior izquierda', 0, 0], ['Superior centro izquierda', 0.3, 0], ['Superior centro derecha', 0.7, 0], ['Superior derecha', 1, 0],
  ['Izquierda', 0, 0.5], ['Derecha', 1, 0.5],
  ['Inferior izquierda', 0, 1], ['Inferior centro izquierda', 0.25, 1], ['Inferior centro', 0.5, 1], ['Inferior centro derecha', 0.75, 1], ['Inferior derecha', 1, 1],
];

export class PantallaTactil {
  private punteros: Punteros | undefined;
  private readonly circulos: HTMLElement[] = [];
  private readonly libres: number[] = [];
  private readonly asignado = new Map<number, { circulo: number; zona: number }>();
  private readonly zonas: { nodo: HTMLElement; x: number; y: number }[] = [];
  private readonly texto = crear('pre');
  private registro = PantallaTactil.vacio();
  private sumaLatencia = 0;
  private muestras = 0;

  constructor(
    private readonly raiz: HTMLElement,
    private readonly alSalir: (r: RegistroTactil) => void,
  ) {}

  private static vacio(): RegistroTactil {
    return {
      maximoSimultaneo: 0,
      toques: 0,
      cancelados: [],
      latenciaMediaMs: 0,
      latenciaMaximaMs: 0,
      zonas: ZONAS.map(([nombre]) => ({ nombre, tocada: false, canceladas: 0 })),
    };
  }

  abrir(): void {
    this.registro = PantallaTactil.vacio();
    this.sumaLatencia = this.muestras = 0;
    this.circulos.length = this.libres.length = this.zonas.length = 0;
    this.asignado.clear();
    const centro = crear('div', 'centro');
    const salir = crear('button', '', 'Guardar y salir');
    salir.addEventListener('click', () => this.cerrar());
    centro.append(crear('h2', '', 'Toca cada círculo'), crear('p', '', 'Luego apoya tres dedos y muévelos a la vez.'), this.texto, salir);
    this.raiz.replaceChildren(crear('div', 'segura'), centro);
    for (let i = 0; i < ZONAS.length; i++) {
      const nodo = crear('div', 'zona');
      this.zonas.push({ nodo, x: 0, y: 0 });
      this.raiz.append(nodo);
    }
    for (let i = 0; i < MAX_DEDOS; i++) {
      const nodo = crear('div', 'dedo');
      nodo.hidden = true;
      this.circulos.push(nodo);
      this.libres.push(MAX_DEDOS - 1 - i);
      this.raiz.append(nodo);
    }
    this.ubicarZonas();
    this.punteros = new Punteros(this.raiz, {
      inicio: (p, e) => this.alTocar(p, e),
      mueve: (p) => this.mover(p),
      fin: (p, motivo) => this.alTerminar(p, motivo),
    });
    this.escribir();
  }

  ubicarZonas(): void {
    const margen = 28;
    this.zonas.forEach((zona, i) => {
      const [, x, y] = ZONAS[i];
      zona.x = margen + x * (this.raiz.clientWidth - margen * 2);
      zona.y = margen + y * (this.raiz.clientHeight - margen * 2);
      zona.nodo.style.left = `${zona.x - 26}px`;
      zona.nodo.style.top = `${zona.y - 26}px`;
    });
  }

  private zonaEn(x: number, y: number): number {
    return this.zonas.findIndex((z) => Math.hypot(z.x - x, z.y - y) <= RADIO_ZONA);
  }

  private alTocar(p: Puntero, e: PointerEvent): void {
    const r = this.registro;
    const latencia = Math.max(0, performance.now() - e.timeStamp);
    this.sumaLatencia += latencia;
    this.muestras++;
    r.latenciaMediaMs = this.sumaLatencia / this.muestras;
    r.latenciaMaximaMs = Math.max(r.latenciaMaximaMs, latencia);
    r.toques++;
    r.maximoSimultaneo = Math.max(r.maximoSimultaneo, this.punteros?.activos.size ?? 1);
    const zona = this.zonaEn(p.x, p.y);
    if (zona >= 0) {
      r.zonas[zona].tocada = true;
      this.zonas[zona].nodo.classList.add('tocada');
    }
    const circulo = this.libres.pop();
    if (circulo !== undefined) {
      this.asignado.set(p.id, { circulo, zona });
      this.circulos[circulo].hidden = false;
      this.mover(p);
    }
    this.escribir();
  }

  private mover(p: Puntero): void {
    const a = this.asignado.get(p.id);
    if (a) this.circulos[a.circulo].style.transform = `translate(${p.x}px, ${p.y}px)`;
  }

  private alTerminar(p: Puntero, motivo: string): void {
    const a = this.asignado.get(p.id);
    if (a) {
      this.asignado.delete(p.id);
      this.libres.push(a.circulo);
      this.circulos[a.circulo].hidden = true;
    }
    if (motivo !== 'soltado') {
      this.registro.cancelados.push({ x: Math.round(p.xInicial), y: Math.round(p.yInicial), tipo: motivo });
      if (a && a.zona >= 0) {
        this.registro.zonas[a.zona].canceladas++;
        this.zonas[a.zona].nodo.classList.add('cancelada');
      }
    }
    this.escribir();
  }

  private escribir(): void {
    const r = this.registro;
    const listas = r.zonas.filter((z) => z.tocada).length;
    this.texto.textContent =
      `Zonas ${listas}/${r.zonas.length}   Dedos ${this.punteros?.activos.size ?? 0} (máx. ${r.maximoSimultaneo})\n` +
      `Cancelados ${r.cancelados.length}   Latencia ${numero(r.latenciaMediaMs)} ms (máx. ${numero(r.latenciaMaximaMs)})`;
  }

  private cerrar(): void {
    // Se copia antes de destruir: el dedo que pulsa "salir" no es una cancelación.
    const resultado = structuredClone(this.registro);
    this.punteros?.destruir();
    this.punteros = undefined;
    this.raiz.replaceChildren();
    this.alSalir(resultado);
  }
}
