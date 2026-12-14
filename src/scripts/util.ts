// Utilidades compartidas por los scripts del navegador.

export const $ = <T extends Element>(selector: string, raiz: ParentNode = document) =>
  raiz.querySelector<T>(selector)!;

export const $$ = <T extends Element>(selector: string, raiz: ParentNode = document) => [
  ...raiz.querySelectorAll<T>(selector),
];

export const esperar = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/** Tiempo mínimo del estado "cargando": el giro se alcanza a ver y no parpadea. */
export const CARGA_MINIMA_MS = 350;
/** Tiempo para ver el estado de éxito antes de cambiar de página. */
export const ESPERA_EXITO_MS = 700;

/** Correo recordado en este dispositivo: solo si la persona marcó «Recordar mi correo» al entrar (nunca de un admin). */
export const CLAVE_CORREO_RECORDADO = 'aulaviva:correoRecordado';
/** Antes se guardaba el último correo sin preguntar: el login borra esta clave al abrir. */
export const CLAVE_ULTIMO_CORREO_ANTIGUA = 'aulaviva:ultimoCorreo';
/** Correo que pasa de Crear cuenta al login en esta pestaña ("Ese correo ya tiene una cuenta" → Inicia sesión). Solo rellena, no se recuerda. */
export const CLAVE_CORREO_PASADO = 'aulaviva:correoPasado';

/** Espera lo que falte para completar CARGA_MINIMA_MS desde `inicio`. */
export function completarCarga(inicio: number): Promise<void> {
  return esperar(Math.max(0, CARGA_MINIMA_MS - (performance.now() - inicio)));
}

/** Estado forzado por ?simular= (solo desarrollo; lo usa /estados). */
export function simulacion(): string {
  return document.body.dataset.simular ?? '';
}

/** Dentro de /estados (iframes) no robamos el foco de la página principal. */
export const enIframe = typeof window !== 'undefined' && window.self !== window.top;
export function enfocar(el: HTMLElement | null | undefined): void {
  if (el && !enIframe) el.focus();
}

// localStorage puede fallar (modo privado, sitio bloqueado): todo funciona igual sin él.
// En modo simulación no se lee ni se escribe, para no mezclar datos reales.
export function leerLocal(clave: string): string | null {
  if (simulacion()) return null;
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}
export function guardarLocal(clave: string, valor: string | null): void {
  if (simulacion()) return;
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, valor);
  } catch {
    /* sin almacenamiento */
  }
}

/** Anuncia un texto a lectores de pantalla en una región aria-live. */
export function anunciar(region: HTMLElement, texto: string): void {
  region.textContent = '';
  window.setTimeout(() => (region.textContent = texto), 30);
}

/** Clona el contenido de un <template data-plantilla="nombre">. */
export function plantilla(nombre: string, raiz: ParentNode = document): DocumentFragment {
  const t = raiz.querySelector<HTMLTemplateElement>(`template[data-plantilla="${nombre}"]`)!;
  return t.content.cloneNode(true) as DocumentFragment;
}

/** Ancho mínimo de una miniatura real: con un ID que no existe YouTube responde 404 con una imagen gris de
    120×90 que el <img> sí carga (no dispara "error"); la real mide 320×180. */
export const ANCHO_MINIMO_MINIATURA = 200;

/**
 * Pone en la portada de un curso (PortadaCurso con conMiniatura) la miniatura de su primer video de YouTube.
 * Sin ID, si la imagen falla (sin red, bloqueada) o si es la imagen gris de "no existe", la quita: queda el
 * fondo con el color de la categoría y su icono. `titulo` es el texto alternativo (con su lang si lo tiene).
 */
export function ponerMiniatura(
  portada: ParentNode,
  id: string | null | undefined,
  titulo: string,
  lang?: string,
  /** La primera tarjeta de /catalogo (LCP en el celular): sin lazy y con prioridad alta. Las demás, lazy. */
  prioridad = false,
): void {
  const img = portada.querySelector<HTMLImageElement>('[data-portada-miniatura]');
  if (!img) return;
  img.loading = prioridad ? 'eager' : 'lazy';
  if (prioridad) img.setAttribute('fetchpriority', 'high');
  else img.removeAttribute('fetchpriority');
  if (!id) {
    img.remove();
    return;
  }
  const quitar = () => img.remove();
  const revisar = () => {
    if (img.naturalWidth < ANCHO_MINIMO_MINIATURA) quitar();
  };
  img.addEventListener('error', quitar, { once: true });
  img.addEventListener('load', revisar, { once: true });
  img.alt = titulo;
  if (lang && lang !== document.documentElement.lang) img.lang = lang;
  else img.removeAttribute('lang');
  img.src = `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
}

/** Pide JSON con límite de tiempo. Lanza 'sin-conexion' | 'servidor' si no se pudo.
 *  Sin red, un GET igual pasa por el service worker (PWA) si controla la página: puede responder con lo
 *  último guardado de esta cuenta (Mis cursos, índice de la clase…). Lo demás falla al instante. */
export async function pedirJSON<T>(url: string, init: RequestInit = {}, ms = 12000): Promise<{ respuesta: Response; datos: T }> {
  const esGet = (init.method ?? 'GET').toUpperCase() === 'GET';
  if (!navigator.onLine && !(esGet && navigator.serviceWorker?.controller)) throw new Error('sin-conexion');
  let respuesta: Response;
  try {
    respuesta = await fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(ms) });
  } catch (e) {
    if ((e as Error).name === 'AbortError' && init.signal?.aborted) throw e;
    throw new Error(navigator.onLine ? 'servidor' : 'sin-conexion');
  }
  const datos = (await respuesta.json().catch(() => ({}))) as T;
  return { respuesta, datos };
}
