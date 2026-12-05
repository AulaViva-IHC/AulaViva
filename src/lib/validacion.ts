// Reglas compartidas entre el navegador y el servidor. Los mensajes dicen qué hacer, en el idioma pedido
// (en el navegador: idiomaUI() de scripts/textos.ts; en el servidor: Astro.locals.idiomaUI).
import { t, type Idioma } from '../i18n';

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/** Devuelve un mensaje que dice qué hacer, o null si el correo es válido. */
export function validarCorreo(correo: string, idioma: Idioma = 'es'): string | null {
  const limpio = correo.trim();
  if (!limpio) return t(idioma, 'validacion.correoVacio');
  if (!limpio.includes('@')) return t(idioma, 'validacion.correoSinArroba');
  if (!PATRON_CORREO.test(limpio)) return t(idioma, 'validacion.correoFormato');
  if (limpio.length > 190) return t(idioma, 'validacion.correoLargo');
  return null;
}

export function validarPassword(password: string, idioma: Idioma = 'es'): string | null {
  if (!password) return t(idioma, 'validacion.passwordVacia');
  if (password.length > 200) return t(idioma, 'validacion.passwordLarga');
  return null;
}

/** "Gonzalo Barreto" o "gbarreto@correo.com" → "GB" */
export function iniciales(texto: string): string {
  const base = texto.includes('@') ? texto.split('@')[0] : texto;
  const palabras = base.split(/[\s._-]+/).filter(Boolean);
  if (palabras.length >= 2) return (palabras[0][0] + palabras[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

// ─── Crear cuenta ──────────────────────────────────────────────────

/** Quita espacios de más: "  Ana   Pérez " → "Ana Pérez". */
export function normalizarNombre(nombre: string): string {
  return nombre.trim().replace(/\s+/g, ' ');
}

/** Nombres: letras de cualquier idioma (con tildes, ñ), espacios, apóstrofo (' o ’) y guion. */
export const SOLO_LETRAS = /^[\p{L}\p{M}' ’-]+$/u;
/** Un carácter que sí se puede escribir en un nombre (scripts/validacion-campos.ts lo usa al teclear y pegar). */
export const CARACTER_LETRA = /^[\p{L}\p{M}' ’-]$/u;

export function validarNombre(nombre: string, idioma: Idioma = 'es'): string | null {
  const limpio = normalizarNombre(nombre);
  if (!limpio) return t(idioma, 'validacion.nombreVacio');
  if (limpio.length > 100) return t(idioma, 'validacion.nombreLargo');
  // Misma regla en el navegador (al teclear, pegar y salir del campo) y aquí (servidor).
  if (!SOLO_LETRAS.test(limpio)) return t(idioma, 'validacion.nombreCaracteres');
  if (limpio.split(' ').length < 2) return t(idioma, 'validacion.nombreApellido');
  return null;
}

/** Requisitos de la contraseña nueva; se marcan en verde mientras se escribe.
    Textos: validacion.requisitos.<id> ("8 caracteres o más") y validacion.faltaRequisito.<id> ("8 caracteres"). */
export const REQUISITOS_PASSWORD = [
  { id: 'largo', cumple: (p: string) => p.length >= 8 },
  { id: 'mayuscula', cumple: (p: string) => /\p{Lu}/u.test(p) },
  { id: 'numero', cumple: (p: string) => /\d/.test(p) },
] as const;

/** "a, b y c" / "a, b and c" */
export function enumerar(partes: string[], idioma: Idioma = 'es'): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} ${t(idioma, 'validacion.y')} ${partes.at(-1)}`;
}

export function validarPasswordNueva(password: string, idioma: Idioma = 'es'): string | null {
  if (!password) return t(idioma, 'validacion.passwordCrear');
  if (password.length > 200) return t(idioma, 'validacion.passwordNuevaLarga');
  const faltan = REQUISITOS_PASSWORD.filter((r) => !r.cumple(password)).map((r) => t(idioma, `validacion.faltaRequisito.${r.id}`));
  if (faltan.length) return t(idioma, 'validacion.passwordFalta', { faltan: enumerar(faltan, idioma) });
  return null;
}

/** 0 = vacía, 1 débil, 2 media, 3 fuerte (cumple todo), 4 muy fuerte (y 12+ caracteres). */
export function fuerzaPassword(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  const cumplidos = REQUISITOS_PASSWORD.filter((r) => r.cumple(password)).length;
  if (cumplidos === 3) return password.length >= 12 ? 4 : 3;
  return cumplidos >= 2 ? 2 : 1;
}

export function validarConfirmacion(password: string, confirmacion: string, idioma: Idioma = 'es'): string | null {
  if (!confirmacion) return t(idioma, 'validacion.confirmacionVacia');
  if (password !== confirmacion) return t(idioma, 'validacion.confirmacionDistinta');
  return null;
}

// ─── Búsqueda ──────────────────────────────────────────────────────

/** Minúsculas y sin tildes, letra por letra (mantiene el largo para poder resaltar). */
export function normalizarBusqueda(texto: string): string {
  return [...texto.toLowerCase()].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '') || c).join('');
}
