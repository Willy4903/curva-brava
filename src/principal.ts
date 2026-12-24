import './interfaz/estilos.css';
import { Sonido } from './audio/sonido';
import { formatearTiempo } from './carrera/cronometro';
import { LIMITE_CARRIL } from './carrera/combustible';
import { PARTICIPANTES, Sesion, type TipoSesion, VUELTAS_CARRERA } from './carrera/sesion';
import datosDeportivo from './datos/deportivo.json';
import { validarAuto, validarCircuito } from './datos/esquemas';
import datosPeru from './datos/peru.json';
import { bloquearGestos } from './entrada/bloqueos';
import { CONTROLES_MOVIBLES, Controles } from './entrada/controles';
import { DT_FISICA, PasoFijo } from './fisica/paso-fijo';
import { type Ayudas, AYUDAS_COMPLETAS } from './fisica/vehiculo';
import { cargarPartida, type Dificultad, ESQUEMA_PARTIDA, guardarPartida, interpretarPartida, type NivelAyudas } from './guardado';
import { abrirDialogo, cerrarDialogo, crear, elemento, entero, numero } from './interfaz/dom';
import { pintarAjustes } from './interfaz/pantalla-ajustes';
import { pintarAyuda } from './interfaz/pantalla-ayuda';
import { mostrarResultados } from './interfaz/pantalla-resultados';
import { PantallaTactil } from './interfaz/pantalla-tactil';
import { Tablero } from './interfaz/tablero';
import { Bucle } from './nucleo/bucle';
import { type Actualizaciones, registrarServiceWorker } from './pwa/actualizaciones';
import { CargaCpu } from './rendimiento/carga-cpu';
import { CONFIG_BASE, CONFIG_SOLO, type ConfigEscena } from './rendimiento/escena-config';
import { VentanaCuadros } from './rendimiento/estadisticas';
import { Barrido, DURACIONES, type Duraciones, type Medidor, Resistencia } from './rendimiento/pruebas-rendimiento';
import { medirRefresco } from './rendimiento/refresco';
import { cargarRegistro, compartirArchivo, compartirRegistro, guardarRegistro } from './rendimiento/registro';
import { ResolucionDinamica } from './rendimiento/resolucion-dinamica';
import type { Visor } from './render/visor';

type Pantalla = 'inicio' | 'escena' | 'ajustes' | 'ayuda' | 'tecnica' | 'tactil' | 'resultados';
type Modo = 'exhibicion' | 'carrera' | 'edicion' | 'barrido' | 'resistencia';

const parametros = new URLSearchParams(location.search);
/** ?prueba=1 expone controles internos y acorta las duraciones para las pruebas automáticas. */
const MODO_PRUEBA = parametros.get('prueba') === '1';
const duraciones: Duraciones = MODO_PRUEBA ? { calentamiento: 0.05, medicion: 0.2, resistencia: 2, tramo: 0.5, cuadrosForzados: 1 } : DURACIONES;
const CUENTA = MODO_PRUEBA ? 0.5 : 3.6;

const AYUDAS: Record<NivelAyudas, Ayudas> = {
  completas: { ...AYUDAS_COMPLETAS },
  medias: { abs: true, traccion: true, estabilidad: false, cambioAutomatico: true, direccion: 0.7 },
  ninguna: { abs: false, traccion: false, estabilidad: false, cambioAutomatico: true, direccion: 0.35 },
};

const partida = cargarPartida();
const registro = cargarRegistro();
const lienzo = elemento<HTMLCanvasElement>('lienzo');
const panel = elemento<HTMLPreElement>('panel');
const barra = elemento('avance-barra');
const textoAvance = elemento('avance-texto');
const sesion = new Sesion(validarAuto(datosDeportivo), validarCircuito(datosPeru));
const controles = new Controles(elemento('controles'), partida);
const tablero = new Tablero(sesion);
const sonido = new Sonido();
const paso = new PasoFijo();
const carga = new CargaCpu();
const ventana = new VentanaCuadros(120);
const ventanaCarrera = new VentanaCuadros(60 * 60 * 3);
const bucle = new Bucle(alCuadro);

let visor: Visor | undefined;
let modo: Modo = 'exhibicion';
let config: ConfigEscena = { ...CONFIG_SOLO };
let resolucion: ResolucionDinamica | undefined;
let prueba: Barrido | Resistencia | undefined;
let enPausa = false;
let preparando = false;
let guardados = 0;
let hastaPanel = 0;
let cuentaVista = -1;
/** Último aviso de combustible: evita repetirlo en cada cuadro. */
let avisoCombustible = 0;
let finalVisto = false;
let bloqueoPantalla: WakeLockSentinel | undefined;
let actualizaciones: Actualizaciones | undefined;

const vertical = matchMedia('(orientation: portrait) and (pointer: coarse)');
const pantalla = () => document.body.dataset.pantalla as Pantalla;

function irA(destino: Pantalla): void {
  document.body.dataset.pantalla = destino;
}

function fijarModo(m: Modo): void {
  modo = m;
  document.body.dataset.modo = m === 'barrido' || m === 'resistencia' ? 'medicion' : m;
  sesion.jugador.automatico = m !== 'carrera';
  controles.activo = m === 'carrera';
  controles.soltarTodo();
}

function aplicarPartida(): void {
  sesion.ayudas = { ...AYUDAS[partida.ayudas], cambioAutomatico: !partida.manual };
  controles.aplicarAjustes();
  sonido.fijarVolumen(partida.sonido);
  if (visor) {
    visor.escena.control.calma = partida.calma;
    visor.escena.auto.color(visor.colores[partida.color].hex);
    visor.escena.mundo.lineaTrazada.visible = partida.trazada && modo === 'carrera';
  }
}

// --- Bucle ---

const medidor: Medidor = {
  aplicar(nueva, dinamica) {
    config = nueva;
    resolucion = dinamica ? new ResolucionDinamica() : undefined;
    // Las mediciones cambian la cantidad de autos; corren sin combustible ni meta, para no terminar nunca.
    if (nueva.autos !== sesion.activos) sesion.preparar('contrarreloj', 'pro', 1, nueva.autos);
    visor?.aplicar(nueva);
  },
  medirForzado(cuadros) {
    if (!visor) return 0;
    visor.dibujar(1, 1 / 60);
    visor.esperarGpu();
    const inicio = performance.now();
    for (let i = 0; i < cuadros; i++) {
      for (let k = 0; k < 2; k++) {
        sesion.paso();
        carga.ejecutar(config.cargaCpu / 2);
      }
      visor.dibujar(1, 1 / 60);
      visor.esperarGpu();
    }
    const ms = (performance.now() - inicio) / cuadros;
    // El bloqueo fue intencional: no debe aparecer como un cuadro lento.
    bucle.saltar();
    return ms;
  },
  contadores: () => ({ drawCalls: visor?.drawCalls ?? 0, triangulos: visor?.triangulos ?? 0, densidad: visor?.densidad ?? 0 }),
};

function alCuadro(intervaloMs: number): void {
  if (!visor || visor.contextoPerdido) return;
  const inicio = performance.now();
  const pasos = paso.avanzar(intervaloMs / 1000);
  for (let i = 0; i < pasos; i++) {
    // La entrada se lee en cada paso: el toque actúa en el siguiente paso de física.
    if (modo === 'carrera' && !sesion.terminada) controles.leer(sesion.jugador.mandos, DT_FISICA);
    sesion.paso();
    carga.ejecutar(config.cargaCpu * DT_FISICA * 60);
  }
  if (modo === 'carrera') atenderCarrera();
  visor.dibujar(paso.alfa, intervaloMs / 1000);
  const cpu = performance.now() - inicio;

  ventana.agregar(intervaloMs, cpu);
  if (modo === 'carrera') ventanaCarrera.agregar(intervaloMs, cpu);
  if (resolucion?.registrar(intervaloMs)) visor.fijarDensidad(resolucion.densidad);
  if (prueba) {
    prueba.cuadro(intervaloMs, cpu);
    guardarAvance();
    if (prueba.terminado) terminarPrueba();
  }
  hastaPanel -= intervaloMs;
  if (hastaPanel <= 0) {
    hastaPanel = 500;
    actualizarTextos();
  }
}

function atenderCarrera(): void {
  const c = sesion.cronometro;
  sonido.actualizar(sesion.jugador);
  sonido.rivales(sesion);
  if (sesion.golpe > 1.2) {
    sonido.golpe(sesion.golpe);
    visor?.escena.control.golpear(sesion.golpe / 9);
  }
  sesion.golpe = 0;
  const cuenta = Math.ceil(sesion.cuenta - 0.6);
  if (cuenta !== cuentaVista) {
    cuentaVista = cuenta;
    elemento('cuenta').textContent = cuenta > 0 ? String(cuenta) : sesion.cuenta > 0 ? '¡Ya!' : '';
    if (cuenta > 0) sonido.aviso(440);
    else if (sesion.cuenta > 0) {
      sesion.cuenta = 0;
      sonido.aviso(880, 0.4);
      tablero.mensaje('¡Ya!', 'bien', 1);
      elemento('cuenta').textContent = '';
    }
  }
  const e = sesion.evento;
  sesion.evento = 'nada';
  if (e === 'anulada' && sesion.tipo !== 'carrera') tablero.mensaje('Vuelta anulada: saliste de la pista', 'mal');
  else if (e === 'vuelta') {
    const u = c.ultima!;
    const previo = partida.records[sesion.circuito.id];
    if (sesion.tipo === 'carrera' && c.vueltas >= 1 && (!u.valida || (previo && u.tiempo >= previo.tiempo))) tablero.mensaje(`${formatearTiempo(u.tiempo)}. Faltan ${Math.max(0, VUELTAS_CARRERA - c.vueltas)} vueltas`, '', 3);
    else if (!u.valida) tablero.mensaje(`Vuelta anulada, ${formatearTiempo(u.tiempo)}`, 'mal', 4);
    else if (!previo || u.tiempo < previo.tiempo) {
      partida.records[sesion.circuito.id] = u;
      guardarPartida(partida);
      tablero.mensaje(`Récord: ${formatearTiempo(u.tiempo)}`, 'bien', 4.5);
      sonido.aviso(1175, 0.5);
    } else tablero.mensaje(`${formatearTiempo(u.tiempo)}, a ${numero(u.tiempo - previo.tiempo, 3)} s del récord`, '', 4);
  } else if (e === 'sector' && sesion.tipo !== 'carrera') {
    const previo = partida.records[sesion.circuito.id];
    const i = c.sector - 1;
    if (previo && c.valida) {
      const referencia = previo.sectores.slice(0, i + 1).reduce((a, b) => a + b);
      const d = c.actual - referencia;
      tablero.mensaje(`Sector ${i + 1}: ${d < 0 ? '−' : '+'}${numero(Math.abs(d), 3)}`, d < 0 ? 'bien' : 'mal');
    }
  }
  if (sesion.tipo === 'carrera') atenderReglas();
  tablero.actualizar();
}

/** Combustible, recarga y llegada. */
function atenderReglas(): void {
  const j = sesion.jugador;
  const f = j.vehiculo.combustible;
  if (sesion.terminada) {
    if (!finalVisto) {
      finalVisto = true;
      controles.activo = false;
      controles.soltarTodo();
      const clave = `${sesion.circuito.id}-${partida.dificultad}`;
      const previo = partida.carreras[clave];
      if (!previo || j.puesto < previo.puesto || (j.puesto === previo.puesto && j.final < previo.tiempo)) partida.carreras[clave] = { puesto: j.puesto, tiempo: j.final };
      guardarPartida(partida);
      tablero.mensaje(`Meta: puesto ${j.puesto}`, 'bien', 3);
      sonido.aviso(1320, 0.7);
    }
    // Los rivales siguen corriendo detrás de la tabla y sus tiempos aparecen al llegar.
    if (sesion.tiempo > j.final + 2) {
      elemento('final').hidden = false;
      tablero.resultados();
    }
    return;
  }
  const dentro = j.vehiculo.ruedas[0].contacto.recarga;
  let aviso = f <= 0 ? 4 : f < 0.12 ? 3 : f < 0.3 ? 2 : 0;
  if (j.recargando) aviso = 5;
  else if (dentro) aviso = f >= 0.995 ? 7 : j.vehiculo.velocidad < LIMITE_CARRIL + 1 ? 6 : aviso;
  if (aviso === avisoCombustible) return;
  const previo = avisoCombustible;
  avisoCombustible = aviso;
  if (aviso === 2 || (aviso === 3 && previo < 5)) {
    tablero.mensaje('Combustible bajo: recarga a la derecha, tras la meta', 'mal', 4.5);
    sonido.aviso(620, 0.25);
  } else if (aviso === 4) tablero.mensaje('Sin combustible: avanzas despacio hasta la recarga', 'mal', 6);
  else if (aviso === 5) tablero.mensaje('Recargando: acelera cuando quieras salir', '', 9);
  else if (aviso === 6 && previo !== 5) tablero.mensaje('Frena por completo para recargar', '', 5);
  else if (aviso === 7) {
    tablero.mensaje('Tanque lleno', 'bien', 2);
    sonido.aviso(990, 0.3);
  }
}

function actualizarTextos(): void {
  if (prueba) {
    textoAvance.textContent = prueba.etiqueta;
    barra.style.transform = `scaleX(${prueba.avance})`;
  }
  if (panel.hidden || !visor) return;
  const r = ventana.resumir();
  panel.textContent =
    `fps        ${numero(r.fps)}\n` +
    `p95        ${numero(r.p95)} ms\n` +
    `CPU        ${numero(r.cpuMedia)} ms\n` +
    `draw calls ${visor.drawCalls}\n` +
    `triángulos ${entero(visor.triangulos)}\n` +
    `texturas   ≈ ${numero(visor.memoriaMB(), 0)} MB\n` +
    `densidad   ${numero(visor.densidad, 2)}x (${lienzo.width} x ${lienzo.height})`;
}

/** Cada resultado se guarda al obtenerlo, para no perderlo si iOS cierra la app. */
function guardarAvance(forzar = false): void {
  const p = prueba;
  if (!p) return;
  const cantidad = p instanceof Barrido ? p.resultados.length : p.tramos.length;
  if (cantidad === 0 || (cantidad === guardados && !forzar)) return;
  guardados = cantidad;
  const fecha = new Date().toISOString();
  if (p instanceof Barrido) registro.barrido = { fecha, interrupciones: p.interrupciones, completo: p.terminado, casos: p.resultados };
  else registro.resistencia = { fecha, interrupciones: p.interrupciones, completa: p.terminado, tramos: p.tramos };
  guardarRegistro(registro);
}

const esperarCuadros = (n: number) =>
  new Promise<void>((resolver) => {
    const siguiente = () => (n-- > 0 ? requestAnimationFrame(siguiente) : resolver());
    siguiente();
  });

// --- Modos ---

/** El auto rueda solo detrás del menú. */
function exhibir(): void {
  prueba = undefined;
  enPausa = false;
  fijarModo('exhibicion');
  irA('inicio');
  pintarInicio();
  sonido.pausar(true);
  if (!visor) return;
  medidor.aplicar({ ...CONFIG_SOLO }, true);
  sesion.preparar('contrarreloj', partida.dificultad, 1);
  sesion.cuenta = Infinity;
  visor.escena.control.modo = 'exhibicion';
  visor.escena.auto.mostrar('alto');
  visor.escena.reiniciar();
  aplicarPartida();
  reiniciarMedicion();
  if (!vertical.matches && document.visibilityState !== 'hidden') bucle.iniciar();
}

function reiniciarMedicion(): void {
  paso.reiniciar();
  ventana.vaciar();
  resolucion?.descartarVentana();
}

function correr(tipo: TipoSesion = sesion.tipo): void {
  if (!visor || visor.contextoPerdido) return;
  sonido.iniciar();
  sonido.pausar(false);
  void pedirPantallaEncendida();
  if (partida.controles === 'inclinacion' && !controles.inclinacionLista) {
    // Tras reabrir la app, iOS pide de nuevo el permiso; este toque sirve para solicitarlo.
    void controles.pedirInclinacion().then((ok) => {
      if (ok) return;
      partida.controles = 'volante';
      aplicarPartida();
      tablero.mensaje('Sin permiso de movimiento: usas el volante', 'mal', 4);
    });
  }
  medidor.aplicar({ ...CONFIG_BASE, autos: tipo === 'carrera' ? PARTICIPANTES : 1 }, true);
  // La semilla cambia en cada carrera; en las pruebas es fija para repetirla igual.
  sesion.preparar(tipo, partida.dificultad, MODO_PRUEBA ? 7 : Date.now() % 2147483647);
  document.body.dataset.tipo = tipo;
  avisoCombustible = 0;
  finalVisto = false;
  elemento('final').hidden = true;
  tablero.reiniciar();
  const record = partida.records[sesion.circuito.id];
  if (record) sesion.cronometro.mejor = record;
  sesion.cuenta = CUENTA;
  sesion.golpe = 0;
  cuentaVista = -1;
  elemento('cuenta').textContent = '';
  ventanaCarrera.vaciar();
  fijarModo('carrera');
  const e = visor.escena;
  e.control.modo = 'persecucion';
  e.auto.mostrar('medio');
  e.reiniciar();
  elemento('avance').hidden = true;
  irA('escena');
  aplicarPartida();
  enPausa = false;
  reiniciarMedicion();
  tablero.actualizar();
  if (vertical.matches) pausar();
  else bucle.iniciar();
}

async function medir(tipo: 'barrido' | 'resistencia'): Promise<void> {
  if (preparando || !visor) return;
  preparando = true;
  bucle.detener();
  fijarModo(tipo);
  irA('escena');
  elemento('avance').hidden = false;
  barra.style.transform = 'scaleX(0)';
  textoAvance.textContent = 'Preparando la escena';
  try {
    void pedirPantallaEncendida();
    await esperarCuadros(2);
    registro.refresco = await medirRefresco();
    if (registro.refresco.limitadoA30 && !(await aceptarLimite())) {
      salir();
      return;
    }
    // Durante la espera el usuario pudo pausar y salir.
    if (pantalla() !== 'escena') return;
    carga.calibrar();
    sesion.preparar('contrarreloj', 'pro', 1, CONFIG_BASE.autos);
    sesion.cuenta = 0;
    visor.escena.control.modo = 'persecucion';
    visor.escena.auto.mostrar('medio');
    visor.escena.reiniciar();
    aplicarPartida();
    guardados = 0;
    prueba = tipo === 'barrido' ? new Barrido(medidor, duraciones) : new Resistencia(medidor, duraciones);
    registro.memoriaTexturasMB = visor.memoriaMB();
    reiniciarMedicion();
    if (vertical.matches || document.visibilityState === 'hidden') pausar();
    if (!enPausa) bucle.iniciar();
  } finally {
    preparando = false;
  }
}

function aceptarLimite(): Promise<boolean> {
  return new Promise((resolver) => {
    abrirDialogo('Tu equipo limita la animación a 30 fps', 'Suele ser el modo de bajo consumo o ahorro de batería. Desactívalo en los ajustes de batería y vuelve a medir. Con el límite activo la medición no sirve.', [
      { texto: 'Volver', principal: true, accion: () => resolver(false) },
      { texto: 'Medir igual', accion: () => resolver(true) },
    ]);
  });
}

function terminarPrueba(): void {
  guardarAvance(true);
  salir();
  abrirResultados();
}

function salir(): void {
  bucle.detener();
  if (prueba && !prueba.terminado) guardarAvance(true);
  if (modo === 'carrera' && ventanaCarrera.cantidad > 600) {
    registro.carrera = { fecha: new Date().toISOString(), vueltas: sesion.cronometro.vueltas, resumen: ventanaCarrera.resumir(), densidad: visor?.densidad ?? 0 };
    guardarRegistro(registro);
  }
  const volverATecnica = modo === 'barrido' || modo === 'resistencia';
  cerrarDialogo();
  void bloqueoPantalla?.release();
  bloqueoPantalla = undefined;
  exhibir();
  if (volverATecnica) abrirLista('tecnica');
}

/** Las pantallas opacas detienen el dibujo: no tiene sentido gastar batería detrás. */
function abrirLista(p: Pantalla): void {
  bucle.detener();
  irA(p);
}

function volverAlInicio(): void {
  irA('inicio');
  pintarInicio();
  reiniciarMedicion();
  if (visor && !visor.contextoPerdido && !vertical.matches) bucle.iniciar();
}

function abrirResultados(): void {
  mostrarResultados(elemento('resultados-cuerpo'), registro);
  abrirLista('resultados');
}

// --- Ciclo de vida ---

async function pedirPantallaEncendida(): Promise<void> {
  if (!('wakeLock' in navigator)) return;
  try {
    bloqueoPantalla = await navigator.wakeLock.request('screen');
    if (pantalla() !== 'escena') await bloqueoPantalla.release();
  } catch {
    // iOS puede negarlo, por ejemplo con batería baja. El juego sigue igual.
  }
}

function pausar(): void {
  if (enPausa) return;
  if (pantalla() === 'inicio') {
    bucle.detener();
    return;
  }
  if (pantalla() !== 'escena' || modo === 'edicion') return;
  if (!bucle.activo && !preparando) return;
  enPausa = true;
  bucle.detener();
  controles.soltarTodo();
  sonido.pausar(true);
  prueba?.interrumpir();
  mostrarPausa();
}

function opcionesPausa(): Parameters<typeof abrirDialogo>[2] {
  return [
    { texto: 'Continuar', principal: true, accion: reanudar },
    { texto: 'Reiniciar', accion: () => correr() },
    { texto: 'Ayuda', accion: abrirAyuda },
    { texto: panel.hidden ? 'Ver panel' : 'Ocultar panel', accion: () => {
      panel.hidden = !panel.hidden;
      hastaPanel = 0;
      reanudar();
    } },
    { texto: 'Salir', accion: salir },
  ];
}

function mostrarPausa(): void {
  if (visor?.contextoPerdido) {
    abrirDialogo('Recuperando los gráficos', 'El sistema liberó la memoria gráfica. Tu avance está guardado.', [{ texto: 'Salir', accion: salir }]);
    return;
  }
  if (modo === 'carrera') {
    const m = sesion.cronometro.mejor;
    if (sesion.tipo === 'carrera') {
      abrirDialogo('En pausa', `Vuelta ${Math.min(VUELTAS_CARRERA, sesion.cronometro.vueltas + 1)} de ${VUELTAS_CARRERA}, puesto ${sesion.jugador.puesto} de ${sesion.activos}.`, opcionesPausa());
      return;
    }
    abrirDialogo('En pausa', m ? `Tu mejor vuelta: ${formatearTiempo(m.tiempo)}` : 'Aún no tienes una vuelta válida.', opcionesPausa());
    return;
  }
  abrirDialogo('En pausa', prueba instanceof Barrido ? 'El caso en curso se repetirá al continuar.' : 'La escena está detenida.', [
    { texto: 'Continuar', principal: true, accion: reanudar },
    { texto: 'Salir', accion: salir },
  ]);
}

function reanudar(): void {
  if (!enPausa) return;
  if (visor?.contextoPerdido) {
    mostrarPausa();
    return;
  }
  enPausa = false;
  if (modo === 'carrera') {
    sonido.reanudar();
    sonido.pausar(false);
  }
  void pedirPantallaEncendida();
  reiniciarMedicion();
  bucle.iniciar();
}

function alPerderContexto(): void {
  if (enPausa) mostrarPausa();
  else pausar();
}

function alRecuperarContexto(): void {
  visor?.ajustar();
  if (enPausa) mostrarPausa();
  else if (pantalla() === 'inicio') volverAlInicio();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') pausar();
  else if (pantalla() === 'inicio') {
    actualizaciones?.buscar();
    volverAlInicio();
  }
});
window.addEventListener('pagehide', pausar);
vertical.addEventListener('change', () => {
  if (vertical.matches) pausar();
  else if (pantalla() === 'inicio') volverAlInicio();
});
new ResizeObserver(() => {
  if (pantalla() === 'tactil') tactil.ubicarZonas();
  if (!visor || visor.contextoPerdido) return;
  visor.ajustar();
  // Cambiar el tamaño borra el lienzo: en pausa hay que redibujar a mano.
  if (!bucle.activo && (pantalla() === 'escena' || pantalla() === 'inicio')) visor.dibujar(paso.alfa, 0);
}).observe(document.body);

// --- Interfaz ---

function estaInstalada(): boolean {
  return matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true);
}

function pintarInicio(): void {
  const c = sesion.circuito;
  elemento('circuito').textContent = `${c.pais}, ${c.nombre}`;
  elemento('circuito-datos').textContent = `${numero(sesion.pista.longitud / 1000, 2)} km a ${entero(c.altitud)} m de altura\n${VUELTAS_CARRERA} vueltas, ${PARTICIPANTES} autos, recarga obligatoria`;
  const r = partida.records[c.id];
  const m = partida.carreras[`${c.id}-${partida.dificultad}`];
  elemento('record').textContent = [m ? `Mejor puesto: ${m.puesto} de ${PARTICIPANTES}` : '', r ? `Récord: ${formatearTiempo(r.tiempo)}` : ''].filter(Boolean).join('. ');
  for (const b of elemento('dificultad').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.nivel === partida.dificultad));
}

const tactil = new PantallaTactil(elemento('tactil'), (resultado) => {
  registro.tactil = resultado;
  guardarRegistro(registro);
  irA('tecnica');
});

function abrirAjustes(): void {
  pintarAjustes(elemento('ajustes-cuerpo'), partida, {
    cambio: () => {
      aplicarPartida();
      guardarPartida(partida);
    },
    inclinacion: () => controles.pedirInclinacion(),
    calibrar: () => controles.calibrar(),
    mover: editarControles,
    exportar: () => void compartirArchivo('curva-brava-partida.json', JSON.stringify(partida)),
    importar: (texto) => {
      let valido = false;
      try {
        valido = (JSON.parse(texto) as { esquema?: unknown } | null)?.esquema === ESQUEMA_PARTIDA;
      } catch {
        // Texto ilegible: se informa al usuario.
      }
      if (!valido) return false;
      Object.assign(partida, interpretarPartida(texto));
      guardarPartida(partida);
      aplicarPartida();
      setTimeout(abrirAjustes, 900);
      return true;
    },
  });
  abrirLista('ajustes');
}

/** Se abre desde el menú o desde la pausa, y vuelve al mismo lugar. */
function abrirAyuda(): void {
  pintarAyuda(elemento('ayuda-cuerpo'));
  elemento('ayuda-cuerpo').scrollTop = 0;
  abrirLista('ayuda');
}

function cerrarAyuda(): void {
  if (!enPausa) {
    volverAlInicio();
    return;
  }
  irA('escena');
  visor?.dibujar(paso.alfa, 0);
  mostrarPausa();
}

/** Los controles se arrastran sobre la pista detenida. */
function editarControles(): void {
  fijarModo('edicion');
  document.body.dataset.toque = '1';
  irA('escena');
  elemento('edicion').hidden = false;
  elemento('avance').hidden = true;
  visor?.dibujar(1, 0);
}

let arrastre: { id: number; nombre: string; x: number; y: number; x0: number; y0: number } | undefined;
elemento('controles').addEventListener('pointerdown', (e) => {
  const nombre = (e.target as Element).closest<HTMLElement>('[data-control]')?.dataset.control;
  if (modo !== 'edicion' || !nombre || !(CONTROLES_MOVIBLES as readonly string[]).includes(nombre)) return;
  const p = partida.posiciones[nombre] ?? { x: 0, y: 0 };
  arrastre = { id: e.pointerId, nombre, x: e.clientX, y: e.clientY, x0: p.x, y0: p.y };
});
window.addEventListener('pointermove', (e) => {
  if (!arrastre || e.pointerId !== arrastre.id) return;
  partida.posiciones[arrastre.nombre] = { x: Math.round(arrastre.x0 + e.clientX - arrastre.x), y: Math.round(arrastre.y0 + e.clientY - arrastre.y) };
  controles.aplicarAjustes();
});
for (const t of ['pointerup', 'pointercancel'] as const) {
  window.addEventListener(t, () => {
    if (arrastre) guardarPartida(partida);
    arrastre = undefined;
  });
}

const alPulsar = (id: string, accion: () => void) => elemento(id).addEventListener('click', accion);
alPulsar('b-correr', () => correr('carrera'));
alPulsar('b-contrarreloj', () => correr('contrarreloj'));
alPulsar('b-otra', () => correr('carrera'));
alPulsar('b-final-salir', salir);
for (const b of elemento('dificultad').querySelectorAll('button')) {
  b.addEventListener('click', () => {
    partida.dificultad = b.dataset.nivel as Dificultad;
    guardarPartida(partida);
    pintarInicio();
  });
}
alPulsar('b-ayuda', abrirAyuda);
alPulsar('b-ayuda-volver', cerrarAyuda);
alPulsar('b-ajustes', abrirAjustes);
alPulsar('b-ajustes-volver', volverAlInicio);
alPulsar('b-tecnica', () => abrirLista('tecnica'));
alPulsar('b-tecnica-volver', volverAlInicio);
alPulsar('b-barrido', () => void medir('barrido'));
alPulsar('b-resistencia', () => void medir('resistencia'));
alPulsar('b-tactil', () => {
  irA('tactil');
  tactil.abrir();
});
alPulsar('b-resultados', abrirResultados);
alPulsar('b-volver', () => irA('tecnica'));
alPulsar('b-compartir', () => void compartirRegistro(registro));
alPulsar('b-actualizar', () => actualizaciones?.aplicar());
alPulsar('b-pausa', () => {
  if (!preparando) pausar();
});
alPulsar('b-restaurar', () => {
  partida.posiciones = {};
  controles.aplicarAjustes();
  guardarPartida(partida);
});
alPulsar('b-listo', () => {
  elemento('edicion').hidden = true;
  fijarModo('exhibicion');
  abrirAjustes();
});
const cambiarCamara = () => {
  if (!visor || modo !== 'carrera') return;
  const c = visor.escena.control;
  c.modo = c.modo === 'persecucion' ? 'capo' : 'persecucion';
  c.saltar();
};
alPulsar('b-camara', cambiarCamara);
controles.alCambiarCamara = cambiarCamara;
controles.alPausar = pausar;
controles.alReubicar = () => sesion.reubicar();

// Los controles táctiles aparecen con el primer dedo; con teclado o mando solo estorban.
if (matchMedia('(pointer: coarse)').matches) document.body.dataset.toque = '1';
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') document.body.dataset.toque = '1';
}, true);

// En iPhone la API Fullscreen no existe para elementos comunes; en Android y PC sí.
if (typeof document.documentElement.requestFullscreen === 'function' && !estaInstalada()) {
  elemento('b-completa').hidden = false;
  document.body.dataset.completa = '1';
  alPulsar('b-completa', () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()));
}

elemento('est-version').textContent = `${__VERSION__} (${__COMMIT__})`;
elemento('est-instalada').textContent = estaInstalada() ? 'Sí' : 'No, abierta en el navegador';
const esAndroid = /Android/.test(navigator.userAgent);
elemento('ayuda-instalar').hidden = estaInstalada() || !(esAndroid || /iPhone|iPad/.test(navigator.userAgent));
if (esAndroid) elemento('ayuda-instalar').textContent = 'Para instalar: menú del navegador, luego "Agregar a la pantalla principal".';
bloquearGestos(document.body);

const textoOffline = elemento('est-offline');
if (!import.meta.env.PROD || !('serviceWorker' in navigator)) textoOffline.textContent = 'No disponible aquí';
registrarServiceWorker(
  (estado) => {
    textoOffline.textContent = estado.guardados >= estado.total ? 'Listo' : `Incompleto (${estado.guardados}/${estado.total})`;
  },
  () => {
    elemento('actualizacion').hidden = false;
    // Ocupan el mismo lugar; quien recibe una versión nueva ya conoce la app.
    elemento('ayuda-instalar').hidden = true;
  },
)
  .then((a) => (actualizaciones = a))
  .catch(() => (textoOffline.textContent = 'No se pudo preparar'));

// --- Carga ---

async function arrancar(): Promise<void> {
  const [{ Visor }, { cargarRecursos }, { COLORES }] = await Promise.all([import('./render/visor'), import('./render/recursos'), import('./render/auto')]);
  const recursos = await cargarRecursos((f) => (elemento('carga-barra').style.transform = `scaleX(${f * 0.9})`));
  elemento('carga-texto').textContent = 'Armando la pista';
  await esperarCuadros(2);
  visor = new Visor(lienzo, sesion, recursos, alPerderContexto, alRecuperarContexto);
  registro.dispositivo = {
    agente: navigator.userAgent,
    pantalla: `${screen.width} x ${screen.height}, vista ${innerWidth} x ${innerHeight}`,
    densidadPantalla: devicePixelRatio,
    instalada: estaInstalada(),
    gpu: visor.descripcionGpu(),
    texturaMaxima: visor.renderer.capabilities.maxTextureSize,
  };
  elemento('colores').replaceChildren(
    ...COLORES.map((c, i) => {
      const b = crear('button');
      b.style.setProperty('--c', `#${c.hex.toString(16).padStart(6, '0')}`);
      b.setAttribute('aria-label', c.nombre);
      b.setAttribute('aria-pressed', String(i === partida.color));
      b.addEventListener('click', () => {
        partida.color = i;
        guardarPartida(partida);
        aplicarPartida();
        [...elemento('colores').children].forEach((x, k) => x.setAttribute('aria-pressed', String(k === i)));
      });
      return b;
    }),
  );
  // Compila los materiales antes de mostrar nada, para no trabarse en la primera curva.
  visor.aplicar({ ...CONFIG_BASE, autos: 1 });
  await visor.precompilar();
  exhibir();
  visor.dibujar(1, 0);
  elemento('carga').remove();
}

pintarInicio();
arrancar().catch((error: unknown) => {
  elemento('carga-texto').textContent = `No se pudo cargar el juego: ${error instanceof Error ? error.message : String(error)}. Recarga la página.`;
});

if (MODO_PRUEBA) {
  Object.assign(globalThis, {
    __curvaBrava: { visor: () => visor, sesion, tablero, registro, partida, controles, activo: () => bucle.activo, enPausa: () => enPausa, modo: () => modo, pausar },
  });
}
