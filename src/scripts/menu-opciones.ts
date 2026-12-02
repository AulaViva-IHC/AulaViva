// Menú desplegable de opciones (idioma y tema) · patrón "menu button" de WAI-ARIA.
// Botón con aria-haspopup/aria-expanded y lista role="menu" con opciones role="menuitemradio" + aria-checked.
//   · Clic, Enter, Espacio o ↓ en el botón → abre y enfoca la opción activa (↑ enfoca la última).
//   · ↑ / ↓ (circular), Inicio / Fin → mueven el foco; Enter / Espacio / clic → eligen.
//   · Esc, Tab o clic fuera → cierran; Esc y elegir devuelven el foco al botón.
// El clic + vibración al presionar los da la escucha global de multimodal.ts (también para menuitemradio).
// Marcado: [data-menu-op] > [data-menu-boton] + [data-menu-lista] > [data-menu-opcion="valor"].

export type AlElegir = (valor: string, boton: HTMLButtonElement) => void | Promise<void>;

/** Marca como elegida la opción `valor` en el menú (sin avisar). */
export function marcarOpcion(grupo: HTMLElement, valor: string): void {
  for (const o of grupo.querySelectorAll<HTMLElement>('[data-menu-opcion]')) {
    o.setAttribute('aria-checked', String(o.dataset.menuOpcion === valor));
  }
}

export function iniciarMenu(grupo: HTMLElement, alElegir: AlElegir): void {
  if (grupo.dataset.menuListo) return;
  const boton = grupo.querySelector<HTMLButtonElement>('[data-menu-boton]');
  const menu = grupo.querySelector<HTMLElement>('[data-menu-lista]');
  if (!boton || !menu) return;
  grupo.dataset.menuListo = '1';
  const opciones = [...menu.querySelectorAll<HTMLElement>('[data-menu-opcion]')];

  const abierto = () => boton.getAttribute('aria-expanded') === 'true';
  const enfocar = (i: number) => opciones[(i + opciones.length) % opciones.length]?.focus();
  const indiceActivo = () => Math.max(0, opciones.findIndex((o) => o.getAttribute('aria-checked') === 'true'));

  function abrir(enfoque: 'activo' | 'ultimo' = 'activo'): void {
    menu!.hidden = false;
    boton!.setAttribute('aria-expanded', 'true');
    enfocar(enfoque === 'ultimo' ? opciones.length - 1 : indiceActivo());
  }
  function cerrar(devolverFoco: boolean): void {
    if (!abierto()) return;
    menu!.hidden = true;
    boton!.setAttribute('aria-expanded', 'false');
    if (devolverFoco) boton!.focus();
  }

  async function elegir(opcion: HTMLElement): Promise<void> {
    delete opcion.dataset.presion; // el foco vuelve al botón antes de soltar la tecla
    cerrar(true);
    const valor = opcion.dataset.menuOpcion;
    if (!valor || opcion.getAttribute('aria-checked') === 'true') return;
    marcarOpcion(grupo, valor);
    await alElegir(valor, boton!);
  }

  boton.addEventListener('click', () => (abierto() ? cerrar(true) : abrir()));
  boton.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      abrir(e.key === 'ArrowUp' ? 'ultimo' : 'activo');
    }
  });

  menu.addEventListener('keydown', (e) => {
    const i = opciones.indexOf(document.activeElement as HTMLElement);
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        enfocar(i + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        enfocar(i - 1);
        break;
      case 'Home':
        e.preventDefault();
        enfocar(0);
        break;
      case 'End':
        e.preventDefault();
        enfocar(opciones.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (opciones[i]) void elegir(opciones[i]);
        break;
      case 'Escape':
        e.preventDefault();
        cerrar(true);
        break;
      case 'Tab':
        // Tab sigue su camino natural desde el botón; el menú solo se cierra
        cerrar(false);
        break;
    }
  });
  for (const opcion of opciones) {
    opcion.addEventListener('click', () => void elegir(opcion));
  }
  // Clic o toque fuera del menú → cerrar (sin robar el foco a lo que se tocó)
  document.addEventListener('pointerdown', (e) => {
    if (abierto() && !grupo.contains(e.target as Node)) cerrar(false);
  });
  // Si el foco sale del menú por cualquier vía, no queda abierto
  grupo.addEventListener('focusout', (e) => {
    if (abierto() && !grupo.contains(e.relatedTarget as Node | null)) cerrar(false);
  });
}
