import type { Mandos } from '../fisica/vehiculo';
import type { Partida } from '../guardado';
import { type Puntero, Punteros } from './punteros';

/** Recorrido del dedo, en píxeles, para girar todo el volante. */
const RECORRIDO_VOLANTE = 92;
const RECORRIDO_PEDAL = 95;

export const CONTROLES_MOVIBLES = ['volante', 'izquierda', 'derecha', 'freno', 'gas', 'turbo', 'mano', 'subir', 'bajar'] as const;

/** Curva de respuesta: suave cerca del centro y completa al final. */
export function curvaDireccion(v: number, zonaMuerta: number, sensibilidad: number): number {
  const a = Math.abs(v);
  if (a <= zonaMuerta) return 0;
  const t = Math.min(1, ((a - zonaMuerta) / (1 - zonaMuerta)) * sensibilidad);
  return Math.sign(v) * (0.55 * t + 0.45 * t * t);
}

/** Ángulo de giro del teléfono como volante, en grados, a partir de la gravedad y la orientación de la pantalla. */
export function anguloInclinacion(beta: number, gamma: number, orientacion: number): number {
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  // Componentes de la gravedad en los ejes del teléfono.
  const gx = Math.cos(b) * Math.sin(g);
  const gy = -Math.sin(b);
  const o = ((orientacion % 360) + 360) % 360;
  const [x, y] = o === 90 ? [-gy, gx] : o === 270 ? [gy, -gx] : o === 180 ? [-gx, -gy] : [gx, gy];
  return (Math.atan2(x, Math.max(0.15, Math.abs(y))) * 180) / Math.PI;
}

interface Dedo {
  control: string;
  valor: number;
}

/** Reúne toque, inclinación, teclado y mando en los mandos del vehículo. */
export class Controles {
  /** Pulsaciones puntuales que atiende la interfaz. */
  alPausar: () => void = () => undefined;
  alCambiarCamara: () => void = () => undefined;
  alReubicar: () => void = () => undefined;
  activo = false;
  private readonly dedos = new Map<number, Dedo>();
  private readonly teclas = new Set<string>();
  private readonly botones = new Map<string, HTMLElement>();
  private readonly perilla: HTMLElement;
  private direccionTeclado = 0;
  private gasTeclado = 0;
  private frenoTeclado = 0;
  private inclinacion = 0;
  private centro: number | undefined;
  private escuchaInclinacion = false;
  private mandoPrevio: boolean[] = [];

  constructor(
    private readonly raiz: HTMLElement,
    private readonly partida: Partida,
  ) {
    for (const b of raiz.querySelectorAll<HTMLElement>('[data-control]')) this.botones.set(b.dataset.control!, b);
    this.perilla = raiz.querySelector<HTMLElement>('.aro')!;
    new Punteros(raiz, { inicio: (p, e) => this.alTocar(p, e), mueve: (p) => this.alMover(p), fin: (p) => this.alSoltar(p) });
    window.addEventListener('keydown', (e) => this.alTeclear(e, true));
    window.addEventListener('keyup', (e) => this.alTeclear(e, false));
    window.addEventListener('blur', () => this.teclas.clear());
    this.aplicarAjustes();
  }

  aplicarAjustes(): void {
    const p = this.partida;
    this.raiz.dataset.esquema = p.controles;
    this.raiz.dataset.manual = String(p.manual);
    this.raiz.style.setProperty('--tam', String(p.tamano));
    this.raiz.style.setProperty('--opa', String(p.opacidad));
    for (const [k, b] of this.botones) {
      const q = p.posiciones[k];
      b.style.translate = q ? `${q.x}px ${q.y}px` : '';
    }
  }

  soltarTodo(): void {
    this.dedos.clear();
    this.teclas.clear();
    this.direccionTeclado = this.gasTeclado = this.frenoTeclado = 0;
    for (const b of this.botones.values()) {
      b.classList.remove('activo');
      b.style.setProperty('--v', '0');
    }
    this.perilla.style.rotate = '0deg';
  }

  private alTocar(p: Puntero, e: PointerEvent): void {
    if (!this.activo) return;
    const b = (e.target as Element).closest<HTMLElement>('[data-control]');
    const control = b?.dataset.control;
    if (!b || !control) return;
    const d: Dedo = { control, valor: control === 'gas' ? 0.62 : control === 'freno' ? 0.5 : control === 'volante' ? 0 : 1 };
    this.dedos.set(p.id, d);
    b.classList.add('activo');
    if (control === 'subir') this.pulso('subir');
    if (control === 'bajar') this.pulso('bajar');
    this.pintar(d);
  }

  private alMover(p: Puntero): void {
    const d = this.dedos.get(p.id);
    if (!d) return;
    if (d.control === 'volante') {
      const r = RECORRIDO_VOLANTE / this.partida.sensibilidad;
      d.valor = Math.max(-1, Math.min(1, (p.x - p.xInicial) / r));
      // Si el dedo se pasa del tope, el centro lo sigue: al volver responde de inmediato.
      const exceso = p.x - p.xInicial - d.valor * r;
      p.xInicial += exceso;
    } else if (d.control === 'gas' || d.control === 'freno') {
      const base = d.control === 'gas' ? 0.62 : 0.5;
      d.valor = Math.max(0.12, Math.min(1, base + (p.yInicial - p.y) / RECORRIDO_PEDAL));
      // Deslizar de un pedal al otro cambia de pedal sin levantar el dedo.
      const b = document.elementFromPoint(p.x, p.y)?.closest<HTMLElement>('[data-control]')?.dataset.control;
      if ((b === 'gas' || b === 'freno') && b !== d.control) {
        this.botones.get(d.control)!.classList.remove('activo');
        this.botones.get(d.control)!.style.setProperty('--v', '0');
        d.control = b;
        p.yInicial = p.y;
        this.botones.get(b)!.classList.add('activo');
      }
    }
    this.pintar(d);
  }

  private alSoltar(p: Puntero): void {
    const d = this.dedos.get(p.id);
    if (!d) return;
    this.dedos.delete(p.id);
    if ([...this.dedos.values()].some((o) => o.control === d.control)) return;
    const b = this.botones.get(d.control)!;
    b.classList.remove('activo');
    b.style.setProperty('--v', '0');
    if (d.control === 'volante') this.perilla.style.rotate = '0deg';
  }

  private pintar(d: Dedo): void {
    if (d.control === 'volante') this.perilla.style.rotate = `${d.valor * 110}deg`;
    else this.botones.get(d.control)!.style.setProperty('--v', d.valor.toFixed(2));
  }

  private readonly pulsos = new Set<string>();
  private pulso(n: string): void {
    this.pulsos.add(n);
  }

  private alTeclear(e: KeyboardEvent, baja: boolean): void {
    if (!this.activo) return;
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    if (!baja) {
      this.teclas.delete(e.code);
      return;
    }
    if (e.repeat) return;
    this.teclas.add(e.code);
    if (e.code === 'KeyE') this.pulso('subir');
    if (e.code === 'KeyQ') this.pulso('bajar');
    if (e.code === 'KeyC') this.alCambiarCamara();
    if (e.code === 'KeyR') this.alReubicar();
    if (e.code === 'Escape' || e.code === 'KeyP') this.alPausar();
  }

  /** Debe llamarse dentro de un toque: iOS solo muestra el permiso con un gesto del usuario. */
  async pedirInclinacion(): Promise<boolean> {
    if (typeof DeviceOrientationEvent === 'undefined') return false;
    const con = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<PermissionState> };
    try {
      if (typeof con.requestPermission === 'function' && (await con.requestPermission()) !== 'granted') return false;
    } catch {
      return false;
    }
    if (!this.escuchaInclinacion) {
      this.escuchaInclinacion = true;
      window.addEventListener('deviceorientation', (e) => {
        if (e.beta === null || e.gamma === null) return;
        const o = typeof screen.orientation?.angle === 'number' ? screen.orientation.angle : Number((window as { orientation?: number }).orientation ?? 0);
        this.inclinacion = anguloInclinacion(e.beta, e.gamma, o);
        this.centro ??= this.inclinacion;
      });
    }
    return true;
  }

  /** Toma la posición actual del teléfono como centro del volante. */
  calibrar(): void {
    this.centro = this.escuchaInclinacion ? this.inclinacion : undefined;
  }

  get inclinacionLista(): boolean {
    return this.centro !== undefined;
  }

  /** Escribe los mandos del siguiente paso de física. */
  leer(m: Mandos, dt: number): void {
    const { teclas: t, partida: p } = this;
    const tecla = (...c: string[]) => c.some((k) => t.has(k));
    // Teclado progresivo: tarda en llegar al tope y vuelve más rápido al centro.
    const lado = (tecla('ArrowRight', 'KeyD') ? 1 : 0) - (tecla('ArrowLeft', 'KeyA') ? 1 : 0);
    const ritmo = lado === 0 || Math.sign(this.direccionTeclado) === -lado ? 7.5 : 3.1;
    this.direccionTeclado += Math.max(-ritmo * dt, Math.min(ritmo * dt, lado - this.direccionTeclado));
    const rampa = (v: number, a: boolean, s: number) => Math.max(0, Math.min(1, v + (a ? s : -9) * dt));
    this.gasTeclado = rampa(this.gasTeclado, tecla('ArrowUp', 'KeyW'), 5);
    this.frenoTeclado = rampa(this.frenoTeclado, tecla('ArrowDown', 'KeyS'), 4.5);
    let direccion = this.direccionTeclado;
    let gas = this.gasTeclado;
    let freno = this.frenoTeclado;
    let mano = tecla('Space');
    let turbo = tecla('ShiftLeft', 'ShiftRight', 'KeyN');

    let flechas = 0;
    for (const d of this.dedos.values()) {
      if (d.control === 'volante') direccion += curvaDireccion(d.valor, p.zonaMuerta, 1);
      else if (d.control === 'izquierda') flechas--;
      else if (d.control === 'derecha') flechas++;
      else if (d.control === 'gas') gas = Math.max(gas, d.valor);
      else if (d.control === 'freno') freno = Math.max(freno, d.valor);
      else if (d.control === 'turbo') turbo = true;
      else if (d.control === 'mano') mano = true;
    }
    if (p.controles === 'botones') {
      const r = flechas === 0 ? 8 : 3.4 * p.sensibilidad;
      this.flechas += Math.max(-r * dt, Math.min(r * dt, flechas - this.flechas));
      direccion += this.flechas;
    } else this.flechas = 0;
    if (p.controles === 'inclinacion' && this.centro !== undefined) direccion += curvaDireccion((this.inclinacion - this.centro) / 32, p.zonaMuerta, p.sensibilidad);

    const g = this.leerMando();
    if (g) {
      direccion += curvaDireccion(g.axes[0] ?? 0, Math.max(0.08, p.zonaMuerta), 1);
      gas = Math.max(gas, g.buttons[7]?.value ?? 0);
      freno = Math.max(freno, g.buttons[6]?.value ?? 0);
      mano ||= !!g.buttons[1]?.pressed;
      turbo ||= !!g.buttons[0]?.pressed;
    }
    m.direccion = Math.max(-1, Math.min(1, direccion));
    m.acelerador = gas;
    m.freno = freno;
    m.frenoMano = mano;
    m.turbo = turbo;
    // Los pulsos se conservan hasta que el vehículo los consume.
    if (this.pulsos.delete('subir')) m.subir = true;
    if (this.pulsos.delete('bajar')) m.bajar = true;
  }
  private flechas = 0;

  private leerMando(): Gamepad | undefined {
    const g = [...(navigator.getGamepads?.() ?? [])].find((x) => x?.connected);
    if (!g) return undefined;
    const acciones: [number, () => void][] = [[5, () => this.pulso('subir')], [4, () => this.pulso('bajar')], [3, () => this.alCambiarCamara()], [8, () => this.alReubicar()], [9, () => this.alPausar()]];
    for (const [i, f] of acciones) {
      const v = !!g.buttons[i]?.pressed;
      if (v && !this.mandoPrevio[i]) f();
      this.mandoPrevio[i] = v;
    }
    return g;
  }
}
