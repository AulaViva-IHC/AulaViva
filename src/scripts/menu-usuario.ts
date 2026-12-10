// Menú de la cuenta (avatar + nombre ▾) · patrón "menu button" de WAI-ARIA con enlaces (role="menuitem").
//   · Clic, Enter o Espacio en el botón → abre y enfoca la primera opción; ↓ abre en la primera y ↑ en la última.
//   · ↑ / ↓ (circular), Inicio / Fin → mueven el foco; Enter (o Espacio) abre el enlace o cierra la sesión.
//   · Esc → cierra y devuelve el foco al botón; Tab o clic fuera → cierran.
// El clic + vibración al presionar los da la escucha global de multimodal.ts (role="menuitem").
// Marcado: [data-menu-usuario] > [data-menu-boton] + [data-menu-lista] > [role="menuitem"].

export function iniciarMenuUsuario(grupo: HTMLElement): void {
  if (grupo.dataset.menuListo) return;
  const boton = grupo.querySelector<HTMLButtonElement>('[data-menu-boton]');
  const menu = grupo.querySelector<HTMLElement>('[data-menu-lista]');
  if (!boton || !menu) return;
  grupo.dataset.menuListo = '1';
  // Se leen cada vez: la opción «Instalar app» aparece o desaparece según el navegador (scripts/pwa.ts).
  const visibles = () => [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')].filter((o) => !o.closest('[hidden]'));

  const abierto = () => boton.getAttribute('aria-expanded') === 'true';
  const enfocar = (i: number) => {
    const opciones = visibles();
    opciones[(i + opciones.length) % opciones.length]?.focus();
  };

  function abrir(primera = true): void {
    menu!.hidden = false;
    boton!.setAttribute('aria-expanded', 'true');
    enfocar(primera ? 0 : -1);
  }
  function cerrar(devolverFoco: boolean): void {
    if (!abierto()) return;
    menu!.hidden = true;
    boton!.setAttribute('aria-expanded', 'false');
    if (devolverFoco) boton!.focus();
  }

  boton.addEventListener('click', () => (abierto() ? cerrar(true) : abrir()));
  boton.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      abrir(e.key === 'ArrowDown');
    }
  });

  menu.addEventListener('keydown', (e) => {
    const opciones = visibles();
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
      case ' ':
        // En un enlace, Espacio no hace nada por defecto: aquí lo abre como Enter
        e.preventDefault();
        opciones[i]?.click();
        break;
      case 'Escape':
        e.preventDefault();
        cerrar(true);
        break;
      case 'Tab':
        cerrar(false);
        break;
    }
  });
  // «Instalar app» abre el diálogo del navegador: el menú se cierra y el foco vuelve al botón.
  menu.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-instalar-accion]')) cerrar(true);
  });
  document.addEventListener('pointerdown', (e) => {
    if (abierto() && !grupo.contains(e.target as Node)) cerrar(false);
  });
  grupo.addEventListener('focusout', (e) => {
    if (abierto() && !grupo.contains(e.relatedTarget as Node | null)) cerrar(false);
  });

  // "Cerrar sesión": una sola vez (sin doble envío) y con "Cerrando sesión…"
  const form = menu.querySelector<HTMLFormElement>('[data-salir-menu]');
  form?.addEventListener('submit', (e) => {
    const salir = form.querySelector<HTMLButtonElement>('button')!;
    if (salir.getAttribute('aria-busy') === 'true') {
      e.preventDefault();
      return;
    }
    salir.setAttribute('aria-busy', 'true');
    const texto = salir.querySelector<HTMLElement>('[data-texto-salir]');
    if (texto && salir.dataset.textoCerrando) texto.textContent = salir.dataset.textoCerrando;
  });
}
