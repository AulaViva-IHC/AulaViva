// GET /api/admin/usuarios?q=&pagina=  →  { usuarios: [{ id, nombre, correo, registrado, cursos, aprobados, certificados,
//   ultimoAcceso, activo }], total, pagina, paginas, porPagina }   (desactivar/activar: POST /api/admin/usuarios/estado)
// 20 por página (LIMIT/OFFSET en MySQL); q busca en el nombre o el correo, en el servidor. Una página fuera de rango
// devuelve la última. Solo rol admin. Nunca devuelve contraseñas. En desarrollo: ?simular=vacio | error.
import type { APIRoute } from 'astro';
import { listarEstudiantesAdmin, POR_PAGINA_ADMIN } from '../../../lib/repositorio';
import { formatearFecha, haceCuanto } from '../../../i18n';
import { json, simulacionDe } from '../../../lib/respuestas';
import { soloAdmin } from './_admin';

export const GET: APIRoute = async ({ url, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const simular = simulacionDe(url);
  if (simular === 'error') return json({ error: 'no-disponible' }, 503);
  if (simular === 'vacio') return json({ usuarios: [], total: 0, pagina: 1, paginas: 1, porPagina: POR_PAGINA_ADMIN });
  const q = (url.searchParams.get('q') ?? '').slice(0, 80);
  const pagina = Number(url.searchParams.get('pagina')) || 1;
  const { items, total, pagina: actual, paginas, porPagina } = await listarEstudiantesAdmin({ q, pagina });
  return json({
    total,
    pagina: actual,
    paginas,
    porPagina,
    usuarios: items.map((u) => ({
      id: u.id,
      nombre: u.nombre,
      correo: u.correo,
      registrado: formatearFecha(u.registradoEn, locals.idiomaUI),
      cursos: u.cursos,
      aprobados: u.aprobados,
      certificados: u.certificados,
      ultimoAcceso: u.ultimoAcceso ? haceCuanto(u.ultimoAcceso, locals.idiomaUI) : null,
      activo: u.activo,
    })),
  });
};
