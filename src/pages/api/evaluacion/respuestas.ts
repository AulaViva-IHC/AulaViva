// GET /api/evaluacion/respuestas?intento=ID  →  { actual, elegida }
//   La opción guardada como borrador en la pregunta actual (para retomarla al recargar). Si falla, la pantalla
//   queda en estado parcial: la pregunta se sigue pudiendo responder.
// PUT /api/evaluacion/respuestas  { intento, pregunta (índice 0…n-1), opcion (0–3) }  →  { ok }
//   Autoguardado al elegir ("Guardando…" → "Guardada"). Solo la pregunta actual y dentro de su tiempo; la
//   respuesta se fija al confirmar (POST /api/evaluacion/confirmar), no aquí.
//   401 sin sesión · 404 intento ajeno o inexistente · 409 ya enviado, pregunta ya confirmada o tiempo agotado · 422 inválida.
// Solo desarrollo: ?simular=parcial hace fallar el GET; con el intento de demostración (id 0) responde ok sin guardar.
import type { APIRoute } from 'astro';
import { borradorDeIntento, guardarBorrador } from '../../../lib/repositorio';
import { json, leerCuerpo, simulacionDe } from '../../../lib/respuestas';
import { t } from '../../../i18n';

export const GET: APIRoute = async ({ url, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') return json({ error: 'sin-sesion' }, 401);
  const simular = simulacionDe(url);
  if (simular === 'parcial') return json({ error: 'no-disponible' }, 503);
  const intento = Number(url.searchParams.get('intento'));
  if (simular && intento === 0) return json({ actual: 0, elegida: null });
  const borrador = await borradorDeIntento(usuario.id, intento);
  if (!borrador) return json({ error: 'no-encontrado' }, 404);
  return json(borrador);
};

const MENSAJES = {
  'no-encontrado': ['api.intentoNoEncontradoRetomar', 404],
  enviado: ['api.evaluacionEnviada', 409],
  'fuera-de-orden': ['api.preguntaConfirmada', 409],
  tiempo: ['api.tiempoAgotado', 409],
  invalida: ['api.opcionInvalida', 422],
} as const;

export const PUT: APIRoute = async ({ request, url, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') {
    return json({ error: 'sin-sesion', mensaje: t(locals.idiomaUI, 'api.sesionRespuestas') }, 401);
  }
  const cuerpo = await leerCuerpo(request);
  if (simulacionDe(url) && Number(cuerpo?.intento) === 0) return json({ ok: true });
  const r = await guardarBorrador(usuario.id, Number(cuerpo?.intento), Number(cuerpo?.pregunta), Number(cuerpo?.opcion));
  if (r === 'ok') return json({ ok: true });
  const [clave, status] = MENSAJES[r];
  return json({ error: r, mensaje: t(locals.idiomaUI, clave) }, status);
};
