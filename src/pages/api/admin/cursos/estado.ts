// POST /api/admin/cursos/estado  { id, accion: 'deshabilitar' | 'habilitar' | 'eliminar', confirmacion? }   (solo rol admin)
//   200 { ok, curso, deshacer }   (curso: null si se eliminó; deshacer: token de 8 s al deshabilitar)
//   404 no existe
//   409 { error: 'tiene-inscritos' }  → CLAUDE.md §5.3: con inscritos no se elimina, solo se deshabilita
//   422 eliminar sin escribir "ELIMINAR"
// Con ?simular=… (desarrollo) responde igual pero no cambia nada.
import type { APIRoute } from 'astro';
import { cambiarEstadoCurso } from '../../../../lib/repositorio';
import { json, leerCuerpo, simulacionDe, texto } from '../../../../lib/respuestas';
import { soloAdmin } from '../_admin';
import { t } from '../../../../i18n';

const ACCIONES = ['deshabilitar', 'habilitar', 'eliminar'] as const;
type Accion = (typeof ACCIONES)[number];

export const POST: APIRoute = async ({ request, url, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const cuerpo = await leerCuerpo(request);
  const id = Number(cuerpo?.id);
  const accion = texto(cuerpo?.accion) as Accion;
  if (!Number.isInteger(id) || !ACCIONES.includes(accion)) return json({ error: 'accion', mensaje: t(locals.idiomaUI, 'comun.accionInvalida') }, 422);
  // La palabra se escribe en el idioma de la pantalla ("ELIMINAR" / "DELETE"); vale cualquiera de las dos.
  const palabra = t(locals.idiomaUI, 'admin.cursos.eliminarPalabra');
  if (accion === 'eliminar' && ![palabra, t('es', 'admin.cursos.eliminarPalabra')].includes(texto(cuerpo?.confirmacion).trim())) {
    return json({ error: 'validacion', mensaje: t(locals.idiomaUI, 'api.escribeEliminar', { palabra }) }, 422);
  }
  const resultado = await cambiarEstadoCurso(id, accion, !simulacionDe(url), locals.usuario!.id);
  if (resultado.estado === 'no-encontrado') return json({ error: 'no-encontrado', mensaje: t(locals.idiomaUI, 'api.cursoNoExiste') }, 404);
  if (resultado.estado === 'tiene-inscritos') {
    return json({ error: 'tiene-inscritos', mensaje: t(locals.idiomaUI, 'admin.cursos.tieneInscritos'), inscritos: resultado.inscritos }, 409);
  }
  return json({ ok: true, curso: resultado.curso, deshacer: resultado.deshacer ?? null });
};
