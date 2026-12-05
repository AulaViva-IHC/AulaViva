// POST /api/video  { clase, duracion, tramos: [[desde, hasta], …] }  →  { ok, segundos, duracion, porcentaje }
// Lo que se vio de verdad del video de la clase (YouTube IFrame Player API; lo adelantado no cuenta). Se une con lo
// ya guardado. El servidor no acepta más segundos nuevos que el tiempo transcurrido × 2 (velocidad máxima): en ese
// caso responde 200 con plausible: false y lo que ya tenía. Lo manda la Clase cada 10 s, al pausar y al salir
// (sendBeacon, por eso acepta text/plain).
//   401 sin sesión · 404 clase inexistente o no inscrito · 422 tramos inválidos.
import type { APIRoute } from 'astro';
import { registrarVistaVideo } from '../../lib/repositorio';
import { json } from '../../lib/respuestas';

export const POST: APIRoute = async ({ request, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') return json({ error: 'sin-sesion' }, 401);
  let cuerpo: Record<string, unknown> | null = null;
  try {
    const valor = JSON.parse(await request.text());
    cuerpo = valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : null;
  } catch {
    cuerpo = null;
  }
  const r = await registrarVistaVideo(usuario.id, Number(cuerpo?.clase), cuerpo?.duracion, cuerpo?.tramos);
  if (!('segundos' in r)) return json({ error: r.estado }, r.estado === 'invalida' ? 422 : 404);
  return json({ ok: true, plausible: r.estado === 'ok', segundos: r.segundos, duracion: r.duracion, porcentaje: r.porcentaje });
};
