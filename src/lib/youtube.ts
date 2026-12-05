// Enlaces de YouTube: reglas compartidas entre el navegador (Crear curso) y el servidor.
// Cada clase guarda solo el ID del video (11 caracteres); el video se ve embebido, no se descarga.

const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extrae el ID de 11 caracteres de un enlace de YouTube, o null si no es válido.
 * Acepta youtube.com/watch?v=ID, youtu.be/ID y youtube.com/embed/ID (también youtube-nocookie.com,
 * m.youtube.com, sin "https://" y con parámetros extra como &t=30s o ?si=…).
 */
export function extraerIdYoutube(texto: string | null | undefined): string | null {
  const limpio = (texto ?? '').trim();
  if (!limpio) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(limpio) ? limpio : `https://${limpio}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (url.pathname.startsWith('/embed/')) id = url.pathname.split('/')[2] ?? null;
  }
  return id && ID.test(id) ? id : null;
}

/** Dirección del reproductor embebido (sin cookies de seguimiento) con subtítulos en español. */
export function urlEmbebida(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}?cc_load_policy=1&cc_lang_pref=es&hl=es&rel=0`;
}

/**
 * Igual, con la IFrame Player API activada (enablejsapi=1): la Clase mide cuánto del video se vio de verdad.
 * `origin` debe ser el origen de la página (YouTube solo le habla a ese origen); el navegador lo corrige si el
 * servidor está detrás de un proxy y ve otro.
 */
export function urlEmbebidaApi(id: string, origin: string): string {
  return `${urlEmbebida(id)}&enablejsapi=1&origin=${encodeURIComponent(origin)}`;
}
