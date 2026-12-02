// Textos del navegador en el idioma de la interfaz de la pantalla (<html data-idioma-ui>, lo pone Publico.astro).
//   tx('clase.marcada')            → "Lesson marked as completed" (en) / "Clase marcada como completada" (es)
//   tx('catalogo.clases', { n })   → con interpolación de {n}
//   idiomaUI()                     → 'es' | 'qu' | 'en' (para los formatos de fecha, hora y moneda)
// Respeta el modo estrés (?i18n=estres, solo desarrollo). No importa idioma.ts para no crear ciclos con
// multimodal.ts y conexion.ts.
import { esIdioma, estresar, t, type Idioma, type Variables } from '../i18n';

export function idiomaUI(): Idioma {
  const valor = document.documentElement.dataset.idiomaUi;
  return esIdioma(valor) ? valor : 'es';
}

export function tx(clave: string, variables?: Variables): string {
  const texto = t(idiomaUI(), clave, variables);
  return document.documentElement.dataset.i18nModo === 'estres' ? estresar(texto) : texto;
}
