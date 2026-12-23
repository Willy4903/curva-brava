export interface ConfigEscena {
  densidad: number;
  /** Lado del mapa de sombras en píxeles; 0 las apaga. */
  sombras: 0 | 1024 | 2048;
  pintura: 'estandar' | 'fisica' | 'escamas';
  autos: number;
  /** Multiplicador de árboles, de 0 a 3. */
  vegetacion: number;
  /** Mallas sueltas adicionales, para aislar el costo de los draw calls. */
  objetosExtra: number;
  /** Milisegundos de CPU artificial por cuadro a 60 Hz; reserva el lugar de la física real. */
  cargaCpu: number;
}

export const CONFIG_BASE: Readonly<ConfigEscena> = {
  densidad: 2,
  sombras: 2048,
  pintura: 'escamas',
  autos: 6,
  vegetacion: 1,
  objetosExtra: 0,
  cargaCpu: 3,
};
