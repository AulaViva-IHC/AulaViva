// GET  /api/evaluacion?curso=ID[&modulo=ID]  →  { estado, resumen, intento, destino }
// POST /api/evaluacion  { curso, modulo? }    →  lo mismo, pero si puede rendir y no hay intento empezado, lo empieza
//   (orden al azar, el reloj de la primera pregunta corre desde ya). La pantalla muestra antes "Antes de empezar".
//   intento = solo la pregunta actual (sin las correctas, sin las anteriores ni las siguientes) y su tiempo restante.
//   destino = el intento se terminó solo (se le acabó el tiempo en el servidor) → su resultado.
//   estado ≠ "disponible" ("bloqueada", "modulos-pendientes", "sin-intentos", "aprobada", "sin-evaluacion",
//   "no-inscrito", "no-encontrada"): intento = null.
// Sin ?modulo = evaluación final; con ?modulo = la evaluación de ese módulo (db/07).
//
// Solo desarrollo (/estados), con ?simular=…:
//   error → fallo · vacio → evaluación bloqueada (17 de 18 clases)
//   ideal / cargando / parcial → si el estudiante de prueba no puede rendir, un intento de demostración (id 0);
//   con parcial ya empezado (se ve la pregunta con "No se pudo cargar esta parte" del borrador).
import type { APIRoute } from 'astro';
import { abrirEvaluacion } from '../../../lib/repositorio';
import { json, leerCuerpo, simulacionDe } from '../../../lib/respuestas';
import { intentoDemo, moduloDe } from './_comun';

async function responder(url: URL, usuarioId: number, cursoId: number, moduloId: number | null, empezar: boolean): Promise<Response> {
  const simular = simulacionDe(url);
  if (simular === 'error') return json({ error: 'no-disponible' }, 503);
  const { resumen, intento, destino } = await abrirEvaluacion(usuarioId, cursoId, moduloId, empezar && !simular);
  if (simular === 'vacio') {
    return json({ estado: 'bloqueada', resumen: { ...resumen, estado: 'bloqueada', completadas: 17, total: 18 }, intento: null, destino: null });
  }
  if (simular && !intento) {
    const demo = await intentoDemo(cursoId, moduloId, 0);
    if (demo) {
      const resumenDemo = { ...resumen, estado: 'disponible', preguntas: demo.total, tiempoPregunta: demo.tiempo, notaMinima: demo.notaMinima, intentosMax: demo.intentosMax, intentosUsados: 0 };
      return json({ estado: 'disponible', resumen: resumenDemo, intento: empezar || simular === 'parcial' ? demo : null, destino: null });
    }
  }
  return json({ estado: resumen.estado, resumen, intento, destino });
}

export const GET: APIRoute = async ({ url, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') return json({ error: 'sin-sesion' }, 401);
  return responder(url, usuario.id, Number(url.searchParams.get('curso')), moduloDe(url.searchParams.get('modulo')), false);
};

export const POST: APIRoute = async ({ url, request, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') return json({ error: 'sin-sesion' }, 401);
  const cuerpo = await leerCuerpo(request);
  return responder(url, usuario.id, Number(cuerpo?.curso), moduloDe(cuerpo?.modulo), true);
};
