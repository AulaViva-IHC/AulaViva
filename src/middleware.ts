// Se ejecuta antes de cada página o API: lee la sesión y protege las rutas.
import { defineMiddleware } from 'astro:middleware';
import type { APIContext, MiddlewareNext } from 'astro';
import { ENCABEZADO_CUENTA, huellaCuenta, usuarioDeCookie } from './lib/sesiones';
import { destinoPorRol } from './lib/auth';
import { buscarUsuarioPorId } from './lib/repositorio';
import { COOKIE_IDIOMA, IDIOMA_POR_DEFECTO, esIdioma, idiomaDeInterfaz } from './i18n';
import { COOKIE_TEMA, temaDeCookies } from './lib/tema';
import { conContexto } from './lib/contexto';

// Páginas que exigen sesión (las APIs privadas revisan la sesión por su cuenta y responden 401).
const PRIVADAS = ['/inicio', '/mis-cursos', '/certificados', '/clase', '/evaluacion', '/resultado', '/notificaciones', '/admin'];
// Con sesión no tiene sentido verlas: se va directo al inicio del rol.
const SOLO_SIN_SESION = ['/login', '/registro'];
// Solo en desarrollo: /estados muestra estas pantallas (y sus APIs) dentro de iframes sin
// iniciar sesión, con el estudiante de prueba. Son prefijos: '/cursos' vale para /cursos/[slug].
const SIMULABLES = [
  '/inicio', '/api/inicio', '/api/esta-semana',
  '/mis-cursos', '/api/mis-cursos', '/api/certificado-listo',
  '/catalogo', '/api/mi-avance', '/cursos', '/api/inscripcion',
  '/clase', '/api/indice', '/api/progreso', '/api/video', '/api/deshacer',
  '/evaluacion', '/api/evaluacion', '/resultado', '/api/resultado', '/api/perfil',
  '/certificados', '/api/certificados', '/notificaciones', '/api/notificaciones',
  // /verificar no está: en /estados se muestra la versión pública (10-verificar).
];
// Fase 7: las pantallas del administrador en /estados usan el administrador de prueba.
const SIMULABLES_ADMIN = ['/admin', '/api/admin'];

function empiezaCon(ruta: string, prefijo: string): boolean {
  return ruta === prefijo || ruta.startsWith(prefijo + '/');
}

export const onRequest = defineMiddleware(async (context, next) => {
  // Páginas generadas al construir (manifest, /sin-red): sin sesión, cookies ni encabezados. Se pintan en
  // español y el navegador aplica el idioma y el tema elegidos (cookies) al abrirlas.
  if (context.isPrerendered) {
    context.locals.usuario = null;
    context.locals.idioma = IDIOMA_POR_DEFECTO;
    context.locals.idiomaUI = IDIOMA_POR_DEFECTO;
    context.locals.estres = false;
    return next();
  }
  const respuesta = await atender(context, next);
  // PWA: cada respuesta dice de qué cuenta es (o "anonimo"); el service worker no sirve una de otra cuenta.
  // /api/login y /api/logout cambian la sesión a mitad de la petición: el service worker los trata aparte.
  try {
    respuesta.headers.set(ENCABEZADO_CUENTA, huellaCuenta(context.locals.usuario));
  } catch {
    /* respuesta con encabezados inmutables (redirect de Astro): no lleva huella */
  }
  return respuesta;
});

async function atender(context: APIContext, next: MiddlewareNext): Promise<Response> {
  const { pathname, search, searchParams } = context.url;
  const simulando = import.meta.env.DEV && searchParams.has('simular');

  // /estados es solo para desarrollo.
  if (empiezaCon(pathname, '/estados') && !import.meta.env.DEV) {
    return new Response('No encontrado', { status: 404 });
  }

  // Primero lo que no necesita la base (idioma, estrés y tema salen de cookies y de la URL), y un usuario
  // vacío: si la base falla al leer la sesión, 500.astro se pinta igual con el idioma y el tema de la persona
  // (sin esto, Publico y PiePublico recibían el idioma indefinido y la página de error también se caía).
  context.locals.usuario = null;

  // Act. 17: idioma de la interfaz desde la cookie (la guarda el selector de la cabecera).
  // Así el servidor pinta la página ya traducida y no hay parpadeo al cargar.
  const idioma = context.cookies.get(COOKIE_IDIOMA)?.value;
  context.locals.idioma = esIdioma(idioma) ? idioma : IDIOMA_POR_DEFECTO;
  // Idioma de la interfaz de esta pantalla: el elegido (es, qu o en), salvo /estados (solo español).
  context.locals.idiomaUI = idiomaDeInterfaz(context.locals.idioma, pathname);
  // Prueba de estrés de traducciones (solo desarrollo): ?i18n=estres alarga cada texto un 35 %.
  context.locals.estres = import.meta.env.DEV && searchParams.get('i18n') === 'estres';
  // El repositorio lee el idioma de este contexto (títulos de cursos y avisos ya localizados; lib/contexto.ts).
  const contexto = { idioma: context.locals.idioma, idiomaUI: context.locals.idiomaUI };

  // Tema (Claro / Oscuro / Alto contraste) desde la cookie que guarda el menú "Tema". Así el servidor pinta
  // <html data-tema> y no hay parpadeo. Sin cookie decide el sistema (script en línea de Publico.astro).
  context.locals.tema = temaDeCookies(context.cookies.get(COOKIE_TEMA)?.value, context.cookies.get('contraste')?.value);

  // Ahora sí, la sesión (consulta a la base).
  let usuario = await usuarioDeCookie(context.cookies);
  // En desarrollo, ?simular=… sin sesión de estudiante usa el estudiante de prueba.
  if (simulando && SIMULABLES.some((p) => empiezaCon(pathname, p)) && usuario?.rol !== 'estudiante') {
    usuario = await buscarUsuarioPorId(1);
  }
  if (simulando && SIMULABLES_ADMIN.some((p) => empiezaCon(pathname, p)) && usuario?.rol !== 'admin') {
    usuario = await buscarUsuarioPorId(2);
  }
  context.locals.usuario = usuario;

  if (SOLO_SIN_SESION.includes(pathname) && usuario && !simulando) {
    return context.redirect(destinoPorRol(usuario));
  }

  if (PRIVADAS.some((p) => empiezaCon(pathname, p))) {
    if (!usuario) {
      return context.redirect(`/login?volver=${encodeURIComponent(pathname + search)}`);
    }
    // Un estudiante que entra a /admin vuelve a /inicio.
    if (empiezaCon(pathname, '/admin') && usuario.rol !== 'admin') {
      return context.redirect('/inicio');
    }
    const respuesta = await conContexto(contexto, () => next());
    // Las páginas privadas no deben quedar en la caché del navegador.
    respuesta.headers.set('Cache-Control', 'no-store');
    return respuesta;
  }

  return conContexto(contexto, () => next());
}
