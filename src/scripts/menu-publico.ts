// Menú de la cabecera pública en modo compacto (CabeceraPublica.astro): botón "Menú" que abre y cierra el panel
// con los enlaces, Idioma, Tema, la cuenta e "Instalar app" (patrón disclosure: aria-expanded + aria-controls).
// Esc cierra y devuelve el foco al botón; un clic fuera o elegir un enlace también lo cierran.
// El clic + vibración al presionar los da la escucha global de multimodal.ts.
export function iniciarMenuPublico(): void {
  const cab = document.querySelector<HTMLElement>('[data-cabecera-publica]');
  const boton = cab?.querySelector<HTMLButtonElement>('[data-menu-publico]');
  const panel = cab?.querySelector<HTMLElement>('[data-panel-publico]');
  if (!cab || !boton || !panel || cab.dataset.menuListo) return;
  cab.dataset.menuListo = '1';
  const abierto = () => boton.getAttribute('aria-expanded') === 'true';
  const cerrar = (enfocar: boolean) => {
    if (!abierto()) return;
    boton.setAttribute('aria-expanded', 'false');
    if (enfocar) boton.focus();
  };
  boton.addEventListener('click', () => boton.setAttribute('aria-expanded', String(!abierto())));
  cab.addEventListener('keydown', (e) => {
    // Los menús de Idioma y Tema cierran primero su propia lista con Esc.
    if (e.key !== 'Escape' || !abierto() || (e.target as Element).closest('[role="menu"]')) return;
    if ((e.target as Element).closest('[aria-expanded="true"][data-menu-boton]')) return;
    e.preventDefault();
    cerrar(true);
  });
  document.addEventListener('pointerdown', (e) => {
    if (abierto() && !cab.contains(e.target as Node)) cerrar(false);
  });
  panel.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a, [data-instalar-accion]')) cerrar(false);
  });
}
