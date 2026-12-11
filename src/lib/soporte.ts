// Contacto de soporte de AulaViva: ÚNICO lugar donde está el correo (lo usan el asistente y /recuperar).
// Hoy no hay envío de correo desde el servidor: se abre el cliente de correo de la persona con mailto.
export const CORREO_SOPORTE = '222155@unamba.edu.pe';

/** Enlace mailto con asunto y cuerpo ya escritos (codificados para la URL). */
export function mailtoSoporte(asunto: string, cuerpo = ''): string {
  const partes = [`subject=${encodeURIComponent(asunto)}`];
  if (cuerpo) partes.push(`body=${encodeURIComponent(cuerpo)}`);
  return `mailto:${CORREO_SOPORTE}?${partes.join('&')}`;
}
