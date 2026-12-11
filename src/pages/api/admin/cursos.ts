// GET  /api/admin/cursos  →  { cursos: CursoAdmin[] }   (Fase 7: lista con inscritos y estado; ?simular=vacio | error)
// POST /api/admin/cursos  { curso: CursoBorrador }  →  JSON   (solo rol admin)
//   201 { ok, id, slug, titulo }
//   401 / 403 sin sesión o sin rol admin
//   422 { error: 'validacion', errores: { ruta: mensaje } }
// PUT  /api/admin/cursos  { id, curso: CursoBorrador }  →  Editar curso (mismas reglas)
//   200 { ok, slug, titulo } · 404 no existe · 409 { error: 'con-avance', paso, mensaje } (quitaría avance de estudiantes)
// Vuelve a validar TODO con las mismas reglas del navegador (src/lib/validacion-curso.ts).
import type { APIRoute } from 'astro';
import { actualizarCurso, crearCurso, fechaPublicacionDe, listarCursosAdmin, listarInstructores, type CursoNuevo } from '../../../lib/repositorio';
import {
  LIMITES,
  hoyEnLima,
  todosLosErrores,
  type CursoBorrador,
  type ModuloBorrador,
  type PreguntaBorrador,
} from '../../../lib/validacion-curso';
import { json, leerCuerpo, simulacionDe } from '../../../lib/respuestas';
import { formatearFecha } from '../../../i18n';
import { extraerIdYoutube } from '../../../lib/youtube';
import { soloAdmin } from './_admin';
import { t } from '../../../i18n';

const txt = (v: unknown, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const archivo = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null);
const lista = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max + 1) : []);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
/** Al editar, lo que ya existe llega como "db-<id>"; lo demás recibe un id local. */
const idDe = (v: unknown, local: string) => (typeof v === 'string' && /^db-\d{1,10}$/.test(v) ? v : local);
const idBase = (v: string) => (v.startsWith('db-') ? Number(v.slice(3)) : undefined);

/** Convierte lo recibido en un borrador con tipos seguros (todo lo desconocido se descarta). */
function leerBorrador(entrada: unknown): CursoBorrador {
  const c = obj(entrada);
  const ev = obj(c.evaluacion);
  return {
    titulo: txt(c.titulo),
    descripcion: txt(c.descripcion),
    categoria: txt(c.categoria) as CursoBorrador['categoria'],
    nivel: txt(c.nivel) as CursoBorrador['nivel'],
    horas: txt(c.horas, 10),
    imagen: archivo(c.imagen),
    modulos: lista(c.modulos, LIMITES.modulos).map((m, i): ModuloBorrador => {
      const mm = obj(m);
      return {
        id: idDe(mm.id, `m${i}`),
        titulo: txt(mm.titulo),
        clases: lista(mm.clases, LIMITES.clases).map((x, j) => {
          const cl = obj(x);
          return {
            id: idDe(cl.id, `c${i}-${j}`),
            titulo: txt(cl.titulo),
            duracionMin: txt(cl.duracionMin, 10),
            video: typeof cl.video === 'string' && cl.video.trim() ? cl.video.trim().slice(0, LIMITES.enlace + 1) : null,
            documento: archivo(cl.documento),
          };
        }),
      };
    }),
    evaluacion: {
      notaMinima: txt(ev.notaMinima, 10),
      intentos: txt(ev.intentos, 10),
      tiempoMin: txt(ev.tiempoMin, 10),
      preguntas: lista(ev.preguntas, LIMITES.preguntas).map((p, i): PreguntaBorrador => {
        const pp = obj(p);
        const opciones = Array.isArray(pp.opciones) ? pp.opciones : [];
        return {
          id: idDe(pp.id, `p${i}`),
          enunciado: txt(pp.enunciado),
          opciones: [0, 1, 2, 3].map((k) => txt(opciones[k])) as PreguntaBorrador['opciones'],
          correcta: typeof pp.correcta === 'number' && Number.isInteger(pp.correcta) ? pp.correcta : null,
        };
      }),
    },
    instructor: txt(c.instructor, 200),
    requisitos: txt(c.requisitos, 300),
    fechaPublicacion: txt(c.fechaPublicacion, 10),
  };
}

export const POST: APIRoute = async ({ request, locals }) => {
  const usuario = locals.usuario;
  if (!usuario) return json({ error: 'sin-sesion' }, 401);
  if (usuario.rol !== 'admin') return json({ error: 'sin-permiso' }, 403);

  const cuerpo = await leerCuerpo(request);
  if (!cuerpo) return json({ error: 'validacion', errores: { curso: t(locals.idiomaUI, 'comun.solicitudInvalida') } }, 400);

  const b = leerBorrador(cuerpo.curso);
  const errores = todosLosErrores(b, hoyEnLima(), await listarInstructores(), locals.idiomaUI);
  if (Object.keys(errores).length) return json({ error: 'validacion', errores }, 422);

  const publicado = await crearCurso(aCursoNuevo(b), usuario.id);
  return json({ ok: true, id: publicado.id, slug: publicado.slug, titulo: publicado.titulo }, 201);
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const cuerpo = await leerCuerpo(request);
  const id = Number(cuerpo?.id);
  if (!cuerpo || !Number.isInteger(id) || id < 1) return json({ error: 'validacion', errores: { curso: t(locals.idiomaUI, 'comun.solicitudInvalida') } }, 400);
  const fechaGuardada = await fechaPublicacionDe(id);
  if (!fechaGuardada) return json({ error: 'no-encontrado', mensaje: t(locals.idiomaUI, 'api.cursoNoExiste') }, 404);

  const b = leerBorrador(cuerpo.curso);
  // Al editar se puede conservar una fecha de publicación que ya pasó (no se puede poner otra anterior a hoy).
  const hoy = hoyEnLima();
  const minima = fechaGuardada < hoy ? fechaGuardada : hoy;
  const errores = todosLosErrores(b, b.fechaPublicacion === fechaGuardada ? minima : hoy, await listarInstructores(), locals.idiomaUI);
  if (Object.keys(errores).length) return json({ error: 'validacion', errores }, 422);

  const resultado = await actualizarCurso(id, aCursoNuevo(b));
  if (resultado.estado === 'no-encontrado') return json({ error: 'no-encontrado', mensaje: t(locals.idiomaUI, 'api.cursoNoExiste') }, 404);
  if (resultado.estado === 'con-avance') {
    const paso = resultado.motivo === 'pregunta' ? 3 : 2;
    return json({ error: 'con-avance', paso, mensaje: t(locals.idiomaUI, `admin.crear.conAvance.${resultado.motivo}`, { texto: resultado.texto }) }, 409);
  }
  return json({ ok: true, slug: resultado.slug, titulo: resultado.titulo });
};

function aCursoNuevo(b: CursoBorrador): CursoNuevo {
  return {
    titulo: b.titulo.trim(),
    descripcion: b.descripcion.trim(),
    categoria: b.categoria as CursoNuevo['categoria'],
    nivel: b.nivel,
    horas: Number(b.horas),
    imagen: b.imagen,
    modulos: b.modulos.map((m) => ({
      id: idBase(m.id),
      titulo: m.titulo.trim(),
      clases: m.clases.map((x) => ({
        id: idBase(x.id),
        titulo: x.titulo.trim(),
        duracionMin: Number(x.duracionMin),
        video: extraerIdYoutube(x.video)!, // ya validado: todas las clases tienen un enlace válido
        documento: x.documento,
      })),
    })),
    evaluacion: {
      notaMinima: Number(b.evaluacion.notaMinima),
      intentos: Number(b.evaluacion.intentos),
      tiempoMin: Number(b.evaluacion.tiempoMin),
      preguntas: b.evaluacion.preguntas.map((p) => ({
        id: idBase(p.id),
        enunciado: p.enunciado.trim(),
        opciones: p.opciones.map((o) => o.trim()),
        correcta: p.correcta!,
      })),
    },
    instructor: b.instructor.trim(),
    requisitos: b.requisitos.trim(),
    fechaPublicacion: b.fechaPublicacion,
  };
}

export const GET: APIRoute = async ({ url, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const simular = simulacionDe(url);
  if (simular === 'error') return json({ error: 'no-disponible' }, 503);
  if (simular === 'vacio') return json({ cursos: [] });
  const cursos = await listarCursosAdmin();
  return json({
    cursos: cursos.map((c) => ({
      ...c,
      publicacion: c.fechaPublicacion ? formatearFecha(`${c.fechaPublicacion}T12:00:00-05:00`, locals.idiomaUI) : null,
    })),
  });
};
