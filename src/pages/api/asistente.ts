// POST /api/asistente  { texto }  →  { respuesta, enlaces: [{ texto, href, lang? }], sugerencias: string[], accion? }
// Asistente de ayuda sin servicios de pago ni claves: reglas por palabras clave (es, en, qu) + datos de la base
// (buscar cursos, mi progreso). Responde en el idioma de la interfaz (locals.idiomaUI).
// `accion` = algo que el navegador puede hacer además de responder: 'atajos' abre el panel de atajos.
// Público (sin sesión responde todo menos "mi progreso", que pide iniciar sesión).
import type { APIRoute } from 'astro';
import { buscarSugerencias, misCursos } from '../../lib/repositorio';
import { json, leerCuerpo } from '../../lib/respuestas';
import { traductor } from '../../i18n';

interface Enlace {
  texto: string;
  href: string;
  lang?: string;
}

const MAX_TEXTO = 300;

/** Minúsculas, sin tildes ni signos: "¿Cómo rindo la evaluación?" → "como rindo la evaluacion". */
function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const tiene = (texto: string, patron: RegExp) => patron.test(texto);

// Palabras clave por intención (español, inglés y quechua chanka). Se prueban en este orden.
const INTENCIONES: { id: string; patron: RegExp }[] = [
  { id: 'saludo', patron: /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hello|hi|hey|allillanchu|napaykullayki|rimaykullayki)\b/ },
  { id: 'gracias', patron: /\b(gracias|thanks|thank you|sulpayki|yusulpayki|añay|anay)\b/ },
  { id: 'progreso', patron: /\b(progreso|avance|mis cursos|cuanto me falta|como voy|progress|how far|my courses|how am i doing|purisqay|yachasqay|imaynataq richkani)\b/ },
  { id: 'verificar', patron: /\b(verific\w*|validar|valido|codigo|qr|verify|check (a |the )?certificate|chiqapcha\w*)\b/ },
  { id: 'certificado', patron: /\b(certificad\w*|diploma|certificate|yachay qillqa\w*|qillqa\w*)\b/ },
  { id: 'modulo', patron: /\b(modulo|module|modulos|modules)\b/ },
  { id: 'evaluacion', patron: /\b(evaluaci\w*|examen|rendir|rindo|prueba|nota|intento\w*|tiempo|exam|test|quiz|grade|attempt\w*|tapuy\w*|kamachiy)\b/ },
  { id: 'bloqueo', patron: /\b(bloquead\w*|desbloque\w*|candado|video|completar|completada|locked|unlock\w*|lock|watch|kichay|wichqasqa)\b/ },
  { id: 'tema', patron: /\b(tema|oscuro|claro|contraste|modo noche|colores|theme|dark|light|contrast|llimpi|tutayaq|achiq)\b/ },
  { id: 'idioma', patron: /\b(idioma|quechua|ingles|espanol|castellano|language|english|spanish|runasimi|simi)\b/ },
  { id: 'atajos', patron: /\b(atajo\w*|teclado|tecla\w*|shortcut\w*|keyboard|keys?)\b/ },
  { id: 'deshacer', patron: /\b(deshacer|deshago|me equivoque|revertir|undo|kutichiy)\b/ },
  { id: 'contrasena', patron: /\b(contrasena|clave|password|olvide|forgot|reset|yaykuna simi)\b/ },
  { id: 'inscribir', patron: /\b(inscrib\w*|matricul\w*|enroll\w*|sign up|join|qillqakuy)\b/ },
];

// "busca python", "cursos de excel", "search figma", "maskay python"
const BUSCAR = /\b(?:busca|buscar|buscame|busco|encuentra|cursos? de|cursos? sobre|search(?: for)?|find|courses? (?:on|about)|maskay|maskaykuy)\s+(.+)$/;

export const POST: APIRoute = async ({ request, locals }) => {
  const ui = locals.idiomaUI;
  const t = traductor(ui, locals.estres);
  const cuerpo = await leerCuerpo(request);
  const original = String(cuerpo?.texto ?? '').slice(0, MAX_TEXTO);
  const texto = normalizar(original);
  const conSesion = locals.usuario?.rol === 'estudiante';
  const esAdmin = locals.usuario?.rol === 'admin';
  const sugerenciasBase = [t('asistente.sug.buscar'), t('asistente.sug.progreso'), t('asistente.sug.evaluacion'), t('asistente.sug.certificado')];

  const responder = (respuesta: string, enlaces: Enlace[] = [], extra: { accion?: string; sugerencias?: string[] } = {}) =>
    json({ respuesta, enlaces, sugerencias: extra.sugerencias ?? sugerenciasBase, accion: extra.accion });

  if (!texto) return responder(t('asistente.r.vacio'));

  // 1. Buscar cursos (explícito: "busca …", "cursos de …").
  const pedido = BUSCAR.exec(texto);
  if (pedido) return buscar(pedido[1]);

  const intencion = INTENCIONES.find((i) => tiene(texto, i.patron))?.id;

  async function buscar(q: string) {
    const encontrados = (await buscarSugerencias(q, 3)).filter((s) => s.tipo === 'curso' && s.slug);
    if (!encontrados.length) {
      return responder(t('asistente.r.buscarNada', { q }), [{ texto: t('asistente.l.catalogo'), href: conSesion ? '/catalogo' : '/#cursos' }]);
    }
    return responder(
      t(encontrados.length === 1 ? 'asistente.r.buscarUno' : 'asistente.r.buscar', { n: encontrados.length, q }),
      encontrados.map((s) => ({ texto: s.texto, href: `/cursos/${s.slug}`, lang: s.lang !== ui ? s.lang : undefined })),
    );
  }

  switch (intencion) {
    case 'saludo':
      return responder(t('asistente.r.saludo'));
    case 'gracias':
      return responder(t('asistente.r.gracias'));
    case 'progreso': {
      if (esAdmin) return responder(t('asistente.r.progresoAdmin'), [{ texto: t('asistente.l.panelAdmin'), href: '/admin' }]);
      if (!conSesion) return responder(t('asistente.r.progresoSinSesion'), [{ texto: t('asistente.l.login'), href: '/login' }]);
      const { enCurso, completados } = await misCursos(locals.usuario!.id);
      if (!enCurso.length && !completados.length) {
        return responder(t('asistente.r.progresoVacio'), [{ texto: t('asistente.l.catalogo'), href: '/catalogo' }]);
      }
      const lineas = enCurso
        .slice(0, 3)
        .map((c) => t('asistente.r.progresoCurso', { curso: c.titulo, hechas: c.completadas, total: c.total, porcentaje: c.porcentaje }));
      const enlaces: Enlace[] = [];
      const pendiente = enCurso.find((c) => c.moduloPendiente);
      if (pendiente?.moduloPendiente) {
        lineas.push(t('asistente.r.progresoModulo', { n: pendiente.moduloPendiente.numero, curso: pendiente.titulo }));
        enlaces.push({ texto: t('asistente.l.evaluacionModulo', { n: pendiente.moduloPendiente.numero }), href: `/evaluacion/${pendiente.cursoId}?modulo=${pendiente.moduloPendiente.id}` });
      }
      const lista = enCurso.find((c) => c.evaluacionHabilitada);
      if (lista) enlaces.push({ texto: t('asistente.l.evaluacionFinal'), href: `/evaluacion/${lista.cursoId}` });
      const sigue = enCurso[0];
      if (sigue) enlaces.push({ texto: t('asistente.l.continuar'), href: `/clase/${sigue.ultimaClase.id}` });
      enlaces.push({ texto: t('asistente.l.misCursos'), href: '/mis-cursos' });
      const resumen = t(completados.length === 1 ? 'asistente.r.progresoAprobadosUno' : 'asistente.r.progresoAprobados', { n: completados.length });
      return responder([...lineas, resumen].join(' '), enlaces.slice(0, 3));
    }
    case 'verificar':
      return responder(t('asistente.r.verificar'), [{ texto: t('asistente.l.verificar'), href: '/verificar' }]);
    case 'certificado':
      return responder(t('asistente.r.certificado'), conSesion ? [{ texto: t('asistente.l.certificados'), href: '/certificados' }, { texto: t('asistente.l.verificar'), href: '/verificar' }] : [{ texto: t('asistente.l.verificar'), href: '/verificar' }]);
    case 'modulo':
      return responder(t('asistente.r.modulo'), conSesion ? [{ texto: t('asistente.l.misCursos'), href: '/mis-cursos' }] : []);
    case 'evaluacion':
      return responder(t('asistente.r.evaluacion'), conSesion ? [{ texto: t('asistente.l.misCursos'), href: '/mis-cursos' }] : []);
    case 'bloqueo':
      return responder(t('asistente.r.bloqueo'));
    case 'tema':
      return responder(t('asistente.r.tema'));
    case 'idioma':
      return responder(t('asistente.r.idioma'));
    case 'atajos':
      return responder(t('asistente.r.atajos'), [], { accion: 'atajos' });
    case 'deshacer':
      return responder(t('asistente.r.deshacer'));
    case 'contrasena':
      return responder(t('asistente.r.contrasena'), [{ texto: t('asistente.l.recuperar'), href: '/recuperar' }]);
    case 'inscribir':
      return responder(t('asistente.r.inscribir'), [{ texto: t('asistente.l.catalogo'), href: conSesion ? '/catalogo' : '/#cursos' }]);
  }

  // 2. Sin intención clara: ¿es el nombre de un curso o tema? ("python", "excel")
  if (texto.length >= 3 && texto.split(' ').length <= 4) {
    const encontrados = (await buscarSugerencias(texto, 3)).filter((s) => s.tipo === 'curso' && s.slug);
    if (encontrados.length) return buscar(texto);
  }
  return responder(t('asistente.r.noEntendi'));
};
