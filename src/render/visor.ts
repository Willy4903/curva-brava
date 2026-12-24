import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, type Texture, WebGLRenderer } from 'three';
import type { ConfigEscena } from '../rendimiento/escena-config';
import type { Sesion } from '../carrera/sesion';
import { COLORES } from './auto';
import { Escena } from './escena';
import type { RecursosMundo } from './recursos';

const MUESTRAS_MSAA = 4;

export function memoriaTextura(ancho: number, alto: number, bytes: number, mipmaps: boolean): number {
  return ancho * alto * bytes * (mipmaps ? 4 / 3 : 1);
}

/** Une el renderer con la escena. Todo lo que sabe de WebGL vive aquí. */
export class Visor {
  readonly renderer: WebGLRenderer;
  escena: Escena;
  readonly colores = COLORES;
  densidad = 2;
  contextoPerdido = false;
  private readonly pixel = new Uint8Array(4);

  constructor(
    private readonly lienzo: HTMLCanvasElement,
    sesion: Sesion,
    recursos: RecursosMundo,
    alPerder: () => void,
    alRecuperar: () => void,
  ) {
    this.renderer = new WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = recursos.ambiente.exposicion;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.escena = new Escena(sesion, recursos);
    lienzo.addEventListener('webglcontextlost', () => {
      this.contextoPerdido = true;
      alPerder();
    });
    // Three.js registra antes su propio oyente y ya reconstruyó su estado al llegar aquí.
    lienzo.addEventListener('webglcontextrestored', () => {
      this.contextoPerdido = false;
      alRecuperar();
    });
    this.ajustar();
  }

  /** Cambia de pista o de auto sin recrear el contexto gráfico. */
  cambiar(sesion: Sesion, recursos: RecursosMundo): void {
    this.escena.liberar();
    this.renderer.toneMappingExposure = recursos.ambiente.exposicion;
    this.escena = new Escena(sesion, recursos);
    this.ajustar();
  }

  ajustar(): void {
    const ancho = Math.max(1, this.lienzo.clientWidth);
    const alto = Math.max(1, this.lienzo.clientHeight);
    this.renderer.setPixelRatio(this.densidad);
    this.renderer.setSize(ancho, alto, false);
    this.escena.altoPx = this.lienzo.height;
    this.escena.proporcion(ancho / alto);
  }

  fijarDensidad(valor: number): void {
    this.densidad = valor;
    this.renderer.setPixelRatio(valor);
    this.escena.altoPx = this.lienzo.height;
  }

  aplicar(config: ConfigEscena): void {
    this.fijarDensidad(config.densidad);
    this.escena.aplicar(config);
  }

  async precompilar(): Promise<void> {
    this.escena.preparar(1, 0);
    await this.renderer.compileAsync(this.escena.escena, this.escena.camara);
  }

  dibujar(alfa: number, dt: number): void {
    this.escena.preparar(alfa, dt);
    this.renderer.render(this.escena.escena, this.escena.camara);
  }

  /** Leer un píxel obliga a esperar a que la GPU termine el cuadro. */
  esperarGpu(): void {
    const gl = this.renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
  }

  get drawCalls(): number {
    return this.renderer.info.render.calls;
  }

  get triangulos(): number {
    return this.renderer.info.render.triangles;
  }

  /** Estimación: Safari no informa la memoria real de la GPU. Incluye sombras y lienzo con MSAA. */
  memoriaMB(): number {
    let bytes = 0;
    const sumar = (t: Texture, porPixel: number) => {
      const imagen = t.image as { width: number; height: number };
      bytes += memoriaTextura(imagen.width, imagen.height, porPixel, t.generateMipmaps);
    };
    for (const t of this.escena.texturas) sumar(t, t.type === 1016 ? 8 : 4);
    // Mapa de reflejos prefiltrado que Three.js deriva del cielo (media precisión, 768 x 1024).
    bytes += memoriaTextura(768, 1024, 8, false);
    if (this.escena.luz.castShadow) bytes += memoriaTextura(this.escena.luz.shadow.mapSize.x, this.escena.luz.shadow.mapSize.y, 4, false);
    const pixeles = this.lienzo.width * this.lienzo.height;
    bytes += pixeles * (4 * 2 + MUESTRAS_MSAA * 8);
    return bytes / 1048576;
  }

  descripcionGpu(): string {
    const gl = this.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }
}
