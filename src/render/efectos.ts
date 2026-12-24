import { BufferAttribute, BufferGeometry, DynamicDrawUsage, LineSegments, Mesh, MeshBasicMaterial, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three';
import type { AutoEnPista } from '../carrera/sesion';
import { Suelo } from '../fisica/superficie';
import type { AutoVisual } from './auto';
import { EJES } from './piezas';

const MARCAS = 900;
const PARTICULAS = 320;

/** Marcas de goma en anillo: al llenarse, las nuevas reemplazan a las más viejas. */
export class Marcas {
  readonly malla: Mesh;
  private readonly pos: BufferAttribute;
  private readonly alfa: BufferAttribute;
  private siguiente = 0;
  private readonly ultimo = Array.from({ length: 4 }, () => ({ p: new Vector3(), activo: false, a: 0, lx: 0, lz: 0 }));
  private readonly h = new Vector3();

  constructor() {
    const g = new BufferGeometry();
    this.pos = new BufferAttribute(new Float32Array(MARCAS * 4 * 3), 3).setUsage(DynamicDrawUsage);
    this.alfa = new BufferAttribute(new Float32Array(MARCAS * 4 * 4), 4).setUsage(DynamicDrawUsage);
    const ind = new Uint16Array(MARCAS * 6);
    for (let i = 0; i < MARCAS; i++) ind.set([0, 2, 1, 1, 2, 3].map((k) => k + i * 4), i * 6);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.alfa);
    g.setIndex(new BufferAttribute(ind, 1));
    this.malla = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: 2, toneMapped: false }));
    this.malla.frustumCulled = false;
    this.malla.renderOrder = 1;
  }

  actualizar(a: AutoEnPista, visual: AutoVisual): void {
    for (let i = 0; i < 4; i++) {
      const r = a.vehiculo.ruedas[i];
      const u = this.ultimo[i];
      const duro = r.suelo === Suelo.Asfalto || r.suelo === Suelo.Piano;
      const fuerza = duro ? Math.min(0.62, Math.max(0, (r.uso - 1.15) * 0.3)) : r.carga > 0 ? 0.3 : 0;
      if (fuerza <= 0.03 || Math.abs(a.vehiculo.velocidad) < 1.5) {
        u.activo = false;
        continue;
      }
      const h = visual.huella(i, this.h);
      h.y += 0.035;
      const d = h.distanceTo(u.p);
      if (u.activo && d < 0.32) continue;
      // Perpendicular al avance real de la rueda, no al auto: así la marca del derrape sale oblicua.
      const dx = (h.x - u.p.x) / (d || 1);
      const dz = (h.z - u.p.z) / (d || 1);
      const lx = dz * 0.115;
      const lz = -dx * 0.115;
      if (u.activo && d < 4) {
        const k = this.siguiente * 4;
        this.pos.setXYZ(k, u.p.x + u.lx, u.p.y, u.p.z + u.lz);
        this.pos.setXYZ(k + 1, u.p.x - u.lx, u.p.y, u.p.z - u.lz);
        this.pos.setXYZ(k + 2, h.x + lx, h.y, h.z + lz);
        this.pos.setXYZ(k + 3, h.x - lx, h.y, h.z - lz);
        const c = duro ? 0.015 : 0.13;
        for (let q = 0; q < 4; q++) this.alfa.setXYZW(k + q, c, c * 0.85, c * 0.7, q < 2 ? u.a : fuerza);
        this.siguiente = (this.siguiente + 1) % MARCAS;
        this.pos.needsUpdate = this.alfa.needsUpdate = true;
      }
      u.lx = lx;
      u.lz = lz;
      u.p.copy(h);
      u.a = fuerza;
      u.activo = true;
    }
  }

  limpiar(): void {
    this.alfa.array.fill(0);
    this.alfa.needsUpdate = true;
    for (const u of this.ultimo) u.activo = false;
  }
}

/** Humo, polvo y chispas en una sola nube de puntos. */
export class Particulas {
  readonly puntos: Points;
  private readonly pos = new Float32Array(PARTICULAS * 3);
  private readonly datos = new Float32Array(PARTICULAS * 4);
  private readonly vel = new Float32Array(PARTICULAS * 3);
  private readonly vida = new Float32Array(PARTICULAS);
  private readonly dura = new Float32Array(PARTICULAS);
  /** 0 humo, 1 polvo, 2 chispa. */
  private readonly tipo = new Uint8Array(PARTICULAS);
  private siguiente = 0;
  private semilla = 1;
  private readonly h = new Vector3();
  private readonly uEscala = { value: 500 };
  private readonly uLuz = { value: 1 };

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('datos', new BufferAttribute(this.datos, 4).setUsage(DynamicDrawUsage));
    this.puntos = new Points(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: NormalBlending,
        uniforms: { uEscala: this.uEscala, uLuz: this.uLuz },
        vertexShader: 'attribute vec4 datos; varying vec4 vD; uniform float uEscala; void main(){ vD = datos; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(420., datos.x * uEscala / max(.4, -p.z)); }',
        fragmentShader: `varying vec4 vD; uniform float uLuz; float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          void main(){ vec2 u = gl_PointCoord - .5; float r = length(u) * 2.; if (r > 1. || vD.y <= 0.) discard;
          if (vD.z > 1.5) { gl_FragColor = vec4(1., .72, .32, (1. - r) * vD.y); return; }
          float b = n(u * 5. + vD.w * 40.) * .65 + n(u * 11. + vD.w * 17.) * .35; float a = smoothstep(1., .1, r) * smoothstep(.12, .85, b + (1. - r) * .45) * vD.y;
          vec3 c = vD.z < .5 ? vec3(.86, .87, .89) : vec3(.68, .54, .39); gl_FragColor = vec4(c * uLuz * (.72 + .36 * (b - u.y)), a); }`,
      }),
    );
    this.puntos.frustumCulled = false;
    this.puntos.renderOrder = 5;
  }

  private azar(): number {
    this.semilla = (Math.imul(this.semilla, 1664525) + 1013904223) >>> 0;
    return this.semilla / 4294967296;
  }

  private lanzar(tipo: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, dura: number): void {
    const i = this.siguiente;
    this.siguiente = (i + 1) % PARTICULAS;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.vida[i] = this.dura[i] = dura;
    this.tipo[i] = tipo;
    this.datos[i * 4 + 3] = this.azar();
  }

  emitir(a: AutoEnPista, dt: number, mojado = false): void {
    const v = a.vehiculo;
    for (let i = 0; i < 4; i++) {
      const r = v.ruedas[i];
      if (r.carga <= 0) continue;
      const tierra = r.suelo === Suelo.Tierra || r.suelo === Suelo.Cesped;
      const ritmo = tierra ? Math.min(38, Math.abs(v.velocidad) * 1.5 + r.derrape * 2.5) : mojado ? Math.min(30, Math.max(0, Math.abs(v.velocidad) - 9) * 1.1) : r.uso > 1.6 ? Math.min(34, r.derrape * 3.2) : 0;
      if (this.azar() > ritmo * dt) continue;
      const [ex, ez] = EJES[i];
      const h = this.h.set(v.pos[0] + v.m[0] * ex + v.m[6] * ez, r.contacto.altura, v.pos[2] + v.m[2] * ex + v.m[8] * ez);
      const k = tierra ? 0.12 : 0.25;
      this.lanzar(tierra ? 1 : 0, h.x + (this.azar() - 0.5) * 0.3, h.y + 0.15, h.z + (this.azar() - 0.5) * 0.3, v.vel[0] * k + (this.azar() - 0.5) * 1.6, 0.5 + this.azar() * 1.1, v.vel[2] * k + (this.azar() - 0.5) * 1.6, 0.8 + this.azar() * 0.9);
    }
    if (v.golpe > 2 || v.roceMuro > 6) {
      const lado = v.ruedas[0].contacto.lateral > 0 ? 1 : -1;
      for (let k = 0; k < 5; k++) {
        const x = v.pos[0] + v.m[0] * lado * 0.95 + v.m[6] * (this.azar() * 3 - 1);
        const z = v.pos[2] + v.m[2] * lado * 0.95 + v.m[8] * (this.azar() * 3 - 1);
        this.lanzar(2, x, v.pos[1] + (this.azar() - 0.4) * 0.4, z, v.vel[0] * 0.5 + (this.azar() - 0.5) * 6, 1 + this.azar() * 3.5, v.vel[2] * 0.5 + (this.azar() - 0.5) * 6, 0.25 + this.azar() * 0.4);
      }
    }
  }

  avanzar(dt: number, altoPx: number, luz: number): void {
    this.uEscala.value = altoPx * 1.05;
    this.uLuz.value = 0.45 + 0.6 * luz;
    for (let i = 0; i < PARTICULAS; i++) {
      if (this.vida[i] <= 0) continue;
      this.vida[i] -= dt;
      const chispa = this.tipo[i] === 2;
      const f = Math.exp(-dt * (chispa ? 0.8 : 1.9));
      const o = i * 3;
      this.vel[o] *= f;
      this.vel[o + 2] *= f;
      this.vel[o + 1] = chispa ? this.vel[o + 1] - 9.8 * dt : this.vel[o + 1] * f;
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const t = Math.max(0, this.vida[i] / this.dura[i]);
      const d = i * 4;
      this.datos[d] = chispa ? 0.05 : 0.5 + (1 - t) * (this.tipo[i] === 1 ? 3 : 2.4);
      this.datos[d + 1] = this.vida[i] <= 0 ? 0 : chispa ? t : Math.min(1, (1 - t) * 8) * t * (this.tipo[i] === 1 ? 0.42 : 0.36);
      this.datos[d + 2] = this.tipo[i];
    }
    this.puntos.geometry.getAttribute('position').needsUpdate = true;
    this.puntos.geometry.getAttribute('datos').needsUpdate = true;
  }
}

const GOTAS = 1100;
const CAJA_LLUVIA = 26;

/** Lluvia alrededor de la cámara: trazos que caen y se inclinan con la velocidad del auto. */
export class Lluvia {
  readonly lineas: LineSegments;
  private readonly uTiempo = { value: 0 };
  private readonly uCentro = { value: new Vector3() };
  private readonly uCaida = { value: new Vector3() };

  constructor() {
    const p = new Float32Array(GOTAS * 6);
    const punta = new Float32Array(GOTAS * 2);
    let semilla = 7;
    const azar = () => (semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < GOTAS; i++) {
      const g = [azar(), azar(), azar()];
      p.set([...g, ...g], i * 6);
      punta[i * 2 + 1] = 1;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('punta', new BufferAttribute(punta, 1));
    this.lineas = new LineSegments(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTiempo: this.uTiempo, uCentro: this.uCentro, uCaida: this.uCaida },
        // Las gotas viven en una caja que se repite: al salir por un lado entran por el otro.
        vertexShader: `attribute float punta; varying float vA; uniform float uTiempo; uniform vec3 uCentro; uniform vec3 uCaida; const float L = ${CAJA_LLUVIA.toFixed(1)};
          void main(){ vec3 q = position * L + vec3(1.4, -17. - 5. * fract(position.x * 71.), .6) * uTiempo; q = mod(q - uCentro + L * .5, L) - L * .5; vA = smoothstep(L * .5, L * .22, length(q)) * smoothstep(.9, 2.2, length(q)) * (1. - punta * .7);
          vec4 v = viewMatrix * vec4(uCentro + q + uCaida * punta, 1.); gl_Position = projectionMatrix * v; }`,
        fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(.80, .86, .90, vA * .34); }',
      }),
    );
    this.lineas.frustumCulled = false;
    this.lineas.renderOrder = 6;
  }

  avanzar(tiempo: number, camara: Vector3, velocidad: ArrayLike<number>): void {
    this.uTiempo.value = tiempo % 600;
    this.uCentro.value.copy(camara);
    // Estela en el marco del auto: a más velocidad, trazos más largos y tendidos.
    this.uCaida.value.set(1.4 - velocidad[0], -19, 0.6 - velocidad[2]).multiplyScalar(-0.022);
  }
}
