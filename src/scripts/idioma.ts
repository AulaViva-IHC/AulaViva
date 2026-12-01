// Selector de idioma (Act. 17) · español / quechua, sin recargar la página.
// Al elegir un idioma:
//   1. guarda la cookie "idioma" (1 año, SameSite=Lax, path=/): la próxima carga ya llega traducida
//      desde el servidor (middleware.ts → Astro.locals.idioma), sin parpadeo;
//   2. reemplaza al instante los textos marcados en el HTML:
//        data-i18n="clave"                    → textContent (con data-i18n-n para {n})
//        data-i18n-attr="aria-label:clave;title:otra" → atributos (aria-label, title, placeholder…)
//        data-i18n-lang                       → atributo lang de esa región
//        data-texto-es / data-texto-qu        → contenido de la base (descripción del curso) con su lang
//        <time data-formato="fecha-hora">     → fecha y hora regionales
//      también dentro de los <template>, para que lo que se pinte después ya salga traducido;
//   3. actualiza <html lang>, document.title y la descripción (solo en páginas traducidas);
//   4. avisa con el evento "idioma:cambio" (catalogo.ts vuelve a pintar las tarjetas);
//   5. confirma con la firma de Éxito (visual + earcon + vibración + aria-live).
import { COOKIE_IDIOMA, esIdioma, estresar, formatearFechaHora, t, type Idioma, type Variables } from '../i18n';
import { ponerEstado } from './boton';
import { retroalimentar } from './multimodal';
import { ESPERA_EXITO_MS, esperar } from './util';

export const EVENTO_IDIOMA = 'idioma:cambio';
const UN_ANO_S = 60 * 60 * 24 * 365;

/** Idioma con el que el servidor pintó la página (o el último elegido). */
export function idiomaActual(): Idioma {
  const valor = document.documentElement.dataset.idioma;
  return esIdioma(valor) ? valor : 'es';
}

/** ?i18n=estres (solo desarrollo): el servidor marca <html data-i18n-modo="estres">. */
export function enEstres(): boolean {
  return document.documentElement.dataset.i18nModo === 'estres';
}

/** t() del navegador: respeta el modo estrés. */
export function tr(idioma: Idioma, clave: string, variables?: Variables): string {
  const texto = t(idioma, clave, variables);
  return enEstres() ? estresar(texto) : texto;
}

function variablesDe(el: HTMLElement): Variables | undefined {
  return el.dataset.i18nN !== undefined ? { n: el.dataset.i18nN } : undefined;
}

/** Traduce todo lo marcado dentro de `raiz`. */
export function aplicarIdioma(idioma: Idioma, raiz: ParentNode = document): void {
  for (const el of raiz.querySelectorAll<HTMLElement>('[data-i18n]')) {
    if (el.dataset.i18n) el.textContent = tr(idioma, el.dataset.i18n, variablesDe(el));
  }
  for (const el of raiz.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    for (const par of (el.dataset.i18nAttr ?? '').split(';')) {
      const [atributo, clave] = par.split(':').map((s) => s.trim());
      if (atributo && clave) el.setAttribute(atributo, tr(idioma, clave, variablesDe(el)));
    }
  }
  for (const el of raiz.querySelectorAll<HTMLElement>('[data-i18n-lang]')) el.lang = idioma;
  // Contenido de la base con versión en quechua (p. ej. la descripción del curso en el detalle):
  // data-texto-es y data-texto-qu; si no hay versión en quechua, queda en español con lang="es".
  for (const el of raiz.querySelectorAll<HTMLElement>('[data-texto-es]')) {
    const enQuechua = idioma === 'qu' && !!el.dataset.textoQu;
    el.textContent = (enQuechua ? el.dataset.textoQu : el.dataset.textoEs) ?? '';
    el.lang = enQuechua ? 'qu' : 'es';
  }
  for (const el of raiz.querySelectorAll<HTMLTimeElement>('time[data-formato="fecha-hora"]')) {
    el.textContent = formatearFechaHora(el.dateTime, idioma);
  }
}

export function cambiarIdioma(idioma: Idioma): void {
  const html = document.documentElement;
  html.dataset.idioma = idioma;
  document.cookie = `${COOKIE_IDIOMA}=${idioma}; Max-Age=${UN_ANO_S}; Path=/; SameSite=Lax`;

  aplicarIdioma(idioma);
  for (const plantilla of document.querySelectorAll('template')) aplicarIdioma(idioma, plantilla.content);

  // Solo las páginas traducidas por completo cambian el idioma del documento.
  if (html.dataset.i18nTitulo) {
    html.lang = idioma;
    document.title = `${tr(idioma, html.dataset.i18nTitulo)} · AulaViva`;
  }
  if (html.dataset.i18nDescripcion) {
    document.querySelector('meta[name="description"]')?.setAttribute('content', tr(idioma, html.dataset.i18nDescripcion));
  }
  document.dispatchEvent(new CustomEvent<Idioma>(EVENTO_IDIOMA, { detail: idioma }));
}

/**
 * Menú desplegable de idioma de CabeceraPublica.astro (patrón "menu button" de WAI-ARIA):
 * botón con aria-haspopup/aria-expanded y lista role="menu" con opciones role="menuitemradio" + aria-checked.
 *   · Clic, Enter, Espacio o ↓ en el botón → abre y enfoca el idioma activo (↑ enfoca el último).
 *   · ↑ / ↓ (circular), Inicio / Fin → mueven el foco; Enter / Espacio / clic → eligen.
 *   · Esc, Tab o clic fuera → cierran; Esc y elegir devuelven el foco al botón.
 * El clic + vibración al presionar los da la escucha global de multimodal.ts (también para menuitemradio);
 * al elegir, el botón muestra la firma de Éxito (visual + earcon + vibración + aria-live).
 */
export function iniciarSelector(grupo: HTMLElement): void {
  const boton = grupo.querySelector<HTMLButtonElement>('[data-idioma-boton]');
  const menu = grupo.querySelector<HTMLElement>('[data-idioma-menu]');
  const actual = grupo.querySelector<HTMLElement>('[data-idioma-actual]');
  if (!boton || !menu) return;
  const opciones = [...menu.querySelectorAll<HTMLElement>('[data-idioma-opcion]')];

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
    const elegido = opcion.dataset.idiomaOpcion;
    delete opcion.dataset.presion; // el foco vuelve al botón antes de soltar la tecla
    cerrar(true);
    if (!esIdioma(elegido) || opcion.getAttribute('aria-checked') === 'true') return;
    for (const o of opciones) o.setAttribute('aria-checked', String(o === opcion));
    // El botón pasa al idioma elegido: "Idioma: Español" / "Simi: Runasimi"
    if (actual) actual.textContent = t(elegido, 'idioma.boton');
    boton!.lang = elegido;
    cambiarIdioma(elegido);
    retroalimentar(boton!, 'exito', t(elegido, 'idioma.boton'));
    await esperar(ESPERA_EXITO_MS);
    ponerEstado(boton!, 'normal');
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
  // Clic o toque fuera del selector → cerrar (sin robar el foco a lo que se tocó)
  document.addEventListener('pointerdown', (e) => {
    if (abierto() && !grupo.contains(e.target as Node)) cerrar(false);
  });
  // Si el foco sale del selector por cualquier vía, el menú no queda abierto
  grupo.addEventListener('focusout', (e) => {
    if (abierto() && !grupo.contains(e.relatedTarget as Node | null)) cerrar(false);
  });
}
