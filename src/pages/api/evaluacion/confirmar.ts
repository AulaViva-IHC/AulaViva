// POST /api/evaluacion/confirmar  { intento, pregunta (índice actual), opcion (0–3) | null }
//   Confirma la respuesta de la pregunta actual y pasa a la siguiente (opcion null = se acabó el tiempo: queda sin
//   responder). Una respuesta confirmada ya no cambia y no se puede volver a la pregunta anterior.
//   200 { ok, intento } → la siguiente pregunta · 200 { ok, destino, nota, aprobado } → era la última: intento enviado.
//   409 { error: 'fuera-de-orden' | 'tiempo', intento | destino } → esa pregunta ya se confirmó o venció; trae dónde sigue.
//   401 sin sesión · 404 intento ajeno o inexistente · 422 opción inválida. Nunca se envía dos veces.
// Solo desarrollo: con ?simular y el intento de demostración (id 0) avanza por las preguntas sin guardar nada.
import type { APIRoute } from 'astro';
import { confirmarRespuesta } from '../../../lib/repositorio';
import { json, leerCuerpo, simulacionDe } from '../../../lib/respuestas';
import { t } from '../../../i18n';
import { intentoDemo, moduloDe } from './_comun';

export const POST: APIRoute = async ({ request, url, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') {
    return json({ error: 'sin-sesion', mensaje: t(locals.idiomaUI, 'api.sesionEvaluacion') }, 401);
  }
  const cuerpo = await leerCuerpo(request);
  const indice = Number(cuerpo?.pregunta);
  const opcion = cuerpo?.opcion === null || cuerpo?.opcion === undefined ? null : Number(cuerpo.opcion);
  if (simulacionDe(url) && Number(cuerpo?.intento) === 0) {
    const cursoId = Number(cuerpo?.curso) || 1;
    const moduloId = moduloDe(cuerpo?.modulo);
    const siguiente = await intentoDemo(cursoId, moduloId, indice + 1);
    if (siguiente) return json({ ok: true, intento: siguiente });
    return json({ ok: true, nota: 16, aprobado: true, destino: `/resultado/${cursoId}?${moduloId ? `modulo=${moduloId}&` : ''}simular=ideal` });
  }
  const r = await confirmarRespuesta(usuario.id, Number(cuerpo?.intento), indice, opcion);
  if (!('intento' in r)) {
    if (r.estado === 'no-encontrado') return json({ error: r.estado, mensaje: t(locals.idiomaUI, 'api.intentoNoEncontrado') }, 404);
    return json({ error: r.estado, mensaje: t(locals.idiomaUI, 'api.opcionInvalida') }, 422);
  }
  if (r.estado !== 'ok') {
    const clave = r.estado === 'tiempo' ? 'api.tiempoAgotado' : 'api.preguntaConfirmada';
    return json({ error: r.estado, mensaje: t(locals.idiomaUI, clave), intento: r.intento, destino: r.destino }, 409);
  }
  return json({ ok: true, intento: r.intento, destino: r.destino, nota: r.nota, aprobado: r.aprobado });
};
