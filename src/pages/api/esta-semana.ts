// GET /api/esta-semana  →  { pendientes: [{ tipo, etiqueta, titulo, tituloLang, curso, cursoLang, href }] }
//   401 sin sesión de estudiante.
// Lo que el estudiante tiene por hacer, de la base: las evaluaciones finales que ya puede rendir y la
// próxima clase sin ver de cada curso (ver pendientesDeEstudiante en repositorio.ts). Sin fechas límite.
// Se carga aparte de lo demás: si falla, solo esa parte muestra el error (estado parcial).
// En desarrollo, ?simular=fallo (o parcial) responde con error y ?simular=vacio sin nada pendiente.
import type { APIRoute } from 'astro';
import { pendientesDeEstudiante } from '../../lib/repositorio';
import { json } from '../../lib/respuestas';

export const GET: APIRoute = async ({ url, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') return json({ error: 'sin-sesion' }, 401);
  const simular = import.meta.env.DEV ? url.searchParams.get('simular') : null;
  if (simular === 'fallo' || simular === 'parcial') return json({ error: 'no-disponible' }, 503);
  if (simular === 'vacio') return json({ pendientes: [] });
  return json({ pendientes: await pendientesDeEstudiante(usuario.id) });
};
