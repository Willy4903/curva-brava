/** Validación de los JSON de datos. Un dato mal escrito debe fallar al cargar, no en plena curva. */
export interface DatosAuto {
  id: string;
  nombre: string;
  /** Frase corta del garaje: para quién es el auto. */
  lema: string;
  masa: number;
  /** Momentos principales: cabeceo (x), guiñada (y) y balanceo (z), en kg·m². */
  inercia: [number, number, number];
  batalla: number;
  via: number;
  repartoDelantero: number;
  alturaCg: number;
  radioRueda: number;
  inerciaRueda: number;
  /** Ancho, alto y largo en metros. */
  medidas: [number, number, number];
  /** Los pares son [delante, detrás]. */
  suspension: { rigidez: [number, number]; amortiguacion: [number, number]; barra: [number, number]; recorrido: number; reposo: number };
  neumatico: { agarre: [number, number]; sensibilidadCarga: number; deslizamientoPico: number; derivaPico: number; forma: number; rodadura: number };
  aero: { cda: number; cla: [number, number] };
  motor: { curva: [number, number][]; ralenti: number; corte: number; inercia: number; frenoMotor: number; eficiencia: number; salida: number;
    /** Energía útil del depósito de carrera, en MJ. */
    tanque: number };
  caja: { marchas: number[]; reversa: number; final: number; tiempoCambio: number; subir: number; bajar: number };
  diferencial: { precarga: number; bloqueo: number };
  frenos: { parMaximo: number; repartoDelantero: number; mano: number };
  direccion: { anguloMaximo: number };
  turbo: { refuerzo: number; retardo: number; duracion: number };
}

export interface DatosCircuito {
  id: string;
  nombre: string;
  pais: string;
  altitud: number;
  temperatura: number;
  ancho: number;
  peralteMaximo: number;
  /** x, z y altura relativa de cada punto de control, en metros. */
  puntos: [number, number, number][];
  /** Fin del primer y segundo sector, como fracción de la vuelta. */
  sectores: [number, number];
  /** Carril de recarga a la derecha de la pista: inicio, fin y ancho, en metros. */
  recarga: { desde: number; hasta: number; ancho: number };
  /** Agarre del asfalto por clima: 1 es seco y templado. */
  agarre: number;
  /** Gasto de combustible respecto del normal: iguala la cantidad de paradas entre pistas cortas y largas. */
  consumo: number;
}

type Regla = 'texto' | ['numero', number, number] | ['lista', Regla, number, number] | { [clave: string]: Regla };

const entre = (a: number, b: number): Regla => ['numero', a, b];
const par = (a: number, b: number): Regla => ['lista', entre(a, b), 2, 2];

const AUTO: Regla = {
  id: 'texto', nombre: 'texto', lema: 'texto', masa: entre(500, 3000), inercia: ['lista', entre(100, 6000), 3, 3], batalla: entre(1.8, 3.5), via: entre(1.2, 2),
  repartoDelantero: entre(0.3, 0.7), alturaCg: entre(0.2, 0.9), radioRueda: entre(0.25, 0.45), inerciaRueda: entre(0.3, 4), medidas: ['lista', entre(0.8, 6), 3, 3],
  suspension: { rigidez: par(5e3, 3e5), amortiguacion: par(500, 3e4), barra: par(0, 1e5), recorrido: entre(0.05, 0.4), reposo: entre(0.02, 0.2) },
  neumatico: { agarre: par(0.5, 2.5), sensibilidadCarga: entre(0, 0.5), deslizamientoPico: entre(0.03, 0.3), derivaPico: entre(0.04, 0.4), forma: entre(1.05, 1.9), rodadura: entre(0, 0.05) },
  aero: { cda: entre(0.2, 2), cla: par(-0.5, 3) },
  motor: { curva: ['lista', par(0, 20000), 3, 30], ralenti: entre(400, 2000), corte: entre(3000, 15000), inercia: entre(0.02, 1), frenoMotor: entre(0, 300), eficiencia: entre(0.5, 1), salida: entre(1000, 8000), tanque: entre(1, 2000) },
  caja: { marchas: ['lista', entre(0.3, 6), 1, 10], reversa: entre(1, 6), final: entre(1, 8), tiempoCambio: entre(0, 1), subir: entre(2000, 15000), bajar: entre(1000, 12000) },
  diferencial: { precarga: entre(0, 1000), bloqueo: entre(0, 1) },
  frenos: { parMaximo: entre(500, 20000), repartoDelantero: entre(0.3, 0.9), mano: entre(0, 10000) },
  direccion: { anguloMaximo: entre(0.2, 1) },
  turbo: { refuerzo: entre(0, 1), retardo: entre(0.01, 2), duracion: entre(0.5, 30) },
};

const CIRCUITO: Regla = {
  id: 'texto', nombre: 'texto', pais: 'texto', altitud: entre(-100, 6000), temperatura: entre(-40, 60), ancho: entre(6, 25), peralteMaximo: entre(0, 0.5),
  puntos: ['lista', ['lista', entre(-5000, 5000), 3, 3], 6, 200], sectores: par(0.05, 0.95),
  recarga: { desde: entre(0, 5000), hasta: entre(0, 5000), ancho: entre(4, 12) },
  agarre: entre(0.5, 1.2), consumo: entre(0.3, 3),
};

function comprobar(dato: unknown, regla: Regla, ruta: string): void {
  if (regla === 'texto') {
    if (typeof dato !== 'string' || dato.length === 0) throw new Error(`${ruta}: se esperaba texto`);
  } else if (Array.isArray(regla)) {
    if (regla[0] === 'numero') {
      if (typeof dato !== 'number' || !(dato >= regla[1] && dato <= regla[2])) throw new Error(`${ruta}: se esperaba un número entre ${regla[1]} y ${regla[2]}`);
      return;
    }
    const [, interior, minimo, maximo] = regla;
    if (!Array.isArray(dato) || dato.length < minimo || dato.length > maximo) throw new Error(`${ruta}: se esperaba una lista de ${minimo} a ${maximo} elementos`);
    dato.forEach((v, i) => comprobar(v, interior, `${ruta}[${i}]`));
  } else {
    if (typeof dato !== 'object' || dato === null || Array.isArray(dato)) throw new Error(`${ruta}: se esperaba un objeto`);
    for (const clave of Object.keys(dato)) if (!(clave in regla)) throw new Error(`${ruta}.${clave}: campo desconocido`);
    for (const [clave, interior] of Object.entries(regla)) comprobar((dato as Record<string, unknown>)[clave], interior, `${ruta}.${clave}`);
  }
}

export function validarAuto(dato: unknown): DatosAuto {
  comprobar(dato, AUTO, 'auto');
  return dato as DatosAuto;
}

export function validarCircuito(dato: unknown): DatosCircuito {
  comprobar(dato, CIRCUITO, 'circuito');
  return dato as DatosCircuito;
}
