import { percentil } from './estadisticas';

export interface Refresco {
  intervaloMs: number;
  /** iOS limita la animación a unos 30 fps en modo de bajo consumo. */
  limitadoA30: boolean;
}

export function clasificarRefresco(intervalos: readonly number[]): Refresco {
  const orden = Float32Array.from(intervalos).sort();
  const intervaloMs = percentil(orden, orden.length, 0.5);
  return { intervaloMs, limitadoA30: intervaloMs > 28 && intervaloMs < 40 };
}

/** Mide el ritmo de la pantalla sin dibujar nada, para no confundir límite del sistema con escena pesada. */
export function medirRefresco(cuadros = 40): Promise<Refresco> {
  return new Promise((resolver) => {
    const intervalos: number[] = [];
    let anterior = -1;
    let descartar = 5;
    const cuadro = (t: number) => {
      if (anterior >= 0 && descartar-- <= 0) intervalos.push(t - anterior);
      anterior = t;
      if (intervalos.length >= cuadros) resolver(clasificarRefresco(intervalos));
      else requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  });
}
