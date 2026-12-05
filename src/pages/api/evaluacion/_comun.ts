// Compartido por las APIs de la evaluación (el "_" evita que Astro lo publique como ruta).
//   moduloDe(url | cuerpo) → id del módulo (null = evaluación final; -1 = inválido → "no-encontrada")
//   intentoDemo(…)         → intento de demostración (id 0) para /estados con ?simular=…: NO se guarda nada,
//                            así /estados no cambia el avance real del estudiante de prueba.
import { preguntasPublicas, type IntentoEnCurso } from '../../../lib/repositorio';

export function moduloDe(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : -1;
}

/** Pregunta `indice` del intento de demostración (todas con el reloj entero). null si no hay preguntas. */
export async function intentoDemo(cursoId: number, moduloId: number | null, indice: number): Promise<IntentoEnCurso | null> {
  const demo = await preguntasPublicas(cursoId, moduloId);
  if (!demo || indice >= demo.preguntas.length) return null;
  const p = demo.preguntas[indice];
  return {
    id: 0,
    numero: 1,
    intentosMax: demo.intentosMax,
    notaMinima: demo.notaMinima,
    curso: demo.curso,
    modulo: demo.modulo,
    total: demo.preguntas.length,
    actual: indice,
    tiempo: demo.tiempo,
    restanteMs: demo.tiempo * 1000,
    pregunta: { enunciado: p.enunciado, opciones: p.opciones },
    elegida: null,
  };
}
