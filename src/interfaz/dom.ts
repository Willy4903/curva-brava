export function elemento<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Falta el elemento #${id}`);
  return e as T;
}

export function crear(etiqueta: string, clase = '', texto = ''): HTMLElement {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
}

/** Decimales con coma, como se usa en la interfaz. */
export function numero(valor: number, decimales = 1): string {
  return valor.toFixed(decimales).replace('.', ',');
}

/** Miles con espacio fino, para no confundirlos con los decimales. */
export function entero(valor: number): string {
  return String(Math.round(valor)).replace(/\B(?=(\d{3})+$)/g, '\u202f');
}

export interface BotonDialogo {
  texto: string;
  principal?: boolean;
  accion: () => void;
}

export function abrirDialogo(titulo: string, texto: string, botones: BotonDialogo[]): void {
  elemento('dialogo-titulo').textContent = titulo;
  elemento('dialogo-texto').textContent = texto;
  elemento('dialogo-botones').replaceChildren(
    ...botones.map((b) => {
      const boton = crear('button', b.principal ? 'principal' : '', b.texto);
      boton.addEventListener('click', () => {
        cerrarDialogo();
        b.accion();
      });
      return boton;
    }),
  );
  elemento('dialogo').hidden = false;
}

export function cerrarDialogo(): void {
  elemento('dialogo').hidden = true;
}
