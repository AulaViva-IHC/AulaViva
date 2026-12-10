// POST /api/admin/usuarios/nombre  { usuario: id, nombre }  →  { ok, nombre, deshacer }
// El administrador corrige el nombre de un estudiante (así sale en sus certificados). Mismas reglas que el
// registro (validarNombre). Con "Deshacer" de 8 s (vuelve al nombre anterior).
//   401 sin sesión · 403 no es admin · 404 no es un estudiante · 422 con el mensaje de qué corregir.
// En desarrollo: con ?simular=… valida pero no guarda.
import type { APIRoute } from 'astro';
import { corregirNombreEstudiante } from '../../../../lib/repositorio';
import { normalizarNombre, validarNombre } from '../../../../lib/validacion';
import { json, leerCuerpo, simulacionDe, texto } from '../../../../lib/respuestas';
import { t } from '../../../../i18n';
import { soloAdmin } from '../_admin';

export const POST: APIRoute = async ({ request, url, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const cuerpo = await leerCuerpo(request);
  const nombre = normalizarNombre(texto(cuerpo?.nombre));
  const error = validarNombre(nombre, locals.idiomaUI);
  if (error) return json({ error: 'nombre', mensaje: error }, 422);
  const r = await corregirNombreEstudiante(locals.usuario!.id, Number(cuerpo?.usuario), nombre, !simulacionDe(url));
  if (r.estado !== 'ok') return json({ error: 'no-encontrado', mensaje: t(locals.idiomaUI, 'admin.usuarios.noExiste') }, 404);
  return json({ ok: true, nombre: r.nombre, deshacer: r.deshacer });
};
