// Columna flotante de abajo a la derecha ("Instalar app" + "Ayuda", Publico.astro).
// Mide cuánto ocupa desde el borde inferior de la ventana (alto + separación + área segura) y lo deja en
// --alto-flotantes sobre <html>. Ese valor es el espacio que reservan debajo el <main> del área con sesión, el pie
// público, Acceso y el <body> de las páginas simples, y la altura a la que sube el aviso "Deshacer": así los
// flotantes nunca tapan la última acción, un campo ni el propio "Deshacer".
// Sin nada visible (p. ej. durante una evaluación, donde "Ayuda" se oculta) el espacio es 0.
const html = document.documentElement;
const columna = document.querySelector<HTMLElement>('[data-flotantes]');

/** Separación entre la columna y el contenido que queda encima (16 px, --e3). */
const SEPARACION = 16;

function medir(): void {
  if (!columna) return;
  // En el móvil, en Iniciar sesión y Crear cuenta la columna va en el flujo (static, al final): no reserva espacio.
  if (getComputedStyle(columna).position !== 'fixed') {
    if (html.style.getPropertyValue('--alto-flotantes') !== '0px') html.style.setProperty('--alto-flotantes', '0px');
    return;
  }
  const caja = columna.getBoundingClientRect();
  const alto = caja.height < 1 ? 0 : Math.ceil(window.innerHeight - caja.top + SEPARACION);
  const valor = `${Math.max(0, alto)}px`;
  if (html.style.getPropertyValue('--alto-flotantes') !== valor) html.style.setProperty('--alto-flotantes', valor);
}

if (columna && !html.dataset.flotantesListo) {
  html.dataset.flotantesListo = '1';
  medir();
  // Cambia cuando aparece "Instalar app", cuando "Ayuda" se compacta (< 600 px) o se oculta.
  if ('ResizeObserver' in window) new ResizeObserver(medir).observe(columna);
  window.addEventListener('resize', medir, { passive: true });

  // Mientras se escribe en un campo (texto, correo, contraseña, número, área de texto o lista), la columna se vuelve
  // invisible en el móvil (< 900 px, por CSS: max-md:[&.en-campo]:invisible): así "Ayuda" no tapa el ojo de la
  // contraseña, un enlace ni el propio campo. Conserva su tamaño, así el espacio reservado no cambia y nada salta.
  const NO_TEXTO = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image', 'hidden']);
  const esCampo = (el: EventTarget | null): boolean =>
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el instanceof HTMLInputElement && !NO_TEXTO.has(el.type)) ||
    (el instanceof HTMLElement && el.isContentEditable);
  document.addEventListener('focusin', (e) => columna.classList.toggle('en-campo', esCampo(e.target) && !columna.contains(e.target as Node)));
  document.addEventListener('focusout', (e) => {
    if (!esCampo(e.relatedTarget)) columna.classList.remove('en-campo');
  });
}
