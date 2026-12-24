import type { AutoEnPista, Sesion } from '../carrera/sesion';
import { Suelo } from '../fisica/superficie';
import { crearAleatorio } from '../nucleo/aleatorio';

interface Voz {
  /** Momentos de encendido dentro de dos vueltas de cigüeñal, de 0 a 1. */
  encendidos: readonly number[];
  /** Tono del cuerpo del escape, en Hz. */
  tono: number;
  aspereza: number;
}

/** Cada auto suena distinto: seis cilindros, V8 de encendido desigual y seis de altas vueltas. */
const VOCES: Record<string, Voz> = {
  deportivo: { encendidos: [0, 0.163, 0.334, 0.5, 0.661, 0.836], tono: 118, aspereza: 0.55 },
  quebracho: { encendidos: [0, 0.103, 0.25, 0.372, 0.5, 0.628, 0.75, 0.853], tono: 78, aspereza: 0.72 },
  illapa: { encendidos: [0, 0.167, 0.333, 0.5, 0.667, 0.833], tono: 172, aspereza: 0.34 },
};

/** Regímenes en los que se sintetiza el motor; entre ellos se cruza el volumen. */
const BANDAS = [1400, 2800, 4400, 6400] as const;

/**
 * Sonido generado por código con Web Audio. El motor son ciclos completos de explosiones,
 * con pequeñas diferencias entre explosiones, repetidos a la velocidad del régimen real.
 */
export class Sonido {
  private ac: AudioContext | undefined;
  private salida: GainNode | undefined;
  private motor: { fuente: AudioBufferSourceNode; carga: GainNode; rpm: number; empuje: boolean }[] = [];
  private filtro: BiquadFilterNode | undefined;
  private ruido: AudioBuffer | undefined;
  private capas: Record<string, { g: GainNode; f: BiquadFilterNode; s: AudioBufferSourceNode }> = {};
  /** Motores de los dos rivales más cercanos. */
  private vecinos: { s: AudioBufferSourceNode; g: GainNode; p: StereoPannerNode; f: BiquadFilterNode }[] = [];
  private silbido: { o: OscillatorNode; g: GainNode } | undefined;
  private volumen = 0.8;
  private auto = 'deportivo';
  private lluvia = false;
  private presionPrevia = 0;
  private marchaPrevia = 1;
  private pausado = true;

  /** Llamar desde un toque: iOS no deja sonar nada antes. */
  iniciar(): void {
    if (!this.ac) {
      try {
        this.crear(new AudioContext({ latencyHint: 'interactive' }));
      } catch {
        return;
      }
    }
    void this.ac?.resume().catch(() => undefined);
  }

  /** Auto y clima de la carrera que empieza. */
  preparar(auto: string, lluvia: boolean): void {
    this.lluvia = lluvia;
    if (auto === this.auto) return;
    this.auto = auto;
    if (!this.ac) return;
    for (const m of this.motor) m.fuente.stop();
    for (const v of this.vecinos) v.s.stop();
    this.motor = [];
    this.vecinos = [];
    this.crearMotores(this.ac);
  }

  fijarVolumen(v: number): void {
    this.volumen = v;
    this.pausar(this.pausado);
  }

  pausar(v: boolean): void {
    this.pausado = v;
    if (this.ac && this.salida) this.salida.gain.setTargetAtTime(v ? 0 : this.volumen * 0.9, this.ac.currentTime, 0.05);
  }

  reanudar(): void {
    void this.ac?.resume().catch(() => undefined);
  }

  private crear(ac: AudioContext): void {
    this.ac = ac;
    this.salida = ac.createGain();
    this.salida.gain.value = 0;
    const compresor = ac.createDynamicsCompressor();
    compresor.threshold.value = -14;
    compresor.ratio.value = 5;
    this.salida.connect(compresor).connect(ac.destination);

    const azar = crearAleatorio(99);
    this.ruido = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = this.ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = azar() * 2 - 1;

    this.filtro = ac.createBiquadFilter();
    this.filtro.type = 'lowpass';
    this.filtro.frequency.value = 3000;
    const cuerpo = ac.createBiquadFilter();
    cuerpo.type = 'peaking';
    cuerpo.frequency.value = 190;
    cuerpo.Q.value = 0.8;
    cuerpo.gain.value = 5;
    this.filtro.connect(cuerpo).connect(this.salida);
    this.crearMotores(ac);
    const capa = (nombre: string, tipo: BiquadFilterType, f: number, q: number) => {
      const s = ac.createBufferSource();
      s.buffer = this.ruido!;
      s.loop = true;
      const filtro = ac.createBiquadFilter();
      filtro.type = tipo;
      filtro.frequency.value = f;
      filtro.Q.value = q;
      const g = ac.createGain();
      g.gain.value = 0;
      s.connect(filtro).connect(g).connect(this.salida!);
      s.start(0, Math.abs(f % 1.7));
      this.capas[nombre] = { g, f: filtro, s };
    };
    capa('goma', 'bandpass', 900, 5);
    capa('chirrido', 'bandpass', 1650, 14);
    capa('viento', 'bandpass', 480, 0.6);
    capa('tierra', 'lowpass', 620, 0.8);
    capa('piano', 'bandpass', 110, 2.4);
    capa('admision', 'bandpass', 700, 1.2);
    capa('lluvia', 'highpass', 1500, 0.4);
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.value = 5000;
    const g = ac.createGain();
    g.gain.value = 0;
    o.connect(g).connect(this.salida);
    o.start();
    this.silbido = { o, g };
  }

  private crearMotores(ac: AudioContext): void {
    for (const rpm of BANDAS) for (const empuje of [true, false]) {
      const fuente = ac.createBufferSource();
      fuente.buffer = this.sintetizar(ac, rpm, empuje);
      fuente.loop = true;
      const carga = ac.createGain();
      carga.gain.value = 0;
      fuente.connect(carga).connect(this.filtro!);
      fuente.start();
      this.motor.push({ fuente, carga, rpm, empuje });
    }
    for (let i = 0; i < 2; i++) {
      const s = ac.createBufferSource();
      s.buffer = this.sintetizar(ac, 4400 + i, true);
      s.loop = true;
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      const g = ac.createGain();
      g.gain.value = 0;
      const p = ac.createStereoPanner();
      s.connect(f).connect(g).connect(p).connect(this.salida!);
      s.start();
      this.vecinos.push({ s, g, p, f });
    }
  }

  /** Bucle de ocho ciclos de motor (dos vueltas de cigüeñal cada uno), con un número entero de muestras. */
  private sintetizar(ac: AudioContext, rpm: number, empuje: boolean): AudioBuffer {
    const ciclos = 8;
    const n = Math.round((ac.sampleRate * ciclos * 120) / rpm);
    const b = ac.createBuffer(1, n, ac.sampleRate);
    const d = b.getChannelData(0);
    const azar = crearAleatorio(rpm + (empuje ? 1 : 0));
    const porCiclo = n / ciclos;
    // Orden de encendido con separación algo desigual: da el rugido áspero en lugar de un tono puro.
    const voz = VOCES[this.auto] ?? VOCES.deportivo;
    for (let c = 0; c < ciclos; c++) for (const [k, r] of voz.encendidos.entries()) {
      const inicio = Math.round((c + r + (azar() - 0.5) * 0.006) * porCiclo);
      const fuerza = (empuje ? 1 : 0.42) * (0.82 + azar() * 0.36) * (k % 2 ? 0.88 : 1);
      const largo = Math.round(ac.sampleRate * (empuje ? 0.021 : 0.013));
      const tono = voz.tono * (1 + (k % 3) * 0.076);
      let filtrado = 0;
      for (let i = 0; i < largo; i++) {
        const t = i / ac.sampleRate;
        const cae = Math.exp(-t * (empuje ? 165 : 260));
        filtrado += ((azar() * 2 - 1) - filtrado) * 0.34;
        const v = Math.sin(2 * Math.PI * tono * t) * 0.9 + Math.sin(2 * Math.PI * tono * 2.7 * t + 0.6) * 0.42 + Math.sin(2 * Math.PI * tono * 5.3 * t) * 0.18 + filtrado * (empuje ? voz.aspereza : 0.8);
        d[(((inicio + i) % n) + n) % n] += v * cae * fuerza;
      }
    }
    let pico = 0;
    for (const v of d) pico = Math.max(pico, Math.abs(v));
    for (let i = 0; i < n; i++) d[i] = Math.tanh((d[i] / pico) * (empuje ? 2.1 : 1.4)) * 0.62;
    return b;
  }

  actualizar(a: AutoEnPista): void {
    const ac = this.ac;
    if (!ac || ac.state !== 'running' || !this.filtro || !this.silbido) return;
    const t = ac.currentTime;
    const v = a.vehiculo;
    const rpm = Math.max(700, v.rpm);
    const carga = v.cambiando > 0 ? 0.1 : v.carga;
    for (const m of this.motor) {
      const i = BANDAS.indexOf(m.rpm as (typeof BANDAS)[number]);
      const abajo = i > 0 ? BANDAS[i - 1] : 0;
      const arriba = i < BANDAS.length - 1 ? BANDAS[i + 1] : 1e9;
      const cercania = rpm < m.rpm ? (i === 0 ? 1 : Math.max(0, (rpm - abajo) / (m.rpm - abajo))) : i === BANDAS.length - 1 ? 1 : Math.max(0, 1 - (rpm - m.rpm) / (arriba - m.rpm));
      const peso = Math.sin((cercania * Math.PI) / 2) * Math.sqrt(m.empuje ? carga : 1 - carga);
      m.fuente.playbackRate.setTargetAtTime(rpm / m.rpm, t, 0.018);
      m.carga.gain.setTargetAtTime(peso * (m.empuje ? 0.62 : 0.4) * (0.55 + (rpm / 7200) * 0.5), t, 0.03);
    }
    this.filtro.frequency.setTargetAtTime(700 + carga * 3400 + (rpm / 7200) * 2600, t, 0.04);

    let desliza = 0;
    let tierra = 0;
    let piano = 0;
    for (const r of v.ruedas) {
      if (r.suelo === Suelo.Tierra) tierra += 0.25;
      else if (r.uso > 1.05) desliza = Math.max(desliza, Math.min(1, (r.uso - 1.05) * 0.55) * Math.min(1, r.derrape / 5));
      if (r.suelo === Suelo.Piano) piano += 0.25;
    }
    const rapidez = Math.abs(v.velocidad);
    const poner = (n: string, g: number, f?: number) => {
      const c = this.capas[n];
      c.g.gain.setTargetAtTime(g, t, 0.05);
      if (f !== undefined) c.f.frequency.setTargetAtTime(f, t, 0.06);
    };
    poner('goma', desliza * 0.5, 760 + rapidez * 9);
    poner('chirrido', desliza * desliza * 0.95, 1350 + rapidez * 11);
    poner('viento', Math.min(0.34, (rapidez / 70) ** 2 * 0.4), 380 + rapidez * 8);
    poner('tierra', tierra * Math.min(1, rapidez / 14) * 0.9);
    poner('piano', piano * Math.min(1, rapidez / 12) * 1.5, 60 + rapidez * 2.4);
    poner('lluvia', this.lluvia ? 0.05 + Math.min(0.06, rapidez * 0.0012) : 0);
    poner('admision', carga * (rpm / 7200) * 0.12, 500 + rpm * 0.12);
    this.silbido.o.frequency.setTargetAtTime(4200 + rpm * 0.55 + v.presion * 1500, t, 0.05);
    this.silbido.g.gain.setTargetAtTime(v.presion * 0.045 + carga * (rpm / 7200) * 0.006, t, 0.08);

    // Descarga del turbo al soltarlo y golpe seco del cambio de marcha.
    if (this.presionPrevia > 0.55 && v.presion < this.presionPrevia - 0.02) {
      this.soplido(0.32, 3600, 900, 0.34);
      this.presionPrevia = 0;
    } else this.presionPrevia = v.presion > this.presionPrevia ? v.presion : this.presionPrevia > 0.55 ? this.presionPrevia : v.presion;
    if (v.marcha !== this.marchaPrevia) {
      this.marchaPrevia = v.marcha;
      if (v.rpm > 4800 && v.carga > 0.6) this.soplido(0.09, 420, 130, 0.6);
    }
  }

  /** Los dos rivales más cercanos suenan a su lado y se apagan con la distancia. */
  rivales(sesion: Sesion): void {
    const ac = this.ac;
    if (!ac || ac.state !== 'running') return;
    const yo = sesion.jugador.vehiculo;
    let a = -1;
    let b = -1;
    let da = 70;
    let db = 70;
    for (let i = 1; i < sesion.activos; i++) {
      const p = sesion.autos[i].vehiculo.pos;
      const d = Math.hypot(p[0] - yo.pos[0], p[2] - yo.pos[2]);
      if (d < da) {
        b = a;
        db = da;
        a = i;
        da = d;
      } else if (d < db) {
        b = i;
        db = d;
      }
    }
    const t = ac.currentTime;
    for (let k = 0; k < 2; k++) {
      const n = this.vecinos[k];
      const i = k === 0 ? a : b;
      if (i < 0) {
        n.g.gain.setTargetAtTime(0, t, 0.1);
        continue;
      }
      const d = k === 0 ? da : db;
      const v = sesion.autos[i].vehiculo;
      const izquierda = (v.pos[0] - yo.pos[0]) * yo.m[0] + (v.pos[2] - yo.pos[2]) * yo.m[2];
      n.s.playbackRate.setTargetAtTime(Math.max(900, v.rpm) / 4400, t, 0.05);
      n.g.gain.setTargetAtTime((0.42 * (0.4 + 0.6 * v.carga)) / (1 + (d / 9) ** 2), t, 0.08);
      n.p.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, -izquierda / 7)), t, 0.08);
      n.f.frequency.setTargetAtTime(Math.max(500, 4200 - d * 70), t, 0.08);
    }
  }

  golpe(fuerza: number): void {
    const f = Math.min(1, fuerza / 14);
    this.soplido(0.16 + f * 0.24, 1300, 90, 0.35 + f * 0.75);
    this.soplido(0.08, 4200, 1800, f * 0.3);
  }

  aviso(tono: number, dura = 0.13): void {
    const ac = this.ac;
    if (!ac || !this.salida || ac.state !== 'running') return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.frequency.value = tono;
    o.type = 'triangle';
    g.gain.setValueAtTime(0.32, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dura);
    o.connect(g).connect(this.salida);
    o.start();
    o.stop(ac.currentTime + dura + 0.02);
  }

  private soplido(dura: number, f0: number, f1: number, vol: number): void {
    const ac = this.ac;
    if (!ac || !this.salida || ac.state !== 'running' || vol <= 0.001) return;
    const s = ac.createBufferSource();
    s.buffer = this.ruido!;
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, ac.currentTime);
    f.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dura);
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dura);
    s.connect(f).connect(g).connect(this.salida);
    s.start(0, (ac.currentTime * 7) % 1.5);
    s.stop(ac.currentTime + dura + 0.02);
  }
}
