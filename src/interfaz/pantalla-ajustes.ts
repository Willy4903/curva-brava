import type { Partida } from '../guardado';
import { crear } from './dom';

interface Acciones {
  cambio(): void;
  inclinacion(): Promise<boolean>;
  calibrar(): void;
  mover(): void;
  exportar(): void;
  importar(texto: string): boolean;
}

/** Construye los ajustes desde una lista: cada fila escribe directo en la partida y se guarda al instante. */
export function pintarAjustes(raiz: HTMLElement, p: Partida, a: Acciones): void {
  const filas: HTMLElement[] = [];
  const fila = (titulo: string, nota: string, ...hijos: HTMLElement[]) => {
    const f = crear('div', 'ajuste');
    f.append(crear('span', '', titulo), ...hijos);
    if (nota) f.append(crear('small', '', nota));
    filas.push(f);
    return f;
  };
  const opciones = <T>(titulo: string, nota: string, valores: readonly (readonly [T, string])[], leer: () => T, elegir: (v: T) => void | Promise<void>) => {
    const g = crear('div', 'opciones');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', titulo);
    const botones = valores.map(([v, t]) => {
      const b = crear('button', '', t);
      b.addEventListener('click', () => {
        void (async () => {
          await elegir(v);
          marcar();
          a.cambio();
        })();
      });
      g.append(b);
      return b;
    });
    const marcar = () => botones.forEach((b, i) => b.setAttribute('aria-pressed', String(valores[i][0] === leer())));
    marcar();
    return fila(titulo, nota, g);
  };
  const rango = (titulo: string, nota: string, min: number, max: number, leer: () => number, poner: (v: number) => void) => {
    const i = crear('input') as HTMLInputElement;
    i.type = 'range';
    i.min = String(min);
    i.max = String(max);
    i.step = '0.05';
    i.value = String(leer());
    i.setAttribute('aria-label', titulo);
    i.addEventListener('input', () => {
      poner(Number(i.value));
      a.cambio();
    });
    fila(titulo, nota, i);
  };

  const direccion = opciones('Dirección', 'Volante: desliza el dedo a los lados. Inclinación: gira el teléfono.', [['volante', 'Volante'], ['botones', 'Botones'], ['inclinacion', 'Inclinación']] as const, () => p.controles, async (v) => {
    if (v !== 'inclinacion') {
      p.controles = v;
      aviso.textContent = '';
      return;
    }
    const permitido = await a.inclinacion();
    p.controles = permitido ? 'inclinacion' : 'volante';
    aviso.textContent = permitido ? 'Sostén el teléfono como vas a jugar y toca Calibrar.' : 'Sin permiso de movimiento. Queda el volante deslizante.';
  });
  const aviso = crear('small');
  aviso.setAttribute('role', 'status');
  const calibrar = crear('button', '', 'Calibrar inclinación');
  calibrar.addEventListener('click', () => {
    a.calibrar();
    aviso.textContent = 'Listo: esta posición es el centro.';
  });
  direccion.append(aviso, calibrar);

  opciones('Ayudas', 'Completas: ABS, tracción, estabilidad y guía de dirección. Medias: ABS y tracción. Ninguna: todo depende de ti.', [['completas', 'Completas'], ['medias', 'Medias'], ['ninguna', 'Ninguna']] as const, () => p.ayudas, (v) => void (p.ayudas = v));
  opciones('Caja de cambios', '', [[false, 'Automática'], [true, 'Manual']] as const, () => p.manual, (v) => void (p.manual = v));
  opciones('Línea de trazada', 'Verde: acelera. Amarillo: suelta. Rojo: frena.', [[true, 'Visible'], [false, 'Oculta']] as const, () => p.trazada, (v) => void (p.trazada = v));
  opciones('Movimiento de cámara', 'Reducido quita sacudidas y cambios de zoom.', [[false, 'Completo'], [true, 'Reducido']] as const, () => p.calma, (v) => void (p.calma = v));
  rango('Volumen', '', 0, 1, () => p.sonido, (v) => (p.sonido = v));
  rango('Sensibilidad de la dirección', '', 0.4, 2, () => p.sensibilidad, (v) => (p.sensibilidad = v));
  rango('Zona muerta', 'Movimiento que se ignora cerca del centro.', 0, 0.3, () => p.zonaMuerta, (v) => (p.zonaMuerta = v));
  rango('Tamaño de los controles', '', 0.8, 1.4, () => p.tamano, (v) => (p.tamano = v));
  rango('Opacidad de los controles', '', 0.25, 1, () => p.opacidad, (v) => (p.opacidad = v));

  const mover = crear('button', '', 'Mover controles');
  mover.addEventListener('click', () => a.mover());
  fila('Posición de los controles', '', mover);

  const exportar = crear('button', '', 'Exportar');
  exportar.addEventListener('click', () => a.exportar());
  const archivo = crear('input') as HTMLInputElement;
  archivo.type = 'file';
  archivo.accept = 'application/json,.json';
  archivo.hidden = true;
  const importar = crear('button', '', 'Importar');
  const estado = crear('small');
  estado.setAttribute('role', 'status');
  importar.addEventListener('click', () => archivo.click());
  archivo.addEventListener('change', () => {
    void archivo.files?.[0]?.text().then((t) => (estado.textContent = a.importar(t) ? 'Partida importada.' : 'Ese archivo no es una partida válida.'));
  });
  const g = crear('div', 'opciones');
  g.append(exportar, importar, archivo);
  fila('Partida', '', g, estado);
  raiz.replaceChildren(...filas);
}
