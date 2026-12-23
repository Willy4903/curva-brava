/** Evita zoom, desplazamiento, selección y menú contextual. El CSS cubre el resto con touch-action. */
export function bloquearGestos(raiz: HTMLElement): void {
  const evitar = (e: Event) => {
    if (e.cancelable) e.preventDefault();
  };
  for (const tipo of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart', 'dragstart']) {
    document.addEventListener(tipo, evitar, { passive: false });
  }
  raiz.addEventListener(
    'touchmove',
    (e) => {
      if (!(e.target instanceof Element && e.target.closest('[data-desplaza]'))) evitar(e);
    },
    { passive: false },
  );
}
