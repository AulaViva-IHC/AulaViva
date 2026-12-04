// GET /api/aulaviva  →  { cursos, clases, certificados }  (público)
// Cifras reales del panel del login y del registro: cursos del catálogo, sus clases y certificados válidos.
// Se carga aparte del formulario: si falla, solo esa parte muestra el estado parcial.
// En desarrollo, ?simular=fallo (o parcial) responde con error para ver el estado parcial.
import type { APIRoute } from 'astro';
import { resumenPublico } from '../../lib/repositorio';
import { json } from '../../lib/respuestas';

export const GET: APIRoute = async ({ url }) => {
  const simular = import.meta.env.DEV ? url.searchParams.get('simular') : null;
  if (simular === 'fallo' || simular === 'parcial') return json({ error: 'no-disponible' }, 503);
  return json(await resumenPublico());
};
