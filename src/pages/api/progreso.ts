// POST   /api/progreso  { clase: id, video?: { duracion, tramos } }  →  { ok, indice, siguiente, evaluacion, deshacer }
//   "Marcar como completada" de la Clase. Marcar dos veces no duplica nada. Exige la clase abierta (avance en orden)
//   y el 70 % del video visto; `video` (opcional) es lo visto que llega con la cola sin red (se une antes de revisar).
//   deshacer = token del aviso "Deshacer" de 8 s (POST /api/deshacer).
// DELETE /api/progreso  { clase: id }  →  { ok, indice, deshacer }   Desmarcar (con "Deshacer").
//   401 sin sesión · 403 bloqueada { bloqueo } · 404 clase inexistente o no inscrito
//   409 video-incompleto { porcentaje } · 409 aprobado (ya aprobó el curso: no se desmarca).
import type { APIRoute } from 'astro';
import { desmarcarClase, marcarCompletada } from '../../lib/repositorio';
import { json, leerCuerpo } from '../../lib/respuestas';
import { t } from '../../i18n';

export const POST: APIRoute = async ({ request, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') {
    return json({ error: 'sin-sesion', mensaje: t(locals.idiomaUI, 'api.sesionProgreso') }, 401);
  }
  const cuerpo = await leerCuerpo(request);
  const video = cuerpo?.video && typeof cuerpo.video === 'object' ? (cuerpo.video as { duracion?: unknown; tramos?: unknown }) : undefined;
  const r = await marcarCompletada(usuario.id, Number(cuerpo?.clase), video);
  if (r.estado === 'bloqueada') {
    const mensaje =
      r.bloqueo.tipo === 'clase'
        ? t(locals.idiomaUI, 'clase.bloqueadaClase', { codigo: r.bloqueo.codigo })
        : t(locals.idiomaUI, 'clase.bloqueadaModulo', { n: r.bloqueo.numero });
    return json({ error: r.estado, bloqueo: r.bloqueo, mensaje }, 403);
  }
  if (r.estado === 'video-incompleto') {
    return json({ error: r.estado, porcentaje: r.porcentaje, mensaje: t(locals.idiomaUI, 'clase.videoFalta', { n: r.porcentaje }) }, 409);
  }
  if (r.estado !== 'ok') return json({ error: r.estado, mensaje: t(locals.idiomaUI, 'api.claseNoEncontrada') }, 404);
  return json({
    ok: true,
    indice: r.indice,
    siguiente: r.siguiente,
    evaluacion: r.indice.evaluacion.habilitada ? `/evaluacion/${r.cursoId}` : null,
    deshacer: r.deshacer,
  });
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') {
    return json({ error: 'sin-sesion', mensaje: t(locals.idiomaUI, 'api.sesionProgreso') }, 401);
  }
  const cuerpo = await leerCuerpo(request);
  const r = await desmarcarClase(usuario.id, Number(cuerpo?.clase));
  if (r.estado === 'aprobado') return json({ error: r.estado, mensaje: t(locals.idiomaUI, 'clase.noDesmarcar') }, 409);
  if (r.estado !== 'ok') return json({ error: r.estado, mensaje: t(locals.idiomaUI, 'api.claseNoEncontrada') }, 404);
  return json({ ok: true, indice: r.indice, deshacer: r.deshacer });
};
