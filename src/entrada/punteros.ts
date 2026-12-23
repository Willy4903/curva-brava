export interface Puntero {
  id: number;
  x: number;
  y: number;
  xInicial: number;
  yInicial: number;
}

export type MotivoFin = 'soltado' | 'cancelado' | 'perdido';

export interface OyentePunteros {
  inicio?(p: Puntero, evento: PointerEvent): void;
  mueve?(p: Puntero, evento: PointerEvent): void;
  fin?(p: Puntero, motivo: MotivoFin): void;
}

/**
 * Lista única de dedos activos. Todo dedo que entra sale exactamente una vez,
 * aunque iOS cancele el toque, la app pierda el foco o la pantalla se bloquee.
 */
export class Punteros {
  readonly activos = new Map<number, Puntero>();
  private readonly control = new AbortController();

  constructor(
    elemento: HTMLElement,
    private readonly oyente: OyentePunteros,
  ) {
    const signal = this.control.signal;
    elemento.addEventListener('pointerdown', (e) => this.alBajar(e), { signal });
    // Mover y soltar se escuchan en window: el dedo puede terminar fuera del elemento.
    window.addEventListener('pointermove', (e) => this.alMover(e), { signal });
    window.addEventListener('pointerup', (e) => this.terminar(e.pointerId, 'soltado', e), { signal });
    window.addEventListener('pointercancel', (e) => this.terminar(e.pointerId, 'cancelado'), { signal });
    window.addEventListener('blur', () => this.soltarTodos(), { signal });
    window.addEventListener('pagehide', () => this.soltarTodos(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.soltarTodos();
    }, { signal });
  }

  private alBajar(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.activos.has(e.pointerId)) this.terminar(e.pointerId, 'perdido');
    const p: Puntero = { id: e.pointerId, x: e.clientX, y: e.clientY, xInicial: e.clientX, yInicial: e.clientY };
    this.activos.set(p.id, p);
    this.oyente.inicio?.(p, e);
  }

  private alMover(e: PointerEvent): void {
    const p = this.activos.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    this.oyente.mueve?.(p, e);
  }

  private terminar(id: number, motivo: MotivoFin, e?: PointerEvent): void {
    const p = this.activos.get(id);
    if (!p) return;
    if (e) {
      p.x = e.clientX;
      p.y = e.clientY;
    }
    this.activos.delete(id);
    this.oyente.fin?.(p, motivo);
  }

  soltarTodos(): void {
    for (const id of [...this.activos.keys()]) this.terminar(id, 'perdido');
  }

  destruir(): void {
    this.soltarTodos();
    this.control.abort();
  }
}
