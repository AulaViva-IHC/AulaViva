// Qué le falta al estudiante para el certificado de un curso, con el mismo texto en Mis certificados («En progreso»)
// y en la cabecera de la Clase (Act. 26: los usuarios lo encontraban recién en Mis certificados).
// Datos: avanceEnCurso de repositorio.ts (en /api/mis-cursos y en IndiceCurso.certificado de /api/indice).
import { tx } from './textos';

export interface FaltaCertificado {
  completadas: number;
  total: number;
  aprobado?: boolean;
  sinIntentos?: boolean;
  moduloPendiente?: { id: number; numero: number } | null;
}

/** «Te faltan 10 clases y la evaluación», «Te falta aprobar la evaluación del módulo 2», «Usaste tus intentos…». */
export function faltaParaCertificado(c: FaltaCertificado): string {
  if (c.aprobado) return tx('certificados.aprobadoClase');
  if (c.sinIntentos) return tx('certificados.sinIntentos');
  if (c.moduloPendiente) return tx('certificados.faltaModulo', { n: c.moduloPendiente.numero });
  if (c.completadas >= c.total) return tx('certificados.faltaEvaluacion');
  const n = c.total - c.completadas;
  return n === 1 ? tx('certificados.faltaUna') : tx('certificados.faltan', { n });
}
