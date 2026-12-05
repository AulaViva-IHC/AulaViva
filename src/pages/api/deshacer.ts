// POST /api/deshacer  { token }  →  { ok, tipo, datos }
// "Deshacer" del aviso de 8 s (y Ctrl+Z): vuelve atrás la acción en MySQL. El token es de un solo uso y solo vale
// para quien hizo la acción (estudiante o administrador).
//   401 sin sesión · 410 vencido o ya usado (pasaron los 8 s).
import type { APIRoute } from 'astro';
import { deshacerAccion } from '../../lib/repositorio';
import { json, leerCuerpo, texto } from '../../lib/respuestas';
import { t } from '../../i18n';

export const POST: APIRoute = async ({ request, locals }) => {
  const usuario = locals.usuario;
  if (!usuario) return json({ error: 'sin-sesion', mensaje: t(locals.idiomaUI, 'comun.sesionTerminada') }, 401);
  const cuerpo = await leerCuerpo(request);
  const r = await deshacerAccion(usuario.id, texto(cuerpo?.token));
  if (r.estado !== 'ok') return json({ error: 'vencido', mensaje: t(locals.idiomaUI, 'deshacer.vencido') }, 410);
  return json({ ok: true, tipo: r.tipo, datos: r.datos });
};
