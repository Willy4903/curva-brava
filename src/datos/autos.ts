import deportivo from './deportivo.json';
import illapa from './illapa.json';
import quebracho from './quebracho.json';
import { type DatosAuto, validarAuto } from './esquemas';

/** Autos del garaje. En cada carrera los rivales usan el mismo modelo que el jugador. */
export const AUTOS: readonly DatosAuto[] = [deportivo, quebracho, illapa].map(validarAuto);

export const autoPorId = (id: string): DatosAuto => AUTOS.find((a) => a.id === id) ?? AUTOS[0];
