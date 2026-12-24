import { type PerspectiveCamera, Vector3 } from 'three';
import type { AutoEnPista } from '../carrera/sesion';
import type { AutoVisual } from './auto';

export type ModoCamara = 'persecucion' | 'capo' | 'exhibicion';

/** Cámaras del juego. La de persecución mira hacia donde se mueve el auto, no hacia donde apunta. */
export class ControlCamara {
  modo: ModoCamara = 'exhibicion';
  /** Reduce sacudidas y cambios de campo visual para quien se marea. */
  calma = false;
  private readonly dir = new Vector3(0, 0, 1);
  private readonly ojo = new Vector3();
  private readonly mira = new Vector3();
  private readonly arriba = new Vector3();
  private readonly w = new Vector3();
  private iniciada = false;
  private angulo = 0;
  private sacudida = 0;
  private distancia = 5.4;

  constructor(private readonly camara: PerspectiveCamera) {}

  saltar(): void {
    this.iniciada = false;
  }

  golpear(fuerza: number): void {
    this.sacudida = Math.min(1, this.sacudida + fuerza);
  }

  actualizar(a: AutoEnPista, visual: AutoVisual, dt: number, tiempo: number, altura: (x: number, z: number) => number): void {
    const v = a.vehiculo;
    const g = visual.grupo;
    const c = this.camara;
    this.w.set(0, 0, 1).applyQuaternion(g.quaternion);
    this.arriba.set(0, 1, 0).applyQuaternion(g.quaternion);
    const rapidez = Math.hypot(v.vel[0], v.vel[2]);
    this.sacudida = Math.max(0, this.sacudida - dt * 2.4);
    const tiembla = this.calma ? 0 : this.sacudida * 0.09 + v.presion * 0.008 + Math.max(0, rapidez - 35) * 0.00016;
    let fov: number;

    if (this.modo === 'exhibicion') {
      this.angulo += dt * 0.085;
      const b = 0.72 + Math.sin(this.angulo) * 0.62;
      const r = 6.6 + Math.sin(this.angulo * 0.7) * 0.7;
      const adelante = Math.atan2(this.w.x, this.w.z);
      this.ojo.set(g.position.x + Math.sin(adelante + b) * r, g.position.y + 0.62 + 0.4 * Math.sin(this.angulo * 0.9), g.position.z + Math.cos(adelante + b) * r);
      this.ojo.y = Math.max(this.ojo.y, altura(this.ojo.x, this.ojo.z) + 0.5);
      c.position.copy(this.ojo);
      // El auto queda a la derecha del encuadre: a la izquierda va el menú.
      this.mira.set(g.position.x, g.position.y + 0.12, g.position.z);
      c.up.set(0, 1, 0);
      c.lookAt(this.mira);
      c.translateX(0);
      c.rotateY(c.aspect > 1.2 ? 0.2 : 0);
      fov = 34;
    } else if (this.modo === 'capo') {
      this.ojo.set(0, 0.62, 0.42).applyQuaternion(g.quaternion).add(g.position);
      c.position.copy(this.ojo);
      this.mira.copy(this.ojo).addScaledVector(this.w, 12).addScaledVector(this.arriba, -0.5);
      c.up.copy(this.arriba);
      c.lookAt(this.mira);
      fov = 58 + Math.min(12, rapidez * 0.16);
    } else {
      // Mezcla rumbo y trayectoria: en un derrape se ve el costado del auto y la salida de la curva.
      const mezcla = Math.min(0.65, rapidez / 24);
      this.ojo.set(v.vel[0] / (rapidez || 1), v.vel[1] / (rapidez || 1), v.vel[2] / (rapidez || 1));
      if (v.velocidad < 0) this.ojo.copy(this.w);
      this.ojo.multiplyScalar(mezcla).addScaledVector(this.w, 1 - mezcla).normalize();
      if (!this.iniciada) this.dir.copy(this.ojo);
      this.dir.lerp(this.ojo, 1 - Math.exp(-dt * 6.5)).normalize();
      const d = 5.1 + rapidez * 0.012 + v.presion * 0.55 - Math.min(0.5, Math.max(-0.45, v.gLongitudinal * 0.28));
      this.distancia += (d - this.distancia) * (this.iniciada ? 1 - Math.exp(-dt * 5) : 1);
      this.ojo.copy(g.position).addScaledVector(this.dir, -this.distancia);
      this.ojo.y += 1.42;
      this.ojo.y = Math.max(this.ojo.y, altura(this.ojo.x, this.ojo.z) + 0.7);
      c.position.copy(this.ojo);
      this.mira.copy(g.position).addScaledVector(this.dir, 7);
      this.mira.y += 0.72;
      c.up.set(0, 1, 0);
      c.lookAt(this.mira);
      if (!this.calma) c.rotateZ(v.gLateral * -0.012);
      fov = this.calma ? 54 : 52 + Math.min(14, rapidez * 0.17) + v.presion * 6;
    }
    this.iniciada = true;
    if (tiembla > 0) {
      c.position.x += Math.sin(tiempo * 83) * tiembla;
      c.position.y += Math.sin(tiempo * 71 + 1) * tiembla;
    }
    // En pantallas angostas se abre el campo para no perder los costados.
    const angosta = c.aspect < 1 ? 1 / Math.max(0.5, c.aspect) : 1;
    const meta = Math.min(95, fov * Math.min(1.5, angosta));
    if (Math.abs(meta - c.fov) > 0.02) {
      c.fov += (meta - c.fov) * Math.min(1, dt * 6 + (this.modo === 'exhibicion' ? 1 : 0));
      c.updateProjectionMatrix();
    }
  }
}
