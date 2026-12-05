/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Usuario con sesión, o null si nadie inició sesión. */
    usuario: import('./lib/repositorio').Usuario | null;
    /** Idioma de la interfaz (cookie "idioma"; por defecto español). Act. 17. */
    idioma: import('./i18n').Idioma;
    /** Idioma de la interfaz de esta pantalla (el elegido; /estados siempre en español). */
    idiomaUI: import('./i18n').Idioma;
    /** Prueba de estrés de traducciones (?i18n=estres, solo desarrollo). */
    estres: boolean;
    /** Tema (cookie "tema"): 'claro', 'oscuro', 'contraste', 'daltonismo' o null si no eligió (manda el sistema). */
    tema: import('./lib/tema').Tema | null;
  }
}
