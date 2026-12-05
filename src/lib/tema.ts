// Tema de la interfaz: Claro, Oscuro, Alto contraste o Daltonismo (lo usan el servidor y el navegador).
// <html data-tema="claro" | "oscuro" | "contraste" | "daltonismo">: tokens.css (oscuro, daltonismo) y contraste.css hacen el resto.
// Daltonismo nunca lo elige el sistema: solo la persona, desde el menú.
// La elección se guarda en la cookie "tema" (1 año). Sin cookie decide el sistema antes de pintar
// (script en línea de Publico.astro): prefers-contrast: more → contraste; prefers-color-scheme: dark → oscuro.

export type Tema = 'claro' | 'oscuro' | 'contraste' | 'daltonismo';
export const TEMAS: readonly Tema[] = ['claro', 'oscuro', 'contraste', 'daltonismo'];
export const COOKIE_TEMA = 'tema';

export function esTema(valor: unknown): valor is Tema {
  return valor === 'claro' || valor === 'oscuro' || valor === 'contraste' || valor === 'daltonismo';
}

/** Tema guardado en las cookies; acepta la cookie antigua "contraste=alto" de la Act. 18. */
export function temaDeCookies(tema: string | undefined, contrasteAntiguo: string | undefined): Tema | null {
  if (esTema(tema)) return tema;
  return contrasteAntiguo === 'alto' ? 'contraste' : null;
}
