import { TIEMPO_LLENADO } from '../carrera/combustible';
import { PARTICIPANTES, VUELTAS_CARRERA } from '../carrera/sesion';
import { crear } from './dom';

/** Cada fila: muestra del botón, nombre y para qué sirve. La clase da el mismo aspecto que en la pista. */
type Fila = readonly [muestra: string, clase: string, nombre: string, uso: string];

const GRUPOS: readonly (readonly [titulo: string, filas: readonly Fila[], nota?: string])[] = [
  ['Para manejar', [
    ['', 'aro-mini', 'Volante', 'Apoya el dedo a la izquierda de la pantalla y deslízalo a los lados. Suéltalo para enderezar.'],
    ['Gas', 'verde', 'Gas', 'Acelera. Desliza el dedo hacia arriba o abajo para dosificar.'],
    ['Freno', 'rojo', 'Freno', 'Frena. Con el auto detenido, da marcha atrás.'],
    ['Turbo', 'azul', 'Turbo', 'Empuje extra mientras lo mantienes. La barra azul es lo que queda; se recarga tomando curvas limpias y yendo pegado detrás de otro auto.'],
    ['Freno de mano', '', 'Freno de mano', 'Bloquea las ruedas traseras. Un toque corto ayuda a girar en curvas muy cerradas.'],
    ['+  −', '', 'Marchas', 'Solo aparecen con la caja manual. Suben y bajan la marcha.'],
    ['Cámara', '', 'Cámara', 'Cambia entre la vista de atrás y la del capó.'],
    ['II', '', 'Pausa', 'Detiene la carrera. Desde ahí puedes reiniciar, ver esta ayuda o salir.'],
  ]],
  ['En el menú', [
    ['◀ ▶', '', 'Pista', 'Elige el país donde vas a correr. Cada uno tiene su clima: en Brasil llueve y el piso resbala; en Japón e Islandia es de noche.'],
    ['Carrera', 'rojo', 'Carrera', `Contra nueve rivales, a ${VUELTAS_CARRERA} vueltas.`],
    ['Campeo-nato', '', 'Campeonato', 'Las seis pistas seguidas, con puntos: 25 al ganador y 1 al décimo. Puedes salir y continuar otro día.'],
    ['Contra-rreloj', '', 'Contrarreloj', 'Tú solo contra tu mejor tiempo, sin gastar combustible.'],
    ['Garaje', '', 'Garaje', 'Cambia de auto y de color. Los rivales usan el mismo modelo que tú, así nadie corre con ventaja.'],
    ['Novato', '', 'Dificultad', 'Cambia qué tan rápido y con cuántos errores manejan los rivales.'],
  ]],
  ['Lo que ves en la carrera', [
    ['3/10', 'dato', 'Puesto', `Tu lugar entre los ${PARTICIPANTES} autos, con la vuelta actual y el tiempo.`],
    ['●', 'dato naranja', 'Mapa', 'Tú eres el punto naranja grande. El tramo azul es la zona de recarga.'],
    ['−0,8 s', 'dato', 'Diferencias', 'Segundos que te separan del auto de adelante y del de atrás.'],
    ['64 %', 'dato verde-texto', 'Combustible', 'Se pone amarillo cuando debes recargar y rojo cuando casi no queda.'],
    ['ABS TC ESC', 'dato amarillo', 'Ayudas', 'Se encienden cuando actúan: ABS evita bloquear al frenar, TC evita patinar al acelerar y ESC evita trompos.'],
    ['━ ━', 'dato linea', 'Línea en la pista', 'Verde: acelera. Amarillo: suelta el gas. Roja: frena.'],
  ]],
  ['Cómo recargar combustible', [
    ['1', 'paso', 'Entra', 'Apenas pasas la meta, abre a la derecha hacia el techo con letreros de recarga.'],
    ['2', 'paso', 'Frena por completo', 'Dentro del carril la velocidad se limita sola. El tanque solo se llena con el auto detenido.'],
    ['3', 'paso', 'Sal cuando quieras', `Llenarlo tarda unos ${TIEMPO_LLENADO} segundos. Si te basta con menos, acelera antes.`],
  ], `La carrera es a ${VUELTAS_CARRERA} vueltas y un tanque alcanza para unas tres: debes parar al menos una vez.`],
  ['Con teclado', [
    ['↑ ↓', '', 'Gas y freno', 'También W y S.'],
    ['← →', '', 'Girar', 'También A y D.'],
    ['Mayús', '', 'Turbo', 'También N.'],
    ['Espacio', '', 'Freno de mano', ''],
    ['C, P, R', '', 'Cámara, pausa y volver a la pista', 'Volver a la pista anula la vuelta en curso.'],
  ]],
];

export function pintarAyuda(raiz: HTMLElement): void {
  if (raiz.childElementCount > 0) return;
  for (const [titulo, filas, nota] of GRUPOS) {
    const g = crear('section');
    g.append(crear('h3', '', titulo));
    if (nota) g.append(crear('p', '', nota));
    const l = crear('ul');
    for (const [muestra, clase, nombre, uso] of filas) {
      const li = crear('li');
      const m = crear('i', `muestra ${clase}`, muestra);
      m.setAttribute('aria-hidden', 'true');
      const t = crear('div');
      t.append(crear('b', '', nombre), crear('span', '', uso));
      li.append(m, t);
      l.append(li);
    }
    g.append(l);
    raiz.append(g);
  }
  raiz.append(crear('p', '', 'En Ajustes puedes cambiar el volante por botones o inclinación, y mover o agrandar cada control.'));
}
