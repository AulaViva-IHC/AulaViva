// GET /api/mis-cursos  →  { enCurso: MiCursoJSON[], completados: MiCursoJSON[] }   401 sin sesión.
// En desarrollo: ?simular=vacio responde sin cursos y ?simular=error con fallo.
import type { APIRoute } from 'astro';
import { misCursos, type MiCurso } from '../../lib/repositorio';
import { json, simulacionDe } from '../../lib/respuestas';
import { haceCuanto, t, type Idioma } from '../../i18n';

const aJSON = (c: MiCurso, idioma: Idioma) => ({
  slug: c.slug,
  titulo: c.titulo,
  tituloLang: c.tituloLang,
  categoria: t(idioma, `catalogo.categorias.${c.categoria}`),
  total: c.total,
  completadas: c.completadas,
  porcentaje: c.porcentaje,
  nota: c.nota,
  sinIntentos: c.sinIntentos,
  moduloPendiente: c.moduloPendiente,
  evaluacionHabilitada: c.evaluacionHabilitada,
  color: c.color,
  icono: c.icono,
  miniatura: c.miniatura,
  ultimaClase: c.ultimaClase,
  hace: haceCuanto(c.ultimoAcceso, idioma),
  // A dónde lleva el botón: repasar, ver el resultado (usó sus 3 intentos sin aprobar), la evaluación del módulo
  // que toca (terminó sus clases), la final (habilitada: 100 % y módulos aprobados) o la última clase vista.
  accion: c.aprobado
    ? { texto: t(idioma, 'misCursos.repasar'), href: `/clase/${c.ultimaClase.id}` }
    : c.sinIntentos
      ? { texto: t(idioma, 'misCursos.verResultado'), href: `/resultado/${c.cursoId}` }
      : c.moduloPendiente
        ? { texto: t(idioma, 'misCursos.rendirModulo', { n: c.moduloPendiente.numero }), href: `/evaluacion/${c.cursoId}?modulo=${c.moduloPendiente.id}` }
        : c.evaluacionHabilitada
        ? { texto: t(idioma, 'misCursos.rendir'), href: `/evaluacion/${c.cursoId}` }
        : c.completadas >= c.total
          ? { texto: t(idioma, 'misCursos.repasar'), href: `/clase/${c.ultimaClase.id}` }
          : { texto: t(idioma, 'misCursos.continuar'), href: `/clase/${c.ultimaClase.id}` },
});

export const GET: APIRoute = async ({ url, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') return json({ error: 'sin-sesion' }, 401);
  const simular = simulacionDe(url);
  if (simular === 'error') return json({ error: 'no-disponible' }, 503);
  if (simular === 'vacio') return json({ enCurso: [], completados: [] });
  const { enCurso, completados } = await misCursos(usuario.id);
  const aJ = (c: MiCurso) => aJSON(c, locals.idiomaUI);
  return json({ enCurso: enCurso.map(aJ), completados: completados.map(aJ) });
};
