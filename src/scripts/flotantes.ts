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
}
