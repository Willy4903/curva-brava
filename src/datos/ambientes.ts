/** Clima, luz y decorado de cada pista. Lo usan el juego y los generadores de `herramientas/mundo`. */
export interface Ambiente {
  /** Dirección hacia el sol o la luna. */
  sol: readonly [number, number, number];
  colorSol: number;
  fuerzaSol: number;
  /** Brillo del astro en los reflejos: el sol deslumbra y la luna no. */
  brilloAstro: number;
  /** Luz del cielo sobre lo iluminado: en sombra y a pleno sol. */
  cielo: readonly [number, number];
  /** Color, inicio y fin de la bruma, en metros. */
  niebla: readonly [number, number, number];
  exposicion: number;
  /** De 0 a 1: oscuridad que obliga a usar faros. */
  noche: number;
  /** De 0 a 1: charcos y brillo del asfalto. */
  mojado: number;
  lluvia: boolean;
  /** Color de la luz de las farolas. */
  farol: number;
  /** Tinte del asfalto. */
  asfalto: number;
  /** Color del anillo que une el terreno con el horizonte. */
  horizonte: number;
}

export type IdPista = 'peru' | 'brasil' | 'italia' | 'islandia' | 'japon' | 'namibia';

export const AMBIENTES: Record<IdPista, Ambiente> = {
  peru: { sol: [-0.6218, 0.5014, 0.6017], colorSol: 0xfff0d8, fuerzaSol: 4.1, brilloAstro: 70, cielo: [0.5, 0.92], niebla: [0xb4bcc4, 260, 2300], exposicion: 0.92, noche: 0, mojado: 0, lluvia: false, farol: 0xffd9a0, asfalto: 0xffffff, horizonte: 0x8f9478 },
  brasil: { sol: [0.52, 0.66, 0.54], colorSol: 0xf2f4ee, fuerzaSol: 1.1, brilloAstro: 1.5, cielo: [0.8, 1], niebla: [0xaab5b5, 60, 1100], exposicion: 0.95, noche: 0, mojado: 1, lluvia: true, farol: 0xffd9a0, asfalto: 0x8f9294, horizonte: 0x4f6047 },
  italia: { sol: [-0.72, 0.36, 0.59], colorSol: 0xffdcae, fuerzaSol: 4.3, brilloAstro: 75, cielo: [0.55, 0.95], niebla: [0xc3cdd2, 320, 2600], exposicion: 0.95, noche: 0, mojado: 0, lluvia: false, farol: 0xffd9a0, asfalto: 0xfff4e4, horizonte: 0x8c8a62 },
  islandia: { sol: [-0.83, 0.24, 0.5], colorSol: 0xc9a894, fuerzaSol: 1.1, brilloAstro: 0.6, cielo: [2.5, 2.8], niebla: [0x1c333b, 140, 1900], exposicion: 1.05, noche: 0.75, mojado: 0.25, lluvia: false, farol: 0xffc27a, asfalto: 0xb9c2c6, horizonte: 0x141b1c },
  japon: { sol: [0.42, 0.52, 0.74], colorSol: 0xa9bfe6, fuerzaSol: 1.7, brilloAstro: 1.4, cielo: [2.3, 2.7], niebla: [0x1e2b48, 90, 1500], exposicion: 1.08, noche: 1, mojado: 0.35, lluvia: false, farol: 0xffb066, asfalto: 0xc4c8d2, horizonte: 0x131c22 },
  namibia: { sol: [-0.78, 0.27, 0.56], colorSol: 0xffc489, fuerzaSol: 4.4, brilloAstro: 80, cielo: [0.55, 0.95], niebla: [0xd3a98c, 220, 2500], exposicion: 0.92, noche: 0, mojado: 0, lluvia: false, farol: 0xffd9a0, asfalto: 0xffe2c4, horizonte: 0xb06a3a },
};
