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
import { cargarDiccionario, COOKIE_IDIOMA, esIdioma, estresar, formatearFechaHora, t, type Idioma, type Variables } from '../i18n';
import { ponerEstado } from './boton';
import { retroalimentar } from './multimodal';
import { ESPERA_EXITO_MS, esperar } from './util';
import { iniciarMenu } from './menu-opciones';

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

/**
 * ¿Esta página puede cambiar al idioma `idioma` sin recargar? Solo las marcadas por completo con data-i18n
 * (las que pasan claveTitulo a Publico: portada, 404, 500) y, si es quechua, solo las que tienen quechua.
 * Las demás se recargan: el servidor ya las pinta en el idioma nuevo (cookie) y no queda nada a medias.
 */
function cambiaEnVivo(idioma: Idioma): boolean {
  const html = document.documentElement;
  return Boolean(html.dataset.i18nTitulo) && (idioma !== 'qu' || html.dataset.quechua !== undefined);
}

/** Se emite justo antes de recargar la página por un cambio de idioma. */
export const EVENTO_ANTES_DE_RECARGAR = 'aulaviva:antes-de-recargar';

export function cambiarIdioma(idioma: Idioma): void {
  const html = document.documentElement;
  html.dataset.idioma = idioma;
  document.cookie = `${COOKIE_IDIOMA}=${idioma}; Max-Age=${UN_ANO_S}; Path=/; SameSite=Lax`;
  if (!cambiaEnVivo(idioma)) {
    // Antes de recargar: los formularios a medio llenar (data-conservar) se copian para no perder lo escrito
    // (p. ej. nombre y correo en Crear cuenta). Lo hace conexion.ts; las contraseñas nunca se copian.
    document.dispatchEvent(new Event(EVENTO_ANTES_DE_RECARGAR));
    window.location.reload();
    return;
  }
  html.dataset.idiomaUi = idioma;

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
 * Menú de idioma (MenuIdioma.astro). Teclado, foco y cierre: src/scripts/menu-opciones.ts.
 * Al elegir, el botón pasa al idioma elegido ("Idioma: Español" / "Simi: Runasimi") y muestra la firma
 * de Éxito (visual + earcon + vibración + aria-live).
 */
export function iniciarSelector(grupo: HTMLElement): void {
  const actual = grupo.querySelector<HTMLElement>('[data-idioma-actual]');
  iniciarMenu(grupo, async (elegido, boton) => {
    if (!esIdioma(elegido)) return;
    // El navegador solo trae el diccionario de la página: el del idioma elegido llega ahora (ver i18n/index.ts).
    await cargarDiccionario(elegido);
    if (actual) {
      const [etiqueta, nombre] = actual.querySelectorAll('span');
      if (etiqueta) etiqueta.textContent = `${t(elegido, 'idioma.etiqueta')}: `;
      if (nombre) nombre.textContent = t(elegido, 'idioma.nombreCorto');
    }
    boton.lang = elegido;
    cambiarIdioma(elegido);
    if (!cambiaEnVivo(elegido)) return; // la página se recarga ya traducida
    // Act. 26: «Runasimi (quechua)» → «Runasimi (Quechua)»: el paréntesis va en el idioma nuevo (con su lang).
    for (const opcion of document.querySelectorAll<HTMLElement>('[data-selector-idioma] [data-menu-opcion]')) {
      const en = opcion.querySelector<HTMLElement>('[data-idioma-en]');
      const cual = opcion.dataset.menuOpcion ?? '';
      if (!en || !esIdioma(cual)) continue;
      en.lang = elegido;
      en.textContent = `(${t(elegido, `idioma.nombreEn.${cual}`)})`;
      en.hidden = cual === elegido;
    }
    retroalimentar(boton, 'exito', t(elegido, 'idioma.boton'));
    await esperar(ESPERA_EXITO_MS);
    ponerEstado(boton, 'normal');
  });
}
