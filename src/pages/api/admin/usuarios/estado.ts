// POST /api/admin/usuarios/estado  { usuario: id, accion: 'desactivar' | 'activar' }  →  { ok, activo, deshacer }
// Desactivar: la cuenta no puede entrar y se cierran sus sesiones; con "Deshacer" (8 s) vuelve a quedar activa.
//   401 sin sesión · 403 no es admin · 404 no es un estudiante · 422 acción inválida.
// En desarrollo: con ?simular=… responde igual pero no cambia nada.
import type { APIRoute } from 'astro';
import { cambiarEstadoUsuario } from '../../../../lib/repositorio';
import { json, leerCuerpo, simulacionDe, texto } from '../../../../lib/respuestas';
import { t } from '../../../../i18n';
import { soloAdmin } from '../_admin';

export const POST: APIRoute = async ({ request, url, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const cuerpo = await leerCuerpo(request);
  const accion = texto(cuerpo?.accion);
  if (accion !== 'desactivar' && accion !== 'activar') return json({ error: 'validacion' }, 422);
  const r = await cambiarEstadoUsuario(locals.usuario!.id, Number(cuerpo?.usuario), accion, !simulacionDe(url));
  if (r.estado !== 'ok') return json({ error: r.estado, mensaje: t(locals.idiomaUI, 'admin.usuarios.noExiste') }, 404);
  return json({ ok: true, activo: r.activo, deshacer: r.deshacer });
};
