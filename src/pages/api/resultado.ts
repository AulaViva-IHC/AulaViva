// GET /api/resultado?curso=ID[&modulo=ID]  →  { resultado: ResultadoEvaluacion | null, estado, curso, modulo, primerNombre }
//   Sin ?modulo = evaluación final; con ?modulo = la evaluación de ese módulo (db/07).
//   resultado.repasar = clases de las preguntas falladas en el último intento ("Repasa la clase X.Y").
//   resultado.siguiente = módulo aprobado: la primera clase del siguiente módulo o la evaluación final.
//   resultado null = aún no la rinde (estado vacío de la pantalla Resultado).
// Solo desarrollo (/estados): ?simular=vacio (sin intentos), ?simular=error (fallo) y, si el
// estudiante de prueba aún no la rinde, un resultado de demostración 16/20 (08-resultado) que no se guarda.
import type { APIRoute } from 'astro';
import { estadoEvaluacion, indiceDelCurso, resultadoEvaluacion } from '../../lib/repositorio';
import { json, simulacionDe } from '../../lib/respuestas';
import { moduloDe } from './evaluacion/_comun';

export const GET: APIRoute = async ({ url, locals }) => {
  const usuario = locals.usuario;
  if (!usuario || usuario.rol !== 'estudiante') return json({ error: 'sin-sesion' }, 401);
  const simular = simulacionDe(url);
  if (simular === 'error') return json({ error: 'no-disponible' }, 503);
  const cursoId = Number(url.searchParams.get('curso'));
  const moduloId = moduloDe(url.searchParams.get('modulo'));
  const estado = await estadoEvaluacion(usuario.id, cursoId, moduloId);
  if (!estado.curso || estado.estado === 'no-inscrito' || estado.estado === 'no-encontrada') return json({ error: 'no-encontrado' }, 404);
  let resultado = simular === 'vacio' ? null : await resultadoEvaluacion(usuario.id, cursoId, moduloId);
  if (simular && simular !== 'vacio' && !resultado) {
    // La pregunta fallada de la demostración sale de la primera clase del último módulo.
    const clase = (await indiceDelCurso(usuario.id, cursoId))?.modulos.at(-1)?.clases[0];
    resultado = {
      curso: estado.curso,
      modulo: estado.modulo,
      ultimo: { numero: 1, correctas: 4, total: 5, nota: 16, enviadoEn: new Date() },
      mejorNota: 16,
      aprobado: true,
      notaMinima: estado.notaMinima,
      intentosUsados: 1,
      intentosMax: estado.intentosMax,
      porcentajeContenido: 100,
      certificado: null,
      repasar: clase ? [{ preguntas: [3], clase: { id: clase.id, codigo: clase.codigo, titulo: clase.titulo } }] : [],
      siguiente: estado.modulo ? { tipo: 'final' } : null,
    };
  }
  return json({
    resultado,
    estado: simular === 'vacio' ? 'disponible' : estado.estado,
    curso: estado.curso,
    modulo: estado.modulo,
    primerNombre: usuario.nombre.split(' ')[0],
  });
};
