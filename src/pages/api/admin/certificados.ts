// GET  /api/admin/certificados?q=&estado=&pagina=  →  { certificados: [...], total, pagina, paginas, porPagina,
//      conteos: { todos, valido, anulado }, motivos }   (solo rol admin)
//      20 por página (LIMIT/OFFSET en MySQL); q busca en código, estudiante o curso; estado = valido | anulado.
//      conteos: cuántos hay de cada estado con la búsqueda aplicada (los números de los chips).
// GET  /api/admin/certificados?limite=5  →  { certificados: [...], motivos }   (los últimos, para el Panel)
// POST /api/admin/certificados  { codigo, motivo, confirmacion }  →  anula (admin-06 a admin-10)
//   200 { ok, certificado }
//   404 no existe · 409 ya estaba anulado
//   422 { error: 'validacion', errores: { motivo?, confirmacion? } }  (confirmacion debe ser igual al código)
// Queda registrado quién, cuándo y por qué. La verificación pública pasa a decir "Anulado".
// En desarrollo: GET ?simular=vacio | error; con ?simular=… el POST responde igual pero no cambia nada.
import type { APIRoute } from 'astro';
import {
  anularCertificado,
  listarCertificadosAdmin,
  MOTIVOS_ANULACION,
  POR_PAGINA_ADMIN,
  ultimosCertificadosAdmin,
  type CertificadoAdmin,
} from '../../../lib/repositorio';
import { formatearFecha } from '../../../i18n';
import { json, leerCuerpo, simulacionDe, texto } from '../../../lib/respuestas';
import { soloAdmin } from './_admin';

function aJson(c: CertificadoAdmin) {
  return {
    ...c,
    emitidoEn: c.emitidoEn.toISOString(),
    emitido: formatearFecha(c.emitidoEn),
    anuladoEn: c.anuladoEn?.toISOString() ?? null,
    anulado: c.anuladoEn ? formatearFecha(c.anuladoEn) : null,
  };
}

export const GET: APIRoute = async ({ url, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const simular = simulacionDe(url);
  if (simular === 'error') return json({ error: 'no-disponible' }, 503);
  const limite = Math.min(Number(url.searchParams.get('limite')) || 0, 50);
  if (limite > 0) {
    const ultimos = simular === 'vacio' ? [] : await ultimosCertificadosAdmin(limite);
    return json({ certificados: ultimos.map(aJson), motivos: MOTIVOS_ANULACION });
  }
  if (simular === 'vacio') {
    return json({ certificados: [], total: 0, pagina: 1, paginas: 1, porPagina: POR_PAGINA_ADMIN, conteos: { todos: 0, valido: 0, anulado: 0 }, motivos: MOTIVOS_ANULACION });
  }
  const pedido = url.searchParams.get('estado');
  const estado = pedido === 'valido' || pedido === 'anulado' ? pedido : '';
  const q = (url.searchParams.get('q') ?? '').slice(0, 80);
  const pagina = Number(url.searchParams.get('pagina')) || 1;
  const r = await listarCertificadosAdmin({ q, estado, pagina });
  return json({
    certificados: r.items.map(aJson),
    total: r.total,
    pagina: r.pagina,
    paginas: r.paginas,
    porPagina: r.porPagina,
    conteos: r.conteos,
    motivos: MOTIVOS_ANULACION,
  });
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  const sinPermiso = soloAdmin(locals.usuario);
  if (sinPermiso) return sinPermiso;
  const cuerpo = await leerCuerpo(request);
  const codigo = texto(cuerpo?.codigo).trim().toUpperCase();
  const motivo = texto(cuerpo?.motivo).trim();
  const confirmacion = texto(cuerpo?.confirmacion).trim().toUpperCase();

  const errores: Record<string, string> = {};
  if (!(MOTIVOS_ANULACION as readonly string[]).includes(motivo)) errores.motivo = 'Elige el motivo de la anulación.';
  if (!codigo || confirmacion !== codigo) errores.confirmacion = 'El código escrito no coincide.';
  if (Object.keys(errores).length) return json({ error: 'validacion', errores }, 422);

  const guardar = !simulacionDe(url); // en /estados no cambia nada
  const resultado = await anularCertificado(codigo, motivo, locals.usuario!.id, guardar);
  if (resultado.estado === 'no-encontrado') return json({ error: 'no-encontrado', mensaje: 'Ese certificado ya no existe.' }, 404);
  if (resultado.estado === 'ya-anulado') {
    return json({ error: 'ya-anulado', mensaje: 'Ese certificado ya estaba anulado.', certificado: aJson(resultado.certificado) }, 409);
  }
  return json({ ok: true, certificado: aJson(resultado.certificado) });
};
