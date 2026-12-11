// Código de certificado: reglas compartidas navegador/servidor (CLAUDE.md §8).
// 10 caracteres en mayúsculas y números, sin caracteres ambiguos: sin O, 0, I ni 1.

import { t, type Idioma } from '../i18n';

export const LARGO_CODIGO = 10;
const PERMITIDO = /[A-HJ-NP-Z2-9]/;

/** Mayúsculas y sin espacios ni guiones (se aceptan pegados de "K7Q2-M9XPD4"). */
export function normalizarCodigo(texto: string): string {
  return texto.toUpperCase().replace(/[\s-]/g, '');
}

/** Saca el código de lo que lee el QR: el enlace …/verificar?codigo=XXXX o el código solo. */
export function codigoDesdeQR(texto: string): string {
  try {
    const url = new URL(texto);
    const c = url.searchParams.get('codigo');
    if (c) return normalizarCodigo(c);
  } catch {
    /* no es un enlace */
  }
  return normalizarCodigo(texto);
}

/**
 * Mensaje que dice qué hacer, o null si el código es válido.
 * `final` = al enviar o al salir del campo (exige los 10); mientras escribe solo avisa de caracteres.
 */
export function validarCodigo(codigo: string, final = true, idioma: Idioma = 'es'): string | null {
  const malos = [...new Set([...codigo].filter((c) => !PERMITIDO.test(c)))];
  if (malos.length) {
    const ambiguos = malos.filter((c) => 'O0I1'.includes(c));
    if (ambiguos.length) {
      // "Q o D" / "Q or D": la conjunción va en el idioma pedido
      const o = idioma === 'en' ? 'or' : 'o';
      // Sin repetir: O y 0 sugieren lo mismo (Q o D), I y 1 también (J o L).
      const opciones = [...new Set(ambiguos.map((c) => ('O0'.includes(c) ? `Q ${o} D` : `J ${o} L`)))].join(' / ');
      return t(idioma, 'codigo.ambiguos', { letras: ambiguos.join(', '), opciones });
    }
    return t(idioma, 'codigo.soloLetras');
  }
  if (!final) return null;
  if (!codigo) return t(idioma, 'codigo.escribe');
  if (codigo.length < LARGO_CODIGO) {
    const faltan = LARGO_CODIGO - codigo.length;
    return faltan === 1 ? t(idioma, 'codigo.faltaUno', { largo: LARGO_CODIGO }) : t(idioma, 'codigo.faltan', { n: faltan, largo: LARGO_CODIGO });
  }
  if (codigo.length > LARGO_CODIGO) return t(idioma, 'codigo.sobran', { n: codigo.length - LARGO_CODIGO, largo: LARGO_CODIGO });
  return null;
}
