// POST /api/login  { correo, password, volver? }  →  JSON
//   200 { ok, nombre, destino }
//   401 { error: 'credenciales', mensaje, restantes }
//   422 { error: 'validacion', campo, mensaje }
//   429 { error: 'bloqueo', segundos }
import type { APIRoute } from 'astro';
import { autenticar, destinoTrasLogin } from '../../lib/auth';
import { iniciarSesion } from '../../lib/sesiones';
import { normalizarCorreo, validarCorreo, validarPassword } from '../../lib/validacion';
import { t } from '../../i18n';

function json(datos: unknown, status = 200): Response {
  return new Response(JSON.stringify(datos), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request, cookies, clientAddress, locals }) => {
  let cuerpo: { correo?: unknown; password?: unknown; volver?: unknown };
  try {
    cuerpo = await request.json();
  } catch {
    return json({ error: 'validacion', mensaje: t(locals.idiomaUI, 'comun.solicitudInvalida') }, 400);
  }

  const correo = typeof cuerpo.correo === 'string' ? cuerpo.correo : '';
  const password = typeof cuerpo.password === 'string' ? cuerpo.password : '';

  const errorCorreo = validarCorreo(correo, locals.idiomaUI);
  if (errorCorreo) return json({ error: 'validacion', campo: 'correo', mensaje: errorCorreo }, 422);
  const errorPassword = validarPassword(password, locals.idiomaUI);
  if (errorPassword) return json({ error: 'validacion', campo: 'password', mensaje: errorPassword }, 422);

  let ip = 'desconocida';
  try {
    ip = clientAddress;
  } catch {
    // Algunos entornos no exponen la IP; el bloqueo funciona igual por correo.
  }

  const resultado = await autenticar(normalizarCorreo(correo), password, ip);

  if (resultado.tipo === 'bloqueado') {
    return json({ error: 'bloqueo', segundos: resultado.segundos }, 429);
  }
  if (resultado.tipo === 'desactivado') {
    return json({ error: 'desactivado', mensaje: t(locals.idiomaUI, 'login.desactivada') }, 403);
  }
  if (resultado.tipo === 'incorrecto') {
    // Mismo mensaje exista o no el correo: nunca revelamos qué correos están registrados.
    return json(
      {
        error: 'credenciales',
        mensaje: t(locals.idiomaUI, 'login.credencialesServidor'),
        restantes: resultado.restantes,
      },
      401,
    );
  }

  await iniciarSesion(cookies, resultado.usuario);
  // Estudiante → /inicio, admin → /admin, o el ?volver= / ?redirect= si es válido para su rol (lib/auth.ts).
  const destino = destinoTrasLogin(resultado.usuario, cuerpo.volver);
  // rol: el login nunca recuerda en el dispositivo el correo de un administrador.
  return json({ ok: true, nombre: resultado.usuario.nombre, rol: resultado.usuario.rol, destino });
};
