// POST /api/asistente  { texto }  →  { respuesta, enlaces: [{ texto, href, lang? }], sugerencias: string[], accion? }
// Asistente de ayuda sin servicios de pago ni claves: reglas por palabras clave (es, en, qu) + datos de la base
// (buscar cursos, mi progreso). Responde en el idioma de la interfaz (locals.idiomaUI).
// `accion` = algo que el navegador puede hacer además de responder: 'atajos' abre el panel de atajos.
// Público (sin sesión responde todo menos "mi progreso", que pide iniciar sesión).
import type { APIRoute } from 'astro';
import { buscarSugerencias, claseContinuar, misCursos } from '../../lib/repositorio';
import { json, leerCuerpo } from '../../lib/respuestas';
import { mailtoSoporte } from '../../lib/soporte';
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

// Solo para el administrador (se prueban antes que las demás).
const INTENCIONES_ADMIN: { id: string; patron: RegExp }[] = [
  // En quechua el verbo va al final: "yachayta kamani", "yachayta allichani".
  { id: 'crearCurso', patron: /\b(crear|creo|crea|nuevo|nueva|publicar|publico|agregar|create|new|add|kama\w*)\b.*\b(curso|course|yachay\w*)\b|\byachay\w*\b.*\bkama\w*\b/ },
  { id: 'editarCurso', patron: /\b(editar|edito|modificar|modifico|cambiar|cambio|corregir|edit|change|allicha\w*)\b.*\b(curso|course|yachay\w*)\b|\byachay\w*\b.*\ballicha\w*\b/ },
  { id: 'anular', patron: /\b(anular|anulo|revocar|invalidar|revoke|void|chinkachi\w*)\b/ },
  { id: 'cuentas', patron: /\b(desactiv\w*|activar|usuari\w*|cuentas?|estudiantes|deactivat\w*|users?|accounts?|students?|wañuchi\w*|wanuchi\w*)\b/ },
];

// Palabras clave por intención (español, inglés y quechua chanka). Se prueban en este orden.
const INTENCIONES: { id: string; patron: RegExp }[] = [
  { id: 'saludo', patron: /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hello|hi|hey|allillanchu|napaykullayki|rimaykullayki)\b/ },
  { id: 'gracias', patron: /\b(gracias|thanks|thank you|sulpayki|yusulpayki|añay|anay)\b/ },
  { id: 'correo', patron: /\b(correo|email|e mail|mail)\b/ },
  { id: 'nombre', patron: /\b(mi nombre|el nombre|cambiar nombre|corregir nombre|my name|change name|fix name|sutiy\w*)\b/ },
  { id: 'progreso', patron: /\b(progreso|avance|mis cursos|cuanto me falta|como voy|progress|how far|my courses|how am i doing|purisqay|yachasqay|imaynataq richkani|richkani|yachaykunaypi)\b/ },
  { id: 'verificar', patron: /\b(verific\w*|validar|valido|codigo|qr|verify|check (a |the )?certificate|chiqapcha\w*)\b/ },
  { id: 'certificado', patron: /\b(certificad\w*|diploma|certificate|yachay qillqa\w*|qillqa\w*)\b/ },
  { id: 'modulo', patron: /\b(modulo|module|modulos|modules)\b/ },
  { id: 'evaluacion', patron: /\b(evaluaci\w*|examen|rendir|rindo|prueba|nota|intento\w*|tiempo|exam|test|quiz|grade|attempt\w*|tapuy\w*|tupu\w*|kamachiy)\b/ },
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
// En quechua el verbo va al final: "siqiy yachaykunata maskay".
const BUSCAR_QU = /^(.+?)\s+(?:maskay|maskaykuy|maskasaq)$/;
// Palabras que no dicen qué buscar: "cursos de diseño" → "diseño", "design courses" → "design".
const RELLENO_INICIO = /^(?:(?:cursos?|courses?|de|sobre|about|on|the)\s+)+/;
const RELLENO_FIN = /\s+(?:cursos?|courses?|yachaykunata|yachaykuna|yachayta)$/;
// Nombre de una categoría (es, en, qu) → su filtro del catálogo.
const CATEGORIAS: [string, RegExp][] = [
  ['tecnologia', /^(tecnologia|technology|tech|ruwana yachaykuna)$/],
  ['diseno', /^(diseno|design|siqiy)$/],
  ['negocios', /^(negocios?|business|rantinakuy)$/],
  ['habilidades-blandas', /^(habilidades blandas|habilidades|soft skills|llampu atiykuna)$/],
];

export const POST: APIRoute = async ({ request, locals }) => {
  const ui = locals.idiomaUI;
  const t = traductor(ui, locals.estres);
  const cuerpo = await leerCuerpo(request);
  const original = String(cuerpo?.texto ?? '').slice(0, MAX_TEXTO);
  const texto = normalizar(original);
  const conSesion = locals.usuario?.rol === 'estudiante';
  const esAdmin = locals.usuario?.rol === 'admin';
  const sugerenciasBase = esAdmin
    ? [t('asistente.sugAdmin.crear'), t('asistente.sugAdmin.editar'), t('asistente.sugAdmin.anular'), t('asistente.sugAdmin.cuentas')]
    : [t('asistente.sug.buscar'), t('asistente.sug.progreso'), t('asistente.sug.evaluacion'), t('asistente.sug.certificado')];
  const soporte: Enlace = { texto: t('asistente.l.soporte'), href: mailtoSoporte(t('asistente.soporteAsunto'), t('asistente.soporteCuerpo')) };

  const responder = (respuesta: string, enlaces: Enlace[] = [], extra: { accion?: string; sugerencias?: string[] } = {}) =>
    json({ respuesta, enlaces, sugerencias: extra.sugerencias ?? sugerenciasBase, accion: extra.accion });

  if (!texto) return responder(t('asistente.r.vacio'));

  // 1. Buscar cursos (explícito: "busca …", "cursos de …").
  const pedido = BUSCAR.exec(texto) ?? BUSCAR_QU.exec(texto);
  if (pedido) return buscar(pedido[1]);

  const intencion = ((esAdmin && INTENCIONES_ADMIN.find((i) => tiene(texto, i.patron))) || INTENCIONES.find((i) => tiene(texto, i.patron)))?.id;

  async function buscar(pedidoBruto: string) {
    const q = pedidoBruto.replace(RELLENO_INICIO, '').replace(RELLENO_FIN, '').trim() || pedidoBruto;
    const categoria = CATEGORIAS.find(([, patron]) => patron.test(q))?.[0];
    if (categoria) {
      const nombre = t(`catalogo.categorias.${categoria}`);
      const href = conSesion ? `/catalogo?categoria=${categoria}` : `/?categoria=${categoria}#cursos`;
      return responder(t('asistente.r.buscarCategoria', { categoria: nombre }), [{ texto: t('asistente.l.verCategoria', { categoria: nombre }), href }]);
    }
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
    case 'crearCurso':
      return responder(t('asistente.r.crearCurso'), [{ texto: t('asistente.l.crearCurso'), href: '/admin/cursos/nuevo' }]);
    case 'editarCurso':
      return responder(t('asistente.r.editarCurso'), [{ texto: t('asistente.l.cursosAdmin'), href: '/admin/cursos' }]);
    case 'anular':
      return responder(t('asistente.r.anular'), [{ texto: t('asistente.l.certificadosAdmin'), href: '/admin/certificados' }]);
    case 'cuentas':
      return responder(t('asistente.r.cuentas'), [{ texto: t('asistente.l.usuariosAdmin'), href: '/admin/usuarios' }]);
    case 'correo':
      return responder(t('asistente.r.correo'), [soporte]);
    case 'nombre':
      return responder(t('asistente.r.nombre'), conSesion ? [{ texto: t('asistente.l.misCursos'), href: '/mis-cursos' }, soporte] : [soporte]);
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
      if (sigue) enlaces.push({ texto: t('asistente.l.continuar'), href: `/clase/${claseContinuar(sigue).id}` });
      enlaces.push({ texto: t('asistente.l.misCursos'), href: '/mis-cursos' });
      const resumen = t(completados.length === 1 ? 'asistente.r.progresoAprobadosUno' : 'asistente.r.progresoAprobados', { n: completados.length });
      return responder([...lineas, resumen].join(' '), enlaces.slice(0, 3));
    }
    case 'verificar':
      return responder(t('asistente.r.verificar'), [{ texto: t('asistente.l.verificar'), href: '/verificar' }]);
    case 'certificado':
      if (esAdmin) return responder(t('asistente.r.anular'), [{ texto: t('asistente.l.certificadosAdmin'), href: '/admin/certificados' }]);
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
  return responder(t('asistente.r.noEntendi'), [soporte]);
};
