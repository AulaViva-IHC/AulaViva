// Contexto de cada petición (AsyncLocalStorage): el middleware guarda aquí el idioma y el repositorio lo lee
// para devolver los títulos de los cursos y los avisos ya localizados, sin pasar el idioma por cada función.
//   idiomaContenido() → el elegido en el menú: títulos de cursos en quechua o inglés si existen (titulo_qu / titulo_en)
//   idiomaInterfaz()  → el de la interfaz de la pantalla (los textos armados en el servidor, como los avisos)
// Fuera de una petición (scripts, db:setup) vale español.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Idioma } from '../i18n';

interface Contexto {
  idioma: Idioma;
  idiomaUI: Idioma;
}

const almacen = new AsyncLocalStorage<Contexto>();

export function conContexto<T>(contexto: Contexto, fn: () => T): T {
  return almacen.run(contexto, fn);
}

export const idiomaContenido = (): Idioma => almacen.getStore()?.idioma ?? 'es';
export const idiomaInterfaz = (): Idioma => almacen.getStore()?.idiomaUI ?? 'es';

/** Título de un curso en el idioma elegido (si la base lo tiene) con su lang; si no, el original en español. */
export function tituloLocal(f: { titulo: string; titulo_qu?: string | null; titulo_en?: string | null }): { titulo: string; tituloLang: Idioma } {
  const idioma = idiomaContenido();
  const traducido = idioma === 'qu' ? f.titulo_qu?.trim() : idioma === 'en' ? f.titulo_en?.trim() : '';
  return traducido ? { titulo: traducido, tituloLang: idioma } : { titulo: f.titulo, tituloLang: 'es' };
}
