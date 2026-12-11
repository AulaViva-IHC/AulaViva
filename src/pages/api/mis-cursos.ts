// GET /api/mis-cursos  →  { enCurso: MiCursoJSON[], completados: MiCursoJSON[] }   401 sin sesión.
// En desarrollo: ?simular=vacio responde sin cursos y ?simular=error con fallo.
import type { APIRoute } from 'astro';
import { accionDeCurso, claseContinuar, claseRepasar, faltaEvaluacion, misCursos, type MiCurso } from '../../lib/repositorio';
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
  // 100 % de clases sin aprobar: «100 % de clases · falta la evaluación» (no parece terminado).
  faltaEvaluacion: faltaEvaluacion(c),
  nota: c.nota,
  sinIntentos: c.sinIntentos,
  moduloPendiente: c.moduloPendiente,
  evaluacionHabilitada: c.evaluacionHabilitada,
  color: c.color,
  icono: c.icono,
  miniatura: c.miniatura,
  // La clase que se muestra en la tarjeta: la siguiente sin completar (o la última vista si ya vio todas).
  clase: claseContinuar(c),
  siguiente: c.siguienteClase !== null,
  // "Repasar la clase X.Y" (secundaria): la última que de verdad vio, si el botón lleva a otra parte. Solo si aún no aprueba.
  repasar: c.aprobado ? null : claseRepasar(c),
  hace: haceCuanto(c.ultimoAcceso, idioma),
  // A dónde lleva el botón (accionDeCurso de repositorio.ts: la misma regla en Mis cursos, Detalle e Inicio).
  accion: accionDeCurso(c, idioma),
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
