// Tema de la interfaz: Claro, Oscuro o Alto contraste (lo usan el servidor y el navegador).
// <html data-tema="claro" | "oscuro" | "contraste">: tokens.css (oscuro) y contraste.css hacen el resto.
// La elección se guarda en la cookie "tema" (1 año). Sin cookie decide el sistema antes de pintar
// (script en línea de Publico.astro): prefers-contrast: more → contraste; prefers-color-scheme: dark → oscuro.

export type Tema = 'claro' | 'oscuro' | 'contraste';
export const TEMAS: readonly Tema[] = ['claro', 'oscuro', 'contraste'];
export const COOKIE_TEMA = 'tema';

export function esTema(valor: unknown): valor is Tema {
  return valor === 'claro' || valor === 'oscuro' || valor === 'contraste';
}

/** Tema guardado en las cookies; acepta la cookie antigua "contraste=alto" de la Act. 18. */
export function temaDeCookies(tema: string | undefined, contrasteAntiguo: string | undefined): Tema | null {
  if (esTema(tema)) return tema;
  return contrasteAntiguo === 'alto' ? 'contraste' : null;
}
